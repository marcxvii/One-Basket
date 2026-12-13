import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export async function initNativePlatform(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: '#6172F3' });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // 忽略非支持设备的状态栏配置异常
  }

  try {
    await SplashScreen.hide();
  } catch {
    // 忽略启动页已自动隐藏的情况
  }
}
