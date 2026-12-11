<div align="center">

<img src="packages/shared/assets/logo.png" alt="NammaMayur Logo" width="110" />

# NammaMayur

**Multi-App Hyperlocal Delivery, On-Demand Mobility & Real-Time Operations Platform**

[![Expo SDK 53](https://img.shields.io/badge/Expo-53-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native 0.79](https://img.shields.io/badge/React%20Native-0.79.2-61DAFB?style=for-the-badge&logo=react&logoColor=111111)](https://reactnative.dev/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Cloud%20%26%20Functions-FFCA28?style=for-the-badge&logo=firebase&logoColor=111111)](https://firebase.google.com/)
[![Node.js 20](https://img.shields.io/badge/Node.js-20%20LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Android](https://img.shields.io/badge/Android-Native%20Kotlin%20%26%20Java-3DDC84?style=for-the-badge&logo=android&logoColor=111111)](https://developer.android.com/)
[![Google Maps](https://img.shields.io/badge/Google%20Maps-Android%20%26%20JS%20SDK-4285F4?style=for-the-badge&logo=googlemaps&logoColor=white)](https://developers.google.com/maps)

---

### Explore NammaMayur

[![Download on Google Play](https://img.shields.io/badge/Customer%20App-Download%20on%20Google%20Play-01875F?style=for-the-badge&logo=googleplay&logoColor=white)](https://play.google.com/store/apps/details?id=com.i1hd.user&hl=en)
&nbsp;
[![Visit Official Website](https://img.shields.io/badge/Web%20Portal-Visit%20Official%20Website-1A73E8?style=for-the-badge&logo=googlechrome&logoColor=white)](https://nammamayur.in/)

<sub>Public availability covers the **Customer App** on Google Play and the official website; the **Rider** and **Admin** apps are internal operations clients.</sub>

---

[Overview](#project-overview) • [Applications](#applications) • [Tech Stack](#technology-stack) • [Architecture](#architecture-overview) • [Screenshots](#application-screenshots) • [Setup](#installation--development) • [Environment](#environment-configuration) • [Disclaimer](#security--portfolio-disclaimer)

</div>

> [!NOTE]
> **Sanitized Portfolio Repository:** This public repository showcases the architecture and source code of the NammaMayur multi-app platform. All live API keys, Firebase project identifiers, signing keystores, PII, database exports, and operational deployment scripts have been removed or replaced with template placeholders.

---

## Project Overview

**NammaMayur** is an end-to-end hyperlocal commerce and mobility ecosystem built as a unified npm workspace monorepo targeting **Android** and **Web**. It coordinates customers, merchants, fleet riders, and dispatch operators across **six service verticals** backed by a shared domain package (`packages/shared`), Firebase Cloud Functions, and declarative security rules.

| Vertical Code | Service Line | Core Workflow |
| :--- | :--- | :--- |
| `FOOD_ORDER` | **Food Delivery** | Restaurant discovery, menu customization, cart checkout, and live delivery tracking |
| `SHOP_ORDER` | **Local Retail Shops** | Neighborhood storefront browsing, inventory checks, and local merchant fulfillment |
| `MEAT_AND_EGGS` | **Meat & Eggs Storefront** | Dedicated category catalog with specialized fulfillment flow |
| `GROCERY_REQUEST` | **Custom Grocery Shopper** | Free-form item requests with admin price quoting and customer confirmation |
| `PICKUP_DROP` | **Parcel & Courier Drop** | Dual-coordinate point-to-point pickup/drop logistics with OTP handover |
| `RIDE_BOOKING` | **On-Demand Ride Mobility** | Multi-vehicle fare calculation, dispatch matching, and trip lifecycle tracking |

---

## Applications

Each client runs independently on web and Android while sharing domain state machines, billing logic, and UI primitives from `@fooddelivery/shared`.

### 1. Customer App (`apps/user-app`)
*Consumer storefront, ride booking, live tracking, and account management.*

- 🔐 **Dual Authentication:** Firebase Phone OTP verification alongside PBKDF2 PIN login and recovery powered by Cloud Functions (`functions/index.js`).
- 🗺️ **Interactive Maps & Geocoding:** Google Maps Android/JS SDK pin selector with multi-provider reverse geocoding fallback (OpenStreetMap Nominatim, BigDataCloud, Photon) and saved addresses.
- 🧾 **Unified Cart & Immutable Billing:** Dynamic distance/delivery fees, surcharges, coupon validation, and server-verified billing snapshots (`billingService.js`).
- 💳 **Checkout & Handover Security:** Cash on Delivery (COD) and Manual UPI QR proof-of-payment uploads to Cloud Storage, paired with 4-digit handover OTP verification.
- 🔔 **Real-Time Tracking & Compliance:** Live order timelines, in-app notification banners, push token registration, and Play-compliant in-app account deletion.

---

### 2. Rider Fleet App (`apps/rider-app`)
*Dedicated courier and driver dispatch companion for active field operations.*

- 🛵 **Real-Time Job Lifecycle:** Instant assignment acceptance and enforced status transitions (`accepted` → `preparing` → `picked_up` → `out_for_delivery` → OTP-verified completion via `verifyOrderOtp`).
- 🚨 **Native Android Urgent Alerts:** Custom Java `FirebaseMessagingService` (`OrderMessagingService.java`), `OrderAlarmActivity.java`, `RiderFcmModule.java`, and `NotificationDismissReceiver.java` engineered to surface incoming assignment notifications reliably.
- 📍 **Location & Navigation Support:** Foreground/background coordinate publishing to Realtime Database and direct pickup/drop route handoff.
- 💰 **Earnings & Cash Reconciliation:** Trip/delivery history, earnings breakdown, and rider cash-settlement tracking (`riderSettlementService.js`).

---

### 3. Admin Control Center (`apps/admin-app`)
*Operations console for live dispatch, merchant catalog management, and pricing rules.*

- 🛡️ **Role-Based Access Control:** Granular Super Admin and Operations operator permissions enforced via `rbacService.js` and Firestore rules.
- 📊 **Live Dispatch & Quote Engine:** Real-time order queue supervision, manual/assisted rider assignment, and custom grocery quote pricing.
- ⚙️ **Dynamic Billing & Fare Engines:** Per-vertical fee, commission, and surcharge tuning (`billingConfigs`), vehicle fare matrices (`taxiSettings`), and payment method toggles (`paymentSettings`).
- 🏪 **Catalog, Campaigns & Analytics:** Storefront hours/availability controls, catalog CRUD, promotional banners/coupons, FCM broadcast alerts (`AdminFcmModule.java`), audit logging, and operational exports (`reportService.js`).

---

## Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend & Mobile** | React `19`, React Native `0.79.2`, Expo SDK `53`, Expo Router `~5.0.7`, `@gorhom/bottom-sheet`, `react-native-reanimated` |
| **Native Android & Alerts** | Gradle, Kotlin (`MainActivity.kt`, `MainApplication.kt`), Java native FCM modules (`FirebaseMessagingService`, `OrderAlarmActivity`) |
| **Backend & Cloud** | Firebase Cloud Functions (2nd Gen, Node.js `20`, `firebase-admin`), Cloud Firestore, Realtime Database, Cloud Storage, Firebase Auth, FCM, Hosting |
| **Maps & Geolocation** | Google Maps Android SDK (`react-native-maps`), Google Maps JS SDK (`places`, `geometry`), `expo-location`, Nominatim / BigDataCloud / Photon |
| **Email & Tooling** | Nodemailer `6` (Brevo / Resend / SendGrid / SMTP transport in `functions/emailTransport.js`), npm workspaces |

---

## Architecture Overview

### Monorepo Structure

```text
NammaMayur/
├── apps/
│   ├── user-app/          # Customer Android & Web app (port 8081)
│   ├── rider-app/         # Rider Fleet app + native Android FCM alert modules (port 8083)
│   └── admin-app/         # Admin Control Center + analytics console (port 8082)
├── packages/
│   └── shared/            # 48 domain services, billing/fare engines, state machine & shared UI
├── functions/             # Firebase Cloud Functions (PBKDF2 PIN auth, FCM push triggers, email dispatch)
├── public/                # Static legal & account-deletion web pages for Play compliance
├── docs/images/           # Portfolio screenshots folder & capture checklist
├── firestore.rules        # Declarative Firestore RBAC & state-transition rules (sanitized)
├── database.rules.json    # Realtime Database GPS telemetry rules (sanitized)
└── storage.rules          # Cloud Storage access policies (sanitized)
```

### System Data Flow

```mermaid
graph TD
    subgraph Clients["Client Applications (Android & Web)"]
        U["Customer App (apps/user-app)"]
        R["Rider Fleet App (apps/rider-app)"]
        A["Admin Control Center (apps/admin-app)"]
    end

    subgraph Shared["Shared Domain Layer (packages/shared)"]
        OS["Order & Ride State Machine"]
        BS["Billing & Taxi Fare Engines"]
        NS["Notification & Dispatch Helpers"]
    end

    subgraph Cloud["Firebase & Cloud Infrastructure"]
        AUTH["Firebase Auth + PBKDF2 Functions"]
        FS["Cloud Firestore (Orders, Catalog, RBAC)"]
        RTDB["Realtime Database (Rider GPS Telemetry)"]
        ST["Cloud Storage (Catalog & Payment Proofs)"]
        FCM["Firebase Cloud Messaging"]
    end

    U --> Shared
    R --> Shared
    A --> Shared
    Shared --> AUTH
    Shared --> FS
    Shared --> RTDB
    Shared --> ST
    FS --> FCM
    FCM --> U
    FCM --> R
    FCM --> A
```

---

## Application Screenshots

> [!TIP]
> Genuine sanitized UI screenshots have not yet been committed to this showcase. Follow the guide in [docs/images/README.md](docs/images/README.md) to capture demo screenshots cleanly and drop them into `docs/images/`.

| Surface | Planned File | Scope When Populated |
| :--- | :--- | :--- |
| **Customer Home & Catalog** | `docs/images/customer-home.png` | Service verticals, storefront discovery, and promotional banners |
| **Customer Live Tracking** | `docs/images/customer-tracking.png` | Google Maps pickup/drop pin picker and real-time status timeline |
| **Rider Dispatch Alert** | `docs/images/rider-dispatch.png` | Incoming job assignment, route details, and OTP handover flow |
| **Admin Control Center** | `docs/images/admin-dashboard.png` | Live order queue, rider assignment, and dynamic billing configuration |

---

## Installation & Development

### Prerequisites

- **Node.js** `20.x` LTS and **npm**
- **Android Studio** / Android SDK & **JDK 17+** *(required only for native Android builds)*
- **Firebase CLI** (`npm install -g firebase-tools`) *(optional, for local emulators or deploying to your own Firebase project)*

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/PallaviJadar/NammaMayur.git
cd NammaMayur
npm install
```

### 2. Run Web Development Servers

```bash
# Customer App (http://localhost:8081)
npm run user-app

# Admin Control Center (http://localhost:8082)
npm run admin-app

# Rider Fleet App (http://localhost:8083)
npm run rider-app
```

### 3. Build Android Debug APKs

After providing your own `google-services.json` and `MAPS_API_KEY`:

```bash
cd apps/user-app/android
./gradlew assembleDevDebug
```

*(Replace `apps/user-app` with `apps/rider-app` or `apps/admin-app` to build the other clients.)*

---

## Environment Configuration

Copy the included templates before starting local services or Android builds:

1. **Client Environment Variables:**
   ```bash
   cp .env.example .env
   ```
   Populate your own Firebase Web (`EXPO_PUBLIC_FIREBASE_*`) and Google Maps (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `MAPS_API_KEY`) keys in `.env`.
2. **Cloud Functions Environment:**
   Configure `EMAIL_PROVIDER`, `EMAIL_API_KEY`, and `EMAIL_FROM` in `functions/.env` (see `.env.example`) for transactional email transport.
3. **Android Firebase Config:**
   Download `google-services.json` from your Firebase Console using `apps/<app>/android/app/google-services.example.json` as a structural reference, and place it inside `apps/<app>/android/app/`.
4. **Android Maps Key:**
   Provide `MAPS_API_KEY` via `android/local.properties` or build environment variables.

---

## Security & Portfolio Disclaimer

- This repository is published strictly for **software engineering portfolio demonstration** covering multi-app Expo/React Native monorepo design, Firebase Cloud Functions, declarative security rules, and native Android FCM integration.
- All production Firebase project IDs, API keys, OAuth/signing keystores, user data, database backups, and commercial contact details (`your-firebase-project-id`, `example.com`) have been omitted or sanitized.
- No production user counts, order volumes, ratings, or app download metrics are published or implied here.
- Attaching your own Firebase project, Google Maps billing account, and signing certificates is required to run live backend or Android release builds.
