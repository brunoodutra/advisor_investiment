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

// Em dev, /login (sem barra) serve login/index.html, igual ao nginx/Vercel em produção.
function loginRewrite() {
    return {
        name: 'login-rewrite',
        configureServer(server) {
            server.middlewares.use((req, _res, next) => {
                const [path, query] = (req.url || '').split('?');
                if (path === '/login') req.url = `/login/${query ? `?${query}` : ''}`;
                next();
            });
        }
    };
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
                    login: resolve(__dirname, 'login/index.html'),
                    terms: resolve(__dirname, 'terms.html'),
                    privacy: resolve(__dirname, 'privacy.html')
                }
            }
        },
        appType: 'mpa',
        plugins: [loginRewrite()],
        server: { port: 5173 }
    };
});
