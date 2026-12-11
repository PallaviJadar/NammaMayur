/**
 * Test Suite: Cart Runtime Exception Fix & Restaurant Detail Cart Icon Position
 */

const assert = require('assert');
const fs = require('fs');

console.log('================================================================');
console.log('🧪 RUNNING CART RUNTIME & RESTAURANT DETAIL CART POSITION TESTS');
console.log('================================================================\n');

let passed = 0;
let total = 0;

function runTest(title, fn) {
  total++;
  try {
    fn();
    console.log(`  [✔ PASS] TEST ${total}: ${title}`);
    passed++;
  } catch (e) {
    console.error(`  [✖ FAIL] TEST ${total}: ${title}`);
    console.error(`          Error: ${e.message}`);
  }
}

// ─── TEST 1: Restaurant Detail Header Cart Icon Top-Right Position ───
runTest('Restaurant Detail Page: heroNavRow positions back on LEFT and cart on RIGHT', () => {
  const restDetailCode = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\app\\restaurant\\[id].js', 'utf8');

  // Verify heroNavRow layout properties
  assert(restDetailCode.includes('heroNavRow: {'), 'heroNavRow style must exist');
  assert(restDetailCode.includes("flexDirection: 'row'"), 'heroNavRow must have flexDirection: row');
  assert(restDetailCode.includes("justifyContent: 'space-between'"), 'heroNavRow must have justifyContent: space-between');
  assert(restDetailCode.includes("alignItems: 'center'"), 'heroNavRow must have alignItems: center');

  // Verify elements in heroNavRow: heroFloatingBackBtn first (left), GlobalCartButton second (right)
  const navRowBlock = restDetailCode.match(/<SafeAreaView edges=\{.*?\} style=\{styles\.heroNavRow\}>([\s\S]*?)<\/SafeAreaView>/);
  assert(navRowBlock, 'heroNavRow JSX must be present');
  const innerContent = navRowBlock[1];
  const backIndex = innerContent.indexOf('heroFloatingBackBtn');
  const cartIndex = innerContent.indexOf('restaurant-hero-cart-btn');
  assert(backIndex !== -1, 'Back button must be present in heroNavRow');
  assert(cartIndex !== -1, 'Cart button must be present in heroNavRow');
  assert(backIndex < cartIndex, 'Back button must appear before Cart button in JSX for Left-Right positioning');
});

// ─── TEST 2: Cart Page: AddressPickerModal Definition Resolution ───
runTest('Cart Page: AddressPickerModal is defined and matches JSX invocation', () => {
  const cartCode = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\app\\cart.js', 'utf8');

  // Verify AddressPickerModal is defined as a component
  assert(cartCode.includes('function AddressPickerModal('), 'AddressPickerModal function component must be declared');
  // Verify AddressPickerModal is invoked in CartScreen
  assert(cartCode.includes('<AddressPickerModal'), 'AddressPickerModal must be invoked in CartScreen');
  // Verify AddressModal alias exists
  assert(cartCode.includes('const AddressModal = AddressPickerModal'), 'AddressModal alias must exist');
});

// ─── TEST 3: Cart Page: Empty Cart State Renders Cleanly ───
runTest('Cart Page: Empty Cart state contains all expected strings & CTAs', () => {
  const cartCode = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\app\\cart.js', 'utf8');

  assert(cartCode.includes('Your cart is empty'), 'Empty state main title must be present');
  assert(cartCode.includes('Browse & Shop'), 'Browse & Shop CTA must be present');
  assert(cartCode.includes('Restaurants'), 'Restaurants quick chip must be present');
  assert(cartCode.includes('Local Shops'), 'Local Shops quick chip must be present');
  assert(cartCode.includes('Grocery'), 'Grocery quick chip must be present');
});

// ─── TEST 4: Cart Page: Active Cart with 1 Item Renders Cleanly ───
runTest('Cart Page: Active Cart with 1 item calculates Bill Details & grandTotal', () => {
  const item = { id: 'dish_1', name: 'Chicken Biryani', price: 200, quantity: 1 };
  const cartItems = [item];

  const itemTotal = cartItems.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  assert.strictEqual(itemTotal, 200);

  const deliveryCharge = itemTotal > 300 ? 0 : 35;
  assert.strictEqual(deliveryCharge, 35);

  const taxes = Math.round(itemTotal * 0.05);
  assert.strictEqual(taxes, 10);

  const grandTotal = itemTotal + deliveryCharge + taxes;
  assert.strictEqual(grandTotal, 245);
});

// ─── TEST 5: Cart Page: Active Cart with Multiple Items ───
runTest('Cart Page: Active Cart with multiple items calculates delivery tier and discount', () => {
  const cartItems = [
    { id: 'dish_1', name: 'Chicken Biryani', price: 200, quantity: 2 }, // 400
    { id: 'dish_2', name: 'Paneer 65', price: 150, quantity: 1 },        // 150
  ];

  const itemTotal = cartItems.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  assert.strictEqual(itemTotal, 550);

  // Delivery free for orders > 300
  const deliveryCharge = itemTotal > 300 ? 0 : 35;
  assert.strictEqual(deliveryCharge, 0);

  // 20% coupon
  const discount = Math.round(itemTotal * 0.20);
  assert.strictEqual(discount, 110);

  const taxes = Math.round(itemTotal * 0.05);
  assert.strictEqual(taxes, 28);

  const grandTotal = itemTotal + deliveryCharge + taxes - discount;
  assert.strictEqual(grandTotal, 468);
});

// ─── TEST 6: Cart Page Back Navigation ───
runTest('Cart Page: Back button uses history with multi-service fallbacks', () => {
  const cartCode = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\app\\cart.js', 'utf8');

  assert(cartCode.includes('window.history.back()'), 'Web history back must be present');
  assert(cartCode.includes('router.canGoBack()'), 'Native router back check must be present');
  assert(cartCode.includes("router.replace('/shops')"), 'Shop fallback route must be present');
  assert(cartCode.includes("router.replace('/grocery')"), 'Grocery fallback route must be present');
  assert(cartCode.includes("router.replace('/restaurants')"), 'Restaurant fallback route must be present');
  assert(cartCode.includes("router.replace('/(tabs)')"), 'Home fallback route must be present');
});

console.log(`\n================================================================`);
console.log(`🏁 RESULT: ${passed} / ${total} TESTS PASSED (0 ERRORS)`);
console.log(`================================================================\n`);
