export type FileCategory =
  | 'image'
  | 'animated'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'doc'
  | 'sheet'
  | 'slide'
  | 'text'
  | 'archive'
  | 'file';

export type FileTone =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'doc'
  | 'sheet'
  | 'slide'
  | 'text'
  | 'archive'
  | 'file';

export type FileVisual = {
  category: FileCategory;
  ext: string;
  label: string;
  tone: FileTone;
  canPreview: boolean;
};

const ANIMATED_EXTS = new Set(['gif', 'apng']);
const IMAGE_EXTS = new Set([
  'jpg', 'jpeg', 'jpe', 'jfif', 'png', 'webp', 'bmp', 'tif', 'tiff', 'ico', 'icns', 'svg',
  'heic', 'heif', 'hif', 'avif', 'jxl', 'jp2', 'tga', 'dds', 'qoi', 'psd',
  'dng', 'cr2', 'cr3', 'nef', 'arw', 'raf', 'orf', 'rw2', 'pef', 'srw', 'rwl', '3fr', 'iiq', 'x3f',
]);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'm4v', 'avi', 'mkv', 'webm', 'wmv', 'flv', 'ts', 'mts', '3gp']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'wma']);
const DOC_EXTS = new Set(['doc', 'docx', 'rtf', 'odt', 'pages']);
const SHEET_EXTS = new Set(['xls', 'xlsx', 'csv', 'ods', 'numbers']);
const SLIDE_EXTS = new Set(['ppt', 'pptx', 'odp', 'key']);
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'json', 'xml', 'html', 'htm', 'log', 'epub']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2']);

export function fileExtension(filename: string) {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 && dot < filename.length - 1 ? filename.slice(dot + 1).toLowerCase() : '';
}

export function getFileVisual(filename: string): FileVisual {
  const rawExt = fileExtension(filename);
  const badge = rawExt ? rawExt.toUpperCase().slice(0, 6) : 'FILE';

  if (ANIMATED_EXTS.has(rawExt)) {
    return { category: 'animated', ext: badge, label: '动图', tone: 'image', canPreview: true };
  }
  if (IMAGE_EXTS.has(rawExt)) {
    return { category: 'image', ext: badge, label: '图片', tone: 'image', canPreview: true };
  }
  if (VIDEO_EXTS.has(rawExt)) {
    return { category: 'video', ext: badge, label: '视频', tone: 'video', canPreview: true };
  }
  if (AUDIO_EXTS.has(rawExt)) {
    return { category: 'audio', ext: badge, label: '音频', tone: 'audio', canPreview: false };
  }
  if (rawExt === 'pdf') {
    return { category: 'pdf', ext: 'PDF', label: 'PDF 文档', tone: 'pdf', canPreview: true };
  }
  if (DOC_EXTS.has(rawExt)) {
    return { category: 'doc', ext: badge, label: '文档', tone: 'doc', canPreview: true };
  }
  if (SHEET_EXTS.has(rawExt)) {
    return { category: 'sheet', ext: badge, label: '表格', tone: 'sheet', canPreview: true };
  }
  if (SLIDE_EXTS.has(rawExt)) {
    return { category: 'slide', ext: badge, label: '演示文稿', tone: 'slide', canPreview: true };
  }
  if (TEXT_EXTS.has(rawExt)) {
    return { category: 'text', ext: badge, label: '文本', tone: 'text', canPreview: true };
  }
  if (ARCHIVE_EXTS.has(rawExt)) {
    return { category: 'archive', ext: badge, label: '压缩包', tone: 'archive', canPreview: false };
  }
  return { category: 'file', ext: badge, label: '文件', tone: 'file', canPreview: false };
}
