const fs = require('fs');

const newlyBuiltBundle = 'C:\\NM\\I1HD-2026-main\\apps\\user-app\\apps\\user-app\\dist\\_expo\\static\\js\\web\\entry-1d8d8b91eba5b8cab428ddd5ae7076e2.js';
const staleDistBundle = 'C:\\NM\\I1HD-2026-main\\apps\\user-app\\dist\\_expo\\static\\js\\web\\index-21a0078bf65c69f4a88eed103d7cc6a9.js';
const prodBundle = 'C:\\NM\\I1HD-2026-main\\scripts\\deployed_prod_bundle.js';

const newCode = fs.readFileSync(newlyBuiltBundle, 'utf8');
const staleCode = fs.readFileSync(staleDistBundle, 'utf8');
const prodCode = fs.readFileSync(prodBundle, 'utf8');

console.log('Size new build:   ', newCode.length, 'bytes');
console.log('Size stale dist:  ', staleCode.length, 'bytes');
console.log('Size prod bundle: ', prodCode.length, 'bytes');

const checkStrings = [
  'Deliver to',
  'Deliver To',
  'Welcome to NammaMayur',
  'How can we help you today?',
  'Search food, shops, groceries, rides & services...',
  'NammaMayur Services',
  'Food Delivery',
  'Local Shops',
  'Grocery',
  'Taxi & Rides',
  'Popular Food Near You',
  'Popular Dishes',
  'Featured Restaurants',
  'Quality dining delivered to your doorstep',
  'Local Shops & Stores',
  'Supermarket & Grocery',
  'Special Offers & Deals',
  'Rabkavi Banhatti',
];

console.log('\nString | Prod Bundle | Stale Dist | Newly Exported Bundle');
console.log('-------------------------------------------------------------------');
for (const s of checkStrings) {
  const inP = prodCode.includes(s);
  const inS = staleCode.includes(s);
  const inN = newCode.includes(s);
  console.log(`"${s}" | ${inP ? 'YES' : 'NO '} | ${inS ? 'YES' : 'NO '} | ${inN ? 'YES' : 'NO '}`);
}
