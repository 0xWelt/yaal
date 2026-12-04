import { expect, it } from 'vite-plus/test';
import {
  appendNestedParams,
  appendPathParams,
  browseCategories,
  buildFilterRows,
  clearNested,
  isTransparentWrapper,
  nestedFromSearchParams,
  pathFromSearchParams,
  resolveBrowseQuery,
  tagsForSelection,
  toggleNested,
  toolBrowseGroups,
  toolGroups,
  toolMatchesSelection,
} from './groupFilters.js';

const deep = {
  name: 'Products',
  description: 'Product tree',
  children: {
    Harnesses: {
      name: 'Harnesses',
      description: 'Where agents run',
      children: {
        'Standalone IDEs': {
          name: 'Standalone IDEs',
          description: 'Editors',
          children: {
            Extra: { name: 'Extra', description: 'Fourth level', children: {} },
          },
        },
      },
    },
  },
};

function kinds(rows) {
  return rows.map((row) => row.kind);
}

it('tags stay after every directory row and empty levels are omitted', () => {
  const tags = ['cli', 'mcp'];

  const leaf = buildFilterRows({
    category: { name: 'Agent Services', description: '', children: {} },
    selectedPath: [],
    tags,
    selectedTags: [],
  });
  expect(kinds(leaf)).toEqual(['tags']);

  const twoLevel = buildFilterRows({
    category: {
      name: 'LLMs',
      children: {
        Acme: { name: 'Acme', description: 'Models', children: {} },
      },
    },
    selectedPath: [],
    tags,
    selectedTags: ['mcp'],
  });
  expect(kinds(twoLevel)).toEqual(['groups', 'tags']);
  expect(twoLevel[0].depth).toBe(0);
  expect(twoLevel[0].options.map((option) => option.name)).toEqual(['Acme']);
  expect(twoLevel[1].selected[0]).toBe('mcp');
  expect(twoLevel[0].selected).toEqual([]);

  const selectedLeaf = buildFilterRows({
    category: {
      name: 'LLMs',
      children: {
        Acme: { name: 'Acme', description: 'Models', children: {} },
      },
    },
    selectedPath: ['Acme'],
    tags,
    selectedTags: [],
  });
  expect(kinds(selectedLeaf)).toEqual(['groups', 'tags']);
  expect(selectedLeaf[0].selected).toEqual(['Acme']);

  const deeper = buildFilterRows({
    category: deep,
    selectedPath: ['Harnesses', 'Standalone IDEs'],
    tags,
    selectedTags: [],
  });
  expect(kinds(deeper)).toEqual(['groups', 'groups', 'groups', 'tags']);
  expect(deeper.filter((row) => row.kind === 'groups').map((row) => row.selected)).toEqual([
    ['Harnesses'],
    ['Standalone IDEs'],
    [],
  ]);
  expect(deeper[2].options.map((option) => option.name)).toEqual(['Extra']);

  const atFourth = buildFilterRows({
    category: deep,
    selectedPath: ['Harnesses', 'Standalone IDEs', 'Extra'],
    tags: [],
    selectedTags: [],
  });
  expect(kinds(atFourth)).toEqual(['groups', 'groups', 'groups']);
  expect(atFourth[2].selected).toEqual(['Extra']);
});

it('legacy subcategory maps still produce one child row before tags', () => {
  const rows = buildFilterRows({
    category: {
      name: 'Harnesses',
      subcategories: {
        __NO_SUBCATEGORY__: { name: '__NO_SUBCATEGORY__' },
        'Terminal CLIs': { name: 'Terminal CLIs', description: 'Shells' },
        'Standalone IDEs': { name: 'Standalone IDEs', description: 'Editors' },
      },
    },
    selectedPath: [],
    tags: ['mcp'],
    selectedTags: [],
  });
  expect(kinds(rows)).toEqual(['groups', 'tags']);
  expect(rows[0].options.map((option) => option.name)).toEqual([
    'Terminal CLIs',
    'Standalone IDEs',
  ]);
});

it('path matching keeps shallow lists and prefix-matches deeper ones', () => {
  const deepTool = {
    category: 'Products',
    subcategory: 'Harnesses',
    groups: ['Products', 'Harnesses', 'Standalone IDEs', 'Extra'],
  };
  expect(toolMatchesSelection(deepTool, ['Products'], [])).toBe(true);
  expect(toolMatchesSelection(deepTool, ['Products'], ['Harnesses'])).toBe(true);
  expect(toolMatchesSelection(deepTool, ['Products'], ['Harnesses', 'Standalone IDEs'])).toBe(true);
  expect(toolMatchesSelection(deepTool, ['Products'], ['Harnesses', 'Other'])).toBe(false);
  expect(toolMatchesSelection(deepTool, ['Other'], [])).toBe(false);
  expect(toolMatchesSelection(deepTool, ['Products', 'LLMs'], ['Harnesses'])).toBe(true);
  expect(
    toolMatchesSelection({ category: 'LLMs', subcategory: 'Acme' }, ['Products', 'LLMs'], []),
  ).toBe(false);

  const shallow = { category: 'LLMs', subcategory: 'Acme' };
  expect(toolGroups(shallow)).toEqual(['LLMs', 'Acme']);
  expect(toolMatchesSelection(shallow, ['LLMs'], ['Acme'])).toBe(true);

  const direct = {
    category: 'Agent Services',
    subcategory: '__NO_SUBCATEGORY__',
  };
  expect(toolGroups(direct)).toEqual(['Agent Services']);
  expect(toolMatchesSelection(direct, ['Agent Services'], [])).toBe(true);
  expect(toolMatchesSelection(direct, ['Agent Services'], ['Acme'])).toBe(false);
});

it('shared URLs keep subcategory and add group for deeper levels', () => {
  const params = new URLSearchParams(
    'category=Products&subcategory=Harnesses&group=Standalone+IDEs&group=Extra',
  );
  expect(pathFromSearchParams(params, true)).toEqual(['Harnesses', 'Standalone IDEs', 'Extra']);
  expect(pathFromSearchParams(params, false)).toEqual([]);

  const ignored = new URLSearchParams('group=Extra');
  expect(pathFromSearchParams(ignored, true)).toEqual([]);

  const written = new URLSearchParams();
  appendPathParams(written, ['Harnesses', 'Standalone IDEs']);
  expect(written.get('subcategory')).toBe('Harnesses');
  expect(written.getAll('group')).toEqual(['Standalone IDEs']);
});

function leaf(name, description, entries) {
  return {
    name,
    description,
    children: {},
    tools: entries.map((entry) => ({ name: entry })),
  };
}

// products/ mixes flat sections and sections that have subclasses. That is the
// transparent wrapper. Agent Services and LLMs are uniform, so they stay.
const ecosystem = {
  'Agent Services': {
    name: 'Agent Services',
    description: 'Services',
    children: {
      Sales: leaf('Sales', 'CRM', ['Clay']),
      Design: leaf('Design', 'Media', ['Krea']),
    },
  },
  LLMs: {
    name: 'LLMs',
    description: 'Models',
    children: {
      OpenAI: leaf('OpenAI', '', ['GPT']),
      Anthropic: leaf('Anthropic', '', ['Claude']),
    },
  },
  'Terminal Products': {
    name: 'Terminal Products',
    description: 'Wrapper',
    children: {
      'General Chat': leaf('General Chat', 'Chat', ['ChatGPT']),
      'Coding Agents': {
        name: 'Coding Agents',
        description: 'Code',
        children: {
          'Terminal CLIs': leaf('Terminal CLIs', 'Shells', ['Claude Code']),
          'Standalone IDEs': leaf('Standalone IDEs', 'Editors', ['Cursor']),
        },
      },
      'Personal Agents': {
        name: 'Personal Agents',
        description: 'Named',
        children: {
          Desktop: leaf('Desktop', '', ['ChatGPT Desktop']),
        },
      },
    },
  },
  Standards: {
    name: 'Standards',
    description: 'Protocols',
    children: {},
    tools: [{ name: 'MCP' }],
  },
};

const flatTools = [
  {
    groups: ['Terminal Products', 'Personal Agents', 'Desktop'],
    tags: ['skills', 'desktop'],
  },
  {
    groups: ['Terminal Products', 'Coding Agents', 'Terminal CLIs'],
    tags: ['plugin'],
  },
  { groups: ['Agent Services', 'Sales'], tags: ['skill', 'mcp'] },
  { groups: ['Agent Services', 'Design'], tags: ['mcp'] },
  { groups: ['LLMs', 'OpenAI'], tags: ['api'] },
  { groups: ['Standards'], tags: [] },
];

it('a mixed products directory unwraps and uniform categories do not', () => {
  expect(isTransparentWrapper(ecosystem['Terminal Products'])).toBe(true);
  expect(isTransparentWrapper(ecosystem['Agent Services'])).toBe(false);
  expect(isTransparentWrapper(ecosystem.LLMs)).toBe(false);
  expect(isTransparentWrapper(ecosystem.Standards)).toBe(false);
  expect(isTransparentWrapper(ecosystem['Terminal Products'].children['Coding Agents'])).toBe(
    false,
  );
  expect(isTransparentWrapper(deep)).toBe(false);

  const browse = browseCategories(ecosystem);
  expect(Object.keys(browse)).toEqual([
    'Agent Services',
    'LLMs',
    'General Chat',
    'Coding Agents',
    'Personal Agents',
    'Standards',
  ]);
  expect(browse['Terminal Products']).toBe(undefined);
  expect(browse['Coding Agents'].description).toBe('Code');
});

it('nested rows are multi-select and the next row is their combined children', () => {
  const services = {
    name: 'Agent Services',
    children: {
      Sales: {
        name: 'Sales',
        children: {
          Outbound: { name: 'Outbound', description: 'Outbound', children: {} },
        },
      },
      Design: {
        name: 'Design',
        children: {
          Video: { name: 'Video', description: 'Video', children: {} },
        },
      },
    },
  };
  const rows = buildFilterRows({
    category: services,
    selectedNested: [['Design', 'Sales']],
    tags: [],
    selectedTags: [],
  });
  expect(kinds(rows)).toEqual(['groups', 'groups']);
  expect(rows[0].selected).toEqual(['Sales', 'Design']);
  expect(rows[1].options.map((option) => option.name)).toEqual(['Outbound', 'Video']);

  const coding = browseCategories(ecosystem)['Coding Agents'];
  const codingRows = buildFilterRows({
    category: coding,
    selectedNested: [['Standalone IDEs', 'Terminal CLIs']],
    tags: ['plugin'],
    selectedTags: ['plugin'],
  });
  expect(kinds(codingRows)).toEqual(['groups', 'tags']);
  expect(codingRows[0].selected).toEqual(['Terminal CLIs', 'Standalone IDEs']);
  expect(toggleNested([['Sales']], 0, 'Design')).toEqual([['Sales', 'Design']]);
  expect(toggleNested([['Sales', 'Design'], ['Video']], 0, 'Sales')).toEqual([['Design']]);
  expect(clearNested([['Sales', 'Design'], ['Video']], 0)).toEqual([]);
  expect(clearNested([['Sales'], ['Outbound']], 1)).toEqual([['Sales']]);
});

it('tags come only from the selected category and its nested selection', () => {
  expect(tagsForSelection(flatTools, ecosystem, '', [])).toEqual([]);
  expect(tagsForSelection(flatTools, ecosystem, 'Personal Agents', [])).toEqual([
    'desktop',
    'skills',
  ]);
  expect(tagsForSelection(flatTools, ecosystem, 'Agent Services', [])).toEqual(['mcp', 'skill']);
  expect(tagsForSelection(flatTools, ecosystem, 'Agent Services', [['Design']])).toEqual(['mcp']);
  expect(tagsForSelection(flatTools, ecosystem, 'Coding Agents', [['Standalone IDEs']])).toEqual(
    [],
  );
  expect(tagsForSelection(flatTools, ecosystem, 'Coding Agents', [['Terminal CLIs']])).toEqual([
    'plugin',
  ]);
  expect(tagsForSelection(flatTools, ecosystem, 'Standards', [])).toEqual([]);

  const codingTool = flatTools[1];
  expect(toolBrowseGroups(codingTool, ecosystem)).toEqual(['Coding Agents', 'Terminal CLIs']);
  expect(toolMatchesSelection(codingTool, ['Coding Agents'], [['Terminal CLIs']], ecosystem)).toBe(
    true,
  );
  expect(toolMatchesSelection(codingTool, ['Agent Services'], [], ecosystem)).toBe(false);
  expect(toolMatchesSelection(flatTools[0], ['Personal Agents'], [['Desktop']], ecosystem)).toBe(
    true,
  );
});

it('old multi-category URLs keep the most specific valid top-level category', () => {
  const both = new URLSearchParams(
    'category=Agent+Services&category=LLMs&subcategory=OpenAI&tag=api&tag=skill',
  );
  expect(resolveBrowseQuery(ecosystem, both)).toEqual({
    category: 'LLMs',
    nested: [['OpenAI']],
    tags: ['api', 'skill'],
  });

  const tie = new URLSearchParams('category=Nope&category=LLMs&category=Standards');
  expect(resolveBrowseQuery(ecosystem, tie).category).toBe('LLMs');
  expect(resolveBrowseQuery(ecosystem, tie).nested).toEqual([]);

  const wrapped = new URLSearchParams(
    'category=Terminal+Products&category=Agent+Services&subcategory=Coding+Agents&group=Terminal+CLIs',
  );
  expect(resolveBrowseQuery(ecosystem, wrapped)).toEqual({
    category: 'Coding Agents',
    nested: [['Terminal CLIs']],
    tags: [],
  });

  const wrapperOnly = new URLSearchParams('category=Terminal+Products');
  expect(resolveBrowseQuery(ecosystem, wrapperOnly).category).toBe('');

  const multiChild = new URLSearchParams(
    'category=Agent+Services&subcategory=Sales&subcategory=Design',
  );
  expect(resolveBrowseQuery(ecosystem, multiChild).nested).toEqual([['Sales', 'Design']]);

  const chain = new URLSearchParams(
    'category=Products&subcategory=Harnesses&group=Standalone+IDEs&group=Extra',
  );
  expect(nestedFromSearchParams(chain)).toEqual([['Harnesses'], ['Standalone IDEs'], ['Extra']]);

  const written = new URLSearchParams();
  appendNestedParams(written, [['Terminal CLIs', 'Standalone IDEs'], ['Extra']]);
  expect(written.getAll('subcategory')).toEqual(['Terminal CLIs', 'Standalone IDEs']);
  expect(written.getAll('group')).toEqual(['1:Extra']);
  expect(nestedFromSearchParams(written)).toEqual([
    ['Terminal CLIs', 'Standalone IDEs'],
    ['Extra'],
  ]);

  const single = new URLSearchParams();
  appendNestedParams(single, [['Harnesses'], ['Standalone IDEs']]);
  expect(single.get('subcategory')).toBe('Harnesses');
  expect(single.getAll('group')).toEqual(['Standalone IDEs']);
});
