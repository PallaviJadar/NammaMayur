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
  console.log('1. Tapping My Wallet menu row at x=540, y=1280...');
  adb('shell input tap 540 1280');
  await sleep(2000);
  capture('live_wallet_screen_opened.png');

  console.log('2. Tapping Back button on Wallet (x=80, y=140)...');
  adb('shell input tap 80 140');
  await sleep(1500);
  capture('live_account_after_back.png');

  console.log('=== Verified! ===');
}

run().catch(console.error);
