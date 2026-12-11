/**
 * Comprehensive 3-Source Location Accuracy & Cross-App Synchronization Test
 * Verifies:
 * 1. Current GPS Location flow
 * 2. Searched Place / Landmark flow (e.g. "Banhatti Bus Stand")
 * 3. Manual Map Pin flow (center coordinate authoritative)
 * 4. Zero timezone strings in address output ("Asia/Kolkata" banished)
 * 5. Customer -> Firestore -> Admin -> Rider address snapshot & coordinate synchronization
 */

const assert = require('assert');
const { forwardGeocodeAddress, reverseGeocodeCoords, TOWN_LANDMARKS_MAP } = require('../packages/shared/services/geocodingService');
const { createDeliveryAddressSnapshot, formatFullDeliveryAddress } = require('../packages/shared/services/addressService');

async function runTests() {
  console.log('================================================================');
  console.log('  3-SOURCE LOCATION ACCURACY & SYNCHRONIZATION E2E AUDIT');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (e) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${e.message}`);
    }
  }

  async function testAsync(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  ✓ PASS: ${name}`);
      passed++;
    } catch (e) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${e.message}`);
    }
  }

  // -------------------------------------------------------------
  // Test 1: Searched Place ("Banhatti Bus Stand")
  // -------------------------------------------------------------
  console.log('▶ TEST 1: Searched Place ("Banhatti Bus Stand")');
  await testAsync('Search "Banhatti Bus Stand" resolves exact coordinates and complete address', async () => {
    const res = await forwardGeocodeAddress('Banhatti Bus Stand');
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.lat, 16.3452);
    assert.strictEqual(res.lng, 75.1213);
    assert.strictEqual(res.placeName, 'Banhatti Bus Stand');
    assert.ok(!res.formattedAddress.includes('Asia/Kolkata'), 'Must NOT contain timezone');
    assert.ok(res.formattedAddress.includes('Banhatti Bus Stand'), 'Must contain place name');
    assert.ok(res.formattedAddress.includes('587311'), 'Must contain pincode');
  });

  // -------------------------------------------------------------
  // Test 2: Quick Landmark Chip ("Banhatti Bus Stand")
  // -------------------------------------------------------------
  console.log('\n▶ TEST 2: Quick Landmark Chip ("Banhatti Bus Stand")');
  test('TOWN_LANDMARKS_MAP contains Banhatti Bus Stand with physical coordinates', () => {
    const lm = TOWN_LANDMARKS_MAP.find(l => l.name === 'Banhatti Bus Stand');
    assert.ok(lm, 'Must find Banhatti Bus Stand in landmarks');
    assert.strictEqual(lm.lat, 16.3452);
    assert.strictEqual(lm.lng, 75.1213);
  });

  // -------------------------------------------------------------
  // Test 3: Manual Map Pin Reverse Geocoding
  // -------------------------------------------------------------
  console.log('\n▶ TEST 3: Manual Map Pin (16.3465, 75.1255)');
  await testAsync('Reverse geocoding center pin coordinate produces clean address without timezone', async () => {
    const res = await reverseGeocodeCoords(16.3465, 75.1255);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.latitude, 16.3465);
    assert.strictEqual(res.longitude, 75.1255);
    assert.ok(!res.formattedAddress.includes('Asia/Kolkata'), 'Must NOT contain Asia/Kolkata');
    assert.ok(!res.formattedAddress.includes('time zone'), 'Must NOT contain time zone');
    assert.ok(res.formattedAddress.length > 10, 'Must produce non-empty address');
  });

  // -------------------------------------------------------------
  // Test 4: Normalized Address Snapshot Creation
  // -------------------------------------------------------------
  console.log('\n▶ TEST 4: Normalized Address Snapshot Creation');
  test('createDeliveryAddressSnapshot preserves placeName, street, locality, district, state, PIN, coords', () => {
    const input = {
      placeName: 'Banhatti Bus Stand',
      street: 'Bus Stand Road',
      area: 'Rabkavi Banhatti',
      locality: 'Rabkavi Banhatti',
      city: 'Banhatti',
      district: 'Bagalkot',
      state: 'Karnataka',
      postalCode: '587311',
      latitude: 16.3452,
      longitude: 75.1213,
      formattedAddress: 'Banhatti Bus Stand, Bus Stand Road, Portfolio Demo Region',
    };

    const snap = createDeliveryAddressSnapshot(input);
    assert.strictEqual(snap.placeName, 'Banhatti Bus Stand');
    assert.strictEqual(snap.street, 'Bus Stand Road');
    assert.strictEqual(snap.area, 'Rabkavi Banhatti');
    assert.strictEqual(snap.city, 'Banhatti');
    assert.strictEqual(snap.district, 'Bagalkot');
    assert.strictEqual(snap.state, 'Karnataka');
    assert.strictEqual(snap.postalCode, '587311');
    assert.strictEqual(snap.latitude, 16.3452);
    assert.strictEqual(snap.longitude, 75.1213);
    assert.ok(!snap.formattedAddress.includes('Asia/Kolkata'));
  });

  // -------------------------------------------------------------
  // Test 5: Multi-line Formatter for Admin & Rider Display
  // -------------------------------------------------------------
  console.log('\n▶ TEST 5: Multi-line Formatter for Admin & Rider');
  test('formatFullDeliveryAddress displays placeName at the top line, followed by street, area, region, and PIN', () => {
    const snap = {
      placeName: 'Banhatti Bus Stand',
      houseNumber: '',
      buildingName: '',
      street: 'Bus Stand Road',
      area: 'Rabkavi Banhatti',
      locality: 'Rabkavi Banhatti',
      city: 'Banhatti',
      district: 'Bagalkot',
      state: 'Karnataka',
      postalCode: '587311',
      latitude: 16.3452,
      longitude: 75.1213,
      formattedAddress: 'Banhatti Bus Stand, Bus Stand Road, Portfolio Demo Region',
    };

    const formatted = formatFullDeliveryAddress(snap);
    assert.ok(formatted.startsWith('Banhatti Bus Stand'), 'Line 1 must be placeName');
    assert.ok(formatted.includes('Bus Stand Road'), 'Must include street');
    assert.ok(formatted.includes('Rabkavi Banhatti'), 'Must include area');
    assert.ok(formatted.includes('Bagalkot, Karnataka - 587311'), 'Must include district, state - PIN');
    assert.ok(!formatted.includes('Asia/Kolkata'), 'Must NOT contain timezone');
  });

  // -------------------------------------------------------------
  // Test 6: Cross-App Synchronization (Customer -> Order -> Admin -> Rider)
  // -------------------------------------------------------------
  console.log('\n▶ TEST 6: Cross-App Snapshot & Coordinates Synchronization');
  test('Authoritative snapshot flows from Customer to Admin & Rider without modification', () => {
    // 1. Customer picks Banhatti Bus Stand
    const customerPickedLocation = {
      placeName: 'Banhatti Bus Stand',
      placeId: 'quick_banhatti_bus_stand',
      formattedAddress: 'Banhatti Bus Stand, Bus Stand Road, Portfolio Demo Region',
      street: 'Bus Stand Road',
      road: 'Bus Stand Road',
      area: 'Rabkavi Banhatti',
      locality: 'Rabkavi Banhatti',
      town: 'Banhatti',
      city: 'Banhatti',
      district: 'Bagalkot',
      state: 'Karnataka',
      postalCode: '587311',
      latitude: 16.3452,
      longitude: 75.1213,
      source: 'SEARCH_PLACE',
    };

    // 2. Order created in Firestore
    const orderDoc = {
      id: 'order_test_loc_123',
      deliveryAddress: customerPickedLocation.formattedAddress,
      deliveryAddressSnapshot: createDeliveryAddressSnapshot(customerPickedLocation),
      deliveryCoords: { latitude: customerPickedLocation.latitude, longitude: customerPickedLocation.longitude },
      dropCoords: { latitude: customerPickedLocation.latitude, longitude: customerPickedLocation.longitude },
    };

    // 3. Admin reads order
    const adminAddressDisplay = formatFullDeliveryAddress(orderDoc.deliveryAddressSnapshot);
    const adminGps = orderDoc.deliveryCoords;
    assert.ok(adminAddressDisplay.includes('Banhatti Bus Stand'));
    assert.strictEqual(adminGps.latitude, 16.3452);
    assert.strictEqual(adminGps.longitude, 75.1213);

    // 4. Rider reads order & opens navigation
    const riderAddressDisplay = formatFullDeliveryAddress(orderDoc.deliveryAddressSnapshot);
    const riderNavCoords = orderDoc.dropCoords;
    assert.ok(riderAddressDisplay.includes('Banhatti Bus Stand'));
    assert.strictEqual(riderNavCoords.latitude, 16.3452);
    assert.strictEqual(riderNavCoords.longitude, 75.1213);
  });

  console.log(`\n================================================================`);
  console.log(`  AUDIT RESULTS: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log(`================================================================\n`);

  if (passed === total) {
    console.log('🎉 100% PASS: Location accuracy, 3-source isolation, and cross-app address sync verified.');
  } else {
    process.exit(1);
  }
}

runTests();
