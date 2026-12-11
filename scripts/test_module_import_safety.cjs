const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const SEARCH_DIRS = [
  path.join(ROOT_DIR, 'packages', 'shared'),
  path.join(ROOT_DIR, 'apps', 'user-app', 'constants'),
  path.join(ROOT_DIR, 'apps', 'admin-app', 'constants'),
  path.join(ROOT_DIR, 'apps', 'rider-app', 'constants'),
  path.join(ROOT_DIR, 'apps', 'user-app', 'utils'),
  path.join(ROOT_DIR, 'apps', 'admin-app', 'utils'),
  path.join(ROOT_DIR, 'apps', 'rider-app', 'utils'),
];

function getAllJsFiles(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === '.expo' ||
        entry.name.startsWith('dist') ||
        entry.name === 'build' ||
        entry.name === 'coverage'
      ) {
        continue;
      }
      getAllJsFiles(fullPath, fileList);
    } else if (entry.isFile() && /\.(js|cjs)$/.test(entry.name)) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const allFiles = SEARCH_DIRS.flatMap(d => getAllJsFiles(d));
console.log(`Auditing module import safety for ${allFiles.length} shared & utility modules...`);

let passed = 0;
let failed = 0;

for (const file of allFiles) {
  const rel = path.relative(ROOT_DIR, file);
  try {
    const mod = require(file);
    if (mod === undefined) {
      console.log(`⚠️ [WARNING] ${rel} exported undefined!`);
    } else {
      passed++;
    }
  } catch (err) {
    failed++;
    console.error(`❌ [IMPORT FAILED] ${rel}: ${err.message}`);
  }
}

console.log('\n================================================================');
console.log(` 📦 MODULE IMPORT SAFETY: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('✅ ALL shared and utility modules are 100% import-safe!');
}
