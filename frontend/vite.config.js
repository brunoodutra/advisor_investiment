import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

// Falha o build se uma service role key for embutida no frontend.
function rejectSecretKey(mode) {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const key = String(env.VITE_SUPABASE_ANON_KEY || '').trim();
    if (key.startsWith('sb_secret_')) {
        throw new Error('VITE_SUPABASE_ANON_KEY parece uma service role key (sb_secret_). Use a anon/publishable key.');
    }
}

export default defineConfig(({ mode }) => {
    rejectSecretKey(mode);
    return {
        build: {
            outDir: 'dist',
            rollupOptions: {
                input: {
                    landing: resolve(__dirname, 'index.html'),
                    dashboard: resolve(__dirname, 'dashboard/index.html'),
                    terms: resolve(__dirname, 'terms.html'),
                    privacy: resolve(__dirname, 'privacy.html')
                }
            }
        },
        server: { port: 5173 }
    };
});
