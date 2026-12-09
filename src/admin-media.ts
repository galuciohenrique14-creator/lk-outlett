import { supabase } from './store'

const imageFormats = ['image/jpeg', 'image/png', 'image/webp']
const imageLimit = 1_950_000

export function validMedia(path: string) {
  return /^(?:\/(?![/\\])[^\\]*|https:\/\/[^\s]+|data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i.test(path)
}

async function prepareStoreImage(file: File): Promise<Blob> {
  if (file.size > 25_000_000) throw new Error('Escolha uma foto de até 25 MB.')
  if (file.size && file.size <= imageLimit && imageFormats.includes(file.type)) return file
  if (![...imageFormats, 'image/avif', 'image/heic', 'image/heif'].includes(file.type)) {
    throw new Error('Escolha uma foto em JPEG, PNG ou WebP.')
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível abrir esta foto. Exporte-a como JPEG, PNG ou WebP.')
  })
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Não foi possível preparar a foto neste navegador.')
    for (const dimension of [1600, 1200, 900]) {
      const scale = Math.min(1, dimension / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const image = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .85))
      if (image?.size && image.size <= imageLimit && imageFormats.includes(image.type)) return image
    }
    throw new Error('Não foi possível reduzir a foto. Escolha uma versão menor.')
  } finally {
    bitmap.close()
  }
}

export async function uploadStoreImage(file: File): Promise<string> {
  const image = await prepareStoreImage(file)
  if (supabase) {
    const bucket = supabase.storage.from('lk-product-images')
    const name = crypto.randomUUID() + '.' + image.type.split('/')[1]
    const { error } = await bucket.upload(name, image, { contentType: image.type })
    if (error) throw new Error('Não foi possível enviar a foto. Confira a conexão e tente novamente.')
    return bucket.getPublicUrl(name).data.publicUrl
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao carregar a foto.'))
    reader.readAsDataURL(image)
  })
}
