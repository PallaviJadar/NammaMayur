const fs = require('fs');

// We can read PNG with standard libraries or check file structure
console.log('NM.png exists and size is', fs.statSync('C:/NM/NM.png').size);
