import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCOP, PAYMENT_METHOD_LABELS, SUPPORT_EMERGENCY_NUMBER } from '@facilito/shared';

import { DarkMap } from '@/components/map/dark-map';
import { PaymentKey } from '@/components/ride/payment-key';
import { FloatingButton, PrimaryButton, QuickAction } from '@/components/ui/buttons';
import { Card } from '@/components/ui/card';
import { clockIn, errorMessage, formatRating } from '@/lib/format';
import { haversineKm, minutesForKm, type LatLng } from '@/lib/geo';
import { getRoute } from '@/lib/maps-api';
import { SearchingTrack } from '@/components/ride/searching-track';
import { WaitTimer } from '@/components/ride/wait-timer';
import { supabase } from '@/lib/supabase';
import { tripDraft, useTripDraft } from '@/lib/trip-draft';
import { useDestinationChange } from '@/lib/use-destination-change';
import { useInterval } from '@/lib/use-interval';
import { useRide } from '@/lib/use-ride';
import { useUnreadChat } from '@/lib/use-ride-chat';

const tabular = { fontVariant: ['tabular-nums' as const] };

interface RideDriver {
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  rating_avg: number;
  rating_count: number;
  motorcycle_brand: string | null;
  motorcycle_model: string | null;
  motorcycle_plate: string | null;
  motorcycle_color: string | null;
  nequi_phone: string | null;
  bre_b_key: string | null;
  lat: number | null;
  lng: number | null;
}

export default function PassengerRideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { ride } = useRide(id);
  const unreadChat = useUnreadChat(id, ride?.passenger_id);
  const { reroute } = useTripDraft();
  const [driver, setDriver] = useState<RideDriver | null>(null);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [routeEta, setRouteEta] = useState<{ status: string; min: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const status = ride?.status;
  const hasDriver = status === 'accepted' || status === 'arriving' || status === 'in_progress';
  const pickup = ride ? { latitude: ride.origin_lat, longitude: ride.origin_lng } : null;
  const dest = ride ? { latitude: ride.dest_lat, longitude: ride.dest_lng } : null;
  const moto =
    driver?.lat != null && driver?.lng != null
      ? { latitude: driver.lat, longitude: driver.lng }
      : null;
  const target = status === 'in_progress' ? dest : pickup;
  const { change, reload: reloadChange } = useDestinationChange(id, hasDriver);
  const pendingChange = change?.status === 'pending' ? change : null;
  const lastChangeStatus = useRef<string | null>(null);

  // Avisa al pasajero cuando el conductor responde al cambio de destino.
  useEffect(() => {
    if (!change) return;
    const key = `${change.id}:${change.status}`;
    const previous = lastChangeStatus.current;
    lastChangeStatus.current = key;
    if (previous !== `${change.id}:pending`) return;
    if (change.status === 'accepted') {
      Alert.alert('Destino actualizado', 'Tu conductor aceptó el nuevo destino.');
    } else if (change.status === 'rejected') {
      Alert.alert(
        'Cambio rechazado',
        'Tu conductor no aceptó el cambio. El viaje sigue hacia el destino original.',
      );
    }
  }, [change]);

  useInterval(
    () => {
      supabase.rpc('get_ride_driver', { p_ride_id: id }).then(({ data }) => {
        if (data?.[0]) setDriver(data[0] as RideDriver);
      });
    },
    4_000,
    hasDriver,
  );

  useEffect(() => {
    if (status === 'completed') router.replace(`/(passenger)/rate/${id}`);
    if (status === 'cancelled') {
      tripDraft.reset();
      Alert.alert('Viaje cancelado', ride?.cancellation_reason ?? 'El viaje fue cancelado.');
      router.replace('/(passenger)');
    }
  }, [status, id, ride?.cancellation_reason]);

  // Ruta: blanca mientras se busca; dorada desde la moto (o la recogida) hasta el objetivo.
  const routeFrom = hasDriver ? (status === 'in_progress' ? (moto ?? pickup) : moto) : pickup;
  const fromKey = routeFrom
    ? `${routeFrom.latitude.toFixed(3)},${routeFrom.longitude.toFixed(3)}`
    : '';
  useEffect(() => {
    const to = hasDriver ? target : dest;
    if (!routeFrom || !to) return;
    const forStatus = status ?? '';
    // Ignora respuestas viejas: si la moto ya se movió, gana la ruta más reciente.
    let current = true;
    getRoute(routeFrom, to).then((r) => {
      if (!current) return;
      setRouteCoords(r.coordinates);
      setRouteEta({ status: forStatus, min: r.durationMin });
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, status, ride?.dest_lat]);

  // Cambio de destino elegido en la búsqueda.
  useEffect(() => {
    if (!reroute || !ride || !pickup) return;
    tripDraft.set('reroute', null);
    (async () => {
      setBusy(true);
      try {
        const r = await getRoute(pickup, reroute.coordinate);
        const params = {
          p_ride_id: ride.id,
          p_dest_lat: reroute.coordinate.latitude,
          p_dest_lng: reroute.coordinate.longitude,
          p_dest_address: `${reroute.title} · ${reroute.address}`.slice(0, 200),
          p_distance_km: Math.round(r.distanceKm * 100) / 100,
          p_duration_min: r.durationMin,
        };
        if (!hasDriver) {
          const { error } = await supabase.rpc('update_ride_destination', params);
          if (error) throw error;
          return;
        }
        const { data: quote, error: quoteError } = await supabase.rpc('estimate_fare', {
          p_origin_lat: pickup.latitude,
          p_origin_lng: pickup.longitude,
          p_distance_km: params.p_distance_km,
          p_duration_min: params.p_duration_min,
        });
        if (quoteError) throw quoteError;
        const newFare = Number(quote?.[0]?.estimated_fare ?? 0);
        const confirmed = await new Promise<boolean>((resolve) =>
          Alert.alert(
            'Cambiar destino',
            `Nuevo destino: ${reroute.title}\nNuevo precio: ${formatCOP(newFare)}\n\nTu conductor debe aceptar el cambio.`,
            [
              { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Enviar al conductor', onPress: () => resolve(true) },
            ],
          ),
        );
        if (!confirmed) return;
        const { error } = await supabase.rpc('update_ride_destination', params);
        if (error) throw error;
        await reloadChange();
      } catch (e) {
        Alert.alert('No se pudo cambiar el destino', errorMessage(e));
      } finally {
        setBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reroute]);

  if (!ride) {
    return (
      <View className="flex-1 items-center justify-center bg-transparent">
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  // Tiempo restante según la ruta real (Google); si aún no hay ruta, una estimación en línea recta.
  const etaMin =
    hasDriver && routeEta?.status === status
      ? routeEta.min
      : moto && target
        ? minutesForKm(haversineKm(moto, target) * 1.3)
        : null;
  // La llave de pago aparece cuando falta ~1 minuto (o 400 m) para llegar; al final, en la calificación.
  const nearDestination =
    status === 'in_progress' &&
    ((etaMin != null && etaMin <= 1) ||
      (moto != null && dest != null && haversineKm(moto, dest) <= 0.4));
  const [destTitle, destAddress] = ride.dest_address.split(' · ');
  const payKey =
    ride.payment_method === 'nequi'
      ? driver?.nequi_phone
      : ride.payment_method === 'bre_b'
        ? driver?.bre_b_key
        : null;

  const title =
    status === 'searching'
      ? 'Buscando tu moto…'
      : status === 'accepted'
        ? `Tu moto llega en ${etaMin ?? '–'} min`
        : status === 'arriving'
          ? 'Tu conductor llegó'
          : `Llegando en ${etaMin ?? ride.duration_min} min a las ${clockIn(etaMin ?? Number(ride.duration_min))}`;

  const openDriverProfile = () =>
    router.push({
      pathname: '/account/reviews',
      params: { user: ride?.driver_id ?? '', role: 'driver', ride: id },
    });

  const cancel = () =>
    Alert.alert('¿Cancelar el viaje?', undefined, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Sí, cancelar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('cancel_ride', {
            p_ride_id: ride.id,
            p_reason: 'Cancelado por el pasajero',
          });
          if (error) Alert.alert('No se pudo cancelar', error.message);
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
        text: 'Compartir mi viaje',
        onPress: () =>
          void Share.share({
            message: `Voy en Facilito con ${driver?.full_name ?? 'mi conductor'} (placa ${driver?.motorcycle_plate ?? ''}) hacia ${destTitle}. Ubicación: https://maps.google.com/?q=${moto?.latitude ?? ride.origin_lat},${moto?.longitude ?? ride.origin_lng}`,
          }),
      },
      { text: 'Cerrar', style: 'cancel' },
    ]);

  return (
    <View className="flex-1 bg-canvas">
      <View className="flex-1">
        <DarkMap
          center={pickup!}
          route={
            routeCoords.length > 1
              ? { coordinates: routeCoords, variant: hasDriver ? 'active' : 'preview' }
              : null
          }
          pickup={status === 'in_progress' ? null : pickup}
          destination={hasDriver && status !== 'in_progress' ? null : dest}
          moto={moto}
          bottomInset={40}
        />
        <View className="absolute inset-x-4 flex-row justify-end" style={{ top: insets.top + 8 }}>
          <FloatingButton icon="menu" label="Menú" onPress={() => router.push('/account')} />
        </View>
      </View>

      <View style={{ padding: 12, gap: 12, paddingBottom: insets.bottom + 12 }}>
        <View className="items-center px-4 pt-1">
          <View className="flex-row items-center gap-3 self-stretch">
            <Text
              className={`flex-1 text-[19px] font-semibold text-white ${
                status === 'arriving' ? 'text-left' : 'text-center'
              }`}
              style={tabular}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {title}
            </Text>
            {status === 'arriving' ? (
              <WaitTimer since={ride.arriving_at} role="passenger" inline />
            ) : null}
          </View>
          {status === 'in_progress' ? null : (
            <Text
              className={`mt-1 self-stretch text-[14px] text-secondary ${
                status === 'arriving' ? 'text-left' : 'text-center'
              }`}
              numberOfLines={1}
            >
              {status === 'searching' ? 'Avisaremos a las motos cercanas' : ride.origin_address}
            </Text>
          )}
        </View>
        <Card>
          {status === 'searching' ? <SearchingTrack /> : null}
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`Editar destino: ${destAddress ?? destTitle}`}
            onPress={() => router.push('/(passenger)/search?target=reroute')}
            className="flex-row items-center justify-between px-4 py-3.5 active:opacity-60"
          >
            <View className="flex-1">
              <Text className="text-[13px] text-secondary">Destino</Text>
              <Text className="text-[15px] text-white" numberOfLines={1}>
                {destAddress ?? destTitle}
              </Text>
            </View>
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons name="pencil" size={20} color="#FFFFFF" />
            )}
          </Pressable>
        </Card>

        {pendingChange ? (
          <Card className="flex-row items-center gap-3 p-4">
            <ActivityIndicator color="#D4B886" />
            <View className="flex-1">
              <Text className="text-[15px] font-semibold text-white">
                Esperando que tu conductor acepte
              </Text>
              <Text className="text-[13px] text-secondary" numberOfLines={1}>
                {pendingChange.dest_address.split(' · ')[0]} ·{' '}
                {formatCOP(Number(pendingChange.new_fare))}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() =>
                void supabase
                  .rpc('cancel_destination_change', { p_ride_id: ride.id })
                  .then(() => reloadChange())
              }
            >
              <Text className="text-[14px] font-semibold text-danger">Anular</Text>
            </Pressable>
          </Card>
        ) : null}

        {hasDriver && driver ? (
          <Card className="gap-4 p-4">
            <View className="flex-row items-center gap-3">
              <Pressable
                disabled={!ride?.driver_id}
                onPress={openDriverProfile}
                accessibilityRole="button"
                accessibilityLabel={`Ver perfil de ${driver.full_name}`}
                className="flex-1 flex-row items-center gap-3 active:opacity-70"
              >
                <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-line bg-black">
                  {driver.avatar_url ? (
                    <Image
                      source={{ uri: driver.avatar_url }}
                      style={{ width: '100%', height: '100%' }}
                      contentFit="cover"
                    />
                  ) : (
                    <Text className="text-lg font-semibold text-white">
                      {driver.full_name.charAt(0)}
                    </Text>
                  )}
                </View>
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold text-white">{driver.full_name}</Text>
                  <Text className="text-[13px] text-secondary">
                    {driver.motorcycle_brand} {driver.motorcycle_model} · {driver.motorcycle_color}
                  </Text>
                  <Text className="text-[13px] text-secondary underline">
                    {formatRating(driver.rating_avg, driver.rating_count)} · Ver perfil
                  </Text>
                </View>
              </Pressable>
              <View className="items-center">
                <Text className="mb-1 text-center text-[11px] font-semibold tracking-widest text-secondary">
                  PLACA
                </Text>
                <View className="rounded-lg border border-pill-line px-2.5 py-1">
                  <Text className="text-[15px] font-bold tracking-widest text-white">
                    {driver.motorcycle_plate}
                  </Text>
                </View>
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
                onPress={() => driver.phone && void Linking.openURL(`tel:${driver.phone}`)}
              />
              <QuickAction
                icon="shield-checkmark-outline"
                label="Emergencia"
                tone="danger"
                onPress={emergency}
              />
            </View>
          </Card>
        ) : null}

        {/* El precio solo se muestra al pedir; al aceptar se oculta y reaparece al final. */}
        {status === 'searching' ? (
          <Card className="flex-row items-center justify-end p-4">
            <Text className="text-right text-[24px] font-semibold text-white" style={tabular}>
              {formatCOP(Number(ride.estimated_fare))}
            </Text>
          </Card>
        ) : payKey && nearDestination ? (
          <Card className="p-4">
            <PaymentKey label={PAYMENT_METHOD_LABELS[ride.payment_method]} value={payKey} />
          </Card>
        ) : null}

        {status !== 'in_progress' ? (
          <PrimaryButton title="Cancelar viaje" variant="danger" onPress={cancel} />
        ) : null}
      </View>
    </View>
  );
}
