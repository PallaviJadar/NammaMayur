/**
 * NammaMayur — Centralized Reviews & Ratings Service
 * 
 * Manages customer reviews, merchant ratings, rider feedback,
 * real-time Admin moderation listeners, and rating aggregations.
 */

let db = null;
let firestore = null;
let sanitizeFirestoreDocument = (d) => d;
let recordAuditEvent = () => {};

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db || fbConfig.default?.db;
  firestore = require('firebase/firestore');
  const sanitizer = require('./firestoreSanitizer');
  if (sanitizer?.sanitizeFirestoreDocument) sanitizeFirestoreDocument = sanitizer.sanitizeFirestoreDocument;
  const audit = require('./auditService');
  if (audit?.recordAuditEvent) recordAuditEvent = audit.recordAuditEvent;
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

if (!db && typeof require !== 'undefined') {
  try {
    const { getApps } = require('firebase/app');
    const { getFirestore } = require('firebase/firestore');
    const apps = getApps();
    if (apps.length > 0) {
      db = getFirestore(apps[0]);
    }
  } catch (e) {}
}

const {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
} = firestore || {};

// In-Memory fallback store for offline / test environments
const localReviewsStore = [];
const localReviewListeners = new Set();

function notifyLocalReviewListeners() {
  const sorted = [...localReviewsStore].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
  localReviewListeners.forEach((cb) => {
    try {
      cb(sorted);
    } catch (e) {}
  });
}

/**
 * Configure DB instance (useful for unit tests)
 */
function setReviewServiceDb(customDb) {
  if (customDb) db = customDb;
}

/**
 * Review Status Constants
 */
const REVIEW_STATUS = {
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  HIDDEN: 'HIDDEN',
  REJECTED: 'REJECTED',
};

/**
 * Submit or update an order review from customer
 */
async function submitOrderReview({
  orderId,
  customerId,
  customerName = 'Customer',
  rating = 5,
  comment = '',
  feedback = '',
  serviceType = 'FOOD_DELIVERY',
  merchantId = null,
  merchantName = null,
  riderId = null,
  riderName = null,
  images = [],
  status = REVIEW_STATUS.APPROVED,
}) {
  if (!orderId) {
    throw new Error('Order ID is required to submit a review');
  }

  const numRating = Math.max(1, Math.min(5, Number(rating) || 5));
  const reviewComment = (comment || feedback || '').trim();
  const reviewId = `rev_${orderId}`;
  const now = new Date().toISOString();

  const reviewPayload = {
    id: reviewId,
    orderId,
    customerId: customerId || 'anonymous_customer',
    customerName: customerName || 'Valued Customer',
    rating: numRating,
    comment: reviewComment,
    feedback: reviewComment,
    serviceType: serviceType || 'FOOD_DELIVERY',
    merchantId: merchantId || null,
    merchantName: merchantName || null,
    riderId: riderId || null,
    riderName: riderName || null,
    images: Array.isArray(images) ? images : [],
    status: status || REVIEW_STATUS.APPROVED,
    createdAt: now,
    updatedAt: now,
  };

  // 1. Update in-memory local store
  const existingIdx = localReviewsStore.findIndex((r) => r.id === reviewId);
  if (existingIdx !== -1) {
    localReviewsStore[existingIdx] = { ...localReviewsStore[existingIdx], ...reviewPayload };
  } else {
    localReviewsStore.unshift(reviewPayload);
  }
  notifyLocalReviewListeners();

  // 2. Persist to Firestore /reviews/{reviewId}
  if (db) {
    try {
      const sanitized = sanitizeFirestoreDocument(reviewPayload);
      const reviewRef = doc(db, 'reviews', reviewId);
      await setDoc(reviewRef, sanitized, { merge: true });

      if (typeof console !== 'undefined' && console.log) {
        console.log(`[ReviewService] Review persisted to Firestore: ${reviewId} (Rating: ${numRating}★)`);
      }

      // Record Audit Trail
      recordAuditEvent({
        action: 'CUSTOMER_REVIEW_SUBMITTED',
        targetId: reviewId,
        orderId,
        customerId,
        rating: numRating,
        serviceType,
      });
    } catch (err) {
      console.warn('[ReviewService] Firestore setDoc error (falling back to memory):', err?.message);
    }
  }

  return {
    success: true,
    reviewId,
    rating: numRating,
    status: reviewPayload.status,
  };
}

/**
 * Real-time Admin Reviews Listener (onSnapshot)
 * Receives all customer reviews in real-time as they arrive.
 */
function listenToAdminReviews(callback, filters = {}) {
  if (typeof callback !== 'function') return () => {};

  if (!db) {
    // Return memory fallback
    localReviewListeners.add(callback);
    callback([...localReviewsStore]);
    return () => {
      localReviewListeners.delete(callback);
    };
  }

  try {
    let q;
    const constraints = [];

    if (filters.merchantId) {
      constraints.push(where('merchantId', '==', filters.merchantId));
    }
    if (filters.riderId) {
      constraints.push(where('riderId', '==', filters.riderId));
    }
    if (filters.serviceType && filters.serviceType !== 'ALL') {
      constraints.push(where('serviceType', '==', filters.serviceType));
    }
    if (filters.status && filters.status !== 'ALL') {
      constraints.push(where('status', '==', filters.status));
    }

    if (constraints.length > 0) {
      q = query(collection(db, 'reviews'), ...constraints);
    } else {
      q = collection(db, 'reviews');
    }

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const reviews = [];
        snapshot.forEach((docSnap) => {
          reviews.push({ id: docSnap.id, ...docSnap.data() });
        });

        reviews.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        // Sync in-memory store
        reviews.forEach((r) => {
          const idx = localReviewsStore.findIndex((local) => local.id === r.id);
          if (idx !== -1) {
            localReviewsStore[idx] = r;
          } else {
            localReviewsStore.push(r);
          }
        });

        callback(reviews);
      },
      (error) => {
        console.warn('[ReviewService] onSnapshot listener warning:', error?.message);
        callback([...localReviewsStore]);
      }
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[ReviewService] listenToAdminReviews setup warning:', err?.message);
    localReviewListeners.add(callback);
    callback([...localReviewsStore]);
    return () => {
      localReviewListeners.delete(callback);
    };
  }
}

/**
 * Real-time Merchant Reviews Listener
 */
function listenToMerchantReviews(merchantId, callback) {
  return listenToAdminReviews(callback, { merchantId });
}

/**
 * Real-time Rider Reviews Listener
 */
function listenToRiderReviews(riderId, callback) {
  return listenToAdminReviews(callback, { riderId });
}

/**
 * Admin Moderation: Update Review Status (APPROVED, HIDDEN, etc.)
 */
async function updateReviewStatus(reviewId, status) {
  if (!reviewId) throw new Error('Review ID is required');
  const now = new Date().toISOString();

  const idx = localReviewsStore.findIndex((r) => r.id === reviewId);
  if (idx !== -1) {
    localReviewsStore[idx].status = status;
    localReviewsStore[idx].updatedAt = now;
    notifyLocalReviewListeners();
  }

  if (db) {
    try {
      const reviewRef = doc(db, 'reviews', reviewId);
      await updateDoc(reviewRef, { status, updatedAt: now });
    } catch (e) {
      console.warn('[ReviewService] updateReviewStatus error:', e?.message);
    }
  }

  return { success: true, reviewId, status };
}

/**
 * Admin Moderation: Delete Review
 */
async function deleteReview(reviewId) {
  if (!reviewId) throw new Error('Review ID is required');

  const idx = localReviewsStore.findIndex((r) => r.id === reviewId);
  if (idx !== -1) {
    localReviewsStore.splice(idx, 1);
    notifyLocalReviewListeners();
  }

  if (db) {
    try {
      const reviewRef = doc(db, 'reviews', reviewId);
      await deleteDoc(reviewRef);
    } catch (e) {
      console.warn('[ReviewService] deleteReview error:', e?.message);
    }
  }

  return { success: true, reviewId };
}

/**
 * Calculate Summary Metrics for an array of reviews
 */
function computeReviewsSummary(reviews = []) {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return {
      averageRating: 0,
      totalCount: 0,
      breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    };
  }

  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;

  reviews.forEach((r) => {
    const star = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)));
    breakdown[star] = (breakdown[star] || 0) + 1;
    sum += Number(r.rating) || 5;
  });

  const averageRating = reviews.length > 0 ? Number((sum / reviews.length).toFixed(1)) : 0;

  return {
    averageRating,
    totalCount: reviews.length,
    breakdown,
  };
}

const reviewServiceExports = {
  REVIEW_STATUS,
  setReviewServiceDb,
  submitOrderReview,
  listenToAdminReviews,
  listenToMerchantReviews,
  listenToRiderReviews,
  updateReviewStatus,
  deleteReview,
  computeReviewsSummary,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, reviewServiceExports);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = reviewServiceExports;
}
