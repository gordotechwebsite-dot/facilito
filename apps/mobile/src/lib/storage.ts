import type { ImagePickerAsset } from 'expo-image-picker';

import { supabase } from './supabase';

/** Sube una imagen a `<bucket>/<userId>/<name>-<timestamp>.<ext>` y devuelve la ruta. */
export async function uploadImage(
  bucket: string,
  userId: string,
  name: string,
  asset: ImagePickerAsset,
) {
  const ext = (asset.mimeType?.split('/')[1] ?? 'jpg').replace('jpeg', 'jpg');
  const path = `${userId}/${name}-${Date.now()}.${ext}`;
  const body = await (await fetch(asset.uri)).arrayBuffer();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, body, { contentType: asset.mimeType ?? 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}
