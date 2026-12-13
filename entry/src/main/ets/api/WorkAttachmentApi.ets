import { CourseResource } from '../data/ResourceModels';
import { cachedResource } from './ResourceCache';
import { send } from './HttpClient';
import { workAttachmentDownloadUrl } from './WorkAttachmentParser';
import { toHttpsForCampus } from '../common/UrlUtil';

// Read-only metadata adapter. Actual bytes, cache and progress continue through
// the existing ResourceDownload / FileTransfer implementation without changes.
export async function prepareWorkAttachment(item: CourseResource, filesDir: string): Promise<void> {
  if (item.downloadUrl || cachedResource(item, filesDir)) return;
  const response = await send({ url: 'https://mooc.mooc.ucas.edu.cn/ananas/status/' + encodeURIComponent(item.objectId ?? '') });
  item.downloadUrl = toHttpsForCampus(workAttachmentDownloadUrl(response.body, item.objectId ?? ''));
}
