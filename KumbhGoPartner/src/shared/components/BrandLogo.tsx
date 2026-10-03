import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
export function BrandLogo({ size = 72 }: { size?: number }) {
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: size / 5 },
      ]}
    >
      <Image
        accessibilityLabel="KumbhGo logo"
        source={require('../../../assets/brand/kumbhgo-logo.jpeg')}
        resizeMode="contain"
        style={styles.image}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: '#FFFCF6' },
  image: { width: '100%', height: '100%' },
});
