import { ZiteError } from '../src/shims/zite-backend.ts';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_FOLDERS = new Set(['kgn-academy/logo', 'kgn-academy/students']);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function cleanEnv(name: string): string {
  return (process.env[name] ?? '').trim();
}

export function isImageKitConfigured(): boolean {
  const pub = cleanEnv('IMAGEKIT_PUBLIC_KEY');
  const priv = cleanEnv('IMAGEKIT_PRIVATE_KEY');
  const endpoint = cleanEnv('IMAGEKIT_URL_ENDPOINT');
  return Boolean(pub && priv && /^https:\/\/[a-z0-9.-]+/i.test(endpoint));
}

function detectImageMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function sanitizeFileName(raw: string, ext: string): string {
  const base = raw
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'image'}-${Date.now()}.${ext}`;
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface UploadResult {
  url: string;
  fileId: string;
  name: string;
}

export async function uploadImageToImageKit(input: {
  dataUrl: string;
  fileName: string;
  folder: string;
}): Promise<UploadResult> {
  if (!isImageKitConfigured()) {
    throw new ZiteError({
      code: 'IMAGEKIT_NOT_CONFIGURED',
      message: 'ImageKit credentials missing',
      userFacingMessage: 'ImageKit is not connected yet. Please add IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT in Settings > Secrets.',
    });
  }

  if (!ALLOWED_FOLDERS.has(input.folder)) {
    throw new ZiteError({
      code: 'BAD_REQUEST',
      message: 'Invalid upload folder',
      userFacingMessage: 'Invalid upload destination.',
    });
  }

  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(input.dataUrl.trim());
  if (!match) {
    throw new ZiteError({
      code: 'BAD_REQUEST',
      message: 'Unsupported image format',
      userFacingMessage: 'Only JPEG, PNG, or WEBP images are allowed.',
    });
  }

  const declaredMime = match[1].toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
    throw new ZiteError({
      code: 'BAD_REQUEST',
      message: 'MIME type not allowed',
      userFacingMessage: 'Only JPEG, PNG, or WEBP images are allowed.',
    });
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    throw new ZiteError({
      code: 'BAD_REQUEST',
      message: 'File size exceeds 5MB limit',
      userFacingMessage: 'Image must be smaller than 5 MB.',
    });
  }

  const sniffedMime = detectImageMimeFromMagicBytes(buffer);
  if (!sniffedMime || sniffedMime !== declaredMime) {
    throw new ZiteError({
      code: 'BAD_REQUEST',
      message: 'Image signature does not match declared MIME type',
      userFacingMessage: 'The uploaded file is not a valid JPEG, PNG, or WEBP image.',
    });
  }

  const ext = sniffedMime === 'image/png' ? 'png' : sniffedMime === 'image/webp' ? 'webp' : 'jpg';
  const safeName = sanitizeFileName(input.fileName, ext);

  const privateKey = cleanEnv('IMAGEKIT_PRIVATE_KEY');
  const expectedEndpoint = cleanEnv('IMAGEKIT_URL_ENDPOINT').replace(/\/+$/, '');
  const authHeader = 'Basic ' + Buffer.from(`${privateKey}:`).toString('base64');

  const form = new FormData();
  form.append('file', buffer.toString('base64'));
  form.append('fileName', safeName);
  form.append('folder', `/${input.folder}`);
  form.append('useUniqueFileName', 'true');

  const resp = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    headers: { Authorization: authHeader },
    body: form,
  });

  if (!resp.ok) {
    throw new ZiteError({
      code: 'UPLOAD_FAILED',
      message: `ImageKit upload returned HTTP ${resp.status}`,
      userFacingMessage: 'Image upload to ImageKit failed. Please verify your ImageKit API keys and try again.',
    });
  }

  const data = (await resp.json()) as { url?: string; fileId?: string; name?: string };
  if (!data?.url || !data?.fileId || !isSafeImageUrl(data.url)) {
    throw new ZiteError({
      code: 'UPLOAD_FAILED',
      message: 'Invalid response from ImageKit',
      userFacingMessage: 'ImageKit returned an unexpected response.',
    });
  }

  // Ensure the returned URL belongs to the configured ImageKit endpoint host.
  try {
    const returnedHost = new URL(data.url).hostname.toLowerCase();
    const expectedHost = new URL(expectedEndpoint).hostname.toLowerCase();
    if (returnedHost !== expectedHost && !returnedHost.endsWith('.imagekit.io')) {
      throw new Error('Unexpected ImageKit host');
    }
  } catch {
    throw new ZiteError({
      code: 'UPLOAD_FAILED',
      message: 'Unexpected image URL host',
      userFacingMessage: 'ImageKit returned an untrusted URL.',
    });
  }

  return {
    url: data.url,
    fileId: String(data.fileId),
    name: String(data.name ?? safeName),
  };
}

export async function deleteImageFromImageKit(fileId: string): Promise<void> {
  if (!fileId || !isImageKitConfigured()) return;
  // Validate fileId format defensively before putting into path segment.
  if (!/^[a-zA-Z0-9_-]{6,128}$/.test(fileId)) return;
  const privateKey = cleanEnv('IMAGEKIT_PRIVATE_KEY');
  const authHeader = 'Basic ' + Buffer.from(`${privateKey}:`).toString('base64');
  try {
    await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: authHeader },
    });
  } catch {
    // Non-fatal cleanup error; DB reference is already removed.
  }
}
