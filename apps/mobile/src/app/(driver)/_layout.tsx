import { Redirect, Stack, useSegments } from 'expo-router';

import { useSession } from '@/lib/session';
import { BackgroundLayout } from '@/components/ui/app-background';

export default function DriverLayout() {
  const { loading, session, driver } = useSession();
  const segments = useSegments() as string[];
  const screen = segments[1];
  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  if (!driver && screen !== 'onboarding') return <Redirect href="/(driver)/onboarding" />;
  if (driver && driver.status !== 'active' && screen !== 'review' && screen !== 'onboarding') {
    return <Redirect href="/(driver)/review" />;
  }
  return (
    <Stack
      screenLayout={BackgroundLayout}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000000' } }}
    />
  );
}
