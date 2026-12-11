/**
 * NammaMayur — Platform-Wide Immutable Audit Logging Service
 * 
 * Provides decoupled audit logging primitives used across:
 * - Admin Operations
 * - Unified Notification Dispatch
 * - Marketing & Promotions Hub
 * - Order & Ride Lifecycle
 */

import {
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit as firestoreLimit,
  onSnapshot,
} from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';

/**
 * Platform-wide immutable audit event recorder.
 */
export async function recordAuditEvent(eventData) {
  if (!db) return null;

  const eventId = eventData.eventId || `audit_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const logDoc = {
    eventId,
    eventType: eventData.eventType || 'SYSTEM_ACTION',
    orderId: eventData.orderId || null,
    serviceType: eventData.serviceType || 'GENERAL',
    actorId: eventData.actorId || 'SYSTEM',
    actorRole: eventData.actorRole || 'SYSTEM',
    actorName: eventData.actorName || 'System',
    targetId: eventData.targetId || null,
    targetRole: eventData.targetRole || null,
    channel: eventData.channel || 'IN_APP',
    soundPlayed: !!eventData.soundPlayed,
    pushSent: !!eventData.pushSent,
    inAppCreated: !!eventData.inAppCreated,
    metadata: eventData.metadata || {},
    timestamp: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'audit_logs', eventId), logDoc);
  } catch (err) {
    console.warn('[AuditService] recordAuditEvent write notice:', err?.message);
  }

  return logDoc;
}

/**
 * Query platform-wide immutable audit logs.
 */
export async function getPlatformAuditLogs({
  maxResults = 50,
  serviceType = null,
  eventType = null,
  actorRole = null,
} = {}) {
  if (!db) return [];
  try {
    let q = query(
      collection(db, 'audit_logs'),
      orderBy('timestamp', 'desc'),
      firestoreLimit(maxResults)
    );

    if (serviceType) {
      q = query(
        collection(db, 'audit_logs'),
        where('serviceType', '==', serviceType),
        orderBy('timestamp', 'desc'),
        firestoreLimit(maxResults)
      );
    }

    const snap = await getDocs(q);
    let results = snap.docs.map((d) => d.data());

    if (eventType) {
      results = results.filter((r) => r.eventType === eventType);
    }
    if (actorRole) {
      results = results.filter((r) => r.actorRole === actorRole);
    }

    return results;
  } catch (err) {
    console.warn('[AuditService] getPlatformAuditLogs notice:', err?.message);
    return [];
  }
}

/**
 * Realtime listener for platform audit logs.
 */
export function listenToPlatformAuditLogs(callback, limitCount = 50) {
  if (!db) return () => {};
  const q = query(
    collection(db, 'audit_logs'),
    orderBy('timestamp', 'desc'),
    firestoreLimit(limitCount)
  );

  return onSnapshot(
    q,
    (snap) => {
      const logs = snap.docs.map((d) => d.data());
      if (typeof callback === 'function') {
        callback(logs);
      }
    },
    (err) => {
      console.warn('[AuditService] listenToPlatformAuditLogs warning:', err?.message);
      if (typeof callback === 'function') {
        callback([]);
      }
    }
  );
}

// Canonical Aliases
export const listenToAuditLogs = listenToPlatformAuditLogs;
