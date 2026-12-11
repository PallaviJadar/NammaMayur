const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');

const aapt = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\build-tools\\36.0.0\\aapt.exe';

const apks = [
  'C:\\NM\\I1HD-2026-main\\apps\\user-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk',
  'C:\\NM\\I1HD-2026-main\\apps\\rider-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk',
  'C:\\NM\\I1HD-2026-main\\apps\\admin-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk'
];

for (const apk of apks) {
  console.log('==================================================');
  console.log('File:', apk);
  if (!fs.existsSync(apk)) {
    console.log('STATUS: DOES NOT EXIST YET');
    continue;
  }
  const stats = fs.statSync(apk);
  console.log('Size:', stats.size, 'bytes', `(${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
  console.log('Last Modified:', stats.mtime.toISOString());

  const fileBuffer = fs.readFileSync(apk);
  const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  console.log('SHA-256:', hash);

  try {
    const badging = cp.execSync(`"${aapt}" dump badging "${apk}"`, { encoding: 'utf8' });
    const lines = badging.split('\n');
    console.log('Package line:', lines.find(l => l.startsWith('package:')));
    console.log('SDK version:', lines.find(l => l.startsWith('sdkVersion:')));
    console.log('Target SDK:', lines.find(l => l.startsWith('targetSdkVersion:')));
    console.log('App label:', lines.find(l => l.startsWith('application-label:')));
    console.log('Launchable activity:', lines.find(l => l.startsWith('launchable-activity:')));
  } catch (err) {
    console.log('aapt error:', err.message);
  }
}
