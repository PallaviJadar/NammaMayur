import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import SoundManager from '../utils/SoundManager';
import {
  listenToRiderNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteRiderNotification,
  clearAllRiderNotifications,
  registerForPushNotifications,
} from '@fooddelivery/shared/services/notificationService';
import { markBroadcastRead } from '@fooddelivery/shared/services/campaignService';

const NotificationContext = createContext({
  notifications: [],
  unreadCount: 0,
  activePopup: null,
  dismissPopup: () => {},
  handlePopupPress: () => {},
  markAsRead: async () => {},
  markAllAsRead: async () => {},
  deleteNotification: async () => {},
  clearAllNotifications: async () => {},
});

export function NotificationProvider({ children, recipientType = 'RIDER' }) {
  const [riderUser, setRiderUser] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activePopup, setActivePopup] = useState(null);

  const seenIdsRef = useRef(new Set());
  const initialLoadDoneRef = useRef(false);
  const popupTimerRef = useRef(null);
  const activePopupRef = useRef(null);
  const queueRef = useRef([]);

  // Advances the popup queue deterministically
  const displayNextInQueue = useCallback(() => {
    if (popupTimerRef.current) {
      clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }

    if (queueRef.current.length > 0) {
      const nextItem = queueRef.current.shift();
      activePopupRef.current = nextItem;
      setActivePopup(nextItem);

      if (typeof console !== 'undefined' && console.log) {
        console.log(`[RiderRealtime] Popup activated from queue: ${nextItem.id}`);
      }

      // Auto dismiss after 6.5 seconds
      popupTimerRef.current = setTimeout(() => {
        displayNextInQueue();
      }, 6500);
    } else {
      activePopupRef.current = null;
      setActivePopup(null);
    }
  }, []);

  const enqueuePopup = useCallback((notification) => {
    if (!notification || !notification.id) return;

    // Check if already active or already in queue
    if (activePopupRef.current?.id === notification.id) return;
    if (queueRef.current.some((item) => item.id === notification.id)) return;

    if (!activePopupRef.current) {
      activePopupRef.current = notification;
      setActivePopup(notification);

      if (typeof console !== 'undefined' && console.log) {
        console.log(`[RiderRealtime] Popup activated immediately: ${notification.id} - "${notification.title}"`);
      }

      if (popupTimerRef.current) {
        clearTimeout(popupTimerRef.current);
      }
      popupTimerRef.current = setTimeout(() => {
        displayNextInQueue();
      }, 6500);
    } else {
      // If critical priority, put at front of queue, otherwise append
      const isCritical = (notification.priority || '').toUpperCase() === 'CRITICAL';
      if (isCritical) {
        queueRef.current.unshift(notification);
      } else {
        queueRef.current.push(notification);
      }
    }
  }, [displayNextInQueue]);

  // Auth observer
  useEffect(() => {
    if (!auth) return;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setRiderUser(user);
      if (user?.uid) {
        registerForPushNotifications(user.uid, 'RIDER').catch((err) => {
          console.warn('[RiderRealtime] Push registration notice:', err?.message);
        });
      }
    });
    return () => {
      unsubAuth();
    };
  }, []);

  // Real-time Firestore onSnapshot Subscription
  useEffect(() => {
    const riderId = riderUser?.uid;
    if (!riderId) {
      setNotifications([]);
      setUnreadCount(0);
      setActivePopup(null);
      activePopupRef.current = null;
      queueRef.current = [];
      seenIdsRef.current.clear();
      initialLoadDoneRef.current = false;
      return;
    }

    if (typeof console !== 'undefined' && console.log) {
      console.log(`[RiderRealtime] Listener attaching for rider: ${riderId}`);
    }

    const unsubscribe = listenToRiderNotifications(riderId, (notifList, metadata = {}) => {
      const list = Array.isArray(notifList) ? notifList : [];
      setNotifications(list);

      const unread = list.filter((n) => !n.isRead && !n.read).length;
      setUnreadCount(unread);

      // STEP 1: INITIAL SNAPSHOT DEDUPLICATION
      // Existing notifications populate inbox but MUST NOT trigger popup/sound.
      if (metadata.isInitial || !initialLoadDoneRef.current) {
        list.forEach((n) => {
          if (n.id) seenIdsRef.current.add(n.id);
        });
        initialLoadDoneRef.current = true;
        if (typeof console !== 'undefined' && console.log) {
          console.log(`[RiderRealtime] Initial snapshot armed (${list.length} items, ${unread} unread).`);
        }
        return;
      }

      // STEP 2: REALTIME NEW ARRIVALS VIA DOC CHANGES
      const addedDocs = metadata.added && metadata.added.length > 0 ? metadata.added : [];
      const newNotifs = addedDocs.length > 0
        ? addedDocs.filter((n) => n.id && !seenIdsRef.current.has(n.id))
        : list.filter((n) => n.id && !seenIdsRef.current.has(n.id) && !n.isRead && !n.read);

      if (newNotifs.length > 0) {
        for (const item of newNotifs) {
          if (seenIdsRef.current.has(item.id)) continue;
          seenIdsRef.current.add(item.id);

          if (typeof console !== 'undefined' && console.log) {
            console.log(`[RiderRealtime] New notification arrived: ${item.id} - "${item.title}"`);
          }

          // Trigger sound strictly once per notification ID
          SoundManager.playNotification(item.id);

          // Haptic feedback
          try {
            Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
          } catch (e) {}

          // Enqueue for in-app floating banner display
          enqueuePopup(item);
        }
      }
    });

    return () => {
      if (unsubscribe && typeof unsubscribe === 'function') {
        unsubscribe();
      }
      if (popupTimerRef.current) {
        clearTimeout(popupTimerRef.current);
        popupTimerRef.current = null;
      }
      activePopupRef.current = null;
    };
  }, [riderUser?.uid, enqueuePopup]);

  const dismissPopup = () => {
    displayNextInQueue();
  };

  const handlePopupPress = async (popupItem) => {
    const item = popupItem || activePopup;
    if (!item) return;

    dismissPopup();

    // Mark as read in Firestore
    if (item.id) {
      await markAsRead(item.id);
      if (item.broadcastId) {
        try {
          const rId = riderUser?.uid;
          await markBroadcastRead(item.broadcastId, rId);
        } catch (e) {}
      }
    }

    // Handle deep navigation
    const targetLink = item.deepLink || item.route;
    if (targetLink && typeof targetLink === 'string' && targetLink.trim().length > 0) {
      try {
        router.push(targetLink.trim());
        return;
      } catch (err) {
        console.warn('[RiderNotificationContext] Deep link routing notice:', err?.message);
      }
    }

    // If order notification, navigate to active delivery
    if (item.orderId) {
      try {
        router.push({
          pathname: '/active-delivery',
          params: { orderId: item.orderId },
        });
        return;
      } catch (e) {}
    }
  };

  const markAsRead = async (notificationId) => {
    if (!notificationId) return;
    try {
      await markNotificationAsRead(notificationId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('[RiderNotificationContext] markAsRead notice:', err?.message);
    }
  };

  const markAllAsRead = async () => {
    const rId = riderUser?.uid;
    if (!rId) return;
    try {
      await markAllNotificationsAsRead(rId, 'notifications', 'recipientId');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('[RiderNotificationContext] markAllAsRead notice:', err?.message);
    }
  };

  const deleteNotification = async (notificationId) => {
    if (!notificationId) return;
    const rId = riderUser?.uid;
    try {
      await deleteRiderNotification(notificationId, rId);
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.warn('[RiderNotificationContext] deleteNotification notice:', err?.message);
    }
  };

  const clearAllNotifications = async () => {
    const rId = riderUser?.uid;
    if (!rId) return;
    try {
      await clearAllRiderNotifications(rId);
      setNotifications([]);
      setUnreadCount(0);
      setActivePopup(null);
    } catch (err) {
      console.warn('[RiderNotificationContext] clearAllNotifications notice:', err?.message);
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        activePopup,
        dismissPopup,
        handlePopupPress,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAllNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}

export function useRiderNotifications() {
  return useContext(NotificationContext);
}
