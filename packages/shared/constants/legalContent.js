/**
 * NammaMayur & DevXign — Centralized Production Legal & Compliance Repository
 * Dual ESM & CommonJS compatible
 * 
 * Provides authoritative content for:
 * 1. Privacy Policy (Customer, Rider, Admin, Web)
 * 2. Terms & Conditions (Multi-service marketplace agreement)
 * 3. Data Safety Declarations (Google Play Console mapping)
 * 4. Account Deletion Disclosures & Retention Rules
 */

const LEGAL_IDENTITY = {
  platformName: 'NammaMayur',
  brandName: 'NammaMayur Hyperlocal Platform',
  developerName: 'DevXign',
  developerWebsite: 'https://example.com',
  developerEmail: 'developer@example.com',
  officialSupportEmail: 'support@example.com',
  officialPhone: '+91 98765 00000',
  rawPhone: '9876500000',
  whatsappUrl: 'https://wa.me/919876500000?text=Hello%20NammaMayur%20Support',
  operatingAddress: 'Portfolio Demo Address, Karnataka, India',
  operatingCity: 'Rabkavi Banhatti',
  operatingState: 'Karnataka',
  operatingCountry: 'India',
  operatingPincode: '587311',
  supportHours: '7:00 AM – 11:00 PM IST (Daily)',
  lastUpdated: 'August 28, 2026',
  effectiveDate: 'August 28, 2026',
  legalEntityRegistration: '[LEGAL_ENTITY_REGISTRATION_NUMBER_REQUIRED_FROM_OWNER]', // Marked for owner confirmation
  jurisdictionCourt: 'Courts of Jamkhandi / Bagalkot, Karnataka, India',
};

const PRIVACY_POLICY_CONTENT = {
  title: 'Privacy Policy',
  lastUpdated: LEGAL_IDENTITY.lastUpdated,
  effectiveDate: LEGAL_IDENTITY.effectiveDate,
  summary: `At NammaMayur (developed by DevXign), we respect your privacy and are committed to protecting the personal information you share with us. This Privacy Policy explains how we collect, use, process, share, and protect your data across the NammaMayur Customer App, Rider App, Admin App, and Web platforms.`,
  sections: [
    {
      id: 'data_collected',
      title: '1. Information We Collect',
      description: 'We only collect data strictly necessary to fulfill your food delivery, grocery shopping, retail orders, taxi dispatch, and account management requests:',
      items: [
        {
          category: 'Personal & Account Identifiers',
          details: 'Full name, mobile phone number, email address (optional for customers, required for administrative staff), and Firebase Authentication User ID (UID).',
          purpose: 'Account creation, OTP verification, secure PIN login, and order communication.'
        },
        {
          category: 'Precise & Approximate Location Data',
          details: 'GPS coordinates (latitude and longitude), delivery addresses, pickup and dropoff points, landmarks, and route telemetry.',
          purpose: 'Customer: To show nearby restaurants/shops, calculate delivery distance, and set taxi pickup/dropoff points. Rider: To calculate live order distance, optimize route dispatch, and show real-time arrival estimates to the ordering customer.'
        },
        {
          category: 'Order, Transaction & Billing Information',
          details: 'Ordered items, store selections, cart contents, order status history, payment methods (Cash on Delivery or Manual UPI with Transaction Reference ID), and itemized bill breakdowns.',
          purpose: 'Order fulfillment, merchant preparation, delivery routing, payment verification, and customer support.'
        },
        {
          category: 'Device & Push Notification Tokens',
          details: 'Firebase Cloud Messaging (FCM) device push tokens, device platform (Android/Web), and operating system version.',
          purpose: 'Sending real-time push notifications regarding order confirmation, rider assignment, delivery progress, and critical service alerts.'
        },
        {
          category: 'Media & Uploaded Content',
          details: 'Custom grocery shopping list images, store banner photos (merchants), product images, and delivery confirmation photos.',
          purpose: 'Enabling personal grocery shoppers to purchase requested items and allowing merchants to display store catalogs.'
        },
      ]
    },
    {
      id: 'data_use',
      title: '2. How We Use Your Information',
      description: 'We process your information exclusively for legitimate commercial, operational, and customer support purposes:',
      points: [
        'To authenticate your account securely using cryptographic PIN hashing (PBKDF2) and SMS/Email verification.',
        'To match customer delivery requests with verified local riders and drivers.',
        'To provide real-time order tracking and dynamic delivery/ride progress updates.',
        'To process merchant billings, platform convenience fees, and legitimate discounts/coupons.',
        'To detect, prevent, and mitigate fraudulent transactions, duplicate redemptions, and security breaches.',
        'To provide immediate customer support through WhatsApp, telephone, and email channels.'
      ]
    },
    {
      id: 'third_party_sharing',
      title: '3. Data Processors & Third-Party Sharing',
      description: 'We do not sell, rent, or trade your personal information. We share data only with verified cloud infrastructure providers strictly necessary for app functionality:',
      partners: [
        {
          name: 'Google Firebase (Google LLC)',
          services: 'Firebase Authentication, Cloud Firestore, Firebase Cloud Storage, and Firebase Cloud Messaging (FCM).',
          purpose: 'Secure identity management, encrypted database hosting, media storage, and push notifications.'
        },
        {
          name: 'OpenStreetMap & Nominatim',
          services: 'Open-source map tiles and reverse geocoding API.',
          purpose: 'Converting GPS coordinates into readable street addresses and rendering interactive location picker maps.'
        },
        {
          name: 'Verified Local Merchants & Assigned Riders',
          services: 'Neighborhood partner restaurants, grocery stores, and assigned delivery riders.',
          purpose: 'Delivering ordered food and packages directly to your designated address. Merchants only receive customer name and order items; assigned riders receive delivery address and contact phone number solely during the active delivery lifecycle.'
        }
      ]
    },
    {
      id: 'data_security',
      title: '4. Data Security & Storage Architecture',
      description: 'We employ industry-standard security safeguards to protect your personal information:',
      points: [
        'All data in transit is encrypted using Modern Transport Layer Security (TLS 1.3 / HTTPS).',
        'Account PINs and passwords are never stored in plaintext. They are protected with salt-derived cryptographic PBKDF2 hashing.',
        'Database access is protected by strict Firebase Security Rules enforcing customer data isolation, rider data restriction, and role-based Super Admin controls.',
        'No sensitive server-side private keys, database credentials, or API secrets are embedded in client applications.'
      ]
    },
    {
      id: 'account_deletion',
      title: '5. Account Deletion & Data Retention Rights',
      description: 'You have full control over your personal data. You may request account deletion at any time:',
      inAppInstructions: 'In the Customer App: Go to Account → Delete Account. In the Rider App: Go to Profile → Delete Account.',
      externalUrl: 'https://your-portfolio-demo.web.app/delete-account.html',
      retentionPolicy: 'Upon deletion, your profile, addresses, device tokens, and active carts are permanently deleted immediately. Past completed financial order transactions are anonymized (personal names and phone numbers are stripped) and retained solely to comply with statutory tax, commercial accounting, and anti-fraud recordkeeping laws.'
    },
    {
      id: 'children_privacy',
      title: "6. Children's Privacy",
      description: 'Our services are not directed to children under 13 years of age (or under 18 without parental consent). We do not knowingly collect personal identifiable information from children.'
    },
    {
      id: 'contact_us',
      title: '7. Contacting the Grievance Officer & Privacy Inquiries',
      description: `If you have any questions, concerns, or requests regarding this Privacy Policy or your personal data, contact our Privacy and Support Officer at:`,
      contact: {
        company: LEGAL_IDENTITY.brandName,
        developer: LEGAL_IDENTITY.developerName,
        email: LEGAL_IDENTITY.officialSupportEmail,
        technicalEmail: LEGAL_IDENTITY.developerEmail,
        phone: LEGAL_IDENTITY.officialPhone,
        address: LEGAL_IDENTITY.operatingAddress,
        hours: LEGAL_IDENTITY.supportHours,
      }
    }
  ]
};

const TERMS_AND_CONDITIONS_CONTENT = {
  title: 'Terms & Conditions',
  lastUpdated: LEGAL_IDENTITY.lastUpdated,
  effectiveDate: LEGAL_IDENTITY.effectiveDate,
  summary: `These Terms & Conditions constitute a legally binding agreement between you (the "User", "Customer", "Merchant", or "Rider") and NammaMayur (operated by DevXign), governing your access to and use of the NammaMayur platform, mobile applications, and services.`,
  sections: [
    {
      id: 'platform_scope',
      title: '1. Platform Overview & Nature of Services',
      content: `NammaMayur is a hyperlocal technology platform connecting consumers in Rabkavi Banhatti and surrounding regions with verified local restaurants, grocery vendors, retail merchants, parcel logistics, and independent taxi/auto/bike riders.`
    },
    {
      id: 'user_accounts',
      title: '2. User Accounts & PIN Security',
      content: `To access certain features, you must register using a valid mobile number and create a confidential 4-digit PIN. You are solely responsible for maintaining the confidentiality of your PIN. You agree to notify us immediately of any unauthorized use of your account.`
    },
    {
      id: 'food_and_grocery',
      title: '3. Food Delivery, Grocery & Local Shop Orders',
      content: `Menu prices, availability, and packaging are provided directly by partner restaurants and local merchants. Estimated delivery times (typically 25–40 minutes) are approximations based on kitchen preparation time, weather, and distance. For custom grocery requests, customers agree to reimburse the actual bill amount incurred by the personal shopper rider.`
    },
    {
      id: 'taxi_rides',
      title: '4. Taxi & Mobility Services',
      content: `NammaMayur acts as a technology intermediary between passengers and independent drivers (Auto, Bike, Taxi). Fares are computed transparently based on distance and standard base rates. Passengers agree to treat drivers with dignity and pay the agreed fare upon ride completion.`
    },
    {
      id: 'payments',
      title: '5. Pricing, Fees & Payment Methods',
      content: `Payments may be completed via Cash on Delivery (COD) or Manual UPI (scanning merchant/platform QR code and providing the UPI reference number). Applicable platform fees, delivery fees, and statutory taxes are transparently itemized on every order checkout screen.`
    },
    {
      id: 'cancellations_refunds',
      title: '6. Cancellations & Refunds',
      content: `Orders may be cancelled before the restaurant begins food preparation. Once preparation or rider dispatch has commenced, cancellations may incur merchant costs. Legitimate refunds for missing or damaged items are processed via UPI transfer within 2 to 24 business hours following customer support review.`
    },
    {
      id: 'prohibited_conduct',
      title: '7. Prohibited Uses',
      content: `Users agree not to: (a) submit fake, prank, or fraudulent orders; (b) harass, abuse, or endanger riders, drivers, or merchant personnel; (c) attempt unauthorized access to server infrastructure or reverse-engineer the applications; (d) misrepresent identity or payment status.`
    },
    {
      id: 'limitation_liability',
      title: '8. Limitation of Liability & Governing Law',
      content: `To the maximum extent permitted by law, NammaMayur and DevXign shall not be liable for indirect, incidental, or consequential damages arising from service usage. These Terms shall be governed by the laws of India, with exclusive jurisdiction in the courts of Bagalkot District, Karnataka, India.`
    }
  ]
};

const GOOGLE_PLAY_DATA_SAFETY_INVENTORY = {
  dataCollectionSummary: {
    dataCollected: true,
    dataShared: true,
    encryptedInTransit: true,
    deletionMechanismProvided: true,
  },
  dataTypes: [
    {
      category: 'Location',
      type: 'Approximate Location',
      collected: true,
      shared: true,
      purpose: 'App functionality, Analytics, Fraud prevention, Personalization',
      optional: false,
      retention: 'Stored with order history; anonymized upon account deletion'
    },
    {
      category: 'Location',
      type: 'Precise Location',
      collected: true,
      shared: true,
      purpose: 'App functionality (Real-time delivery tracking, Taxi pickup/drop routing)',
      optional: false,
      retention: 'Stored during active trip/delivery lifecycle; saved with order coordinates'
    },
    {
      category: 'Personal Info',
      type: 'Name',
      collected: true,
      shared: true,
      purpose: 'App functionality (Order fulfillment, Rider contact), Account management',
      optional: false,
      retention: 'Deleted upon user account deletion; anonymized in legal order logs'
    },
    {
      category: 'Personal Info',
      type: 'Email Address',
      collected: true,
      shared: false,
      purpose: 'App functionality, Account management, Developer communications',
      optional: true,
      retention: 'Deleted upon account deletion'
    },
    {
      category: 'Personal Info',
      type: 'Phone Number',
      collected: true,
      shared: true,
      purpose: 'App functionality (OTP verification, Delivery handover, Rider call)',
      optional: false,
      retention: 'Deleted upon account deletion; redacted from archived orders'
    },
    {
      category: 'Personal Info',
      type: 'User IDs',
      collected: true,
      shared: true,
      purpose: 'App functionality, Analytics, Account management',
      optional: false,
      retention: 'Deleted upon account deletion'
    },
    {
      category: 'Financial Info',
      type: 'Purchase History & Transactions',
      collected: true,
      shared: false,
      purpose: 'App functionality, Fraud prevention, Commercial accounting',
      optional: false,
      retention: 'Retained in anonymized format for statutory commercial accounting'
    },
    {
      category: 'Photos and Videos',
      type: 'Photos',
      collected: true,
      shared: true,
      purpose: 'App functionality (Grocery shopping list upload, Merchant store banners)',
      optional: true,
      retention: 'Stored in Firebase Storage; deleted upon request or account removal'
    },
    {
      category: 'Device or other IDs',
      type: 'Device or other IDs (FCM Push Token)',
      collected: true,
      shared: true,
      purpose: 'App functionality (Push notifications for order & ride status)',
      optional: false,
      retention: 'Deleted upon logout or account deletion'
    }
  ]
};

module.exports = {
  LEGAL_IDENTITY,
  PRIVACY_POLICY_CONTENT,
  TERMS_AND_CONDITIONS_CONTENT,
  GOOGLE_PLAY_DATA_SAFETY_INVENTORY,
};
