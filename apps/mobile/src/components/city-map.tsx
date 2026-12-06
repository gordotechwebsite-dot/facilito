import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';

import type { CityInfo } from '@facilito/shared';

const CITY_ZOOM_DELTA = 0.06;

export function CityMap({ city }: { city: CityInfo }) {
  return (
    <MapView
      key={city.slug}
      className="flex-1"
      provider={PROVIDER_DEFAULT}
      showsUserLocation
      initialRegion={{
        latitude: city.center.lat,
        longitude: city.center.lng,
        latitudeDelta: CITY_ZOOM_DELTA,
        longitudeDelta: CITY_ZOOM_DELTA,
      }}
    >
      <Marker
        coordinate={{ latitude: city.center.lat, longitude: city.center.lng }}
        title={city.name}
      />
    </MapView>
  );
}
