/**
 * find_duplicate_exports.js
 * Scans all service files re-exported by packages/shared/index.js and finds duplicate named exports.
 */

const fs = require('fs');
const path = require('path');

const sharedDir = path.join(__dirname, '..', 'packages', 'shared');
const indexFile = path.join(sharedDir, 'index.js');
const indexContent = fs.readFileSync(indexFile, 'utf8');

const exportMatches = [...indexContent.matchAll(/export\s+\*\s+from\s+['"](.+)['"]/g)];

const exportsMap = new Map(); // identifier -> [files]

for (const match of exportMatches) {
  let relPath = match[1];
  if (!relPath.endsWith('.js')) relPath += '.js';
  const filePath = path.resolve(sharedDir, relPath);

  if (!fs.existsSync(filePath)) {
    console.warn(`File not found: ${filePath}`);
    continue;
  }

  const content = fs.readFileSync(filePath, 'utf8');

  // Match named exports: export const/let/var/function/class/enum X
  const namedMatches = [...content.matchAll(/export\s+(?:const|let|var|function|class)\s+([a-zA-Z0-9_$]+)/g)];
  for (const m of namedMatches) {
    const name = m[1];
    if (!exportsMap.has(name)) exportsMap.set(name, []);
    exportsMap.get(name).push(relPath);
  }

  // Match export { a, b, c }
  const blockMatches = [...content.matchAll(/export\s*\{([^}]+)\}/g)];
  for (const b of blockMatches) {
    const items = b[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop().trim()).filter(Boolean);
    for (const name of items) {
      if (!exportsMap.has(name)) exportsMap.set(name, []);
      exportsMap.get(name).push(relPath);
    }
  }

  // Match module.exports = { a, b, c }
  const cjsMatches = [...content.matchAll(/module\.exports\s*=\s*\{([^}]+)\}/g)];
  for (const c of cjsMatches) {
    const items = c[1].split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean);
    for (const name of items) {
      if (/^[a-zA-Z0-9_$]+$/.test(name)) {
        if (!exportsMap.has(name)) exportsMap.set(name, []);
        exportsMap.get(name).push(relPath);
      }
    }
  }
}

console.log('========================================================================');
console.log('🔍 CHECKING DUPLICATE EXPORTS IN PACKAGES/SHARED');
console.log('========================================================================\n');

let duplicatesFound = 0;
for (const [name, files] of exportsMap.entries()) {
  const uniqueFiles = [...new Set(files)];
  if (uniqueFiles.length > 1) {
    duplicatesFound++;
    console.log(`❌ DUPLICATE EXPORT: "${name}" exported from:`);
    uniqueFiles.forEach(f => console.log(`   - ${f}`));
  }
}

if (duplicatesFound === 0) {
  console.log('✅ ZERO duplicate exports found across packages/shared!\n');
  process.exit(0);
} else {
  console.log(`\nFound ${duplicatesFound} duplicate export(s) to fix.\n`);
  process.exit(1);
}
