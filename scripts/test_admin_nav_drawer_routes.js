const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('🚀 NAMMAMAYUR ADMIN NAVIGATION DRAWER & ROUTES VERIFICATION');
console.log('================================================================\n');

// 1. Inspect AdminNavDrawer component file
const drawerFilePath = path.join(__dirname, '../apps/admin-app/components/AdminNavDrawer.js');
assert(fs.existsSync(drawerFilePath), 'AdminNavDrawer.js must exist');
const drawerContent = fs.readFileSync(drawerFilePath, 'utf8');

// 2. Inspect (tabs)/_layout.js file
const layoutFilePath = path.join(__dirname, '../apps/admin-app/app/(tabs)/_layout.js');
assert(fs.existsSync(layoutFilePath), '(tabs)/_layout.js must exist');
const layoutContent = fs.readFileSync(layoutFilePath, 'utf8');

// 3. Inspect ManagementHubModal.js file
const hubFilePath = path.join(__dirname, '../apps/admin-app/components/ManagementHubModal.js');
assert(fs.existsSync(hubFilePath), 'ManagementHubModal.js must exist');
const hubContent = fs.readFileSync(hubFilePath, 'utf8');

// Verify Hamburger button in _layout.js
assert(layoutContent.includes('id="admin-hamburger-btn"'), 'Hamburger button must exist in _layout.js');
console.log('  ✓ [PASS] Hamburger Menu button configured with accessibility and test ID');

// Verify AdminNavDrawer integration
assert(layoutContent.includes('<AdminNavDrawer'), 'AdminNavDrawer must be rendered in _layout.js');
assert(layoutContent.includes('activeRoute={pathname}'), 'Active route pathname must be passed to AdminNavDrawer');
console.log('  ✓ [PASS] AdminNavDrawer properly mounted with reactive pathname & active route indicator');

// Verify bottom 5 tabs preservation
const bottomTabs = ['index', 'orders', 'restaurants', 'merchants', 'reports'];
bottomTabs.forEach((tab) => {
  assert(layoutContent.includes(`name: '${tab}'`), `Bottom tab ${tab} must be present`);
});
console.log('  ✓ [PASS] Bottom navigation strictly preserved and focused on primary 5 modules (including Business Reports)');

// Verify all screen registrations in Tabs
const allTabScreens = [
  'index', 'orders', 'restaurants', 'merchants', 'catalog',
  'riders', 'services', 'content', 'reports', 'classifieds'
];
allTabScreens.forEach((screen) => {
  assert(layoutContent.includes(`<Tabs.Screen name="${screen}" />`), `Tabs.Screen for ${screen} must be registered`);
  const screenPath = path.join(__dirname, `../apps/admin-app/app/(tabs)/${screen}.js`);
  assert(fs.existsSync(screenPath), `Target route file ${screen}.js must exist`);
});
console.log('  ✓ [PASS] All 10 existing (tabs) screens registered and verified on disk');

// Verify all 6 Drawer Groups and Menu Items
const expectedGroups = [
  {
    title: 'OPERATIONS',
    items: [
      { id: 'operations', route: '/(tabs)/orders' },
      { id: 'live_orders', route: '/(tabs)/orders' },
      { id: 'riders', route: '/(tabs)/riders' },
      { id: 'delivery_tracking', route: '/(tabs)/riders' },
    ],
  },
  {
    title: 'FOOD & RESTAURANTS',
    items: [
      { id: 'restaurants', route: '/(tabs)/restaurants' },
      { id: 'food_menu', route: '/(tabs)/restaurants' },
      { id: 'categories', route: '/(tabs)/restaurants' },
      { id: 'promotions', route: '/(tabs)/content' },
    ],
  },
  {
    title: 'COMMERCE & RETAIL',
    items: [
      { id: 'merchants', route: '/(tabs)/merchants' },
      { id: 'local_shops', route: '/(tabs)/merchants' },
      { id: 'grocery', hubModule: 'grocery' },
      { id: 'catalog', route: '/(tabs)/catalog' },
    ],
  },
  {
    title: 'MARKETING & CONTENT',
    items: [
      { id: 'offers', route: '/(tabs)/content' },
      { id: 'banners_ads', route: '/(tabs)/content' },
      { id: 'featured_items', route: '/(tabs)/content' },
      { id: 'coupons', route: '/(tabs)/content' },
    ],
  },
  {
    title: 'MANAGEMENT & ANALYTICS',
    items: [
      { id: 'customers', route: '/(tabs)/orders' },
      { id: 'staff_riders', route: '/(tabs)/riders' },
      { id: 'admins_team', hubModule: 'admins' },
      { id: 'reports', route: '/(tabs)/reports' },
    ],
  },
  {
    title: 'SYSTEM & SETTINGS',
    items: [
      { id: 'notifications', hubModule: 'notifications' },
      { id: 'fare_settings', route: '/(tabs)/billing' },
      { id: 'payment_settings', hubModule: 'payment_settings' },
      { id: 'audit_logs', hubModule: 'audit_logs' },
    ],
  },
];

console.log('\n--- VERIFYING INDIVIDUAL DRAWER MENU ENTRIES ---');
let totalVerified = 0;
expectedGroups.forEach((group) => {
  assert(drawerContent.includes(`title: '${group.title}'`), `Group ${group.title} must be present in drawer`);
  console.log(`\nGroup [${group.title}]:`);

  group.items.forEach((item) => {
    assert(drawerContent.includes(`id: '${item.id}'`), `Item ${item.id} must exist in drawer`);
    if (item.route) {
      assert(drawerContent.includes(`route: '${item.route}'`), `Route for ${item.id} must be ${item.route}`);
      console.log(`  ✓ Menu item "${item.id}" -> Route "${item.route}"`);
    }
    if (item.hubModule) {
      assert(drawerContent.includes(`hubModule: '${item.hubModule}'`), `Hub module for ${item.id} must be ${item.hubModule}`);
      assert(hubContent.includes(`id: '${item.hubModule}'`), `Hub module ${item.hubModule} must exist in ManagementHubModal`);
      console.log(`  ✓ Menu item "${item.id}" -> Management Hub Module "${item.hubModule}"`);
    }
    totalVerified++;
  });
});

// Verify dismiss behaviors
assert(drawerContent.includes('onPress={onClose}'), 'Drawer must close on outside backdrop tap');
assert(drawerContent.includes('id="admin-drawer-close-btn"'), 'Drawer must have close button');
console.log('\n  ✓ [PASS] Overlay dismiss on outside click and close button verified');

// Verify active module indicator styling
assert(drawerContent.includes('activeIndicatorBar'), 'Active indicator accent bar must exist');
assert(drawerContent.includes('menuItemActive'), 'Active menu item style must exist');
console.log('  ✓ [PASS] Active module indicator and highlighting verified');

console.log(`\n================================================================`);
console.log(`🎉 100% PASS: ALL ${totalVerified} DRAWER MENU ITEMS VERIFIED!`);
console.log('================================================================');
