import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ command }) => ({
  // Use /cwv-emulator/ base for production (GitHub Pages), empty for dev
  base: command === 'build' ? '/cwv-emulator/' : '/',
  root: 'src',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true
  },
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
}));
