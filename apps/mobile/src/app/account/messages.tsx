import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { Database } from '@facilito/shared';

import { AccountScreen } from '@/components/account-screen';
import { Card } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';

type Chat = Database['public']['Functions']['get_my_chats']['Returns'][number];

const ACTIVE = ['accepted', 'arriving', 'in_progress'];

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

function stateOf(chat: Chat) {
  if (ACTIVE.includes(chat.ride_status)) return { label: 'En curso', tone: 'text-black bg-white' };
  if (chat.writable) return { label: 'Reanudado', tone: 'text-black bg-[#D4B886]' };
  return { label: 'Archivado', tone: 'text-white/60 border border-floating-line' };
}

function ChatRow({ chat }: { chat: Chat }) {
  const state = stateOf(chat);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chat.ride_id } })}
      className="active:opacity-70"
    >
      <Card className="gap-1.5 p-4">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 font-semibold text-white" numberOfLines={1}>
            {chat.other_name}{' '}
            <Text className="text-xs font-normal text-white/50">
              · {chat.my_role === 'driver' ? 'Pasajero' : 'Conductor'}
            </Text>
          </Text>
          <Text className="text-xs text-white/50">{formatDay(chat.last_at)}</Text>
        </View>
        <Text className="text-xs text-white/50" numberOfLines={1}>
          {chat.origin_address} → {chat.dest_address}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-sm text-white/80" numberOfLines={1}>
            {chat.last_body}
          </Text>
          <Text className={`overflow-hidden rounded-full px-2 py-0.5 text-[11px] ${state.tone}`}>
            {state.label}
          </Text>
          {chat.unread > 0 ? (
            <View className="h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5">
              <Text className="text-[11px] font-bold text-white">{chat.unread}</Text>
            </View>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}

/** Conversaciones de los viajes: en curso, reanudadas y archivadas. */
export default function MessagesScreen() {
  const [chats, setChats] = useState<Chat[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      void supabase.rpc('get_my_chats', {}).then(({ data }) => setChats(data ?? []));
    }, []),
  );

  return (
    <AccountScreen title="Mensajes">
      {!chats ? (
        <ActivityIndicator className="mt-10" color="#FFFFFF" />
      ) : !chats.length ? (
        <View className="mt-16 items-center gap-2 px-6">
          <Ionicons name="chatbubbles-outline" size={36} color="rgba(255,255,255,0.4)" />
          <Text className="text-center text-sm text-white/60">
            Aquí verás el chat con tu conductor o pasajero desde que se asigna el viaje. Al terminar
            queda archivado y puedes reanudarlo hasta 7 días después si hubo un problema.
          </Text>
        </View>
      ) : (
        chats.map((chat) => <ChatRow key={chat.ride_id} chat={chat} />)
      )}
    </AccountScreen>
  );
}
