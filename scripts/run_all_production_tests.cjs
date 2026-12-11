const { execSync } = require('child_process');

const SUITES = [
  { name: 'Rider Settlement Engine Core & Financials E2E', script: 'scripts/test_rider_settlement_production_e2e.cjs' },
  { name: 'Rider Settlement Security Rules & RBAC Permissions', script: 'scripts/test_rider_settlement_permissions.cjs' },
  { name: 'Firestore Security Rules Deep RBAC Simulation', script: 'scripts/test_firestore_settlement_rules_simulation.cjs' },
  { name: 'Rider Settlement Atomic Batch Commit Integrity', script: 'scripts/test_rider_settlement_atomicity.cjs' },
  { name: 'Rider Settlement Partial Payout & Fractional Balances', script: 'scripts/test_rider_settlement_partial.cjs' },
  { name: 'Rider Settlement Idempotency & Double-Click Safety', script: 'scripts/test_rider_settlement_idempotency.cjs' },
  { name: 'Rider Settlement Realtime Synchronicity & Subscriptions', script: 'scripts/test_rider_settlement_realtime.cjs' },
  { name: 'Rider Settlement Transaction-Level Mapping & Formats', script: 'scripts/test_rider_settlement_transaction_mapping.cjs' },
  { name: 'Campaign Export Collision & Shared Regression', script: 'scripts/test_campaign_export_collision_regression.cjs' },
  { name: 'Campaign Lifecycle & Realtime Sync E2E', script: 'scripts/test_campaign_realtime_e2e.cjs' },
  { name: 'Play Store Readiness & Privacy/Legal Audit', script: 'scripts/test_playstore_readiness_e2e.cjs' },
  { name: 'Admin Nav Drawer & Module Routes', script: 'scripts/test_admin_nav_drawer_routes.js' },
  { name: 'Rider App Route-by-Route Runtime Integrity', script: 'scripts/test_rider_routes_runtime.cjs' },
  { name: 'Live Firebase Real-World Rider Settlement Verification', script: 'scripts/test_live_firebase_rider_settlement.cjs' },
  { name: 'Live Firebase Production Hosting Endpoints (HTTP 200)', script: 'scripts/test_live_production_urls.cjs' },
  { name: 'Native Google Maps Location Picker Integration', script: 'scripts/test_google_maps_location_picker_e2e.cjs' },
  { name: 'I1HD Google Maps Complete Production Configuration', script: 'scripts/test_google_maps_complete_config_e2e.cjs' },
  { name: 'Tab Screens Back Button Navigation Integrity', script: 'scripts/test_tab_back_buttons.cjs' },
  { name: 'Admin Rider Details Modal Mobile UI Responsiveness', script: 'scripts/test_admin_rider_modal_mobile_ui.cjs' },
  { name: 'Final Black-Box Multi-User Production Workflows', script: 'scripts/test_blackbox_production_workflows.cjs' },
  { name: 'Marketing & Promotions 30-Point Production E2E Verification', script: 'scripts/test_marketing_and_promotions_production_e2e.cjs' },
  { name: 'Broadcast Push Notification Pipeline E2E', script: 'scripts/test_broadcast_notifications_e2e.cjs' },
  { name: 'Popup Ads Lifecycle & Analytics Impression Tracking', script: 'scripts/test_popup_ads_lifecycle_e2e.cjs' },
  { name: 'Real Offers & Zero-Mock Promo Lifecycle E2E', script: 'scripts/test_real_offers_lifecycle_e2e.cjs' },
  { name: 'Universal Billing Engine 6-Service E2E', script: 'scripts/test_universal_billing_engine_e2e.cjs' },
  { name: 'Service-Wise Payment QR Code & Realtime Sync E2E', script: 'scripts/test_service_wise_payment_qr_realtime_e2e.cjs' },
  { name: 'Customer Cart Quantity Controls & Add More Items E2E', script: 'scripts/test_cart_quantity_and_add_more_items_e2e.cjs' },
  { name: 'Complete Merchant Management Real-World Functional Audit', script: 'scripts/test_complete_merchant_functional_audit.cjs' },
  { name: 'Business Reports Production E2E Verification', script: 'scripts/test_business_reports_production_e2e.cjs' },
  { name: 'Admin Runtime Navigation & History PopState E2E', script: 'scripts/test_admin_runtime_navigation_history_e2e.cjs' },
  { name: 'User App Performance & Loading Architecture E2E', script: 'scripts/test_user_app_performance_e2e.cjs' },
  { name: 'Real Broadcast Notifications with Sound + Popup E2E', script: 'scripts/test_broadcast_notification_sound_popup_realtime_e2e.cjs' },
  { name: 'Instant Real-time Broadcast Popup & Sound Verification', script: 'scripts/test_broadcast_popup_realtime_instant_e2e.cjs' },
  { name: 'Central Real-Time Notification System (Customer + Rider + Admin)', script: 'scripts/test_realtime_notification_system_e2e.cjs' },
  { name: 'Unified Real-Time Notifications & Admin Reviews Engine E2E', script: 'scripts/test_unified_notification_realtime_e2e.cjs' },
  { name: 'Global Platform Status & Support Routes Realtime E2E', script: 'scripts/test_global_platform_status_support_realtime_e2e.cjs' },
  { name: 'Global Platform Availability & Realtime IST Schedule E2E', script: 'scripts/test_global_platform_availability_e2e.cjs' },
  { name: 'User App Performance & Route Loading Architecture E2E', script: 'scripts/test_user_app_performance_loading_e2e.cjs' },
  { name: 'Global Platform Status & Realtime Closed UX 36-Point E2E', script: 'scripts/test_global_platform_status_realtime_e2e.cjs' },
  { name: 'Platform Hydration & Three-State Lifecycle E2E', script: 'scripts/test_platform_hydration_and_lifecycle_e2e.cjs' },
  { name: 'Production Fresh Start Permanent Data Audit', script: 'scripts/production_fresh_start_audit.cjs' },
  { name: 'Production 3-App Exported Bundles Audit', script: 'scripts/verify_production_bundles.cjs' },
  { name: 'Live Firebase Hosting Production URLs Verification E2E', script: 'scripts/verify_live_firebase_hosting_e2e.cjs' },
];

console.log('================================================================');
console.log('🌟 NAMMAMAYUR: RUNNING COMPLETE PRODUCTION VERIFICATION SUITE');
console.log('================================================================\n');

let allPassed = true;
let totalPassedCount = 0;

for (const suite of SUITES) {
  console.log(`\n▶ RUNNING: ${suite.name} (${suite.script})`);
  try {
    const out = execSync(`node ${suite.script}`, { encoding: 'utf8', stdio: 'pipe' });
    console.log(out.trim());
    console.log(`✅ [SUITE PASSED] ${suite.name}`);
    totalPassedCount++;
  } catch (err) {
    allPassed = false;
    console.error(`❌ [SUITE FAILED] ${suite.name}`);
    if (err.stdout) console.error(err.stdout);
    if (err.stderr) console.error(err.stderr);
    if (!err.stdout && !err.stderr) console.error(err.message);
    process.exit(1);
  }
}

if (allPassed) {
  console.log('\n================================================================');
  console.log(`🎉🎉 100% PASS: ALL ${totalPassedCount}/${SUITES.length} COMPREHENSIVE PRODUCTION TEST SUITES PASSED!`);
  console.log('================================================================\n');
}
