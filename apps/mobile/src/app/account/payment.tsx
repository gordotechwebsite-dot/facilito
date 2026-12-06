import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';
import { getPreferences, setPreference } from '@/lib/preferences';

const DESCRIPTIONS: Record<PaymentMethod, string> = {
  cash: 'Pagas al conductor al terminar el viaje.',
  nequi: 'Transfieres a la llave Nequi del conductor con un QR.',
  bre_b: 'Transfieres con la llave Bre-B del conductor desde cualquier banco.',
};

export default function PaymentScreen() {
  const [selected, setSelected] = useState<PaymentMethod | null>(null);

  useEffect(() => {
    getPreferences().then((p) => setSelected(p.payment));
  }, []);

  const choose = async (method: PaymentMethod) => {
    setSelected(method);
    await setPreference('payment', method);
  };

  return (
    <AccountScreen title="Pago">
      <Text className="px-1 text-[14px] text-secondary">
        Elige el método que se marcará por defecto al pedir una moto. Siempre puedes cambiarlo antes
        de confirmar.
      </Text>
      <Card>
        {PAYMENT_METHODS.map((m, i) => (
          <View key={m}>
            {i > 0 ? <Divider /> : null}
            <Pressable
              onPress={() => void choose(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected === m }}
              className="flex-row items-center gap-4 px-4 py-4 active:opacity-60"
            >
              <View className="flex-1">
                <Text className="text-[16px] font-medium text-white">
                  {PAYMENT_METHOD_LABELS[m]}
                </Text>
                <Text className="mt-0.5 text-[13px] text-secondary">{DESCRIPTIONS[m]}</Text>
              </View>
              {selected === m ? <Ionicons name="checkmark" size={20} color="#FFFFFF" /> : null}
            </Pressable>
          </View>
        ))}
      </Card>
    </AccountScreen>
  );
}
