# Real Device Manual QA Runbook: NammaMayur 2026

## Overview
This runbook provides comprehensive, physical real-device testing procedures for NammaMayur on Android hardware.

---

## 1. CUSTOMER DEVICE CHECKLIST (`com.nammamayur.user`)

- [ ] **1. APK Installation**: Install release APK via `adb install` or EAS internal distribution link.
- [ ] **2. Clean Launch**: Launch app from home screen launcher. Splash screen displays smoothly with `#FF6B35` branding.
- [ ] **3. Phone/PIN Authentication**: Enter mobile number, verify OTP, and establish authenticated session.
- [ ] **4. Location Permission**: Accept fine/coarse GPS permission prompt when prompted.
- [ ] **5. Notification Permission**: Grant Android notification permission (`POST_NOTIFICATIONS`).
- [ ] **6. Home Screen Navigation**: Verify service category grid loads with all 6 services visible.
- [ ] **7. Chicken & Mutton Selection**: Tap `🥩 Chicken & Mutton`. Verify screen header and store listing load.
- [ ] **8. Merchant Selection**: Select an active verified meat vendor.
- [ ] **9. Product Customization**: Select a fresh chicken/mutton item. Choose:
  - Cut: `Biryani Cut` / `Curry Cut` / `Boneless`
  - Skin: `With Skin` / `Without Skin`
- [ ] **10. Special Packaging**: Add item to cart. Toggle Special Insulated Packaging fee (`₹20`). Verify line item adds to calculation.
- [ ] **11. Cart Quantity Controls**: Test `+` and `-` quantity updates. Verify zero removes item.
- [ ] **12. Checkout & Payment**: Choose UPI or COD (Cash on Delivery).
- [ ] **13. Order Submission**: Tap "Place Order". Verify generated Order ID starts with `#MEAT...`.
- [ ] **14. Pre-Acceptance Cancellation**: On a test order, tap "Cancel Order" while in `pending_admin_review`. Verify order cancels cleanly.
- [ ] **15. Cancellation Lockout Check**: On an accepted/preparing order, verify "Cancel Order" button is hidden/disabled.
- [ ] **16. Realtime Tracking HUD**: Verify order transitions dynamically: `preparing` → `rider_assigned` → `picked_up` → `out_for_delivery`.
- [ ] **17. 4-Digit Handover OTP**: Confirm 4-digit OTP is shown to customer. Provide OTP to delivery partner upon arrival.
- [ ] **18. Order History**: Confirm delivered order moves to History tab with frozen `billingSnapshot`.

---

## 2. ADMIN DEVICE CHECKLIST (`com.nammamayur.admin`)

- [ ] **1. Installation & Login**: Launch Admin App and authenticate with staff credentials (`admin@example.com`).
- [ ] **2. Live Order Audio Alert**: Verify audible alert (`1 EVENT = 1 SOUND`) sounds when new order arrives.
- [ ] **3. Chicken & Mutton Queue**: Verify incoming `#MEAT...` order appears in the New Review tab under the `🥩 Chicken & Mutton` filter.
- [ ] **4. Order Card Inspection**: Verify item cut preference, skin preference, and packaging fee line items display clearly.
- [ ] **5. Order Acceptance**: Tap "Accept Order" to transition status to `preparing`.
- [ ] **6. Fast Dispatch**: Assign active rider directly from the order card.
- [ ] **7. Store Operating Hours Override**:
  - Set test merchant to `FORCE_CLOSE`. Confirm Customer App shows store as closed.
  - Set test merchant to `FORCE_OPEN`. Confirm ordering resumes immediately.
- [ ] **8. Product Stock & Disable**: Toggle product availability to disabled. Verify customer cart rejects checkout.
- [ ] **9. Service Payment Controls**: Toggle COD for `meat_eggs` OFF. Confirm customer cannot select COD for Chicken & Mutton while Food COD remains active.
- [ ] **10. Cancellation Propagation**: Cancel an active order from Admin. Verify rider and customer apps update in realtime.

---

## 3. RIDER DEVICE CHECKLIST (`com.nammamayur.rider`)

- [ ] **1. Installation & Login**: Launch Rider App, grant background location and notification permissions, and go ONLINE.
- [ ] **2. Assignment Alert**: Receive "🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT" push alert and modal.
- [ ] **3. Order Inspection**: Review vendor address, pickup instructions, cut/skin details, and packaging requirements.
- [ ] **4. Accept Assignment**: Tap "Accept Delivery". Confirm status updates across Admin and Customer apps.
- [ ] **5. Navigation**: Tap "Navigate to Store" to launch external GPS maps to merchant coordinates.
- [ ] **6. Confirm Pickup**: Tap "Confirm Items Picked Up" to transition order to `picked_up`.
- [ ] **7. Out for Delivery**: Start delivery transit. Confirm customer receives live delivery update.
- [ ] **8. Wrong OTP Test (Lockout)**: Enter incorrect OTP 5 times. Verify app locks out further attempts and marks OTP locked.
- [ ] **9. Valid Handover OTP**: Enter correct customer 4-digit OTP. Tap "Verify & Complete Delivery".
- [ ] **10. Payout Settlement**: Confirm delivery fee is credited to rider wallet balance and background GPS watcher stops.

---

## 4. MULTI-DEVICE SIMULATION SCENARIO

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (Device 1)
    actor Admin as Admin (Device 2)
    actor Rider as Rider (Device 3)

    Customer->>Admin: Places #MEAT order (with Cut, Skin & Packaging)
    Admin->>Admin: Receives Audio Alert & Accepts Order
    Admin->>Rider: Fast Dispatch Assignment
    Rider->>Rider: Receives Push Notification & Accepts
    Rider->>Admin: Confirms Pickup at Vendor
    Rider->>Customer: Out for Delivery Transit
    Customer->>Customer: Receives Out For Delivery Alert & Views OTP
    Customer->>Rider: Gives 4-Digit OTP
    Rider->>Rider: Submits OTP & Completes Delivery
    Rider->>Admin: Settle Order (Status: Delivered)
    Rider->>Customer: Settle Order (Status: Completed)
```

---

## 5. NETWORK INTERRUPTION & OFFLINE RESILIENCE

1. **Wi-Fi / Mobile Data Toggle**: During checkout or live tracking, toggle Airplane mode ON for 5 seconds, then OFF.
   - Verify Firestore SDK reconnects automatically without throwing unhandled promise rejections.
   - Verify no duplicate orders, notifications, or billing line items are produced.
2. **App Background / Foreground**: Move app to background during delivery. Return to foreground.
   - Verify realtime snapshot state re-synchronizes seamlessly.
