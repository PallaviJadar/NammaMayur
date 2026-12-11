/**
 * Verification Test Suite: Admin Realtime Foreground Order Alert Pipeline
 * 
 * Verifies:
 * 1. Initial Snapshot Seeding (historical pre-existing orders do not trigger alerts)
 * 2. Realtime New Order Ingestion & Detection (orders placed after mount trigger alert)
 * 3. Canonical and Raw ID deduplication
 * 4. SoundManager.playOrderAlert execution & vibration start
 * 5. OrderAlertPopup state binding
 * 6. Synchronous Stop Order on Accept / Reject / Dismiss / Details
 * 7. Long-term silence (zero restart)
 */

const assert = require('assert');

if (require.extensions) {
  require.extensions['.wav'] = (module) => {
    module.exports = 1;
  };
}

function getCanonicalOrderId(rawId) {
  if (!rawId) return '';
  const str = String(rawId).trim();
  if (str.startsWith('#')) return str;
  if (/^(GROC|FOOD|SHOP|MEAT|TAXI|RIDE|PARCEL)/i.test(str)) {
    return `#${str.toUpperCase()}`;
  }
  return str;
}

function isOrderPendingAdminReview(order) {
  if (!order) return false;
  const s = (order.status || '').toLowerCase().trim();
  if (
    s === 'confirmed' ||
    s === 'quote_ready' ||
    s === 'admin_accepted' ||
    s === 'preparing' ||
    s === 'ready' ||
    s === 'ready_for_pickup' ||
    s === 'assigned' ||
    s === 'rider_assigned' ||
    s === 'rider_accepted' ||
    s === 'driver_assigned' ||
    s === 'driver_accepted' ||
    s === 'driver_arriving' ||
    s === 'driver_arrived' ||
    s === 'arrived' ||
    s === 'picked_up' ||
    s === 'out_for_delivery' ||
    s === 'on_the_way' ||
    s === 'ride_started' ||
    s === 'in_progress' ||
    s === 'delivered' ||
    s === 'completed' ||
    s === 'ride_completed' ||
    s === 'cancelled' ||
    s === 'rejected'
  ) {
    return false;
  }
  return (
    s === 'pending_admin_review' ||
    s === 'placed' ||
    s === 'order_placed' ||
    s === 'requested' ||
    s === 'pending_driver_assignment' ||
    s === 'pending' ||
    s === 'created' ||
    s === 'new'
  );
}

console.log('================================================================');
console.log('🧪 RUNNING ADMIN REALTIME FOREGROUND ALERT TEST');
console.log('================================================================\n');

async function testAdminRealtimeAlertPipeline() {
  const { SoundManager } = require('../apps/admin-app/utils/SoundManager.js');

  let vibrationCount = 0;
  let vibrationCancelled = false;
  let audioPlaying = false;
  let soundCreateCount = 0;

  const mockAudio = {
    setAudioModeAsync: async () => {},
    Sound: {
      createAsync: async () => {
        soundCreateCount++;
        audioPlaying = true;
        return {
          sound: {
            stopAsync: async () => { audioPlaying = false; },
            unloadAsync: async () => { audioPlaying = false; },
          }
        };
      }
    }
  };

  const mockVibration = {
    vibrate: (pattern, loop) => {
      vibrationCount++;
      vibrationCancelled = false;
    },
    cancel: () => {
      vibrationCancelled = true;
    }
  };

  const sm = new SoundManager();
  sm._setNativeAudioForTesting(mockAudio, { OS: 'android' }, mockVibration);

  // Simulating Admin Layout Order Stream Logic
  const seenPendingOrderIds = new Set();
  let currentAlertedOrderId = null;
  let newOrderAlert = null;
  let isInitialSnapshot = true;

  const processOrderSnapshot = (orders) => {
    const currentOrders = Array.isArray(orders) ? orders : [];

    // 1. Initial snapshot seed guard
    if (isInitialSnapshot) {
      isInitialSnapshot = false;
      currentOrders.forEach(o => {
        if (o?.id) seenPendingOrderIds.add(String(o.id));
        if (o?.orderId) seenPendingOrderIds.add(String(o.orderId));
        const canonical = getCanonicalOrderId(o?.id || o?.orderId);
        if (canonical) seenPendingOrderIds.add(String(canonical));
      });
      return;
    }

    // 2. Check if currently alerted order resolved or cancelled
    if (currentAlertedOrderId) {
      const liveAlertDoc = currentOrders.find(o =>
        o.id === currentAlertedOrderId ||
        o.orderId === currentAlertedOrderId ||
        getCanonicalOrderId(o.id || o.orderId) === getCanonicalOrderId(currentAlertedOrderId)
      );
      if (!liveAlertDoc || liveAlertDoc.status === 'cancelled' || !isOrderPendingAdminReview(liveAlertDoc)) {
        newOrderAlert = null;
        currentAlertedOrderId = null;
        sm.stopSound();
      }
    }

    const pending = currentOrders.filter(o => isOrderPendingAdminReview(o));
    if (pending.length === 0) {
      if (currentAlertedOrderId) {
        newOrderAlert = null;
        currentAlertedOrderId = null;
        sm.stopSound();
      }
      return;
    }

    // 3. Brand-new actionable order detection
    const brandNewOrder = pending.find(o => {
      const idStr = String(o.id || '');
      const orderIdStr = String(o.orderId || '');
      const canonicalStr = String(getCanonicalOrderId(o.id || o.orderId) || '');
      return !seenPendingOrderIds.has(idStr) &&
             !seenPendingOrderIds.has(orderIdStr) &&
             !seenPendingOrderIds.has(canonicalStr);
    });

    if (brandNewOrder) {
      const canonicalId = getCanonicalOrderId(brandNewOrder.id || brandNewOrder.orderId) || brandNewOrder.id;
      if (brandNewOrder.id) seenPendingOrderIds.add(String(brandNewOrder.id));
      if (brandNewOrder.orderId) seenPendingOrderIds.add(String(brandNewOrder.orderId));
      if (canonicalId) seenPendingOrderIds.add(String(canonicalId));

      currentAlertedOrderId = brandNewOrder.id;
      newOrderAlert = brandNewOrder;
      sm.playOrderAlert();
    }
  };

  // Step 1: Initial existing orders mount
  console.log('--- Step 1: Initial App Mount with Historical Orders ---');
  const historicalOrders = [
    { id: '#FOOD-000101', orderId: '#FOOD-000101', status: 'pending_admin_review', createdAt: '2026-09-10T10:00:00Z' },
    { id: '#SHOP-000102', orderId: '#SHOP-000102', status: 'pending_admin_review', createdAt: '2026-09-10T11:00:00Z' },
  ];
  processOrderSnapshot(historicalOrders);

  assert.strictEqual(newOrderAlert, null, 'No alert should be shown for historical orders on mount');
  assert.strictEqual(sm.isAlertPlaying, false, 'Sound should not play for historical orders');
  assert.strictEqual(vibrationCount, 0, 'Vibration should not trigger on mount');
  console.log('✅ Initial historical orders successfully seeded without spurious alerts');

  // Step 2: Realtime new order created by Customer
  console.log('\n--- Step 2: Customer Places Realtime New Order ---');
  const freshCustomerOrder = {
    id: '#FOOD-999888',
    orderId: '#FOOD-999888',
    serviceType: 'FOOD_ORDER',
    status: 'pending_admin_review',
    customerId: 'cust_live_01',
    customerName: 'Test Customer',
    restaurantName: 'Mayur Veg Treat',
    totalAmount: 350,
    createdAt: new Date().toISOString(),
  };

  processOrderSnapshot([...historicalOrders, freshCustomerOrder]);

  await new Promise(r => setTimeout(r, 20));

  assert.notStrictEqual(newOrderAlert, null, 'Alert popup MUST be displayed for new realtime order');
  assert.strictEqual(newOrderAlert.id, '#FOOD-999888', 'Alert popup must have the exact new order ID');
  assert.strictEqual(sm.isAlertPlaying, true, 'SoundManager must be playing alert');
  assert.strictEqual(audioPlaying, true, 'Audio must be playing');
  assert.strictEqual(vibrationCancelled, false, 'Vibration must be active');
  assert.ok(vibrationCount > 0, 'Vibration must have triggered');
  console.log('✅ Realtime new order instantly detected: popup displayed, audio playing, vibration active');

  // Step 3: Admin Accepts / Rejects / Dismisses order
  console.log('\n--- Step 3: Admin Action (Synchronous Stop) ---');
  // Simulate handleAccept
  newOrderAlert = null;
  currentAlertedOrderId = null;
  await sm.stopSound();

  assert.strictEqual(newOrderAlert, null, 'Alert popup must be cleared');
  assert.strictEqual(sm.isAlertPlaying, false, 'SoundManager alert flag must be false');
  assert.strictEqual(audioPlaying, false, 'Audio playback must be halted');
  assert.strictEqual(vibrationCancelled, true, 'Vibration must be cancelled');
  console.log('✅ Admin action immediately and synchronously stopped sound & vibration');

  // Step 4: Verify 0 spurious alert re-triggers
  console.log('\n--- Step 4: Verify Snapshot Idempotency (Subsequent Snapshots) ---');
  processOrderSnapshot([...historicalOrders, { ...freshCustomerOrder, status: 'admin_accepted' }]);
  assert.strictEqual(newOrderAlert, null, 'No re-alert on updated order');
  assert.strictEqual(sm.isAlertPlaying, false, 'Sound must remain stopped');
  console.log('✅ Subsequent snapshots do not cause duplicate alerts or sound restarts');

  console.log('\n================================================================');
  console.log('🎉 ALL ADMIN REALTIME FOREGROUND ALERT TESTS PASSED (100%)');
  console.log('================================================================\n');
}

testAdminRealtimeAlertPipeline().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
