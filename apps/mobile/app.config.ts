import type { ConfigContext, ExpoConfig } from 'expo/config';

// La clave de Google Maps se lee del entorno (.env.local o secreto de EAS), nunca se escribe en app.json.
const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  plugins: [
    ...(config.plugins ?? []),
    ...(googleMapsApiKey
      ? [['react-native-maps', { iosGoogleMapsApiKey: googleMapsApiKey }] as [string, object]]
      : []),
  ],
});
