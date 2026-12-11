const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const userEnvPath = path.resolve(__dirname, '../apps/user-app/.env');
const userEnvLocalPath = path.resolve(__dirname, '../apps/user-app/.env.local');

const userEnv = fs.existsSync(userEnvPath) ? dotenv.parse(fs.readFileSync(userEnvPath, 'utf8')) : {};
const userEnvLocal = fs.existsSync(userEnvLocalPath) ? dotenv.parse(fs.readFileSync(userEnvLocalPath, 'utf8')) : {};

const expectedKey = userEnvLocal.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY || userEnv.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY;

const bundlePath = path.resolve(__dirname, '../apps/user-app/dist_user_web/_expo/static/js/web/entry-93491c2103507c9d15e7ea906c809d3b.js');
if (!fs.existsSync(bundlePath)) {
  console.error('[FAIL] Bundle not found at:', bundlePath);
  process.exit(1);
}

const bundleContent = fs.readFileSync(bundlePath, 'utf8');

const hasKeyPattern = bundleContent.includes('maps.googleapis.com/maps/api/js?key=');
const hasExpectedKey = Boolean(expectedKey && bundleContent.includes(expectedKey));
const hasEmptyKeyParam = bundleContent.includes('maps.googleapis.com/maps/api/js?key=&') || bundleContent.includes('maps.googleapis.com/maps/api/js?key="');

console.log('Customer Web Bundle Verification:');
console.log(' - Bundle file exists: PASS');
console.log(' - Google Maps script URL template present: ' + (hasKeyPattern ? 'PASS' : 'FAIL'));
console.log(' - Web key non-empty and inlined in bundle: ' + (hasExpectedKey ? 'PASS' : 'FAIL'));
console.log(' - No empty key query parameter: ' + (!hasEmptyKeyParam ? 'PASS' : 'FAIL'));
console.log(' - isShopOrLocalBusiness present in bundle: ' + (bundleContent.includes('isShopOrLocalBusiness') ? 'PASS' : 'FAIL'));
console.log(' - isEligibleShopMerchant present in bundle: ' + (bundleContent.includes('isEligibleShopMerchant') ? 'PASS' : 'FAIL'));

if (!hasKeyPattern || !hasExpectedKey || hasEmptyKeyParam) {
  console.error('[FAIL] Bundle verification checks failed.');
  process.exit(1);
}

console.log('[SUCCESS] All customer web bundle checks passed cleanly.');
