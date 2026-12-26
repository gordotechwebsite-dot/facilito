import * as Clipboard from 'expo-clipboard';
import { Pressable, Text, View } from 'react-native';

/** Llave Nequi o Bre-B del conductor, con botón para copiar. */
export function PaymentKey({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="text-[13px] text-secondary">Paga por {label} a</Text>
      <Text
        className="text-[18px] font-semibold text-white"
        style={{ fontVariant: ['tabular-nums'] }}
        selectable
      >
        {value}
      </Text>
      <Pressable
        onPress={() => void Clipboard.setStringAsync(value)}
        className="self-start rounded-full border border-floating-line px-3 py-1 active:opacity-60"
      >
        <Text className="text-[12px] font-medium text-white">Copiar</Text>
      </Pressable>
    </View>
  );
}
