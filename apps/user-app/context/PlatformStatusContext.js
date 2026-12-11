import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  listenToGlobalPlatformStatus,
  getPlatformAvailability,
  getGlobalPlatformStatus,
  DEFAULT_PLATFORM_SETTINGS,
} from '@fooddelivery/shared/services/platformAvailabilityService';

const DEFAULT_AVAILABILITY = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);

const INITIAL_ACTIVE_STATE = {
  ...DEFAULT_AVAILABILITY,
  isOpen: true,
  status: 'OPEN',
  lifecycle: 'ACTIVE',
  reason: 'ACTIVE',
  statusLoading: false,
  isInitialized: true,
  canTransact: true,
  rawSettings: DEFAULT_PLATFORM_SETTINGS,
};

const PlatformStatusContext = createContext({
  ...INITIAL_ACTIVE_STATE,
  refreshStatus: async () => {},
  checkTransactionAllowed: () => ({ allowed: true }),
});

export function PlatformStatusProvider({ children }) {
  const [platformState, setPlatformState] = useState(INITIAL_ACTIVE_STATE);
  const rawSettingsRef = useRef(DEFAULT_PLATFORM_SETTINGS);

  // Single authoritative Firestore realtime listener at provider root with safety timeout
  useEffect(() => {
    let isMounted = true;

    // Safety fallback: if Firestore is offline or slow, never block the app indefinitely
    const fallbackTimer = setTimeout(() => {
      if (!isMounted) return;
      if (!rawSettingsRef.current) {
        const fallback = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);
        rawSettingsRef.current = DEFAULT_PLATFORM_SETTINGS;
        setPlatformState((prev) => {
          if (prev.isInitialized) return prev;
          return {
            ...prev,
            ...fallback,
            statusLoading: false,
            isInitialized: true,
            lifecycle: fallback.isOpen ? 'ACTIVE' : 'CLOSED',
            rawSettings: DEFAULT_PLATFORM_SETTINGS,
          };
        });
      }
    }, 2500);

    const unsubscribe = listenToGlobalPlatformStatus((updatedStatus) => {
      if (!isMounted) return;
      clearTimeout(fallbackTimer);
      rawSettingsRef.current = updatedStatus.rawSettings || DEFAULT_PLATFORM_SETTINGS;
      setPlatformState({
        ...updatedStatus,
        statusLoading: false,
        isInitialized: true,
        lifecycle: updatedStatus.isOpen ? 'ACTIVE' : 'CLOSED',
      });
    });

    return () => {
      isMounted = false;
      clearTimeout(fallbackTimer);
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  // Periodic local time-check every 15s to update countdown smoothly after initialization
  useEffect(() => {
    const timer = setInterval(() => {
      if (rawSettingsRef.current) {
        const reEval = getPlatformAvailability(rawSettingsRef.current);
        setPlatformState((prev) => ({
          ...prev,
          ...reEval,
          statusLoading: false,
          isInitialized: true,
          lifecycle: reEval.isOpen ? 'ACTIVE' : 'CLOSED',
          rawSettings: rawSettingsRef.current,
        }));
      }
    }, 15000);

    return () => clearInterval(timer);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const fresh = await getGlobalPlatformStatus();
      if (fresh) {
        rawSettingsRef.current = fresh.rawSettings || DEFAULT_PLATFORM_SETTINGS;
        setPlatformState({
          ...fresh,
          statusLoading: false,
          isInitialized: true,
          lifecycle: fresh.isOpen ? 'ACTIVE' : 'CLOSED',
        });
      }
    } catch (e) {
      console.warn('[PlatformStatusContext] refresh error:', e?.message);
    }
  }, []);

  const checkTransactionAllowed = useCallback((serviceName = 'orders') => {
    // If still hydrating/loading, do not block prematurely
    if (!rawSettingsRef.current) {
      return { allowed: true };
    }

    const current = getPlatformAvailability(rawSettingsRef.current);
    if (!current.isOpen) {
      if (current.reason === 'MANUALLY_INACTIVE' || current.reason === 'FORCE_CLOSED') {
        const title = current.customer?.title || current.closedTitle || 'NammaMayur Currently Unavailable';
        const msg = current.customer?.message || current.closedMessage || current.subText || 'NammaMayur is currently unavailable. Please try again later.';
        return {
          allowed: false,
          reason: current.reason,
          title,
          message: msg,
        };
      }
      return {
        allowed: false,
        reason: current.reason,
        title: current.customer?.title || current.closedTitle || 'NammaMayur is Closed',
        message: current.customer?.message || current.closedMessage || `We are closed right now. Operating hours are ${current.formattedOpeningTime} to ${current.formattedClosingTime}. New ${serviceName} will resume at ${current.formattedOpeningTime}.`,
      };
    }
    return { allowed: true };
  }, []);

  const value = {
    isOpen: platformState.isOpen,
    status: platformState.status,
    lifecycle: platformState.lifecycle,
    statusLoading: platformState.statusLoading,
    isInitialized: platformState.isInitialized,
    reason: platformState.reason,
    forceStatus: platformState.forceStatus || 'NONE',
    mode: platformState.mode || 'NORMAL',
    statusText: platformState.statusText,
    subText: platformState.subText,
    badgeText: platformState.badgeText,
    badgeColor: platformState.badgeColor,
    closedTitle: platformState.closedTitle,
    closedMessage: platformState.closedMessage,
    reopeningMessage: platformState.reopeningMessage,
    countdownText: platformState.countdownText,
    currentTimeIST: platformState.currentTimeIST,
    windowProgressPct: platformState.windowProgressPct,
    operatingHoursText: platformState.operatingHoursText,
    openingTime: platformState.openingTime,
    closingTime: platformState.closingTime,
    formattedOpeningTime: platformState.formattedOpeningTime,
    formattedClosingTime: platformState.formattedClosingTime,
    noticeMessage: platformState.noticeMessage,
    customer: platformState.customer,
    rider: platformState.rider,
    rawSettings: platformState.rawSettings,
    canTransact: platformState.isOpen,
    refreshStatus,
    checkTransactionAllowed,
  };

  return (
    <PlatformStatusContext.Provider value={value}>
      {children}
    </PlatformStatusContext.Provider>
  );
}

export function usePlatformStatus() {
  return useContext(PlatformStatusContext);
}
