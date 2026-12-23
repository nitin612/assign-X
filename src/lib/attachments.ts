/* Shared attachment constraints (PRD 8.3 & 13.6): max 8 files, 25 MB each, 100 MB total. */

export const ATTACHMENT_LIMITS = {
  maxFiles: 8,
  maxFileBytes: 25 * 1024 * 1024,
  maxTotalBytes: 100 * 1024 * 1024,
} as const;

const HIDDEN_RANGES: [number, number][] = [
  [0x00, 0x08],
  [0x0b, 0x0c],
  [0x0e, 0x1f],
  [0x7f, 0x7f],
  [0x200b, 0x200b],
  [0x200e, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff],
];

const HIDDEN_CHARS = new RegExp(
  `[${HIDDEN_RANGES.map(([from, to]) => `${String.fromCharCode(from)}-${String.fromCharCode(to)}`).join('')}]`,
  'g',
);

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
  'xhtml',
  'svg',
  'svgz',
  'dll',
  'sys',
  'jar',
  'apk',
  'dmg',
  'pkg',
  'hta',
  'lnk',
  'iso',
  'reg',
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
  '.pdf,.doc,.docx,.txt,.md,.rtf,.csv,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif,.fig,.ai,.psd,.mp4,.mov,.webm,.mp3,.wav,.m4a,.zip,.json';

type SniffedKind =
  | 'executable'
  | 'pdf'
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'zip'
  | 'ole'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'mp3'
  | 'wav'
  | 'psd'
  | 'unknown';

const PDF_ACTIVE = /\/(JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|AA|RichMedia|XFA|SubmitForm|ImportData)(?![A-Za-z0-9])/;

const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv', 'json', 'yaml', 'yml', 'rtf']);
const ZIP_CONTAINER_EXTENSIONS = new Set(['zip', 'docx', 'xlsx', 'pptx', 'fig', 'sketch']);
const OLE_OFFICE_EXTENSIONS = new Set(['doc', 'xls', 'ppt']);

function fileExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function hasUnsafeFileName(name: string): boolean {
  if (!name.trim()) return true;
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return true;
  return name.normalize('NFC').replace(HIDDEN_CHARS, '') !== name.normalize('NFC');
}

function sniffBytes(bytes: Uint8Array): SniffedKind {
  const at = (offset: number, ...vals: number[]) => vals.every((v, i) => bytes[offset + i] === v);
  if (
    at(0, 0x4d, 0x5a) || // PE / MZ
    at(0, 0x7f, 0x45, 0x4c, 0x46) || // ELF
    at(0, 0xcf, 0xfa, 0xed, 0xfe) || // Mach-O 64 LE
    at(0, 0xfe, 0xed, 0xfa, 0xcf) || // Mach-O 64 BE
    at(0, 0x23, 0x21) // #! shebang
  ) {
    return 'executable';
  }
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'pdf';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x41, 0x56, 0x45)) return 'wav';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'gif';
  if (at(0, 0x50, 0x4b, 0x03, 0x04) || at(0, 0x50, 0x4b, 0x05, 0x06)) return 'zip';
  if (at(0, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return 'ole';
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return 'webm';
  if (at(0, 0x38, 0x42, 0x50, 0x53)) return 'psd';
  if (at(4, 0x66, 0x74, 0x79, 0x70)) return at(8, 0x71, 0x74) ? 'mov' : 'mp4';
  if (at(0, 0x49, 0x44, 0x33) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return 'mp3';
  return 'unknown';
}

function pdfStructure(bytes: Uint8Array): string {
  const text = new TextDecoder('latin1').decode(bytes);
  return text
    .replace(/stream\r?\n[\s\S]*?endstream/g, ' ')
    .replace(/#([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function matchesExpectedKind(ext: string, kind: SniffedKind, head: Uint8Array): boolean {
  if (kind === 'executable') return false;
  if (ext === 'pdf') return kind === 'pdf';
  if (ext === 'png') return kind === 'png';
  if (ext === 'jpg' || ext === 'jpeg') return kind === 'jpeg';
  if (ext === 'webp') return kind === 'webp';
  if (ext === 'gif') return kind === 'gif';
  if (ext === 'psd') return kind === 'psd';
  if (ext === 'ai') return kind === 'pdf';
  if (ZIP_CONTAINER_EXTENSIONS.has(ext)) return kind === 'zip';
  if (OLE_OFFICE_EXTENSIONS.has(ext)) return kind === 'ole';
  if (ext === 'mp4' || ext === 'm4a') return kind === 'mp4' || kind === 'mov';
  if (ext === 'mov') return kind === 'mov' || kind === 'mp4';
  if (ext === 'webm') return kind === 'webm';
  if (ext === 'mp3' || ext === 'aac') return kind === 'mp3';
  if (ext === 'wav') return kind === 'wav';
  if (TEXT_EXTENSIONS.has(ext)) {
    return kind === 'unknown' && !head.includes(0x00);
  }
  return false;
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
    if (hasUnsafeFileName(file.name)) {
      errors.push(`"${file.name}" has an invalid filename.`);
      continue;
    }
    const ext = fileExt(file.name);
    if (!ext || BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
      errors.push(`"${file.name}" is not a supported file type.`);
      continue;
    }
    if (file.size === 0) {
      errors.push(`"${file.name}" is empty.`);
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

/**
 * Validates file metadata and inspects file headers (magic bytes) + active PDF markers
 * so renamed executables or disguised script files are caught immediately in the UI.
 */
export async function validateAttachmentFiles(
  incoming: File[],
  existingCount: number,
  existingTotalBytes: number,
): Promise<{ accepted: File[]; error: string | null }> {
  const quick = validateNewAttachments(incoming, existingCount, existingTotalBytes);
  if (!quick.accepted.length) return quick;

  const verified: File[] = [];
  let firstError: string | null = quick.error;

  for (const file of quick.accepted) {
    const ext = fileExt(file.name);
    try {
      const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
      const kind = sniffBytes(head);
      if (!matchesExpectedKind(ext, kind, head)) {
        firstError ??= `"${file.name}" does not match its file extension.`;
        continue;
      }
      if (kind === 'pdf' && ext === 'pdf') {
        const full = new Uint8Array(await file.arrayBuffer());
        const tailText = new TextDecoder('latin1').decode(full.slice(-2048));
        if (!tailText.includes('%%EOF')) {
          firstError ??= `"${file.name}" appears damaged. Export it again.`;
          continue;
        }
        if (PDF_ACTIVE.test(pdfStructure(full))) {
          firstError ??= `"${file.name}" contains active scripts or embedded files and cannot be uploaded.`;
          continue;
        }
      }
      verified.push(file);
    } catch {
      firstError ??= `Could not read "${file.name}". Please try again.`;
    }
  }

  return { accepted: verified, error: firstError };
}
