/**
 * NammaMayur — Feature Flags & Emergency Kill Switch Engine
 * Realtime Firestore Integration (Project: your-firebase-project-id)
 */

import { db } from '../firebaseConfig';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';

export const DEFAULT_FEATURE_FLAGS = {
  // Service Toggles
  foodEnabled: true,
  shopsEnabled: true,
  groceryEnabled: true,
  meatEggsEnabled: true,
  personalShopperEnabled: true,
  taxiEnabled: true,

  // Payment Toggles
  codEnabled: true,
  manualUpiEnabled: true,
  onlinePaymentEnabled: true,

  // Operational Features
  liveTrackingEnabled: true,
  automaticDispatchEnabled: false, // Default: Admin-assigned dispatch
  outOfZoneTaxiEnabled: true,
  customerCancellationEnabled: true,
  otpVerificationRequired: true,

  // Emergency Switches (Default: FALSE / Normal Operations)
  emergencyPlatformPause: false,
  emergencyTaxiPause: false,
  emergencyGroceryPause: false,
  emergencyMeatEggsPause: false,
  emergencyDispatchPause: false,
  emergencyPaymentPause: false,
};

let cachedFlags = { ...DEFAULT_FEATURE_FLAGS };

/**
 * Fetch feature flags from Firestore 'systemSettings/feature_flags'
 */
export async function getFeatureFlags() {
  if (!db) return cachedFlags;
  try {
    const snap = await getDoc(doc(db, 'systemSettings', 'feature_flags'));
    if (snap.exists()) {
      cachedFlags = { ...DEFAULT_FEATURE_FLAGS, ...snap.data() };
      return cachedFlags;
    }
  } catch (err) {
    console.warn('[NammaMayur Firebase] getFeatureFlags notice:', err?.message);
  }
  return cachedFlags;
}

/**
 * Listen to real-time feature flag updates
 */
export function listenToFeatureFlags(callback) {
  if (!db) {
    callback(cachedFlags);
    return () => {};
  }
  try {
    const ref = doc(db, 'systemSettings', 'feature_flags');
    return onSnapshot(ref, (snap) => {
      if (snap.exists()) {
        cachedFlags = { ...DEFAULT_FEATURE_FLAGS, ...snap.data() };
        callback(cachedFlags);
      } else {
        callback(DEFAULT_FEATURE_FLAGS);
      }
    }, (err) => {
      console.warn('[NammaMayur Firebase] Feature flags listener notice:', err?.message);
      callback(cachedFlags);
    });
  } catch (err) {
    callback(cachedFlags);
    return () => {};
  }
}

/**
 * Super Admin: Update feature flags with audit trail
 */
export async function updateFeatureFlags(newFlags, actor = { name: 'Super Admin', id: 'admin_root', role: 'SUPER_ADMIN' }, reason = 'Configuration update') {
  const now = new Date().toISOString();
  const updated = {
    ...cachedFlags,
    ...newFlags,
    updatedAt: now,
    updatedBy: actor.name,
    updatedById: actor.id,
    updatedByRole: actor.role,
    updateReason: reason,
  };

  cachedFlags = updated;

  if (db) {
    await setDoc(doc(db, 'systemSettings', 'feature_flags'), updated, { merge: true });
    
    // Log to immutable root audit_events
    try {
      const evtId = `EVT_FLAG_${Date.now()}`;
      await setDoc(doc(db, 'audit_events', evtId), {
        eventId: evtId,
        action: 'FEATURE_FLAGS_UPDATED',
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        reason,
        changes: newFlags,
        timestamp: now,
      });
    } catch (e) {}
  }

  return cachedFlags;
}

/**
 * Super Admin: Trigger Emergency Operational Switch
 */
export async function triggerEmergencySwitch(switchKey, value, actor, reason) {
  return updateFeatureFlags({ [switchKey]: value }, actor, `EMERGENCY ACTION: ${reason}`);
}

export default {
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  listenToFeatureFlags,
  updateFeatureFlags,
  triggerEmergencySwitch,
};
