import React from 'react';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import ErrorSupportScreen from '../components/ui/ErrorSupportScreen';

export default function ReferralScreen() {
  return (
    <ErrorSupportScreen
      title="Page Not Found"
      message="The information page you are looking for does not exist or has been moved."
      errorCode="404_PAGE_NOT_FOUND"
      icon="document-outline"
      onHome={() => router.replace('/(tabs)')}
      onBack={() => safeGoBack(router, '/(tabs)/account')}
    />
  );
}
