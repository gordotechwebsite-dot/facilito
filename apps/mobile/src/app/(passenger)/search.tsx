import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CITIES, CITY_SLUGS } from '@facilito/shared';

import { Divider } from '@/components/ui/card';
import { FloatingButton } from '@/components/ui/buttons';
import { haversineKm } from '@/lib/geo';
import { resolvePlace, searchPlaces, type PlaceSuggestion } from '@/lib/maps-api';
import { tripDraft, useTripDraft, type DraftTarget } from '@/lib/trip-draft';
import { useCurrentLocation } from '@/lib/use-current-location';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { target = 'destination' } = useLocalSearchParams<{ target?: DraftTarget }>();
  const draft = useTripDraft();
  const { location } = useCurrentLocation();
  const near = draft.pickup?.coordinate ?? location;
  const city =
    CITY_SLUGS.map((s) => CITIES[s]).sort(
      (a, b) =>
        (near ? haversineKm(near, { latitude: a.center.lat, longitude: a.center.lng }) : 0) -
        (near ? haversineKm(near, { latitude: b.center.lat, longitude: b.center.lng }) : 0),
    )[0] ?? CITIES.tunja;
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; results: PlaceSuggestion[] }>({
    query: '',
    results: [],
  });
  const searchable = query.trim().length >= 3;
  const results = searchable ? found.results : [];
  const loading = searchable && found.query !== query;

  useEffect(() => {
    if (!searchable) return;
    const id = setTimeout(async () => {
      const center = near ?? { latitude: city.center.lat, longitude: city.center.lng };
      const list = await searchPlaces(query, center, city.name).catch(() => []);
      setFound({ query, results: list });
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const choose = async (s: PlaceSuggestion) => {
    const place = await resolvePlace(s);
    if (!place) return;
    tripDraft.set(target, place);
    router.back();
  };

  return (
    <View className="flex-1 bg-canvas px-4" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center gap-3">
        <FloatingButton icon="chevron-back" label="Atrás" onPress={() => router.back()} />
        <Text className="text-[17px] font-semibold text-white">
          {target === 'pickup' ? 'Punto de recogida' : '¿A dónde vas?'}
        </Text>
      </View>
      <View className="mt-4 h-14 flex-row items-center gap-2 rounded-2xl border border-line bg-surface px-4">
        <Ionicons name="search" size={18} color="#8E8E93" />
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder={`Buscar en ${city.name}`}
          placeholderTextColor="#525252"
          keyboardAppearance="dark"
          selectionColor="#D4B886"
          className="flex-1 text-[17px] text-white"
          returnKeyType="search"
        />
        {loading ? <ActivityIndicator color="#8E8E93" /> : null}
      </View>
      <FlatList
        className="mt-3"
        keyboardShouldPersistTaps="handled"
        data={results}
        keyExtractor={(i) => i.id}
        ItemSeparatorComponent={() => <Divider />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void choose(item)}
            className="flex-row items-center gap-3 py-4 active:opacity-60"
          >
            <Ionicons name="location-outline" size={20} color="#8E8E93" />
            <View className="flex-1">
              <Text className="text-[16px] font-medium text-white" numberOfLines={1}>
                {item.title}
              </Text>
              <Text className="text-[13px] text-secondary" numberOfLines={1}>
                {item.subtitle}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
