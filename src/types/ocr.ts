import type { BenchmarkId, PriceFeed } from './market';
import type { HoldingKind } from './portfolio';

export interface OcrProgress {
  status: string;
  progress: number; // 0 ~ 1
}

export interface OcrParseOptions {
  feed?: PriceFeed;
  onProgress?: (progress: OcrProgress) => void;
}

/**
 * Standard output schema for local offline OCR
 * (WASM Tesseract/PaddleOCR or Capacitor/Tauri native OCR).
 */
export interface ParsedHolding {
  rawText: string;
  detectedPlatform?: string;
  name: string;
  code?: string;
  suggestedKind?: HoldingKind;
  suggestedBenchmarkId?: BenchmarkId;
  matchedAssetId?: string;
  shares?: number;
  marketValue?: number;
  unitPrice?: number;
  confidence: number;
}

export interface OcrProvider {
  readonly id: string;
  readonly label: string;
  readonly isAvailable: boolean;
  parseScreenshot(
    file: File | Blob,
    options?: OcrParseOptions
  ): Promise<ParsedHolding[]>;
}
