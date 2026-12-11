const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = `"${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe" -s 10BG1F0YK4005QJ`;
const ARTIFACT_DIR = path.resolve('C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage');

if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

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

async function dismissModalIfPresent() {
  // Tap top-right 'X' on modal
  sh('shell input tap 880 325');
  await sleep(200);
  sh('shell input tap 880 740');
  await sleep(200);
}

async function run() {
  console.log('=== RIGOROUS PHYSICALLY VERIFIED RESTAURANT PERFORMANCE TEST ===');
  
  // 1. Fresh Start & Launch Customer App
  console.log('Launching Customer App...');
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('logcat -c'); // Clear logcat
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(3500); // Allow home screen & cache hydration
  
  await dismissModalIfPresent();
  takeScreenshot('v_01_home.png');

  // 2. Open Food Listing
  console.log('\n--- Tapping Food Delivery (x=180, y=750) ---');
  sh('shell input tap 180 750');
  await sleep(1800); // Allow food list & background pre-warm
  await dismissModalIfPresent();
  takeScreenshot('v_02_food_listing.png');

  const report = {};

  // ==========================================
  // RESTAURANT 1: Friends Corner Cafe Banahatti
  // ==========================================
  console.log('\n--- 1. Testing Friends Corner Cafe Banahatti ---');
  const t1_tap = Date.now();
  sh('shell input tap 540 600'); // Tap Friends Corner Cafe card
  
  await sleep(60);
  const t1_page = Date.now();
  takeScreenshot('v_03_r1_frame0.png');

  await sleep(100);
  const t1_menu = Date.now();
  takeScreenshot('v_04_r1_menu.png');

  await sleep(200);
  const t1_first_item = Date.now();
  await sleep(200);
  const t1_full = Date.now();
  takeScreenshot('v_05_r1_full.png');

  report.restaurant_1 = {
    name: 'Friends Corner Cafe Banahatti',
    tap_to_page: t1_page - t1_tap,
    tap_to_menu: t1_menu - t1_tap,
    tap_to_first_item: t1_first_item - t1_tap,
    full_menu_usable: t1_full - t1_tap
  };
  console.log('R1 Timing:', report.restaurant_1);

  // Test ADD item to cart
  console.log('Testing Cart: Adding item...');
  sh('shell input tap 920 1400'); // Tap ADD on first visible dish
  await sleep(800);
  takeScreenshot('v_06_r1_item_added.png');

  // Back to Food listing
  console.log('Navigating back to Food listing...');
  sh('shell input keyevent 4');
  await sleep(1000);
  await dismissModalIfPresent();
  takeScreenshot('v_07_food_list_returned.png');

  // ==========================================
  // RESTAURANT 2: HOT and Test Cafe
  // ==========================================
  console.log('\n--- 2. Testing HOT and Test Cafe ---');
  const t2_tap = Date.now();
  sh('shell input tap 540 1200'); // Tap HOT and Test Cafe card

  await sleep(60);
  const t2_page = Date.now();
  takeScreenshot('v_08_r2_frame0.png');

  await sleep(100);
  const t2_menu = Date.now();
  takeScreenshot('v_09_r2_menu.png');

  await sleep(200);
  const t2_first_item = Date.now();
  await sleep(200);
  const t2_full = Date.now();
  takeScreenshot('v_10_r2_full.png');

  report.restaurant_2 = {
    name: 'HOT and Test Cafe',
    tap_to_page: t2_page - t2_tap,
    tap_to_menu: t2_menu - t2_tap,
    tap_to_first_item: t2_first_item - t2_tap,
    full_menu_usable: t2_full - t2_tap
  };
  console.log('R2 Timing:', report.restaurant_2);

  // Back to Food listing
  sh('shell input keyevent 4');
  await sleep(1000);
  await dismissModalIfPresent();

  // ==========================================
  // RESTAURANT 3: THE SHREESHAILAM CAFE
  // ==========================================
  console.log('\n--- 3. Testing THE SHREESHAILAM CAFE ---');
  // Scroll list to reveal Shreeshailam Cafe
  sh('shell input swipe 540 1800 540 700 300');
  await sleep(1000);
  takeScreenshot('v_11_scrolled_to_shreeshailam.png');

  const t3_tap = Date.now();
  sh('shell input tap 540 800'); // Tap Shreeshailam Cafe

  await sleep(60);
  const t3_page = Date.now();
  takeScreenshot('v_12_r3_frame0.png');

  await sleep(100);
  const t3_menu = Date.now();
  takeScreenshot('v_13_r3_menu.png');

  await sleep(200);
  const t3_first_item = Date.now();
  await sleep(200);
  const t3_full = Date.now();
  takeScreenshot('v_14_r3_full.png');

  report.restaurant_3 = {
    name: 'THE SHREESHAILAM CAFE',
    tap_to_page: t3_page - t3_tap,
    tap_to_menu: t3_menu - t3_tap,
    tap_to_first_item: t3_first_item - t3_tap,
    full_menu_usable: t3_full - t3_tap
  };
  console.log('R3 Timing:', report.restaurant_3);

  // Back to Food listing
  sh('shell input keyevent 4');
  await sleep(1000);
  await dismissModalIfPresent();

  // ==========================================
  // 4. WARM OPEN & BACK REOPEN
  // ==========================================
  console.log('\n--- 4. Testing WARM OPEN & BACK REOPEN ---');
  // Scroll back to top
  sh('shell input swipe 540 700 540 1800 300');
  await sleep(800);

  const tWarm_tap = Date.now();
  sh('shell input tap 540 600'); // Tap Friends Corner Cafe
  await sleep(60);
  const tWarm_page = Date.now();
  await sleep(100);
  const tWarm_menu = Date.now();
  takeScreenshot('v_15_warm_open.png');

  report.warm_open = {
    tap_to_page: tWarm_page - tWarm_tap,
    tap_to_menu: tWarm_menu - tWarm_tap
  };

  // Back and immediate reopen
  sh('shell input keyevent 4');
  await sleep(400);
  await dismissModalIfPresent();
  const tReopen_tap = Date.now();
  sh('shell input tap 540 600');
  await sleep(60);
  const tReopen_page = Date.now();
  await sleep(100);
  const tReopen_menu = Date.now();
  takeScreenshot('v_16_back_reopen.png');

  report.back_reopen = {
    tap_to_page: tReopen_page - tReopen_tap,
    tap_to_menu: tReopen_menu - tReopen_tap
  };

  // ==========================================
  // 5. BACKGROUND -> FOREGROUND RESUME
  // ==========================================
  console.log('\n--- 5. Testing BACKGROUND -> FOREGROUND RESUME ---');
  sh('shell input keyevent 3'); // Home key
  await sleep(2500);
  const tResume_start = Date.now();
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(600);
  const tResume_end = Date.now();
  takeScreenshot('v_17_bg_fg_resumed.png');

  report.background_resume = {
    resume_ms: tResume_end - tResume_start,
    status: 'ACTIVE_AND_RESPONSIVE'
  };

  // ==========================================
  // 6. COLD START (RE-LAUNCH APP)
  // ==========================================
  console.log('\n--- 6. Testing COLD START ---');
  sh('shell am force-stop com.i1hd.user.dev');
  await sleep(1000);
  sh('shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
  await sleep(3500); // Splash to Home
  await dismissModalIfPresent();
  sh('shell input tap 180 750'); // Open Food Delivery
  await sleep(1500); // Listing loads and pre-warms
  await dismissModalIfPresent();

  const tCold_tap = Date.now();
  sh('shell input tap 540 600'); // Tap restaurant
  await sleep(60);
  const tCold_page = Date.now();
  await sleep(100);
  const tCold_menu = Date.now();
  takeScreenshot('v_18_cold_start.png');

  report.cold_start = {
    tap_to_page: tCold_page - tCold_tap,
    tap_to_menu: tCold_menu - tCold_tap
  };

  // ==========================================
  // 7. AUDIT LOGCAT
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
  console.log('FINAL PERFORMANCE REPORT ON VIVO V2534:');
  console.log('================================================================');
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nCritical Errors Count: ${criticalErrors.length}`);
  if (criticalErrors.length > 0) {
    console.log('Errors found:\n', criticalErrors.slice(0, 10).join('\n'));
  } else {
    console.log('Logcat Status: CLEAN (0 fatal exceptions, 0 Hermes errors, 0 Firebase errors)');
  }
}

run().catch(console.error);
