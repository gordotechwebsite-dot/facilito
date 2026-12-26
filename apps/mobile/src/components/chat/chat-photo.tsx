import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';

/** Foto privada del chat del viaje; al tocarla se abre en pantalla completa. */
export function ChatPhoto({ path }: { path: string }) {
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void supabase.storage
      .from('ride-chat')
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => {
        if (alive && data) setUrl(data.signedUrl);
      });
    return () => {
      alive = false;
    };
  }, [path]);

  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel="Ver foto"
        disabled={!url}
        onPress={() => setOpen(true)}
        className="h-56 w-56 items-center justify-center overflow-hidden rounded-2xl border border-floating-line bg-floating"
      >
        {url ? (
          <Image
            source={{ uri: url }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
          />
        ) : (
          <ActivityIndicator color="#FFFFFF" />
        )}
      </Pressable>
      <Modal visible={open} animationType="fade" transparent onRequestClose={() => setOpen(false)}>
        <View className="flex-1 bg-black">
          {url ? <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar foto"
            onPress={() => setOpen(false)}
            hitSlop={12}
            className="absolute right-4 h-11 w-11 items-center justify-center rounded-full bg-floating/90"
            style={{ top: insets.top + 8 }}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}
