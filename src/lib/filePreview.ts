import type { ProjectAttachment } from '../types';

const IMAGE_MIME = /^image\/(png|jpe?g|gif|webp)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;

/** Only images we can show in an <img>, with a matching type and extension, are previewed inline. */
export const isPreviewable = (f: ProjectAttachment) => !!f.url && IMAGE_MIME.test(f.type) && IMAGE_EXT.test(f.name);
