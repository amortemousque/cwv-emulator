import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  base: '/cwv-emulator/',
  plugins: [
    basicSsl()
  ],
  server: {
    port: 3000,
    open: true,
    // Add custom headers including Document-Policy for JS Self-Profiling
    headers: {
      'Document-Policy': 'js-profiling'
    }
  },
  preview: {
    headers: {
      'Document-Policy': 'js-profiling'
    }
  }
});
