import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { formatCOP, PAYMENT_METHOD_LABELS, RIDE_STATUS_LABELS, type Ride } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';
import { formatClock } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const tabular = { fontVariant: ['tabular-nums' as const] };

function formatDay(date: Date) {
  return date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function HistoryScreen() {
  const { session } = useSession();
  const [rides, setRides] = useState<Ride[] | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('rides')
      .select('*')
      .or(`passenger_id.eq.${session.user.id},driver_id.eq.${session.user.id}`)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setRides(data ?? []));
  }, [session]);

  return (
    <AccountScreen title="Historial de viajes">
      {rides === null ? (
        <ActivityIndicator color="#8E8E93" className="mt-8" />
      ) : rides.length === 0 ? (
        <Card className="p-6">
          <Text className="text-center text-[16px] text-white">Aún no tienes viajes</Text>
          <Text className="mt-1 text-center text-[14px] text-secondary">
            Aquí verás cada viaje que hagas con Facilito.
          </Text>
        </Card>
      ) : (
        rides.map((ride) => {
          const created = new Date(ride.created_at);
          const fare = Number(ride.final_fare ?? ride.estimated_fare);
          return (
            <Card key={ride.id}>
              <View className="flex-row items-center justify-between px-4 py-3">
                <Text className="text-[13px] text-secondary" style={tabular}>
                  {formatDay(created)} · {formatClock(created)}
                </Text>
                <Text
                  className={`text-[13px] font-semibold ${ride.status === 'completed' ? 'text-champagne' : 'text-secondary'}`}
                >
                  {RIDE_STATUS_LABELS[ride.status]}
                </Text>
              </View>
              <Divider />
              <View className="gap-1 px-4 py-3">
                <Text className="text-[15px] text-white" numberOfLines={1}>
                  {ride.origin_address}
                </Text>
                <Text className="text-[13px] text-secondary">↓</Text>
                <Text className="text-[15px] text-white" numberOfLines={1}>
                  {ride.dest_address}
                </Text>
              </View>
              <Divider />
              <View className="flex-row items-center justify-between px-4 py-3">
                <Text className="text-[13px] text-secondary">
                  {PAYMENT_METHOD_LABELS[ride.payment_method]}
                </Text>
                <Text className="text-[16px] font-semibold text-white" style={tabular}>
                  {formatCOP(fare)}
                </Text>
              </View>
            </Card>
          );
        })
      )}
    </AccountScreen>
  );
}
