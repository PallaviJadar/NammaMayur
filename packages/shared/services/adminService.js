/**
 * NammaMayur — Production Super Admin & Administration Management Service
 * 
 * Implements strict hierarchy:
 * SUPER_ADMIN -> ADMIN -> RIDER/DRIVER -> CUSTOMER
 * 
 * Provides:
 * - Admin team registry & account lifecycle
 * - Permission assignment and revocation
 * - Global notification and alert sound configuration
 * - Platform-wide immutable audit log querying & recording
 * - Global platform settings management
 */

import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import {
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
  limit as firestoreLimit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import app, { auth, db } from '../firebaseConfig';
import { recordAuditEvent } from './auditService';

export const ADMIN_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  OPERATIONS: 'OPERATIONS',
  SUPPORT: 'SUPPORT',
};

export const SUPER_ADMIN_EMAILS = [
  'admin@example.com',
  'support@example.com',
];

export const DEFAULT_NOTIFICATION_CONFIG = {
  soundEnabled: true,
  hapticEnabled: true,
  criticalAlertsEnabled: true,
  normalAlertsEnabled: true,
  operationalCategories: {
    food: true,
    shops: true,
    grocery: true,
    personalShopper: true,
    taxi: true,
  },
  alertRepeatIntervalSeconds: 3,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_ADMIN_PLATFORM_CONFIG = {
  maintenanceMode: false,
  broadcastBanner: '',
  broadcastBannerActive: false,
  servicesActive: {
    food: true,
    shops: true,
    grocery: true,
    personalShopper: true,
    taxi: true,
  },
  updatedAt: new Date().toISOString(),
};

/**
 * Checks if a user is authoritatively a Super Admin.
 */
export function isSuperAdminUser(user) {
  if (!user) return false;
  const email = (user.email || '').toLowerCase().trim();
  if (SUPER_ADMIN_EMAILS.includes(email)) return true;
  if (user.role === 'SUPER_ADMIN' || user.customClaims?.role === 'SUPER_ADMIN' || user.customClaims?.super_admin === true) {
    return true;
  }
  return false;
}

/**
 * List all Admin accounts (Super Admin & Admin accessible).
 */
export async function listAdmins() {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => ({
      id: d.id,
      adminId: d.id,
      ...d.data(),
    }));
  } catch (err) {
    console.error('[AdminService] listAdmins error:', err);
    return [];
  }
}

/**
 * Realtime listener for Admin accounts.
 */
export function listenToAdmins(callback) {
  if (!db) return () => {};
  const q = query(collection(db, 'admins'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        adminId: d.id,
        ...d.data(),
      }));
      callback(list);
    },
    (err) => {
      console.warn('[AdminService] listenToAdmins snapshot error:', err);
    }
  );
}

/**
 * Creates a new Administrator account (Super Admin ONLY).
 */
export async function createAdminAccount({
  email,
  password,
  name,
  phone = '',
  role = ADMIN_ROLES.ADMIN,
  permissions = ['orders', 'catalog', 'merchants', 'drivers'],
  createdBy = 'SUPER_ADMIN',
}) {
  const currentUser = auth.currentUser;
  if (!currentUser || !isSuperAdminUser(currentUser)) {
    throw new Error('Unauthorized: Only Super Administrator can create admin accounts.');
  }

  if (!email || !email.includes('@')) {
    throw new Error('A valid administrator email address is required.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (!name || !name.trim()) {
    throw new Error('Administrator full name is required.');
  }

  const cleanEmail = email.trim().toLowerCase();

  // Secondary Firebase Auth instance to avoid logging out the current Super Admin
  const tempAppName = `AdminCreate_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const secondaryApp = initializeApp(app.options, tempAppName);
  const secondaryAuth = getAuth(secondaryApp);

  let newUid = null;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    newUid = cred.user.uid;
  } catch (err) {
    if (err.code === 'auth/email-already-in-use') {
      throw new Error('An account with this email already exists.');
    }
    throw new Error(`Failed to create admin auth user: ${err.message}`);
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch (e) {}
  }

  const adminDocData = {
    uid: newUid,
    adminId: newUid,
    email: cleanEmail,
    name: name.trim(),
    phone: phone.trim(),
    role: role === ADMIN_ROLES.SUPER_ADMIN ? ADMIN_ROLES.SUPER_ADMIN : ADMIN_ROLES.ADMIN,
    permissions: Array.isArray(permissions) ? permissions : ['orders', 'catalog'],
    active: true,
    createdAt: new Date().toISOString(),
    createdBy: currentUser.email || createdBy,
    updatedAt: new Date().toISOString(),
  };

  await setDoc(doc(db, 'admins', newUid), adminDocData, { merge: true });

  await recordAuditEvent({
    eventType: 'ADMIN_ACCOUNT_CREATED',
    actorId: currentUser.uid,
    actorRole: 'SUPER_ADMIN',
    actorName: currentUser.email,
    targetId: newUid,
    targetRole: adminDocData.role,
    metadata: {
      email: cleanEmail,
      name: name.trim(),
      permissions: adminDocData.permissions,
    },
  });

  return adminDocData;
}

/**
 * Updates an Admin account status or permissions (Super Admin ONLY).
 */
export async function updateAdminStatus(adminId, updates = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser || !isSuperAdminUser(currentUser)) {
    throw new Error('Unauthorized: Only Super Administrator can update admin accounts.');
  }

  if (!adminId) {
    throw new Error('adminId is required.');
  }

  // Prevent modifying protected super admin accounts
  const targetDoc = await getDoc(doc(db, 'admins', adminId));
  if (targetDoc.exists()) {
    const data = targetDoc.data();
    if (SUPER_ADMIN_EMAILS.includes((data.email || '').toLowerCase())) {
      if (updates.active === false || updates.role === 'ADMIN') {
        throw new Error('Cannot disable or demote the primary Global Super Admin account.');
      }
    }
  }

  const cleanUpdates = {
    ...updates,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.email || 'SUPER_ADMIN',
  };

  await updateDoc(doc(db, 'admins', adminId), cleanUpdates);

  await recordAuditEvent({
    eventType: 'ADMIN_ACCOUNT_UPDATED',
    actorId: currentUser.uid,
    actorRole: 'SUPER_ADMIN',
    actorName: currentUser.email,
    targetId: adminId,
    metadata: updates,
  });

  return true;
}

/**
 * Deletes an Admin account (Super Admin ONLY).
 */
export async function deleteAdminAccount(adminId) {
  const currentUser = auth.currentUser;
  if (!currentUser || !isSuperAdminUser(currentUser)) {
    throw new Error('Unauthorized: Only Super Administrator can delete admin accounts.');
  }

  const targetDoc = await getDoc(doc(db, 'admins', adminId));
  if (targetDoc.exists()) {
    const data = targetDoc.data();
    if (SUPER_ADMIN_EMAILS.includes((data.email || '').toLowerCase())) {
      throw new Error('Cannot delete the primary Global Super Admin account.');
    }
  }

  await deleteDoc(doc(db, 'admins', adminId));

  await recordAuditEvent({
    eventType: 'ADMIN_ACCOUNT_DELETED',
    actorId: currentUser.uid,
    actorRole: 'SUPER_ADMIN',
    actorName: currentUser.email,
    targetId: adminId,
  });

  return true;
}

/**
 * Global notification & alert settings.
 */
export async function getGlobalNotificationConfig() {
  if (!db) return DEFAULT_NOTIFICATION_CONFIG;
  try {
    const snap = await getDoc(doc(db, 'notification_config', 'global'));
    if (snap.exists()) {
      return { ...DEFAULT_NOTIFICATION_CONFIG, ...snap.data() };
    }
  } catch (e) {}
  return DEFAULT_NOTIFICATION_CONFIG;
}

export function listenToGlobalNotificationConfig(callback) {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, 'notification_config', 'global'),
    (snap) => {
      if (snap.exists()) {
        callback({ ...DEFAULT_NOTIFICATION_CONFIG, ...snap.data() });
      } else {
        callback(DEFAULT_NOTIFICATION_CONFIG);
      }
    },
    () => {
      callback(DEFAULT_NOTIFICATION_CONFIG);
    }
  );
}

export async function updateGlobalNotificationConfig(configUpdates) {
  const currentUser = auth.currentUser;
  if (!currentUser || !isSuperAdminUser(currentUser)) {
    throw new Error('Unauthorized: Only Super Administrator can update notification settings.');
  }

  const updated = {
    ...configUpdates,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.email || 'SUPER_ADMIN',
  };

  await setDoc(doc(db, 'notification_config', 'global'), updated, { merge: true });

  await recordAuditEvent({
    eventType: 'NOTIFICATION_CONFIG_UPDATED',
    actorId: currentUser.uid,
    actorRole: 'SUPER_ADMIN',
    actorName: currentUser.email,
    metadata: configUpdates,
  });

  return updated;
}

/**
 * Global Platform Settings (maintenance, service toggles, banners).
 */
export async function getPlatformSettings() {
  if (!db) return DEFAULT_ADMIN_PLATFORM_CONFIG;
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (snap.exists()) {
      return { ...DEFAULT_ADMIN_PLATFORM_CONFIG, ...snap.data() };
    }
  } catch (e) {}
  return DEFAULT_ADMIN_PLATFORM_CONFIG;
}

export function listenToPlatformSettings(callback) {
  if (!db) return () => {};
  return onSnapshot(
    doc(db, 'platform_settings', 'global'),
    (snap) => {
      if (snap.exists()) {
        callback({ ...DEFAULT_ADMIN_PLATFORM_CONFIG, ...snap.data() });
      } else {
        callback(DEFAULT_ADMIN_PLATFORM_CONFIG);
      }
    },
    () => {
      callback(DEFAULT_ADMIN_PLATFORM_CONFIG);
    }
  );
}

export async function updatePlatformSettings(settingsUpdates) {
  const currentUser = auth.currentUser;
  if (!currentUser || !isSuperAdminUser(currentUser)) {
    throw new Error('Unauthorized: Only Super Administrator can update platform settings.');
  }

  const updated = {
    ...settingsUpdates,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.email || 'SUPER_ADMIN',
  };

  await setDoc(doc(db, 'platform_settings', 'global'), updated, { merge: true });

  await recordAuditEvent({
    eventType: 'PLATFORM_SETTINGS_UPDATED',
    actorId: currentUser.uid,
    actorRole: 'SUPER_ADMIN',
    actorName: currentUser.email,
    metadata: settingsUpdates,
  });

  return updated;
}

export const listenToAdminTeam = listenToAdmins;
export const updateAdminAccountStatus = updateAdminStatus;

