/**
 * test_http_route_bundles.cjs
 * Validates that all three Expo dev servers (:8081, :8082, :8083) serve live bundles cleanly.
 */

const http = require('http');
const assert = require('assert');

const testEndpoints = [
  { name: 'User App Root', url: 'http://localhost:8081/' },
  { name: 'User App Support Route (/support)', url: 'http://localhost:8081/support' },
  { name: 'User App Privacy Policy (/privacy-policy)', url: 'http://localhost:8081/privacy-policy' },
  { name: 'User App Terms (/terms)', url: 'http://localhost:8081/terms' },
  { name: 'User App FAQ (/page/faq)', url: 'http://localhost:8081/page/faq' },
  { name: 'User App Refund Policy (/page/refund)', url: 'http://localhost:8081/page/refund' },
  { name: 'User App Delivery Policy (/page/delivery-policy)', url: 'http://localhost:8081/page/delivery-policy' },
  { name: 'User App About (/page/about)', url: 'http://localhost:8081/page/about' },
  { name: 'User App Restaurants', url: 'http://localhost:8081/restaurants' },
  { name: 'User App Cart', url: 'http://localhost:8081/cart' },
  { name: 'User App Taxi Booking', url: 'http://localhost:8081/taxi-booking' },
  { name: 'Admin App Root', url: 'http://localhost:8082/' },
  { name: 'Admin App Support Route (/support)', url: 'http://localhost:8082/support' },
  { name: 'Admin App Privacy Policy (/privacy-policy)', url: 'http://localhost:8082/privacy-policy' },
  { name: 'Admin App Terms (/terms)', url: 'http://localhost:8082/terms' },
  { name: 'Admin App Reports', url: 'http://localhost:8082/reports' },
  { name: 'Admin App Orders', url: 'http://localhost:8082/orders' },
  { name: 'Rider App Root', url: 'http://localhost:8083/' },
  { name: 'Rider App Support Route (/support)', url: 'http://localhost:8083/support' },
  { name: 'Rider App Privacy Policy (/privacy-policy)', url: 'http://localhost:8083/privacy-policy' },
  { name: 'Rider App Terms (/terms)', url: 'http://localhost:8083/terms' },
  { name: 'Rider App History', url: 'http://localhost:8083/history' },
];

function fetchUrl(endpoint) {
  return new Promise((resolve, reject) => {
    http.get(endpoint.url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ ...endpoint, status: res.statusCode, length: data.length, content: data });
      });
    }).on('error', (err) => {
      reject({ ...endpoint, error: err.message });
    });
  });
}

async function runBundleChecks() {
  console.log('\n======================================================================');
  console.log('  NAMMAMAYUR: HTTP DEV SERVER BUNDLE & ROUTE INTEGRITY CHECK');
  console.log('======================================================================\n');

  let passed = 0;
  for (const ep of testEndpoints) {
    try {
      const res = await fetchUrl(ep);
      if (res.status === 200) {
        console.log(`  ✅ [PASS] ${res.name} -> HTTP 200 OK (${res.length} bytes)`);
        passed++;
      } else {
        console.error(`  ❌ [FAIL] ${res.name} -> HTTP ${res.status}`);
      }
    } catch (e) {
      console.error(`  ❌ [FAIL] ${ep.name} -> Error: ${e.error}`);
    }
  }

  console.log('\n======================================================================');
  console.log(`  HTTP BUNDLE CHECK: ${passed}/${testEndpoints.length} Passed (${Math.round(passed / testEndpoints.length * 100)}%)`);
  console.log('======================================================================\n');

  if (passed === testEndpoints.length) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runBundleChecks();
