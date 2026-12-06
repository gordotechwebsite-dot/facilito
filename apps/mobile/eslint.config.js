const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*'],
  },
  {
    // eslint-plugin-react no detecta la versión con ESLint 10; se fija explícitamente.
    settings: { react: { version: '19.3' } },
  },
]);
