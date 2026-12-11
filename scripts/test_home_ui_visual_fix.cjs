const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = 'C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage';
const DEVICE_ID = '10BG1F0YK4005QJ';
const PACKAGE = 'com.i1hd.user.dev';

const ADB_BIN = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';

function adb(cmd) {
  try {
    return execSync(`"${ADB_BIN}" -s ${DEVICE_ID} ${cmd}`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] });
  } catch (e) {
    return '';
  }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function capture(filename) {
  adb('shell screencap -p /sdcard/' + filename);
  const localPath = path.join(ARTIFACT_DIR, filename);
  adb(`pull /sdcard/${filename} "${localPath}"`);
  console.log(`[CAPTURED] ${filename}`);
}

async function run() {
  console.log('=== 1. Launching Customer App to Foreground ===');
  adb(`shell am force-stop ${PACKAGE}`);
  await sleep(1000);
  adb(`shell monkey -p ${PACKAGE} -c android.intent.category.LAUNCHER 1`);
  await sleep(3500);

  // Dismiss any update/location/ad modal if present
  adb('shell input tap 960 400');
  await sleep(1000);
  // Also tap Home tab just in case
  adb('shell input tap 108 2260');
  await sleep(1200);

  console.log('=== 2. Capturing Home in Light Mode ===');
  capture('01_home_light_mode_glass_cards.png');

  console.log('=== 3. Navigating to Account Tab ===');
  adb('shell input tap 900 2260');
  await sleep(1500);
  capture('02_account_light_mode_toggle.png');

  console.log('=== 4. Toggling Dark Mode ===');
  // Dark Mode card is at y=850-930, toggle switch is at x=950, y=890
  adb('shell input tap 950 890');
  await sleep(1500);
  capture('03_account_dark_mode_toggle.png');

  console.log('=== 5. Navigating back to Home Tab in Dark Mode ===');
  adb('shell input tap 108 2260');
  await sleep(1500);
  capture('04_home_dark_mode_glass_cards.png');

  console.log('=== 6. Opening Food Delivery Service Card in Dark Mode ===');
  adb('shell input tap 180 820');
  await sleep(2000);
  capture('05_food_delivery_opened.png');

  console.log('=== 7. Returning to Home ===');
  adb('shell input tap 80 140');
  await sleep(1500);
  capture('06_home_after_back.png');

  console.log('=== 8. Toggling back to Light Mode ===');
  adb('shell input tap 900 2260');
  await sleep(1500);
  adb('shell input tap 950 890');
  await sleep(1200);
  adb('shell input tap 108 2260');
  await sleep(1200);
  capture('07_home_final_light_mode.png');

  console.log('=== 9. Checking Logcat ===');
  const logs = adb(`logcat -d -t 500 *:E`);
  const hasCrash = logs.includes('FATAL EXCEPTION') || logs.includes('ReactNativeJS: Error');
  console.log('Logcat check:', hasCrash ? 'ERRORS FOUND' : 'CLEAN');

  console.log('=== PHYSICAL TEST FLOW COMPLETED ===');
}

run().catch(console.error);
