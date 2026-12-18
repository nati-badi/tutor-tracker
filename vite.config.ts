import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Tutor Tracker',
        short_name: 'Tutor Tracker',
        description: 'Track tutoring sessions, Ethiopian dates, and family payments offline.',
        theme_color: '#1F3A3D',
        background_color: '#EBF3F3',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
      },
    }),
  ],
});
