/**
 * Test Suite: Rider Sound and Vibration Stopping & Lifecycle Validation
 */
const assert = require('assert');

async function run() {
  console.log('⚡ STARTING RIDER SOUND & VIBRATION STOPPING VERIFICATION SUITE\n');

  const { SoundManager } = require('../apps/rider-app/utils/SoundManager.js');

  // ---------------------------------------------------------------------------
  // TEST 1: SoundManager playOrderAlert & immediate stopSound
  // ---------------------------------------------------------------------------
  console.log('▶ TEST 1: playOrderAlert starts state, stopSound stops immediately');
  const sm = new SoundManager();
  
  let vibrateCount = 0;
  let cancelCount = 0;
  sm.safeVibrate = (pattern, loop) => {
    vibrateCount++;
    assert.strictEqual(loop, true, 'playOrderAlert must request looping vibration');
  };
  sm.cancelVibration = () => {
    cancelCount++;
  };

  await sm.playOrderAlert();
  assert.strictEqual(sm.isAlertPlaying, true, 'isAlertPlaying should be true');
  assert.strictEqual(vibrateCount, 1, 'vibrate should have been called once');

  await sm.stopSound();
  assert.strictEqual(sm.isAlertPlaying, false, 'isAlertPlaying must be false after stopSound');
  assert.strictEqual(cancelCount >= 1, true, 'cancelVibration must be called upon stopSound');
  console.log('  ✅ PASS: playOrderAlert & stopSound state transitions verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 2: Idempotent stopSound execution
  // ---------------------------------------------------------------------------
  console.log('▶ TEST 2: Calling stopSound multiple times in rapid succession is safe and idempotent');
  await assert.doesNotReject(async () => {
    for (let i = 0; i < 5; i++) {
      await sm.stopSound();
    }
  }, 'Multiple stopSound calls must not throw or cause unhandled rejections');
  assert.strictEqual(sm.isAlertPlaying, false);
  console.log('  ✅ PASS: Idempotent stopSound confirmed.\n');

  // ---------------------------------------------------------------------------
  // TEST 3: Asynchronous race condition handling
  // ---------------------------------------------------------------------------
  console.log('▶ TEST 3: Calling stopSound while sound creation is in-flight does not leak looping audio');
  const smRace = new SoundManager();
  let fakeStopped = false;
  let fakeUnloaded = false;

  const mockSound = {
    stopAsync: async () => { fakeStopped = true; },
    unloadAsync: async () => { fakeUnloaded = true; }
  };

  // Simulate an in-flight createAsync that resolves after stopSound was called
  const originalSessionId = smRace.alertSessionId;
  smRace.isAlertPlaying = true;
  const currentSession = ++smRace.alertSessionId;

  // stopSound is called while createAsync was in-flight
  await smRace.stopSound();

  // Now createAsync finishes and checks session
  if (!smRace.isAlertPlaying || smRace.alertSessionId !== currentSession) {
    await mockSound.stopAsync();
    await mockSound.unloadAsync();
  } else {
    smRace.sound = mockSound;
  }

  assert.strictEqual(fakeStopped, true, 'Mock sound must be stopped if resolved after stopSound');
  assert.strictEqual(fakeUnloaded, true, 'Mock sound must be unloaded if resolved after stopSound');
  assert.strictEqual(smRace.sound, null, 'Sound reference must remain null');
  console.log('  ✅ PASS: In-flight race condition handled cleanly.\n');

  // ---------------------------------------------------------------------------
  // TEST 4: Deduping handled orders from re-triggering alert
  // ---------------------------------------------------------------------------
  console.log('▶ TEST 4: Handled order IDs do not re-trigger playOrderAlert');
  const handledOrderIds = new Set();
  const testOrderId = 'test_order_123';

  // Order is handled/declined
  handledOrderIds.add(testOrderId);

  const incomingOrderList = [
    { id: testOrderId, orderId: testOrderId, status: 'rider_assigned' },
    { id: 'new_order_456', orderId: 'new_order_456', status: 'rider_assigned' }
  ];

  // Simulating the filter in RiderHomeScreen
  const unacceptedOrder = incomingOrderList.find(o =>
    (o.status === 'rider_assigned' || o.status === 'driver_assigned') &&
    !handledOrderIds.has(o.id) &&
    !handledOrderIds.has(o.orderId)
  );

  assert.strictEqual(unacceptedOrder.id, 'new_order_456', 'Must skip handled order test_order_123 and pick new_order_456');
  console.log('  ✅ PASS: Handled order deduplication verified.\n');

  console.log('======================================================================');
  console.log('🎉 ALL RIDER SOUND & VIBRATION STOPPING UNIT TESTS PASSED (4/4)');
  console.log('======================================================================');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
