import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCOP } from '@facilito/shared';

import { useSession } from '@/lib/session';
import { errorMessage } from '@/lib/format';

import { Divider } from './ui/card';
import { Segmented } from './ui/segmented';

export function SideMenu({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { profile, driver, setMode, signOut } = useSession();
  const isApprovedDriver = driver?.status === 'approved';
  const mode = profile?.active_mode ?? 'passenger';

  const go = (path: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(path);
  };

  const switchMode = async (next: 'passenger' | 'driver') => {
    if (next === mode) return;
    if (next === 'driver' && !isApprovedDriver) {
      onClose();
      router.replace(driver ? '/(driver)/review' : '/(driver)/onboarding');
      return;
    }
    try {
      await setMode(next);
      onClose();
      router.replace(next === 'driver' ? '/(driver)' : '/(passenger)');
    } catch (error) {
      Alert.alert('No se pudo cambiar de modo', errorMessage(error));
    }
  };

  const item = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 py-4 active:opacity-60"
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={20} color="#FFFFFF" />
      <Text className="text-[16px] text-white">{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 flex-row">
        <Pressable
          className="flex-1 bg-black/60"
          onPress={onClose}
          accessibilityLabel="Cerrar menú"
        />
        <View
          className="w-[82%] max-w-[360px] border-l border-line bg-canvas px-5"
          style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
        >
          <Pressable
            onPress={() => go('/account')}
            accessibilityRole="button"
            accessibilityLabel="Ver mi perfil"
            className="flex-row items-center gap-3 active:opacity-60"
          >
            <View className="h-12 w-12 items-center justify-center rounded-full border border-line bg-surface">
              <Text className="text-lg font-semibold text-white">
                {(profile?.full_name || 'F').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[17px] font-semibold text-white" numberOfLines={1}>
                {profile?.full_name || 'Usuario Facilito'}
              </Text>
              <Text
                className="text-[13px] text-secondary"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                ★ {Number(profile?.rating_avg ?? 5).toFixed(2)} · {profile?.phone ?? ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
          </Pressable>

          <View className="mt-6">
            <Segmented
              value={mode}
              onChange={(v) => void switchMode(v)}
              options={[
                { value: 'passenger', label: 'Modo Pasajero' },
                { value: 'driver', label: 'Modo Conductor' },
              ]}
            />
            {!isApprovedDriver ? (
              <Text className="mt-2 text-[12px] text-secondary">
                {driver
                  ? 'Tu cuenta de conductor está en revisión.'
                  : 'Regístrate como conductor para ganar dinero con tu moto.'}
              </Text>
            ) : null}
          </View>

          <Divider className="mt-6" />
          {isApprovedDriver ? (
            <>
              <View className="flex-row items-center justify-between py-4">
                <Text className="text-[15px] text-secondary">Saldo de créditos</Text>
                <Text
                  className="text-[17px] font-semibold text-champagne"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {formatCOP(Number(driver?.credit_balance ?? 0))}
                </Text>
              </View>
              {item('wallet-outline', 'Recargar créditos', () => go('/(driver)/topup'))}
            </>
          ) : null}
          {!driver
            ? item('document-text-outline', 'Quiero ser conductor', () =>
                go('/(driver)/onboarding'),
              )
            : null}
          {item('person-circle-outline', 'Mi perfil', () => go('/account'))}
          {item('log-out-outline', 'Cerrar sesión', () => {
            onClose();
            void signOut();
          })}
        </View>
      </View>
    </Modal>
  );
}
