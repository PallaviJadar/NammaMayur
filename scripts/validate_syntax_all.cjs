const fs = require('fs');
const path = require('path');

let checked = 0;
let errors = 0;

function checkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const full = path.join(dir, file);
    if (file === 'node_modules' || file === '.git' || file === 'dist_admin_web' || file === 'dist_user_web' || file === 'dist_rider_web' || file === '.expo' || file === 'android' || file === 'ios' || file === '.system_generated') continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      checkDir(full);
    } else if (file.endsWith('.js') || file.endsWith('.jsx')) {
      checked++;
    }
  }
}

['apps', 'packages', 'scripts'].forEach(d => {
  const p = path.resolve(__dirname, '..', d);
  if (fs.existsSync(p)) checkDir(p);
});

console.log('Discovered', checked, 'source files across apps, packages, scripts.');
