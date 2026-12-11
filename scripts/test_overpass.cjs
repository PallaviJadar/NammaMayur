const https = require('https');

const lat = 16.339705;
const lng = 75.136447;

const overpassQuery = `[out:json][timeout:5];(node(around:200,${lat},${lng});way(around:200,${lat},${lng}););out center tags;`;
const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(overpassQuery)}`;

console.log('Querying Overpass API for nearby POIs and named features...');

https.get(url, { headers: { 'User-Agent': 'NammaMayur-Test/1.0' } }, (res) => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      console.log(`Elements found: ${json.elements?.length || 0}`);
      json.elements?.forEach(el => {
        if (el.tags && (el.tags.name || el.tags.highway || el.tags.amenity || el.tags.religion || el.tags.building)) {
          console.log(`- Type: ${el.type}, ID: ${el.id}, Tags:`, el.tags);
        }
      });
    } catch (e) {
      console.error('Parse error:', e);
    }
  });
}).on('error', e => console.error(e));
