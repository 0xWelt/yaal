import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    ignorePatterns: ['.next/**', 'out/**', 'node_modules/**', 'dist/**', 'package-lock.json'],
    semi: true,
    singleQuote: true,
    trailingComma: 'all',
    printWidth: 100,
    tabWidth: 2,
    useTabs: false,
    sortTailwindcss: {
      stylesheet: './app/globals.css',
      functions: ['clsx', 'cn'],
    },
  },
  lint: {
    ignorePatterns: ['.next/**', 'out/**', 'node_modules/**', 'dist/**'],
    plugins: ['react', 'typescript', 'oxc'],
    rules: {
      'react/rules-of-hooks': 'error',
      'react/only-export-components': ['warn', { allowConstantExport: true }],
      'vite-plus/prefer-vite-plus-imports': 'error',
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: 'vite-plus',
        specifier: 'vite-plus/oxlint-plugin',
      },
    ],
  },
  staged: {
    '*.{js,jsx,ts,tsx,mjs,cjs,json,md,mdx,css,yml,yaml}': 'vp check --fix',
  },
  test: {
    environment: 'node',
    include: ['lib/**/*.test.js', 'scripts/**/*.test.js'],
  },
});
