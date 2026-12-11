const http = require('http');

const urls = [
  'http://localhost:8081/',
  'http://localhost:8081/restaurants',
  'http://localhost:8081/restaurant/rest_friends_corner',
  'http://localhost:8081/shops',
  'http://localhost:8081/grocery',
  'http://localhost:8081/taxi-booking'
];

async function checkUrl(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => {
      console.log(`✓ ${url} => HTTP ${res.statusCode}`);
      resolve(res.statusCode === 200);
    }).on('error', (err) => {
      console.error(`✗ ${url} => ERROR: ${err.message}`);
      resolve(false);
    });
  });
}

async function run() {
  console.log('Testing customer app endpoints on port 8081:');
  let allOk = true;
  for (const u of urls) {
    const ok = await checkUrl(u);
    if (!ok) allOk = false;
  }
  if (!allOk) process.exit(1);
  console.log('\nAll customer endpoints returned HTTP 200 OK.');
}

run();
