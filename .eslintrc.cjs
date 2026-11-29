const legacyStorage = ['localStorage', 'C2Tab saves browser state in IndexedDB. Use the site or settings store in the app, or tests/browser/support/browser-state.mjs in browser tests.']

function restrictStorage(...restrictions) {
  return {
    'no-restricted-globals': ['error', ...restrictions.map(([name, message]) => ({ name, message }))],
    'no-restricted-properties': ['error', ...restrictions.flatMap(([property, message]) =>
      ['window', 'globalThis', 'self'].map(object => ({ object, property, message })))],
  }
}

module.exports = {
  root: true,
  extends: ['@antfu', '@unocss'],
  rules: {
    'no-console': 'off',
    'dot-notation': 'off',
    'eslint-comments/no-unlimited-disable': 'off',
    ...restrictStorage(legacyStorage),
  },
  overrides: [
    {
      files: ['src/**/*.{js,mjs,ts,vue}'],
      excludedFiles: ['src/stores/browser-state.ts'],
      rules: restrictStorage(legacyStorage, ['indexedDB', 'Use the saved-state store through the site or settings store.']),
    },
    {
      files: ['tests/{browser,fixtures}/**/*.mjs'],
      excludedFiles: ['tests/browser/support/browser-state.mjs'],
      rules: restrictStorage(legacyStorage, ['indexedDB', 'Use tests/browser/support/browser-state.mjs.']),
    },
    {
      files: ['tests/{browser,fixtures}/**/*.mjs', 'companion/**/*.test.mjs'],
      rules: {
        'no-restricted-imports': ['error', {
          paths: ['http', 'node:http'].map(name => ({
            name,
            importNames: ['createServer', 'Server', 'default'],
            message: 'Use startTestServer from tests/support/http-server.mjs.',
          })),
          patterns: [{
            group: ['**/server.mjs'],
            importNames: ['startCompanion'],
            message: 'Use startTestCompanion from tests/support/http-server.mjs.',
          }],
        }],
      },
    },
  ],
}
