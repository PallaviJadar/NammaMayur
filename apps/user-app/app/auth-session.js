import React, { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

WebBrowser.maybeCompleteAuthSession();

export default function AuthSessionHandler() {
  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    const t = setTimeout(() => {
      safeGoBack(router, '/(tabs)');
    }, 50);
    return () => clearTimeout(t);
  }, []);

  return <View style={{ flex: 1, backgroundColor: 'transparent' }} />;
}
