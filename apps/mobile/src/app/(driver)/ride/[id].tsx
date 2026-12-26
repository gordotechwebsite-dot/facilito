import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCOP, PAYMENT_METHOD_LABELS } from '@facilito/shared';

import { DarkMap } from '@/components/map/dark-map';
import { NavAppLogo, NavAppPickerModal } from '@/components/ride/nav-app-picker';
import { FloatingButton, PrimaryButton, QuickAction } from '@/components/ui/buttons';
import { Card } from '@/components/ui/card';
import { errorMessage, formatKm, formatRating } from '@/lib/format';
import { type LatLng } from '@/lib/geo';
import { getRoute } from '@/lib/maps-api';
import { navAppInfo, openNavigation } from '@/lib/navigation-apps';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useCurrentLocation } from '@/lib/use-current-location';
import { useDriverLocationBroadcast } from '@/lib/use-driver-location';
import { useInterval } from '@/lib/use-interval';
import { useRide } from '@/lib/use-ride';
import { useUnreadChat } from '@/lib/use-ride-chat';

const tabular = { fontVariant: ['tabular-nums' as const] };

interface RidePassenger {
  full_name: string;
  phone: string | null;
  rating_avg: number;
  rating_count: number;
}

export default function DriverRideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { driver, refresh } = useSession();
  const { ride } = useRide(id);
  const unreadChat = useUnreadChat(id, ride?.driver_id ?? undefined);
  const { location, permissionDenied } = useCurrentLocation();
  const position = useDriverLocationBroadcast(true, permissionDenied ? null : location);
  const [passenger, setPassenger] = useState<RidePassenger | null>(null);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<'first' | 'navigate' | null>(null);
  const askedNavApp = useRef(false);
  const navApp = navAppInfo(driver?.nav_app);

  const status = ride?.status;
  const pickup = ride ? { latitude: ride.origin_lat, longitude: ride.origin_lng } : null;
  const dest = ride ? { latitude: ride.dest_lat, longitude: ride.dest_lng } : null;
  const target = status === 'in_progress' ? dest : pickup;

  // En su primer viaje (o si su app no existe en este celular) el conductor elige con qué navegar.
  useEffect(() => {
    if (!driver || navAppInfo(driver.nav_app) || askedNavApp.current) return;
    askedNavApp.current = true;
    setPicker('first');
  }, [driver]);

  useInterval(
    () => {
      supabase.rpc('get_ride_passenger', { p_ride_id: id }).then(({ data }) => {
        if (data?.[0]) setPassenger(data[0] as RidePassenger);
      });
    },
    30_000,
    Boolean(id),
  );

  const fromKey = position
    ? `${position.latitude.toFixed(3)},${position.longitude.toFixed(3)}`
    : '';
  useEffect(() => {
    const from = position ?? pickup;
    if (!from || !target) return;
    getRoute(from, target).then((r) => setRouteCoords(r.coordinates));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, status, ride?.dest_lat]);

  useEffect(() => {
    if (status === 'cancelled') {
      Alert.alert('Viaje cancelado', ride?.cancellation_reason ?? 'El pasajero canceló el viaje.');
      router.replace('/(driver)');
    }
  }, [status, ride?.cancellation_reason]);

  if (!ride || !pickup || !dest) {
    return (
      <View className="flex-1 items-center justify-center bg-transparent">
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  const advance = async () => {
    setBusy(true);
    try {
      if (status === 'accepted') {
        const { error } = await supabase.rpc('update_ride_status', {
          p_ride_id: ride.id,
          p_status: 'arriving',
        });
        if (error) throw error;
      } else if (status === 'arriving') {
        const { error } = await supabase.rpc('update_ride_status', {
          p_ride_id: ride.id,
          p_status: 'in_progress',
        });
        if (error) throw error;
      }
    } catch (e) {
      Alert.alert('No se pudo actualizar el viaje', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = () =>
    Alert.alert(
      'Confirmar cobro',
      `¿Recibiste ${formatCOP(Number(ride.estimated_fare))} por ${PAYMENT_METHOD_LABELS[ride.payment_method]}?`,
      [
        { text: 'Todavía no', style: 'cancel' },
        {
          text: 'Sí, finalizar',
          onPress: async () => {
            setBusy(true);
            const { error } = await supabase.rpc('complete_ride', { p_ride_id: ride.id });
            setBusy(false);
            if (error) {
              Alert.alert('No se pudo finalizar', error.message);
              return;
            }
            await refresh();
            router.replace(`/(driver)/rate/${ride.id}`);
          },
        },
      ],
    );

  const cancel = () =>
    Alert.alert('¿Cancelar el viaje?', 'El pasajero será notificado.', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Sí, cancelar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('cancel_ride', {
            p_ride_id: ride.id,
            p_reason: 'Cancelado por el conductor',
          });
          if (error) Alert.alert('No se pudo cancelar', error.message);
          else router.replace('/(driver)');
        },
      },
    ]);

  const navigate = () => {
    if (!target) return;
    if (navApp) void openNavigation(navApp.value, target);
    else setPicker('navigate');
  };

  const [destTitle, destAddress] = ride.dest_address.split(' · ');
  const step =
    status === 'accepted'
      ? {
          title: `Recoge a ${passenger?.full_name.split(' ')[0] ?? 'tu pasajero'}`,
          place: ride.origin_address,
          cta: 'Llegué',
        }
      : status === 'arriving'
        ? { title: 'Esperando al pasajero', place: ride.origin_address, cta: 'Iniciar viaje' }
        : {
            title: `Lleva a ${passenger?.full_name.split(' ')[0] ?? 'tu pasajero'}`,
            place: destAddress ?? destTitle ?? '',
            cta: 'Finalizar viaje y confirmar cobro',
          };

  return (
    <View className="flex-1 bg-canvas">
      <View style={{ height: Math.round(height * 0.5) }}>
        <DarkMap
          center={position ?? pickup}
          route={routeCoords.length > 1 ? { coordinates: routeCoords, variant: 'active' } : null}
          pickup={status === 'in_progress' ? null : pickup}
          destination={status === 'in_progress' ? dest : null}
          moto={position}
          bottomInset={40}
        />
        <View className="absolute inset-x-4 flex-row justify-end" style={{ top: insets.top + 8 }}>
          <FloatingButton icon="navigate" label="Abrir navegación" onPress={navigate} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: insets.bottom + 16 }}
      >
        <Card>
          <View className="px-4 py-4">
            <Text className="text-center text-[22px] font-semibold text-white">{step.title}</Text>
            <View className="mt-2 flex-row items-center gap-3">
              <Text className="flex-1 text-[14px] text-secondary" numberOfLines={2}>
                {step.place}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  navApp ? `Navegar con ${navApp.label}` : 'Elegir app de navegación'
                }
                onPress={navigate}
                hitSlop={10}
                className="h-12 w-12 items-center justify-center active:opacity-60"
              >
                {navApp ? (
                  <NavAppLogo app={navApp} height={40} />
                ) : (
                  <Ionicons name="navigate-circle-outline" size={40} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </View>
        </Card>

        <Card className="gap-4 p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-full border border-line bg-black">
              <Text className="text-lg font-semibold text-white">
                {passenger?.full_name.charAt(0) ?? '·'}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[17px] font-semibold text-white">
                {passenger?.full_name ?? 'Pasajero'}
              </Text>
              <Pressable
                disabled={!ride.passenger_id}
                onPress={() =>
                  router.push({
                    pathname: '/account/reviews',
                    params: { user: ride.passenger_id, role: 'passenger' },
                  })
                }
                hitSlop={6}
              >
                <Text className="text-[13px] text-secondary underline">
                  {passenger ? formatRating(passenger.rating_avg, passenger.rating_count) : '·'} ·
                  Ver comentarios
                </Text>
              </Pressable>
            </View>
          </View>
          <View className="flex-row gap-2">
            <QuickAction
              icon="chatbubble-ellipses-outline"
              label="Mensaje"
              badge={unreadChat}
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id } })}
            />
            <QuickAction
              icon="call-outline"
              label="Llamar"
              onPress={() => passenger?.phone && void Linking.openURL(`tel:${passenger.phone}`)}
            />
          </View>
        </Card>

        <Card className="gap-4 p-4">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-[15px] text-secondary">
                Cobrar · {PAYMENT_METHOD_LABELS[ride.payment_method]}
              </Text>
              <Text className="text-[13px] text-secondary" style={tabular}>
                {formatKm(Number(ride.distance_km))} · {ride.duration_min} min
              </Text>
            </View>
            <Text className="text-[26px] font-semibold text-champagne" style={tabular}>
              {formatCOP(Number(ride.estimated_fare))}
            </Text>
          </View>
          <PrimaryButton
            title={step.cta}
            variant={status === 'in_progress' ? 'gold' : 'light'}
            loading={busy}
            onPress={status === 'in_progress' ? finish : advance}
          />
          {status !== 'in_progress' ? (
            <PrimaryButton title="Cancelar viaje" variant="danger" onPress={cancel} />
          ) : null}
        </Card>
      </ScrollView>
      <NavAppPickerModal
        visible={picker !== null}
        value={driver?.nav_app}
        onClose={() => setPicker(null)}
        onSaved={(app) => {
          const open = picker === 'navigate';
          setPicker(null);
          if (open && target) void openNavigation(app, target);
        }}
      />
    </View>
  );
}
