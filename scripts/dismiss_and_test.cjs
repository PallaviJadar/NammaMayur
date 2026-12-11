const { execSync } = require('child_process');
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

console.log('1. Dismissing dialog and bringing customer app to foreground...');
adb('shell input tap 500 2250');
sleep(500);
adb('shell input keyevent 4');
sleep(500);
adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
sleep(2000);

// Capture current screen
adb('shell screencap -p /sdcard/screen_current.png');
adb(`pull /sdcard/screen_current.png "${path.join(TEMP, 'screen_current.png')}"`);
console.log('Captured current screen.');
