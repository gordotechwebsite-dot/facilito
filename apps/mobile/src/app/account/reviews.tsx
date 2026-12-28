import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';

import { AccountScreen } from '@/components/account-screen';
import { Card, Divider } from '@/components/ui/card';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Role = 'driver' | 'passenger';

interface Summary {
  full_name: string;
  rating_avg: number;
  rating_count: number;
}

interface DriverInfo {
  full_name: string;
  avatar_url: string | null;
  motorcycle_brand: string | null;
  motorcycle_model: string | null;
  motorcycle_color: string | null;
  motorcycle_plate: string | null;
}

interface Review {
  rating: number;
  comment: string;
  author_name: string;
  rated_at: string;
}

function formatDay(date: Date) {
  return date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Stars({ value, size }: { value: number; size: number }) {
  return (
    <View className="flex-row gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons
          key={n}
          name={value >= n ? 'star' : value >= n - 0.5 ? 'star-half' : 'star-outline'}
          size={size}
          color={value >= n - 0.5 ? '#D4B886' : '#3A3A3A'}
        />
      ))}
    </View>
  );
}

/** Calificación y comentarios públicos de un usuario como conductor o pasajero. */
export default function ReviewsScreen() {
  const params = useLocalSearchParams<{ user?: string; role?: string; ride?: string }>();
  const { session, profile } = useSession();
  const own = !params.user || params.user === session?.user.id;
  const userId = params.user || session?.user.id;
  const role: Role =
    params.role === 'driver' || params.role === 'passenger'
      ? params.role
      : profile?.active_mode === 'driver'
        ? 'driver'
        : 'passenger';
  const [summary, setSummary] = useState<Summary | null>(null);
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [driver, setDriver] = useState<DriverInfo | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const { width } = useWindowDimensions();
  const photoSize = Math.min(width - 48, 360);

  // Desde un viaje: el pasajero ve la foto y la moto de su conductor; el conductor, la foto del pasajero.
  useEffect(() => {
    if (!params.ride) return;
    if (role === 'passenger') {
      void supabase.rpc('get_ride_passenger', { p_ride_id: params.ride }).then(({ data }) => {
        const p = data?.[0];
        if (p)
          setDriver({
            full_name: p.full_name,
            avatar_url: p.avatar_url,
            motorcycle_brand: null,
            motorcycle_model: null,
            motorcycle_color: null,
            motorcycle_plate: null,
          });
      });
      return;
    }
    void supabase.rpc('get_ride_driver', { p_ride_id: params.ride }).then(({ data }) => {
      if (data?.[0]) setDriver(data[0] as DriverInfo);
    });
  }, [params.ride, role]);

  useEffect(() => {
    if (!userId) return;
    void Promise.all([
      supabase.rpc('get_user_rating', { p_user_id: userId, p_role: role }),
      supabase.rpc('get_user_reviews', { p_user_id: userId, p_role: role }),
    ]).then(([s, r]) => {
      setSummary(s.data?.[0] ?? null);
      setReviews(r.data ?? []);
    });
  }, [userId, role]);

  const title = own
    ? 'Mis calificaciones'
    : params.ride
      ? role === 'passenger'
        ? 'Tu pasajero'
        : 'Tu conductor'
      : `Calificaciones${summary?.full_name ? ` de ${summary.full_name}` : ''}`;
  const count = summary?.rating_count ?? 0;
  const avg = Number(summary?.rating_avg ?? 0);

  return (
    <AccountScreen title={title}>
      {reviews === null ? (
        <ActivityIndicator color="#8E8E93" className="mt-8" />
      ) : (
        <>
          {driver ? (
            <View className="items-center gap-2 pb-2">
              <Pressable
                disabled={!driver.avatar_url || photoFailed}
                onPress={() => setPhotoOpen(true)}
                accessibilityRole="imagebutton"
                accessibilityLabel="Ver foto"
                className="h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-line bg-surface active:opacity-80"
              >
                {driver.avatar_url && !photoFailed ? (
                  <Image
                    onError={() => setPhotoFailed(true)}
                    source={{ uri: driver.avatar_url }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="person" size={56} color="#525252" />
                )}
              </Pressable>
              <Modal
                visible={photoOpen && Boolean(driver.avatar_url) && !photoFailed}
                transparent
                animationType="fade"
                onRequestClose={() => setPhotoOpen(false)}
              >
                <Pressable
                  accessibilityLabel="Cerrar foto"
                  onPress={() => setPhotoOpen(false)}
                  className="flex-1 items-center justify-center bg-black/80"
                >
                  <View
                    className="overflow-hidden rounded-3xl border border-line bg-surface"
                    style={{ width: photoSize, height: photoSize }}
                  >
                    {driver.avatar_url ? (
                      <Image
                        source={{ uri: driver.avatar_url }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cerrar foto"
                      onPress={() => setPhotoOpen(false)}
                      hitSlop={12}
                      className="absolute right-3 top-3 h-9 w-9 items-center justify-center rounded-full bg-black/70"
                    >
                      <Ionicons name="close" size={20} color="#FFFFFF" />
                    </Pressable>
                  </View>
                  <Text className="mt-3 text-[15px] font-semibold text-white">
                    {driver.full_name}
                  </Text>
                </Pressable>
              </Modal>
              <Text className="text-[22px] font-semibold text-white">{driver.full_name}</Text>
              {driver.motorcycle_brand || driver.motorcycle_model ? (
                <Text className="text-[14px] text-secondary">
                  {[driver.motorcycle_brand, driver.motorcycle_model, driver.motorcycle_color]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
              {driver.motorcycle_plate ? (
                <View className="items-center">
                  <Text className="mb-1 text-[11px] font-semibold tracking-widest text-secondary">
                    PLACA
                  </Text>
                  <View className="rounded-lg border border-pill-line px-2.5 py-1">
                    <Text className="text-[15px] font-bold tracking-widest text-white">
                      {driver.motorcycle_plate}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
          <Card className="items-center gap-2 p-6">
            <Text className="text-[13px] text-secondary">
              {role === 'driver' ? 'Como conductor' : 'Como pasajero'}
            </Text>
            {count ? (
              <>
                <Text
                  className="text-[44px] font-bold text-white"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {avg.toFixed(1)}
                </Text>
                <Stars value={avg} size={20} />
                <Text className="text-[13px] text-secondary">
                  {count} {count === 1 ? 'calificación' : 'calificaciones'}
                </Text>
              </>
            ) : (
              <>
                <Text className="text-[28px] font-bold text-white">Nuevo</Text>
                <Text className="text-center text-[13px] text-secondary">
                  {own ? 'Aún no tienes' : 'Aún no tiene'} calificaciones.
                </Text>
              </>
            )}
          </Card>

          <Text className="mt-2 text-[13px] font-semibold uppercase tracking-wider text-secondary">
            Comentarios
          </Text>
          {reviews.length === 0 ? (
            <Card className="p-6">
              <Text className="text-center text-[14px] text-secondary">
                Todavía no hay comentarios.
              </Text>
            </Card>
          ) : (
            <Card>
              {reviews.map((review, i) => (
                <View key={`${review.rated_at}-${i}`}>
                  {i > 0 ? <Divider /> : null}
                  <View className="gap-1.5 px-4 py-3.5">
                    <View className="flex-row items-center justify-between">
                      <Stars value={review.rating} size={13} />
                      <Text className="text-[12px] text-secondary">
                        {review.author_name} · {formatDay(new Date(review.rated_at))}
                      </Text>
                    </View>
                    <Text className="text-[15px] text-white">{review.comment}</Text>
                  </View>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </AccountScreen>
  );
}
