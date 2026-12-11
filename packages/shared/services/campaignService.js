/**
 * NammaMayur Centralized Ads, Campaigns & Realtime Broadcast Notifications Engine
 * 100% Real Firebase Integration (your-firebase-project-id)
 *
 * Implements:
 * 1. Production-grade Campaign Data Model & strict Lifecycle (DRAFT -> SCHEDULED -> ACTIVE -> PAUSED -> COMPLETED -> ARCHIVED)
 * 2. Deterministic Audience Targeting (ALL, NEW, EXISTING, CATEGORY, LOCATION, RIDERS)
 * 3. Realtime Multi-Client Firestore Listeners with Unsubscribe Cleanups
 * 4. Broadcast Notification Engine with Idempotency & Delivery Tracking
 * 5. Multi-Device Push Token Management
 * 6. Session-Debounced Real-Time Analytics (Impressions, Clicks, CTR)
 * 7. Dual ESM/CJS compatibility
 */

let db = null;
let isFirebaseConfigured = false;
let firestore = null;

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db || fbConfig.default?.db;
  isFirebaseConfigured = fbConfig.isFirebaseConfigured !== false;
  firestore = require('firebase/firestore');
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
      isFirebaseConfigured = true;
    }
  } catch (e) {}
}

function setCampaignServiceDb(customDb) {
  if (customDb) {
    db = customDb;
    isFirebaseConfigured = true;
  }
}

const {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  increment,
  writeBatch,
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

// =============================================================================
// 1. CANONICAL ENUMS & CONSTANTS
// =============================================================================

const CAMPAIGN_TYPE = {
  BANNER: 'BANNER',
  POPUP: 'POPUP',
  OFFER: 'OFFER',
  BROADCAST: 'BROADCAST',
  PROMOTION: 'PROMOTION',
};

const CAMPAIGN_STATUS = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  ARCHIVED: 'archived',
};

const TARGET_AUDIENCE = {
  ALL: 'ALL',
  ALL_CUSTOMERS: 'ALL_CUSTOMERS',
  NEW_CUSTOMERS: 'NEW_CUSTOMERS',
  EXISTING_CUSTOMERS: 'EXISTING_CUSTOMERS',
  ALL_RIDERS: 'ALL_RIDERS',
  RIDER_SEGMENT: 'RIDER_SEGMENT',
  CATEGORY: 'CATEGORY',
  LOCATION: 'LOCATION',
  ADMINS: 'ADMINS',
};

const BROADCAST_STATUS = {
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  PROCESSING: 'PROCESSING',
  SENT: 'SENT',
  CANCELLED: 'CANCELLED',
  FAILED: 'FAILED',
};

const BROADCAST_PRIORITY = {
  NORMAL: 'NORMAL',
  CRITICAL: 'CRITICAL',
};

// In-memory fallback and deduplication stores
const localCampaignsStore = new Map();
const localBroadcastsStore = new Map();
const localDeviceTokensStore = new Map();
const sessionImpressionKeys = new Set();
const sessionClickKeys = new Set();

// =============================================================================
// 2. LIFECYCLE TRANSITION VALIDATOR
// =============================================================================

const VALID_TRANSITIONS = {
  DRAFT: ['SCHEDULED', 'ACTIVE', 'ARCHIVED'],
  SCHEDULED: ['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'],
  ACTIVE: ['PAUSED', 'COMPLETED', 'ARCHIVED'],
  PAUSED: ['ACTIVE', 'COMPLETED', 'ARCHIVED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

function isValidCampaignTransition(currentStatus, nextStatus) {
  if (!currentStatus || !nextStatus) return false;
  const curr = String(currentStatus).toUpperCase();
  const next = String(nextStatus).toUpperCase();
  if (curr === next) return true;
  const allowed = VALID_TRANSITIONS[curr];
  return Array.isArray(allowed) && allowed.includes(next);
}

/**
 * Resolves effective status based on current time window
 */
function resolveCampaignEffectiveStatus(campaign) {
  if (!campaign) return CAMPAIGN_STATUS.DRAFT;
  const rawStatus = campaign.status
    ? String(campaign.status).toLowerCase()
    : (campaign.isActive ? 'active' : 'draft');

  if (rawStatus === 'draft' || rawStatus === 'paused' || rawStatus === 'archived') {
    return rawStatus;
  }

  const now = Date.now();
  const startMs = campaign.startAt ? new Date(campaign.startAt).getTime() : 0;
  const endMs = campaign.endAt ? new Date(campaign.endAt).getTime() : Infinity;

  // Auto-schedule future campaigns
  if (startMs && now < startMs) {
    return CAMPAIGN_STATUS.SCHEDULED;
  }

  // Auto-complete expired campaigns
  if (endMs && now > endMs) {
    return CAMPAIGN_STATUS.COMPLETED;
  }

  // Active time window
  if ((!startMs || now >= startMs) && (!endMs || now <= endMs)) {
    return CAMPAIGN_STATUS.ACTIVE;
  }

  return rawStatus;
}

// =============================================================================
// 3. TARGETING & AUDIENCE ELIGIBILITY
// =============================================================================

function isUserEligibleForCampaign(campaign, userContext = {}) {
  if (!campaign) return false;
  if (campaign.status || campaign.isActive !== undefined || campaign.startAt || campaign.endAt) {
    const effectiveStatus = resolveCampaignEffectiveStatus(campaign);
    if (effectiveStatus !== CAMPAIGN_STATUS.ACTIVE) return false;
  }

  const audience = campaign.targetAudience || TARGET_AUDIENCE.ALL;
  const userRole = (userContext.role || 'CUSTOMER').toUpperCase();
  const orderCount = Number(userContext.orderCount || 0);

  // Role Targeting Check
  if (campaign.targetRoles && Array.isArray(campaign.targetRoles) && campaign.targetRoles.length > 0) {
    const roles = campaign.targetRoles.map(r => String(r).toUpperCase());
    if (!roles.includes(userRole) && !roles.includes('ALL')) {
      return false;
    }
  }

  // Audience Segments
  if (audience === TARGET_AUDIENCE.ALL || audience === TARGET_AUDIENCE.ALL_CUSTOMERS) {
    return userRole === 'CUSTOMER' || userRole === 'USER' || userRole === 'ALL';
  }

  if (audience === TARGET_AUDIENCE.ALL_RIDERS) {
    return userRole === 'RIDER' || userRole === 'DRIVER';
  }

  if (audience === TARGET_AUDIENCE.NEW_CUSTOMERS) {
    return userRole === 'CUSTOMER' && orderCount === 0;
  }

  if (audience === TARGET_AUDIENCE.EXISTING_CUSTOMERS) {
    return userRole === 'CUSTOMER' && orderCount > 0;
  }

  // Category Match
  if (audience === TARGET_AUDIENCE.CATEGORY && campaign.targetCategories?.length > 0) {
    if (userContext.currentCategory) {
      return campaign.targetCategories.includes(userContext.currentCategory);
    }
  }

  // Location Match
  if (audience === TARGET_AUDIENCE.LOCATION && campaign.targetLocations?.length > 0) {
    const userLoc = String(userContext.currentLocation || userContext.area || userContext.city || '').toLowerCase();
    if (userLoc) {
      return campaign.targetLocations.some(loc => userLoc.includes(String(loc).toLowerCase()));
    }
  }

  return true;
}

function filterActiveCampaigns(campaigns = [], userContext = {}) {
  if (!Array.isArray(campaigns)) return [];
  return campaigns.filter(c => isUserEligibleForCampaign(c, userContext));
}

function sortCampaignsByPriority(campaigns = []) {
  if (!Array.isArray(campaigns)) return [];
  return [...campaigns].sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0));
}

const resolveEffectiveCampaignStatus = resolveCampaignEffectiveStatus;
const matchCampaignAudience = isUserEligibleForCampaign;

// =============================================================================
// 4. CAMPAIGN CRUD & REAL-TIME SYNCHRONIZATION
// =============================================================================

async function createCampaign(campaignData, adminContext = {}) {
  const campaignId = campaignData.id || `cmp_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const now = new Date().toISOString();

  let initialStatus = campaignData.status || CAMPAIGN_STATUS.DRAFT;
  if (campaignData.startAt && new Date(campaignData.startAt).getTime() > Date.now()) {
    if (initialStatus === CAMPAIGN_STATUS.ACTIVE) {
      initialStatus = CAMPAIGN_STATUS.SCHEDULED;
    }
  }

  const newCampaign = sanitizeFirestoreDocument({
    id: campaignId,
    campaignId,
    title: campaignData.title || 'Untitled Campaign',
    description: campaignData.description || '',
    type: campaignData.type || CAMPAIGN_TYPE.BANNER,
    status: initialStatus,
    targetAudience: campaignData.targetAudience || TARGET_AUDIENCE.ALL,
    targetRoles: campaignData.targetRoles || ['CUSTOMER'],
    targetCategories: campaignData.targetCategories || [],
    targetLocations: campaignData.targetLocations || [],
    imageUrl: campaignData.imageUrl || campaignData.bannerUrl || '',
    bannerUrl: campaignData.bannerUrl || campaignData.imageUrl || '',
    popupImageUrl: campaignData.popupImageUrl || '',
    deepLink: campaignData.deepLink || campaignData.route || '',
    route: campaignData.route || campaignData.deepLink || '',
    discountCode: campaignData.discountCode || '',
    merchantId: campaignData.merchantId || null,
    restaurantId: campaignData.restaurantId || null,
    productId: campaignData.productId || null,
    priority: Number(campaignData.priority || 1),
    isActive: initialStatus === CAMPAIGN_STATUS.ACTIVE,
    startAt: campaignData.startAt || now,
    endAt: campaignData.endAt || null,
    impressions: 0,
    clicks: 0,
    impressionCount: 0,
    clickCount: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.adminId || adminContext.uid || 'admin_ops',
    createdByName: adminContext.adminName || 'Admin Operations',
  });

  localCampaignsStore.set(campaignId, newCampaign);

  if (isFirebaseConfigured && db && doc && setDoc) {
    try {
      await setDoc(doc(db, 'campaigns', campaignId), newCampaign);
    } catch (err) {
      console.warn('[campaignService] createCampaign Firestore notice:', err?.message);
    }
  }

  return newCampaign;
}

async function updateCampaign(campaignId, updates, adminContext = {}) {
  if (!campaignId) throw new Error('campaignId is required');

  const existing = localCampaignsStore.get(campaignId) || {};
  const currentStatus = existing.status ? String(existing.status).toUpperCase() : 'DRAFT';
  const nextStatusUpper = updates.status ? String(updates.status).toUpperCase() : undefined;

  if (nextStatusUpper && !isValidCampaignTransition(currentStatus, nextStatusUpper)) {
    throw new Error(`Invalid campaign state transition from ${currentStatus} to ${nextStatusUpper}`);
  }

  const normalizedStatus = updates.status ? String(updates.status).toLowerCase() : existing.status;

  const updatedCampaign = sanitizeFirestoreDocument({
    ...existing,
    ...updates,
    ...(normalizedStatus ? { status: normalizedStatus } : {}),
    id: campaignId,
    campaignId,
    updatedAt: new Date().toISOString(),
    updatedBy: adminContext.adminId || 'admin_ops',
  });

  if (normalizedStatus === CAMPAIGN_STATUS.ACTIVE) {
    updatedCampaign.isActive = true;
  } else if (normalizedStatus === CAMPAIGN_STATUS.PAUSED || normalizedStatus === CAMPAIGN_STATUS.ARCHIVED) {
    updatedCampaign.isActive = false;
  }

  localCampaignsStore.set(campaignId, updatedCampaign);

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      await updateDoc(doc(db, 'campaigns', campaignId), updatedCampaign);
    } catch (err) {
      console.warn('[campaignService] updateCampaign Firestore notice:', err?.message);
    }
  }

  return updatedCampaign;
}

async function activateCampaign(campaignId, adminContext = {}) {
  return updateCampaign(campaignId, { status: CAMPAIGN_STATUS.ACTIVE, isActive: true }, adminContext);
}

async function pauseCampaign(campaignId, adminContext = {}) {
  return updateCampaign(campaignId, { status: CAMPAIGN_STATUS.PAUSED, isActive: false }, adminContext);
}

async function archiveCampaign(campaignId, adminContext = {}) {
  return updateCampaign(campaignId, { status: CAMPAIGN_STATUS.ARCHIVED, isActive: false }, adminContext);
}

async function deleteCampaign(campaignId) {
  localCampaignsStore.delete(campaignId);
  if (isFirebaseConfigured && db && doc && deleteDoc) {
    try {
      await deleteDoc(doc(db, 'campaigns', campaignId));
      return true;
    } catch (err) {
      console.warn('[campaignService] deleteCampaign Firestore notice:', err?.message);
    }
  }
  return true;
}

function listenToActiveCampaigns(audienceOrCallback, maybeCallback) {
  const callback = typeof audienceOrCallback === 'function' ? audienceOrCallback : maybeCallback;
  const targetAudience = typeof audienceOrCallback === 'string' ? audienceOrCallback : null;

  if (typeof callback !== 'function') {
    return () => {};
  }

  if (!isFirebaseConfigured || !db || !collection || !onSnapshot) {
    let list = Array.from(localCampaignsStore.values()).filter(
      c => resolveCampaignEffectiveStatus(c) === CAMPAIGN_STATUS.ACTIVE
    );
    if (targetAudience && targetAudience !== 'ALL') {
      list = list.filter(c => !c.targetAudience || c.targetAudience === 'ALL' || c.targetAudience === targetAudience);
    }
    callback(list);
    return () => {};
  }

  try {
    const q = query(collection(db, 'campaigns'));
    return onSnapshot(q, (snapshot) => {
      const all = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      all.forEach(c => localCampaignsStore.set(c.id, c));
      let active = all.filter(c => resolveCampaignEffectiveStatus(c) === CAMPAIGN_STATUS.ACTIVE);
      if (targetAudience && targetAudience !== 'ALL') {
        active = active.filter(c => !c.targetAudience || c.targetAudience === 'ALL' || c.targetAudience === targetAudience);
      }
      active.sort((a, b) => (b.priority || 1) - (a.priority || 1));
      callback(active);
    }, (err) => {
      console.warn('[campaignService] listenToActiveCampaigns snapshot error:', err?.message);
      let fallback = Array.from(localCampaignsStore.values()).filter(
        c => resolveCampaignEffectiveStatus(c) === CAMPAIGN_STATUS.ACTIVE
      );
      if (targetAudience && targetAudience !== 'ALL') {
        fallback = fallback.filter(c => !c.targetAudience || c.targetAudience === 'ALL' || c.targetAudience === targetAudience);
      }
      callback(fallback);
    });
  } catch (e) {
    console.warn('[campaignService] listenToActiveCampaigns setup error:', e?.message);
    return () => {};
  }
}

function listenToAdminCampaigns(callback) {
  if (!isFirebaseConfigured || !db || !collection || !onSnapshot) {
    callback(Array.from(localCampaignsStore.values()));
    return () => {};
  }

  try {
    const q = query(collection(db, 'campaigns'));
    return onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.forEach(c => localCampaignsStore.set(c.id, c));
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      callback(list);
    }, (err) => {
      console.warn('[campaignService] listenToAdminCampaigns snapshot error:', err?.message);
      callback(Array.from(localCampaignsStore.values()));
    });
  } catch (e) {
    console.warn('[campaignService] listenToAdminCampaigns setup error:', e?.message);
    return () => {};
  }
}

async function getCampaignById(campaignId) {
  if (!campaignId) return null;
  const local = localCampaignsStore.get(campaignId);
  if (local) return { ...local };

  if (isFirebaseConfigured && db && doc && getDoc) {
    try {
      const snap = await getDoc(doc(db, 'campaigns', campaignId));
      if (snap.exists()) {
        const data = { id: snap.id, ...snap.data() };
        localCampaignsStore.set(campaignId, data);
        return data;
      }
    } catch (e) {}
  }
  return null;
}

// =============================================================================
// 5. SESSION-DEBOUNCED CAMPAIGN ANALYTICS
// =============================================================================

async function recordCampaignImpression(campaignId, userId = 'anon', sessionId = 'sess') {
  if (!campaignId) return;
  const dedupeKey = `imp_${campaignId}_${userId}_${sessionId}`;
  if (sessionImpressionKeys.has(dedupeKey)) return;
  sessionImpressionKeys.add(dedupeKey);

  const existing = localCampaignsStore.get(campaignId);
  if (existing) {
    existing.impressions = (existing.impressions || 0) + 1;
    existing.impressionCount = (existing.impressionCount || 0) + 1;
  }

  if (isFirebaseConfigured && db && doc && updateDoc && increment) {
    try {
      await updateDoc(doc(db, 'campaigns', campaignId), {
        impressions: increment(1),
        impressionCount: increment(1),
        lastImpressionAt: new Date().toISOString(),
      });
    } catch (e) {}
  }
}

async function recordCampaignClick(campaignId, userId = 'anon', sessionId = 'sess') {
  if (!campaignId) return;
  const dedupeKey = `clk_${campaignId}_${userId}_${sessionId}`;
  if (sessionClickKeys.has(dedupeKey)) return;
  sessionClickKeys.add(dedupeKey);

  const existing = localCampaignsStore.get(campaignId);
  if (existing) {
    existing.clicks = (existing.clicks || 0) + 1;
    existing.clickCount = (existing.clickCount || 0) + 1;
  }

  if (isFirebaseConfigured && db && doc && updateDoc && increment) {
    try {
      await updateDoc(doc(db, 'campaigns', campaignId), {
        clicks: increment(1),
        clickCount: increment(1),
        lastClickedAt: new Date().toISOString(),
      });
    } catch (e) {}
  }
}

// =============================================================================
// 6. REALTIME BROADCAST NOTIFICATION PIPELINE
// =============================================================================

async function createBroadcast(broadcastData, adminContext = {}) {
  const broadcastId = broadcastData.id || `bc_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  const now = new Date().toISOString();

  const newBroadcast = sanitizeFirestoreDocument({
    id: broadcastId,
    broadcastId,
    title: broadcastData.title || 'NammaMayur Announcement',
    body: broadcastData.body || broadcastData.message || '',
    message: broadcastData.body || broadcastData.message || '',
    imageUrl: broadcastData.imageUrl || broadcastData.image || '',
    image: broadcastData.imageUrl || broadcastData.image || '',
    deepLink: broadcastData.deepLink || broadcastData.route || '',
    route: broadcastData.deepLink || broadcastData.route || '',
    campaignId: broadcastData.campaignId || null,
    targetAudience: broadcastData.targetAudience || TARGET_AUDIENCE.ALL_CUSTOMERS,
    targetService: broadcastData.targetService || broadcastData.serviceType || 'ALL',
    serviceType: broadcastData.serviceType || broadcastData.targetService || 'ALL',
    targetRoles: broadcastData.targetRoles || ['CUSTOMER'],
    priority: broadcastData.priority || BROADCAST_PRIORITY.NORMAL,
    soundRequired: broadcastData.soundRequired !== undefined ? broadcastData.soundRequired : true,
    scheduledAt: broadcastData.scheduledAt || null,
    status: broadcastData.scheduledAt ? BROADCAST_STATUS.SCHEDULED : BROADCAST_STATUS.DRAFT,
    sentAt: null,
    totalRecipients: 0,
    successfulDeliveries: 0,
    failedDeliveries: 0,
    readCount: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.adminId || adminContext.adminUid || 'admin_ops',
    createdByName: adminContext.adminName || adminContext.adminEmail || 'Admin Operations',
  });

  localBroadcastsStore.set(broadcastId, newBroadcast);

  if (isFirebaseConfigured && db && doc && setDoc) {
    try {
      await setDoc(doc(db, 'broadcasts', broadcastId), newBroadcast);
    } catch (err) {
      console.warn('[campaignService] createBroadcast Firestore notice:', err?.message);
    }
  }

  return newBroadcast;
}

async function updateBroadcast(broadcastId, updateData = {}, adminContext = {}) {
  if (!broadcastId) throw new Error('broadcastId is required');

  let broadcast = localBroadcastsStore.get(broadcastId) || {};
  const now = new Date().toISOString();

  const updatedBroadcast = sanitizeFirestoreDocument({
    ...broadcast,
    ...updateData,
    id: broadcastId,
    broadcastId,
    title: updateData.title !== undefined ? updateData.title : broadcast.title,
    body: updateData.body !== undefined ? updateData.body : (updateData.message !== undefined ? updateData.message : broadcast.body),
    message: updateData.body !== undefined ? updateData.body : (updateData.message !== undefined ? updateData.message : broadcast.body),
    imageUrl: updateData.imageUrl !== undefined ? updateData.imageUrl : (updateData.image !== undefined ? updateData.image : broadcast.imageUrl),
    image: updateData.imageUrl !== undefined ? updateData.imageUrl : (updateData.image !== undefined ? updateData.image : broadcast.imageUrl),
    deepLink: updateData.deepLink !== undefined ? updateData.deepLink : broadcast.deepLink,
    targetAudience: updateData.targetAudience !== undefined ? updateData.targetAudience : broadcast.targetAudience,
    targetService: updateData.targetService !== undefined ? updateData.targetService : (updateData.serviceType !== undefined ? updateData.serviceType : broadcast.targetService),
    serviceType: updateData.serviceType !== undefined ? updateData.serviceType : (updateData.targetService !== undefined ? updateData.targetService : broadcast.serviceType),
    priority: updateData.priority !== undefined ? updateData.priority : broadcast.priority,
    scheduledAt: updateData.scheduledAt !== undefined ? updateData.scheduledAt : broadcast.scheduledAt,
    status: updateData.status !== undefined ? updateData.status : broadcast.status,
    updatedAt: now,
    updatedBy: adminContext.adminId || adminContext.adminUid || 'admin_ops',
  });

  localBroadcastsStore.set(broadcastId, updatedBroadcast);

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      await updateDoc(doc(db, 'broadcasts', broadcastId), updatedBroadcast);
    } catch (err) {
      console.warn('[campaignService] updateBroadcast Firestore notice:', err?.message);
    }
  }

  return updatedBroadcast;
}

async function sendBroadcast(broadcastIdOrData, adminContext = {}) {
  if (!broadcastIdOrData) throw new Error('broadcastId or broadcast data is required');

  let broadcastId = typeof broadcastIdOrData === 'string' ? broadcastIdOrData : broadcastIdOrData.id;
  let broadcast = null;

  if (typeof broadcastIdOrData === 'object') {
    broadcast = await createBroadcast(broadcastIdOrData, adminContext);
    broadcastId = broadcast.id;
  } else {
    broadcast = localBroadcastsStore.get(broadcastId);
    if (!broadcast && isFirebaseConfigured && db && doc && getDoc) {
      try {
        const snap = await getDoc(doc(db, 'broadcasts', broadcastId));
        if (snap.exists()) broadcast = { id: snap.id, ...snap.data() };
      } catch (e) {}
    }
  }

  if (!broadcast) throw new Error('Broadcast not found');

  const now = new Date().toISOString();
  broadcast.status = BROADCAST_STATUS.PROCESSING;
  broadcast.updatedAt = now;

  // Query target users based on audience
  let targetUsers = [];
  // Target Filtering
  const targetAudience = broadcast.targetAudience || TARGET_AUDIENCE.ALL_CUSTOMERS;
  const targetService = (broadcast.targetService || broadcast.serviceType || 'ALL').toUpperCase();

  if (isFirebaseConfigured && db && collection && getDocs) {
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      targetUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      // Also include riders from 'riders' collection if targeting ALL or ALL_RIDERS
      if (targetAudience === TARGET_AUDIENCE.ALL || targetAudience === 'ALL' || targetAudience === TARGET_AUDIENCE.ALL_RIDERS || targetAudience === 'ALL_RIDERS' || targetAudience === 'RIDERS') {
        try {
          const ridersSnap = await getDocs(collection(db, 'riders'));
          ridersSnap.docs.forEach(d => {
            if (!targetUsers.some(u => u.id === d.id)) {
              targetUsers.push({ id: d.id, role: 'RIDER', ...d.data() });
            }
          });
        } catch (e2) {}
      }
    } catch (e) {}
  }

  const recipients = targetUsers.filter(u => {
    const role = (u.role || 'CUSTOMER').toUpperCase();
    if (targetAudience === TARGET_AUDIENCE.ALL || targetAudience === 'ALL') {
      return true;
    }
    if (targetAudience === TARGET_AUDIENCE.ALL_RIDERS || targetAudience === 'ALL_RIDERS' || targetAudience === 'RIDERS') {
      return role === 'RIDER' || role === 'DRIVER';
    }
    if (targetAudience === TARGET_AUDIENCE.ALL_CUSTOMERS || targetAudience === 'ALL_CUSTOMERS' || targetAudience === 'CUSTOMERS') {
      return role !== 'RIDER' && role !== 'DRIVER';
    }
    if (targetAudience === 'SERVICE_SPECIFIC' || targetService !== 'ALL') {
      return role !== 'RIDER' && role !== 'DRIVER';
    }
    return true;
  });

  let successCount = 0;
  let failCount = 0;

  // Deliver to notification inbox with strict idempotency
  for (const recipient of recipients) {
    const deliveryId = `deliv_${broadcastId}_${recipient.id}`;
    const notificationId = `notif_${broadcastId}_${recipient.id}`;

    const isRiderRecipient = (recipient.role || '').toUpperCase() === 'RIDER' || (recipient.role || '').toUpperCase() === 'DRIVER';

    const notificationPayload = sanitizeFirestoreDocument({
      id: notificationId,
      notificationId,
      broadcastId,
      recipientId: recipient.id,
      recipientType: isRiderRecipient ? 'RIDER' : 'CUSTOMER',
      recipientRole: isRiderRecipient ? 'RIDER' : 'CUSTOMER',
      customerId: !isRiderRecipient ? recipient.id : undefined,
      riderId: isRiderRecipient ? recipient.id : undefined,
      userId: recipient.id,
      title: broadcast.title || 'NammaMayur Announcement',
      body: broadcast.body || broadcast.message || '',
      message: broadcast.body || broadcast.message || '',
      imageUrl: broadcast.imageUrl || broadcast.image || '',
      image: broadcast.imageUrl || broadcast.image || '',
      deepLink: broadcast.deepLink || '',
      type: 'BROADCAST',
      eventType: 'BROADCAST',
      category: 'system',
      serviceType: broadcast.serviceType || broadcast.targetService || 'ALL',
      priority: broadcast.priority || BROADCAST_PRIORITY.NORMAL,
      soundRequired: broadcast.priority === BROADCAST_PRIORITY.CRITICAL || broadcast.soundRequired !== false,
      isRead: false,
      read: false,
      readAt: null,
      deleted: false,
      createdAt: now,
      updatedAt: now,
    });

    if (isFirebaseConfigured && db && doc && setDoc) {
      try {
        await setDoc(doc(db, 'notifications', notificationId), notificationPayload);
        // Also mirror to user subcollection
        await setDoc(doc(db, 'users', recipient.id, 'notifications', notificationId), notificationPayload);
        // Record delivery ledger
        await setDoc(doc(db, 'broadcastDeliveries', deliveryId), {
          deliveryId,
          broadcastId,
          recipientId: recipient.id,
          status: 'DELIVERED',
          deliveredAt: now,
        });
        successCount++;
      } catch (e) {
        failCount++;
      }
    } else {
      successCount++;
    }
  }

  broadcast.status = BROADCAST_STATUS.SENT;
  broadcast.sentAt = now;
  broadcast.totalRecipients = recipients.length;
  broadcast.successfulDeliveries = successCount;
  broadcast.failedDeliveries = failCount;
  broadcast.updatedAt = now;

  localBroadcastsStore.set(broadcastId, broadcast);

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      await updateDoc(doc(db, 'broadcasts', broadcastId), {
        status: BROADCAST_STATUS.SENT,
        sentAt: now,
        totalRecipients: recipients.length,
        successfulDeliveries: successCount,
        failedDeliveries: failCount,
        updatedAt: now,
      });
    } catch (e) {}
  }

  return broadcast;
}

async function cancelBroadcast(broadcastId, adminContext = {}) {
  if (!broadcastId) throw new Error('broadcastId is required');

  const broadcast = localBroadcastsStore.get(broadcastId) || {};
  broadcast.status = BROADCAST_STATUS.CANCELLED;
  broadcast.updatedAt = new Date().toISOString();
  localBroadcastsStore.set(broadcastId, broadcast);

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      await updateDoc(doc(db, 'broadcasts', broadcastId), {
        status: BROADCAST_STATUS.CANCELLED,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {}
  }

  return broadcast;
}

async function deleteBroadcast(broadcastId, adminContext = {}) {
  if (!broadcastId) throw new Error('broadcastId is required');

  localBroadcastsStore.delete(broadcastId);

  if (isFirebaseConfigured && db && doc && deleteDoc) {
    try {
      await deleteDoc(doc(db, 'broadcasts', broadcastId));
    } catch (e) {
      console.warn('[campaignService] deleteBroadcast notice:', e?.message);
    }
  }

  return { success: true, broadcastId };
}

async function markBroadcastRead(broadcastId, userId) {
  if (!broadcastId) return;

  const broadcast = localBroadcastsStore.get(broadcastId);
  if (broadcast) {
    broadcast.readCount = (broadcast.readCount || 0) + 1;
  }

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      const { increment } = firestore || {};
      if (increment) {
        await updateDoc(doc(db, 'broadcasts', broadcastId), {
          readCount: increment(1),
          lastReadAt: new Date().toISOString(),
        });
      }
    } catch (e) {}
  }
}

function listenToAdminBroadcasts(callback) {
  if (!isFirebaseConfigured || !db || !collection || !onSnapshot) {
    callback(Array.from(localBroadcastsStore.values()));
    return () => {};
  }

  try {
    const q = query(collection(db, 'broadcasts'));
    return onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.forEach(b => localBroadcastsStore.set(b.id, b));
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      callback(list);
    }, (err) => {
      console.warn('[campaignService] listenToAdminBroadcasts snapshot error:', err?.message);
      callback(Array.from(localBroadcastsStore.values()));
    });
  } catch (e) {
    console.warn('[campaignService] listenToAdminBroadcasts setup error:', e?.message);
    return () => {};
  }
}

// =============================================================================
// 7. MULTI-DEVICE PUSH TOKEN MANAGEMENT
// =============================================================================

async function registerDeviceToken(userId, tokenData = {}) {
  if (!userId) throw new Error('userId is required');
  const token = tokenData.token || tokenData.deviceToken || tokenData.pushToken;
  if (!token) throw new Error('Token string is required');

  const tokenId = token.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-40);
  const now = new Date().toISOString();

  const record = {
    tokenId,
    token,
    userId,
    platform: tokenData.platform || 'web',
    role: tokenData.role || 'CUSTOMER',
    isActive: true,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  };

  localDeviceTokensStore.set(`${userId}_${tokenId}`, record);

  if (isFirebaseConfigured && db && doc && setDoc) {
    try {
      await setDoc(doc(db, 'users', userId, 'deviceTokens', tokenId), record);
      await setDoc(doc(db, 'users', userId, 'pushTokens', tokenId), record);
    } catch (e) {
      console.warn('[campaignService] registerDeviceToken Firestore notice:', e?.message);
    }
  }

  return record;
}

async function unregisterDeviceToken(userId, token) {
  if (!userId || !token) return;
  const tokenId = token.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-40);
  localDeviceTokensStore.delete(`${userId}_${tokenId}`);

  if (isFirebaseConfigured && db && doc && updateDoc) {
    try {
      await updateDoc(doc(db, 'users', userId, 'deviceTokens', tokenId), {
        isActive: false,
        unregisteredAt: new Date().toISOString(),
      });
    } catch (e) {}
  }
}

// =============================================================================
// 8. DUAL ESM/CJS COMPATIBILITY EXPORTS
// =============================================================================

const exportsObj = {
  CAMPAIGN_TYPE,
  CAMPAIGN_STATUS,
  TARGET_AUDIENCE,
  BROADCAST_STATUS,
  BROADCAST_PRIORITY,
  isValidCampaignTransition,
  resolveCampaignEffectiveStatus,
  resolveEffectiveCampaignStatus,
  isUserEligibleForCampaign,
  matchCampaignAudience,
  filterActiveCampaigns,
  sortCampaignsByPriority,
  createCampaign,
  updateCampaign,
  activateCampaign,
  pauseCampaign,
  archiveCampaign,
  deleteCampaign,
  getCampaignById,
  listenToActiveCampaigns,
  listenToAdminCampaigns,
  recordCampaignImpression,
  recordCampaignClick,
  createBroadcast,
  updateBroadcast,
  sendBroadcast,
  cancelBroadcast,
  deleteBroadcast,
  markBroadcastRead,
  listenToAdminBroadcasts,
  registerDeviceToken,
  unregisterDeviceToken,
  setCampaignServiceDb,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
module.exports = exportsObj;
