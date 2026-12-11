const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = path.join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const DEVICE = '10BG1F0YK4005QJ';
const ARTIFACT_DIR = 'C:/Users/User/.gemini/antigravity-ide/brain/2f649245-fa9c-4868-bad6-bd81efddd96f/.tempmediaStorage';

function adb(cmd) {
  return execSync(`"${ADB}" -s ${DEVICE} ${cmd}`, { encoding: 'utf8' });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function capture(filename) {
  adb(`shell screencap -p /sdcard/${filename}`);
  adb(`pull /sdcard/${filename} "${path.join(ARTIFACT_DIR, filename)}"`);
}

async function run() {
  console.log('1. Pressing back to return to Home...');
  adb('shell input keyevent 4');
  await sleep(1000);

  console.log('2. Tapping 5th Tab (Account) at x=900, y=2260...');
  adb('shell input tap 900 2260');
  await sleep(2000);
  capture('live_account_tab_view.png');

  console.log('3. Tapping My Wallet at x=540, y=940...');
  adb('shell input tap 540 940');
  await sleep(2000);
  capture('live_wallet_screen_view.png');

  console.log('4. Tapping Back button on Wallet (x=80, y=140)...');
  adb('shell input tap 80 140');
  await sleep(1500);
  capture('live_account_back_view.png');

  console.log('Done!');
}

run().catch(console.error);
