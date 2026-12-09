import { handleStore } from '../server/store.mjs'

export default function handler(request, response) {
  return handleStore(request, response, process.env)
}
