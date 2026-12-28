import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  LayoutAnimation,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  formatCOP,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '@facilito/shared';

import { DarkMap } from '@/components/map/dark-map';
import { BouncingArrow } from '@/components/ui/bouncing-arrow';
import { MarqueeBanner } from '@/components/ui/marquee-banner';
import { FloatingButton, PrimaryButton } from '@/components/ui/buttons';
import { Card, Divider } from '@/components/ui/card';
import { clockIn, errorMessage, formatKm } from '@/lib/format';
import { haversineKm, type LatLng } from '@/lib/geo';
import { getRoute, reverseGeocode, type RouteResult } from '@/lib/maps-api';
import { getPreferences } from '@/lib/preferences';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { tripDraft, useTripDraft } from '@/lib/trip-draft';
import { useCurrentLocation } from '@/lib/use-current-location';
import { useDemoMotos } from '@/lib/use-demo-motos';
import { useInterval } from '@/lib/use-interval';

const tabular = { fontVariant: ['tabular-nums' as const] };
/** Si el GPS corrige la posición más que esto, la recogida automática se mueve. */
const PICKUP_REFRESH_M = 25;

const PROMOS = [
  'Facilito, la nueva forma de moverse en la ciudad.',
  '¡Obtén 20 % de descuento en tus primeros 3 viajes!',
  'Facilito, ¡muévete cool!',
] as const;

export default function PassengerHome() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { session } = useSession();
  const { location, permissionDenied } = useCurrentLocation();
  const { pickup, destination } = useTripDraft();
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [quoteResult, setQuoteResult] = useState<{
    key: string;
    route: RouteResult;
    fare: number | null;
    error: string | null;
  } | null>(null);
  const [realEtaMin, setEtaMin] = useState<number | null | undefined>(undefined);
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [requesting, setRequesting] = useState(false);

  // Si ya hay un viaje activo, se retoma.
  useEffect(() => {
    if (!session) return;
    supabase
      .from('rides')
      .select('id')
      .eq('passenger_id', session.user.id)
      .in('status', ['searching', 'accepted', 'arriving', 'in_progress'])
      .maybeSingle()
      .then(({ data }) => {
        if (data) router.replace(`/(passenger)/ride/${data.id}`);
      });
  }, [session]);

  useEffect(() => {
    getPreferences().then((p) => setPayment(p.payment));
  }, []);

  const latestFix = useRef<LatLng | null>(null);
  // La recogida por defecto es la ubicación actual, y se corrige cuando el GPS afina la posición.
  useEffect(() => {
    if (!location) return;
    const isAuto = (p: typeof pickup) => !p || p.auto;
    const current = tripDraft.get().pickup;
    if (!isAuto(current)) return;
    if (current && haversineKm(current.coordinate, location) * 1000 < PICKUP_REFRESH_M) return;
    latestFix.current = location;
    reverseGeocode(location).then((address) => {
      if (latestFix.current !== location || !isAuto(tripDraft.get().pickup)) return;
      tripDraft.set('pickup', {
        title: 'Ubicación actual',
        address,
        coordinate: location,
        auto: true,
      });
    });
  }, [location]);

  const pickupPoint = pickup?.coordinate ?? location;
  const demo = useDemoMotos(pickupPoint);
  const etaMin = realEtaMin ?? demo.etaMin ?? realEtaMin;

  useInterval(
    () => {
      if (!pickupPoint) return;
      supabase
        .rpc('nearest_driver_eta', { p_lat: pickupPoint.latitude, p_lng: pickupPoint.longitude })
        // Más de 30 min indica una ubicación vieja o lejana: no se muestra como tiempo real.
        .then(({ data }) => setEtaMin(data != null && data <= 30 ? data : null));
    },
    20_000,
    Boolean(pickupPoint),
  );

  const quoteKey =
    pickup && destination
      ? `${pickup.coordinate.latitude},${pickup.coordinate.longitude}>${destination.coordinate.latitude},${destination.coordinate.longitude}`
      : null;
  const current = quoteResult && quoteResult.key === quoteKey ? quoteResult : null;
  const route = current?.route ?? null;
  const fare = current?.fare ?? null;
  const quoteError = current?.error ?? null;

  useEffect(() => {
    if (!pickup || !destination || !quoteKey) return;
    let cancelled = false;
    (async () => {
      const r = await getRoute(pickup.coordinate, destination.coordinate);
      const { data, error } = await supabase.rpc('estimate_fare', {
        p_origin_lat: pickup.coordinate.latitude,
        p_origin_lng: pickup.coordinate.longitude,
        p_distance_km: Math.round(r.distanceKm * 100) / 100,
        p_duration_min: r.durationMin,
      });
      if (cancelled) return;
      setQuoteResult({
        key: quoteKey,
        route: r,
        fare: error ? null : Number(data?.[0]?.estimated_fare ?? 0),
        error: error?.message ?? null,
      });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteKey]);

  const request = async () => {
    if (!session || !pickup || !destination || !route) return;
    setRequesting(true);
    try {
      const { data, error } = await supabase
        .from('rides')
        .insert({
          passenger_id: session.user.id,
          // La ciudad y la tarifa las fija el servidor.
          city_id: '00000000-0000-0000-0000-000000000000',
          estimated_fare: 0,
          origin_location: null,
          dest_location: null,
          origin_lat: pickup.coordinate.latitude,
          origin_lng: pickup.coordinate.longitude,
          origin_address: pickup.address.slice(0, 200),
          dest_lat: destination.coordinate.latitude,
          dest_lng: destination.coordinate.longitude,
          dest_address: `${destination.title} · ${destination.address}`.slice(0, 200),
          distance_km: Math.round(route.distanceKm * 100) / 100,
          duration_min: route.durationMin,
          payment_method: payment,
        })
        .select('id')
        .single();
      if (error) throw error;
      router.replace(`/(passenger)/ride/${data.id}`);
    } catch (e) {
      Alert.alert('No se pudo pedir el viaje', errorMessage(e));
    } finally {
      setRequesting(false);
    }
  };

  const togglePayment = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPaymentOpen((open) => !open);
  };
  const choosePayment = (method: PaymentMethod) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPayment(method);
    setPaymentOpen(false);
  };

  const headline =
    etaMin === undefined
      ? 'Buscando motos cerca…'
      : etaMin === null
        ? 'Pide tu moto y te conectamos con un conductor'
        : `Una moto puede llegar en ${etaMin} min`;

  return (
    <View className="flex-1 bg-canvas">
      <View className="flex-1">
        <DarkMap
          center={pickupPoint ?? { latitude: 5.5353, longitude: -73.3678 }}
          userLocation={permissionDenied ? null : location}
          route={route ? { coordinates: route.coordinates, variant: 'preview' } : null}
          pickup={destination ? pickup?.coordinate : null}
          destination={destination?.coordinate}
          nearbyMotos={destination ? [] : demo.motos}
          bottomInset={40}
          pills={[
            ...(pickup
              ? [
                  {
                    coordinate: pickup.coordinate,
                    label: 'Recogida',
                    icon: 'pickup' as const,
                    onPress: () => router.push('/(passenger)/search?target=pickup'),
                  },
                ]
              : []),
            ...(destination
              ? [
                  {
                    coordinate: destination.coordinate,
                    label: 'Destino',
                    icon: 'destination' as const,
                    onPress: () => router.push('/(passenger)/search?target=destination'),
                  },
                ]
              : []),
          ]}
        />
        <View
          className="absolute inset-x-4 flex-row justify-between"
          style={{ top: insets.top + 8 }}
        >
          {destination ? (
            <FloatingButton
              icon="chevron-back"
              label="Atrás"
              onPress={() => tripDraft.set('destination', null)}
            />
          ) : (
            <View />
          )}
          <FloatingButton icon="menu" label="Menú" onPress={() => router.push('/account')} />
        </View>
      </View>

      {/* El panel ocupa solo lo que necesita su contenido; el mapa toma el resto. */}
      <ScrollView
        style={{ flexGrow: 0, maxHeight: Math.round(height * 0.62) }}
        contentContainerStyle={{ padding: 12, gap: 12 }}
      >
        <Card>
          <Text className="py-4 text-center text-[17px] font-semibold text-white" style={tabular}>
            {headline}
          </Text>
          <Divider />
          <Pressable
            className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-60"
            onPress={() => router.push('/(passenger)/search?target=pickup')}
          >
            <View className="h-2.5 w-2.5 rounded-full bg-white" />
            <View className="flex-1">
              <Text className="text-[16px] font-medium text-white" numberOfLines={1}>
                {pickup?.address ?? 'Ubicando…'}
              </Text>
              <Text className="text-[13px] text-secondary">Recogida · Toca para editar</Text>
            </View>
            {etaMin ? (
              <Text className="text-[15px] font-semibold text-white" style={tabular}>
                {clockIn(etaMin)}
              </Text>
            ) : null}
          </Pressable>
          <BouncingArrow className="pl-[19px] text-[13px] text-secondary" />
          <Pressable
            className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-60"
            onPress={() => router.push('/(passenger)/search?target=destination')}
          >
            <View className="h-2.5 w-2.5 rounded-sm border-2 border-white" />
            <View className="flex-1">
              <Text className="text-[16px] font-medium text-white" numberOfLines={1}>
                {destination?.title ?? '¿A dónde vas?'}
              </Text>
              <Text className="text-[13px] text-secondary" numberOfLines={1}>
                {destination?.address ?? 'Busca una dirección o lugar'}
              </Text>
            </View>
            {destination && route ? (
              <Text className="text-[15px] font-semibold text-white" style={tabular}>
                {clockIn((etaMin ?? 0) + route.durationMin)}
              </Text>
            ) : (
              <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
            )}
          </Pressable>
        </Card>

        {destination ? (
          <Card>
            <View className="flex-row">
              <View className="flex-1 gap-1 p-4">
                <View className="flex-row items-center gap-2">
                  <FontAwesome5 name="motorcycle" size={16} color="#FFFFFF" />
                  <Text className="text-[16px] font-semibold text-white">Facilito Moto</Text>
                </View>
                <Text className="text-[22px] font-semibold text-white" style={tabular}>
                  {fare !== null ? formatCOP(fare) : '—'}
                </Text>
                {route ? (
                  <Text className="text-[12px] text-secondary" style={tabular}>
                    {formatKm(route.distanceKm)} · {route.durationMin} min
                  </Text>
                ) : null}
              </View>
              <View className="w-px bg-divider" />
              <View className="flex-1 gap-2 p-4">
                <Text className="text-[13px] text-secondary">Pago</Text>
                <Pressable
                  onPress={togglePayment}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: paymentOpen }}
                  className="flex-row items-center justify-between rounded-xl border border-white px-3 py-2 active:opacity-60"
                >
                  <Text className="text-[14px] font-semibold text-white">
                    {PAYMENT_METHOD_LABELS[payment]}
                  </Text>
                  <Ionicons
                    name={paymentOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color="#FFFFFF"
                  />
                </Pressable>
                {paymentOpen
                  ? PAYMENT_METHODS.filter((m) => m !== payment).map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => choosePayment(m)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: false }}
                        className="rounded-xl border border-line px-3 py-2 active:opacity-60"
                      >
                        <Text className="text-[14px] font-semibold text-secondary">
                          {PAYMENT_METHOD_LABELS[m]}
                        </Text>
                      </Pressable>
                    ))
                  : null}
              </View>
            </View>
            <Divider />
            <View className="p-4">
              {quoteError ? (
                <Text className="mb-3 text-[14px] text-danger">{quoteError}</Text>
              ) : null}
              <PrimaryButton
                title={fare !== null ? 'Confirmar Facilito' : 'Calculando tarifa…'}
                disabled={fare === null || Boolean(quoteError)}
                loading={requesting}
                onPress={request}
              />
            </View>
          </Card>
        ) : null}
      </ScrollView>
      <View style={{ paddingBottom: insets.bottom }}>
        <MarqueeBanner messages={PROMOS} />
      </View>
    </View>
  );
}
