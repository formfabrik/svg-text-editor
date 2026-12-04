import { getMessages, interpolate } from '../locales/index.js';

const fontSets = new WeakMap();

export async function loadFont(family, option, size, locale = 'en-us') {
  const messages = getMessages(locale).editor;
  const faces = typeof option === 'object' ? option?.faces : undefined;
  if (faces !== undefined && (!Array.isArray(faces) || faces.length === 0)) {
    throw new TypeError(interpolate(messages.invalidFaces, { family }));
  }
  if (faces && (!document.fonts || typeof FontFace === 'undefined')) {
    throw new Error(messages.fontUnsupported);
  }
  if (!document.fonts) return;

  if (faces) {
    let cache = fontSets.get(document.fonts);
    if (!cache) {
      cache = new Map();
      fontSets.set(document.fonts, cache);
    }
    await Promise.all(faces.map((face) => {
      if (!face || typeof face.url !== 'string' || !face.url.trim()) {
        throw new TypeError(interpolate(messages.invalidUrl, { family }));
      }
      const descriptors = { weight: String(face.weight ?? '400'), style: face.style ?? 'normal' };
      const key = JSON.stringify([family, face.url, descriptors.weight, descriptors.style]);
      if (!cache.has(key)) {
        const font = new FontFace(family, `url(${JSON.stringify(face.url)})`, descriptors);
        const promise = font.load().then((loaded) => {
          document.fonts.add(loaded);
        }).catch((error) => {
          cache.delete(key);
          throw error;
        });
        cache.set(key, promise);
      }
      return cache.get(key);
    }));
  } else {
    await Promise.all([
      document.fonts.load(`400 ${size}px ${JSON.stringify(family)}`),
      document.fonts.load(`700 ${size}px ${JSON.stringify(family)}`),
    ]);
  }
}
