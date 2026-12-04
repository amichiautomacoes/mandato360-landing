export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

export function clampZoom(scale: number) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));
}

export function fitImage(naturalWidth: number, naturalHeight: number, areaWidth: number, areaHeight: number) {
  const ratio = naturalWidth / Math.max(1, naturalHeight);
  const width = Math.max(1, Math.min(naturalWidth, areaWidth - 32, (areaHeight - 32) * ratio));
  return { width, height: width / Math.max(Number.EPSILON, ratio), areaWidth, areaHeight };
}

export function zoomedLayout(base: ReturnType<typeof fitImage>, scale: number) {
  const width = base.width * clampZoom(scale);
  const height = base.height * clampZoom(scale);
  return { width, height, screenWidth: Math.max(base.areaWidth, width + 32), screenHeight: Math.max(base.areaHeight, height + 32) };
}
