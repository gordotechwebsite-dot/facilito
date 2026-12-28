import { FontAwesome5 } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { MapPlaceIcon } from '@/components/map/markers';

const MOTO_W = 34;
const END_W = 32;
const DASHES = 14;

/** Moto que avanza despacio hacia la recogida mientras se busca conductor. */
export function SearchingTrack() {
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);
  const bob = useSharedValue(0);
  const span = Math.max(0, width - MOTO_W - END_W - 8);

  useEffect(() => {
    progress.value = withSequence(
      withTiming(0.85, { duration: 60_000, easing: Easing.out(Easing.cubic) }),
      withRepeat(
        withSequence(
          withTiming(0.92, { duration: 4_000, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.85, { duration: 4_000, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
    bob.value = withRepeat(withTiming(-2, { duration: 350 }), -1, true);
  }, [progress, bob]);

  const motoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * span }, { translateY: bob.value }],
  }));
  const lineStyle = useAnimatedStyle(() => ({ width: progress.value * span + MOTO_W / 2 }));

  return (
    <View
      className="h-11 justify-center px-4 pt-3"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 32)}
      accessibilityLabel="Buscando tu moto"
    >
      {width > 0 ? (
        <View className="h-8 justify-center">
          <View
            className="absolute flex-row justify-between"
            style={{ left: MOTO_W / 2, right: END_W + 4 }}
          >
            {Array.from({ length: DASHES }).map((_, i) => (
              <View key={i} className="h-[2px] w-2 rounded-full bg-neutral-600" />
            ))}
          </View>
          <Animated.View
            className="absolute left-0 h-1.5 rounded-full bg-[#22C55E]"
            style={[
              {
                shadowColor: '#22C55E',
                shadowOpacity: 0.8,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 0 },
              },
              lineStyle,
            ]}
          />
          <Animated.View
            className="absolute left-0 h-8 items-center justify-center rounded-full bg-surface"
            style={[{ width: MOTO_W }, motoStyle]}
          >
            <FontAwesome5 name="motorcycle" size={20} color="#FFFFFF" />
          </Animated.View>
          <View className="absolute right-0" style={{ width: END_W }}>
            <MapPlaceIcon icon="pickup" size={END_W} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
