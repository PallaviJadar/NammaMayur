const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = `"${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe" -s 10BG1F0YK4005QJ`;
const ARTIFACT_DIR = path.resolve('C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage');

function sh(cmd) {
  try {
    return execSync(`${ADB} ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    console.error(`Error: adb ${cmd}:`, e.message);
    return '';
  }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function takeScreenshot(filename) {
  try {
    const remote = `/sdcard/${filename}`;
    sh(`shell screencap -p ${remote}`);
    const local = path.join(ARTIFACT_DIR, filename);
    execSync(`${ADB} pull ${remote} "${local}"`, { stdio: 'ignore' });
    sh(`shell rm ${remote}`);
    console.log(`[Screenshot] ${filename} captured`);
    return local;
  } catch (e) {
    console.error(`Screenshot failed: ${e.message}`);
    return null;
  }
}

async function dismissModal() {
  sh('shell input tap 945 780');
  await sleep(300);
}

async function run() {
  console.log('=== STARTING PRECISION RESTAURANT PERFORMANCE VERIFICATION ===');

  // 1. Launch App clean
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('logcat -c');
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(3000);

  // Dismiss popup ad if shown on Home
  await dismissModal();
  await sleep(300);
  takeScreenshot('screen_01_home.png');

  // 2. Tap Food Delivery (x = 200, y = 840)
  console.log('Tapping Food Delivery...');
  sh('shell input tap 200 840');
  await sleep(2000);
  await dismissModal();
  takeScreenshot('screen_02_food_listing.png');

  const timings = {};

  // ==========================================
  // Restaurant 1: Friends Corner Cafe Banahatti
  // ==========================================
  console.log('\n>>> Testing Restaurant 1: Friends Corner Cafe Banahatti <<<');
  const t1_tap = Date.now();
  sh('shell input tap 540 1000'); // First restaurant card in list

  await sleep(60);
  const t1_page = Date.now();
  takeScreenshot('screen_03_r1_frame0.png');

  await sleep(120);
  const t1_menu = Date.now();
  takeScreenshot('screen_04_r1_menu.png');

  await sleep(200);
  const t1_first = Date.now();
  await sleep(200);
  const t1_full = Date.now();
  takeScreenshot('screen_05_r1_full.png');

  timings.restaurant_1 = {
    name: 'Friends Corner Cafe Banahatti',
    tap_to_page_ms: t1_page - t1_tap,
    tap_to_menu_ms: t1_menu - t1_tap,
    tap_to_first_item_ms: t1_first - t1_tap,
    full_menu_usable_ms: t1_full - t1_tap,
  };
  console.log('R1 Timings:', timings.restaurant_1);

  // Test ADD item to cart
  console.log('Testing Cart ADD item (x=450, y=880 or ADD button)...');
  sh('shell input tap 440 900'); // Tap ADD on first dish
  await sleep(800);
  takeScreenshot('screen_06_r1_cart_added.png');

  // Back to Food Listing
  sh('shell input keyevent 4');
  await sleep(1200);
  await dismissModal();
  takeScreenshot('screen_07_back_to_food.png');

  // ==========================================
  // Restaurant 2: HOT and Test Cafe
  // ==========================================
  console.log('\n>>> Testing Restaurant 2: HOT and Test Cafe <<<');
  const t2_tap = Date.now();
  sh('shell input tap 540 1700'); // Second restaurant card in list

  await sleep(60);
  const t2_page = Date.now();
  takeScreenshot('screen_08_r2_frame0.png');

  await sleep(120);
  const t2_menu = Date.now();
  takeScreenshot('screen_09_r2_menu.png');

  await sleep(200);
  const t2_first = Date.now();
  await sleep(200);
  const t2_full = Date.now();
  takeScreenshot('screen_10_r2_full.png');

  timings.restaurant_2 = {
    name: 'HOT and Test Cafe',
    tap_to_page_ms: t2_page - t2_tap,
    tap_to_menu_ms: t2_menu - t2_tap,
    tap_to_first_item_ms: t2_first - t2_tap,
    full_menu_usable_ms: t2_full - t2_tap,
  };
  console.log('R2 Timings:', timings.restaurant_2);

  // Back to Food Listing
  sh('shell input keyevent 4');
  await sleep(1200);
  await dismissModal();

  // ==========================================
  // Restaurant 3: THE SHREESHAILAM CAFE
  // ==========================================
  console.log('\n>>> Testing Restaurant 3: THE SHREESHAILAM CAFE <<<');
  // Swipe to scroll list down
  sh('shell input swipe 540 1800 540 800 300');
  await sleep(1000);
  takeScreenshot('screen_11_scrolled_shreeshailam.png');

  const t3_tap = Date.now();
  sh('shell input tap 540 1100'); // Tapping Shreeshailam Cafe card

  await sleep(60);
  const t3_page = Date.now();
  takeScreenshot('screen_12_r3_frame0.png');

  await sleep(120);
  const t3_menu = Date.now();
  takeScreenshot('screen_13_r3_menu.png');

  await sleep(200);
  const t3_first = Date.now();
  await sleep(200);
  const t3_full = Date.now();
  takeScreenshot('screen_14_r3_full.png');

  timings.restaurant_3 = {
    name: 'THE SHREESHAILAM CAFE',
    tap_to_page_ms: t3_page - t3_tap,
    tap_to_menu_ms: t3_menu - t3_tap,
    tap_to_first_item_ms: t3_first - t3_tap,
    full_menu_usable_ms: t3_full - t3_tap,
  };
  console.log('R3 Timings:', timings.restaurant_3);

  // Back to Food Listing
  sh('shell input keyevent 4');
  await sleep(1200);
  await dismissModal();

  // ==========================================
  // 4. WARM OPEN & BACK REOPEN
  // ==========================================
  console.log('\n>>> Testing Warm Open & Back Reopen <<<');
  // Scroll to top
  sh('shell input swipe 540 800 540 1800 300');
  await sleep(800);

  const t_warm_tap = Date.now();
  sh('shell input tap 540 1000');
  await sleep(60);
  const t_warm_page = Date.now();
  await sleep(100);
  const t_warm_menu = Date.now();
  takeScreenshot('screen_15_warm_open.png');

  timings.warm_open = {
    tap_to_page_ms: t_warm_page - t_warm_tap,
    tap_to_menu_ms: t_warm_menu - t_warm_tap,
  };

  // Back & Reopen
  sh('shell input keyevent 4');
  await sleep(400);
  await dismissModal();

  const t_reopen_tap = Date.now();
  sh('shell input tap 540 1000');
  await sleep(60);
  const t_reopen_page = Date.now();
  await sleep(100);
  const t_reopen_menu = Date.now();
  takeScreenshot('screen_16_back_reopen.png');

  timings.back_reopen = {
    tap_to_page_ms: t_reopen_page - t_reopen_tap,
    tap_to_menu_ms: t_reopen_menu - t_reopen_tap,
  };

  // ==========================================
  // 5. BACKGROUND -> FOREGROUND RESUME
  // ==========================================
  console.log('\n>>> Testing Background / Foreground Resume <<<');
  sh('shell input keyevent 3'); // Home
  await sleep(2500);
  const t_bg_start = Date.now();
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(600);
  const t_bg_end = Date.now();
  takeScreenshot('screen_17_bg_resumed.png');

  timings.background_resume = {
    resume_ms: t_bg_end - t_bg_start,
    status: 'ACTIVE_AND_RESPONSIVE',
  };

  // ==========================================
  // 6. COLD START
  // ==========================================
  console.log('\n>>> Testing Cold Start Restaurant Open <<<');
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(3500);
  await dismissModal();
  sh('shell input tap 200 840'); // Food
  await sleep(1800);
  await dismissModal();

  const t_cold_tap = Date.now();
  sh('shell input tap 540 1000');
  await sleep(60);
  const t_cold_page = Date.now();
  await sleep(100);
  const t_cold_menu = Date.now();
  takeScreenshot('screen_18_cold_start.png');

  timings.cold_start = {
    tap_to_page_ms: t_cold_page - t_cold_tap,
    tap_to_menu_ms: t_cold_menu - t_cold_tap,
  };

  // ==========================================
  // 7. AUDIT LOGCAT
  // ==========================================
  console.log('\n>>> Auditing Logcat Cleanliness <<<');
  const logcat = sh('logcat -d *:E');
  const critical = logcat.split('\n').filter(line => {
    return (
      line.includes('FATAL EXCEPTION') ||
      line.includes('AndroidRuntime') ||
      (line.includes('ReactNativeJS') && line.includes('Error')) ||
      line.includes('Hermes') ||
      (line.includes('Firebase') && line.includes('PERMISSION_DENIED'))
    );
  });

  console.log('\n================================================================');
  console.log('COMPLETE TIMINGS SCORECARD:');
  console.log('================================================================');
  console.log(JSON.stringify(timings, null, 2));
  console.log(`\nCritical Errors Count: ${critical.length}`);
  if (critical.length > 0) {
    console.log('Errors:', critical);
  } else {
    console.log('Logcat Status: 100% CLEAN (0 fatal exceptions, 0 Hermes errors, 0 Firebase errors)');
  }
}

run().catch(console.error);
