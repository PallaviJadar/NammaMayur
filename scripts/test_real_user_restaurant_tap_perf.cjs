const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const DEVICE_ID = '10BG1F0YK4005QJ';
const PACKAGE_NAME = 'com.i1hd.user.dev';
const MAIN_ACTIVITY = 'com.i1hd.user.dev/com.i1hd.user.MainActivity';
const ADB_PATH = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe') : 'adb';

function adb(cmd) {
  try {
    return execSync(`"${ADB_PATH}" -s ${DEVICE_ID} ${cmd}`, { encoding: 'utf8', timeout: 30000 });
  } catch (err) {
    return err.stdout || err.message || '';
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function captureScreenshot(filename) {
  const artifactDir = 'C:/Users/User/.gemini/antigravity-ide/brain/2f649245-fa9c-4868-bad6-bd81efddd96f/.tempmediaStorage';
  if (!fs.existsSync(artifactDir)) {
    fs.mkdirSync(artifactDir, { recursive: true });
  }
  const target = path.join(artifactDir, filename);
  adb(`shell screencap -p /sdcard/${filename}`);
  adb(`pull /sdcard/${filename} "${target}"`);
  console.log(`[Screenshot Captured] ${target}`);
  return target;
}

function getPerfLogs() {
  const raw = adb('logcat -d -t 2000 *:I');
  const lines = raw.split('\n');
  const perfLines = lines.filter(l => l.includes('[PERF_TIMING]'));
  return perfLines;
}

function parseTimings(perfLines) {
  const timings = {};
  for (const line of perfLines) {
    if (line.includes('T0_TAP_START')) {
      const match = line.match(/t0=(\d+)/);
      if (match) timings.t0 = parseInt(match[1], 10);
      const idMatch = line.match(/id=([^\s]+)/);
      if (idMatch) timings.id = idMatch[1];
      const nameMatch = line.match(/name=([^\s]+)/);
      if (nameMatch) timings.name = nameMatch[1];
    }
    if (line.includes('T1_ROUTER_PUSH')) {
      const match = line.match(/t1=(\d+)/);
      if (match) timings.t1 = parseInt(match[1], 10);
    }
    if (line.includes('T2_COMPONENT_MOUNT')) {
      const match = line.match(/t2=(\d+)/);
      if (match) timings.t2 = parseInt(match[1], 10);
    }
    if (line.includes('T3_FIRST_COMMIT')) {
      const match = line.match(/t3=(\d+)/);
      if (match) timings.t3 = parseInt(match[1], 10);
    }
    if (line.includes('T4_REST_DATA_AVAIL')) {
      const match = line.match(/t4=(\d+)/);
      if (match) timings.t4 = parseInt(match[1], 10);
      const cachedMerchantMatch = line.match(/cachedMerchant=(true|false)/);
      if (cachedMerchantMatch) timings.cachedMerchant = cachedMerchantMatch[1] === 'true';
      const cachedProdsMatch = line.match(/cachedProds=(\d+)/);
      if (cachedProdsMatch) timings.cachedProds = parseInt(cachedProdsMatch[1], 10);
    }
    if (line.includes('T5_MENU_QUERY_START')) {
      const match = line.match(/t5=(\d+)/);
      if (match) timings.t5 = parseInt(match[1], 10);
    }
    if (line.includes('T6_SNAPSHOT_RECEIVED')) {
      const match = line.match(/t6=(\d+)/);
      if (match) timings.t6 = parseInt(match[1], 10);
    }
    if (line.includes('T7_MENU_STATE_POPULATED')) {
      const match = line.match(/t7=(\d+)/);
      if (match) timings.t7 = parseInt(match[1], 10);
    }
    if (line.includes('T8_FIRST_ITEM_RENDER')) {
      const match = line.match(/t8=(\d+)/);
      if (match) timings.t8 = parseInt(match[1], 10);
      const itemMatch = line.match(/firstItem="([^"]+)"/);
      if (itemMatch) timings.firstItem = itemMatch[1];
    }
    if (line.includes('T9_SCREEN_INTERACTIVE')) {
      const match = line.match(/t9=(\d+)/);
      if (match) timings.t9 = parseInt(match[1], 10);
    }
  }
  return timings;
}

async function runTest() {
  console.log('=== REAL USER TAP-TO-MENU PERFORMANCE INVESTIGATION ===');

  // 1. Launch App cleanly
  console.log('\n[1/6] Launching User App via explicit am start...');
  adb(`shell am force-stop ${PACKAGE_NAME}`);
  await sleep(600);
  adb(`shell am start -n ${MAIN_ACTIVITY}`);
  await sleep(4000);

  // Dismiss popup ad if present
  adb('shell input tap 880 780');
  await sleep(500);
  adb('shell input keyevent 4');
  await sleep(800);
  captureScreenshot('perf_01_home_screen.png');

  // 2. Navigate to Food / Restaurants Listing
  console.log('\n[2/6] Navigating to Food Listing (tap 200, 880)...');
  adb('shell input tap 200 880');
  await sleep(3000);
  captureScreenshot('perf_02_food_listing.png');

  // 3. Test Restaurant 1: Friends Corner Cafe Banahatti (Cold Tap)
  console.log('\n[3/6] TEST 1: Cold Tap -> Friends Corner Cafe Banahatti (tap 540 850)...');
  adb('logcat -c');
  adb('shell input tap 540 850');
  await sleep(2000);
  captureScreenshot('perf_03_r1_friends_corner.png');
  const r1Logs = getPerfLogs();
  const r1Timings = parseTimings(r1Logs);
  console.log('R1 Logcat Perf Lines:\n', r1Logs.join('\n'));

  // Go back to listing
  console.log('\nReturning to Food Listing...');
  adb('shell input keyevent 4');
  await sleep(1500);

  // 4. Test Restaurant 2: HOT and Test Cafe
  console.log('\n[4/6] TEST 2: Cold Tap -> HOT and Test Cafe (tap 540 1600)...');
  adb('logcat -c');
  adb('shell input tap 540 1600');
  await sleep(2000);
  captureScreenshot('perf_04_r2_hot_and_test.png');
  const r2Logs = getPerfLogs();
  const r2Timings = parseTimings(r2Logs);
  console.log('R2 Logcat Perf Lines:\n', r2Logs.join('\n'));

  // Go back to listing
  console.log('\nReturning to Food Listing...');
  adb('shell input keyevent 4');
  await sleep(1500);

  // 5. Test Restaurant 3: THE SHREESHAILAM CAFE (Scroll & Tap)
  console.log('\n[5/6] TEST 3: Scroll & Tap -> THE SHREESHAILAM CAFE...');
  adb('shell input swipe 540 1800 540 800 300');
  await sleep(1000);
  adb('logcat -c');
  adb('shell input tap 540 1900');
  await sleep(2000);
  captureScreenshot('perf_05_r3_shreeshailam.png');
  const r3Logs = getPerfLogs();
  const r3Timings = parseTimings(r3Logs);
  console.log('R3 Logcat Perf Lines:\n', r3Logs.join('\n'));

  // Go back to listing
  console.log('\nReturning to Food Listing...');
  adb('shell input keyevent 4');
  await sleep(1500);

  // 6. Test Restaurant 1: Warm Re-Open
  console.log('\n[6/6] TEST 4: Warm Re-Open -> Friends Corner Cafe Banahatti...');
  adb('shell input swipe 540 800 540 1800 300');
  await sleep(1000);
  adb('logcat -c');
  adb('shell input tap 540 850');
  await sleep(2000);
  captureScreenshot('perf_06_r1_warm.png');
  const r1WarmLogs = getPerfLogs();
  const r1WarmTimings = parseTimings(r1WarmLogs);
  console.log('R1 Warm Logcat Perf Lines:\n', r1WarmLogs.join('\n'));

  // Summary Report
  console.log('\n======================================================');
  console.log('           REAL USER TIMINGS SCORECARD                ');
  console.log('======================================================');
  
  function printBreakdown(name, t) {
    console.log(`\n--- ${name} ---`);
    console.log(`Merchant ID: ${t.id || 'N/A'}`);
    console.log(`Cached Merchant: ${t.cachedMerchant ? 'YES' : 'NO'}`);
    console.log(`Cached Products: ${t.cachedProds !== undefined ? t.cachedProds : 'N/A'}`);
    console.log(`First Item Rendered: ${t.firstItem || 'N/A'}`);
    if (t.t0 && t.t1) console.log(`  T0 -> T1 (onPress -> router.push):     ${t.t1 - t.t0} ms`);
    if (t.t1 && t.t2) console.log(`  T1 -> T2 (router.push -> Screen Mount):${t.t2 - t.t1} ms`);
    if (t.t2 && t.t3) console.log(`  T2 -> T3 (Mount -> First Commit):      ${t.t3 - t.t2} ms`);
    if (t.t3 && t.t4) console.log(`  T3 -> T4 (Commit -> Data Avail):       ${t.t4 - t.t3} ms`);
    if (t.t4 && t.t5) console.log(`  T4 -> T5 (Data -> Query Start):        ${t.t5 - t.t4} ms`);
    if (t.t5 && t.t6) console.log(`  T5 -> T6 (Query -> Snapshot):          ${t.t6 - t.t5} ms`);
    if (t.t6 && t.t7) console.log(`  T6 -> T7 (Snapshot -> State Populate): ${t.t7 - t.t6} ms`);
    if (t.t7 && t.t8) console.log(`  T7 -> T8 (Populate -> First Item):     ${t.t8 - t.t7} ms`);
    if (t.t8 && t.t9) console.log(`  T8 -> T9 (First Item -> Interactive):  ${t.t9 - t.t8} ms`);
    if (t.t0 && t.t8) console.log(`  >> ACTUAL TAP -> FIRST USABLE ITEM:    ${t.t8 - t.t0} ms <<`);
    if (t.t0 && t.t9) console.log(`  >> TOTAL TAP -> SCREEN INTERACTIVE:    ${t.t9 - t.t0} ms <<`);
  }

  printBreakdown('Friends Corner Cafe (Cold Tap)', r1Timings);
  printBreakdown('HOT and Test Cafe (Cold Tap)', r2Timings);
  printBreakdown('THE SHREESHAILAM CAFE (Cold Tap)', r3Timings);
  printBreakdown('Friends Corner Cafe (Warm Tap)', r1WarmTimings);
}

runTest().catch(console.error);
