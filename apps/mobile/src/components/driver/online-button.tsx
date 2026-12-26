import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, Text, View } from 'react-native';

const SIZE = 104;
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

  useEffect(() => {
    if (!online) {
      waves.forEach((w) => w.setValue(0));
      return;
    }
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
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [online, waves]);

  return (
    <View className="items-center justify-center" style={{ width: SIZE * 2.2, height: SIZE * 2.2 }}>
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
                  { scale: w.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) },
                ],
              }}
            />
          ))
        : null}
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
            className={`text-[15px] font-bold tracking-wider ${online ? 'text-champagne' : 'text-black'}`}
          >
            {online ? 'EN LÍNEA' : 'CONECTAR'}
          </Text>
        )}
      </Pressable>
    </View>
  );
}
