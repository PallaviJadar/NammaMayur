import https from 'https';

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https.get(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });
}

async function verifyRiderLive() {
  const urls = [
    'https://your-firebase-rider-site.web.app',
    'https://rider.example.com',
  ];

  console.log('================================================================');
  console.log('🔍 VERIFYING LIVE RIDER DEPLOYMENT & BUNDLE HASH');
  console.log('================================================================\n');

  for (const baseUrl of urls) {
    try {
      const htmlRes = await fetchUrl(baseUrl);
      console.log(`[URL] ${baseUrl}`);
      console.log(`  ✓ HTTP Status: ${htmlRes.status}`);

      const scriptMatch = htmlRes.body.match(/src="([^"]+\.js)"/);
      if (scriptMatch) {
        const scriptPath = scriptMatch[1];
        console.log(`  ✓ Live Script Tag: ${scriptPath}`);

        const bundleUrl = baseUrl + scriptPath;
        const bundleRes = await fetchUrl(bundleUrl);
        console.log(`  ✓ Bundle Status: ${bundleRes.status} (${(bundleRes.body.length / (1024 * 1024)).toFixed(2)} MB)`);
        console.log(`  ✓ Contains "safeAddressString" fix: ${bundleRes.body.includes('safeAddressString') ? 'YES ✅' : 'NO ❌'}`);
        console.log(`  ✓ Contains old bundle signature: ${scriptPath.includes('39b99157d4c27cd8198326341715e3da') ? 'YES (OLD) ❌' : 'NO (NEW) ✅'}`);
      } else {
        console.log(`  ❌ No script tag found in HTML`);
      }
    } catch (e) {
      console.error(`  ❌ Error fetching ${baseUrl}:`, e.message);
    }
    console.log('');
  }
  console.log('================================================================');
  process.exit(0);
}

verifyRiderLive();
