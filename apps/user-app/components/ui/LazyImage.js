import React, { useState, useEffect, useRef } from 'react';
import { View, Image, StyleSheet, Platform } from 'react-native';
import { getOptimizedImageUrl } from '@fooddelivery/shared/utils/imageOptimizer';
import { Colors } from '../../constants/theme';

const DEFAULT_FALLBACK = 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=800&q=75';

export default function LazyImage({ source, fallbackUri, style, width = 300, quality = 60, resizeMode = 'cover', ...props }) {
  const [error, setError] = useState(false);
  const isMountedRef = useRef(true);
  const activeFallback = fallbackUri || DEFAULT_FALLBACK;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  let rawUri = source;
  if (typeof source === 'object' && source !== null) {
    rawUri = typeof source.uri === 'string' ? source.uri : (source.default || activeFallback);
  }

  useEffect(() => {
    if (isMountedRef.current) {
      setError(false);
    }
  }, [rawUri]);

  const optimizedUri = getOptimizedImageUrl(rawUri, width, quality);

  const handleError = () => {
    if (isMountedRef.current) {
      setError(true);
    }
  };

  const finalUri = error ? activeFallback : (optimizedUri || activeFallback);

  // Web-native HTML5 Image tag — Eager decoding for Instant Display (< 10ms)
  if (Platform.OS === 'web' && typeof finalUri === 'string' && finalUri.startsWith('http')) {
    return (
      <View style={[styles.container, style]}>
        <img
          src={finalUri}
          loading="eager"
          decoding="async"
          onError={handleError}
          style={{
            width: '100%',
            height: '100%',
            objectFit: resizeMode === 'contain' ? 'contain' : 'cover',
            display: 'block',
            borderRadius: style?.borderRadius || 0,
          }}
          alt="Image item"
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <Image
        {...props}
        source={typeof finalUri === 'string' ? { uri: finalUri } : source}
        onError={handleError}
        style={style}
        resizeMode={resizeMode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.border + '30',
  },
});
