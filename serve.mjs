import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const root = process.cwd()
createServer(async (req, res) => {
  const url = req.url === '/' ? '/index.html' : req.url.split('?')[0]
  const path = join(root, url)
  try {
    const data = await readFile(path)
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    try {
      const data = await readFile(join(root, 'src', url.replace(/^\//, '')))
      res.writeHead(200, { 'content-type': types[extname(url)] || 'text/javascript' })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end('not found')
    }
  }
}).listen(8765, '127.0.0.1', () => console.log('http://127.0.0.1:8765/'))
