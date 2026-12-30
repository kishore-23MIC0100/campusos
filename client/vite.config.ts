import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const resolve = createRequire(import.meta.url).resolve;
// Serve the OCR engine from the campus origin. Scans stay in the browser.
const ocrAssets = new Map([
  ['ocr/worker.min.js.LICENSE.txt', resolve('tesseract.js/dist/worker.min.js.LICENSE.txt')],
  ['ocr/worker.js', resolve('tesseract.js/dist/worker.min.js')],
  ['ocr/core.js', resolve('tesseract.js-core/tesseract-core-lstm.wasm.js')],
  ['ocr/eng.traineddata.gz', resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')],
]);
const localOcr: Plugin = {
  name: 'campus-local-ocr',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const file = ocrAssets.get(req.url?.split('?')[0].slice(1) || '');
      if (!file) return next();
      res.setHeader(
        'Content-Type',
        file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream',
      );
      res.end(readFileSync(file));
    });
  },
  generateBundle() {
    for (const [fileName, path] of ocrAssets) {
      this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
    }
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localOcr],
  server: {
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/ws': { target: 'ws://localhost:4000', ws: true },
    },
  },
});
