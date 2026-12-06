import { Redirect, Stack } from 'expo-router';

import { useSession } from '@/lib/session';

export default function PassengerLayout() {
  const { loading, session } = useSession();
  if (!loading && !session) return <Redirect href="/(auth)/sign-in" />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
      <Stack.Screen name="search" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
