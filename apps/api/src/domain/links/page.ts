import { Readability } from '@mozilla/readability';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { Tokenizer, TokenizerMode, type Token, type TokenHandler } from 'parse5';

// Everything that turns fetched HTML into data. No fetching, caching or logging here.

const TEXT_FOR_CLAUDE = 4_000;
const MAX_PARAGRAPHS = 300;
/** Small, because `readPage` can only stop between chunks and a hostile chunk parses slowly. */
const CHUNK_CHARS = 8 * 1024;

export type Page = {
  title: string | null;
  description: string | null;
  image: string | null;
  siteName: string | null;
  /** The page's own words, at most {@link TEXT_FOR_CLAUDE} characters. */
  text: string;
};

const BLOCKS = new Set(['p', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4']);
const SKIPPED = new Set(['nav', 'header', 'footer', 'aside', 'form', 'svg', 'template']);
const MAIN = new Set(['main', 'article']);
/** Tags whose content is not markup: the tokenizer has to be told, it does not switch by itself. */
const TEXT_MODES = new Map([
  ['title', TokenizerMode.RCDATA],
  ['textarea', TokenizerMode.RCDATA],
  ['script', TokenizerMode.SCRIPT_DATA],
  ['style', TokenizerMode.RAWTEXT],
  ['noscript', TokenizerMode.RAWTEXT],
  ['iframe', TokenizerMode.RAWTEXT],
  ['xmp', TokenizerMode.RAWTEXT],
  ['noembed', TokenizerMode.RAWTEXT],
  ['noframes', TokenizerMode.RAWTEXT],
  ['plaintext', TokenizerMode.PLAINTEXT],
]);

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

function absolute(href: string | null, base: string): string | null {
  if (href === null) return null;
  try {
    const u = new URL(href, base);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Blocks of text up to the cap; further blocks are dropped. */
function textBuffer() {
  const blocks: string[] = [];
  let length = 0;
  const full = () => length > TEXT_FOR_CLAUDE; // counts one separator per block
  return {
    full,
    add(block: string) {
      if (full()) return;
      blocks.push(block);
      length += block.length + 1;
    },
    text: () => blocks.join('\n').slice(0, TEXT_FOR_CLAUDE),
  };
}

/** Collects a {@link Page} from tokens as they arrive. */
function pageCollector(tokenizerOf: () => Tokenizer) {
  const meta = new Map<string, string>();
  const main = textBuffer();
  const rest = textBuffer();
  const openBlocks = new Set<string>();
  let block = '';
  let skipDepth = 0;
  let mainDepth = 0;
  let svgDepth = 0;
  let textModeTag: string | null = null;
  let title: string | null = null;
  let titleChars = '';

  const flush = () => {
    const done = collapse(block);
    block = '';
    if (done !== '') (mainDepth > 0 ? main : rest).add(done);
  };

  const addMeta = (token: Token.TagToken) => {
    const attr = (name: string) => token.attrs.find((a) => a.name === name)?.value;
    const key = (attr('property') ?? attr('name'))?.toLowerCase();
    const content = collapse(attr('content') ?? '');
    if (key && content !== '' && !meta.has(key)) meta.set(key, content);
  };

  const onStartTag = (token: Token.TagToken) => {
    const tag = token.tagName;
    if (tag === 'meta') addMeta(token);
    if (tag === 'br') block += ' ';
    if (tag === 'div') openBlocks.delete('p'); // a div closes an unclosed paragraph
    if (BLOCKS.has(tag)) {
      flush();
      openBlocks.add(tag);
    }
    if (MAIN.has(tag)) {
      flush();
      mainDepth++;
    }
    if (SKIPPED.has(tag) && !token.selfClosing) skipDepth++;
    if (tag === 'svg' && !token.selfClosing) svgDepth++;
    // Inside svg these are ordinary elements, and `<style/>` must not swallow the page.
    const mode = svgDepth === 0 ? TEXT_MODES.get(tag) : undefined;
    if (mode !== undefined) {
      tokenizerOf().state = mode;
      textModeTag = tag;
    }
  };

  const onEndTag = ({ tagName: tag }: Token.TagToken) => {
    if (tag === textModeTag) {
      if (tag === 'title') title ??= collapse(titleChars) || null;
      textModeTag = null;
    }
    if (BLOCKS.has(tag) || tag === 'ul' || tag === 'ol') {
      flush();
      openBlocks.delete(tag === 'ul' || tag === 'ol' ? 'li' : tag);
    }
    if (MAIN.has(tag) && mainDepth > 0) {
      flush();
      mainDepth--;
    }
    if (SKIPPED.has(tag) && skipDepth > 0) skipDepth--;
    if (tag === 'svg' && svgDepth > 0) svgDepth--;
  };

  const onText = ({ chars }: Token.CharacterToken) => {
    if (textModeTag === 'title') {
      if (title === null) titleChars += chars;
    } else if (textModeTag === null && skipDepth === 0 && openBlocks.size > 0) {
      block += chars;
    }
  };

  const handler: TokenHandler = {
    onStartTag,
    onEndTag,
    onCharacter: onText,
    onWhitespaceCharacter: onText,
    onNullCharacter: () => undefined,
    onComment: () => undefined,
    onDoctype: () => undefined,
    onEof: () => undefined,
  };

  const first = (...names: string[]): string | null =>
    names.map((name) => meta.get(name)).find((value) => value !== undefined) ?? null;

  return {
    handler,
    /** Enough article text: nothing further down is worth parsing. */
    full: main.full,
    page(pageUrl: string): Page {
      flush();
      return {
        title: first('og:title', 'twitter:title') ?? title,
        description: first('og:description', 'twitter:description', 'description'),
        image: absolute(first('og:image', 'twitter:image'), pageUrl),
        siteName: first('og:site_name'),
        text: main.text() || rest.text(),
      };
    },
  };
}

/**
 * Meta fields and text, for link cards and Claude. Tokenizes without building a tree, so nested
 * markup stays linear, and yields between chunks so timers fire. Once `signal` aborts it stops and
 * returns what was found.
 */
export async function readPage(html: string, pageUrl: string, signal: AbortSignal): Promise<Page> {
  const collector = pageCollector(() => tokenizer);
  const tokenizer = new Tokenizer({}, collector.handler);
  for (let at = 0; ; at += CHUNK_CHARS) {
    const last = at + CHUNK_CHARS >= html.length;
    tokenizer.write(html.slice(at, at + CHUNK_CHARS), last);
    if (last) break;
    await yieldToEventLoop();
    if (signal.aborted || collector.full()) break;
  }
  return collector.page(pageUrl);
}

/**
 * `html` without its `tag` elements, which Readability never reads and which are most of a heavy
 * page. Splitting keeps it linear on hostile markup.
 */
function withoutTag(html: string, tag: 'script' | 'style'): string {
  const close = new RegExp(`</${tag}`, 'i');
  return html
    .split(new RegExp(`<${tag}\\b`, 'i'))
    .map((part, i) => {
      if (i === 0) return part;
      const at = part.search(close);
      const end = at === -1 ? -1 : part.indexOf('>', at);
      return end === -1 ? '' : part.slice(end + 1);
    })
    .join('');
}

/** Readability's article as plain-text paragraphs, for the reader view. Builds a whole DOM. */
export async function readParagraphs(html: string, pageUrl: string): Promise<string[]> {
  // jsdom is loaded on first use: importing it is over half the API's boot time, and a slow boot
  // makes Render's wake from sleep fail (503 hibernate-wake-error) before the server listens.
  const { JSDOM } = await import('jsdom');
  const stripped = withoutTag(withoutTag(html, 'script'), 'style');
  // Each window holds a whole DOM until closed, so they are closed in `finally`.
  const windows: { window: { close(): void } }[] = [];
  try {
    const page = new JSDOM(stripped, { url: pageUrl });
    windows.push(page);
    const article = new Readability(page.window.document).parse();
    if (!article?.content) return [];
    const part = new JSDOM(article.content);
    windows.push(part);
    let paragraphs = [...part.window.document.querySelectorAll('p, li, blockquote, h1, h2, h3, h4')]
      .map((el) => collapse(el.textContent ?? ''))
      .filter((p) => p !== '');
    if (paragraphs.length === 0) {
      paragraphs = (article.textContent ?? '')
        .split(/\n+/)
        .map(collapse)
        .filter((p) => p !== '');
    }
    return paragraphs.slice(0, MAX_PARAGRAPHS);
  } catch {
    // Readability or jsdom failed on odd markup: the meta fields still make a card.
    return [];
  } finally {
    for (const dom of windows) dom.window.close();
  }
}
