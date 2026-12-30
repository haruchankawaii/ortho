/* Ortho Photorealistic Lightweight WebGL PBR Architectural Engine (Zero Dependencies, Offline-First)
 * Parses Binary glTF 2.0 (.GLB) generated directly by Blood Wasm (crates/ortho_export/mesh3d.blood).
 * Features:
 *   - 2048x2048 RGBA-Packed Directional Sun Shadow Map with 9-Tap PCF Soft Shadows (auto-cached!)
 *   - Physical Sky Dome with Rayleigh/Mie Sunrise/Noon/Sunset/Night atmosphere & Solar Disc
 *   - Cook-Torrance GGX Microfacet PBR + Zero-Download Procedural Surface Materials (Granit 60x60 + grout,
 *     Plaster Stucco, Teak Wood Grain, Corrugated Genteng Roof, Running-Bond Brick, Andesite Stone, Lawn)
 *   - Physical Fresnel Reflective Glass + ACES Filmic Tone Mapping
 *   - Real-Time Night MEP Point Lights (up to 12 warm interior LightPoints) + 1-Click HD Photo Render
 *   - 360-degree Orbit, Floor/Roof Cutaway, Camera Presets & First-Person WASD Walkthrough
 */

interface GlbPrim {
  posBuf: WebGLBuffer
  normBuf: WebGLBuffer
  idxBuf: WebGLBuffer
  idxCount: number
  idxType: number
  matIndex: number
  color: [number, number, number, number]
  metallic: number
  roughness: number
  isTransparent: boolean
  isRoof: boolean
  isLawn: boolean
  isEnvContext: boolean
  xrayLayer?: "struct" | "water" | "electric"
  xrayTier?: "foundation" | "frame" | "truss"
  edgeBuf?: WebGLBuffer | null
  edgeVertCount?: number
}

export interface AssetInstance3D {
  fixtureId: number
  assetId: string
  url: string
  x_m: number
  y_m: number
  z_m: number
  rot_rad: number
  sx: number
  sy: number
  sz: number
}

export interface FootprintOverlay3D {
  x_m: number
  y_m: number
  z_m: number
  w_m: number
  d_m: number
  h_m: number
  rot_rad: number
  state: "occupied" | "valid" | "blocked" | "selected"
}

export interface FlyTourWaypoint {
  label: string
  eye: [number, number, number]
  lookAt: [number, number, number]
}

export interface InteractiveDoor3D {
  openingId: number
  floorIdx: number
  code: string
  kind: "single" | "double" | "sliding"
  hx: number
  hy: number
  hz: number
  ux: number
  uz: number
  widthM: number
  heightM: number
  swingSign: number
  openFrac: number
  targetOpen: number
  manualLock?: boolean
}

export interface StairRamp3D {
  cx_m: number
  cz_m: number
  ux: number
  uz: number
  vx: number
  vz: number
  halfW_m: number
  halfD_m: number
  yLow_m: number
  yHigh_m: number
}

export interface WalkWallCollider3D {
  floorIdx: number
  yMin_m: number
  yMax_m: number
  ax_m: number
  az_m: number
  bx_m: number
  bz_m: number
  halfT_m: number
  openings: { s0_m: number; s1_m: number; passable: boolean; openingId: number }[]
}

export interface PointLight3D {
  x: number
  y: number
  z: number
}

const SHADOW_SIZE = 2048

const POST_VS = `
  attribute vec2 aQuad;
  varying vec2 vUv;
  void main() {
    vUv = aQuad * 0.5 + 0.5;
    gl_Position = vec4(aQuad, 0.0, 1.0);
  }
`

const OVERLAY_VS = `
  attribute vec3 aPos;
  uniform mat4 uModel;
  uniform mat4 uMvp;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = uMvp * wp;
  }
`

const OVERLAY_FS = `
  precision highp float;
  uniform vec4 uColor;
  uniform vec3 uClipBox;
  uniform vec3 uClipMin;
  varying vec3 vWorldPos;
  void main() {
    if (vWorldPos.y > uClipBox.y || vWorldPos.x > uClipBox.x || vWorldPos.z < -uClipBox.z) discard;
    if (vWorldPos.y < uClipMin.y || vWorldPos.x < uClipMin.x || vWorldPos.z > -uClipMin.z) discard;
    gl_FragColor = uColor;
  }
`

const POST_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSceneTex;
  uniform vec2 uTexel;
  uniform float uNightMix;
  uniform float uFxEnabled;

  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  // Fast Architectural FXAA 3.11 edge smoothing (eliminates jagged mullions, railings & eaves on FBO pass #122)
  vec3 sampleFxaa(vec2 uv) {
    vec3 rgbM = texture2D(uSceneTex, uv).rgb;
    vec3 rgbN = texture2D(uSceneTex, uv + vec2(0.0, -uTexel.y)).rgb;
    vec3 rgbS = texture2D(uSceneTex, uv + vec2(0.0, uTexel.y)).rgb;
    vec3 rgbW = texture2D(uSceneTex, uv + vec2(-uTexel.x, 0.0)).rgb;
    vec3 rgbE = texture2D(uSceneTex, uv + vec2(uTexel.x, 0.0)).rgb;

    float lM = luma(rgbM);
    float lN = luma(rgbN);
    float lS = luma(rgbS);
    float lW = luma(rgbW);
    float lE = luma(rgbE);
    float lMin = min(lM, min(min(lN, lS), min(lW, lE)));
    float lMax = max(lM, max(max(lN, lS), max(lW, lE)));
    float lRange = lMax - lMin;
    if (lRange < max(0.0312, lMax * 0.125)) return rgbM;

    float lNW = luma(texture2D(uSceneTex, uv + vec2(-uTexel.x, -uTexel.y)).rgb);
    float lNE = luma(texture2D(uSceneTex, uv + vec2(uTexel.x, -uTexel.y)).rgb);
    float lSW = luma(texture2D(uSceneTex, uv + vec2(-uTexel.x, uTexel.y)).rgb);
    float lSE = luma(texture2D(uSceneTex, uv + vec2(uTexel.x, uTexel.y)).rgb);

    vec2 dir;
    dir.x = -((lNW + lNE) - (lSW + lSE));
    dir.y =  ((lNW + lSW) - (lNE + lSE));
    float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-6.0), vec2(6.0)) * uTexel;

    vec3 rgbA = 0.5 * (
      texture2D(uSceneTex, uv + dir * (1.0 / 3.0 - 0.5)).rgb +
      texture2D(uSceneTex, uv + dir * (2.0 / 3.0 - 0.5)).rgb
    );
    vec3 rgbB = rgbA * 0.5 + 0.25 * (
      texture2D(uSceneTex, uv + dir * -0.5).rgb +
      texture2D(uSceneTex, uv + dir * 0.5).rgb
    );
    float lB = luma(rgbB);
    return (lB < lMin || lB > lMax) ? rgbA : rgbB;
  }

  void main() {
    vec3 rawCenter = texture2D(uSceneTex, vUv).rgb;
    if (uFxEnabled < 0.5) {
      gl_FragColor = vec4(rawCenter, 1.0);
      return;
    }

    vec3 center = sampleFxaa(vUv);

    // 1. Screen-Space Architectural Cavity & Micro-Contact AO (8-tap bilateral)
    float cL = luma(center);
    float occ = 0.0;
    vec3 bloom = vec3(0.0);
    float bloomW = 0.0;
    vec3 blur4 = vec3(0.0);

    // 8 golden-angle directions for smooth isotropic contact AO & physically restrained Bloom
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.78539816;
      vec2 dir = vec2(cos(ang), sin(ang));

      // Tight crevice AO tap (1.8 px) for crisp furniture-floor & wall-corner grounding (#081)
      vec3 s1 = texture2D(uSceneTex, vUv + dir * uTexel * 1.8).rgb;
      if (i == 0 || i == 2 || i == 4 || i == 6) blur4 += s1;
      float d1 = luma(s1) - cL;
      occ += clamp(d1 * 1.60, 0.0, 0.38);

      // Medium architectural corner AO tap (4.5 px)
      vec3 s2 = texture2D(uSceneTex, vUv + dir * uTexel * 4.5).rgb;
      float d2 = luma(s2) - cL;
      occ += clamp(d2 * 0.92, 0.0, 0.25);

      // Restrained highlight-only Bloom taps (strictly targeting emissive lamps/LEDs > 0.87..0.95, never blowing out white walls!)
      vec3 b1 = texture2D(uSceneTex, vUv + dir * uTexel * 5.0).rgb;
      vec3 b2 = texture2D(uSceneTex, vUv + dir * uTexel * 10.5).rgb;
      float th = mix(0.955, 0.87, uNightMix);
      float k1 = smoothstep(th, 1.0, luma(b1));
      float k2 = smoothstep(th, 1.0, luma(b2));
      vec3 e1 = max(b1 - vec3(th), vec3(0.0)) * k1;
      vec3 e2 = max(b2 - vec3(th), vec3(0.0)) * k2;
      float warm1 = clamp(b1.r - b1.b * 0.65, 0.0, 1.0);
      float warm2 = clamp(b2.r - b2.b * 0.65, 0.0, 1.0);
      bloom += e1 * (1.0 + warm1 * uNightMix * 0.55) + e2 * (0.55 + warm2 * uNightMix * 0.45);
      bloomW += 1.55;
    }

    // Protect bright sky gradient from AO darkening & sharpening
    float skyMask = smoothstep(0.94, 0.66, vUv.y);
    float ao = 1.0 - clamp(occ * 0.24 * skyMask, 0.0, 0.34);

    // Subtle non-ringing architectural clarity micro-sharpening after FXAA (#122)
    vec3 detail = clamp(center - blur4 * 0.25, vec3(-0.08), vec3(0.08));
    vec3 outCol = (center + detail * (0.14 * skyMask)) * ao;

    float bloomGain = mix(0.08, 0.24, uNightMix);
    outCol += (bloom / max(bloomW, 1.0)) * bloomGain;
    // Soft highlight shoulder prevents white blowout on sunlit walls & white sofas when idle vs moving
    outCol = outCol / (vec3(1.0) + max(outCol - vec3(0.92), vec3(0.0)) * 0.65);

    // Subtle editorial lens vignette (keeps architectural center crisp & focused)
    vec2 dv = vUv - vec2(0.5);
    float vig = 1.0 - dot(dv, dv) * 0.09;
    outCol *= vig;

    gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
  }
`

const SKY_VS = `
  attribute vec2 aQuad;
  varying vec2 vUv;
  void main() {
    vUv = aQuad;
    gl_Position = vec4(aQuad, 0.9999, 1.0);
  }
`

const SKY_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uCamFwd;
  uniform vec3 uCamRight;
  uniform vec3 uCamUp;
  uniform float uTanHalfFov;
  uniform float uAspect;
  uniform vec3 uSunDir;
  uniform float uNightMix;
  uniform float uDarkMode;
  uniform float uStudioMode;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  float shash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }
  float snoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(shash(i), shash(i + vec2(1.0, 0.0)), f.x),
               mix(shash(i + vec2(0.0, 1.0)), shash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float cloudFbm(vec2 p) {
    return snoise(p) * 0.55 + snoise(p * 2.13 + vec2(3.7, 1.4)) * 0.30 + snoise(p * 4.41 - vec2(1.2, 5.1)) * 0.15;
  }

  void main() {
    vec3 rd = normalize(uCamFwd + vUv.x * uAspect * uTanHalfFov * uCamRight + vUv.y * uTanHalfFov * uCamUp);
    if (uStudioMode > 0.5) {
      float t = clamp(rd.y * 0.8 + 0.35, 0.0, 1.0);
      vec3 topC = uDarkMode > 0.5 ? vec3(0.11, 0.12, 0.14) : vec3(0.92, 0.92, 0.90);
      vec3 botC = uDarkMode > 0.5 ? vec3(0.16, 0.17, 0.19) : vec3(0.98, 0.98, 0.96);
      gl_FragColor = vec4(mix(botC, topC, t), 1.0);
      return;
    }
    float up = clamp(rd.y, 0.0, 1.0);
    vec3 sunD = normalize(uSunDir);
    float sunElev = clamp(sunD.y, -0.2, 1.0);
    float golden = clamp(1.0 - abs(sunElev - 0.16) * 3.4, 0.0, 1.0) * (1.0 - uNightMix);

    vec3 dayZenith = vec3(0.10, 0.36, 0.82);
    vec3 dayHorizon = vec3(0.68, 0.83, 0.96);
    vec3 goldHorizon = vec3(1.00, 0.65, 0.38);
    vec3 nightZenith = vec3(0.014, 0.024, 0.055);
    vec3 nightHorizon = vec3(0.05, 0.075, 0.13);

    vec3 zenith = mix(dayZenith, nightZenith, uNightMix);
    vec3 horizon = mix(mix(dayHorizon, goldHorizon, golden * 0.72), nightHorizon, uNightMix);
    if (uDarkMode > 0.5 && uNightMix < 0.5) {
      zenith *= 0.48;
      horizon *= 0.46;
    }

    vec3 sky = mix(horizon, zenith, pow(up, 0.52));

    // Soft realistic high-altitude tropical sky clouds (zero downloads!)
    if (rd.y > 0.03) {
      vec2 cuv = rd.xz / (rd.y + 0.18) * 0.62 + vec2(0.45, -0.25);
      float c = smoothstep(0.46, 0.80, cloudFbm(cuv)) * smoothstep(0.03, 0.24, rd.y);
      vec3 cDay = mix(vec3(0.97, 0.98, 1.0), vec3(1.0, 0.82, 0.62), golden * 0.75);
      vec3 cCol = mix(cDay, vec3(0.08, 0.11, 0.18), uNightMix);
      if (uDarkMode > 0.5 && uNightMix < 0.5) cCol *= 0.52;
      sky = mix(sky, cCol, c * (0.48 * (1.0 - uNightMix * 0.65)));
    }

    float sdot = max(dot(rd, sunD), 0.0);
    float dayVis = clamp(1.0 - uNightMix * 1.4, 0.0, 1.0);
    vec3 sunTint = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.64, 0.30), golden);
    sky += sunTint * pow(sdot, 14.0) * 0.26 * dayVis;
    sky += sunTint * smoothstep(0.9988, 0.9996, sdot) * 4.2 * dayVis;

    if (rd.y < 0.0) {
      vec3 gCol = mix(vec3(0.42, 0.50, 0.36), vec3(0.03, 0.04, 0.06), max(uNightMix, uDarkMode * 0.75));
      sky = mix(horizon, gCol, clamp(-rd.y * 6.0, 0.0, 1.0));
    }

    vec3 mapped = pow(aces(sky), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mapped, 1.0);
  }
`

const SHADOW_VS = `
  attribute vec3 aPos;
  uniform mat4 uModel;
  uniform mat4 uLightMvp;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = uLightMvp * wp;
  }
`

const SHADOW_FS = `
  precision highp float;
  uniform vec3 uClipBox;
  uniform vec3 uClipMin;
  varying vec3 vWorldPos;

  vec4 packDepth(float d) {
    const vec4 bitShift = vec4(1.0, 255.0, 65025.0, 16581375.0);
    const vec4 bitMask = vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
    vec4 res = fract(d * bitShift);
    res -= res.yzww * bitMask;
    return res;
  }

  void main() {
    if (vWorldPos.y > uClipBox.y || vWorldPos.x > uClipBox.x || vWorldPos.z < -uClipBox.z) discard;
    if (vWorldPos.y < uClipMin.y || vWorldPos.x < uClipMin.x || vWorldPos.z > -uClipMin.z) discard;
    gl_FragColor = packDepth(gl_FragCoord.z);
  }
`

const PBR_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  uniform mat4 uModel;
  uniform mat3 uNormalMat;
  uniform mat4 uMvp;
  uniform mat4 uLightMvp;
  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec4 vLightPos;
  void main() {
    vec4 wp = uModel * vec4(aPos, 1.0);
    vec3 wn = normalize(uNormalMat * aNorm);
    vWorldPos = wp.xyz;
    vNorm = wn;
    // Normal-offset shadow bias prevents interior shadow acne without peter-panning (#122)
    vLightPos = uLightMvp * vec4(wp.xyz + wn * 0.022, 1.0);
    gl_Position = uMvp * wp;
  }
`

// WebGL2 Hardware-Instanced Vertex Shader for sculpted 3D barrel genteng roof tiles (1 draw call! #122)
const TILE_INST_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec4 aInstR;
  attribute vec4 aInstN;
  attribute vec4 aInstS;
  attribute vec4 aInstP;
  uniform mat4 uMvp;
  uniform mat4 uLightMvp;
  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec4 vLightPos;
  void main() {
    vec3 lp = aPos * vec3(aInstR.w, aInstN.w, aInstS.w);
    vec3 worldP = aInstP.xyz + aInstR.xyz * lp.x + aInstN.xyz * lp.y + aInstS.xyz * lp.z;
    vec3 worldN = normalize(aInstR.xyz * aNorm.x + aInstN.xyz * aNorm.y + aInstS.xyz * aNorm.z);
    vWorldPos = worldP;
    vNorm = worldN;
    vLightPos = uLightMvp * vec4(worldP + worldN * 0.018, 1.0);
    gl_Position = uMvp * vec4(worldP, 1.0);
  }
`

const PBR_FS = `
  precision highp float;
  uniform vec4 uColor;
  uniform float uMetallic;
  uniform float uRoughness;
  uniform float uMatId;
  uniform vec3 uCamPos;
  uniform vec3 uSunDir;
  uniform float uNightMix;
  uniform vec3 uClipBox;
  uniform vec3 uClipMin;
  uniform float uDarkMode;
  uniform float uStudioMode;
  uniform float uClayMode;
  uniform float uCeilingMode;
  uniform float uGableStyle;
  uniform float uTime;
  uniform sampler2D uShadowMap;
  uniform float uShadowEnabled;
  uniform vec3 uPointLights[12];
  uniform int uPointLightCount;
  uniform float uLightBoost;
  uniform vec3 uLampTint;
  uniform float uFastMotion;
  uniform sampler2D uCustomWallTex;
  uniform float uCustomWallTexOn;
  uniform sampler2D uCustomFloorTex;
  uniform float uCustomFloorTexOn;
  uniform float uCustomTexScale;

  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec4 vLightPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float unpackDepth(vec4 rgba) {
    const vec4 bitUnshift = vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0);
    return dot(rgba, bitUnshift);
  }

  float calcShadow(vec4 lp, float ndl) {
    if (uShadowEnabled < 0.5 || uNightMix > 0.92) return 1.0;
    vec3 proj = lp.xyz / lp.w * 0.5 + 0.5;
    if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.999) return 1.0;
    float bias = max(0.0014 * (1.0 - ndl), 0.00045);
    if (uFastMotion > 0.5) {
      float closest = unpackDepth(texture2D(uShadowMap, proj.xy));
      return (proj.z - bias <= closest) ? 1.0 : 0.0;
    }
    // Interleaved-Gradient-Noise Rotated 12-Tap Golden-Angle Poisson Disk PCF (smooth natural penumbra, zero grid banding #122)
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float baseAng = ign * 6.2831853;
    float radius = 1.95 / 2048.0;
    float lit = 0.0;
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 12.0) * radius;
      float th = baseAng + fi * 2.3999632;
      vec2 off = vec2(cos(th), sin(th)) * r;
      float closest = unpackDepth(texture2D(uShadowMap, proj.xy + off));
      lit += (proj.z - bias <= closest) ? 1.0 : 0.0;
    }
    return lit / 12.0;
  }

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    if (vWorldPos.y > uClipBox.y || vWorldPos.x > uClipBox.x || vWorldPos.z < -uClipBox.z) discard;
    if (vWorldPos.y < uClipMin.y || vWorldPos.x < uClipMin.x || vWorldPos.z > -uClipMin.z) discard;

    vec3 N = normalize(vNorm);
    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 wp = vWorldPos;

    // Linearize base sRGB color
    vec3 albedo = pow(uColor.rgb, vec3(2.2));
    float rough = clamp(uRoughness, 0.06, 0.98);
    float metal = clamp(uMetallic, 0.0, 1.0);
    float alpha = uColor.a;

    // Triplanar UV coordinates for zero-download procedural architectural PBR textures
    vec2 triUv = abs(N.y) > 0.65 ? wp.xz : (abs(N.x) > 0.55 ? wp.zy : wp.xy);
    int mid = int(uMatId + 0.5);
    if (mid == 16) {
      // Gable / Sopie-Sopie / Parapet Atap: independently switchable paint color OR material texture!
      int gs = int(uGableStyle + 0.5);
      if (gs == 1) mid = 18;
      else if (gs == 2) mid = 9;
      else if (gs == 3) mid = 5;
      else if (gs == 4) mid = 10;
      else mid = 0;
    } else if (mid == 17 || (mid >= 19 && mid < 89)) {
      mid = 0; // WarmCream & custom-painted walls (WallPaint #19+) use stucco plaster shading with exact uColor!
    }

    if (mid == 0) {
      // Walls & Architectural Ceilings (Gypsum Drop Ceiling or Warm Teak Wood Plank Ceiling!)
      if (N.y < -0.65 && wp.y > 2.2 && uCeilingMode > 0.5 && uCeilingMode < 1.5) {
        // Warm Teak Wood Slat Ceiling (RCP Kayu Jati)
        float cg = sin(wp.x * 34.0 + vnoise(wp.xz * 7.5) * 3.6) * 0.5 + 0.5;
        float cp = fract(wp.x * 8.0);
        float cplank = smoothstep(0.0, 0.08, cp) * smoothstep(0.0, 0.08, 1.0 - cp);
        albedo = vec3(0.32, 0.175, 0.088) * mix(0.76, 1.08, cg * 0.55 + 0.45) * mix(0.64, 1.0, cplank);
        rough = mix(0.56, 0.34, cg);
      } else {
        // Fine tactile stucco plaster micro-bump + soft story floor/soffit contact AO (1-tap fast path during Walk motion #100)
        if (uFastMotion > 0.5) {
          albedo *= (N.y < -0.65 ? 1.02 : 0.98);
        } else {
          float g0 = vnoise(triUv * 22.0);
          float gx = vnoise(triUv * 22.0 + vec2(0.08, 0.0)) - g0;
          float gy = vnoise(triUv * 22.0 + vec2(0.0, 0.08)) - g0;
          N = normalize(N + vec3(gx, gy, gx) * 0.14);
          float grain = g0 * 0.04 + vnoise(triUv * 5.5) * 0.03;
          albedo *= (N.y < -0.65 ? 1.02 : (0.96 + grain));
        }
        float storyY = fract(max(wp.y, 0.0) / 3.2);
        float floorAo = mix(0.82, 1.0, smoothstep(0.0, 0.12, storyY));
        float ceilAo = mix(0.88, 1.0, smoothstep(1.0, 0.90, storyY));
        if (uCustomWallTexOn > 0.5 && N.y > -0.65) {
          vec3 wtex = texture2D(uCustomWallTex, triUv * uCustomTexScale).rgb;
          albedo = pow(wtex, vec3(2.2)) * floorAo * ceilAo;
          rough = 0.46;
        } else {
          albedo *= floorAo * ceilAo;
        }
      }
    } else if (mid == 1 || mid == 18) {
      // Architectural Exposed Concrete Piers & Walls: board-formed concrete micro-grain + subtle panel joints
      float c = vnoise(triUv * 14.0) * 0.08 + vnoise(triUv * 3.5) * 0.05;
      float seamY = smoothstep(0.0, 0.025, fract(wp.y / 0.90)) * smoothstep(0.0, 0.025, 1.0 - fract(wp.y / 0.90));
      albedo *= (0.92 + c) * mix(0.84, 1.0, seamY);
      rough = 0.84;
    } else if (mid == 2) {
      // Slabs: underside (N.y < -0.55) is ALWAYS a clean architectural interior CEILING, NEVER bathroom floor tiles!
      if (N.y < -0.55) {
        if (uCeilingMode > 0.5 && uCeilingMode < 1.5) {
          float cg = sin(wp.x * 34.0 + vnoise(wp.xz * 7.5) * 3.6) * 0.5 + 0.5;
          float cp = fract(wp.x * 8.0);
          float cplank = smoothstep(0.0, 0.08, cp) * smoothstep(0.0, 0.08, 1.0 - cp);
          albedo = vec3(0.32, 0.175, 0.088) * mix(0.76, 1.08, cg * 0.55 + 0.45) * mix(0.64, 1.0, cplank);
          rough = mix(0.56, 0.34, cg);
        } else {
          albedo = vec3(0.86, 0.85, 0.82);
          rough = 0.90;
        }
      } else if (uCustomFloorTexOn > 0.5 && N.y > 0.55) {
        vec3 ftex = texture2D(uCustomFloorTex, wp.xz * uCustomTexScale).rgb;
        albedo = pow(ftex, vec3(2.2));
        rough = 0.24;
      } else {
        vec2 tileUv = fract(wp.xz / 0.60);
        float groutX = smoothstep(0.0, 0.018, tileUv.x) * smoothstep(0.0, 0.018, 1.0 - tileUv.x);
        float groutZ = smoothstep(0.0, 0.018, tileUv.y) * smoothstep(0.0, 0.018, 1.0 - tileUv.y);
        float grout = groutX * groutZ;
        float vein = vnoise(wp.xz * 4.5 + vnoise(wp.xz * 2.2) * 1.4);
        albedo *= mix(0.70, 0.94 + vein * 0.10, grout);
        rough = mix(0.76, 0.16, grout);
      }
    } else if (mid == 4) {
      // Roof: sculpted ceramic/metal genteng tile courses with realistic 3D normal bump!
      float rib = sin(wp.x * 28.0);
      float ribSlope = cos(wp.x * 28.0);
      float course = fract(wp.z * 3.0);
      float stepShade = smoothstep(0.0, 0.14, course) * 0.18 + 0.82;
      float tileVar = hash21(vec2(floor(wp.x * 4.45), floor(wp.z * 3.0))) * 0.10;
      albedo *= stepShade * (0.91 + tileVar + rib * 0.05);
      N = normalize(N + vec3(ribSlope * 0.22, 0.0, (course - 0.5) * 0.18));
      rough = 0.44;
    } else if (mid == 5) {
      // Wood: tactile teak wood grain + satin clearcoat + deep plank seam bump
      float g = sin(triUv.x * 32.0 + vnoise(triUv * 8.0) * 4.2) * 0.5 + 0.5;
      float pf = fract(triUv.x * 7.5);
      float plank = smoothstep(0.0, 0.06, pf) * smoothstep(0.0, 0.06, 1.0 - pf);
      albedo *= mix(0.76, 1.08, g * 0.6 + 0.4) * mix(0.70, 1.0, plank);
      N = normalize(N + vec3((pf - 0.5) * (1.0 - plank) * 0.45, 0.0, (g - 0.5) * 0.08));
      rough = mix(0.60, 0.30, g);
    } else if (mid == 7) {
      float wv = (sin(triUv.x * 90.0) * sin(triUv.y * 90.0)) * 0.035;
      albedo *= (0.96 + wv + vnoise(triUv * 8.0) * 0.05);
    } else if (mid == 9) {
      // BrickWall: deeply recessed mortar running-bond terracotta brickwork
      float row = floor(wp.y / 0.072);
      float bx = fract((triUv.x + mod(row, 2.0) * 0.12) / 0.24);
      float by = fract(wp.y / 0.072);
      float mx = smoothstep(0.0, 0.065, bx) * smoothstep(0.0, 0.065, 1.0 - bx);
      float my = smoothstep(0.0, 0.12, by) * smoothstep(0.0, 0.12, 1.0 - by);
      float mortar = mx * my;
      float bvar = hash21(vec2(floor((triUv.x + mod(row, 2.0) * 0.12) / 0.24), row));
      vec3 brickCol = albedo * (0.76 + bvar * 0.42);
      vec3 mortarCol = vec3(0.42, 0.40, 0.37);
      albedo = mix(mortarCol, brickCol, mortar);
      N = normalize(N + vec3((bx - 0.5) * (1.0 - mx) * 0.6, (by - 0.5) * (1.0 - my) * 0.6, 0.0));
      rough = mix(0.95, 0.78, mortar);
    } else if (mid == 10) {
      // StoneWall & Carport Paving: natural cleft andesite stone blocks with relief normals
      if (abs(N.y) > 0.75) {
        vec2 puv = fract(wp.xz / 0.32);
        float pseam = smoothstep(0.0, 0.04, puv.x) * smoothstep(0.0, 0.04, puv.y);
        float pvar = hash21(floor(wp.xz / 0.32));
        albedo *= mix(0.58, 0.85 + pvar * 0.24, pseam) * (0.94 + vnoise(wp.xz * 20.0) * 0.12);
        rough = 0.76;
      } else {
        float row = floor(wp.y / 0.13);
        float sx = fract((triUv.x + mod(row, 2.0) * 0.19) / 0.38);
        float sy = fract(wp.y / 0.13);
        float seam = smoothstep(0.0, 0.045, sx) * smoothstep(0.0, 0.09, sy);
        float svar = hash21(vec2(floor(triUv.x / 0.38), row));
        albedo *= mix(0.50, 0.80 + svar * 0.34, seam) * (0.90 + vnoise(triUv * 26.0) * 0.18);
        N = normalize(N + vec3((sx - 0.5) * (1.0 - seam) * 0.45, (sy - 0.5) * (1.0 - seam) * 0.45, 0.0));
        rough = 0.80;
      }
    } else if (mid == 11) {
      // Rich lush tropical St. Augustine lawn grass (deep natural emerald-olive tones)
      float n1 = vnoise(wp.xz * 0.95);
      float n2 = vnoise(wp.xz * 5.8);
      float blades = vnoise(wp.xz * 26.0);
      vec3 gDark = vec3(0.065, 0.145, 0.038);
      vec3 gLit  = vec3(0.145, 0.255, 0.065);
      albedo = mix(gDark, gLit, n1 * 0.50 + n2 * 0.35 + blades * 0.15);
      rough = 0.94;
    } else if (mid == 12) {
      // Lush multi-tone tropical tree canopy with subsurface sun translucency
      float l1 = vnoise(triUv * 5.5);
      float l2 = vnoise(triUv * 17.0);
      float topSun = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      float sss = pow(max(dot(-V, L), 0.0), 2.5) * (1.0 - uNightMix);
      vec3 fDark = vec3(0.032, 0.095, 0.028);
      vec3 fLit  = vec3(0.115, 0.235, 0.055);
      albedo = mix(fDark, fLit, clamp(l1 * 0.45 + l2 * 0.30 + topSun * 0.35, 0.0, 1.0)) + vec3(0.18, 0.26, 0.04) * sss;
      N = normalize(N + vec3((l2 - 0.5) * 0.38, (l1 - 0.5) * 0.25, (l2 - 0.5) * 0.38));
      rough = 0.80;
    } else if (mid == 13) {
      // Tactile dark road tarmac + crisp procedural white dashed center lane markings!
      float agg = vnoise(wp.xz * 34.0) * 0.12 + vnoise(wp.xz * 3.8) * 0.06;
      albedo = vec3(0.055, 0.058, 0.066) * (0.86 + agg * 1.4);
      float isLane = smoothstep(0.075, 0.055, abs(wp.z - 4.55)) * step(0.55, fract(wp.x / 3.6));
      albedo = mix(albedo, vec3(0.76, 0.75, 0.72), isLane);
      rough = mix(0.78, 0.62, isLane);
    } else if (mid == 14) {
      // Animated Reflective Tropical Swimming Pool Water (ripples, turquoise depth absorption & sky Fresnel!)
      float w1 = sin(wp.x * 6.5 + wp.z * 3.8 + uTime * 2.0) * 0.5 + 0.5;
      float w2 = cos(wp.x * 4.2 - wp.z * 8.4 + uTime * 1.55) * 0.5 + 0.5;
      float nxW = cos(wp.x * 6.5 + wp.z * 3.8 + uTime * 2.0) * 0.08 + sin(wp.z * 11.0 - uTime * 2.4) * 0.05;
      float nzW = -sin(wp.x * 4.2 - wp.z * 8.4 + uTime * 1.55) * 0.08 + cos(wp.x * 9.5 + uTime * 1.9) * 0.05;
      vec3 Nw = normalize(vec3(nxW, 1.0, nzW));
      float ndvW = max(dot(Nw, V), 0.0);
      float fres = 0.12 + 0.84 * pow(1.0 - ndvW, 3.4);
      vec3 Rw = reflect(-V, Nw);
      vec3 skyR = mix(
        mix(vec3(0.66, 0.84, 0.96), vec3(0.14, 0.42, 0.84), clamp(Rw.y * 1.2 + 0.25, 0.0, 1.0)),
        vec3(0.04, 0.08, 0.16),
        uNightMix
      );
      vec3 Hw = normalize(L + V);
      float glint = pow(max(dot(Nw, Hw), 0.0), 220.0) * (1.0 - uNightMix) * 4.5;
      // Subtle turquoise mosaic tile refraction & caustic shimmer
      vec2 mUv = fract(wp.xz * 4.5 + Nw.xz * 0.35);
      float tileGrid = smoothstep(0.0, 0.06, mUv.x) * smoothstep(0.0, 0.06, mUv.y);
      float caustic = pow(w1 * w2, 1.8) * 0.45 * (1.0 - uNightMix * 0.7);
      vec3 waterDeep = mix(vec3(0.02, 0.28, 0.40), vec3(0.06, 0.52, 0.62), tileGrid * 0.7 + caustic);
      vec3 poolGlow = vec3(0.12, 0.72, 0.82) * uNightMix * 0.55;
      vec3 wCol = mix(waterDeep + poolGlow, skyR, fres) + vec3(1.0, 0.98, 0.92) * glint;
      gl_FragColor = vec4(pow(aces(wCol), vec3(1.0 / 2.2)), 0.84);
      return;
    } else if (mid == 15) {
      // Architectural Recessed LED Ceiling Downlights & Drop-Ceiling Cove Strips (2700K / 4000K / 6000K) (#061, #090, #106)
      vec3 ledCol = uCeilingMode > 1.5
        ? mix(uLampTint, vec3(1.0), 0.35) * (0.86 + uLightBoost * 1.45)
        : uLampTint * (0.92 + uLightBoost * 2.15);
      gl_FragColor = vec4(pow(aces(ledCol), vec3(1.0 / 2.2)), 1.0);
      return;
    } else if (mid == 90) {
      // Curated 1:1 Blender PBR Asset: glTF baseColorFactor is linear RGB + crisp grounded floor contact AO (#081, #100)!
      albedo = uColor.rgb;
      float micro = uFastMotion > 0.5 ? 0.0 : vnoise(triUv * 18.0) * 0.04;
      float objFloorY = fract(max(wp.y, 0.0) / 3.2);
      float contactAo = mix(0.68, 1.0, smoothstep(0.0, 0.075, objFloorY));
      albedo *= (0.98 + micro) * contactAo;
    } else if (mid == 91) {
      // Emissive Blender Asset Material (pendant/floor lamp shade: natural daytime diffuser, cozy glow when lights ON!)
      vec3 emCol = max(uColor.rgb, vec3(0.95, 0.88, 0.76)) * (0.82 + uLightBoost * 1.35);
      gl_FragColor = vec4(pow(aces(emCol), vec3(1.0 / 2.2)), 1.0);
      return;
    } else if (mid == 92) {
      // 3D X-Ray Opaque Engineering Skeleton (Structure, Clean/Waste Water, Electrical Conduits) (#086)
      float ndlX = max(dot(N, L), 0.0);
      float ndvX = max(abs(dot(N, V)), 0.05);
      float hemiX = 0.55 + 0.45 * N.y;
      float rimX = pow(1.0 - ndvX, 2.2) * 0.34;
      vec3 litX = albedo * (0.58 + 0.58 * ndlX + 0.24 * hemiX) + albedo * rimX;
      gl_FragColor = vec4(pow(aces(litX * 1.15), vec3(1.0 / 2.2)), 1.0);
      return;
    } else if (mid == 93) {
      // 3D X-Ray Architectural Blueprint Ghost Shell (crisp Fresnel edge highlight, clear interior!) (#086)
      float ndvG = max(abs(dot(N, V)), 0.0);
      float edgeG = pow(1.0 - ndvG, 2.1);
      vec3 ghostCol = mix(vec3(0.66, 0.76, 0.86), vec3(0.92, 0.97, 1.0), edgeG);
      float ghostA = clamp(uColor.a + edgeG * 0.24, 0.06, 0.40);
      gl_FragColor = vec4(ghostCol, ghostA);
      return;
    } else if (mid == 94) {
      // 3D Blueprint Cyanotype Hidden-Line Opaque Occluder (#088)
      float shadeBp = 0.88 + 0.12 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 bpFill = vec3(0.024, 0.149, 0.341) * shadeBp;
      gl_FragColor = vec4(bpFill, 1.0);
      return;
    } else if (mid == 95) {
      // 3D Blueprint Translucent Fresnel Architectural Shell (see-through volume revealing interior & structure!)
      float ndvB = max(abs(dot(N, V)), 0.0);
      float fresB = pow(1.0 - ndvB, 1.85);
      vec3 bpGlass = mix(vec3(0.055, 0.265, 0.580), vec3(0.36, 0.76, 1.0), fresB);
      float bpAlpha = clamp(uColor.a + fresB * 0.22, 0.08, 0.42);
      gl_FragColor = vec4(bpGlass, bpAlpha);
      return;
    } else if (mid == 96) {
      // 3D Blueprint Technical Structural / MEP Engineering Solid Fill
      float ndlS = 0.56 + 0.44 * max(dot(N, normalize(vec3(0.5, 0.82, 0.4))), 0.0);
      gl_FragColor = vec4(uColor.rgb * ndlS, uColor.a);
      return;
    } else if (mid == 97) {
      // Architectural Neighborhood Context Massing (muted warm-ivory matte foamboard + subtle story bands #122)
      float storyBand = smoothstep(0.0, 0.06, fract(max(wp.y, 0.0) / 3.1));
      float subtleGrain = vnoise(triUv * 8.0) * 0.03;
      albedo = pow(uColor.rgb, vec3(2.2)) * (0.94 + subtleGrain) * mix(0.88, 1.0, storyBand);
      rough = 0.90;
    } else if (mid == 99) {
      // Distant ground surround (lush parkland OR clean Studio White gallery sweep!)
      if (uStudioMode > 0.5 || uClayMode > 0.5) {
        albedo = uDarkMode > 0.5 ? vec3(0.08, 0.085, 0.095) : vec3(0.86, 0.86, 0.83);
        rough = 0.92;
      } else {
        float g1 = vnoise(wp.xz * 0.11);
        float g2 = vnoise(wp.xz * 0.85);
        albedo = mix(vec3(0.075, 0.135, 0.052), vec3(0.125, 0.195, 0.078), g1 * 0.65 + g2 * 0.35);
        rough = 0.96;
      }
    }

    // Architectural Clay / White Foamboard Presentation Mode (#052)
    if (uClayMode > 0.5 && mid != 3 && mid != 14 && mid != 99) {
      albedo = mid == 4 ? vec3(0.74, 0.74, 0.72) : mid == 90 ? vec3(0.79, 0.78, 0.75) : vec3(0.86, 0.85, 0.82);
      rough = 0.88;
      metal = 0.0;
    }

    // Physical Architectural Float Glass: luxury smoke-blue interior depth + golden-hour & sky/cloud Fresnel sheen (#081)!
    if (mid == 3) {
      float ndv = max(dot(N, V), 0.0);
      float fresnel = 0.16 + 0.80 * pow(1.0 - ndv, 3.0);
      vec3 R = reflect(-V, N);
      float skyT = clamp(R.y * 1.4 + 0.32, 0.0, 1.0);
      float sunElG = clamp(L.y, -0.2, 1.0);
      float goldG = clamp(1.0 - abs(sunElG - 0.16) * 3.4, 0.0, 1.0) * (1.0 - uNightMix);
      vec3 horizSky = mix(vec3(0.62, 0.80, 0.96), vec3(0.98, 0.68, 0.42), goldG * 0.72);
      vec3 skyRefl = mix(
        mix(horizSky, vec3(0.12, 0.38, 0.82), skyT),
        vec3(0.03, 0.06, 0.13),
        uNightMix
      );
      float cloudStreak = smoothstep(0.42, 0.78, vnoise(R.xz * 2.4 + vec2(0.8, 0.3))) * (1.0 - uNightMix);
      skyRefl = mix(skyRefl, vec3(0.95, 0.98, 1.0), cloudStreak * 0.38);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 180.0) * (1.0 - uNightMix) * 3.4;
      vec3 deepInterior = vec3(0.025, 0.045, 0.075) + uLampTint * (0.04 + uLightBoost * 1.35);
      vec3 glassCol = mix(deepInterior, skyRefl, fresnel) + vec3(1.0, 0.98, 0.92) * spec;
      vec3 mappedG = pow(aces(glassCol), vec3(1.0 / 2.2));
      gl_FragColor = vec4(mappedG, clamp(alpha + fresnel * 0.44, 0.56, 0.94));
      return;
    }

    // Cook-Torrance GGX Direct Sunlight + PCF Soft Shadows (crisp sunlit ArchViz contrast!)
    float sunElev = clamp(L.y, -0.2, 1.0);
    float golden = clamp(1.0 - abs(sunElev - 0.16) * 3.4, 0.0, 1.0) * (1.0 - uNightMix);
    vec3 sunColor = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.65, 0.32), golden) * (3.15 * (1.0 - uNightMix * 0.94));

    float ndl = max(dot(N, L), 0.0);
    float ndv = max(dot(N, V), 0.001);
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float hdv = max(dot(H, V), 0.0);

    float a = rough * rough;
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159 * denom * denom + 0.0001);
    float k = (rough + 1.0);
    k = (k * k) / 8.0;
    float G = (ndv / (ndv * (1.0 - k) + k)) * (ndl / (ndl * (1.0 - k) + k + 0.0001));
    vec3 F0 = mix(vec3(0.04), albedo, metal);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - hdv, 5.0);

    vec3 specSun = (D * G * F) / (4.0 * ndv * ndl + 0.001);
    vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
    float shadow = calcShadow(vLightPos, ndl);
    vec3 direct = (kD * albedo / 3.14159 + specSun) * sunColor * ndl * shadow;

    // Dual-Hemisphere Sky/Ground Ambient IBL + Warm Interior/Sun-Bounce GI Fill (eliminates flat shaded interiors #122!)
    float hemi = 0.5 + 0.5 * N.y;
    vec3 skyAmb = mix(vec3(0.40, 0.56, 0.86), vec3(0.055, 0.085, 0.16), uNightMix);
    vec3 gndAmb = mix(vec3(0.32, 0.29, 0.24), vec3(0.025, 0.03, 0.04), uNightMix);
    if (uDarkMode > 0.5 && uNightMix < 0.5) {
      skyAmb *= 0.72;
      gndAmb *= 0.68;
    }
    vec3 amb = albedo * mix(gndAmb, skyAmb, hemi) * 0.66 * (1.0 - metal * 0.55);

    // Warm Architectural Sun-Bounce GI (bounced sunlight off floors/terraces into shaded walls & ceilings)
    float bounceDir = max(dot(N, normalize(vec3(-L.x, -0.35, -L.z))), 0.0);
    float ceilBounce = max(-N.y, 0.0) * 0.42 + (1.0 - abs(N.y)) * 0.20;
    vec3 bounceCol = mix(vec3(0.96, 0.86, 0.74), vec3(0.98, 0.72, 0.48), golden * 0.65);
    amb += albedo * bounceCol * (bounceDir * 0.16 + ceilBounce * 0.18) * (1.0 - uNightMix * 0.90) * (1.0 - metal * 0.5);

    // Glossy Fresnel sky/room reflection + clearcoat sheen on polished granite, satin wood, ceramic tiles & Blender assets (#061, #122)
    vec3 R = reflect(-V, N);
    vec3 envRefl = mix(gndAmb, skyAmb, clamp(0.5 + 0.5 * R.y, 0.0, 1.0));
    float envSunSpec = pow(max(dot(R, L), 0.0), mix(6.0, 48.0, 1.0 - rough)) * (1.0 - uNightMix) * (1.0 - rough) * 0.26 * shadow;
    vec3 Fenv = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - ndv, 4.0);
    amb += (envRefl + sunColor * envSunSpec * 0.25) * Fenv * (1.0 - rough) * 0.76;

    // Real-time Interior MEP Point Lights (2700K / 4000K / 6000K, physically calibrated with soft knee to prevent white blowout #106)
    vec3 interiorLit = vec3(0.0);
    if (uLightBoost > 0.01) {
      vec3 warmCol = uLampTint * (1.18 * uLightBoost);
      float specPow = mix(12.0, 68.0, clamp(1.0 - rough, 0.0, 1.0));
      for (int i = 0; i < 12; i++) {
        if (i >= uPointLightCount) break;
        vec3 toL = uPointLights[i] - wp;
        float d2 = dot(toL, toL);
        if (d2 > 22.0) continue;
        float dist = sqrt(d2);
        vec3 pDir = toL / max(dist, 0.06);
        float pNdl = max(dot(N, pDir), 0.03);
        float smoothCut = smoothstep(22.0, 4.0, d2);
        float atten = smoothCut / (1.0 + 0.55 * dist + 0.42 * d2);
        vec3 pH = normalize(pDir + V);
        float pSpec = pow(max(dot(N, pH), 0.0), specPow) * (1.0 - rough) * 0.28;
        interiorLit += (albedo * pNdl + vec3(pSpec)) * warmCol * atten;
      }
      // Soft shoulder prevents stacked room lights from clipping white walls/sofas to pure white
      interiorLit = interiorLit / (vec3(1.0) + interiorLit * 0.45);
    }

    vec3 color = amb + direct + interiorLit;

    // Live 3D Section Box Architectural Cut-Edge Highlight (#105): crisp Swiss vermilion rim on sliced walls/slabs
    if (mid < 89) {
      float cutEdge = 0.0;
      if (uClipBox.x < 50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(uClipBox.x - wp.x)));
      if (uClipBox.y < 50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(uClipBox.y - wp.y)));
      if (uClipBox.z < 50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(uClipBox.z + wp.z)));
      if (uClipMin.x > -50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(wp.x - uClipMin.x)));
      if (uClipMin.y > -50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(wp.y - uClipMin.y)));
      if (uClipMin.z > -50.0) cutEdge = max(cutEdge, 1.0 - smoothstep(0.0, 0.036, abs(-wp.z - uClipMin.z)));
      if (cutEdge > 0.01) {
        color = mix(color, vec3(0.74, 0.14, 0.05), cutEdge * 0.92);
      }
    }

    // Gentle far-distance atmospheric haze (zero fog washout on the house itself; smooth horizon fade!)
    float camDist = length(uCamPos - wp);
    float fogT = smoothstep(42.0, 128.0, camDist);
    vec3 fogCol = uStudioMode > 0.5
      ? (uDarkMode > 0.5 ? vec3(0.12, 0.13, 0.15) : vec3(0.95, 0.95, 0.93))
      : mix(
        mix(vec3(0.76, 0.85, 0.94), vec3(0.98, 0.68, 0.44), golden * 0.65),
        vec3(0.05, 0.075, 0.13),
        uNightMix
      );
    if (uStudioMode < 0.5 && uDarkMode > 0.5 && uNightMix < 0.5) fogCol *= 0.46;
    color = mix(color, fogCol, fogT * (mid == 99 || mid == 13 ? 0.98 : 0.18));

    vec3 mapped = pow(aces(color), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mapped, 1.0);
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

function mat4Ortho(l: number, r: number, b: number, t: number, n: number, f: number): Float32Array {
  const rl = 1 / (r - l), tb = 1 / (t - b), fn = 1 / (f - n)
  return new Float32Array([
    2 * rl, 0, 0, 0,
    0, 2 * tb, 0, 0,
    0, 0, -2 * fn, 0,
    -(r + l) * rl, -(t + b) * tb, -(f + n) * fn, 1,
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

/** Extract crisp architectural sharp edges (boundary + dihedral > 23 deg) while discarding coplanar diagonals (#088). */
function extractSharpEdges(posBytes: Uint8Array, indices: Uint16Array | Uint32Array): Float32Array {
  const posF32 = new Float32Array(posBytes.buffer, posBytes.byteOffset, Math.floor(posBytes.byteLength / 4))
  const vertCount = Math.floor(posF32.length / 3)
  const canonIds = new Int32Array(vertCount)
  const canonCoords: number[] = []
  const posMap = new Map<string, number>()

  for (let i = 0; i < vertCount; i++) {
    const x = posF32[i * 3]
    const y = posF32[i * 3 + 1]
    const z = posF32[i * 3 + 2]
    const key = `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`
    let cid = posMap.get(key)
    if (cid === undefined) {
      cid = canonCoords.length / 3
      posMap.set(key, cid)
      canonCoords.push(x, y, z)
    }
    canonIds[i] = cid
  }

  type EdgeRec = { a: number; b: number; nx: number; ny: number; nz: number; count: number; sharp: boolean }
  const edges = new Map<string, EdgeRec>()
  const triCount = Math.floor(indices.length / 3)
  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3]
    const i1 = indices[t * 3 + 1]
    const i2 = indices[t * 3 + 2]
    const c0 = canonIds[i0], c1 = canonIds[i1], c2 = canonIds[i2]
    if (c0 === c1 || c1 === c2 || c2 === c0) continue

    const ax = canonCoords[c0 * 3], ay = canonCoords[c0 * 3 + 1], az = canonCoords[c0 * 3 + 2]
    const bx = canonCoords[c1 * 3], by = canonCoords[c1 * 3 + 1], bz = canonCoords[c1 * 3 + 2]
    const cx = canonCoords[c2 * 3], cy = canonCoords[c2 * 3 + 1], cz = canonCoords[c2 * 3 + 2]
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const nl = Math.hypot(nx, ny, nz)
    if (nl < 1e-7) continue
    nx /= nl; ny /= nl; nz /= nl

    const pairs: [number, number][] = [[c0, c1], [c1, c2], [c2, c0]]
    for (const [p, q] of pairs) {
      const a = p < q ? p : q
      const b = p < q ? q : p
      const ek = `${a}_${b}`
      const rec = edges.get(ek)
      if (!rec) {
        edges.set(ek, { a, b, nx, ny, nz, count: 1, sharp: false })
      } else {
        const dot = rec.nx * nx + rec.ny * ny + rec.nz * nz
        if (dot < 0.92) rec.sharp = true
        rec.count++
      }
    }
  }

  const out: number[] = []
  for (const e of edges.values()) {
    if (e.count === 1 || e.sharp) {
      out.push(
        canonCoords[e.a * 3], canonCoords[e.a * 3 + 1], canonCoords[e.a * 3 + 2],
        canonCoords[e.b * 3], canonCoords[e.b * 3 + 1], canonCoords[e.b * 3 + 2],
      )
    }
  }
  return new Float32Array(out)
}

export class OrthoViewer3D {
  private canvas: HTMLCanvasElement
  private gl: WebGLRenderingContext | null = null
  private gl2: WebGL2RenderingContext | null = null
  private skyProg: WebGLProgram | null = null
  private shadowProg: WebGLProgram | null = null
  private pbrProg: WebGLProgram | null = null
  private tileInstProg: WebGLProgram | null = null
  private postProg: WebGLProgram | null = null
  private overlayProg: WebGLProgram | null = null
  private overlayBuf: WebGLBuffer | null = null
  private tilePosBuf: WebGLBuffer | null = null
  private tileNormBuf: WebGLBuffer | null = null
  private tileIdxBuf: WebGLBuffer | null = null
  private tileIdxCount = 0
  private roofTileInstBuf: WebGLBuffer | null = null
  private roofTileInstCount = 0
  private roofTileColor: [number, number, number, number] = [0.68, 0.29, 0.16, 1.0]
  private contextPrims: GlbPrim[] = []
  private tileInstLocs: Record<string, WebGLUniformLocation | null> = {}
  private tileInstAttribs = { aPos: -1, aNorm: -1, aInstR: -1, aInstN: -1, aInstS: -1, aInstP: -1 }
  public showNeighborhood = true
  public showRoofTiles3D = true
  private skyQuadBuf: WebGLBuffer | null = null
  private groundPosBuf: WebGLBuffer | null = null
  private groundNormBuf: WebGLBuffer | null = null
  private groundIdxBuf: WebGLBuffer | null = null
  private boxPosBuf: WebGLBuffer | null = null
  private boxNormBuf: WebGLBuffer | null = null
  private boxIdxBuf: WebGLBuffer | null = null
  private interactiveDoors: InteractiveDoor3D[] = []
  private stairRamps: StairRamp3D[] = []
  private floorElevsM: number[] = [0]
  public autoOpenDoorsInWalk = true
  public showSunPath = false
  private dummyWhiteTex: WebGLTexture | null = null
  private customWallTex: WebGLTexture | null = null
  private customFloorTex: WebGLTexture | null = null
  private customWallTexOn = false
  private customFloorTexOn = false
  public customTexTileM = 0.80
  private doorAnimRaf: number | null = null
  private lastDoorTick = 0
  private shadowFbo: WebGLFramebuffer | null = null
  private shadowTex: WebGLTexture | null = null
  private sceneFbo: WebGLFramebuffer | null = null
  private sceneTex: WebGLTexture | null = null
  private sceneDepthRb: WebGLRenderbuffer | null = null
  private sceneFboW = 0
  private sceneFboH = 0
  private shadowDirty = true
  private cachedLightMvp: Float32Array = new Float32Array(16)

  private prims: GlbPrim[] = []
  private xrayPrims: GlbPrim[] = []
  private assetCache = new Map<string, GlbPrim[]>()
  private assetBounds = new Map<string, { cx: number; cy: number; cz: number; r: number }>()
  private assetLoading = new Set<string>()
  private assetInstances: AssetInstance3D[] = []
  private ghostAsset: AssetInstance3D | null = null
  private footprintOverlays: FootprintOverlay3D[] = []
  private dragOverrides = new Map<number, { x_m: number; y_m: number; z_m: number; rot_rad: number }>()
  private supportsUint32 = false

  // Pre-allocated matrices & cached WebGL uniform/attrib locations (zero per-frame allocations #100)
  private readonly idMat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  private readonly idMat3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1])
  private readonly tmpMat4 = new Float32Array(16)
  private readonly tmpMat3 = new Float32Array(9)
  private readonly flatLights = new Float32Array(36)
  private readonly frustumPlanes = new Float32Array(24) // 6 planes * (a, b, c, d)
  private pbrLocs: Record<string, WebGLUniformLocation | null> = {}
  private pbrAttribs = { aPos: -1, aNorm: -1 }
  private skyLocs: Record<string, WebGLUniformLocation | null> = {}
  private skyAttrQuad = -1
  private postLocs: Record<string, WebGLUniformLocation | null> = {}
  private postAttrQuad = -1
  private shadowLocs: Record<string, WebGLUniformLocation | null> = {}
  private shadowAttrPos = -1
  private ovLocs: Record<string, WebGLUniformLocation | null> = {}
  private ovAttrPos = -1

  // Dynamic 60 FPS Walk View & Adaptive Quality Engine (#100)
  public qualityMode: "high" | "balanced" | "fast" = "balanced"
  private interacting = false
  private settleTimer: number | null = null
  private pendingRaf: number | null = null
  private lastPerfStats = { visibleAssets: 0, totalAssets: 0, fastMotion: false, renderW: 0, renderH: 0 }

  // Bounding box of current GLB in meters (Y-up)
  private center: [number, number, number] = [3, 1.8, -6]
  private houseBounds: [number, number, number, number, number, number] = [0, 6, 0, 5, -12, 0]
  private radius = 9
  private maxY = 5
  private hasCameraInitialized = false

  // Camera & lighting state
  public mode: "orbit" | "walk" = "orbit"
  public showRoof = true
  public fxEnabled = true
  public cutawayLevel = 0 // 0 = full height, 1 = Lantai 1 cutaway, 2 = Lantai 2 cutaway
  public sunHour = 9.5    // 6.0 .. 22.0 (morning -> noon -> sunset -> night!)
  public northDeg = 0
  public lampKelvin: 2700 | 4000 | 6000 = 2700
  public sunSeason: "jun" | "dec" = "jun"
  public darkMode = false
  public envPreset: "garden" | "studio" = "garden"
  public clayMode = false
  public xrayMode = false
  public blueprintMode = false
  public blueprintShowXray = true
  public blueprintShowMep = true
  public blueprintXrayShell = true
  public blueprintShowGrid = true
  public blueprintOrtho = true
  public blueprintExploded = false
  public xrayLayers: { struct: boolean; water: boolean; electric: boolean } = { struct: true, water: true, electric: true }
  public ceilingStyle: "drop_cove" | "wood" | "flat" = "drop_cove"
  public gableStyle: "paint" | "concrete" | "brick" | "wood" | "stone" = "paint"
  public gableColor: [number, number, number] = [0.94, 0.92, 0.89]
  public frameColor: [number, number, number] | null = null
  public sectionClipY = 99.0     // Live 3D Section Box Max Height clip (m)
  public sectionClipX = 99.0     // Live 3D Section Box Max X clip (m)
  public sectionClipZ = 99.0     // Live 3D Section Box Max Depth clip (m)
  public sectionClipMinY = -99.0 // Live 3D Section Box Min Height clip (m) (#105)
  public sectionClipMinX = -99.0 // Live 3D Section Box Min X clip (m) (#105)
  public sectionClipMinZ = -99.0 // Live 3D Section Box Min Depth clip (m) (#105)
  public interiorLightsOn: boolean | null = null // null=auto, true=forced ON, false=forced OFF (#106)
  public pointLights: PointLight3D[] = []
  private waterTimer: number | null = null
  private hasWater = false
  private measureLine3D: { a: [number, number, number]; b: [number, number, number] | null } | null = null

  private yaw = 0.44
  private pitch = 0.17
  private dist = 16.5
  private target: [number, number, number] = [3, 2.2, -6]

  // First-person walkthrough state
  public walkCollision = true
  private walkWalls: WalkWallCollider3D[] = []
  private walkPos: [number, number, number] = [3.5, 1.65, -2.5]
  private walkYaw = 0.0
  private walkPitch = -0.04
  private keysHeld = new Set<string>()
  private animFrame: number | null = null
  private lastTick = 0
  private flyTourFrame: number | null = null
  private flyTourTimer: number | null = null
  private flyTourActive = false
  private flyTourOnStop: (() => void) | null = null

  private dragging = false
  private draggingObject = false
  private panning = false
  private downMouse = { x: 0, y: 0 }
  private lastMouse = { x: 0, y: 0 }
  private recording = false
  public onPickRay: ((origin: [number, number, number], dir: [number, number, number]) => void) | null = null
  public onTryStart3DDrag: ((origin: [number, number, number], dir: [number, number, number]) => boolean) | null = null
  public onDrag3DMove: ((clientX: number, clientY: number) => void) | null = null
  public onDrag3DEnd: ((clientX: number, clientY: number) => void) | null = null
  public onPostRender: ((ctx: {
    mode: "orbit" | "walk"
    walkPos: [number, number, number]
    walkYaw: number
    blueprintMode: boolean
    showGrid: boolean
    exploded: boolean
    bounds: [number, number, number, number, number, number]
    cssW: number
    cssH: number
    project: (wx: number, wy: number, wz: number) => { x: number; y: number; visible: boolean }
  }) => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl =
      (canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true }) as WebGLRenderingContext | null) ||
      (canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true }) as WebGLRenderingContext | null)
    if (!gl) return
    this.gl = gl
    this.gl2 =
      typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext
        ? gl
        : null
    this.supportsUint32 = this.gl2
      ? true
      : Boolean(gl.getExtension("OES_element_index_uint"))
    this.skyProg = linkProgram(gl, SKY_VS, SKY_FS)
    this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS)
    this.pbrProg = linkProgram(gl, PBR_VS, PBR_FS)
    if (this.gl2) {
      this.tileInstProg = linkProgram(gl, TILE_INST_VS, PBR_FS)
    }
    this.postProg = linkProgram(gl, POST_VS, POST_FS)
    this.overlayProg = linkProgram(gl, OVERLAY_VS, OVERLAY_FS)
    this.overlayBuf = gl.createBuffer()
    this.initUniformCache()
    this.initStaticBuffers()
    this.initRoofTileMesh()
    this.initShadowFbo()
    this.bindInput()
  }

  private initUniformCache() {
    const gl = this.gl
    if (!gl) return
    if (this.pbrProg) {
      for (const n of [
        "uModel", "uNormalMat", "uMvp", "uLightMvp", "uColor", "uMetallic", "uRoughness", "uMatId",
        "uCamPos", "uSunDir", "uNightMix", "uClipBox", "uClipMin", "uDarkMode", "uStudioMode", "uClayMode",
        "uCeilingMode", "uGableStyle", "uTime", "uShadowMap", "uShadowEnabled",
        "uPointLights", "uPointLightCount", "uLightBoost", "uLampTint", "uFastMotion",
        "uCustomWallTex", "uCustomWallTexOn", "uCustomFloorTex", "uCustomFloorTexOn", "uCustomTexScale",
      ]) this.pbrLocs[n] = gl.getUniformLocation(this.pbrProg, n)
      // 1x1 white fallback texture so custom texture sampler units are always renderable
      const dtex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, dtex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      this.dummyWhiteTex = dtex
      this.pbrAttribs.aPos = gl.getAttribLocation(this.pbrProg, "aPos")
      this.pbrAttribs.aNorm = gl.getAttribLocation(this.pbrProg, "aNorm")
    }
    if (this.tileInstProg) {
      for (const n of [
        "uMvp", "uLightMvp", "uColor", "uMetallic", "uRoughness", "uMatId",
        "uCamPos", "uSunDir", "uNightMix", "uClipBox", "uClipMin", "uDarkMode", "uStudioMode", "uClayMode",
        "uCeilingMode", "uGableStyle", "uTime", "uShadowMap", "uShadowEnabled",
        "uPointLights", "uPointLightCount", "uLightBoost", "uLampTint", "uFastMotion",
        "uCustomWallTex", "uCustomWallTexOn", "uCustomFloorTex", "uCustomFloorTexOn", "uCustomTexScale",
      ]) this.tileInstLocs[n] = gl.getUniformLocation(this.tileInstProg, n)
      this.tileInstAttribs.aPos = gl.getAttribLocation(this.tileInstProg, "aPos")
      this.tileInstAttribs.aNorm = gl.getAttribLocation(this.tileInstProg, "aNorm")
      this.tileInstAttribs.aInstR = gl.getAttribLocation(this.tileInstProg, "aInstR")
      this.tileInstAttribs.aInstN = gl.getAttribLocation(this.tileInstProg, "aInstN")
      this.tileInstAttribs.aInstS = gl.getAttribLocation(this.tileInstProg, "aInstS")
      this.tileInstAttribs.aInstP = gl.getAttribLocation(this.tileInstProg, "aInstP")
    }
    if (this.skyProg) {
      for (const n of [
        "uCamFwd", "uCamRight", "uCamUp", "uTanHalfFov", "uAspect", "uSunDir", "uNightMix", "uDarkMode", "uStudioMode",
      ]) this.skyLocs[n] = gl.getUniformLocation(this.skyProg, n)
      this.skyAttrQuad = gl.getAttribLocation(this.skyProg, "aQuad")
    }
    if (this.postProg) {
      for (const n of ["uSceneTex", "uTexel", "uNightMix", "uFxEnabled"]) {
        this.postLocs[n] = gl.getUniformLocation(this.postProg, n)
      }
      this.postAttrQuad = gl.getAttribLocation(this.postProg, "aQuad")
    }
    if (this.shadowProg) {
      for (const n of ["uModel", "uLightMvp", "uClipBox", "uClipMin"]) {
        this.shadowLocs[n] = gl.getUniformLocation(this.shadowProg, n)
      }
      this.shadowAttrPos = gl.getAttribLocation(this.shadowProg, "aPos")
    }
    if (this.overlayProg) {
      for (const n of ["uModel", "uMvp", "uClipBox", "uClipMin", "uColor"]) {
        this.ovLocs[n] = gl.getUniformLocation(this.overlayProg, n)
      }
      this.ovAttrPos = gl.getAttribLocation(this.overlayProg, "aPos")
    }
  }

  public getHouseBounds(): [number, number, number, number, number, number] {
    return [...this.houseBounds] as [number, number, number, number, number, number]
  }

  public resetSectionBox() {
    this.sectionClipX = 99.0
    this.sectionClipY = 99.0
    this.sectionClipZ = 99.0
    this.sectionClipMinX = -99.0
    this.sectionClipMinY = -99.0
    this.sectionClipMinZ = -99.0
    this.shadowDirty = true
    this.scheduleRender(false)
  }

  public getPerfStats() {
    return {
      quality: this.qualityMode,
      ...this.lastPerfStats,
    }
  }

  /** Coalesce high-frequency mouse/wheel/drag renders into 1 rAF per frame + adaptive motion settle (#100). */
  public scheduleRender(markInteracting = false) {
    if (markInteracting) {
      this.interacting = true
      if (this.settleTimer !== null) window.clearTimeout(this.settleTimer)
      this.settleTimer = window.setTimeout(() => {
        this.settleTimer = null
        this.interacting = false
        if (this.keysHeld.size === 0) this.render()
      }, 130)
    }
    if (this.pendingRaf !== null) return
    this.pendingRaf = requestAnimationFrame(() => {
      this.pendingRaf = null
      this.render()
    })
  }

  private extractFrustumPlanes(m: Float32Array) {
    const p = this.frustumPlanes
    const setPlane = (idx: number, a: number, b: number, c: number, d: number) => {
      const len = Math.hypot(a, b, c) || 1
      p[idx] = a / len
      p[idx + 1] = b / len
      p[idx + 2] = c / len
      p[idx + 3] = d / len
    }
    // Gribb-Hartmann frustum extraction for column-major MVP
    setPlane(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12])   // Left
    setPlane(4, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12])   // Right
    setPlane(8, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13])   // Bottom
    setPlane(12, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13])  // Top
    setPlane(16, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]) // Near
    setPlane(20, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]) // Far
  }

  private sphereInFrustum(x: number, y: number, z: number, r: number): boolean {
    const p = this.frustumPlanes
    for (let i = 0; i < 24; i += 4) {
      if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false
    }
    return true
  }

  private ensureSceneFbo(w: number, h: number): boolean {
    const gl = this.gl!
    if (this.sceneFbo && this.sceneFboW === w && this.sceneFboH === h) return true
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo)
    if (this.sceneTex) gl.deleteTexture(this.sceneTex)
    if (this.sceneDepthRb) gl.deleteRenderbuffer(this.sceneDepthRb)

    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    const depthRb = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb)
    gl.renderbufferStorage(gl.RENDERBUFFER, this.gl2 ? this.gl2.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT16, w, h)

    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (ok) {
      this.sceneFbo = fbo
      this.sceneTex = tex
      this.sceneDepthRb = depthRb
      this.sceneFboW = w
      this.sceneFboH = h
      return true
    }
    this.sceneFbo = null
    return false
  }

  private initStaticBuffers() {
    const gl = this.gl!
    this.skyQuadBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    // Expansive architectural context horizon plane (y = -0.265 m, 300x300m seamless earth!)
    const S = 150
    this.groundPosBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.groundPosBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -S, -0.265, -S, S, -0.265, -S, S, -0.265, S, -S, -0.265, S,
    ]), gl.STATIC_DRAW)
    this.groundNormBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.groundNormBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), gl.STATIC_DRAW)
    this.groundIdxBuf = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.groundIdxBuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 0, 3, 2]), gl.STATIC_DRAW)

    // Unit hinge-aligned 3D box [x: 0..1, y: 0..1, z: -0.5..0.5] for 60 FPS interactive swinging/sliding 3D doors (#103)
    const bPos = new Float32Array([
      // +Z face
      0, 0, 0.5,  1, 0, 0.5,  1, 1, 0.5,  0, 1, 0.5,
      // -Z face
      1, 0, -0.5, 0, 0, -0.5, 0, 1, -0.5, 1, 1, -0.5,
      // +X face
      1, 0, 0.5,  1, 0, -0.5, 1, 1, -0.5, 1, 1, 0.5,
      // -X face
      0, 0, -0.5, 0, 0, 0.5,  0, 1, 0.5,  0, 1, -0.5,
      // +Y face
      0, 1, 0.5,  1, 1, 0.5,  1, 1, -0.5, 0, 1, -0.5,
      // -Y face
      0, 0, -0.5, 1, 0, -0.5, 1, 0, 0.5,  0, 0, 0.5,
    ])
    const bNorm = new Float32Array([
      0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
      0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
      1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
      -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
      0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
      0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0,
    ])
    const bIdx = new Uint16Array([
      0, 1, 2, 0, 2, 3,
      4, 5, 6, 4, 6, 7,
      8, 9, 10, 8, 10, 11,
      12, 13, 14, 12, 14, 15,
      16, 17, 18, 16, 18, 19,
      20, 21, 22, 20, 22, 23,
    ])
    this.boxPosBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxPosBuf)
    gl.bufferData(gl.ARRAY_BUFFER, bPos, gl.STATIC_DRAW)
    this.boxNormBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxNormBuf)
    gl.bufferData(gl.ARRAY_BUFFER, bNorm, gl.STATIC_DRAW)
    this.boxIdxBuf = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.boxIdxBuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bIdx, gl.STATIC_DRAW)
  }

  /** Build 1 sculpted 3D curved barrel genteng roof tile mesh (smooth normals, 36 tris) for WebGL2 GPU instancing (#122). */
  private initRoofTileMesh() {
    const gl = this.gl
    if (!gl || !this.gl2) return
    const pos: number[] = []
    const norm: number[] = []
    const idx: number[] = []
    const segs = 4
    const hw = 0.5
    const hRidge = 1.0
    const len = 1.0
    // Cross-section along curved barrel arch at top edge (z = -0.5, y0 = 0.0) and stepped lower lip (z = +0.5, y1 = +0.42)
    for (let ring = 0; ring < 2; ring++) {
      const z = ring === 0 ? -len * 0.5 : len * 0.5
      const yLift = ring === 0 ? 0.0 : 0.42
      for (let i = 0; i <= segs; i++) {
        const t = i / segs
        const ang = t * Math.PI
        const x = -Math.cos(ang) * hw
        const y = Math.sin(ang) * hRidge + yLift
        const nx = -Math.cos(ang) * 0.78
        const ny = Math.max(0.28, Math.sin(ang))
        const nl = Math.hypot(nx, ny, 0.12) || 1
        pos.push(x, y, z)
        norm.push(nx / nl, ny / nl, 0.12 / nl)
      }
    }
    const stride = segs + 1
    for (let i = 0; i < segs; i++) {
      const a = i
      const b = i + 1
      const c = stride + i
      const d = stride + i + 1
      idx.push(a, c, b, b, c, d)
    }
    // Front curved eave cap face (visible thickness on roof eaves!)
    const capBase = pos.length / 3
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const ang = t * Math.PI
      const x = -Math.cos(ang) * hw
      const yTop = Math.sin(ang) * hRidge + 0.42
      pos.push(x, yTop, len * 0.5, x, 0.0, len * 0.5)
      norm.push(0, 0.08, 0.996, 0, 0.08, 0.996)
    }
    for (let i = 0; i < segs; i++) {
      const t0 = capBase + i * 2
      const b0 = t0 + 1
      const t1 = capBase + (i + 1) * 2
      const b1 = t1 + 1
      idx.push(t0, b0, t1, t1, b0, b1)
    }

    this.tilePosBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tilePosBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW)
    this.tileNormBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileNormBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(norm), gl.STATIC_DRAW)
    this.tileIdxBuf = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.tileIdxBuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW)
    this.tileIdxCount = idx.length
    this.roofTileInstBuf = gl.createBuffer()
  }

  /** Extract pitched roof triangles from parsed shell GLB and populate WebGL2 instanced 3D Genteng tiles (#122). */
  private buildInstancedRoofTiles(roofTris: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; cx: number; cy: number; cz: number }[], roofColor: [number, number, number, number]) {
    this.roofTileInstCount = 0
    this.roofTileColor = [...roofColor]
    if (!this.gl2 || !this.roofTileInstBuf || roofTris.length === 0) return

    type PlaneGroup = {
      rx: number; ry: number; rz: number
      nx: number; ny: number; nz: number
      sx: number; sy: number; sz: number
      ox: number; oy: number; oz: number
      tris2d: [number, number, number, number, number, number][]
      uMin: number; uMax: number; vMin: number; vMax: number
    }
    const groups = new Map<string, PlaneGroup>()

    for (const t of roofTris) {
      const ux = t.bx - t.ax, uy = t.by - t.ay, uz = t.bz - t.az
      const vx = t.cx - t.ax, vy = t.cy - t.ay, vz = t.cz - t.az
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const nl = Math.hypot(nx, ny, nz)
      if (nl < 1e-4) continue
      nx /= nl; ny /= nl; nz /= nl
      // Strictly upward-facing pitched roof slopes only (skips flat concrete dak & underside soffit!)
      if (ny < 0.34 || ny > 0.985) continue

      const dPlane = nx * t.ax + ny * t.ay + nz * t.az
      const key = `${Math.round(nx * 16)},${Math.round(ny * 16)},${Math.round(nz * 16)},${Math.round(dPlane * 6)}`
      let g = groups.get(key)
      if (!g) {
        // Horizontal eave right axis R = normalize(cross(N, [0,1,0])) = (-nz, 0, nx)
        const rLen = Math.hypot(nz, nx) || 1
        const rx = -nz / rLen, ry = 0, rz = nx / rLen
        // Down-slope tangent S = normalize(cross(N, R))
        let sx = ny * rz - nz * ry
        let sy = nz * rx - nx * rz
        let sz = nx * ry - ny * rx
        const sLen = Math.hypot(sx, sy, sz) || 1
        sx /= sLen; sy /= sLen; sz /= sLen
        if (sy > 0) { sx = -sx; sy = -sy; sz = -sz }
        g = {
          rx, ry, rz, nx, ny, nz, sx, sy, sz,
          ox: t.ax, oy: t.ay, oz: t.az,
          tris2d: [],
          uMin: Infinity, uMax: -Infinity, vMin: Infinity, vMax: -Infinity,
        }
        groups.set(key, g)
      }
      const proj = (px: number, py: number, pz: number): [number, number] => {
        const dx = px - g!.ox, dy = py - g!.oy, dz = pz - g!.oz
        return [dx * g!.rx + dy * g!.ry + dz * g!.rz, dx * g!.sx + dy * g!.sy + dz * g!.sz]
      }
      const [u0, v0] = proj(t.ax, t.ay, t.az)
      const [u1, v1] = proj(t.bx, t.by, t.bz)
      const [u2, v2] = proj(t.cx, t.cy, t.cz)
      g.tris2d.push([u0, v0, u1, v1, u2, v2])
      g.uMin = Math.min(g.uMin, u0, u1, u2); g.uMax = Math.max(g.uMax, u0, u1, u2)
      g.vMin = Math.min(g.vMin, v0, v1, v2); g.vMax = Math.max(g.vMax, v0, v1, v2)
    }

    const ptInAnyTri = (tris: [number, number, number, number, number, number][], pu: number, pv: number): boolean => {
      for (let i = 0; i < tris.length; i++) {
        const [ax, ay, bx, by, cx, cy] = tris[i]
        const d1 = (pu - bx) * (ay - by) - (ax - bx) * (pv - by)
        const d2 = (pu - cx) * (by - cy) - (bx - cx) * (pv - cy)
        const d3 = (pu - ax) * (cy - ay) - (cx - ax) * (pv - ay)
        const hasNeg = (d1 < -1e-4) || (d2 < -1e-4) || (d3 < -1e-4)
        const hasPos = (d1 > 1e-4) || (d2 > 1e-4) || (d3 > 1e-4)
        if (!(hasNeg && hasPos)) return true
      }
      return false
    }

    // Estimate total roof area to pick clean Genteng pitch (0.28m x 0.36m, widening slightly on giant estates to stay <= 2200 tiles)
    let estArea = 0
    for (const g of groups.values()) {
      estArea += Math.max(0, (g.uMax - g.uMin) * (g.vMax - g.vMin))
    }
    const scaleStep = estArea > 200 ? Math.min(1.5, Math.sqrt(estArea / 180)) : 1.0
    const du = 0.28 * scaleStep
    const dv = 0.36 * scaleStep
    const tileW = du * 0.96
    const tileH = 0.036
    const tileL = dv * 1.06

    const instData: number[] = []
    const MAX_TILES = 2200

    for (const g of groups.values()) {
      if (instData.length / 16 >= MAX_TILES) break
      const uStart = g.uMin + du * 0.5
      const vStart = g.vMin + dv * 0.5
      for (let v = vStart; v <= g.vMax - dv * 0.32; v += dv) {
        for (let u = uStart; u <= g.uMax - du * 0.32; u += du) {
          if (instData.length / 16 >= MAX_TILES) break
          // Require center + inset corners inside roof mesh -> automatically respects skylights, valleys & gable edges!
          if (!ptInAnyTri(g.tris2d, u, v)) continue
          if (!ptInAnyTri(g.tris2d, u - du * 0.36, v - dv * 0.36)) continue
          if (!ptInAnyTri(g.tris2d, u + du * 0.36, v + dv * 0.36)) continue
          const px = g.ox + g.rx * u + g.sx * v + g.nx * 0.006
          const py = g.oy + g.ry * u + g.sy * v + g.ny * 0.006
          const pz = g.oz + g.rz * u + g.sz * v + g.nz * 0.006
          instData.push(
            g.rx, g.ry, g.rz, tileW,
            g.nx, g.ny, g.nz, tileH,
            g.sx, g.sy, g.sz, tileL,
            px, py, pz, 0.0,
          )
        }
      }
    }

    if (instData.length >= 16) {
      this.gl2.bindBuffer(this.gl2.ARRAY_BUFFER, this.roofTileInstBuf)
      this.gl2.bufferData(this.gl2.ARRAY_BUFFER, new Float32Array(instData), this.gl2.STATIC_DRAW)
      this.roofTileInstCount = instData.length / 16
    }
  }

  /** Build lightweight architectural neighborhood context (neighbor house silhouettes, street lamps & road curbs #122). */
  private buildNeighborhoodContext(lotW: number, lotD: number) {
    const gl = this.gl
    if (!gl) return
    for (const p of this.contextPrims) {
      gl.deleteBuffer(p.posBuf)
      gl.deleteBuffer(p.normBuf)
      gl.deleteBuffer(p.idxBuf)
    }
    this.contextPrims = []

    const [hMinX, hMaxX, _hMinY, hMaxY, hMinZ, hMaxZ] = this.houseBounds
    const x0 = Math.min(0, hMinX)
    const x1 = Math.max(lotW > 1 ? lotW : 6, hMaxX)
    const zBack = Math.min(lotD > 1 ? -lotD : -12, hMinZ)
    const zFront = Math.max(0, hMaxZ)
    const storyH = Math.max(3.6, Math.min(6.4, hMaxY * 0.92))

    type MeshAcc = { pos: number[]; norm: number[]; idx: number[] }
    const makeAcc = (): MeshAcc => ({ pos: [], norm: [], idx: [] })
    const pushBox = (acc: MeshAcc, cx: number, y0: number, cz: number, w: number, h: number, d: number) => {
      const hx = w * 0.5, hz = d * 0.5, y1 = y0 + h
      const faces: [number[], number[]][] = [
        [[cx - hx, y0, cz + hz, cx + hx, y0, cz + hz, cx + hx, y1, cz + hz, cx - hx, y1, cz + hz], [0, 0, 1]],
        [[cx + hx, y0, cz - hz, cx - hx, y0, cz - hz, cx - hx, y1, cz - hz, cx + hx, y1, cz - hz], [0, 0, -1]],
        [[cx + hx, y0, cz + hz, cx + hx, y0, cz - hz, cx + hx, y1, cz - hz, cx + hx, y1, cz + hz], [1, 0, 0]],
        [[cx - hx, y0, cz - hz, cx - hx, y0, cz + hz, cx - hx, y1, cz + hz, cx - hx, y1, cz - hz], [-1, 0, 0]],
        [[cx - hx, y1, cz + hz, cx + hx, y1, cz + hz, cx + hx, y1, cz - hz, cx - hx, y1, cz - hz], [0, 1, 0]],
        [[cx - hx, y0, cz - hz, cx + hx, y0, cz - hz, cx + hx, y0, cz + hz, cx - hx, y0, cz + hz], [0, -1, 0]],
      ]
      for (const [pts, n] of faces) {
        const base = acc.pos.length / 3
        acc.pos.push(...pts)
        for (let k = 0; k < 4; k++) acc.norm.push(n[0], n[1], n[2])
        acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }

    const massAcc = makeAcc()
    const glassAcc = makeAcc()
    const poleAcc = makeAcc()
    const lampAcc = makeAcc()

    const addNeighborHouse = (cx: number, cz: number, w: number, h: number, d: number, frontZSign: number) => {
      // Subtle matte architectural context massing + minimalist canopy slab + perimeter fence
      pushBox(massAcc, cx, -0.26, cz, w, h, d)
      pushBox(massAcc, cx, h - 0.14, cz, w + 0.45, 0.20, d + 0.45)
      pushBox(massAcc, cx, -0.26, cz + frontZSign * (d * 0.5 + 1.3), w + 0.3, 1.25, 0.14)
      // Subtle understated architectural window ribbons (never competing with the main hero house!)
      const fz = cz + frontZSign * (d * 0.5 + 0.015)
      pushBox(glassAcc, cx - w * 0.20, 1.35, fz, w * 0.28, 1.05, 0.04)
      pushBox(glassAcc, cx + w * 0.20, 1.35, fz, w * 0.24, 1.05, 0.04)
      if (h > 4.6) {
        pushBox(glassAcc, cx, 4.25, fz, w * 0.48, 0.95, 0.04)
      }
    }

    const lotMidZ = (zBack + zFront) * 0.5 - 1.1
    // Left & Right neighboring modern houses with generous 2.6m architectural setback outside the lot fence
    addNeighborHouse(x0 - 5.4, lotMidZ, 5.6, Math.min(5.4, storyH * 0.88), Math.min(8.6, Math.max(6.2, (zFront - zBack) * 0.66)), 1)
    addNeighborHouse(x1 + 5.4, lotMidZ - 0.4, 5.6, Math.max(3.4, storyH * 0.70), Math.min(8.4, Math.max(6.0, (zFront - zBack) * 0.62)), 1)
    // Opposite-side street houses set well past default Fasad Hero camera eye (zFront + 22m) so exterior cameras stay 100% unobstructed!
    addNeighborHouse((x0 + x1) * 0.5 - 5.2, zFront + 22.5, 6.2, 3.6, 6.5, -1)
    addNeighborHouse((x0 + x1) * 0.5 + 5.2, zFront + 22.8, 6.0, 3.8, 6.5, -1)

    // Opposite-side curb + sidewalk strip along the front road
    pushBox(massAcc, (x0 + x1) * 0.5, -0.26, zFront + 7.45, (x1 - x0) + 32.0, 0.14, 1.25)

    // 2 Minimalist architectural matte-black street lamp poles along the front sidewalk (auto-glow at night!)
    for (const lx of [x0 - 1.8, x1 + 1.8]) {
      const lz = zFront + 1.15
      pushBox(poleAcc, lx, -0.26, lz, 0.10, 4.0, 0.10)
      pushBox(poleAcc, lx, 3.70, lz + 0.34, 0.10, 0.08, 0.72)
      pushBox(lampAcc, lx, 3.64, lz + 0.60, 0.16, 0.06, 0.26)
    }

    const pushPrim = (acc: MeshAcc, matIndex: number, color: [number, number, number, number], metallic: number, roughness: number) => {
      if (acc.idx.length === 0) return
      const posBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(acc.pos), gl.STATIC_DRAW)
      const normBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(acc.norm), gl.STATIC_DRAW)
      const idxBuf = gl.createBuffer()!
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(acc.idx), gl.STATIC_DRAW)
      this.contextPrims.push({
        posBuf, normBuf, idxBuf,
        idxCount: acc.idx.length,
        idxType: gl.UNSIGNED_SHORT,
        matIndex, color, metallic, roughness,
        isTransparent: false, isRoof: false, isLawn: false, isEnvContext: true,
        edgeBuf: null, edgeVertCount: 0,
      })
    }

    pushPrim(massAcc, 97, [0.90, 0.89, 0.86, 1.0], 0.0, 0.90)
    pushPrim(glassAcc, 6, [0.22, 0.27, 0.32, 1.0], 0.25, 0.24)
    pushPrim(poleAcc, 6, [0.14, 0.15, 0.17, 1.0], 0.55, 0.36)
    pushPrim(lampAcc, 15, [1.0, 0.90, 0.72, 1.0], 0.0, 0.12)
  }

  public setInteractiveDoors(doors: InteractiveDoor3D[]) {
    const prevMap = new Map(this.interactiveDoors.map(d => [d.openingId, d]))
    this.interactiveDoors = doors.map(d => {
      const old = prevMap.get(d.openingId)
      return old
        ? { ...d, openFrac: old.openFrac, targetOpen: old.targetOpen, manualLock: old.manualLock }
        : d
    })
  }

  public getDoorsState(): { openingId: number; openFrac: number; hx: number; hz: number; ux: number; uz: number; widthM: number }[] {
    return this.interactiveDoors.map(d => ({
      openingId: d.openingId, openFrac: d.openFrac, hx: d.hx, hz: d.hz, ux: d.ux, uz: d.uz, widthM: d.widthM,
    }))
  }

  public areMostDoorsOpen(): boolean {
    if (this.interactiveDoors.length === 0) return false
    const openCnt = this.interactiveDoors.filter(d => d.targetOpen > 0.5).length
    return openCnt * 2 >= this.interactiveDoors.length
  }

  public toggleAllDoors(open: boolean) {
    for (const d of this.interactiveDoors) {
      d.targetOpen = open ? 1 : 0
      d.manualLock = true
    }
    this.ensureDoorAnimLoop()
  }

  public teleportWalk(wxM: number, wzM: number) {
    this.stopFlyTour()
    this.walkPos[0] = wxM
    this.walkPos[2] = wzM
    if (this.mode !== "walk") this.setMode("walk")
    else {
      this.updateWalkDoorProximity()
      this.render()
    }
  }

  public tryToggleDoorByRay(
    origin: [number, number, number],
    dir: [number, number, number],
  ): { openingId: number; code: string; open: boolean } | null {
    if (this.blueprintMode || this.xrayMode || this.interactiveDoors.length === 0) return null
    let bestT = 18.0
    let hit: InteractiveDoor3D | null = null
    for (const d of this.interactiveDoors) {
      const cx = d.hx + d.ux * d.widthM * 0.5
      const cy = d.hy + d.heightM * 0.5
      const cz = d.hz + d.uz * d.widthM * 0.5
      const rx = Math.max(0.32, Math.abs(d.ux) * d.widthM * 0.5 + 0.25)
      const rz = Math.max(0.32, Math.abs(d.uz) * d.widthM * 0.5 + 0.25)
      const ry = d.heightM * 0.5 + 0.05
      const minX = cx - rx, maxX = cx + rx, minY = cy - ry, maxY = cy + ry, minZ = cz - rz, maxZ = cz + rz
      let tmin = 0.05, tmax = 40.0
      const axes: [number, number, number, number][] = [
        [origin[0], dir[0], minX, maxX],
        [origin[1], dir[1], minY, maxY],
        [origin[2], dir[2], minZ, maxZ],
      ]
      let ok = true
      for (const [o, dd, lo, hi] of axes) {
        if (Math.abs(dd) < 1e-6) {
          if (o < lo || o > hi) { ok = false; break }
        } else {
          let t1 = (lo - o) / dd, t2 = (hi - o) / dd
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2)
          if (tmin > tmax) { ok = false; break }
        }
      }
      if (ok && tmin < bestT) {
        bestT = tmin
        hit = d
      }
    }
    if (!hit) return null
    hit.targetOpen = hit.targetOpen > 0.5 ? 0 : 1
    hit.manualLock = true
    this.ensureDoorAnimLoop()
    return { openingId: hit.openingId, code: hit.code, open: hit.targetOpen > 0.5 }
  }

  private updateWalkDoorProximity() {
    if (!this.autoOpenDoorsInWalk || this.mode !== "walk") return
    let changed = false
    for (const d of this.interactiveDoors) {
      if (d.manualLock) continue
      const cx = d.hx + d.ux * d.widthM * 0.5
      const cz = d.hz + d.uz * d.widthM * 0.5
      const distH = Math.hypot(this.walkPos[0] - cx, this.walkPos[2] - cz)
      const distV = Math.abs(this.walkPos[1] - (d.hy + 1.1))
      const want = distH < 2.25 && distV < 1.85 ? 1 : 0
      if (d.targetOpen !== want) {
        d.targetOpen = want
        changed = true
      }
    }
    if (changed) this.ensureDoorAnimLoop()
  }

  private ensureDoorAnimLoop() {
    if (this.doorAnimRaf !== null) return
    this.lastDoorTick = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.008, (now - this.lastDoorTick) / 1000))
      this.lastDoorTick = now
      let anyMoving = false
      for (const d of this.interactiveDoors) {
        const diff = d.targetOpen - d.openFrac
        if (Math.abs(diff) > 0.004) {
          d.openFrac += diff * Math.min(1, dt * 9.0)
          anyMoving = true
        } else if (d.openFrac !== d.targetOpen) {
          d.openFrac = d.targetOpen
          anyMoving = true
        }
      }
      this.render()
      if (anyMoving) {
        this.doorAnimRaf = requestAnimationFrame(tick)
      } else {
        this.doorAnimRaf = null
      }
    }
    this.doorAnimRaf = requestAnimationFrame(tick)
  }

  private initShadowFbo() {
    const gl = this.gl!
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

    const depthRb = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb)
    gl.renderbufferStorage(gl.RENDERBUFFER, this.gl2 ? this.gl2.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE)

    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb)
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (status === gl.FRAMEBUFFER_COMPLETE) {
      this.shadowFbo = fbo
      this.shadowTex = tex
    }
  }

  public isAvailable(): boolean {
    return this.gl !== null
  }

  public invalidateShadows() {
    this.shadowDirty = true
  }

  public setPointLights(lights: PointLight3D[]) {
    this.pointLights = lights.slice(0, 12)
  }

  private parseGlbToPrims(glb: Uint8Array, isAsset: boolean): {
    prims: GlbPrim[]
    bounds: [number, number, number, number, number, number] | null
    roofTris?: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; cx: number; cy: number; cz: number }[]
    roofColor?: [number, number, number, number]
  } {
    const gl = this.gl!
    const out: GlbPrim[] = []
    const roofTris: { ax: number; ay: number; az: number; bx: number; by: number; bz: number; cx: number; cy: number; cz: number }[] = []
    let roofColor: [number, number, number, number] = [0.68, 0.29, 0.16, 1.0]
    if (glb.length < 28) return { prims: out, bounds: null }

    const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
    const jsonLen = dv.getUint32(12, true)
    const jsonStr = new TextDecoder().decode(glb.subarray(20, 20 + jsonLen))
    const gltf = JSON.parse(jsonStr)
    const binStart = 20 + jsonLen + 8
    const binBytes = glb.subarray(binStart)

    let minX = Infinity, maxX = -Infinity
    let minY = Infinity, maxY = -Infinity
    let minZ = Infinity, maxZ = -Infinity

    const meshes = gltf.meshes ?? []
    for (const mesh of meshes) {
      for (const pr of mesh.primitives ?? []) {
        if (pr.attributes?.POSITION === undefined || pr.attributes?.NORMAL === undefined || pr.indices === undefined) continue
        const posAcc = gltf.accessors[pr.attributes.POSITION]
        const normAcc = gltf.accessors[pr.attributes.NORMAL]
        const idxAcc = gltf.accessors[pr.indices]
        if (posAcc.bufferView === undefined || normAcc.bufferView === undefined || idxAcc.bufferView === undefined) continue

        const posBv = gltf.bufferViews[posAcc.bufferView]
        const normBv = gltf.bufferViews[normAcc.bufferView]
        const idxBv = gltf.bufferViews[idxAcc.bufferView]

        const posOff = (posBv.byteOffset ?? 0) + (posAcc.byteOffset ?? 0)
        const normOff = (normBv.byteOffset ?? 0) + (normAcc.byteOffset ?? 0)
        const idxOff = (idxBv.byteOffset ?? 0) + (idxAcc.byteOffset ?? 0)

        const posData = binBytes.slice(posOff, posOff + posAcc.count * 12)
        const normData = binBytes.slice(normOff, normOff + normAcc.count * 12)

        const idxBuf = gl.createBuffer()!
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
        let idxType: number = gl.UNSIGNED_SHORT
        let idxCpu: Uint16Array | Uint32Array
        if (idxAcc.componentType === 5123) {
          const raw16 = binBytes.slice(idxOff, idxOff + idxAcc.count * 2)
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw16, gl.STATIC_DRAW)
          idxCpu = new Uint16Array(raw16.buffer, raw16.byteOffset, idxAcc.count)
          idxType = gl.UNSIGNED_SHORT
        } else if (idxAcc.componentType === 5125) {
          const raw32 = new Uint32Array(binBytes.buffer, binBytes.byteOffset + idxOff, idxAcc.count)
          if (this.supportsUint32) {
            const copy32 = raw32.slice()
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, copy32, gl.STATIC_DRAW)
            idxCpu = copy32
            idxType = gl.UNSIGNED_INT
          } else {
            const copy16 = new Uint16Array(raw32)
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, copy16, gl.STATIC_DRAW)
            idxCpu = copy16
            idxType = gl.UNSIGNED_SHORT
          }
        } else {
          // UNSIGNED_BYTE (5121) -> promote to Uint16Array
          const raw8 = binBytes.subarray(idxOff, idxOff + idxAcc.count)
          const u16 = new Uint16Array(idxAcc.count)
          for (let k = 0; k < idxAcc.count; k++) u16[k] = raw8[k]
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, u16, gl.STATIC_DRAW)
          idxCpu = u16
          idxType = gl.UNSIGNED_SHORT
        }

        const rawMatIdx = pr.material ?? 0
        const mat = gltf.materials?.[rawMatIdx]
        const pbr = mat?.pbrMetallicRoughness ?? {}
        const cf = pbr.baseColorFactor ?? [0.85, 0.85, 0.85, 1.0]
        const emissive = mat?.emissiveFactor ?? [0, 0, 0]
        const isEmissive = isAsset && (emissive[0] + emissive[1] + emissive[2] > 0.4)
        const isWaterAsset = isAsset && typeof mat?.name === "string" && mat.name.toLowerCase().includes("water")
        const isGlassAsset = isAsset && !isWaterAsset && (mat?.alphaMode === "BLEND" || cf[3] < 0.96)
        const matName = typeof mat?.name === "string" ? mat.name : ""
        let xrayLayer: "struct" | "water" | "electric" | undefined
        let xrayTier: "foundation" | "frame" | "truss" | undefined
        if (matName === "XrayFoundation") { xrayLayer = "struct"; xrayTier = "foundation" }
        else if (matName === "XrayStruct") { xrayLayer = "struct"; xrayTier = "frame" }
        else if (matName === "XrayTruss") { xrayLayer = "struct"; xrayTier = "truss" }
        else if (matName === "XrayWaterClean" || matName === "XrayWaterWaste") xrayLayer = "water"
        else if (matName === "XrayElectric") xrayLayer = "electric"
        const matIdx = xrayLayer ? 92 : isAsset ? (isWaterAsset ? 14 : isEmissive ? 91 : isGlassAsset ? 3 : 90) : rawMatIdx

        const isLawn = !isAsset && (mat?.name === "Lawn" || mat?.name === "Asphalt" || rawMatIdx === 11 || rawMatIdx === 13)
        const isBark = !isAsset && (mat?.name === "TreeBark" || rawMatIdx === 19)
        const isFoliage = !isAsset && (mat?.name === "Foliage" || rawMatIdx === 12 || isBark)
        const isEnvContext = isLawn || isFoliage
        const effMatIdx = isBark ? 5 : matIdx
        if ((!isAsset && (mat?.name === "Water" || rawMatIdx === 14)) || isWaterAsset) this.hasWater = true
        const isWallOrRoof = !isAsset && (mat?.name === "Walls" || mat?.name === "Roof" || rawMatIdx === 0 || rawMatIdx === 4)
        if ((isWallOrRoof || isAsset) && posAcc.min && posAcc.max) {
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

        let edgeBuf: WebGLBuffer | null = null
        let edgeVertCount = 0
        if (!isAsset && !isEnvContext) {
          const edgeVerts = extractSharpEdges(posData, idxCpu)
          if (edgeVerts.length >= 6) {
            edgeBuf = gl.createBuffer()
            gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuf)
            gl.bufferData(gl.ARRAY_BUFFER, edgeVerts, gl.STATIC_DRAW)
            edgeVertCount = edgeVerts.length / 3
          }
        }

        if (!isAsset && (mat?.name === "Roof" || rawMatIdx === 4)) {
          roofColor = [cf[0], cf[1], cf[2], cf[3]]
          const pF32 = new Float32Array(posData.buffer, posData.byteOffset, posAcc.count * 3)
          const tCnt = Math.floor(idxCpu.length / 3)
          for (let ti = 0; ti < tCnt; ti++) {
            const i0 = idxCpu[ti * 3] * 3
            const i1 = idxCpu[ti * 3 + 1] * 3
            const i2 = idxCpu[ti * 3 + 2] * 3
            roofTris.push({
              ax: pF32[i0], ay: pF32[i0 + 1], az: pF32[i0 + 2],
              bx: pF32[i1], by: pF32[i1 + 1], bz: pF32[i1 + 2],
              cx: pF32[i2], cy: pF32[i2 + 1], cz: pF32[i2 + 2],
            })
          }
        }

        out.push({
          posBuf,
          normBuf,
          idxBuf,
          idxCount: idxAcc.count,
          idxType,
          matIndex: effMatIdx,
          color: [cf[0], cf[1], cf[2], cf[3]],
          metallic: pbr.metallicFactor ?? 0.0,
          roughness: pbr.roughnessFactor ?? (isAsset ? 0.55 : 0.78),
          isTransparent: mat?.alphaMode === "BLEND" || cf[3] < 0.99 || (!isAsset && rawMatIdx === 14),
          isRoof: !isAsset && (mat?.name === "Roof" || mat?.name === "Gable" || rawMatIdx === 4 || rawMatIdx === 16),
          isLawn,
          isEnvContext,
          xrayLayer,
          xrayTier,
          edgeBuf,
          edgeVertCount,
        })
      }
    }
    return {
      prims: out,
      bounds: Number.isFinite(minX) ? [minX, maxX, minY, maxY, minZ, maxZ] : null,
      roofTris,
      roofColor,
    }
  }

  public registerAssetGlb(assetId: string, glb: Uint8Array) {
    if (!this.gl) return
    const prev = this.assetCache.get(assetId)
    if (prev) {
      for (const p of prev) {
        this.gl.deleteBuffer(p.posBuf)
        this.gl.deleteBuffer(p.normBuf)
        this.gl.deleteBuffer(p.idxBuf)
      }
    }
    const { prims, bounds } = this.parseGlbToPrims(glb, true)
    this.assetCache.set(assetId, prims)
    if (bounds) {
      const [bx0, bx1, by0, by1, bz0, bz1] = bounds
      const cx = (bx0 + bx1) * 0.5
      const cy = (by0 + by1) * 0.5
      const cz = (bz0 + bz1) * 0.5
      const r = Math.max(0.25, Math.hypot(bx1 - bx0, by1 - by0, bz1 - bz0) * 0.55)
      this.assetBounds.set(assetId, { cx, cy, cz, r })
    } else {
      this.assetBounds.set(assetId, { cx: 0, cy: 0.6, cz: 0, r: 1.5 })
    }
    this.shadowDirty = true
    this.scheduleRender(false)
  }

  public async ensureAssetLoaded(assetId: string, url: string) {
    if (!this.gl || this.assetCache.has(assetId) || this.assetLoading.has(assetId)) return
    this.assetLoading.add(assetId)
    try {
      const resp = await fetch(url)
      if (resp.ok) {
        const buf = new Uint8Array(await resp.arrayBuffer())
        this.registerAssetGlb(assetId, buf)
      }
    } catch {
      // Offline / missing optional asset silently ignored
    } finally {
      this.assetLoading.delete(assetId)
    }
  }

  public setAssetInstances(instances: AssetInstance3D[]) {
    this.assetInstances = instances
    this.dragOverrides.clear()
    for (const inst of instances) {
      if (inst.url && !this.assetCache.has(inst.assetId)) {
        void this.ensureAssetLoaded(inst.assetId, inst.url)
      }
    }
    this.shadowDirty = true
    this.render()
  }

  public setFootprintOverlays(boxes: FootprintOverlay3D[]) {
    this.footprintOverlays = boxes
    this.render()
  }

  public setGhostAsset(inst: AssetInstance3D | null) {
    this.ghostAsset = inst
    if (inst?.url && !this.assetCache.has(inst.assetId)) {
      void this.ensureAssetLoaded(inst.assetId, inst.url)
    }
    this.render()
  }

  public setDragAssetOverride(fixtureId: number | null, pos?: { x_m: number; y_m: number; z_m: number; rot_rad: number }) {
    this.dragOverrides.clear()
    if (fixtureId !== null && pos) {
      this.dragOverrides.set(fixtureId, pos)
    }
    this.render()
  }

  /** Set multi-story staircase ramps & exact story floor elevations (m) so Walk View climbs smoothly between floors (#110, #117). */
  public setStairRamps(ramps: StairRamp3D[], floorElevsM: number[] = [0]) {
    this.stairRamps = ramps
    this.floorElevsM = floorElevsM.length > 0 ? floorElevsM : [0]
  }

  /** Set structural wall & closed-door colliders across all stories for Walk View physics (#117). */
  public setWalkColliders(walls: WalkWallCollider3D[]) {
    this.walkWalls = walls
  }

  private resolveWalkCollision(x: number, y: number, z: number): [number, number] {
    if (!this.walkCollision || this.walkWalls.length === 0) return [x, z]
    let px = x, pz = z
    const radius = 0.24
    for (let iter = 0; iter < 2; iter++) {
      for (const w of this.walkWalls) {
        if (y < w.yMin_m - 0.15 || y > w.yMax_m + 0.15) continue
        const dx = w.bx_m - w.ax_m
        const dz = w.bz_m - w.az_m
        const len = Math.hypot(dx, dz)
        if (len < 0.08) continue
        const tx = dx / len
        const tz = dz / len
        const s = (px - w.ax_m) * tx + (pz - w.az_m) * tz
        const sc = Math.max(0, Math.min(len, s))
        const qx = w.ax_m + tx * sc
        const qz = w.az_m + tz * sc
        const vx = px - qx
        const vz = pz - qz
        const dist = Math.hypot(vx, vz)
        const minD = w.halfT_m + radius
        if (dist >= minD) continue

        // Allow passing smoothly through Archways and currently open doors; closed locked doors block!
        let canPass = false
        for (const op of w.openings) {
          if (s >= op.s0_m + 0.12 && s <= op.s1_m - 0.12) {
            if (op.passable) { canPass = true; break }
            const door = this.interactiveDoors.find(d => d.openingId === op.openingId)
            if (!door || door.openFrac >= 0.40 || (this.autoOpenDoorsInWalk && !door.manualLock && door.targetOpen >= 0.5)) {
              canPass = true
              break
            }
          }
        }
        if (canPass) continue

        let nx = -tz, nz = tx
        if (dist > 1e-4) {
          nx = vx / dist
          nz = vz / dist
        }
        px = qx + nx * minD
        pz = qz + nz * minD
      }
    }
    return [px, pz]
  }

  /** Teleport Walk View camera cleanly to a given floor elevation in meters (#110). */
  public setWalkFloorElevation(floorElevationM: number) {
    this.walkPos[1] = Math.max(0.6, Math.min(12.0, floorElevationM + 1.65))
    this.updateWalkDoorProximity()
    this.render()
  }

  public getWalkFloorIndex(): number {
    const eyeFloor = this.walkPos[1] - 1.65
    let bestIdx = 0
    let bestDiff = Infinity
    for (let i = 0; i < this.floorElevsM.length; i++) {
      const d = Math.abs(eyeFloor - this.floorElevsM[i])
      if (d < bestDiff) { bestDiff = d; bestIdx = i }
    }
    return bestIdx
  }

  /** Upload or clear a tiled real-photo PBR texture (wall or floor) with power-of-two mipmaps (#111). */
  public setCustomTexture(slot: "wall" | "floor", img: HTMLImageElement | null, tileSizeM?: number) {
    const gl = this.gl
    if (!gl) return
    if (tileSizeM !== undefined && tileSizeM >= 0.15 && tileSizeM <= 6.0) {
      this.customTexTileM = tileSizeM
    }
    const prev = slot === "wall" ? this.customWallTex : this.customFloorTex
    if (prev) gl.deleteTexture(prev)
    if (!img) {
      if (slot === "wall") { this.customWallTex = null; this.customWallTexOn = false }
      else { this.customFloorTex = null; this.customFloorTexOn = false }
      this.render()
      return
    }
    const pot = document.createElement("canvas")
    pot.width = 512
    pot.height = 512
    const pctx = pot.getContext("2d")
    if (!pctx) return
    pctx.drawImage(img, 0, 0, 512, 512)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pot)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    if (slot === "wall") { this.customWallTex = tex; this.customWallTexOn = true }
    else { this.customFloorTex = tex; this.customFloorTexOn = true }
    this.render()
  }

  public setCustomTexTileSize(tileSizeM: number) {
    this.customTexTileM = Math.max(0.15, Math.min(6.0, tileSizeM))
    this.render()
  }

  public hasCustomTexture(slot: "wall" | "floor"): boolean {
    return slot === "wall" ? this.customWallTexOn : this.customFloorTexOn
  }

  /** Set or clear the 3D Laser Measure beam & endpoint crosshairs (#081). */
  public setMeasureLine3D(a: [number, number, number] | null, b: [number, number, number] | null = null) {
    this.measureLine3D = a ? { a, b } : null
    this.render()
  }

  /** Restore a persisted CameraBookmark state directly (#081). */
  public setCameraState(st: {
    mode: "orbit" | "walk"
    yaw: number
    pitch: number
    dist: number
    target: [number, number, number]
  }) {
    this.stopFlyTour()
    this.hasCameraInitialized = true
    if (st.mode === "walk") {
      this.mode = "walk"
      this.walkPos = [st.target[0], st.target[1], st.target[2]]
      this.walkYaw = st.yaw
      this.walkPitch = Math.max(-1.0, Math.min(1.0, st.pitch))
    } else {
      this.mode = "orbit"
      this.yaw = st.yaw
      this.pitch = Math.max(0.08, Math.min(1.48, st.pitch))
      this.dist = Math.max(1.2, Math.min(90, st.dist))
      this.target = [st.target[0], st.target[1], st.target[2]]
    }
    this.render()
  }

  private rayFromClient(clientX: number, clientY: number): { origin: [number, number, number]; dir: [number, number, number] } | null {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return null
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2
    const aspect = rect.width / Math.max(1, rect.height)
    const cam = this.getCameraBasis(aspect)
    const dx = cam.fwd[0] + ndcX * aspect * cam.tanHalfFov * cam.right[0] + ndcY * cam.tanHalfFov * cam.up[0]
    const dy = cam.fwd[1] + ndcX * aspect * cam.tanHalfFov * cam.right[1] + ndcY * cam.tanHalfFov * cam.up[1]
    const dz = cam.fwd[2] + ndcX * aspect * cam.tanHalfFov * cam.right[2] + ndcY * cam.tanHalfFov * cam.up[2]
    const dl = Math.hypot(dx, dy, dz) || 1
    return { origin: cam.eye, dir: [dx / dl, dy / dl, dz / dl] }
  }

  /** Project a browser client coordinate (e.g. Drag & Drop over 3D canvas) onto the horizontal floor plane Y = floorY_m. */
  public screenToWorldFloor(clientX: number, clientY: number, floorY_m = 0): { x_mm: number; y_mm: number } | null {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return null
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2
    const aspect = rect.width / Math.max(1, rect.height)
    const cam = this.getCameraBasis(aspect)
    const dx = cam.fwd[0] + ndcX * aspect * cam.tanHalfFov * cam.right[0] + ndcY * cam.tanHalfFov * cam.up[0]
    const dy = cam.fwd[1] + ndcX * aspect * cam.tanHalfFov * cam.right[1] + ndcY * cam.tanHalfFov * cam.up[1]
    const dz = cam.fwd[2] + ndcX * aspect * cam.tanHalfFov * cam.right[2] + ndcY * cam.tanHalfFov * cam.up[2]
    if (Math.abs(dy) < 1e-4) return null
    const t = (floorY_m - cam.eye[1]) / dy
    if (t <= 0.1 || t > 140) return null
    const wx_m = cam.eye[0] + dx * t
    const wz_m = cam.eye[2] + dz * t
    // Inverse of mm_to_gltf: wx_mm = X * 1000, wy_mm = -Z * 1000
    return { x_mm: Math.round(wx_m * 1000), y_mm: Math.round(-wz_m * 1000) }
  }

  public markCameraNeedsFrame() {
    this.hasCameraInitialized = false
  }

  public getCameraState() {
    return {
      mode: this.mode,
      yaw: this.yaw,
      pitch: this.pitch,
      dist: this.dist,
      target: [...this.target],
      walkPos: [...this.walkPos],
      walkYaw: this.walkYaw,
      walkPitch: this.walkPitch,
    }
  }

  public loadXrayGlb(glb: Uint8Array) {
    const gl = this.gl
    if (!gl || glb.length < 28) return
    for (const p of this.xrayPrims) {
      gl.deleteBuffer(p.posBuf)
      gl.deleteBuffer(p.normBuf)
      gl.deleteBuffer(p.idxBuf)
      if (p.edgeBuf) gl.deleteBuffer(p.edgeBuf)
    }
    const parsed = this.parseGlbToPrims(glb, false)
    this.xrayPrims = parsed.prims
    if (this.xrayMode || (this.blueprintMode && this.blueprintShowXray)) this.render()
  }

  public loadGlb(glb: Uint8Array, _lotWidthM: number, _lotDepthM: number, resetCamera = false) {
    const gl = this.gl
    if (!gl || glb.length < 28) return

    for (const p of this.prims) {
      gl.deleteBuffer(p.posBuf)
      gl.deleteBuffer(p.normBuf)
      gl.deleteBuffer(p.idxBuf)
      if (p.edgeBuf) gl.deleteBuffer(p.edgeBuf)
    }
    this.hasWater = false
    const parsed = this.parseGlbToPrims(glb, false)
    this.prims = parsed.prims

    if (parsed.bounds) {
      const [minX, maxX, minY, maxY, minZ, maxZ] = parsed.bounds
      this.houseBounds = [minX, maxX, minY, maxY, minZ, maxZ]
      this.center = [(minX + maxX) * 0.5, (minY + maxY) * 0.44, (minZ + maxZ) * 0.5]
      this.radius = Math.max(4.5, Math.hypot(maxX - minX, maxZ - minZ) * 0.56)
      this.maxY = Math.max(3.5, maxY)
      if (!this.hasCameraInitialized || resetCamera) {
        this.target = [this.center[0], this.center[1] * 0.88, this.center[2] + 0.5]
        this.dist = Math.max(15.6, this.radius * 2.75)
        this.yaw = 0.42
        this.pitch = 0.125
        this.walkPos = [(minX + maxX) * 0.5, 1.65, maxZ + 2.6]
        this.walkYaw = 0
        this.walkPitch = -0.02
        this.hasCameraInitialized = true
      }
    }

    this.buildInstancedRoofTiles(parsed.roofTris || [], parsed.roofColor || [0.68, 0.29, 0.16, 1.0])
    this.buildNeighborhoodContext(_lotWidthM, _lotDepthM)

    this.shadowDirty = true
    this.render()
  }

  public setCameraPreset(preset: "exterior" | "angle34" | "birdeye" | "living" | "rear") {
    if (preset === "exterior") {
      this.setMode("orbit")
      this.target = [this.center[0], this.center[1] * 0.88, this.center[2] + 0.5]
      this.yaw = 0.42
      this.pitch = 0.125
      this.dist = Math.max(15.6, this.radius * 2.75)
    } else if (preset === "angle34") {
      this.setMode("orbit")
      this.target = [this.center[0], this.center[1] * 0.90, this.center[2] + 0.2]
      this.yaw = -0.56
      this.pitch = 0.19
      this.dist = Math.max(15.8, this.radius * 2.78)
    } else if (preset === "birdeye") {
      this.setMode("orbit")
      this.target = [...this.center]
      this.yaw = 0.64
      this.pitch = 0.72
      this.dist = Math.max(17.5, this.radius * 3.1)
    } else if (preset === "rear") {
      this.setMode("orbit")
      this.target = [this.center[0], this.center[1] * 0.90, this.center[2]]
      this.yaw = 2.68
      this.pitch = 0.17
      this.dist = Math.max(15.8, this.radius * 2.78)
    } else if (preset === "living") {
      this.walkPos = [this.center[0] + 1.1, 1.65, this.center[2] + 1.8]
      this.walkYaw = -0.22
      this.walkPitch = -0.02
      this.setMode("walk")
    }
    this.render()
  }

  public capturePhotoPng(widthPx = 1920, heightPx = 1080): string {
    const gl = this.gl
    if (!gl) return ""
    const prevW = this.canvas.width
    const prevH = this.canvas.height
    this.canvas.width = widthPx
    this.canvas.height = heightPx
    this.shadowDirty = true
    this.render(widthPx, heightPx)
    const dataUrl = this.canvas.toDataURL("image/png")
    this.canvas.width = prevW
    this.canvas.height = prevH
    this.render()
    return dataUrl
  }

  /** Jump camera straight inside an architectural room looking across its interior (1-Click Room Camera). */
  public focusRoomInterior(eyeX: number, eyeY: number, eyeZ: number, lookX: number, lookY: number, lookZ: number) {
    this.stopFlyTour()
    this.walkPos = [eyeX, eyeY, eyeZ]
    const dx = lookX - eyeX
    const dy = lookY - eyeY
    const dz = lookZ - eyeZ
    const horiz = Math.hypot(dx, dz) || 1
    this.walkYaw = Math.atan2(dx, -dz)
    this.walkPitch = Math.max(-0.55, Math.min(0.45, Math.atan2(dy, horiz)))
    this.setMode("walk")
  }

  /** Compute exact world eye & lookAt coordinates for a standard exterior orbit preset (for Smooth Fly-Through Tour #070). */
  public getOrbitPresetWaypoint(preset: "exterior" | "angle34" | "birdeye" | "rear", label: string): FlyTourWaypoint {
    let tgt: [number, number, number] = [...this.center]
    let yaw = 0.42
    let pitch = 0.125
    let dist = Math.max(15.6, this.radius * 2.75)
    if (preset === "exterior") {
      tgt = [this.center[0], this.center[1] * 0.88, this.center[2] + 0.5]
      yaw = 0.42; pitch = 0.125; dist = Math.max(15.6, this.radius * 2.75)
    } else if (preset === "angle34") {
      tgt = [this.center[0], this.center[1] * 0.90, this.center[2] + 0.2]
      yaw = -0.56; pitch = 0.19; dist = Math.max(15.8, this.radius * 2.78)
    } else if (preset === "birdeye") {
      tgt = [...this.center]
      yaw = 0.64; pitch = 0.72; dist = Math.max(17.5, this.radius * 3.1)
    } else if (preset === "rear") {
      tgt = [this.center[0], this.center[1] * 0.90, this.center[2]]
      yaw = 2.68; pitch = 0.17; dist = Math.max(15.8, this.radius * 2.78)
    }
    const eye: [number, number, number] = [
      tgt[0] + dist * Math.cos(pitch) * Math.sin(yaw),
      tgt[1] + dist * Math.sin(pitch),
      tgt[2] + dist * Math.cos(pitch) * Math.cos(yaw),
    ]
    return { label, eye, lookAt: tgt }
  }

  public isFlyTourActive(): boolean {
    return this.flyTourActive
  }

  public stopFlyTour() {
    if (this.flyTourFrame !== null) {
      cancelAnimationFrame(this.flyTourFrame)
      this.flyTourFrame = null
    }
    if (this.flyTourTimer !== null) {
      window.clearInterval(this.flyTourTimer)
      this.flyTourTimer = null
    }
    const wasActive = this.flyTourActive
    this.flyTourActive = false
    const cb = this.flyTourOnStop
    this.flyTourOnStop = null
    if (wasActive && cb) cb()
  }

  /**
   * Smooth Camera Fly-Through Auto-Tour (#070):
   * Glides through exterior and interior room waypoints using cubic smoothstep easing.
   * Honors `prefers-reduced-motion: reduce` by stepping cleanly between viewpoints without motion sweep.
   */
  public startFlyTour(
    waypoints: FlyTourWaypoint[],
    onStep?: (label: string, idx: number, total: number) => void,
    onStop?: () => void,
  ) {
    this.stopFlyTour()
    if (waypoints.length < 2) return
    this.flyTourActive = true
    this.flyTourOnStop = onStop ?? null
    this.mode = "walk"
    this.stopLoop()

    const applyPose = (eye: [number, number, number], look: [number, number, number]) => {
      this.walkPos = [eye[0], eye[1], eye[2]]
      const dx = look[0] - eye[0]
      const dy = look[1] - eye[1]
      const dz = look[2] - eye[2]
      const horiz = Math.hypot(dx, dz) || 1
      this.walkYaw = Math.atan2(dx, -dz)
      this.walkPitch = Math.max(-1.05, Math.min(0.85, Math.atan2(dy, horiz)))
      this.render()
    }

    const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    if (reducedMotion) {
      let idx = 0
      const showIdx = (i: number) => {
        const wp = waypoints[i]
        applyPose(wp.eye, wp.lookAt)
        onStep?.(wp.label, i, waypoints.length)
      }
      showIdx(0)
      this.flyTourTimer = window.setInterval(() => {
        if (!this.flyTourActive) return
        idx = (idx + 1) % waypoints.length
        showIdx(idx)
      }, 2800)
      return
    }

    const glideMs = 3400
    const holdMs = 950
    const segMs = glideMs + holdMs
    const startTs = performance.now()
    let lastNotifiedIdx = -1

    const tick = (now: number) => {
      if (!this.flyTourActive) return
      const elapsed = now - startTs
      const totalIdx = Math.floor(elapsed / segMs)
      const i0 = totalIdx % waypoints.length
      const i1 = (i0 + 1) % waypoints.length
      const localMs = elapsed - totalIdx * segMs
      const wp0 = waypoints[i0]
      const wp1 = waypoints[i1]

      if (localMs < holdMs) {
        if (lastNotifiedIdx !== i0) {
          lastNotifiedIdx = i0
          onStep?.(wp0.label, i0, waypoints.length)
        }
        applyPose(wp0.eye, wp0.lookAt)
      } else {
        const rawT = Math.min(1, (localMs - holdMs) / glideMs)
        const s = rawT * rawT * (3 - 2 * rawT)
        if (rawT > 0.65 && lastNotifiedIdx !== i1) {
          lastNotifiedIdx = i1
          onStep?.(wp1.label, i1, waypoints.length)
        }
        const eye: [number, number, number] = [
          wp0.eye[0] + (wp1.eye[0] - wp0.eye[0]) * s,
          wp0.eye[1] + (wp1.eye[1] - wp0.eye[1]) * s,
          wp0.eye[2] + (wp1.eye[2] - wp0.eye[2]) * s,
        ]
        const look: [number, number, number] = [
          wp0.lookAt[0] + (wp1.lookAt[0] - wp0.lookAt[0]) * s,
          wp0.lookAt[1] + (wp1.lookAt[1] - wp0.lookAt[1]) * s,
          wp0.lookAt[2] + (wp1.lookAt[2] - wp0.lookAt[2]) * s,
        ]
        applyPose(eye, look)
      }
      this.flyTourFrame = requestAnimationFrame(tick)
    }

    onStep?.(waypoints[0].label, 0, waypoints.length)
    this.flyTourFrame = requestAnimationFrame(tick)
  }

  /**
   * Render a true 360-degree Equirectangular VR Panorama PNG (`widthPx x heightPx`, 2:1 aspect)
   * by rendering 6 exact 90-degree cubemap faces from the active viewpoint and projecting them cleanly.
   */
  public capturePanorama360Png(widthPx = 1600, heightPx = 800): string {
    const gl = this.gl
    if (!gl) return ""
    const faceSz = 512
    const prevW = this.canvas.width
    const prevH = this.canvas.height
    this.canvas.width = faceSz
    this.canvas.height = faceSz
    this.shadowDirty = true

    const cam = this.getCameraBasis(1)
    const eye = cam.eye
    const faceSpecs: { dir: [number, number, number]; up: [number, number, number] }[] = [
      { dir: [1, 0, 0], up: [0, 1, 0] },   // 0: +X
      { dir: [-1, 0, 0], up: [0, 1, 0] },  // 1: -X
      { dir: [0, 1, 0], up: [0, 0, 1] },   // 2: +Y
      { dir: [0, -1, 0], up: [0, 0, -1] }, // 3: -Y
      { dir: [0, 0, 1], up: [0, 1, 0] },   // 4: +Z
      { dir: [0, 0, -1], up: [0, 1, 0] },  // 5: -Z
    ]
    const faces: Uint8Array[] = []
    for (const fs of faceSpecs) {
      this.render(faceSz, faceSz, 90, eye, [eye[0] + fs.dir[0], eye[1] + fs.dir[1], eye[2] + fs.dir[2]], fs.up)
      const px = new Uint8Array(faceSz * faceSz * 4)
      gl.readPixels(0, 0, faceSz, faceSz, gl.RGBA, gl.UNSIGNED_BYTE, px)
      faces.push(px)
    }

    this.canvas.width = prevW
    this.canvas.height = prevH
    this.render()

    const outCanvas = document.createElement("canvas")
    outCanvas.width = widthPx
    outCanvas.height = heightPx
    const octx = outCanvas.getContext("2d")
    if (!octx) return ""
    const img = octx.createImageData(widthPx, heightPx)
    const dst = img.data

    const sampleFace = (fi: number, u: number, v: number, dstIdx: number) => {
      const fx = Math.max(0, Math.min(faceSz - 1, Math.round((u * 0.5 + 0.5) * (faceSz - 1))))
      const fy = Math.max(0, Math.min(faceSz - 1, Math.round((v * 0.5 + 0.5) * (faceSz - 1))))
      const si = (fy * faceSz + fx) * 4
      const src = faces[fi]
      dst[dstIdx] = src[si]
      dst[dstIdx + 1] = src[si + 1]
      dst[dstIdx + 2] = src[si + 2]
      dst[dstIdx + 3] = 255
    }

    for (let y = 0; y < heightPx; y++) {
      const lat = (0.5 - (y + 0.5) / heightPx) * Math.PI
      const cl = Math.cos(lat), sl = Math.sin(lat)
      for (let x = 0; x < widthPx; x++) {
        const lon = ((x + 0.5) / widthPx - 0.5) * Math.PI * 2
        const dx = cl * Math.sin(lon)
        const dy = sl
        const dz = -cl * Math.cos(lon)
        const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz)
        const di = (y * widthPx + x) * 4
        if (ax >= ay && ax >= az) {
          if (dx > 0) sampleFace(0, dz / ax, dy / ax, di)
          else sampleFace(1, -dz / ax, dy / ax, di)
        } else if (ay >= ax && ay >= az) {
          if (dy > 0) sampleFace(2, dx / ay, dz / ay, di)
          else sampleFace(3, dx / ay, -dz / ay, di)
        } else {
          if (dz > 0) sampleFace(4, -dx / az, dy / az, di)
          else sampleFace(5, dx / az, dy / az, di)
        }
      }
    }
    octx.putImageData(img, 0, 0)
    return outCanvas.toDataURL("image/png")
  }

  public recordTurntable360(durationMs = 6500, onProgress?: (pct: number) => void): Promise<Blob | null> {
    if (this.recording || typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      return Promise.resolve(null)
    }
    this.recording = true
    const prevMode = this.mode
    if (this.mode === "walk") this.setMode("orbit")
    const startYaw = this.yaw
    const stream = this.canvas.captureStream(30)
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm"
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_500_000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data) }

    return new Promise<Blob | null>(resolve => {
      recorder.onstop = () => {
        this.yaw = startYaw
        this.recording = false
        if (prevMode === "walk") this.setMode("walk")
        this.render()
        resolve(new Blob(chunks, { type: mime }))
      }
      recorder.start()
      const t0 = performance.now()
      const tick = (now: number) => {
        const frac = Math.min(1, (now - t0) / durationMs)
        this.yaw = startYaw + frac * Math.PI * 2
        this.render()
        onProgress?.(Math.round(frac * 100))
        if (frac < 1 && this.recording) {
          requestAnimationFrame(tick)
        } else {
          if (recorder.state !== "inactive") recorder.stop()
        }
      }
      requestAnimationFrame(tick)
    })
  }

  /** Record a smooth multi-room cinematic interior walkthrough video (.webm) along FlyTour waypoints (#103). */
  public recordFlyTourVideo(
    waypoints: FlyTourWaypoint[],
    durationMs = 11000,
    onProgress?: (pct: number) => void,
  ): Promise<Blob | null> {
    if (this.recording || waypoints.length < 2 || typeof MediaRecorder === "undefined" || typeof this.canvas.captureStream !== "function") {
      return Promise.resolve(null)
    }
    this.stopFlyTour()
    this.recording = true
    const prevMode = this.mode
    const prevWalkPos: [number, number, number] = [...this.walkPos]
    const prevWalkYaw = this.walkYaw
    const prevWalkPitch = this.walkPitch
    this.mode = "walk"
    // Open doors gracefully during interior video tour so camera glides seamlessly between rooms!
    for (const d of this.interactiveDoors) { d.openFrac = 1; d.targetOpen = 1 }

    const stream = this.canvas.captureStream(30)
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm"
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_800_000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data) }

    const segCount = waypoints.length - 1
    return new Promise<Blob | null>(resolve => {
      recorder.onstop = () => {
        this.recording = false
        this.walkPos = prevWalkPos
        this.walkYaw = prevWalkYaw
        this.walkPitch = prevWalkPitch
        this.mode = prevMode
        this.render()
        resolve(new Blob(chunks, { type: mime }))
      }
      recorder.start()
      const t0 = performance.now()
      const tick = (now: number) => {
        const frac = Math.min(1, (now - t0) / durationMs)
        const scaled = frac * segCount
        const i0 = Math.min(segCount - 1, Math.floor(scaled))
        const i1 = Math.min(waypoints.length - 1, i0 + 1)
        const u = scaled - i0
        const s = u * u * (3 - 2 * u)
        const wp0 = waypoints[i0]
        const wp1 = waypoints[i1]
        const eye: [number, number, number] = [
          wp0.eye[0] + (wp1.eye[0] - wp0.eye[0]) * s,
          wp0.eye[1] + (wp1.eye[1] - wp0.eye[1]) * s,
          wp0.eye[2] + (wp1.eye[2] - wp0.eye[2]) * s,
        ]
        const look: [number, number, number] = [
          wp0.lookAt[0] + (wp1.lookAt[0] - wp0.lookAt[0]) * s,
          wp0.lookAt[1] + (wp1.lookAt[1] - wp0.lookAt[1]) * s,
          wp0.lookAt[2] + (wp1.lookAt[2] - wp0.lookAt[2]) * s,
        ]
        this.walkPos = eye
        const dx = look[0] - eye[0], dy = look[1] - eye[1], dz = look[2] - eye[2]
        const hz = Math.hypot(dx, dz) || 1
        this.walkYaw = Math.atan2(dx, -dz)
        this.walkPitch = Math.max(-1.0, Math.min(0.85, Math.atan2(dy, hz)))
        this.render()
        onProgress?.(Math.round(frac * 100))
        if (frac < 1 && this.recording) {
          requestAnimationFrame(tick)
        } else if (recorder.state !== "inactive") {
          recorder.stop()
        }
      }
      requestAnimationFrame(tick)
    })
  }

  private getCameraBasis(aspect: number): {
    eye: [number, number, number]
    fwd: [number, number, number]
    right: [number, number, number]
    up: [number, number, number]
    tanHalfFov: number
  } {
    const fovRad = (34 * Math.PI) / 180
    let eye: [number, number, number]
    let lookAtPt: [number, number, number]
    if (this.mode === "walk") {
      eye = [...this.walkPos]
      lookAtPt = [
        eye[0] + Math.sin(this.walkYaw) * Math.cos(this.walkPitch),
        eye[1] + Math.sin(this.walkPitch),
        eye[2] - Math.cos(this.walkYaw) * Math.cos(this.walkPitch),
      ]
    } else {
      eye = [
        this.target[0] + this.dist * Math.cos(this.pitch) * Math.sin(this.yaw),
        this.target[1] + this.dist * Math.sin(this.pitch),
        this.target[2] + this.dist * Math.cos(this.pitch) * Math.cos(this.yaw),
      ]
      lookAtPt = [...this.target]
    }
    let fx = lookAtPt[0] - eye[0], fy = lookAtPt[1] - eye[1], fz = lookAtPt[2] - eye[2]
    const fl = Math.hypot(fx, fy, fz) || 1
    fx /= fl; fy /= fl; fz /= fl
    let rx = -fz, ry = 0, rz = fx
    const rl = Math.hypot(rx, ry, rz) || 1
    rx /= rl; rz /= rl
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx
    return { eye, fwd: [fx, fy, fz], right: [rx, ry, rz], up: [ux, uy, uz], tanHalfFov: Math.tan(fovRad * 0.5) }
  }

  public setMode(next: "orbit" | "walk") {
    this.mode = next
    this.keysHeld.clear()
    if (next === "walk") this.startLoop()
    else this.stopLoop()
    this.render()
  }

  public resetCamera() {
    this.setCameraPreset("exterior")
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
    if (this.mode === "walk" && this.keysHeld.size === 0) {
      this.scheduleRender(true)
    }
  }

  public stopLoop() {
    this.stopFlyTour()
    if (this.animFrame !== null) {
      cancelAnimationFrame(this.animFrame)
      this.animFrame = null
    }
    if (this.pendingRaf !== null) {
      cancelAnimationFrame(this.pendingRaf)
      this.pendingRaf = null
    }
    if (this.settleTimer !== null) {
      window.clearTimeout(this.settleTimer)
      this.settleTimer = null
    }
    if (this.doorAnimRaf !== null) {
      cancelAnimationFrame(this.doorAnimRaf)
      this.doorAnimRaf = null
    }
    this.interacting = false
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
        let nextX = this.walkPos[0]
        let nextZ = this.walkPos[2]
        if (this.keysHeld.has("w") || this.keysHeld.has("arrowup")) {
          nextX += fx * speed; nextZ += fz * speed
        }
        if (this.keysHeld.has("s") || this.keysHeld.has("arrowdown")) {
          nextX -= fx * speed; nextZ -= fz * speed
        }
        if (this.keysHeld.has("d") || this.keysHeld.has("arrowright")) {
          nextX += rx * speed; nextZ += rz * speed
        }
        if (this.keysHeld.has("a") || this.keysHeld.has("arrowleft")) {
          nextX -= rx * speed; nextZ -= rz * speed
        }
        if (this.keysHeld.has("e")) this.walkPos[1] = Math.min(11.5, this.walkPos[1] + speed * 0.8)
        if (this.keysHeld.has("q")) this.walkPos[1] = Math.max(0.6, this.walkPos[1] - speed * 0.8)
        // Resolve wall & closed-door collision physics with smooth wall sliding (#117)
        const [colX, colZ] = this.resolveWalkCollision(nextX, this.walkPos[1], nextZ)
        this.walkPos[0] = colX
        this.walkPos[2] = colZ
        // Smooth automatic multi-leg staircase climbing (Straight, L-Shape, U-Shape) + landing arrival snap (#110, #117)
        if (!this.keysHeld.has("e") && !this.keysHeld.has("q") && this.stairRamps.length > 0) {
          const wx = this.walkPos[0], wz = this.walkPos[2]
          const feetY = this.walkPos[1] - 1.65
          let onStair = false
          for (const sr of this.stairRamps) {
            if (feetY < sr.yLow_m - 0.85 || feetY > sr.yHigh_m + 0.85) continue
            const dxS = wx - sr.cx_m
            const dzS = wz - sr.cz_m
            const lx = dxS * sr.ux + dzS * sr.uz
            const ly = dxS * sr.vx + dzS * sr.vz
            if (Math.abs(lx) <= sr.halfW_m + 0.16 && Math.abs(ly) <= sr.halfD_m + 0.16) {
              const t = sr.halfD_m > 0.05 ? Math.max(0, Math.min(1, (ly + sr.halfD_m) / (2 * sr.halfD_m))) : 0.5
              const targetY = sr.yLow_m + t * (sr.yHigh_m - sr.yLow_m) + 1.65
              this.walkPos[1] += (targetY - this.walkPos[1]) * Math.min(1, dt * 14)
              onStair = true
              break
            }
          }
          // When stepping off a staircase landing onto a floor slab, settle cleanly to exact eye height (+1.65m)
          if (!onStair && this.floorElevsM.length > 0) {
            const targetEye = this.floorElevsM[this.getWalkFloorIndex()] + 1.65
            if (Math.abs(this.walkPos[1] - targetEye) > 0.02 && Math.abs(this.walkPos[1] - targetEye) < 0.75) {
              this.walkPos[1] += (targetEye - this.walkPos[1]) * Math.min(1, dt * 10)
            }
          }
        }
        this.updateWalkDoorProximity()
        this.render()
      }
      if (this.mode === "walk") this.animFrame = requestAnimationFrame(step)
      else this.animFrame = null
    }
    this.animFrame = requestAnimationFrame(step)
  }

  private bindInput() {
    this.canvas.addEventListener("contextmenu", e => e.preventDefault())
    this.canvas.addEventListener("auxclick", e => {
      if (e.button === 1) e.preventDefault()
    })
    this.canvas.addEventListener("mousedown", e => {
      if (e.button === 1 || e.button === 2) e.preventDefault()
      this.stopFlyTour()
      this.downMouse = { x: e.clientX, y: e.clientY }
      this.lastMouse = { x: e.clientX, y: e.clientY }
      if (e.button === 0 && this.onTryStart3DDrag) {
        const ray = this.rayFromClient(e.clientX, e.clientY)
        if (ray && this.onTryStart3DDrag(ray.origin, ray.dir)) {
          this.draggingObject = true
          this.canvas.style.cursor = "grabbing"
          return
        }
      }
      if (e.button === 0) this.dragging = true
      else if (e.button === 1 || e.button === 2) this.panning = true
    })
    window.addEventListener("mousemove", e => {
      if (this.draggingObject) {
        this.onDrag3DMove?.(e.clientX, e.clientY)
        return
      }
      if (!this.dragging && !this.panning) return
      const dx = e.clientX - this.lastMouse.x
      const dy = e.clientY - this.lastMouse.y
      this.lastMouse = { x: e.clientX, y: e.clientY }
      if (this.mode === "walk" && this.dragging) {
        this.walkYaw += dx * 0.0055
        this.walkPitch = Math.max(-1.1, Math.min(1.1, this.walkPitch - dy * 0.0045))
      } else if (this.dragging) {
        this.yaw -= dx * 0.007
        this.pitch = Math.max(0.05, Math.min(1.42, this.pitch + dy * 0.006))
      } else if (this.panning) {
        const panScale = this.dist * 0.0014
        const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw)
        this.target[0] -= rx * dx * panScale
        this.target[2] -= rz * dx * panScale
        this.target[1] += dy * panScale
      }
      this.scheduleRender(true)
    })
    window.addEventListener("mouseup", e => {
      if (this.draggingObject) {
        this.draggingObject = false
        this.canvas.style.cursor = ""
        this.onDrag3DEnd?.(e.clientX, e.clientY)
        return
      }
      const wasDrag = this.dragging
      this.dragging = false
      this.panning = false
      if (wasDrag && e.button === 0 && this.onPickRay && Math.hypot(e.clientX - this.downMouse.x, e.clientY - this.downMouse.y) < 5) {
        const rect = this.canvas.getBoundingClientRect()
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          const ray = this.rayFromClient(e.clientX, e.clientY)
          if (ray) this.onPickRay(ray.origin, ray.dir)
        }
      }
    })
    this.canvas.addEventListener("wheel", e => {
      e.preventDefault()
      this.stopFlyTour()
      if (this.mode === "walk") {
        const step = e.deltaY < 0 ? 0.65 : -0.65
        this.walkPos[0] += Math.sin(this.walkYaw) * step
        this.walkPos[2] -= Math.cos(this.walkYaw) * step
      } else {
        this.dist = Math.max(3.2, Math.min(50, this.dist * (e.deltaY < 0 ? 0.9 : 1.11)))
      }
      this.scheduleRender(true)
    }, { passive: false })
  }

  private computeSunDirAt(h: number): [number, number, number] {
    const clampedH = Math.max(6.2, Math.min(17.8, h))
    const sunT = ((clampedH - 6.0) / 12.0) * Math.PI
    const elev = Math.max(0.14, Math.sin(sunT) * 1.15)
    const declShift = this.sunSeason === "dec" ? -0.34 : 0.34
    const azim = Math.cos(sunT) * 1.45 + (this.northDeg * Math.PI) / 180 + declShift
    return [
      Math.cos(elev) * Math.sin(azim),
      Math.sin(elev),
      Math.cos(elev) * Math.cos(azim),
    ]
  }

  private getSunParams(): { sunDir: [number, number, number]; nightMix: number } {
    const h = this.sunHour
    const nightMix = h >= 18.0
      ? Math.min(1.0, (h - 17.5) / 1.2)
      : h <= 6.2
      ? Math.min(1.0, (6.5 - h) / 0.8)
      : 0.0
    return { sunDir: this.computeSunDirAt(h), nightMix }
  }

  private renderShadowPass(sunDir: [number, number, number], clipBox: [number, number, number]) {
    const gl = this.gl!
    if (!this.shadowFbo || !this.shadowProg) return

    const r = Math.max(8.5, this.radius * 1.38)
    const lightEye: [number, number, number] = [
      this.center[0] + sunDir[0] * (r * 2.2),
      this.center[1] + sunDir[1] * (r * 2.2),
      this.center[2] + sunDir[2] * (r * 2.2),
    ]
    const lView = mat4LookAt(lightEye, this.center, [0, 1, 0])
    const lProj = mat4Ortho(-r, r, -r, r, 1.0, r * 5.2)
    this.cachedLightMvp = mat4Mul(lProj, lView)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo)
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE)
    gl.clearColor(1, 1, 1, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)

    gl.useProgram(this.shadowProg)
    const uModelS = this.shadowLocs.uModel
    gl.uniformMatrix4fv(uModelS, false, this.idMat4)
    gl.uniformMatrix4fv(this.shadowLocs.uLightMvp, false, this.cachedLightMvp)
    gl.uniform3f(this.shadowLocs.uClipBox, clipBox[0], clipBox[1], clipBox[2])
    gl.uniform3f(this.shadowLocs.uClipMin, this.sectionClipMinX, this.sectionClipMinY, this.sectionClipMinZ)
    const locPos = this.shadowAttrPos

    for (const p of this.prims) {
      if (p.isTransparent || p.isLawn) continue
      if (this.envPreset === "studio" && p.isEnvContext) continue
      if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || clipBox[1] < this.maxY - 0.1)) continue
      gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
      gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
    }

    // Cast real 2048px soft shadows from every curated 1:1 3D Asset Instance (zero per-asset alloc #100)!
    const m4 = this.tmpMat4
    for (const inst of this.assetInstances) {
      const aPrims = this.assetCache.get(inst.assetId)
      if (!aPrims || aPrims.length === 0) continue
      const c = Math.cos(inst.rot_rad), s = Math.sin(inst.rot_rad)
      m4[0] = c * inst.sx; m4[1] = 0; m4[2] = -s * inst.sx; m4[3] = 0
      m4[4] = 0; m4[5] = inst.sy; m4[6] = 0; m4[7] = 0
      m4[8] = s * inst.sz; m4[9] = 0; m4[10] = c * inst.sz; m4[11] = 0
      m4[12] = inst.x_m; m4[13] = inst.y_m; m4[14] = inst.z_m; m4[15] = 1
      gl.uniformMatrix4fv(uModelS, false, m4)
      for (const p of aPrims) {
        if (p.isTransparent) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
        gl.enableVertexAttribArray(locPos)
        gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
        gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.shadowDirty = false
  }

  public getStatusText(): string {
    if (this.blueprintMode) {
      const projLbl = this.blueprintOrtho ? "Aksonometri Ortografik" : "Perspektif"
      const expLbl = this.blueprintExploded ? " · Bedah Tektonik 4-Lapis" : this.blueprintXrayShell ? " · Tembus Struktur & MEP" : " · Hidden-Line"
      return `3D BLUEPRINT (${projLbl}${expLbl}) · Tanpa Perabotan · Drag orbit · Scroll zoom`
    }
    if (this.xrayMode) {
      return "3D X-RAY STRUKTUR & MEP · Struktur (Biru-Abu) · Air Bersih (Biru) · Air Kotor (Hijau) · Listrik (Oranye)"
    }
    if (this.mode === "walk") {
      return `WALKTHROUGH PBR · Tinggi ${this.walkPos[1].toFixed(2)}m · WASD jalan · Q/E naik-turun · Drag lihat`
    }
    const cutLbl = this.cutawayLevel === 1 ? "Potong Lt.1" : this.cutawayLevel === 2 ? "Potong Lt.2" : this.showRoof ? "Penuh" : "Tanpa Atap"
    const nightLbl = this.sunHour >= 18 ? " · Mode Malam + Lampu MEP" : ""
    return `3D PBR (${cutLbl}${nightLbl}) · Drag orbit · Scroll zoom`
  }

  public render(
    overrideW?: number,
    overrideH?: number,
    overrideFovDeg?: number,
    overrideEye?: [number, number, number],
    overrideLookAt?: [number, number, number],
    overrideUp?: [number, number, number],
  ) {
    const gl = this.gl
    if (!gl || !this.pbrProg || !this.skyProg) return
    const isInteractiveFrame = !overrideW && !overrideH && !overrideEye
    const isMoving = this.interacting || (this.mode === "walk" && this.keysHeld.size > 0)
    const fastMotion = isInteractiveFrame && !this.blueprintMode && (
      this.qualityMode === "fast" ||
      (this.qualityMode === "balanced" && isMoving)
    )
    let w = overrideW ?? 0
    let h = overrideH ?? 0
    if (!w || !h) {
      const rect = this.canvas.getBoundingClientRect()
      if (rect.width < 10 || rect.height < 10) return
      const rawDpr = window.devicePixelRatio || 1
      const effDpr = this.blueprintMode
        ? Math.min(rawDpr, 1.5)
        : this.qualityMode === "high"
        ? Math.min(rawDpr, 2.0)
        : this.qualityMode === "fast"
        ? Math.min(rawDpr, 1.0) * 0.78
        : isMoving
        ? Math.min(rawDpr, 1.0) * 0.76
        : Math.min(rawDpr, 1.5)
      w = Math.max(64, Math.round(rect.width * effDpr))
      h = Math.max(64, Math.round(rect.height * effDpr))
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w
        this.canvas.height = h
      }
    }
    this.lastPerfStats.renderW = w
    this.lastPerfStats.renderH = h
    this.lastPerfStats.fastMotion = fastMotion

    const { sunDir, nightMix } = this.getSunParams()
    const baseClipY = this.cutawayLevel === 1 ? 2.45 : this.cutawayLevel === 2 ? 5.65 : 99.0
    const effClipY = Math.min(baseClipY, this.sectionClipY)
    const clipBox: [number, number, number] = [this.sectionClipX, effClipY, this.sectionClipZ]
    const studioF = this.envPreset === "studio" ? 1.0 : 0.0

    // 1. Cached 2048x2048 Sun Shadow Pass (re-runs only when sun/cutaway/model changes!)
    if (this.shadowDirty && this.shadowFbo && nightMix < 0.92) {
      this.renderShadowPass(sunDir, clipBox)
    }

    // 2. Main Camera & Basis Vectors (Parallel Orthographic Axonometric in Blueprint 3D per ISO 5456!)
    const fovRad = ((overrideFovDeg ?? 34) * Math.PI) / 180
    const aspect = w / Math.max(1, h)
    const useOrthoBp = this.blueprintMode && this.blueprintOrtho && this.mode === "orbit" && !overrideEye
    let proj: Float32Array
    if (useOrthoBp) {
      const orthoHalfH = Math.max(2.4, this.dist * Math.tan(fovRad * 0.5) * (this.blueprintExploded ? 1.24 : 1.0))
      const orthoHalfW = orthoHalfH * aspect
      proj = mat4Ortho(-orthoHalfW, orthoHalfW, -orthoHalfH, orthoHalfH, -90, 180)
    } else {
      proj = mat4Perspective(fovRad, aspect, 0.12, 180)
    }
    let eye: [number, number, number]
    let lookAtPt: [number, number, number]
    if (overrideEye && overrideLookAt) {
      eye = overrideEye
      lookAtPt = overrideLookAt
    } else if (this.mode === "walk") {
      eye = [...this.walkPos]
      lookAtPt = [
        eye[0] + Math.sin(this.walkYaw) * Math.cos(this.walkPitch),
        eye[1] + Math.sin(this.walkPitch),
        eye[2] - Math.cos(this.walkYaw) * Math.cos(this.walkPitch),
      ]
    } else {
      eye = [
        this.target[0] + this.dist * Math.cos(this.pitch) * Math.sin(this.yaw),
        this.target[1] + this.dist * Math.sin(this.pitch),
        this.target[2] + this.dist * Math.cos(this.pitch) * Math.cos(this.yaw),
      ]
      lookAtPt = [...this.target]
    }
    const upRef = overrideUp ?? [0, 1, 0]
    const view = mat4LookAt(eye, lookAtPt, upRef)
    const mvp = mat4Mul(proj, view)
    const cssRect = this.canvas.getBoundingClientRect()
    const cssW = overrideW ? overrideW : Math.max(1, cssRect.width)
    const cssH = overrideH ? overrideH : Math.max(1, cssRect.height)
    const projectWorld = (wx: number, wy: number, wz: number) => {
      const cx = mvp[0] * wx + mvp[4] * wy + mvp[8] * wz + mvp[12]
      const cy = mvp[1] * wx + mvp[5] * wy + mvp[9] * wz + mvp[13]
      const cz = mvp[2] * wx + mvp[6] * wy + mvp[10] * wz + mvp[14]
      const cw = mvp[3] * wx + mvp[7] * wy + mvp[11] * wz + mvp[15]
      if (Math.abs(cw) < 1e-5 || cw < 0) return { x: 0, y: 0, visible: false }
      const ndcX = cx / cw
      const ndcY = cy / cw
      const ndcZ = cz / cw
      const visible = ndcX >= -1.12 && ndcX <= 1.12 && ndcY >= -1.12 && ndcY <= 1.12 && ndcZ >= -1.05 && ndcZ <= 1.05
      return { x: (ndcX * 0.5 + 0.5) * cssW, y: (0.5 - ndcY * 0.5) * cssH, visible }
    }

    // Camera orthonormal basis for physical Sky Dome ray reconstruction
    let fx = lookAtPt[0] - eye[0], fy = lookAtPt[1] - eye[1], fz = lookAtPt[2] - eye[2]
    let fl = Math.hypot(fx, fy, fz) || 1
    fx /= fl; fy /= fl; fz /= fl
    let rx = fy * upRef[2] - fz * upRef[1], ry = fz * upRef[0] - fx * upRef[2], rz = fx * upRef[1] - fy * upRef[0]
    let rl = Math.hypot(rx, ry, rz) || 1
    rx /= rl; ry /= rl; rz /= rl
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx

    const usePost = !this.blueprintMode && !fastMotion && this.qualityMode !== "fast" && Boolean(this.fxEnabled && this.postProg && this.ensureSceneFbo(w, h))
    gl.bindFramebuffer(gl.FRAMEBUFFER, usePost ? this.sceneFbo : null)
    gl.viewport(0, 0, w, h)
    this.extractFrustumPlanes(mvp)

    // 3D Architectural Engineering Blueprint Mode (ISO 5456 Parallel Axonometric, See-Through Structure/MEP, 4-Tier Exploded & 3D Drafting Grid!)
    if (this.blueprintMode) {
      gl.clearColor(0.024, 0.149, 0.341, 1.0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.depthMask(true)

      const idMat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
      const idMat3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1])
      const makeYMat = (dy: number) => dy === 0
        ? idMat4
        : new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, dy, 0, 1])
      const shellDy = (p: GlbPrim) => (!this.blueprintExploded ? 0 : p.isRoof ? 3.15 : 0)
      const xrayDy = (xp: GlbPrim) => (!this.blueprintExploded ? 0 : xp.xrayTier === "foundation" ? -1.45 : xp.xrayTier === "truss" ? 1.70 : 0)
      const bpClip: [number, number, number] = this.blueprintExploded ? [999, 999, 999] : clipBox
      const bpClipMin: [number, number, number] = this.blueprintExploded
        ? [-999, -999, -999]
        : [this.sectionClipMinX, this.sectionClipMinY, this.sectionClipMinZ]

      // Pass BP-0: 3D Engineering Drafting Grid (0.5m minor / 1.0m major), Outer Dimension Brackets, Elevation Pole & Exploded Registration Lines
      if (this.blueprintShowGrid && this.overlayProg && this.overlayBuf) {
        gl.useProgram(this.overlayProg)
        gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uModel"), false, idMat4)
        gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), 999.0, 999.0, 999.0)
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), -999.0, -999.0, -999.0)
        const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
        const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
        gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuf)
        gl.enableVertexAttribArray(locOvPos)
        gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)

        const [bx0, bx1, _by0, by1, bz0, bz1] = this.houseBounds
        const gx0 = Math.floor(bx0) - 3
        const gx1 = Math.ceil(bx1) + 3
        const gz0 = Math.floor(bz0) - 3
        const gz1 = Math.ceil(bz1) + 3
        const gy = -0.18
        const minorSegs: number[] = []
        const majorSegs: number[] = []
        for (let x = gx0; x <= gx1 + 0.01; x += 0.5) {
          const isMaj = Math.abs(x - Math.round(x)) < 0.01
          const arr = isMaj ? majorSegs : minorSegs
          arr.push(x, gy, gz0, x, gy, gz1)
        }
        for (let z = gz0; z <= gz1 + 0.01; z += 0.5) {
          const isMaj = Math.abs(z - Math.round(z)) < 0.01
          const arr = isMaj ? majorSegs : minorSegs
          arr.push(gx0, gy, z, gx1, gy, z)
        }
        gl.uniform4f(uOvCol, 0.49, 0.83, 0.99, 0.13)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(minorSegs), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.LINES, 0, minorSegs.length / 3)

        gl.uniform4f(uOvCol, 0.49, 0.83, 0.99, 0.30)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(majorSegs), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.LINES, 0, majorSegs.length / 3)

        // Architectural Footprint Dimension Chains + 45-deg Ticks + Vertical Elevation Datum Pole (-0.70m .. +maxY)
        const dimOff = 1.15
        const dimY = -0.16
        const dimSegs: number[] = [
          // Front width dimension line + extension legs + 45-deg ticks
          bx0, dimY, bz1 + 0.25, bx0, dimY, bz1 + dimOff + 0.25,
          bx1, dimY, bz1 + 0.25, bx1, dimY, bz1 + dimOff + 0.25,
          bx0 - 0.2, dimY, bz1 + dimOff, bx1 + 0.2, dimY, bz1 + dimOff,
          bx0 - 0.18, dimY, bz1 + dimOff - 0.18, bx0 + 0.18, dimY, bz1 + dimOff + 0.18,
          bx1 - 0.18, dimY, bz1 + dimOff - 0.18, bx1 + 0.18, dimY, bz1 + dimOff + 0.18,
          // Left depth dimension line + extension legs + 45-deg ticks
          bx0 - 0.25, dimY, bz0, bx0 - dimOff - 0.25, dimY, bz0,
          bx0 - 0.25, dimY, bz1, bx0 - dimOff - 0.25, dimY, bz1,
          bx0 - dimOff, dimY, bz0 - 0.2, bx0 - dimOff, dimY, bz1 + 0.2,
          bx0 - dimOff - 0.18, dimY, bz0 - 0.18, bx0 - dimOff + 0.18, dimY, bz0 + 0.18,
          bx0 - dimOff - 0.18, dimY, bz1 - 0.18, bx0 - dimOff + 0.18, dimY, bz1 + 0.18,
        ]
        // Vertical Elevation Datum Pole at front-left corner
        const px = bx0 - dimOff
        const pz = bz1 + dimOff
        const botPoleY = this.blueprintExploded ? -2.45 : -1.1
        const topPoleY = by1 + (this.blueprintExploded ? 3.45 : 0.4)
        dimSegs.push(px, botPoleY, pz, px, topPoleY, pz)
        const datumLevels = this.blueprintExploded
          ? [-0.82 - 1.45, 0.0, 3.0, 3.0 + 1.70, by1 + 3.15]
          : [-0.82, 0.0, 3.0, by1]
        for (const lv of datumLevels) {
          dimSegs.push(px - 0.35, lv, pz, px + 0.45, lv, pz)
          dimSegs.push(px, lv, pz - 0.35, px, lv, pz + 0.35)
        }
        gl.uniform4f(uOvCol, 0.72, 0.92, 1.0, 0.72)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dimSegs), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.LINES, 0, dimSegs.length / 3)

        // ISO 5456 Tectonic Exploded Registration Lines (connecting Foundation -> Walls -> C75 Truss -> Roof at 4 corners!)
        if (this.blueprintExploded) {
          const regSegs: number[] = []
          const corners: [number, number][] = [[bx0, bz0], [bx1, bz0], [bx1, bz1], [bx0, bz1]]
          const yBot = -2.35
          const yTop = by1 + 3.25
          for (const [cx, cz] of corners) {
            for (let y = yBot; y < yTop; y += 0.38) {
              regSegs.push(cx, y, cz, cx, Math.min(yTop, y + 0.20), cz)
            }
          }
          gl.uniform4f(uOvCol, 0.56, 0.88, 1.0, 0.62)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(regSegs), gl.DYNAMIC_DRAW)
          gl.drawArrays(gl.LINES, 0, regSegs.length / 3)
        }
        gl.depthMask(true)
      }

      // Pass BP-1: See-Through Hidden Architectural Lines (reveals interior partitions, corridors, stairs & rear facade!)
      if (this.blueprintXrayShell && this.overlayProg) {
        gl.useProgram(this.overlayProg)
        gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), bpClip[0], bpClip[1], bpClip[2])
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), bpClipMin[0], bpClipMin[1], bpClipMin[2])
        const uOvModel = gl.getUniformLocation(this.overlayProg, "uModel")
        const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
        const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
        gl.disable(gl.DEPTH_TEST)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        for (const p of this.prims) {
          if (p.isEnvContext || !p.edgeBuf || !p.edgeVertCount) continue
          if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || bpClip[1] < this.maxY - 0.1)) continue
          gl.uniformMatrix4fv(uOvModel, false, makeYMat(shellDy(p)))
          gl.uniform4f(uOvCol, 0.48, 0.82, 1.0, p.isRoof ? 0.18 : 0.28)
          gl.bindBuffer(gl.ARRAY_BUFFER, p.edgeBuf)
          gl.enableVertexAttribArray(locOvPos)
          gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
          gl.drawArrays(gl.LINES, 0, p.edgeVertCount)
        }
        gl.enable(gl.DEPTH_TEST)
      }

      // Pass BP-2: Translucent Fresnel Blueprint Volume (See-Through) OR Opaque Hidden-Line Occluder
      gl.useProgram(this.pbrProg)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.pbrProg, "uMvp"), false, mvp)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.pbrProg, "uLightMvp"), false, this.cachedLightMvp)
      gl.uniformMatrix3fv(gl.getUniformLocation(this.pbrProg, "uNormalMat"), false, idMat3)
      gl.uniform3f(gl.getUniformLocation(this.pbrProg, "uCamPos"), eye[0], eye[1], eye[2])
      gl.uniform3f(gl.getUniformLocation(this.pbrProg, "uClipBox"), bpClip[0], bpClip[1], bpClip[2])
      gl.uniform3f(gl.getUniformLocation(this.pbrProg, "uClipMin"), bpClipMin[0], bpClipMin[1], bpClipMin[2])
      const uBpModel = gl.getUniformLocation(this.pbrProg, "uModel")
      const uBpMatId = gl.getUniformLocation(this.pbrProg, "uMatId")
      const uBpColor = gl.getUniformLocation(this.pbrProg, "uColor")
      const locPosB = gl.getAttribLocation(this.pbrProg, "aPos")
      const locNormB = gl.getAttribLocation(this.pbrProg, "aNorm")

      if (this.blueprintXrayShell) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        gl.uniform1f(uBpMatId, 95.0)
        for (const p of this.prims) {
          if (p.isEnvContext || p.isTransparent) continue
          if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || bpClip[1] < this.maxY - 0.1)) continue
          gl.uniformMatrix4fv(uBpModel, false, makeYMat(shellDy(p)))
          gl.uniform4f(uBpColor, 0.06, 0.28, 0.60, p.isRoof ? 0.10 : 0.18)
          gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
          gl.enableVertexAttribArray(locPosB)
          gl.vertexAttribPointer(locPosB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
          gl.enableVertexAttribArray(locNormB)
          gl.vertexAttribPointer(locNormB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
          gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
        }
        gl.depthMask(true)
      } else {
        gl.disable(gl.BLEND)
        gl.depthMask(true)
        gl.enable(gl.POLYGON_OFFSET_FILL)
        gl.polygonOffset(1.6, 1.6)
        gl.uniform1f(uBpMatId, 94.0)
        gl.uniform4f(uBpColor, 0.024, 0.149, 0.341, 1.0)
        for (const p of this.prims) {
          if (p.isEnvContext || p.isTransparent) continue
          if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || bpClip[1] < this.maxY - 0.1)) continue
          gl.uniformMatrix4fv(uBpModel, false, makeYMat(shellDy(p)))
          gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
          gl.enableVertexAttribArray(locPosB)
          gl.vertexAttribPointer(locPosB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
          gl.enableVertexAttribArray(locNormB)
          gl.vertexAttribPointer(locNormB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
          gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
        }
        gl.disable(gl.POLYGON_OFFSET_FILL)
      }

      // Pass BP-3: Full Structural Skeleton (Footplat, Batu Kali, Sloof, Kolom, Ring Balok, C75 Trusses) & MEP Conduits (ON BY DEFAULT!)
      if ((this.blueprintShowXray || this.blueprintShowMep) && this.xrayPrims.length > 0) {
        const showXp = (xp: GlbPrim) => {
          if (xp.xrayLayer === "struct") return this.blueprintShowXray && this.xrayLayers.struct
          if (xp.xrayLayer === "water") return this.blueprintShowMep && this.xrayLayers.water
          if (xp.xrayLayer === "electric") return this.blueprintShowMep && this.xrayLayers.electric
          return false
        }
        // 3a: Technical glowing structural solid fill
        gl.useProgram(this.pbrProg)
        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.enable(gl.POLYGON_OFFSET_FILL)
        gl.polygonOffset(1.4, 1.4)
        gl.uniform1f(uBpMatId, 96.0)
        for (const xp of this.xrayPrims) {
          if (!showXp(xp)) continue
          gl.uniformMatrix4fv(uBpModel, false, makeYMat(xrayDy(xp)))
          if (xp.xrayLayer === "water") gl.uniform4f(uBpColor, 0.14, 0.84, 0.66, 0.86)
          else if (xp.xrayLayer === "electric") gl.uniform4f(uBpColor, 1.0, 0.72, 0.18, 0.90)
          else if (xp.xrayTier === "foundation") gl.uniform4f(uBpColor, 0.22, 0.56, 0.92, 0.78)
          else if (xp.xrayTier === "truss") gl.uniform4f(uBpColor, 0.52, 0.86, 1.0, 0.76)
          else gl.uniform4f(uBpColor, 0.28, 0.74, 0.98, 0.84)
          gl.bindBuffer(gl.ARRAY_BUFFER, xp.posBuf)
          gl.enableVertexAttribArray(locPosB)
          gl.vertexAttribPointer(locPosB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ARRAY_BUFFER, xp.normBuf)
          gl.enableVertexAttribArray(locNormB)
          gl.vertexAttribPointer(locNormB, 3, gl.FLOAT, false, 0, 0)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, xp.idxBuf)
          gl.drawElements(gl.TRIANGLES, xp.idxCount, xp.idxType, 0)
        }
        gl.disable(gl.POLYGON_OFFSET_FILL)

        // 3b: Crisp bright engineering outline edges on every structural beam, column, footing & pipe
        if (this.overlayProg) {
          gl.useProgram(this.overlayProg)
          gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
          gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), bpClip[0], bpClip[1], bpClip[2])
          gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), bpClipMin[0], bpClipMin[1], bpClipMin[2])
          const uOvModel = gl.getUniformLocation(this.overlayProg, "uModel")
          const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
          const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
          for (const xp of this.xrayPrims) {
            if (!showXp(xp) || !xp.edgeBuf || !xp.edgeVertCount) continue
            gl.uniformMatrix4fv(uOvModel, false, makeYMat(xrayDy(xp)))
            if (xp.xrayLayer === "water") gl.uniform4f(uOvCol, 0.58, 1.0, 0.88, 0.98)
            else if (xp.xrayLayer === "electric") gl.uniform4f(uOvCol, 1.0, 0.90, 0.52, 0.98)
            else gl.uniform4f(uOvCol, 0.80, 0.96, 1.0, 0.98)
            gl.bindBuffer(gl.ARRAY_BUFFER, xp.edgeBuf)
            gl.enableVertexAttribArray(locOvPos)
            gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
            gl.drawArrays(gl.LINES, 0, xp.edgeVertCount)
          }
        }
      }

      // Pass BP-4: Crisp Foreground White Architectural Envelope Edges (Depth-Tested against outer shell so foreground edges pop 100%!)
      if (this.overlayProg) {
        if (this.blueprintXrayShell) {
          // Invisible depth-only pass for foreground edge separation
          gl.useProgram(this.pbrProg)
          gl.colorMask(false, false, false, false)
          gl.depthMask(true)
          gl.enable(gl.POLYGON_OFFSET_FILL)
          gl.polygonOffset(1.8, 1.8)
          for (const p of this.prims) {
            if (p.isEnvContext || p.isTransparent) continue
            if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || bpClip[1] < this.maxY - 0.1)) continue
            gl.uniformMatrix4fv(uBpModel, false, makeYMat(shellDy(p)))
            gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
            gl.enableVertexAttribArray(locPosB)
            gl.vertexAttribPointer(locPosB, 3, gl.FLOAT, false, 0, 0)
            gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
            gl.enableVertexAttribArray(locNormB)
            gl.vertexAttribPointer(locNormB, 3, gl.FLOAT, false, 0, 0)
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
            gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
          }
          gl.disable(gl.POLYGON_OFFSET_FILL)
          gl.colorMask(true, true, true, true)
        }

        gl.useProgram(this.overlayProg)
        gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), bpClip[0], bpClip[1], bpClip[2])
        gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), bpClipMin[0], bpClipMin[1], bpClipMin[2])
        const uOvModel = gl.getUniformLocation(this.overlayProg, "uModel")
        const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
        const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
        gl.enable(gl.DEPTH_TEST)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

        for (const p of this.prims) {
          if (p.isEnvContext || !p.edgeBuf || !p.edgeVertCount) continue
          if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || bpClip[1] < this.maxY - 0.1)) continue
          gl.uniformMatrix4fv(uOvModel, false, makeYMat(shellDy(p)))
          if (p.matIndex === 3 || p.matIndex === 6) {
            gl.uniform4f(uOvCol, 0.58, 0.88, 1.0, 0.98)
          } else if (p.isRoof) {
            gl.uniform4f(uOvCol, 0.86, 0.94, 1.0, 0.94)
          } else {
            gl.uniform4f(uOvCol, 0.97, 0.99, 1.0, 1.0)
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, p.edgeBuf)
          gl.enableVertexAttribArray(locOvPos)
          gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
          gl.drawArrays(gl.LINES, 0, p.edgeVertCount)
        }

        // Keep 3D Laser Measure Beam usable inside Blueprint 3D!
        if (this.measureLine3D && this.overlayBuf) {
          gl.uniformMatrix4fv(uOvModel, false, idMat4)
          gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), 999.0, 999.0, 999.0)
          gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), -999.0, -999.0, -999.0)
          gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuf)
          gl.enableVertexAttribArray(locOvPos)
          gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
          gl.disable(gl.DEPTH_TEST)
          const { a, b } = this.measureLine3D
          const segs: number[] = [
            a[0] - 0.14, a[1], a[2], a[0] + 0.14, a[1], a[2],
            a[0], a[1] - 0.14, a[2], a[0], a[1] + 0.14, a[2],
          ]
          if (b) {
            segs.push(
              a[0], a[1], a[2], b[0], b[1], b[2],
              b[0] - 0.14, b[1], b[2], b[0] + 0.14, b[1], b[2],
              b[0], b[1] - 0.14, b[2], b[0], b[1] + 0.14, b[2],
            )
          }
          gl.uniform4f(uOvCol, 0.99, 0.65, 0.65, 1.0)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(segs), gl.DYNAMIC_DRAW)
          gl.drawArrays(gl.LINES, 0, segs.length / 3)
          gl.enable(gl.DEPTH_TEST)
        }
        gl.disable(gl.BLEND)
      }
      if (this.onPostRender && !overrideEye) {
        this.onPostRender({
          mode: this.mode,
          walkPos: [...this.walkPos] as [number, number, number],
          walkYaw: this.walkYaw,
          blueprintMode: true,
          showGrid: this.blueprintShowGrid,
          exploded: this.blueprintExploded,
          bounds: [...this.houseBounds] as [number, number, number, number, number, number],
          cssW,
          cssH,
          project: projectWorld,
        })
      }
      return
    }

    gl.clear(gl.DEPTH_BUFFER_BIT)

    // 3. Physical Sky Dome pass (using cached uniform locations #100)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.disable(gl.BLEND)
    gl.useProgram(this.skyProg)
    gl.uniform3f(this.skyLocs.uCamFwd, fx, fy, fz)
    gl.uniform3f(this.skyLocs.uCamRight, rx, ry, rz)
    gl.uniform3f(this.skyLocs.uCamUp, ux, uy, uz)
    gl.uniform1f(this.skyLocs.uTanHalfFov, Math.tan(fovRad * 0.5))
    gl.uniform1f(this.skyLocs.uAspect, aspect)
    gl.uniform3f(this.skyLocs.uSunDir, sunDir[0], sunDir[1], sunDir[2])
    gl.uniform1f(this.skyLocs.uNightMix, nightMix)
    gl.uniform1f(this.skyLocs.uDarkMode, this.darkMode ? 1.0 : 0.0)
    gl.uniform1f(this.skyLocs.uStudioMode, studioF)
    const locSky = this.skyAttrQuad
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf)
    gl.enableVertexAttribArray(locSky)
    gl.vertexAttribPointer(locSky, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    // 4. PBR Architecture, Furniture & Soft Shadows Pass (cached uniforms + frustum culling + front-to-back sort #100)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.useProgram(this.pbrProg)
    gl.uniformMatrix4fv(this.pbrLocs.uMvp, false, mvp)
    gl.uniformMatrix4fv(this.pbrLocs.uLightMvp, false, this.cachedLightMvp)
    gl.uniform3f(this.pbrLocs.uCamPos, eye[0], eye[1], eye[2])
    gl.uniform3f(this.pbrLocs.uSunDir, sunDir[0], sunDir[1], sunDir[2])
    gl.uniform1f(this.pbrLocs.uNightMix, nightMix)
    gl.uniform3f(this.pbrLocs.uClipBox, clipBox[0], clipBox[1], clipBox[2])
    gl.uniform3f(this.pbrLocs.uClipMin, this.sectionClipMinX, this.sectionClipMinY, this.sectionClipMinZ)
    gl.uniform1f(this.pbrLocs.uDarkMode, this.darkMode ? 1.0 : 0.0)
    gl.uniform1f(this.pbrLocs.uStudioMode, studioF)
    gl.uniform1f(this.pbrLocs.uClayMode, this.clayMode ? 1.0 : 0.0)
    gl.uniform1f(
      this.pbrLocs.uCeilingMode,
      this.ceilingStyle === "wood" ? 1.0 : this.ceilingStyle === "flat" ? 2.0 : 0.0,
    )
    const gableModeNum =
      this.gableStyle === "concrete" ? 1.0
      : this.gableStyle === "brick" ? 2.0
      : this.gableStyle === "wood" ? 3.0
      : this.gableStyle === "stone" ? 4.0
      : 0.0
    gl.uniform1f(this.pbrLocs.uGableStyle, gableModeNum)
    gl.uniform1f(this.pbrLocs.uTime, (performance.now() * 0.001) % 628.0)
    gl.uniform1f(this.pbrLocs.uFastMotion, fastMotion ? 1.0 : 0.0)

    if (this.shadowTex) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
      gl.uniform1i(this.pbrLocs.uShadowMap, 0)
      gl.uniform1f(this.pbrLocs.uShadowEnabled, 1.0)
    } else {
      gl.uniform1f(this.pbrLocs.uShadowEnabled, 0.0)
    }

    // Bind Custom PBR Wall/Floor Photo Textures on units 1 & 2 (#111)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, (this.customWallTexOn && this.customWallTex) ? this.customWallTex : this.dummyWhiteTex)
    gl.uniform1i(this.pbrLocs.uCustomWallTex, 1)
    gl.uniform1f(this.pbrLocs.uCustomWallTexOn, this.customWallTexOn ? 1.0 : 0.0)

    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, (this.customFloorTexOn && this.customFloorTex) ? this.customFloorTex : this.dummyWhiteTex)
    gl.uniform1i(this.pbrLocs.uCustomFloorTex, 2)
    gl.uniform1f(this.pbrLocs.uCustomFloorTexOn, this.customFloorTexOn ? 1.0 : 0.0)
    gl.uniform1f(this.pbrLocs.uCustomTexScale, 1.0 / Math.max(0.15, this.customTexTileM))
    gl.activeTexture(gl.TEXTURE0)

    // Upload MEP interior point lights (supports Auto / ON / OFF toggle #106, zero white blowout!)
    const autoBoost = this.sunHour >= 16.5 ? Math.min(0.88, (this.sunHour - 16.0) / 2.6) : 0.06
    const lightBoost = this.interiorLightsOn === true ? 0.85 : this.interiorLightsOn === false ? 0.0 : autoBoost
    const pCount = Math.min(12, this.pointLights.length)
    for (let i = 0; i < pCount; i++) {
      this.flatLights[i * 3] = this.pointLights[i].x
      this.flatLights[i * 3 + 1] = this.pointLights[i].y
      this.flatLights[i * 3 + 2] = this.pointLights[i].z
    }
    gl.uniform3fv(this.pbrLocs.uPointLights, this.flatLights)
    gl.uniform1i(this.pbrLocs.uPointLightCount, pCount)
    gl.uniform1f(this.pbrLocs.uLightBoost, lightBoost)
    const lampTint: [number, number, number] =
      this.lampKelvin === 6000 ? [0.84, 0.93, 1.0]
      : this.lampKelvin === 4000 ? [1.0, 0.93, 0.84]
      : [1.0, 0.74, 0.42]
    gl.uniform3f(this.pbrLocs.uLampTint, lampTint[0], lampTint[1], lampTint[2])

    const locPos = this.pbrAttribs.aPos
    const locNorm = this.pbrAttribs.aNorm
    const uModel = this.pbrLocs.uModel
    const uNormalMat = this.pbrLocs.uNormalMat
    const uColor = this.pbrLocs.uColor
    const uMetal = this.pbrLocs.uMetallic
    const uRough = this.pbrLocs.uRoughness
    const uMatId = this.pbrLocs.uMatId

    const idMat4 = this.idMat4
    const idMat3 = this.idMat3
    gl.uniformMatrix4fv(uModel, false, idMat4)
    gl.uniformMatrix3fv(uNormalMat, false, idMat3)

    // Check if Walk camera is strictly inside the building shell (allows culling distant lawn/trees in fast motion #100)
    const [hMinX, hMaxX, _hMinY, hMaxY, hMinZ, hMaxZ] = this.houseBounds
    const walkStrictlyInside =
      this.mode === "walk" &&
      fastMotion &&
      eye[0] > hMinX + 0.35 && eye[0] < hMaxX - 0.35 &&
      eye[2] > hMinZ + 0.35 && eye[2] < hMaxZ - 0.35 &&
      eye[1] > 0.2 && eye[1] < hMaxY - 0.2

    // Extended studio/ground horizon plane (matId = 99; skipped in X-Ray or closed interior fast walk)
    if (!this.xrayMode && !walkStrictlyInside) {
      gl.uniform4f(uColor, 0.72, 0.73, 0.70, 1.0)
      gl.uniform1f(uMetal, 0.0)
      gl.uniform1f(uRough, 0.95)
      gl.uniform1f(uMatId, 99.0)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.groundPosBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.groundNormBuf)
      gl.enableVertexAttribArray(locNorm)
      gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.groundIdxBuf)
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
    }

    const drawPrim = (p: GlbPrim) => {
      if ((this.envPreset === "studio" || walkStrictlyInside) && p.isEnvContext) return
      if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || effClipY < this.maxY - 0.1)) return
      const col = (p.matIndex === 6 && this.frameColor)
        ? [this.frameColor[0], this.frameColor[1], this.frameColor[2], p.color[3]]
        : p.matIndex === 16
        ? [this.gableColor[0], this.gableColor[1], this.gableColor[2], 1.0]
        : p.color
      gl.uniform4f(uColor, col[0], col[1], col[2], col[3])
      gl.uniform1f(uMetal, p.metallic)
      gl.uniform1f(uRough, p.roughness)
      gl.uniform1f(uMatId, p.matIndex)

      gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)

      gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
      gl.enableVertexAttribArray(locNorm)
      gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
      gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
    }

    // Frustum-cull & front-to-back sort all 1:1 Blender Assets once per frame (massive Early-Z win in Walk View #100!)
    const allInsts = this.ghostAsset ? [...this.assetInstances, this.ghostAsset] : this.assetInstances
    const visibleAssets: { inst: AssetInstance3D; prims: GlbPrim[]; ix: number; iy: number; iz: number; ir: number; d2: number }[] = []
    for (const inst of allInsts) {
      const aPrims = this.assetCache.get(inst.assetId)
      if (!aPrims || aPrims.length === 0) continue
      const ov = this.dragOverrides.get(inst.fixtureId)
      const ix = ov ? ov.x_m : inst.x_m
      const iy = ov ? ov.y_m : inst.y_m
      const iz = ov ? ov.z_m : inst.z_m
      const ir = ov ? ov.rot_rad : inst.rot_rad
      const b = this.assetBounds.get(inst.assetId)
      const maxS = Math.max(inst.sx, inst.sy, inst.sz)
      const scx = b ? ix + b.cx * maxS : ix
      const scy = b ? iy + b.cy * inst.sy : iy + 0.6
      const scz = b ? iz + b.cz * maxS : iz
      const sr = (b ? b.r : 1.6) * maxS + 0.35
      if (!this.sphereInFrustum(scx, scy, scz, sr)) continue
      const ddx = scx - eye[0], ddy = scy - eye[1], ddz = scz - eye[2]
      visibleAssets.push({ inst, prims: aPrims, ix, iy, iz, ir, d2: ddx * ddx + ddy * ddy + ddz * ddz })
    }
    // Sort closest-first so GPU Early-Z rejects pixels hidden behind foreground furniture!
    visibleAssets.sort((a, b) => a.d2 - b.d2)
    this.lastPerfStats.totalAssets = allInsts.length
    this.lastPerfStats.visibleAssets = visibleAssets.length

    const drawAssets = (transparentPass: boolean) => {
      const m4 = this.tmpMat4
      const n3 = this.tmpMat3
      for (const item of visibleAssets) {
        const { inst, prims: aPrims, ix, iy, iz, ir } = item
        let hasAny = false
        for (let k = 0; k < aPrims.length; k++) {
          if (aPrims[k].isTransparent === transparentPass) { hasAny = true; break }
        }
        if (!hasAny) continue
        const c = Math.cos(ir), s = Math.sin(ir)
        m4[0] = c * inst.sx; m4[1] = 0; m4[2] = -s * inst.sx; m4[3] = 0
        m4[4] = 0; m4[5] = inst.sy; m4[6] = 0; m4[7] = 0
        m4[8] = s * inst.sz; m4[9] = 0; m4[10] = c * inst.sz; m4[11] = 0
        m4[12] = ix; m4[13] = iy; m4[14] = iz; m4[15] = 1
        const isx = 1.0 / (inst.sx || 1), isy = 1.0 / (inst.sy || 1), isz = 1.0 / (inst.sz || 1)
        n3[0] = c * isx; n3[1] = 0; n3[2] = -s * isx
        n3[3] = 0; n3[4] = isy; n3[5] = 0
        n3[6] = s * isz; n3[7] = 0; n3[8] = c * isz
        gl.uniformMatrix4fv(uModel, false, m4)
        gl.uniformMatrix3fv(uNormalMat, false, n3)
        for (const p of aPrims) {
          if (p.isTransparent !== transparentPass) continue
          drawPrim(p)
        }
      }
      gl.uniformMatrix4fv(uModel, false, idMat4)
      gl.uniformMatrix3fv(uNormalMat, false, idMat3)
    }

    if (this.xrayMode) {
      // X-Ray Pass A: Opaque, color-coded 3D Structure & MEP engineering skeleton (#086)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      for (const p of this.xrayPrims) {
        if (p.xrayLayer === "struct" && !this.xrayLayers.struct) continue
        if (p.xrayLayer === "water" && !this.xrayLayers.water) continue
        if (p.xrayLayer === "electric" && !this.xrayLayers.electric) continue
        drawPrim(p)
      }

      // X-Ray Pass B: Translucent architectural blueprint ghost shell (walls & slabs glass-tinted so interior skeleton shines!)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      for (const p of this.prims) {
        if (p.isEnvContext) continue
        if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0 || effClipY < this.maxY - 0.1)) continue
        const ghostAlpha = p.isRoof ? 0.06 : 0.12
        gl.uniform4f(uColor, 0.72, 0.82, 0.92, ghostAlpha)
        gl.uniform1f(uMetal, 0.0)
        gl.uniform1f(uRough, 0.4)
        gl.uniform1f(uMatId, 93.0)
        gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
        gl.enableVertexAttribArray(locPos)
        gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, p.normBuf)
        gl.enableVertexAttribArray(locNorm)
        gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
        gl.drawElements(gl.TRIANGLES, p.idxCount, p.idxType, 0)
      }
    } else {
      // Pass A: Opaque PBR geometry (Parametric Building Shell + Interactive Hinged Doors + Curated 1:1 Blender Assets)
      gl.disable(gl.BLEND)
      gl.depthMask(true)
      for (const p of this.prims) {
        if (!p.isTransparent) drawPrim(p)
      }
      // Architectural Neighborhood Context Massing & Street Lamps (toggleable in Studio 3D #122)
      if (this.showNeighborhood && this.envPreset !== "studio" && !this.clayMode && !walkStrictlyInside && this.contextPrims.length > 0) {
        for (const p of this.contextPrims) drawPrim(p)
      }
      // WebGL2 Hardware-Instanced 3D Curved Genteng Roof Tiles (1 single draw call, zero extra WASM bytes! #122)
      const roofVisible = this.showRoof && this.cutawayLevel === 0 && effClipY >= this.maxY - 0.1
      if (
        this.gl2 &&
        this.tileInstProg &&
        this.showRoofTiles3D &&
        roofVisible &&
        !fastMotion &&
        this.qualityMode !== "fast" &&
        this.roofTileInstCount > 0 &&
        this.tilePosBuf &&
        this.tileNormBuf &&
        this.tileIdxBuf &&
        this.roofTileInstBuf
      ) {
        const g2 = this.gl2
        const tl = this.tileInstLocs
        const ta = this.tileInstAttribs
        g2.useProgram(this.tileInstProg)
        g2.uniformMatrix4fv(tl.uMvp, false, mvp)
        g2.uniformMatrix4fv(tl.uLightMvp, false, this.cachedLightMvp)
        g2.uniform4f(tl.uColor, this.roofTileColor[0], this.roofTileColor[1], this.roofTileColor[2], 1.0)
        g2.uniform1f(tl.uMetallic, 0.0)
        g2.uniform1f(tl.uRoughness, 0.42)
        g2.uniform1f(tl.uMatId, 4.0)
        g2.uniform3f(tl.uCamPos, eye[0], eye[1], eye[2])
        g2.uniform3f(tl.uSunDir, sunDir[0], sunDir[1], sunDir[2])
        g2.uniform1f(tl.uNightMix, nightMix)
        g2.uniform3f(tl.uClipBox, clipBox[0], clipBox[1], clipBox[2])
        g2.uniform3f(tl.uClipMin, this.sectionClipMinX, this.sectionClipMinY, this.sectionClipMinZ)
        g2.uniform1f(tl.uDarkMode, this.darkMode ? 1.0 : 0.0)
        g2.uniform1f(tl.uStudioMode, studioF)
        g2.uniform1f(tl.uClayMode, this.clayMode ? 1.0 : 0.0)
        g2.uniform1f(tl.uCeilingMode, 0.0)
        g2.uniform1f(tl.uGableStyle, 0.0)
        g2.uniform1f(tl.uTime, (performance.now() * 0.001) % 628.0)
        g2.uniform1f(tl.uFastMotion, 0.0)
        g2.uniform1i(tl.uShadowMap, 0)
        g2.uniform1f(tl.uShadowEnabled, this.shadowTex ? 1.0 : 0.0)
        g2.uniform1i(tl.uCustomWallTex, 1)
        g2.uniform1f(tl.uCustomWallTexOn, 0.0)
        g2.uniform1i(tl.uCustomFloorTex, 2)
        g2.uniform1f(tl.uCustomFloorTexOn, 0.0)
        g2.uniform1f(tl.uCustomTexScale, 1.0)
        g2.uniform3fv(tl.uPointLights, this.flatLights)
        g2.uniform1i(tl.uPointLightCount, 0)
        g2.uniform1f(tl.uLightBoost, 0.0)
        g2.uniform3f(tl.uLampTint, lampTint[0], lampTint[1], lampTint[2])

        g2.bindBuffer(g2.ARRAY_BUFFER, this.tilePosBuf)
        g2.enableVertexAttribArray(ta.aPos)
        g2.vertexAttribPointer(ta.aPos, 3, g2.FLOAT, false, 0, 0)
        g2.vertexAttribDivisor(ta.aPos, 0)

        g2.bindBuffer(g2.ARRAY_BUFFER, this.tileNormBuf)
        g2.enableVertexAttribArray(ta.aNorm)
        g2.vertexAttribPointer(ta.aNorm, 3, g2.FLOAT, false, 0, 0)
        g2.vertexAttribDivisor(ta.aNorm, 0)

        g2.bindBuffer(g2.ARRAY_BUFFER, this.roofTileInstBuf)
        const stride = 64
        const instAttrs: [number, number][] = [
          [ta.aInstR, 0],
          [ta.aInstN, 16],
          [ta.aInstS, 32],
          [ta.aInstP, 48],
        ]
        for (const [loc, off] of instAttrs) {
          if (loc >= 0) {
            g2.enableVertexAttribArray(loc)
            g2.vertexAttribPointer(loc, 4, g2.FLOAT, false, stride, off)
            g2.vertexAttribDivisor(loc, 1)
          }
        }
        g2.bindBuffer(g2.ELEMENT_ARRAY_BUFFER, this.tileIdxBuf)
        g2.drawElementsInstanced(g2.TRIANGLES, this.tileIdxCount, g2.UNSIGNED_SHORT, 0, this.roofTileInstCount)

        // Restore attrib divisors & main PBR program cleanly so subsequent passes never leak instanced state!
        for (const [loc] of instAttrs) {
          if (loc >= 0) {
            g2.vertexAttribDivisor(loc, 0)
            g2.disableVertexAttribArray(loc)
          }
        }
        gl.useProgram(this.pbrProg)
      }
      // Animated 60 FPS hinged teak doors + pull handles (#103)
      if (this.boxPosBuf && this.boxNormBuf && this.boxIdxBuf && this.interactiveDoors.length > 0) {
        const m4 = this.tmpMat4
        const n3 = this.tmpMat3
        gl.bindBuffer(gl.ARRAY_BUFFER, this.boxPosBuf)
        gl.enableVertexAttribArray(locPos)
        gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.boxNormBuf)
        gl.enableVertexAttribArray(locNorm)
        gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.boxIdxBuf)

        const drawBoxOriented = (
          ox: number, oy: number, oz: number,
          dirX: number, dirZ: number,
          sx: number, sy: number, sz: number,
          r: number, g: number, b: number, a: number,
          matId: number, rough: number, metal: number,
        ) => {
          const perpX = -dirZ, perpZ = dirX
          m4[0] = dirX * sx;  m4[1] = 0;  m4[2] = dirZ * sx;  m4[3] = 0
          m4[4] = 0;          m4[5] = sy; m4[6] = 0;          m4[7] = 0
          m4[8] = perpX * sz; m4[9] = 0;  m4[10] = perpZ * sz; m4[11] = 0
          m4[12] = ox;        m4[13] = oy; m4[14] = oz;       m4[15] = 1
          n3[0] = dirX;  n3[1] = 0; n3[2] = dirZ
          n3[3] = 0;     n3[4] = 1; n3[5] = 0
          n3[6] = perpX; n3[7] = 0; n3[8] = perpZ
          gl.uniformMatrix4fv(uModel, false, m4)
          gl.uniformMatrix3fv(uNormalMat, false, n3)
          gl.uniform4f(uColor, r, g, b, a)
          gl.uniform1f(uMetal, metal)
          gl.uniform1f(uRough, rough)
          gl.uniform1f(uMatId, matId)
          gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0)
        }

        for (const d of this.interactiveDoors) {
          if (d.kind === "sliding") continue
          const baseAng = Math.atan2(d.uz, d.ux)
          if (d.kind === "double") {
            const halfW = d.widthM * 0.5 - 0.005
            const angL = baseAng + d.swingSign * d.openFrac * 1.42
            const cL = Math.cos(angL), sL = Math.sin(angL)
            drawBoxOriented(d.hx, d.hy, d.hz, cL, sL, halfW, d.heightM, 0.048, 0.44, 0.27, 0.16, 1.0, 5.0, 0.45, 0.0)
            drawBoxOriented(d.hx + cL * (halfW - 0.08), d.hy + 0.78, d.hz + sL * (halfW - 0.08), cL, sL, 0.024, 0.56, 0.095, 0.18, 0.19, 0.21, 1.0, 6.0, 0.35, 0.7)
            const rHx = d.hx + d.ux * d.widthM, rHz = d.hz + d.uz * d.widthM
            const angR = baseAng + Math.PI - d.swingSign * d.openFrac * 1.42
            const cR = Math.cos(angR), sR = Math.sin(angR)
            drawBoxOriented(rHx, d.hy, rHz, cR, sR, halfW, d.heightM, 0.048, 0.44, 0.27, 0.16, 1.0, 5.0, 0.45, 0.0)
            drawBoxOriented(rHx + cR * (halfW - 0.08), d.hy + 0.78, rHz + sR * (halfW - 0.08), cR, sR, 0.024, 0.56, 0.095, 0.18, 0.19, 0.21, 1.0, 6.0, 0.35, 0.7)
          } else {
            const ang = baseAng + d.swingSign * d.openFrac * 1.45
            const cd = Math.cos(ang), sd = Math.sin(ang)
            drawBoxOriented(d.hx, d.hy, d.hz, cd, sd, d.widthM, d.heightM, 0.048, 0.44, 0.27, 0.16, 1.0, 5.0, 0.45, 0.0)
            drawBoxOriented(d.hx + cd * (d.widthM - 0.09), d.hy + 0.78, d.hz + sd * (d.widthM - 0.09), cd, sd, 0.024, 0.56, 0.095, 0.18, 0.19, 0.21, 1.0, 6.0, 0.35, 0.7)
          }
        }
        gl.uniformMatrix4fv(uModel, false, idMat4)
        gl.uniformMatrix3fv(uNormalMat, false, idMat3)
      }
      drawAssets(false)

      // Pass B: Physical Fresnel reflective Glass (Shell + Sliding/Bifold Interactive Glass Doors + Curated Assets)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      for (const p of this.prims) {
        if (p.isTransparent) drawPrim(p)
      }
      if (this.boxPosBuf && this.boxNormBuf && this.boxIdxBuf && this.interactiveDoors.length > 0) {
        const m4 = this.tmpMat4
        const n3 = this.tmpMat3
        gl.bindBuffer(gl.ARRAY_BUFFER, this.boxPosBuf)
        gl.enableVertexAttribArray(locPos)
        gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.boxNormBuf)
        gl.enableVertexAttribArray(locNorm)
        gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.boxIdxBuf)
        for (const d of this.interactiveDoors) {
          if (d.kind !== "sliding") continue
          const panelW = d.widthM * (1.0 - d.openFrac * 0.56)
          const slideOff = d.openFrac * d.widthM * 0.56
          const ox = d.hx + d.ux * slideOff, oz = d.hz + d.uz * slideOff
          const perpX = -d.uz, perpZ = d.ux
          m4[0] = d.ux * panelW; m4[1] = 0;         m4[2] = d.uz * panelW; m4[3] = 0
          m4[4] = 0;             m4[5] = d.heightM; m4[6] = 0;             m4[7] = 0
          m4[8] = perpX * 0.022; m4[9] = 0;         m4[10] = perpZ * 0.022; m4[11] = 0
          m4[12] = ox;           m4[13] = d.hy;     m4[14] = oz;           m4[15] = 1
          n3[0] = d.ux; n3[1] = 0; n3[2] = d.uz
          n3[3] = 0;    n3[4] = 1; n3[5] = 0
          n3[6] = perpX; n3[7] = 0; n3[8] = perpZ
          gl.uniformMatrix4fv(uModel, false, m4)
          gl.uniformMatrix3fv(uNormalMat, false, n3)
          gl.uniform4f(uColor, 0.25, 0.36, 0.44, 0.42)
          gl.uniform1f(uMetal, 0.1)
          gl.uniform1f(uRough, 0.08)
          gl.uniform1f(uMatId, 3.0)
          gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0)
        }
        gl.uniformMatrix4fv(uModel, false, idMat4)
        gl.uniformMatrix3fv(uNormalMat, false, idMat3)
      }
      drawAssets(true)
    }

    // Pass C: Live Red/Green Interior Collision & Selection Footprint Boxes (#059)
    if (this.footprintOverlays.length > 0 && this.overlayProg && this.overlayBuf) {
      gl.useProgram(this.overlayProg)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uModel"), false, idMat4)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
      gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), 999.0, 999.0, 999.0)
      gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), -999.0, -999.0, -999.0)
      const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
      const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
      gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuf)
      gl.enableVertexAttribArray(locOvPos)
      gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)

      for (const bx of this.footprintOverlays) {
        const hw = bx.w_m * 0.5
        const hd = bx.d_m * 0.5
        const c = Math.cos(bx.rot_rad), s = Math.sin(bx.rot_rad)
        const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
          bx.x_m + lx * c + lz * s,
          bx.y_m + ly,
          bx.z_m - lx * s + lz * c,
        ]
        const y0 = 0.022
        const y1 = Math.max(0.24, bx.h_m)
        const b0 = pt(-hw, y0, -hd), b1 = pt(hw, y0, -hd), b2 = pt(hw, y0, hd), b3 = pt(-hw, y0, hd)
        const t0 = pt(-hw, y1, -hd), t1 = pt(hw, y1, -hd), t2 = pt(hw, y1, hd), t3 = pt(-hw, y1, hd)

        const fillCol: [number, number, number, number] =
          bx.state === "valid" ? [0.09, 0.64, 0.29, 0.34]
          : bx.state === "blocked" ? [0.86, 0.15, 0.15, 0.44]
          : bx.state === "selected" ? [0.79, 0.16, 0.05, 0.14]
          : [0.82, 0.18, 0.12, 0.26]
        const lineCol: [number, number, number, number] =
          bx.state === "valid" ? [0.13, 0.77, 0.37, 0.98]
          : bx.state === "blocked" ? [0.95, 0.22, 0.22, 1.0]
          : bx.state === "selected" ? [0.85, 0.22, 0.08, 0.95]
          : [0.86, 0.20, 0.12, 0.88]

        // Translucent floor footprint quad
        gl.uniform4f(uOvCol, fillCol[0], fillCol[1], fillCol[2], fillCol[3])
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
          ...b0, ...b1, ...b2,
          ...b0, ...b2, ...b3,
        ]), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.TRIANGLES, 0, 6)

        // Crisp 3D bounding wireframe (floor loop + vertical posts + top loop, plus X if blocked!)
        const segs: number[] = [
          ...b0, ...b1, ...b1, ...b2, ...b2, ...b3, ...b3, ...b0,
          ...t0, ...t1, ...t1, ...t2, ...t2, ...t3, ...t3, ...t0,
          ...b0, ...t0, ...b1, ...t1, ...b2, ...t2, ...b3, ...t3,
        ]
        if (bx.state === "blocked" || bx.state === "occupied") {
          segs.push(...b0, ...b2, ...b1, ...b3)
        }
        gl.uniform4f(uOvCol, lineCol[0], lineCol[1], lineCol[2], lineCol[3])
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(segs), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.LINES, 0, segs.length / 3)
      }
    }

    // Pass C2: 3D Laser Measure Beam + Endpoint Crosshairs + Vertical ΔZ Drop Guide (#081)
    if (this.measureLine3D && this.overlayProg && this.overlayBuf) {
      gl.useProgram(this.overlayProg)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uModel"), false, idMat4)
      gl.uniformMatrix4fv(gl.getUniformLocation(this.overlayProg, "uMvp"), false, mvp)
      gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipBox"), 999.0, 999.0, 999.0)
      gl.uniform3f(gl.getUniformLocation(this.overlayProg, "uClipMin"), -999.0, -999.0, -999.0)
      const uOvCol = gl.getUniformLocation(this.overlayProg, "uColor")
      const locOvPos = gl.getAttribLocation(this.overlayProg, "aPos")
      gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuf)
      gl.enableVertexAttribArray(locOvPos)
      gl.vertexAttribPointer(locOvPos, 3, gl.FLOAT, false, 0, 0)
      gl.disable(gl.DEPTH_TEST)

      const addCross = (arr: number[], p: [number, number, number], r: number) => {
        arr.push(
          p[0] - r, p[1], p[2], p[0] + r, p[1], p[2],
          p[0], p[1] - r, p[2], p[0], p[1] + r, p[2],
          p[0], p[1], p[2] - r, p[0], p[1], p[2] + r,
        )
      }
      const { a, b } = this.measureLine3D
      const mainSegs: number[] = []
      addCross(mainSegs, a, 0.14)
      if (b) {
        mainSegs.push(a[0], a[1], a[2], b[0], b[1], b[2])
        addCross(mainSegs, b, 0.14)
      }
      gl.uniform4f(uOvCol, 0.92, 0.18, 0.08, 1.0)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mainSegs), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.LINES, 0, mainSegs.length / 3)

      if (b && Math.abs(b[1] - a[1]) > 0.05) {
        const elbow: [number, number, number] = [b[0], a[1], b[2]]
        const guideSegs = [
          a[0], a[1], a[2], elbow[0], elbow[1], elbow[2],
          elbow[0], elbow[1], elbow[2], b[0], b[1], b[2],
        ]
        gl.uniform4f(uOvCol, 0.12, 0.52, 0.95, 0.92)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(guideSegs), gl.DYNAMIC_DRAW)
        gl.drawArrays(gl.LINES, 0, guideSegs.length / 3)
      }
      gl.enable(gl.DEPTH_TEST)
    }

    // Pass C3: Interactive 3D Solar Sun Path Arc & Horizon Compass Ring (#111)
    if (this.showSunPath && !this.blueprintMode && !this.xrayMode && this.overlayProg && this.overlayBuf) {
      gl.useProgram(this.overlayProg)
      gl.uniformMatrix4fv(this.ovLocs.uModel, false, idMat4)
      gl.uniformMatrix4fv(this.ovLocs.uMvp, false, mvp)
      gl.uniform3f(this.ovLocs.uClipBox, 999.0, 999.0, 999.0)
      gl.uniform3f(this.ovLocs.uClipMin, -999.0, -999.0, -999.0)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuf)
      gl.enableVertexAttribArray(this.ovAttrPos)
      gl.vertexAttribPointer(this.ovAttrPos, 3, gl.FLOAT, false, 0, 0)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

      const cx = this.center[0], cz = this.center[2]
      const arcR = Math.max(7.2, this.radius * 1.42)
      const baseY = 0.08

      // Horizon compass ring + North arrow indicator
      const ringSegs: number[] = []
      const ringN = 48
      for (let i = 0; i < ringN; i++) {
        const a0 = (i / ringN) * Math.PI * 2
        const a1 = ((i + 1) / ringN) * Math.PI * 2
        ringSegs.push(
          cx + Math.sin(a0) * arcR, baseY, cz + Math.cos(a0) * arcR,
          cx + Math.sin(a1) * arcR, baseY, cz + Math.cos(a1) * arcR,
        )
      }
      const nRad = (this.northDeg * Math.PI) / 180
      const nx = Math.sin(nRad), nz = -Math.cos(nRad)
      const px = -nz, pz = nx
      ringSegs.push(
        cx + nx * (arcR * 0.88), baseY + 0.02, cz + nz * (arcR * 0.88),
        cx + nx * (arcR * 1.12), baseY + 0.02, cz + nz * (arcR * 1.12),
        cx + nx * (arcR * 1.12), baseY + 0.02, cz + nz * (arcR * 1.12),
        cx + nx * (arcR * 1.03) + px * 0.45, baseY + 0.02, cz + nz * (arcR * 1.03) + pz * 0.45,
        cx + nx * (arcR * 1.12), baseY + 0.02, cz + nz * (arcR * 1.12),
        cx + nx * (arcR * 1.03) - px * 0.45, baseY + 0.02, cz + nz * (arcR * 1.03) - pz * 0.45,
      )
      gl.uniform4f(this.ovLocs.uColor, 0.25, 0.30, 0.38, 0.52)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ringSegs), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.LINES, 0, ringSegs.length / 3)

      // Solar arc 06:00 -> 18:00 + hourly tick notches
      const arcSegs: number[] = []
      const steps = 36
      for (let i = 0; i < steps; i++) {
        const h0 = 6.2 + (i / steps) * 11.6
        const h1 = 6.2 + ((i + 1) / steps) * 11.6
        const d0 = this.computeSunDirAt(h0)
        const d1 = this.computeSunDirAt(h1)
        arcSegs.push(
          cx + d0[0] * arcR, baseY + d0[1] * arcR, cz + d0[2] * arcR,
          cx + d1[0] * arcR, baseY + d1[1] * arcR, cz + d1[2] * arcR,
        )
      }
      for (let hr = 7; hr <= 17; hr += 2) {
        const dh = this.computeSunDirAt(hr)
        const sx = cx + dh[0] * arcR, sy = baseY + dh[1] * arcR, sz = cz + dh[2] * arcR
        arcSegs.push(sx, sy - 0.32, sz, sx, sy + 0.32, sz)
      }
      gl.uniform4f(this.ovLocs.uColor, 0.94, 0.48, 0.08, 0.92)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arcSegs), gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.LINES, 0, arcSegs.length / 3)

      // Current Sun marker + directional sun ray to house center
      const curD = this.computeSunDirAt(this.sunHour)
      const msx = cx + curD[0] * arcR
      const msy = baseY + curD[1] * arcR
      const msz = cz + curD[2] * arcR
      const mr = 0.52
      const sunMarker = new Float32Array([
        cx, 0.25, cz, msx, msy, msz,
        msx - mr, msy, msz, msx + mr, msy, msz,
        msx, msy - mr, msz, msx, msy + mr, msz,
        msx, msy, msz - mr, msx, msy, msz + mr,
        msx - mr * 0.65, msy - mr * 0.65, msz, msx + mr * 0.65, msy + mr * 0.65, msz,
        msx + mr * 0.65, msy - mr * 0.65, msz, msx - mr * 0.65, msy + mr * 0.65, msz,
      ])
      gl.uniform4f(this.ovLocs.uColor, 0.98, 0.24, 0.06, 1.0)
      gl.bufferData(gl.ARRAY_BUFFER, sunMarker, gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.LINES, 0, sunMarker.length / 3)
    }

    gl.depthMask(true)
    gl.disable(gl.BLEND)

    // 5. Enscape-Lite Post-Processing Pass (cached uniforms, skipped cleanly during fast Walk motion #100)
    if (usePost && this.postProg && this.sceneTex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.disable(gl.BLEND)
      gl.useProgram(this.postProg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex)
      gl.uniform1i(this.postLocs.uSceneTex, 0)
      gl.uniform2f(this.postLocs.uTexel, 1.0 / w, 1.0 / h)
      gl.uniform1f(this.postLocs.uNightMix, nightMix)
      gl.uniform1f(this.postLocs.uFxEnabled, this.fxEnabled ? 1.0 : 0.0)
      const locPost = this.postAttrQuad
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf)
      gl.enableVertexAttribArray(locPost)
      gl.vertexAttribPointer(locPost, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.depthMask(true)
    }
    if (this.onPostRender && !overrideEye) {
      this.onPostRender({
        mode: this.mode,
        walkPos: [...this.walkPos] as [number, number, number],
        walkYaw: this.walkYaw,
        blueprintMode: false,
        showGrid: false,
        exploded: false,
        bounds: [...this.houseBounds] as [number, number, number, number, number, number],
        cssW,
        cssH,
        project: projectWorld,
      })
    }
  }
}
