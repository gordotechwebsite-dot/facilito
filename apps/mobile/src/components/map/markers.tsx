import { FontAwesome5 } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

export function UserLocationDot() {
  return (
    <View
      className="h-8 w-8 items-center justify-center rounded-full"
      style={{ backgroundColor: 'rgba(10,132,255,0.22)' }}
    >
      <View className="h-3.5 w-3.5 rounded-full border-2 border-white bg-location-blue" />
    </View>
  );
}

export function RoutePin({ variant }: { variant: 'preview' | 'active' }) {
  const color = variant === 'active' ? '#D4B886' : '#FFFFFF';
  return (
    <View
      className="h-4 w-4 items-center justify-center rounded-full bg-black"
      style={{ borderWidth: 3, borderColor: color }}
    />
  );
}

export function MotoMarker() {
  return (
    <View
      className="h-10 w-10 items-center justify-center rounded-full border border-black"
      style={{
        backgroundColor: '#D4B886',
        shadowColor: '#D4B886',
        shadowOpacity: 0.6,
        shadowRadius: 10,
      }}
    >
      <FontAwesome5 name="motorcycle" size={18} color="#000000" />
    </View>
  );
}

export function NearbyMotoMarker() {
  return (
    <View className="h-7 w-7 items-center justify-center rounded-full border border-floating-line bg-floating">
      <FontAwesome5 name="motorcycle" size={13} color="#FFFFFF" />
    </View>
  );
}

export function MapPill({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mb-2 rounded-full border border-pill-line px-3 py-1.5"
      style={{ backgroundColor: 'rgba(18,18,18,0.92)' }}
    >
      <Text className="text-[13px] font-semibold text-white">{label} ›</Text>
    </Pressable>
  );
}
