/**
 * test_broadcast_notifications_e2e.cjs
 * Comprehensive E2E Test Suite for Real-time Broadcast Notifications Pipeline
 */

const assert = require('assert');
const campaignService = require('../packages/shared/services/campaignService');
const {
  TARGET_AUDIENCE,
  BROADCAST_STATUS,
  BROADCAST_PRIORITY,
  createBroadcast,
  sendBroadcast,
  cancelBroadcast,
  listenToAdminBroadcasts,
} = campaignService;

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: REAL-TIME BROADCAST NOTIFICATIONS PRODUCTION E2E');
console.log('======================================================================\n');

let totalTests = 0;
let passedTests = 0;

async function runAsyncTest(testName, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

async function runAllBroadcastTests() {
  let draftBroadcast = null;
  let scheduledBroadcast = null;

  await runAsyncTest('1. Create draft broadcast sets metadata, audience, priority & deep-link', async () => {
    draftBroadcast = await createBroadcast({
      title: 'Flash Sale: 50% Off Biryani! 🍗',
      body: 'Order now from top Mayiladuthurai restaurants and get free doorstep delivery.',
      deepLink: '/(tabs)/offers',
      targetAudience: TARGET_AUDIENCE.ALL_CUSTOMERS,
      priority: BROADCAST_PRIORITY.NORMAL,
    }, { adminId: 'adm_dispatch_1', adminName: 'Central Admin' });

    assert(draftBroadcast.id, 'Must have ID');
    assert.strictEqual(draftBroadcast.status, BROADCAST_STATUS.DRAFT);
    assert.strictEqual(draftBroadcast.targetAudience, TARGET_AUDIENCE.ALL_CUSTOMERS);
    assert.strictEqual(draftBroadcast.deepLink, '/(tabs)/offers');
    assert.strictEqual(draftBroadcast.priority, BROADCAST_PRIORITY.NORMAL);
  });

  await runAsyncTest('2. Create scheduled broadcast records future trigger time and status', async () => {
    const futureTime = new Date(Date.now() + 3600000).toISOString();
    scheduledBroadcast = await createBroadcast({
      title: 'Weekend Festival Special 🦚',
      body: 'Exclusive discounts this Saturday & Sunday across all stores.',
      deepLink: '/shops',
      targetAudience: TARGET_AUDIENCE.ALL_CUSTOMERS,
      priority: BROADCAST_PRIORITY.NORMAL,
      scheduledAt: futureTime,
    }, { adminId: 'adm_dispatch_1' });

    assert.strictEqual(scheduledBroadcast.status, BROADCAST_STATUS.SCHEDULED);
    assert.strictEqual(scheduledBroadcast.scheduledAt, futureTime);
  });

  await runAsyncTest('3. Real-time admin broadcast listener streams all broadcast records', async () => {
    let list = [];
    const unsub = listenToAdminBroadcasts((data) => {
      list = data;
    });
    assert(list.some(b => b.id === draftBroadcast.id), 'Draft broadcast must be visible in admin stream');
    assert(list.some(b => b.id === scheduledBroadcast.id), 'Scheduled broadcast must be visible in admin stream');
    unsub();
  });

  await runAsyncTest('4. Send broadcast processes recipient deliveries and updates stats', async () => {
    const sent = await sendBroadcast(draftBroadcast.id, { adminId: 'adm_dispatch_1' });
    assert.strictEqual(sent.status, BROADCAST_STATUS.SENT);
    assert(sent.sentAt, 'sentAt timestamp must be recorded');
    assert(typeof sent.successfulDeliveries === 'number', 'successfulDeliveries must be a number');
  });

  await runAsyncTest('5. Cancel scheduled broadcast updates status to CANCELLED', async () => {
    const cancelled = await cancelBroadcast(scheduledBroadcast.id, { adminId: 'adm_dispatch_1' });
    assert.strictEqual(cancelled.status, BROADCAST_STATUS.CANCELLED);
  });

  console.log('\n======================================================================');
  console.log(`  BROADCAST NOTIFICATIONS E2E RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllBroadcastTests();
