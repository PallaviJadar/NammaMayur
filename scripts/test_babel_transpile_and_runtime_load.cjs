const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const ROOT_DIR = path.resolve(__dirname, '..');
const SEARCH_DIRS = [
  path.join(ROOT_DIR, 'apps', 'user-app', 'app'),
  path.join(ROOT_DIR, 'apps', 'user-app', 'components'),
  path.join(ROOT_DIR, 'apps', 'admin-app', 'app'),
  path.join(ROOT_DIR, 'apps', 'admin-app', 'components'),
  path.join(ROOT_DIR, 'apps', 'rider-app', 'app'),
  path.join(ROOT_DIR, 'apps', 'rider-app', 'components'),
  path.join(ROOT_DIR, 'packages', 'shared'),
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
console.log(`Transpiling and validating ${allFiles.length} files with Babel...`);

let transpilePass = 0;
let transpileFail = 0;
const failures = [];

for (const file of allFiles) {
  const rel = path.relative(ROOT_DIR, file);
  const code = fs.readFileSync(file, 'utf8');

  try {
    const result = babel.transformSync(code, {
      filename: file,
      presets: [
        [
          require.resolve('babel-preset-expo'),
          {
            jsxRuntime: 'automatic',
            lazyImports: false,
          },
        ],
      ],
      babelrc: false,
      configFile: false,
    });

    if (result && result.code) {
      transpilePass++;
    } else {
      transpileFail++;
      failures.push({ file: rel, error: 'Empty compilation output' });
    }
  } catch (err) {
    transpileFail++;
    failures.push({ file: rel, error: err.message });
  }
}

console.log('\n================================================================');
console.log(` 🚀 BABEL COMPILATION AUDIT: ${transpilePass} PASSED, ${transpileFail} FAILED`);
console.log('================================================================');

for (const fail of failures) {
  console.error(`❌ [TRANSPILE ERROR] ${fail.file}: ${fail.error}`);
}

if (transpileFail === 0) {
  console.log('✅ ALL files compiled cleanly through Babel with ZERO errors!');
} else {
  process.exit(1);
}
