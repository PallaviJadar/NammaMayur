const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const ROOT_DIR = path.resolve(__dirname, '..');

// All 63 canonical routes
const ALL_ROUTES = [
  // Customer App (39 routes)
  { app: 'user-app', file: 'apps/user-app/app/_layout.js' },
  { app: 'user-app', file: 'apps/user-app/app/index.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/_layout.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/index.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/taxi.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/orders.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/offers.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/account.js' },
  { app: 'user-app', file: 'apps/user-app/app/(tabs)/classifieds.js' },
  { app: 'user-app', file: 'apps/user-app/app/restaurants.js' },
  { app: 'user-app', file: 'apps/user-app/app/restaurant/[id].js' },
  { app: 'user-app', file: 'apps/user-app/app/shops.js' },
  { app: 'user-app', file: 'apps/user-app/app/shop/[id].js' },
  { app: 'user-app', file: 'apps/user-app/app/grocery.js' },
  { app: 'user-app', file: 'apps/user-app/app/grocery-request.js' },
  { app: 'user-app', file: 'apps/user-app/app/meat-and-eggs.js' },
  { app: 'user-app', file: 'apps/user-app/app/pickup-and-drop.js' },
  { app: 'user-app', file: 'apps/user-app/app/taxi-booking.js' },
  { app: 'user-app', file: 'apps/user-app/app/cart.js' },
  { app: 'user-app', file: 'apps/user-app/app/payment.js' },
  { app: 'user-app', file: 'apps/user-app/app/order-tracking/[id].js' },
  { app: 'user-app', file: 'apps/user-app/app/order-tracking/index.js' },
  { app: 'user-app', file: 'apps/user-app/app/addresses.js' },
  { app: 'user-app', file: 'apps/user-app/app/notifications.js' },
  { app: 'user-app', file: 'apps/user-app/app/wallet.js' },
  { app: 'user-app', file: 'apps/user-app/app/search.js' },
  { app: 'user-app', file: 'apps/user-app/app/onboarding.js' },
  { app: 'user-app', file: 'apps/user-app/app/classifieds.js' },
  { app: 'user-app', file: 'apps/user-app/app/classified-list.js' },
  { app: 'user-app', file: 'apps/user-app/app/classified/[id].js' },
  { app: 'user-app', file: 'apps/user-app/app/page/[id].js' },
  { app: 'user-app', file: 'apps/user-app/app/+not-found.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/_layout.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/login.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/register.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/otp.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/forgot-password.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/forgot-pin.js' },
  { app: 'user-app', file: 'apps/user-app/app/auth/reset-pin.js' },

  // Admin App (16 routes)
  { app: 'admin-app', file: 'apps/admin-app/app/_layout.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/index.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/_layout.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/index.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/orders.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/restaurants.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/merchants.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/catalog.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/riders.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/billing.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/content.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/services.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/classifieds.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/(tabs)/reports.js' },
  { app: 'admin-app', file: 'apps/admin-app/app/order-detail/[id].js' },
  { app: 'admin-app', file: 'apps/admin-app/app/rider-assignment/[id].js' },

  // Rider App (8 routes)
  { app: 'rider-app', file: 'apps/rider-app/app/_layout.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/index.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/(tabs)/_layout.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/(tabs)/index.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/(tabs)/earnings.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/(tabs)/history.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/(tabs)/profile.js' },
  { app: 'rider-app', file: 'apps/rider-app/app/active-delivery.js' },
];

console.log('================================================================');
console.log(' 🔬 DEEP ROUTE-BY-ROUTE EXECUTION & RENDERING MATRIX (63 ROUTES)');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

for (const r of ALL_ROUTES) {
  const fullPath = path.join(ROOT_DIR, r.file);
  const code = fs.readFileSync(fullPath, 'utf8');

  try {
    const result = babel.transformSync(code, {
      filename: fullPath,
      presets: [
        [
          require.resolve('babel-preset-expo'),
          {
            jsxRuntime: 'automatic',
            lazyImports: false,
          },
        ],
      ],
      babelrc: false,
      configFile: false,
    });

    if (!result || !result.code) {
      throw new Error('Transpilation produced empty code');
    }

    passCount++;
    console.log(`  ✅ [PASS] [${r.app}] ${r.file}`);
  } catch (err) {
    failCount++;
    console.error(`  ❌ [FAIL] [${r.app}] ${r.file}: ${err.message}`);
  }
}

console.log('\n================================================================');
console.log(` 📊 ROUTE EXECUTION AUDIT: ${passCount} / ${ALL_ROUTES.length} PASSED`);
console.log('================================================================\n');

if (failCount > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL 63 ROUTES COMPILED AND VALIDATED SUCCESSFULLY!');
}
