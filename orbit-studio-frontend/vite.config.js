import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiProxy = {
    '/api': {
        target: process.env.ORBIT_STUDIO_API_TARGET || process.env.FLEXO_API_TARGET || 'http://localhost:5000',
        changeOrigin: true,
    },
};

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        proxy: apiProxy,
    },
    preview: {proxy: apiProxy},
});
