import type { HoldingKind } from './portfolio';

/**
 * Reserved standard output schema for future local offline OCR
 * (WASM Tesseract/PaddleOCR or Capacitor/Tauri native OCR).
 */
export interface ParsedHolding {
  rawText: string;
  detectedPlatform?: string;
  name: string;
  code?: string;
  suggestedKind?: HoldingKind;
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
  parseScreenshot(file: File | Blob): Promise<ParsedHolding[]>;
}
