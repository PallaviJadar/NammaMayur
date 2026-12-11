const http = require('http');

http.get('http://localhost:8081', res => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    console.log('HTML Loaded Length:', body.length);
    const match = body.match(/src="([^"]+)"/);
    if (match) {
      console.log('Script tag found:', match[1]);
      http.get('http://localhost:8081/' + match[1].replace(/^\//, ''), jsRes => {
        console.log('Bundle HTTP Status:', jsRes.statusCode);
        console.log('Bundle Content-Type:', jsRes.headers['content-type']);
        let jsBody = '';
        jsRes.on('data', chunk => jsBody += chunk);
        jsRes.on('end', () => {
          console.log('Bundle size received:', jsBody.length, 'bytes');
          console.log('Contains Google Maps Web:', jsBody.includes('maps.googleapis.com'));
          console.log('Contains Pick Pointer Location:', jsBody.includes('PICK POINTER LOCATION'));
        });
      });
    }
  });
});
