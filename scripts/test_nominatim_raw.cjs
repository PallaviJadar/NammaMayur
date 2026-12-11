const https = require('https');

const lat = 16.339705;
const lng = 75.136447;

const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&extratags=1&namedetails=1`;

const options = {
  headers: {
    'User-Agent': 'NammaMayur-Test/1.0',
    'Accept': 'application/json'
  }
};

https.get(url, options, (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => {
    const json = JSON.parse(data);
    console.log('Raw Nominatim Response:');
    console.log(JSON.stringify(json, null, 2));
  });
});
