import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { BackupPayload } from '../../types/portfolio';

export interface BackupExportResult {
  fileName: string;
  method: 'native-share' | 'native-documents' | 'web-download';
  message: string;
}

export async function exportBackupFile(
  payload: BackupPayload
): Promise<BackupExportResult> {
  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `one-basket-backup-${dateTag}.json`;
  const jsonText = JSON.stringify(payload, null, 2);

  if (Capacitor.isNativePlatform()) {
    try {
      const written = await Filesystem.writeFile({
        path: fileName,
        data: jsonText,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });

      await Share.share({
        title: '一篮子数据备份',
        text: `一篮子 One Basket 本地持仓备份（${fileName}）`,
        url: written.uri,
        dialogTitle: '保存或分享 JSON 备份',
      });

      return {
        fileName,
        method: 'native-share',
        message: `已唤起系统分享/保存（${fileName}）`,
      };
    } catch {
      // 如果系统分享取消或不可用，回退写入设备文档目录
      await Filesystem.writeFile({
        path: fileName,
        data: jsonText,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      return {
        fileName,
        method: 'native-documents',
        message: `备份已保存至文档目录：${fileName}`,
      };
    }
  }

  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  return {
    fileName,
    method: 'web-download',
    message: 'JSON 备份文件已导出',
  };
}
