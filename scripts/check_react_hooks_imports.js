const fs = require('fs');
const path = require('path');

const HOOKS = ['useState', 'useEffect', 'useRef', 'useCallback', 'useMemo', 'useContext'];

function checkFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  HOOKS.forEach(hook => {
    const usageRegex = new RegExp(`\\b${hook}\\s*\\(`, 'g');
    const importRegex = new RegExp(`\\b${hook}\\b`, 'g');
    if (usageRegex.test(content)) {
      // Check if hook is imported
      const lines = content.split('\n');
      const importLines = lines.filter(l => l.includes('import') && l.includes('react'));
      const isImported = importLines.some(l => importRegex.test(l)) || content.includes(`React.${hook}`);
      if (!isImported) {
        console.error(`❌ MISSING IMPORT: "${hook}" used in ${filePath} but NOT imported from react!`);
      } else {
        // console.log(`✓ ${hook} in ${path.basename(filePath)}`);
      }
    }
  });
}

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'dist' && entry.name !== '.expo') {
      scanDir(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.jsx'))) {
      checkFile(fullPath);
    }
  }
}

console.log('Scanning apps/user-app...');
scanDir('C:/Users/User/.gemini/antigravity-ide/scratch/I1HD-2026/apps/user-app');
console.log('Scan complete.');
