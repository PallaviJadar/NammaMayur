import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform, View, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import { ToastProvider } from '../components/ui/Toast';
import SoundManager from '../utils/SoundManager';
import { setupNotificationChannels, isDuplicateEvent } from '@fooddelivery/shared';
import { injectWebGlobalStyles } from '@fooddelivery/shared/styles/injectWebStyles';

injectWebGlobalStyles();

let Notifications = null;
if (Platform.OS !== 'web') {
  try {
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => {
        const isForeground = AppState.currentState === 'active';
        return {
          shouldShowAlert: !isForeground, // Suppress system notification when foreground (in-app modal handles it)
          shouldPlaySound: !isForeground,
          shouldVibrate: !isForeground,
        };
      },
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

const screenAnim = (animation) =>
  Platform.OS === 'web' ? {} : { animation };

export default function AdminRootLayout() {
  useEffect(() => {
    async function initApp() {
      try {
        if (Platform.OS !== 'web') {
          const {
            Poppins_400Regular,
            Poppins_500Medium,
            Poppins_600SemiBold,
            Poppins_700Bold,
            Poppins_800ExtraBold,
          } = await import('@expo-google-fonts/poppins');
          await Font.loadAsync({
            Poppins_400Regular,
            Poppins_500Medium,
            Poppins_600SemiBold,
            Poppins_700Bold,
            Poppins_800ExtraBold,
          }).catch(() => {});
          await setupNotificationChannels().catch(e => console.warn('Channel setup error:', e));
        }
      } catch (e) {
        console.warn('Initialization error:', e);
      } finally {
        if (Platform.OS !== 'web') {
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    }
    initApp();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      // 1. Listen for incoming push notifications (background fallback)
      const notificationSubscription = Notifications.addNotificationReceivedListener((notification) => {
        const isForeground = AppState.currentState === 'active';
        if (isForeground) {
          // When Admin is actively open in foreground, Firestore onSnapshot drives the in-app modal and SoundManager
          return;
        }
        const data = notification.request?.content?.data || {};
        const orderId = data.orderId || data.id || data.displayId;
        const type = data.type || 'NEW_ORDER';

        if (orderId && !isDuplicateEvent(orderId, type)) {
          SoundManager.playOrderAlert();
        }
      });

      // 2. Listen for notification tap response (Navigation when app in background or foreground)
      const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        SoundManager.stopSound();
        const data = response.notification?.request?.content?.data || {};
        const orderId = data.orderId || data.id || data.displayId;
        const deepLink = data.deepLink;

        if (orderId && typeof orderId === 'string' && orderId !== 'undefined' && orderId !== 'null') {
          router.push(`/order-detail/${orderId}`);
        } else if (deepLink && typeof deepLink === 'string') {
          const match = deepLink.match(/order-detail\/([a-zA-Z0-9_\-\.]+)/);
          if (match && match[1]) {
            router.push(`/order-detail/${match[1]}`);
          } else {
            router.push('/(tabs)/orders');
          }
        }
      });

      // 3. Cold-start check: If app was cold-started by tapping an Android system notification
      Notifications.getLastNotificationResponseAsync?.().then((response) => {
        if (response?.notification) {
          SoundManager.stopSound();
          const data = response.notification.request?.content?.data || {};
          const orderId = data.orderId || data.id || data.displayId;
          const deepLink = data.deepLink;
          if (orderId && typeof orderId === 'string' && orderId !== 'undefined' && orderId !== 'null') {
            setTimeout(() => {
              router.push(`/order-detail/${orderId}`);
            }, 600);
          } else if (deepLink && typeof deepLink === 'string') {
            const match = deepLink.match(/order-detail\/([a-zA-Z0-9_\-\.]+)/);
            if (match && match[1]) {
              setTimeout(() => {
                router.push(`/order-detail/${match[1]}`);
              }, 600);
            }
          }
        }
      }).catch(() => {});

      // 4. Listen for deep-links from OrderAlarmActivity (i1hd-admin://order-detail/{id} or your-firebase-admin-site://)
      const LinkingModule = require('expo-linking');
      const handleDeepLink = (url) => {
        if (!url || typeof url !== 'string') return;
        SoundManager.stopSound();
        try {
          const match = url.match(/order-detail\/([a-zA-Z0-9_\-\.]+)/);
          if (match && match[1]) {
            const targetId = match[1];
            if (targetId && targetId !== 'undefined' && targetId !== 'null') {
              console.log('[AdminRootLayout] Extracted orderId from deepLink:', targetId);
              setTimeout(() => {
                router.push(`/order-detail/${targetId}`);
              }, 400);
            }
          }
        } catch (linkErr) {
          console.log('[AdminRootLayout] Deep-link parse notice:', linkErr?.message);
        }
      };

      LinkingModule.getInitialURL?.().then(handleDeepLink).catch(() => {});
      const linkSub = LinkingModule.addEventListener?.('url', (event) => {
        handleDeepLink(event?.url);
      });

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
        <ToastProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="order-detail/[id]" options={screenAnim('slide_from_right')} />
            <Stack.Screen name="order-detail/index" options={{ headerShown: false }} />
            <Stack.Screen name="+not-found" options={{ title: 'Page Not Found' }} />
            <Stack.Screen name="rider-assignment/[id]" options={screenAnim('slide_from_right')} />
            <Stack.Screen name="support" options={screenAnim('slide_from_right')} />
            <Stack.Screen name="privacy-policy" options={screenAnim('slide_from_right')} />
            <Stack.Screen name="terms" options={screenAnim('slide_from_right')} />
          </Stack>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureWrapper>
  );
}
