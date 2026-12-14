import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeOcrRecognizeResult {
  text: string;
  engine?: string;
}

interface NativeOcrPlugin {
  recognizeText(options: { base64: string }): Promise<NativeOcrRecognizeResult>;
}

const NativeOcr = registerPlugin<NativeOcrPlugin>('NativeOcr');

export function isNativeAndroidOcrAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('无法读取图片数据'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Downscale overly large screenshots before sending across the Capacitor bridge
 * to keep Android memory usage low while keeping Chinese text crisp for ML Kit.
 */
async function prepareImageForNativeOcr(file: File | Blob): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 2400;
    if (Math.max(bitmap.width, bitmap.height) <= maxDim) {
      bitmap.close();
      return file;
    }
    const scale = maxDim / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const resized = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92)
    );
    return resized ?? file;
  } catch {
    return file;
  }
}

export async function recognizeTextWithNativeMlKit(
  file: File | Blob
): Promise<string> {
  const prepared = await prepareImageForNativeOcr(file);
  const base64 = await blobToBase64(prepared);
  const result = await NativeOcr.recognizeText({ base64 });
  return result.text ?? '';
}
