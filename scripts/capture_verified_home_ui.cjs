const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const adb = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';

function run(cmd) {
  return execSync(`"${adb}" ${cmd}`, { encoding: 'utf-8' });
}

const targetDir = 'C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage';

function capture(localName) {
  const remotePath = `/sdcard/${localName}`;
  const localPath = path.join(targetDir, localName);
  run(`-s 10BG1F0YK4005QJ shell screencap -p ${remotePath}`);
  run(`-s 10BG1F0YK4005QJ pull ${remotePath} "${localPath}"`);
  console.log(`Captured ${localName}`);
}

console.log('1. Restarting com.i1hd.user.dev...');
run('-s 10BG1F0YK4005QJ shell am force-stop com.i1hd.user.dev');
run('-s 10BG1F0YK4005QJ shell monkey -p com.i1hd.user.dev -c android.intent.category.LAUNCHER 1');
run('-s 10BG1F0YK4005QJ shell sleep 4');

console.log('2. Dismissing any initial promo popup if present...');
try { run('-s 10BG1F0YK4005QJ shell input tap 950 770'); } catch (e) {}
run('-s 10BG1F0YK4005QJ shell sleep 1');

capture('01_verified_fresh_home_screen.png');

console.log('3. Navigating to Account tab...');
// Account tab icon is at bottom right: x=972, y=2280
run('-s 10BG1F0YK4005QJ shell input tap 972 2280');
run('-s 10BG1F0YK4005QJ shell sleep 2');

capture('02_verified_fresh_account_screen.png');

console.log('4. Tapping Dark Mode toggle switch...');
// Dark Mode toggle switch is at x=855, y=1030
run('-s 10BG1F0YK4005QJ shell input tap 855 1030');
run('-s 10BG1F0YK4005QJ shell sleep 2');

capture('03_verified_account_toggled.png');

console.log('5. Navigating back to Home tab...');
// Home tab icon is at bottom left: x=108, y=2280
run('-s 10BG1F0YK4005QJ shell input tap 108 2280');
run('-s 10BG1F0YK4005QJ shell sleep 2');

// Dismiss promo if popup
try { run('-s 10BG1F0YK4005QJ shell input tap 950 770'); } catch (e) {}
run('-s 10BG1F0YK4005QJ shell sleep 1');

capture('04_verified_home_toggled.png');

console.log('All verification screens captured successfully!');
