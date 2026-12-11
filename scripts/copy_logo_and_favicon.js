const fs = require('fs');
const path = require('path');

const src = 'C:\\NM\\NM.png';

if (!fs.existsSync(src)) {
  console.error('Source file does not exist:', src);
  process.exit(1);
}

const targets = [
  'apps/user-app/assets/icon.png',
  'apps/user-app/assets/favicon.png',
  'apps/user-app/assets/adaptive-icon.png',
  'apps/user-app/assets/splash-icon.png',
  'apps/user-app/assets/logo.png',
  'apps/admin-app/assets/icon.png',
  'apps/admin-app/assets/favicon.png',
  'apps/admin-app/assets/logo.png',
  'apps/rider-app/assets/icon.png',
  'apps/rider-app/assets/favicon.png',
  'apps/rider-app/assets/logo.png',
  'packages/shared/assets/logo.png'
];

targets.forEach(relPath => {
  const fullPath = path.resolve(__dirname, '..', relPath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.copyFileSync(src, fullPath);
  console.log(`✓ Copied NM.png to ${relPath} (${fs.statSync(fullPath).size} bytes)`);
});

console.log('All logo and favicon assets successfully updated!');
