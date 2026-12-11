const fs = require('fs');
const cp = require('child_process');
const crypto = require('crypto');

const apkPath = 'C:\\NM\\I1HD-2026-main\\apps\\rider-app\\android\\app\\build\\outputs\\apk\\prod\\release\\app-prod-release.apk';
const aapt = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\build-tools\\36.0.0\\aapt.exe';
const apksigner = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\build-tools\\36.0.0\\apksigner.bat';

const s = fs.statSync(apkPath);
const buf = fs.readFileSync(apkPath);
const hash = crypto.createHash('sha256').update(buf).digest('hex');

console.log('=== RIDER APK INSPECTION ===');
console.log('Path:', apkPath);
console.log('Size:', s.size, 'bytes', `(${(s.size / 1024 / 1024).toFixed(2)} MB)`);
console.log('Mtime:', s.mtime.toISOString());
console.log('SHA-256:', hash);

try {
  const badging = cp.execSync(`"${aapt}" dump badging "${apkPath}"`, { encoding: 'utf8' });
  const lines = badging.split('\n');
  console.log('Package line:', lines.find(l => l.startsWith('package:')));
  console.log('SDK version:', lines.find(l => l.startsWith('sdkVersion:')));
  console.log('Target SDK:', lines.find(l => l.startsWith('targetSdkVersion:')));
  console.log('App label:', lines.find(l => l.startsWith('application-label:')));
} catch (e) {
  console.log('aapt error:', e.message);
}

try {
  const signInfo = cp.execSync(`"${apksigner}" verify --verbose --print-certs "${apkPath}"`, { encoding: 'utf8' });
  const signLines = signInfo.split('\n');
  console.log('Signer lines:');
  signLines.filter(l => l.includes('Signer #1') || l.includes('DN:') || l.includes('SHA-256') || l.includes('Verifies')).forEach(l => console.log('  ' + l.trim()));
} catch (e) {
  console.log('apksigner error:', e.message);
}

