import { describe, expect, it } from 'vite-plus/test';
import { readPage, readParagraphs } from './page';

const URL_ = 'http://fixture.test/';
const read = (html: string, signal = new AbortController().signal) => readPage(html, URL_, signal);
/** A comment that takes exactly `length` characters and shows up nowhere. */
const padding = (length: number) => `<!--${'x'.repeat(length - 7)}-->`;
const CHUNK = 64 * 1024;

describe('readPage meta', () => {
  it('prefers og, then twitter, then the plain tags, with entities decoded', async () => {
    const all = `<title>Plain &amp; title</title>
      <meta name="description" content="plain">
      <meta name="twitter:title" content="Twitter">
      <meta name="twitter:description" content="tw">
      <meta name="twitter:image" content="/tw.png">
      <meta property="OG:Title" content="  Og &quot;quoted&quot; ">
      <meta property="og:description" content="Fish &amp; chips">
      <meta property="og:image" content="/img.png?a=1&amp;b=2">
      <meta property="og:site_name" content="Caf&eacute;">`;
    expect(await read(all)).toEqual({
      title: 'Og "quoted"',
      description: 'Fish & chips',
      image: 'http://fixture.test/img.png?a=1&b=2',
      siteName: 'Café',
      text: '',
    });
    expect(await read('<title>Plain &amp; title</title>')).toMatchObject({
      title: 'Plain & title',
      description: null,
      image: null,
      siteName: null,
    });
  });

  it('skips empty values, svg titles and non-http images', async () => {
    const html = `<svg><title>Icon</title><style/></svg><title>Real</title>
      <meta property="og:title" content="  ">
      <meta property="og:image" content="javascript:alert(1)">`;
    expect(await read(html)).toMatchObject({ title: 'Real', image: null });
  });

  it('ignores scripts and keeps what follows them', async () => {
    const html = `<SCRIPT>var a = "<script>"; document.title = 'x'</SCRIPT ><title>After</title>
      <script src="a.js"></script><meta name="description" content="Kept">`;
    expect(await read(html)).toMatchObject({ title: 'After', description: 'Kept' });
  });
});

describe('readPage text', () => {
  it('skips menus, scripts and styles', async () => {
    const html = `<body><nav><ul><li>menu</li></ul></nav><header><h1>banner</h1></header>
      <p>One <b>bo</b>ld<br>line<script>var p = "<p>no</p>"</script><style>p{}</style></p>
      <noscript><p>no js</p></noscript><form><p>form</p></form><aside><p>side</p></aside>
      <template><p>template</p></template><div>loose</div><ul><li>Item</ul>
      <footer><p>foot</p></footer></body>`;
    expect((await read(html)).text).toBe('One bold line\nItem');
  });

  it('prefers main and article over the rest of the page', async () => {
    const html = `<p>outside</p><article><h2>Head</h2><p>inside</p></article>
      <main><blockquote>quoted</blockquote></main><p>after</p>`;
    expect((await read(html)).text).toBe('Head\ninside\nquoted');
  });

  it('caps the text at 4000 characters', async () => {
    const html = `<main>${`<p>${'word '.repeat(100)}</p>`.repeat(50)}</main>`;
    expect((await read(html)).text).toHaveLength(4000);
  });
});

describe('readPage chunks', () => {
  it('keeps Hebrew, an entity and a surrogate pair split across two chunks', async () => {
    const open = '<p>שלום עולם ';
    for (const [tail, expected] of [
      ['&amp; עוד', 'שלום עולם & עוד'],
      ['😀 עוד', 'שלום עולם 😀 עוד'],
    ] as const) {
      // The boundary falls inside the entity or between the two halves of the emoji.
      const html = `${padding(CHUNK - open.length - 1)}${open}${tail}</p>`;
      expect((await read(html)).text).toBe(expected);
    }
  });

  it('stops between chunks once aborted and returns what was found', async () => {
    const html = `<title>First</title>${padding(CHUNK)}<meta name="description" content="late">`;
    expect(await read(html)).toMatchObject({ description: 'late' });
    expect(await read(html, AbortSignal.abort())).toMatchObject({
      title: 'First',
      description: null,
    });
  });
});

describe('readPage hostile pages', () => {
  const head = '<title>Hostile</title>';
  const attributes = Array.from({ length: 200_000 }, (_, i) => `a${i}`).join(' ');

  it.each([
    ['nested tags', '<div><p>'.repeat(250_000)],
    ['unclosed scripts', '<script>'.repeat(250_000)],
    ['one tag with very many attributes', `<div ${attributes}>`],
  ])('finishes on %s', async (_name, body) => {
    expect(await read(`${head}${body}`, AbortSignal.timeout(3_000))).toMatchObject({
      title: 'Hostile',
    });
  });
});

describe('readParagraphs', () => {
  const prose = (n: number) =>
    `<p>Paragraph ${n} of the article, long enough to be kept by the extractor.</p>`;

  it('returns the article paragraphs, ignoring scripts and styles', async () => {
    const html = `<style>p { display: none }</style><script>var a = 1</script>
      <article>${prose(1)}<STYLE media="print">.x{}</STYLE >${prose(2)}</article>`;
    expect(await readParagraphs(html, URL_)).toEqual([
      'Paragraph 1 of the article, long enough to be kept by the extractor.',
      'Paragraph 2 of the article, long enough to be kept by the extractor.',
    ]);
  });

  it.each(['<script>', '<style>'])('stays fast on a page of unclosed %s', async (tag) => {
    expect(await readParagraphs(tag.repeat(250_000), URL_)).toEqual([]);
  });
});
