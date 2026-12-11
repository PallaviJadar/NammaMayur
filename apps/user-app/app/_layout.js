import 'react-native-gesture-handler';
import * as WebBrowser from 'expo-web-browser';
WebBrowser.maybeCompleteAuthSession();
import React, { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';
import { ThemeProvider } from '../context/ThemeContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../components/ui/Toast';
import { injectWebGlobalStyles } from '@fooddelivery/shared/styles/injectWebStyles';
import ErrorSupportScreen from '../components/ui/ErrorSupportScreen';
import MerchantConflictModal from '../components/cart/MerchantConflictModal';
import InAppNotificationBanner from '../components/ui/InAppNotificationBanner';

import { PlatformStatusProvider, usePlatformStatus } from '../context/PlatformStatusContext';
import PlatformClosedScreen from '../components/ui/PlatformClosedScreen';

import {
  useFonts,
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  Poppins_900Black,
} from '@expo-google-fonts/poppins';
import * as SplashScreen from 'expo-splash-screen';

// Prevent native splash screen from autohiding until fonts and status are ready
SplashScreen.preventAutoHideAsync().catch(() => {});

function PlatformStatusGuard({ children }) {
  const { isOpen, statusLoading, isInitialized } = usePlatformStatus();

  // Explicit LOADING state: never render closed screen while hydrating
  if (statusLoading || !isInitialized) {
    return <View style={{ flex: 1, backgroundColor: '#0B0F19' }} />;
  }

  if (!isOpen) {
    return <PlatformClosedScreen />;
  }
  return children;
}

injectWebGlobalStyles();

export function ErrorBoundary({ error, retry }) {
  return (
    <ErrorSupportScreen
      title="Something went wrong"
      message="An unexpected error occurred while loading this view. Please try again or reach out to NammaMayur Support."
      errorCode="APP_RUNTIME_EXCEPTION"
      onRetry={retry}
      icon="warning-outline"
    />
  );
}

let Notifications = null;
if (Platform.OS !== 'web') {
  try {
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldVibrate: true,
      }),
    });
  } catch (e) {}
}

function GestureWrapper({ children }) {
  if (Platform.OS === 'web') {
    return <View style={{ flex: 1 }}>{children}</View>;
  }
  return <GestureHandlerRootView style={{ flex: 1 }}>{children}</GestureHandlerRootView>;
}

const screenAnim = (animation) =>
  Platform.OS === 'web' ? {} : { animation };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
    Poppins_900Black,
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
    if (Platform.OS === 'web' || !Notifications) return;
    try {
      const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data || {};
        const deepLink = data.deepLink || data.route;
        const orderId = data.orderId;
        if (deepLink && typeof deepLink === 'string') {
          router.push(deepLink);
        } else if (orderId) {
          router.push(`/order-tracking/${orderId}`);
        } else if (data.broadcastId) {
          router.push('/notifications');
        }
      });
      return () => {
        try { responseSubscription?.remove?.(); } catch (e) {}
      };
    } catch (e) {}
  }, []);

  return (
    <GestureWrapper>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <PlatformStatusProvider>
              <PlatformStatusGuard>
                <NotificationProvider recipientType="CUSTOMER">
                  <CartProvider>
                    <ToastProvider>
                      <StatusBar style="auto" />
                      <Stack screenOptions={{ headerShown: false }}>
                        <Stack.Screen name="index" />
                        <Stack.Screen name="onboarding" />
                        <Stack.Screen name="auth" />
                        <Stack.Screen name="auth-session" options={{ headerShown: false, animation: 'none', presentation: 'transparentModal' }} />
                        <Stack.Screen name="(tabs)" />
                        <Stack.Screen name="restaurants" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="shops" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="classifieds" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="classified-list" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="grocery" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="grocery-request" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="meat-and-eggs" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="pickup-and-drop" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="taxi-booking" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="restaurant/[id]" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="shop/[id]" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="cart" options={{ ...screenAnim('slide_from_bottom'), presentation: Platform.OS !== 'web' ? 'modal' : 'card' }} />
                        <Stack.Screen name="payment" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="order-tracking/index" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="order-tracking/[id]" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="classified/[id]" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="page/[id]" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="support" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="terms" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="privacy-policy" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="delete-account" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="search" options={Platform.OS !== 'web' ? { animation: 'fade' } : {}} />
                        <Stack.Screen name="notifications" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="wallet" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="addresses" options={screenAnim('slide_from_right')} />
                        <Stack.Screen name="+not-found" options={{ title: 'Page Not Found' }} />
                      </Stack>
                      <MerchantConflictModal />
                      <InAppNotificationBanner />
                    </ToastProvider>
                  </CartProvider>
                </NotificationProvider>
              </PlatformStatusGuard>
            </PlatformStatusProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureWrapper>
  );
}
