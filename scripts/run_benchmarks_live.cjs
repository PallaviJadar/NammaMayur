const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const DEVICE = '10BG1F0YK4005QJ';
const ARTIFACT_DIR = 'C:/Users/User/.gemini/antigravity-ide/brain/2f649245-fa9c-4868-bad6-bd81efddd96f/.tempmediaStorage';

function adb(cmd) {
  try {
    return execSync(`"${ADB}" -s ${DEVICE} ${cmd}`, { encoding: 'utf8', timeout: 30000 });
  } catch (err) {
    return err.stdout || err.message || '';
  }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function capture(filename) {
  adb(`shell screencap -p /sdcard/${filename}`);
  adb(`pull /sdcard/${filename} "${path.join(ARTIFACT_DIR, filename)}"`);
}

function getPerfLogs() {
  const raw = adb('logcat -d *:I');
  return raw.split('\n').filter(l => l.includes('PERF_TIMING'));
}

function parseTimings(logs) {
  const timings = {};
  for (const line of logs) {
    if (line.includes('T0_TAP_START')) {
      const match = line.match(/t0=(\d+)/);
      if (match) timings.t0 = parseInt(match[1], 10);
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
      const hitMatch = line.match(/cachedMerchant=(\w+)/);
      if (hitMatch) timings.cacheHit = hitMatch[1] === 'true';
      const prodsMatch = line.match(/cachedProds=(\d+)/);
      if (prodsMatch) timings.cachedProds = parseInt(prodsMatch[1], 10);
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

async function testRestaurant(name, tapX, tapY, screenshotName) {
  console.log(`\n======================================================`);
  console.log(`TESTING: ${name} (tap ${tapX}, ${tapY})`);
  console.log(`======================================================`);

  adb('logcat -c');
  const t_script_start = Date.now();
  adb(`shell input tap ${tapX} ${tapY}`);
  const t_script_end = Date.now();

  await sleep(2000);
  capture(screenshotName);

  const logs = getPerfLogs();
  console.log('--- PERF_TIMING Raw Logs ---');
  console.log(logs.join('\n'));

  const t = parseTimings(logs);
  console.log('--- Parsed Timings & Deltas ---');
  if (t.t0 && t.t1) console.log(`T1-T0 (onPress -> router.push):     ${t.t1 - t.t0} ms`);
  if (t.t1 && t.t2) console.log(`T2-T1 (router.push -> Mount):        ${t.t2 - t.t1} ms`);
  if (t.t2 && t.t3) console.log(`T3-T2 (Mount -> First React Commit): ${t.t3 - t.t2} ms`);
  if (t.t2 && t.t4) console.log(`T4-T2 (Mount -> Cache Avail):        ${t.t4 - t.t2} ms`);
  if (t.t4 && t.t5) console.log(`T5-T4 (Cache -> Query Start):        ${t.t5 - t.t4} ms`);
  if (t.t5 && t.t6) console.log(`T6-T5 (Query -> Snapshot Recv):      ${t.t6 - t.t5} ms`);
  if (t.t6 && t.t7) console.log(`T7-T6 (Snapshot -> State Pop):       ${t.t7 - t.t6} ms`);
  if (t.t0 && t.t8) console.log(`ACTUAL TAP -> FIRST USABLE ITEM (T8-T0): ${t.t8 - t.t0} ms [${t.firstItem || 'Item'}]`);
  if (t.t8 && t.t9) console.log(`T9-T8 (First Item -> Interactive):   ${t.t9 - t.t8} ms`);
  if (t.t0 && t.t9) console.log(`TOTAL PHYSICAL TAP -> USABLE (T9-T0):    ${t.t9 - t.t0} ms`);

  // Go back to food listing
  adb('shell input keyevent 4');
  await sleep(1500);

  return { name, timings: t, logs };
}

async function run() {
  if (!fs.existsSync(ARTIFACT_DIR)) fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  console.log('1. Starting User App fresh...');
  adb('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
  await sleep(4000);
  capture('live_fresh_home.png');

  console.log('2. Navigating to Food Listing...');
  // Tap Food category icon on Home (approx x=220, y=900 or category row)
  adb('shell input tap 220 900');
  await sleep(2500);
  capture('live_food_listing_ready.png');

  const results = [];

  // Test 1: Friends Corner Cafe Banahatti (Cold)
  results.push(await testRestaurant('Friends Corner Cafe Banahatti (Cold)', 540, 1000, 'r1_cold_live.png'));

  // Test 2: HOT and Test Cafe (Cold)
  results.push(await testRestaurant('HOT and Test Cafe (Cold)', 540, 1800, 'r2_cold_live.png'));

  // Test 3: THE SHREESHAILAM CAFE (Cold)
  console.log('\nScrolling down to reveal THE SHREESHAILAM CAFE...');
  adb('shell input swipe 540 1800 540 800 300');
  await sleep(1000);
  capture('r3_scrolled_view.png');
  results.push(await testRestaurant('THE SHREESHAILAM CAFE (Cold)', 540, 1900, 'r3_cold_live.png'));

  // Test 4: Friends Corner Cafe Banahatti (Warm)
  console.log('\nScrolling up to Friends Corner Cafe...');
  adb('shell input swipe 540 800 540 1800 300');
  await sleep(1000);
  results.push(await testRestaurant('Friends Corner Cafe Banahatti (Warm)', 540, 1000, 'r1_warm_live.png'));

  // Test 5: Back -> Reopen
  results.push(await testRestaurant('Friends Corner Cafe Banahatti (Back -> Reopen)', 540, 1000, 'r1_reopen_live.png'));

  console.log('\n======================================================');
  console.log('FINAL BENCHMARK SUMMARY TABLE:');
  console.log('======================================================');
  console.table(results.map(r => ({
    Restaurant: r.name,
    'Tap -> Mount (T2-T0)': r.timings.t2 && r.timings.t0 ? `${r.timings.t2 - r.timings.t0} ms` : 'N/A',
    'Tap -> First Item (T8-T0)': r.timings.t8 && r.timings.t0 ? `${r.timings.t8 - r.timings.t0} ms` : 'N/A',
    'Total Usable (T9-T0)': r.timings.t9 && r.timings.t0 ? `${r.timings.t9 - r.timings.t0} ms` : 'N/A',
    'Cache Hit': r.timings.cacheHit ? 'YES' : 'NO',
    'Cached Prods': r.timings.cachedProds || 0,
  })));
}

run().catch(console.error);
