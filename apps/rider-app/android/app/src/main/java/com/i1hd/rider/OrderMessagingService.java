package com.i1hd.rider;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class OrderMessagingService extends FirebaseMessagingService {

    private static final String TAG = "RiderOrderMessagingService";
    public static final String CHANNEL_ID = "rider_order_alerts_v2";
    public static final int NOTIFICATION_ID = 202602;

    private static final java.util.concurrent.ConcurrentHashMap<String, Long> processedOrders = new java.util.concurrent.ConcurrentHashMap<>();

    private static boolean isDuplicate(String orderId) {
        if (orderId == null || orderId.isEmpty()) return false;
        long now = System.currentTimeMillis();
        Long lastSeen = processedOrders.get(orderId);
        if (lastSeen != null && (now - lastSeen) < 12000) { // 12-second debounce
            return true;
        }
        processedOrders.put(orderId, now);
        if (processedOrders.size() > 60) {
            processedOrders.entrySet().removeIf(entry -> (now - entry.getValue()) > 120000);
        }
        return false;
    }

    @Override
    public void handleIntent(Intent intent) {
        Log.i("RIDER_ALERT", "RIDER_ALERT_HANDLE_INTENT: action=" + (intent != null ? intent.getAction() : "null"));
        super.handleIntent(intent);
    }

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

        if (orderId != null && isDuplicate(orderId)) {
            Log.i("RIDER_ALERT", "Duplicate order alert suppressed for orderId=" + orderId);
            return;
        }

        String displayId = data.get("displayId");
        String customerName = data.get("customerName");
        String totalAmount = data.get("totalAmount");
        String serviceType = data.get("serviceType");
        String title = data.get("title");
        String details = data.get("body");

        if (title == null || title.isEmpty()) {
            title = "🛵 NEW DELIVERY ASSIGNED!";
        }
        if (details == null || details.isEmpty()) {
            String idToShow = (displayId != null && !displayId.isEmpty()) ? displayId : (orderId != null ? orderId : "New Delivery");
            String amtToShow = (totalAmount != null && !totalAmount.isEmpty()) ? " • ₹" + totalAmount : "";
            details = "Order #" + idToShow + amtToShow + " assigned to you.";
        }

        boolean isForeground = isAppInForeground(this);

        Log.i("RIDER_ALERT", "RIDER_ALERT_FCM_RECEIVED: messageId=" + messageId + " orderId=" + orderId + " isForeground=" + isForeground);
        Log.i("RIDER_BG_ALERT", "orderId=" + orderId + " token=REGISTERED messageId=" + messageId + " appState=" + (isForeground ? "FOREGROUND" : "BACKGROUND") + " service_received=YES");

        // 1. Acquire SCREEN_BRIGHT_WAKE_LOCK to wake screen up and keep CPU awake (15s timeout)
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                PowerManager.WakeLock wakeLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                    "i1hd_rider:screen_wakeup_wakelock"
                );
                wakeLock.acquire(15000);
                Log.i("RIDER_ALERT", "SCREEN_BRIGHT_WAKE_LOCK_ACQUIRED (Screen turned ON)");
            } catch (Exception e) {
                Log.w(TAG, "Failed to acquire SCREEN_BRIGHT_WAKE_LOCK: " + e.getMessage());
            }
        }

        // 2. Direct Hardware Continuous Looping Vibration (Max 255 intensity)
        startDirectAlertVibration(this);

        // 3. Direct Background Audio Playback at 100% Alarm Stream Volume
        startDirectAlertAudio(this);

        // 4. Ensure Notification Channel with AudioAttributes.USAGE_ALARM and ring.wav
        createNotificationChannel(this);
        Log.i("RIDER_ALERT", "RIDER_ALERT_SOUND_STARTED: NOTIFICATION_CHANNEL_CONFIGURED_WITH_RING");

        int notifId = (orderId != null && !orderId.isEmpty()) ? Math.abs(orderId.hashCode()) : NOTIFICATION_ID;

        // 5. Build Intent for OrderAlarmActivity (Full-screen popup modal)
        Intent alarmIntent = new Intent(this, OrderAlarmActivity.class);
        if (orderId != null) alarmIntent.putExtra("orderId", orderId);
        if (displayId != null) alarmIntent.putExtra("displayId", displayId);
        if (customerName != null) alarmIntent.putExtra("customerName", customerName);
        if (totalAmount != null) alarmIntent.putExtra("totalAmount", totalAmount);
        if (serviceType != null) alarmIntent.putExtra("serviceType", serviceType);
        alarmIntent.putExtra("title", title);
        alarmIntent.putExtra("details", details);
        alarmIntent.putExtra("role", "RIDER");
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

        Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/raw/ring");
        long[] vibrationPattern = new long[]{0, 1000, 500, 1000, 500, 1000};

        // 6. PendingIntent for [ VIEW DELIVERY ] / Content Tap -> Opens MainActivity
        Intent viewIntent = new Intent(this, MainActivity.class);
        viewIntent.setAction(Intent.ACTION_VIEW);
        if (orderId != null && !orderId.isEmpty()) {
            viewIntent.putExtra("orderId", orderId);
            viewIntent.putExtra("displayId", displayId);
            viewIntent.putExtra("role", "RIDER");
            viewIntent.setData(Uri.parse("your-firebase-rider-site://active-delivery?orderId=" + orderId));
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

        // 7. PendingIntent for [ DISMISS / SILENCE ] -> Cancels notification & stops vibration + audio
        Intent dismissIntent = new Intent(this, NotificationDismissReceiver.class);
        dismissIntent.putExtra("notificationId", notifId);
        PendingIntent dismissPendingIntent = PendingIntent.getBroadcast(
            this,
            (int) (System.currentTimeMillis() & 0xfffffff) + 2,
            dismissIntent,
            pendingFlags
        );

        // 8. Native Notification Builder (Heads-up + Full-screen intent)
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
            .addAction(android.R.drawable.ic_menu_view, "VIEW DELIVERY", viewPendingIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "DISMISS", dismissPendingIntent);

        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
            Log.i("RIDER_ALERT", "RIDER_ALERT_NOTIFICATION_CREATED: orderId=" + orderId + " notifId=" + notifId + " channel=" + CHANNEL_ID);
            Log.i("RIDER_BG_ALERT", "orderId=" + orderId + " notifId=" + notifId + " notification_created=YES channel=" + CHANNEL_ID + " sound=ring.wav vibration=YES actions=VIEW_ORDER,DISMISS");
        } catch (SecurityException se) {
            Log.w(TAG, "POST_NOTIFICATIONS permission not granted: " + se.getMessage());
        } catch (Exception e) {
            Log.e(TAG, "NotificationManager notify error: " + e.getMessage());
        }

        // 9. Launch full-screen OrderAlarmActivity directly (Over lock screen / background)
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                android.app.ActivityOptions options = android.app.ActivityOptions.makeBasic();
                options.setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
                fullScreenPendingIntent.send(this, 0, null, null, null, null, options.toBundle());
                Log.i("RIDER_ALERT", "ORDER_ALARM_ACTIVITY_PENDING_INTENT_SENT (Background allowed)");
            } else {
                fullScreenPendingIntent.send();
                Log.i("RIDER_ALERT", "ORDER_ALARM_ACTIVITY_PENDING_INTENT_SENT");
            }
        } catch (Exception e) {
            try {
                startActivity(alarmIntent);
                Log.i("RIDER_ALERT", "ORDER_ALARM_ACTIVITY_START_REQUESTED (Direct startActivity fallback)");
            } catch (Exception e2) {
                Log.e(TAG, "Direct startActivity notice: " + e2.getMessage());
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel(this);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        Log.i("RIDER_ALERT", "FCM onNewToken: " + token);
        try {
            android.content.SharedPreferences prefs = getSharedPreferences("i1hd_rider_prefs", Context.MODE_PRIVATE);
            prefs.edit().putString("fcm_token", token).apply();
        } catch (Exception ignored) {}
    }

    public static void createNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && context != null) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                try {
                    nm.deleteNotificationChannel("rider_order_alerts_v1");
                } catch (Exception ignored) {}

                Uri soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/raw/ring");
                AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                long[] vibrationPattern = new long[]{0, 1000, 500, 1000, 500, 1000};

                // Primary channel: rider_order_alerts_v2
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "New Delivery Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Critical high-priority new delivery alerts with alarm sound and vibration");
                channel.setSound(soundUri, audioAttributes);
                channel.enableVibration(true);
                channel.setVibrationPattern(vibrationPattern);
                channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                channel.setBypassDnd(true);
                channel.enableLights(true);
                channel.setLightColor(0xFFFF6B35);
                nm.createNotificationChannel(channel);

                // Alias channel: orders
                NotificationChannel ordersAlias = new NotificationChannel(
                    "orders",
                    "Orders",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ordersAlias.setDescription("Delivery alerts and notifications");
                ordersAlias.setSound(soundUri, audioAttributes);
                ordersAlias.enableVibration(true);
                ordersAlias.setVibrationPattern(vibrationPattern);
                ordersAlias.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                ordersAlias.setBypassDnd(true);
                ordersAlias.enableLights(true);
                ordersAlias.setLightColor(0xFFFF6B35);
                nm.createNotificationChannel(ordersAlias);
            }
        }
    }

    private static MediaPlayer backgroundMediaPlayer = null;

    public static synchronized void startDirectAlertAudio(Context context) {
        try {
            stopDirectAlertAudio();
            if (context == null) return;
            android.media.AudioManager am = (android.media.AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                try {
                    int maxVol = am.getStreamMaxVolume(android.media.AudioManager.STREAM_ALARM);
                    am.setStreamVolume(android.media.AudioManager.STREAM_ALARM, maxVol, 0);
                } catch (Exception ignored) {}
            }

            int soundResId = context.getResources().getIdentifier("ring", "raw", context.getPackageName());
            if (soundResId != 0) {
                backgroundMediaPlayer = MediaPlayer.create(context.getApplicationContext(), soundResId);
                if (backgroundMediaPlayer != null) {
                    AudioAttributes audioAttributes = new AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                        .build();
                    backgroundMediaPlayer.setAudioAttributes(audioAttributes);
                    backgroundMediaPlayer.setLooping(true);
                    backgroundMediaPlayer.start();
                    Log.i("RIDER_ALERT", "DIRECT_BACKGROUND_MEDIA_PLAYER_STARTED at MAX volume");
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "startDirectAlertAudio error: " + e.getMessage());
        }
    }

    public static synchronized void stopDirectAlertAudio() {
        try {
            if (backgroundMediaPlayer != null) {
                if (backgroundMediaPlayer.isPlaying()) {
                    backgroundMediaPlayer.stop();
                }
                backgroundMediaPlayer.release();
                backgroundMediaPlayer = null;
                Log.i("RIDER_ALERT", "DIRECT_BACKGROUND_MEDIA_PLAYER_STOPPED");
            }
        } catch (Exception ignored) {}
    }

    private static Vibrator backgroundVibrator = null;

    public static synchronized void startDirectAlertVibration(Context context) {
        try {
            stopDirectAlertVibration();
            if (context == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    backgroundVibrator = vm.getDefaultVibrator();
                }
            }
            if (backgroundVibrator == null) {
                backgroundVibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }

            if (backgroundVibrator != null && backgroundVibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 1000, 200, 1000, 200, 1000};
                int[] amplitudes = new int[]{0, 255, 0, 255, 0, 255};
                AudioAttributes vibeAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && backgroundVibrator.hasAmplitudeControl()) {
                    VibrationEffect effect = VibrationEffect.createWaveform(pattern, amplitudes, 0);
                    backgroundVibrator.vibrate(effect, vibeAttributes);
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    VibrationEffect effect = VibrationEffect.createWaveform(pattern, 0);
                    backgroundVibrator.vibrate(effect, vibeAttributes);
                } else {
                    backgroundVibrator.vibrate(pattern, 0);
                }
                Log.i("RIDER_ALERT", "DIRECT_BACKGROUND_VIBRATION_STARTED in continuous loop");
            }
        } catch (Exception e) {
            Log.w(TAG, "startDirectAlertVibration error: " + e.getMessage());
        }
    }

    public static synchronized void stopDirectAlertVibration() {
        try {
            if (backgroundVibrator != null) {
                backgroundVibrator.cancel();
                backgroundVibrator = null;
                Log.i("RIDER_ALERT", "DIRECT_BACKGROUND_VIBRATION_STOPPED");
            }
        } catch (Exception ignored) {}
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
