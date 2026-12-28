import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLastNotificationResponse } from '@/lib/notification-response';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { ChatMessage } from '@/lib/use-ride-chat';

const VISIBLE_MS = 5000;

function openChat(rideId: string) {
  router.push({ pathname: '/chat/[id]', params: { id: rideId } });
}

/** Aviso de mensajes nuevos del chat del viaje (pasajero y conductor) y apertura desde la push. */
export function ChatAlerts() {
  const { session } = useSession();
  const userId = session?.user.id;
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const [message, setMessage] = useState<ChatMessage | null>(null);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const response = useLastNotificationResponse();
  const handledResponse = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`chat-alerts-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'ride_messages' },
        (payload) => {
          const next = payload.new as ChatMessage;
          if (next.sender_id === userId || pathRef.current === `/chat/${next.ride_id}`) return;
          if (Platform.OS !== 'web') void Haptics.selectionAsync();
          slide.setValue(0);
          setMessage(next);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, slide]);

  useEffect(() => {
    if (!message) return;
    Animated.spring(slide, { toValue: 1, useNativeDriver: true }).start();
    const id = setTimeout(() => setMessage(null), VISIBLE_MS);
    return () => clearTimeout(id);
  }, [message, slide]);

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const { identifier, content } = response.notification.request;
    const data = content.data as { ride_id?: unknown; kind?: unknown } | undefined;
    if (data?.kind !== 'chat' || typeof data.ride_id !== 'string') return;
    if (handledResponse.current === identifier || !userId) return;
    handledResponse.current = identifier;
    if (pathname !== `/chat/${data.ride_id}`) openChat(data.ride_id);
  }, [response, userId, pathname]);

  if (!message) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 12,
        right: 12,
        opacity: slide,
        transform: [
          { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
        ],
      }}
    >
      <Pressable
        accessibilityRole="alert"
        onPress={() => {
          setMessage(null);
          openChat(message.ride_id);
        }}
        className="flex-row items-center gap-3 rounded-3xl border border-floating-line bg-floating px-4 py-3 active:opacity-80"
        style={{ shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, elevation: 12 }}
      >
        <View className="h-10 w-10 items-center justify-center rounded-full bg-white">
          <Ionicons name="chatbubble-ellipses" size={20} color="#000000" />
        </View>
        <View className="flex-1">
          <Text className="font-semibold text-white">
            {message.is_system ? 'Reanudaron el chat de un viaje' : 'Nuevo mensaje'}
          </Text>
          <Text className="mt-0.5 text-sm text-white/60" numberOfLines={2}>
            {message.body}
          </Text>
        </View>
        <Ionicons
          name="close"
          size={18}
          color="rgba(255,255,255,0.4)"
          onPress={() => setMessage(null)}
        />
      </Pressable>
    </Animated.View>
  );
}
