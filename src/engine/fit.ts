/** cover = fill the output and crop the overhang, contain = show the whole image. */
export type ImageFit = 'cover' | 'contain'

/** Centered position and size of an image within the output, keeping its proportions. */
export function fitImage(
  imageWidth: number, imageHeight: number, width: number, height: number, fit: ImageFit,
): { x: number; y: number; width: number; height: number } {
  const pick = fit === 'cover' ? Math.max : Math.min
  const scale = pick(width / imageWidth, height / imageHeight)
  const fittedWidth = imageWidth * scale
  const fittedHeight = imageHeight * scale
  return {
    x: (width - fittedWidth) / 2,
    y: (height - fittedHeight) / 2,
    width: fittedWidth,
    height: fittedHeight,
  }
}
