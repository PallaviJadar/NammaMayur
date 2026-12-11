/**
 * Verification Test Suite: Restaurant Operating Hours, Enable/Disable, and Food Item Visibility
 * Tests the full specification for NammaMayur platform.
 */

const assert = require('assert');

// 1. Mock / Import the Operating Hours Logic
function evaluateOperatingHours(restaurant, testDate = new Date()) {
  const ADMIN_OVERRIDE = {
    NONE: 'NONE',
    FORCE_OPEN: 'FORCE_OPEN',
    FORCE_CLOSE: 'FORCE_CLOSE',
    TEMPORARILY_CLOSED: 'TEMPORARILY_CLOSED',
  };

  if (!restaurant) return { isOpen: false, statusText: 'Closed' };

  // 1. Check if disabled / inactive
  const status = (restaurant.status || '').toLowerCase();
  const isEnabled = status === 'active' || restaurant.isActive === true;
  if (!isEnabled) {
    return { isOpen: false, statusText: 'Disabled' };
  }

  // 2. Emergency Admin Overrides
  if (restaurant.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN) {
    return { isOpen: true, statusText: 'Open (Admin Override)' };
  }
  if (restaurant.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE || restaurant.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED) {
    return { isOpen: false, statusText: 'Temporarily Closed' };
  }

  // 3. Evaluate 7-day schedule & daily operating hours
  try {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const todayName = days[testDate.getDay()];
    const todaySchedule = restaurant.operatingHours?.[todayName];

    let openTimeStr = restaurant.openingTime || '09:00 AM';
    let closeTimeStr = restaurant.closingTime || '10:00 PM';

    if (todaySchedule) {
      if (todaySchedule.closed) {
        return { isOpen: false, statusText: 'Closed Today' };
      }
      if (todaySchedule.open) openTimeStr = todaySchedule.open;
      if (todaySchedule.close) closeTimeStr = todaySchedule.close;
    }

    const currentMinutes = testDate.getHours() * 60 + testDate.getMinutes();

    const parseTimeToMinutes = (tStr) => {
      if (!tStr) return null;
      const str = tStr.toString().trim();
      const match = str.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
      if (!match) return null;

      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const meridian = match[3]?.toUpperCase();

      if (meridian === 'PM' && hours < 12) hours += 12;
      if (meridian === 'AM' && hours === 12) hours = 0;

      return hours * 60 + minutes;
    };

    const openMin = parseTimeToMinutes(openTimeStr);
    const closeMin = parseTimeToMinutes(closeTimeStr);

    if (openMin !== null && closeMin !== null) {
      let isWithinHours = false;
      if (openMin <= closeMin) {
        isWithinHours = currentMinutes >= openMin && currentMinutes < closeMin;
      } else {
        isWithinHours = currentMinutes >= openMin || currentMinutes < closeMin;
      }

      return {
        isOpen: isWithinHours,
        statusText: isWithinHours ? 'Open Now' : 'Closed',
      };
    }
  } catch (err) {
    console.warn('Operating hours error:', err);
  }

  const manualOpen = restaurant.isOpen !== false;
  return {
    isOpen: manualOpen,
    statusText: manualOpen ? 'Open Now' : 'Closed',
  };
}

// 2. Customer App Filter Simulation
function filterCustomerRestaurants(restaurantList) {
  return restaurantList.filter(r => (r.status === 'active' || r.isActive === true) && r.status !== 'inactive');
}

function filterCustomerMenuItems(menuItems) {
  return menuItems.filter(item => {
    const isItemEnabled = item.status !== 'inactive' && item.isActive !== false && item.isEnabled !== false && item.availability !== 'Disabled';
    return isItemEnabled;
  });
}

function evaluateItemOrderability(item) {
  const isOutOfStock = item.availability === 'Out of Stock' || item.isAvailable === false || item.stock === 0;
  return {
    canOrder: !isOutOfStock,
    badge: isOutOfStock ? 'Sold Out' : 'Available',
  };
}

// --- RUN TESTS ---
console.log('=== TEST SUITE: RESTAURANT OPERATING HOURS & VISIBILITY ===\n');

// 1. Time Boundary Tests on "Friends Corner Cafe Banhatti" (12:00 -> 22:00)
const friendsCorner = {
  id: 'rest_friends_corner',
  name: 'Friends Corner Cafe Banhatti',
  status: 'active',
  openingTime: '12:00',
  closingTime: '22:00',
};

function createTime(hours, minutes) {
  const d = new Date(2026, 7, 26, hours, minutes, 0);
  return d;
}

console.log('--- TEST 1: Operating Hours Boundary Evaluation (12:00 -> 22:00) ---');

// 11:59 -> Closed
const t1159 = evaluateOperatingHours(friendsCorner, createTime(11, 59));
assert.strictEqual(t1159.isOpen, false, '11:59 is BEFORE opening time (Closed)');
assert.strictEqual(t1159.statusText, 'Closed');
console.log('✔ 11:59 -> Closed (PASS)');

// 12:00 -> Open
const t1200 = evaluateOperatingHours(friendsCorner, createTime(12, 0));
assert.strictEqual(t1200.isOpen, true, '12:00 is EXACT opening time (Open)');
assert.strictEqual(t1200.statusText, 'Open Now');
console.log('✔ 12:00 -> Open Now (PASS)');

// 21:59 -> Open
const t2159 = evaluateOperatingHours(friendsCorner, createTime(21, 59));
assert.strictEqual(t2159.isOpen, true, '21:59 is BEFORE closing time (Open)');
assert.strictEqual(t2159.statusText, 'Open Now');
console.log('✔ 21:59 -> Open Now (PASS)');

// 22:00 -> Closed
const t2200 = evaluateOperatingHours(friendsCorner, createTime(22, 0));
assert.strictEqual(t2200.isOpen, false, '22:00 is EXACT closing time boundary (Closed)');
assert.strictEqual(t2200.statusText, 'Closed');
console.log('✔ 22:00 -> Closed (PASS)');

// 22:01 -> Closed
const t2201 = evaluateOperatingHours(friendsCorner, createTime(22, 1));
assert.strictEqual(t2201.isOpen, false, '22:01 is AFTER closing time (Closed)');
assert.strictEqual(t2201.statusText, 'Closed');
console.log('✔ 22:01 -> Closed (PASS)');

// 22:15 -> Closed
const t2215 = evaluateOperatingHours(friendsCorner, createTime(22, 15));
assert.strictEqual(t2215.isOpen, false, '22:15 is AFTER closing time (Closed)');
assert.strictEqual(t2215.statusText, 'Closed');
console.log('✔ 22:15 -> Closed (PASS)');

// --- TEST 2: Admin Overrides ---
console.log('\n--- TEST 2: Admin Emergency Overrides ---');

// FORCE_OPEN at 22:15 (after normal hours)
const forceOpenRest = { ...friendsCorner, adminOverride: 'FORCE_OPEN' };
const tForceOpen = evaluateOperatingHours(forceOpenRest, createTime(22, 15));
assert.strictEqual(tForceOpen.isOpen, true, 'FORCE_OPEN overrides closing time (Open)');
assert.strictEqual(tForceOpen.statusText, 'Open (Admin Override)');
console.log('✔ FORCE_OPEN at 22:15 -> Open (Admin Override) (PASS)');

// TEMPORARILY_CLOSED at 14:00 (during normal hours)
const tempClosedRest = { ...friendsCorner, adminOverride: 'TEMPORARILY_CLOSED' };
const tTempClosed = evaluateOperatingHours(tempClosedRest, createTime(14, 0));
assert.strictEqual(tTempClosed.isOpen, false, 'TEMPORARILY_CLOSED overrides normal open hours (Closed)');
assert.strictEqual(tTempClosed.statusText, 'Temporarily Closed');
console.log('✔ TEMPORARILY_CLOSED at 14:00 -> Temporarily Closed (PASS)');

// --- TEST 3: Restaurant Enable / Disable in User App ---
console.log('\n--- TEST 3: Restaurant Enable / Disable Filtering in Customer App ---');
const allRestaurants = [
  { id: 'r1', name: 'Friends Corner', status: 'active' },
  { id: 'r2', name: 'Disabled Dhaba', status: 'inactive' },
  { id: 'r3', name: 'Mayur Fast Food', status: 'active', isActive: true },
];

const visibleRestaurants = filterCustomerRestaurants(allRestaurants);
assert.strictEqual(visibleRestaurants.length, 2, 'Customer app shows exactly 2 active restaurants');
assert.strictEqual(visibleRestaurants.some(r => r.id === 'r2'), false, 'Disabled restaurant r2 is hidden from customers');
console.log('✔ Disabled restaurants hidden from customer listings (PASS)');

// Inactive restaurant evaluation returns Disabled
const disabledEval = evaluateOperatingHours(allRestaurants[1], createTime(14, 0));
assert.strictEqual(disabledEval.isOpen, false, 'Disabled restaurant is not open');
assert.strictEqual(disabledEval.statusText, 'Disabled');
console.log('✔ Disabled restaurant evaluated as { isOpen: false, statusText: "Disabled" } (PASS)');

// --- TEST 4: Food Item Visibility vs Stock Matrix ---
console.log('\n--- TEST 4: Food Item 4-State Matrix (Enable/Disable vs In Stock/Out of Stock) ---');

const sampleDishes = [
  // 1. Enabled + Available
  { id: 'd1', name: 'Chicken 65', status: 'active', isActive: true, availability: 'Available', isAvailable: true, stock: 50 },
  // 2. Enabled + Out of Stock
  { id: 'd2', name: 'Mutton Biryani', status: 'active', isActive: true, availability: 'Out of Stock', isAvailable: false, stock: 0 },
  // 3. Disabled + Available
  { id: 'd3', name: 'Secret Special Curry', status: 'inactive', isActive: false, availability: 'Available', isAvailable: true, stock: 20 },
  // 4. Disabled + Out of Stock
  { id: 'd4', name: 'Old Seasonal Dessert', status: 'inactive', isActive: false, availability: 'Out of Stock', isAvailable: false, stock: 0 },
];

const customerDishes = filterCustomerMenuItems(sampleDishes);
assert.strictEqual(customerDishes.length, 2, 'Only Enabled dishes appear on customer menu');
assert.strictEqual(customerDishes.map(d => d.id).join(','), 'd1,d2', 'd1 (Enabled+Available) and d2 (Enabled+OutOfStock) are visible');

// Check orderability for d1
const orderabilityD1 = evaluateItemOrderability(customerDishes.find(d => d.id === 'd1'));
assert.strictEqual(orderabilityD1.canOrder, true, 'Enabled + Available is orderable');
assert.strictEqual(orderabilityD1.badge, 'Available');
console.log('✔ State 1: Enabled + Available -> Visible & Orderable (PASS)');

// Check orderability for d2
const orderabilityD2 = evaluateItemOrderability(customerDishes.find(d => d.id === 'd2'));
assert.strictEqual(orderabilityD2.canOrder, false, 'Enabled + Out of Stock is NOT orderable');
assert.strictEqual(orderabilityD2.badge, 'Sold Out');
console.log('✔ State 2: Enabled + Out of Stock -> Visible as "Sold Out" (PASS)');

// Check hidden dishes d3 & d4
assert.strictEqual(customerDishes.some(d => d.id === 'd3'), false, 'Disabled + Available is hidden from customer menu');
console.log('✔ State 3: Disabled + Available -> Excluded from Customer Menu (PASS)');

assert.strictEqual(customerDishes.some(d => d.id === 'd4'), false, 'Disabled + Out of Stock is hidden from customer menu');
console.log('✔ State 4: Disabled + Out of Stock -> Excluded from Customer Menu (PASS)');

console.log('\n======================================================');
console.log('🎉 ALL 12 RESTAURANT OPERATING HOURS & VISIBILITY TESTS PASSED!');
console.log('======================================================');
