/**
 * test_campaign_realtime_e2e.cjs
 * Comprehensive E2E Test Suite for Campaign Lifecycle & Realtime Synchronization
 */

const assert = require('assert');
const campaignService = require('../packages/shared/services/campaignService');
const {
  CAMPAIGN_TYPE,
  CAMPAIGN_STATUS,
  TARGET_AUDIENCE,
  isValidCampaignTransition,
  resolveCampaignEffectiveStatus,
  createCampaign,
  updateCampaign,
  activateCampaign,
  pauseCampaign,
  archiveCampaign,
  deleteCampaign,
  getCampaignById,
  recordCampaignImpression,
  recordCampaignClick,
  listenToActiveCampaigns,
  listenToAdminCampaigns,
} = campaignService;

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: CAMPAIGN LIFECYCLE & REALTIME SYNC PRODUCTION E2E');
console.log('======================================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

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

async function runAllCampaignTests() {
  runTest('1. Valid campaign transitions obey strict lifecycle state machine', () => {
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.ACTIVE), 'DRAFT -> ACTIVE allowed');
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.SCHEDULED), 'DRAFT -> SCHEDULED allowed');
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.PAUSED), 'ACTIVE -> PAUSED allowed');
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.PAUSED, CAMPAIGN_STATUS.ACTIVE), 'PAUSED -> ACTIVE allowed');
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.COMPLETED), 'ACTIVE -> COMPLETED allowed');
    assert(isValidCampaignTransition(CAMPAIGN_STATUS.COMPLETED, CAMPAIGN_STATUS.ARCHIVED), 'COMPLETED -> ARCHIVED allowed');
  });

  runTest('2. Invalid campaign transitions are strictly rejected', () => {
    assert(!isValidCampaignTransition(CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.COMPLETED), 'DRAFT cannot jump to COMPLETED');
    assert(!isValidCampaignTransition(CAMPAIGN_STATUS.COMPLETED, CAMPAIGN_STATUS.ACTIVE), 'COMPLETED cannot jump directly to ACTIVE');
  });

  runTest('3. Effective status resolution computes time-window boundaries accurately', () => {
    const now = Date.now();
    const futureCampaign = {
      status: CAMPAIGN_STATUS.SCHEDULED,
      startAt: new Date(now + 100000).toISOString(),
      endAt: new Date(now + 200000).toISOString(),
    };
    assert.strictEqual(resolveCampaignEffectiveStatus(futureCampaign), CAMPAIGN_STATUS.SCHEDULED);

    const activeScheduled = {
      status: CAMPAIGN_STATUS.SCHEDULED,
      startAt: new Date(now - 10000).toISOString(),
      endAt: new Date(now + 100000).toISOString(),
    };
    assert.strictEqual(resolveCampaignEffectiveStatus(activeScheduled), CAMPAIGN_STATUS.ACTIVE);

    const expiredCampaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      startAt: new Date(now - 200000).toISOString(),
      endAt: new Date(now - 100000).toISOString(),
    };
    assert.strictEqual(resolveCampaignEffectiveStatus(expiredCampaign), CAMPAIGN_STATUS.COMPLETED);
  });

  let testCampaign = null;

  await runAsyncTest('4. Create campaign initializes with default metrics and audit metadata', async () => {
    testCampaign = await createCampaign({
      title: 'Summer Mega Feast 2026',
      description: 'Flat 30% discount on all food items',
      type: CAMPAIGN_TYPE.BANNER,
      status: CAMPAIGN_STATUS.DRAFT,
      targetAudience: TARGET_AUDIENCE.ALL_CUSTOMERS,
      priority: 5,
    }, { adminId: 'adm_tester_1', adminName: 'Chief Marketing Officer' });

    assert(testCampaign.id, 'Must generate unique ID');
    assert.strictEqual(testCampaign.title, 'Summer Mega Feast 2026');
    assert.strictEqual(testCampaign.status, CAMPAIGN_STATUS.DRAFT);
    assert.strictEqual(testCampaign.impressions, 0);
    assert.strictEqual(testCampaign.clicks, 0);
    assert.strictEqual(testCampaign.createdBy, 'adm_tester_1');
  });

  await runAsyncTest('5. Activate campaign switches status to ACTIVE and enables visibility', async () => {
    const activated = await activateCampaign(testCampaign.id, { adminId: 'adm_tester_1' });
    assert.strictEqual(activated.status, CAMPAIGN_STATUS.ACTIVE);
    assert.strictEqual(activated.isActive, true);
  });

  await runAsyncTest('6. Realtime customer subscription filters and receives only active campaigns', async () => {
    let received = [];
    const unsub = listenToActiveCampaigns((list) => {
      received = list;
    });
    assert(received.some(c => c.id === testCampaign.id), 'Active campaign must appear in customer stream');
    unsub();
  });

  await runAsyncTest('7. Pause campaign removes it from customer stream instantly', async () => {
    await pauseCampaign(testCampaign.id, { adminId: 'adm_tester_1' });
    let received = [];
    const unsub = listenToActiveCampaigns((list) => {
      received = list;
    });
    assert(!received.some(c => c.id === testCampaign.id), 'Paused campaign must not appear in active customer stream');
    unsub();
  });

  await runAsyncTest('8. Session-debounced impression tracking records unique view counts', async () => {
    await activateCampaign(testCampaign.id, { adminId: 'adm_tester_1' });
    await recordCampaignImpression(testCampaign.id, 'cust_101', 'session_abc');
    await recordCampaignImpression(testCampaign.id, 'cust_101', 'session_abc'); // duplicate in same session
    const current = await getCampaignById(testCampaign.id);
    assert.strictEqual(current.impressions, 1, 'Duplicate impression in same session must be ignored');
  });

  await runAsyncTest('9. Session-debounced click tracking increments click metrics', async () => {
    await recordCampaignClick(testCampaign.id, 'cust_101', 'session_abc');
    await recordCampaignClick(testCampaign.id, 'cust_101', 'session_abc'); // duplicate in same session
    const current = await getCampaignById(testCampaign.id);
    assert.strictEqual(current.clicks, 1, 'Duplicate click in same session must be ignored');
  });

  await runAsyncTest('10. Archive campaign marks status as ARCHIVED and cleans up active state', async () => {
    const archived = await archiveCampaign(testCampaign.id, { adminId: 'adm_tester_1' });
    assert.strictEqual(archived.status, CAMPAIGN_STATUS.ARCHIVED);
    assert.strictEqual(archived.isActive, false);
  });

  await runAsyncTest('11. Delete campaign removes campaign record cleanly', async () => {
    const deleted = await deleteCampaign(testCampaign.id);
    assert.strictEqual(deleted, true);
  });

  console.log('\n======================================================================');
  console.log(`  CAMPAIGN REALTIME E2E RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllCampaignTests();
