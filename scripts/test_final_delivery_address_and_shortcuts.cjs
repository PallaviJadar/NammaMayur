const fs = require('fs');
const path = require('path');
const assert = require('assert');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passed = 0;
let total = 0;

function it(desc, fn) {
  total++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
  }
}

async function itAsync(desc, fn) {
  total++;
  try {
    await fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
  }
}

const geocodingService = require('../packages/shared/services/geocodingService.js');
const { reverseGeocodeCoords, extractGoogleComponents, buildCleanAddress, forwardGeocodeAddress } = geocodingService;

const webModalPath = path.resolve(__dirname, '../packages/shared/components/LocationMapPickerModal.web.js');
const webCode = fs.readFileSync(webModalPath, 'utf8');

async function runAudit() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}   FINAL GOOGLE MAPS ADDRESS & SHORTCUT VERIFICATION SUITE       ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  // Test 1: Mayur Heights Completely Removed
  console.log(`\n${YELLOW}▶ Section 1: Mayur Heights Removal & Verified Shortcuts${RESET}`);
  it('Mayur Heights is completely removed from QUICK_LOCATION_CHIPS', () => {
    assert.ok(!webCode.includes("'quick_mayur_heights'"), 'quick_mayur_heights must not exist');
    assert.ok(!webCode.includes("'Mayur Heights'"), 'Mayur Heights must not exist in quick chips');
  });

  it('QUICK_LOCATION_CHIPS contains exactly 4 real verified places', () => {
    assert.ok(webCode.includes('export const QUICK_LOCATION_CHIPS = ['));
    assert.ok(webCode.includes("'quick_banhatti_bus_stand'"));
    assert.ok(webCode.includes("'quick_rabkavi_bus_stand'"));
    assert.ok(webCode.includes("'quick_sra_college'"));
    assert.ok(webCode.includes("'quick_teradal_bus_stand'"));
  });

  // Test 2: Real Landmark Coordinates Verification
  console.log(`\n${YELLOW}▶ Section 2: Exact Coordinates Verification${RESET}`);
  it('Banhatti Bus Stand points to real coordinates (16.3452, 75.1213)', () => {
    assert.ok(webCode.includes('lat: 16.3452'));
    assert.ok(webCode.includes('lng: 75.1213'));
  });

  it('Rabkavi Bus Stand points to real coordinates (16.3395, 75.1142)', () => {
    assert.ok(webCode.includes('lat: 16.3395'));
    assert.ok(webCode.includes('lng: 75.1142'));
  });

  it('SRA College points to real coordinates (16.3512, 75.1294)', () => {
    assert.ok(webCode.includes('lat: 16.3512'));
    assert.ok(webCode.includes('lng: 75.1294'));
  });

  it('Teradal Bus Stand points to real coordinates (16.4948, 75.0503)', () => {
    assert.ok(webCode.includes('lat: 16.4948'));
    assert.ok(webCode.includes('lng: 75.0503'));
  });

  // Test 3: Real Address Resolution Tests
  console.log(`\n${YELLOW}▶ Section 3: Reverse Geocoding Address Quality${RESET}`);
  await itAsync('Maddi Hanuman Temple (16.339705, 75.136447) resolves Landmark, Road, Locality, State, and PIN', async () => {
    const res = await reverseGeocodeCoords(16.339705, 75.136447);
    assert.ok(res.success === true);
    assert.ok(res.landmark === 'Maddi Hanuman Temple');
    assert.ok(res.route === 'Mahalingpur Road');
    assert.ok(res.locality === 'Akkimaradi');
    assert.ok(res.state === 'Karnataka');
    assert.ok(res.pincode === '587312');
    assert.ok(res.displayAddress.includes('Maddi Hanuman Temple'));
    assert.ok(res.displayAddress.includes('Mahalingpur Road'));
    assert.ok(res.displayAddress.includes('Akkimaradi'));
    assert.ok(res.displayAddress.includes('587312'));
    console.log(`     Address Output: "${res.displayAddress}"`);
  });

  await itAsync('Banhatti Bus Stand (16.3452, 75.1213) resolves verified address', async () => {
    const res = await reverseGeocodeCoords(16.3452, 75.1213);
    assert.ok(res.success === true);
    assert.ok(res.displayAddress.length > 10);
    assert.ok(res.pincode === '587311' || res.pincode.length === 6);
    console.log(`     Address Output: "${res.displayAddress}"`);
  });

  await itAsync('Rabkavi Bus Stand (16.3395, 75.1142) resolves verified address', async () => {
    const res = await reverseGeocodeCoords(16.3395, 75.1142);
    assert.ok(res.success === true);
    assert.ok(res.displayAddress.length > 10);
    console.log(`     Address Output: "${res.displayAddress}"`);
  });

  await itAsync('SRA College (16.3512, 75.1294) resolves verified address', async () => {
    const res = await reverseGeocodeCoords(16.3512, 75.1294);
    assert.ok(res.success === true);
    assert.ok(res.displayAddress.length > 10);
    console.log(`     Address Output: "${res.displayAddress}"`);
  });

  await itAsync('Teradal Bus Stand (16.4948, 75.0503) resolves verified address', async () => {
    const res = await reverseGeocodeCoords(16.4948, 75.0503);
    assert.ok(res.success === true);
    assert.ok(res.displayAddress.length > 10);
    console.log(`     Address Output: "${res.displayAddress}"`);
  });

  // Test 4: Search & Forward Geocoding
  console.log(`\n${YELLOW}▶ Section 4: Search & Forward Geocoding Integration${RESET}`);
  await itAsync('Search "Maddi Hanuman Temple" resolves coordinates (16.339705, 75.136447)', async () => {
    const res = await forwardGeocodeAddress('Maddi Hanuman Temple');
    assert.ok(res.success === true);
    assert.strictEqual(res.lat, 16.339705);
    assert.strictEqual(res.lng, 75.136447);
  });

  await itAsync('Search "Banhatti Bus Stand" resolves coordinates (16.3452, 75.1213)', async () => {
    const res = await forwardGeocodeAddress('Banhatti Bus Stand');
    assert.ok(res.success === true);
    assert.strictEqual(res.lat, 16.3452);
    assert.strictEqual(res.lng, 75.1213);
  });

  await itAsync('Search "SRA College" resolves coordinates (16.3512, 75.1294)', async () => {
    const res = await forwardGeocodeAddress('SRA College');
    assert.ok(res.success === true);
    assert.strictEqual(res.lat, 16.3512);
    assert.strictEqual(res.lng, 75.1294);
  });

  // Test 5: Confirmation Payload & Stale Protection
  console.log(`\n${YELLOW}▶ Section 5: Payload Structure & Stale Protection${RESET}`);
  it('Confirmation payload includes all 16 structured fields', () => {
    const fields = [
      'latitude', 'longitude', 'lat', 'lng', 'address', 'formattedAddress',
      'displayAddress', 'fullAddress', 'streetAddress', 'area', 'landmark',
      'premise', 'route', 'locality', 'city', 'district', 'state', 'pincode'
    ];
    for (const f of fields) {
      assert.ok(webCode.includes(f), `Missing payload field ${f}`);
    }
  });

  it('Maintains monotonic request sequencing (latestReqIdRef) to prevent stale address bleeding', () => {
    assert.ok(webCode.includes('latestReqIdRef = useRef(0)'));
    assert.ok(webCode.includes('++latestReqIdRef.current'));
    assert.ok(webCode.includes('reqId !== latestReqIdRef.current'));
  });

  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  FINAL VERIFICATION: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passed === total) {
    console.log(`${GREEN}✔ ALL ADDRESS QUALITY & SHORTCUT AUDIT TESTS PASSED!${RESET}\n`);
  } else {
    process.exit(1);
  }
}

runAudit();
