import React from 'react';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import ForgotPasswordScreen from './forgot-password';

export default function ForgotPinScreen() {
  return <ForgotPasswordScreen onBack={() => safeGoBack(router, '/auth/login')} />;
}
