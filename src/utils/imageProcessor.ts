const MAX_DATA_URL_LENGTH = 55_000;

function drawScaledToCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge: number
): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight, 1));
  const targetW = Math.max(1, Math.round(srcWidth * scale));
  const targetH = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

function encodeCompactJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): string {
  const attempts: { maxEdge: number; quality: number }[] = [
    { maxEdge: 480, quality: 0.76 },
    { maxEdge: 420, quality: 0.68 },
    { maxEdge: 360, quality: 0.6 },
    { maxEdge: 300, quality: 0.55 },
  ];

  let lastResult = '';
  for (const attempt of attempts) {
    const canvas = drawScaledToCanvas(source, srcWidth, srcHeight, attempt.maxEdge);
    lastResult = canvas.toDataURL('image/jpeg', attempt.quality);
    if (lastResult.length <= MAX_DATA_URL_LENGTH) {
      return lastResult;
    }
  }
  return lastResult;
}

export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = objectUrl;
    });

    const dataUrl = encodeCompactJpeg(img, img.naturalWidth || 480, img.naturalHeight || 360);
    if (!dataUrl || dataUrl.length > 65_000) {
      throw new Error('Image is too large even after compression. Try a smaller photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function captureVideoFrame(video: HTMLVideoElement): string {
  const width = video.videoWidth || 640;
  const height = video.videoHeight || 480;
  const dataUrl = encodeCompactJpeg(video, width, height);
  if (!dataUrl || dataUrl.length > 65_000) {
    throw new Error('Captured photo could not be compressed.');
  }
  return dataUrl;
}
