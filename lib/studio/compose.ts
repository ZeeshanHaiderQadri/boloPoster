/**
 * Putting the words of a post onto its picture.
 *
 * The picture that goes out is the picture that was previewed. The words are
 * drawn onto the picture itself, so the platform that receives it needs no
 * support for anything but a picture.
 */

export type WrapPosition = 'top' | 'center' | 'bottom'

export interface ComposedImage {
  blob: Blob
  /** A local address of the composed picture, for the preview. */
  url: string
  width: number
  height: number
}

/**
 * Splits the words into lines that are no longer than the given length.
 *
 * A line that is too long is broken between words, and a word that is longer
 * than the line on its own is cut.
 */
export function splitIntoLines(text: string, maxChars: number): string[] {
  const limit = Math.max(1, Math.floor(maxChars))
  const lines: string[] = []

  for (const paragraph of text.split(/\n+/)) {
    let current = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      // A word longer than the line is cut into pieces.
      if (word.length > limit) {
        if (current) {
          lines.push(current)
          current = ''
        }
        for (let start = 0; start < word.length; start += limit) {
          lines.push(word.slice(start, start + limit))
        }
        continue
      }

      if (!current) {
        current = word
        continue
      }
      if (current.length + 1 + word.length <= limit) {
        current += ` ${word}`
        continue
      }
      lines.push(current)
      current = word
    }
    if (current) lines.push(current)
  }

  return lines
}

/** The size a picture is sent at, so the posts are not enormous. */
const MAX_WIDTH = 1080

/** The type of the composed picture. */
const OUTPUT_TYPE = 'image/png'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The picture could not be read'))
    image.src = src
  })
}

/**
 * Draws the words onto the picture.
 *
 * The words sit on a shade that fades into the picture, so they can be read
 * whatever the picture looks like underneath them.
 */
export async function composeTextOnImage(options: {
  imageUrl: string
  text: string
  position: WrapPosition
}): Promise<ComposedImage> {
  const image = await loadImage(options.imageUrl)

  const scale = Math.min(1, MAX_WIDTH / Math.max(1, image.naturalWidth))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The browser cannot draw on a canvas')

  context.drawImage(image, 0, 0, width, height)

  const text = options.text.trim()
  if (text) {
    const padding = Math.round(width * 0.065)
    const maxTextWidth = width - padding * 2
    const fontFamily = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

    // The words are laid out with the same function that the tests use, and
    // the size is found by measuring what the browser draws.
    let fontSize = Math.round(width * 0.075)
    let lines: string[] = []
    let lineHeight = 0
    let bandHeight = 0

    for (let attempt = 0; attempt < 14; attempt += 1) {
      context.font = `700 ${fontSize}px ${fontFamily}`
      const sample = context.measureText('abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ')
      const average = sample.width / 58
      const perLine = Math.max(8, Math.floor(maxTextWidth / Math.max(1, average)))
      lines = splitIntoLines(text, perLine)
      lineHeight = Math.round(fontSize * 1.28)
      bandHeight = lines.length * lineHeight + padding * 1.6

      const widest = lines.reduce((most, line) => Math.max(most, context.measureText(line).width), 0)
      const fitsWidth = widest <= maxTextWidth
      const fitsHeight = bandHeight <= height * 0.8

      if (fitsWidth && fitsHeight) break
      fontSize = Math.round(fontSize * 0.88)
      if (fontSize < 14) break
    }

    context.font = `700 ${fontSize}px ${fontFamily}`
    context.textBaseline = 'top'
    context.fillStyle = '#ffffff'

    // The shade the words stand on. It fades, so the picture is still a
    // picture and not a block of black.
    const shade = context.createLinearGradient(0, 0, 0, height)
    if (options.position === 'top') {
      shade.addColorStop(0, 'rgba(0,0,0,0.82)')
      shade.addColorStop(Math.min(0.85, bandHeight / height + 0.12), 'rgba(0,0,0,0)')
    } else if (options.position === 'bottom') {
      shade.addColorStop(0, 'rgba(0,0,0,0)')
      shade.addColorStop(Math.max(0.15, 1 - (bandHeight / height + 0.12)), 'rgba(0,0,0,0)')
      shade.addColorStop(1, 'rgba(0,0,0,0.82)')
    } else {
      const middle = height / 2
      shade.addColorStop(0, 'rgba(0,0,0,0)')
      shade.addColorStop(Math.max(0, middle / height - bandHeight / height - 0.08), 'rgba(0,0,0,0)')
      shade.addColorStop(Math.min(1, middle / height - bandHeight / height / 2), 'rgba(0,0,0,0.72)')
      shade.addColorStop(Math.min(1, middle / height + bandHeight / height / 2), 'rgba(0,0,0,0.72)')
      shade.addColorStop(Math.min(1, middle / height + bandHeight / height + 0.08), 'rgba(0,0,0,0)')
      shade.addColorStop(1, 'rgba(0,0,0,0)')
    }
    context.fillStyle = shade
    context.fillRect(0, 0, width, height)

    // Where the block of words sits.
    const blockHeight = lines.length * lineHeight
    let startY: number
    if (options.position === 'top') {
      startY = padding
    } else if (options.position === 'bottom') {
      startY = height - blockHeight - padding
    } else {
      startY = (height - blockHeight) / 2
    }

    context.fillStyle = '#ffffff'
    context.shadowColor = 'rgba(0,0,0,0.45)'
    context.shadowBlur = Math.max(2, Math.round(fontSize * 0.12))
    lines.forEach((line, index) => {
      context.fillText(line, padding, startY + index * lineHeight)
    })
    context.shadowBlur = 0
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('The picture could not be made'))),
      OUTPUT_TYPE,
    )
  })

  return { blob, url: URL.createObjectURL(blob), width, height }
}
