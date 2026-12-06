import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useSession } from '@/lib/session';

export default function Index() {
  const { loading, session, profile } = useSession();
  if (loading || (session && !profile)) {
    return (
      <View className="flex-1 items-center justify-center bg-transparent">
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  if (!profile?.full_name || !profile.phone) return <Redirect href="/(auth)/profile" />;
  return <Redirect href={profile.active_mode === 'driver' ? '/(driver)' : '/(passenger)'} />;
}
