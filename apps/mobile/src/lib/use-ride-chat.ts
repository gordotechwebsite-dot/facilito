import type { ImagePickerAsset } from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import type { Database } from '@facilito/shared';

import { uploadImage } from './storage';
import { supabase } from './supabase';

export type ChatMessage = Database['public']['Tables']['ride_messages']['Row'];
export type ChatInfo = Database['public']['Functions']['get_ride_chat']['Returns'][number];
export type ChatIssue = Database['public']['Enums']['ride_chat_issue'];

export const CHAT_ISSUES: { value: ChatIssue; label: string }[] = [
  { value: 'forgotten_item', label: 'Objeto olvidado' },
  { value: 'payment', label: 'Cobro' },
  { value: 'behavior', label: 'Conducta' },
  { value: 'other', label: 'Otro' },
];

export const QUICK_PHRASES = ['Ya voy', 'Estoy afuera', '¿Dónde estás?', 'Llego en 2 minutos'];

function subscribe(rideId: string, onInsert: (message: ChatMessage) => void) {
  const channel = supabase
    .channel(`ride-chat-${rideId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'ride_messages', filter: `ride_id=eq.${rideId}` },
      (payload) => onInsert(payload.new as ChatMessage),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

async function fetchChat(rideId: string) {
  const [m, i] = await Promise.all([
    supabase
      .from('ride_messages')
      .select('*')
      .eq('ride_id', rideId)
      .order('created_at', { ascending: true })
      .limit(500),
    supabase.rpc('get_ride_chat', { p_ride_id: rideId }),
  ]);
  void supabase.rpc('mark_ride_chat_read', { p_ride_id: rideId });
  return { messages: m.data ?? [], info: i.data?.[0] ?? null };
}

/** Mensajes y estado del chat de un viaje, en tiempo real. */
export function useRideChat(rideId: string | undefined) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [info, setInfo] = useState<ChatInfo | null>(null);

  const load = useCallback(async () => {
    if (!rideId) return;
    const next = await fetchChat(rideId);
    setMessages(next.messages);
    setInfo(next.info);
  }, [rideId]);

  useEffect(() => {
    if (!rideId) return;
    let alive = true;
    void fetchChat(rideId).then((next) => {
      if (!alive) return;
      setMessages(next.messages);
      setInfo(next.info);
    });
    return () => {
      alive = false;
    };
  }, [rideId]);

  useEffect(() => {
    if (!rideId) return;
    return subscribe(rideId, (message) => {
      setMessages((prev) =>
        prev?.some((m) => m.id === message.id) ? prev : [...(prev ?? []), message],
      );
      if (message.is_system) void load();
      void supabase.rpc('mark_ride_chat_read', { p_ride_id: rideId });
    });
  }, [rideId, load]);

  const send = useCallback(
    async (body: string) => {
      if (!rideId) return;
      const { data, error } = await supabase.rpc('send_ride_message', {
        p_ride_id: rideId,
        p_body: body,
      });
      if (error) throw error;
      setMessages((prev) => (prev?.some((m) => m.id === data.id) ? prev : [...(prev ?? []), data]));
    },
    [rideId],
  );

  const sendPhoto = useCallback(
    async (asset: ImagePickerAsset, userId: string) => {
      if (!rideId) return;
      const path = await uploadImage('ride-chat', rideId, userId, asset);
      const { data, error } = await supabase.rpc('send_ride_photo', {
        p_ride_id: rideId,
        p_path: path,
      });
      if (error) throw error;
      setMessages((prev) => (prev?.some((m) => m.id === data.id) ? prev : [...(prev ?? []), data]));
    },
    [rideId],
  );

  const report = useCallback(async () => {
    if (!rideId) return;
    const { error } = await supabase.rpc('report_ride_chat', { p_ride_id: rideId });
    if (error) throw error;
    await load();
  }, [rideId, load]);

  const reopen = useCallback(
    async (reason: ChatIssue) => {
      if (!rideId) return;
      const { error } = await supabase.rpc('reopen_ride_chat', {
        p_ride_id: rideId,
        p_reason: reason,
      });
      if (error) throw error;
      await load();
    },
    [rideId, load],
  );

  return { messages, info, send, sendPhoto, report, reopen, reload: load };
}

/** Mensajes sin leer del chat de un viaje, para el globo del botón. */
export function useUnreadChat(rideId: string | undefined, userId: string | undefined) {
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (!rideId || !userId) return;
    const { data: read } = await supabase
      .from('ride_chat_reads')
      .select('last_read_at')
      .eq('ride_id', rideId)
      .eq('user_id', userId)
      .maybeSingle();
    let query = supabase
      .from('ride_messages')
      .select('id', { count: 'exact', head: true })
      .eq('ride_id', rideId)
      .neq('sender_id', userId);
    if (read) query = query.gt('created_at', read.last_read_at);
    const { count } = await query;
    setUnread(count ?? 0);
  }, [rideId, userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (!rideId || !userId) return;
    return subscribe(rideId, (message) => {
      if (message.sender_id !== userId) setUnread((n) => n + 1);
    });
  }, [rideId, userId]);

  return unread;
}
