/* Ortho Real-Time WebGL 3D Architectural Viewer (Zero Dependencies, Offline-First)
 * Parses Binary glTF 2.0 (.GLB) generated directly by Blood Wasm (crates/ortho_export/mesh3d.blood).
 * Supports 360-degree Orbit, Floor/Roof Cutaway, Real-Time Tropical Sun Lighting, and First-Person WASD Walkthrough.
 */

interface GlbPrim {
  posBuf: WebGLBuffer
  normBuf: WebGLBuffer
  idxBuf: WebGLBuffer
  idxCount: number
  matIndex: number
  color: [number, number, number, number]
  isTransparent: boolean
  isRoof: boolean
}

const VS_SRC = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  uniform mat4 uMvp;
  varying vec3 vWorldPos;
  varying vec3 vNorm;
  void main() {
    vWorldPos = aPos;
    vNorm = aNorm;
    gl_Position = uMvp * vec4(aPos, 1.0);
  }
`

const FS_SRC = `
  precision mediump float;
  uniform vec4 uColor;
  uniform vec3 uSunDir;
  uniform float uClipY;
  uniform float uDarkMode;
  varying vec3 vWorldPos;
  varying vec3 vNorm;
  void main() {
    if (vWorldPos.y > uClipY) discard;
    vec3 n = normalize(vNorm);
    vec3 l = normalize(uSunDir);
    float ndl = max(dot(n, l), 0.0);
    float bounce = max(dot(n, normalize(vec3(-l.x, 0.35, -l.z))), 0.0) * 0.18;
    float hemi = 0.5 + 0.5 * n.y;
    vec3 skyCol = uDarkMode > 0.5 ? vec3(0.54, 0.58, 0.65) : vec3(0.76, 0.78, 0.82);
    vec3 groundCol = uDarkMode > 0.5 ? vec3(0.26, 0.28, 0.31) : vec3(0.52, 0.51, 0.48);
    vec3 ambient = mix(groundCol, skyCol, hemi) * 0.78;
    vec3 sunCol = vec3(1.0, 0.97, 0.91) * (ndl * 0.52 + bounce);
    float ao = 0.90 + 0.10 * clamp(vWorldPos.y * 0.5, 0.0, 1.0);
    vec3 lit = clamp(uColor.rgb * (ambient + sunCol) * ao, 0.0, 1.0);
    gl_FragColor = vec4(lit, uColor.a);
  }
`

const LINE_VS = `
  attribute vec3 aPos;
  uniform mat4 uMvp;
  void main() {
    gl_Position = uMvp * vec4(aPos, 1.0);
  }
`

const LINE_FS = `
  precision mediump float;
  uniform vec4 uColor;
  void main() {
    gl_FragColor = uColor;
  }
`

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || "WebGL shader compile failed")
  }
  return sh
}

function linkProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const prog = gl.createProgram()!
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc))
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || "WebGL program link failed")
  }
  return prog
}

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2)
  const nf = 1 / (near - far)
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ])
}

function mat4LookAt(eye: [number, number, number], target: [number, number, number], up: [number, number, number]): Float32Array {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2]
  let len = Math.hypot(zx, zy, zz) || 1
  zx /= len; zy /= len; zz /= len

  let xx = up[1] * zz - up[2] * zy
  let xy = up[2] * zx - up[0] * zz
  let xz = up[0] * zy - up[1] * zx
  len = Math.hypot(xx, xy, xz) || 1
  xx /= len; xy /= len; xz /= len

  const yx = zy * xz - zz * xy
  const yy = zz * xx - zx * xz
  const yz = zx * xy - zy * xx

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ])
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3]
    }
  }
  return o
}

export class OrthoViewer3D {
  private canvas: HTMLCanvasElement
  private gl: WebGLRenderingContext | null = null
  private meshProg: WebGLProgram | null = null
  private lineProg: WebGLProgram | null = null
  private prims: GlbPrim[] = []
  private gridBuf: WebGLBuffer | null = null
  private gridVertCount = 0
  private supportsUint32 = false

  // Bounding box of current GLB in meters (Y-up)
  private center: [number, number, number] = [3, 1.8, -6]
  private radius = 9
  private maxY = 5

  // Orbit camera state
  public mode: "orbit" | "walk" = "orbit"
  public showRoof = true
  public cutawayLevel = 0 // 0 = full height, 1 = Lantai 1 cutaway (2.4m), 2 = Lantai 2 cutaway (5.6m)
  public sunHour = 9.5
  public northDeg = 0
  public darkMode = false

  private yaw = 0.58
  private pitch = 0.40
  private dist = 15.5
  private target: [number, number, number] = [3, 1.6, -6]

  // First-person walkthrough camera state
  private walkPos: [number, number, number] = [3.5, 1.65, -2.5]
  private walkYaw = 0.0 // 0 faces -Z (into the house from south front)
  private walkPitch = -0.04
  private keysHeld = new Set<string>()
  private animFrame: number | null = null
  private lastTick = 0

  private dragging = false
  private panning = false
  private lastMouse = { x: 0, y: 0 }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl =
      (canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true }) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true }) as WebGLRenderingContext | null)
    if (!gl) return
    this.gl = gl
    this.supportsUint32 =
      typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext
        ? true
        : Boolean(gl.getExtension("OES_element_index_uint"))
    this.meshProg = linkProgram(gl, VS_SRC, FS_SRC)
    this.lineProg = linkProgram(gl, LINE_VS, LINE_FS)
    this.bindInput()
  }

  public isAvailable(): boolean {
    return this.gl !== null
  }

  public loadGlb(glb: Uint8Array, lotWidthM: number, lotDepthM: number) {
    const gl = this.gl
    if (!gl || glb.length < 28) return

    // Free old GPU buffers
    for (const p of this.prims) {
      gl.deleteBuffer(p.posBuf)
      gl.deleteBuffer(p.normBuf)
      gl.deleteBuffer(p.idxBuf)
    }
    this.prims = []

    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
    const jsonLen = dv.getUint32(12, true)
    const jsonStr = new TextDecoder().decode(glb.subarray(20, 20 + jsonLen))
    const gltf = JSON.parse(jsonStr)
    const binHeaderOff = 20 + jsonLen
    const binStart = binHeaderOff + 8
    const binBytes = glb.subarray(binStart)

    let minX = Infinity, maxX = -Infinity
    let minY = Infinity, maxY = -Infinity
    let minZ = Infinity, maxZ = -Infinity

    const meshPrims = gltf.meshes?.[0]?.primitives ?? []
    for (const pr of meshPrims) {
      const posAcc = gltf.accessors[pr.attributes.POSITION]
      const normAcc = gltf.accessors[pr.attributes.NORMAL]
      const idxAcc = gltf.accessors[pr.indices]
      const posBv = gltf.bufferViews[posAcc.bufferView]
      const normBv = gltf.bufferViews[normAcc.bufferView]
      const idxBv = gltf.bufferViews[idxAcc.bufferView]

      const posData = binBytes.slice(posBv.byteOffset, posBv.byteOffset + posBv.byteLength)
      const normData = binBytes.slice(normBv.byteOffset, normBv.byteOffset + normBv.byteLength)
      const rawIdx32 = new Uint32Array(
        binBytes.buffer,
        binBytes.byteOffset + idxBv.byteOffset,
        idxAcc.count
      )

      if (posAcc.min && posAcc.max) {
        minX = Math.min(minX, posAcc.min[0]); maxX = Math.max(maxX, posAcc.max[0])
        minY = Math.min(minY, posAcc.min[1]); maxY = Math.max(maxY, posAcc.max[1])
        minZ = Math.min(minZ, posAcc.min[2]); maxZ = Math.max(maxZ, posAcc.max[2])
      }

      const posBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
      gl.bufferData(gl.ARRAY_BUFFER, posData, gl.STATIC_DRAW)

      const normBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf)
      gl.bufferData(gl.ARRAY_BUFFER, normData, gl.STATIC_DRAW)

      const idxBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
      if (this.supportsUint32) {
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rawIdx32.slice(), gl.STATIC_DRAW)
      } else {
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(rawIdx32), gl.STATIC_DRAW)
      }

      const matIdx = pr.material ?? 0
      const mat = gltf.materials?.[matIdx]
      const cf = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.85, 0.85, 0.85, 1.0]
      this.prims.push({
        posBuf,
        normBuf,
        idxBuf,
        idxCount: idxAcc.count,
        matIndex: matIdx,
        color: [cf[0], cf[1], cf[2], cf[3]],
        isTransparent: mat?.alphaMode === "BLEND" || cf[3] < 0.99,
        isRoof: mat?.name === "Roof" || matIdx === 4,
      })
    }

    if (Number.isFinite(minX)) {
      this.center = [(minX + maxX) * 0.5, (minY + maxY) * 0.42, (minZ + maxZ) * 0.5]
      this.radius = Math.max(4, Math.hypot(maxX - minX, maxZ - minZ) * 0.65)
      this.maxY = Math.max(3.5, maxY)
      this.target = [...this.center]
      this.dist = Math.max(10, this.radius * 2.15)
      // Place walkthrough start right outside front facade looking into the house
      this.walkPos = [(minX + maxX) * 0.5, 1.65, maxZ + 2.2]
      this.walkYaw = 0
      this.walkPitch = -0.05
    }

    this.buildGroundGrid(lotWidthM, lotDepthM)
    this.render()
  }

  private buildGroundGrid(lotW: number, lotD: number) {
    const gl = this.gl
    if (!gl) return
    if (this.gridBuf) gl.deleteBuffer(this.gridBuf)
    const pad = 4
    const x0 = -pad, x1 = Math.max(6, Math.ceil(lotW)) + pad
    const z0 = -Math.max(8, Math.ceil(lotD)) - pad, z1 = pad
    const pts: number[] = []
    for (let x = x0; x <= x1; x++) {
      pts.push(x, -0.015, z0, x, -0.015, z1)
    }
    for (let z = z0; z <= z1; z++) {
      pts.push(x0, -0.015, z, x1, -0.015, z)
    }
    this.gridVertCount = pts.length / 3
    this.gridBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gridBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW)
  }

  public setMode(next: "orbit" | "walk") {
    this.mode = next
    this.keysHeld.clear()
    if (next === "walk") {
      this.startLoop()
    } else {
      this.stopLoop()
    }
    this.render()
  }

  public resetCamera() {
    this.target = [...this.center]
    this.yaw = 0.58
    this.pitch = 0.40
    this.dist = Math.max(10, this.radius * 2.15)
    this.walkPos = [this.center[0], 1.65, 1.5]
    this.walkYaw = 0
    this.walkPitch = -0.04
    this.render()
  }

  public handleKeyDown(key: string): boolean {
    if (this.mode !== "walk") return false
    const k = key.toLowerCase()
    if (["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
      this.keysHeld.add(k)
      this.startLoop()
      return true
    }
    return false
  }

  public handleKeyUp(key: string) {
    this.keysHeld.delete(key.toLowerCase())
  }

  public stopLoop() {
    if (this.animFrame !== null) {
      cancelAnimationFrame(this.animFrame)
      this.animFrame = null
    }
  }

  private startLoop() {
    if (this.animFrame !== null) return
    this.lastTick = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.08, (now - this.lastTick) / 1000)
      this.lastTick = now
      if (this.mode === "walk" && this.keysHeld.size > 0) {
        const speed = 3.6 * dt
        const fx = Math.sin(this.walkYaw), fz = -Math.cos(this.walkYaw)
        const rx = Math.cos(this.walkYaw), rz = Math.sin(this.walkYaw)
        if (this.keysHeld.has("w") || this.keysHeld.has("arrowup")) {
          this.walkPos[0] += fx * speed; this.walkPos[2] += fz * speed
        }
        if (this.keysHeld.has("s") || this.keysHeld.has("arrowdown")) {
          this.walkPos[0] -= fx * speed; this.walkPos[2] -= fz * speed
        }
        if (this.keysHeld.has("d") || this.keysHeld.has("arrowright")) {
          this.walkPos[0] += rx * speed; this.walkPos[2] += rz * speed
        }
        if (this.keysHeld.has("a") || this.keysHeld.has("arrowleft")) {
          this.walkPos[0] -= rx * speed; this.walkPos[2] -= rz * speed
        }
        if (this.keysHeld.has("e")) this.walkPos[1] = Math.min(8.5, this.walkPos[1] + speed * 0.8)
        if (this.keysHeld.has("q")) this.walkPos[1] = Math.max(0.6, this.walkPos[1] - speed * 0.8)
        this.render()
      }
      if (this.mode === "walk") {
        this.animFrame = requestAnimationFrame(step)
      } else {
        this.animFrame = null
      }
    }
    this.animFrame = requestAnimationFrame(step)
  }

  private bindInput() {
    this.canvas.addEventListener("contextmenu", e => e.preventDefault())
    this.canvas.addEventListener("mousedown", e => {
      if (e.button === 0) this.dragging = true
      else if (e.button === 1 || e.button === 2) this.panning = true
      this.lastMouse = { x: e.clientX, y: e.clientY }
    })
    window.addEventListener("mousemove", e => {
      if (!this.dragging && !this.panning) return
      const dx = e.clientX - this.lastMouse.x
      const dy = e.clientY - this.lastMouse.y
      this.lastMouse = { x: e.clientX, y: e.clientY }
      if (this.mode === "walk" && this.dragging) {
        this.walkYaw += dx * 0.0055
        this.walkPitch = Math.max(-1.1, Math.min(1.1, this.walkPitch - dy * 0.0045))
      } else if (this.dragging) {
        this.yaw -= dx * 0.007
        this.pitch = Math.max(0.06, Math.min(1.42, this.pitch + dy * 0.006))
      } else if (this.panning) {
        const panScale = this.dist * 0.0014
        const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw)
        this.target[0] -= rx * dx * panScale
        this.target[2] -= rz * dx * panScale
        this.target[1] += dy * panScale
      }
      this.render()
    })
    window.addEventListener("mouseup", () => {
      this.dragging = false
      this.panning = false
    })
    this.canvas.addEventListener("wheel", e => {
      e.preventDefault()
      if (this.mode === "walk") {
        const step = e.deltaY < 0 ? 0.65 : -0.65
        this.walkPos[0] += Math.sin(this.walkYaw) * step
        this.walkPos[2] -= Math.cos(this.walkYaw) * step
      } else {
        this.dist = Math.max(3.5, Math.min(48, this.dist * (e.deltaY < 0 ? 0.9 : 1.11)))
      }
      this.render()
    }, { passive: false })
  }

  public getStatusText(): string {
    if (this.mode === "walk") {
      return `WALKTHROUGH · Tinggi ${this.walkPos[1].toFixed(2)}m · WASD/Panah jalan · Q/E naik-turun · Drag lihat 360°`
    }
    const cutLbl = this.cutawayLevel === 1 ? "Potong Lt.1" : this.cutawayLevel === 2 ? "Potong Lt.2" : this.showRoof ? "Penuh" : "Tanpa Atap"
    return `3D WEBGL (${cutLbl}) · Drag orbit 360° · Scroll zoom · Klik kanan geser`
  }

  public render() {
    const gl = this.gl
    if (!gl || !this.meshProg || !this.lineProg) return
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(rect.width * dpr)
    const h = Math.round(rect.height * dpr)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }

    gl.viewport(0, 0, w, h)
    if (this.darkMode) {
      gl.clearColor(0.08, 0.086, 0.095, 1.0)
    } else {
      gl.clearColor(0.955, 0.955, 0.938, 1.0)
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)

    const proj = mat4Perspective((46 * Math.PI) / 180, w / Math.max(1, h), 0.12, 160)
    let view: Float32Array
    if (this.mode === "walk") {
      const lookX = this.walkPos[0] + Math.sin(this.walkYaw) * Math.cos(this.walkPitch)
      const lookY = this.walkPos[1] + Math.sin(this.walkPitch)
      const lookZ = this.walkPos[2] - Math.cos(this.walkYaw) * Math.cos(this.walkPitch)
      view = mat4LookAt(this.walkPos, [lookX, lookY, lookZ], [0, 1, 0])
    } else {
      const ex = this.target[0] + this.dist * Math.cos(this.pitch) * Math.sin(this.yaw)
      const ey = this.target[1] + this.dist * Math.sin(this.pitch)
      const ez = this.target[2] + this.dist * Math.cos(this.pitch) * Math.cos(this.yaw)
      view = mat4LookAt([ex, ey, ez], this.target, [0, 1, 0])
    }
    const mvp = mat4Mul(proj, view)

    // 1. Draw architectural 1m ground grid
    if (this.gridBuf && this.gridVertCount > 0) {
      gl.useProgram(this.lineProg)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.lineProg, "uMvp"), false, mvp)
      const gc = this.darkMode ? [0.32, 0.34, 0.38, 0.55] : [0.76, 0.76, 0.72, 0.85]
      gl.uniform4f(gl.getUniformLocation(this.lineProg, "uColor"), gc[0], gc[1], gc[2], gc[3])
      const locPos = gl.getAttribLocation(this.lineProg, "aPos")
      gl.bindBuffer(gl.ARRAY_BUFFER, this.gridBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.LINES, 0, this.gridVertCount)
    }

    // 2. Compute tropical sun vector from sunHour (07:00-17:00) & northDeg
    const sunT = ((this.sunHour - 6) / 12) * Math.PI
    const elev = Math.max(0.25, Math.sin(sunT) * 1.18)
    const azim = Math.cos(sunT) * 1.35 + (this.northDeg * Math.PI) / 180
    const sunX = Math.cos(elev) * Math.sin(azim)
    const sunY = Math.sin(elev)
    const sunZ = Math.cos(elev) * Math.cos(azim)

    const clipY = this.cutawayLevel === 1 ? 2.45 : this.cutawayLevel === 2 ? 5.65 : 99.0

    gl.useProgram(this.meshProg)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.meshProg, "uMvp"), false, mvp)
    gl.uniform3f(gl.getUniformLocation(this.meshProg, "uSunDir"), sunX, sunY, sunZ)
    gl.uniform1f(gl.getUniformLocation(this.meshProg, "uClipY"), clipY)
    gl.uniform1f(gl.getUniformLocation(this.meshProg, "uDarkMode"), this.darkMode ? 1.0 : 0.0)

    const locPos = gl.getAttribLocation(this.meshProg, "aPos")
    const locNorm = gl.getAttribLocation(this.meshProg, "aNorm")
    const uColor = gl.getUniformLocation(this.meshProg, "uColor")
    const idxType = this.supportsUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT

    const drawPrim = (p: GlbPrim) => {
      if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0)) return
      gl.uniform4f(uColor, p.color[0], p.color[1], p.color[2], p.color[3])
      gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)

      gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
      gl.enableVertexAttribArray(locNorm)
      gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
      gl.drawElements(gl.TRIANGLES, p.idxCount, idxType, 0)
    }

    // Pass A: Opaque architecture (walls, columns, slabs, roof)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    for (const p of this.prims) {
      if (!p.isTransparent) drawPrim(p)
    }

    // Pass B: Semi-transparent architectural glass windows
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    for (const p of this.prims) {
      if (p.isTransparent) drawPrim(p)
    }
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
}
