import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

const PHOTOS_DIR = `${FileSystem.documentDirectory}photos/`;

export async function ensurePhotosDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(PHOTOS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PHOTOS_DIR, { intermediates: true });
  }
}

/**
 * 写真をアプリ内ストレージに保存。
 * HEIC等の非JPEG形式も含め、必ずJPEGに変換して保存する
 * (Claude APIに送信できる形式に統一するため)。
 */
export async function persistPhoto(sourceUri: string): Promise<string> {
  await ensurePhotosDir();
  const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  const destUri = `${PHOTOS_DIR}${filename}`;

  // 長辺1600pxにリサイズ + JPEG変換 (HEIC→JPEG含む)
  const result = await ImageManipulator.manipulateAsync(
    sourceUri,
    [{ resize: { width: 1600 } }],
    { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
  );

  await FileSystem.copyAsync({ from: result.uri, to: destUri });
  return destUri;
}

export async function deletePhotoFile(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // ignore
  }
}

export async function readPhotoBase64(uri: string): Promise<string> {
  return await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}
