const http = require('http');
const fs = require('fs');

const indexHtml = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\dist\\index.html', 'utf8');
const scriptMatch = indexHtml.match(/src="(\/_expo\/static\/js\/web\/entry-[a-f0-9]+\.js)"/);
const currentBundle = scriptMatch ? scriptMatch[1] : '';

console.log(`Current Active Bundle: ${currentBundle}`);

const routes = ['/', '/restaurants', '/cart', '/shops', '/grocery'];

function checkRoute(route) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:8081${route}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ route, status: res.statusCode, hasBundle: data.includes(currentBundle) });
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- Testing Live HTTP Endpoints on Port 8081 ---');
  for (const r of routes) {
    const res = await checkRoute(r);
    console.log(`[✔] ${r.padEnd(15)} -> HTTP ${res.status} (Bundle Tag: ${res.hasBundle ? 'VALID' : 'INVALID'})`);
  }
}

run();
