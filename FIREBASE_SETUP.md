# Firebase Setup Guide for FoodDelivery

## 1. Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add Project" → Name: `fooddelivery`
3. Enable Google Analytics (optional)

## 2. Enable Services

### Authentication
- Go to Authentication → Sign-in method
- Enable: **Phone**, **Email/Password**, **Google**

### Firestore Database
- Go to Firestore Database → Create database
- Start in **production mode**
- Choose region: `asia-south1` (Mumbai)

### Realtime Database
- Go to Realtime Database → Create database
- Start in **test mode** (configure rules later)
- URL: `https://fooddelivery-default-rtdb.asia-southeast1.firebasedatabase.app`

### Storage
- Go to Storage → Get started
- Default bucket: `fooddelivery.appspot.com`

### Cloud Messaging (FCM)
- Go to Project Settings → Cloud Messaging
- Note your **Server Key** for backend notifications

## 3. Firestore Collections Structure

```
users/
  {userId}/
    name: string
    email: string
    phone: string
    avatar: string (Storage URL)
    wallet: number
    fcmToken: string
    createdAt: timestamp
    
    addresses/ (subcollection)
      {addressId}/
        type: 'home' | 'work' | 'other'
        address: string
        city: string
        pincode: string
        landmark: string
        isDefault: boolean
        lat: number
        lng: number

restaurants/
  {restaurantId}/
    name: string
    cuisine: string
    description: string
    image: string
    rating: number
    reviewCount: number
    deliveryTime: string
    minOrder: number
    deliveryCharge: number
    isOpen: boolean
    isVerified: boolean
    isVeg: boolean
    lat: number
    lng: number
    address: string
    phone: string
    ownerId: string
    
    menuItems/ (subcollection)
      {itemId}/
        name: string
        description: string
        price: number
        image: string
        category: string
        isVeg: boolean
        isBestSeller: boolean
        isAvailable: boolean
        hasCustomization: boolean
    
    categories/ (subcollection)
      {catId}/
        name: string
        order: number

orders/
  {orderId}/
    userId: string
    restaurantId: string
    restaurantName: string
    riderId: string | null
    items: array of { id, name, price, quantity }
    itemTotal: number
    deliveryCharge: number
    taxes: number
    discount: number
    grandTotal: number
    status: 'placed'|'confirmed'|'preparing'|'picked_up'|'on_the_way'|'delivered'|'cancelled'
    paymentMethod: string
    paymentStatus: 'pending' | 'paid'
    deliveryAddress: object
    cancelReason: string
    timeline: { [status]: timestamp }
    createdAt: timestamp
    updatedAt: timestamp

riders/
  {riderId}/
    name: string
    phone: string
    email: string
    avatar: string
    rating: number
    totalDeliveries: number
    status: 'online' | 'busy' | 'offline'
    currentOrderId: string | null
    vehicle: string
    vehicleNo: string
    area: string
    fcmToken: string
    isVerified: boolean
    documents: {
      license: 'pending' | 'verified'
      rc: 'pending' | 'verified'
      aadhaar: 'pending' | 'verified'
    }
    bankDetails: {
      accountNo: string
      ifsc: string
      bankName: string
    }
    earnings: {
      today: number
      week: number
      total: number
    }
    createdAt: timestamp

categories/
  {catId}/
    name: string
    type: 'food' | 'classified'
    image: string
    icon: string
    isActive: boolean
    order: number

offers/
  {offerId}/
    code: string
    title: string
    description: string
    discount: number
    discountType: 'percentage' | 'flat'
    minOrder: number
    maxDiscount: number
    validFrom: timestamp
    validTo: timestamp
    isActive: boolean
    usageLimit: number
    usedCount: number
    applicableFor: 'all' | array of restaurantIds

notifications/
  {notifId}/
    userId: string
    title: string
    message: string
    type: 'order' | 'offer' | 'delivery' | 'wallet' | 'system'
    data: object
    read: boolean
    createdAt: timestamp

transactions/
  {txId}/
    userId: string
    type: 'credit' | 'debit'
    amount: number
    description: string
    orderId: string | null
    status: 'pending' | 'completed' | 'failed'
    paymentMethod: string
    createdAt: timestamp

classifieds/
  {listingId}/
    businessName: string
    category: string
    description: string
    images: array of strings
    phone: string
    whatsapp: string
    email: string
    address: string
    lat: number
    lng: number
    rating: number
    reviewCount: number
    services: array of strings
    isVerified: boolean
    ownerId: string
    createdAt: timestamp
```

## 4. Realtime Database Structure

```json
{
  "riderLocations": {
    "{riderId}": {
      "latitude": 12.9716,
      "longitude": 77.5946,
      "heading": 45,
      "speed": 20,
      "updatedAt": 1703000000000
    }
  },
  "orderStatus": {
    "{orderId}": {
      "status": "on_the_way",
      "riderId": "rider123",
      "updatedAt": 1703000000000
    }
  },
  "adminAlerts": {
    "{orderId}": {
      "type": "new_order",
      "orderData": {},
      "createdAt": 1703000000000
    }
  }
}
```

## 5. Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Users can read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth.uid == userId;
      match /addresses/{addressId} {
        allow read, write: if request.auth.uid == userId;
      }
    }
    
    // Restaurants are publicly readable
    match /restaurants/{restaurantId} {
      allow read: if true;
      allow write: if request.auth != null && 
        (get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin' ||
         resource.data.ownerId == request.auth.uid);
      match /menuItems/{itemId} {
        allow read: if true;
        allow write: if request.auth != null;
      }
    }
    
    // Orders - user can create, admin/rider can update
    match /orders/{orderId} {
      allow create: if request.auth != null;
      allow read: if request.auth != null && 
        (resource.data.userId == request.auth.uid || 
         resource.data.riderId == request.auth.uid ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin');
      allow update: if request.auth != null;
    }
    
    // Riders
    match /riders/{riderId} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == riderId || 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    // Categories and offers are publicly readable
    match /categories/{catId} {
      allow read: if true;
      allow write: if request.auth != null && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    match /offers/{offerId} {
      allow read: if true;
      allow write: if request.auth != null && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    // Notifications - user reads own
    match /notifications/{notifId} {
      allow read, write: if request.auth.uid == resource.data.userId;
      allow create: if request.auth != null;
    }
  }
}
```

## 6. Realtime Database Security Rules

```json
{
  "rules": {
    "riderLocations": {
      "$riderId": {
        ".read": "auth != null",
        ".write": "auth != null && auth.uid == $riderId"
      }
    },
    "orderStatus": {
      "$orderId": {
        ".read": "auth != null",
        ".write": "auth != null"
      }
    },
    "adminAlerts": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}
```

## 7. Environment Configuration

Create `.env` files in each app:

**apps/user-app/.env**
```
EXPO_PUBLIC_FIREBASE_API_KEY=your_api_key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
EXPO_PUBLIC_FIREBASE_DATABASE_URL=https://your_project-default-rtdb.firebaseio.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
EXPO_PUBLIC_FIREBASE_APP_ID=your_app_id
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_key
EXPO_PUBLIC_RAZORPAY_KEY_ID=your_razorpay_key
```

## 8. Google Maps Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable: **Maps SDK for Android**, **Maps SDK for iOS**, **Places API**, **Directions API**
3. Create API key and restrict it to your app's bundle ID
4. Add to `app.json` under `android.config.googleMaps.apiKey`

## 9. Razorpay Payment Gateway

1. Sign up at [Razorpay Dashboard](https://dashboard.razorpay.com/)
2. Get your **Key ID** and **Key Secret**
3. Use `Key ID` in the app (frontend)
4. Use `Key Secret` only in backend/Cloud Functions (never in app)

## 10. Install & Run

```bash
# Install dependencies
cd apps/user-app && npm install
cd apps/admin-app && npm install  
cd apps/rider-app && npm install

# Start User App
cd apps/user-app && npx expo start

# Start Admin App
cd apps/admin-app && npx expo start

# Start Rider App
cd apps/rider-app && npx expo start
```
