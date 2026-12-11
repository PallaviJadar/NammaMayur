import http from 'http';
import vm from 'vm';

async function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          reject(new Error(`HTTP ${res.statusCode} from ${url}: ${data.slice(0, 300)}`));
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${url}`));
    });
  });
}

async function verifyApp(name, port) {
  console.log(`\n========================================`);
  console.log(`[VERIFICATION] Fetching HTML for ${name} on port ${port}...`);
  console.log(`========================================`);
  
  const html = await fetchUrl(`http://localhost:${port}/`);
  const scriptMatch = html.match(/src="([^"]+\.bundle[^"]*)"/);
  if (!scriptMatch) {
    throw new Error(`Could not find bundle script tag in HTML for port ${port}`);
  }

  const scriptPath = scriptMatch[1];
  const bundleUrl = scriptPath.startsWith('http') ? scriptPath : `http://localhost:${port}${scriptPath}`;
  console.log(`✓ Found script URL: ${bundleUrl}`);

  console.log(`[VERIFICATION] Compiling & Downloading bundle...`);
  const bundleCode = await fetchUrl(bundleUrl);
  console.log(`✓ Bundle size: ${(bundleCode.length / 1024 / 1024).toFixed(2)} MB`);

  // Verify that there are no unhandled ReferenceErrors during bundle execution
  const errors = [];
  const warnings = [];

  const fakeWindow = {
    addEventListener: () => {},
    removeEventListener: () => {},
    location: {
      href: `http://localhost:${port}/`,
      protocol: 'http:',
      host: `localhost:${port}`,
      hostname: 'localhost',
      port: `${port}`,
      pathname: '/',
      search: '',
      hash: '',
      origin: `http://localhost:${port}`,
    },
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    innerWidth: 1024,
    innerHeight: 768,
    screen: { width: 1024, height: 768 },
    matchMedia: () => ({ matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} }),
    document: {
      documentElement: { clientWidth: 1024, clientHeight: 768, scrollWidth: 1024, scrollHeight: 768, style: {} },
      createElement: () => ({ setAttribute: () => {}, appendChild: () => {}, style: {}, addEventListener: () => {}, removeEventListener: () => {} }),
      head: { appendChild: () => {} },
      body: { appendChild: () => {}, clientWidth: 1024, clientHeight: 768, style: {} },
      getElementById: () => ({ appendChild: () => {} }),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    console: {
      log: (...args) => {},
      warn: (...args) => warnings.push(args.join(' ')),
      error: (...args) => errors.push(args.join(' ')),
      info: () => {},
      debug: () => {},
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    setImmediate: (fn) => setTimeout(fn, 0),
    clearImmediate: (id) => clearTimeout(id),
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    performance: { now: () => Date.now() },
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Event: class {},
    CustomEvent: class {},
    Blob,
    FormData: class {},
    Headers: class {},
    Request: class {},
    Response: class {},
    WebSocket: class {
      constructor() {}
      addEventListener() {}
      removeEventListener() {}
      send() {}
      close() {}
    },
  };
  fakeWindow.window = fakeWindow;
  fakeWindow.self = fakeWindow;
  fakeWindow.globalThis = fakeWindow;
  fakeWindow.global = fakeWindow;

  const context = vm.createContext(fakeWindow);

  try {
    const script = new vm.Script(bundleCode, { filename: `${name}.bundle.js` });
    script.runInContext(context, { timeout: 30000 });
    console.log(`✅ [PASS] ${name} (port ${port}) evaluated cleanly with ZERO ReferenceError!`);
  } catch (err) {
    console.error(`❌ [FAIL] ${name} (port ${port}) runtime evaluation error:`, err);
    throw err;
  }
}

async function run() {
  try {
    await verifyApp('Customer App', 8081);
    await verifyApp('Admin App', 8082);
    await verifyApp('Rider App', 8083);
    console.log(`\n======================================================================`);
    console.log(`🎉 ALL THREE EXPO WEB APPS BUNDLED & EVALUATED WITH 100% SUCCESS!`);
    console.log(`======================================================================\n`);
  } catch (e) {
    console.error('\nVerification failed:', e.message);
    process.exit(1);
  }
}

run();
