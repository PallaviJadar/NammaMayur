const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT_DIR = path.resolve(__dirname, '..');
const SEARCH_DIRS = [
  path.join(ROOT_DIR, 'apps', 'user-app'),
  path.join(ROOT_DIR, 'apps', 'admin-app'),
  path.join(ROOT_DIR, 'apps', 'rider-app'),
  path.join(ROOT_DIR, 'packages', 'shared'),
];

const KNOWN_GLOBALS = new Set([
  'console',
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'fetch',
  'alert',
  'confirm',
  'prompt',
  'Math',
  'JSON',
  'Object',
  'Array',
  'String',
  'Number',
  'Boolean',
  'Date',
  'Error',
  'TypeError',
  'ReferenceError',
  'RangeError',
  'SyntaxError',
  'Promise',
  'Set',
  'Map',
  'WeakSet',
  'WeakMap',
  'Symbol',
  'RegExp',
  'isNaN',
  'isFinite',
  'parseInt',
  'parseFloat',
  'encodeURIComponent',
  'decodeURIComponent',
  'encodeURI',
  'decodeURI',
  'Intl',
  'crypto',
  'Buffer',
  'process',
  'module',
  'exports',
  'require',
  '__dirname',
  '__filename',
  'global',
  'globalThis',
  'Infinity',
  'NaN',
  'undefined',
  'eval',
  'btoa',
  'atob',
  'URL',
  'URLSearchParams',
  'Blob',
  'File',
  'FileReader',
  'FormData',
  'Headers',
  'Request',
  'Response',
  'Event',
  'CustomEvent',
  'MessageChannel',
  'MessagePort',
  'WebSocket',
  'Performance',
  'performance',
  'EventSource',
  'Int8Array',
  'Uint8Array',
  'Uint8ClampedArray',
  'Int16Array',
  'Uint16Array',
  'Int32Array',
  'Uint32Array',
  'Float32Array',
  'Float64Array',
  'BigInt64Array',
  'BigUint64Array',
  'ArrayBuffer',
  'DataView',
  'Reflect',
  'Proxy',
  'Audio',
  'React',
]);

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
console.log(`Parsing and analyzing scopes of ${allFiles.length} files...`);

const unboundErrors = [];
const temporalDeadZoneWarnings = [];

for (const file of allFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const relativePath = path.relative(ROOT_DIR, file);

  let ast;
  try {
    ast = parser.parse(content, {
      sourceType: 'module',
      plugins: [
        'jsx',
        'typescript',
        'classProperties',
        'optionalChaining',
        'nullishCoalescingOperator',
        'objectRestSpread',
        'dynamicImport',
        'exportDefaultFrom',
      ],
    });
  } catch (err) {
    console.error(`Syntax parse error in ${relativePath}: ${err.message}`);
    unboundErrors.push({
      file: relativePath,
      line: err.loc ? err.loc.line : 0,
      name: 'SYNTAX_ERROR',
      message: err.message,
    });
    continue;
  }

  traverse(ast, {
    ReferencedIdentifier(path) {
      const { node, scope } = path;
      const name = node.name;

      // Skip JSX element tags that are standard HTML or lower-case (e.g. <div>, <iframe>)
      if (path.parent.type === 'JSXOpeningElement' && /^[a-z]/.test(name)) {
        return;
      }
      // Skip JSX member expressions like <Tabs.Screen> where Tabs is checked
      if (path.parent.type === 'JSXMemberExpression' && path.parent.property === node) {
        return;
      }
      // Skip member expression properties (obj.property)
      if (path.parent.type === 'MemberExpression' && path.parent.property === node && !path.parent.computed) {
        return;
      }
      if (path.parent.type === 'OptionalMemberExpression' && path.parent.property === node && !path.parent.computed) {
        return;
      }
      // Skip object property keys ({ key: value })
      if (path.parent.type === 'ObjectProperty' && path.parent.key === node && !path.parent.computed) {
        return;
      }
      // Skip export specifiers (export { foo })
      if (path.parent.type === 'ExportSpecifier') {
        if (!scope.hasBinding(name) && !KNOWN_GLOBALS.has(name)) {
          unboundErrors.push({
            file: relativePath,
            line: node.loc ? node.loc.start.line : 0,
            name,
            message: `Exported identifier '${name}' is not defined in scope.`,
          });
        }
        return;
      }
      // Skip TS type annotations
      if (path.parent.type.startsWith('TS')) {
        return;
      }

      // Check if identifier is bound in scope
      if (!scope.hasBinding(name)) {
        // Special case: JSX <Image ... /> or <Modal ... /> or <Alert ... />
        // If it's a JSX tag or RN API and not in scope, it's an error even if in KNOWN_GLOBALS
        const isJsxTag = path.parent.type === 'JSXOpeningElement' || path.parent.type === 'JSXClosingElement';
        if (isJsxTag && (name === 'Image' || name === 'Modal' || name === 'View' || name === 'Text' || name === 'Button')) {
          unboundErrors.push({
            file: relativePath,
            line: node.loc ? node.loc.start.line : 0,
            name,
            message: `JSX component <${name} /> used without import or definition!`,
          });
          return;
        }

        if (name === 'Platform' || name === 'StyleSheet' || name === 'Dimensions' || name === 'Alert' || name === 'Linking') {
          unboundErrors.push({
            file: relativePath,
            line: node.loc ? node.loc.start.line : 0,
            name,
            message: `Identifier '${name}' used without import from 'react-native'!`,
          });
          return;
        }

        if (!KNOWN_GLOBALS.has(name)) {
          unboundErrors.push({
            file: relativePath,
            line: node.loc ? node.loc.start.line : 0,
            name,
            message: `Undefined identifier '${name}' referenced!`,
          });
        }
      }
    },
  });
}

console.log('\n================================================================');
console.log(` 🔬 AST SCOPE AUDIT: Found ${unboundErrors.length} unbound reference(s)`);
console.log('================================================================');

for (const err of unboundErrors) {
  console.log(`❌ [UNBOUND] ${err.file}:${err.line} -> ${err.name} (${err.message})`);
}

if (unboundErrors.length === 0) {
  console.log('✅ ZERO unbound identifiers found across the entire codebase!');
}
