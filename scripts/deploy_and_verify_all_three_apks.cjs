/**
 * Fresh Install and Startup Verification Suite for Customer, Admin, and Rider APKs
 * Target Device: Vivo V2534 (Android 16, API 36, ADB ID: 10BG1F0YK4005QJ)
 */

const { execSync } = require('child_process');
const fs = require('fs');

const ADB = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
const DEVICE_ID = '10BG1F0YK4005QJ';

const APKS = [
  {
    name: 'CUSTOMER',
    pkg: 'com.i1hd.user',
    apkPath: 'c:\\NM\\I1HD-2026-main\\apps\\user-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk',
  },
  {
    name: 'ADMIN',
    pkg: 'com.i1hd.admin',
    apkPath: 'c:\\NM\\I1HD-2026-main\\apps\\admin-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk',
  },
  {
    name: 'RIDER',
    pkg: 'com.i1hd.rider',
    apkPath: 'c:\\NM\\I1HD-2026-main\\apps\\rider-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk',
  }
];

function adb(cmd) {
  return execSync(`& "${ADB}" -s ${DEVICE_ID} ${cmd}`, { shell: 'powershell.exe', encoding: 'utf8', timeout: 60000 });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function run() {
  console.log('================================================================');
  console.log('📱 VIVO V2534 PHYSICAL THREE-APK INSTALLATION & LAUNCH SUITE');
  console.log('================================================================\n');

  const model = adb('shell getprop ro.product.model').trim();
  const sdk = adb('shell getprop ro.build.version.sdk').trim();
  console.log(`Device: ${model} (API ${sdk})`);

  const results = [];

  for (const item of APKS) {
    console.log(`\n----------------------------------------------------------------`);
    console.log(`🚀 PROCESSING ${item.name} APP (${item.pkg})`);
    console.log(`----------------------------------------------------------------`);

    const stat = fs.statSync(item.apkPath);
    console.log(`APK Size: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
    console.log(`APK Path: ${item.apkPath}`);

    // Install APK
    console.log(`[INSTALL] Installing ${item.name} APK...`);
    const installOut = adb(`install -r "${item.apkPath}"`);
    console.log(`[INSTALL RESULT] ${installOut.trim()}`);
    const installOk = installOut.includes('Success');

    // Grant essential permissions
    try {
      adb(`shell pm grant ${item.pkg} android.permission.POST_NOTIFICATIONS`);
      if (item.name === 'RIDER' || item.name === 'CUSTOMER') {
        adb(`shell pm grant ${item.pkg} android.permission.ACCESS_FINE_LOCATION`);
        adb(`shell pm grant ${item.pkg} android.permission.ACCESS_COARSE_LOCATION`);
      }
    } catch (e) {}

    // Clear logcat and launch
    adb('logcat -c');
    console.log(`[LAUNCH] Starting activity ${item.pkg}/.MainActivity...`);
    const launchOut = adb(`shell am start -W -n ${item.pkg}/.MainActivity`);
    console.log(`[LAUNCH RESULT] ${launchOut.trim()}`);

    await sleep(4000);

    // Capture logcat snippet
    const logcat = adb('logcat -d -t 100');
    const hasFatal = logcat.includes('FATAL EXCEPTION') || logcat.includes('AndroidRuntime: FATAL');
    const hasCrash = logcat.includes('Process: ' + item.pkg + ', PID:') && logcat.includes('died');

    console.log(`[HEALTH] Crash detected: ${hasFatal || hasCrash ? 'YES' : 'NO'}`);

    results.push({
      name: item.name,
      pkg: item.pkg,
      sizeMb: (stat.size / 1024 / 1024).toFixed(2),
      installSuccess: installOk,
      launchSuccess: !hasFatal && !hasCrash,
    });
  }

  console.log('\n================================================================');
  console.log('📊 INSTALLATION AND LAUNCH SUMMARY');
  console.log('================================================================');
  console.table(results);
}

run().catch(err => {
  console.error('Execution error:', err);
  process.exit(1);
});
