package com.i1hd.rider;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.google.firebase.messaging.FirebaseMessaging;

public class RiderFcmModule extends ReactContextBaseJavaModule {
    private static final String TAG = "RiderFcmModule";
    private static final String PREFS_NAME = "i1hd_rider_prefs";
    private static final String PREF_FCM_TOKEN = "fcm_token";

    public RiderFcmModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @NonNull
    @Override
    public String getName() {
        return "RiderFcmModule";
    }

    @ReactMethod
    public void getFcmToken(Promise promise) {
        try {
            FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(task -> {
                    if (task.isSuccessful() && task.getResult() != null) {
                        String token = task.getResult();
                        Log.i(TAG, "Native FCM token retrieved: " + (token.length() > 12 ? token.substring(0, 12) + "..." : token));

                        try {
                            SharedPreferences prefs = getReactApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                            prefs.edit().putString(PREF_FCM_TOKEN, token).apply();
                        } catch (Exception ignored) {}

                        promise.resolve(token);
                    } else {
                        Log.w(TAG, "FirebaseMessaging.getInstance().getToken() task failed", task.getException());
                        try {
                            SharedPreferences prefs = getReactApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                            String cached = prefs.getString(PREF_FCM_TOKEN, null);
                            if (cached != null && !cached.isEmpty()) {
                                promise.resolve(cached);
                                return;
                            }
                        } catch (Exception ignored) {}

                        promise.reject("FCM_TOKEN_FAILED", task.getException() != null ? task.getException().getMessage() : "Failed to obtain FCM token");
                    }
                });
        } catch (Exception e) {
            Log.e(TAG, "getFcmToken error: " + e.getMessage());
            promise.reject("FCM_TOKEN_EXCEPTION", e.getMessage());
        }
    }
}
