import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image, Platform, Pressable, Text, View } from 'react-native';

export async function pickImage(
  source: 'camera' | 'library',
  facing: 'front' | 'back' = 'front',
): Promise<ImagePicker.ImagePickerAsset | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
  if (source === 'camera' && Platform.OS !== 'web') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return null;
    const result = await ImagePicker.launchCameraAsync({
      ...options,
      cameraType: facing === 'front' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    });
    return result.canceled ? null : (result.assets[0] ?? null);
  }
  const result = await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : (result.assets[0] ?? null);
}

/** Fila para subir un documento o foto. */
export function UploadTile({
  title,
  subtitle,
  uri,
  done,
  onPress,
}: {
  title: string;
  subtitle: string;
  uri?: string;
  done?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-60"
    >
      {uri ? (
        <Image source={{ uri }} className="h-11 w-11 rounded-lg" />
      ) : (
        <View className="h-11 w-11 items-center justify-center rounded-lg border border-line bg-black">
          <Ionicons name="cloud-upload-outline" size={20} color="#8E8E93" />
        </View>
      )}
      <View className="flex-1">
        <Text className="text-[16px] font-medium text-white">{title}</Text>
        <Text className="text-[13px] text-secondary">{subtitle}</Text>
      </View>
      <Ionicons
        name={uri || done ? 'checkmark-circle' : 'chevron-forward'}
        size={20}
        color={uri || done ? '#D4B886' : '#8E8E93'}
      />
    </Pressable>
  );
}
