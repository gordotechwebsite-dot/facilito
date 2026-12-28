import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT, PROVIDER_GOOGLE } from 'react-native-maps';

import { FloatingButton } from '@/components/ui/buttons';
import { DARK_MAP_STYLE } from '@/lib/map-style';
import { hasGoogleMaps } from '@/lib/maps-api';
import { requestLocation } from '@/lib/use-current-location';

import {
  MapIconPill,
  MapPill,
  MotoMarker,
  NearbyMotoMarker,
  RoutePin,
  UserLocationDot,
} from './markers';
import type { DarkMapProps } from './types';

/** ~800 m de lado: se ve la cuadra y las calles alrededor. */
const DELTA = 0.007;
/** Al encuadrar puntos cercanos (moto a pocas cuadras), no acercar más que ~550 m. */
const MIN_FIT_DELTA = 0.005;
// Expo Go no incluye el SDK de Google Maps para iOS: allí se usa Apple Maps en modo oscuro.
const googleEnabled =
  hasGoogleMaps && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export function DarkMap({
  center,
  userLocation,
  route,
  pickup,
  destination,
  moto,
  nearbyMotos = [],
  pills = [],
  bottomInset = 40,
  topInset = 120,
  onCenterChange,
}: DarkMapProps) {
  const ref = useRef<MapView>(null);
  const routeKey = route ? `${route.coordinates.length}-${route.coordinates[0]?.latitude}` : '';

  const frame = (focusUser: boolean) => {
    const points = [...(route?.coordinates ?? []), pickup, destination, moto].filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    );
    // Un punto suelto (p. ej. la recogida de una solicitud) puede quedar fuera del zoom de calle.
    if (points.length === 1 && userLocation) points.push(userLocation);
    if (points.length >= 2) {
      const lat = points.reduce((sum, p) => sum + p.latitude, 0) / points.length;
      const lng = points.reduce((sum, p) => sum + p.longitude, 0) / points.length;
      const half = MIN_FIT_DELTA / 2;
      points.push(
        { latitude: lat - half, longitude: lng - half },
        { latitude: lat + half, longitude: lng + half },
      );
      ref.current?.fitToCoordinates(points, {
        edgePadding: { top: topInset, right: 60, bottom: bottomInset, left: 60 },
        animated: true,
      });
    } else {
      const target = (focusUser && userLocation) || center;
      ref.current?.animateToRegion({ ...target, latitudeDelta: DELTA, longitudeDelta: DELTA }, 400);
    }
  };

  useEffect(() => {
    frame(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, center.latitude, center.longitude, pickup?.latitude, destination?.latitude]);

  const routeColor = route?.variant === 'active' ? '#D4B886' : '#FFFFFF';

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        provider={googleEnabled ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
        customMapStyle={DARK_MAP_STYLE}
        userInterfaceStyle="dark"
        showsPointsOfInterests={false}
        showsBuildings={false}
        showsCompass={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        initialRegion={{ ...center, latitudeDelta: DELTA, longitudeDelta: DELTA }}
        onRegionChangeComplete={
          onCenterChange
            ? (r) => onCenterChange({ latitude: r.latitude, longitude: r.longitude })
            : undefined
        }
      >
        {route && route.coordinates.length > 1 ? (
          <Polyline
            coordinates={route.coordinates}
            strokeColor={routeColor}
            strokeWidth={4}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}
        {nearbyMotos.map((coordinate, i) => (
          <Marker
            key={`nearby-${i}`}
            coordinate={coordinate}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false}
          >
            <NearbyMotoMarker />
          </Marker>
        ))}
        {userLocation ? (
          <Marker coordinate={userLocation} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <UserLocationDot />
          </Marker>
        ) : null}
        {pickup ? (
          <Marker coordinate={pickup} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <RoutePin variant={route?.variant ?? 'preview'} />
          </Marker>
        ) : null}
        {destination ? (
          <Marker coordinate={destination} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <RoutePin variant={route?.variant ?? 'preview'} />
          </Marker>
        ) : null}
        {moto ? (
          <Marker coordinate={moto} anchor={{ x: 0.5, y: 0.5 }}>
            <MotoMarker />
          </Marker>
        ) : null}
        {pills.map((pill) => (
          <Marker
            key={pill.label}
            coordinate={pill.coordinate}
            anchor={{ x: 0.5, y: 1 }}
            onPress={pill.onPress}
          >
            {pill.icon ? (
              <MapIconPill icon={pill.icon} label={pill.label} />
            ) : (
              <MapPill label={pill.label} />
            )}
          </Marker>
        ))}
      </MapView>
      <View className="absolute bottom-4 right-4">
        <FloatingButton
          icon="navigate"
          label={destination ? 'Ver el recorrido completo' : 'Centrar en mi ubicación'}
          onPress={() => {
            if (!destination && userLocation === null) void requestLocation();
            else frame(true);
          }}
        />
      </View>
    </View>
  );
}
