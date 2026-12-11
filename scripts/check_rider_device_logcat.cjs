const { execFileSync } = require('child_process');
const ADB = 'C:\\Users\\User\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';

try {
  const logcat = execFileSync(ADB, ['logcat', '-d', '-s', 'RIDER_ALERT:I', 'RiderFcmModule:I', 'RiderOrderMessagingService:I', 'NotificationDismiss:I'], { encoding: 'utf-8' });
  console.log('--- Rider App Logcat ---');
  console.log(logcat.slice(-3000));
} catch (e) {
  console.error('Error reading logcat:', e.message);
}
