import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { FloatingButton } from './ui/buttons';
import { Screen } from './ui/screen';

/** Pantalla del perfil con botón atrás y título. */
export function AccountScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Screen
      header={
        <View className="flex-row items-center gap-3">
          <FloatingButton icon="chevron-back" label="Atrás" onPress={() => router.back()} />
          <Text className="text-[17px] font-semibold text-white">{title}</Text>
        </View>
      }
    >
      {children}
    </Screen>
  );
}
