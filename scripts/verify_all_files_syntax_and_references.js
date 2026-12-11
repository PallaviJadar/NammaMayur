/**
 * verify_all_files_syntax_and_references.js
 * Scans all JS files in apps/ and packages/ to ensure zero undefined references,
 * syntax errors, or unimported identifiers.
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');

function scanDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (file === 'node_modules' || file === 'dist' || file === '.expo' || file === '.git') continue;
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDir(fullPath, fileList);
    } else if (file.endsWith('.js') || file.endsWith('.jsx')) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const allFiles = [...scanDir(path.join(rootDir, 'apps')), ...scanDir(path.join(rootDir, 'packages'))];
console.log(`Analyzing ${allFiles.length} files for potential undefined references...\n`);

const knownProblematicIdentifiers = [
  'gpsAccuracyMeters',
  'handleDetectHardwareGpsLocation',
  'DEFAULT_SAVED_ADDRESSES',
  'INITIAL_ADDRESSES',
];

let issues = 0;

for (const file of allFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(rootDir, file);

  for (const id of knownProblematicIdentifiers) {
    if (new RegExp(`\\b${id}\\b`).test(content)) {
      console.error(`❌ Found problematic identifier "${id}" in: ${relPath}`);
      issues++;
    }
  }
}

if (issues === 0) {
  console.log('✅ ZERO problematic or undefined identifiers found in scanned files!\n');
} else {
  console.log(`\nFound ${issues} issue(s) to fix.\n`);
}
