/**
 * Catalog & Unified Product Service - NammaMayur Platform Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Strict Merchant-Product Relationship: Every product belongs to exactly 1 merchant.
 */

import { db, storage } from '../firebaseConfig';
import {
  collection, getDocs, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, where
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { compressAndResizeImage } from '../utils/imageOptimizer';

export const PRODUCT_TYPES = {
  FOOD: 'FOOD',
  SHOP: 'SHOP',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  GROCERY: 'GROCERY',
};

export const PRODUCT_AVAILABILITY = {
  AVAILABLE: 'Available',
  OUT_OF_STOCK: 'Out of Stock',
  DISABLED: 'Disabled',
};

export const FOOD_TYPE = {
  VEG: 'VEG',
  NON_VEG: 'NON_VEG',
  EGG: 'EGG',
  VEGAN: 'VEGAN',
  JAIN: 'JAIN',
};

/**
 * Authoritative Canonical Check: Is product/item disabled/inactive?
 * Enforced across Restaurant dishes, Local Shop products, and Grocery products.
 */
export function isItemDisabled(item) {
  if (!item) return true;
  const status = (item.status || '').toLowerCase();
  if (status === 'inactive') return true;
  if (item.isActive === false) return true;
  if (item.isEnabled === false) return true;
  if (item.availability === 'Disabled' || item.availability === PRODUCT_AVAILABILITY.DISABLED) return true;
  return false;
}

/**
 * Authoritative Canonical Check: Is product/item out of stock?
 * Inventory availability is strictly separate from catalog active/disabled state.
 */
export function isProductOutOfStock(item) {
  if (!item) return false;
  if (isItemDisabled(item)) return false; // Disabled takes precedence
  if (item.isAvailable === false) return true;
  if (item.availability === 'Out of Stock' || item.availability === PRODUCT_AVAILABILITY.OUT_OF_STOCK) return true;
  if (item.stock !== undefined && item.stock !== null && parseInt(item.stock, 10) <= 0) return true;
  return false;
}

/**
 * Authoritative Canonical Check: Can this product/item be ordered?
 */
export function isItemOrderable(item) {
  if (!item) return false;
  if (isItemDisabled(item)) return false;
  if (isProductOutOfStock(item)) return false;
  return true;
}

let localProductsStore = [];

/**
 * 1. Real-time listener for products in Firestore
 */
export function listenToProducts(callback) {
  if (!db) {
    callback(localProductsStore);
    return () => {};
  }

  try {
    const colRef = collection(db, 'products');
    const unsubscribe = onSnapshot(colRef, (snap) => {
      const products = snap.docs.map(docSnap => ({
        id: docSnap.id,
        productId: docSnap.id,
        ...docSnap.data(),
      }));
      products.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      localProductsStore = products;
      callback(products);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Catalog listener notice:', err?.message);
      callback(localProductsStore);
    });
    return unsubscribe;
  } catch (err) {
    console.warn('[NammaMayur Firebase] Catalog listener error:', err?.message);
    callback(localProductsStore);
    return () => {};
  }
}

/**
 * 1b. Real-time listener for products belonging to a specific merchant
 */
export function listenToProductsByMerchant(merchantId, callback) {
  if (!db || !merchantId) {
    const filtered = localProductsStore.filter(p => p.merchantId === merchantId);
    callback(filtered);
    return () => {};
  }

  try {
    const q = query(collection(db, 'products'), where('merchantId', '==', merchantId));
    const unsubscribe = onSnapshot(q, (snap) => {
      const products = snap.docs.map(docSnap => ({
        id: docSnap.id,
        productId: docSnap.id,
        ...docSnap.data(),
      }));
      products.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      callback(products);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Merchant products listener notice:', err?.message);
      const filtered = localProductsStore.filter(p => p.merchantId === merchantId);
      callback(filtered);
    });
    return unsubscribe;
  } catch (err) {
    console.warn('[NammaMayur Firebase] Merchant products listener error:', err?.message);
    callback([]);
    return () => {};
  }
}

/**
 * 2. Fetch products with optional merchantId and productType filtering
 */
export async function getProducts(merchantId = null, productType = null) {
  if (!db) {
    let filtered = localProductsStore;
    if (merchantId) filtered = filtered.filter(p => p.merchantId === merchantId);
    if (productType) filtered = filtered.filter(p => p.productType === productType);
    return filtered;
  }

  try {
    const colRef = collection(db, 'products');
    let q = colRef;
    if (merchantId && productType) {
      q = query(colRef, where('merchantId', '==', merchantId), where('productType', '==', productType));
    } else if (merchantId) {
      q = query(colRef, where('merchantId', '==', merchantId));
    } else if (productType) {
      q = query(colRef, where('productType', '==', productType));
    }

    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map(d => ({ id: d.id, productId: d.id, ...d.data() }));
  } catch (err) {
    console.warn('[NammaMayur Firebase] getProducts notice:', err?.message);
    return localProductsStore;
  }
}

/**
 * 3. Fetch all products belonging to a specific merchant
 */
export async function getProductsByMerchant(merchantId) {
  return getProducts(merchantId, null);
}

/**
 * 4. Check if any products exist for a merchant
 */
export async function hasProductsForMerchant(merchantId) {
  const list = await getProducts(merchantId);
  return list.length > 0;
}

/**
 * 5. Create a new Product in Catalog with strict merchant scoping
 */
export async function createProduct(productData) {
  const newId = productData.id || `prod_${Date.now()}`;
  const now = new Date().toISOString();

  const isFood = productData.productType === PRODUCT_TYPES.FOOD;
  const priceNum = parseFloat(productData.price) || 0;
  const discNum = parseFloat(productData.discount) || 0;
  const mrpNum = parseFloat(productData.mrp || productData.originalPrice) || (discNum > 0 ? Math.round(priceNum / (1 - (discNum / 100))) : priceNum);
  const finalPrice = productData.finalPrice ? parseFloat(productData.finalPrice) : (discNum > 0 ? (priceNum - (priceNum * (discNum / 100))) : priceNum);

  const productRecord = {
    id: newId,
    productId: newId,
    merchantId: productData.merchantId || '',
    merchantName: productData.merchantName || 'Merchant Store',
    productType: productData.productType || PRODUCT_TYPES.SHOP,
    name: productData.name || 'New Product',
    category: productData.category || 'General',
    description: productData.description || '',
    price: priceNum,
    mrp: mrpNum,
    originalPrice: mrpNum,
    discount: discNum,
    finalPrice: Math.round(finalPrice),
    image: productData.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=60',
    availability: productData.availability || PRODUCT_AVAILABILITY.AVAILABLE,
    isAvailable: productData.availability === PRODUCT_AVAILABILITY.AVAILABLE,
    stock: parseInt(productData.stock, 10) || 100,
    unit: productData.unit || productData.portion || '1 Unit',
    status: productData.status || (productData.isActive === false ? 'inactive' : 'active'),
    isActive: productData.isActive !== undefined ? productData.isActive : (productData.status !== 'inactive'),
    createdAt: now,
    updatedAt: now,
  };

  // FOOD product type: includes foodType (VEG / NON_VEG / EGG) and preparationTime
  if (isFood) {
    productRecord.foodType = productData.foodType || FOOD_TYPE.VEG;
    productRecord.preparationTime = productData.preparationTime || '20 min';
  }

  localProductsStore.unshift(productRecord);

  if (db) {
    try {
      await setDoc(doc(db, 'products', newId), productRecord);
    } catch (err) {
      console.warn('[NammaMayur Firebase] createProduct write notice:', err?.message);
    }
  }

  return productRecord;
}

/**
 * 6. Update Product details
 */
export async function updateProduct(id, updateFields) {
  const index = localProductsStore.findIndex(p => p.id === id);
  const now = new Date().toISOString();
  const existing = index !== -1 ? localProductsStore[index] : {};

  const cleanUpdates = { ...updateFields, updatedAt: now };

  if (cleanUpdates.price !== undefined || cleanUpdates.discount !== undefined || cleanUpdates.mrp !== undefined || cleanUpdates.originalPrice !== undefined) {
    const priceNum = cleanUpdates.price !== undefined ? parseFloat(cleanUpdates.price) || 0 : (existing.price || 0);
    const discNum = cleanUpdates.discount !== undefined ? parseFloat(cleanUpdates.discount) || 0 : (existing.discount || 0);
    const mrpNum = cleanUpdates.mrp !== undefined ? parseFloat(cleanUpdates.mrp) : (cleanUpdates.originalPrice !== undefined ? parseFloat(cleanUpdates.originalPrice) : (existing.mrp || existing.originalPrice || priceNum));
    cleanUpdates.price = priceNum;
    cleanUpdates.discount = discNum;
    cleanUpdates.mrp = mrpNum;
    cleanUpdates.originalPrice = mrpNum;
    cleanUpdates.finalPrice = Math.round(cleanUpdates.finalPrice !== undefined ? parseFloat(cleanUpdates.finalPrice) : (discNum > 0 ? (priceNum - (priceNum * (discNum / 100))) : priceNum));
  }

  if (cleanUpdates.availability !== undefined) {
    cleanUpdates.isAvailable = cleanUpdates.availability === PRODUCT_AVAILABILITY.AVAILABLE;
  }

  if (cleanUpdates.status !== undefined) {
    cleanUpdates.isActive = cleanUpdates.status !== 'inactive';
  } else if (cleanUpdates.isActive !== undefined) {
    cleanUpdates.status = cleanUpdates.isActive ? 'active' : 'inactive';
  }

  if (index !== -1) {
    localProductsStore[index] = {
      ...localProductsStore[index],
      ...cleanUpdates,
    };
  }

  if (db) {
    try {
      await updateDoc(doc(db, 'products', id), cleanUpdates);
    } catch (err) {
      console.error('[NammaMayur Firebase] updateProduct error:', err?.message);
      throw err;
    }
  }
}

/**
 * 7. Toggle Product Visibility (Enable / Disable for Customer Menu)
 */
export async function toggleProductStatus(id, isActive) {
  const status = isActive ? 'active' : 'inactive';
  return updateProduct(id, { status, isActive });
}

/**
 * 8. Toggle Product Inventory Availability (In Stock / Out of Stock)
 */
export async function toggleProductAvailability(id, isAvailable) {
  const availability = isAvailable ? PRODUCT_AVAILABILITY.AVAILABLE : PRODUCT_AVAILABILITY.OUT_OF_STOCK;
  return updateProduct(id, { availability, isAvailable });
}

/**
 * 8. Update Product Stock
 */
export async function updateProductStock(id, newStock) {
  const stockNum = parseInt(newStock, 10) || 0;
  const isAvailable = stockNum > 0;
  const availability = stockNum > 0 ? PRODUCT_AVAILABILITY.AVAILABLE : PRODUCT_AVAILABILITY.OUT_OF_STOCK;
  return updateProduct(id, { stock: stockNum, isAvailable, availability });
}

/**
 * 9. Delete Product
 */
export async function deleteProduct(id) {
  const index = localProductsStore.findIndex(p => p.id === id);
  if (index !== -1) {
    localProductsStore.splice(index, 1);
  }

  if (db) {
    try {
      await deleteDoc(doc(db, 'products', id));
    } catch (err) {
      console.warn('[NammaMayur Firebase] deleteProduct notice:', err?.message);
    }
  }
}

/**
 * 10. Upload and compress product image to Firebase Storage
 */
export async function uploadProductImage(fileOrBlob, identifier = 'prod') {
  if (!fileOrBlob) return null;
  try {
    // 1. Compress image first for maximum loading speed (600x600, quality 0.75)
    let compressed = fileOrBlob;
    if (typeof compressAndResizeImage === 'function') {
      try {
        compressed = await compressAndResizeImage(fileOrBlob, 600, 600, 0.75);
      } catch (cErr) {
        console.warn('[CatalogService] Compression notice:', cErr?.message);
      }
    }

    // 2. Upload to Firebase Storage products path
    if (storage) {
      try {
        const cleanId = String(identifier).replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${cleanId}_${Date.now()}.jpg`;
        const storageRef = ref(storage, `products/${fileName}`);

        if (typeof compressed === 'string' && compressed.startsWith('data:')) {
          const res = await fetch(compressed);
          const blob = await res.blob();
          await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
          const downloadUrl = await getDownloadURL(storageRef);
          return downloadUrl;
        } else if (fileOrBlob instanceof Blob || fileOrBlob instanceof File) {
          await uploadBytes(storageRef, fileOrBlob, { contentType: fileOrBlob.type || 'image/jpeg' });
          const downloadUrl = await getDownloadURL(storageRef);
          return downloadUrl;
        }
      } catch (storageErr) {
        console.warn('[CatalogService] Storage upload notice, using compressed image fallback:', storageErr?.message);
        if (typeof compressed === 'string') return compressed;
      }
    }

    return typeof compressed === 'string' ? compressed : null;
  } catch (err) {
    console.error('[CatalogService] uploadProductImage error:', err);
    throw err;
  }
}

