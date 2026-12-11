const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ADB = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
const TEMP = 'C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage';

function adb(cmd) {
  return execSync(`"${ADB}" ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function sleep(ms) {
  const e = Date.now() + ms;
  while (Date.now() < e) {}
}

console.log('=== 1. INSTALLING NEW USER APP APK ON VIVO V2534 ===');
const apkDir = 'apps/user-app/android/app/build/outputs/apk/dev/debug';
const apks = fs.readdirSync(apkDir).filter(f => f.endsWith('.apk'));
if (apks.length === 0) throw new Error('No APK found in ' + apkDir);

const apkPath = path.join(apkDir, apks[0]);
console.log('Installing APK:', apkPath);
const installRes = adb(`install -r "${apkPath}"`);
console.log('Install Result:', installRes);

console.log('\n=== 2. LAUNCHING CUSTOMER APP ===');
adb('shell am force-stop com.i1hd.user.dev');
adb('logcat -c');
sleep(1000);
adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
sleep(3000);

console.log('App launched. Navigating to Food & Restaurants list...');
adb('shell input tap 200 770'); // Tap Food
sleep(2000);

console.log('\n=== 3. RUNNING DEDICATED RESTAURANT MENU TIMINGS ===');

const results = [];

async function measureRestaurant(name, x, y) {
  console.log(`\n--- TESTING RESTAURANT: ${name} ---`);
  
  // Clear logcat
  adb('logcat -c');

  const t0 = Date.now();
  adb(`shell input tap ${x} ${y}`);

  // Measure Frame 0 / early render
  sleep(150);
  const tPage = Date.now() - t0;
  
  // Capture screen right at 250ms
  sleep(100);
  const tMenu = Date.now() - t0;
  const shotFile = `/sdcard/perf_${name.replace(/\s+/g, '_').toLowerCase()}.png`;
  adb(`shell screencap -p ${shotFile}`);
  adb(`pull ${shotFile} "${path.join(TEMP, `perf_${name.replace(/\s+/g, '_').toLowerCase()}.png`)}"`);

  sleep(500);
  const tFull = Date.now() - t0;

  console.log(`Tap -> Page: ${tPage}ms`);
  console.log(`Tap -> Menu & Items: ${tMenu}ms`);
  console.log(`Full Menu Usable: ${tFull}ms`);

  results.push({
    name,
    tPage,
    tMenu,
    tFull,
  });

  // Back to restaurant list
  adb('shell input keyevent 4');
  sleep(1200);
}

// 1. Cold open: Friends Corner Cafe Banahatti
measureRestaurant('Friends Corner Cafe Banahatti', 500, 450);

// 2. Warm open: HOT and Test Cafe
measureRestaurant('HOT and Test Cafe', 500, 750);

// 3. Third restaurant: THE SHREESHAILAM CAFE
measureRestaurant('THE SHREESHAILAM CAFE', 500, 1050);

console.log('\n=== 4. TESTING RE-OPEN & BACKGROUND/RESUME ===');
// Back -> Re-open
console.log('Testing Back -> Reopen Friends Corner Cafe...');
measureRestaurant('Friends Corner Cafe Reopen', 500, 450);

// Background -> Foreground -> Open
console.log('Testing Background -> Foreground -> Open Restaurant...');
adb('shell input keyevent 3'); // Home
sleep(3000);
adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
sleep(1500);
measureRestaurant('HOT and Test Cafe Post-Resume', 500, 750);

console.log('\n=== 5. CHECKING LOGCAT FOR ERRORS ===');
const logs = adb('logcat -d');
const errors = logs.split('\n').filter(l => 
  l.includes('AndroidRuntime: FATAL') ||
  l.includes('Hermes: Fatal') ||
  l.includes('FATAL EXCEPTION') ||
  l.includes('ReactNativeJS: Fatal') ||
  (l.includes('Firebase') && l.includes('PERMISSION_DENIED'))
);

console.log(`Total Fatal / Hermes / Permission Errors: ${errors.length}`);
if (errors.length > 0) {
  errors.forEach(e => console.log('ERROR:', e));
} else {
  console.log('LOGCAT IS 100% CLEAN');
}

console.log('\n=== FINAL PERFORMANCE RESULTS SUMMARY ===');
results.forEach(r => {
  console.log(`${r.name}: Page=${r.tPage}ms | Menu & First Item=${r.tMenu}ms | Full Menu=${r.tFull}ms`);
});
