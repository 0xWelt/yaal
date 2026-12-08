import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vite-plus/test';
import { generateCategories, parseContentsDirectory, parseReadme } from './parse-readme.js';

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function tempContents() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'yaal-contents-'));
}

it('indexes one, two, and deeper directory levels without a fixed depth', () => {
  const root = tempContents();
  try {
    write(
      path.join(root, 'section', '_meta.md'),
      '---\ntitle: Agent Services\n---\nHosted agents.\n',
    );
    write(
      path.join(root, 'section', 'hosted.md'),
      '---\nname: Hosted\nlink: https://hosted.example\n---\nA hosted agent.\n',
    );

    write(path.join(root, 'llms', '_meta.md'), '---\ntitle: LLMs\n---\nModel providers.\n');
    write(path.join(root, 'llms', 'acme', '_meta.md'), '---\ntitle: Acme\n---\nAcme models.\n');
    write(
      path.join(root, 'llms', 'acme', 'model.md'),
      '---\nname: Acme Model\nlink: https://acme.example/model\ntags:\n  - api\nimage: https://acme.example/preview.png\n---\nA model.\n',
    );

    write(path.join(root, 'products', '_meta.md'), '---\ntitle: Products\n---\nProduct tree.\n');
    write(
      path.join(root, 'products', 'harnesses', '_meta.md'),
      '---\ntitle: Harnesses\n---\nWhere agents run.\n',
    );
    write(
      path.join(root, 'products', 'harnesses', 'standalone-ides', '_meta.md'),
      '---\ntitle: Standalone IDEs\n---\nInstallable editors.\n',
    );
    write(
      path.join(root, 'products', 'harnesses', 'standalone-ides', 'extra', '_meta.md'),
      '---\ntitle: Extra\n---\nFour grouping levels.\n',
    );
    write(
      path.join(root, 'products', 'harnesses', 'standalone-ides', 'extra', 'cursor.md'),
      '---\nname: Cursor\nlink: https://cursor.example\nimage: http://cursor.example/not-https.png\n---\nAn editor.\n',
    );
    write(
      path.join(root, 'products', 'harnesses', 'standalone-ides', '_meta.md'),
      '---\ntitle: Standalone IDEs\n---\nInstallable editors.\n',
    );

    write(path.join(root, 'empty-shell', '_meta.md'), '---\ntitle: Empty\n---\nNothing here.\n');
    write(
      path.join(root, 'products', 'harnesses', '_meta.md'),
      '---\ntitle: Harnesses\n---\nWhere agents run.\n',
    );

    const { categories, tools } = parseContentsDirectory(root);
    const names = tools.map((tool) => tool.name).sort((a, b) => a.localeCompare(b));
    expect(names).toEqual(['Acme Model', 'Cursor', 'Hosted']);
    expect(tools.some((tool) => tool.name === '_meta' || tool.name === 'Empty')).toBe(false);
    expect(categories.Empty).toBe(undefined);

    const hosted = tools.find((tool) => tool.name === 'Hosted');
    expect(hosted.groups).toEqual(['Agent Services']);
    expect(hosted.subcategory).toBe('__NO_SUBCATEGORY__');
    expect(categories['Agent Services'].children).toEqual({});
    expect(categories['Agent Services'].description).toBe('Hosted agents.');
    expect(categories['Agent Services'].tools.length).toBe(1);

    const model = tools.find((tool) => tool.name === 'Acme Model');
    expect(model.groups).toEqual(['LLMs', 'Acme']);
    expect(model.subcategory).toBe('Acme');
    expect(model.tags).toEqual(['api']);
    expect(model.image).toBe('https://acme.example/preview.png');
    expect(categories.LLMs.children.Acme.description).toBe('Acme models.');
    expect(categories.LLMs.children.Acme.tools[0].name).toBe('Acme Model');

    const cursor = tools.find((tool) => tool.name === 'Cursor');
    expect(cursor.groups).toEqual(['Products', 'Harnesses', 'Standalone IDEs', 'Extra']);
    expect(cursor.image).toBe(undefined);
    const ides = categories.Products.children.Harnesses.children['Standalone IDEs'];
    expect(ides.description).toBe('Installable editors.');
    expect(ides.children.Extra.description).toBe('Four grouping levels.');
    expect(ides.children.Extra.tools[0].name).toBe('Cursor');
    expect(ides.tools).toBe(undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it('keeps a two-level contents tree and direct files beside child groups', () => {
  const root = tempContents();
  try {
    write(path.join(root, 'b-group', '_meta.md'), '---\ntitle: Zed\n---\nSecond.\n');
    write(
      path.join(root, 'b-group', 'late.md'),
      '---\nname: Late\nlink: https://late.example\n---\nLater.\n',
    );
    write(path.join(root, 'a-group', '_meta.md'), '---\ntitle: Alpha\n---\nFirst.\n');
    write(
      path.join(root, 'a-group', 'early.md'),
      '---\nname: Early\nlink: https://early.example\n---\nEarlier.\n',
    );
    write(
      path.join(root, 'a-group', 'nested', 'child.md'),
      '---\nname: Nested\nlink: https://nested.example\nsubcategory: Renamed\n---\nNested entry.\n',
    );
    write(
      path.join(root, 'loose.md'),
      '---\nname: Loose\nlink: https://loose.example\ncategory: Alpha\n---\nRoot entry.\n',
    );

    const { categories, tools } = parseContentsDirectory(root);
    expect(Object.keys(categories)).toEqual(['Alpha', 'Zed']);
    expect(tools.map((tool) => tool.name)).toEqual(['Early', 'Nested', 'Late', 'Loose']);

    const nested = tools.find((tool) => tool.name === 'Nested');
    expect(nested.groups).toEqual(['Alpha', 'Renamed']);
    expect(categories.Alpha.children.Renamed.tools[0].name).toBe('Nested');
    expect(categories.Alpha.tools.map((tool) => tool.name).join()).toBe('Early,Loose');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it('drops an Awesome badge from the readme heading', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yaal-readme-'));
  const readme = path.join(dir, 'README.md');
  try {
    write(
      readme,
      `# Yet Another Awesome List [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

Site engine for Awesome Lists, and the index of lists generated by this project.

## Lists

- [Demo](https://example.com) - A demo list.
`,
    );
    const parsed = parseReadme(readme);
    expect(parsed.title).toBe('Yet Another Awesome List');
    expect(parsed.description).toBe(
      'Site engine for Awesome Lists, and the index of lists generated by this project.',
    );
    expect(parsed.tools.map((tool) => tool.name)).toEqual(['Demo']);
    expect(parsed.tools[0].groups).toEqual(['Lists']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

it('README mode still emits groups for flat and two-level lists', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yaal-readme-'));
  const readme = path.join(dir, 'README.md');
  try {
    write(
      readme,
      `# Demo List

> A curated list.

## Harnesses

> Where agents run.

### Standalone IDEs

> Installable editors.

#### [Cursor](https://cursor.example)

An editor.

<!-- image: https://cursor.example/preview.png -->

- [Other](https://other.example) - Inline description.

## Notes

### [Solo](https://solo.example)

No child group.
`,
    );
    const parsed = parseReadme(readme);
    const categories = generateCategories(
      parsed.tools,
      parsed.categoryDescriptions,
      parsed.subcategoryDescriptions,
    );

    const cursor = parsed.tools.find((tool) => tool.name === 'Cursor');
    expect(cursor.groups).toEqual(['Harnesses', 'Standalone IDEs']);
    expect(cursor.image).toBe('https://cursor.example/preview.png');
    expect(categories.Harnesses.children['Standalone IDEs'].description).toBe(
      'Installable editors.',
    );
    expect(categories.Harnesses.description).toBe('Where agents run.');
    expect(categories.Harnesses.children['Standalone IDEs'].tools.length).toBe(2);

    const solo = parsed.tools.find((tool) => tool.name === 'Solo');
    expect(solo.groups).toEqual(['Notes']);
    expect(solo.subcategory).toBe('__NO_SUBCATEGORY__');
    expect(categories.Notes.children).toEqual({});
    expect(categories.Notes.tools[0].name).toBe('Solo');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
