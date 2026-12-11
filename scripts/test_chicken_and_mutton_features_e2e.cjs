/**
 * test_chicken_and_mutton_features_e2e.cjs
 * Comprehensive production feature verification for Chicken & Mutton service
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let passedTests = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

console.log('\n===============================================================');
console.log('🥩 RUNNING CHICKEN & MUTTON FULL FEATURE SUITE VERIFICATION');
console.log('===============================================================');

// 1. Architecture Constants & Canonical Backing
console.log('\n--- 1. Backend Identifier Stability ---');
test('Preserves canonical MEAT_AND_EGGS enums in merchantService and catalogService', () => {
  const merchantService = fs.readFileSync(path.join(__dirname, '../packages/shared/services/merchantService.js'), 'utf8');
  const catalogService = fs.readFileSync(path.join(__dirname, '../packages/shared/services/catalogService.js'), 'utf8');
  assert(merchantService.includes("MEAT_AND_EGGS: 'MEAT_AND_EGGS'"), 'BUSINESS_TYPES.MEAT_AND_EGGS preserved');
  assert(catalogService.includes("MEAT_AND_EGGS: 'MEAT_AND_EGGS'"), 'PRODUCT_TYPES.MEAT_AND_EGGS preserved');
});

test('Preserves dedicated PAYMENT_SERVICES.MEAT_EGGS = meat_eggs', () => {
  const payService = fs.readFileSync(path.join(__dirname, '../packages/shared/services/paymentSettingsService.js'), 'utf8');
  assert(payService.includes("MEAT_EGGS: 'meat_eggs'"), 'PAYMENT_SERVICES.MEAT_EGGS preserved');
});

// 2. Customer-Facing Display Naming
console.log('\n--- 2. Customer-Facing Display Naming ---');
test('User App Home Grid displays Chicken & Mutton with fresh produce subtitle', () => {
  const homeCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/(tabs)/index.js'), 'utf8');
  assert(homeCode.includes('title="Chicken & Mutton"'), 'Home Service Grid displays Chicken & Mutton');
  assert(homeCode.includes('Search food, shops, groceries, chicken, mutton, rides & services...'), 'Universal search placeholder updated');
});

test('meat-and-eggs.js screen headers & sections use Chicken & Mutton', () => {
  const meatScreen = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/meat-and-eggs.js'), 'utf8');
  assert(meatScreen.includes('>Chicken & Mutton</Text>'), 'Screen header title is Chicken & Mutton');
  assert(meatScreen.includes('Verified Chicken & Mutton Vendors'), 'Vendor section title updated');
  assert(meatScreen.includes('Daily Fresh Cuts & Produce'), 'Product section title updated');
});

test('Cart and Checkout show Chicken & Mutton labels', () => {
  const cartCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/cart.js'), 'utf8');
  const paymentCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/payment.js'), 'utf8');
  assert(cartCode.includes("isMeatEggs ? '🥩 Chicken & Mutton'"), 'Cart serviceLabel is 🥩 Chicken & Mutton');
  assert(cartCode.includes("isMeatEggs ? 'Chicken & Mutton Store'"), 'Cart storeTypeLabel is Chicken & Mutton Store');
  assert(paymentCode.includes("isMeatEggs ? 'Chicken & Mutton Store'"), 'Payment fallback is Chicken & Mutton Store');
});

// 3. Dispatch & Rider Notification Naming
console.log('\n--- 3. Dispatch & Notification Display Naming ---');
test('dispatchResolver.js provides Chicken & Mutton headers, badges, and titles', () => {
  const dispatchCode = fs.readFileSync(path.join(__dirname, '../packages/shared/services/dispatchResolver.js'), 'utf8');
  assert(dispatchCode.includes("serviceName: 'Chicken & Mutton'"), 'MEAT_AND_EGGS serviceName is Chicken & Mutton');
  assert(dispatchCode.includes("serviceBadge: '🥩 CHICKEN & MUTTON'"), 'serviceBadge is 🥩 CHICKEN & MUTTON');
  assert(dispatchCode.includes("adminHeader: '🥩 NEW CHICKEN & MUTTON ORDER'"), 'adminHeader is 🥩 NEW CHICKEN & MUTTON ORDER');
  assert(dispatchCode.includes("riderHeader: '🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT'"), 'riderHeader is 🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT');
  assert(dispatchCode.includes("pickupLabel: 'Chicken & Mutton Store'"), 'pickupLabel is Chicken & Mutton Store');
});

test('notificationService.js uses 🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT', () => {
  const notifCode = fs.readFileSync(path.join(__dirname, '../packages/shared/services/notificationService.js'), 'utf8');
  assert(notifCode.includes("'🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT'"), 'notificationService has updated rider assignment alert');
});

test('Rider App and Admin App use Chicken & Mutton labels and tabs', () => {
  const riderHome = fs.readFileSync(path.join(__dirname, '../apps/rider-app/app/(tabs)/index.js'), 'utf8');
  const adminOrders = fs.readFileSync(path.join(__dirname, '../apps/admin-app/app/(tabs)/orders.js'), 'utf8');
  assert(riderHome.includes("case SERVICE_TYPE.MEAT_AND_EGGS: return '🥩 Chicken & Mutton'"), 'Rider getServiceLabel returns 🥩 Chicken & Mutton');
  assert(adminOrders.includes("'🥩 Chicken & Mutton'"), 'Admin SERVICE_TABS contains 🥩 Chicken & Mutton');
  assert(adminOrders.includes("isMeatEggs ? '🥩 CHICKEN & MUTTON'"), 'Admin service tag is 🥩 CHICKEN & MUTTON');
});

// 4. Meat Customization (Cut Type & Skin)
console.log('\n--- 4. Meat Customization Options (Cut & Skin) ---');
test('meat-and-eggs.js defines standard cut types and skin options with modal', () => {
  const meatScreen = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/meat-and-eggs.js'), 'utf8');
  assert(meatScreen.includes("'Curry Cut'"), 'Includes Curry Cut');
  assert(meatScreen.includes("'Biryani Cut'"), 'Includes Biryani Cut');
  assert(meatScreen.includes("'Boneless'"), 'Includes Boneless');
  assert(meatScreen.includes("'Whole / Uncut'"), 'Includes Whole / Uncut');
  assert(meatScreen.includes("'Without Skin'"), 'Includes Without Skin');
  assert(meatScreen.includes("'With Skin'"), 'Includes With Skin');
  assert(meatScreen.includes('customizingProduct'), 'Customization modal state handled');
});

test('CartContext and Payment save selectedCut and selectedSkin in orderedItems', () => {
  const cartContext = fs.readFileSync(path.join(__dirname, '../apps/user-app/context/CartContext.js'), 'utf8');
  const paymentCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/payment.js'), 'utf8');
  const cartRow = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/cart.js'), 'utf8');

  assert(cartContext.includes('selectedCut,'), 'CartContext stores selectedCut');
  assert(cartContext.includes('selectedSkin,'), 'CartContext stores selectedSkin');
  assert(paymentCode.includes('selectedCut: i.selectedCut'), 'Payment maps selectedCut');
  assert(paymentCode.includes('selectedSkin: i.selectedSkin'), 'Payment maps selectedSkin');
  assert(cartRow.includes('item.selectedCut') || cartRow.includes('item.selectedSkin'), 'CartItemRow renders selected options');
});

test('dispatchResolver.js item summarizer parses selectedCut and selectedSkin for Admin/Rider', () => {
  const { resolveOrderItemsSummary } = require('../packages/shared/services/dispatchResolver');
  const summary = resolveOrderItemsSummary({
    orderedItems: [
      { name: 'Fresh Country Chicken', quantity: 2, unit: '1 kg', selectedCut: 'Biryani Cut', selectedSkin: 'With Skin', price: 320 }
    ]
  });

  assert.strictEqual(summary.totalCount, 1);
  assert(summary.items[0].displayText.includes('[Biryani Cut, With Skin]'), 'Item summary includes [Biryani Cut, With Skin]');
  assert.strictEqual(summary.items[0].selectedCut, 'Biryani Cut');
  assert.strictEqual(summary.items[0].selectedSkin, 'With Skin');
});

// 5. Packaging Option & Billing Logic
console.log('\n--- 5. Special Insulated Packaging Fee Integration ---');
const { calculateMeatBill } = require('../packages/shared/services/billingService');

test('calculateMeatBill charges packaging fee when specialPackaging is true', () => {
  const billWithPkg = calculateMeatBill({
    items: [{ name: 'Chicken', price: 300, quantity: 1 }],
    specialPackaging: true,
    config: {
      components: {
        packagingFee: { enabled: true, value: 20 },
      }
    }
  });

  assert.strictEqual(billWithPkg.packagingFee, 20);
  assert(billWithPkg.lines.some(l => l.label === 'Special Insulated Packaging' && l.amount === 20), 'Packaging fee line present');
});

test('calculateMeatBill omits packaging fee when specialPackaging is false', () => {
  const billNoPkg = calculateMeatBill({
    items: [{ name: 'Chicken', price: 300, quantity: 1 }],
    specialPackaging: false,
    config: {
      components: {
        packagingFee: { enabled: true, value: 20 },
      }
    }
  });

  assert.strictEqual(billNoPkg.packagingFee, 0);
  assert(!billNoPkg.lines.some(l => l.label === 'Special Insulated Packaging'), 'Packaging fee line omitted');
});

test('CartContext exports specialPackaging and cart.js renders toggle', () => {
  const cartContext = fs.readFileSync(path.join(__dirname, '../apps/user-app/context/CartContext.js'), 'utf8');
  const cartCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/cart.js'), 'utf8');
  assert(cartContext.includes('specialPackaging,'), 'CartContext provides specialPackaging');
  assert(cartContext.includes('setSpecialPackaging,'), 'CartContext provides setSpecialPackaging');
  assert(cartCode.includes('Special Insulated / Ice Pack'), 'cart.js renders packaging toggle');
});

console.log('\n===============================================================');
console.log(`🏁 CHICKEN & MUTTON SUITE: ALL ${passedTests}/${passedTests} TESTS PASSED WITH 100% SUCCESS!`);
console.log('===============================================================');
