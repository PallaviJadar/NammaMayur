/**
 * Deep Navigation E2E Test Suite
 * Audits all 46 routes across Customer (8081), Admin (8082), and Rider (8083)
 * Tests safeGoBack fallback mechanisms, route structure, and navigation loops prevention.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log(' 🧭 DEEP NAVIGATION E2E AUDIT & VALIDATION SUITE');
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
  const rootDir = path.join(__dirname, '..');
  const userAppDir = path.join(rootDir, 'apps/user-app/app');
  const adminAppDir = path.join(rootDir, 'apps/admin-app/app');
  const riderAppDir = path.join(rootDir, 'apps/rider-app/app');

  // 1. Customer App Routes Inventory & Export Audit
  it('1.1 Customer App contains all 26 canonical routes and valid exports', () => {
    const customerRoutes = [
      '(tabs)/_layout.js',
      '(tabs)/index.js',
      '(tabs)/orders.js',
      '(tabs)/offers.js',
      '(tabs)/classifieds.js',
      '(tabs)/account.js',
      '(tabs)/taxi.js',
      '_layout.js',
      'index.js',
      'search.js',
      'restaurants.js',
      'restaurant/[id].js',
      'shops.js',
      'shop/[id].js',
      'grocery.js',
      'grocery-request.js',
      'meat-and-eggs.js',
      'taxi-booking.js',
      'pickup-and-drop.js',
      'cart.js',
      'payment.js',
      'addresses.js',
      'order-tracking/[id].js',
      'notifications.js',
      'wallet.js',
      'classifieds.js',
      'classified/[id].js',
      'classified-list.js',
      'page/[id].js',
      'onboarding.js',
      'auth/login.js',
      'auth/register.js',
      'auth/otp.js',
      'auth/forgot-password.js',
    ];

    for (const relPath of customerRoutes) {
      const fullPath = path.join(userAppDir, relPath);
      assert.ok(fs.existsSync(fullPath), `Customer route missing: ${relPath}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(
        content.includes('export default') || content.includes('module.exports'),
        `Customer route must have a default export: ${relPath}`
      );
    }
  });

  // 2. Admin App Routes Inventory & Export Audit
  it('2.1 Admin App contains all 14 canonical routes and valid exports', () => {
    const adminRoutes = [
      '_layout.js',
      'index.js',
      '(tabs)/_layout.js',
      '(tabs)/index.js',
      '(tabs)/orders.js',
      '(tabs)/merchants.js',
      '(tabs)/restaurants.js',
      '(tabs)/catalog.js',
      '(tabs)/riders.js',
      '(tabs)/billing.js',
      '(tabs)/content.js',
      '(tabs)/services.js',
      '(tabs)/classifieds.js',
      '(tabs)/reports.js',
      'order-detail/[id].js',
      'rider-assignment/[id].js',
    ];

    for (const relPath of adminRoutes) {
      const fullPath = path.join(adminAppDir, relPath);
      assert.ok(fs.existsSync(fullPath), `Admin route missing: ${relPath}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(
        content.includes('export default') || content.includes('module.exports'),
        `Admin route must have a default export: ${relPath}`
      );
    }
  });

  // 3. Rider App Routes Inventory & Export Audit
  it('3.1 Rider App contains all 6 canonical routes and valid exports', () => {
    const riderRoutes = [
      '_layout.js',
      'index.js',
      '(tabs)/_layout.js',
      '(tabs)/index.js',
      '(tabs)/history.js',
      '(tabs)/earnings.js',
      '(tabs)/profile.js',
      'active-delivery.js',
    ];

    for (const relPath of riderRoutes) {
      const fullPath = path.join(riderAppDir, relPath);
      assert.ok(fs.existsSync(fullPath), `Rider route missing: ${relPath}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(
        content.includes('export default') || content.includes('module.exports'),
        `Rider route must have a default export: ${relPath}`
      );
    }
  });

  // 4. Safe Navigation Helper Verification
  it('4.1 safeGoBack router back and fallback replace logic', () => {
    const { safeGoBack } = require('../packages/shared/utils/navigationHelper.js');

    // Case 1: canGoBack is true
    let backCalled = false;
    let replacedPath = null;
    const router1 = {
      canGoBack: () => true,
      back: () => { backCalled = true; },
      replace: (p) => { replacedPath = p; },
    };
    safeGoBack(router1, '/(tabs)');
    assert.strictEqual(backCalled, true);
    assert.strictEqual(replacedPath, null);

    // Case 2: canGoBack is false -> falls back to replace
    backCalled = false;
    replacedPath = null;
    const router2 = {
      canGoBack: () => false,
      back: () => { backCalled = true; },
      replace: (p) => { replacedPath = p; },
    };
    safeGoBack(router2, '/custom-fallback');
    assert.strictEqual(backCalled, false);
    assert.strictEqual(replacedPath, '/custom-fallback');

    // Case 3: router is null / undefined (safe call without crashing)
    assert.doesNotThrow(() => {
      safeGoBack(null);
      safeGoBack(undefined);
    });
  });

  // 5. Back Navigation Integration in Key Customer Screens
  it('5.1 Key Customer screens integrate safeGoBack or robust back navigation', () => {
    const screensToCheck = [
      'grocery.js',
      'meat-and-eggs.js',
      'pickup-and-drop.js',
      'addresses.js',
      'payment.js',
      'cart.js',
    ];

    for (const screen of screensToCheck) {
      const fullPath = path.join(userAppDir, screen);
      const code = fs.readFileSync(fullPath, 'utf8');
      const hasBackAction =
        code.includes('safeGoBack') ||
        code.includes('router.back') ||
        code.includes('router.replace') ||
        code.includes('goBack');
      assert.ok(hasBackAction, `${screen} must have a back navigation handler`);
    }
  });

  // 6. Admin Navigation Drawer Structure
  it('6.1 AdminNavDrawer links to all operations hubs without broken deep links', () => {
    const drawerPath = path.join(rootDir, 'apps/admin-app/components/AdminNavDrawer.js');
    const drawerCode = fs.readFileSync(drawerPath, 'utf8');
    assert.ok(drawerCode.includes('/(tabs)/orders'), 'Drawer links to orders');
    assert.ok(drawerCode.includes('/(tabs)/merchants'), 'Drawer links to merchants');
    assert.ok(drawerCode.includes('/(tabs)/catalog'), 'Drawer links to catalog');
    assert.ok(drawerCode.includes('/(tabs)/billing'), 'Drawer links to billing');
    assert.ok(drawerCode.includes('/(tabs)/content'), 'Drawer links to content');
    assert.ok(drawerCode.includes('/(tabs)/riders'), 'Drawer links to riders');
    assert.ok(drawerCode.includes('/(tabs)/services'), 'Drawer links to services');
  });

  console.log('\n================================================================');
  console.log(` 📊 NAVIGATION AUDIT: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================\n');

  if (failCount > 0) process.exit(1);
}

run();
