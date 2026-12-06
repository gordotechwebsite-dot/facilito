import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Platform, Pressable, Text, type PressableProps } from 'react-native';

function tap() {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

interface PrimaryButtonProps extends Omit<PressableProps, 'children'> {
  title: string;
  loading?: boolean;
  variant?: 'light' | 'gold' | 'outline' | 'danger';
  className?: string;
}

const VARIANTS = {
  light: { box: 'bg-white', text: 'text-black' },
  gold: { box: 'bg-champagne', text: 'text-black' },
  outline: { box: 'border border-floating-line bg-floating', text: 'text-white' },
  danger: { box: 'border border-danger/40 bg-floating', text: 'text-danger' },
} as const;

export function PrimaryButton({
  title,
  loading,
  variant = 'light',
  disabled,
  className = '',
  onPress,
  ...props
}: PrimaryButtonProps) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      className={`h-14 items-center justify-center rounded-2xl ${v.box} ${disabled ? 'opacity-40' : ''} active:opacity-80 ${className}`}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'light' || variant === 'gold' ? '#000' : '#fff'} />
      ) : (
        <Text className={`text-[17px] font-semibold ${v.text}`}>{title}</Text>
      )}
    </Pressable>
  );
}

/** Botón cuadrado flotante sobre el mapa (≡, <). */
export function FloatingButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tap();
        onPress();
      }}
      className="h-11 w-11 items-center justify-center rounded-floating border border-floating-line bg-floating active:opacity-70"
    >
      <Ionicons name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );
}

/** Acción circular pequeña (Llamar, WhatsApp, Emergencia). */
export function QuickAction({
  icon,
  label,
  onPress,
  tone = 'default',
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      className="flex-1 items-center gap-1.5 rounded-2xl border border-floating-line bg-floating py-3 active:opacity-70"
    >
      <Ionicons name={icon} size={20} color={tone === 'danger' ? '#FF453A' : '#FFFFFF'} />
      <Text className={`text-xs font-medium ${tone === 'danger' ? 'text-danger' : 'text-white'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
