package com.i1hd.rider;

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
        Log.i("RIDER_ALERT", "NotificationDismissReceiver onReceive notificationId=" + notificationId);
        try {
            NotificationManagerCompat.from(context).cancel(notificationId);
        } catch (Exception e) {
            Log.w(TAG, "Failed to cancel notification: " + e.getMessage());
        }
        try {
            OrderMessagingService.stopDirectAlertAudio();
            OrderMessagingService.stopDirectAlertVibration();
        } catch (Exception ignored) {}
        try {
            Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null) {
                vibrator.cancel();
            }
        } catch (Exception ignored) {}
    }
}
