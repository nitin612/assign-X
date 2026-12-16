/* Shared attachment constraints (PRD 8.3 & 13.6): max 8 files, 25 MB each, 100 MB total. */

export const ATTACHMENT_LIMITS = {
  maxFiles: 8,
  maxFileBytes: 25 * 1024 * 1024,
  maxTotalBytes: 100 * 1024 * 1024,
} as const;

const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'com',
  'msi',
  'scr',
  'sh',
  'bash',
  'ps1',
  'vbs',
  'js',
  'mjs',
  'cjs',
  'html',
  'htm',
  'svgz',
  'dll',
  'sys',
  'jar',
  'apk',
  'dmg',
  'pkg',
]);

const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'txt',
  'md',
  'rtf',
  'csv',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'fig',
  'sketch',
  'ai',
  'psd',
  'mp4',
  'mov',
  'webm',
  'mp3',
  'wav',
  'm4a',
  'aac',
  'zip',
  'json',
  'yaml',
  'yml',
]);

export const ATTACHMENT_ACCEPT =
  '.pdf,.doc,.docx,.txt,.md,.rtf,.csv,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.svg,.fig,.ai,.psd,.mp4,.mov,.webm,.mp3,.wav,.m4a,.zip,.json';

function fileExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function validateNewAttachments(
  incoming: File[],
  existingCount: number,
  existingTotalBytes: number,
): { accepted: File[]; error: string | null } {
  const accepted: File[] = [];
  let count = existingCount;
  let totalBytes = existingTotalBytes;
  const errors: string[] = [];

  for (const file of incoming) {
    if (count >= ATTACHMENT_LIMITS.maxFiles) {
      errors.push(`You can attach up to ${ATTACHMENT_LIMITS.maxFiles} files.`);
      break;
    }
    const ext = fileExt(file.name);
    if (BLOCKED_EXTENSIONS.has(ext) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
      errors.push(`"${file.name}" is not a supported file type.`);
      continue;
    }
    if (file.size > ATTACHMENT_LIMITS.maxFileBytes) {
      errors.push(`"${file.name}" is larger than 25 MB.`);
      continue;
    }
    if (totalBytes + file.size > ATTACHMENT_LIMITS.maxTotalBytes) {
      errors.push('Total file size cannot exceed 100 MB.');
      continue;
    }
    accepted.push(file);
    count += 1;
    totalBytes += file.size;
  }

  return {
    accepted,
    error: errors.length ? errors[0] : null,
  };
}
