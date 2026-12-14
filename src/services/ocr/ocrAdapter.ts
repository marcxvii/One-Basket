import type {
  OcrParseOptions,
  OcrProgress,
  OcrProvider,
  ParsedHolding,
} from '../../types/ocr';
import { parseHoldingsFromText } from './holdingParser';
import {
  isNativeAndroidOcrAvailable,
  recognizeTextWithNativeMlKit,
} from './nativeOcrBridge';

type TesseractWorker = Awaited<
  ReturnType<(typeof import('tesseract.js'))['createWorker']>
>;

/**
 * Preprocess screenshot on an offscreen canvas (upscale small screenshots + grayscale + contrast)
 * to improve Chinese/number recognition on mobile finance apps.
 */
async function preprocessImageForOcr(file: File | Blob): Promise<Blob> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 2200;
    const minWidth = 1000;
    let scale = 1;
    if (bitmap.width < minWidth) {
      scale = Math.min(2, minWidth / bitmap.width);
    } else if (Math.max(bitmap.width, bitmap.height) > maxDim) {
      scale = maxDim / Math.max(bitmap.width, bitmap.height);
    }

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

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    // Light grayscale + contrast enhancement
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const contrast = 1.25;
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const enhanced = Math.min(255, Math.max(0, (gray - 128) * contrast + 128));
      data[i] = enhanced;
      data[i + 1] = enhanced;
      data[i + 2] = enhanced;
    }
    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

function mapStatusText(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('loading tesseract')) return '正在启动本地 WASM 识图引擎…';
  if (s.includes('initializing')) return '正在初始化离线识别器…';
  if (s.includes('loading language')) return '正在加载中英文语言包（首次需缓存）…';
  if (s.includes('recognizing')) return '正在本地识别截图中的持仓文字…';
  return '正在处理截图…';
}

/**
 * Local offline WASM OCR provider powered by Tesseract.js.
 * Zero screenshot upload — all recognition runs locally in WebAssembly.
 */
class TesseractLocalOcrProvider implements OcrProvider {
  readonly id = 'tesseract-wasm-local';
  readonly label = '本地离线识图（WASM）';
  readonly isAvailable = true;

  private workerPromise: Promise<TesseractWorker> | null = null;
  private activeProgressCb: ((p: OcrProgress) => void) | null = null;

  private async getWorker(): Promise<TesseractWorker> {
    if (!this.workerPromise) {
      this.workerPromise = (async () => {
        const { createWorker } = await import('tesseract.js');
        return createWorker('chi_sim+eng', 1, {
          logger: (m) => {
            if (this.activeProgressCb && typeof m.progress === 'number') {
              this.activeProgressCb({
                status: mapStatusText(m.status ?? ''),
                progress: Math.max(0, Math.min(1, m.progress)),
              });
            }
          },
        });
      })().catch((err) => {
        this.workerPromise = null;
        throw err;
      });
    }
    return this.workerPromise;
  }

  async recognizeText(
    file: File | Blob,
    onProgress?: (progress: OcrProgress) => void
  ): Promise<string> {
    this.activeProgressCb = onProgress ?? null;
    try {
      onProgress?.({ status: '正在优化截图清晰度…', progress: 0.08 });
      const processed = await preprocessImageForOcr(file);
      const worker = await this.getWorker();
      const { data } = await worker.recognize(processed);
      onProgress?.({ status: '识别完成，正在匹配标的与金额…', progress: 1 });
      return data.text ?? '';
    } finally {
      this.activeProgressCb = null;
    }
  }

  async parseScreenshot(
    file: File | Blob,
    options?: OcrParseOptions
  ): Promise<ParsedHolding[]> {
    const rawText = await this.recognizeText(file, options?.onProgress);
    return parseHoldingsFromText(rawText, options?.feed);
  }
}

/**
 * Hybrid local offline OCR provider:
 * - On native Android APK: uses bundled Google ML Kit Chinese+Latin Text Recognition
 *   (sub-second, zero language pack download, 100% offline, zero GMS required).
 * - On Web / PWA / Desktop (or if native bridge unexpectedly fails): falls back to
 *   local Tesseract.js WASM recognition.
 */
class HybridLocalOcrProvider implements OcrProvider {
  private readonly tesseract = new TesseractLocalOcrProvider();

  get id(): string {
    return isNativeAndroidOcrAvailable()
      ? 'mlkit-android-native'
      : this.tesseract.id;
  }

  get label(): string {
    return isNativeAndroidOcrAvailable()
      ? 'Android 原生离线识图（ML Kit）'
      : this.tesseract.label;
  }

  readonly isAvailable = true;

  async recognizeText(
    file: File | Blob,
    onProgress?: (progress: OcrProgress) => void
  ): Promise<string> {
    if (isNativeAndroidOcrAvailable()) {
      try {
        onProgress?.({ status: '正在调用 Android ML Kit 原生离线识图…', progress: 0.25 });
        const text = await recognizeTextWithNativeMlKit(file);
        onProgress?.({ status: '原生识别完成，正在匹配标的与金额…', progress: 1 });
        return text;
      } catch (err) {
        console.warn('[one-basket] Native ML Kit OCR failed, falling back to WASM:', err);
        onProgress?.({ status: '原生引擎暂不可用，自动切换本地 WASM 识图…', progress: 0.1 });
      }
    }
    return this.tesseract.recognizeText(file, onProgress);
  }

  async parseScreenshot(
    file: File | Blob,
    options?: OcrParseOptions
  ): Promise<ParsedHolding[]> {
    const rawText = await this.recognizeText(file, options?.onProgress);
    return parseHoldingsFromText(rawText, options?.feed);
  }
}

export const ocrProvider = new HybridLocalOcrProvider();
