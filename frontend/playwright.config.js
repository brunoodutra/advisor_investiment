import { defineConfig, devices } from '@playwright/test';

// Servidor de preview do Vite sobre o build; sem Supabase real nem segredos.
export default defineConfig({
    testDir: './e2e',
    testMatch: '**/*.e2e.js',
    timeout: 30000,
    reporter: 'list',
    use: { baseURL: 'http://127.0.0.1:4173', ...devices['Desktop Chrome'] },
    webServer: {
        command: 'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: true,
        timeout: 120000
    }
});
