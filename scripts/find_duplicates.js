const fs = require('fs');
const path = require('path');

const sharedIndex = fs.readFileSync('packages/shared/index.js', 'utf8');
const exportLines = sharedIndex.split('\n').filter(l => l.includes('export * from'));

const allExports = {};

exportLines.forEach(line => {
  const match = line.match(/export \* from ['"](\.[^'"]+)['"]/);
  if (!match) return;
  const relPath = match[1] + (match[1].endsWith('.js') ? '' : '.js');
  const fullPath = path.join('packages/shared', relPath);
  if (!fs.existsSync(fullPath)) {
    console.log('Not found:', fullPath);
    return;
  }
  const code = fs.readFileSync(fullPath, 'utf8');
  const regex = /export\s+(?:const|function|let|var|class)\s+([A-Za-z0-9_$]+)/g;
  let m;
  while ((m = regex.exec(code)) !== null) {
    const sym = m[1];
    if (!allExports[sym]) {
      allExports[sym] = [];
    }
    allExports[sym].push(relPath);
  }
});

console.log('=== DUPLICATE EXPORT CHECK ===');
let hasDup = false;
for (const [sym, files] of Object.entries(allExports)) {
  if (files.length > 1) {
    hasDup = true;
    console.log('DUPLICATE:', sym, 'in files:', files.join(', '));
  }
}
if (!hasDup) {
  console.log('No duplicate exports found!');
}
