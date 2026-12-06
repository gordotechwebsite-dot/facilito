import { Redirect, Stack, useSegments } from 'expo-router';

import { useSession } from '@/lib/session';

export default function DriverLayout() {
  const { loading, session, driver } = useSession();
  const segments = useSegments() as string[];
  const screen = segments[1];
  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  if (!driver && screen !== 'onboarding') return <Redirect href="/(driver)/onboarding" />;
  if (driver && driver.status !== 'approved' && screen !== 'review' && screen !== 'onboarding') {
    return <Redirect href="/(driver)/review" />;
  }
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
