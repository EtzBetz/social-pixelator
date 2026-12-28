import { parseProject, ProjectError, serializeProject, type Edits } from '../engine/project'
import type { Brush, Settings, View } from '../engine/settings'
import { blobToDataUrl, dataUrlToFile, decodeImage } from './files'
import type { BackgroundImage } from './useBackgroundImage'

/** The complete state of the app, ready to be applied. */
export interface Project {
  settings: Settings
  brush: Brush
  view: View
  edits: Edits | null
  colorMap: HTMLCanvasElement | null
  image: BackgroundImage | null
}

/** Browsers do not reveal where a chosen image is stored, so the image itself goes into the file. */
export async function writeProjectFile({ colorMap, image, ...rest }: Project): Promise<Blob> {
  const text = serializeProject({
    ...rest,
    colorMap: colorMap && colorMap.toDataURL('image/png'),
    image: image && { name: image.file.name, data: await blobToDataUrl(image.file) },
  })
  return new Blob([text], { type: 'application/json' })
}

export async function readProjectFile(file: File): Promise<Project> {
  const { colorMap, image, ...rest } = parseProject(await file.text())
  try {
    return {
      ...rest,
      colorMap: colorMap ? await decodeColorMap(colorMap) : null,
      image: image ? await decodeBackground(image.data, image.name) : null,
    }
  } catch {
    throw new ProjectError('An image inside this project file could not be read.')
  }
}

async function decodeColorMap(data: string): Promise<HTMLCanvasElement> {
  const image = await decodeImage(await dataUrlToFile(data, 'color-map.png'))
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  return canvas
}

async function decodeBackground(data: string, name: string): Promise<BackgroundImage> {
  const file = await dataUrlToFile(data, name)
  return { file, element: await decodeImage(file) }
}
