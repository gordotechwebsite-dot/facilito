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
    if (driver?.status === 'approved') router.replace('/(driver)');
  }, [driver?.status]);

  const backToPassenger = async () => {
    await setMode('passenger').catch(() => undefined);
    router.replace('/(passenger)');
  };

  const content = {
    pending: {
      icon: 'time-outline' as const,
      title: 'Cuenta en revisión',
      text: 'Estamos verificando tus documentos. Te avisaremos apenas tu cuenta esté aprobada; suele tardar menos de 24 horas.',
    },
    rejected: {
      icon: 'close-circle-outline' as const,
      title: 'Necesitamos corregir algo',
      text: driver?.rejection_reason ?? 'Revisa tus documentos y vuelve a enviarlos.',
    },
    suspended: {
      icon: 'pause-circle-outline' as const,
      title: 'Cuenta suspendida',
      text: driver?.rejection_reason ?? 'Comunícate con soporte de Facilito.',
    },
    approved: { icon: 'checkmark-circle-outline' as const, title: 'Cuenta aprobada', text: '' },
  }[driver?.status ?? 'pending'];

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
          title="Corregir documentos"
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
