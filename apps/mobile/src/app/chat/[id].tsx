import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatPhoto } from '@/components/chat/chat-photo';
import { FloatingButton } from '@/components/ui/buttons';
import { pickImage } from '@/components/ui/upload-tile';
import { errorMessage } from '@/lib/format';
import { useSession } from '@/lib/session';
import { CHAT_ISSUES, QUICK_PHRASES, useRideChat, type ChatMessage } from '@/lib/use-ride-chat';

const ACTIVE = ['accepted', 'arriving', 'in_progress'];

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
}

function Bubble({ message, mine }: { message: ChatMessage; mine: boolean }) {
  if (message.is_system) {
    return (
      <View className="my-2 items-center">
        <Text className="rounded-full border border-floating-line bg-floating px-3 py-1 text-xs text-white/70">
          {message.body}
        </Text>
      </View>
    );
  }
  return (
    <View className={`my-1 max-w-[80%] ${mine ? 'self-end' : 'self-start'}`}>
      <View
        className={`rounded-2xl ${message.image_path ? 'p-1' : 'px-3.5 py-2'} ${mine ? 'rounded-br-md bg-white' : 'rounded-bl-md border border-floating-line bg-floating'}`}
      >
        {message.image_path ? <ChatPhoto path={message.image_path} /> : null}
        {message.body ? (
          <Text className={`text-[15px] ${mine ? 'text-black' : 'text-white'}`}>
            {message.body}
          </Text>
        ) : null}
      </View>
      <Text className={`mt-0.5 text-[11px] text-white/40 ${mine ? 'text-right' : ''}`}>
        {formatTime(message.created_at)}
      </Text>
    </View>
  );
}

/** Chat del viaje entre pasajero y conductor. */
export default function RideChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { messages, info, send, sendPhoto, report, reopen } = useRideChat(id);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null);

  async function submit(body: string) {
    const clean = body.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await send(clean);
      if (clean === text.trim()) setText('');
    } catch (e) {
      Alert.alert('No se pudo enviar', errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function sendPicked(source: 'camera' | 'library') {
    const userId = session?.user.id;
    if (!userId) return;
    try {
      const asset = await pickImage(source, 'back');
      if (!asset) return;
      setSending(true);
      await sendPhoto(asset, userId);
    } catch (e) {
      Alert.alert('No se pudo enviar la foto', errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  function askPhoto() {
    Alert.alert('Enviar una foto', 'Ayuda a que te encuentren más fácil.', [
      { text: 'Tomar foto', onPress: () => void sendPicked('camera') },
      { text: 'Elegir de la galería', onPress: () => void sendPicked('library') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  function askEmergency() {
    Alert.alert('Emergencia', 'El equipo de Facilito revisará esta conversación.', [
      {
        text: 'Reportar esta conversación',
        style: 'destructive',
        onPress: () => {
          report()
            .then(() =>
              Alert.alert('Conversación reportada', 'El equipo de Facilito la revisará pronto.'),
            )
            .catch((e: unknown) => Alert.alert('No se pudo reportar', errorMessage(e)));
        },
      },
      { text: 'Llamar al 123', onPress: () => void Linking.openURL('tel:123') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  function askReopen() {
    Alert.alert('Reanudar por un problema', '¿Qué pasó con este viaje?', [
      ...CHAT_ISSUES.map((issue) => ({
        text: issue.label,
        onPress: () => {
          reopen(issue.value).catch((e: unknown) =>
            Alert.alert('No se pudo reanudar', errorMessage(e)),
          );
        },
      })),
      { text: 'Cancelar', style: 'cancel' as const },
    ]);
  }

  const active = info ? ACTIVE.includes(info.ride_status) : false;
  const subtitle = !info
    ? ''
    : active
      ? info.my_role === 'driver'
        ? 'Tu pasajero'
        : 'Tu conductor'
      : info.writable
        ? 'Reanudado por un problema'
        : 'Archivado';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-transparent"
    >
      <View
        style={{ paddingTop: insets.top + 8 }}
        className="flex-row items-center gap-3 px-4 pb-2"
      >
        <FloatingButton icon="chevron-back" label="Atrás" onPress={() => router.back()} />
        <View className="flex-1">
          <Text className="text-[17px] font-semibold text-white">{info?.other_name ?? 'Chat'}</Text>
          {subtitle ? <Text className="text-xs text-white/50">{subtitle}</Text> : null}
        </View>
        {info ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Emergencia: reportar esta conversación"
            onPress={askEmergency}
            className="h-11 flex-row items-center gap-1.5 rounded-full border border-danger/50 bg-danger/15 px-3.5 active:opacity-70"
          >
            <Ionicons name="shield-checkmark-outline" size={18} color="#FF453A" />
            <Text className="text-sm font-semibold text-danger">Emergencia</Text>
          </Pressable>
        ) : null}
      </View>

      <Text className="px-6 pb-1 text-center text-[11px] text-white/40">
        Facilito puede revisar esta conversación para tu seguridad.
      </Text>

      {!messages ? (
        <ActivityIndicator className="mt-10" color="#FFFFFF" />
      ) : (
        <FlatList
          ref={list}
          className="flex-1"
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <Text className="mt-10 text-center text-sm text-white/50">
              {info?.writable ? 'Escribe o toca una frase rápida.' : 'No hay mensajes.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Bubble message={item} mine={item.sender_id === session?.user.id && !item.is_system} />
          )}
        />
      )}

      {info?.writable ? (
        <View style={{ paddingBottom: insets.bottom + 8 }} className="gap-2 pt-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
          >
            {QUICK_PHRASES.map((phrase) => (
              <Pressable
                key={phrase}
                accessibilityRole="button"
                onPress={() => void submit(phrase)}
                className="rounded-full border border-floating-line bg-floating px-3.5 py-2 active:opacity-70"
              >
                <Text className="text-sm text-white">{phrase}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View className="flex-row items-end gap-2 px-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar una foto"
              disabled={sending}
              onPress={askPhoto}
              className={`h-12 w-12 items-center justify-center rounded-full border border-floating-line bg-floating ${sending ? 'opacity-40' : 'active:opacity-70'}`}
            >
              <Ionicons name="camera-outline" size={22} color="#FFFFFF" />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Escribe un mensaje"
              placeholderTextColor="rgba(255,255,255,0.4)"
              multiline
              maxLength={500}
              className="max-h-28 flex-1 rounded-3xl border border-floating-line bg-floating px-4 py-3 text-[15px] text-white"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              disabled={!text.trim() || sending}
              onPress={() => void submit(text)}
              className={`h-12 w-12 items-center justify-center rounded-full bg-white ${!text.trim() || sending ? 'opacity-40' : 'active:opacity-70'}`}
            >
              <Ionicons name="send" size={20} color="#000000" />
            </Pressable>
          </View>
        </View>
      ) : info ? (
        <View
          style={{ paddingBottom: insets.bottom + 12 }}
          className="items-center gap-3 border-t border-floating-line px-6 pt-4"
        >
          <View className="flex-row items-center gap-2">
            <Ionicons name="archive-outline" size={16} color="rgba(255,255,255,0.6)" />
            <Text className="text-sm text-white/60">Chat archivado: el viaje ya terminó.</Text>
          </View>
          {info.can_reopen ? (
            <Pressable
              accessibilityRole="button"
              onPress={askReopen}
              className="w-full items-center rounded-2xl border border-floating-line bg-floating py-3.5 active:opacity-70"
            >
              <Text className="font-semibold text-white">Reanudar por un problema</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
