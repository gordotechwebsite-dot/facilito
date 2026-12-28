import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Ride } from '@facilito/shared';

import { OnlineButton } from '@/components/driver/online-button';
import { DarkMap } from '@/components/map/dark-map';
import { IncomingRideCard } from '@/components/ride/incoming-ride-card';
import { FloatingButton } from '@/components/ui/buttons';
import { dismissRide, driverHome, isRideDismissed } from '@/lib/driver-requests';
import { errorMessage } from '@/lib/format';
import { haversineKm } from '@/lib/geo';
import { useSession } from '@/lib/session';
import { playSound, stopSound } from '@/lib/sounds';
import { supabase } from '@/lib/supabase';
import { lastRealLocation, requestLocation, useCurrentLocation } from '@/lib/use-current-location';
import {
  startDriverBackgroundLocation,
  stopDriverBackgroundLocation,
} from '@/lib/background-location';
import { useDriverLocationBroadcast } from '@/lib/use-driver-location';
import { useInterval } from '@/lib/use-interval';

export default function DriverDashboard() {
  const insets = useSafeAreaInsets();
  const { session, driver, refresh } = useSession();
  const { location, permissionDenied, isReal } = useCurrentLocation();
  const [toggling, setToggling] = useState(false);
  const [incoming, setIncoming] = useState<Ride | null>(null);
  const [accepting, setAccepting] = useState(false);

  const online = Boolean(driver?.is_online);
  const balance = Number(driver?.credit_balance ?? 0);
  const noCredit = balance <= 0;
  const position = useDriverLocationBroadcast(
    online,
    permissionDenied || !isReal ? null : location,
  );

  useEffect(() => {
    if (online) void startDriverBackgroundLocation();
    else void stopDriverBackgroundLocation();
  }, [online]);

  // Retoma un viaje activo.
  useEffect(() => {
    if (!session) return;
    supabase
      .from('rides')
      .select('id')
      .eq('driver_id', session.user.id)
      .in('status', ['accepted', 'arriving', 'in_progress'])
      .maybeSingle()
      .then(({ data }) => {
        if (data) router.replace(`/(driver)/ride/${data.id}`);
      });
  }, [session]);

  const pollRequests = useCallback(async () => {
    if (!online || incoming) return;
    const { data } = await supabase
      .from('rides')
      .select('*')
      .eq('status', 'searching')
      .order('created_at', { ascending: true })
      .limit(10);
    const next = (data ?? []).find((r) => !isRideDismissed(r.id));
    if (next) setIncoming(next);
  }, [online, incoming]);

  useInterval(() => void pollRequests(), 6_000, online);

  // Mientras el inicio está en pantalla, la solicitud se muestra aquí; al volver se busca de inmediato.
  useFocusEffect(
    useCallback(() => {
      driverHome.focused = true;
      void pollRequests();
      return () => {
        driverHome.focused = false;
      };
    }, [pollRequests]),
  );

  // Timbre repetido mientras la solicitud está en pantalla y el conductor sigue conectado.
  const incomingId = incoming?.id;
  useFocusEffect(
    useCallback(() => {
      if (!incomingId || !online) return;
      void playSound('request', { loop: true });
      return () => stopSound('request');
    }, [incomingId, online]),
  );

  // Sin filtro de ciudad: RLS solo entrega las solicitudes de su ciudad o cercanas a su ubicación.
  useEffect(() => {
    if (!online) return;
    const channel = supabase
      .channel('ride-requests')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'rides', filter: 'status=eq.searching' },
        () => void pollRequests(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [online, pollRequests]);

  const toggle = async (next: boolean) => {
    if (next && noCredit) {
      Alert.alert('Saldo insuficiente', 'Recarga créditos para conectarte y recibir viajes.', [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Recargar', onPress: () => router.push('/(driver)/topup') },
      ]);
      return;
    }
    setToggling(true);
    try {
      // Sin ubicación no hay a quién asignarle viajes cercanos.
      if (next && permissionDenied && !(await requestLocation())) return;
      // Las solicitudes llegan por cercanía: sin GPS reciente se esperaría la ubicación vieja.
      const here = next
        ? (position ?? ((await requestLocation()) ? lastRealLocation() : null))
        : null;
      if (next && !here) {
        Alert.alert(
          'No encontramos tu ubicación',
          'Activa la ubicación para Facilito en Ajustes y vuelve a conectarte para recibir viajes cercanos.',
        );
        return;
      }
      if (here)
        await supabase.rpc('update_driver_location', {
          p_lat: here.latitude,
          p_lng: here.longitude,
        });
      const { error } = await supabase.rpc('set_driver_online', { p_online: next });
      if (error) throw error;
      if (next) void playSound('online');
      await refresh();
    } catch (e) {
      Alert.alert('No se pudo cambiar tu estado', errorMessage(e));
    } finally {
      setToggling(false);
    }
  };

  const reject = useCallback(() => {
    setIncoming((current) => {
      if (current) dismissRide(current.id);
      return null;
    });
  }, []);

  const accept = async () => {
    if (!incoming) return;
    setAccepting(true);
    const { error } = await supabase.rpc('accept_ride', { p_ride_id: incoming.id });
    setAccepting(false);
    if (error) {
      dismissRide(incoming.id);
      setIncoming(null);
      Alert.alert('No se pudo aceptar', error.message);
      return;
    }
    router.replace(`/(driver)/ride/${incoming.id}`);
  };

  const pickupKm =
    incoming && position
      ? haversineKm(position, { latitude: incoming.origin_lat, longitude: incoming.origin_lng })
      : null;

  const confirmDisconnect = () =>
    Alert.alert('¿Desconectarte?', 'Dejarás de recibir solicitudes de viaje.', [
      { text: 'Seguir conectado', style: 'cancel' },
      { text: 'Desconectarme', style: 'destructive', onPress: () => void toggle(false) },
    ]);

  return (
    <View className="flex-1 bg-canvas">
      <DarkMap
        center={position ?? { latitude: 5.5353, longitude: -73.3678 }}
        userLocation={position}
        pickup={incoming ? { latitude: incoming.origin_lat, longitude: incoming.origin_lng } : null}
        bottomInset={incoming ? 320 : 280}
      />
      <View
        className="absolute inset-x-4 flex-row items-start gap-3"
        style={{ top: insets.top + 8 }}
      >
        <View className="flex-1 flex-row items-center gap-4 rounded-floating border border-floating-line bg-floating/95 px-[22px] py-3.5">
          <View className={`h-3.5 w-3.5 rounded-full ${online ? 'bg-success' : 'bg-danger'}`} />
          <View className="flex-1">
            <Text className="text-[22px] font-semibold text-white">
              {online ? 'Estás conectado' : 'Estás desconectado'}
            </Text>
            <Text className="text-[18px] text-secondary">
              {noCredit && !online
                ? 'Sin créditos: recarga desde tu perfil (≡) para conectarte.'
                : online
                  ? 'Buscando solicitudes cercanas'
                  : 'Toca Conectar para recibir viajes'}
            </Text>
          </View>
        </View>
        <FloatingButton icon="menu" label="Menú" onPress={() => router.push('/account')} />
      </View>

      <View
        className="absolute inset-x-0 bottom-0 items-center px-3"
        style={{ paddingBottom: insets.bottom + 12 }}
        pointerEvents="box-none"
      >
        {incoming ? (
          <View className="w-full">
            <IncomingRideCard
              key={incoming.id}
              ride={incoming}
              pickupKm={pickupKm}
              accepting={accepting}
              onAccept={accept}
              onReject={reject}
            />
          </View>
        ) : (
          <OnlineButton
            online={online}
            loading={toggling}
            disabled={!online && noCredit}
            onPress={() => (online ? confirmDisconnect() : void toggle(true))}
          />
        )}
      </View>
    </View>
  );
}
