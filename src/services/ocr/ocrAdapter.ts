import type { OcrProvider, ParsedHolding } from '../../types/ocr';

/**
 * Placeholder OCR adapter.
 * Future local WASM OCR (Tesseract/PaddleOCR) or Capacitor/Tauri native OCR
 * only needs to implement OcrProvider and swap this instance.
 */
class StubOcrProvider implements OcrProvider {
  readonly id = 'stub-local-ocr';
  readonly label = '本地离线识图（开发中）';
  readonly isAvailable = false;

  async parseScreenshot(_file: File | Blob): Promise<ParsedHolding[]> {
    throw new Error('本地离线识图功能正在开发中，接口已预留（ParsedHolding[]）。');
  }
}

export const ocrProvider: OcrProvider = new StubOcrProvider();
