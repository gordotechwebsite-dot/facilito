import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

/** Flecha "↓" que baja y sube suavemente, señalando hacia el destino. */
export function BouncingArrow({ className }: { className?: string }) {
  const offset = useSharedValue(0);

  useEffect(() => {
    offset.value = withRepeat(
      withTiming(3, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [offset]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
    opacity: 0.6 + offset.value / 7.5,
  }));

  return (
    <Animated.Text className={className} style={style}>
      ↓
    </Animated.Text>
  );
}
