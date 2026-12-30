import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom/client'],
          'kyoto-translations': ['./src/i18n/kyoto.ts', './src/i18n/kyotoIdeas.ts'],
          'travel-translations': ['./src/i18n/ideas.ts', './src/i18n/coast.ts'],
          translations: ['./src/i18n/format.ts'],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
});
