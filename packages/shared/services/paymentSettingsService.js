/**
 * Payment Settings & Manual UPI Verification Engine - NammaMayur Platform
 * 100% Realtime Firestore Integration (Doc: settings/payment_{serviceKey} & paymentSettings/{serviceKey})
 * Authoritative, Service-Wise, Real-Time Payment Control across all 6 services:
 * 1. Food Delivery (food_delivery / FOOD_ORDER)
 * 2. Local Shops (local_shops / SHOP_ORDER)
 * 3. Grocery (grocery / GROCERY_REQUEST)
 * 4. Meat & Eggs (meat_eggs / MEAT_AND_EGGS)
 * 5. Taxi & Rides (taxi_rides / RIDE_BOOKING)
 * 6. Pickup & Drop (pickup_drop / PICKUP_DROP)
 */

import { db, storage, auth } from '../firebaseConfig';
import {
  doc, setDoc, getDoc, getDocs, updateDoc, onSnapshot, collection
} from 'firebase/firestore';
import {
  ref as storageRefFunc,
  uploadString,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

export const PAYMENT_SERVICE_KEYS = {
  FOOD_DELIVERY: 'food_delivery',
  LOCAL_SHOPS: 'local_shops',
  GROCERY: 'grocery',
  MEAT_EGGS: 'meat_eggs',
  TAXI_RIDES: 'taxi_rides',
  PICKUP_DROP: 'pickup_drop',
};

export const PAYMENT_SERVICES = [
  { key: PAYMENT_SERVICE_KEYS.FOOD_DELIVERY, serviceType: 'FOOD_ORDER', name: 'Food Delivery', emoji: '🍔', cashLabel: 'Cash on Delivery' },
  { key: PAYMENT_SERVICE_KEYS.LOCAL_SHOPS, serviceType: 'SHOP_ORDER', name: 'Local Shops', emoji: '🏪', cashLabel: 'Cash on Delivery' },
  { key: PAYMENT_SERVICE_KEYS.GROCERY, serviceType: 'GROCERY_REQUEST', name: 'Grocery', emoji: '🛒', cashLabel: 'Cash on Delivery' },
  { key: PAYMENT_SERVICE_KEYS.MEAT_EGGS, serviceType: 'MEAT_AND_EGGS', name: 'Chicken & Mutton', emoji: '🥩', cashLabel: 'Cash on Delivery' },
  { key: PAYMENT_SERVICE_KEYS.TAXI_RIDES, serviceType: 'RIDE_BOOKING', name: 'Taxi & Rides', emoji: '🚕', cashLabel: 'Cash on Drop' },
  { key: PAYMENT_SERVICE_KEYS.PICKUP_DROP, serviceType: 'PICKUP_DROP', name: 'Pickup & Drop', emoji: '📦', cashLabel: 'Cash on Delivery' },
];

/**
 * Normalizes any service type string, enum, or key into the canonical service key.
 */
export const normalizeServiceKey = (serviceIdentifier) => {
  if (!serviceIdentifier) return PAYMENT_SERVICE_KEYS.FOOD_DELIVERY;
  const s = String(serviceIdentifier).trim().toLowerCase();

  if (s === 'food_delivery' || s === 'food' || s === 'food_order' || s === 'restaurant' || s === 'restaurants') {
    return PAYMENT_SERVICE_KEYS.FOOD_DELIVERY;
  }
  if (s === 'local_shops' || s === 'shops' || s === 'shop' || s === 'shop_order' || s === 'store' || s === 'local_shop') {
    return PAYMENT_SERVICE_KEYS.LOCAL_SHOPS;
  }
  if (s === 'grocery' || s === 'grocery_request' || s === 'grocery_order' || s === 'personal_shopper' || s === 'groc' || s === 'custom_shopping') {
    return PAYMENT_SERVICE_KEYS.GROCERY;
  }
  if (s === 'meat_eggs' || s === 'meat_and_eggs' || s === 'meat' || s === 'eggs') {
    return PAYMENT_SERVICE_KEYS.MEAT_EGGS;
  }
  if (s === 'taxi_rides' || s === 'taxi' || s === 'ride_booking' || s === 'rides' || s === 'ride' || s === 'taxiride' || s === 'cab' || s === 'auto_ride') {
    return PAYMENT_SERVICE_KEYS.TAXI_RIDES;
  }
  if (s === 'pickup_drop' || s === 'parcel' || s === 'parcel_delivery' || s === 'courier' || s === 'pickup_and_drop') {
    return PAYMENT_SERVICE_KEYS.PICKUP_DROP;
  }

  return PAYMENT_SERVICE_KEYS.FOOD_DELIVERY;
};

/**
 * Generates the clean default payment configuration for a service
 */
export const createDefaultServiceConfig = (serviceKey) => {
  const normKey = normalizeServiceKey(serviceKey);
  const svcMeta = PAYMENT_SERVICES.find(s => s.key === normKey) || PAYMENT_SERVICES[0];
  const isTaxi = normKey === PAYMENT_SERVICE_KEYS.TAXI_RIDES;
  const defaultQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`upi://pay?pa=merchant@upi&pn=NammaMayur%20Services&cu=INR`)}`;
  const defaultInstructions = isTaxi
    ? 'Scan the QR code using any UPI app (Google Pay, PhonePe, Paytm) or pay to UPI ID before/after the ride. Show payment confirmation to driver.'
    : 'Scan the QR code using any UPI app (Google Pay, PhonePe, Paytm, BHIM) or pay to the UPI ID. Once completed, upload the payment confirmation screenshot below.';

  return {
    id: normKey,
    serviceKey: normKey,
    serviceType: svcMeta.serviceType,
    serviceName: svcMeta.name,
    upiEnabled: true,
    cashEnabled: true,
    cashOnDeliveryEnabled: !isTaxi,
    cashOnDropEnabled: isTaxi,
    manualUpiEnabled: true,
    codEnabled: true,
    upiId: 'merchant@upi',
    merchantName: 'NammaMayur Services',
    accountName: 'NammaMayur Services',
    upiQrCodeUrl: defaultQrUrl,
    qrCodeUrl: defaultQrUrl,
    qrImageUrl: defaultQrUrl,
    instructions: defaultInstructions,
    customerInstructions: defaultInstructions,
    isActive: true,
    version: 1,
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Default',
  };
};

export const DEFAULT_SERVICE_PAYMENT_CONFIGS = {
  [PAYMENT_SERVICE_KEYS.FOOD_DELIVERY]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.FOOD_DELIVERY),
  [PAYMENT_SERVICE_KEYS.LOCAL_SHOPS]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.LOCAL_SHOPS),
  [PAYMENT_SERVICE_KEYS.GROCERY]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.GROCERY),
  [PAYMENT_SERVICE_KEYS.MEAT_EGGS]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.MEAT_EGGS),
  [PAYMENT_SERVICE_KEYS.TAXI_RIDES]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.TAXI_RIDES),
  [PAYMENT_SERVICE_KEYS.PICKUP_DROP]: createDefaultServiceConfig(PAYMENT_SERVICE_KEYS.PICKUP_DROP),
};

export const DEFAULT_PAYMENT_SETTINGS = DEFAULT_SERVICE_PAYMENT_CONFIGS[PAYMENT_SERVICE_KEYS.FOOD_DELIVERY];

// In-memory cache per service
let cachedServiceConfigs = { ...DEFAULT_SERVICE_PAYMENT_CONFIGS };

/**
 * Normalizes and guarantees all required boolean flags & field synonyms exist
 */
export const normalizePaymentConfig = (data = {}, serviceKey) => {
  const normKey = normalizeServiceKey(serviceKey || data.serviceKey || data.serviceType);
  const defaultCfg = createDefaultServiceConfig(normKey);
  const isTaxi = normKey === PAYMENT_SERVICE_KEYS.TAXI_RIDES;

  const upiEnabled = data.upiEnabled !== undefined
    ? Boolean(data.upiEnabled)
    : (data.manualUpiEnabled !== undefined ? Boolean(data.manualUpiEnabled) : defaultCfg.upiEnabled);

  const cashEnabled = data.cashEnabled !== undefined
    ? Boolean(data.cashEnabled)
    : (data.cashOnDeliveryEnabled !== undefined
      ? Boolean(data.cashOnDeliveryEnabled)
      : (data.cashOnDropEnabled !== undefined
        ? Boolean(data.cashOnDropEnabled)
        : (data.codEnabled !== undefined ? Boolean(data.codEnabled) : defaultCfg.cashEnabled)));

  const upiId = (data.upiId || defaultCfg.upiId || 'merchant@upi').trim();
  const merchantName = (data.merchantName || data.accountName || defaultCfg.merchantName || 'NammaMayur Services').trim();
  const instructions = (data.customerInstructions || data.instructions || defaultCfg.instructions || '').trim();

  const upiQrCodeUrl = (
    data.upiQrCodeUrl !== undefined
      ? data.upiQrCodeUrl
      : (data.qrCodeUrl !== undefined
        ? data.qrCodeUrl
        : (data.qrImageUrl !== undefined ? data.qrImageUrl : defaultCfg.qrCodeUrl))
  ) || '';

  const finalQrUrl = upiQrCodeUrl || (upiId ? `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`upi://pay?pa=${upiId}&pn=${encodeURIComponent(merchantName)}&cu=INR`)}` : '');

  return {
    ...defaultCfg,
    ...data,
    id: normKey,
    serviceKey: normKey,
    serviceType: defaultCfg.serviceType,
    serviceName: defaultCfg.serviceName,
    upiEnabled,
    cashEnabled,
    manualUpiEnabled: upiEnabled, // backward compatibility
    codEnabled: cashEnabled, // backward compatibility
    cashOnDeliveryEnabled: !isTaxi ? cashEnabled : false,
    cashOnDropEnabled: isTaxi ? cashEnabled : false,
    upiId,
    merchantName,
    accountName: merchantName,
    instructions,
    customerInstructions: instructions,
    upiQrCodeUrl: finalQrUrl,
    qrCodeUrl: finalQrUrl,
    qrImageUrl: finalQrUrl,
    isActive: data.isActive !== false,
    version: Number(data.version) || 1,
    updatedAt: data.updatedAt || defaultCfg.updatedAt,
    updatedBy: data.updatedBy || defaultCfg.updatedBy,
  };
};

/**
 * Compresses an image data URL (Web Canvas) to max dimension 1600px, JPEG 0.8 quality
 */
export const compressImageDataUrl = async (dataUrl, maxDimension = 1600, quality = 0.8) => {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return dataUrl;
  }

  return new Promise((resolve) => {
    try {
      const img = new window.Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch (e) {
      resolve(dataUrl);
    }
  });
};

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';

/**
 * Uploads a payment screenshot to Firebase Storage and returns { downloadUrl, storagePath }
 */
export const uploadPaymentProofToStorage = async ({ imageSource, userId, orderId }) => {
  if (!imageSource) {
    throw new Error('Image source is required for payment proof upload.');
  }

  const cleanUserId = userId || 'customer';
  const cleanOrderId = orderId || ('order_' + Date.now());
  const timestamp = Date.now();
  const storagePath = `users/${cleanUserId}/paymentProofs/${cleanOrderId}_${timestamp}.jpg`;

  if (!storage) {
    throw new Error('Firebase Storage is not configured.');
  }

  const targetRef = storageRefFunc(storage, storagePath);

  // Case: Image source is already an HTTP URL (e.g. from Firebase Storage)
  if (typeof imageSource === 'string' && (imageSource.startsWith('http://') || imageSource.startsWith('https://'))) {
    return { downloadUrl: imageSource, storagePath: null };
  }

  // --- NATIVE ANDROID / IOS PLATFORM UPLOAD PIPELINE ---
  if (Platform.OS !== 'web' && FileSystem && FileSystem.uploadAsync) {
    let tempFileUri = null;
    let shouldDeleteTemp = false;
    let contentType = 'image/jpeg';

    if (typeof imageSource === 'string' && (imageSource.startsWith('file://') || imageSource.startsWith('content://'))) {
      tempFileUri = imageSource;
      if (imageSource.toLowerCase().endsWith('.png')) contentType = 'image/png';
      else if (imageSource.toLowerCase().endsWith('.webp')) contentType = 'image/webp';
    } else if (typeof imageSource === 'string' && (imageSource.startsWith('data:') || imageSource.length > 100)) {
      let base64Data = imageSource;
      if (imageSource.startsWith('data:')) {
        const matches = imageSource.match(/^data:([^;]+);base64,(.+)$/);
        if (matches) {
          contentType = matches[1] || 'image/jpeg';
          base64Data = matches[2];
        } else {
          base64Data = imageSource.substring(imageSource.indexOf(',') + 1);
        }
      }
      const ext = contentType.includes('png') ? 'png' : (contentType.includes('webp') ? 'webp' : 'jpg');
      const tempDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
      tempFileUri = `${tempDir}proof_upload_${Date.now()}.${ext}`;
      await FileSystem.writeAsStringAsync(tempFileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      shouldDeleteTemp = true;
    }

    if (tempFileUri) {
      try {
        const bucket = storage?.app?.options?.storageBucket || 'your-firebase-project-id.firebasestorage.app';
        const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(storagePath)}`;

        let idToken = null;
        try {
          if (auth?.currentUser) {
            idToken = await auth.currentUser.getIdToken(false);
          }
        } catch (tokErr) {
          console.warn('[PaymentSettingsService] Could not retrieve auth ID token:', tokErr?.message);
        }

        const uploadHeaders = {
          'Content-Type': contentType,
        };
        if (idToken) {
          uploadHeaders['Authorization'] = `Firebase ${idToken}`;
        }

        const uploadRes = await FileSystem.uploadAsync(uploadUrl, tempFileUri, {
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          headers: uploadHeaders,
        });

        if (uploadRes.status >= 200 && uploadRes.status < 300) {
          let parsed = null;
          try { parsed = JSON.parse(uploadRes.body); } catch (_) {}
          const downloadToken = parsed?.downloadTokens || parsed?.token;
          let downloadUrl = null;
          if (downloadToken) {
            downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(storagePath)}?alt=media&token=${downloadToken}`;
          } else {
            downloadUrl = await getDownloadURL(targetRef);
          }
          return { downloadUrl, storagePath };
        } else {
          throw new Error(`Storage upload failed (HTTP ${uploadRes.status}): ${uploadRes.body || 'Unknown error'}`);
        }
      } finally {
        if (shouldDeleteTemp && tempFileUri) {
          try {
            await FileSystem.deleteAsync(tempFileUri, { idempotent: true });
          } catch (_) {}
        }
      }
    }
  }

  // --- WEB / STANDARD JS PLATFORM UPLOAD PIPELINE ---
  // Case 1: Image source is a data URL (e.g. data:image/jpeg;base64,...)
  if (typeof imageSource === 'string' && (imageSource.startsWith('data:image/') || imageSource.startsWith('data:application/'))) {
    const compressed = await compressImageDataUrl(imageSource);
    const mimeType = compressed.substring(compressed.indexOf(':') + 1, compressed.indexOf(';')) || 'image/jpeg';
    await uploadString(targetRef, compressed, 'data_url', { contentType: mimeType });
    const downloadUrl = await getDownloadURL(targetRef);
    return { downloadUrl, storagePath };
  }

  // Case 2: Image source is a raw base64 string
  if (typeof imageSource === 'string' && imageSource.length > 500 && !imageSource.startsWith('http')) {
    const formattedDataUrl = `data:image/jpeg;base64,${imageSource}`;
    await uploadString(targetRef, formattedDataUrl, 'data_url', { contentType: 'image/jpeg' });
    const downloadUrl = await getDownloadURL(targetRef);
    return { downloadUrl, storagePath };
  }

  // Case 3: Image source is a File or Blob
  if (typeof Blob !== 'undefined' && imageSource instanceof Blob) {
    await uploadBytes(targetRef, imageSource, { contentType: imageSource.type || 'image/jpeg' });
    const downloadUrl = await getDownloadURL(targetRef);
    return { downloadUrl, storagePath };
  }

  throw new Error('Unsupported image source type for payment proof upload.');
};

/**
 * Uploads a service UPI QR code to Firebase Storage and returns { downloadUrl, storagePath }
 */
export const uploadPaymentQrToStorage = async ({ fileOrDataUrl, serviceKey }) => {
  const normKey = normalizeServiceKey(serviceKey);
  if (!fileOrDataUrl) {
    throw new Error('QR image file or data is required.');
  }

  // Case 1: Already an HTTPS URL
  if (typeof fileOrDataUrl === 'string' && (fileOrDataUrl.startsWith('http://') || fileOrDataUrl.startsWith('https://')) && !fileOrDataUrl.startsWith('data:') && !fileOrDataUrl.startsWith('blob:')) {
    return { downloadUrl: fileOrDataUrl, storagePath: null };
  }

  // Case 2: Use imageUploadService if available
  try {
    const { uploadOptimizedImage } = require('./imageUploadService');
    if (typeof uploadOptimizedImage === 'function') {
      const res = await uploadOptimizedImage({
        fileOrUri: fileOrDataUrl,
        folder: 'payment_qr',
        presetKey: 'PRODUCT',
        fileName: `upi_qr_${normKey}`,
      });
      return { downloadUrl: res.url, storagePath: res.storagePath };
    }
  } catch (e) {}

  if (!storage) {
    throw new Error('Firebase Storage is not configured.');
  }

  const timestamp = Date.now();
  const storagePath = `payment_qr/upi_qr_${normKey}_${timestamp}.jpg`;
  const targetRef = storageRefFunc(storage, storagePath);

  if (typeof fileOrDataUrl === 'string' && fileOrDataUrl.startsWith('data:')) {
    const compressed = await compressImageDataUrl(fileOrDataUrl, 800, 0.85);
    const mimeType = compressed.substring(compressed.indexOf(':') + 1, compressed.indexOf(';')) || 'image/jpeg';
    await uploadString(targetRef, compressed, 'data_url', { contentType: mimeType });
    const downloadUrl = await getDownloadURL(targetRef);
    return { downloadUrl, storagePath };
  } else if (typeof Blob !== 'undefined' && fileOrDataUrl instanceof Blob) {
    await uploadBytes(targetRef, fileOrDataUrl, { contentType: fileOrDataUrl.type || 'image/jpeg' });
    const downloadUrl = await getDownloadURL(targetRef);
    return { downloadUrl, storagePath };
  }

  throw new Error('Unsupported image format for QR upload.');
};

/**
 * 1. Listen to Realtime Payment Settings for a SPECIFIC service
 */
export const listenToServicePaymentSettings = (serviceKey, callback) => {
  const normKey = normalizeServiceKey(serviceKey);
  const initial = cachedServiceConfigs[normKey] || createDefaultServiceConfig(normKey);
  callback(initial);

  if (!db) return () => {};

  try {
    const serviceDocRef = doc(db, 'settings', `payment_${normKey}`);
    const unsubscribe = onSnapshot(serviceDocRef, (snap) => {
      if (snap.exists()) {
        const normalized = normalizePaymentConfig(snap.data(), normKey);
        cachedServiceConfigs[normKey] = normalized;
        callback(normalized);
      } else {
        // If food_delivery and legacy doc exists, check settings/payment
        if (normKey === PAYMENT_SERVICE_KEYS.FOOD_DELIVERY) {
          getDoc(doc(db, 'settings', 'payment')).then((legSnap) => {
            if (legSnap.exists()) {
              const normalized = normalizePaymentConfig(legSnap.data(), normKey);
              cachedServiceConfigs[normKey] = normalized;
              callback(normalized);
            } else {
              const fallback = createDefaultServiceConfig(normKey);
              cachedServiceConfigs[normKey] = fallback;
              callback(fallback);
            }
          }).catch(() => {
            const fallback = createDefaultServiceConfig(normKey);
            cachedServiceConfigs[normKey] = fallback;
            callback(fallback);
          });
        } else {
          const fallback = createDefaultServiceConfig(normKey);
          cachedServiceConfigs[normKey] = fallback;
          callback(fallback);
        }
      }
    }, (err) => {
      console.warn(`[PaymentSettings] Listener notice for ${normKey}:`, err?.message);
      callback(cachedServiceConfigs[normKey] || createDefaultServiceConfig(normKey));
    });
    return unsubscribe;
  } catch (e) {
    console.warn(`[PaymentSettings] Failed to attach listener for ${normKey}:`, e?.message);
    return () => {};
  }
};

/**
 * Backward compatible listener (defaults to food delivery)
 */
export const listenToPaymentSettings = (callback) => {
  return listenToServicePaymentSettings(PAYMENT_SERVICE_KEYS.FOOD_DELIVERY, callback);
};

/**
 * 2. Get Service Payment Settings Once
 */
export const getServicePaymentSettings = async (serviceKey) => {
  const normKey = normalizeServiceKey(serviceKey);
  if (!db) return cachedServiceConfigs[normKey] || createDefaultServiceConfig(normKey);

  try {
    const serviceDocRef = doc(db, 'settings', `payment_${normKey}`);
    const snap = await getDoc(serviceDocRef);
    if (snap.exists()) {
      const normalized = normalizePaymentConfig(snap.data(), normKey);
      cachedServiceConfigs[normKey] = normalized;
      return normalized;
    }
    // Check legacy doc for food delivery
    if (normKey === PAYMENT_SERVICE_KEYS.FOOD_DELIVERY) {
      const legSnap = await getDoc(doc(db, 'settings', 'payment'));
      if (legSnap.exists()) {
        const normalized = normalizePaymentConfig(legSnap.data(), normKey);
        cachedServiceConfigs[normKey] = normalized;
        return normalized;
      }
    }
  } catch (e) {
    console.warn(`[PaymentSettings] Fetch notice for ${normKey}:`, e?.message);
  }

  return cachedServiceConfigs[normKey] || createDefaultServiceConfig(normKey);
};

/**
 * Backward compatible getter
 */
export const getPaymentSettings = async () => {
  return getServicePaymentSettings(PAYMENT_SERVICE_KEYS.FOOD_DELIVERY);
};

/**
 * 3. Update Payment Settings for a SPECIFIC service (Admin Only)
 */
export const updateServicePaymentSettings = async (serviceKey, updates, adminContext = {}) => {
  const normKey = normalizeServiceKey(serviceKey);
  const existing = await getServicePaymentSettings(normKey);

  // Clean and validate input
  const cleanUpiId = updates.upiId !== undefined ? String(updates.upiId).trim() : existing.upiId;
  const cleanMerchant = updates.merchantName !== undefined ? String(updates.merchantName).trim() : (updates.accountName !== undefined ? String(updates.accountName).trim() : existing.merchantName);
  const cleanInstructions = updates.instructions !== undefined ? String(updates.instructions).trim() : existing.instructions;
  const isTaxi = normKey === PAYMENT_SERVICE_KEYS.TAXI_RIDES;

  const upiEnabled = updates.upiEnabled !== undefined ? Boolean(updates.upiEnabled) : (updates.manualUpiEnabled !== undefined ? Boolean(updates.manualUpiEnabled) : existing.upiEnabled);
  const cashEnabled = updates.cashEnabled !== undefined
    ? Boolean(updates.cashEnabled)
    : (updates.cashOnDeliveryEnabled !== undefined
      ? Boolean(updates.cashOnDeliveryEnabled)
      : (updates.cashOnDropEnabled !== undefined
        ? Boolean(updates.cashOnDropEnabled)
        : (updates.codEnabled !== undefined ? Boolean(updates.codEnabled) : existing.cashEnabled)));

  const now = new Date().toISOString();
  const nextVersion = (existing.version || 1) + 1;
  const adminName = adminContext?.name || adminContext?.adminName || adminContext?.updatedBy || 'Admin Operations';

  const newConfig = normalizePaymentConfig({
    ...existing,
    ...updates,
    upiEnabled,
    cashEnabled,
    upiId: cleanUpiId,
    merchantName: cleanMerchant,
    accountName: cleanMerchant,
    instructions: cleanInstructions,
    version: nextVersion,
    updatedAt: now,
    updatedBy: adminName,
  }, normKey);

  cachedServiceConfigs[normKey] = newConfig;

  if (db) {
    const serviceDocRef = doc(db, 'settings', `payment_${normKey}`);
    await setDoc(serviceDocRef, newConfig, { merge: true });

    // Try also setting in paymentSettings/{normKey} if allowed
    try {
      await setDoc(doc(db, 'paymentSettings', normKey), newConfig, { merge: true });
    } catch (e) {}

    // Also sync legacy settings/payment if updating Food Delivery for backward compatibility
    if (normKey === PAYMENT_SERVICE_KEYS.FOOD_DELIVERY) {
      try {
        await setDoc(doc(db, 'settings', 'payment'), newConfig, { merge: true });
      } catch (e) {}
    }
  }

  return newConfig;
};

/**
 * Backward compatible updater
 */
export const updatePaymentSettings = async (updates, adminContext) => {
  return updateServicePaymentSettings(PAYMENT_SERVICE_KEYS.FOOD_DELIVERY, updates, adminContext);
};

/**
 * 4. Listen to ALL Service Payment Settings (for Admin Operations)
 */
export const listenToAllPaymentSettings = (callback) => {
  callback({ ...cachedServiceConfigs });

  if (!db) return () => {};

  try {
    const unsubscribes = [];
    PAYMENT_SERVICES.forEach((svc) => {
      const docRef = doc(db, 'settings', `payment_${svc.key}`);
      const unsub = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const config = normalizePaymentConfig(snap.data(), svc.key);
          cachedServiceConfigs[svc.key] = config;
        } else if (svc.key === PAYMENT_SERVICE_KEYS.FOOD_DELIVERY) {
          getDoc(doc(db, 'settings', 'payment')).then((legSnap) => {
            if (legSnap.exists()) {
              cachedServiceConfigs[svc.key] = normalizePaymentConfig(legSnap.data(), svc.key);
              callback({ ...cachedServiceConfigs });
            }
          }).catch(() => {});
        }
        callback({ ...cachedServiceConfigs });
      }, () => {
        callback({ ...cachedServiceConfigs });
      });
      unsubscribes.push(unsub);
    });

    return () => {
      unsubscribes.forEach(u => typeof u === 'function' && u());
    };
  } catch (e) {
    console.warn('[PaymentSettings] Failed to attach all services listener:', e?.message);
    return () => {};
  }
};

/**
 * 5. Get ALL Service Payment Settings Once
 */
export const getAllPaymentSettings = async () => {
  if (!db) return { ...cachedServiceConfigs };

  try {
    const promises = PAYMENT_SERVICES.map(async (svc) => {
      const config = await getServicePaymentSettings(svc.key);
      cachedServiceConfigs[svc.key] = config;
    });
    await Promise.all(promises);
  } catch (e) {
    console.warn('[PaymentSettings] All services fetch notice:', e?.message);
  }

  return { ...cachedServiceConfigs };
};

/**
 * 6. Authoritative Backend Payment Method Validator
 * Validates selected payment method against current active configuration for the service
 */
export const validateServicePaymentMethod = async ({ serviceType, paymentMethod, customSettings = null }) => {
  const normKey = normalizeServiceKey(serviceType);
  const config = customSettings || await getServicePaymentSettings(normKey);
  const methodStr = String(paymentMethod || '').trim().toUpperCase();

  const isUpi = methodStr === 'MANUAL_UPI' || methodStr === 'UPI' || methodStr === 'ONLINE';
  const isCash = methodStr === 'COD' || methodStr === 'CASH' || methodStr === 'CASH_ON_DELIVERY' || methodStr === 'CASH_ON_DROP';

  const svcName = config.serviceName || 'this service';
  const isTaxi = normKey === PAYMENT_SERVICE_KEYS.TAXI_RIDES;
  const cashLabel = isTaxi ? 'Cash on Drop' : 'Cash on Delivery';

  if (isUpi && !config.upiEnabled) {
    throw new Error(`Cannot place order: Manual UPI payment is currently disabled for ${svcName}.`);
  }

  if (isCash && !config.cashEnabled) {
    throw new Error(`Cannot place order: ${cashLabel} is currently disabled for ${svcName}.`);
  }

  if (!isUpi && !isCash) {
    if (!config.upiEnabled && !config.cashEnabled) {
      throw new Error(`Cannot place order: No payment methods are currently available for ${svcName}.`);
    }
  }

  return { valid: true, serviceKey: normKey, config };
};

/**
 * 7. Submit Order Payment Proof (Customer)
 * Reuses existing order document with incremented paymentProofVersion
 */
export const submitOrderPaymentProof = async (orderId, proofUrl, userId = 'customer') => {
  if (!orderId || !proofUrl) {
    throw new Error('Order ID and Proof Image URL are required.');
  }

  let finalUrl = proofUrl;
  let storagePath = null;

  // If proofUrl is a raw data URL, upload to Firebase Storage first
  if (typeof proofUrl === 'string' && (proofUrl.startsWith('data:image/') || (proofUrl.length > 500 && !proofUrl.startsWith('http')))) {
    try {
      const uploadRes = await uploadPaymentProofToStorage({ imageSource: proofUrl, userId, orderId });
      finalUrl = uploadRes.downloadUrl;
      storagePath = uploadRes.storagePath;
    } catch (uploadErr) {
      console.error('[PaymentSettings] Storage upload failed:', uploadErr?.message);
      throw new Error(`Failed to upload payment proof to Storage: ${uploadErr?.message}`);
    }
  }

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  if (existing) {
    const { isTerminalOrder } = require('./orderService');
    if (isTerminalOrder(existing) || existing.status === 'cancelled' || existing.status === 'rejected') {
      throw new Error('Cannot submit payment proof for a cancelled or terminal order.');
    }
  }

  const isReplacement = existing?.paymentProofStatus === 'rejected' || existing?.paymentStatus === 'rejected' || !!existing?.paymentProofSubmittedAt;
  const currentVersion = existing?.paymentProofVersion || 1;
  const newVersion = isReplacement ? currentVersion + 1 : currentVersion;

  const now = new Date().toISOString();
  const updates = {
    paymentProofUrl: finalUrl,
    ...(storagePath ? { paymentProofStoragePath: storagePath } : {}),
    paymentProofStatus: 'submitted',
    paymentStatus: 'pending_verification',
    paymentRejectReason: null,
    cancelReason: null,
    cancellationReason: null,
    rejectionReason: null,
    recoveryState: 'payment_retry_requested',
    paymentProofVersion: newVersion,
    paymentProofSubmittedAt: now,
    paymentProofResubmittedAt: now,
    status: 'pending_admin_review',
    updatedAt: now,
    [`timeline.pending_admin_review`]: now,
  };

  if (db) {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, updates);
    } catch (e) {}
    try {
      const taxiRef = doc(db, 'taxiRides', orderId);
      await updateDoc(taxiRef, updates);
    } catch (e) {}
    try {
      const grocRef = doc(db, 'groceryRequests', orderId);
      await updateDoc(grocRef, updates);
    } catch (e) {}
  }

  try {
    const { recordOrderEvent } = require('./orderService');
    const eventName = isReplacement ? 'PAYMENT_PROOF_RESUBMITTED' : 'PAYMENT_PROOF_SUBMITTED';
    recordOrderEvent(orderId, {
      event: eventName,
      actorId: userId || 'customer',
      actorRole: 'CUSTOMER',
      source: 'CUSTOMER_APP',
      metadata: {
        proofUrl: finalUrl,
        paymentStatus: 'pending_verification',
        recoveryState: 'payment_retry_requested',
        paymentProofVersion: newVersion,
        isReplacement,
      },
      notes: `Customer submitted Manual UPI payment proof (v${newVersion}) for Admin verification.`,
    }).catch(() => {});
  } catch (e) {}

  return updates;
};

/**
 * 8. Verify Order Payment (Admin Only)
 */
export const verifyOrderPayment = async (orderId, adminId = 'admin_system', targetVersion = null) => {
  if (!orderId) throw new Error('Order ID is required');
  const now = new Date().toISOString();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  if (existing) {
    const { isTerminalOrder } = require('./orderService');
    if (isTerminalOrder(existing) || existing.status === 'cancelled' || existing.status === 'rejected') {
      throw new Error('Cannot verify payment for a cancelled or terminal order.');
    }
    // Prevent stale verification if customer already submitted a newer replacement proof
    if (targetVersion !== null && typeof targetVersion === 'number' && existing.paymentProofVersion > targetVersion) {
      throw new Error(`A newer payment proof (v${existing.paymentProofVersion}) has been submitted. Please review the latest screenshot.`);
    }
  }

  const verifiedVersion = existing?.paymentProofVersion || 1;
  const updates = {
    paymentStatus: 'verified',
    paymentProofStatus: 'verified',
    verifiedBy: adminId,
    verifiedAt: now,
    paymentVerifiedAt: now,
    paymentVerifiedBy: adminId,
    paymentProofVerifiedVersion: verifiedVersion,
    paymentRejectReason: null,
    updatedAt: now,
  };

  if (db) {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, updates);
    } catch (e) {}
    try {
      const taxiRef = doc(db, 'taxiRides', orderId);
      await updateDoc(taxiRef, updates);
    } catch (e) {}
    try {
      const grocRef = doc(db, 'groceryRequests', orderId);
      await updateDoc(grocRef, updates);
    } catch (e) {}
  }

  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(orderId, {
      event: 'PAYMENT_VERIFIED',
      actorId: adminId,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: { paymentStatus: 'verified', verifiedAt: now, paymentProofVersion: verifiedVersion },
      notes: `Admin (${adminId}) verified customer Manual UPI payment proof (v${verifiedVersion}).`,
    }).catch(() => {});
  } catch (e) {}

  return updates;
};

/**
 * 9. Reject Order Payment (Admin Only)
 */
export const rejectOrderPayment = async (orderId, reason = 'Invalid or unreadable screenshot', adminId = 'admin_system', targetVersion = null) => {
  if (!orderId) throw new Error('Order ID is required');
  const now = new Date().toISOString();
  const cleanReason = (reason || 'Invalid or unreadable screenshot').trim();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  if (existing) {
    const { isTerminalOrder } = require('./orderService');
    if (isTerminalOrder(existing) || existing.status === 'cancelled' || existing.status === 'rejected') {
      throw new Error('Cannot reject payment proof for a cancelled or terminal order.');
    }

    const isRide = existing.serviceType === 'RIDE_BOOKING' || (!!existing.pickupAddress && !!existing.dropAddress);
    if (isRide) {
      const { cancelTaxiRideByAdmin } = require('./taxiService');
      return cancelTaxiRideByAdmin(orderId, cleanReason, adminId, 'Admin Operations');
    }
  }

  // Prevent stale rejection if customer already submitted a newer replacement proof
  if (existing && targetVersion !== null && typeof targetVersion === 'number' && existing.paymentProofVersion > targetVersion) {
    throw new Error(`A newer payment proof (v${existing.paymentProofVersion}) has already been submitted by the customer.`);
  }

  const currentVersion = existing?.paymentProofVersion || 1;
  const previousStatus = existing?.status || 'pending_admin_review';

  // Keep order in non-terminal review state so customer can re-upload replacement proof
  const updates = {
    paymentStatus: 'rejected',
    paymentProofStatus: 'rejected',
    paymentRejectReason: cleanReason,
    paymentRejectedAt: now,
    paymentRejectedBy: adminId,
    paymentProofRejectedAt: now,
    paymentProofRejectedBy: adminId,
    paymentProofReviewedVersion: currentVersion,
    status: 'pending_admin_review',
    updatedAt: now,
  };

  if (db) {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, updates);
    } catch (e) {}
    try {
      const taxiRef = doc(db, 'taxiRides', orderId);
      await updateDoc(taxiRef, updates);
    } catch (e) {}
    try {
      const grocRef = doc(db, 'groceryRequests', orderId);
      await updateDoc(grocRef, updates);
    } catch (e) {}
  }

  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(orderId, {
      event: 'PAYMENT_PROOF_REJECTED',
      previousStatus,
      newStatus: 'pending_admin_review',
      actorId: adminId,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: {
        paymentStatus: 'rejected',
        reason: cleanReason,
        paymentProofVersion: currentVersion,
      },
      notes: `Admin (${adminId}) rejected payment proof (v${currentVersion}): ${cleanReason}. Customer can upload replacement proof.`,
    }).catch(() => {});
  } catch (e) {}

  return updates;
};

if (typeof exports !== 'undefined') {
  try {
    Object.assign(exports, {
      PAYMENT_SERVICE_KEYS,
      PAYMENT_SERVICES,
      normalizeServiceKey,
      createDefaultServiceConfig,
      DEFAULT_SERVICE_PAYMENT_CONFIGS,
      DEFAULT_PAYMENT_SETTINGS,
      normalizePaymentConfig,
      compressImageDataUrl,
      uploadPaymentProofToStorage,
      uploadPaymentQrToStorage,
      listenToServicePaymentSettings,
      listenToPaymentSettings,
      getServicePaymentSettings,
      getPaymentSettings,
      updateServicePaymentSettings,
      updatePaymentSettings,
      listenToAllPaymentSettings,
      getAllPaymentSettings,
      validateServicePaymentMethod,
      submitOrderPaymentProof,
      verifyOrderPayment,
      rejectOrderPayment,
    });
  } catch (e) {}
}
