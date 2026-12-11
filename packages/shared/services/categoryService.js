/**
 * Category Service - NammaMayur Platform Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Zero Mock Data Fallbacks
 */

let db = null;
let isFirebaseConfigured = false;
let firestore = null;

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db;
  isFirebaseConfigured = fbConfig.isFirebaseConfigured !== false;
  firestore = require('firebase/firestore');
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

function setCategoryServiceDb(customDb) {
  if (customDb) {
    db = customDb;
    isFirebaseConfigured = true;
  }
}

const {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
} = firestore || {};

let sanitizeFirestoreDocument = (val) => {
  if (!val || typeof val !== 'object') return val;
  const clean = {};
  for (const [k, v] of Object.entries(val)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
};

try {
  const sanitizer = require('./firestoreSanitizer');
  const extSanitizer = sanitizer?.sanitizeFirestoreDocument || sanitizer?.default?.sanitizeFirestoreDocument;
  if (typeof extSanitizer === 'function') {
    sanitizeFirestoreDocument = extSanitizer;
  }
} catch (e) {}

/**
 * Get all active food categories from Firestore
 */
async function getFoodCategories() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(collection(db, 'foodCategories'), orderBy('displayOrder', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching food categories:', error?.message);
    return [];
  }
}

/**
 * Realtime listener for food categories
 */
function listenToFoodCategories(callback) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, 'foodCategories'), orderBy('displayOrder', 'asc'));
    return onSnapshot(q, (snap) => {
      const results = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(results);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Food categories listener notice:', err?.message);
      callback([]);
    });
  } catch (e) {
    callback([]);
    return () => {};
  }
}

/**
 * Get all active classified categories from Firestore
 */
async function getClassifiedCategories() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(collection(db, 'classifiedCategories'), orderBy('displayOrder', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching classified categories:', error?.message);
    return [];
  }
}

/**
 * Add a new food category (Admin)
 */
async function addFoodCategory(categoryData) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase is not configured');
  const payload = sanitizeFirestoreDocument({
    ...categoryData,
    name: categoryData.name || 'New Category',
    description: categoryData.description || '',
    image: categoryData.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300',
    displayOrder: parseInt(categoryData.displayOrder, 10) || 0,
    isActive: categoryData.isActive !== false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const docRef = await addDoc(collection(db, 'foodCategories'), payload);
  return docRef.id;
}

/**
 * Update food category details (Admin)
 */
async function updateFoodCategory(categoryId, updateFields) {
  if (!isFirebaseConfigured || !db || !categoryId) return;
  const payload = sanitizeFirestoreDocument({
    ...updateFields,
    updatedAt: new Date().toISOString(),
  });
  await updateDoc(doc(db, 'foodCategories', categoryId), payload);
}

/**
 * Delete a food category safely with item-usage check (Admin)
 */
async function deleteFoodCategory(categoryId, categoryName) {
  if (!isFirebaseConfigured || !db || !categoryId) return;
  
  if (categoryName) {
    try {
      const q = query(collection(db, 'products'), where('category', '==', categoryName));
      const snap = await getDocs(q);
      if (!snap.empty) {
        throw new Error(`This category contains ${snap.size} food item(s). Please move or remove these items before deleting.`);
      }
    } catch (err) {
      if (err.message.includes('This category contains')) throw err;
      console.warn('[NammaMayur Firebase] Category check warning:', err?.message);
    }
  }

  await deleteDoc(doc(db, 'foodCategories', categoryId));
}

/**
 * Add a new classified category (Admin)
 */
async function addClassifiedCategory(categoryData) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase is not configured');
  const payload = sanitizeFirestoreDocument({
    ...categoryData,
    createdAt: new Date().toISOString(),
  });
  const docRef = await addDoc(collection(db, 'classifiedCategories'), payload);
  return docRef.id;
}

/**
 * Toggle category status (Admin)
 */
async function toggleCategoryStatus(collectionName, categoryId, isActive) {
  if (!isFirebaseConfigured || !db) return;
  const payload = sanitizeFirestoreDocument({
    isActive,
    updatedAt: new Date().toISOString(),
  });
  await updateDoc(doc(db, collectionName, categoryId), payload);
}

/**
 * Delete a category (Admin)
 */
async function deleteCategory(collectionName, categoryId) {
  if (!isFirebaseConfigured || !db) return;
  await deleteDoc(doc(db, collectionName, categoryId));
}

const exportsObj = {
  getFoodCategories,
  listenToFoodCategories,
  getClassifiedCategories,
  addFoodCategory,
  updateFoodCategory,
  deleteFoodCategory,
  addClassifiedCategory,
  toggleCategoryStatus,
  deleteCategory,
  setCategoryServiceDb,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = exportsObj;
}
