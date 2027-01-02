// Serve the OCR engine and its language data from this site. Scanned pages are
// read on the reader's own device, so neither the pages nor the request to read
// them should depend on a third-party CDN.
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

const MODULES = 'node_modules';
const ASSETS = [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  '@tesseract.js-data/ell/4.0.0_best_int/ell.traineddata.gz',
];

export function ocrAssetsPlugin() {
  let outDir = 'dist', root = process.cwd();
  return {
    name: 'eylo-ocr-assets',
    configResolved(config) { root = config.root; outDir = resolve(config.root, config.build.outDir); },
    configureServer(server) {
      server.middlewares.use('/ocr', async (request, response, next) => {
        const asset = ASSETS.find(path => `/${basename(path)}` === String(request.url || '').split('?')[0]);
        if (!asset) return next();
        response.setHeader('content-type', asset.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        return response.end(await readFile(join(root, MODULES, asset)));
      });
    },
    async closeBundle() {
      await mkdir(join(outDir, 'ocr'), { recursive: true });
      await Promise.all(ASSETS.map(path => copyFile(join(root, MODULES, path), join(outDir, 'ocr', basename(path)))));
    },
  };
}
