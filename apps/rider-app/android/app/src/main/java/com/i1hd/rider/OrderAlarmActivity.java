package com.i1hd.rider;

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
import android.os.VibratorManager;
import android.util.Log;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

import androidx.core.app.NotificationManagerCompat;

public class OrderAlarmActivity extends Activity {

    private static final String TAG = "RiderOrderAlarmActivity";
    private Handler timeoutHandler;
    private Runnable timeoutRunnable;

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;

    private String currentOrderId = "N/A";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 1. Keep screen on and display over lock screen using modern and legacy APIs
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }

        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );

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
        Log.i("RIDER_ALERT", "OrderAlarmActivity onCreate orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis() + " windowFlags=" + getWindow().getAttributes().flags + " screenState=" + isScreenInteractive);

        // 3. Start Continuous Alarm Sound and Vibration until Rider interacts
        startAlarmAudioAndVibration();

        // 4. Safety auto-timeout (60 seconds)
        setupAutoTimeout();
    }

    private void startAlarmAudioAndVibration() {
        try {
            // 1. Maximize Alarm Stream Volume & Continuous Audio Looping
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                try {
                    int maxVol = am.getStreamMaxVolume(android.media.AudioManager.STREAM_ALARM);
                    am.setStreamVolume(android.media.AudioManager.STREAM_ALARM, maxVol, 0);
                } catch (Exception ignored) {}
            }

            int soundResId = getResources().getIdentifier("ring", "raw", getPackageName());
            if (soundResId != 0) {
                mediaPlayer = MediaPlayer.create(this, soundResId);
                if (mediaPlayer != null) {
                    AudioAttributes audioAttributes = new AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                        .build();
                    mediaPlayer.setAudioAttributes(audioAttributes);
                    mediaPlayer.setVolume(1.0f, 1.0f);
                    mediaPlayer.setLooping(true);
                    mediaPlayer.start();
                    Log.i("RIDER_ALERT", "OrderAlarmActivity continuous alarm audio LOOPING started at MAX volume");
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "MediaPlayer start error: " + e.getMessage());
        }

        try {
            // 2. High-Intensity Continuous Vibration Looping (repeating index 0 with 255 max amplitude)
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
                long[] pattern = new long[]{0, 1000, 200, 1000, 200, 1000};
                int[] amplitudes = new int[]{0, 255, 0, 255, 0, 255};
                AudioAttributes vibeAttributes = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                    .build();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && vibrator.hasAmplitudeControl()) {
                    VibrationEffect effect = VibrationEffect.createWaveform(pattern, amplitudes, 0);
                    vibrator.vibrate(effect, vibeAttributes);
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    VibrationEffect effect = VibrationEffect.createWaveform(pattern, 0);
                    vibrator.vibrate(effect, vibeAttributes);
                } else {
                    vibrator.vibrate(pattern, 0);
                }
                Log.i("RIDER_ALERT", "OrderAlarmActivity continuous MAX vibration LOOPING started");
            }
        } catch (Exception e) {
            Log.w(TAG, "Vibrator start error: " + e.getMessage());
        }
    }

    private void stopAlarmAudioAndVibration() {
        try {
            OrderMessagingService.stopDirectAlertAudio();
            OrderMessagingService.stopDirectAlertVibration();
        } catch (Exception ignored) {}

        try {
            if (mediaPlayer != null) {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
                mediaPlayer = null;
                Log.i("RIDER_ALERT", "OrderAlarmActivity alarm audio STOPPED");
            }
        } catch (Exception ignored) {}

        try {
            if (vibrator != null) {
                vibrator.cancel();
                Log.i("RIDER_ALERT", "OrderAlarmActivity vibration STOPPED");
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onStart() {
        super.onStart();
        Log.i("RIDER_ALERT", "OrderAlarmActivity onStart orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onResume() {
        super.onResume();
        Log.i("RIDER_ALERT", "OrderAlarmActivity onResume orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        Log.i("RIDER_ALERT", "OrderAlarmActivity onWindowFocusChanged=" + hasFocus + " WINDOW_FOCUS=" + hasFocus + " orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getStringExtra("orderId") != null) {
            currentOrderId = intent.getStringExtra("orderId");
        }
        handleIntentData(intent);
        startAlarmAudioAndVibration();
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
                    String idToShow = (displayId != null && !displayId.isEmpty()) ? displayId : (currentOrderId != null && !currentOrderId.equals("N/A") ? currentOrderId : "New Delivery");
                    sb.append("Order #").append(idToShow);
                    if (totalAmount != null && !totalAmount.isEmpty()) {
                        sb.append(" • ₹").append(totalAmount);
                    }
                }
                if (customerName != null && !customerName.isEmpty()) {
                    sb.append("\nCustomer: ").append(customerName);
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
                    Log.i("RIDER_ALERT", "ACTION: ACCEPT clicked for orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
                    stopAlarmAudioAndVibration();
                    clearTimeout();
                    cancelSystemNotification();
                    try {
                        Class<?> mainActivityClass = Class.forName(getPackageName() + ".MainActivity");
                        Intent mainIntent = new Intent(OrderAlarmActivity.this, mainActivityClass);
                        final String finalOrderId = (currentOrderId != null && !currentOrderId.equals("N/A") && !currentOrderId.isEmpty()) ? currentOrderId : orderId;
                        if (finalOrderId != null && !finalOrderId.isEmpty()) {
                            mainIntent.putExtra("orderId", finalOrderId);
                            mainIntent.putExtra("role", role != null ? role : "RIDER");
                            mainIntent.setData(Uri.parse("your-firebase-rider-site://active-delivery?orderId=" + finalOrderId));
                        }
                        mainIntent.addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK |
                            Intent.FLAG_ACTIVITY_CLEAR_TOP |
                            Intent.FLAG_ACTIVITY_SINGLE_TOP |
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
                    Log.i("RIDER_ALERT", "ACTION: DISMISS clicked for orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
                    stopAlarmAudioAndVibration();
                    clearTimeout();
                    cancelSystemNotification();
                    finish();
                });
            }
        }
    }

    private void setupAutoTimeout() {
        clearTimeout();
        timeoutHandler = new Handler(Looper.getMainLooper());
        timeoutRunnable = () -> {
            Log.i("RIDER_ALERT", "ACTION: TIMEOUT 60s reached for orderId=" + currentOrderId);
            stopAlarmAudioAndVibration();
            finish();
        };
        timeoutHandler.postDelayed(timeoutRunnable, 60000);
    }

    private void clearTimeout() {
        if (timeoutHandler != null && timeoutRunnable != null) {
            timeoutHandler.removeCallbacks(timeoutRunnable);
            timeoutRunnable = null;
        }
    }

    private void cancelSystemNotification() {
        try {
            int notifId = (currentOrderId != null && !currentOrderId.equals("N/A") && !currentOrderId.isEmpty())
                ? Math.abs(currentOrderId.hashCode())
                : OrderMessagingService.NOTIFICATION_ID;
            NotificationManagerCompat.from(this).cancel(notifId);
            NotificationManagerCompat.from(this).cancel(OrderMessagingService.NOTIFICATION_ID);
        } catch (Exception e) {
            Log.w(TAG, "cancelSystemNotification error: " + e.getMessage());
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        Log.i("RIDER_ALERT", "OrderAlarmActivity onPause orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onStop() {
        super.onStop();
        Log.i("RIDER_ALERT", "OrderAlarmActivity onStop orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
    }

    @Override
    protected void onDestroy() {
        Log.i("RIDER_ALERT", "OrderAlarmActivity onDestroy orderId=" + currentOrderId + " pkg=" + getPackageName() + " time=" + System.currentTimeMillis());
        stopAlarmAudioAndVibration();
        clearTimeout();
        super.onDestroy();
    }
}
