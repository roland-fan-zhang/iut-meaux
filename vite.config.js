import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// En production, tout (code, données, logo) est regroupé dans un seul index.html
// qui s'ouvre directement depuis le disque, sans serveur ni connexion.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: command === 'build' ? [viteSingleFile()] : [],
  // Surveillance par scrutation : les modifications sont parfois manquées sur ce dossier Windows.
  server: { port: 5173, strictPort: true, watch: { usePolling: true, interval: 300 } },
  preview: { port: 4173, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 8000, reportCompressedSize: false },
}));
