import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * 画像URIからAPI送信用のJPEG base64文字列を取得。
 * 入力フォーマットに関わらず必ずJPEG化する（古いHEICファイルが.jpg拡張子で
 * 保存されているケースに対応）。長辺1280pxにリサイズ + 圧縮率0.75。
 */
export async function ensureJpegBase64(uri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1280 } }],
    { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );
  if (result.base64) return result.base64;
  return await FileSystem.readAsStringAsync(result.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

/**
 * EXIFのDateTimeOriginal文字列(YYYY:MM:DD HH:MM:SS)をUnix msに変換。
 * 取得失敗時はnull。
 */
export function parseExifDateTimeOriginal(exif?: Record<string, any> | null): number | null {
  if (!exif) return null;
  const raw = (exif.DateTimeOriginal ?? exif.DateTime ?? exif.CreateDate) as
    | string
    | undefined;
  if (!raw) return null;
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const t = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}`).getTime();
  return Number.isFinite(t) ? t : null;
}
