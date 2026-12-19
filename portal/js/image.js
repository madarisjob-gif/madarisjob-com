/* Client-side WebP image compression. Keeps uploads light and fast. */
(function (w) {
  'use strict';

  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  async function toWebP(file, maxSize, quality) {
    if (!file) return '';
    maxSize = maxSize || 1280;
    quality = quality || 0.8;
    if (!/^image\//.test(file.type)) {
      // Non-image documents are returned as a data URL; for production use
      // Supabase Storage instead of embedding large files in a text column.
      return readAsDataURL(file);
    }
    var src = await readAsDataURL(file);
    var img = await loadImage(src);
    var ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', quality);
  }

  w.ImageTools = { toWebP: toWebP };
})(window);
