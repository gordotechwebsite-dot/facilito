import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function tap() {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** Paso de un registro guiado: una pregunta por pantalla con navegación fija abajo. */
export function WizardStep({
  step,
  total,
  title,
  subtitle,
  children,
  accessory,
  error,
  nextLabel = 'Siguiente',
  nextDisabled,
  loading,
  onBack,
  onNext,
}: {
  step: number;
  total: number;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  accessory?: ReactNode;
  error?: string | null;
  nextLabel?: string;
  nextDisabled?: boolean;
  loading?: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const insets = useSafeAreaInsets();
  const disabled = nextDisabled || loading;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-transparent"
    >
      <View style={{ paddingTop: insets.top + 12 }} className="gap-2 px-5">
        <View className="flex-row gap-1" accessibilityLabel={`Paso ${step} de ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <View
              key={i}
              className={`h-[3px] flex-1 rounded-full ${i < step ? 'bg-white' : 'bg-line'}`}
            />
          ))}
        </View>
        <Text className="text-[13px] text-secondary">
          Paso {step} de {total}
        </Text>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: 24,
          gap: 16,
        }}
      >
        <View className="mb-1 gap-2">
          <Text className="text-[28px] font-bold leading-[34px] text-white">{title}</Text>
          {subtitle ? (
            <Text className="text-[15px] leading-[21px] text-secondary">{subtitle}</Text>
          ) : null}
        </View>
        {children}
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom + 12 }} className="gap-4 px-5 pt-2">
        {error ? <Text className="text-[14px] text-danger">{error}</Text> : null}
        {accessory ? <View className="border-t border-line pt-4">{accessory}</View> : null}
        <View className="flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Atrás"
            hitSlop={8}
            onPress={() => {
              tap();
              onBack();
            }}
            className="h-14 w-14 items-center justify-center rounded-full border border-floating-line bg-floating active:opacity-70"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={() => {
              tap();
              onNext();
            }}
            className={`h-14 flex-row items-center gap-2 rounded-full px-6 active:opacity-80 ${disabled && !loading ? 'bg-surface' : 'bg-white'}`}
          >
            {loading ? (
              <ActivityIndicator color="#000" />
            ) : (
              <>
                <Text
                  className={`text-[17px] font-semibold ${disabled ? 'text-secondary' : 'text-black'}`}
                >
                  {nextLabel}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={disabled ? '#8E8E93' : '#000000'} />
              </>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Lista de opciones con selección única. */
export function ChoiceList<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T | '';
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View className="gap-2.5">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => {
              tap();
              onChange(o.value);
            }}
            className={`flex-row items-center gap-3 rounded-2xl border px-4 py-4 active:opacity-70 ${selected ? 'border-white bg-surface' : 'border-line bg-black'}`}
          >
            <View className="flex-1 gap-0.5">
              <Text className="text-[17px] font-medium text-white">{o.label}</Text>
              {o.hint ? <Text className="text-[13px] text-secondary">{o.hint}</Text> : null}
            </View>
            <View
              className={`h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${selected ? 'border-white' : 'border-floating-line'}`}
            >
              {selected ? <View className="h-2.5 w-2.5 rounded-full bg-white" /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Espacio para una foto de documento con vista previa. */
export function PhotoSlot({
  label,
  hint,
  uri,
  sent,
  onPress,
}: {
  label: string;
  hint: string;
  uri?: string;
  sent?: boolean;
  onPress: () => void;
}) {
  const done = Boolean(uri) || sent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      className="overflow-hidden rounded-card border border-line bg-surface active:opacity-70"
    >
      {uri ? (
        <Image source={{ uri }} className="h-44 w-full" resizeMode="cover" />
      ) : (
        <View className="h-36 items-center justify-center gap-2 bg-black">
          <Ionicons
            name={sent ? 'checkmark-circle-outline' : 'camera-outline'}
            size={30}
            color={sent ? '#D4B886' : '#8E8E93'}
          />
          <Text className="text-[13px] text-secondary">
            {sent ? 'Foto enviada · toca para reemplazarla' : 'Toca para agregar la foto'}
          </Text>
        </View>
      )}
      <View className="flex-row items-center gap-3 px-4 py-3">
        <View className="flex-1">
          <Text className="text-[16px] font-medium text-white">{label}</Text>
          <Text className="text-[13px] text-secondary">{hint}</Text>
        </View>
        <Ionicons
          name={done ? 'checkmark-circle' : 'add-circle-outline'}
          size={22}
          color={done ? '#D4B886' : '#8E8E93'}
        />
      </View>
    </Pressable>
  );
}
