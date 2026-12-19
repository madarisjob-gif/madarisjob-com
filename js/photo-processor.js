/**
 * Automatic Student Photo Background Processor for Madrasa Islamia Basatpur
 * Removes existing background and applies clean Studio / Passport Blue (#1d4ed8)
 * Works both with MediaPipe Selfie Segmentation and pure Canvas intelligent edge fallback
 */

var selectedBgOption = 'blue'; // 'blue', 'skyblue', 'white', 'original'
var rawAdmissionPhotoBackup = null;
var selectedAdminBgOption = 'blue';
var rawAdminStudentPhotoBackup = null;

var BG_COLORS = {
  blue: '#1d4ed8',     // Classic Passport Royal Blue
  skyblue: '#38bdf8',  // Soft Studio Sky Blue
  white: '#ffffff',    // Plain Formal White
  original: null
};

var selfieSegmenterInstance = null;
var segmentationQueue = Promise.resolve();

function getSelfieSegmenter() {
  if (selfieSegmenterInstance) return selfieSegmenterInstance;
  if (typeof SelfieSegmentation !== 'undefined') {
    try {
      selfieSegmenterInstance = new SelfieSegmentation({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`
      });
      selfieSegmenterInstance.setOptions({
        modelSelection: 1 // closer portrait mode
      });
    } catch (e) {
      console.warn('[PhotoProcessor] MediaPipe init error, using canvas fallback:', e);
    }
  }
  return selfieSegmenterInstance;
}

function encodeCanvasWebpOrJpeg(canvas, quality = 0.84) {
  const useWebp = typeof window.supportsWebPEncoding === 'function'
    ? window.supportsWebPEncoding()
    : true;
  if (useWebp) {
    try {
      const webpUrl = canvas.toDataURL('image/webp', quality);
      if (webpUrl && webpUrl.startsWith('data:image/webp')) return webpUrl;
    } catch (e) {}
  }
  return canvas.toDataURL('image/jpeg', Math.min(0.8, quality));
}

/**
 * Downscale image dimensions to fit within maxWidth and maxHeight maintaining aspect ratio
 */
function getDownscaledDimensions(w, h, maxW = 600, maxH = 720) {
  if (!w || !h) return { w: 480, h: 600 };
  if (w <= maxW && h <= maxH) return { w, h };
  const ratio = Math.min(maxW / w, maxH / h);
  return {
    w: Math.max(100, Math.round(w * ratio)),
    h: Math.max(100, Math.round(h * ratio))
  };
}

/**
 * Intelligent pure canvas fallback for background replacement
 * Samples the 4 corners and borders of the image, detects background pixels,
 * and replaces them with targetColor with anti-aliasing / feathering.
 */
function replaceBackgroundCanvasFallback(imgElement, targetColor) {
  const origW = imgElement.naturalWidth || imgElement.width || 400;
  const origH = imgElement.naturalHeight || imgElement.height || 400;
  const { w, h } = getDownscaledDimensions(origW, origH, 480, 600);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgElement, 0, 0, w, h);

  if (!targetColor || targetColor === 'original') {
    return encodeCanvasWebpOrJpeg(canvas, 0.84);
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Parse target color
  const tempC = document.createElement('canvas');
  tempC.width = tempC.height = 1;
  const tCtx = tempC.getContext('2d');
  tCtx.fillStyle = targetColor;
  tCtx.fillRect(0, 0, 1, 1);
  const tData = tCtx.getImageData(0, 0, 1, 1).data;
  const [tR, tG, tB] = [tData[0], tData[1], tData[2]];

  // Sample corner background colors (top-left, top-right, bottom-left, bottom-right)
  const samplePoints = [
    [2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3],
    [Math.floor(w / 2), 2], [5, Math.floor(h / 3)], [w - 6, Math.floor(h / 3)]
  ];
  
  const bgSamples = [];
  samplePoints.forEach(([x, y]) => {
    const idx = (y * w + x) * 4;
    bgSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
  });

  // Calculate distance to closest bg sample
  function colorDist(r, g, b, bg) {
    return Math.sqrt(
      Math.pow(r - bg[0], 2) * 0.299 +
      Math.pow(g - bg[1], 2) * 0.587 +
      Math.pow(b - bg[2], 2) * 0.114
    );
  }

  // Soft replacement
  const threshold = 40;
  const feather = 20;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    let minDist = 999;
    for (let s = 0; s < bgSamples.length; s++) {
      const d = colorDist(r, g, b, bgSamples[s]);
      if (d < minDist) minDist = d;
    }

    if (minDist < threshold) {
      // 100% background
      data[i] = tR;
      data[i + 1] = tG;
      data[i + 2] = tB;
    } else if (minDist < threshold + feather) {
      // Blend edge
      const factor = (minDist - threshold) / feather;
      data[i] = Math.round(r * factor + tR * (1 - factor));
      data[i + 1] = Math.round(g * factor + tG * (1 - factor));
      data[i + 2] = Math.round(b * factor + tB * (1 - factor));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return encodeCanvasWebpOrJpeg(canvas, 0.84);
}

/**
 * Main processor: takes image data URL or Image object and returns Promise<string> (data URL with blue bg)
 */
function processStudentPhotoBackground(imageSource, targetColorKey = selectedBgOption) {
  const runJob = () => new Promise((resolve) => {
    const targetColor = BG_COLORS[targetColorKey] || BG_COLORS['blue'];
    if (targetColorKey === 'original' || !targetColor) {
      if (typeof imageSource === 'string') return resolve(imageSource);
      const origW = imageSource.naturalWidth || imageSource.width || 480;
      const origH = imageSource.naturalHeight || imageSource.height || 600;
      const { w, h } = getDownscaledDimensions(origW, origH, 600, 720);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(imageSource, 0, 0, w, h);
      return resolve(encodeCanvasWebpOrJpeg(c, 0.84));
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const segmenter = getSelfieSegmenter();
      if (!segmenter) {
        const result = replaceBackgroundCanvasFallback(img, targetColor);
        return resolve(result);
      }

      let handled = false;
      const timeout = setTimeout(() => {
        if (!handled) {
          handled = true;
          console.warn('[PhotoProcessor] MediaPipe timeout, using fallback.');
          resolve(replaceBackgroundCanvasFallback(img, targetColor));
        }
      }, 4000);

      segmenter.onResults((results) => {
        if (handled) return;
        handled = true;
        clearTimeout(timeout);

        try {
          const origW = img.naturalWidth || img.width || 480;
          const origH = img.naturalHeight || img.height || 480;
          const { w, h } = getDownscaledDimensions(origW, origH, 480, 600);

          const personCanvas = document.createElement('canvas');
          personCanvas.width = w;
          personCanvas.height = h;
          const pCtx = personCanvas.getContext('2d');
          pCtx.drawImage(results.image, 0, 0, w, h);
          pCtx.globalCompositeOperation = 'destination-in';
          pCtx.drawImage(results.segmentationMask, 0, 0, w, h);

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = targetColor;
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(personCanvas, 0, 0, w, h);

          resolve(encodeCanvasWebpOrJpeg(canvas, 0.85));
        } catch (e) {
          console.warn('[PhotoProcessor] Error compositing:', e);
          resolve(replaceBackgroundCanvasFallback(img, targetColor));
        }
      });

      segmenter.send({ image: img }).catch(() => {
        if (!handled) {
          handled = true;
          clearTimeout(timeout);
          resolve(replaceBackgroundCanvasFallback(img, targetColor));
        }
      });
    };

    img.onerror = () => {
      resolve(typeof imageSource === 'string' ? imageSource : '');
    };

    if (typeof imageSource === 'string') {
      img.src = imageSource;
    } else if (imageSource && imageSource.src) {
      img.src = imageSource.src;
    } else {
      resolve('');
    }
  });

  // Serialize jobs so singleton MediaPipe onResults callbacks never race across simultaneous uploads
  const queued = segmentationQueue.then(runJob, runJob);
  segmentationQueue = queued.catch(() => {});
  return queued;
}

function setPhotoBgOption(option) {
  selectedBgOption = option;
  ['blue', 'skyblue', 'white', 'original'].forEach(opt => {
    const btn = document.getElementById('btnBg' + opt.charAt(0).toUpperCase() + opt.slice(1));
    if (btn) {
      if (opt === option) {
        btn.className = 'px-2 py-0.5 rounded-lg font-bold bg-blue-700 text-white shadow-xs transition flex items-center gap-1';
      } else {
        btn.className = 'px-2 py-0.5 rounded-lg text-stone-700 hover:bg-white transition flex items-center gap-1';
      }
    }
  });

  // Re-process admission photo if already chosen
  if (rawAdmissionPhotoBackup) {
    if (typeof window.setAdmissionPhotoBusy === 'function') window.setAdmissionPhotoBusy(true, 'بیک گراؤنڈ و WebP کمپریشن...');
    if (typeof showToast === 'function') {
      showToast('بیک گراؤنڈ تبدیل کیا جا رہا ہے... ⏳');
    }
    processStudentPhotoBackground(rawAdmissionPhotoBackup, selectedBgOption).then(async (processed) => {
      let finalUrl = processed;
      if (window.MIB_SUPABASE && typeof window.MIB_SUPABASE.uploadPhotoToSupabase === 'function' && processed) {
        try {
          const upRes = await window.MIB_SUPABASE.uploadPhotoToSupabase(processed, {
            preset: 'profile',
            bucket: 'avatars',
            folder: 'admissions',
            maxWidth: 720,
            maxHeight: 720,
            targetMaxBytes: 125 * 1024
          });
          if (upRes && upRes.url) finalUrl = upRes.url;
        } catch (e) {}
      }
      window.admissionPhotoDataUrl = finalUrl;
      const previewImg = document.getElementById('admPhotoPreviewImg');
      if (previewImg) previewImg.src = finalUrl;
      if (typeof window.setAdmissionPhotoBusy === 'function') window.setAdmissionPhotoBusy(false, 'بیک گراؤنڈ اور WebP تیار ✨');
      if (typeof showToast === 'function') {
        showToast('تصویر کا بیک گراؤنڈ تبدیل ہو کر محفوظ ہو گیا!');
      }
    }).catch(() => {
      if (typeof window.setAdmissionPhotoBusy === 'function') window.setAdmissionPhotoBusy(false);
    });
  }

  // Re-process ID card photo if in student-id-card.html
  if (window.currentPerson && window.rawIdCardPhotoBackup) {
    processStudentPhotoBackground(window.rawIdCardPhotoBackup, selectedBgOption).then(processed => {
      window.currentPerson.photoUrl = processed;
      window.currentPerson.image = processed;
      const isTeacher = window.currentPerson.role === 'teacher';
      const img = document.getElementById(isTeacher ? 'teacherPhotoImg' : 'stuPhotoImg') || document.getElementById('cardPhotoImg');
      if (img) img.src = processed;
    });
  }
}

function setAdminPhotoBgOption(option) {
  selectedAdminBgOption = option;
  window.selectedAdminBgOption = option;

  ['blue', 'skyblue', 'white', 'original'].forEach(opt => {
    const btn = document.getElementById('btnAdminBg' + opt.charAt(0).toUpperCase() + opt.slice(1));
    if (btn) {
      if (opt === option) {
        btn.className = 'px-2 py-0.5 rounded-lg font-bold bg-blue-700 text-white shadow-xs transition flex items-center gap-1';
      } else {
        btn.className = 'px-2 py-0.5 rounded-lg text-stone-700 hover:bg-white transition flex items-center gap-1';
      }
    }
  });

  // Re-process admin student photo if available (check raw attribute so empty src="" never resolves to document URL)
  const previewEl = document.getElementById('stuFormPhotoPreview');
  const rawPreviewAttr = previewEl ? (previewEl.getAttribute('src') || '').trim() : '';
  const photoSource = window.rawAdminStudentPhotoBackup || rawAdminStudentPhotoBackup || rawPreviewAttr || (document.getElementById('stuFormImage')?.value || '').trim();
  if (photoSource && typeof photoSource === 'string' && photoSource !== '' && !photoSource.toLowerCase().includes('data:image/svg+xml')) {
    if (typeof showToast === 'function') {
      showToast('طالب علم کی تصویر کا نیا بیک گراؤنڈ لاگو ہو رہا ہے... ⏳');
    }

    processStudentPhotoBackground(photoSource, selectedAdminBgOption).then(async (processed) => {
      if (!processed) return;
      const hiddenInput = document.getElementById('stuFormImage');
      const preview = document.getElementById('stuFormPhotoPreview');
      const photoHolder = document.getElementById('stuFormPhotoPlaceholder');
      const clearBtn = document.getElementById('btnClearStuPhoto');

      if (preview) {
        preview.src = processed;
        preview.classList.remove('hidden');
      }
      if (photoHolder) photoHolder.classList.add('hidden');
      if (clearBtn) clearBtn.classList.remove('hidden');
      if (hiddenInput) hiddenInput.value = processed;

      if (window.MIB_SUPABASE && typeof window.MIB_SUPABASE.uploadPhotoToSupabase === 'function' && processed) {
        try {
          const upRes = await window.MIB_SUPABASE.uploadPhotoToSupabase(processed, {
            preset: 'profile',
            bucket: 'avatars',
            folder: 'students',
            maxWidth: 720,
            maxHeight: 720,
            targetMaxBytes: 125 * 1024
          });
          if (upRes && upRes.url && hiddenInput) {
            hiddenInput.value = upRes.url;
          }
        } catch (e) {
          console.warn('Admin student photo cloud sync fallback:', e);
        }
      }

      if (typeof showToast === 'function') {
        showToast('تصویر کا نیا بیک گراؤنڈ کامیابی سے سیٹ ہو گیا! ✨');
      }
    }).catch(err => {
      console.warn('[PhotoProcessor] Error applying admin bg:', err);
      if (typeof showToast === 'function') {
        showToast('بیک گراؤنڈ تبدیل کرنے میں خرابی، دوبارہ کوشش کریں۔');
      }
    });
  }
}

window.processStudentPhotoBackground = processStudentPhotoBackground;
window.getDownscaledDimensions = getDownscaledDimensions;
window.setPhotoBgOption = setPhotoBgOption;
window.setAdminPhotoBgOption = setAdminPhotoBgOption;
window.BG_COLORS = BG_COLORS;
window.selectedBgOption = selectedBgOption;
window.selectedAdminBgOption = selectedAdminBgOption;
