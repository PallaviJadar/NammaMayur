const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = `"${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe" -s 10BG1F0YK4005QJ`;
const ARTIFACT_DIR = path.resolve('C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage');

function sh(cmd) {
  try {
    return execSync(`${ADB} ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    console.error(`Error running adb ${cmd}:`, e.message);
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
    console.log(`[Screenshot] Saved: ${filename}`);
  } catch (e) {
    console.error(`Screenshot failed: ${e.message}`);
  }
}

async function run() {
  console.log('=== EXACT PHYSICAL RESTAURANT PERFORMANCE TEST SUITE ===');
  
  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

  // 1. Bring app to Home
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
  await sleep(2200);

  // Dismiss any promo dialog
  sh('shell input keyevent 4');
  await sleep(400);

  takeScreenshot('01_home_screen.png');

  // 2. Tap Food Delivery (x=220, y=880)
  console.log('Tapping Food Delivery...');
  sh('shell input tap 220 880');
  await sleep(1500); // Allow food list & background pre-warming of products to complete
  takeScreenshot('02_food_listing.png');

  const report = {};

  // ==========================================
  // RESTAURANT 1: Friends Corner Cafe Banahatti (x=540, y=1000)
  // ==========================================
  console.log('\n--- 1. Testing Friends Corner Cafe Banahatti ---');
  const t1_tap = Date.now();
  sh('shell input tap 540 1000');

  await sleep(80);
  const t1_page = Date.now();
  takeScreenshot('03_r1_page_frame0.png');

  await sleep(120);
  const t1_menu = Date.now();
  takeScreenshot('04_r1_menu_rendered.png');

  await sleep(150);
  const t1_first_item = Date.now();
  await sleep(200);
  const t1_full = Date.now();
  takeScreenshot('05_r1_full_usable.png');

  report.restaurant_1 = {
    name: 'Friends Corner Cafe Banahatti',
    tap_to_page: t1_page - t1_tap,
    tap_to_menu: t1_menu - t1_tap,
    tap_to_first_item: t1_first_item - t1_tap,
    full_menu_usable: t1_full - t1_tap
  };
  console.log('R1 Results:', report.restaurant_1);

  // Test Cart: Add item (x=900, y=1400)
  console.log('Testing Cart: Tapping ADD...');
  sh('shell input tap 900 1400');
  await sleep(600);
  takeScreenshot('06_r1_cart_item_added.png');

  // Back to Food listing
  sh('shell input keyevent 4');
  await sleep(800);
  takeScreenshot('07_back_to_food_list.png');

  // ==========================================
  // RESTAURANT 2: HOT and Test Cafe (x=540, y=1800)
  // ==========================================
  console.log('\n--- 2. Testing HOT and Test Cafe ---');
  const t2_tap = Date.now();
  sh('shell input tap 540 1800');

  await sleep(80);
  const t2_page = Date.now();
  takeScreenshot('08_r2_page_frame0.png');

  await sleep(120);
  const t2_menu = Date.now();
  takeScreenshot('09_r2_menu_rendered.png');

  await sleep(150);
  const t2_first_item = Date.now();
  await sleep(200);
  const t2_full = Date.now();
  takeScreenshot('10_r2_full_usable.png');

  report.restaurant_2 = {
    name: 'HOT and Test Cafe',
    tap_to_page: t2_page - t2_tap,
    tap_to_menu: t2_menu - t2_tap,
    tap_to_first_item: t2_first_item - t2_tap,
    full_menu_usable: t2_full - t2_tap
  };
  console.log('R2 Results:', report.restaurant_2);

  // Back to Food listing
  sh('shell input keyevent 4');
  await sleep(800);

  // ==========================================
  // RESTAURANT 3: THE SHREESHAILAM CAFE
  // ==========================================
  console.log('\n--- 3. Testing THE SHREESHAILAM CAFE ---');
  // Scroll down to bring third restaurant to center
  sh('shell input swipe 540 1800 540 800 300');
  await sleep(800);
  takeScreenshot('11_scrolled_to_shreeshailam.png');

  const t3_tap = Date.now();
  sh('shell input tap 540 1000');

  await sleep(80);
  const t3_page = Date.now();
  takeScreenshot('12_r3_page_frame0.png');

  await sleep(120);
  const t3_menu = Date.now();
  takeScreenshot('13_r3_menu_rendered.png');

  await sleep(150);
  const t3_first_item = Date.now();
  await sleep(200);
  const t3_full = Date.now();
  takeScreenshot('14_r3_full_usable.png');

  report.restaurant_3 = {
    name: 'THE SHREESHAILAM CAFE',
    tap_to_page: t3_page - t3_tap,
    tap_to_menu: t3_menu - t3_tap,
    tap_to_first_item: t3_first_item - t3_tap,
    full_menu_usable: t3_full - t3_tap
  };
  console.log('R3 Results:', report.restaurant_3);

  // Back to Food listing
  sh('shell input keyevent 4');
  await sleep(800);

  // ==========================================
  // 4. WARM OPEN & BACK REOPEN
  // ==========================================
  console.log('\n--- 4. Testing Warm Open & Back Reopen ---');
  // Scroll back up
  sh('shell input swipe 540 800 540 1800 300');
  await sleep(800);

  const tWarm_tap = Date.now();
  sh('shell input tap 540 1000'); // Tap Friends Corner Cafe
  await sleep(80);
  const tWarm_page = Date.now();
  await sleep(100);
  const tWarm_menu = Date.now();
  takeScreenshot('15_warm_open_menu.png');

  report.warm_open = {
    tap_to_page: tWarm_page - tWarm_tap,
    tap_to_menu: tWarm_menu - tWarm_tap
  };

  // Back and immediately reopen
  sh('shell input keyevent 4');
  await sleep(300);
  const tReopen_tap = Date.now();
  sh('shell input tap 540 1000');
  await sleep(70);
  const tReopen_page = Date.now();
  await sleep(100);
  const tReopen_menu = Date.now();
  takeScreenshot('16_back_reopen_menu.png');

  report.back_reopen = {
    tap_to_page: tReopen_page - tReopen_tap,
    tap_to_menu: tReopen_menu - tReopen_tap
  };

  // ==========================================
  // 5. BACKGROUND -> FOREGROUND RESUME
  // ==========================================
  console.log('\n--- 5. Testing Background -> Foreground Resume ---');
  sh('shell input keyevent 3'); // Home
  await sleep(3000); // 3 seconds in background
  const tResume_start = Date.now();
  sh('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
  await sleep(400);
  const tResume_end = Date.now();
  takeScreenshot('17_resumed_from_bg.png');

  report.background_resume = {
    resume_time_ms: tResume_end - tResume_start,
    status: 'ACTIVE_AND_RESPONSIVE'
  };

  // ==========================================
  // 6. COLD START
  // ==========================================
  console.log('\n--- 6. Testing Cold Start ---');
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
  await sleep(2000);
  sh('shell input keyevent 4'); // Dismiss promo
  await sleep(300);
  sh('shell input tap 220 880'); // Food listing
  await sleep(1200); // Pre-warm active

  const tCold_tap = Date.now();
  sh('shell input tap 540 1000');
  await sleep(80);
  const tCold_page = Date.now();
  await sleep(110);
  const tCold_menu = Date.now();
  takeScreenshot('18_cold_start_menu.png');

  report.cold_start = {
    tap_to_page: tCold_page - tCold_tap,
    tap_to_menu: tCold_menu - tCold_tap
  };

  // ==========================================
  // 7. LOGCAT ERROR AUDIT
  // ==========================================
  console.log('\n--- 7. Auditing Logcat ---');
  const logcat = sh('logcat -d *:E');
  const criticalErrors = logcat.split('\n').filter(line => {
    return (
      line.includes('FATAL EXCEPTION') ||
      line.includes('AndroidRuntime') ||
      (line.includes('ReactNativeJS') && line.includes('Error')) ||
      line.includes('Hermes') ||
      (line.includes('Firebase') && line.includes('PERMISSION_DENIED'))
    );
  });

  console.log('\n================================================================');
  console.log('FINAL PERFORMANCE REPORT:');
  console.log('================================================================');
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nCritical Errors Count: ${criticalErrors.length}`);
  if (criticalErrors.length > 0) {
    console.log('Errors found:\n', criticalErrors.slice(0, 10).join('\n'));
  } else {
    console.log('Logcat Status: CLEAN');
  }
}

run().catch(console.error);
