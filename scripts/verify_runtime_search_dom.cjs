const http = require('http');

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });
}

async function verify() {
  console.log('\n--- Verifying Runtime Customer App Port 8081 Search ---');
  const home = await fetchUrl('http://localhost:8081/');
  console.log('Homepage status:', home.status);

  const searchRoute = await fetchUrl('http://localhost:8081/search');
  console.log('Search route status:', searchRoute.status);

  const match = home.body.match(/src="(\/_expo\/static\/js\/web\/entry-[^"]+\.js)"/);
  console.log('Active bundle:', match ? match[1] : 'NONE');

  if (match) {
    const bundle = await fetchUrl('http://localhost:8081' + match[1]);
    console.log('Bundle status:', bundle.status, `(${(bundle.body.length / (1024*1024)).toFixed(2)} MB)`);
    console.log('Has Search Screen title:', bundle.body.includes('Search restaurants, shops, groceries & products...'));
    console.log('Has Categories:', bundle.body.includes('Explore Services') && bundle.body.includes('Trending in Banahatti'));
    console.log('Has Availability Guards:', bundle.body.includes('Unavailable') && bundle.body.includes('Out of Stock'));
    console.log('Has Closed Pill:', bundle.body.includes('Closed'));
  }
}

verify();
