import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

/** Velocidad de la cinta, en puntos por segundo. */
const SPEED = 45;

/** Cinta blanca con mensajes que avanzan de derecha a izquierda sin cortes. */
export function MarqueeBanner({ messages }: { messages: readonly string[] }) {
  const [stripWidth, setStripWidth] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (!stripWidth) return;
    x.value = 0;
    x.value = withRepeat(
      withTiming(-stripWidth, {
        duration: (stripWidth / SPEED) * 1000,
        easing: Easing.linear,
      }),
      -1,
    );
    return () => cancelAnimation(x);
  }, [stripWidth, x]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Dos copias seguidas: cuando la primera sale por la izquierda, la segunda ocupa su lugar.
  const strip = (copy: number) => (
    <View
      key={copy}
      className="flex-row"
      onLayout={copy === 0 ? (e) => setStripWidth(e.nativeEvent.layout.width) : undefined}
    >
      {messages.map((m) => (
        <Text key={m} numberOfLines={1} className="px-8 text-[14px] font-semibold text-black">
          {m}
        </Text>
      ))}
    </View>
  );

  return (
    <View
      className="overflow-hidden bg-white py-2.5"
      accessible
      accessibilityRole="text"
      accessibilityLabel={messages.join('. ')}
      pointerEvents="none"
    >
      <Animated.View className="flex-row" style={[{ width: 10_000 }, style]}>
        {strip(0)}
        {strip(1)}
      </Animated.View>
    </View>
  );
}
