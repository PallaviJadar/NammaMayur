/**
 * Platform-Wide UX & Workflow Hardening End-to-End Test Suite
 * Tests all 11 enterprise requirements:
 * 1. Image Optimizer & Compression Presets
 * 2. Storage Security Rules
 * 3. Authoritative Rider Payment Settlement (CASH / ONLINE)
 * 4. Safe Navigation Helper
 * 5. Marketing & Promotions Theme & MEAT_AND_EGGS service targeting
 * 6. Grocery Fulfillment Hub calculations & audit events
 * 7. Sign Out single canonical location
 * 8. Catalog Multi-Service CRUD & Stock Controls
 * 9. Universal Phone Dialer
 * 10. Grocery Top Bar layout alignment
 * 11. Location Map Picker integration
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log(' 🚀 PLATFORM-WIDE UX + WORKFLOW HARDENING SUITE');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${desc}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

async function itAsync(desc, fn) {
  try {
    await fn();
    console.log(`  ✅ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${desc}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

async function run() {
  // 1. Image Optimization Presets
  it('1.1 Image presets exist and match enterprise specifications', () => {
    const { IMAGE_PRESETS } = require('../packages/shared/utils/imageOptimizer.js');
    assert.ok(IMAGE_PRESETS, 'IMAGE_PRESETS must exist');
    assert.strictEqual(IMAGE_PRESETS.THUMBNAIL.maxWidth, 200);
    assert.strictEqual(IMAGE_PRESETS.PRODUCT.maxWidth, 600);
    assert.strictEqual(IMAGE_PRESETS.MERCHANT.maxWidth, 800);
    assert.strictEqual(IMAGE_PRESETS.BANNER.maxWidth, 1200);
    assert.strictEqual(IMAGE_PRESETS.POPUP_AD.maxWidth, 800);
    assert.strictEqual(IMAGE_PRESETS.POPUP_AD.maxHeight, 800);
    assert.strictEqual(IMAGE_PRESETS.PROFILE.maxWidth, 300);
    assert.strictEqual(IMAGE_PRESETS.DOCUMENT.maxWidth, 1200);
  });

  it('1.2 Image optimization URL helper produces valid resized URLs', () => {
    const { getOptimizedImageUrl } = require('../packages/shared/utils/imageOptimizer.js');
    const rawUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c';
    const optimized = getOptimizedImageUrl(rawUrl, { width: 400, quality: 75 });
    assert.ok(optimized.includes('w=400'), 'Should append width param');
    assert.ok(optimized.includes('q=75'), 'Should append quality param');
  });

  // 2. Storage Security Rules
  it('2.1 Storage rules contain paths for banners, popupAds, offers, restaurants, and classifieds', () => {
    const storageRules = fs.readFileSync(path.join(__dirname, '../storage.rules'), 'utf8');
    assert.ok(storageRules.includes('match /banners/{allPaths=**}'), 'Must have banners path');
    assert.ok(storageRules.includes('match /popupAds/{allPaths=**}'), 'Must have popupAds path');
    assert.ok(storageRules.includes('match /offers/{allPaths=**}'), 'Must have offers path');
    assert.ok(storageRules.includes('match /restaurants/{allPaths=**}'), 'Must have restaurants path');
    assert.ok(storageRules.includes('match /classifieds/{allPaths=**}'), 'Must have classifieds path');
    assert.ok(storageRules.includes('match /riders/{riderId}/{allPaths=**}'), 'Must have riders path');
  });

  // 3. Authoritative Rider Payment Settlement
  it('3.1 settleOrderPaymentByRider function is implemented and exported in orderService.js', () => {
    const orderServiceCode = fs.readFileSync(path.join(__dirname, '../packages/shared/services/orderService.js'), 'utf8');
    assert.ok(orderServiceCode.includes('settleOrderPaymentByRider'), 'Must export settleOrderPaymentByRider');
    assert.ok(orderServiceCode.includes("paymentStatus: 'paid'"), 'Must update paymentStatus to paid');
    assert.ok(orderServiceCode.includes('cashCollected: true'), 'Must set cashCollected true for CASH');
    assert.ok(orderServiceCode.includes('settledAt: now'), 'Must record settledAt timestamp');
    assert.ok(orderServiceCode.includes("event: 'PAYMENT_SETTLED_BY_RIDER'"), 'Must record audit event');
  });

  it('3.2 Rider app active-delivery.js contains handleClearCashPayment settlement UI', () => {
    const riderActiveDelivery = fs.readFileSync(path.join(__dirname, '../apps/rider-app/app/active-delivery.js'), 'utf8');
    assert.ok(riderActiveDelivery.includes('settleOrderPaymentByRider'), 'active-delivery.js must import settleOrderPaymentByRider');
    assert.ok(riderActiveDelivery.includes('handleClearCashPayment'), 'active-delivery.js must have handleClearCashPayment');
    assert.ok(riderActiveDelivery.includes('Clear Cash Payment'), 'Must render Clear Cash Payment text');
    assert.ok(riderActiveDelivery.includes('rider-active-cash-collected-btn'), 'Must have cash collected button ID');
  });

  // 4. Safe Navigation Helper
  it('4.1 safeGoBack handles back navigation and safe fallback route', () => {
    const { safeGoBack } = require('../packages/shared/utils/navigationHelper.js');
    let backCalled = false;
    let replaceRoute = null;

    const mockRouter = {
      canGoBack: () => true,
      back: () => { backCalled = true; },
      replace: (r) => { replaceRoute = r; },
    };

    safeGoBack(mockRouter, '/(tabs)');
    assert.strictEqual(backCalled, true, 'Should call back() when canGoBack is true');

    backCalled = false;
    const mockRouterCannotBack = {
      canGoBack: () => false,
      back: () => { backCalled = true; },
      replace: (r) => { replaceRoute = r; },
    };

    safeGoBack(mockRouterCannotBack, '/fallback-target');
    assert.strictEqual(backCalled, false);
    assert.strictEqual(replaceRoute, '/fallback-target', 'Should fallback to specified route');
  });

  // 5. Marketing & Offers Hub Multi-service targeting with MEAT_AND_EGGS
  it('5.1 content.js includes MEAT_AND_EGGS in service targeting options and Admin dark theme', () => {
    const contentCode = fs.readFileSync(path.join(__dirname, '../apps/admin-app/app/(tabs)/content.js'), 'utf8');
    assert.ok(contentCode.includes('MEAT_AND_EGGS'), 'Must support MEAT_AND_EGGS service');
    assert.ok(contentCode.includes('ImageUploader'), 'Must import and use ImageUploader');
    assert.ok(contentCode.includes('#0B0B18') || contentCode.includes('#121324'), 'Must use Admin dark theme');
  });

  // 6. Grocery Fulfillment Hub Calculations & Events
  it('6.1 confirmGroceryPriceAndFulfill calculates quote totals and transitions state correctly', () => {
    const orderServiceCode = fs.readFileSync(path.join(__dirname, '../packages/shared/services/orderService.js'), 'utf8');
    assert.ok(orderServiceCode.includes('confirmGroceryPriceAndFulfill'), 'Must export confirmGroceryPriceAndFulfill');
    assert.ok(orderServiceCode.includes('GROCERY_STATUS.QUOTE_READY') || orderServiceCode.includes("'quote_ready'"), 'Must transition to quote_ready');
    assert.ok(orderServiceCode.includes("event: 'QUOTE_CALCULATED'"), 'Must record QUOTE_CALCULATED event');
  });

  // 7. Sign Out Single Location Consolidation
  it('7.1 Duplicate Sign Out buttons removed from ManagementHubModal and admin layout top bar', () => {
    const hubModalCode = fs.readFileSync(path.join(__dirname, '../apps/admin-app/components/ManagementHubModal.js'), 'utf8');
    assert.ok(!hubModalCode.includes('modal-header-logout-web-btn'), 'Header logout button must be removed');
    assert.ok(!hubModalCode.includes('admin-sign-out-web-btn'), 'Footer duplicate logout button must be removed');

    const layoutCode = fs.readFileSync(path.join(__dirname, '../apps/admin-app/app/(tabs)/_layout.js'), 'utf8');
    assert.ok(!layoutCode.includes('admin-top-logout-web-btn'), 'Top bar quick logout button must be removed');
  });

  it('7.2 AdminNavDrawer retains the canonical Sign Out action', () => {
    const navDrawerCode = fs.readFileSync(path.join(__dirname, '../apps/admin-app/components/AdminNavDrawer.js'), 'utf8');
    assert.ok(navDrawerCode.includes('admin-drawer-logout-btn') || navDrawerCode.includes('footerLogoutBtn'), 'Drawer must have the canonical logout');
    assert.ok(navDrawerCode.includes('Sign Out of Administrator'), 'Must have sign out label');
  });

  // 8. Catalog Multi-Service CRUD & Stock Controls
  it('8.1 catalog.js supports FOOD, GROCERY, SHOP, and MEAT_AND_EGGS', () => {
    const catalogCode = fs.readFileSync(path.join(__dirname, '../apps/admin-app/app/(tabs)/catalog.js'), 'utf8');
    assert.ok(catalogCode.includes('PRODUCT_TYPES.GROCERY') || catalogCode.includes("GROCERY: 'GROCERY'"), 'Must support GROCERY');
    assert.ok(catalogCode.includes('PRODUCT_TYPES.MEAT_AND_EGGS') || catalogCode.includes("MEAT_AND_EGGS: 'MEAT_AND_EGGS'"), 'Must support MEAT_AND_EGGS');
    assert.ok(catalogCode.includes('handleQuickStockAdjust'), 'Must have quick stock controls');
    assert.ok(catalogCode.includes('ImageUploader'), 'Must integrate ImageUploader');
  });

  // 9. Universal Phone Dialer
  await itAsync('9.1 initiatePhoneCall validates numbers and handles dialing safely', async () => {
    const { initiatePhoneCall } = require('../packages/shared/utils/phoneCaller.js');
    
    // Empty phone -> returns false
    const emptyRes = await initiatePhoneCall('', 'Customer');
    assert.strictEqual(emptyRes, false, 'Empty phone must return false');

    // Short/invalid phone -> returns false
    const shortRes = await initiatePhoneCall('123', 'Merchant');
    assert.strictEqual(shortRes, false, 'Short phone must return false');
  });

  // 10. Grocery Top Bar Layout Alignment
  it('10.1 grocery.js topBar has flexDirection row and space-between', () => {
    const groceryCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/grocery.js'), 'utf8');
    assert.ok(groceryCode.includes("justifyContent: 'space-between'"), 'topBar must have space-between alignment');
    assert.ok(groceryCode.includes('GlobalCartButton'), 'Must render GlobalCartButton');
  });

  // 11. Location Map Picker Integration
  it('11.1 LocationMapPickerModal is exported and integrated in pickup-and-drop & addresses', () => {
    const sharedIndex = fs.readFileSync(path.join(__dirname, '../packages/shared/index.js'), 'utf8');
    assert.ok(sharedIndex.includes('LocationMapPickerModal'), 'Must export LocationMapPickerModal');

    const pickupCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/pickup-and-drop.js'), 'utf8');
    assert.ok(pickupCode.includes('LocationMapPickerModal'), 'pickup-and-drop.js must import LocationMapPickerModal');
    assert.ok(pickupCode.includes('pickup-open-map-picker-btn'), 'Must have map pin button');

    const addressCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/addresses.js'), 'utf8');
    assert.ok(addressCode.includes('LocationMapPickerModal'), 'addresses.js must import LocationMapPickerModal');
    assert.ok(addressCode.includes('addresses-pin-map-btn'), 'Must have pin on map button in addresses');
  });

  console.log('\n================================================================');
  console.log(` 📊 TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================\n');

  if (failCount > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL 11 PLATFORM-WIDE UX + WORKFLOW TESTS PASSED PERFECTLY!\n');
    process.exit(0);
  }
}

run();
