export interface PreparedImage {
  fullBlob: Blob;
  thumbBlob: Blob;
  fullDataUrl: string;
  thumbDataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

function loadImage(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function resizeToCanvas(
  img: HTMLImageElement,
  maxDimension: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kunde inte initiera 2D-canvas för bildkomprimering.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return { canvas, width, height };
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Bildkomprimering misslyckades.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Kunde inte läsa bilddata.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader-fel'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resizes and compresses a camera/gallery photo so uploads are fast and cheap
 * while keeping crisp detail for Gemini object recognition.
 */
export async function preparePhotoForUpload(file: File): Promise<PreparedImage> {
  const img = await loadImage(file);
  const mimeType = 'image/jpeg';

  const full = resizeToCanvas(img, 1600);
  const fullBlob = await canvasToBlob(full.canvas, mimeType, 0.84);
  const fullDataUrl = await blobToDataUrl(fullBlob);
  const base64 = fullDataUrl.split(',')[1] || '';

  const thumb = resizeToCanvas(img, 480);
  const thumbBlob = await canvasToBlob(thumb.canvas, mimeType, 0.72);
  const thumbDataUrl = await blobToDataUrl(thumbBlob);

  return {
    fullBlob,
    thumbBlob,
    fullDataUrl,
    thumbDataUrl,
    base64,
    mimeType,
    width: full.width,
    height: full.height,
  };
}

/**
 * Extracts raw base64 from an already stored data URL or fetches an external URL.
 */
export async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string }> {
  if (url.startsWith('data:')) {
    const match = url.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      return { mimeType: match[1], base64: match[2] };
    }
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('Kunde inte hämta bilden för omanalys.');
  }
  const blob = await resp.blob();
  const dataUrl = await blobToDataUrl(blob);
  const base64 = dataUrl.split(',')[1] || '';
  return { base64, mimeType: blob.type || 'image/jpeg' };
}
