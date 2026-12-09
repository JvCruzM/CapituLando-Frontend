export const MAX_IMAGE_DATA_URL_LENGTH = 300_000;

export function cropDimensions(
  image: HTMLImageElement,
  aspect: number,
  zoom: number,
) {
  const width =
    Math.min(image.naturalWidth, image.naturalHeight * aspect) / zoom;
  return { width, height: width / aspect };
}

export function drawImageCrop(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  aspect: number,
  zoom: number,
  horizontal: number,
  vertical: number,
  maxDimension: number,
) {
  const { width, height } = cropDimensions(image, aspect, zoom);
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível preparar o recorte.");
  context.drawImage(
    image,
    ((image.naturalWidth - width) * horizontal) / 100,
    ((image.naturalHeight - height) * vertical) / 100,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}

export async function encodeImageCrop(
  image: HTMLImageElement,
  aspect: number,
  zoom: number,
  horizontal: number,
  vertical: number,
) {
  const canvas = document.createElement("canvas");
  for (const maxDimension of [1280, 960, 720, 480, 320]) {
    drawImageCrop(
      canvas,
      image,
      aspect,
      zoom,
      horizontal,
      vertical,
      maxDimension,
    );
    for (const quality of [0.86, 0.72, 0.58]) {
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp;")) {
        if (webp.length <= MAX_IMAGE_DATA_URL_LENGTH) return webp;
      } else {
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (jpeg.length <= MAX_IMAGE_DATA_URL_LENGTH) return jpeg;
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  throw new Error(
    "Não foi possível compactar a imagem. Escolha outro arquivo ou use um link.",
  );
}
