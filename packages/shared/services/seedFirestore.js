/**
 * Firestore Database Seeder for Project your-firebase-project-id
 * 100% Real Firebase Integration - Zero Demo Merchants Seeding
 */

import { db } from '../firebaseConfig';
import { collection, getDocs, doc, setDoc } from 'firebase/firestore';

const INITIAL_FOOD_CATEGORIES = [
  { id: 'cat_1', name: 'Biryani', emoji: '🍛', isActive: true, displayOrder: 1 },
  { id: 'cat_2', name: 'North Indian', emoji: '🍜', isActive: true, displayOrder: 2 },
  { id: 'cat_3', name: 'South Indian', emoji: '🥘', isActive: true, displayOrder: 3 },
  { id: 'cat_4', name: 'Breakfast', emoji: '🥞', isActive: true, displayOrder: 4 },
  { id: 'cat_5', name: 'Chinese', emoji: '🍜', isActive: true, displayOrder: 5 },
  { id: 'cat_6', name: 'Starters', emoji: '🥗', isActive: true, displayOrder: 6 },
  { id: 'cat_7', name: 'Pizza', emoji: '🍕', isActive: true, displayOrder: 7 },
  { id: 'cat_8', name: 'Desserts', emoji: '🍰', isActive: true, displayOrder: 8 },
];

const INITIAL_CLASSIFIED_CATEGORIES = [
  { id: 'ccat_1', name: 'Grocery', icon: '🛒', color: '#4CAF50', isActive: true, displayOrder: 1 },
  { id: 'ccat_2', name: 'Car Rent', icon: '🚙', color: '#795548', isActive: true, displayOrder: 2 },
  { id: 'ccat_3', name: 'Rent & Lease', icon: '🏠', color: '#3F51B5', isActive: true, displayOrder: 3 },
  { id: 'ccat_4', name: 'Jobs', icon: '💼', color: '#009688', isActive: true, displayOrder: 4 },
];

export async function seedFirestoreCollections() {
  if (!db) return;

  try {
    // 1. Seed foodCategories
    const foodCatSnap = await getDocs(collection(db, 'foodCategories'));
    if (foodCatSnap.empty) {
      for (const item of INITIAL_FOOD_CATEGORIES) {
        await setDoc(doc(db, 'foodCategories', item.id), item);
      }
    }

    // 2. Seed classifiedCategories
    const classCatSnap = await getDocs(collection(db, 'classifiedCategories'));
    if (classCatSnap.empty) {
      for (const item of INITIAL_CLASSIFIED_CATEGORIES) {
        await setDoc(doc(db, 'classifiedCategories', item.id), item);
      }
    }
  } catch (err) {
    console.warn('[NammaMayur Firebase] Seeding notice:', err?.message);
  }
}
