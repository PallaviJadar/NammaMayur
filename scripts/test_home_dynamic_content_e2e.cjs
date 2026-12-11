/**
 * test_home_dynamic_content_e2e.cjs
 * Comprehensive E2E Verification for Dynamic User Home Page, Banners, Ads, Campaigns & Offers
 */

const assert = require('assert');
const {
  filterActiveCampaigns,
  sortCampaignsByPriority,
  matchCampaignAudience,
  resolveEffectiveCampaignStatus,
  CAMPAIGN_STATUS,
  TARGET_AUDIENCE,
} = require('../packages/shared/services/campaignService');

async function runHomeDynamicContentTests() {
  console.log('\n======================================================================');
  console.log('  HOME DYNAMIC CONTENT, ADS, CAMPAIGNS & OFFERS E2E VERIFICATION');
  console.log('======================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}:`, err.message);
    }
  }

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 3600 * 1000).toISOString();
  const oneHourLater = new Date(now.getTime() + 3600 * 1000).toISOString();
  const yesterday = new Date(now.getTime() - 86400 * 1000).toISOString();
  const tomorrow = new Date(now.getTime() + 86400 * 1000).toISOString();

  // 1. Time-Window Automatic Scheduling: Future Scheduled Campaign is Hidden
  test('1. Time-Window: Future Scheduled Campaign (startAt > now) is hidden from customers', () => {
    const futureCampaign = {
      id: 'camp_future_1',
      title: 'Ugadi Special Sale',
      status: CAMPAIGN_STATUS.ACTIVE,
      isActive: true,
      startAt: oneHourLater,
      endAt: tomorrow,
    };
    const active = filterActiveCampaigns([futureCampaign], { role: 'CUSTOMER' });
    assert.strictEqual(active.length, 0, 'Future campaign must not be visible to customers');
  });

  // 2. Time-Window: Currently Active Campaign is Visible
  test('2. Time-Window: Currently Active Campaign (startAt <= now <= endAt) is visible', () => {
    const currentCampaign = {
      id: 'camp_current_1',
      title: 'Banhatti Monsoon Fest',
      status: CAMPAIGN_STATUS.ACTIVE,
      isActive: true,
      startAt: oneHourAgo,
      endAt: oneHourLater,
      priority: 50,
    };
    const active = filterActiveCampaigns([currentCampaign], { role: 'CUSTOMER' });
    assert.strictEqual(active.length, 1, 'Current active campaign must be visible');
    assert.strictEqual(active[0].id, 'camp_current_1');
  });

  // 3. Time-Window: Expired Campaign is Automatically Hidden
  test('3. Time-Window: Expired Campaign (endAt < now) is automatically hidden', () => {
    const expiredCampaign = {
      id: 'camp_expired_1',
      title: 'Diwali Midnight Flash',
      status: CAMPAIGN_STATUS.ACTIVE,
      isActive: true,
      startAt: yesterday,
      endAt: oneHourAgo,
    };
    const active = filterActiveCampaigns([expiredCampaign], { role: 'CUSTOMER' });
    assert.strictEqual(active.length, 0, 'Expired campaign must be hidden');
  });

  // 4. Deterministic Priority Ordering: Higher Priority Appears First
  test('4. Deterministic Ordering: Higher priority content appears first (priority: 100 > 80 > 50)', () => {
    const items = [
      { id: 'ad_low', priority: 10, title: 'Low Priority Ad' },
      { id: 'ad_high', priority: 100, title: 'Top Priority Banner' },
      { id: 'ad_mid', priority: 60, title: 'Medium Priority Offer' },
    ];
    const sorted = sortCampaignsByPriority(items);
    assert.strictEqual(sorted[0].id, 'ad_high');
    assert.strictEqual(sorted[1].id, 'ad_mid');
    assert.strictEqual(sorted[2].id, 'ad_low');
  });

  // 5. Admin Deactivation: status='paused' or isActive=false immediately hides content
  test('5. Realtime Admin Deactivation: Paused / Inactive content is removed from active feed', () => {
    const campaignList = [
      { id: 'camp_1', status: CAMPAIGN_STATUS.ACTIVE, isActive: true, startAt: oneHourAgo, endAt: oneHourLater },
      { id: 'camp_2', status: CAMPAIGN_STATUS.PAUSED, isActive: false, startAt: oneHourAgo, endAt: oneHourLater },
      { id: 'camp_3', status: CAMPAIGN_STATUS.ARCHIVED, isActive: false, startAt: oneHourAgo, endAt: oneHourLater },
    ];
    const active = filterActiveCampaigns(campaignList, { role: 'CUSTOMER' });
    assert.strictEqual(active.length, 1);
    assert.strictEqual(active[0].id, 'camp_1');
  });

  // 6. Realtime Merchant Status Evaluation
  test('6. Realtime Merchant Visibility: Inactive / Closed merchants correctly reflect isCurrentlyOpen', () => {
    const ADMIN_OVERRIDE = {
      NONE: 'NONE',
      FORCE_OPEN: 'FORCE_OPEN',
      FORCE_CLOSE: 'FORCE_CLOSE',
      TEMPORARILY_CLOSED: 'TEMPORARILY_CLOSED',
    };

    function isMerchantOpen(merchant) {
      if (!merchant) return false;
      const status = (merchant.status || '').toLowerCase();
      if (status !== 'active' && merchant.isActive !== true) return false;
      if (merchant.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN) return true;
      if (merchant.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE) return false;
      if (merchant.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED) return false;
      return merchant.isOpen !== false;
    }

    const activeMerchant = { status: 'active', isActive: true, isOpen: true, adminOverride: ADMIN_OVERRIDE.NONE };
    const closedMerchant = { status: 'active', isActive: true, adminOverride: ADMIN_OVERRIDE.FORCE_CLOSE };
    const inactiveMerchant = { status: 'inactive', isActive: false };

    assert.strictEqual(isMerchantOpen(activeMerchant), true);
    assert.strictEqual(isMerchantOpen(closedMerchant), false);
    assert.strictEqual(isMerchantOpen(inactiveMerchant), false);
  });

  // 7. Audience Targeting: New vs Existing Customers
  test('7. Audience Targeting: NEW_CUSTOMERS vs EXISTING_CUSTOMERS', () => {
    const newCustomer = { id: 'cust_new', role: 'CUSTOMER', orderCount: 0 };
    const existingCustomer = { id: 'cust_old', role: 'CUSTOMER', orderCount: 5 };

    const newPromo = { targetAudience: TARGET_AUDIENCE.NEW_CUSTOMERS };
    const existingPromo = { targetAudience: TARGET_AUDIENCE.EXISTING_CUSTOMERS };

    assert.strictEqual(matchCampaignAudience(newPromo, newCustomer), true);
    assert.strictEqual(matchCampaignAudience(newPromo, existingCustomer), false);

    assert.strictEqual(matchCampaignAudience(existingPromo, newCustomer), false);
    assert.strictEqual(matchCampaignAudience(existingPromo, existingCustomer), true);
  });

  // 8. Effective Lifecycle Status Auto-Resolution
  test('8. Effective Status Auto-Resolution: Scheduled vs Active vs Completed', () => {
    const futureDoc = { status: CAMPAIGN_STATUS.ACTIVE, startAt: oneHourLater, endAt: tomorrow };
    const currentDoc = { status: CAMPAIGN_STATUS.ACTIVE, startAt: oneHourAgo, endAt: oneHourLater };
    const expiredDoc = { status: CAMPAIGN_STATUS.ACTIVE, startAt: yesterday, endAt: oneHourAgo };

    assert.strictEqual(resolveEffectiveCampaignStatus(futureDoc), CAMPAIGN_STATUS.SCHEDULED);
    assert.strictEqual(resolveEffectiveCampaignStatus(currentDoc), CAMPAIGN_STATUS.ACTIVE);
    assert.strictEqual(resolveEffectiveCampaignStatus(expiredDoc), CAMPAIGN_STATUS.COMPLETED);
  });

  console.log(`\n======================================================================`);
  console.log(`  HOME DYNAMIC CONTENT TEST RESULTS: ${passed}/${total} PASS (${Math.round((passed/total)*100)}%)`);
  console.log(`======================================================================\n`);

  if (passed !== total) {
    process.exit(1);
  }
}

runHomeDynamicContentTests().catch((err) => {
  console.error('Fatal error running dynamic content tests:', err);
  process.exit(1);
});
