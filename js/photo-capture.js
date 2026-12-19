/**
 * Madrasa Islamia Basatpur - Photo Capture Option
 * Adds a "Camera" button next to every photo-upload control on the portal
 * (admission form, admin student/faculty forms, hafiz forms, ID-card maker,
 * gallery, book cover, student-id-card studio, and dynamically rendered
 * student/slip photo boxes). The original upload control is untouched:
 * a captured photo is forwarded to the original input, so every existing
 * handler (compression, background removal, Supabase upload) works as before.
 * Desktop browsers ignore `capture` and simply open the file picker.
 */
(function () {
  'use strict';

  var CAMERA_LABELS = {
    ur: 'کیمرہ (Camera)',
    hi: 'कैमरा (Camera)',
    ne: 'क्यामेरा (Camera)',
    en: 'Camera Capture'
  };

  function getCameraLabel() {
    var lang = (document.documentElement.getAttribute('lang') || window.currentLang || 'ur').slice(0, 2).toLowerCase();
    return CAMERA_LABELS[lang] || CAMERA_LABELS.ur;
  }

  function getCameraTitle() {
    var lang = (document.documentElement.getAttribute('lang') || window.currentLang || 'ur').slice(0, 2).toLowerCase();
    if (lang === 'en') return 'Take Photo Using Camera';
    if (lang === 'hi') return 'कैमरे से फोटो खींचें';
    if (lang === 'ne') return 'क्यामेराबाट फोटो खिच्नुहोस्';
    return 'کیمرے سے تصویر کھینچیں';
  }

  function isPhotoInput(input) {
    if (!input || input.type !== 'file') return false;
    if (input.dataset.mibCameraDone || input.dataset.mibCameraInput) return false;
    if (input.hasAttribute('capture')) return false;
    var accept = (input.getAttribute('accept') || '').toLowerCase();
    if (accept && accept.indexOf('image') === -1 && accept.indexOf('*') === -1) return false; // e.g. PDF only
    return true;
  }

  function forwardCapturedPhoto(cameraInput, targetInput) {
    var files = cameraInput.files;
    if (!files || !files.length || !targetInput) return;
    try {
      var dt = new DataTransfer();
      for (var i = 0; i < files.length; i++) dt.items.add(files[i]);
      targetInput.files = dt.files;
    } catch (e) {
      // Fallback: directly invoke the original change handler if present,
      // preserving its declared arguments (event / this / literal roll or reg id).
      var inline = targetInput.getAttribute('onchange') || '';
      var m = inline.match(/([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)\s*;?\s*$/);
      if (m && typeof window[m[1]] === 'function') {
        var fakeEvent = { target: cameraInput, preventDefault: function () {} };
        var args = (m[2] || '').split(',').map(function (t) {
          t = t.trim();
          if (t === 'event') return fakeEvent;
          if (t === 'this') return cameraInput;
          var q = t.match(/^'([^']*)'$/) || t.match(/^"([^"]*)"$/);
          if (q) return q[1];
          if (/^\d+$/.test(t)) return parseInt(t, 10);
          return cameraInput;
        }).filter(function (v, i, arr) { return !(i === 0 && m[2].trim() === '' || v === undefined); });
        try {
          window[m[1]].apply(null, args);
        } catch (e2) {
          console.warn('[PhotoCapture] Handler execution error:', e2);
        }
        cameraInput.value = '';
        return;
      }
    }
    targetInput.dispatchEvent(new Event('change', { bubbles: true }));
    cameraInput.value = '';
  }

  function makeCameraInput(targetInput) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.className = 'hidden';
    input.dataset.mibCameraInput = '1';
    input.addEventListener('change', function () { forwardCapturedPhoto(input, targetInput); });
    return input;
  }

  function injectForInput(input) {
    if (!isPhotoInput(input)) return;
    input.dataset.mibCameraDone = '1';

    var wrappingLabel = input.closest ? input.closest('label') : null;
    var cameraLabel = document.createElement('label');

    // Overlay-style upload labels (student photo boxes): small round badge on the photo corner.
    if (wrappingLabel && /\babsolute\b/.test(wrappingLabel.className) && /inset-0|bottom-|-bottom-/.test(wrappingLabel.className)) {
      cameraLabel.className = 'absolute bottom-1 right-1 z-20 w-6 h-6 rounded-full bg-emerald-900/90 hover:bg-emerald-800 text-gold-300 flex items-center justify-center shadow cursor-pointer border border-gold-400/70';
      cameraLabel.title = getCameraTitle();
      cameraLabel.dataset.mibCameraBtn = 'icon';
      cameraLabel.innerHTML = '<i class="fa-solid fa-camera text-[10px] pointer-events-none"></i>';
      cameraLabel.appendChild(makeCameraInput(input));
      var host = wrappingLabel.parentElement || input.parentElement;
      if (host) host.appendChild(cameraLabel);
      return;
    }

    cameraLabel.className = 'cursor-pointer px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 transition';
    cameraLabel.title = getCameraTitle();
    cameraLabel.dataset.mibCameraBtn = 'full';
    cameraLabel.innerHTML = '<i class="fa-solid fa-camera text-emerald-700 pointer-events-none"></i><span class="mib-camera-label-text pointer-events-none">' + getCameraLabel() + '</span>';
    cameraLabel.appendChild(makeCameraInput(input));

    if (wrappingLabel && wrappingLabel.parentElement) {
      wrappingLabel.parentElement.insertBefore(cameraLabel, wrappingLabel.nextSibling);
    } else if (input.parentElement) {
      input.parentElement.insertBefore(cameraLabel, input.nextSibling);
    }
  }

  function refreshLabels() {
    var txt = getCameraLabel();
    var title = getCameraTitle();
    document.querySelectorAll('[data-mib-camera-btn]').forEach(function (el) {
      el.title = title;
      var span = el.querySelector('.mib-camera-label-text');
      if (span) span.textContent = txt;
    });
  }

  function scan(root) {
    var scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('input[type="file"]').forEach(injectForInput);
  }

  function initObserver() {
    scan(document);
    if (typeof MutationObserver !== 'undefined' && document.body) {
      var observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) {
              if (node.tagName === 'INPUT') injectForInput(node);
              else scan(node);
            }
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObserver);
  } else {
    initObserver();
  }

  window.MIB_PHOTO_CAPTURE = { scan: scan, refreshLabels: refreshLabels };
})();
