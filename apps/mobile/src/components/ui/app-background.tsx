import type { ReactNode } from 'react';
import { ImageBackground, type StyleProp, type ViewStyle } from 'react-native';

import pattern from '@/assets/images/background.jpg';

/** Fondo negro con el patrón de íconos de Facilito. */
export function AppBackground({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ImageBackground
      source={pattern}
      resizeMode="cover"
      style={[{ flex: 1, backgroundColor: '#000000' }, style]}
    >
      {children}
    </ImageBackground>
  );
}

/** `screenLayout` para los Stack: pinta el fondo dentro de cada pantalla nativa. */
export function BackgroundLayout({ children }: { children: ReactNode }) {
  return <AppBackground>{children}</AppBackground>;
}
