/**
 * NammaMayur — Production Customer Referral & ₹50 Reward Engine
 * 
 * Dual CJS/ES Module Compatible for Node.js Scripts & React Native / Expo Web / Native.
 * 
 * Core Capabilities:
 * 1. Unique, deterministic, collision-safe referral codes (e.g. MAYUR7K2P9)
 * 2. Cross-platform referral validation & attribution (Web + Android)
 * 3. Exactly-once ₹50 referrer + ₹50 referred reward on qualifying first completed order
 * 4. Transaction-safe idempotency keys preventing any double credit
 * 5. Realtime referral state & immutable wallet transaction logs
 * 6. Realtime customer notifications on friend registration & reward credit
 */

let db = null;
let auth = null;
let firestore = null;
let createCustomerNotification = () => Promise.resolve();

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db || fbConfig.default?.db;
  auth = fbConfig.auth || fbConfig.default?.auth;
  firestore = require('firebase/firestore');
  const notifService = require('./notificationService');
  if (notifService?.createCustomerNotification) {
    createCustomerNotification = notifService.createCustomerNotification;
  }
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

if (!db && typeof require !== 'undefined') {
  try {
    const { getApps } = require('firebase/app');
    const { getFirestore } = require('firebase/firestore');
    const { getAuth } = require('firebase/auth');
    const apps = getApps();
    if (apps.length > 0) {
      db = getFirestore(apps[0]);
      auth = getAuth(apps[0]);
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
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} = firestore || {};

// Reward Configuration
const REFERRAL_CONFIG = {
  PREFIX: 'MAYUR',
  REFERRER_REWARD_AMOUNT: 50,
  REFERRED_REWARD_AMOUNT: 50,
  CODE_LENGTH: 5, // Prefix (5) + Random (5) = 10 chars total
  STATUSES: {
    REGISTERED: 'registered',
    FIRST_ORDER_PENDING: 'first_order_pending',
    COMPLETED: 'completed',
  },
  REWARD_STATUSES: {
    PENDING: 'pending',
    CREDITED: 'credited',
  },
};

const SAFE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function setReferralServiceDb(customDb, customAuth) {
  if (customDb) db = customDb;
  if (customAuth) auth = customAuth;
}

/**
 * Normalizes phone number to 10 digits
 */
function cleanMobile(phone) {
  if (!phone) return '';
  return phone.toString().replace(/\D/g, '').slice(-10);
}

/**
 * Normalizes referral code: uppercase, trimmed, alphanumeric only
 */
function normalizeReferralCode(code) {
  if (!code) return '';
  return String(code).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates a random collision-safe referral code string
 */
function generateRandomCode(prefix = REFERRAL_CONFIG.PREFIX, length = REFERRAL_CONFIG.CODE_LENGTH) {
  let result = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * SAFE_ALPHABET.length);
    result += SAFE_ALPHABET[randomIndex];
  }
  return `${prefix}${result}`;
}

/**
 * Retrieves or generates a stable unique referral code for a customer
 */
async function getOrCreateUserReferralCode(user) {
  if (!user || (!user.uid && !user.id)) {
    return null;
  }
  const userId = user.uid || user.id;
  const userPhone = cleanMobile(user.mobileNumber || user.phone);

  if (!db) {
    return user.referralCode || `${REFERRAL_CONFIG.PREFIX}${userId.slice(-5).toUpperCase()}`;
  }

  try {
    // 1. Check if user profile already has a referralCode
    const userDocRef = doc ? doc(db, 'users', userId) : db.collection('users').doc(userId);
    let userSnap;
    if (getDoc) {
      userSnap = await getDoc(userDocRef);
    } else {
      userSnap = await userDocRef.get();
    }

    if (userSnap && (typeof userSnap.exists === 'function' ? userSnap.exists() : userSnap.exists)) {
      const data = userSnap.data();
      if (data.referralCode) {
        const normalized = normalizeReferralCode(data.referralCode);
        // Ensure referralCodes index document exists
        const codeRef = doc ? doc(db, 'referralCodes', normalized) : db.collection('referralCodes').doc(normalized);
        let codeSnap;
        if (getDoc) {
          codeSnap = await getDoc(codeRef);
        } else {
          codeSnap = await codeRef.get();
        }

        const codeExists = codeSnap && (typeof codeSnap.exists === 'function' ? codeSnap.exists() : codeSnap.exists);
        if (!codeExists) {
          const codePayload = {
            code: normalized,
            ownerUserId: userId,
            ownerCustomerId: userId,
            ownerPhone: userPhone,
            ownerName: data.fullName || data.name || 'NammaMayur Customer',
            createdAt: new Date().toISOString(),
            active: true,
          };
          if (setDoc) {
            await setDoc(codeRef, codePayload);
          } else {
            await codeRef.set(codePayload);
          }
        }
        return normalized;
      }
    }

    // 2. Check if user already owns a referralCode in referralCodes collection
    let existingCode = null;
    if (query && getDocs) {
      const q = query(collection(db, 'referralCodes'), where('ownerUserId', '==', userId));
      const querySnap = await getDocs(q);
      if (!querySnap.empty) {
        existingCode = querySnap.docs[0].data().code;
      }
    } else if (db.collection) {
      const querySnap = await db.collection('referralCodes').where('ownerUserId', '==', userId).get();
      if (!querySnap.empty) {
        existingCode = querySnap.docs[0].data().code;
      }
    }

    if (existingCode) {
      if (updateDoc) {
        await updateDoc(userDocRef, { referralCode: existingCode, updatedAt: new Date().toISOString() });
      } else {
        await userDocRef.update({ referralCode: existingCode, updatedAt: new Date().toISOString() });
      }
      return existingCode;
    }

    // 3. Generate a new unique code with collision safety
    let uniqueCode = '';
    let attempts = 0;
    while (!uniqueCode && attempts < 10) {
      attempts++;
      const candidate = generateRandomCode();
      const checkDocRef = doc ? doc(db, 'referralCodes', candidate) : db.collection('referralCodes').doc(candidate);
      let checkSnap;
      if (getDoc) {
        checkSnap = await getDoc(checkDocRef);
      } else {
        checkSnap = await checkDocRef.get();
      }
      const checkExists = checkSnap && (typeof checkSnap.exists === 'function' ? checkSnap.exists() : checkSnap.exists);
      if (!checkExists) {
        uniqueCode = candidate;
      }
    }

    if (!uniqueCode) {
      uniqueCode = `${REFERRAL_CONFIG.PREFIX}${userId.slice(-5).toUpperCase()}`;
    }

    const now = new Date().toISOString();
    const uData = userSnap && (typeof userSnap.exists === 'function' ? userSnap.exists() : userSnap.exists) ? userSnap.data() : {};
    const ownerName = user.fullName || user.name || uData.fullName || uData.name || 'NammaMayur Customer';

    // Write to referralCodes collection
    const finalCodeRef = doc ? doc(db, 'referralCodes', uniqueCode) : db.collection('referralCodes').doc(uniqueCode);
    const finalCodePayload = {
      code: uniqueCode,
      ownerUserId: userId,
      ownerCustomerId: userId,
      ownerPhone: userPhone,
      ownerName: ownerName || 'NammaMayur Customer',
      createdAt: now,
      active: true,
    };

    if (setDoc) {
      await setDoc(finalCodeRef, finalCodePayload);
      await setDoc(userDocRef, { referralCode: uniqueCode, updatedAt: now }, { merge: true });
    } else {
      await finalCodeRef.set(finalCodePayload);
      await userDocRef.set({ referralCode: uniqueCode, updatedAt: now }, { merge: true });
    }

    return uniqueCode;
  } catch (err) {
    console.error('[getOrCreateUserReferralCode] Error:', err);
    return user.referralCode || `${REFERRAL_CONFIG.PREFIX}${userId.slice(-5).toUpperCase()}`;
  }
}

/**
 * Validates a referral code prior to applying during registration
 */
async function validateReferralCode(rawCode, currentPhone = '', currentUid = '') {
  const normalized = normalizeReferralCode(rawCode);
  if (!normalized) {
    return { valid: false, error: 'Please enter a referral code.' };
  }

  if (normalized.length < 6) {
    return { valid: false, error: 'Invalid referral code length.' };
  }

  if (!db) {
    return { valid: true, code: normalized };
  }

  try {
    const codeRef = doc ? doc(db, 'referralCodes', normalized) : db.collection('referralCodes').doc(normalized);
    let snap;
    if (getDoc) {
      snap = await getDoc(codeRef);
    } else {
      snap = await codeRef.get();
    }

    const exists = snap && (typeof snap.exists === 'function' ? snap.exists() : snap.exists);
    if (!exists) {
      return { valid: false, error: 'Referral code not found. Please check and try again.' };
    }

    const data = snap.data();
    if (data.active === false) {
      return { valid: false, error: 'This referral code is no longer active.' };
    }

    // Check self-referral
    const cleanCurrentPhone = cleanMobile(currentPhone);
    if (currentUid && data.ownerUserId === currentUid) {
      return { valid: false, error: 'You cannot use your own referral code.' };
    }
    if (cleanCurrentPhone && data.ownerPhone && data.ownerPhone === cleanCurrentPhone) {
      return { valid: false, error: 'You cannot refer your own mobile number.' };
    }

    return {
      valid: true,
      code: normalized,
      data: {
        code: data.code,
        ownerUserId: data.ownerUserId,
        ownerPhone: data.ownerPhone,
        ownerName: data.ownerName || 'Friend',
      },
    };
  } catch (err) {
    console.error('[validateReferralCode] Error:', err);
    return { valid: false, error: 'Failed to validate referral code.' };
  }
}

/**
 * Creates referral attribution for a newly registered customer
 */
async function createReferralAttribution({ referralCode, referredUser }) {
  if (!referralCode || !referredUser) return null;

  const normalized = normalizeReferralCode(referralCode);
  const referredUserId = referredUser.uid || referredUser.id;
  const referredPhone = cleanMobile(referredUser.mobileNumber || referredUser.phone);

  if (!db || !referredUserId || !referredPhone) return null;

  const referralId = `ref_${referredPhone}`;
  const now = new Date().toISOString();

  try {
    const refDocRef = doc ? doc(db, 'referrals', referralId) : db.collection('referrals').doc(referralId);
    let existingSnap;
    if (getDoc) {
      existingSnap = await getDoc(refDocRef);
    } else {
      existingSnap = await refDocRef.get();
    }

    // Prevent duplicate attribution
    const refExists = existingSnap && (typeof existingSnap.exists === 'function' ? existingSnap.exists() : existingSnap.exists);
    if (refExists) {
      console.log(`[createReferralAttribution] Referral attribution already exists for ${referredPhone}`);
      return existingSnap.data();
    }

    // Fetch code owner
    const codeRef = doc ? doc(db, 'referralCodes', normalized) : db.collection('referralCodes').doc(normalized);
    let codeSnap;
    if (getDoc) {
      codeSnap = await getDoc(codeRef);
    } else {
      codeSnap = await codeRef.get();
    }

    const codeExists = codeSnap && (typeof codeSnap.exists === 'function' ? codeSnap.exists() : codeSnap.exists);
    if (!codeExists) {
      console.warn(`[createReferralAttribution] Referral code ${normalized} not found`);
      return null;
    }

    const codeData = codeSnap.data();
    const referrerUserId = codeData.ownerUserId;
    const referrerPhone = codeData.ownerPhone;
    const referrerName = codeData.ownerName || 'Friend';
    const referredName = referredUser.fullName || referredUser.name || (referredUser.firstName ? `${referredUser.firstName} ${referredUser.lastName || ''}`.trim() : 'New Customer');

    // Self-referral check
    if (referrerUserId === referredUserId || (referrerPhone && referrerPhone === referredPhone)) {
      console.warn('[createReferralAttribution] Self-referral prevented');
      return null;
    }

    const referralData = {
      referralId,
      referralCode: normalized,
      referrerUserId,
      referredUserId,
      referrerPhone: referrerPhone || '',
      referredPhone,
      referrerName,
      referredName,
      status: REFERRAL_CONFIG.STATUSES.FIRST_ORDER_PENDING,
      appliedAt: now,
      registeredAt: now,
      firstEligibleOrderId: null,
      completedAt: null,
      referrerReward: REFERRAL_CONFIG.REFERRER_REWARD_AMOUNT,
      referredReward: REFERRAL_CONFIG.REFERRED_REWARD_AMOUNT,
      referrerRewardStatus: REFERRAL_CONFIG.REWARD_STATUSES.PENDING,
      referredRewardStatus: REFERRAL_CONFIG.REWARD_STATUSES.PENDING,
      createdAt: now,
      updatedAt: now,
    };

    // Save referral relationship
    if (setDoc) {
      await setDoc(refDocRef, referralData);
      await setDoc(doc(db, 'users', referredUserId), {
        referredBy: referrerUserId,
        usedReferralCode: normalized,
        referralId,
        updatedAt: now,
      }, { merge: true });
    } else {
      await refDocRef.set(referralData);
      await db.collection('users').doc(referredUserId).set({
        referredBy: referrerUserId,
        usedReferralCode: normalized,
        referralId,
        updatedAt: now,
      }, { merge: true });
    }

    // Notify referrer that a friend joined
    try {
      await createCustomerNotification({
        customerId: referrerUserId,
        title: 'Friend Joined NammaMayur! 🎁',
        message: `${referredName} joined using your referral code ${normalized}. You will both receive ₹50 wallet credit on their first completed order!`,
        type: 'REFERRAL_FRIEND_REGISTERED',
        data: { referralId, referredName, referralCode: normalized },
      });
    } catch (notifErr) {
      console.warn('[createReferralAttribution] Referrer notification notice:', notifErr?.message);
    }

    return referralData;
  } catch (err) {
    console.error('[createReferralAttribution] Error:', err);
    return null;
  }
}

/**
 * Exactly-once ₹50 reward processor on first qualifying completed order
 * Protected by atomic Firestore transactions and idempotency keys
 */
async function processQualifyingOrderReward(order) {
  if (!order || !db) return { credited: false, reason: 'No order or database' };

  const orderId = order.id || order.orderId;
  const status = (order.status || order.orderStatus || '').toLowerCase().trim();

  // 1. Verify that order is in a qualifying completed status
  const qualifyingStatuses = ['delivered', 'completed', 'ride_completed'];
  if (!qualifyingStatuses.includes(status)) {
    return { credited: false, reason: `Status '${status}' is not a qualifying completed status.` };
  }

  const customerId = order.customerId || order.userId;
  const customerPhone = cleanMobile(order.customerPhone || order.phone);

  if (!customerId && !customerPhone) {
    return { credited: false, reason: 'Order has no customer identifier.' };
  }

  const referralId = `ref_${customerPhone}`;
  const now = new Date().toISOString();

  try {
    const transactionFn = runTransaction || (db.runTransaction ? db.runTransaction.bind(db) : null);
    if (!transactionFn) {
      return { credited: false, reason: 'Firestore transaction not available' };
    }

    const result = await transactionFn(db, async (transaction) => {
      // 1. Read Referral Document
      const refDocRef = doc ? doc(db, 'referrals', referralId) : db.collection('referrals').doc(referralId);
      const refSnap = await transaction.get(refDocRef);

      const refExists = refSnap && (typeof refSnap.exists === 'function' ? refSnap.exists() : refSnap.exists);
      if (!refExists) {
        return { credited: false, reason: 'No referral attribution for this customer.' };
      }

      const refData = refSnap.data();

      // 2. Exactly-once check on referral status
      if (refData.status === REFERRAL_CONFIG.STATUSES.COMPLETED || refData.referrerRewardStatus === REFERRAL_CONFIG.REWARD_STATUSES.CREDITED) {
        return { credited: false, reason: 'Referral reward already credited previously.' };
      }

      const referrerUserId = refData.referrerUserId;
      const referredUserId = refData.referredUserId || customerId;

      if (!referrerUserId || !referredUserId) {
        return { credited: false, reason: 'Referral record missing participant user IDs.' };
      }

      // 3. Check Idempotency Transaction Records
      const referrerTxId = `tx_ref_${refData.referralId}_${orderId}_referrer`;
      const referredTxId = `tx_ref_${refData.referralId}_${orderId}_referred`;

      const referrerTxRef = doc ? doc(db, 'wallet_transactions', referrerTxId) : db.collection('wallet_transactions').doc(referrerTxId);
      const referredTxRef = doc ? doc(db, 'wallet_transactions', referredTxId) : db.collection('wallet_transactions').doc(referredTxId);

      const [referrerTxSnap, referredTxSnap] = await Promise.all([
        transaction.get(referrerTxRef),
        transaction.get(referredTxRef),
      ]);

      const referrerTxExists = referrerTxSnap && (typeof referrerTxSnap.exists === 'function' ? referrerTxSnap.exists() : referrerTxSnap.exists);
      const referredTxExists = referredTxSnap && (typeof referredTxSnap.exists === 'function' ? referredTxSnap.exists() : referredTxSnap.exists);

      if (referrerTxExists || referredTxExists) {
        return { credited: false, reason: 'Wallet transaction already exists (idempotency triggered).' };
      }

      // 4. Read User Documents to calculate balances
      const referrerUserRef = doc ? doc(db, 'users', referrerUserId) : db.collection('users').doc(referrerUserId);
      const referredUserRef = doc ? doc(db, 'users', referredUserId) : db.collection('users').doc(referredUserId);

      const [referrerUserSnap, referredUserSnap] = await Promise.all([
        transaction.get(referrerUserRef),
        transaction.get(referredUserRef),
      ]);

      const referrerUserExists = referrerUserSnap && (typeof referrerUserSnap.exists === 'function' ? referrerUserSnap.exists() : referrerUserSnap.exists);
      const referredUserExists = referredUserSnap && (typeof referredUserSnap.exists === 'function' ? referredUserSnap.exists() : referredUserSnap.exists);

      const referrerCurrentWallet = (referrerUserExists ? referrerUserSnap.data().wallet : 0) || 0;
      const referredCurrentWallet = (referredUserExists ? referredUserSnap.data().wallet : 0) || 0;

      const rewardAmount = REFERRAL_CONFIG.REFERRER_REWARD_AMOUNT; // ₹50

      const newReferrerBalance = referrerCurrentWallet + rewardAmount;
      const newReferredBalance = referredCurrentWallet + rewardAmount;

      // 5. Write Immutable Wallet Transactions
      const referrerTxData = {
        id: referrerTxId,
        transactionId: referrerTxId,
        userId: referrerUserId,
        customerId: referrerUserId,
        type: 'credit',
        amount: rewardAmount,
        balanceAfter: newReferrerBalance,
        category: 'REFERRAL_REWARD',
        desc: `Referral Reward - Friend (${refData.referredName || 'Friend'}) completed first order #${orderId}`,
        referralId: refData.referralId,
        referralCode: refData.referralCode,
        orderId,
        idempotencyKey: referrerTxId,
        icon: '🎁',
        createdAt: now,
      };

      const referredTxData = {
        id: referredTxId,
        transactionId: referredTxId,
        userId: referredUserId,
        customerId: referredUserId,
        type: 'credit',
        amount: rewardAmount,
        balanceAfter: newReferredBalance,
        category: 'REFERRAL_REWARD',
        desc: `Welcome Referral Reward - First order completed #${orderId}`,
        referralId: refData.referralId,
        referralCode: refData.referralCode,
        orderId,
        idempotencyKey: referredTxId,
        icon: '🎁',
        createdAt: now,
      };

      transaction.set(referrerTxRef, referrerTxData);
      transaction.set(referredTxRef, referredTxData);

      // 6. Update User Wallets atomically
      if (referrerUserExists) {
        transaction.update(referrerUserRef, {
          wallet: newReferrerBalance,
          updatedAt: now,
        });
      } else {
        transaction.set(referrerUserRef, {
          uid: referrerUserId,
          wallet: newReferrerBalance,
          updatedAt: now,
        }, { merge: true });
      }

      if (referredUserExists) {
        transaction.update(referredUserRef, {
          wallet: newReferredBalance,
          updatedAt: now,
        });
      } else {
        transaction.set(referredUserRef, {
          uid: referredUserId,
          wallet: newReferredBalance,
          updatedAt: now,
        }, { merge: true });
      }

      // 7. Update Referral Document Status to Completed
      transaction.update(refDocRef, {
        status: REFERRAL_CONFIG.STATUSES.COMPLETED,
        firstEligibleOrderId: orderId,
        completedAt: now,
        referrerRewardStatus: REFERRAL_CONFIG.REWARD_STATUSES.CREDITED,
        referredRewardStatus: REFERRAL_CONFIG.REWARD_STATUSES.CREDITED,
        updatedAt: now,
      });

      return {
        credited: true,
        referrerUserId,
        referredUserId,
        referrerName: refData.referrerName,
        referredName: refData.referredName,
        referralCode: refData.referralCode,
        orderId,
        rewardAmount,
        newReferrerBalance,
        newReferredBalance,
      };
    });

    if (result && result.credited) {
      console.log(`[processQualifyingOrderReward] SUCCESS: Credited ₹50 to Referrer (${result.referrerUserId}) and ₹50 to Referred (${result.referredUserId}) for order #${orderId}`);

      // Dispatch Notifications to both parties
      try {
        await Promise.all([
          createCustomerNotification({
            customerId: result.referrerUserId,
            title: '₹50 Referral Reward Credited! 🎁',
            message: `Your ₹50 referral reward for ${result.referredName || 'friend'}'s first order #${orderId} has been added to your wallet!`,
            type: 'REFERRAL_REWARD_CREDITED',
            data: { orderId, amount: 50, referralCode: result.referralCode },
          }),
          createCustomerNotification({
            customerId: result.referredUserId,
            title: '₹50 Welcome Referral Reward Credited! 🎁',
            message: `Congratulations! ₹50 welcome reward for completing your first order #${orderId} has been added to your wallet!`,
            type: 'REFERRAL_REWARD_CREDITED',
            data: { orderId, amount: 50, referralCode: result.referralCode },
          }),
        ]);
      } catch (notifErr) {
        console.warn('[processQualifyingOrderReward] Notification dispatch notice:', notifErr?.message);
      }
    }

    return result || { credited: false, reason: 'Transaction aborted' };
  } catch (err) {
    console.error('[processQualifyingOrderReward] Transaction error:', err);
    return { credited: false, error: err?.message || 'Transaction failed.' };
  }
}

/**
 * Realtime listener for customer's referrals (friends who used their code)
 */
function listenToUserReferrals(userId, callback) {
  if (!userId || !db) {
    if (callback) callback([]);
    return () => {};
  }

  if (onSnapshot && query && collection) {
    const q = query(
      collection(db, 'referrals'),
      where('referrerUserId', '==', userId),
      orderBy('createdAt', 'desc')
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        callback(items);
      },
      (err) => {
        console.warn('[listenToUserReferrals] Notice:', err?.message);
        const fallbackQ = query(collection(db, 'referrals'), where('referrerUserId', '==', userId));
        return onSnapshot(fallbackQ, (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          callback(items);
        }, () => callback([]));
      }
    );
  } else if (db.collection) {
    return db.collection('referrals').where('referrerUserId', '==', userId).onSnapshot(
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        callback(items);
      },
      () => callback([])
    );
  }

  if (callback) callback([]);
  return () => {};
}

/**
 * Realtime listener for customer's wallet transactions
 */
function listenToWalletTransactions(userId, callback) {
  if (!userId || !db) {
    if (callback) callback([]);
    return () => {};
  }

  if (onSnapshot && query && collection) {
    const q = query(
      collection(db, 'wallet_transactions'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        callback(items);
      },
      (err) => {
        console.warn('[listenToWalletTransactions] Notice:', err?.message);
        const fallbackQ = query(collection(db, 'wallet_transactions'), where('userId', '==', userId));
        return onSnapshot(fallbackQ, (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          callback(items);
        }, () => callback([]));
      }
    );
  } else if (db.collection) {
    return db.collection('wallet_transactions').where('userId', '==', userId).onSnapshot(
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        callback(items);
      },
      () => callback([])
    );
  }

  if (callback) callback([]);
  return () => {};
}

/**
 * Realtime listener for all referrals across the platform (Admin Reports)
 */
function listenToAllReferrals(callback) {
  if (!db) {
    if (callback) callback([]);
    return () => {};
  }

  if (onSnapshot && query && collection) {
    const q = query(collection(db, 'referrals'), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        callback(items);
      },
      (err) => {
        console.warn('[listenToAllReferrals] Notice:', err?.message);
        const fallbackQ = collection(db, 'referrals');
        return onSnapshot(fallbackQ, (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          callback(items);
        }, () => callback([]));
      }
    );
  } else if (db.collection) {
    return db.collection('referrals').onSnapshot(
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        callback(items);
      },
      () => callback([])
    );
  }

  if (callback) callback([]);
  return () => {};
}

const exportsObj = {
  REFERRAL_CONFIG,
  setReferralServiceDb,
  cleanMobile,
  normalizeReferralCode,
  generateRandomCode,
  getOrCreateUserReferralCode,
  validateReferralCode,
  createReferralAttribution,
  processQualifyingOrderReward,
  listenToUserReferrals,
  listenToWalletTransactions,
  listenToAllReferrals,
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
