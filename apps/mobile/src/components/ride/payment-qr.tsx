import * as Clipboard from 'expo-clipboard';
import { Pressable, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

/** Llave Nequi o Bre-B del conductor, con QR y botón para copiar. */
export function PaymentQr({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center gap-4">
      <View className="rounded-xl bg-white p-2">
        <QRCode value={value} size={84} backgroundColor="#FFFFFF" color="#000000" />
      </View>
      <View className="flex-1 gap-1">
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
    </View>
  );
}
