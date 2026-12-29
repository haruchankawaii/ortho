import { join } from "node:path"

const PORT = Number(Bun.env.PORT ?? "4173")
const ROOT = import.meta.dir

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".ts": "application/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
}

// Bundle app.ts cleanly on startup (and on demand) via Bun.build
async function buildClient() {
  const res = await Bun.build({
    entrypoints: [join(ROOT, "app.ts")],
    outdir: join(ROOT, "public"),
    target: "browser",
    minify: true,
    sourcemap: "none",
  })
  if (!res.success) {
    console.error("Client bundle error:", res.logs)
  }
}

if (await Bun.file(join(ROOT, "app.ts")).exists()) {
  await buildClient()
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url)
    let pathname = url.pathname
    if (pathname === "/") pathname = "/index.html"

    // Resolve static files from web/ or web/public/
    const candidates = [
      join(ROOT, pathname.replace(/^\//, "")),
      join(ROOT, "public", pathname.replace(/^\//, "")),
    ]
    for (const filePath of candidates) {
      const f = Bun.file(filePath)
      if (await f.exists()) {
        const ext = filePath.slice(filePath.lastIndexOf("."))
        const headers: Record<string, string> = {
          "Content-Type": MIME[ext] ?? "application/octet-stream",
          "Cache-Control": pathname === "/sw.js" ? "no-cache" : "no-store",
        }
        if (pathname === "/sw.js") headers["Service-Worker-Allowed"] = "/"
        return new Response(f, { headers })
      }
    }
    return new Response("Not Found", { status: 404 })
  },
})

console.log(`Ortho Studio running at http://localhost:${server.port} (http://127.0.0.1:${server.port})`)
