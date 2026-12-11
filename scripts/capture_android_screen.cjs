const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const adbPath = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
const deviceId = '10BG1F0YK4005QJ';
const targetPath = process.argv[2] || 'C:/Users/User/.gemini/antigravity-ide/brain/2f649245-fa9c-4868-bad6-bd81efddd96f/screen_android_live.png';

try {
  execSync(`"${adbPath}" -s ${deviceId} shell screencap -p /data/local/tmp/screen_tmp.png`);
  execSync(`"${adbPath}" -s ${deviceId} pull /data/local/tmp/screen_tmp.png "${targetPath}"`);
  const stat = fs.statSync(targetPath);
  console.log(`Successfully captured Android screen to ${targetPath} (${stat.size} bytes)`);
} catch (err) {
  console.error('Failed to capture screen:', err.message);
  process.exit(1);
}
