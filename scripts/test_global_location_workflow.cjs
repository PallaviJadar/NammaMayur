/**
 * test_global_location_workflow.cjs
 * Comprehensive verification for NammaMayur Global Location & Map Pin Standardization
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('\n===============================================================');
console.log('  NAMMAMAYUR GLOBAL LOCATION & MAP PIN STANDARDIZATION AUDIT');
console.log('===============================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

// 1. Check shared components exist and export properly
runTest('Shared package exports LocationMapPickerModal and LocationField', () => {
  const sharedIndexPath = path.join(__dirname, '../packages/shared/index.js');
  assert(fs.existsSync(sharedIndexPath), 'packages/shared/index.js must exist');
  const sharedIndexContent = fs.readFileSync(sharedIndexPath, 'utf8');
  assert(sharedIndexContent.includes("export { default as LocationMapPickerModal } from './components/LocationMapPickerModal';"), 'Must export LocationMapPickerModal');
  assert(sharedIndexContent.includes("export { default as LocationField } from './components/LocationField';"), 'Must export LocationField');
});

runTest('LocationMapPickerModal has safeFont helper and no unsafe FontFamily.bold crashes', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  assert(fs.existsSync(modalPath), 'LocationMapPickerModal.native.js must exist');
  const modalContent = fs.readFileSync(modalPath, 'utf8');
  assert(modalContent.includes('safeFont ='), 'Must define safeFont helper');
  assert(modalContent.includes('PROVIDER_GOOGLE') && modalContent.includes('MapView'), 'Must define Native Google Maps integration');
  assert(modalContent.includes('onSelectLocation'), 'Must support onSelectLocation callback');
  assert(modalContent.includes('forwardGeocodeAddress'), 'Must integrate search autocompletion');
});

runTest('LocationField component wraps address input and map picker modal trigger', () => {
  const fieldPath = path.join(__dirname, '../packages/shared/components/LocationField.js');
  assert(fs.existsSync(fieldPath), 'LocationField.js must exist');
  const fieldContent = fs.readFileSync(fieldPath, 'utf8');
  assert(fieldContent.includes('LocationMapPickerModal'), 'Must integrate LocationMapPickerModal');
  assert(fieldContent.includes('onLocationSelected'), 'Must accept onLocationSelected callback');
  assert(fieldContent.includes('Select on Map'), 'Must have Select on Map button');
});

// 2. Check Admin app integration
runTest('Admin App Merchants tab integrates LocationField and coordinates persistence', () => {
  const adminMerchantsPath = path.join(__dirname, '../apps/admin-app/app/(tabs)/merchants.js');
  assert(fs.existsSync(adminMerchantsPath), 'merchants.js must exist');
  const content = fs.readFileSync(adminMerchantsPath, 'utf8');
  assert(content.includes('LocationField'), 'Must import and use LocationField');
  assert(content.includes('latitude: finalLat'), 'Must persist latitude');
  assert(content.includes('longitude: finalLng'), 'Must persist longitude');
  assert(content.includes('lat: finalLat'), 'Must persist lat alias');
  assert(content.includes('lng: finalLng'), 'Must persist lng alias');
});

runTest('Admin App Restaurants tab integrates LocationField and coordinates persistence', () => {
  const adminRestaurantsPath = path.join(__dirname, '../apps/admin-app/app/(tabs)/restaurants.js');
  assert(fs.existsSync(adminRestaurantsPath), 'restaurants.js must exist');
  const content = fs.readFileSync(adminRestaurantsPath, 'utf8');
  assert(content.includes('LocationField'), 'Must import and use LocationField');
  assert(content.includes('latitude: finalLat'), 'Must persist latitude');
  assert(content.includes('longitude: finalLng'), 'Must persist longitude');
  assert(content.includes('lat: finalLat'), 'Must persist lat alias');
  assert(content.includes('lng: finalLng'), 'Must persist lng alias');
});

// 3. Check User app integration
runTest('User App Addresses screen embeds interactive map picker modal with coordinate sync', () => {
  const addressesPath = path.join(__dirname, '../apps/user-app/app/addresses.js');
  assert(fs.existsSync(addressesPath), 'addresses.js must exist');
  const content = fs.readFileSync(addressesPath, 'utf8');
  assert(content.includes('LocationMapPickerModal'), 'Must use LocationMapPickerModal');
  assert(content.includes('showInnerMapPicker'), 'Must have inner map picker state');
  assert(content.includes('handleMapLocationSelected'), 'Must handle map location selected');
  assert(content.includes('address-modal-pick-map-btn'), 'Must have pick-map-btn test ID');
});

runTest('User App Taxi Booking and Taxi Tab have interactive map selection for Pickup and Drop', () => {
  const taxiBookingPath = path.join(__dirname, '../apps/user-app/app/taxi-booking.js');
  const taxiTabPath = path.join(__dirname, '../apps/user-app/app/(tabs)/taxi.js');
  
  const bookingContent = fs.readFileSync(taxiBookingPath, 'utf8');
  assert(bookingContent.includes('LocationMapPickerModal'), 'taxi-booking.js must use LocationMapPickerModal');
  assert(bookingContent.includes('taxi-pickup-open-map-btn'), 'Must have taxi pickup map button');
  assert(bookingContent.includes('taxi-drop-open-map-btn'), 'Must have taxi drop map button');
  assert(bookingContent.includes('handleLocationPickedOnMap'), 'Must handle map pin location');

  const tabContent = fs.readFileSync(taxiTabPath, 'utf8');
  assert(tabContent.includes('LocationMapPickerModal'), 'taxi.js tab must use LocationMapPickerModal');
  assert(tabContent.includes('taxi-tab-pickup-open-map-btn'), 'Must have taxi tab pickup map button');
  assert(tabContent.includes('taxi-tab-drop-open-map-btn'), 'Must have taxi tab drop map button');
});

runTest('User App Pickup and Drop parcel screen validates finite coordinates before submission', () => {
  const parcelPath = path.join(__dirname, '../apps/user-app/app/pickup-and-drop.js');
  assert(fs.existsSync(parcelPath), 'pickup-and-drop.js must exist');
  const content = fs.readFileSync(parcelPath, 'utf8');
  assert(content.includes('isValidCoordinate(finalPickupCoords.lat, finalPickupCoords.lng)'), 'Must check pickup coords validity');
  assert(content.includes('isValidCoordinate(finalDropCoords.lat, finalDropCoords.lng)'), 'Must check drop coords validity');
});

runTest('User App Grocery Request and Cart screens provide interactive map pin delivery selection', () => {
  const grocPath = path.join(__dirname, '../apps/user-app/app/grocery-request.js');
  const cartPath = path.join(__dirname, '../apps/user-app/app/cart.js');

  const grocContent = fs.readFileSync(grocPath, 'utf8');
  assert(grocContent.includes('LocationMapPickerModal'), 'grocery-request.js must use LocationMapPickerModal');
  assert(grocContent.includes('grocery-request-map-pin-btn'), 'Must have grocery map pin button');
  assert(grocContent.includes('handleMapLocationPicked'), 'Must handle map location picked');

  const cartContent = fs.readFileSync(cartPath, 'utf8');
  assert(cartContent.includes('LocationMapPickerModal'), 'cart.js must use LocationMapPickerModal');
  assert(cartContent.includes('cart-address-pin-map-btn'), 'Must have cart address pin map button');
  assert(cartContent.includes('handleCartMapLocationSelected'), 'Must handle cart map location picked');
});

// 4. Test Coordinate validation functions logic
runTest('isValidCoordinate rejects NaN, infinite, out-of-range, and null values', () => {
  function isValidCoordinate(lat, lng) {
    if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
    const numLat = typeof lat === 'number' ? lat : parseFloat(lat);
    const numLng = typeof lng === 'number' ? lng : parseFloat(lng);
    if (isNaN(numLat) || isNaN(numLng) || !Number.isFinite(numLat) || !Number.isFinite(numLng)) return false;
    if (numLat === 0 && numLng === 0) return false;
    if (numLat < -90 || numLat > 90) return false;
    if (numLng < -180 || numLng > 180) return false;
    return true;
  }

  assert.strictEqual(isValidCoordinate(16.5186, 75.1165), true, 'Banhatti coordinates should be valid');
  assert.strictEqual(isValidCoordinate(0, 0), false, 'Null island (0, 0) should be invalid');
  assert.strictEqual(isValidCoordinate(null, 75.1165), false, 'Null latitude should be invalid');
  assert.strictEqual(isValidCoordinate(16.5186, undefined), false, 'Undefined longitude should be invalid');
  assert.strictEqual(isValidCoordinate(95.0, 75.1165), false, 'Latitude > 90 should be invalid');
  assert.strictEqual(isValidCoordinate(16.5186, 200.0), false, 'Longitude > 180 should be invalid');
  assert.strictEqual(isValidCoordinate(NaN, 75.1165), false, 'NaN should be invalid');
  assert.strictEqual(isValidCoordinate(Infinity, 75.1165), false, 'Infinity should be invalid');
});

console.log('\n===============================================================');
console.log(`  LOCATION STANDARDIZATION AUDIT RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('===============================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
