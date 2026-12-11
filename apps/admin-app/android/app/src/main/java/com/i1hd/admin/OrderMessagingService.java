package com.i1hd.admin;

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

    private static final String TAG = "OrderMessagingService";
    public static final String CHANNEL_ID = "admin_order_alerts_v2";
    public static final int NOTIFICATION_ID = 202601;

    private static final java.util.concurrent.ConcurrentHashMap<String, Long> processedOrders = new java.util.concurrent.ConcurrentHashMap<>();

    private static boolean isDuplicate(String orderId) {
        if (orderId == null || orderId.isEmpty()) return false;
        long now = System.currentTimeMillis();
        Long lastSeen = processedOrders.get(orderId);
        if (lastSeen != null && (now - lastSeen) < 12000) { // 12-second debounce for duplicate delivery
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
        Log.i("ADMIN_ALERT", "ADMIN_ALERT_HANDLE_INTENT: action=" + (intent != null ? intent.getAction() : "null"));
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
            Log.i("ADMIN_ALERT", "Duplicate order alert suppressed for orderId=" + orderId);
            return;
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

        Log.i("ADMIN_ALERT", "ADMIN_ALERT_FCM_RECEIVED: messageId=" + messageId + " orderId=" + orderId + " isForeground=" + isForeground);
        Log.i("ADMIN_BG_ALERT", "orderId=" + orderId + " token=REGISTERED messageId=" + messageId + " appState=" + (isForeground ? "FOREGROUND" : "BACKGROUND") + " service_received=YES");

        // 1. Acquire short PARTIAL_WAKE_LOCK to keep CPU awake during FCM message handling (5s timeout)
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                PowerManager.WakeLock wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "i1hd:order_alarm_fcm_wakelock"
                );
                wakeLock.acquire(5000);
                Log.i("ADMIN_ALERT", "PARTIAL_WAKE_LOCK_ACQUIRED");
            } catch (Exception e) {
                Log.w(TAG, "Failed to acquire PARTIAL_WAKE_LOCK: " + e.getMessage());
            }
        }

        // 2. Direct Hardware Vibration (supplemental to NotificationChannel)
        long[] vibrationPattern = new long[]{0, 1000, 500, 1000, 500, 1000};
        try {
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vibrator = vm.getDefaultVibrator();
                }
            }
            if (vibrator == null) {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }

            if (vibrator != null && vibrator.hasVibrator()) {
                AudioAttributes vibeAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    VibrationEffect effect = VibrationEffect.createWaveform(vibrationPattern, -1);
                    vibrator.vibrate(effect, vibeAttributes);
                } else {
                    vibrator.vibrate(vibrationPattern, -1);
                }
                Log.i("ADMIN_ALERT", "ADMIN_ALERT_VIBRATION_STARTED: DIRECT_HARDWARE_VIBRATION_TRIGGERED");
            }
        } catch (Exception ve) {
            Log.w(TAG, "Direct hardware vibration error: " + ve.getMessage());
        }

        // 3. Ensure Notification Channel with AudioAttributes.USAGE_ALARM and ring.wav sound
        createNotificationChannel(this);
        Log.i("ADMIN_ALERT", "ADMIN_ALERT_SOUND_STARTED: NOTIFICATION_CHANNEL_CONFIGURED_WITH_RING");

        int notifId = (orderId != null && !orderId.isEmpty()) ? Math.abs(orderId.hashCode()) : NOTIFICATION_ID;

        // 4. Build Intent for OrderAlarmActivity (full-screen modal intent)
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

        Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/raw/ring");

        // 5. PendingIntent for [ VIEW ORDER ] / Content Tap -> Opens MainActivity with exact orderId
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

        // 6. PendingIntent for [ DISMISS / SILENCE ] -> Cancels notification & stops vibration
        Intent dismissIntent = new Intent(this, NotificationDismissReceiver.class);
        dismissIntent.putExtra("notificationId", notifId);
        PendingIntent dismissPendingIntent = PendingIntent.getBroadcast(
            this,
            (int) (System.currentTimeMillis() & 0xfffffff) + 2,
            dismissIntent,
            pendingFlags
        );

        // 7. Native Notification Builder: Sound, Vibration, High-Priority Heads-Up Banner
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

        // ALWAYS post the native system notification for guaranteed sound + heads-up
        try {
            NotificationManagerCompat.from(this).notify(notifId, builder.build());
            Log.i("ADMIN_ALERT", "ADMIN_ALERT_NOTIFICATION_CREATED: orderId=" + orderId + " notifId=" + notifId + " channel=" + CHANNEL_ID);
            Log.i("ADMIN_BG_ALERT", "orderId=" + orderId + " notifId=" + notifId + " notification_created=YES channel=" + CHANNEL_ID + " sound=ring.wav vibration=YES actions=VIEW_ORDER,DISMISS");
        } catch (SecurityException se) {
            Log.w(TAG, "POST_NOTIFICATIONS permission not granted: " + se.getMessage());
        } catch (Exception e) {
            Log.e(TAG, "NotificationManager notify error: " + e.getMessage());
        }

        // 8. If app is currently in Foreground, also launch full-screen OrderAlarmActivity directly
        if (isForeground) {
            try {
                startActivity(alarmIntent);
                Log.i("ADMIN_ALERT", "ORDER_ALARM_ACTIVITY_START_REQUESTED (Foreground direct launch)");
            } catch (Exception e) {
                Log.e(TAG, "Direct startActivity notice: " + e.getMessage());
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
        Log.i("ADMIN_ALERT", "FCM onNewToken: " + token);
        try {
            android.content.SharedPreferences prefs = getSharedPreferences("i1hd_admin_prefs", Context.MODE_PRIVATE);
            prefs.edit().putString("fcm_token", token).apply();
        } catch (Exception ignored) {}
    }

    public static void createNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && context != null) {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                try {
                    nm.deleteNotificationChannel("admin_order_alerts_v1");
                } catch (Exception ignored) {}

                Uri soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/raw/ring");
                AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                long[] vibrationPattern = new long[]{0, 1000, 500, 1000, 500, 1000};

                // Primary channel: admin_order_alerts_v2
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "New Order Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Critical high-priority new order alerts with alarm sound and vibration");
                channel.setSound(soundUri, audioAttributes);
                channel.enableVibration(true);
                channel.setVibrationPattern(vibrationPattern);
                channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
                channel.setBypassDnd(true);
                channel.enableLights(true);
                channel.setLightColor(0xFFFF6B35);
                nm.createNotificationChannel(channel);

                // Alias channel: orders (for any fallback compatibility)
                NotificationChannel ordersAlias = new NotificationChannel(
                    "orders",
                    "Orders",
                    NotificationManager.IMPORTANCE_HIGH
                );
                ordersAlias.setDescription("Order alerts and notifications");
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

