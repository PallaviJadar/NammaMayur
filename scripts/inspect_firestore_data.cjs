const { db } = require('../packages/shared/firebaseConfig.js');
const { collection, getDocs } = require('firebase/firestore');

async function test() {
  console.log('--- Merchants in Firestore ---');
  const snap = await getDocs(collection(db, 'merchants'));
  console.log('Total merchants count:', snap.docs.length);
  snap.docs.forEach(d => {
    const data = d.data();
    console.log(`Merchant [${d.id}] name: "${data.name}" | type: "${data.businessType}" | status: "${data.status}"`);
  });

  console.log('\n--- Products in Firestore ---');
  const pSnap = await getDocs(collection(db, 'products'));
  console.log('Total products count:', pSnap.docs.length);
  for (const d of pSnap.docs) {
    const data = d.data();
    console.log(`Product [${d.id}] "${data.name}" -> merchantId: "${data.merchantId}", restaurantId: "${data.restaurantId}", category: "${data.category}", price: ${data.price || data.finalPrice}`);
  }

  process.exit(0);
}

test().catch(e => {
  console.error(e);
  process.exit(1);
});
