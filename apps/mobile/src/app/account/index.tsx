import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCOP, type AppMode } from '@facilito/shared';

import { FloatingButton } from '@/components/ui/buttons';
import { Card, Divider } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { pickImage } from '@/components/ui/upload-tile';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { uploadImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

type IconName = keyof typeof Ionicons.glyphMap;

const ITEMS: { icon: IconName; label: string; href: Parameters<typeof router.push>[0] }[] = [
  { icon: 'time-outline', label: 'Historial de viajes', href: '/account/history' },
  { icon: 'card-outline', label: 'Pago', href: '/account/payment' },
  { icon: 'chatbubble-ellipses-outline', label: 'Soporte', href: '/account/support' },
  { icon: 'person-outline', label: 'Información personal', href: '/account/personal' },
  { icon: 'lock-closed-outline', label: 'Seguridad y privacidad', href: '/account/security' },
  { icon: 'options-outline', label: 'Preferencias', href: '/account/preferences' },
];

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { session, profile, driver, refresh, setMode, signOut } = useSession();
  const isApprovedDriver = driver?.status === 'approved';
  const mode = profile?.active_mode ?? 'passenger';
  const [uploading, setUploading] = useState(false);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const changePhoto = async () => {
    if (!session) return;
    const asset = await pickImage('library');
    if (!asset) return;
    setUploading(true);
    try {
      const path = await uploadImage('avatars', session.user.id, 'avatar', asset);
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: data.publicUrl })
        .eq('id', session.user.id);
      if (error) throw error;
      await refresh();
    } catch (e) {
      Alert.alert('No se pudo cambiar la foto', errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const leaveTo = (href: Parameters<typeof router.replace>[0]) => {
    if (router.canDismiss()) router.dismissAll();
    router.replace(href);
  };

  const switchMode = async (next: AppMode) => {
    if (next === mode) return;
    if (next === 'driver' && !isApprovedDriver) {
      router.push(driver ? '/(driver)/review' : '/(driver)/onboarding');
      return;
    }
    try {
      await setMode(next);
      leaveTo(next === 'driver' ? '/(driver)' : '/(passenger)');
    } catch (e) {
      Alert.alert('No se pudo cambiar de modo', errorMessage(e));
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Cerrar sesión', '¿Seguro que quieres salir de Facilito?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: () => void signOut().then(() => leaveTo('/')),
      },
    ]);

  return (
    <View className="flex-1 bg-canvas">
      <View className="px-4" style={{ paddingTop: insets.top + 8 }}>
        <FloatingButton icon="chevron-back" label="Atrás" onPress={() => router.back()} />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}
      >
        <View className="items-center gap-4 pb-4">
          <Pressable
            onPress={() => void changePhoto()}
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto de perfil"
            className="active:opacity-80"
          >
            <View className="h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-line bg-surface">
              {profile?.avatar_url ? (
                <Image
                  source={{ uri: profile.avatar_url }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
              ) : (
                <Ionicons name="person" size={56} color="#525252" />
              )}
              {uploading ? (
                <View className="absolute inset-0 items-center justify-center bg-black/60">
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : null}
            </View>
            <View className="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-white">
              <Ionicons name="add" size={20} color="#000000" />
            </View>
          </Pressable>
          <View className="items-center">
            <Text className="text-[22px] font-semibold text-white">
              {profile?.full_name || 'Usuario Facilito'}
            </Text>
            <Text
              className="mt-1 text-[14px] text-secondary"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              ★ {Number(profile?.rating_avg ?? 5).toFixed(2)}
            </Text>
          </View>
        </View>

        <View className="gap-2">
          <Segmented
            value={mode}
            onChange={(v) => void switchMode(v)}
            options={[
              { value: 'passenger', label: 'Modo Pasajero' },
              { value: 'driver', label: 'Modo Conductor' },
            ]}
          />
          {!isApprovedDriver ? (
            <Text className="px-1 text-[12px] text-secondary">
              {driver
                ? 'Tu cuenta de conductor está en revisión.'
                : 'Regístrate como conductor para ganar dinero con tu moto.'}
            </Text>
          ) : null}
        </View>

        {isApprovedDriver ? (
          <Card>
            <View className="flex-row items-center justify-between px-4 py-4">
              <Text className="text-[15px] text-secondary">Saldo de créditos</Text>
              <Text
                className="text-[17px] font-semibold text-champagne"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatCOP(Number(driver?.credit_balance ?? 0))}
              </Text>
            </View>
            <Divider />
            <Pressable
              onPress={() => router.push('/(driver)/topup')}
              accessibilityRole="button"
              className="flex-row items-center gap-4 px-4 py-4 active:opacity-60"
            >
              <Ionicons name="wallet-outline" size={22} color="#FFFFFF" />
              <Text className="flex-1 text-[16px] font-medium text-white">Recargar créditos</Text>
              <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
            </Pressable>
          </Card>
        ) : null}

        {!driver ? (
          <Card>
            <Pressable
              onPress={() => router.push('/(driver)/onboarding')}
              accessibilityRole="button"
              className="flex-row items-center gap-4 px-4 py-4 active:opacity-60"
            >
              <FontAwesome5 name="motorcycle" size={18} color="#FFFFFF" />
              <Text className="flex-1 text-[16px] font-medium text-white">
                Quiero ser conductor
              </Text>
              <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
            </Pressable>
          </Card>
        ) : null}

        <Card>
          {ITEMS.map((item, i) => (
            <View key={item.label}>
              {i > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => router.push(item.href)}
                accessibilityRole="button"
                className="flex-row items-center gap-4 px-4 py-4 active:opacity-60"
              >
                <Ionicons name={item.icon} size={22} color="#FFFFFF" />
                <Text className="flex-1 text-[16px] font-medium text-white">{item.label}</Text>
                <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
              </Pressable>
            </View>
          ))}
        </Card>

        <View className="mt-2 flex-row items-center justify-between px-1">
          <Text className="text-[13px] text-secondary">Versión de la app</Text>
          <Pressable
            onPress={confirmSignOut}
            accessibilityRole="button"
            className="rounded-full bg-white px-5 py-2.5 active:opacity-70"
          >
            <Text className="text-[15px] font-semibold text-black">Cerrar sesión</Text>
          </Pressable>
          <Text className="text-[13px] text-secondary" style={{ fontVariant: ['tabular-nums'] }}>
            v{version}
          </Text>
        </View>

        <Pressable
          onPress={() => router.push('/account/legal')}
          accessibilityRole="link"
          className="items-center py-3 active:opacity-60"
        >
          <Text className="text-[13px] text-secondary underline">Términos y condiciones</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
