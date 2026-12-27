module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: { react: { version: 'detect' } },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended'
  ],
  rules: {
    // The project does not use PropTypes
    'react/prop-types': 'off',
    // Allow dropping a key with rest syntax
    'no-unused-vars': ['error', { ignoreRestSiblings: true }]
  }
}
