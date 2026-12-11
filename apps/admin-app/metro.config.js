process.env.EXPO_NO_METRO_WORKSPACE_ROOT = '1';

const { getDefaultConfig } = require('expo/metro-config');
const os = require('os');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

// Pass the project root explicitly to getDefaultConfig
const config = getDefaultConfig(projectRoot);

config.projectRoot = projectRoot;

// Middleware to resolve hoisted monorepo node_modules requested by web Metro runtime
const originalEnhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (metroMiddleware, server) => {
  const customMiddleware = (req, res, next) => {
    if (req.url && req.url.startsWith('/node_modules/')) {
      req.url = '/../..' + req.url;
    }
    return metroMiddleware(req, res, next);
  };
  return originalEnhanceMiddleware
    ? originalEnhanceMiddleware(customMiddleware, server)
    : customMiddleware;
};
config.watchFolders = [monorepoRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Custom resolver to handle hoisted node_modules entry points (e.g. HMR / expo-router entry)
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('./node_modules/') || moduleName.startsWith('node_modules/')) {
    const cleanModuleName = moduleName.replace(/^\.\//, '');
    const directPath = path.resolve(monorepoRoot, cleanModuleName);
    try {
      return context.resolveRequest(context, directPath, platform);
    } catch (e) {}
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

// Use app-specific cache directory to avoid cross-app cache pollution
config.cacheVersion = 'admin-app-1';
config.cacheStores = [];

config.resolver.platforms = ['ios', 'android', 'native', 'web'];
config.maxWorkers = Math.max(os.cpus().length - 1, 1);
config.transformer = { ...config.transformer, inlineRequires: true };

module.exports = config;
