const fs = require('fs');
const path = require('path');

const servicesDir = path.join(__dirname, '../packages/shared/services');
const files = fs.readdirSync(servicesDir).filter(f => f.endsWith('.js'));

const exportMap = {};
const duplicates = [];

for (const file of files) {
  const content = fs.readFileSync(path.join(servicesDir, file), 'utf8');
  
  // match export const, export function, export let, export var, export class, export default
  const namedExports = content.matchAll(/export\s+(?:const|function|let|var|class)\s+([A-Za-z0-9_$]+)/g);
  for (const match of namedExports) {
    const name = match[1];
    if (exportMap[name]) {
      duplicates.push({ name, file1: exportMap[name], file2: file });
    } else {
      exportMap[name] = file;
    }
  }
}

console.log('===========================================================');
console.log('  DUPLICATE EXPORTS AUDIT IN @fooddelivery/shared');
console.log('===========================================================');

if (duplicates.length === 0) {
  console.log('✓ No duplicate exports found across all services!');
} else {
  console.error('❌ Found duplicate exports:');
  duplicates.forEach(d => {
    console.error(`  - "${d.name}" is exported in BOTH "${d.file1}" AND "${d.file2}"`);
  });
}
