import { common, wantConstant } from '@kit.AbilityKit';
import { UIContext, window } from '@kit.ArkUI';
import { fileUri } from '@kit.CoreFileKit';
import { filePreview } from '@kit.PreviewKit';
import { uniformTypeDescriptor as utd } from '@kit.ArkData';
import { systemShare } from '@kit.ShareKit';
import { formatAttachmentSize } from '../common/FormatSize';
import { DownloadResult } from '../api/ResourceDownload';

// 新下载和命中缓存走同一入口。离开页面或切到后台后不再拉起窗口。
export async function presentResource(ui: UIContext, file: DownloadResult, name: string,
  visible: () => boolean, share: boolean = false): Promise<void> {
  if (!visible()) return;
  try {
    const context = ui.getHostContext() as common.UIAbilityContext;
    const mainWindow = await window.getLastWindow(context);
    if (!visible() || !mainWindow.isWindowShowing()) return;
    if (share) {
      await shareResource(context, file.path, name, file.bytes);
      return;
    }
    const uri: string = fileUri.getUriFromPath(file.path);
    try {
      if (await filePreview.canPreview(context, uri)) {
        if (!visible() || !mainWindow.isWindowShowing()) return;
        await filePreview.openPreview(context, { uri: uri, title: name, mimeType: '' });
        return;
      }
    } catch (_) {
      // 设备不支持预览或预览服务不可用时，交给能打开该后缀的应用。
    }
    if (!visible() || !mainWindow.isWindowShowing()) return;
    await context.startAbility({ action: 'ohos.want.action.viewData', uri: uri,
      flags: wantConstant.Flags.FLAG_AUTH_READ_URI_PERMISSION });
  } catch (_) {
    if (visible()) ui.getPromptAction().showToast({ message: share ? '分享失败，请重试' :
      '文件已下载，无法直接打开。可长按文件分享或另存。' });
  }
}

// Official Share Kit host API: SharedRecord.utd + uri, then ShareController.show.
// Only local file metadata crosses IPC; the document is never loaded into a JS buffer.
async function shareResource(context: common.UIAbilityContext, path: string, name: string,
  bytes: number): Promise<void> {
  const suffix: RegExpMatchArray | null = name.toLowerCase().match(/\.[a-z0-9]+$/);
  const type: string = suffix ? utd.getUniformDataTypeByFilenameExtension(suffix[0]) : utd.UniformDataType.FILE;
  const data: systemShare.SharedData = new systemShare.SharedData({
    utd: type, uri: fileUri.getUriFromPath(path), title: name, description: formatAttachmentSize(bytes)
  });
  const controller: systemShare.ShareController = new systemShare.ShareController(data);
  await controller.show(context, { selectionMode: systemShare.SelectionMode.SINGLE,
    previewMode: systemShare.SharePreviewMode.DETAIL });
}
