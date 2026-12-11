import React, { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import {
  loginCustomer as serviceLoginCustomer,
  registerCustomer as serviceRegisterCustomer,
  recoverCustomerPin as serviceRecoverPin,
  logout as serviceLogout,
} from '@fooddelivery/shared/services/authService';
import { registerForPushNotifications } from '@fooddelivery/shared/services/notificationService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let unsubDoc = null;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubDoc) {
        unsubDoc();
        unsubDoc = null;
      }
      if (firebaseUser) {
        registerForPushNotifications(firebaseUser.uid, 'CUSTOMER').catch((err) => {
          console.warn('[AuthContext] Push token registration notice:', err?.message);
        });
        try {
          const userDocRef = doc(db, 'users', firebaseUser.uid);
          unsubDoc = onSnapshot(userDocRef, (snap) => {
            if (snap.exists()) {
              setUser({ uid: firebaseUser.uid, ...snap.data() });
              setIsAuthenticated(true);
            } else {
              const rawPhone = firebaseUser.phoneNumber ? firebaseUser.phoneNumber.replace(/\D/g, '').slice(-10) : '';
              const fallbackProfile = {
                uid: firebaseUser.uid,
                fullName: firebaseUser.displayName || 'Customer',
                phone: rawPhone,
                mobileNumber: rawPhone,
                role: 'customer',
                wallet: 0,
                addresses: [],
                status: 'active',
              };
              setUser(fallbackProfile);
              setIsAuthenticated(true);
            }
            setLoading(false);
          }, (err) => {
            console.error('[AuthContext] Snapshot error:', err?.message);
            setLoading(false);
          });
        } catch (error) {
          console.error('[AuthContext] Error fetching user data:', error?.message);
          const rawPhone = firebaseUser.phoneNumber ? firebaseUser.phoneNumber.replace(/\D/g, '').slice(-10) : '';
          setUser({ uid: firebaseUser.uid, phone: rawPhone, mobileNumber: rawPhone, role: 'customer' });
          setIsAuthenticated(true);
          setLoading(false);
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setLoading(false);
      }
    });

    return () => {
      if (unsubDoc) unsubDoc();
      unsubscribe();
    };
  }, []);

  const login = async (mobileNumber, pin) => {
    const res = await serviceLoginCustomer(mobileNumber, pin);
    setUser(res.profile);
    setIsAuthenticated(true);
    const uid = res?.profile?.uid || res?.user?.uid;
    if (uid) {
      registerForPushNotifications(uid, 'CUSTOMER').catch((err) => {
        console.warn('[AuthContext] Push token registration notice:', err?.message);
      });
    }
    return res;
  };

  const register = async ({ firstName, lastName, fullName, pin, mobileNumber, verifiedUser, referralCode }) => {
    const res = await serviceRegisterCustomer({ firstName, lastName, fullName, pin, mobileNumber, verifiedUser, referralCode });
    setUser(res.profile);
    setIsAuthenticated(true);
    const uid = res?.profile?.uid || res?.user?.uid;
    if (uid) {
      registerForPushNotifications(uid, 'CUSTOMER').catch((err) => {
        console.warn('[AuthContext] Push token registration notice:', err?.message);
      });
    }
    return res;
  };

  const recoverPin = async (newPin, verifiedUser) => {
    return await serviceRecoverPin(newPin, verifiedUser);
  };

  const logout = async () => {
    try {
      await serviceLogout();
    } catch (error) {
      console.error('[AuthContext] Logout error:', error);
    } finally {
      setUser(null);
      setIsAuthenticated(false);
    }
  };

  const updateUser = async (updates) => {
    try {
      if (!user || !user.uid) return;
      await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
      setUser(prev => ({ ...prev, ...updates }));
    } catch (error) {
      console.error('[AuthContext] Update user error:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, isAuthenticated, login, register, recoverPin, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

const defaultAuth = {
  user: null,
  loading: false,
  isAuthenticated: false,
  login: async () => false,
  register: async () => false,
  recoverPin: async () => false,
  logout: async () => {},
  updateUser: async () => {},
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) return defaultAuth;
  return context;
}
