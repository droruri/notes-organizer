# Logging

How the API logs. Helpers live in `apps/api/src/requestLog.ts`; fields and examples below are
copied from the merged code.

## 1. What logs for free

- Fastify's request start/end lines (`incoming request`, `request completed`) with `reqId`,
  status and response time. The query string is stripped (`withoutQueryInRequestLog`).
- `userId` on every later line of an authenticated request (`addLogFields(req, { userId })` in
  `auth.ts`); a bad token logs `access token rejected` (`warn`).
- `request rejected` (`info`, `{ status, error }`) for every 4xx/5xx JSON body with an `error`.
- The model fallback `withFallback` (`ai/provider.ts`): `model answered` (`info`, generate calls:
  `role` `primary` / `fallback`, `model`, `ms`, token counts) and `model failed` (`warn`, generate
  and stream: `role`, `model`, `ms`, `timedOut`, `status`, `err`).
- The AI decorator `withLogging` (`ai/provider.ts`): `ai extract start/end/failed`,
  `chat finished`, `chat stream failed`, `transcription start/end/failed`.
- The link reader decorator `withLinkLogging` (`domain/links/preview.ts`): `link preview
  start/end`, `link unreachable`, `links read start`, `links read`.
- The link reader itself (`createLinkReader`, same file): `link read` (`info`, one per uncached read,
  none for a cache hit: `host`, `ok`, `ms`, `parseMs` including loading the parser,
  `htmlChars`, `via` `direct` / `jina`, `jina` meaning the fallback was tried, also when it failed). `ms - parseMs` is almost all download time.

## 2. What each feature adds

For every domain entry function a route calls:

- wrap it in `timed(name, fields, fn)` — `debug` `<name> start` / `<name> end` with `ms`, and
  `error` `<name> failed` with `err` and `ms` before rethrowing;
- log one `info` outcome line with ids and counts;
- log a `warn` for every failure it catches and turns into a fallback, `null` or
  `{ ok: false }`. **A swallowed error without a `warn` is a bug.**

```ts
return timed('createDraft', {}, async () => {
  const draft = await createDraftUntimed(db, ai, links, userId, input, audio);
  if (draft.created) {
    log().info({ step: 'save', ms, noteId: draft.note.id }, 'draft saved');
  } else {
    log().info({ step: 'save', noteId: draft.note.id }, 'draft duplicate');
  }
  return draft;
});
```

```ts
if (result.ok) log().info(result.value.created, 'import confirmed');
else log().warn({ error: result.error }, 'import rejected');
```

Use `log()` — the current request's logger (silent outside a request, so unit tests need no
setup). Never take a logger as a parameter and never call `console.*` (except at startup, before
the app exists; use `app.log` there once it does).

## 3. Levels

- `debug` — start/end lines (`timed()`, decorators).
- `info` — outcomes.
- `warn` — swallowed failures.
- `error` — thrown errors (`timed()` does this).

`LOG_LEVEL` (default `info`) sets the threshold.

## 4. Never log

Note bodies, prompts, transcripts, chat messages, tokens, emails, full URLs. Log ids, counts,
lengths, durations, failure codes and hostnames (`hostOf(url)`). For caught errors use
`errorSummary(err)` (name and code only) as `err`: messages and stacks can echo note text.

## 5. Style

Short lowercase past-tense message (`draft saved`, `import rejected`); data in the object, never
interpolated into the message. Reuse the field names: `noteId`, `userId`, `ms`, `count`, `error`
(a domain error code), `err` (`errorSummary` of a caught exception), `host`.

### `tag` and `step`

- `tag`: the user action. The route calls `addLogFields(req, { tag })` first, so every later
  `log()` line of the request has it: `add-note` (`POST /notes`, text and voice), `analyze-note`
  (`POST /notes/:id/analyze`). Fastify's own request lines are not tagged; find them by `reqId`.
- `step`: the process, set on the line itself. Imports and chat reuse some of this code: their
  lines get a `step` but no `tag`.

| `step` | Lines |
| --- | --- |
| `transcription` | `transcription end`, `transcription failed` |
| `link` | `link read` (`ok`, `ms`, `parseMs`, `htmlChars`, `via`) |
| `links` | `links read` |
| `model-attempt` | `model answered`, `model failed` |
| `prompt` | `prompt answered` (`buildMs`, `ms`, `ok`, sizes) |
| `classify` | `note classified` (`loadMs`, `linksMs`, `aiMs`) |
| `save` | `draft saved` (`ms`), `draft duplicate` |

### What the classify call sends

`prompt answered` logs the size of each part, never its text.

| Part | Contents | Size today | Log field |
| --- | --- | --- | --- |
| Instructions | Fixed `SYSTEM` text | 1,446 characters, every call | `systemChars` |
| Date and language | Two short lines | Tiny | in `promptChars` |
| Taxonomy | Every usable category and tag: 36-character id + name | Grows with the taxonomy | `taxonomyChars` |
| Workspaces | Id + name, only with 2 or more | Small | `workspacesChars` |
| Note | Full text | Up to 10,000 characters | `noteChars` |
| Links | Address, title, site, description, page text, for up to 3 read links; address only for the rest | Up to 4,000 characters of page text per link | `linksChars` |
| Answer format | JSON schema added by the AI SDK | Fixed | not measured; may count in `inputTokens` |

## 6. New port or external service

Give it a logging decorator in its own file, like `withLogging` and `withLinkLogging`, and apply
it once in `buildServer` (`const links = withLinkLogging(rawLinks)`). Domain code then gets
logging without knowing about it.

## 7. Testing logs

Build the server with `logger: { level: 'debug', stream }` and collect the JSON lines;
`captureLogs({ db })` in `src/test-logs.ts` does this. Assert the outcome line and the failure
`warn`:

```ts
expect(lines.find((l) => l.msg === 'draft duplicate')).toMatchObject({ noteId });
```

Privacy test: put a secret in the input and assert it never reaches any line.

```ts
expect(JSON.stringify(lines)).not.toContain(SECRET);
```

See `requestLog.test.ts` for both patterns.

## 8. Reading logs locally

```sh
LOG_LEVEL=debug pnpm dev
```

Every line of one request shares a `reqId`; filter by it (e.g. `| grep <reqId>`) to follow a
request from `incoming request` to `request completed`.
