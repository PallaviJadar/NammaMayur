/**
 * Universal Image Upload Service with Client Compression and Firebase Storage Pipeline
 * Dual ESM & CommonJS compatible
 */

let PlatformModule = null;
try {
  PlatformModule = require('react-native').Platform;
} catch (e) {}

let ImagePicker = null;
try {
  ImagePicker = require('expo-image-picker');
} catch (e) {}

let storage = null;
try {
  const firebaseConfig = require('../firebaseConfig');
  storage = firebaseConfig.storage;
} catch (e) {}

let ref, uploadBytes, uploadBytesResumable, uploadString, getDownloadURL;
try {
  const firebaseStorage = require('firebase/storage');
  ref = firebaseStorage.ref;
  uploadBytes = firebaseStorage.uploadBytes;
  uploadBytesResumable = firebaseStorage.uploadBytesResumable;
  uploadString = firebaseStorage.uploadString;
  getDownloadURL = firebaseStorage.getDownloadURL;
} catch (e) {}

let compressImageWithPreset, dataUrlToBlob, IMAGE_PRESETS;
try {
  const optimizer = require('../utils/imageOptimizer');
  compressImageWithPreset = optimizer.compressImageWithPreset;
  dataUrlToBlob = optimizer.dataUrlToBlob;
  IMAGE_PRESETS = optimizer.IMAGE_PRESETS;
} catch (e) {
  IMAGE_PRESETS = {
    BANNER: { maxWidth: 1200, maxHeight: 500, quality: 0.8, label: 'Banner (1200x500)' },
    PRODUCT: { maxWidth: 600, maxHeight: 600, quality: 0.75, label: 'Product (600x600)' },
    MERCHANT: { maxWidth: 800, maxHeight: 600, quality: 0.75, label: 'Merchant / Restaurant (800x600)' },
  };
}

/**
 * Universal Cross-Platform Image Picker
 * Works seamlessly on React Native (Android APK & iOS) and React Native Web.
 *
 * @param {Object} [options]
 * @param {boolean} [options.allowsEditing=false]
 * @param {Array<number>} [options.aspect]
 * @param {number} [options.quality=0.8]
 * @param {number} [options.maxSizeBytes=10485760] (10MB limit)
 * @returns {Promise<{ uri: string, base64: string, dataUrl: string, name: string, fileSize?: number, width?: number, height?: number, mimeType: string, file?: any } | null>}
 */
async function pickImage(options = {}) {
  const isWeb = PlatformModule
    ? PlatformModule.OS === 'web'
    : (typeof window !== 'undefined' && typeof document !== 'undefined');
  const quality = options.quality ?? 0.8;
  const allowsEditing = Boolean(options.allowsEditing);
  const maxSizeBytes = options.maxSizeBytes || 10 * 1024 * 1024;

  if (isWeb && typeof document !== 'undefined') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/jpg,image/webp,image/*';
      input.onchange = (e) => {
        const file = e.target?.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        if (file.size > maxSizeBytes) {
          console.warn('[pickImage] File exceeds max size limit:', file.size);
        }
        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = event.target?.result;
          const mimeType = file.type || 'image/jpeg';
          const base64 = typeof dataUrl === 'string' && dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
          resolve({
            uri: dataUrl,
            dataUrl,
            base64,
            name: file.name || `image_${Date.now()}.jpg`,
            fileSize: file.size,
            mimeType,
            file,
          });
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      };
      input.click();
    });
  }

  // Native Android / iOS via expo-image-picker
  try {
    const picker = ImagePicker || require('expo-image-picker');
    if (!picker) {
      throw new Error('Image picker native module is not available.');
    }

    if (typeof picker.requestMediaLibraryPermissionsAsync === 'function') {
      const perm = await picker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted && perm.status !== 'granted') {
        throw new Error('Permission to access photos was denied.');
      }
    }

    const pickerOptions = {
      mediaTypes: picker.MediaTypeOptions ? picker.MediaTypeOptions.Images : ['images'],
      allowsEditing,
      quality,
      base64: true,
    };
    if (options.aspect && Array.isArray(options.aspect) && options.aspect.length === 2) {
      pickerOptions.aspect = options.aspect;
    }

    const result = await picker.launchImageLibraryAsync(pickerOptions);
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    const mimeType = asset.mimeType || 'image/jpeg';
    const dataUrl = asset.base64
      ? `data:${mimeType};base64,${asset.base64}`
      : asset.uri;

    return {
      uri: asset.uri,
      dataUrl,
      base64: asset.base64 || '',
      name: asset.fileName || `image_${Date.now()}.jpg`,
      fileSize: asset.fileSize,
      width: asset.width,
      height: asset.height,
      mimeType,
    };
  } catch (err) {
    console.error('[pickImage Native Error]:', err);
    throw err;
  }
}

/**
 * Universal Image Upload Service with Client Compression and Firebase Storage Pipeline
 *
 * @param {Object} options
 * @param {File|Blob|string} options.fileOrUri - Image File, Blob, or Data/Blob URI
 * @param {string} options.folder - Destination storage folder ('products', 'merchants', 'banners', 'popupAds', 'offers', 'restaurants', 'classifieds')
 * @param {string} options.presetKey - One of IMAGE_PRESETS keys ('THUMBNAIL', 'PRODUCT', 'MERCHANT', 'BANNER', 'POPUP_AD', 'PROFILE', 'DOCUMENT')
 * @param {string} [options.fileName] - Optional custom filename prefix
 * @param {Function} [options.onProgress] - Optional progress callback (0-100)
 * @returns {Promise<{ url: string, storagePath: string|null, isStorageUrl: boolean }>}
 */
async function uploadOptimizedImage({
  fileOrUri,
  folder = 'products',
  presetKey = 'PRODUCT',
  fileName = 'asset',
  onProgress = null,
}) {
  if (!fileOrUri) {
    throw new Error('No image file or URI provided for upload.');
  }

  // 1. If it is already an HTTPS cloud URL, keep it
  if (
    typeof fileOrUri === 'string' &&
    (fileOrUri.startsWith('http://') || fileOrUri.startsWith('https://')) &&
    !fileOrUri.startsWith('data:') &&
    !fileOrUri.startsWith('blob:')
  ) {
    if (typeof onProgress === 'function') onProgress(100);
    return {
      url: fileOrUri,
      storagePath: null,
      isStorageUrl: true,
    };
  }

  // 2. Client-Side Pre-Upload Compression based on preset
  if (typeof onProgress === 'function') onProgress(15);
  let compressedDataUrl;
  try {
    if (typeof compressImageWithPreset === 'function') {
      compressedDataUrl = await compressImageWithPreset(fileOrUri, presetKey);
    } else {
      compressedDataUrl = typeof fileOrUri === 'string' ? fileOrUri : '';
    }
    if (typeof onProgress === 'function') onProgress(35);
  } catch (compErr) {
    console.warn('[imageUploadService] Compression fallback:', compErr?.message);
    compressedDataUrl = typeof fileOrUri === 'string' ? fileOrUri : '';
  }

  // 3. Attempt Firebase Storage upload if available
  if (storage && compressedDataUrl && typeof compressedDataUrl === 'string' && compressedDataUrl.startsWith('data:')) {
    try {
      if (ref) {
        const cleanFolder = folder.replace(/^\/+|\/+$/g, '');
        const cleanName = (fileName || 'img').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
        const storagePath = `${cleanFolder}/${cleanName}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
        const storageRef = ref(storage, storagePath);

        const mimeMatch = compressedDataUrl.match(/:(.*?);/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

        if (typeof uploadString === 'function') {
          await uploadString(storageRef, compressedDataUrl, 'data_url', {
            contentType: mimeType,
            customMetadata: {
              preset: presetKey,
              uploadedAt: new Date().toISOString(),
            },
          });
        } else {
          let blob = typeof dataUrlToBlob === 'function' ? dataUrlToBlob(compressedDataUrl) : null;
          if (!blob && typeof fetch === 'function') {
            const resp = await fetch(compressedDataUrl);
            blob = await resp.blob();
          }

          if (blob && typeof uploadBytesResumable === 'function') {
            const uploadTask = uploadBytesResumable(storageRef, blob, {
              contentType: mimeType,
              customMetadata: {
                preset: presetKey,
                uploadedAt: new Date().toISOString(),
              },
            });

            await new Promise((resolve, reject) => {
              uploadTask.on(
                'state_changed',
                (snapshot) => {
                  if (snapshot.totalBytes > 0) {
                    const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 60) + 35;
                    if (typeof onProgress === 'function') onProgress(Math.min(pct, 95));
                  }
                },
                (err) => reject(err),
                () => resolve()
              );
            });
          } else if (blob && typeof uploadBytes === 'function') {
            await uploadBytes(storageRef, blob, {
              contentType: mimeType,
              customMetadata: {
                preset: presetKey,
                uploadedAt: new Date().toISOString(),
              },
            });
          }
        }

        if (typeof onProgress === 'function') onProgress(98);
        const downloadUrl = typeof getDownloadURL === 'function' ? await getDownloadURL(storageRef) : storagePath;
        if (typeof onProgress === 'function') onProgress(100);

        return {
          url: downloadUrl,
          storagePath,
          isStorageUrl: true,
        };
      }
    } catch (storageErr) {
      console.warn('[imageUploadService] Storage upload failed, falling back to data URL:', storageErr?.message);
    }
  }

  if (typeof onProgress === 'function') onProgress(100);
  // Fallback to high-quality compressed data URL
  return {
    url: compressedDataUrl || (typeof fileOrUri === 'string' ? fileOrUri : ''),
    storagePath: null,
    isStorageUrl: false,
  };
}

module.exports = {
  pickImage,
  uploadOptimizedImage,
  IMAGE_PRESETS,
};
