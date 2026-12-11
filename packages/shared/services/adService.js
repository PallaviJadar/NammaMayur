/**
 * Ad Service - NammaMayur Affiliate Marketing & Local Business Promotion Engine
 * 100% Real Firebase Integration (your-firebase-project-id)
 */

import { isFirebaseConfigured, db } from '../firebaseConfig';
import { collection, addDoc, getDocs, doc, setDoc, updateDoc, increment } from 'firebase/firestore';

export const AD_TYPE = {
  AFFILIATE: 'AFFILIATE',
  LOCAL_BUSINESS: 'LOCAL_BUSINESS',
  CAMPAIGN: 'CAMPAIGN',
};

const localAdsStore = [];

export const getAdvertisements = async (typeFilter = null) => {
  if (!isFirebaseConfigured || !db) return localAdsStore;
  try {
    const snap = await getDocs(collection(db, 'advertisements'));
    if (snap.empty) return localAdsStore;

    const ads = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (typeFilter) return ads.filter(a => a.type === typeFilter);
    return ads;
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching ads:', error?.message);
    return localAdsStore;
  }
};

export const createAdvertisement = async (adData) => {
  const newId = adData.id || `ad_${Date.now()}`;
  const now = new Date().toISOString();

  const adRecord = {
    id: newId,
    title: adData.title || 'New Campaign',
    type: adData.type || AD_TYPE.AFFILIATE, // AFFILIATE, LOCAL_BUSINESS, CAMPAIGN
    description: adData.description || '',
    bannerUrl: adData.bannerUrl || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=500&q=60',
    affiliateUrl: adData.affiliateUrl || '',
    ctaText: adData.ctaText || 'Learn More',
    category: adData.category || 'General',
    targetBusinessId: adData.targetBusinessId || null,
    impressions: 0,
    clicks: 0,
    priority: adData.priority || 1,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  localAdsStore.unshift(adRecord);

  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, 'advertisements', newId), adRecord);
    } catch (error) {
      console.warn('[NammaMayur Firebase] Error writing ad to Firestore:', error?.message);
    }
  }

  return adRecord;
};

export const trackAdClick = async (adId) => {
  const ad = localAdsStore.find(a => a.id === adId);
  if (ad) ad.clicks = (ad.clicks || 0) + 1;

  if (isFirebaseConfigured && db) {
    try {
      const adRef = doc(db, 'advertisements', adId);
      await updateDoc(adRef, { clicks: increment(1) });
    } catch (error) {
      console.warn('[NammaMayur Ad Analytics] Click tracking notice:', error?.message);
    }
  }
};

export const trackAdImpression = async (adId) => {
  const ad = localAdsStore.find(a => a.id === adId);
  if (ad) ad.impressions = (ad.impressions || 0) + 1;

  if (isFirebaseConfigured && db) {
    try {
      const adRef = doc(db, 'advertisements', adId);
      await updateDoc(adRef, { impressions: increment(1) });
    } catch (error) {
      console.warn('[NammaMayur Ad Analytics] Impression tracking notice:', error?.message);
    }
  }
};
