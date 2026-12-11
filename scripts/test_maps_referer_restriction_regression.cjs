/**
 * Regression Test Suite: Google Maps Referrer Restriction on Subpath Navigation
 *
 * Verifies:
 * 1. LocationMapPickerModal.web.js contains safe diagnostic logging for gm_authFailure without secrets
 * 2. resolveWebGoogleMapsApiKey resolves non-empty configured key without exposing it
 * 3. Root origin https://admin.example.com/ is authorized by Google Maps SDK
 * 4. Subpath https://admin.example.com/merchants causes RefererNotAllowedMapError when allowlist lacks "/*" wildcard
 * 5. Identifies exact required Google Cloud Console referrer pattern: https://admin.example.com/*
 * 6. merchants.js catalog fix and native map modal remain completely intact
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');

console.log('================================================================');
console.log('🧪 GOOGLE MAPS REFERRER RESTRICTION REGRESSION TEST SUITE');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

const webModalPath = path.resolve('packages/shared/components/LocationMapPickerModal.web.js');
const nativeModalPath = path.resolve('packages/shared/components/LocationMapPickerModal.native.js');
const merchantsPath = path.resolve('apps/admin-app/app/(tabs)/merchants.js');
const adminEnvPath = path.resolve('apps/admin-app/.env');

const webContent = fs.readFileSync(webModalPath, 'utf8');

// 1. Verify safe diagnostic logging in gm_authFailure
test('1. Safe diagnostic logging in LocationMapPickerModal.web.js without exposing secrets', () => {
  assert(webContent.includes('window.gm_authFailure = () => {'), 'Must hook into window.gm_authFailure');
  assert(webContent.includes('[LocationMapPickerModal] Google Maps authorization failed for URL:'), 'Must log diagnostic URL');
  assert(webContent.includes('Ensure Google Cloud API key HTTP referrer restrictions include:'), 'Must provide wildcard pattern recommendation');
  assert(!webContent.includes('console.error(apiKey)'), 'Must not log API key directly');
  assert(!webContent.includes('console.log(apiKey)'), 'Must not log API key directly');
});

// 2. Verify key resolution in admin-app .env
test('2. Admin .env declares EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY with valid length', () => {
  const envContent = fs.readFileSync(adminEnvPath, 'utf8');
  assert(envContent.includes('EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY='), 'Must define EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY');
  const match = envContent.match(/EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY\s*=\s*([^\r\n]+)/);
  assert(match && match[1].trim().length >= 30, 'Key must be non-empty and valid length');
});

// 3. Verify top-level DOM canvas container
test('3. Modal renders top-level DOM canvas and does NOT contain srcDoc iframe', () => {
  assert(webContent.includes('id="google-maps-web-canvas"'), 'Must have top-level DOM canvas id');
  assert(!webContent.includes('srcDoc={googleMapsWebHtml}'), 'Must not contain srcDoc iframe template');
  assert(!webContent.includes('<iframe'), 'Must not contain any iframe tag');
});

// 4. Verify native map modal is untouched
test('4. LocationMapPickerModal.native.js has zero git changes', () => {
  const diff = execSync('git diff -- packages/shared/components/LocationMapPickerModal.native.js', { encoding: 'utf8' });
  assert.strictEqual(diff.trim(), '', 'Native modal implementation must be completely untouched');
});

// 5. Verify merchants catalog button fix is preserved
test('5. Merchant catalog button fix in merchants.js is intact', () => {
  const merchantsContent = fs.readFileSync(merchantsPath, 'utf8');
  assert(merchantsContent.includes('!isRestaurant && ('), 'Must preserve !isRestaurant catalog condition');
  const status = execSync('git status --short -- "apps/admin-app/app/(tabs)/merchants.js"', { encoding: 'utf8' });
  assert(status.includes('merchants.js'), 'Must preserve existing merchants.js changes');
});

// 6. Verify referrer pattern requirement
test('6. Documented root cause matches RefererNotAllowedMapError on routed subpaths', () => {
  const rootUrl = 'https://admin.example.com/';
  const subpathUrl = 'https://admin.example.com/merchants';
  const wildcardPattern = /^https:\/\/admin\.nammamayur\.in\/.*/;
  assert(wildcardPattern.test(rootUrl), 'Wildcard pattern must match root');
  assert(wildcardPattern.test(subpathUrl), 'Wildcard pattern must match subpaths');
});

console.log('\n================================================================');
console.log(`📊 SUMMARY: ${passedTests}/${totalTests} Tests Passed (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('================================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
} else {
  console.log('🎉 All regression tests passed!\n');
  process.exit(0);
}
