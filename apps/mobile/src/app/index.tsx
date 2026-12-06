import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME, CITIES, CITY_SLUGS, type CitySlug } from '@facilito/shared';

import { CityMap } from '@/components/city-map';

export default function HomeScreen() {
  const [citySlug, setCitySlug] = useState<CitySlug>('tunja');
  const city = CITIES[citySlug];

  return (
    <View className="flex-1 bg-white">
      <CityMap city={city} />
      <SafeAreaView edges={['top']} className="absolute inset-x-0 top-0 px-4">
        <View className="rounded-2xl bg-white/95 p-4 shadow-lg">
          <Text className="text-2xl font-extrabold text-brand-ink">{APP_NAME}</Text>
          <Text className="mt-1 text-sm text-gray-500">Tu moto en minutos</Text>
          <View className="mt-3 flex-row gap-2">
            {CITY_SLUGS.map((slug) => {
              const selected = slug === citySlug;
              return (
                <Pressable
                  key={slug}
                  onPress={() => setCitySlug(slug)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={`rounded-full px-4 py-2 ${selected ? 'bg-brand' : 'bg-gray-100'}`}
                >
                  <Text
                    className={`font-semibold ${selected ? 'text-brand-ink' : 'text-gray-600'}`}
                  >
                    {CITIES[slug].name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
