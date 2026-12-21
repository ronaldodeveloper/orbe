import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';
import { ValidationError } from '../../domain/errors/domain-error';

export const UPLOAD_DIR = path.resolve(__dirname, '../../../', env.UPLOAD_DIR);
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'audio/mpeg',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'video/mp4',
  'video/webm',
]);

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

/** Detecta o tipo real do arquivo pelos magic bytes — não confiamos apenas no mimetype enviado. */
function detectMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  const hex = buffer.subarray(0, 12).toString('hex').toLowerCase();

  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('474946383761') || hex.startsWith('474946383961')) return 'image/gif';
  if (hex.startsWith('52494646') && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (hex.startsWith('494433') || /^ff(fb|f3|f2|fa)/.test(hex)) return 'audio/mpeg';
  if (hex.startsWith('4f676753')) return 'audio/ogg';
  if (hex.startsWith('1a45dfa3')) return 'video/webm';
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand.startsWith('M4A')) return 'audio/mp4';
    return 'video/mp4';
  }
  return null;
}

export function isAllowedUploadMime(mime: string): boolean {
  return ALLOWED_MIME_TYPES.has(mime);
}

export interface SavedUpload {
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export async function saveUploadedFile(file: Express.Multer.File): Promise<SavedUpload> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ValidationError('O arquivo excede o limite de 10 MB.');
  }

  const detected = detectMime(file.buffer);
  if (!detected || !ALLOWED_MIME_TYPES.has(detected)) {
    throw new ValidationError(
      'Tipo de arquivo não permitido ou conteúdo inválido. Envie imagens, PDF, áudio ou vídeo MP4/WebM.',
    );
  }

  const extension = EXTENSION_BY_MIME[detected];
  const filename = `${randomUUID()}.${extension}`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, filename), file.buffer);

  const safeOriginalName = path
    .basename(file.originalname)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 140);

  return {
    url: `/uploads/${filename}`,
    originalName: safeOriginalName || `arquivo.${extension}`,
    mimeType: detected,
    size: file.size,
  };
}
