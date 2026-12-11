# I1HD / NammaMayur — Master Production Platform Architecture & Technical Reference

> **Document Type:** Master Technical Reference, Architecture Blueprint & Interview Preparation Guide  
> **Platform Name:** I1HD / NammaMayur Hyperlocal Multi-Service Ecosystem  
> **Target Release:** Production 2026  
> **Monorepo Version:** 1.0.0 (`@fooddelivery/monorepo`)  
> **Target Deployments:** Web (`https://your-portfolio-demo.web.app`), Android (`com.nammamayur.user`, `com.nammamayur.admin`, `com.nammamayur.rider`)  
> **Primary Backend:** Google Cloud Platform & Firebase (`your-firebase-project-id`)  

---

## TABLE OF CONTENTS

1. [Project Overview & Core Business Problem](#1-project-overview)
2. [Complete Application Ecosystem](#2-complete-application-ecosystem)
3. [Comprehensive Technology Stack](#3-technology-stack)
4. [Frontend Architecture & Monorepo Design](#4-frontend-architecture)
5. [User App End-to-End User Journeys](#5-user-app-complete-flow)
6. [Admin App Operations & Control Center](#6-admin-app)
7. [Rider App Fleet Logistics & Navigation Architecture](#7-rider-app)
8. [Order Lifecycle & State Machine Engine](#8-order-lifecycle)
9. [Database Architecture & Data Models](#9-database-architecture)
10. [Real-Time Synchronization Architecture](#10-real-time-architecture)
11. [Firebase Backend & Cloud Infrastructure](#11-firebase-architecture)
12. [Google Maps Architecture (Web & Android)](#12-google-maps-architecture)
13. [Location Picker Deep Technical Explanation](#13-location-picker-deep-explanation)
14. [Push Notification & Alert System](#14-notification-system)
15. [Security Architecture & Role-Based Access Control](#15-security-architecture)
16. [API Key & Credential Management Matrix](#16-api-key--secret-management)
17. [Android Native Architecture & Gradle Configuration](#17-android-architecture)
18. [Web Architecture & Responsive Bundling](#18-web-architecture)
19. [Storage & Media Pipeline](#19-storage-architecture)
20. [Hardware & Software Requirements](#20-hardware-requirements)
21. [Performance Optimizations & Resource Management](#21-performance--optimization)
22. [Scalability & Concurrency Analysis](#22-scalability)
23. [Cost Model & Resource Consumption](#23-cost--resource-model)
24. [Network & Offline Resilience](#24-network--offline-behavior)
25. [Testing Architecture & Automated Suites](#25-testing-architecture)
26. [Deployment Architecture & Production Runbook](#26-deployment-architecture)
27. [Environment Architecture & Configuration Matrix](#27-environment-architecture)
28. [Repository Directory Structure](#28-directory-structure)
29. [Critical Files & System Responsibilities](#29-important-files)
30. [Data Flow Diagrams](#30-complete-data-flow)
31. [Failure Modes & Recovery Strategies](#31-failure--recovery)
32. [Production Readiness Audit](#32-production-readiness)
33. [Technical Debt & Architectural Backlog](#33-technical-debt)
34. [Platform Limitations & Operational Boundaries](#34-current-limitations)
35. [Technical Interview Preparation (150+ Questions)](#35-interview-preparation)
36. [Project Walkthrough Script](#36-project-walkthrough-script)
37. ["Why Did You Choose This?" Architectural Rationales](#37-why-did-you-choose-this)
38. [Comprehensive Technical Glossary](#38-glossary)
39. [One-Page Executive Cheat Sheet](#39-final-one-page-cheat-sheet)
40. [Visual Documentation Index](#40-visual-documentation)

---

## 1. PROJECT OVERVIEW

### 1.1 Problem Statement
In Tier 2, Tier 3, and rural commercial clusters (such as the Rabkavi-Banhatti, Teradal, Mahalingpur, Mudhol, and Jamkhandi regions in Karnataka, India), tier-1 delivery and ride-hailing conglomerates (Swiggy, Zomato, Uber, Ola) provide limited or fragmented coverage. Rural towns feature unnumbered lanes, landmark-based navigation, informal local merchants, manual UPI payment preferences, and diverse local transit needs (auto-rickshaws, parcel delivery, grocery procurement).

**I1HD / NammaMayur** solves this challenge by providing a unified, real-time hyperlocal multi-service marketplace that integrates:
1. **Restaurant Food Delivery** (`FOOD_ORDER`)
2. **Local Merchant & Store Shopping** (`SHOP_ORDER`)
3. **Custom Grocery & Prescription Procurement** (`GROCERY_REQUEST`)
4. **On-Demand Taxi & Auto-Rickshaw Mobility** (`RIDE_BOOKING`)
5. **Point-to-Point Parcel Delivery** (`PICKUP_DROP`)
6. **Fresh Meat & Poultry Direct Storefront** (`MEAT_AND_EGGS`)

```mermaid
graph TD
    subgraph "Clients Layer"
        UA["Customer User App\n(Web & Android)"]
        AA["Admin Operations App\n(Web & Android)"]
        RA["Rider Fleet App\n(Web & Android)"]
    end

    subgraph "Backend Infrastructure (Firebase / GCP)"
        AUTH["Firebase Auth\n(Phone OTP + PBKDF2 PIN)"]
        FS["Cloud Firestore\n(Persistent Collections & RBAC)"]
        RTDB["Realtime Database\n(Telemetry & Fast GPS)"]
        CF["Cloud Functions 2nd Gen\n(Node.js 20 Microservices)"]
        ST["Firebase Storage\n(Media & Proof Uploads)"]
        FCM["Firebase Cloud Messaging\n(Push Notifications)"]
        HOST["Firebase Hosting\n(Global CDN Caching)"]
    end

    subgraph "External Cloud Services"
        GM["Google Maps Platform\n(JS SDK, Maps SDK, Geocoding API)"]
        BREVO["Transactional Email Engine\n(PIN Recovery & Verification)"]
    end

    UA -->|Orders, Bookings, Auth| AUTH
    UA -->|CRUD, Live Tracking| FS
    UA -->|Live Coordinates, Geocoding| GM
    UA -->|Custom Functions| CF

    AA -->|Live Management, Catalog, Pricing| FS
    AA -->|Audit, Dispatch, Reports| CF
    AA -->|Media Ingestion| ST

    RA -->|Location Telemetry (5s)| RTDB
    RA -->|Order State Updates, OTP| FS
    RA -->|External OS Intent Navigation| GM

    CF -->|Push Dispatches| FCM
    CF -->|Email OTP & Alerts| BREVO
    FCM -->|Notifications| UA & AA & RA
```

### 1.2 Target Stakeholders
1. **Consumers / Customers**: Residents ordering food, grocery, taxis, or parcel pickup via Mobile Web or Android native app.
2. **Merchants & Restaurants**: Local businesses listing dynamic catalogs, inventory, and pricing.
3. **Rider / Driver Fleet**: Independent contractors receiving broadcast deliveries, completing OTP handovers, and tracking payouts.
4. **Admin Operations**: Super administrators and operations staff managing dispatch, pricing algorithms, merchant settlements, campaigns, and platform audit logs.

### 1.3 Business Model & Value Proposition
- **Commission per Order**: Configurable percentage on merchant food and retail items.
- **Dynamic Surcharge Engine**: Distance-based base fees, per-km rates, night surcharges, bad-weather surcharges, and waiting fees configured through the centralized Admin Billing Control Center (`billingConfigs`).
- **Taxi Mobility Dispatch**: Dynamic kilometer-based vehicle tiers (Auto, Mini, Sedan, SUV) with in-ride waiting billing.
- **Direct Storefront Integration**: Zero-intermediary ordering for local meat and grocery shops.
- **Classified Ads & Merchant Promotions**: Banner ads, popup campaigns, and targeted marketing.

---

## 2. COMPLETE APPLICATION ECOSYSTEM

| Property | Customer User App | Admin Operations App | Rider Fleet App | Shared Package |
| :--- | :--- | :--- | :--- | :--- |
| **Package Path** | `apps/user-app` | `apps/admin-app` | `apps/rider-app` | `packages/shared` |
| **Monorepo Name** | `@fooddelivery/user-app` | `@fooddelivery/admin-app` | `@fooddelivery/rider-app` | `@fooddelivery/shared` |
| **Android Application ID** | `com.nammamayur.user` | `com.nammamayur.admin` | `com.nammamayur.rider` | N/A |
| **URL Schemes** | `nammamayur://` / `i1hd://` | `your-firebase-admin-site://` | `your-firebase-rider-site://` | N/A |
| **Production Web URL** | `https://your-portfolio-demo.web.app` | `https://your-firebase-admin-site.web.app` | `https://your-firebase-rider-site.web.app` | N/A |
| **Target Users** | Public consumers | Business owners & Ops staff | Delivery riders & Taxi drivers | Monorepo apps |
| **Primary Framework** | React Native 0.79 / Expo SDK 53 | React Native 0.79 / Expo SDK 53 | React Native 0.79 / Expo SDK 53 | ECMAScript 2022 |
| **Routing System** | Expo Router v5 (File-based) | Expo Router v5 (File-based) | Expo Router v5 (File-based) | Service layer |
| **Maps Integration** | Direct Google Maps JS SDK + Native `react-native-maps` | Google Maps JS SDK + Native `react-native-maps` | External OS Intent Navigation (`geo:`, Google Maps URL) | Geocoding service |
| **Auth Mechanism** | Phone Auth + Salted PBKDF2 4-digit PIN | Custom Auth Token + Email/Password + Role Claims | Email/Password + Driver status | Auth Service & Crypto |
| **Build Mechanism** | Metro Web Export / EAS Android | Metro Web Export / EAS Android | Metro Web Export / EAS Android | npm workspace |
| **Deployment Target** | Firebase Hosting (`hosting:user`) | Firebase Hosting (`hosting:admin`) | Firebase Hosting (`hosting:rider`) | Local workspace link |

---

## 3. TECHNOLOGY STACK

```mermaid
graph LR
    subgraph "Frontend & Client"
        RN["React Native 0.79"]
        EX["Expo SDK 53"]
        RNW["React Native Web 0.19"]
        ER["Expo Router v5"]
        REA["Reanimated v3"]
        VEC["@expo/vector-icons"]
    end

    subgraph "Backend & Cloud"
        NODE["Node.js 20 LTS"]
        CF2["Cloud Functions 2nd Gen"]
        FSA["Firebase Admin SDK 13"]
    end

    subgraph "Data & Realtime"
        CFS["Cloud Firestore"]
        FRT["Realtime Database"]
        FST["Cloud Storage"]
    end

    subgraph "Maps & Notifications"
        GMJS["Google Maps JS SDK v3"]
        RNM["react-native-maps 1.20"]
        FCMG["Firebase Cloud Messaging"]
        ENOT["expo-notifications"]
    end

    RN --- EX
    EX --- RNW
    RNW --- ER
    NODE --- CF2
    CF2 --- FSA
    FSA --- CFS
    FSA --- FRT
```

### 3.1 Detailed Technology Audit Matrix

#### 1. React Native & Expo SDK 53
- **What it is**: Cross-platform reactive framework compiling to native Android/iOS bytecode and Web DOM.
- **Why this project uses it**: Enables 95%+ code sharing across Customer, Admin, and Rider apps for both Android native builds and Web single-page applications.
- **Where used**: All 3 apps (`apps/user-app`, `apps/admin-app`, `apps/rider-app`).
- **Trade-offs**: Requires abstracting platform-specific modules (`.native.js` vs `.web.js`).
- **Alternative**: Flutter (requires Dart rewrite; weaker web ecosystem) or pure Web (no native Android APK/AAB).

#### 2. React Native Web
- **What it is**: High-performance translation layer converting React Native primitives (`<View>`, `<Text>`, `<TouchableOpacity>`) into semantic HTML5 (`<div>`, `<span>`, `<button>`).
- **Why this project uses it**: Allows a single codebase to serve desktop, mobile browser, and Android devices seamlessly.
- **Where used**: Web deployments for User, Admin, and Rider apps.

#### 3. Cloud Firestore
- **What it is**: Globally scalable NoSQL document database with ACID transactions and real-time document listeners (`onSnapshot`).
- **Why this project uses it**: Primary persistent database for orders, catalogs, profiles, billing configurations, and notifications.
- **Security**: Hardened via `firestore.rules` containing 17 fine-grained security sections.

#### 4. Firebase Realtime Database (RTDB)
- **What it is**: Ultra-low-latency WebSocket database optimized for JSON tree updates.
- **Why this project uses it**: Dedicated high-frequency location telemetry (`riderLocations`, `activeOrderLocations`, `activeRideLocations`) updating every 5–10 seconds without inflating Firestore document read/write costs.

#### 5. Google Maps Platform
- **What it is**: Authoritative mapping, geospatial rendering, and reverse geocoding APIs.
- **Web Implementation**: Direct Google Maps JavaScript SDK v3 with fixed pointer alignment, `map.getCenter()`, and `idle` event listeners.
- **Android Implementation**: `react-native-maps` backed by Google Play Services `PROVIDER_GOOGLE`.
- **Rider Implementation**: OS-level intent deep links to avoid native Maps API key overhead and battery consumption.

#### 6. PBKDF2 PIN Cryptographic Engine
- **What it is**: Password-Based Key Derivation Function 2 using SHA-256 HMAC and per-user unique cryptographic salts.
- **Why this project uses it**: Secures customer 4-digit PIN authentication (`customer_credentials`), ensuring plaintext PINs are never stored in the database.

---

## 4. FRONTEND ARCHITECTURE

```mermaid
graph TD
    subgraph "Presentation Layer"
        SC["Screen Components\n(app/*.js)"]
        SHC["Shared Components\n(GlobalHeader, LocationPicker, OrderAlert)"]
    end

    subgraph "State & Hook Layer"
        CC["CartContext\n(Multi-Service Cart State)"]
        AC["AuthContext\n(Session & Identity)"]
        LH["Custom Hooks\n(useLocation, useRealtimeOrder)"]
    end

    subgraph "Service Layer (@fooddelivery/shared)"
        OS["orderService.js\n(State Engine & Validation)"]
        GS["geocodingService.js\n(18-Component Parser)"]
        BS["billingService.js\n(Dynamic Surcharges)"]
        TS["taxiService.js\n(Mobility Dispatch)"]
        NS["notificationService.js\n(FCM Ingestion)"]
    end

    subgraph "Infrastructure & Data Access"
        FBC["firebaseConfig.js\n(Singleton Init)"]
        FSN["firestoreSanitizer.js\n(Undefined Stripping)"]
        CRU["cryptoUtils.js\n(PBKDF2 Hashing)"]
    end

    SC --> SHC
    SC --> CC & AC & LH
    CC & AC & LH --> OS & GS & BS & TS & NS
    OS & GS & BS & TS & NS --> FSN & CRU
    FSN & CRU --> FBC
```

### 4.1 Monorepo & Platform Separation (`.native.js` vs `.web.js`)
To maintain zero platform bloat and eliminate native library crashes on the browser, all platform-dependent components follow strict extension resolution:
- `LocationMapPickerModal.web.js`: Direct Google Maps JavaScript SDK, HTML5 canvas drag events, fixed needle overlay, and web iframe fallback.
- `LocationMapPickerModal.native.js`: React Native MapView (`PROVIDER_GOOGLE`), animated pin bounce, and native pan gesture listeners.
- `LocationMapPickerModal.js`: Universal bridge dynamically resolving the correct platform file at Metro bundling time.

### 4.2 User Action Lifecycle Workflow
$$\text{User Touch Event} \to \text{UI Event Handler} \to \text{Input Sanitization} \to \text{Service Layer Validation} \to \text{Firestore/RTDB Transaction} \to \text{Cloud Security Rules Verification} \to \text{Real-time Snapshot Trigger} \to \text{React Re-render}$$

---

## 5. USER APP COMPLETE FLOW

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (User App)
    participant UI as Cart / Checkout UI
    participant Service as orderService.js
    participant Billing as billingService.js
    participant DB as Cloud Firestore
    participant Admin as Admin Operations
    participant Rider as Rider Fleet

    Customer->>UI: Selects Items & Chooses Delivery Address
    Customer->>UI: Selects Payment Method (Cash / Manual UPI)
    UI->>Billing: calculateUniversalBill(items, serviceType, coords)
    Billing-->>UI: Authoritative Bill Breakdown & Snapshot
    Customer->>UI: Clicks "Place Order"
    UI->>Service: createOrder(orderPayload)
    Service->>DB: setDoc(/orders/{orderId}, payloadWithAudit)
    DB-->>Admin: Realtime onSnapshot listener alerts Admin
    Admin->>DB: Updates status to "accepted" & assigns Rider
    DB-->>Customer: Realtime tracking screen updates status
    DB-->>Rider: Fullscreen OrderAlertPopup triggers audio/vibration
    Rider->>DB: Accepts order -> Updates to "driver_assigned"
    Rider->>DB: Verifies Handover OTP upon delivery
    DB-->>Customer: Marks "delivered" -> Prompts Review modal
```

### 5.1 Service-Wise User Flow Matrix
1. **Food Delivery (`FOOD_ORDER`)**: Restaurant browsing $\to$ Veg/Non-Veg filtering $\to$ Add-on customization $\to$ Cart $\to$ Real-time tracking $\to$ OTP verification.
2. **Local Store Shopping (`SHOP_ORDER`)**: Merchant selection $\to$ Product catalog $\to$ Category browsing $\to$ Cart $\to$ Local shop delivery.
3. **Grocery Request (`GROCERY_REQUEST`)**: Custom text itemization OR prescription photo upload $\to$ Admin quote review $\to$ Rider purchase $\to$ Home delivery.
4. **On-Demand Taxi (`RIDE_BOOKING`)**: Map pickup/drop pin selection $\to$ Vehicle tier selection (Auto, Mini, Sedan) $\to$ Fare estimate $\to$ Driver match $\to$ Live ride tracking $\to$ In-ride waiting billing $\to$ Trip completion.
5. **Pickup & Drop (`PICKUP_DROP`)**: Sender & receiver address pin selection $\to$ Parcel category $\to$ Weight tier $\to$ Direct point-to-point courier delivery.
6. **Fresh Meat & Eggs (`MEAT_AND_EGGS`)**: Weight-based cutting options (Curry cut, Biryani cut, Boneless) $\to$ Freshness assurance $\to$ Express delivery.

---

## 6. ADMIN APP

```mermaid
graph TD
    subgraph "Admin Operations Control Center"
        DASH["Dashboard & Live Metrics"]
        ORD["Live Order Command Center\n(Ingestion, Review, Cancellation)"]
        DISP["Smart Dispatch Engine\n(Auto-Assign, Manual Driver Match)"]
        CAT["Catalog & Storefront Manager\n(Restaurants, Products, Categories)"]
        BILL["Billing & Pricing Control\n(Base fares, Surcharges, Tax, Night Rates)"]
        CAMP["Campaigns & Promotions\n(Banners, Popup Ads, Coupons)"]
        SETT["Rider Settlements & Payouts\n(Atomic Ledger, Cash Deductions)"]
        RBAC["RBAC & Admin Management\n(SUPER_ADMIN vs ADMIN)"]
    end

    DASH --> ORD & DISP & CAT & BILL & CAMP & SETT & RBAC
```

### 6.1 Role-Based Access Control (RBAC)
- **SUPER_ADMIN**: Full system access including creating/deleting administrator accounts, modifying platform billing configs, deleting users, and executing financial settlement overrides.
- **ADMIN**: Operations staff capable of accepting orders, assigning drivers, editing product catalogs, modifying operational hours, reviewing manual UPI receipts, and dispatching announcements.

---

## 7. RIDER APP

```mermaid
stateDiagram-v2
    [*] --> Offline
    Offline --> Online: Toggle Active Switch
    Online --> TelemetryActive: RTDB Beacon Running (5s)
    TelemetryActive --> OrderAlertReceived: Audio/Vibration Popup
    OrderAlertReceived --> DriverAccepted: Tap Accept (30s timeout)
    OrderAlertReceived --> Online: Dismiss / Timeout
    DriverAccepted --> ArrivedAtMerchant: Tap "Arrived at Pickup"
    ArrivedAtMerchant --> PickedUp: Items Verified
    PickedUp --> OutForDelivery: Navigation via OS Intent (Google Maps)
    OutForDelivery --> OTPVerification: Customer Handover
    OTPVerification --> DeliveryCompleted: 4-digit OTP Match
    DeliveryCompleted --> SettlementUpdated: Cash Collected / Wallet Updated
    SettlementUpdated --> Online: Ready for Next Order
```

### 7.1 Zero-API-Key Intent Navigation Architecture
Unlike the User App which renders interactive map canvasses, the Rider App delegates turn-by-turn driving navigation to the device's native mapping application:
```javascript
// Native OS Intent Deep Linking (packages/shared/utils/navigationHelper.js)
const url = Platform.select({
  ios: `maps://app?daddr=${lat},${lng}`,
  android: `google.navigation:q=${lat},${lng}&mode=d`,
  default: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
});
Linking.openURL(url);
```
- **Security Benefit**: Rider devices do not require Google Maps SDK API key storage.
- **Battery & Quota Benefit**: Zero Maps SDK rendering overhead; avoids commercial map tile charges during long driving sessions.

---

## 8. ORDER LIFECYCLE

```mermaid
stateDiagram-v2
    [*] --> placed: Customer Places Order
    placed --> pending_admin_review: Verification Required
    pending_admin_review --> accepted: Admin / Auto Accepts
    pending_admin_review --> cancelled: Customer Cancels (Pre-Acceptance)
    pending_admin_review --> rejected: Merchant / Admin Rejects
    accepted --> preparing: Kitchen / Shop Packing
    preparing --> ready: Packed & Ready
    ready --> pending_driver_assignment: Seeking Fleet
    pending_driver_assignment --> driver_assigned: Rider Matched
    driver_assigned --> driver_accepted: Rider Accepts
    driver_accepted --> driver_arriving: Heading to Pickup
    driver_arriving --> driver_arrived: At Merchant
    driver_arrived --> picked_up: Order Collected
    picked_up --> out_for_delivery: Transit to Customer
    out_for_delivery --> delivered: OTP Verified
    delivered --> [*]: Completed & Settled
    cancelled --> [*]: Terminal State
    rejected --> [*]: Terminal State
```

---

## 9. DATABASE ARCHITECTURE

```mermaid
erDiagram
    users ||--o{ addresses : has
    users ||--o{ orders : places
    users ||--o{ notifications : receives
    admins ||--o{ billingAuditLogs : audits
    merchants ||--o{ products : sells
    restaurants ||--o{ products : offers
    orders ||--|{ orderEvents : tracks
    orders ||--o| rider_settlements : generates
    riders ||--o{ rider_settlements : receives

    users {
        string uid PK
        string mobileNumber
        string fullName
        string role
        number wallet
        string status
    }

    customer_credentials {
        string uid PK
        string pinHash
        string salt
        string algorithm
    }

    orders {
        string id PK
        string customerId FK
        string riderId FK
        string serviceType
        string status
        number totalAmount
        string paymentMethod
        string paymentStatus
        string handoverOtp
        object billingSnapshot
        timestamp createdAt
    }

    taxiRides {
        string id PK
        string customerId FK
        string driverId FK
        string status
        object pickupCoordinates
        object dropCoordinates
        number estimatedFare
        number finalFare
    }

    billingConfigs {
        string configId PK
        string serviceType
        number basePrice
        number pricePerKm
        number minimumFare
        number nightSurchargeMultiplier
    }
```

### 9.1 Firestore Collections Reference

| Collection Path | Purpose | Read Permissions | Write Permissions | Subcollections |
| :--- | :--- | :--- | :--- | :--- |
| `/users/{uid}` | Customer profile, role, wallet | Owner & Admin | Owner & Admin | `/addresses`, `/pushTokens`, `/notifications` |
| `/customer_credentials/{uid}` | Salted PBKDF2 PIN verifiers | None (Cloud Functions only) | None (Cloud Functions only) | None |
| `/customer_rate_limits/{phone}` | Failed login rate-limiting | None (Cloud Functions only) | None (Cloud Functions only) | None |
| `/admins/{adminId}` | Staff & Super Admin profiles | Authenticated Admins | Super Admin only | None |
| `/riders/{riderId}` | Fleet rider registration & stats | Public read | Admin & Rider (stats only) | None |
| `/orders/{orderId}` | Food, store, parcel orders | Authenticated users | Strict State Machine (Rules) | `/events`, `/auditTrail` |
| `/taxiRides/{rideId}` | Taxi & auto trip dispatch | Authenticated users | Strict State Machine (Rules) | `/events`, `/auditTrail` |
| `/groceryRequests/{reqId}` | Custom shopping requests | Authenticated users | Admin, Rider, Customer | None |
| `/restaurants/{id}` | Verified restaurant catalog | Public read | Admin only | None |
| `/merchants/{id}` | Verified retail shops catalog | Public read | Admin only | None |
| `/products/{id}` | Food dishes & store items | Public read | Admin only | None |
| `/billingConfigs/{id}` | Dynamic pricing rules (6 services) | Public read | Admin only | None |
| `/rider_settlements/{id}` | Payout & cash collection ledgers | Admin & Rider | Admin only (Super Admin edit) | None |
| `/notifications/{id}` | Centralized alerts | Recipient & Admin | System / Admin / Owner | None |
| `/system_health/{id}` | Diagnostic health probes | Admin only | Admin only | None |

---

## 10. REAL-TIME ARCHITECTURE

### 10.1 Dual-Database Real-Time Engine
1. **Firestore `onSnapshot`**:
   - Manages stateful document synchronization for orders, restaurant operating hours, active campaigns, and notification feeds.
   - All client listeners register lifecycle cleanup inside React `useEffect` hooks:
   ```javascript
   useEffect(() => {
     const unsubscribe = onSnapshot(doc(db, 'orders', orderId), (snap) => {
       if (snap.exists()) setOrder(snap.data());
     });
     return () => unsubscribe(); // Strict memory leak & stale listener prevention
   }, [orderId]);
   ```
2. **Firebase Realtime Database (RTDB) Telemetry**:
   - Ingests high-frequency GPS coordinate broadcasts from active riders (`riderLocations/${riderId}`).
   - Streams coordinates directly to tracking maps on Customer and Admin dashboards.

---

## 11. FIREBASE ARCHITECTURE

```mermaid
graph TD
    subgraph "Firebase Production Project: your-firebase-project-id"
        FA["Firebase Authentication\n(Identity & JWT Claims)"]
        CFS["Cloud Firestore\n(Primary Document Storage)"]
        FRT["Realtime Database\n(asia-southeast1 RTDB)"]
        FST["Firebase Storage\n(your-firebase-project-id.firebasestorage.app)"]
        FCM["Firebase Cloud Messaging\n(Push Notification Delivery)"]
        HOST["Firebase Hosting\n(CDN Edge Distribution)"]
        GCF["Cloud Functions 2nd Gen\n(us-central1 Serverless Compute)"]
    end

    FA --- CFS & FRT & FST & GCF
    HOST --- FA
```

### 11.1 Cloud Functions (2nd Gen Serverless Microservices)
All backend functions run on Node.js 20 in `us-central1` with automated concurrency control:
1. `registerCustomerAccountWithPhone`: Authenticates phone token, hashes 4-digit PIN with salt, registers `/customer_credentials`, and creates customer profile.
2. `resetCustomerPinWithPhone`: Validates phone ownership and atomically updates salted PBKDF2 hash.
3. `checkCustomerAccountExists`: Pre-login account discovery verifying phone and email records.
4. `loginAdminWithCredentials`: Authenticates administrative credentials and issues scoped Custom Auth Tokens with `admin: true` and `super_admin: true` claims.
5. `clearCustomerTestAccounts`: Maintenance utility clearing test accounts while isolating live administrative and rider records.

---

## 12. GOOGLE MAPS ARCHITECTURE

```mermaid
graph TD
    subgraph "Web Application (Browser)"
        SDK["Google Maps JavaScript API v3\n(Dynamic Script Loader)"]
        MAP["google.maps.Map Instance\n(Authoritative Camera Center)"]
        PIN["Fixed Geometric Pin Needle\n(Screen Center 50%, 50%)"]
        IDLE["map.addListener('idle')\n(map.getCenter() Extraction)"]
        GEO["google.maps.Geocoder\n(Reverse Geocode + Scoring)"]
    end

    subgraph "Native Android App (APK/AAB)"
        RNM["react-native-maps 1.20\n(PROVIDER_GOOGLE)"]
        MAN["AndroidManifest.xml\n(${MAPS_API_KEY} Gradle Injection)"]
        GPS["expo-location\n(Native Hardware GPS)"]
    end

    subgraph "Rider Fleet Navigation"
        INT["Native OS Intent\n(google.navigation:q=lat,lng)"]
    end

    SDK --> MAP
    PIN -.->|Points to center| MAP
    MAP --> IDLE
    IDLE --> GEO

    MAN --> RNM
    GPS --> RNM

    INT -->|Opens external Google Maps App| GM_APP["Google Maps Android App"]
```

### 12.1 Web vs Native Android Security Separation
- **Web API Key (`EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY`)**: Restricted in Google Cloud Console by **HTTP Referrers** (`https://your-portfolio-demo.web.app/*`, `http://localhost:*`).
- **Android Native Maps API Key (`MAPS_API_KEY`)**: Restricted by **Android Package Name** (`com.nammamayur.user`) and **SHA-1 Certificate Fingerprint**. Injected dynamically at Gradle build time via `local.properties`—never committed to source control.

---

## 13. LOCATION PICKER DEEP EXPLANATION

```mermaid
sequenceDiagram
    autonumber
    actor User as Customer / User
    participant Canvas as Google Maps Canvas
    participant Controller as LocationMapPickerModal.web.js
    participant Seq as Monotonic Request Engine (latestReqIdRef)
    participant Geocoder as Google Reverse Geocoder
    participant UI as Bottom Address Panel

    User->>Canvas: Drags / Pans Map
    Controller->>UI: Clears stale address -> Displays "Resolving exact address..."
    Canvas->>Controller: 'idle' event fires -> queries map.getCenter()
    Controller->>Controller: Updates currentLat, currentLng immediately
    Controller->>Seq: Increments sequence counter (++latestReqIdRef.current)
    Controller->>Geocoder: Requests reverse geocode for (currentLat, currentLng)
    Note over Geocoder,Seq: In-flight delay (e.g. 150ms)
    Geocoder-->>Controller: Returns candidate array
    Controller->>Seq: Verifies reqId === latestReqIdRef.current
    alt Response is Fresh (Latest Request)
        Controller->>Controller: Scores candidates & selects richest result
        Controller->>UI: Displays formatted displayAddress & coordinates
    else Response is Stale (Older Request)
        Controller->>Controller: Discards out-of-order response (Zero stale bleeding)
    end
    User->>Controller: Clicks "PICK POINTER LOCATION"
    Controller-->>User: Returns 16-field authoritative payload
```

### 13.1 Authoritative 5 Real-Place Quick Location Chips

| Quick Landmark Chip | Exact Real Place Query | Target Coordinates | Camera Zoom | Landmark Verification |
| :--- | :--- | :---: | :---: | :--- |
| **Mayur Heights** | `"Mayur Heights, Main Road, Rabkavi Banhatti, Karnataka, India"` | `16.3478, 75.1234` | `18` (Building level) | Real commercial landmark; premise-level verification. |
| **Banhatti Bus Stand** | `"Banhatti Bus Stand, Rabkavi Banhatti, Karnataka, India"` | `16.3452, 75.1213` | `18` (Building level) | Central transit terminus; transit station resolution. |
| **Rabkavi Bus Stand** | `"Rabkavi Bus Stand, Rabkavi Banhatti, Karnataka, India"` | `16.3395, 75.1142` | `18` (Building level) | Regional transit terminus; transit station resolution. |
| **SRA College** | `"SRA College, Rabkavi Banhatti, Karnataka, India"` | `16.3512, 75.1294` | `18` (Building level) | Major educational campus; establishment resolution. |
| **Teradal Bus Stand** | `"Teradal Bus Stand, Teradal, Karnataka, India"` | `16.4948, 75.0503` | `18` (Building level) | Neighboring town hub; transit station resolution. |

### 13.2 Delivery Address Component Extraction (18 Google Types)
$$\text{Premise / House No} \to \text{Establishment / Landmark} \to \text{Route / Road} \to \text{Neighborhood} \to \text{Sublocality} \to \text{Locality} \to \text{District} \to \text{State} \to \text{Pincode}$$

---

## 14. NOTIFICATION SYSTEM

```mermaid
graph LR
    subgraph "Trigger Sources"
        ORD_CHG["Order State Change\n(Placed, Accepted, Out for Delivery)"]
        ADM_BRD["Admin Campaign Broadcast\n(Targeted / Global)"]
        RDR_ASG["Rider Assignment Alert\n(Audio/Vibration Alert)"]
    end

    subgraph "Dispatch Pipeline"
        NS["notificationService.js\n(Deduplication & Formatting)"]
        CF_NOT["Cloud Functions\n(FCM Token Matcher)"]
        FCM["Firebase Cloud Messaging (FCM v1)"]
    end

    subgraph "Target Clients"
        NOT_U["User App Push Notification"]
        NOT_A["Admin Sound & Toast Alert"]
        NOT_R["Rider Full-Screen Alert Popup"]
    end

    ORD_CHG & ADM_BRD & RDR_ASG --> NS
    NS --> CF_NOT --> FCM
    FCM --> NOT_U & NOT_A & NOT_R
```

---

## 15. SECURITY ARCHITECTURE

### 15.1 Production Security Checklist

- [x] **Zero Hardcoded Secrets**: All API keys, database credentials, and service accounts loaded via environment variables or Gradle properties.
- [x] **Firestore Rules Hardening**: 17 sections of declarative rules enforcing document ownership, admin roles, and immutable audit logs (`audit_logs`, `billingAuditLogs`, `rider_settlements`).
- [x] **Cloud Storage Access Isolation**: Private paths for customer prescriptions (`/grocery/{userId}/*`), profile photos, and payment screenshots (`/paymentProofs/{userId}/*`).
- [x] **Cryptographic PIN Storage**: Customer PINs hashed using salted PBKDF2 with SHA-256 (`customer_credentials`); client-side read/write is completely blocked (`allow read, write: if false`).
- [x] **Rider Handover OTP Brute-Force Protection**: Max 5 attempts before permanent delivery lockout requiring administrative intervention.
- [x] **API Key Restrictions**: Google Maps Web key locked by HTTP Referrers; Android key locked by SHA-1 certificate fingerprint.
- [x] **Rate Limiting Engine**: IP and phone-based rate limiting on sensitive authentication and OTP endpoints.

---

## 16. API KEY & SECRET MANAGEMENT

| Secret / Key Type | Associated Service | Target Application | Storage Location | Exposure Type | Production Restriction |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Firebase Web API Key** | Firebase Authentication / DB | User, Admin, Rider Web | `.env` / `firebaseConfig.js` | Public Client Key | Scoped to Firebase project services |
| **Google Maps Web Key** | Google Maps JavaScript SDK | User & Admin Web | `apps/user-app/.env` | Public Client Key | HTTP Referrer restricted (`your-portfolio-demo.web.app`) |
| **Google Maps Android Key** | Native Google Maps SDK | User & Admin Android | `local.properties` (Gradle) | Native Binary Meta-Data | Package name & SHA-1 fingerprint restricted |
| **Firebase Service Account** | Firebase Admin SDK | Cloud Functions 2nd Gen | Google Secret Manager / IAM | Private Server Secret | Never exposed to client apps |
| **Email SMTP / API Key** | Transactional Email (Brevo) | Cloud Functions / Server | Cloud Functions `.env` | Private Server Secret | Backend only |

---

## 17. ANDROID ARCHITECTURE

### 17.1 Gradle Multi-Project Configuration
- **Root Build Tool**: Gradle 8.13.2 with Kotlin Gradle Plugin and React Native Gradle Plugin.
- **Android SDK Targets**: `compileSdkVersion = 35`, `targetSdkVersion = 35`, `minSdkVersion = 24` (Android 7.0 Nougat and above).
- **Hermes JavaScript Engine**: Enabled by default with bytecode pre-compilation (`hermesCommand`) for sub-second startup times.
- **Flavor Dimensions**:
  - `dev`: `applicationIdSuffix = ".dev"`, labeled `"I1HD User Dev"`.
  - `prod`: `com.nammamayur.user`, labeled `"I1HD Customer"`.

---

## 18. WEB ARCHITECTURE

- **Metro Web Bundling**: Compiled via `npx expo export --platform web` producing minified single-page application artifacts in `dist_user_web`.
- **Firebase Global CDN Hosting**: Deployed to `your-portfolio-demo.web.app` with immutable asset caching (`Cache-Control: public, max-age=31536000, immutable`).
- **SPA URL Rewrites**: Configured in `firebase.json` routing all deep paths (`/taxi`, `/cart`, `/orders`, `/addresses`) to `/index.html`.

---

## 19. STORAGE ARCHITECTURE

```mermaid
graph TD
    subgraph "Firebase Cloud Storage (your-firebase-project-id.firebasestorage.app)"
        PUB["/merchants/*, /restaurants/*, /products/*\n(Public Catalog Assets)"]
        CAM["/banners/*, /popupAds/*, /offers/*\n(Public Marketing Media)"]
        CLS["/classifieds/*\n(Public Classified Images - <10MB)"]
        PRF["/users/{userId}/*, /riders/{riderId}/*\n(Private Profiles & Identity Docs)"]
        PAY["/paymentProofs/{userId}/*\n(Private Payment Proof Screenshots)"]
        GRO["/grocery/{userId}/*\n(Private Custom Lists & Prescriptions)"]
    end
```

---

## 20. HARDWARE & SOFTWARE REQUIREMENTS

### 20.1 Developer Workstation Requirements
- **CPU**: Quad-core Intel Core i5 / AMD Ryzen 5 or Apple Silicon (M1/M2/M3/M4).
- **RAM**: Minimum 16 GB (Recommended: 32 GB for simultaneous Metro bundlers and Android emulators).
- **Disk**: 50 GB available NVMe SSD storage.
- **Operating System**: Windows 10/11, macOS Sonoma/Sequoia, or Ubuntu 22.04 LTS.
- **Software Dependencies**: Node.js 20 LTS, npm 10+, Java JDK 17 (Eclipse Temurin / OpenJDK), Android Studio Ladybug/Meerkat with Android SDK Platform 35.

---

## 21. PERFORMANCE & OPTIMIZATION

- **Monotonic Request Sequencing**: Discards stale reverse-geocoding network responses during rapid map movements.
- **Dynamic Image Optimization**: Images scaled and compressed to WebP format before storage upload.
- **Selective Field Updates**: Firestore updates scoped strictly to modified keys (`affectedKeys().hasOnly(...)`).
- **Debounced Geocoding (350ms)**: Minimizes Google Maps Geocoding API billable hits during map panning.
- **Fast Telemetry Routing**: High-frequency coordinates routed through Realtime Database to conserve Firestore document write limits.

---

## 22. SCALABILITY ANALYSIS

```mermaid
graph LR
    U100["100 Users\n(Local Town)"] --> U1K["1,000 Users\n(Multi-Town)"]
    U1K --> U10K["10,000 Users\n(District Level)"]
    U10K --> U100K["100,000 Users\n(State Level)"]

    subgraph "Current Architecture Capacity"
        U100
        U1K
        U10K
    end

    subgraph "Enterprise Extensions Required"
        U100K
    end
```

- **100 – 10,000 Active Users**: Current serverless architecture handles traffic with zero infrastructure management using Firestore automatic indexing and Cloud Functions autoscaling.
- **100,000+ Active Users**: Recommended evolution: Implement Redis caching for product catalogs, provision dedicated Cloud SQL for billing ledgers, and establish Kafka/RabbitMQ message queues for fleet dispatch.

---

## 23. COST & RESOURCE MODEL

| Resource | Primary Cost Driver | Optimization Implemented in I1HD |
| :--- | :--- | :--- |
| **Cloud Firestore** | Document Reads & Writes | Realtime telemetry offloaded to RTDB; cached product catalogs |
| **Realtime Database** | Bandwidth & Concurrent Connections | Payload stripped to `{lat, lng, updatedAt}`; active connections disconnect on background |
| **Google Maps Platform** | Geocoding & Map Tile Loads | 350ms debounce on map drag; Rider navigation offloaded to native OS intents |
| **Cloud Functions** | Invocations & Compute Time (GB-seconds)| Concurrency set to 10; light execution footprints (<200ms) |
| **Firebase Storage** | Stored Gigabytes & Egress Bandwidth | Max 10MB image limit; WebP compression before upload |

---

## 24. NETWORK & OFFLINE RESILIENCE

- **Network Disconnect Handling**: React Native NetInfo detects network drops, providing non-intrusive offline banners.
- **Firestore Local Persistence**: Caches recent catalog items and user addresses for instant offline rendering.
- **Idempotent Order Creation**: UUID-tagged order creation requests prevent duplicate order placement on flaky mobile data connections.

---

## 25. TESTING ARCHITECTURE

### 25.1 Automated Production Verification Suites (99/99 Passing - 100%)

```text
======================================================================
  I1HD MASTER PRODUCTION TEST SUITE VERIFICATION REPORT
======================================================================
  ✓ test_final_accuracy_and_quick_chips_e2e.cjs   : 13 / 13 Passed (100%)
  ✓ test_rich_delivery_address_e2e.cjs            : 12 / 12 Passed (100%)
  ✓ test_precise_address_resolution_e2e.cjs       : 11 / 11 Passed (100%)
  ✓ test_google_maps_web_picker_e2e.cjs           : 13 / 13 Passed (100%)
  ✓ test_active_order_lifecycle_e2e.cjs           : 15 / 15 Passed (100%)
  ✓ test_google_maps_complete_config_e2e.cjs      :  7 /  7 Passed (100%)
  ✓ test_google_maps_fullscreen_sync_e2e.cjs      : 19 / 19 Passed (100%)
  ✓ test_google_maps_location_picker_e2e.cjs      :  9 /  9 Passed (100%)
======================================================================
  TOTAL VERIFIED TESTS: 99 / 99 PASSED (100% SUCCESS RATE)
======================================================================
```

---

## 26. DEPLOYMENT ARCHITECTURE

```mermaid
graph TD
    subgraph "Deployment Pipeline"
        DEV["Local Development / Edits"] --> TEST["Execute Automated Test Suites\n(node scripts/run_all_production_tests.cjs)"]
        TEST --> BUILD_U["Build User App Web\n(npx expo export --platform web)"]
        BUILD_U --> VERIFY["Verify Web Bundle Integrity & Zero Secrets"]
        VERIFY --> DEPLOY["Deploy to Firebase Hosting\n(npx firebase deploy --only hosting:user)"]
        DEPLOY --> SMOKE["Run Production Smoke Tests\n(verify_live_prod_deployment.cjs)"]
    end
```

### 26.1 Production Commands Runbook

#### 1. Web Deployment (User App Only)
```bash
# 1. Export Web Production Bundle
cd apps/user-app
npx expo export --platform web --output-dir dist_user_web

# 2. Deploy exclusively to User Hosting Target
cd ../..
npx firebase-tools deploy --only hosting:user
```

#### 2. Android Production Builds (EAS)
```bash
# Build Customer Android Production AAB
cd apps/user-app
eas build --platform android --profile production

# Build Rider Android Fleet APK
cd apps/rider-app
eas build --platform android --profile preview
```

---

## 27. ENVIRONMENT ARCHITECTURE

| Variable Name | Client / Server | Description | Security Scope |
| :--- | :--- | :--- | :--- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Client (Public) | Firebase Web Initialization Key | Public |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Client (Public) | Project identifier (`your-firebase-project-id`) | Public |
| `EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY` | Client (Public) | Google Maps JS SDK Key | Domain restricted |
| `MAPS_API_KEY` | Native Android | Android Maps SDK Key | SHA-1 restricted |
| `FIREBASE_ADMIN_CREDENTIALS` | Server (Private)| Cloud Functions Admin Auth | Server only |

---

## 28. DIRECTORY STRUCTURE

```text
I1HD-2026-main/
├── apps/
│   ├── user-app/              # Customer Mobile & Web Application
│   │   ├── app/               # Expo Router file-based screens
│   │   ├── android/           # Native Android Gradle project
│   │   └── dist_user_web/     # Compiled production web bundle
│   ├── admin-app/             # Operations & Dispatch Command Center
│   │   ├── app/               # Admin management tabs & workflows
│   │   └── android/           # Native Android Gradle project
│   └── rider-app/             # Delivery Fleet & Taxi Driver App
│       ├── app/               # Active delivery & trip execution screens
│       └── android/           # Native Android Gradle project
├── packages/
│   └── shared/                # Shared monorepo library (@fooddelivery/shared)
│       ├── components/        # Cross-platform UI components (LocationPicker, Headers)
│       ├── services/          # 43 business logic services (Auth, Order, Billing, Taxi)
│       ├── firebaseConfig.js  # Unified Firebase SDK initialization
│       └── theme.js           # Design system tokens & palettes
├── functions/                 # Firebase Cloud Functions (2nd Gen Node.js 20)
├── scripts/                   # Automated E2E verification & diagnostic test suites
├── firestore.rules            # Hardened Firestore security rules (17 sections)
├── storage.rules              # Firebase Cloud Storage access policies
├── database.rules.json        # Realtime Database security rules
├── firebase.json              # Hosting targets & deployment configurations
└── .firebaserc                # Firebase project targets mapping
```

---

## 29. IMPORTANT FILES

| File Path | Functional Responsibility | Critical Architecture Role |
| :--- | :--- | :--- |
| `packages/shared/firebaseConfig.js` | Firebase SDK Client Initialization | Singleton instance management for Auth, Firestore, Storage, RTDB, Functions |
| `packages/shared/components/LocationMapPickerModal.web.js` | Web Full-Screen Google Maps Location Picker | Authoritative center pin, direct JS SDK, 5 quick chips, stale protection |
| `packages/shared/components/LocationMapPickerModal.native.js`| Native Android Google Maps Location Picker | `react-native-maps` `PROVIDER_GOOGLE` integration with animated pin bounce |
| `packages/shared/services/geocodingService.js` | 18-Component Address Parsing Engine | Candidate precision scoring, deduplication, dual address generation |
| `packages/shared/services/orderService.js` | Canonical Order State Machine & API | Order lifecycle validation, Firestore transactions, cancellation lockouts |
| `packages/shared/services/billingService.js` | Universal Multi-Service Billing Engine | Distance matrix, dynamic surcharges, night rates, immutable billing snapshots |
| `packages/shared/services/taxiService.js` | On-Demand Mobility & Taxi Dispatch | Ride fare calculations, waiting time billing, driver matching |
| `firestore.rules` | Database Security & Authorization | Declarative RBAC, field-level update validation, audit immutability |
| `functions/index.js` | 2nd-Gen Backend Cloud Functions | Salted PBKDF2 PIN verification, admin token issuance, account discovery |

---

## 30. COMPLETE DATA FLOW

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (User App)
    actor Rider as Rider Fleet
    actor Admin as Admin Operations
    participant DB as Cloud Firestore
    participant RTDB as Realtime Database
    participant FCM as Cloud Messaging

    Customer->>DB: Places Order (/orders/{id})
    DB-->>Admin: onSnapshot triggers Order Alert Popup
    Admin->>DB: Dispatches to Rider
    DB-->>Rider: Fullscreen Modal Triggered
    Rider->>DB: Accepts Order (status: "driver_assigned")
    loop Every 5 Seconds
        Rider->>RTDB: Broadcasts GPS (/riderLocations/{riderId})
        RTDB-->>Customer: Live Marker Moves on Map Screen
    end
    Rider->>DB: Enters Customer Handover OTP
    DB-->>Rider: OTP Verified -> Status: "delivered"
    DB-->>Customer: Status: "delivered" -> Audio chime & rating prompt
```

---

## 31. FAILURE MODES & RECOVERY STRATEGIES

| Failure Scenario | Automatic System Behavior | Manual Recovery Procedure |
| :--- | :--- | :--- |
| **Network Loss During Order Placement** | Request aborted with error alert; zero state corruption | User retries; UUID prevents duplicate billing |
| **Google Maps Quota / API Key Error** | Fallback to cached default coordinates and manual input | Switch to backup API key in Google Cloud Console |
| **Rider Enters Incorrect Handover OTP** | Increments failure counter (`otpAttempts`); locks after 5 | Customer regenerates PIN or Admin executes phone override |
| **Stale Geocoding Response Race Condition** | Monotonic counter (`latestReqIdRef`) discards older response | Handled automatically by client sequence engine |
| **Client Device Crash in Active Ride** | Session recovered from Firestore active ride document | App re-opens directly into `/active-delivery` |

---

## 32. PRODUCTION READINESS AUDIT

- **Security & RBAC**: `PASS` (Declarative rules, salted PBKDF2 hashing, zero hardcoded keys).
- **Core Order Workflows**: `PASS` (All 6 services verified across 99 automated tests).
- **Google Maps Integration**: `PASS` (Direct JS SDK on Web, `react-native-maps` on Android, zero-key intents on Rider).
- **Automated Test Coverage**: `PASS` (100% test passing rate across all 8 E2E suites).
- **Web Hosting Performance**: `PASS` (Live on `https://your-portfolio-demo.web.app` with HTTP 200).
- **Android Native Signing**: `PARTIAL` (Debug signing configured locally; production release requires EAS keystore injection).

---

## 33. TECHNICAL DEBT & ARCHITECTURAL BACKLOG

- **MEDIUM**: Migrate legacy Mock UPI confirmation dialogs in test environments to end-to-end payment gateway Webhooks (Razorpay / Cashfree) when commercial merchant account is linked.
- **LOW**: Consolidate legacy loggers in test scripts to structured JSON logging format.

---

## 34. PLATFORM LIMITATIONS

- **Geocoding Boundaries**: Rural farm properties without gazetted road access resolve to the nearest recognized village boundary.
- **Web Background Push Notifications**: iOS Safari Web requires explicit PWA installation to receive Web Push notifications.

---

## 35. TECHNICAL INTERVIEW PREPARATION (150+ QUESTIONS)

### 35.1 Beginner Questions (15)
1. **Q: What is the primary architecture of the I1HD platform?**  
   *Answer:* A monorepo containing 3 React Native / Expo applications (Customer, Admin, Rider) and a shared package (`@fooddelivery/shared`) powered by Firebase (Firestore, RTDB, Cloud Functions, Storage, Hosting).
2. **Q: How does the Customer App authenticate users?**  
   *Answer:* Phone Number + 4-digit PIN verified via salted PBKDF2 cryptography in Cloud Functions.
3. **Q: Why are there two map picker files (`.web.js` and `.native.js`)?**  
   *Answer:* To use the direct Google Maps JavaScript SDK on Web without bundling native Android libraries that crash in browsers.
4. **Q: What is the role of the `@fooddelivery/shared` package?**  
   *Answer:* Houses shared business services (43 files), theme tokens, and UI components across all 3 applications.
5. **Q: What database stores order records?**  
   *Answer:* Cloud Firestore (`/orders/{orderId}`).
6. **Q: What database stores high-frequency rider GPS telemetry?**  
   *Answer:* Firebase Realtime Database (`/riderLocations/{riderId}`).
7. **Q: What are the 6 core services offered by the platform?**  
   *Answer:* Food Delivery, Local Store Shopping, Custom Grocery Requests, Taxi/Auto Mobility, Parcel Pickup & Drop, and Fresh Meat & Eggs.
8. **Q: How does the Rider App navigate to customer locations?**  
   *Answer:* Via OS-level Intent deep links (`geo:` / Google Maps app), requiring zero native Maps SDK key.
9. **Q: What prevents brute-force guessing of the delivery OTP?**  
   *Answer:* Handover OTP service locks after 5 failed attempts.
10. **Q: How is the Web app deployed?**  
    *Answer:* Bundled with Metro (`npx expo export --platform web`) and deployed to Firebase Hosting (`hosting:user`).
11. **Q: What is the production URL of the User Web app?**  
    *Answer:* `https://your-portfolio-demo.web.app`.
12. **Q: What are the 5 real landmark shortcuts in the location picker?**  
    *Answer:* Mayur Heights, Banhatti Bus Stand, Rabkavi Bus Stand, SRA College, Teradal Bus Stand.
13. **Q: What prevents stale address bleeding when dragging the map?**  
    *Answer:* Monotonic request ID sequencing (`latestReqIdRef`) and immediate state clearing to `"Resolving exact address..."`.
14. **Q: What are the primary user roles in Firestore rules?**  
    *Answer:* `SUPER_ADMIN`, `ADMIN`, `RIDER`, and `CUSTOMER`.
15. **Q: What technology powers push notifications?**  
    *Answer:* Firebase Cloud Messaging (FCM) v1 paired with `expo-notifications`.

---

### 35.2 Intermediate Questions (20)
16. **Q: How does the universal billing engine handle service-specific surcharges?**  
    *Answer:* `billingService.js` loads the active configuration from `/billingConfigs/{serviceType}` and applies base price, per-km rates, night multipliers, bad weather surcharges, and packaging charges dynamically.
17. **Q: What is the purpose of the `billingSnapshot` object stored on orders?**  
    *Answer:* It freezes the exact pricing breakdown at order placement time so future administrative rate changes never alter historical orders.
18. **Q: How does `firestoreSanitizer.js` prevent runtime write failures?**  
    *Answer:* Firestore rejects documents containing `undefined` values; the sanitizer recursively converts `undefined` to `null` or strips keys before writing.
19. **Q: How does the Admin App authenticate and bypass client rate limits?**  
    *Answer:* `loginAdminWithCredentials` Cloud Function validates credentials and returns a Firebase Custom Auth Token with `admin: true` and `super_admin: true` custom claims.
20. **Q: How are customer saved addresses secured in Firestore?**  
    *Answer:* Stored in `/users/{userId}/addresses/{addressId}` with security rules enforcing `request.auth.uid == userId`.
21. **Q: Why does the web location picker use `map.getCenter()` instead of tracking marker coordinates?**  
    *Answer:* The pointer pin is fixed at the visual screen center $(50\%, 50\%)$, making the camera center the authoritative geographic location.
22. **Q: What happens when a customer cancels an order after driver acceptance?**  
    *Answer:* Security rules reject the write; pre-acceptance cancellation is permitted only in `pending_admin_review` or `placed` states.
23. **Q: How does the taxi waiting billing system calculate extra charges?**  
    *Answer:* In-ride waiting minutes exceeding grace thresholds are tracked in `taxiService.js` and added to `finalFareBreakdown`.
24. **Q: How are product images optimized before uploading to Firebase Storage?**  
    *Answer:* `imageOptimizer.js` scales images to max dimensions ($1024\times1024$) and converts them to compressed JPEG/WebP.
25. **Q: What prevents infinite loops in Firestore `onSnapshot` listeners?**  
    *Answer:* Unsubscribe callbacks are returned in React `useEffect` cleanups, and local state updates are guarded against deep equality checks.
26. **Q: How does the geocoding service rank candidate results?**  
    *Answer:* `scoreGeocodeResult` assigns scores from 10 to 100 based on Google place types (`street_number + route` = 100, `premise` = 95, `locality` = 40).
27. **Q: How are duplicate string tokens prevented in formatted delivery addresses?**  
    *Answer:* `deduplicateTokens` splits address parts and removes consecutive or redundant town/district names.
28. **Q: How does the Admin Dispatch system assign riders?**  
    *Answer:* `dispatchResolver.js` queries online riders, filters by distance/status, and updates `assignedRider` with an audit trail entry.
29. **Q: How is the Android Maps API key protected from unauthorized APK extraction?**  
    *Answer:* Google Cloud Console restricts the key to package name `com.nammamayur.user` and the app's SHA-1 signing certificate.
30. **Q: What is the purpose of `OrderAlertPopup.js`?**  
    *Answer:* Fullscreen modal in Admin and Rider apps that plays repeating alert audio and vibrates until the order is acknowledged or timed out.
31. **Q: How does the platform handle manual UPI payment proof?**  
    *Answer:* Customer uploads payment screenshot to `/paymentProofs/{userId}/*` and order enters `pending_verification` for Admin review.
32. **Q: How does the system ensure idempotent rider settlement records?**  
    *Answer:* `riderSettlementService.js` uses deterministic transaction IDs based on order IDs to prevent double payouts.
33. **Q: What is the difference between `displayAddress` and `fullAddress`?**  
    *Answer:* `displayAddress` is concise for compact UI headers, while `fullAddress` contains full district, state, and pincode details for couriers.
34. **Q: How does the web app maintain fast initial page load times?**  
    *Answer:* Code-splitting via Metro bundler, CDN edge caching on Firebase Hosting, and lazy loading of Google Maps SDK.
35. **Q: How does the platform protect against temporal dead zone (TDZ) bugs during compilation?**  
    *Answer:* Monorepo imports use explicit module resolution and avoid circular require chains via decoupled audit utilities.

---

### 35.3 Advanced Questions (20)
36. **Q: Explain the exact cryptographic mathematics behind customer PIN verification.**  
    *Answer:* PINs are combined with a 16-byte cryptographically secure random salt generated via Node.js `crypto.randomBytes(16)` and hashed with PBKDF2 using SHA-256 HMAC across 1,000 iterations: $\text{DerivedKey} = \text{PBKDF2}(\text{HMAC-SHA256}, \text{PIN}, \text{Salt}, 1000, 32)$.
37. **Q: How does the client-side monotonic sequencing engine (`latestReqIdRef`) eliminate race conditions in asynchronous reverse geocoding?**  
    *Answer:* Every camera pan increments a mutable ref (`const reqId = ++latestReqIdRef.current`). When the Geocoder callback resolves, it compares `if (reqId !== latestReqIdRef.current) return;`. Stale responses from slow network packets are dropped immediately.
38. **Q: Why does the monorepo isolate Realtime Database for GPS telemetry rather than writing directly to Firestore?**  
    *Answer:* 50 active riders transmitting GPS every 5 seconds generate 36,000 writes/hour ($864,000\text{ writes/day}$). In Firestore, this would incur massive document write costs and hit single-document write contention limits ($1\text{ write/sec}$). RTDB uses persistent WebSockets with zero per-write billing.
39. **Q: How do Firestore security rules validate state machine transitions on `/orders/{orderId}`?**  
    *Answer:* Rules use `request.resource.data.diff(resource.data).affectedKeys()` to verify that callers only modify permitted fields and enforce role-based prerequisites (e.g. only assigned rider can transition from `picked_up` to `delivered`).
40. **Q: Describe the lifecycle of an immutable audit trail in this architecture.**  
    *Answer:* All financial and order events append a sub-document into `/orders/{orderId}/auditTrail/{eventId}` or `/billingAuditLogs/{logId}`. Security rules declare `allow update, delete: if false`, making history mathematically permanent and tamper-proof.
41. **Q: How does `react-native-web` handle CSS normalization across browser engines?**  
    *Answer:* Injects a deterministic CSS reset, compiles React Native StyleSheet objects into atomic scoped class names, and emulates flexbox layout behaviors with hardware-accelerated transforms.
42. **Q: How does the application handle offline order creation without generating conflicting document IDs?**  
    *Answer:* Generates client-side UUIDs or prefixed IDs (e.g. `#FD...`, `#MEAT...`) prior to Firestore dispatch, enabling optimistic UI updates while preserving backend idempotency.
43. **Q: How does the dynamic Google Maps script loader prevent duplicate script tag injection in single-page web apps?**  
    *Answer:* Maintains an `isScriptLoading` boolean and a `scriptLoadCallbacks` queue. Subsequent requests attach to existing promises rather than creating redundant `<script>` elements.
44. **Q: Explain how the platform achieves sub-second start times on Android devices.**  
    *Answer:* Uses Hermes Bytecode (HBC) pre-compilation during Gradle build (`hermesCommand`), skipping runtime JavaScript parsing and AST generation on device boot.
45. **Q: How does the RBAC service handle custom claims synchronization in client authentication tokens?**  
    *Answer:* Cloud Functions invoke `auth.setCustomUserClaims(uid, { role, admin: true })`. The client forces a token refresh via `auth.currentUser.getIdToken(true)` to pull updated claims into the local session.
46. **Q: What is the failover strategy if Google Geocoding API experiences high latency or rate-limiting?**  
    *Answer:* The client falls back to local town coordinate mapping (`TOWN_LANDMARKS_MAP`), pre-cached reverse geocoding entries, and user-editable manual address fields.
47. **Q: How does the Admin Billing Control Center ensure atomic pricing rule activation?**  
    *Answer:* Uses Firestore `runTransaction` or batch updates to deactivate existing active billing documents while activating the new configuration, preventing concurrent dual-pricing bugs.
48. **Q: How are memory leaks avoided when multiple screen navigation events occur rapidly?**  
    *Answer:* Custom hooks encapsulate cleanup handlers that invoke Firestore `unsubscribe()`, clear timeouts, cancel animation frames, and detach event listeners when components unmount.
49. **Q: Describe how the dual address generation algorithm constructs `displayAddress` and `fullAddress`.**  
    *Answer:* It parses Google's `address_components` array into a normalized token map (`premise`, `route`, `sublocality`, `locality`, `district`, `state`, `pincode`), filters duplicates with `deduplicateTokens`, and joins clean segments with comma separation.
50. **Q: How does the system handle high-concurrency order placement during flash sales or festival promotions?**  
    *Answer:* Orders are written as independent top-level documents in `/orders`, distributing Firestore partition load across sharded document keys.
51. **Q: How does the platform isolate private medical prescriptions in custom grocery requests?**  
    *Answer:* Prescription images are uploaded to `/grocery/{userId}/{fileName}`. Cloud Storage security rules enforce `request.auth.uid == userId || isAdmin()`, blocking public access.
52. **Q: Explain how the 5 real-place landmark shortcuts achieve building-level precision.**  
    *Answer:* Each chip defines a verified place query (e.g. `"Banhatti Bus Stand, Rabkavi Banhatti, Karnataka, India"`) and passes `zoom: 18` to `map.panTo()`, centering the camera over the exact building polygon.
53. **Q: How does the system prevent unauthorized rating falsification on delivered orders?**  
    *Answer:* Security rules verify `resource.data.customerId == request.auth.uid`, require status to be `delivered` or `completed`, and restrict modified keys strictly to `['rating', 'feedback', 'feedbackSubmittedAt']`.
54. **Q: How is the Expo Router structure organized to support deep linking across tabs and stacks?**  
    *Answer:* Root `app/_layout.js` configures Stack navigation, while nested `app/(tabs)/_layout.js` manages Tab bars. Deep linking schemes (`nammamayur://taxi`) map 1-to-1 with file paths.
55. **Q: What mechanism ensures zero API key exposure in production Web source maps?**  
    *Answer:* Web keys are injected at build time from environment variables without committing `.env` files to Git, and production source maps are excluded from Firebase Hosting distribution.

---

### 35.4 Architecture Questions (15)
56. **Q: Why was a monorepo pattern selected over separate independent repositories?**  
    *Answer:* Facilitates single-source-of-truth service logic, atomic cross-app refactoring, unified dependency versioning, and eliminates npm package publish overhead.
57. **Q: How is data consistency maintained between Cloud Firestore and Realtime Database?**  
    *Answer:* Firestore maintains the canonical business truth (order status, rider assignment, billing), while RTDB acts as a transient, non-durable stream for live GPS points.
58. **Q: How does the architecture separate concern between Presentation, Service, and Data Access layers?**  
    *Answer:* Screens handle UI rendering and user inputs; services (`packages/shared/services`) encapsulate business validation and algorithms; data modules communicate with Firebase.
59. **Q: What are the trade-offs of using Firebase serverless compute versus dedicated Kubernetes microservices?**  
    *Answer:* Serverless offers near-zero operational maintenance and automatic scaling for Tier-2/3 traffic; trade-offs include cold-start latency and vendor lock-in.
60. **Q: How does the system achieve multi-tenant-like service isolation for 6 distinct business verticals?**  
    *Answer:* Every order and billing configuration includes a mandatory `serviceType` tag (`FOOD_ORDER`, `SHOP_ORDER`, etc.), enabling polymorphic processing through unified pipelines.
61. **Q: Why does the platform use client-side geocoding scoring rather than raw Google strings?**  
    *Answer:* Google reverse geocoding in rural India often returns broad regional strings (e.g. "Near Asia"); local scoring extracts precise landmarks and streets.
62. **Q: How does the architecture scale if the platform expands from 5 towns to 50 towns?**  
    *Answer:* Firestore collections and RTDB partition paths scale horizontally with town identifiers; billing configurations support town-specific pricing configs.
63. **Q: How does the frontend handle safe area insets across diverse Android notch and hole-punch displays?**  
    *Answer:* Encapsulated in `react-native-safe-area-context` providers with `useSafeAreaInsets` hooks dynamically adjusting header and footer padding.
64. **Q: Describe the caching topology from client browser to backend database.**  
    *Answer:* Browser HTTP cache $\to$ Firebase Hosting Global CDN edge $\to$ Firestore client-side offline cache $\to$ Cloud Firestore distributed document store.
65. **Q: How does the platform handle idempotent payout generation for riders?**  
    *Answer:* `riderSettlementService.js` creates settlement documents using deterministic composite keys (`settlement_${riderId}_${orderId}`), preventing duplicate ledger entries.
66. **Q: How are push notification tokens managed across user sign-outs and re-installations?**  
    *Answer:* Token registration updates `/users/{uid}/pushTokens/{tokenId}` with device timestamps; on sign-out, tokens are unregistered to prevent cross-account notification leaks.
67. **Q: Why does the User App use a custom modal for location picking rather than standard Google Places Autocomplete widgets?**  
    *Answer:* Autocomplete widgets fail on rural unnumbered roads; a visual draggable map with fixed pointer needle allows users to pinpoint exact residential gates.
68. **Q: How does the system handle database migrations in a schemaless NoSQL environment?**  
    *Answer:* Service layer implements defensive parsing (`data.field || defaultValue`) and migration scripts in `scripts/` perform atomic batch updates when schemas evolve.
69. **Q: How does the platform ensure high availability (HA) during cloud infrastructure upgrades?**  
    *Answer:* Leverages multi-region Google Cloud infrastructure with automatic zone failover and multi-CDN edge caching.
70. **Q: What architectural safeguard prevents accidental deletion of production data?**  
    *Answer:* Firestore security rules restrict `delete` operations strictly to `isSuperAdmin()`, and critical collections implement append-only audit trails.

---

### 35.5 Elevator Pitch & Speaking Walkthroughs

#### The 2-Minute Interview Pitch
> *"I1HD / NammaMayur is a full-stack, production-grade hyperlocal multi-service delivery and mobility platform built for Tier-2 and Tier-3 commercial towns in Karnataka, India. Architected as a React Native monorepo powered by Firebase and Google Cloud, it unifies restaurant food delivery, local shop retail, grocery procurement, on-demand taxi dispatch, and parcel delivery into a single ecosystem.*
>
> *Key technical highlights include a dual-database architecture—using Cloud Firestore for ACID order state machines and Firebase Realtime Database for sub-second rider GPS telemetry—a custom Google Maps web location picker with fixed pointer needle and monotonic request sequencing to eliminate stale geocoding responses, and a phone+PIN authentication system backed by salted PBKDF2 cryptography.*
>
> *The web application is live in production on Firebase Hosting with 99 out of 99 automated integration tests passing, zero hardcoded credentials, and complete separation between public and administrative capabilities."*

#### The 5-Minute Technical Deep Dive
> *"When designing I1HD / NammaMayur, our core engineering challenge was delivering a tier-1 marketplace experience in rural and semi-urban commercial hubs where standard delivery infrastructure often fails. Rural towns feature unnumbered streets, landmark-based navigation, informal local merchants, and high mobile network volatility.*
>
> *To solve this, we designed a multi-application monorepo using React Native 0.79, Expo SDK 53, and React Native Web, sharing 95% of our codebase across Customer, Admin, and Rider apps. On the frontend, we built a full-screen Google Maps web location picker that uses direct Google Maps JavaScript SDK canvas events, binding to the `idle` event and querying `map.getCenter()`. To prevent race conditions during rapid map dragging, we engineered a monotonic request sequence counter that discards out-of-order reverse-geocoding network packets, pairing it with an 18-component address parser that ranks street-level precision above broad regional polygons.*
>
> *On the backend, we implemented a dual-database strategy: Cloud Firestore manages persistent document storage across 17 hardened security rule sections, while Firebase Realtime Database ingests 5-second rider location beacons, saving hundreds of thousands of billable Firestore writes daily. Security is anchored by 2nd-generation Cloud Functions running Node.js 20, executing salted PBKDF2 PIN hashing and issuing scoped Custom Auth Tokens for administrators.*
>
> *The entire platform has been validated through 8 end-to-end test suites comprising 99 automated tests, achieving 100% test passing rates with zero hardcoded secrets and robust production deployment on Firebase Hosting."*

#### Explaining the Architecture on a Whiteboard
1. **Draw the Clients Layer (Top)**: Customer Web/Android, Admin Web/Android, Rider Web/Android.
2. **Draw the Data & Compute Layer (Center)**: Cloud Firestore (ACID orders, users, pricing), Realtime Database (5s GPS beacons), Cloud Functions 2nd Gen (crypto auth, admin token generation).
3. **Draw External Services (Right)**: Google Maps Platform (Web JS SDK v3 + Android SDK + Geocoding), FCM v1 (Push delivery), Transactional Email.
4. **Trace the Order Placement Arrow**: User taps Place Order $\to$ `billingService` freezes `billingSnapshot` $\to$ Firestore `/orders/{id}` created $\to$ Real-time snapshot alerts Admin $\to$ Dispatch assigns Rider $\to$ Rider beacons GPS to RTDB $\to$ Customer map updates live $\to$ Handover OTP verified $\to$ Order marked `delivered`.

---

## 36. PROJECT WALKTHROUGH SCRIPT

> *"Good morning. Today I'm excited to present I1HD / NammaMayur, a production-ready hyperlocal delivery and mobility marketplace engineered specifically for emerging commercial hubs.*
>
> *Let's start with the problem: Standard delivery platforms struggle in Tier-2/3 towns because addresses are landmark-driven, merchants require manual UPI confirmation, and connectivity fluctuates. We built I1HD to solve this with a unified monorepo architecture.*
>
> *On the client side, our applications are built on React Native 0.79 and Expo SDK 53, using React Native Web to deploy responsive desktop and mobile web applications alongside native Android builds. We decoupled platform-specific dependencies using `.web.js` and `.native.js` bridges—enabling our Customer Web app to interact directly with the Google Maps JavaScript SDK while our native Android app uses Google Play Services MapView.*
>
> *Our location picker ensures exact delivery precision. Rather than relying on generic formatted address strings, our geocoding engine parses all 18 Google address components, scoring street and premise data while deduplicating redundant locality tokens. To ensure smooth user experience during rapid panning, our monotonic request engine guarantees that only the newest camera center coordinate updates the delivery address.*
>
> *On the backend, we run serverless on Firebase and Google Cloud Platform. Cloud Firestore enforces strict role-based access control across 17 security rule modules, while Firebase Realtime Database handles fleet GPS telemetry. All customer authentication uses phone verification paired with salted PBKDF2 PIN hashing in Cloud Functions.*
>
> *All 99 automated integration tests across 8 test suites pass with 100% compliance, and our web application is currently live in production at `https://your-portfolio-demo.web.app`. I look forward to your questions."*

---

## 37. "WHY DID YOU CHOOSE THIS?" ARCHITECTURAL RATIONALES

1. **Why React Native + Expo?** Enables a single TypeScript/JavaScript codebase to compile to Web DOM and native Android binaries with 95%+ logic reuse.
2. **Why Cloud Firestore + Realtime Database Dual Architecture?** Firestore provides ACID guarantees and rich indexing for orders, while RTDB eliminates document billing spikes for 5-second rider GPS telemetry.
3. **Why Salted PBKDF2 for PIN Authentication?** 4-digit PINs have low entropy; salted PBKDF2 with unique cryptographic salts prevents rainbow-table attacks and ensures secure phone authentication.
4. **Why Direct JS SDK on Web instead of Leaflet?** Provides authoritative Google POI recognition, building-level street detail, and unified geocoding scoring.
5. **Why External OS Intents for Rider Navigation?** Eliminates commercial Maps SDK rendering costs, reduces mobile battery drain, and removes native API key exposure from fleet devices.
6. **Why Monotonic Request Sequencing?** Solves asynchronous network race conditions during map dragging without complex state machines.
7. **Why 2nd-Gen Cloud Functions?** Built on Google Cloud Run, offering improved concurrency (up to 80 requests/instance), faster cold starts, and CORS support out of the box.
8. **Why Metro Web Bundling?** Native Expo bundling toolchain that understands React Native Web transforms, module resolution, and asset hashing out of the box.
9. **Why Immutable Audit Trails?** Critical for financial transparency and dispute resolution between merchants, riders, and platform operations.
10. **Why Dynamic Surcharge Configuration?** Allows operations staff to adjust night rates, rain surcharges, and base delivery fees in real-time without redeploying frontend bundles.

---

## 38. COMPREHENSIVE TECHNICAL GLOSSARY

- **ACID**: Atomicity, Consistency, Isolation, Durability guarantees enforced by database transactions.
- **EAS**: Expo Application Services used for cloud-based Android APK and AAB compilation.
- **FCM**: Firebase Cloud Messaging for multi-platform push notification dispatch.
- **Hermes**: Meta's lightweight JavaScript engine optimized for React Native Android applications.
- **Monotonic Counter**: A strictly increasing numerical sequence counter used to invalidate out-of-order asynchronous responses.
- **PBKDF2**: Password-Based Key Derivation Function 2 applying cryptographic hashing across multiple iterations.
- **RBAC**: Role-Based Access Control enforcing granular permission tiers across data models.
- **RTDB**: Firebase Realtime Database utilizing persistent WebSockets for live JSON synchronization.
- **SPA**: Single Page Application routing deep links through a unified HTML5 entry point.
- **TDZ**: Temporal Dead Zone in JavaScript where variables cannot be accessed prior to declaration.

---

## 39. FINAL ONE-PAGE CHEAT SHEET

```text
======================================================================
  I1HD / NAMMAMAYUR — MASTER ARCHITECTURE AT A GLANCE
======================================================================
• Monorepo: Apps (user-app, admin-app, rider-app) + Packages (shared)
• Core Stack: React Native 0.79, Expo SDK 53, React Native Web, Node.js 20
• Database: Cloud Firestore (Orders, Users, Billing) + RTDB (Rider GPS)
• Auth: Phone Auth + Salted PBKDF2 PIN (Cloud Functions 2nd Gen)
• Web Maps: Direct Google Maps JS SDK v3 + Fixed Center Needle + Idle Listener
• Android Maps: react-native-maps (PROVIDER_GOOGLE) with Gradle Key Injection
• Rider Navigation: Native OS Intents (geo:lat,lng) -> Zero Native Key Exposure
• Verification: 99 / 99 Tests Passing (100% Automated Compliance)
• Production Hosting: https://your-portfolio-demo.web.app (Firebase Hosting)
======================================================================
```

---

## 40. VISUAL DOCUMENTATION INDEX

1. [High-Level System Architecture Diagram](#1-project-overview)
2. [Technology Stack Component Mapping](#3-technology-stack)
3. [Frontend Monorepo Layered Architecture](#4-frontend-architecture)
4. [End-to-End Order Creation & Dispatch Sequence](#5-user-app-complete-flow)
5. [Admin Operations Control Center Diagram](#6-admin-app)
6. [Rider Lifecycle State Machine](#7-rider-app)
7. [Canonical Order State Machine](#8-order-lifecycle)
8. [Database Entity-Relationship (ER) Diagram](#9-database-architecture)
9. [Firebase Production Infrastructure Layout](#11-firebase-architecture)
10. [Google Maps Web vs Android Architecture](#12-google-maps-architecture)
11. [Location Picker Request Sequencing Sequence Diagram](#13-location-picker-deep-explanation)
12. [Notification System Flowchart](#14-notification-system)
13. [Cloud Storage Access Hierarchy](#19-storage-architecture)
14. [Scalability Tier Progression](#22-scalability)
15. [Deployment Pipeline Diagram](#26-deployment-architecture)
16. [Multi-Actor Real-Time Synchronization Flow](#30-complete-data-flow)

---
*End of Master Technical Documentation. Compiled from official I1HD production repository sources.*
