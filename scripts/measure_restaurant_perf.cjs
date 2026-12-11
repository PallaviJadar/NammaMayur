const { execSync } = require('child_process');
const ADB = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';

function adb(cmd) {
  return execSync(`"${ADB}" ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function sleep(ms) {
  const e = Date.now() + ms;
  while (Date.now() < e) {}
}

async function testRestaurant(name, x, y) {
  console.log(`\n========================================`);
  console.log(`TESTING PHYSICAL MENU OPENING: ${name}`);
  console.log(`========================================`);

  // Ensure on Food list screen
  adb('shell am start -n com.i1hd.user.dev/com.i1hd.user.MainActivity');
  sleep(1000);
  // Ensure we are on food / restaurants
  adb('shell input tap 200 770'); // Tap Food
  sleep(1500);

  adb('logcat -c');
  const t0 = Date.now();
  console.log(`[${t0}] Tapping restaurant "${name}" at (${x}, ${y})...`);
  adb(`shell input tap ${x} ${y}`);

  // Poll for window focus or logcat or take screencap
  let tPage = null;
  let tMenu = null;
  
  // Wait 100ms, 300ms, 600ms, 1000ms
  sleep(200);
  const t1 = Date.now();
  adb('shell screencap -p /sdcard/perf_frame1.png');
  console.log(`First frame snapshot after ${t1 - t0}ms`);

  sleep(500);
  const t2 = Date.now();
  adb('shell screencap -p /sdcard/perf_frame2.png');
  console.log(`Second frame snapshot after ${t2 - t0}ms`);

  // Check logcat for render events
  const logs = adb('logcat -d');
  
  // Go back to list
  adb('shell input keyevent 4');
  sleep(1000);
}

async function run() {
  await testRestaurant('Friends Corner Cafe Banahatti', 500, 450);
  await testRestaurant('HOT and Test Cafe', 500, 750);
  await testRestaurant('THE SHREESHAILAM CAFE', 500, 1050);
}

run();
