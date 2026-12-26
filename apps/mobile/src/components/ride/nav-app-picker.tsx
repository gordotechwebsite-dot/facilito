import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Divider } from '@/components/ui/card';
import { errorMessage } from '@/lib/format';
import { NAV_APPS, saveNavApp, type NavApp, type NavAppInfo } from '@/lib/navigation-apps';
import { useSession } from '@/lib/session';

/** Logo oficial de la app sobre fondo blanco. */
export function NavAppLogo({ app, height = app.height }: { app: NavAppInfo; height?: number }) {
  return (
    <Image
      source={app.logo}
      accessibilityLabel={app.label}
      resizeMode="contain"
      style={{ height, width: height * app.aspect }}
    />
  );
}

/** Botón blanco con el logo de la app del conductor. */
export function NavAppButton({
  app,
  label,
  onPress,
}: {
  app: NavAppInfo;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} con ${app.label}`}
      onPress={onPress}
      className="h-14 flex-row items-center justify-center gap-3 rounded-2xl bg-white active:opacity-80"
    >
      <NavAppLogo app={app} />
      <Text className="text-[17px] font-semibold text-black">{label}</Text>
    </Pressable>
  );
}

/** Lista para elegir la app de navegación; guarda la elección en el perfil del conductor. */
export function NavAppOptions({
  value,
  onSaved,
}: {
  value: string | null | undefined;
  onSaved?: (app: NavApp) => void;
}) {
  const { session, refresh } = useSession();
  const [saving, setSaving] = useState<NavApp | null>(null);

  const choose = async (app: NavApp) => {
    if (!session || saving) return;
    setSaving(app);
    try {
      await saveNavApp(session.user.id, app);
      await refresh();
      onSaved?.(app);
    } catch (e) {
      Alert.alert('No se pudo guardar', errorMessage(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card>
      {NAV_APPS.map((app, i) => (
        <View key={app.value}>
          {i > 0 ? <Divider /> : null}
          <Pressable
            onPress={() => void choose(app.value)}
            accessibilityRole="radio"
            accessibilityLabel={app.label}
            accessibilityState={{ checked: value === app.value }}
            className="flex-row items-center gap-4 px-4 py-3 active:opacity-60"
          >
            <View className="h-12 w-32 items-center justify-center rounded-xl bg-white">
              <NavAppLogo app={app} height={app.height * 1.2} />
            </View>
            <Text className="flex-1 text-[16px] font-medium text-white">{app.label}</Text>
            {saving === app.value ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : value === app.value ? (
              <Ionicons name="checkmark-circle" size={24} color="#D4B886" />
            ) : null}
          </Pressable>
        </View>
      ))}
    </Card>
  );
}

/** Hoja que pregunta la app de navegación (primer viaje o si la guardada no está disponible). */
export function NavAppPickerModal({
  visible,
  value,
  onClose,
  onSaved,
}: {
  visible: boolean;
  value: string | null | undefined;
  onClose: () => void;
  onSaved: (app: NavApp) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/60" onPress={onClose} accessibilityLabel="Cerrar" />
      <View
        className="gap-4 rounded-t-3xl border-t border-floating-line bg-canvas px-4 pt-5"
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        <View className="gap-1 px-1">
          <Text className="text-[20px] font-semibold text-white">
            ¿Con qué app quieres navegar?
          </Text>
          <Text className="text-[14px] text-secondary">
            La usamos para llevarte a la recogida y al destino. Puedes cambiarla en Cuenta → App de
            navegación.
          </Text>
        </View>
        <NavAppOptions value={value} onSaved={onSaved} />
      </View>
    </Modal>
  );
}
