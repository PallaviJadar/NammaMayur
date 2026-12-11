import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  listenToGlobalPlatformStatus,
  getPlatformAvailability,
  getGlobalPlatformStatus,
  DEFAULT_PLATFORM_SETTINGS,
} from '@fooddelivery/shared/services/platformAvailabilityService';

const INITIAL_RIDER_LOADING_STATE = {
  isOpen: true,
  status: 'LOADING',
  lifecycle: 'LOADING', // 'LOADING' | 'ACTIVE' | 'CLOSED'
  statusLoading: true,
  isInitialized: false,
  reason: 'LOADING',
  forceStatus: 'NONE',
  mode: 'NORMAL',
  statusText: '● Connecting to Dispatch...',
  subText: '7:00 AM – 12:00 AM',
  badgeText: '',
  badgeColor: '#64748B',
  closedTitle: 'Fleet Dispatch Paused',
  closedMessage: 'The platform is currently offline for new order assignments and ride bookings.',
  reopeningMessage: 'New dispatches will open at 7:00 AM.',
  countdownText: '',
  currentTimeIST: '',
  windowProgressPct: 100,
  operatingHoursText: '7:00 AM – 12:00 AM',
  openingTime: '07:00',
  closingTime: '00:00',
  formattedOpeningTime: '7:00 AM',
  formattedClosingTime: '12:00 AM',
  noticeMessage: '',
  rider: DEFAULT_PLATFORM_SETTINGS.rider,
  rawSettings: DEFAULT_PLATFORM_SETTINGS,
  canTransact: true,
};

const RiderPlatformStatusContext = createContext({
  ...INITIAL_RIDER_LOADING_STATE,
  refreshStatus: async () => {},
});

export function RiderPlatformStatusProvider({ children }) {
  const [platformState, setPlatformState] = useState(INITIAL_RIDER_LOADING_STATE);
  const rawSettingsRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    const safetyTimer = setTimeout(() => {
      if (isMounted) {
        setPlatformState((prev) => {
          if (!prev.isInitialized) {
            const fallback = getPlatformAvailability(DEFAULT_PLATFORM_SETTINGS);
            return {
              ...fallback,
              statusLoading: false,
              isInitialized: true,
              lifecycle: fallback.isOpen ? 'ACTIVE' : 'CLOSED',
            };
          }
          return prev;
        });
      }
    }, 1500);

    const unsubscribe = listenToGlobalPlatformStatus((updatedStatus) => {
      if (!isMounted) return;
      clearTimeout(safetyTimer);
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
      clearTimeout(safetyTimer);
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  // Periodic local time-check every 15s to update countdown smoothly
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
      console.warn('[RiderPlatformStatusContext] refresh error:', e?.message);
    }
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
    rider: platformState.rider,
    rawSettings: platformState.rawSettings,
    canTransact: platformState.isOpen,
    refreshStatus,
  };

  return (
    <RiderPlatformStatusContext.Provider value={value}>
      {children}
    </RiderPlatformStatusContext.Provider>
  );
}

export function useRiderPlatformStatus() {
  return useContext(RiderPlatformStatusContext);
}
