const { execSync } = require('child_process');
const path = require('path');

const ADB = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const DEVICE = '10BG1F0YK4005QJ';
const ARTIFACT_DIR = 'C:/Users/User/.gemini/antigravity-ide/brain/2f649245-fa9c-4868-bad6-bd81efddd96f/.tempmediaStorage';

function adb(cmd) {
  return execSync(`"${ADB}" -s ${DEVICE} ${cmd}`, { encoding: 'utf8' });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function tapAdd() {
  adb('shell input tap 390 1440');
  await sleep(1000);
  adb(`shell screencap -p /sdcard/cart_item_added_qty1.png`);
  adb(`pull /sdcard/cart_item_added_qty1.png "${path.join(ARTIFACT_DIR, 'cart_item_added_qty1.png')}"`);
  console.log('Tapped ADD and pulled cart_item_added_qty1.png');
}

tapAdd().catch(console.error);
