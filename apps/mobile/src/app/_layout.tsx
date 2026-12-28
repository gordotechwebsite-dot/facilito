import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ChatAlerts } from '@/components/ride/chat-alerts';
import { DriverRequestAlerts } from '@/components/ride/driver-request-alerts';
import { BackgroundLayout } from '@/components/ui/app-background';
import '@/lib/background-location';
import { SessionProvider } from '@/lib/session';
import '@/lib/web-alert';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        <Stack
          screenLayout={BackgroundLayout}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#000000' },
            animation: 'fade',
          }}
        />
        <ChatAlerts />
        <DriverRequestAlerts />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
