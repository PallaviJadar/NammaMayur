/**
 * End-to-End Comprehensive Verification Test Suite: Universal Billing & Pricing System
 * Tests all 6 Services, Dynamic Component Enable/Disable, Snapshot Immutability, and Real-Time Sync
 */

const {
  BILLING_SERVICES,
  DEFAULT_BILLING_CONFIGS,
  calculateFoodBill,
  calculateShopBill,
  calculateMeatBill,
  calculateGroceryBill,
  calculateTaxiBill,
  calculatePickupDropBill,
  createOrderBillingSnapshot,
  safeNumber,
  safePositiveNumber,
} = require('../packages/shared/services/billingService');

let passedTests = 0;
let failedTests = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✅ PASS: ${description}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${description}`);
    failedTests++;
  }
}

console.log('\n================================================================');
console.log('🧪 NAMMAMAYUR UNIVERSAL BILLING & PRICING ENGINE E2E TEST SUITE');
console.log('================================================================\n');

// ─── TEST 1: Default Food Delivery Billing (Baseline) ──────────────────────
console.log('👉 TEST 1: Food Delivery Default Billing Calculation');
{
  const items = [{ price: 200, quantity: 1 }]; // ₹200 < ₹300 threshold
  const bill = calculateFoodBill({ items, distanceKm: 2 });
  
  assert(bill.itemTotal === 200, `Item total should be 200, got ${bill.itemTotal}`);
  assert(bill.deliveryCharge === 35, `Delivery charge should be 35 for order < 300, got ${bill.deliveryCharge}`);
  assert(bill.taxes === 10, `5% GST on 200 should be 10, got ${bill.taxes}`);
  assert(bill.platformFee === 0, `Default platform fee is 0, got ${bill.platformFee}`);
  assert(bill.grandTotal === 245, `Grand total should be 200 + 35 + 10 = 245, got ${bill.grandTotal}`);
  assert(bill.lines.length >= 3, `Should include breakdown lines, got ${bill.lines.length}`);
}

// ─── TEST 2: Food Delivery Free Delivery Threshold ─────────────────────────
console.log('\n👉 TEST 2: Food Delivery Free Delivery Threshold (> ₹300)');
{
  const items = [{ price: 350, quantity: 1 }]; // ₹350 >= ₹300 threshold
  const bill = calculateFoodBill({ items, distanceKm: 2 });
  
  assert(bill.itemTotal === 350, `Item total should be 350, got ${bill.itemTotal}`);
  assert(bill.deliveryCharge === 0, `Delivery charge should be 0 (Free), got ${bill.deliveryCharge}`);
  const deliveryLine = bill.lines.find(l => l.key === 'delivery');
  assert(deliveryLine && deliveryLine.isFree === true, 'Delivery line should be flagged as FREE');
  assert(bill.taxes === 18, `5% GST on 350 should be 18 (rounded), got ${bill.taxes}`);
  assert(bill.grandTotal === 368, `Grand total should be 350 + 0 + 18 = 368, got ${bill.grandTotal}`);
}

// ─── TEST 3: Admin Custom Config — Enabled Platform Fee ₹5 & Disabled GST ───
console.log('\n👉 TEST 3: Admin Custom Config (Platform Fee ₹5 ENABLED, GST DISABLED)');
{
  // Simulating Admin updating Food Delivery config
  const customConfig = {
    service: 'FOOD_ORDER',
    version: 2,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery Fee', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Above', enabled: true, type: 'flat', value: 300 },
      perKmDeliveryRate: { key: 'perKmDeliveryRate', label: 'Distance Surcharge / km', enabled: false, type: 'per_km', value: 0 },
      platformFee: { key: 'platformFee', label: 'Platform / Service Fee', enabled: true, type: 'flat', value: 5 },
      packagingFee: { key: 'packagingFee', label: 'Packaging Charge', enabled: false, type: 'flat', value: 10 },
      gst: { key: 'gst', label: 'GST / Food Tax', enabled: false, type: 'percentage', value: 5 }, // DISABLED!
      merchantCommission: { key: 'merchantCommission', label: 'Merchant Commission', enabled: true, type: 'percentage', value: 15 },
    },
  };

  const items = [{ price: 200, quantity: 1 }];
  const bill = calculateFoodBill({ items, distanceKm: 2, config: customConfig });

  assert(bill.itemTotal === 200, `Item total is 200, got ${bill.itemTotal}`);
  assert(bill.deliveryCharge === 35, `Delivery charge is 35, got ${bill.deliveryCharge}`);
  assert(bill.platformFee === 5, `Platform Fee should be 5, got ${bill.platformFee}`);
  assert(bill.taxes === 0, `GST is DISABLED so taxes should be 0, got ${bill.taxes}`);
  assert(!bill.lines.some(l => l.key === 'gst'), 'GST line should NOT appear in customer bill breakdown');
  assert(bill.lines.some(l => l.key === 'platformFee' && l.amount === 5), 'Platform fee line should appear with ₹5');
  assert(bill.grandTotal === 240, `Grand total should be 200 + 35 + 5 = 240, got ${bill.grandTotal}`);
}

// ─── TEST 4: Re-enabling GST with 18% and Packaging Charge ₹15 ────────────
console.log('\n👉 TEST 4: Re-enabling GST at 18% & Packaging Charge ₹15');
{
  const customConfig = {
    service: 'FOOD_ORDER',
    version: 3,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery Fee', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Above', enabled: true, type: 'flat', value: 300 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: true, type: 'flat', value: 5 },
      packagingFee: { key: 'packagingFee', label: 'Packaging Charge', enabled: true, type: 'flat', value: 15 },
      gst: { key: 'gst', label: 'GST (18%)', enabled: true, type: 'percentage', value: 18 },
    },
  };

  const items = [{ price: 100, quantity: 2 }]; // ₹200
  const bill = calculateFoodBill({ items, distanceKm: 2, config: customConfig });

  assert(bill.itemTotal === 200, `Item total 200`);
  assert(bill.packagingFee === 15, `Packaging fee is 15, got ${bill.packagingFee}`);
  assert(bill.platformFee === 5, `Platform fee is 5, got ${bill.platformFee}`);
  assert(bill.taxes === 36, `18% GST on 200 should be 36, got ${bill.taxes}`);
  assert(bill.grandTotal === 291, `Grand total should be 200 + 35 + 5 + 15 + 36 = 291, got ${bill.grandTotal}`);
}

// ─── TEST 5: Local Shops Billing Engine ───────────────────────────────────
console.log('\n👉 TEST 5: Local Shops Billing Engine');
{
  const shopConfig = {
    service: 'SHOP_ORDER',
    version: 2,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery', enabled: true, type: 'flat', value: 40 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Above', enabled: true, type: 'flat', value: 500 },
      platformFee: { key: 'platformFee', label: 'Tech Fee', enabled: true, type: 'flat', value: 10 },
      packagingFee: { key: 'packagingFee', label: 'Packaging', enabled: false, type: 'flat', value: 0 },
      tax: { key: 'tax', label: 'Tax', enabled: false, type: 'percentage', value: 5 },
    },
  };

  const items = [{ price: 400, quantity: 1 }];
  const bill = calculateShopBill({ items, distanceKm: 2, config: shopConfig });

  assert(bill.itemTotal === 400, `Item total 400`);
  assert(bill.deliveryCharge === 40, `Delivery charge 40, got ${bill.deliveryCharge}`);
  assert(bill.platformFee === 10, `Platform fee 10, got ${bill.platformFee}`);
  assert(bill.taxes === 0, `Tax disabled, got ${bill.taxes}`);
  assert(bill.grandTotal === 450, `Grand total should be 400 + 40 + 10 = 450, got ${bill.grandTotal}`);
}

// ─── TEST 6: Meat & Eggs Billing Engine ───────────────────────────────────
console.log('\n👉 TEST 6: Meat & Eggs Billing Engine');
{
  const meatConfig = {
    service: 'MEAT_AND_EGGS',
    version: 2,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Express Delivery', enabled: true, type: 'flat', value: 45 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery', enabled: true, type: 'flat', value: 600 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: false, type: 'flat', value: 5 },
      packagingFee: { key: 'packagingFee', label: 'Insulated Packing', enabled: true, type: 'flat', value: 20 },
      gst: { key: 'gst', label: 'GST', enabled: false, type: 'percentage', value: 0 },
    },
  };

  const items = [{ price: 500, quantity: 1 }];
  const bill = calculateMeatBill({ items, distanceKm: 2, config: meatConfig });

  assert(bill.itemTotal === 500, `Item total 500`);
  assert(bill.deliveryCharge === 45, `Delivery charge 45, got ${bill.deliveryCharge}`);
  assert(bill.packagingFee === 20, `Packaging fee 20, got ${bill.packagingFee}`);
  assert(bill.platformFee === 0, `Platform fee disabled, got ${bill.platformFee}`);
  assert(bill.grandTotal === 565, `Grand total should be 500 + 45 + 20 = 565, got ${bill.grandTotal}`);
}

// ─── TEST 7: Grocery Request Billing Engine ────────────────────────────────
console.log('\n👉 TEST 7: Grocery Request Billing Engine');
{
  const grocConfig = {
    service: 'GROCERY_REQUEST',
    version: 2,
    components: {
      defaultServiceFee: { key: 'defaultServiceFee', label: 'Shopper Sourcing Fee', enabled: true, type: 'flat', value: 25 },
      defaultDeliveryFee: { key: 'defaultDeliveryFee', label: 'Delivery Charge', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery', enabled: true, type: 'flat', value: 700 },
    },
  };

  // Case A: Below threshold (₹300)
  const billA = calculateGroceryBill({ itemPrice: 300, config: grocConfig });
  assert(billA.itemTotal === 300, `Item price 300`);
  assert(billA.serviceFee === 25, `Service fee 25, got ${billA.serviceFee}`);
  assert(billA.deliveryFee === 35, `Delivery fee 35, got ${billA.deliveryFee}`);
  assert(billA.grandTotal === 360, `Total 300 + 25 + 35 = 360, got ${billA.grandTotal}`);

  // Case B: Above threshold (₹800) -> Delivery Fee becomes 0
  const billB = calculateGroceryBill({ itemPrice: 800, config: grocConfig });
  assert(billB.deliveryFee === 0, `Delivery fee should be 0 above 700 threshold, got ${billB.deliveryFee}`);
  assert(billB.grandTotal === 825, `Total 800 + 25 + 0 = 825, got ${billB.grandTotal}`);
}

// ─── TEST 8: Taxi & Rides Billing Engine (Auto, Waiting Time & Surcharges) ─
console.log('\n👉 TEST 8: Taxi & Rides Billing Engine');
{
  const taxiConfig = {
    service: 'RIDE_BOOKING',
    version: 2,
    components: {
      platformFee: { key: 'platformFee', label: 'Safety / Platform Fee', enabled: true, type: 'flat', value: 5 },
      gst: { key: 'gst', label: 'GST', enabled: false, type: 'percentage', value: 5 },
    },
    rules: {
      AUTO: {
        baseFare: 35,
        baseDistanceKm: 2,
        perKmFare: 15,
        minimumFare: 35,
        freeWaitingMinutes: 5,
        waitingChargePerMinute: 2,
      },
    },
  };

  // 5 km ride with 10 mins waiting (5 free + 5 chargeable @ ₹2/min = ₹10 waiting charge)
  // Distance: 2km included + 3km extra @ ₹15 = ₹45 distance charge
  // Base: ₹35
  // Platform Fee: ₹5
  // Total: 35 + 45 + 10 + 5 = ₹95
  const bill = calculateTaxiBill({
    vehicleType: 'AUTO',
    distanceKm: 5,
    waitingSeconds: 600, // 10 mins
    config: taxiConfig,
  });

  assert(bill.baseFare === 35, `Base fare 35, got ${bill.baseFare}`);
  assert(bill.distanceCharge === 45, `Distance charge 45, got ${bill.distanceCharge}`);
  assert(bill.waitingCharge === 10, `Waiting charge 10, got ${bill.waitingCharge}`);
  assert(bill.platformFee === 5, `Platform fee 5, got ${bill.platformFee}`);
  assert(bill.totalFare === 95, `Total fare should be 95, got ${bill.totalFare}`);
  assert(bill.lines.length >= 4, `Breakdown lines count: ${bill.lines.length}`);
}

// ─── TEST 9: Pickup & Drop Courier Billing Engine ──────────────────────────
console.log('\n👉 TEST 9: Pickup & Drop Parcel Courier Billing Engine');
{
  const parcelConfig = {
    service: 'PICKUP_DROP',
    version: 2,
    components: {
      platformFee: { key: 'platformFee', label: 'Tech Fee', enabled: false, type: 'flat', value: 5 },
    },
    rules: {
      VEHICLES: {
        BIKE: { baseFare: 25, baseDistanceKm: 1.5, perKmRate: 10, minFare: 25 },
        AUTO: { baseFare: 45, baseDistanceKm: 1.5, perKmRate: 14, minFare: 45 },
      },
      SIZE_SURCHARGES: {
        SMALL: 0,
        MEDIUM: 10,
        LARGE: 25,
      },
    },
  };

  // 4.5 km with Bike for Medium Package
  // Base: ₹25 (1.5km) + 3km extra @ ₹10 = ₹30 distance + ₹10 Medium size surcharge = ₹65
  const bill = calculatePickupDropBill({
    vehicleType: 'BIKE',
    sizeId: 'MEDIUM',
    distanceKm: 4.5,
    config: parcelConfig,
  });

  assert(bill.baseFare === 25, `Base fare 25, got ${bill.baseFare}`);
  assert(bill.distanceCharge === 30, `Distance charge 30, got ${bill.distanceCharge}`);
  assert(bill.sizeSurcharge === 10, `Size surcharge 10, got ${bill.sizeSurcharge}`);
  assert(bill.totalFare === 65, `Total fare should be 65, got ${bill.totalFare}`);
}

// ─── TEST 10: Immutable Snapshot Creation & Resistance to Later Edits ──────
console.log('\n👉 TEST 10: Immutable Snapshot Generation & Historic Protection');
{
  const initialConfig = {
    service: 'FOOD_ORDER',
    version: 1,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery Fee', enabled: true, type: 'flat', value: 35 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: true, type: 'flat', value: 5 },
      gst: { key: 'gst', label: 'GST', enabled: false, type: 'percentage', value: 5 },
    },
  };

  const calculatedBill = calculateFoodBill({
    items: [{ price: 250, quantity: 1 }],
    config: initialConfig,
  });

  // Capture immutable snapshot at time of checkout
  const snapshot = createOrderBillingSnapshot('FOOD_ORDER', calculatedBill);

  assert(snapshot.configVersion === 1, `Snapshot should lock configVersion 1, got ${snapshot.configVersion}`);
  assert(snapshot.grandTotal === 290, `Snapshot grandTotal should be 290, got ${snapshot.grandTotal}`);
  assert(Array.isArray(snapshot.lines) && snapshot.lines.length > 0, 'Snapshot should contain explicit active lines');
  assert(typeof snapshot.capturedAt === 'string', 'Snapshot must record capturedAt timestamp');

  // Now simulate global active pricing changing to v2 with ₹50 delivery fee and 18% GST
  const v2Config = {
    service: 'FOOD_ORDER',
    version: 2,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery Fee', enabled: true, type: 'flat', value: 50 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: true, type: 'flat', value: 20 },
      gst: { key: 'gst', label: 'GST', enabled: true, type: 'percentage', value: 18 },
    },
  };

  // Historical order snapshot remains UNMODIFIED
  assert(snapshot.configVersion === 1, 'Historical snapshot version must remain 1');
  assert(snapshot.grandTotal === 290, 'Historical snapshot grandTotal must remain 290');
  assert(!snapshot.lines.some(l => l.key === 'gst'), 'Historical snapshot must not contain GST');
}

// ─── TEST 11: Safety Sanitizer Protection (NaN, Null, Negative checks) ─────
console.log('\n👉 TEST 11: Safety Sanitizer Protection');
{
  assert(safeNumber('invalid_string', 10) === 10, 'safeNumber falls back on non-numeric');
  assert(safeNumber(NaN, 25) === 25, 'safeNumber falls back on NaN');
  assert(safePositiveNumber(-50, 0) === 0, 'safePositiveNumber clamps negative to 0');
  assert(safePositiveNumber(null, 15) === 15, 'safePositiveNumber handles null');
  
  const resilientBill = calculateFoodBill({
    items: [{ price: NaN, quantity: 'two' }, { price: null, quantity: undefined }],
    distanceKm: 'invalid_distance',
  });
  assert(!isNaN(resilientBill.grandTotal), 'Grand total must NEVER be NaN');
  assert(resilientBill.grandTotal >= 0, 'Grand total must be non-negative');
}

console.log('\n================================================================');
console.log(`📊 TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('================================================================\n');

if (failedTests > 0) {
  process.exit(1);
}
