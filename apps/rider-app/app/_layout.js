import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import { ToastProvider } from '../components/ui/Toast';
import { NotificationProvider } from '../context/NotificationContext';
import InAppNotificationBanner from '../components/ui/InAppNotificationBanner';
import SoundManager from '../utils/SoundManager';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { setupNotificationChannels, isDuplicateEvent } from '@fooddelivery/shared';
import { injectWebGlobalStyles } from '@fooddelivery/shared/styles/injectWebStyles';
import { setPendingOrderId } from '../utils/navigationStore';

injectWebGlobalStyles();

let Notifications = null;
if (Platform.OS !== 'web') {
  try {
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false, // Managed natively or via SoundManager to avoid double audio
        shouldVibrate: true,
      }),
    });
  } catch (e) {}
}

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

function GestureWrapper({ children }) {
  if (Platform.OS === 'web') {
    return <View style={{ flex: 1 }}>{children}</View>;
  }
  return <GestureHandlerRootView style={{ flex: 1 }}>{children}</GestureHandlerRootView>;
}

import { RiderPlatformStatusProvider, useRiderPlatformStatus } from '../context/PlatformStatusContext';
import RiderPlatformClosedScreen from '../components/ui/PlatformClosedScreen';

function RiderPlatformStatusGuard({ children }) {
  const { isOpen, statusLoading, isInitialized } = useRiderPlatformStatus();

  // Explicit LOADING state: never render closed screen while hydrating
  if (statusLoading || !isInitialized) {
    return <View style={{ flex: 1, backgroundColor: '#0B0F19' }} />;
  }

  if (!isOpen) {
    return <RiderPlatformClosedScreen />;
  }
  return children;
}

const screenAnim = (animation) =>
  Platform.OS === 'web' ? {} : { animation };

import {
  useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
} from '@expo-google-fonts/poppins';

export default function RiderRootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });

  useEffect(() => {
    // Max 3s timeout to guarantee splash screen is removed even if fonts are slow/offline
    const timer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 3000);

    if (fontsLoaded || fontError) {
      clearTimeout(timer);
      SplashScreen.hideAsync().catch(() => {});
    }

    return () => clearTimeout(timer);
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      setupNotificationChannels().catch(e => console.warn('Channel setup error:', e));
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      // 1. Listen for foreground notifications
      const notificationSubscription = Notifications.addNotificationReceivedListener((notification) => {
        const data = notification.request.content.data || {};
        const orderId = data.orderId;
        const type = data.type || 'ORDER_ASSIGNED';

        if (orderId && !isDuplicateEvent(orderId, type)) {
          SoundManager.playOrderAlert();
        }
      });

      // 2. Listen for notification tap response (Navigation)
      const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        SoundManager.stopSound();
        const data = response.notification.request.content.data || {};
        const orderId = data.orderId;

        if (orderId) {
          setPendingOrderId(orderId);
          if (auth.currentUser) {
            router.push({
              pathname: '/active-delivery',
              params: { orderId },
            });
          }
        }
      });

      // 3. Cold-start check: If app was cold-started by tapping an Android notification
      Notifications.getLastNotificationResponseAsync?.().then((response) => {
        if (response?.notification) {
          SoundManager.stopSound();
          const data = response.notification.request?.content?.data || {};
          const orderId = data.orderId;
          if (orderId) {
            setPendingOrderId(orderId);
            if (auth.currentUser) {
              setTimeout(() => {
                router.push({
                  pathname: '/active-delivery',
                  params: { orderId },
                });
              }, 400);
            }
          }
        }
      }).catch(() => {});

      // 4. Listen for deep-links from OrderAlarmActivity (your-firebase-rider-site://active-delivery?orderId=... or order-detail/{id})
      let linkSub = null;
      try {
        const LinkingModule = require('expo-linking');
        const handleDeepLink = (url) => {
          if (!url || typeof url !== 'string') return;
          SoundManager.stopSound();
          try {
            let orderId = null;
            if (url.includes('orderId=')) {
              const match = url.match(/[?&]orderId=([^&#]*)/);
              if (match && match[1]) orderId = decodeURIComponent(match[1]);
            }
            if (!orderId && url.includes('order-detail/')) {
              const match = url.match(/order-detail\/([a-zA-Z0-9_\-\.]+)/);
              if (match && match[1]) orderId = match[1];
            }
            if (!orderId && url.includes('active-delivery/')) {
              const match = url.match(/active-delivery\/([a-zA-Z0-9_\-\.]+)/);
              if (match && match[1]) orderId = match[1];
            }
            if (orderId && orderId !== 'undefined' && orderId !== 'null') {
              console.log('[RiderRootLayout] Extracted orderId from deepLink:', orderId);
              setPendingOrderId(orderId);
              if (auth.currentUser) {
                setTimeout(() => {
                  router.push({
                    pathname: '/active-delivery',
                    params: { orderId },
                  });
                }, 300);
              }
            }
          } catch (linkErr) {
            console.log('[RiderRootLayout] Deep-link parse notice:', linkErr?.message);
          }
        };

        LinkingModule.getInitialURL().then(handleDeepLink).catch(() => {});
        linkSub = LinkingModule.addEventListener('url', (event) => handleDeepLink(event?.url));
      } catch (e) {}

      return () => {
        notificationSubscription?.remove?.();
        responseSubscription?.remove?.();
        linkSub?.remove?.();
      };
    } catch (e) {}
  }, []);

  return (
    <GestureWrapper>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <RiderPlatformStatusProvider>
          <RiderPlatformStatusGuard>
            <NotificationProvider recipientType="RIDER">
              <ToastProvider>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="active-delivery" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="order-detail/[id]" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="support" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="privacy-policy" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="terms" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="delete-account" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="notifications" options={screenAnim('slide_from_right')} />
                  <Stack.Screen name="+not-found" options={{ title: 'Page Not Found' }} />
                </Stack>
                <InAppNotificationBanner />
              </ToastProvider>
            </NotificationProvider>
          </RiderPlatformStatusGuard>
        </RiderPlatformStatusProvider>
      </SafeAreaProvider>
    </GestureWrapper>
  );
}
