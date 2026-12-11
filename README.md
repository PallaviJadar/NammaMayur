# NammaMayur — Multi-App Hyperlocal Delivery & Mobility Platform

> **Portfolio Showcase Notice:** This public repository contains a sanitized portfolio version of a multi-application hyperlocal delivery and on-demand ride-hailing platform. All production credentials, private Firebase identifiers, live contact details, signing keystores, database exports, and operational deployment scripts have been removed or replaced with placeholders.

---

## Project Overview

**NammaMayur** is an end-to-end, cross-platform hyperlocal commerce and mobility ecosystem built as a unified JavaScript/React Native monorepo supporting Web and Android clients. It coordinates **Customers**, **Merchants/Restaurants**, **Fleet Riders/Drivers**, and **Admin Dispatch Operators** in real time across six integrated service verticals:

1. **Food Delivery** (`FOOD_ORDER`) — Restaurant discovery, menus, cart, checkout, and live delivery tracking
2. **Local Retail Shops** (`SHOP_ORDER`) — Storefront browsing, inventory checks, and local merchant fulfillment
3. **Meat & Eggs Direct Storefront** (`MEAT_AND_EGGS`) — Dedicated category catalog and checkout workflow
4. **Custom Grocery & Personal Shopper** (`GROCERY_REQUEST`) — Custom item requests with admin price confirmation
5. **Point-to-Point Parcel Delivery** (`PICKUP_DROP`) — Dual-coordinate pickup/drop logistics with handover OTP
6. **On-Demand Taxi & Auto Mobility** (`RIDE_BOOKING`) — Multi-vehicle fare calculation, dispatch, and trip lifecycle

---

## Main Features

### 1. Customer App (`apps/user-app`)
- **Dual Authentication:** Firebase Phone OTP verification alongside PBKDF2 PIN login and recovery via Cloud Functions (`functions/index.js`).
- **Interactive Maps & Geolocation:** Google Maps Android SDK / Maps JS SDK interactive pin picker with multi-provider reverse geocoding fallback (OpenStreetMap Nominatim, BigDataCloud, Photon) and saved addresses.
- **Unified Cart & Immutable Billing:** Dynamic delivery fees, surcharges, coupon redemption, and server-verified billing snapshots (`billingService.js`).
- **Checkout & Handover Security:** Cash on Delivery (COD) and Manual UPI QR payment proof upload via Firebase Storage, plus 4-digit handover OTP verification.
- **Real-Time Tracking & Notifications:** Live order timeline updates, in-app notification banners, push token registration, and Play-compliant in-app account deletion.

### 2. Rider Fleet App (`apps/rider-app`)
- **Real-Time Dispatch & Fulfillment:** Job acceptance, step-by-step status transitions (`accepted` → `preparing` → `picked_up` → `out_for_delivery`), and OTP-verified handover (`verifyOrderOtp`).
- **Native Android Alerting:** Custom Java `FirebaseMessagingService` (`OrderMessagingService.java`) and lock-screen alert activity (`OrderAlarmActivity.java`) for urgent incoming assignments.
- **Earnings & Settlements:** Delivery history, earnings breakdown, and rider cash-settlement tracking (`riderSettlementService.js`).

### 3. Admin Operations Center (`apps/admin-app`)
- **Role-Based Access Control (RBAC):** Fine-grained Super Admin & Operations dashboards (`rbacService.js`).
- **Live Dispatch & Order Lifecycle:** Real-time order queue monitoring, manual/automated rider assignment, and grocery quote fulfillment.
- **Dynamic Configuration Engines:** Per-service billing/commission/surcharge configuration (`billingConfigs`), taxi fare matrix (`taxiSettings`), and real-time payment method toggles (`paymentSettings`).
- **Merchants, Catalog & Campaigns:** Storefront hours/status management, catalog CRUD, promotional banners/coupons, broadcast notifications, analytics reporting (`reportService.js`), and audit logging.

---

## Technology Stack

- **Frontend / Mobile:** React `19`, React Native `0.79.2`, Expo SDK `53` (Expo Router), TypeScript/JavaScript
- **Native Android:** Gradle, Kotlin (`MainActivity.kt` / `MainApplication.kt`), Java native modules (`FirebaseMessagingService`, `FcmModule`)
- **Backend & Cloud:** Firebase Cloud Functions (2nd Gen, Node.js 20), Cloud Firestore, Firebase Realtime Database, Firebase Authentication, Cloud Storage, Firebase Cloud Messaging (FCM), Firebase Hosting
- **Maps & Location:** Google Maps Android SDK (`react-native-maps`), Google Maps JavaScript SDK (`places`, `geometry`), `expo-location`, Nominatim / BigDataCloud / Photon geocoding
- **Transactional Email:** Nodemailer with pluggable Brevo / Resend / SendGrid / SMTP transport (`functions/emailTransport.js`)

---

## Architecture Overview

```text
I1HD / NammaMayur Monorepo
├── apps/
│   ├── user-app/          # Customer mobile & web application (Expo Router + Android native)
│   ├── rider-app/         # Rider/Driver fleet app (Android native FCM alert modules)
│   └── admin-app/         # Operations Control Center & Analytics (Web + Android)
├── packages/
│   └── shared/            # 48 shared domain services, billing engine, state machine & UI components
├── functions/             # Firebase Cloud Functions (Auth PBKDF2 PINs, FCM push triggers, email dispatch)
├── public/                # Static legal & account deletion web pages
├── firestore.rules        # Declarative Firestore RBAC & state-transition rules (sanitized)
├── database.rules.json    # Realtime Database GPS telemetry rules (sanitized)
└── storage.rules          # Cloud Storage access policies (sanitized)
```

```mermaid
graph TD
    subgraph Clients
        U["Customer App (Web & Android)"]
        R["Rider Fleet App (Web & Android)"]
        A["Admin Control Center (Web & Android)"]
    end

    subgraph Shared["Shared Domain Layer (packages/shared)"]
        OS["Order & Ride State Machine"]
        BS["Billing & Fare Engines"]
        NS["Notification & Dispatch Services"]
    end

    subgraph Backend["Firebase & Cloud Services"]
        AUTH["Firebase Auth + PBKDF2 Cloud Functions"]
        FS["Cloud Firestore (Orders, Catalog, RBAC)"]
        RTDB["Realtime Database (Rider GPS Telemetry)"]
        ST["Cloud Storage (Catalog & Proof Media)"]
        FCM["Firebase Cloud Messaging"]
    end

    U & R & A --> Shared
    Shared --> AUTH & FS & RTDB & ST
    FS --> FCM
    FCM --> U & R & A
```

---

## Application Screenshots

> *Add sanitized demo screenshots from a local/emulator environment below before showcasing:*

| Customer App | Rider Fleet App | Admin Control Center |
| :---: | :---: | :---: |
| ![Customer App Home](docs/screenshots/customer-home-placeholder.png) | ![Rider Dispatch Screen](docs/screenshots/rider-dispatch-placeholder.png) | ![Admin Dashboard](docs/screenshots/admin-dashboard-placeholder.png) |
| *Home, Map Picker & Live Tracking* | *Incoming Assignment & OTP Handover* | *Orders, Fleet Dispatch & Billing Rules* |

---

## Installation Instructions

### Prerequisites
- **Node.js** `20.x` (LTS) and **npm**
- **Android Studio** / Android SDK & **JDK 17+** (required only for native Android builds)
- **Firebase CLI** (`npm install -g firebase-tools`) if running Firebase Emulators or deploying to your own project

### 1. Clone the Repository & Install Dependencies
```bash
git clone https://github.com/PallaviJadar/NammaMayur.git
cd NammaMayur
npm install
```

### 2. Configure Environment & Firebase Templates
1. Copy `.env.example` to `.env` (and configure your own Firebase Web/Maps keys):
   ```bash
   cp .env.example .env
   ```
2. If configuring Cloud Functions locally, copy `.env.example` to `functions/.env` and set your email provider variables (`EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`).
3. To build Android APKs/AABs, download your own `google-services.json` from your Firebase project (using `apps/<app>/android/app/google-services.example.json` as a schema reference) and place it in each app's `android/app/` directory.
4. Configure Android Maps key via `MAPS_API_KEY` in `android/local.properties` or environment variables.

---

## Development Setup

### Run Web Development Servers
```bash
# Customer App (http://localhost:8081)
npm run user-app

# Admin Operations App (http://localhost:8082)
npm run admin-app

# Rider Fleet App (http://localhost:8083)
npm run rider-app
```

### Run Android Native Debug Builds
```bash
cd apps/user-app/android
./gradlew assembleDevDebug
```
*(Same pattern applies to `apps/rider-app/android` and `apps/admin-app/android` after providing your own `google-services.json`.)*

---

## Disclaimer

This repository is published strictly as a **software engineering portfolio project** to demonstrate multi-app React Native / Expo monorepo architecture, Firebase Cloud Functions, declarative security rules, and native Android FCM integration.
- All production Firebase project IDs, API keys, service configurations, release keystores, user data, database backups, and commercial operational contact details have been stripped or replaced with generic placeholders (`your-firebase-project-id`, `example.com`, `merchant@upi`).
- No claims of production user volume, downloads, or commercial metrics are represented here; you must attach your own Firebase project and API keys to run live services.
