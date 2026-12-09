import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const directory = new URL('../.local/', import.meta.url)
const keyFile = new URL('admin-key.txt', directory)
const sessionName = 'lk_local_admin'
const lifetime = 60 * 60 * 1000

export async function createLocalAdmin() {
  await mkdir(directory, { recursive: true })
  try { await writeFile(keyFile, randomBytes(24).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 }) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const key = Buffer.from((await readFile(keyFile, 'utf8')).trim())
  if (key.length < 24) throw new Error('O código do administrador local está inválido.')

  const sessions = new Map()
  let attempts = 0
  let resetAt = 0
  function sessionToken(req) {
    return (req.headers.cookie ?? '').split(';').map(part => part.trim())
      .find(part => part.startsWith(sessionName + '='))?.slice(sessionName.length + 1)
  }

  return {
    allowed(req) {
      const token = sessionToken(req)
      const expiry = sessions.get(token)
      if (expiry > Date.now()) return true
      sessions.delete(token)
      return false
    },
    login(candidate, res) {
      const now = Date.now()
      if (now >= resetAt) { attempts = 0; resetAt = now + 60_000 }
      if (attempts >= 6) return 429
      const received = Buffer.from(typeof candidate === 'string' ? candidate.trim() : '')
      if (received.length !== key.length || !timingSafeEqual(key, received)) {
        attempts++
        return 401
      }
      attempts = 0
      for (const [token, expiry] of sessions) if (now >= expiry) sessions.delete(token)
      if (sessions.size >= 12) sessions.delete(sessions.keys().next().value)
      const token = randomBytes(32).toString('base64url')
      sessions.set(token, now + lifetime)
      res.setHeader('Set-Cookie', sessionName + '=' + token + '; Path=/api/store; HttpOnly; SameSite=Strict; Max-Age=3600')
      return 200
    },
    logout(req, res) {
      sessions.delete(sessionToken(req))
      res.setHeader('Set-Cookie', sessionName + '=; Path=/api/store; HttpOnly; SameSite=Strict; Max-Age=0')
    },
  }
}
