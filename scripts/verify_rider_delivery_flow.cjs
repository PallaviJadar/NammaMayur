const { initializeApp } = require('firebase/app');
const { getFirestore, doc, getDoc, updateDoc } = require('firebase/firestore');

const firebaseConfig = {
  apiKey: "AIzaSyDummyKeyForTestingOnly",
  projectId: "nammamayur-delivery",
};

async function testOrder() {
  console.log('--- Testing Order #FD426719 State ---');
  // We can require the shared services directly
  try {
    const orderService = require('./packages/shared/services/orderService.js');
    console.log('Exported orderService keys:', Object.keys(orderService));
  } catch (e) {
    console.log('Direct require note:', e.message);
  }
}

testOrder();
