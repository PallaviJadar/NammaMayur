const fs = require('fs');
const path = require('path');

const bundleDir = path.resolve(__dirname, '../apps/admin-app/dist_admin_web/_expo/static/js/web');
const files = fs.readdirSync(bundleDir).filter(f => f.startsWith('index-') && f.endsWith('.js'));
console.log('Found bundle files:', files);

const bundlePath = path.join(bundleDir, files[0]);
const code = fs.readFileSync(bundlePath, 'utf8');

let idx = 0;
while ((idx = code.indexOf('IMAGE_PRESETS', idx)) !== -1) {
  const start = Math.max(0, idx - 100);
  const end = Math.min(code.length, idx + 100);
  console.log('--- MATCH AT', idx, '---');
  console.log(code.substring(start, end));
  idx += 13;
}
