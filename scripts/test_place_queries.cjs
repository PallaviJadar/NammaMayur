const fetch = require('node-fetch');

async function testQuery(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`;
  const res = await fetch(url, { headers: { 'User-Agent': 'NammaMayur-App/1.0' } });
  const data = await res.json();
  console.log(`\n=== Query: "${query}" ===`);
  if (data && data.length > 0) {
    data.forEach((item, idx) => {
      console.log(`[${idx}] Name: ${item.name || item.display_name}`);
      console.log(`    Type: ${item.type} | Class: ${item.class}`);
      console.log(`    Coords: ${item.lat}, ${item.lon}`);
      console.log(`    Display: ${item.display_name}`);
    });
  } else {
    console.log('No results found.');
  }
}

async function main() {
  await testQuery('Banhatti Bus Stand, Rabkavi Banhatti, Karnataka, India');
  await testQuery('Rabkavi Bus Stand, Rabkavi Banhatti, Karnataka, India');
  await testQuery('SRA College, Rabkavi Banhatti, Karnataka, India');
  await testQuery('Teradal Bus Stand, Teradal, Karnataka, India');
}

main();
