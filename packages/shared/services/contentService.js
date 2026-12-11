/**
 * Content Service - NammaMayur Platform Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Handles Promotional Banners and Discount Offers
 */

import { db, isFirebaseConfigured, storage } from '../firebaseConfig';
import { collection, doc, addDoc, updateDoc, getDocs, deleteDoc, query, orderBy, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

/**
 * Get all active banners from Firestore
 */
export const getBanners = async () => {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const q = query(collection(db, 'banners'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching banners:', error?.message);
    return [];
  }
};

/**
 * Real-time listener for banners
 */
export const listenToBanners = (callback) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const q = query(collection(db, 'banners'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
      const results = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(results);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Banners listener notice:', err?.message);
      callback([]);
    });
  } catch (e) {
    callback([]);
    return () => {};
  }
};

/**
 * Add a new banner (Admin)
 */
export const addBanner = async (bannerData, imageFile) => {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  let imageUrl = bannerData.image || '';
  if (imageFile) {
    const storageRef = ref(storage, `banners/${Date.now()}_${imageFile.name}`);
    await uploadBytes(storageRef, imageFile);
    imageUrl = await getDownloadURL(storageRef);
  }
  const docRef = await addDoc(collection(db, 'banners'), {
    ...bannerData,
    image: imageUrl,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
};

/**
 * Toggle banner status (Admin)
 */
export const toggleBannerStatus = async (bannerId, isActive) => {
  if (!isFirebaseConfigured || !db) return;
  await updateDoc(doc(db, 'banners', bannerId), { isActive });
};

/**
 * Delete a banner (Admin)
 */
export const deleteBanner = async (bannerId) => {
  if (!isFirebaseConfigured || !db) return;
  await deleteDoc(doc(db, 'banners', bannerId));
};

import {
  getPromotions,
  getCoupons,
  listenToActivePromotions,
  listenToActiveCoupons,
  createPromotion,
  deletePromotion,
} from './promotionService';

/**
 * Get all hot offers from Firestore (Unified promotions & coupons)
 */
export const getOffers = async () => {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const [promos, coupons] = await Promise.all([
      getPromotions().catch(() => []),
      getCoupons().catch(() => []),
    ]);

    if (promos.length > 0 || coupons.length > 0) {
      return [...coupons, ...promos];
    }

    // Fallback to legacy offers collection if promotions/coupons are empty
    const q = query(collection(db, 'offers'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching offers:', error?.message);
    return [];
  }
};

/**
 * Real-time listener for active offers & coupons
 */
export const listenToOffers = (callback) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    let promosList = [];
    let couponsList = [];

    const notify = () => {
      callback([...couponsList, ...promosList]);
    };

    const unsubPromos = listenToActivePromotions('ALL', (p) => {
      promosList = Array.isArray(p) ? p : [];
      notify();
    });

    const unsubCoupons = listenToActiveCoupons('ALL', (c) => {
      couponsList = Array.isArray(c) ? c : [];
      notify();
    });

    return () => {
      if (typeof unsubPromos === 'function') unsubPromos();
      if (typeof unsubCoupons === 'function') unsubCoupons();
    };
  } catch (e) {
    callback([]);
    return () => {};
  }
};

/**
 * Add a new offer (Admin) - creates in canonical promotions collection
 */
export const addOffer = async (offerData) => {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not configured');
  return createPromotion(offerData);
};

/**
 * Delete an offer (Admin)
 */
export const deleteOffer = async (offerId) => {
  if (!isFirebaseConfigured || !db) return;
  return deletePromotion(offerId);
};

