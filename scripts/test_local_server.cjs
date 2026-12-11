const http = require('http');

http.get('http://localhost:8082', (res) => {
  let body = '';
  res.on('data', chunk => { body += chunk; });
  res.on('end', () => {
    console.log('HTTP Status:', res.statusCode);
    console.log('Local Server is UP and Serving on Port 8082!');
    console.log('Has index HTML:', body.includes('<html') || body.includes('<!DOCTYPE html>'));
    const match = body.match(/<script\s+src="([^"]+)"/i);
    console.log('Serving script:', match ? match[1] : 'none');
  });
}).on('error', (e) => {
  console.error('Local server error:', e.message);
});
