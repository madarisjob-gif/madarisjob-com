/**
 * ==============================================================================
 * MADRASA ISLAMIA BASATPUR - UNIVERSAL CLIENT-SIDE IMAGE COMPRESSION UTILITY
 * ==============================================================================
 * Compresses & optimizes images directly inside the user's browser using
 * HTML5 Canvas, createImageBitmap (EXIF orientation-safe), and WebP encoding
 * (with automatic JPEG 0.78 fallback) BEFORE uploading to Supabase Storage.
 * ==============================================================================
 */
(function (window) {
  'use strict';

  const IMAGE_COMPRESSION_PRESETS = {
    profile: {
      maxWidth: 720,
      maxHeight: 720,
      targetMaxBytes: 125 * 1024, // Target < 125 KB (within 100–150 KB cap)
      initialQuality: 0.82,
      fallbackQuality: 0.78,
      minQuality: 0.44,
      folder: 'profiles',
      prefix: 'prof'
    },
    gallery: {
      maxWidth: 1800,
      maxHeight: 1800,
      targetMaxBytes: 380 * 1024, // Target < 380 KB (within 300–450 KB cap)
      initialQuality: 0.82,
      fallbackQuality: 0.78,
      minQuality: 0.48,
      folder: 'gallery',
      prefix: 'gal'
    }
  };

  const ALLOWED_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;
  const BLOCKED_EXT_RE = /\.(svgz?|pdf|docx?|xlsx?|pptx?|txt|csv|html?|js|json|exe|apk|zip|rar|mp4|mov|mp3|wav)$/i;
  const MAX_RAW_BYTES = 30 * 1024 * 1024; // 30 MB guard

  let cachedWebPSupport = null;

  /** Detect whether browser Canvas can encode image/webp blobs cleanly. */
  function supportsWebPEncoding() {
    if (cachedWebPSupport !== null) return cachedWebPSupport;
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const url = c.toDataURL('image/webp');
      cachedWebPSupport = typeof url === 'string' && url.startsWith('data:image/webp');
    } catch (e) {
      cachedWebPSupport = false;
    }
    return cachedWebPSupport;
  }

  /** Validate that the selected input is a supported raster image within size limits. */
  function validateImageFile(file, options = {}) {
    if (!file) {
      throw new Error('کوئی تصویری فائل منتخب نہیں کی گئی۔ (No file provided)');
    }

    if (typeof file === 'string') {
      const trimmed = file.trim().toLowerCase();
      if (!trimmed.startsWith('data:image/')) {
        throw new Error('فراہم کردہ ڈیٹا درست تصویر نہیں ہے۔');
      }
      if (trimmed.startsWith('data:image/svg+xml')) {
        throw new Error('SVG فارمیٹ کی اجازت نہیں ہے۔ صرف JPG، PNG یا WebP تصویر منتخب کریں۔');
      }
      return { valid: true };
    }

    const name = String(file.name || '');
    const mime = String(file.type || '').toLowerCase();
    const maxRawBytes = options.maxRawBytes || MAX_RAW_BYTES;

    if (mime === 'image/svg+xml' || BLOCKED_EXT_RE.test(name)) {
      throw new Error(`"${name || 'فائل'}" تصویر نہیں ہے۔ صرف JPG، PNG، WebP یا HEIC تصویر اپلوڈ کریں۔`);
    }

    const hasImageMime = mime.startsWith('image/');
    const hasImageExt = ALLOWED_EXT_RE.test(name);
    if (!hasImageMime && !hasImageExt) {
      throw new Error(`غیر مجاز فائل فارمیٹ (${mime || name || 'unknown'})۔ صرف تصویر منتخب فرمائیں۔`);
    }

    if (typeof file.size === 'number' && file.size > maxRawBytes) {
      const maxMb = Math.round(maxRawBytes / (1024 * 1024));
      throw new Error(`تصویر کا سائز ${maxMb}MB سے زیادہ ہے۔ برائے مہربانی چھوٹی تصویر منتخب کریں۔`);
    }

    return { valid: true };
  }

  /** Convert a base64 DataURL into a Blob offline without network/CSP issues. */
  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl).split(',');
    if (parts.length < 2) throw new Error('غلط تصویری ڈیٹا (Invalid data URL)');
    const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binStr = atob(parts[1]);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new Error('تصویر پڑھنے میں خرابی پیش آئی'));
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlobAsync(canvas, mimeType, quality) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mimeType, quality));
  }

  /**
   * Decode File/Blob/DataURL while respecting mobile EXIF orientation.
   * Returns { source, width, height, cleanup } so GPU/ObjectURL handles are freed cleanly.
   */
  async function decodeImageSource(input) {
    const blob = typeof input === 'string' ? dataUrlToBlob(input) : input;

    // 1. Prefer createImageBitmap with native EXIF orientation normalization
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            try { bitmap.close(); } catch (e) {}
          }
        };
      } catch (bitmapErr) {
        // Fallback below for formats (e.g., HEIC/legacy WebView) where ImageBitmap options fail
      }
    }

    // 2. HTMLImageElement fallback (with modern auto-orientation on blob URL)
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('تصویر ڈیکوڈ نہیں ہو سکی (ممکن ہے براؤزر HEIC یا اس فارمیٹ کو سپورٹ نہ کرتا ہو)'));
        el.src = objectUrl;
      });
      if (typeof img.decode === 'function') {
        try { await img.decode(); } catch (e) {}
      }
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl)
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  }

  /** Calculate proportional target dimensions without distortion or upscaling. */
  function calculateProportionalSize(srcW, srcH, maxW, maxH) {
    if (!srcW || !srcH) return { width: maxW, height: maxH };
    const ratio = Math.min(1, maxW / srcW, maxH / srcH);
    return {
      width: Math.max(1, Math.round(srcW * ratio)),
      height: Math.max(1, Math.round(srcH * ratio))
    };
  }

  function renderToCanvas(source, targetW, targetH, bgColor) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (bgColor) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(source, 0, 0, targetW, targetH);
    return canvas;
  }

  function buildNamedFile(blob, origName, ext, mimeType) {
    const stem = String(origName || 'image')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'image';
    const fileName = `${stem}.${ext}`;
    if (typeof File !== 'undefined') {
      try {
        return new File([blob], fileName, { type: mimeType, lastModified: Date.now() });
      } catch (e) {}
    }
    return blob;
  }

  /**
   * Generate a clean unique path for Supabase Storage (e.g., profiles/1796200_uuid.webp).
   */
  function generateUniqueStoragePath(folder = 'profiles', extension = 'webp', prefix = '') {
    let uuid = '';
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      uuid = crypto.randomUUID();
    } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      uuid = Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      uuid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
    const cleanFolder = String(folder || '').replace(/[^a-zA-Z0-9_/-]/g, '').replace(/^\/+|\/+$/g, '');
    const cleanExt = String(extension || 'webp').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webp';
    const pfx = prefix ? `${String(prefix).replace(/[^a-zA-Z0-9_-]/g, '')}_` : '';
    const fileName = `${pfx}${Date.now()}_${uuid}.${cleanExt}`;
    return cleanFolder ? `${cleanFolder}/${fileName}` : fileName;
  }

  /**
   * Universal Client-Side Image Compression Helper.
   *
   * @param {File|Blob|string} file - Raw image File, Blob, or data:image/* DataURL.
   * @param {Object} [options] - Compression settings:
   *   preset ('profile'|'gallery'), maxWidth, maxHeight, targetMaxBytes,
   *   quality, fallbackQuality, minQuality, format, backgroundColor, includeDataUrl.
   * @returns {Promise<{blob: Blob, file: File, dataUrl: string, width: number, height: number, mimeType: string, extension: string, quality: number, originalSize: number, compressedSize: number, savingsPercent: number}>}
   */
  async function compressImage(file, options = {}) {
    validateImageFile(file, options);

    const presetName = options.preset === 'gallery' ? 'gallery' : 'profile';
    const preset = IMAGE_COMPRESSION_PRESETS[presetName];

    const maxWidth = options.maxWidth || preset.maxWidth;
    const maxHeight = options.maxHeight || preset.maxHeight;
    const targetMaxBytes = options.targetMaxBytes || preset.targetMaxBytes;
    const initialQuality = typeof options.quality === 'number' ? options.quality : preset.initialQuality;
    const fallbackQuality = typeof options.fallbackQuality === 'number' ? options.fallbackQuality : preset.fallbackQuality;
    const minQuality = typeof options.minQuality === 'number' ? options.minQuality : preset.minQuality;

    const webpOk = supportsWebPEncoding();
    const requestedMime = options.format || options.mimeType || 'image/webp';
    const targetMime = (requestedMime === 'image/webp' && !webpOk) ? 'image/jpeg' : requestedMime;
    let activeQuality = targetMime === 'image/jpeg' && options.quality === undefined ? fallbackQuality : initialQuality;

    const originalSize = typeof file === 'string'
      ? Math.round((file.length * 3) / 4)
      : (file.size || 0);

    const decoded = await decodeImageSource(file);
    try {
      if ((decoded.width * decoded.height) > 64000000 || decoded.width > 12000 || decoded.height > 12000) {
        throw new Error('تصویر کی ریزولوشن حد سے زیادہ ہے۔ براہِ کرم چھوٹی تصویر منتخب کریں۔');
      }
      let { width: outW, height: outH } = calculateProportionalSize(decoded.width, decoded.height, maxWidth, maxHeight);
      const bgColor = options.backgroundColor || (targetMime === 'image/jpeg' ? '#ffffff' : null);

      let canvas = renderToCanvas(decoded.source, outW, outH, bgColor);
      let actualMime = targetMime;
      let blob = await canvasToBlobAsync(canvas, actualMime, activeQuality);

      if (!blob || (actualMime === 'image/webp' && blob.type !== 'image/webp')) {
        actualMime = 'image/jpeg';
        activeQuality = fallbackQuality;
        canvas = renderToCanvas(decoded.source, outW, outH, options.backgroundColor || '#ffffff');
        blob = await canvasToBlobAsync(canvas, actualMime, activeQuality);
      }

      if (!blob) {
        throw new Error('تصویر کو کمپریس کرنے میں ناکامی پیش آئی۔');
      }

      // Iterative quality reduction to stay below targetMaxBytes while maintaining clarity
      if (targetMaxBytes && blob.size > targetMaxBytes) {
        const qualitySteps = [
          Math.min(activeQuality - 0.1, 0.72),
          0.62,
          0.54,
          minQuality
        ].filter((q, i, arr) => q < activeQuality && q >= minQuality && arr.indexOf(q) === i);

        for (const q of qualitySteps) {
          const candidate = await canvasToBlobAsync(canvas, actualMime, q);
          if (candidate && candidate.size < blob.size) {
            blob = candidate;
            activeQuality = q;
          }
          if (blob.size <= targetMaxBytes) break;
        }
      }

      // Secondary proportional dimension step-down only if noisy high-res image still exceeds cap
      if (targetMaxBytes && blob.size > targetMaxBytes && (outW > 480 || outH > 480)) {
        outW = Math.max(320, Math.round(outW * 0.8));
        outH = Math.max(320, Math.round(outH * 0.8));
        canvas = renderToCanvas(decoded.source, outW, outH, actualMime === 'image/jpeg' ? (options.backgroundColor || '#ffffff') : bgColor);
        const downsizedBlob = await canvasToBlobAsync(canvas, actualMime, Math.max(0.68, minQuality));
        if (downsizedBlob && downsizedBlob.size < blob.size) {
          blob = downsizedBlob;
          activeQuality = Math.max(0.68, minQuality);
        }
      }

      const finalMime = blob.type || actualMime;
      const ext = finalMime === 'image/webp' ? 'webp' : (finalMime === 'image/png' ? 'png' : 'jpg');
      const outputFile = buildNamedFile(blob, typeof file === 'object' ? file.name : 'photo', ext, finalMime);
      const dataUrl = options.includeDataUrl === false ? '' : await blobToDataUrl(blob);
      const savingsPercent = originalSize > 0
        ? Math.max(0, Math.round(((originalSize - blob.size) / originalSize) * 100))
        : 0;

      return {
        blob,
        file: outputFile,
        dataUrl,
        width: outW,
        height: outH,
        mimeType: finalMime,
        extension: ext,
        quality: Number(activeQuality.toFixed(2)),
        originalSize,
        compressedSize: blob.size,
        savingsPercent
      };
    } finally {
      decoded.cleanup();
    }
  }

  /**
   * Compress multiple selected/dropped image files sequentially (OOM-safe on mobile).
   * Blocks non-image files and reports per-file progress via options.onProgress.
   */
  async function compressImageBatch(fileList, options = {}) {
    const files = Array.from(fileList || []);
    const validFiles = [];
    const rejected = [];

    for (const f of files) {
      try {
        validateImageFile(f, options);
        validFiles.push(f);
      } catch (err) {
        rejected.push({ file: f, name: f?.name || 'unknown', reason: err.message });
      }
    }

    const compressed = [];
    const failed = [...rejected];
    const total = validFiles.length;

    for (let i = 0; i < total; i++) {
      const f = validFiles[i];
      if (typeof options.onProgress === 'function') {
        options.onProgress({ index: i + 1, total, fileName: f.name, status: 'compressing' });
      }
      try {
        const res = await compressImage(f, { preset: 'gallery', ...options });
        compressed.push({ originalFile: f, name: f.name, result: res });
        if (typeof options.onProgress === 'function') {
          options.onProgress({ index: i + 1, total, fileName: f.name, status: 'done', result: res });
        }
      } catch (err) {
        failed.push({ file: f, name: f.name, reason: err?.message || 'Compression failed' });
        if (typeof options.onProgress === 'function') {
          options.onProgress({ index: i + 1, total, fileName: f.name, status: 'error', error: err });
        }
      }
    }

    return { compressed, failed, totalInput: files.length };
  }

  window.IMAGE_COMPRESSION_PRESETS = IMAGE_COMPRESSION_PRESETS;
  window.supportsWebPEncoding = supportsWebPEncoding;
  window.validateImageFile = validateImageFile;
  window.generateUniqueStoragePath = generateUniqueStoragePath;
  window.compressImage = compressImage;
  window.compressImageBatch = compressImageBatch;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      IMAGE_COMPRESSION_PRESETS,
      supportsWebPEncoding,
      validateImageFile,
      generateUniqueStoragePath,
      compressImage,
      compressImageBatch
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
