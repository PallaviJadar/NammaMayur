const fs = require('fs');

const code = fs.readFileSync('c:\\NM\\I1HD-2026-main\\apps\\user-app\\dist\\_expo\\static\\js\\web\\index-21a0078bf65c69f4a88eed103d7cc6a9.js', 'utf8');

console.log('Bundle length:', code.length);

const terms = [
  'Deliver to',
  'Deliver To',
  'Welcome to NammaMayur',
  'NammaMayur Services',
  'Food Delivery',
  'Local Shops',
  'Grocery',
  'Taxi & Rides',
  'Popular Food',
  'Popular Dishes',
  'Featured Restaurants',
  'Chicken 65',
  'Search food',
  'Search menu',
  'All Restaurants',
  'Categories',
  'Cart',
  'My Orders',
];

for (const t of terms) {
  console.log(`- "${t}": ${code.includes(t)}`);
}
