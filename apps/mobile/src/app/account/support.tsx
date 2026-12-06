import { Ionicons } from '@expo/vector-icons';
import { Alert, Linking, Pressable, Text, View } from 'react-native';

import { SUPPORT_EMAIL, SUPPORT_EMERGENCY_NUMBER, SUPPORT_WHATSAPP } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';

const FAQ = [
  {
    q: '¿Cómo se calcula la tarifa?',
    a: 'Con una tarifa base, los kilómetros y los minutos del recorrido. Siempre ves el precio antes de confirmar.',
  },
  {
    q: '¿Puedo viajar a otra ciudad?',
    a: 'Sí. Puedes pedir viajes entre Tunja, Paipa, Duitama, Santa Rosa de Viterbo y Sogamoso.',
  },
  {
    q: '¿Qué hago si olvidé algo en la moto?',
    a: 'Escríbenos por WhatsApp con la fecha y hora del viaje y te ayudamos a contactar al conductor.',
  },
];

function reportIncident() {
  Alert.alert(
    'Reportar un incidente',
    'Si hay heridos o peligro inmediato, llama primero a la línea de emergencias.',
    [
      {
        text: `Llamar al ${SUPPORT_EMERGENCY_NUMBER}`,
        style: 'destructive',
        onPress: () => void Linking.openURL(`tel:${SUPPORT_EMERGENCY_NUMBER}`),
      },
      {
        text: 'Escribir a soporte',
        onPress: () =>
          void Linking.openURL(
            `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent('Hola Facilito, quiero reportar un incidente.')}`,
          ),
      },
      { text: 'Cancelar', style: 'cancel' },
    ],
  );
}

export default function SupportScreen() {
  const row = (icon: keyof typeof Ionicons.glyphMap, label: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-4 px-4 py-4 active:opacity-60"
    >
      <Ionicons name={icon} size={22} color="#FFFFFF" />
      <Text className="flex-1 text-[16px] font-medium text-white">{label}</Text>
      <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
    </Pressable>
  );

  return (
    <AccountScreen title="Soporte">
      <Card>
        {row('logo-whatsapp', 'Escríbenos por WhatsApp', () =>
          Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}?text=Hola%20Facilito`),
        )}
        <Divider />
        {row('mail-outline', 'Enviar un correo', () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`))}
        <Divider />
        {row('warning-outline', 'Reportar un incidente', reportIncident)}
      </Card>
      <Text className="mt-2 px-1 text-[13px] font-semibold uppercase text-secondary">
        Preguntas frecuentes
      </Text>
      <Card>
        {FAQ.map((item, i) => (
          <View key={item.q}>
            {i > 0 ? <Divider /> : null}
            <View className="gap-1 px-4 py-4">
              <Text className="text-[15px] font-semibold text-white">{item.q}</Text>
              <Text className="text-[14px] text-secondary">{item.a}</Text>
            </View>
          </View>
        ))}
      </Card>
    </AccountScreen>
  );
}
