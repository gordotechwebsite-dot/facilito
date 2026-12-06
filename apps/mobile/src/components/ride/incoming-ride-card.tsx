import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import {
  formatCOP,
  INCOMING_RIDE_TIMEOUT_S,
  PAYMENT_METHOD_LABELS,
  type Ride,
} from '@facilito/shared';

import { PrimaryButton } from '@/components/ui/buttons';
import { Card, Divider } from '@/components/ui/card';
import { formatKm } from '@/lib/format';

const tabular = { fontVariant: ['tabular-nums' as const] };

/** Solicitud entrante con temporizador para aceptar o rechazar. */
export function IncomingRideCard({
  ride,
  pickupKm,
  accepting,
  onAccept,
  onReject,
}: {
  ride: Ride;
  pickupKm: number | null;
  accepting: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const [left, setLeft] = useState(INCOMING_RIDE_TIMEOUT_S);

  useEffect(() => {
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left <= 0) onReject();
  }, [left, onReject]);

  return (
    <Card className="overflow-hidden" style={{ borderColor: '#D4B886' }}>
      <View
        className="h-1 bg-champagne"
        style={{ width: `${(Math.max(left, 0) / INCOMING_RIDE_TIMEOUT_S) * 100}%` }}
      />
      <View className="flex-row items-center justify-between px-4 pt-4">
        <Text className="text-[13px] font-semibold uppercase tracking-wider text-champagne">
          Nuevo viaje
        </Text>
        <Text className="text-[15px] font-semibold text-white" style={tabular}>
          {Math.max(left, 0)} s
        </Text>
      </View>
      <View className="flex-row items-end justify-between px-4 pt-2 pb-4">
        <Text className="text-[34px] font-semibold text-white" style={tabular}>
          {formatCOP(Number(ride.estimated_fare))}
        </Text>
        <View className="items-end">
          <Text className="text-[15px] font-semibold text-white">
            {PAYMENT_METHOD_LABELS[ride.payment_method]}
          </Text>
          <Text className="text-[13px] text-secondary" style={tabular}>
            {formatKm(Number(ride.distance_km))} de viaje
            {pickupKm !== null ? ` · a ${formatKm(pickupKm)}` : ''}
          </Text>
        </View>
      </View>
      <Divider />
      <View className="gap-2 px-4 py-3">
        <View className="flex-row items-center gap-3">
          <View className="h-2.5 w-2.5 rounded-full bg-white" />
          <Text className="flex-1 text-[15px] text-white" numberOfLines={1}>
            {ride.origin_address}
          </Text>
        </View>
        <View className="flex-row items-center gap-3">
          <View className="h-2.5 w-2.5 rounded-sm border-2 border-white" />
          <Text className="flex-1 text-[15px] text-white" numberOfLines={1}>
            {ride.dest_address.split(' · ')[0]}
          </Text>
        </View>
      </View>
      <View className="flex-row gap-3 p-4 pt-1">
        <PrimaryButton title="Rechazar" variant="outline" className="flex-1" onPress={onReject} />
        <PrimaryButton
          title="Aceptar"
          variant="gold"
          className="flex-[2]"
          loading={accepting}
          onPress={onAccept}
        />
      </View>
    </Card>
  );
}
