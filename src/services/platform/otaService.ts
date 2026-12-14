import { Capacitor, registerPlugin } from '@capacitor/core';

export interface OtaManifest {
  version: string;
  appVersion: string;
  minNativeVersion: string;
  url: string;
  sha256?: string;
  sizeBytes?: number;
  builtAt?: string;
}

export interface OtaCurrentInfo {
  nativeVersion: string;
  bundleVersion: string;
  usingOta: boolean;
}

interface OtaUpdaterPlugin {
  getCurrentInfo(): Promise<OtaCurrentInfo>;
  notifyAppReady(): Promise<{ ok: boolean }>;
  downloadAndApply(options: {
    url: string;
    version: string;
    sha256?: string;
  }): Promise<{ appliedVersion: string }>;
  resetToBuiltIn(): Promise<void>;
}

const OtaUpdater = registerPlugin<OtaUpdaterPlugin>('OtaUpdater');

const DEFAULT_OTA_MANIFEST_URL = 'https://one-basket.pages.dev/ota/manifest.json';

export const BUILTIN_BUNDLE_VERSION = `${__APP_VERSION__}-${__APP_COMMIT__}`;

export function isAndroidOtaSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

/**
 * Call once when the React app mounts to disarm the 8-second anti-white-screen rollback watchdog.
 */
export async function notifyOtaAppReady(): Promise<void> {
  if (!isAndroidOtaSupported()) return;
  try {
    await OtaUpdater.notifyAppReady();
  } catch {
    // Ignore on older APK binaries without OtaUpdaterPlugin
  }
}

export type OtaCheckResult =
  | { status: 'unsupported' }
  | { status: 'up_to_date'; currentVersion: string }
  | { status: 'available'; manifest: OtaManifest; currentVersion: string }
  | { status: 'need_apk'; manifest: OtaManifest; nativeVersion: string }
  | { status: 'error'; message: string };

export async function checkForOtaUpdate(): Promise<OtaCheckResult> {
  if (!isAndroidOtaSupported()) {
    return { status: 'unsupported' };
  }

  try {
    const current = await OtaUpdater.getCurrentInfo();
    const effectiveVersion = current.bundleVersion || BUILTIN_BUNDLE_VERSION;

    const manifestUrl =
      import.meta.env.VITE_OTA_MANIFEST_URL?.trim() || DEFAULT_OTA_MANIFEST_URL;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    let manifest: OtaManifest;
    try {
      const sep = manifestUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${manifestUrl}${sep}t=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { status: 'error', message: `检查更新失败 (HTTP ${res.status})` };
      }
      manifest = (await res.json()) as OtaManifest;
    } finally {
      window.clearTimeout(timer);
    }

    if (!manifest?.version || !manifest?.url) {
      return { status: 'error', message: '更新清单格式无效' };
    }

    if (
      manifest.minNativeVersion &&
      compareSemver(current.nativeVersion, manifest.minNativeVersion) < 0
    ) {
      return {
        status: 'need_apk',
        manifest,
        nativeVersion: current.nativeVersion,
      };
    }

    if (manifest.version === effectiveVersion) {
      return { status: 'up_to_date', currentVersion: effectiveVersion };
    }

    return {
      status: 'available',
      manifest,
      currentVersion: effectiveVersion,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : '检查更新失败',
    };
  }
}

export async function applyOtaUpdate(manifest: OtaManifest): Promise<void> {
  if (!isAndroidOtaSupported()) return;
  await OtaUpdater.downloadAndApply({
    url: manifest.url,
    version: manifest.version,
    sha256: manifest.sha256,
  });
}
