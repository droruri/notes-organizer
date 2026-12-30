import { MockLanguageModelV4 } from 'ai/test';
import { APICallError, simulateReadableStream } from 'ai';
import { describe, expect, it } from 'vite-plus/test';
import { createGroq } from '@ai-sdk/groq';
import { z } from 'zod';
import { createAi, createAiFromModels, FAKE_CATEGORIES_ANSWER, type AiEnv } from './provider';
import { withFallback } from './provider';
import { addLogFields } from '../requestLog';
import { allowListDb } from '../test-auth';
import { captureLogs } from '../test-logs';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const finish = { unified: 'stop', raw: 'stop' } as const;

function generating(text: string | Error) {
  return new MockLanguageModelV4({
    doGenerate: async () => {
      if (text instanceof Error) throw text;
      return { content: [{ type: 'text', text }], finishReason: finish, usage, warnings: [] };
    },
  });
}

function streaming(text: string | Error) {
  return new MockLanguageModelV4({
    doStream: async () => {
      if (text instanceof Error) throw text;
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: 'stream-start', warnings: [] },
            { type: 'text-start', id: 't' },
            { type: 'text-delta', id: 't', delta: text },
            { type: 'text-end', id: 't' },
            { type: 'finish', finishReason: finish, usage },
          ],
        }),
      };
    },
  });
}

const schema = z.object({ a: z.string() });
// Real model object, never called here: no network, no cast.
const transcription = createGroq({ apiKey: 'unused' }).transcription('whisper-large-v3');
const build = (classify: MockLanguageModelV4, chat: MockLanguageModelV4) =>
  createAiFromModels({
    classify: withFallback(classify, generating('{"a":"fallback"}')),
    chat: withFallback(chat, streaming('fallback answer')),
    transcription,
  });

/** Runs `run` inside a request (outside one `log()` is silent) and returns the model lines. */
async function logged(run: () => Promise<unknown>, tag?: string) {
  const { app, lines } = captureLogs({ db: allowListDb });
  app.get('/probe', async (req) => {
    if (tag) addLogFields(req, { tag });
    await run();
    return {};
  });
  const res = await app.inject({ method: 'GET', url: '/probe' });
  await app.close();
  expect(res.statusCode).toBe(200);
  return {
    lines,
    attempts: lines.filter((l) => l.msg === 'model answered' || l.msg === 'model failed'),
  };
}

const chat = (ai: ReturnType<typeof build>) =>
  ai.chat({ system: 's', messages: [{ role: 'user', content: 'hi' }], tools: {}, maxSteps: 1 });
const extract = (ai: ReturnType<typeof build>) => ai.extract({ schema, system: 's', prompt: 'p' });

describe('model fallback', () => {
  it('uses the primary and logs one answer with its token counts', async () => {
    const ai = build(generating('{"a":"primary"}'), streaming('primary answer'));
    const { attempts } = await logged(async () => {
      expect(await extract(ai)).toEqual({ ok: true, value: { a: 'primary' } });
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      level: 30,
      msg: 'model answered',
      step: 'model-attempt',
      role: 'primary',
      model: 'mock-model-id',
      ms: expect.any(Number),
      inputTokens: 1,
      outputTokens: 1,
      reasoningTokens: 0,
    });
    const streamed = await logged(async () => expect(await chat(ai).text).toBe('primary answer'));
    expect(streamed.attempts).toEqual([]);
  });

  it('answers generate on the fallback when the primary throws, and logs both attempts', async () => {
    const secret = new Error('secret provider text');
    const ai = build(generating(secret), streaming('x'));
    const { lines, attempts } = await logged(async () => {
      expect(await extract(ai)).toEqual({ ok: true, value: { a: 'fallback' } });
    }, 'add-note');
    expect(attempts.map((l) => [l.msg, l.role])).toEqual([
      ['model failed', 'primary'],
      ['model answered', 'fallback'],
    ]);
    expect(attempts[0]).toMatchObject({
      level: 40,
      step: 'model-attempt',
      ms: expect.any(Number),
      timedOut: false,
      err: { name: 'Error' },
    });
    const reqId = lines.find((l) => l.msg === 'incoming request')?.reqId;
    for (const line of attempts) expect(line).toMatchObject({ tag: 'add-note', reqId });
    expect(JSON.stringify(lines)).not.toContain('secret provider text');
  });

  it('logs the HTTP status of a provider error', async () => {
    const quota = new APICallError({
      message: 'secret quota text',
      url: 'https://provider.test',
      requestBodyValues: {},
      statusCode: 429,
      isRetryable: false,
    });
    const ai = build(generating(quota), streaming('x'));
    const { lines, attempts } = await logged(() => extract(ai));
    expect(attempts[0]).toMatchObject({ msg: 'model failed', status: 429 });
    expect(JSON.stringify(lines)).not.toContain('secret quota text');
  });

  it('answers a stream on the fallback and logs the failed primary', async () => {
    const ai = build(generating('{}'), streaming(new Error('503')));
    const { attempts } = await logged(async () =>
      expect(await chat(ai).text).toBe('fallback answer'),
    );
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ level: 40, msg: 'model failed', role: 'primary' });
  });

  it('fails softly when both throw, logging both', async () => {
    const ai = createAiFromModels({
      classify: withFallback(generating(new Error('a')), generating(new Error('b'))),
      chat: withFallback(streaming(new Error('a')), streaming(new Error('b'))),
      transcription,
    });
    const generated = await logged(async () =>
      expect(await extract(ai)).toMatchObject({ ok: false }),
    );
    const streamed = await logged(async () => {
      await expect(chat(ai).text).rejects.toThrow();
    });
    for (const { attempts } of [generated, streamed]) {
      expect(attempts.map((l) => [l.msg, l.role])).toEqual([
        ['model failed', 'primary'],
        ['model failed', 'fallback'],
      ]);
    }
  });
});

describe('slow primary', () => {
  it('hands over to the fallback when the primary is slower than the timeout', async () => {
    const slow = new MockLanguageModelV4({ doGenerate: () => new Promise(() => {}) });
    const ai = createAiFromModels({
      classify: withFallback(slow, generating('{"a":"fallback"}'), 20),
      chat: withFallback(slow, streaming('fallback answer'), 20),
      transcription,
    });
    const { attempts } = await logged(async () => {
      expect(await extract(ai)).toEqual({ ok: true, value: { a: 'fallback' } });
    });
    expect(attempts[0]).toMatchObject({ msg: 'model failed', role: 'primary', timedOut: true });
  });
});

describe('Groq fallback for extract', () => {
  it('asks for non-strict JSON, so schemas with optional keys are accepted', async () => {
    // Groq's strict mode rejects any schema whose optional keys are missing from `required`.
    const bodies: unknown[] = [];
    const groq = createGroq({
      apiKey: 'unused',
      // Stand-in for Groq's HTTP API: no network.
      fetch: async (_url, init) => {
        if (typeof init?.body === 'string') bodies.push(JSON.parse(init.body));
        return Response.json({
          id: 'r',
          created: 0,
          model: 'm',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: '{"a":"x"}' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        });
      },
    });
    const ai = createAiFromModels({
      classify: withFallback(generating(new Error('down')), groq('m')),
      chat: streaming('unused'),
      transcription,
    });
    const lenient = z.object({ a: z.string(), b: z.string().nullish() });
    expect(await ai.extract({ schema: lenient, system: 's', prompt: 'p' })).toEqual({
      ok: true,
      value: { a: 'x' },
    });
    expect(bodies).toEqual([
      expect.objectContaining({
        response_format: expect.objectContaining({
          json_schema: expect.objectContaining({ strict: false }),
        }),
      }),
    ]);
  });
});

describe('AI_FAKE chat script', () => {
  const ask = async (question: string) => {
    const ai = createAi({ AI_FAKE: '1' } as AiEnv);
    return ai.chat({
      system: '',
      messages: [{ role: 'user', content: question }],
      tools: {},
      maxSteps: 1,
    }).text;
  };

  it('answers a question about categories from the script', async () => {
    expect(await ask('אילו קטגוריות יש לי?')).toBe(FAKE_CATEGORIES_ANSWER);
  });

  it('gives the default answer to anything else', async () => {
    expect(await ask('מה שלומך?')).toBe('fake answer');
  });
});
