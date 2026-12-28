import { useState } from 'react';
import { Text, View } from 'react-native';

import { useInterval } from '@/lib/use-interval';

/** Tiempo que el conductor espera al pasajero después de tocar "Llegué". */
const WAIT_S = 5 * 60;

const tabular = { fontVariant: ['tabular-nums' as const] };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Cuenta regresiva de 5 minutos desde que el conductor llegó. Al terminar, el conductor
 * ve el tiempo extra que lleva esperando (+) y el pasajero, el mismo tiempo en negativo (−).
 */
export function WaitTimer({
  since,
  role,
  inline = false,
}: {
  since: string | null;
  role: 'driver' | 'passenger';
  /** Solo el reloj, sin recuadro ni texto (junto a un título). */
  inline?: boolean;
}) {
  const start = since ? Date.parse(since) : null;
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), 1_000, start !== null);
  if (start === null) return null;

  const elapsed = Math.max(0, Math.floor((now - start) / 1000));
  const left = WAIT_S - elapsed;
  const over = left <= 0;

  const label = over
    ? role === 'driver'
      ? 'Tiempo extra de espera'
      : 'Tu conductor te está esperando'
    : role === 'driver'
      ? 'Espera al pasajero'
      : 'Tu conductor te espera';
  const value = over ? `${role === 'driver' ? '+' : '−'}${clock(-left)}` : clock(left);

  if (inline)
    return (
      <Text
        accessibilityRole="timer"
        accessibilityLabel={`${label}: ${value}`}
        className={`text-[19px] font-semibold ${over ? 'text-danger' : 'text-white'}`}
        style={tabular}
      >
        {value}
      </Text>
    );

  return (
    <View
      className="flex-row items-center justify-between rounded-card border border-line bg-surface px-4 py-3"
      accessibilityRole="timer"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text className="flex-1 text-[15px] text-secondary">{label}</Text>
      <Text
        className={`text-[28px] font-semibold ${over ? 'text-danger' : 'text-white'}`}
        style={tabular}
      >
        {value}
      </Text>
    </View>
  );
}
