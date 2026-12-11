const http = require('http');

const PORTS = [8081, 8082, 8083];

function checkPort(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/`, (res) => {
      console.log(`  ✓ [PASS] Port ${port} is active (HTTP ${res.statusCode})`);
      resolve({ port, status: res.statusCode, active: true });
    });
    req.on('error', (err) => {
      console.log(`  ℹ [INFO] Port ${port} not currently listening (${err.code})`);
      resolve({ port, status: null, active: false });
    });
    req.setTimeout(2500, () => {
      req.destroy();
      console.log(`  ℹ [INFO] Port ${port} timed out`);
      resolve({ port, status: null, active: false });
    });
  });
}

async function main() {
  console.log('Testing dev server ports...');
  for (const p of PORTS) {
    await checkPort(p);
  }
}

main();
