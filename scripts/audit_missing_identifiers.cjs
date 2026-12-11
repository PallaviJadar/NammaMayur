const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const SEARCH_DIRS = [
  path.join(ROOT_DIR, 'apps', 'user-app'),
  path.join(ROOT_DIR, 'apps', 'admin-app'),
  path.join(ROOT_DIR, 'apps', 'rider-app'),
  path.join(ROOT_DIR, 'packages', 'shared'),
];

const RN_IDENTIFIERS = [
  'Platform',
  'StyleSheet',
  'Dimensions',
  'Alert',
  'Linking',
  'Image',
  'Modal',
  'Pressable',
  'TouchableOpacity',
  'ScrollView',
  'View',
  'Text',
  'TextInput',
  'SafeAreaView',
  'Keyboard',
  'Animated',
  'ActivityIndicator',
  'FlatList',
  'SectionList',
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
    } else if (entry.isFile() && /\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const allFiles = SEARCH_DIRS.flatMap(d => getAllJsFiles(d));
console.log(`Found ${allFiles.length} source files to inspect.`);

const issues = [];

for (const file of allFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relativePath = path.relative(ROOT_DIR, file);

  // Check imports from react-native or react-native-web
  // Match import { ... } from 'react-native' or require('react-native')
  const rnImportRegex = /import\s*\{([^}]+)\}\s*from\s*['"]react-native['"]/g;
  const rnImportNamed = new Set();
  let match;
  while ((match = rnImportRegex.exec(content)) !== null) {
    const imports = match[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0].trim());
    imports.forEach(i => i && rnImportNamed.add(i));
  }

  // Also check default or namespace imports: import * as RN from 'react-native'
  const hasRnNamespace = /import\s+(\*\s+as\s+\w+|\w+)\s+from\s*['"]react-native['"]/.test(content);
  // Also check require('react-native')
  const hasRnRequire = /require\(['"]react-native['"]\)/.test(content);

  // For each identifier, check if used in code
  for (const id of RN_IDENTIFIERS) {
    // Regex to match standalone identifier (not as a property name like obj.Platform or { Platform: ... })
    // e.g. Platform.OS, <Platform, (Platform), Platform?, etc.
    const usageRegex = new RegExp(`(?<![\\w$.])${id}(?![\\w$])`, 'g');
    let hasUsage = false;
    let usageCount = 0;
    while ((match = usageRegex.exec(content)) !== null) {
      const idx = match.index;
      // Filter out declaration in imports: e.g. import { Platform } or const Platform = ...
      // or property definitions: { Platform: ... } or obj.Platform
      const lineStart = content.lastIndexOf('\n', idx);
      const lineEnd = content.indexOf('\n', idx);
      const line = content.slice(lineStart === -1 ? 0 : lineStart + 1, lineEnd === -1 ? content.length : lineEnd);
      
      // If the line is an import line, ignore
      if (/^\s*import\s+/i.test(line)) continue;
      // If it's a comment, ignore
      if (/^\s*(\/\/|\/\*|\*)/.test(line)) continue;
      // If it's a local declaration: const Platform = ..., let Platform = ..., function Platform
      if (new RegExp(`\\b(const|let|var|function|class)\\s+${id}\\b`).test(line)) continue;

      hasUsage = true;
      usageCount++;
    }

    if (hasUsage && !hasRnNamespace && !hasRnRequire) {
      if (!rnImportNamed.has(id)) {
        // Check if imported from another library or defined locally
        const otherImportRegex = new RegExp(`import\\s*\\{[^}]*\\b${id}\\b[^}]*\\}\\s*from`, 'g');
        const defaultImportRegex = new RegExp(`import\\s+${id}\\s+from`, 'g');
        const localDeclRegex = new RegExp(`\\b(const|let|var|function|class)\\s+${id}\\b`, 'g');
        
        if (!otherImportRegex.test(content) && !defaultImportRegex.test(content) && !localDeclRegex.test(content)) {
          issues.push({
            file: relativePath,
            identifier: id,
            count: usageCount,
          });
        }
      }
    }
  }
}

console.log('\n================================================================');
console.log(` AUDIT RESULTS: Found ${issues.length} missing identifier issues`);
console.log('================================================================');

for (const issue of issues) {
  console.log(`❌ [MISSING IMPORT] ${issue.file}: '${issue.identifier}' used ${issue.count} time(s) without import or declaration!`);
}

if (issues.length === 0) {
  console.log('✅ ZERO missing React Native identifier issues found across all source files!');
}
