import { matchable, PDF_LIMITS } from './pdf-evidence.mjs';

let library;
async function pdfjs() {
  library ||= (async () => {
    const module = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
    module.GlobalWorkerOptions.workerSrc = worker.default;
    return module;
  })().catch(error => { library = undefined; throw error; });
  return library;
}

const pageText = items => items.map(item => typeof item.str === 'string' ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').replace(/ +/g, ' ').trim();
const coded = (code, message) => Object.assign(new Error(message), { code });

/**
 * Read a PDF on this device. Nothing is uploaded.
 * @param {Blob} blob
 * @param {{signal?: AbortSignal, onProgress?: (page: number, total: number) => void}} [options]
 */
export async function openPdf(blob, { signal, onProgress } = {}) {
  if (!blob?.size || blob.size > PDF_LIMITS.bytes) throw coded('PDF_SIZE', 'Choose a PDF of 25 MB or less.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw coded('PDF_TYPE', 'This file is not a PDF.');
  const module = await pdfjs();
  const task = module.getDocument({ data: bytes, isEvalSupported: false, enableXfa: false });
  let pdf;
  try { pdf = await task.promise; }
  catch (error) { throw error?.name === 'PasswordException' ? coded('PDF_LOCKED', 'This PDF is locked with a password.') : coded('PDF_BROKEN', 'This PDF could not be read.'); }
  try {
    if (pdf.numPages > PDF_LIMITS.pages) throw coded('PDF_PAGES', `This PDF has more than ${PDF_LIMITS.pages} pages.`);
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      if (signal?.aborted) throw signal.reason;
      const page = await pdf.getPage(number);
      const text = pageText((await page.getTextContent()).items);
      pages.push({ page: number, text, scanned: text.replace(/\s/g, '').length < 25 });
      page.cleanup();
      onProgress?.(number, pdf.numPages);
    }
    const metadata = await pdf.getMetadata().catch(() => null);
    return { pages, metadataTitle: String(metadata?.info?.Title || '').trim().slice(0, 300), pdf, close: () => task.destroy() };
  } catch (error) { await task.destroy(); throw error; }
}

/** Draw one page and return the boxes around a quotation on it. */
export async function renderPage(pdf, number, canvas, { width, quote = '', signal }) {
  const page = await pdf.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const density = Math.min(globalThis.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(viewport.width * density);
  canvas.height = Math.floor(viewport.height * density);
  const render = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0] });
  const stop = () => render.cancel();
  signal?.addEventListener('abort', stop, { once: true });
  try { await render.promise; } finally { signal?.removeEventListener('abort', stop); }
  const needle = matchable(quote);
  const boxes = [];
  if (needle) {
    const items = (await page.getTextContent()).items.filter(item => item.str?.trim());
    let joined = '';
    const spans = items.map(item => { const start = joined.length; joined += matchable(item.str); return [start, joined.length]; });
    const at = joined.indexOf(needle);
    if (at >= 0) items.forEach((item, index) => {
      if (spans[index][1] <= at || spans[index][0] >= at + needle.length) return;
      const [x1, y1] = viewport.convertToViewportPoint(item.transform[4], item.transform[5] - item.height * .2);
      const [x2, y2] = viewport.convertToViewportPoint(item.transform[4] + item.width, item.transform[5] + item.height);
      boxes.push({ left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
    });
  }
  return { width: viewport.width, height: viewport.height, boxes };
}

/**
 * Read scanned pages with OCR, on this device.
 * @param {any} pdf
 * @param {number[]} numbers
 * @param {{signal?: AbortSignal, onProgress?: (done: number, total: number) => void}} [options]
 */
export async function recognisePages(pdf, numbers, { signal, onProgress } = {}) {
  const { createWorker, OEM } = await import('tesseract.js');
  const base = new URL(`${import.meta.env.BASE_URL}ocr`, window.location.href).href;
  const worker = await createWorker(['eng', 'ell'], OEM.LSTM_ONLY, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false });
  const results = [];
  try {
    for (const number of numbers) {
      if (signal?.aborted) throw signal.reason;
      const page = await pdf.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      // About 300 dpi, capped so a large sheet cannot exhaust a phone's memory.
      const viewport = page.getViewport({ scale: Math.min(300 / 72, 3600 / Math.max(natural.width, natural.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
      const { data } = await worker.recognize(canvas);
      canvas.width = canvas.height = 0;
      results.push({ page: number, text: String(data.text || '').trim(), confidence: Math.round(data.confidence || 0) });
      onProgress?.(results.length, numbers.length);
    }
  } finally { await worker.terminate(); }
  return results;
}
