import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCOP, PAYMENT_METHOD_LABELS, SUPPORT_EMERGENCY_NUMBER } from '@facilito/shared';

import { DarkMap } from '@/components/map/dark-map';
import { NavAppLogo, NavAppPickerModal } from '@/components/ride/nav-app-picker';
import { PrimaryButton, QuickAction } from '@/components/ui/buttons';
import { Card } from '@/components/ui/card';
import { errorMessage, formatKm, formatRating } from '@/lib/format';
import { type LatLng } from '@/lib/geo';
import { getRoute } from '@/lib/maps-api';
import { navAppInfo, openNavigation } from '@/lib/navigation-apps';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { playSound } from '@/lib/sounds';
import { useCurrentLocation } from '@/lib/use-current-location';
import { useDestinationChange } from '@/lib/use-destination-change';
import { startDriverBackgroundLocation } from '@/lib/background-location';
import { useDriverLocationBroadcast } from '@/lib/use-driver-location';
import { WaitTimer } from '@/components/ride/wait-timer';
import { useInterval } from '@/lib/use-interval';
import { useRide } from '@/lib/use-ride';
import { useUnreadChat } from '@/lib/use-ride-chat';

const tabular = { fontVariant: ['tabular-nums' as const] };

interface RidePassenger {
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  rating_avg: number;
  rating_count: number;
}

export default function DriverRideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { driver, refresh } = useSession();
  const { ride } = useRide(id);
  const unreadChat = useUnreadChat(id, ride?.driver_id ?? undefined);
  const { location, permissionDenied, isReal } = useCurrentLocation();
  const position = useDriverLocationBroadcast(true, permissionDenied || !isReal ? null : location);
  const [passenger, setPassenger] = useState<RidePassenger | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const openPassengerProfile = () =>
    router.push({
      pathname: '/account/reviews',
      params: { user: ride?.passenger_id ?? '', role: 'passenger', ride: id },
    });

  useEffect(() => {
    void startDriverBackgroundLocation();
  }, []);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<'first' | 'navigate' | null>(null);
  const askedNavApp = useRef(false);
  const navApp = navAppInfo(driver?.nav_app);

  const status = ride?.status;
  const pickup = ride ? { latitude: ride.origin_lat, longitude: ride.origin_lng } : null;
  const dest = ride ? { latitude: ride.dest_lat, longitude: ride.dest_lng } : null;
  const target = status === 'in_progress' ? dest : pickup;
  const { change, reload: reloadChange } = useDestinationChange(id, true);
  const pendingChange = change?.status === 'pending' ? change : null;
  const [answering, setAnswering] = useState(false);

  const pendingId = pendingChange?.id;
  useEffect(() => {
    if (pendingId) void playSound('request');
  }, [pendingId]);

  const answerChange = async (accept: boolean) => {
    if (!pendingChange) return;
    setAnswering(true);
    try {
      const { error } = await supabase.rpc('respond_destination_change', {
        p_change_id: pendingChange.id,
        p_accept: accept,
      });
      if (error) throw error;
    } catch (e) {
      Alert.alert('No se pudo responder', errorMessage(e));
    } finally {
      setAnswering(false);
      void reloadChange();
    }
  };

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
    let current = true;
    getRoute(from, target).then((r) => {
      if (current) setRouteCoords(r.coordinates);
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, status, ride?.dest_lat]);

  useEffect(() => {
    if (status === 'cancelled') {
      Alert.alert('Viaje cancelado', ride?.cancellation_reason ?? 'El pasajero canceló el viaje.');
      router.replace('/(driver)');
    } else if (status === 'completed') {
      router.replace(`/(driver)/rate/${id}`);
    }
  }, [status, ride?.cancellation_reason, id]);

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

  const emergency = () =>
    Alert.alert('Emergencia', 'Elige una opción', [
      {
        text: `Llamar al ${SUPPORT_EMERGENCY_NUMBER}`,
        style: 'destructive',
        onPress: () => void Linking.openURL(`tel:${SUPPORT_EMERGENCY_NUMBER}`),
      },
      {
        text: 'Compartir mi ubicación',
        onPress: () =>
          void Share.share({
            message: `Estoy en un viaje de Facilito con ${passenger?.full_name ?? 'un pasajero'}. Mi ubicación: https://maps.google.com/?q=${position?.latitude ?? ride.origin_lat},${position?.longitude ?? ride.origin_lng}`,
          }),
      },
      { text: 'Cerrar', style: 'cancel' },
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
      <View className="flex-1">
        <DarkMap
          center={position ?? pickup}
          route={routeCoords.length > 1 ? { coordinates: routeCoords, variant: 'active' } : null}
          pickup={status === 'in_progress' ? null : pickup}
          destination={status === 'in_progress' ? dest : null}
          moto={position}
          bottomInset={40}
        />
      </View>

      <View style={{ padding: 12, gap: 12, paddingBottom: insets.bottom + 12 }}>
        <View className="flex-row items-center gap-3 px-2 pt-1">
          <View className="flex-1">
            <Text className="text-[22px] font-semibold text-white">{step.title}</Text>
            <Text className="mt-1 text-[14px] text-secondary" numberOfLines={2}>
              {step.place}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={navApp ? `Navegar con ${navApp.label}` : 'Elegir app de navegación'}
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
        {status === 'arriving' ? <WaitTimer since={ride.arriving_at} role="driver" /> : null}

        {pendingChange ? (
          <Card className="gap-3 border-champagne p-4">
            <Text className="text-[17px] font-semibold text-white">
              El pasajero quiere cambiar el destino
            </Text>
            <View>
              <Text className="text-[15px] text-white" numberOfLines={1}>
                {pendingChange.dest_address.split(' · ')[0]}
              </Text>
              <Text className="text-[13px] text-secondary" numberOfLines={1}>
                {pendingChange.dest_address.split(' · ')[1] ?? ''}
              </Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-[13px] text-secondary" style={tabular}>
                Antes {formatCOP(Number(pendingChange.previous_fare))} ·{' '}
                {formatKm(Number(pendingChange.distance_km))}
              </Text>
              <Text className="text-[22px] font-semibold text-champagne" style={tabular}>
                {formatCOP(Number(pendingChange.new_fare))}
              </Text>
            </View>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <PrimaryButton
                  title="Rechazar"
                  variant="danger"
                  disabled={answering}
                  onPress={() => void answerChange(false)}
                />
              </View>
              <View className="flex-1">
                <PrimaryButton
                  title="Aceptar"
                  variant="gold"
                  loading={answering}
                  onPress={() => void answerChange(true)}
                />
              </View>
            </View>
          </Card>
        ) : null}

        <Card className="gap-4 p-4">
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={openPassengerProfile}
              accessibilityRole="button"
              accessibilityLabel="Ver perfil del pasajero"
              className="h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-line bg-black active:opacity-70"
            >
              {passenger?.avatar_url && !avatarFailed ? (
                <Image
                  source={{ uri: passenger.avatar_url }}
                  onError={() => setAvatarFailed(true)}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                />
              ) : (
                <Text className="text-lg font-semibold text-white">
                  {passenger?.full_name.charAt(0) ?? '·'}
                </Text>
              )}
            </Pressable>
            <View className="flex-1">
              <Pressable onPress={openPassengerProfile} hitSlop={6}>
                <Text className="text-[17px] font-semibold text-white">
                  {passenger?.full_name ?? 'Pasajero'}
                </Text>
              </Pressable>
              <Pressable onPress={openPassengerProfile} hitSlop={6}>
                <Text className="text-[13px] text-secondary underline">
                  {passenger ? formatRating(passenger.rating_avg, passenger.rating_count) : '·'} ·
                  Ver perfil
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
            <QuickAction
              icon="shield-checkmark-outline"
              label="Emergencia"
              tone="danger"
              onPress={emergency}
            />
          </View>
        </Card>

        <Card className="gap-4 p-4">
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
      </View>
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
