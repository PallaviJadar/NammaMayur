const fs = require('fs');

const envAdmin = fs.readFileSync('apps/admin-app/.env', 'utf8');
const match = envAdmin.match(/EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY\s*=\s*(.*)/);
const webKey = match ? match[1].trim() : '';

const bundlePath = 'apps/admin-app/dist_admin_web/_expo/static/js/web/index-ecdfaca61caa118785fab99476ce43cf.js';
const bundle = fs.readFileSync(bundlePath, 'utf8');

console.log('--- ADMIN WEB BUNDLE VERIFICATION ---');
console.log('Bundle file:', bundlePath);
console.log('Bundle size:', (bundle.length / (1024 * 1024)).toFixed(2), 'MB');
console.log('1. Web Maps API key is configured & length > 20:', !!webKey && webKey.length > 20);
console.log('2. Bundle contains configured Web Maps API key:', bundle.includes(webKey));
console.log('3. Bundle contains srcDoc iframe implementation:', bundle.includes('srcDoc') || bundle.includes('googleMapsWebHtml'));
console.log('4. Bundle contains empty key parameter (maps/api/js?key=&):', bundle.includes('maps/api/js?key=&') || bundle.includes('maps/api/js?key=""') || bundle.includes("maps/api/js?key=''"));
console.log('5. Bundle contains top-level DOM map container (google-maps-web-canvas):', bundle.includes('google-maps-web-canvas'));
console.log('6. Bundle contains SDK script ID (google-maps-web-sdk-script):', bundle.includes('google-maps-web-sdk-script'));
console.log('7. Bundle contains clean loading & error overlay:', bundle.includes('mapLoadingOverlay') && bundle.includes('mapErrorCard'));
console.log('8. Bundle contains retry button (retry-load-map-btn):', bundle.includes('retry-load-map-btn'));
console.log('--------------------------------------');
