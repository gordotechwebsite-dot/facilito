import { FontAwesome5 } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { MapPillIcon } from './types';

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

const STROKE = {
  stroke: '#FFFFFF',
  strokeWidth: 5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  fill: 'none',
} as const;

function PersonGlyph() {
  return (
    <>
      <Circle cx={26} cy={17} r={8} {...STROKE} />
      <Path d="M21 33 h11 l9 -5 l6 -12" {...STROKE} />
      <Path d="M21 33 c-4 0 -7 3 -7 7 v17" {...STROKE} />
      <Path d="M21 44 v40 M33 37 v47 M27 60 v24" {...STROKE} />
    </>
  );
}

function GroundGlyph() {
  return (
    <Path
      d="M60 76 c-7 1.5 -11 3.5 -11 6 c0 4 10 7 22 7 s22 -3 22 -7 c0 -2.5 -4 -4.5 -11 -6"
      {...STROKE}
    />
  );
}

/** Persona junto a un pin (recogida) o a una bandera a cuadros (llegada). */
export function MapPlaceIcon({ icon, size = 30 }: { icon: MapPillIcon; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <PersonGlyph />
      <GroundGlyph />
      {icon === 'pickup' ? (
        <>
          <Path d="M71 78 C60 62 53 52 53 40 a18 18 0 0 1 36 0 c0 12 -7 22 -18 38 z" {...STROKE} />
          <Circle cx={71} cy={40} r={7} {...STROKE} />
        </>
      ) : (
        <>
          <Path d="M62 82 V14" {...STROKE} />
          <Rect x={62} y={14} width={30} height={22} {...STROKE} />
          <Rect x={62} y={14} width={10} height={11} fill="#FFFFFF" />
          <Rect x={82} y={14} width={10} height={11} fill="#FFFFFF" />
          <Rect x={72} y={25} width={10} height={11} fill="#FFFFFF" />
        </>
      )}
    </Svg>
  );
}

export function MapIconPill({
  icon,
  label,
  onPress,
}: {
  icon: MapPillIcon;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="mb-2 h-12 w-12 items-center justify-center rounded-full border border-pill-line"
      style={{ backgroundColor: 'rgba(18,18,18,0.92)' }}
    >
      <MapPlaceIcon icon={icon} />
    </Pressable>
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
