import { Stack } from 'expo-router';

import { BackgroundLayout } from '@/components/ui/app-background';

export default function AuthLayout() {
  return (
    <Stack
      screenLayout={BackgroundLayout}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000000' } }}
    />
  );
}
