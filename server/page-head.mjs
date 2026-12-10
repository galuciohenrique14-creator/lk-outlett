import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const data = new URL('../src/seo-pages.json', import.meta.url)
const escapeHTML = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])

export function emitPageHeads() {
  return {
    name: 'lk-static-page-heads',
    apply: 'build',
    async writeBundle({ dir }) {
      const [template, { siteOrigin, pages }] = await Promise.all([
        readFile(join(dir, 'index.html'), 'utf8'),
        readFile(data, 'utf8').then(JSON.parse),
      ])
      const directory = join(dir, 'lk-pages')
      await mkdir(directory, { recursive: true })
      await Promise.all(Object.entries(pages).map(async ([path, page]) => {
        const metadata = page.private
          ? '<meta name="robots" content="noindex, follow" />'
          : '<link rel="canonical" href="' + escapeHTML(siteOrigin + path) + '" />'
        const html = template
          .replace(/<title>[^<]*<\/title>/, () => '<title>' + escapeHTML(page.title) + ' | LK OUTLET</title>')
          .replace(/<meta name="description"[^>]*>/, () => '<meta name="description" content="' + escapeHTML(page.description) + '" />')
          .replace(/<link rel="canonical"[^>]*>/, () => metadata)
        await writeFile(join(directory, path.slice(1).replaceAll('/', '-') + '.html'), html)
      }))
    },
  }
}
