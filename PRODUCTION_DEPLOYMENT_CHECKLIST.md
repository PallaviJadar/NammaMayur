# Production Deployment Checklist & Release Runbook

## Platform Details
- **Project**: NammaMayur / I1HD-2026
- **Firebase Project**: `your-firebase-project-id`
- **Realtime Database**: `https://your-firebase-project-id-default-rtdb.firebaseio.com`
- **Storage Bucket**: `your-firebase-project-id.firebasestorage.app`

---

## 1. PRE-DEPLOYMENT VERIFICATION CHECKLIST

- [x] **1. Security Rules Audit**: `firestore.rules`, `storage.rules`, and `database.rules.json` compile cleanly with 0 syntax errors.
- [x] **2. Authoritative Billing Snapshots**: `billingSnapshot` immutable freezing confirmed on all orders.
- [x] **3. Service Isolation Matrix**: 6 canonical services (`FOOD_ORDER`, `SHOP_ORDER`, `GROCERY_REQUEST`, `RIDE_BOOKING`, `PICKUP_DROP`, `MEAT_AND_EGGS`) maintain strict boundary separation.
- [x] **4. Payment Method Toggles**: Service-specific payment controls (`paymentSettings/*`) verified in real time.
- [x] **5. Handover OTP Lockout**: 5-attempt brute-force protection verified on rider delivery completion.
- [x] **6. Require-Cycle Decoupling**: Decoupled `auditService.js` prevents circular require chains between `notificationService` and `adminService`.
- [x] **7. Zero Secret Exposure**: Zero private keys or service account credentials found in frontend code.
- [x] **8. Android App Packages**: Standardized package identifiers configured:
  - Customer App: `com.nammamayur.user` (Scheme: `nammamayur`)
  - Admin App: `com.nammamayur.admin` (Scheme: `your-firebase-admin-site`)
  - Rider App: `com.nammamayur.rider` (Scheme: `your-firebase-rider-site`)

---

## 2. PRODUCTION ANDROID BUILD COMMANDS

### A. Customer App
```bash
cd apps/user-app
# For internal distribution / device testing APK:
eas build --platform android --profile preview

# For Google Play Store production AAB:
eas build --platform android --profile production
```

### B. Admin App
```bash
cd apps/admin-app
# For internal distribution / staff APK:
eas build --platform android --profile preview
```

### C. Rider App
```bash
cd apps/rider-app
# For fleet distribution / rider APK:
eas build --platform android --profile preview
```

---

## 3. POST-DEPLOYMENT SMOKE TESTS

1. **Staff Sign-in**: Log in as `admin@example.com`. Check dashboard metrics.
2. **Order Placement**: Place an order from Customer app. Verify `#MEAT...` ID.
3. **Dispatch & Delivery**: Fast dispatch to rider. Perform OTP handover and verify settlement.
4. **Offline Resilience**: Verify network disconnect/reconnect does not corrupt state.

---

## 4. ROLLBACK CONSIDERATIONS

1. **Frontend App Rollback**: EAS Update allows instant over-the-air (OTA) rollback to the previous channel update:
   ```bash
   eas update:rollback --channel production
   ```
2. **Firebase Rules Rollback**: Firestore and Storage rules versions can be restored directly via Firebase CLI:
   ```bash
   firebase deploy --only firestore:rules,storage
   ```
3. **Feature Flag Emergency Pause**: If immediate operational pause is needed, toggle `emergencyPlatformPause: true` in `systemSettings/feature_flags` from Admin.
