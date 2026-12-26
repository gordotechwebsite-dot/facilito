import { Text } from 'react-native';

import { AccountScreen } from '@/components/account-screen';
import { NavAppOptions } from '@/components/ride/nav-app-picker';
import { useSession } from '@/lib/session';

export default function NavigationAppScreen() {
  const { driver } = useSession();
  return (
    <AccountScreen title="App de navegación">
      {driver ? (
        <>
          <Text className="px-1 text-[14px] text-secondary">
            Con esta app te llevamos a la recogida y al destino de cada viaje.
          </Text>
          <NavAppOptions value={driver.nav_app} />
        </>
      ) : (
        <Text className="px-1 text-[14px] text-secondary">
          Disponible cuando te registres como conductor.
        </Text>
      )}
    </AccountScreen>
  );
}
