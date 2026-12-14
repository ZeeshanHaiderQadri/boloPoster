/**
 * Working out which models make pictures.
 *
 * A router that serves a hundred models rarely says which of them draw. The
 * list it answers with sometimes carries the answer, and when it does not the
 * name is the only hint there is.
 */

/** The families of models that are known to draw. */
const IMAGE_FAMILIES = [
  'dall-e',
  'dalle',
  'gpt-image',
  'imagen',
  'flux',
  'stable-diffusion',
  'sdxl',
  'sd3',
  'ideogram',
  'recraft',
  'kandinsky',
  'qwen-image',
  'seedream',
  'seededit',
  'kolors',
  'playground',
  'hunyuan-image',
  'luma',
  'photon',
  'sana',
  'z-image',
  'zimage',
  'midjourney',
  'nano-banana',
  'jimeng',
  'ernie-vilg',
  'ernie-irag',
  'diffusiongemma',
]

/**
 * Models that take an image and answer with words. They read pictures, they
 * do not draw them.
 */
const READING_FAMILIES = ['vision', 'embed', 'ocr', 'caption', 'describe', 'clip', 'whisper']

/**
 * The models that let an endpoint pick for itself.
 *
 * Such a model draws when the endpoint can draw, because the endpoint is the
 * one that knows which of its models is a picture maker.
 */
const ROUTER_MODEL_NAMES = [
  'auto',
  'auto-route',
  'auto_route',
  'free-router',
  'free_router',
  'fusion',
  'router',
  'default',
  'best',
]

/**
 * Whether a model draws, judged by its name.
 *
 * The newer Gemini picture models carry "image" in their name, so that is
 * enough to know them.
 */
export function looksLikeImageModel(model: string): boolean {
  const name = model.toLowerCase()
  if (!name) return false
  if (READING_FAMILIES.some((family) => name.includes(family))) return false
  if (IMAGE_FAMILIES.some((family) => name.includes(family))) return true
  if (name.includes('image')) return true
  return false
}

/**
 * Whether a model lets the endpoint pick for itself.
 *
 * Such a model can draw when the endpoint has a picture route, because the
 * endpoint knows which of its models is the picture maker.
 */
export function looksLikeRouterModel(model: string): boolean {
  return ROUTER_MODEL_NAMES.includes(model.toLowerCase().trim())
}

/**
 * What the endpoint itself said about one model.
 *
 * Returns nothing when the endpoint said nothing, so the name can have the
 * last word.
 */
export function detectImageCapability(entry: unknown): boolean | undefined {
  if (!entry || typeof entry !== 'object') return undefined
  const record = entry as Record<string, unknown>

  // OpenRouter and the routers that copy it say what comes out.
  const architecture = record.architecture
  if (architecture && typeof architecture === 'object') {
    const outputs = (architecture as Record<string, unknown>).output_modalities
    if (Array.isArray(outputs) && outputs.some((value) => String(value).toLowerCase() === 'image')) {
      return true
    }
  }
  const outputModalities = record.output_modalities
  if (Array.isArray(outputModalities) && outputModalities.some((value) => String(value).toLowerCase() === 'image')) {
    return true
  }

  const type = typeof record.type === 'string' ? record.type.toLowerCase() : ''
  if (type === 'image' || type === 'image_generation' || type === 'image-generation') return true
  if (type === 'text' || type === 'chat' || type === 'completion' || type === 'embedding') return false

  const capabilities = record.capabilities
  if (Array.isArray(capabilities)) {
    const names = capabilities.map((value) => String(value).toLowerCase())
    if (names.some((name) => name.includes('image'))) return true
  }

  return undefined
}

/**
 * Whether a model of an endpoint draws.
 *
 * What the endpoint said comes first, and the name has the last word.
 */
export function isImageModelOfEndpoint(model: string, entry: unknown, knownImageModels: string[] = []): boolean {
  if (knownImageModels.includes(model)) return true
  const said = detectImageCapability(entry)
  if (said !== undefined) return said
  return looksLikeImageModel(model)
}
