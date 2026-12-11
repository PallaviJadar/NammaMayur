const { execSync } = require('child_process');
const adb = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';

function run(cmd) {
  return execSync(`"${adb}" ${cmd}`, { encoding: 'utf-8' });
}

// Tap top left back arrow in Grocery Hub
run('-s 10BG1F0YK4005QJ shell input tap 85 75');
run('-s 10BG1F0YK4005QJ shell sleep 1');

// Tap Account tab
run('-s 10BG1F0YK4005QJ shell input tap 900 2300');
run('-s 10BG1F0YK4005QJ shell sleep 1');

// Tap the Dark Mode Toggle at x=855, y=1030
run('-s 10BG1F0YK4005QJ shell input tap 855 1030');
run('-s 10BG1F0YK4005QJ shell sleep 1');

// Capture Account Screen
run('-s 10BG1F0YK4005QJ shell screencap -p /sdcard/account_toggled.png');
run(`-s 10BG1F0YK4005QJ pull /sdcard/account_toggled.png "C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage\\account_toggled.png"`);

// Tap Home tab
run('-s 10BG1F0YK4005QJ shell input tap 108 2300');
run('-s 10BG1F0YK4005QJ shell sleep 1');

// Dismiss promo popup if shown
try { run('-s 10BG1F0YK4005QJ shell input tap 950 770'); } catch (e) {}
run('-s 10BG1F0YK4005QJ shell sleep 1');

// Capture Home Screen
run('-s 10BG1F0YK4005QJ shell screencap -p /sdcard/home_toggled.png');
run(`-s 10BG1F0YK4005QJ pull /sdcard/home_toggled.png "C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage\\home_toggled.png"`);

console.log('Complete!');
