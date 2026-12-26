import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, Text, View } from 'react-native';

const SIZE = 136;
const SPREAD = 2;
const RINGS = 3;
const DURATION = 2400;

interface Props {
  online: boolean;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}

/** Botón grande para conectarse; conectado, emite ondas doradas que se expanden. */
export function OnlineButton({ online, loading, disabled, onPress }: Props) {
  const [waves] = useState(() => Array.from({ length: RINGS }, () => new Animated.Value(0)));
  const [beat] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!online) {
      waves.forEach((w) => w.setValue(0));
      beat.setValue(1);
      return;
    }
    const pulse = (toValue: number) =>
      Animated.timing(beat, {
        toValue,
        duration: 600,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      });
    const loops = waves.map((w, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay((DURATION / RINGS) * i),
          Animated.timing(w, {
            toValue: 1,
            duration: DURATION,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.push(Animated.loop(Animated.sequence([pulse(1.08), pulse(1)])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [online, waves, beat]);

  return (
    <View
      className="items-center justify-center"
      style={{ width: SIZE * SPREAD, height: SIZE * SPREAD }}
    >
      {online
        ? waves.map((w, i) => (
            <Animated.View
              key={i}
              pointerEvents="none"
              className="absolute rounded-full border-2 border-champagne bg-champagne/10"
              style={{
                width: SIZE,
                height: SIZE,
                opacity: w.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                transform: [
                  { scale: w.interpolate({ inputRange: [0, 1], outputRange: [1, SPREAD] }) },
                ],
              }}
            />
          ))
        : null}
      <Animated.View style={{ transform: [{ scale: beat }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={online ? 'Desconectarse' : 'Conectarse'}
          accessibilityState={{ disabled: disabled || loading, selected: online }}
          disabled={disabled || loading}
          onPress={onPress}
          className={`items-center justify-center rounded-full border-4 active:opacity-80 ${
            online ? 'border-champagne bg-floating' : 'border-black/40 bg-champagne'
          } ${disabled ? 'opacity-40' : ''}`}
          style={{
            width: SIZE,
            height: SIZE,
            shadowColor: '#D4B886',
            shadowOpacity: online ? 0.6 : 0.35,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 0 },
          }}
        >
          {loading ? (
            <ActivityIndicator color={online ? '#D4B886' : '#000000'} />
          ) : (
            <Text
              className={`text-[19px] font-bold tracking-wider ${online ? 'text-champagne' : 'text-black'}`}
            >
              {online ? 'EN LÍNEA' : 'CONECTAR'}
            </Text>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}
