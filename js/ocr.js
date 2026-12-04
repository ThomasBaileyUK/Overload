// Reads Boditrax screenshots inside the app, on the phone, with Tesseract (open-source text recognition).
// The reader (~5 MB) downloads the first time it's used, then stays cached for offline use.
// Before reading, each screenshot is cleaned up: Boditrax text is dark grey, while the body diagrams and the
// coloured Change column are colourful, so keeping only dark, low-colour pixels leaves just the text and values.

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
let loading = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_URL;
      s.async = true;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('missing')));
      s.onerror = () => { loading = null; s.remove(); reject(new Error('offline')); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

/** Returns a canvas with only the dark grey text kept (black on white). */
export async function prepScreenshot(file) {
  const img = await loadImage(file);
  const scale = Math.min(1, 1600 / img.naturalWidth);
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const v = mx < 150 && mx - mn < 40 ? 0 : 255;
    p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * @param files FileList / File[] of screenshots
 * @param onProgress ({ step: 'download'|'read', i, n, pct })
 * @returns text of all screenshots joined with "=== SCREEN ===" (what the importer expects)
 */
export async function readScreenshots(files, onProgress = () => {}) {
  const list = [...files];
  onProgress({ step: 'download', i: 0, n: list.length, pct: 0 });
  const T = await loadTesseract();
  let current = 0;
  const worker = await T.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress({ step: 'read', i: current, n: list.length, pct: m.progress });
      else if (/load|download|initializ/i.test(m.status || '')) onProgress({ step: 'download', i: 0, n: list.length, pct: m.progress || 0 });
    },
  });
  const texts = [];
  try {
    for (let i = 0; i < list.length; i++) {
      current = i;
      onProgress({ step: 'read', i, n: list.length, pct: 0 });
      const canvas = await prepScreenshot(list[i]);
      const { data } = await worker.recognize(canvas);
      texts.push(data.text || '');
    }
  } finally {
    await worker.terminate();
  }
  return texts.join('\n=== SCREEN ===\n');
}
