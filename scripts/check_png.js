const fs = require('fs');
const buf = fs.readFileSync('C:/NM/NM.png');
if (buf.toString('ascii', 1, 4) === 'PNG') {
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  console.log('PNG Info: width =', width, 'height =', height, 'aspectRatio =', width / height);
}
