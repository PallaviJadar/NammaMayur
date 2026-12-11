const https = require('https');

https.get('https://your-firebase-admin-site.web.app', (res) => {
  let body = '';
  res.on('data', chunk => { body += chunk; });
  res.on('end', () => {
    const match = body.match(/<script\s+src="([^"]+)"/i);
    console.log('HTTP Status:', res.statusCode);
    console.log('Live Deployed Script URL:', match ? match[1] : 'No script tag found');
    if (match && match[1].includes('index-e443a3c7077f162ea9fb00be254f9aa0.js')) {
      console.log('✓ VERIFICATION SUCCESS: Live bundle matches the newly deployed build index-e443a3c7077f162ea9fb00be254f9aa0.js!');
    } else {
      console.log('❌ Bundle mismatch:', match ? match[1] : 'none');
    }
  });
}).on('error', (e) => {
  console.error('Request error:', e);
});
