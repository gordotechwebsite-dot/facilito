import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { driverHome, isRideDismissed } from '@/lib/driver-requests';
import { useLastNotificationResponse } from '@/lib/notification-response';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useInterval } from '@/lib/use-interval';

function openDriverHome() {
  router.dismissTo('/(driver)');
}

/** Con el conductor en línea, una solicitud nueva lo lleva al inicio desde cualquier pantalla. */
export function DriverRequestAlerts() {
  const { session, profile, driver } = useSession();
  const userId = session?.user.id;
  const active =
    Boolean(userId) &&
    profile?.active_mode === 'driver' &&
    driver?.status === 'active' &&
    Boolean(driver?.is_online);
  const response = useLastNotificationResponse();
  const handledResponse = useRef<string | null>(null);

  const check = useCallback(async () => {
    if (!userId || driverHome.focused) return;
    const { data: busy } = await supabase
      .from('rides')
      .select('id')
      .eq('driver_id', userId)
      .in('status', ['accepted', 'arriving', 'in_progress'])
      .limit(1);
    if (busy?.length) return;
    const { data } = await supabase
      .from('rides')
      .select('id')
      .eq('status', 'searching')
      .neq('passenger_id', userId)
      .limit(10);
    if ((data ?? []).some((r) => !isRideDismissed(r.id)) && !driverHome.focused) openDriverHome();
  }, [userId]);

  useInterval(() => void check(), 6_000, active);

  // Al tocar la notificación de una solicitud, se abre el inicio del conductor con la tarjeta.
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const { identifier, content } = response.notification.request;
    const data = content.data as { kind?: unknown } | undefined;
    if (data?.kind !== 'ride_request' || handledResponse.current === identifier || !userId) return;
    handledResponse.current = identifier;
    if (!driverHome.focused) openDriverHome();
  }, [response, userId]);

  return null;
}
