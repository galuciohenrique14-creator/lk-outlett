import { supabase } from './store'

const imageFormats = ['image/jpeg', 'image/png', 'image/webp']

export function validMedia(path: string) {
  return /^(?:\/(?![/\\])[^\\]*|https:\/\/[^\s]+|data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i.test(path)
}

export async function uploadStoreImage(file: File): Promise<string> {
  if (file.size > 2_000_000 || !imageFormats.includes(file.type)) {
    throw new Error('Escolha uma foto JPEG, PNG ou WebP de até 2 MB.')
  }

  if (supabase) {
    const bucket = supabase.storage.from('lk-product-images')
    const name = crypto.randomUUID() + '.' + file.type.split('/')[1]
    const { error } = await bucket.upload(name, file, { contentType: file.type })
    if (error) throw new Error(error.message)
    return bucket.getPublicUrl(name).data.publicUrl
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Falha ao carregar a foto.'))
    reader.readAsDataURL(file)
  })
}
