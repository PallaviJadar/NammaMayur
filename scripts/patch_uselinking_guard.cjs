/**
 * Patch: Defensively guard useLinking against undefined routeNames during onPopState
 */
const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..');

const filesToPatch = [
  // 1. expo-router build
  {
    filePath: path.join(projectRoot, 'node_modules/expo-router/build/fork/useLinking.js'),
    target: `        return state?.routes.some((r) => !rootState?.routeNames.includes(r.name));`,
    replacement: `        const routeNames = Array.isArray(rootState?.routeNames)
            ? rootState.routeNames
            : Array.isArray(ref.current?.getRootState()?.routeNames)
                ? ref.current.getRootState().routeNames
                : null;
        if (!routeNames || routeNames.length === 0) {
            return false;
        }
        return Boolean(state?.routes?.some((r) => r && typeof r.name === 'string' && !routeNames.includes(r.name)));`
  },
  // 2. expo-router src
  {
    filePath: path.join(projectRoot, 'node_modules/expo-router/src/fork/useLinking.ts'),
    target: `      return state?.routes.some((r) => !rootState?.routeNames.includes(r.name));`,
    replacement: `      const routeNames = Array.isArray(rootState?.routeNames)
        ? rootState.routeNames
        : Array.isArray(ref.current?.getRootState()?.routeNames)
          ? ref.current.getRootState()?.routeNames
          : null;
      if (!routeNames || routeNames.length === 0) {
        return false;
      }
      return Boolean(state?.routes?.some((r) => r && typeof r.name === 'string' && !routeNames.includes(r.name)));`
  },
  // 3. expo-router native build
  {
    filePath: path.join(projectRoot, 'node_modules/expo-router/build/fork/useLinking.native.js'),
    target: `                if (state.routes.some((r) => !rootState?.routeNames.includes(r.name))) {`,
    replacement: `                const routeNames = Array.isArray(rootState?.routeNames) ? rootState.routeNames : null;
                if (routeNames && state.routes.some((r) => r && typeof r.name === 'string' && !routeNames.includes(r.name))) {`
  },
  // 4. @react-navigation/native module
  {
    filePath: path.join(projectRoot, 'node_modules/@react-navigation/native/lib/module/useLinking.js'),
    target: `    return state?.routes.some(r => !rootState?.routeNames.includes(r.name));`,
    replacement: `    const routeNames = Array.isArray(rootState?.routeNames) ? rootState.routeNames : null;
    if (!routeNames || routeNames.length === 0) {
      return false;
    }
    return Boolean(state?.routes?.some(r => r && typeof r.name === 'string' && !routeNames.includes(r.name)));`
  },
  // 5. @react-navigation/native commonjs
  {
    filePath: path.join(projectRoot, 'node_modules/@react-navigation/native/lib/commonjs/useLinking.js'),
    target: `    return state?.routes.some(r => !rootState?.routeNames.includes(r.name));`,
    replacement: `    const routeNames = Array.isArray(rootState?.routeNames) ? rootState.routeNames : null;
    if (!routeNames || routeNames.length === 0) {
      return false;
    }
    return Boolean(state?.routes?.some(r => r && typeof r.name === 'string' && !routeNames.includes(r.name)));`
  },
  // 6. @react-navigation/native tsx
  {
    filePath: path.join(projectRoot, 'node_modules/@react-navigation/native/src/useLinking.tsx'),
    target: `      return state?.routes.some((r) => !rootState?.routeNames.includes(r.name));`,
    replacement: `      const routeNames = Array.isArray(rootState?.routeNames) ? rootState.routeNames : null;
      if (!routeNames || routeNames.length === 0) {
        return false;
      }
      return Boolean(state?.routes?.some((r) => r && typeof r.name === 'string' && !routeNames.includes(r.name)));`
  }
];

let totalPatched = 0;

for (const patch of filesToPatch) {
  if (!fs.existsSync(patch.filePath)) {
    console.log(`[SKIP] File not found: ${patch.filePath}`);
    continue;
  }
  let content = fs.readFileSync(patch.filePath, 'utf8');
  if (content.includes(patch.target)) {
    content = content.replace(patch.target, patch.replacement);
    fs.writeFileSync(patch.filePath, content, 'utf8');
    console.log(`[PATCHED] ${path.relative(projectRoot, patch.filePath)}`);
    totalPatched++;
  } else if (content.includes('Array.isArray(rootState?.routeNames)')) {
    console.log(`[ALREADY PATCHED] ${path.relative(projectRoot, patch.filePath)}`);
    totalPatched++;
  } else {
    console.warn(`[WARN] Target pattern not found in ${path.relative(projectRoot, patch.filePath)}`);
  }
}

console.log(`\nuseLinking defensive patch complete (${totalPatched} files verified/patched).`);
