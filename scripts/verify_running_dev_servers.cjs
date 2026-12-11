const http = require('http');

const endpoints = [
  { name: 'Customer User App', url: 'http://localhost:8081' },
  { name: 'Admin Operations App', url: 'http://localhost:8082' },
  { name: 'Rider Partner App', url: 'http://localhost:8083' },
];

async function checkEndpoint(ep) {
  return new Promise((resolve) => {
    const req = http.get(ep.url, (res) => {
      console.log(`✅ [HTTP ${res.statusCode}] ${ep.name} -> ${ep.url}`);
      resolve(res.statusCode === 200);
    });
    req.on('error', (err) => {
      console.error(`❌ [ERROR] ${ep.name} -> ${ep.url}: ${err.message}`);
      resolve(false);
    });
    req.setTimeout(5000, () => {
      console.error(`⏱️ [TIMEOUT] ${ep.name} -> ${ep.url}`);
      req.abort();
      resolve(false);
    });
  });
}

async function main() {
  console.log('Verifying active dev servers:');
  let allOk = true;
  for (const ep of endpoints) {
    const ok = await checkEndpoint(ep);
    if (!ok) allOk = false;
  }
  if (allOk) {
    console.log('\n🚀 ALL 3 DEV SERVERS RUNNING AND RESPONDING WITH HTTP 200!');
  } else {
    process.exit(1);
  }
}

main();
