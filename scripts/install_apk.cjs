const { execSync } = require('child_process');
const path = require('path');

const adb = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const apk = path.join(__dirname, '../apps/user-app/android/app/build/outputs/apk/dev/debug/app-dev-debug.apk');

console.log('Installing APK to device 10BG1F0YK4005QJ...');
const output = execSync(`"${adb}" -s 10BG1F0YK4005QJ install -r "${apk}"`, { encoding: 'utf8', timeout: 60000 });
console.log(output);
