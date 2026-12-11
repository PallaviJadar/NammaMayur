import { db, isFirebaseConfigured, storage } from '../firebaseConfig';
import { collection, doc, addDoc, updateDoc, getDocs, deleteDoc, query, where, orderBy, getDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

/**
 * Get approved classifieds for a specific category
 */
export const getClassifieds = async (categoryId) => {
  if (!isFirebaseConfigured) return [];
  const q = query(
    collection(db, 'classifieds'), 
    where('categoryId', '==', categoryId),
    where('status', '==', 'approved'),
    where('isActive', '==', true),
    orderBy('createdAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

/**
 * Get all pending classifieds (Admin)
 */
export const getPendingClassifieds = async () => {
  if (!isFirebaseConfigured) return [];
  const q = query(collection(db, 'classifieds'), where('status', '==', 'pending'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

/**
 * Post a new classified ad (User)
 */
export const addClassified = async (classifiedData, imageFiles = []) => {
  if (!isFirebaseConfigured) return null;
  
  let imageUrls = [];
  for (const file of imageFiles) {
    const storageRef = ref(storage, `classifieds/${Date.now()}_${file.name}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    imageUrls.push(url);
  }

  const docRef = await addDoc(collection(db, 'classifieds'), {
    ...classifiedData,
    images: imageUrls,
    status: classifiedData.status || 'pending',
    isActive: true,
    createdAt: new Date().toISOString(),
  });
  return docRef.id;
};

/**
 * Update classified status (Admin approve/reject)
 */
export const updateClassifiedStatus = async (classifiedId, status) => {
  if (!isFirebaseConfigured) return;
  await updateDoc(doc(db, 'classifieds', classifiedId), { 
    status, 
    updatedAt: new Date().toISOString() 
  });
};

/**
 * Delete a classified ad (User/Admin)
 */
export const deleteClassified = async (classifiedId) => {
  if (!isFirebaseConfigured) return;
  await deleteDoc(doc(db, 'classifieds', classifiedId));
};

/**
 * Get a single classified ad by ID
 */
export const getClassifiedById = async (id) => {
  if (!isFirebaseConfigured) return null;
  const snap = await getDoc(doc(db, 'classifieds', id));
  if (snap.exists()) {
    return { id: snap.id, ...snap.data() };
  }
  return null;
};
