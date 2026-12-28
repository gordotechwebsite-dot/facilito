import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import type { LatLng } from '@/lib/geo';

import {
  MapIconPill,
  MapPill,
  MotoMarker,
  NearbyMotoMarker,
  RoutePin,
  UserLocationDot,
} from './markers';
import type { DarkMapProps } from './types';

/** Vista previa web (react-native-maps no funciona en web): lienzo oscuro con la ruta proyectada. */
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
  topInset = 110,
}: DarkMapProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const points = [...(route?.coordinates ?? []), pickup, destination, moto, userLocation].filter(
    (p): p is LatLng => Boolean(p),
  );
  if (points.length === 0) points.push(center);
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const pad = 0.004;
  const minLat = Math.min(...lats) - pad;
  const maxLat = Math.max(...lats) + pad;
  const minLng = Math.min(...lngs) - pad;
  const maxLng = Math.max(...lngs) + pad;
  const usableH = Math.max(1, size.height - bottomInset - topInset);
  const scale = Math.min(size.width / (maxLng - minLng), usableH / (maxLat - minLat));
  const offsetX = (size.width - (maxLng - minLng) * scale) / 2;
  const offsetY = topInset - 10 + (usableH - (maxLat - minLat) * scale) / 2;
  const project = (p: LatLng) => ({
    x: offsetX + (p.longitude - minLng) * scale,
    y: offsetY + (maxLat - p.latitude) * scale,
  });
  const color = route?.variant === 'active' ? '#D4B886' : '#FFFFFF';

  const at = (p: LatLng, node: React.ReactNode, anchorBottom = false) => {
    const { x, y } = project(p);
    return (
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: x,
          top: y,
          transform: [{ translateX: '-50%' }, { translateY: anchorBottom ? '-100%' : '-50%' }],
        }}
      >
        {node}
      </View>
    );
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: '#050505' }}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      {size.width > 0 ? (
        <>
          <Svg width={size.width} height={size.height} style={{ position: 'absolute' }}>
            {Array.from({ length: 14 }).map((_, i) => (
              <Line
                key={`h${i}`}
                x1={0}
                x2={size.width}
                y1={(i * size.height) / 13}
                y2={(i * size.height) / 13 + 18}
                stroke="#1A1A1A"
                strokeWidth={i % 4 === 0 ? 6 : 2}
              />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <Line
                key={`v${i}`}
                y1={0}
                y2={size.height}
                x1={(i * size.width) / 9}
                x2={(i * size.width) / 9 - 24}
                stroke="#1A1A1A"
                strokeWidth={i % 3 === 0 ? 6 : 2}
              />
            ))}
            {route && route.coordinates.length > 1 ? (
              <Polyline
                points={route.coordinates
                  .map((c) => {
                    const p = project(c);
                    return `${p.x},${p.y}`;
                  })
                  .join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {!route && !userLocation ? (
              <Circle cx={project(center).x} cy={project(center).y} r={4} fill="#525252" />
            ) : null}
          </Svg>
          {nearbyMotos.map((coordinate, i) => (
            <View key={`nearby-${i}`}>{at(coordinate, <NearbyMotoMarker />)}</View>
          ))}
          {userLocation ? at(userLocation, <UserLocationDot />) : null}
          {pickup ? at(pickup, <RoutePin variant={route?.variant ?? 'preview'} />) : null}
          {destination ? at(destination, <RoutePin variant={route?.variant ?? 'preview'} />) : null}
          {moto ? at(moto, <MotoMarker />) : null}
          {pills.map((pill) => (
            <View key={pill.label}>
              {at(
                pill.coordinate,
                pill.icon ? (
                  <MapIconPill icon={pill.icon} label={pill.label} onPress={pill.onPress} />
                ) : (
                  <MapPill label={pill.label} onPress={pill.onPress} />
                ),
                true,
              )}
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
