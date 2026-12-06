import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/ui/buttons';
import { Card } from '@/components/ui/card';
import { useSession } from '@/lib/session';
import { useInterval } from '@/lib/use-interval';

export default function DriverReviewScreen() {
  const insets = useSafeAreaInsets();
  const { driver, refresh, setMode, signOut } = useSession();

  useInterval(() => void refresh(), 15_000);

  useEffect(() => {
    if (driver?.status === 'active') router.replace('/(driver)');
  }, [driver?.status]);

  const backToPassenger = async () => {
    await setMode('passenger').catch(() => undefined);
    router.replace('/(passenger)');
  };

  const content = {
    pending_verification: {
      icon: 'time-outline' as const,
      title: 'Solicitud en revisión',
      text: 'Recibimos tu solicitud. Vamos a validar tu perfil, tus documentos y tus antecedentes antes de que puedas recibir viajes o favores. Te avisaremos apenas tu cuenta esté aprobada.',
    },
    rejected: {
      icon: 'close-circle-outline' as const,
      title: 'Necesitamos corregir algo',
      text: driver?.rejection_reason ?? 'Revisa tu solicitud y vuelve a enviarla.',
    },
    suspended: {
      icon: 'pause-circle-outline' as const,
      title: 'Cuenta suspendida',
      text: driver?.rejection_reason ?? 'Comunícate con soporte de Facilito.',
    },
    active: { icon: 'checkmark-circle-outline' as const, title: 'Cuenta aprobada', text: '' },
  }[driver?.status ?? 'pending_verification'];

  return (
    <View
      className="flex-1 justify-center gap-3 bg-transparent px-4"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}
    >
      <Card className="items-center gap-3 px-6 py-10">
        <Ionicons name={content.icon} size={52} color="#D4B886" />
        <Text className="text-[26px] font-bold text-white">{content.title}</Text>
        <Text className="text-center text-[15px] leading-5 text-secondary">{content.text}</Text>
      </Card>
      {driver?.status === 'rejected' ? (
        <PrimaryButton
          title="Corregir solicitud"
          onPress={() => router.push('/(driver)/onboarding')}
        />
      ) : null}
      <PrimaryButton
        title="Usar Facilito como pasajero"
        variant="outline"
        onPress={backToPassenger}
      />
      <PrimaryButton title="Cerrar sesión" variant="outline" onPress={() => void signOut()} />
    </View>
  );
}
