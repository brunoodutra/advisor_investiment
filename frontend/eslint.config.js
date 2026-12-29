import js from '@eslint/js';
import globals from 'globals';

export default [
    { ignores: ['dist/**', 'node_modules/**', '**/node_modules/**', 'playwright-report/**', 'test-results/**', 'dashboard/scripts/**'] },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.browser, LightweightCharts: 'readonly' }
        },
        rules: {
            'no-empty': ['error', { allowEmptyCatch: true }],
            'no-useless-assignment': 'warn',
            'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }]
        }
    },
    {
        files: ['**/__tests__/**', 'e2e/**', '*.config.js', 'api/**'],
        languageOptions: { globals: { ...globals.node } }
    }
];
