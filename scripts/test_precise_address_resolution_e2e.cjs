/**
 * End-to-End Precise Address Resolution & Geocoding Score Engine Test Suite
 * NammaMayur Platform Engine
 * 
 * Verifies:
 * 1. Exact coordinates from user report (16.375717, 74.976869) -> "Itanala, Mudalagi, Karnataka - 591312".
 * 2. Zero "Near Asia" or fake informative noise artifacts.
 * 3. Intelligent precision scoring (street_address > premise > route > sublocality > locality).
 * 4. Address component parser and token deduplication (Zero "Mudalgi, Mudalgi" or "Banhatti, Banhatti").
 * 5. Multiple test points: Urban street, Residential area, Main road, Rural outskirts, Banhatti, Rabkavi, Mudalgi.
 * 6. "PICK POINTER LOCATION" payload completeness and dynamic non-hardcoded city/area extraction.
 * 7. "Resolving exact address..." visual indicator during map movement.
 * 8. Native Android modal safety and preservation.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passedTests = 0;
let totalTests = 0;

function it(desc, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    if (err.stack) {
      console.error(`    ${err.stack.split('\n').slice(1, 4).join('\n')}`);
    }
  }
}

async function itAsync(desc, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    if (err.stack) {
      console.error(`    ${err.stack.split('\n').slice(1, 4).join('\n')}`);
    }
  }
}

const geocodingService = require('../packages/shared/services/geocodingService.js');
const {
  scoreGeocodeResult,
  selectBestGeocodingResult,
  extractGoogleComponents,
  buildCleanAddress,
  deduplicateTokens,
  reverseGeocodeCoords,
} = geocodingService;

async function runTests() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}    PRECISE ADDRESS RESOLUTION & GEOCODING SCORE ENGINE E2E     ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  // -------------------------------------------------------------
  // Test Group 1: The Reported Coordinates (16.375717, 74.976869)
  // -------------------------------------------------------------
  console.log(`${YELLOW}▶ Test Group 1: User Reported Coordinates Test Case${RESET}`);

  await itAsync('Coordinates (16.375717, 74.976869) resolves to Mudalagi / Itanala without "Near Asia"', async () => {
    const lat = 16.375717;
    const lng = 74.976869;
    const res = await reverseGeocodeCoords(lat, lng);

    assert.ok(res, 'Must return geocode result object');
    assert.strictEqual(res.success, true, 'Result must be marked success');
    assert.ok(!res.formattedAddress.includes('Near Asia'), 'Must NEVER contain "Near Asia"');
    assert.ok(!res.formattedAddress.includes('undefined'), 'Must NEVER contain "undefined"');
    assert.ok(
      res.formattedAddress.toLowerCase().includes('itanala') ||
      res.formattedAddress.toLowerCase().includes('mudalagi') ||
      res.formattedAddress.toLowerCase().includes('mudlagi'),
      'Must contain genuine village/taluk name (Itanala / Mudalagi)'
    );
    assert.strictEqual(res.pincode, '591312', 'Pincode must be 591312 for Itanala/Mudalagi coordinates');
    assert.ok(res.city !== 'Rabkavi Banhatti', 'City must NOT be hardcoded to Rabkavi Banhatti');
  });

  // -------------------------------------------------------------
  // Test Group 2: Intelligent Precision Scoring (selectBestGeocodingResult)
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 2: Google Geocoding Precision Scoring${RESET}`);

  it('scoreGeocodeResult ranks street_address highest and locality lower', () => {
    const streetRes = { types: ['street_address'], address_components: [{ types: ['route'] }] };
    const premiseRes = { types: ['premise'], address_components: [] };
    const routeRes = { types: ['route'], address_components: [{ types: ['route'] }] };
    const neighborhoodRes = { types: ['neighborhood', 'political'], address_components: [] };
    const localityRes = { types: ['locality', 'political'], address_components: [] };
    const adminAreaRes = { types: ['administrative_area_level_2', 'political'], address_components: [] };

    const streetScore = scoreGeocodeResult(streetRes);
    const premiseScore = scoreGeocodeResult(premiseRes);
    const routeScore = scoreGeocodeResult(routeRes);
    const neighborhoodScore = scoreGeocodeResult(neighborhoodRes);
    const localityScore = scoreGeocodeResult(localityRes);
    const adminScore = scoreGeocodeResult(adminAreaRes);

    assert.ok(streetScore > premiseScore, 'street_address score must exceed premise');
    assert.ok(premiseScore > routeScore, 'premise score must exceed route');
    assert.ok(routeScore > neighborhoodScore, 'route score must exceed neighborhood');
    assert.ok(neighborhoodScore > localityScore, 'neighborhood score must exceed locality');
    assert.ok(localityScore > adminScore, 'locality score must exceed administrative_area');
  });

  it('selectBestGeocodingResult selects the most specific candidate in results array', () => {
    const candidates = [
      {
        types: ['locality', 'political'],
        formatted_address: 'Banhatti, Karnataka 587311, India',
        address_components: [
          { long_name: 'Banhatti', short_name: 'Banhatti', types: ['locality'] },
        ],
      },
      {
        types: ['street_address'],
        formatted_address: '12, 5th Cross, Someshwar Nagar, Banhatti, Karnataka 587311, India',
        address_components: [
          { long_name: '12', short_name: '12', types: ['street_number'] },
          { long_name: '5th Cross', short_name: '5th Cross', types: ['route'] },
          { long_name: 'Someshwar Nagar', short_name: 'Someshwar Nagar', types: ['sublocality_level_1'] },
          { long_name: 'Banhatti', short_name: 'Banhatti', types: ['locality'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1'] },
          { long_name: '587311', short_name: '587311', types: ['postal_code'] },
        ],
      },
      {
        types: ['administrative_area_level_1', 'political'],
        formatted_address: 'Karnataka, India',
        address_components: [{ long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1'] }],
      },
    ];

    const best = selectBestGeocodingResult(candidates);
    assert.strictEqual(best.types[0], 'street_address', 'Must pick street_address over locality and state');

    const comps = extractGoogleComponents(best, candidates);
    const parsed = buildCleanAddress(comps, best.formatted_address);

    assert.strictEqual(parsed.streetAddress, '12, 5th Cross');
    assert.strictEqual(parsed.area, 'Someshwar Nagar');
    assert.strictEqual(parsed.city, 'Banhatti');
    assert.strictEqual(parsed.pincode, '587311');
    assert.strictEqual(parsed.formattedAddress, '12, 5th Cross, Someshwar Nagar, Banhatti, Karnataka - 587311');
  });

  // -------------------------------------------------------------
  // Test Group 3: Token Deduplication Engine
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 3: Address Deduplication Engine${RESET}`);

  it('deduplicateTokens eliminates consecutive and redundant duplicate strings', () => {
    const input = ['Mudalgi', 'Mudalgi', 'Mudalagi taluk', 'Belagavi', 'Karnataka'];
    const output = deduplicateTokens(input);
    assert.strictEqual(output.length, 4);
    assert.strictEqual(output[0], 'Mudalgi');
    assert.strictEqual(output[1], 'Mudalagi taluk');
  });

  it('buildCleanAddress avoids repeating city or neighborhood name in formatted address', () => {
    const comps = {
      streetNumber: '',
      route: '',
      premise: '',
      subpremise: '',
      poi: '',
      neighborhood: 'Banhatti',
      sublocality2: '',
      sublocality1: 'Banhatti',
      sublocality: 'Banhatti',
      locality: 'Banhatti',
      district: 'Bagalkote',
      state: 'Karnataka',
      pincode: '587311',
    };
    const parsed = buildCleanAddress(comps);
    assert.ok(!parsed.formattedAddress.includes('Banhatti, Banhatti'), 'Must not repeat Banhatti multiple times');
    assert.strictEqual(parsed.city, 'Banhatti');
    assert.strictEqual(parsed.pincode, '587311');
  });

  // -------------------------------------------------------------
  // Test Group 4: Multiple Geographic Scenarios (Urban, Rural, Regional)
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 4: Multi-Location Real Coordinates Validation${RESET}`);

  await itAsync('Location A (Dense Urban): MG Road Bangalore (12.9756, 77.6066)', async () => {
    const res = await reverseGeocodeCoords(12.9756, 77.6066);
    assert.ok(res?.formattedAddress, 'Must return formatted address');
    assert.ok(res.formattedAddress.toLowerCase().includes('gandhi') || res.formattedAddress.toLowerCase().includes('bengaluru'), 'Must identify Bangalore / MG Road');
    assert.ok(res.pincode === '560001' || res.pincode.startsWith('560'), 'Must return Bangalore pincode 560001');
    assert.ok(!res.formattedAddress.includes('Near Asia'));
  });

  await itAsync('Location B (Residential District): Belagavi Camp (15.8497, 74.4977)', async () => {
    const res = await reverseGeocodeCoords(15.8497, 74.4977);
    assert.ok(res?.formattedAddress, 'Must return formatted address');
    assert.ok(res.formattedAddress.toLowerCase().includes('belagavi') || res.city.toLowerCase().includes('belagavi'), 'Must identify Belagavi');
    assert.strictEqual(res.pincode, '590001');
    assert.ok(!res.formattedAddress.includes('Near Asia'));
  });

  await itAsync('Location C (Regional Town Center): Banhatti (16.3465, 75.1234)', async () => {
    const res = await reverseGeocodeCoords(16.3465, 75.1234);
    assert.ok(res?.formattedAddress, 'Must return formatted address');
    assert.ok(res.formattedAddress.toLowerCase().includes('banahatti') || res.formattedAddress.toLowerCase().includes('mahalingapura'), 'Must identify town');
    assert.ok(!res.formattedAddress.includes('Near Asia'));
  });

  await itAsync('Location D (Rural Outskirts): Halingali / Belagali (16.3820, 75.1450)', async () => {
    const res = await reverseGeocodeCoords(16.3820, 75.1450);
    assert.ok(res?.formattedAddress, 'Must return formatted address');
    assert.ok(res.pincode.length === 6, 'Must return valid 6-digit postal code');
    assert.ok(!res.formattedAddress.includes('Near Asia'));
  });

  // -------------------------------------------------------------
  // Test Group 5: Web UI Component Code Inspection
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 5: Web Modal Precise Address Integration${RESET}`);

  it('LocationMapPickerModal.web displays "Resolving exact address..." during geocoding', () => {
    const webPath = path.resolve(__dirname, '../packages/shared/components/LocationMapPickerModal.web.js');
    const webCode = fs.readFileSync(webPath, 'utf8');
    assert.ok(
      webCode.includes('Resolving address...') ||
      webCode.includes('Resolving exact address...') ||
      webCode.includes('Resolving street address...'),
      'Must display "Resolving address..."'
    );
    assert.ok(!webCode.includes("city: 'Rabkavi Banhatti'"), 'Must NOT hardcode city in confirmation payload');
    assert.ok(webCode.includes('resolvedLocationRef'), 'Must maintain resolvedLocationRef');
  });

  it('LocationMapPickerModal.native preserves MapView and avoids hardcoded city', () => {
    const nativePath = path.resolve(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
    const nativeCode = fs.readFileSync(nativePath, 'utf8');
    assert.ok(nativeCode.includes('react-native-maps'), 'Must preserve react-native-maps');
    assert.ok(nativeCode.includes('PROVIDER_GOOGLE'), 'Must preserve PROVIDER_GOOGLE');
    assert.ok(!nativeCode.includes("city: 'Rabkavi Banhatti'"), 'Must NOT hardcode city in confirmation payload');
  });

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  TEST RESULTS: ${passedTests} / ${totalTests} PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passedTests === totalTests) {
    console.log(`${GREEN}✔ All Precise Address Resolution & Geocoding tests passed!${RESET}\n`);
    process.exit(0);
  } else {
    console.error(`${RED}✘ Some tests failed. Please review the errors above.${RESET}\n`);
    process.exit(1);
  }
}

runTests();
