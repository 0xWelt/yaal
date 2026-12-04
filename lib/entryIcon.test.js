import { expect, it } from 'vite-plus/test';
import { attachEntryIcons, discoverIcon, iconCandidates, pickIconFromHtml } from './entryIcon.js';

const html = `
<html><head>
  <link rel="stylesheet" href="/app.css">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
  <link rel="icon" href="icons/favicon-32.png" sizes="32x32">
  <link rel="shortcut icon" href="/favicon.ico">
</head></html>
`;

it('prefers rel=icon over apple-touch-icon and resolves relative hrefs', () => {
  expect(pickIconFromHtml(html, 'https://example.com/docs/page')).toBe(
    'https://example.com/docs/icons/favicon-32.png',
  );
  expect(
    pickIconFromHtml(
      '<link rel="apple-touch-icon" href="//cdn.example/apple.png">',
      'https://example.com/',
    ),
  ).toBe('https://cdn.example/apple.png');
  expect(pickIconFromHtml('<link rel="mask-icon" href="/mask.svg">', 'https://example.com/')).toBe(
    undefined,
  );
  expect(pickIconFromHtml('<p>no icons</p>', 'https://example.com/')).toBe(undefined);
});

it('runtime candidates fall back to site favicon and apple-touch-icon', () => {
  expect(iconCandidates('https://example.com/app', undefined)).toEqual([
    'https://example.com/favicon.ico',
    'https://example.com/apple-touch-icon.png',
  ]);
  expect(iconCandidates('https://example.com/app', 'https://example.com/favicon.ico')).toEqual([
    'https://example.com/favicon.ico',
    'https://example.com/apple-touch-icon.png',
  ]);
  expect(iconCandidates('https://example.com/app', 'https://cdn.example/icon.png')).toEqual([
    'https://cdn.example/icon.png',
    'https://example.com/favicon.ico',
    'https://example.com/apple-touch-icon.png',
  ]);
  expect(iconCandidates('not a url')).toEqual([]);
  expect(iconCandidates('javascript:alert(1)')).toEqual([]);
});

it('discoverIcon reads the page and ignores failed fetches', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(html, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  try {
    expect(await discoverIcon('https://example.com/docs/page')).toBe(
      'https://example.com/docs/icons/favicon-32.png',
    );
  } finally {
    globalThis.fetch = original;
  }

  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  try {
    expect(await discoverIcon('https://example.com')).toBe(undefined);
  } finally {
    globalThis.fetch = original;
  }

  const tools = [{ url: 'https://example.com', name: 'Example' }];
  process.env.YAAL_SKIP_ICONS = '1';
  try {
    await attachEntryIcons(tools);
  } finally {
    delete process.env.YAAL_SKIP_ICONS;
  }
  expect(tools[0].icon).toBe(undefined);
});
