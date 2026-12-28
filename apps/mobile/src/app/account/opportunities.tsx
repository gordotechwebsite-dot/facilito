import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { formatCOP } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { Card } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';

const tabular = { fontVariant: ['tabular-nums' as const] };

interface Opportunity {
  id: string;
  title: string;
  description: string | null;
  city_name: string | null;
  target_rides: number;
  bonus_amount: number;
  starts_at: string;
  ends_at: string;
  completed_rides: number;
  awarded_at: string | null;
}

function timeLeft(endsAt: string, startsAt: string, now: number) {
  const start = new Date(startsAt).getTime();
  if (start > now) {
    return `Empieza el ${new Date(startsAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`;
  }
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return 'Terminó';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `Termina en ${Math.floor(hours / 24)} días`;
  if (hours >= 1) return `Termina en ${hours} h`;
  return `Termina en ${Math.max(1, Math.floor(ms / 60_000))} min`;
}

export default function OpportunitiesScreen() {
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    void supabase.rpc('get_driver_opportunities').then(({ data }) => setItems(data ?? []));
  }, []);

  return (
    <AccountScreen title="Oportunidades">
      <Text className="px-1 text-[14px] text-secondary">
        Completa viajes y gana bonos que se suman solos a tus créditos.
      </Text>
      {items === null ? (
        <ActivityIndicator color="#8E8E93" className="mt-8" />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <Text className="text-center text-[16px] text-white">No hay oportunidades por ahora</Text>
          <Text className="mt-1 text-center text-[14px] text-secondary">
            Te avisaremos aquí cuando haya nuevas metas con bonos.
          </Text>
        </Card>
      ) : (
        items.map((o) => {
          const done = o.awarded_at !== null;
          const ended = new Date(o.ends_at).getTime() <= now;
          const progress = Math.min(1, o.completed_rides / o.target_rides);
          const missing = o.target_rides - o.completed_rides;
          return (
            <Card key={o.id} className="gap-3 p-4">
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold text-white">{o.title}</Text>
                  {o.description ? (
                    <Text className="mt-0.5 text-[13px] text-secondary">{o.description}</Text>
                  ) : null}
                </View>
                <Text className="text-[20px] font-semibold text-champagne" style={tabular}>
                  {formatCOP(Number(o.bonus_amount))}
                </Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-black">
                <View
                  className="h-full rounded-full bg-champagne"
                  style={{ width: `${progress * 100}%` }}
                />
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-[14px] font-medium text-white" style={tabular}>
                  {o.completed_rides} de {o.target_rides} viajes
                </Text>
                <Text className="text-[13px] text-secondary">
                  {done ? '' : timeLeft(o.ends_at, o.starts_at, now)}
                </Text>
              </View>
              {done ? (
                <View className="flex-row items-center gap-2">
                  <Ionicons name="checkmark-circle" size={18} color="#D4B886" />
                  <Text className="flex-1 text-[14px] text-champagne">
                    ¡Lo lograste! El bono ya está en tus créditos.
                  </Text>
                </View>
              ) : ended ? null : (
                <Text className="text-[13px] text-secondary">
                  {missing === 1 ? 'Te falta 1 viaje' : `Te faltan ${missing} viajes`}
                  {o.city_name ? ` en ${o.city_name}` : ''}
                </Text>
              )}
            </Card>
          );
        })
      )}
    </AccountScreen>
  );
}
