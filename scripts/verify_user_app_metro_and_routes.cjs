/**
 * Comprehensive User App Metro & Navigation Verification
 */

const http = require('http');
const assert = require('assert');

async function testMetroBundle() {
  console.log('▶ TEST 1: Requesting Metro bundle from port 8081...');
  const url = 'http://localhost:8081/node_modules/expo-router/entry.bundle?platform=web&dev=true&hot=false&lazy=true&transform.engine=hermes&transform.routerRoot=app&unstable_transformProfile=hermes-stable';

  const res = await new Promise((resolve, reject) => {
    http.get(url, resolve).on('error', reject);
  });

  console.log('  STATUS:', res.statusCode);
  console.log('  CONTENT-TYPE:', res.headers['content-type']);

  assert.strictEqual(res.statusCode, 200, `Expected status 200, got ${res.statusCode}`);
  assert(res.headers['content-type'].includes('javascript'), `Expected javascript content-type, got ${res.headers['content-type']}`);

  let data = '';
  res.on('data', chunk => data += chunk);
  await new Promise(resolve => res.on('end', resolve));

  console.log('  BUNDLE LENGTH (bytes):', data.length);
  assert(data.length > 100000, 'Bundle must be non-empty');
  assert(!data.includes('"type":"TransformError"'), 'Bundle must not contain TransformError');
  console.log('  ✅ PASS: Metro bundle returned HTTP 200 with valid JavaScript (no MIME type error)');
}

async function run() {
  console.log('======================================================================');
  console.log('  ⚡ METRO BUNDLE & USER APP RUNTIME VERIFICATION');
  console.log('======================================================================\n');

  try {
    await testMetroBundle();
    console.log('\n======================================================================');
    console.log('  ALL BUNDLE CHECKS PASSED (100%)');
    console.log('======================================================================\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ VERIFICATION FAILED:', err.message);
    process.exit(1);
  }
}

run();
