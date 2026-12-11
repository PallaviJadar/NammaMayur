const fs = require('fs');
const path = require('path');

const bundlePath = path.resolve(__dirname, '../apps/admin-app/dist_admin_web/_expo/static/js/web/index-2273b7d3e4ccbd38f9e56b4fad6af4d9.js');
const code = fs.readFileSync(bundlePath, 'utf8');

let idx = 0;
while ((idx = code.indexOf('.PRODUCT', idx)) !== -1) {
  const start = Math.max(0, idx - 100);
  const end = Math.min(code.length, idx + 100);
  console.log('--- MATCH AT', idx, '---');
  console.log(code.substring(start, end));
  idx += 8;
}
