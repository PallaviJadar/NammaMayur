/**
 * check_missing_hook_imports.js
 * Scans all source files in apps/ to detect usages of hooks or utilities that are missing imports.
 */

const fs = require('fs');
const path = require('path');

const appsDir = path.join(__dirname, '..', 'apps');

const hooksToCheck = ['useCart', 'useAuth', 'useTheme', 'useNotification'];

function scanDir(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (file === 'node_modules' || file === 'dist' || file === '.expo') continue;
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDir(fullPath, fileList);
    } else if (file.endsWith('.js') || file.endsWith('.jsx') || file.endsWith('.tsx') || file.endsWith('.ts')) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const allFiles = scanDir(appsDir);
console.log(`Scanned ${allFiles.length} files in apps/\n`);

let missingCount = 0;

for (const file of allFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const hook of hooksToCheck) {
    // Check if hook is used (e.g. useCart())
    const isUsed = new RegExp(`\\b${hook}\\s*\\(`, 'g').test(content);
    if (isUsed) {
      // Check if hook is defined or imported
      const isImported = new RegExp(`import\\s+.*\\b${hook}\\b.*from`, 'g').test(content) ||
                         new RegExp(`export\\s+function\\s+${hook}`, 'g').test(content) ||
                         new RegExp(`const\\s+${hook}\\s*=`, 'g').test(content) ||
                         new RegExp(`function\\s+${hook}\\s*\\(`, 'g').test(content);
      if (!isImported) {
        console.error(`❌ MISSING IMPORT in: ${path.relative(path.join(__dirname, '..'), file)}: "${hook}" is used but not imported/defined!`);
        missingCount++;
      }
    }
  }
}

if (missingCount === 0) {
  console.log('✅ ALL hooks are properly imported across all apps!');
} else {
  console.log(`\nFound ${missingCount} missing hook import(s).`);
}
