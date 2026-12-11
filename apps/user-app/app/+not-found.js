import React, { useEffect } from 'react';
import { router, usePathname, useGlobalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import ErrorSupportScreen from '../components/ui/ErrorSupportScreen';

export default function NotFoundScreen() {
  const params = useGlobalSearchParams();
  const pathname = usePathname();

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    if (params?.verificationId || params?.error || pathname?.includes('auth') || pathname?.includes('recaptcha')) {
      const t = setTimeout(() => {
        safeGoBack(router, '/(tabs)');
      }, 50);
      return () => clearTimeout(t);
    }
  }, [params, pathname]);

  if (params?.verificationId || params?.error || pathname?.includes('auth') || pathname?.includes('recaptcha')) {
    return null;
  }

  return (
    <ErrorSupportScreen
      title="Page Not Found"
      message="The page or service you are looking for is unavailable or moved. Let's get you back on track."
      errorCode="404_NOT_FOUND"
      icon="compass-outline"
      showBack={true}
      onBack={() => safeGoBack(router, '/(tabs)')}
    />
  );
}
