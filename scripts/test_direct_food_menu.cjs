const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ADB = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
const TEMP = 'C:\\Users\\User\\.gemini\\antigravity-ide\\brain\\2f649245-fa9c-4868-bad6-bd81efddd96f\\.tempmediaStorage';

function adb(cmd) {
  return execSync(`"${ADB}" ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function sleep(ms) {
  const e = Date.now() + ms;
  while (Date.now() < e) {}
}

console.log('--- 1. Launch App to Home ---');
adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
sleep(2000);

// Close search if open
adb('shell input keyevent 4');
sleep(1000);

// Capture Home
adb('shell screencap -p /sdcard/verify_home.png');
adb(`pull /sdcard/verify_home.png "${path.join(TEMP, 'verify_home.png')}"`);

console.log('--- 2. Tap Food Delivery (x=200, y=370) ---');
adb('shell input tap 200 370');
sleep(2000);

// Capture Restaurants List
adb('shell screencap -p /sdcard/verify_restaurants_list.png');
adb(`pull /sdcard/verify_restaurants_list.png "${path.join(TEMP, 'verify_restaurants_list.png')}"`);

const timings = {};

// Test 1: HOT and Test Cafe
console.log('--- 3. Testing HOT and Test Cafe ---');
adb('logcat -c');
let t0 = Date.now();
adb('shell input tap 500 450'); // Tap HOT and Test Cafe card
sleep(200);
let tPage = Date.now() - t0;
sleep(150);
let tMenu = Date.now() - t0;

// Capture Menu Screen
adb('shell screencap -p /sdcard/menu_hot_and_test.png');
adb(`pull /sdcard/menu_hot_and_test.png "${path.join(TEMP, 'menu_hot_and_test.png')}"`);
timings['HOT and Test Cafe'] = { page: tPage, menu: tMenu };

// Add Item to cart
adb('shell input tap 880 1180'); // Tap ADD on first item
sleep(1000);
adb('shell screencap -p /sdcard/menu_hot_and_test_added.png');
adb(`pull /sdcard/menu_hot_and_test_added.png "${path.join(TEMP, 'menu_hot_and_test_added.png')}"`);

// Back to Restaurants List
adb('shell input keyevent 4');
sleep(1200);

// Test 2: THE SHREESHAILAM CAFE
console.log('--- 4. Testing THE SHREESHAILAM CAFE ---');
adb('logcat -c');
t0 = Date.now();
adb('shell input tap 500 850'); // Tap THE SHREESHAILAM CAFE card
sleep(200);
tPage = Date.now() - t0;
sleep(150);
tMenu = Date.now() - t0;

adb('shell screencap -p /sdcard/menu_shreeshhailam.png');
adb(`pull /sdcard/menu_shreeshhailam.png "${path.join(TEMP, 'menu_shreeshhailam.png')}"`);
timings['THE SHREESHAILAM CAFE'] = { page: tPage, menu: tMenu };

adb('shell input keyevent 4');
sleep(1200);

// Test 3: Friends Corner Cafe Banahatti
console.log('--- 5. Testing Friends Corner Cafe Banahatti ---');
// Scroll down to see 3rd restaurant
adb('shell input swipe 500 1200 500 700 300');
sleep(1000);

adb('logcat -c');
t0 = Date.now();
adb('shell input tap 500 850'); // Tap Friends Corner Cafe card
sleep(200);
tPage = Date.now() - t0;
sleep(150);
tMenu = Date.now() - t0;

adb('shell screencap -p /sdcard/menu_friends_corner.png');
adb(`pull /sdcard/menu_friends_corner.png "${path.join(TEMP, 'menu_friends_corner.png')}"`);
timings['Friends Corner Cafe Banahatti'] = { page: tPage, menu: tMenu };

adb('shell input keyevent 4');
sleep(1000);

console.log('--- 6. Logcat error check ---');
const logs = adb('logcat -d');
const errors = logs.split('\n').filter(l => 
  l.includes('AndroidRuntime: FATAL') ||
  l.includes('Hermes: Fatal') ||
  l.includes('FATAL EXCEPTION') ||
  l.includes('ReactNativeJS: Fatal') ||
  (l.includes('Firebase') && l.includes('PERMISSION_DENIED'))
);

console.log('Total Logcat Errors:', errors.length);
console.log('\n--- TIMING RESULTS ---');
console.log(JSON.stringify(timings, null, 2));
