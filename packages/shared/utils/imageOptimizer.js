/**
 * Ultra-Fast CDN Image Optimization, Dimension Presets & Client Compression Pipeline
 */

const DEFAULT_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=300&q=60';

const IMAGE_PRESETS = {
  THUMBNAIL: { maxWidth: 200, maxHeight: 200, quality: 0.7, label: 'Thumbnail (200x200)' },
  PRODUCT: { maxWidth: 600, maxHeight: 600, quality: 0.75, label: 'Product (600x600)' },
  MERCHANT: { maxWidth: 800, maxHeight: 600, quality: 0.75, label: 'Merchant / Restaurant (800x600)' },
  BANNER: { maxWidth: 1200, maxHeight: 500, quality: 0.8, label: 'Banner (1200x500)' },
  POPUP_AD: { maxWidth: 800, maxHeight: 800, quality: 0.8, label: 'Popup Ad (800x800)' },
  PROFILE: { maxWidth: 300, maxHeight: 300, quality: 0.75, label: 'Profile / Avatar (300x300)' },
  DOCUMENT: { maxWidth: 1200, maxHeight: 1200, quality: 0.75, label: 'Document / Proof (1200x1200)' },
};

/**
 * 1. High-Performance CDN URL Converter (Ultra-fast JPGs / WebP)
 */
function getOptimizedImageUrl(input, options = {}, qualityArg) {
  let width = 300;
  let quality = 65;

  if (typeof options === 'number') {
    width = options;
    if (typeof qualityArg === 'number') {
      quality = qualityArg;
    }
  } else if (typeof options === 'object' && options !== null) {
    if (options.width) width = options.width;
    if (options.quality) quality = options.quality;
  }

  if (!input) return DEFAULT_FALLBACK_IMAGE;

  // Extract URL string if an object or React Native source was passed
  let url = input;
  if (typeof input === 'object') {
    if (typeof input?.uri === 'string' && input.uri.trim().length > 0) {
      url = input.uri;
    } else if (typeof input?.default === 'string' && input.default.trim().length > 0) {
      url = input.default;
    } else {
      return DEFAULT_FALLBACK_IMAGE;
    }
  }

  if (typeof url !== 'string' || url.trim().length === 0) {
    return DEFAULT_FALLBACK_IMAGE;
  }

  // If it's already compressed base64 data URL or blob URL
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Optimize Unsplash images with CDN parameters
  if (url.includes('unsplash.com')) {
    const baseUrl = url.split('?')[0];
    return `${baseUrl}?auto=format&fit=crop&w=${width}&q=${quality}&fm=jpg`;
  }

  // Optimize Cloudinary images
  if (url.includes('cloudinary.com')) {
    return url.replace('/upload/', `/upload/w_${width},q_${quality},f_auto/`);
  }

  return url;
}

/**
 * Convert base64 data URL to Blob for native upload
 */
function dataUrlToBlob(dataUrl) {
  if (typeof window === 'undefined' || typeof atob === 'undefined') return null;
  try {
    const arr = dataUrl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch (e) {
    console.warn('[dataUrlToBlob] conversion error:', e?.message);
    return null;
  }
}

/**
 * 2. Client-Side Image Resizing & Compression Engine (HTML5 Canvas)
 */
function compressAndResizeImage(fileOrUri, maxWidth = 800, maxHeight = 800, quality = 0.75) {
  return new Promise((resolve, reject) => {
    if (typeof document !== 'undefined' && typeof window !== 'undefined' && window.Image) {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        let { width, height } = img;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof fileOrUri === 'string' ? fileOrUri : '');
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };

      img.onerror = (err) => {
        console.warn('[compressAndResizeImage] Canvas load fallback:', err);
        if (typeof fileOrUri === 'string') resolve(fileOrUri);
        else resolve('');
      };

      if (typeof fileOrUri === 'string') {
        img.src = fileOrUri;
      } else if (fileOrUri instanceof Blob || (typeof File !== 'undefined' && fileOrUri instanceof File)) {
        const reader = new FileReader();
        reader.onload = (e) => { img.src = e.target.result; };
        reader.onerror = reject;
        reader.readAsDataURL(fileOrUri);
      } else {
        resolve(fileOrUri);
      }
    } else {
      resolve(fileOrUri);
    }
  });
}

/**
 * Compress image using a standard preset
 */
async function compressImageWithPreset(fileOrUri, presetKey = 'PRODUCT') {
  const preset = IMAGE_PRESETS[presetKey] || IMAGE_PRESETS.PRODUCT;
  return compressAndResizeImage(fileOrUri, preset.maxWidth, preset.maxHeight, preset.quality);
}

module.exports = {
  DEFAULT_FALLBACK_IMAGE,
  IMAGE_PRESETS,
  getOptimizedImageUrl,
  dataUrlToBlob,
  compressAndResizeImage,
  compressImageWithPreset,
};
