// Centralized Pending Order Navigation Store for Rider App
// Preserves order IDs from notification deep-links across React Native process restarts & auth hydration

let pendingOrderId = null;
const listeners = new Set();

export function setPendingOrderId(orderId) {
  if (!orderId || orderId === 'undefined' || orderId === 'null') return;
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : String(orderId);
  pendingOrderId = cleanId;
  listeners.forEach((listener) => {
    try {
      listener(cleanId);
    } catch (e) {
      console.warn('[NavigationStore] listener notice:', e?.message);
    }
  });
}

export function getPendingOrderId() {
  return pendingOrderId;
}

export function clearPendingOrderId() {
  pendingOrderId = null;
}

export function subscribePendingOrder(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  if (pendingOrderId) {
    try {
      listener(pendingOrderId);
    } catch (e) {}
  }
  return () => {
    listeners.delete(listener);
  };
}
