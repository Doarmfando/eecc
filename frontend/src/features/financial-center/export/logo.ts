/**
 * Logotipo opcional del reporte PDF. Solo existe en memoria mientras el diálogo
 * está abierto: no se sube, no se guarda en el navegador ni se registra. Se
 * vuelve a pintar en un canvas y sale como PNG (sin metadatos del archivo).
 */

export interface ReportLogo {
  dataUrl: string;
  width: number;
  height: number;
}

export const LOGO_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  minSide: 16,
  maxSide: 4000,
  /** Lado mayor con el que se incrusta: de sobra para 45 × 18 mm impresos. */
  outputSide: 900,
} as const;

export const LOGO_ACCEPT = 'image/png,image/jpeg,image/webp';

export class LogoError extends Error {}

export type LogoFormat = 'png' | 'jpeg' | 'webp';

/** Por los primeros bytes, no por la extensión ni por el tipo que declare el navegador. */
export function detectImageFormat(bytes: Uint8Array): LogoFormat | null {
  const starts = (signature: readonly number[], offset = 0): boolean =>
    signature.every((value, index) => bytes[offset + index] === value);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts([0xff, 0xd8, 0xff])) return 'jpeg';
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  return null;
}

export interface DecodedImage {
  width: number;
  height: number;
  /** PNG en `data:` escalado a `width × height`; conserva la transparencia. */
  toPng: (width: number, height: number) => string;
  release: () => void;
}

export type Decoder = (blob: Blob) => Promise<DecodedImage>;

/** `FileReader` y no `Blob.arrayBuffer()`: disponible en cualquier entorno con archivos. */
function readHead(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(new Uint8Array(reader.result as ArrayBuffer));
    };
    reader.onerror = () => {
      reject(new LogoError('No se pudo leer el archivo.'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

const decodeInBrowser: Decoder = async (blob) => {
  const bitmap = await createImageBitmap(blob);
  return {
    width: bitmap.width,
    height: bitmap.height,
    toPng: (width, height) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new LogoError('Este navegador no puede preparar la imagen.');
      context.drawImage(bitmap, 0, 0, width, height);
      const url = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;
      return url;
    },
    release: () => {
      bitmap.close();
    },
  };
};

export async function readLogo(file: File, decode: Decoder = decodeInBrowser): Promise<ReportLogo> {
  if (file.size === 0) throw new LogoError('El archivo está vacío.');
  if (file.size > LOGO_LIMITS.maxBytes) throw new LogoError('La imagen supera los 2 MB.');
  const head = await readHead(file.slice(0, 12));
  const format = detectImageFormat(head);
  if (!format) throw new LogoError('Usa una imagen PNG, JPG o WebP válida.');

  let image: DecodedImage;
  try {
    image = await decode(new Blob([file], { type: `image/${format}` }));
  } catch {
    throw new LogoError('No se pudo leer la imagen: puede estar dañada.');
  }
  try {
    const { width, height } = image;
    if (Math.min(width, height) < LOGO_LIMITS.minSide) {
      throw new LogoError('La imagen es demasiado pequeña (mínimo 16 × 16 px).');
    }
    if (Math.max(width, height) > LOGO_LIMITS.maxSide) {
      throw new LogoError('La imagen es demasiado grande (máximo 4000 px por lado).');
    }
    const scale = Math.min(1, LOGO_LIMITS.outputSide / Math.max(width, height));
    const output = {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
    return { dataUrl: image.toPng(output.width, output.height), ...output };
  } finally {
    image.release();
  }
}
