import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AppState,
  AccessibilityInfo,
  Animated,
  Easing,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { useKit } from './Kit';

type SacredMotionSceneProps = {
  size?: number;
  active?: boolean;
  partner?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A small, decorative 3D-inspired ghat scene built from the app's existing SVG stack. */
export function SacredMotionScene({
  size = 210,
  active = true,
  partner = false,
  style,
}: SacredMotionSceneProps) {
  const { palette } = useKit();
  const motion = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const gradientId = `sacred-orb-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(value => {
        if (mounted) setReduceMotion(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    const appSubscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
    });
    return () => {
      mounted = false;
      subscription.remove();
      appSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!active || !appActive || reduceMotion) {
      motion.stopAnimation();
      motion.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(motion, {
          toValue: 1,
          duration: 3800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(motion, {
          toValue: 0,
          duration: 3800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [active, appActive, motion, reduceMotion]);

  const floatY = motion.interpolate({ inputRange: [0, 1], outputRange: [3, -5] });
  const tiltX = motion.interpolate({ inputRange: [0, 1], outputRange: ['1deg', '-1deg'] });
  const tiltY = motion.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] });
  const orbit = motion.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] });
  const orbitColor = partner ? palette.info : palette.gold;

  return (
    <Animated.View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        styles.scene,
        {
          width: size,
          height: size,
          transform: [
            { perspective: 900 },
            { translateY: floatY },
            { rotateX: tiltX },
            { rotateY: tiltY },
          ],
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 220 200">
        <Defs>
          <LinearGradient id={gradientId} x1="18%" y1="8%" x2="83%" y2="100%">
            <Stop offset="0%" stopColor={palette.gold} />
            <Stop offset="48%" stopColor={palette.orange} />
            <Stop offset="100%" stopColor={palette.hero} />
          </LinearGradient>
        </Defs>

        <Ellipse cx="111" cy="174" rx="68" ry="12" fill={palette.ink} opacity="0.12" />
        <Circle cx="111" cy="86" r="65" fill={palette.gold} opacity="0.11" />
        <Circle cx="111" cy="84" r="55" fill={`url(#${gradientId})`} />
        <Circle cx="111" cy="84" r="47" fill={palette.hero} opacity="0.9" />
        <Path
          d="M78 55c9-13 24-21 40-20-17 5-27 20-27 38 0 24 18 43 42 46-7 5-15 8-24 8-27 0-48-21-48-48 0-9 2-17 7-24Z"
          fill={palette.onHero}
          opacity="0.1"
        />

        {/* Temple and stepped ghat silhouette */}
        <Path
          d="M84 106h51v6H84zm5-7h41v7H89zm6-7h29v7H95zm5-11h19l-2 11h-15zm4-12h11v12h-11zm-3-6h17v5h-17z"
          fill={palette.onHero}
          opacity="0.92"
        />
        <Path d="M105 58h14l-7-9z" fill={palette.gold} />
        <Circle cx="110" cy="55" r="2" fill={palette.onHero} />

        {/* River bands create layered depth without image assets or a 3D runtime. */}
        <Path
          d="M67 116c11-5 19-5 30 0s19 5 30 0 19-5 30 0"
          fill="none"
          stroke={palette.info}
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.98"
        />
        <Path
          d="M72 126c9-4 16-4 25 0s16 4 25 0 16-4 25 0"
          fill="none"
          stroke={palette.onHero}
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.78"
        />
        <Path
          d="M82 135c7-3 13-3 20 0s13 3 20 0 13-3 20 0"
          fill="none"
          stroke={palette.info}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <Circle cx="68" cy="69" r="2.5" fill={palette.onHero} opacity="0.8" />
        <Circle cx="153" cy="91" r="2" fill={palette.gold} />
      </Svg>

      <Animated.View
        style={[styles.orbitLayer, { transform: [{ rotate: orbit }] }]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 220 200">
          <Ellipse
            cx="111"
            cy="86"
            rx="84"
            ry="30"
            fill="none"
            stroke={orbitColor}
            strokeWidth="1.5"
            opacity="0.82"
            transform="rotate(-19 111 86)"
          />
          <Circle cx="31" cy="61" r="5" fill={orbitColor} />
          <Circle cx="190" cy="110" r="3" fill={palette.onHero} opacity="0.95" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { position: 'relative' },
  orbitLayer: StyleSheet.absoluteFill,
});
