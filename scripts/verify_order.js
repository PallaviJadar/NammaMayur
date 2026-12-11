const { initializeApp, getApps } = require('firebase/app');
const { getFirestore, doc, getDoc } = require('firebase/firestore');
const { firebaseConfig } = require('../packages/shared/firebase/config');

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const db = getFirestore(app);

async function checkOrder(orderId) {
  const snap = await getDoc(doc(db, 'orders', orderId));
  if (!snap.exists()) {
    console.log('Order not found:', orderId);
    return;
  }
  const data = snap.data();
  console.log('=== FIRESTORE ORDER VERIFICATION ===');
  console.log('ORDER ID:', snap.id);
  console.log('STATUS:', data.status);
  console.log('CASH COLLECTED:', data.isCashCollected, data.cashCollected);
  console.log('CUSTOMER VERIFIED:', data.customerVerified, data.otpVerified);
  console.log('COMPLETED AT:', data.deliveredAt || data.completedAt);
}

const id = process.argv[2] || 'FD_PHYSICAL_T1_001';
checkOrder(id).then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
