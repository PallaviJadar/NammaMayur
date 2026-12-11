/**
 * NammaMayur Rider Google Maps Navigation & Realtime Routing Integration Test Suite
 * Validates Navigation Routing, Taxonomy, Fallbacks, Multi-Order Isolation & Telemetry Continuity
 */

const {
  extractCoords,
  buildGoogleMapsUrl,
  openGoogleMapsNavigation,
  resolveNavigationDestination,
} = require('../packages/shared/services/geocodingService');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passedTests++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failedTests++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('🚀 NAMMAMAYUR RIDER GOOGLE MAPS NAVIGATION & ROUTING TEST SUITE');
  console.log('================================================================\n');

  // 1. Coordinate Extractor Tests
  console.log('--- SECTION 1: Coordinate Extraction & Normalization ---');
  const c1 = extractCoords({ lat: 16.345, lng: 75.121 });
  assert(c1 && c1.lat === 16.345 && c1.lng === 75.121, 'Extracts standard { lat, lng } format');

  const c2 = extractCoords({ latitude: 16.355, longitude: 75.131 });
  assert(c2 && c2.lat === 16.355 && c2.lng === 75.131, 'Extracts { latitude, longitude } format');

  const c3 = extractCoords({ _lat: 16.365, _long: 75.141 });
  assert(c3 && c3.lat === 16.365 && c3.lng === 75.141, 'Extracts Firestore GeoPoint { _lat, _long } format');

  const c4 = extractCoords(null);
  assert(c4 === null, 'Returns null for null coordinate object');

  const c5 = extractCoords({ lat: 0, lng: 0 });
  assert(c5 === null, 'Rejects { 0, 0 } uninitialized coordinate placeholder');

  // 2. URL Generation Tests
  console.log('\n--- SECTION 2: Google Maps URL Generation & Address Fallbacks ---');
  const urlCoords = buildGoogleMapsUrl({ destinationCoords: { lat: 16.345, lng: 75.121 }, label: 'Test Target' });
  assert(urlCoords && urlCoords.includes('destination=16.345,75.121'), `Builds coordinate destination URL: ${urlCoords}`);

  const urlAddress = buildGoogleMapsUrl({ destinationAddress: 'Banhatti Bus Stand, Main Road', label: 'Bus Stand' });
  assert(urlAddress && urlAddress.includes('destination=Banhatti%20Bus%20Stand%2C%20Main%20Road'), `Builds address fallback URL: ${urlAddress}`);

  const urlEmpty = buildGoogleMapsUrl({});
  assert(urlEmpty === null, 'Returns null when neither coords nor address provided');

  // 3. FOOD DELIVERY Service Navigation Tests
  console.log('\n--- SECTION 3: Food Delivery Service Workflow ---');
  const foodOrderStage1 = {
    id: 'ord_food_001',
    serviceType: 'FOOD_DELIVERY',
    status: 'rider_accepted',
    restaurantName: 'Friends Corner Cafe',
    restaurantAddress: 'Gandhi Chowk, Banhatti',
    restaurantCoords: { lat: 16.3465, lng: 75.1255 },
    customerName: 'Praveen K',
    deliveryAddress: 'Vidyanagar 3rd Cross, Banhatti',
    deliveryCoords: { lat: 16.3510, lng: 75.1290 },
  };
  const foodNav1 = resolveNavigationDestination(foodOrderStage1);
  assert(foodNav1.targetType === 'restaurant', 'Food stage 1 targets restaurant');
  assert(foodNav1.buttonLabel === '🧭 Navigate to Restaurant', 'Food stage 1 button label is "🧭 Navigate to Restaurant"');
  assert(foodNav1.destinationCoords.lat === 16.3465, 'Food stage 1 has restaurant coordinates');

  const foodOrderStage2 = { ...foodOrderStage1, status: 'out_for_delivery' };
  const foodNav2 = resolveNavigationDestination(foodOrderStage2);
  assert(foodNav2.targetType === 'customer', 'Food stage 2 targets customer');
  assert(foodNav2.buttonLabel === '🧭 Navigate to Customer', 'Food stage 2 button label is "🧭 Navigate to Customer"');
  assert(foodNav2.destinationCoords.lat === 16.3510, 'Food stage 2 has customer coordinates');

  // 4. LOCAL SHOPS Service Navigation Tests
  console.log('\n--- SECTION 4: Local Shops Service Workflow ---');
  const shopOrderStage1 = {
    id: 'ord_shop_001',
    serviceType: 'SHOP_ORDER',
    status: 'rider_accepted',
    merchantName: 'Mahaveer Electronics',
    merchantAddress: 'Main Bazaar, Banhatti',
    merchantCoords: { lat: 16.3420, lng: 75.1180 },
    customerName: 'Anil S',
    deliveryAddress: 'Rampur Road, Banhatti',
  };
  const shopNav1 = resolveNavigationDestination(shopOrderStage1);
  assert(shopNav1.targetType === 'shop', 'Shop stage 1 targets merchant shop');
  assert(shopNav1.buttonLabel === '🧭 Navigate to Shop', 'Shop stage 1 button label is "🧭 Navigate to Shop"');

  const shopOrderStage2 = { ...shopOrderStage1, status: 'picked_up' };
  const shopNav2 = resolveNavigationDestination(shopOrderStage2);
  assert(shopNav2.targetType === 'customer', 'Shop stage 2 targets customer');
  assert(shopNav2.buttonLabel === '🧭 Navigate to Customer', 'Shop stage 2 button label is "🧭 Navigate to Customer"');

  // 5. GROCERY (Catalog) Service Navigation Tests
  console.log('\n--- SECTION 5: Grocery Supermarket Service Workflow ---');
  const groceryOrderStage1 = {
    id: 'ord_groc_001',
    serviceType: 'GROCERY',
    status: 'accepted',
    storeName: 'NammaMayur Supermarket Hub',
    storeAddress: 'Mayur Heights, Main Road, Banhatti',
    storeCoords: { lat: 16.3478, lng: 75.1234 },
    customerName: 'Sunita M',
    deliveryAddress: 'Near KSRTC Depot',
  };
  const grocNav1 = resolveNavigationDestination(groceryOrderStage1);
  assert(grocNav1.targetType === 'store', 'Grocery stage 1 targets supermarket store');
  assert(grocNav1.buttonLabel === '🧭 Navigate to Store', 'Grocery stage 1 button label is "🧭 Navigate to Store"');

  const groceryOrderStage2 = { ...groceryOrderStage1, status: 'out_for_delivery' };
  const grocNav2 = resolveNavigationDestination(groceryOrderStage2);
  assert(grocNav2.targetType === 'customer', 'Grocery stage 2 targets customer');
  assert(grocNav2.buttonLabel === '🧭 Navigate to Customer', 'Grocery stage 2 button label is "🧭 Navigate to Customer"');

  // 6. PERSONAL SHOPPER Service Navigation Tests
  console.log('\n--- SECTION 6: Personal Shopper Service Workflow ---');
  const personalShopperWithStore = {
    id: 'ord_ps_001',
    serviceType: 'GROCERY_REQUEST',
    isCustomRequest: true,
    status: 'assigned',
    pickupAddress: 'Rabkavi Silk Cloth Market',
    pickupCoords: { lat: 16.3390, lng: 75.1140 },
    deliveryAddress: 'Banhatti SRA Campus',
  };
  const psNav1 = resolveNavigationDestination(personalShopperWithStore);
  assert(psNav1.targetType === 'store', 'Personal shopper with custom store targets store');
  assert(psNav1.buttonLabel === '🧭 Navigate to Store', 'Personal shopper button label is "🧭 Navigate to Store"');

  const personalShopperNoLocation = {
    id: 'ord_ps_002',
    serviceType: 'GROCERY_REQUEST',
    isCustomRequest: true,
    status: 'assigned',
    pickupAddress: '',
    pickupCoords: null,
    deliveryAddress: 'Banhatti SRA Campus',
  };
  const psNav2 = resolveNavigationDestination(personalShopperNoLocation);
  assert(psNav2.isUnavailable === true, 'Personal shopper with missing store coordinates marks isUnavailable');
  assert(psNav2.buttonLabel === 'Pickup location unavailable', 'Personal shopper button label shows "Pickup location unavailable"');

  // 7. TAXI & RIDES Service Navigation Tests & Taxonomy Rules
  console.log('\n--- SECTION 7: Taxi & Rides Service Workflow & Strict Taxonomy ---');
  const taxiRideStage1 = {
    id: 'ride_taxi_001',
    serviceType: 'RIDE_BOOKING',
    status: 'driver_assigned',
    pickupAddress: 'Banhatti Bus Stand',
    pickupCoords: { lat: 16.3450, lng: 75.1210 },
    dropAddress: 'Jamkhandi KSRTC Circle',
    dropCoords: { lat: 16.5050, lng: 75.2950 },
    customerName: 'Kavitha R',
  };

  // Stage 1: driver_assigned / driver_accepted / arrived
  const taxiNavStage1Assigned = resolveNavigationDestination(taxiRideStage1);
  assert(taxiNavStage1Assigned.targetType === 'pickup', 'Taxi assigned targets passenger pickup');
  assert(taxiNavStage1Assigned.buttonLabel === '🚕 Navigate to Pickup', 'Taxi assigned button label is "🚕 Navigate to Pickup"');
  assert(taxiNavStage1Assigned.destinationCoords.lat === 16.3450, 'Taxi assigned targets pickupCoords');

  const taxiNavStage1Arrived = resolveNavigationDestination({ ...taxiRideStage1, status: 'arrived' });
  assert(taxiNavStage1Arrived.targetType === 'pickup', 'Taxi arrived targets passenger pickup');
  assert(taxiNavStage1Arrived.buttonLabel === '🚕 Navigate to Pickup', 'Taxi arrived button label is "🚕 Navigate to Pickup"');

  // Stage 2: ride_started / in_progress
  const taxiNavStage2Started = resolveNavigationDestination({ ...taxiRideStage1, status: 'ride_started' });
  assert(taxiNavStage2Started.targetType === 'drop', 'Taxi ride_started targets passenger drop');
  assert(taxiNavStage2Started.buttonLabel === '🏁 Navigate to Destination', 'Taxi ride_started button label is "🏁 Navigate to Destination"');
  assert(taxiNavStage2Started.destinationCoords.lat === 16.5050, 'Taxi ride_started targets dropCoords');

  // Stage 3: ride_completed
  const taxiNavStage3Completed = resolveNavigationDestination({ ...taxiRideStage1, status: 'ride_completed' });
  assert(taxiNavStage3Completed.isCompleted === true, 'Taxi ride_completed marks isCompleted');

  // Taxonomy verification
  const taxiForbiddenFoodTerms = ['Head to Merchant', 'Order Picked Up', 'Out for Delivery', 'Deliver to Customer'];
  const allTaxiLabels = [taxiNavStage1Assigned.buttonLabel, taxiNavStage2Started.buttonLabel];
  const containsFoodTerms = allTaxiLabels.some(l => taxiForbiddenFoodTerms.includes(l));
  assert(!containsFoodTerms, 'Taxi workflows strictly avoid all food delivery terminology');

  // 8. Multi-Order Isolation Verification
  console.log('\n--- SECTION 8: Multi-Order Rider Isolation ---');
  const multiOrders = [
    { id: 'ORD_A', serviceType: 'FOOD_DELIVERY', status: 'rider_accepted', restaurantCoords: { lat: 16.341, lng: 75.121 }, restaurantName: 'Rest A' },
    { id: 'ORD_B', serviceType: 'SHOP_ORDER', status: 'picked_up', deliveryCoords: { lat: 16.351, lng: 75.131 }, deliveryAddress: 'Cust B' },
    { id: 'RIDE_C', serviceType: 'RIDE_BOOKING', status: 'ride_started', dropCoords: { lat: 16.361, lng: 75.141 }, dropAddress: 'Drop C' },
  ];

  const resA = resolveNavigationDestination(multiOrders[0]);
  const resB = resolveNavigationDestination(multiOrders[1]);
  const resC = resolveNavigationDestination(multiOrders[2]);

  assert(resA.targetType === 'restaurant' && resA.destinationCoords.lat === 16.341, 'Multi-order card A independently routes to Restaurant A');
  assert(resB.targetType === 'customer' && resB.destinationCoords.lat === 16.351, 'Multi-order card B independently routes to Customer B');
  assert(resC.targetType === 'drop' && resC.destinationCoords.lat === 16.361, 'Multi-order card C independently routes to Drop C');

  console.log('\n================================================================');
  console.log(`📊 TEST SUITE SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(e => {
  console.error('Test execution exception:', e);
  process.exit(1);
});
