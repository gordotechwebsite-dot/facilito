import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';
import { getPreferences, setPreference, type NavApp, type Preferences } from '@/lib/preferences';

const NAV_APPS: { value: NavApp; label: string }[] = [
  { value: 'ask', label: 'Preguntar cada vez' },
  { value: 'apple', label: 'Apple Maps' },
  { value: 'google', label: 'Google Maps' },
  { value: 'waze', label: 'Waze' },
];

export default function PreferencesScreen() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);

  useEffect(() => {
    getPreferences().then(setPrefs);
  }, []);

  const update = async <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((p) => (p ? { ...p, [key]: value } : p));
    await setPreference(key, value);
  };

  return (
    <AccountScreen title="Preferencias">
      <Text className="px-1 text-[13px] font-semibold uppercase text-secondary">
        App de navegación (conductor)
      </Text>
      <Card>
        {NAV_APPS.map((app, i) => (
          <View key={app.value}>
            {i > 0 ? <Divider /> : null}
            <Pressable
              onPress={() => void update('navApp', app.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: prefs?.navApp === app.value }}
              className="flex-row items-center px-4 py-4 active:opacity-60"
            >
              <Text className="flex-1 text-[16px] font-medium text-white">{app.label}</Text>
              {prefs?.navApp === app.value ? (
                <Ionicons name="checkmark" size={20} color="#FFFFFF" />
              ) : null}
            </Pressable>
          </View>
        ))}
      </Card>
    </AccountScreen>
  );
}
