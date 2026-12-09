export function keyRole(value) {
  if (typeof value !== 'string') return ''
  try {
    const entries = value.split('.')
    if (entries.length !== 3) return ''
    return JSON.parse(Buffer.from(entries[1], 'base64url').toString('utf8')).role
  } catch { return '' }
}

export function validatePublicEnvironment(env) {
  if (env.VITE_SUPABASE_URL) {
    let target
    try { target = new URL(env.VITE_SUPABASE_URL) } catch { throw new Error('Informe uma URL HTTPS válida para o Supabase.') }
    if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash || target.pathname !== '/') {
      throw new Error('VITE_SUPABASE_URL aceita somente a URL HTTPS do projeto.')
    }
  }
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (key && !key.startsWith('sb_publishable_') && keyRole(key) !== 'anon') {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY aceita somente a chave publicável ou anon.')
  }
}

