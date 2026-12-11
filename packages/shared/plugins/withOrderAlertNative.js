let configPlugins;
try {
  configPlugins = require('@expo/config-plugins');
} catch (e) {
  try {
    configPlugins = require('expo/config-plugins');
  } catch (err) {
    configPlugins = {
      withAndroidManifest: (config, action) => action(config),
      withDangerousMod: (config, action) => config,
      createRunOncePlugin: (plugin) => plugin,
    };
  }
}

const {
  withAndroidManifest,
  withDangerousMod,
  createRunOncePlugin,
} = configPlugins;

const fs = require('fs');
const path = require('path');

const PKG_NAME = 'withOrderAlertNative';
const PKG_VERSION = '1.0.0';

/**
 * Modifies AndroidManifest.xml to add permissions, OrderAlarmActivity, and OrderMessagingService.
 */
const withCustomAndroidManifest = (config) => {
  return withAndroidManifest(config, (config) => {
    const androidManifest = config.modResults.manifest;

    // Ensure uses-permission array exists
    androidManifest['uses-permission'] = androidManifest['uses-permission'] || [];

    const permissionsToAdd = [
      'android.permission.INTERNET',
      'android.permission.VIBRATE',
      'android.permission.WAKE_LOCK',
      'android.permission.USE_FULL_SCREEN_INTENT',
      'android.permission.DISABLE_KEYGUARD',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE',
    ];

    permissionsToAdd.forEach((perm) => {
      if (
        !androidManifest['uses-permission'].some(
          (item) => item.$['android:name'] === perm
        )
      ) {
        androidManifest['uses-permission'].push({
          $: { 'android:name': perm },
        });
      }
    });

    // Ensure application element exists
    if (!androidManifest.application || !androidManifest.application[0]) {
      return config;
    }

    const application = androidManifest.application[0];
    application.activity = application.activity || [];
    application.service = application.service || [];
    application.receiver = application.receiver || [];

    // Add OrderAlarmActivity
    const alarmActivityName = '.OrderAlarmActivity';
    if (!application.activity.some((act) => act.$['android:name'] === alarmActivityName)) {
      application.activity.push({
        $: {
          'android:name': alarmActivityName,
          'android:theme': '@android:style/Theme.DeviceDefault.NoActionBar.Fullscreen',
          'android:showWhenLocked': 'true',
          'android:turnScreenOn': 'true',
          'android:launchMode': 'singleInstance',
          'android:exported': 'true',
        },
      });
    }

    // Add OrderMessagingService
    const messagingServiceName = '.OrderMessagingService';
    if (!application.service.some((srv) => srv.$['android:name'] === messagingServiceName)) {
      application.service.push({
        $: {
          'android:name': messagingServiceName,
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            $: {
              'android:priority': '999',
            },
            action: [
              {
                $: {
                  'android:name': 'com.google.firebase.MESSAGING_EVENT',
                },
              },
            ],
          },
        ],
      });
    }

    // Add NotificationDismissReceiver
    const dismissReceiverName = '.NotificationDismissReceiver';
    if (!application.receiver.some((rcv) => rcv.$['android:name'] === dismissReceiverName)) {
      application.receiver.push({
        $: {
          'android:name': dismissReceiverName,
          'android:exported': 'false',
        },
      });
    }

    // Remove ExpoFirebaseMessagingService to eliminate background interception
    const expoService = 'expo.modules.notifications.service.ExpoFirebaseMessagingService';
    if (!application.service.some((srv) => srv.$['android:name'] === expoService)) {
      application.service.push({
        $: {
          'android:name': expoService,
          'tools:node': 'remove',
        },
      });
    }

    return config;
  });
};

/**
 * Copies native Java source files, layout XML, and ring.wav resource.
 */
const withNativeFiles = (config) => {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const androidRoot = path.join(projectRoot, 'android');
      const packageName = config.android?.package || 'com.i1hd.app';
      const packagePath = packageName.replace(/\./g, '/');

      const javaDir = path.join(
        androidRoot,
        'app',
        'src',
        'main',
        'java',
        packagePath
      );
      const resRawDir = path.join(androidRoot, 'app', 'src', 'main', 'res', 'raw');
      const resLayoutDir = path.join(androidRoot, 'app', 'src', 'main', 'res', 'layout');

      fs.mkdirSync(javaDir, { recursive: true });
      fs.mkdirSync(resRawDir, { recursive: true });
      fs.mkdirSync(resLayoutDir, { recursive: true });

      // 1. Copy ring.wav
      const soundSource = path.join(projectRoot, 'assets', 'sounds', 'ring.wav');
      const soundDest = path.join(resRawDir, 'ring.wav');
      if (fs.existsSync(soundSource)) {
        fs.copyFileSync(soundSource, soundDest);
      }

      // 2. Write activity_order_alarm.xml
      const layoutContent = `<?xml version="1.0" encoding="utf-8"?>
<RelativeLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#0F0F23"
    android:padding="24dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_centerInParent="true"
        android:gravity="center"
        android:orientation="vertical">

        <TextView
            android:id="@+id/tvIcon"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="🚨"
            android:textSize="76sp" />

        <TextView
            android:id="@+id/tvTitle"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="16dp"
            android:text="NEW ORDER ALERT!"
            android:textColor="#FFFFFF"
            android:textSize="28sp"
            android:textStyle="bold"
            android:gravity="center" />

        <TextView
            android:id="@+id/tvDetails"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp"
            android:text="You have a new incoming order pending review!"
            android:textColor="#CBD5E1"
            android:textSize="17sp"
            android:lineSpacingExtra="4dp"
            android:gravity="center" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="36dp"
            android:orientation="vertical"
            android:gravity="center">

            <Button
                android:id="@+id/btnAccept"
                android:layout_width="match_parent"
                android:layout_height="58dp"
                android:backgroundTint="#FF6B35"
                android:text="VIEW ORDER / ACCEPT"
                android:textColor="#FFFFFF"
                android:textSize="17sp"
                android:textStyle="bold" />

            <Button
                android:id="@+id/btnDismiss"
                android:layout_width="match_parent"
                android:layout_height="50dp"
                android:layout_marginTop="12dp"
                android:backgroundTint="#334155"
                android:text="DISMISS / SILENCE"
                android:textColor="#94A3B8"
                android:textSize="15sp"
                android:textStyle="bold" />

        </LinearLayout>

    </LinearLayout>

</RelativeLayout>`;
      fs.writeFileSync(path.join(resLayoutDir, 'activity_order_alarm.xml'), layoutContent);

      // 3. Write NotificationDismissReceiver.java
      const dismissReceiverJavaContent = `package ${packageName};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.NotificationManagerCompat;

public class NotificationDismissReceiver extends BroadcastReceiver {
    private static final String TAG = "NotificationDismiss";

    @Override
    public void onReceive(Context context, Intent intent) {
        int notificationId = intent.getIntExtra("notificationId", OrderMessagingService.NOTIFICATION_ID);
        Log.i("ADMIN_ALERT", "NotificationDismissReceiver onReceive notificationId=" + notificationId);
        try {
            NotificationManagerCompat.from(context).cancel(notificationId);
        } catch (Exception e) {
            Log.w(TAG, "Failed to cancel notification: " + e.getMessage());
        }
        try {
            Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null) {
                vibrator.cancel();
            }
        } catch (Exception ignored) {}
    }
}
`;
      fs.writeFileSync(path.join(javaDir, 'NotificationDismissReceiver.java'), dismissReceiverJavaContent);

      // 4. Write OrderAlarmActivity.java
      const activityJavaContent = `package ${packageName};

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

import androidx.core.app.NotificationManagerCompat;

public class OrderAlarmActivity extends Activity {

    private static final String TAG = "OrderAlarmActivity";
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private Handler timeoutHandler;
    private Runnable timeoutRunnable;

    private String currentOrderId = "N/A";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 1. Keep screen on and display over lock screen
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }

        try {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                km.requestDismissKeyguard(this, null);
            }
        } catch (Exception e) {
            Log.w(TAG, "Keyguard dismiss notice: " + e.getMessage());
        }

        // 2. Set Layout
        int layoutId = getResources().getIdentifier("activity_order_alarm", "layout", getPackageName());
        if (layoutId != 0) {
            setContentView(layoutId);
        }

        if (getIntent() != null && getIntent().getStringExtra("orderId") != null) {
            currentOrderId = getIntent().getStringExtra("orderId");
        }
        handleIntentData(getIntent());

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        boolean isScreenInteractive = (pm != null && pm.isInteractive());
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onCreate orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis() + " windowFlags=" + getWindow().getAttributes().flags + " screenState=" + isScreenInteractive);

        // 5. Start Looping Alarm & Vibration
        startAlarm();

        // 6. Safety auto-timeout (60 seconds)
        setupAutoTimeout();
    }

    @Override
    protected void onStart() {
        super.onStart();
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onStart orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onResume() {
        super.onResume();
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onResume orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onWindowFocusChanged=" + hasFocus + " WINDOW_FOCUS=" + hasFocus + " orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getStringExtra("orderId") != null) {
            currentOrderId = intent.getStringExtra("orderId");
        }
        handleIntentData(intent);
        startAlarm();
        setupAutoTimeout();
    }

    private void handleIntentData(Intent intent) {
        if (intent == null) return;

        String title = intent.getStringExtra("title");
        String details = intent.getStringExtra("details");
        final String orderId = intent.getStringExtra("orderId");
        if (orderId != null && !orderId.isEmpty()) {
            currentOrderId = orderId;
        }
        final String displayId = intent.getStringExtra("displayId");
        final String customerName = intent.getStringExtra("customerName");
        final String totalAmount = intent.getStringExtra("totalAmount");
        final String role = intent.getStringExtra("role");

        int tvTitleId = getResources().getIdentifier("tvTitle", "id", getPackageName());
        if (tvTitleId != 0 && title != null) {
            TextView tvTitle = findViewById(tvTitleId);
            if (tvTitle != null) tvTitle.setText(title);
        }

        int tvDetailsId = getResources().getIdentifier("tvDetails", "id", getPackageName());
        if (tvDetailsId != 0) {
            TextView tvDetails = findViewById(tvDetailsId);
            if (tvDetails != null) {
                StringBuilder sb = new StringBuilder();
                if (details != null && !details.isEmpty()) {
                    sb.append(details);
                } else {
                    String idToShow = (displayId != null && !displayId.isEmpty()) ? displayId : (currentOrderId != null && !currentOrderId.equals("N/A") ? currentOrderId : "New Order");
                    sb.append("Order #").append(idToShow);
                    if (totalAmount != null && !totalAmount.isEmpty()) {
                        sb.append(" • ₹").append(totalAmount);
                    }
                }
                if (customerName != null && !customerName.isEmpty()) {
                    sb.append("\\nCustomer: ").append(customerName);
                }
                tvDetails.setText(sb.toString());
            }
        }

        // 3. Accept / View Order Button
        int btnAcceptId = getResources().getIdentifier("btnAccept", "id", getPackageName());
        if (btnAcceptId != 0) {
            Button btnAccept = findViewById(btnAcceptId);
            if (btnAccept != null) {
                btnAccept.setOnClickListener(v -> {
                    Log.i("ADMIN_ALERT", "ACTION: ACCEPT clicked for orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
                    stopAlarm();
                    cancelSystemNotification();
                    try {
                        Class<?> mainActivityClass = Class.forName(getPackageName() + ".MainActivity");
                        Intent mainIntent = new Intent(OrderAlarmActivity.this, mainActivityClass);
                        final String finalOrderId = (currentOrderId != null && !currentOrderId.equals("N/A") && !currentOrderId.isEmpty()) ? currentOrderId : orderId;
                        if (finalOrderId != null && !finalOrderId.isEmpty()) {
                            mainIntent.putExtra("orderId", finalOrderId);
                            mainIntent.putExtra("role", role != null ? role : "ADMIN");
                            mainIntent.setData(Uri.parse("i1hd-admin://order-detail/" + finalOrderId));
                        }
                        mainIntent.addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK |
                            Intent.FLAG_ACTIVITY_CLEAR_TOP |
                            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                        );
                        startActivity(mainIntent);
                    } catch (Exception e) {
                        Log.e(TAG, "Launch MainActivity error: " + e.getMessage());
                    }
                    finish();
                });
            }
        }

        // 4. Dismiss Button
        int btnDismissId = getResources().getIdentifier("btnDismiss", "id", getPackageName());
        if (btnDismissId != 0) {
            Button btnDismiss = findViewById(btnDismissId);
            if (btnDismiss != null) {
                btnDismiss.setOnClickListener(v -> {
                    Log.i("ADMIN_ALERT", "ACTION: DISMISS clicked for orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
                    stopAlarm();
                    cancelSystemNotification();
                    finish();
                });
            }
        }
    }

    private void setupAutoTimeout() {
        if (timeoutHandler != null && timeoutRunnable != null) {
            timeoutHandler.removeCallbacks(timeoutRunnable);
        }
        timeoutHandler = new Handler(Looper.getMainLooper());
        timeoutRunnable = () -> {
            Log.i("ADMIN_ALERT", "ACTION: TIMEOUT 60s reached -> stopping alarm orderId=" + currentOrderId);
            stopAlarm();
        };
        timeoutHandler.postDelayed(timeoutRunnable, 60000);
    }

    private void cancelSystemNotification() {
        try {
            NotificationManagerCompat.from(this).cancel(OrderMessagingService.NOTIFICATION_ID);
        } catch (Exception e) {
            Log.w(TAG, "cancelSystemNotification error: " + e.getMessage());
        }
    }

    private void startAlarm() {
        Log.i("ADMIN_ALERT", "startAlarm orderId=" + currentOrderId);
        try {
            if (mediaPlayer != null) {
                try {
                    if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                    mediaPlayer.release();
                } catch (Exception ignored) {}
                mediaPlayer = null;
            }

            Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/raw/ring");
            mediaPlayer = new MediaPlayer();
            Log.i("ADMIN_ALERT", "MediaPlayer created orderId=" + currentOrderId);
            mediaPlayer.setDataSource(this, soundUri);
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build()
            );
            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();
            mediaPlayer.start();
            Log.i("ADMIN_ALERT", "MediaPlayer started orderId=" + currentOrderId);
            Log.i("ADMIN_ALERT", "SOUND_STARTED orderId=" + currentOrderId);
        } catch (Exception e) {
            Log.e("ADMIN_ALERT", "startAlarm MediaPlayer error: " + e.getMessage());
        }

        try {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = {0, 1000, 500, 1000, 500};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
                Log.i("ADMIN_ALERT", "Vibrator started orderId=" + currentOrderId);
                Log.i("ADMIN_ALERT", "VIBRATION_STARTED orderId=" + currentOrderId);
            }
        } catch (Exception e) {
            Log.e("ADMIN_ALERT", "startAlarm Vibrator error: " + e.getMessage());
        }
    }

    private void stopAlarm() {
        Log.i("ADMIN_ALERT", "stopAlarm: sound and vibration stopped orderId=" + currentOrderId);
        if (timeoutHandler != null && timeoutRunnable != null) {
            timeoutHandler.removeCallbacks(timeoutRunnable);
            timeoutRunnable = null;
        }

        try {
            if (mediaPlayer != null) {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
                mediaPlayer = null;
            }
        } catch (Exception e) {
            Log.e(TAG, "stopAlarm MediaPlayer error: " + e.getMessage());
        }

        try {
            if (vibrator != null) {
                vibrator.cancel();
                vibrator = null;
            }
        } catch (Exception e) {
            Log.e(TAG, "stopAlarm Vibrator error: " + e.getMessage());
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onPause orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onStop() {
        super.onStop();
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onStop orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onDestroy() {
        Log.i("ADMIN_ALERT", "OrderAlarmActivity onDestroy orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
        stopAlarm();
        super.onDestroy();
    }
}
`;
      fs.writeFileSync(path.join(javaDir, 'OrderAlarmActivity.java'), activityJavaContent);

      // 5. Write OrderMessagingService.java
      const messagingServiceJavaContent = `package ${packageName};

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class OrderMessagingService extends FirebaseMessagingService {

    private static final String TAG = "OrderMessagingService";
    public static final String CHANNEL_ID = "admin_order_alerts_v2";
    public static final int NOTIFICATION_ID = 202601;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);

        Map<String, String> data = remoteMessage.getData();
        String messageId = remoteMessage.getMessageId();

        String orderId = data.get("orderId");
        if (orderId == null || orderId.isEmpty() || "undefined".equals(orderId) || "null".equals(orderId)) {
            orderId = data.get("id");
        }
        if (orderId == null || orderId.isEmpty() || "undefined".equals(orderId) || "null".equals(orderId)) {
            orderId = data.get("displayId");
        }

        String displayId = data.get("displayId");
        String customerName = data.get("customerName");
        String totalAmount = data.get("totalAmount");
        String serviceType = data.get("serviceType");
        String title = data.get("title");
        String details = data.get("body");

        if (title == null || title.isEmpty()) {
            title = "🚨 NEW ORDER RECEIVED!";
        }
        if (details == null || details.isEmpty()) {
            String idToShow = (displayId != null && !displayId.isEmpty()) ? displayId : (orderId != null ? orderId : "New Order");
            String amtToShow = (totalAmount != null && !totalAmount.isEmpty()) ? " • ₹" + totalAmount : "";
            details = "Order #" + idToShow + amtToShow + " pending your review.";
        }

        boolean isForeground = isAppInForeground(this);

        Log.i("ADMIN_ALERT", "OrderMessagingService.onMessageReceived messageId=" + messageId + " data=" + data + " orderId=" + orderId + " type=" + serviceType + " isForeground=" + isForeground);
        Log.i("ADMIN_BG_ALERT", "orderId=" + orderId + " token=REGISTERED messageId=" + messageId + " appState=" + (isForeground ? "FOREGROUND" : "BACKGROUND") + " service_received=YES");

        // 1. Acquire WakeLock to turn screen on & keep CPU awake (15 second safety timeout)
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                PowerManager.WakeLock wakeLock = pm.newWakeLock(
                    PowerManager.FULL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                    "i1hd:order_alarm_wakelock"
                );
                wakeLock.acquire(15000);
                Log.i("ADMIN_ALERT", "WAKELOCK_ACQUIRED");
            } catch (Exception e) {
                try {
                    PowerManager.WakeLock fallbackLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                        "i1hd:order_alarm_wakelock_fallback"
                    );
                    fallbackLock.acquire(15000);
                    Log.i("ADMIN_ALERT", "WAKELOCK_ACQUIRED (fallback)");
                } catch (Exception ex) {
                    Log.e(TAG, "Failed to acquire WakeLock: " + ex.getMessage());
                }
            }
        }

        // 2. Ensure Notification Channel with AudioAttributes.USAGE_ALARM and ring.wav sound
        createNotificationChannel();
        Log.i("ADMIN_ALERT", "NOTIFICATION_CHANNEL_CREATED");

        // 3. Build Intent for OrderAlarmActivity
        Intent alarmIntent = new Intent(this, OrderAlarmActivity.class);
        if (orderId != null) alarmIntent.putExtra("orderId", orderId);
        if (displayId != null) alarmIntent.putExtra("displayId", displayId);
        if (customerName != null) alarmIntent.putExtra("customerName", customerName);
        if (totalAmount != null) alarmIntent.putExtra("totalAmount", totalAmount);
        if (serviceType != null) alarmIntent.putExtra("serviceType", serviceType);
        alarmIntent.putExtra("title", title);
        alarmIntent.putExtra("details", details);
        alarmIntent.putExtra("role", "ADMIN");
        alarmIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            (int) (System.currentTimeMillis() & 0xfffffff),
            alarmIntent,
            pendingFlags
        );
        Log.i("ADMIN_ALERT", "FULL_SCREEN_INTENT_CREATED");

        Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/raw/ring");
        long[] vibrationPattern = new long[]{0, 1000, 500, 1000, 500, 1000};

        if (isForeground) {
            // ==========================================
            // FOREGROUND MODE:
            // App is actively open in foreground.
            // Launch OrderAlarmActivity full-screen modal directly.
            // Do NOT post duplicate system notification.
            // ==========================================
            try {
                startActivity(alarmIntent);
                Log.i("ADMIN_ALERT", "ORDER_ALARM_ACTIVITY_START_REQUESTED (Foreground direct launch)");
                Log.d(TAG, "Direct OrderAlarmActivity launched for foreground order alert");
            } catch (Exception e) {
                Log.e(TAG, "Direct startActivity error: " + e.getMessage());
            }
        } else {
            // ==========================================
            // BACKGROUND / KILLED MODE:
            // App is in background, minimized, or killed.
            // Post high-priority notification with custom ring sound,
            // vibration pattern, actionable buttons, and exact deep-link routing.
            // ==========================================

            // 1. PendingIntent for [ VIEW ORDER ] / Content Tap -> Opens MainActivity with exact orderId
            Intent viewIntent = new Intent(this, MainActivity.class);
            viewIntent.setAction(Intent.ACTION_VIEW);
            if (orderId != null && !orderId.isEmpty()) {
                viewIntent.putExtra("orderId", orderId);
                viewIntent.putExtra("displayId", displayId);
                viewIntent.putExtra("role", "ADMIN");
                viewIntent.setData(Uri.parse("i1hd-admin://order-detail/" + orderId));
            }
            viewIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_CLEAR_TOP |
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            );

            PendingIntent viewPendingIntent = PendingIntent.getActivity(
                this,
                (int) (System.currentTimeMillis() & 0xfffffff) + 1,
                viewIntent,
                pendingFlags
            );

            // 2. PendingIntent for [ DISMISS / SILENCE ] -> Cancels notification & stops vibration
            Intent dismissIntent = new Intent(this, NotificationDismissReceiver.class);
            dismissIntent.putExtra("notificationId", NOTIFICATION_ID);
            PendingIntent dismissPendingIntent = PendingIntent.getBroadcast(
                this,
                (int) (System.currentTimeMillis() & 0xfffffff) + 2,
                dismissIntent,
                pendingFlags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(details)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(details))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setSound(soundUri)
                .setVibrate(vibrationPattern)
                .setAutoCancel(true)
                .setOngoing(false)
                .setContentIntent(viewPendingIntent)
                .setFullScreenIntent(fullScreenPendingIntent, true)
                .addAction(android.R.drawable.ic_menu_view, "VIEW ORDER", viewPendingIntent)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "DISMISS", dismissPendingIntent);

            try {
                NotificationManagerCompat.from(this).notify(NOTIFICATION_ID, builder.build());
                Log.i("ADMIN_BG_ALERT", "orderId=" + orderId + " notification_created=YES channel=" + CHANNEL_ID + " sound=ring.wav vibration=YES actions=VIEW_ORDER,DISMISS");
                Log.d(TAG, "Notification posted for background/killed state");
            } catch (SecurityException se) {
                Log.w(TAG, "POST_NOTIFICATIONS permission not granted yet: " + se.getMessage());
            } catch (Exception e) {
                Log.e(TAG, "NotificationManager notify error: " + e.getMessage());
            }
        }
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        Log.i("ADMIN_ALERT", "FCM onNewToken: " + token);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                try {
                    nm.deleteNotificationChannel("admin_order_alerts_v1");
                    nm.deleteNotificationChannel("order_alarms");
                    nm.deleteNotificationChannel("orders");
                } catch (Exception ignored) {}

                Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/raw/ring");
                AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "New Order Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Critical high-priority new order alerts with alarm sound and vibration");
                channel.setSound(soundUri, audioAttributes);
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[]{0, 1000, 500, 1000, 500, 1000});
                channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                channel.setBypassDnd(true);
                channel.enableLights(true);
                channel.setLightColor(0xFFFF6B35);

                nm.createNotificationChannel(channel);
            }
        }
    }

    public static boolean isAppInForeground(Context context) {
        try {
            ActivityManager.RunningAppProcessInfo appProcessInfo = new ActivityManager.RunningAppProcessInfo();
            ActivityManager.getMyMemoryState(appProcessInfo);
            return appProcessInfo.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND ||
                   appProcessInfo.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE ||
                   appProcessInfo.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND_SERVICE;
        } catch (Exception e) {
            return false;
        }
    }
}
`;
      fs.writeFileSync(path.join(javaDir, 'OrderMessagingService.java'), messagingServiceJavaContent);

      return config;
    },
  ]);
};

const withOrderAlertNative = (config) => {
  config = withCustomAndroidManifest(config);
  config = withNativeFiles(config);
  return config;
};

module.exports = createRunOncePlugin(withOrderAlertNative, PKG_NAME, PKG_VERSION);
