import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CITIES } from '@facilito/shared';

import { Divider } from '@/components/ui/card';
import { formatKm } from '@/lib/format';
import { haversineKm, type LatLng } from '@/lib/geo';
import {
  newPlacesSession,
  resolvePlace,
  reverseGeocode,
  searchPlaces,
  type PlaceSuggestion,
} from '@/lib/maps-api';
import {
  clearRecentPlaces,
  deleteSavedPlace,
  listSavedPlaces,
  matchSavedPlaces,
  recordPlaceUse,
  RECENTS_LIMIT,
  setSavedPlace,
  toCoordinate,
  type PlaceInput,
  type SavedKind,
  type SavedPlace,
} from '@/lib/saved-places';
import {
  isInServiceArea,
  OUT_OF_AREA_MESSAGE,
  PICKUP_OUT_OF_AREA_MESSAGE,
} from '@/lib/service-area';
import { tripDraft, useTripDraft, type DraftTarget } from '@/lib/trip-draft';
import { useCurrentLocation } from '@/lib/use-current-location';

const DEBOUNCE_MS = 350;
const MIN_CHARS = 3;
const TUNJA: LatLng = { latitude: CITIES.tunja.center.lat, longitude: CITIES.tunja.center.lng };
const SLOT_LABELS: Record<SavedKind, { title: string; icon: keyof typeof Ionicons.glyphMap }> = {
  home: { title: 'Casa', icon: 'home-outline' },
  work: { title: 'Trabajo', icon: 'briefcase-outline' },
};
const KIND_ICON: Record<SavedPlace['kind'], keyof typeof Ionicons.glyphMap> = {
  home: 'home-outline',
  work: 'briefcase-outline',
  frequent: 'time-outline',
};

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { target = 'destination' } = useLocalSearchParams<{ target?: DraftTarget }>();
  const draft = useTripDraft();
  const { location, permissionDenied } = useCurrentLocation();
  const userLocation = permissionDenied ? null : location;
  const near = userLocation ?? draft.pickup?.coordinate ?? location;
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; results: PlaceSuggestion[] }>({
    query: '',
    results: [],
  });
  const [saved, setSaved] = useState<SavedPlace[]>([]);
  const [assigning, setAssigning] = useState<SavedKind | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [field, setField] = useState<DraftTarget>(target);
  const session = useRef(newPlacesSession());
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const searchable = query.trim().length >= MIN_CHARS;
  const results = searchable ? found.results : [];
  const loading = searchable && found.query !== query;
  const savedMatches = searchable && !assigning ? matchSavedPlaces(saved, query) : [];
  const home = saved.find((p) => p.kind === 'home');
  const work = saved.find((p) => p.kind === 'work');
  const recents = saved.filter((p) => p.kind === 'frequent').slice(0, RECENTS_LIMIT);

  const reload = useCallback(() => {
    listSavedPlaces()
      .then(setSaved)
      .catch(() => undefined);
  }, []);
  useFocusEffect(reload);

  useEffect(() => {
    if (!searchable) return;
    const id = setTimeout(async () => {
      const list = await searchPlaces(query, near ?? TUNJA, session.current).catch(() => []);
      setFound({ query, results: list });
    }, DEBOUNCE_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, near?.latitude, near?.longitude]);

  const distanceTo = (point: LatLng) => (near ? haversineKm(near, point) : undefined);

  const finish = async (place: PlaceInput) => {
    session.current = newPlacesSession();
    if (assigning) {
      await setSavedPlace(assigning, place);
      setAssigning(null);
      setQuery('');
      reload();
      return;
    }
    if (!(await isInServiceArea(place.coordinate, field === 'pickup'))) {
      Alert.alert(
        'Fuera de la zona de servicio',
        field === 'pickup' ? PICKUP_OUT_OF_AREA_MESSAGE : OUT_OF_AREA_MESSAGE,
      );
      return;
    }
    tripDraft.set(field, place);
    void recordPlaceUse(place).catch(() => undefined);
    if (field === 'pickup' && !tripDraft.get().destination) {
      focusField('destination');
      return;
    }
    router.back();
  };

  const focusField = (next: DraftTarget) => {
    if (next === field) return;
    session.current = newPlacesSession();
    setField(next);
    setQuery('');
  };

  const chooseCurrentLocation = async () => {
    if (!userLocation || choosing) return;
    setChoosing(true);
    try {
      const address = await reverseGeocode(userLocation);
      tripDraft.set('pickup', {
        title: 'Ubicación actual',
        address,
        coordinate: userLocation,
        auto: true,
      });
      if (!tripDraft.get().destination) focusField('destination');
      else router.back();
    } finally {
      setChoosing(false);
    }
  };

  const chooseSuggestion = async (s: PlaceSuggestion) => {
    if (choosing) return;
    setChoosing(true);
    try {
      const place = await resolvePlace(s, session.current);
      if (!place) return;
      await finish({ title: place.title, address: place.address, coordinate: place.coordinate });
    } finally {
      setChoosing(false);
    }
  };

  const chooseSaved = async (p: SavedPlace) => {
    if (choosing) return;
    setChoosing(true);
    try {
      await finish({ title: p.title, address: p.address, coordinate: toCoordinate(p) });
    } finally {
      setChoosing(false);
    }
  };

  const remove = (id: string) => {
    setSaved((list) => list.filter((p) => p.id !== id));
    void deleteSavedPlace(id).catch(reload);
  };

  const clearRecents = () => {
    setSaved((list) => list.filter((p) => p.kind !== 'frequent'));
    void clearRecentPlaces().catch(reload);
  };

  const openPin = () => {
    const params = assigning ? `target=${field}&save=${assigning}` : `target=${field}`;
    if (assigning) {
      setAssigning(null);
      router.push(`/(passenger)/pin?${params}`);
    } else {
      router.replace(`/(passenger)/pin?${params}`);
    }
  };

  const title = assigning
    ? `Guardar ${SLOT_LABELS[assigning].title.toLowerCase()}`
    : target === 'reroute'
      ? 'Cambia tu destino'
      : 'Planifica tu viaje';

  const fields: DraftTarget[] = assigning
    ? [field]
    : target === 'reroute'
      ? ['reroute']
      : ['pickup', 'destination'];
  const valueOf = (t: DraftTarget) => {
    const place = draft[t];
    if (!place) return '';
    return place.auto ? place.address : place.title;
  };
  const placeholderOf = (t: DraftTarget) =>
    assigning ? 'Busca la dirección' : t === 'pickup' ? '¿Dónde te recogemos?' : '¿A dónde vas?';

  return (
    <View className="flex-1 bg-canvas px-4" style={{ paddingTop: 8 }}>
      <View className="mb-2 h-1 w-10 self-center rounded-full bg-line" />
      <View className="h-12 flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={assigning ? 'Cancelar' : 'Atrás'}
          hitSlop={12}
          onPress={() => (assigning ? setAssigning(null) : router.back())}
          className="h-10 w-10 justify-center active:opacity-60"
        >
          <Ionicons name={assigning ? 'close' : 'arrow-back'} size={24} color="#FFFFFF" />
        </Pressable>
        <Text className="flex-1 text-center text-[18px] font-semibold text-white">{title}</Text>
        <View className="w-10" />
      </View>

      <View className="mt-3 flex-row rounded-2xl border border-white px-3">
        {fields.length > 1 ? (
          <View className="items-center py-[19px] pr-3">
            <View className="h-2.5 w-2.5 rounded-full bg-white" />
            <View className="w-px flex-1 bg-white" />
            <View className="h-2.5 w-2.5 bg-white" />
          </View>
        ) : (
          <View className="justify-center pr-3">
            <Ionicons name="search" size={18} color="#8E8E93" />
          </View>
        )}
        <View className="flex-1">
          {fields.map((t, i) => {
            const active = t === field;
            return (
              <View key={t}>
                {i > 0 ? <Divider /> : null}
                <Pressable
                  onPress={() => focusField(t)}
                  className="h-12 flex-row items-center gap-2"
                >
                  {active ? (
                    <TextInput
                      ref={input}
                      autoFocus
                      value={query}
                      onChangeText={setQuery}
                      placeholder={valueOf(t) || placeholderOf(t)}
                      placeholderTextColor={valueOf(t) ? '#FFFFFF' : '#8E8E93'}
                      keyboardAppearance="dark"
                      selectionColor="#D4B886"
                      autoCorrect={false}
                      className="flex-1 text-[16px] text-white"
                      returnKeyType="search"
                    />
                  ) : (
                    <Text
                      className={`flex-1 text-[16px] ${valueOf(t) ? 'text-white' : 'text-secondary'}`}
                      numberOfLines={1}
                    >
                      {valueOf(t) || placeholderOf(t)}
                    </Text>
                  )}
                  {active && (loading || choosing) ? <ActivityIndicator color="#8E8E93" /> : null}
                  {active && query && !loading && !choosing ? (
                    <Pressable
                      accessibilityLabel="Borrar texto"
                      hitSlop={10}
                      onPress={() => setQuery('')}
                    >
                      <Ionicons name="close-circle" size={18} color="#525252" />
                    </Pressable>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      <ScrollView className="mt-3" keyboardShouldPersistTaps="handled">
        {searchable ? (
          <>
            {savedMatches.map((p) => (
              <PlaceRow
                key={p.id}
                icon={KIND_ICON[p.kind]}
                title={p.kind === 'frequent' ? p.title : SLOT_LABELS[p.kind].title}
                subtitle={p.address}
                distanceKm={distanceTo(toCoordinate(p))}
                onPress={() => void chooseSaved(p)}
              />
            ))}
            {results.map((s) => (
              <PlaceRow
                key={s.id}
                icon="location-outline"
                title={s.title}
                subtitle={s.subtitle}
                distanceKm={s.distanceKm ?? (s.coordinate ? distanceTo(s.coordinate) : undefined)}
                onPress={() => void chooseSuggestion(s)}
              />
            ))}
            {!loading && results.length === 0 && savedMatches.length === 0 ? (
              <Text className="py-4 text-[15px] text-secondary">
                No encontramos esa dirección. Fíjala en el mapa.
              </Text>
            ) : null}
          </>
        ) : assigning ? null : (
          <>
            {field === 'pickup' && userLocation ? (
              <PlaceRow
                icon="navigate-outline"
                title="Ubicación actual"
                subtitle="Usar mi GPS como punto de recogida"
                onPress={() => void chooseCurrentLocation()}
              />
            ) : null}
            {[home, work].map((place) =>
              place ? (
                <PlaceRow
                  key={place.id}
                  icon={KIND_ICON[place.kind]}
                  title={place.kind === 'frequent' ? place.title : SLOT_LABELS[place.kind].title}
                  subtitle={place.address}
                  distanceKm={distanceTo(toCoordinate(place))}
                  onPress={() => void chooseSaved(place)}
                  onRemove={() => remove(place.id)}
                />
              ) : null,
            )}
            {recents.map((p) => (
              <PlaceRow
                key={p.id}
                icon="location-outline"
                title={p.title}
                subtitle={p.address}
                distanceKm={distanceTo(toCoordinate(p))}
                onPress={() => void chooseSaved(p)}
                onRemove={() => remove(p.id)}
              />
            ))}
            {recents.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                onPress={clearRecents}
                className="self-start py-2"
              >
                <Text className="text-[13px] font-semibold text-champagne">Borrar recientes</Text>
              </Pressable>
            ) : null}
          </>
        )}
        <Divider className="my-2" />
        <PlaceRow
          icon="pin-outline"
          title="Establece la ubicación en el mapa"
          subtitle=""
          onPress={openPin}
        />
        <View style={{ height: insets.bottom + 24 }} />
      </ScrollView>
    </View>
  );
}

function PlaceRow({
  icon,
  title,
  subtitle,
  distanceKm,
  onPress,
  onRemove,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  distanceKm?: number;
  onPress: () => void;
  onRemove?: () => void;
}) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 py-3 active:opacity-60">
      <View className="w-10 items-center">
        <Ionicons name={icon} size={22} color="#FFFFFF" />
        {distanceKm != null ? (
          <Text className="mt-1 text-[11px] text-secondary" numberOfLines={1}>
            {formatKm(distanceKm)}
          </Text>
        ) : null}
      </View>
      <View className="flex-1">
        <Text className="text-[16px] font-medium text-white" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-[13px] text-secondary" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Borrar ${title}`}
          hitSlop={12}
          onPress={onRemove}
          className="h-8 w-8 items-center justify-center rounded-full active:bg-floating"
        >
          <Ionicons name="close" size={18} color="#8E8E93" />
        </Pressable>
      ) : null}
    </Pressable>
  );
}
