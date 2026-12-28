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
  matIndex: number
  color: [number, number, number, number]
  metallic: number
  roughness: number
  isTransparent: boolean
  isRoof: boolean
  isLawn: boolean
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

const POST_FS = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uSceneTex;
  uniform vec2 uTexel;
  uniform float uNightMix;
  uniform float uFxEnabled;

  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  void main() {
    vec3 center = texture2D(uSceneTex, vUv).rgb;
    if (uFxEnabled < 0.5) {
      gl_FragColor = vec4(center, 1.0);
      return;
    }

    // 1. Screen-Space Architectural Cavity & Micro-Contact AO (8-tap bilateral)
    float cL = luma(center);
    float occ = 0.0;
    vec3 bloom = vec3(0.0);
    float bloomW = 0.0;

    // 8 golden-angle directions for smooth isotropic AO & warm Bloom halo
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.78539816;
      vec2 dir = vec2(cos(ang), sin(ang));

      // Tight crevice AO tap (2.0 px)
      vec3 s1 = texture2D(uSceneTex, vUv + dir * uTexel * 2.0).rgb;
      float d1 = luma(s1) - cL;
      occ += clamp(d1 * 1.45, 0.0, 0.35);

      // Medium architectural corner AO tap (4.5 px)
      vec3 s2 = texture2D(uSceneTex, vUv + dir * uTexel * 4.5).rgb;
      float d2 = luma(s2) - cL;
      occ += clamp(d2 * 0.95, 0.0, 0.28);

      // Wide Bloom halo taps (6px & 12px) targeting warm night lamps & crisp sun highlights
      vec3 b1 = texture2D(uSceneTex, vUv + dir * uTexel * 6.5).rgb;
      vec3 b2 = texture2D(uSceneTex, vUv + dir * uTexel * 13.0).rgb;
      float th = mix(0.84, 0.42, uNightMix);
      vec3 e1 = max(b1 - vec3(th), vec3(0.0));
      vec3 e2 = max(b2 - vec3(th), vec3(0.0));
      // Boost warm golden tones at night so MEP interior lights glow cinematically
      float warm1 = clamp(b1.r - b1.b * 0.6, 0.0, 1.0);
      float warm2 = clamp(b2.r - b2.b * 0.6, 0.0, 1.0);
      bloom += e1 * (1.0 + warm1 * uNightMix * 1.8) + e2 * (0.65 + warm2 * uNightMix * 1.6);
      bloomW += 1.65;
    }

    // Protect bright sky gradient from AO darkening
    float skyMask = smoothstep(0.94, 0.66, vUv.y);
    float ao = 1.0 - clamp(occ * 0.24 * skyMask, 0.0, 0.32);

    vec3 outCol = center * ao;
    float bloomGain = mix(0.28, 0.92, uNightMix);
    outCol += (bloom / max(bloomW, 1.0)) * bloomGain;

    // Subtle editorial lens vignette (keeps architectural center crisp & focused)
    vec2 dv = vUv - vec2(0.5);
    float vig = 1.0 - dot(dv, dv) * 0.14;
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

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec3 rd = normalize(uCamFwd + vUv.x * uAspect * uTanHalfFov * uCamRight + vUv.y * uTanHalfFov * uCamUp);
    float up = clamp(rd.y, 0.0, 1.0);
    vec3 sunD = normalize(uSunDir);
    float sunElev = clamp(sunD.y, -0.2, 1.0);
    float golden = clamp(1.0 - abs(sunElev - 0.16) * 3.4, 0.0, 1.0) * (1.0 - uNightMix);

    // Day sky palette
    vec3 dayZenith = vec3(0.16, 0.42, 0.82);
    vec3 dayHorizon = vec3(0.76, 0.86, 0.95);
    // Golden hour tint
    vec3 goldHorizon = vec3(0.98, 0.66, 0.40);
    // Night sky palette
    vec3 nightZenith = vec3(0.015, 0.025, 0.055);
    vec3 nightHorizon = vec3(0.05, 0.075, 0.13);

    vec3 zenith = mix(dayZenith, nightZenith, uNightMix);
    vec3 horizon = mix(mix(dayHorizon, goldHorizon, golden * 0.72), nightHorizon, uNightMix);
    if (uDarkMode > 0.5 && uNightMix < 0.5) {
      zenith *= 0.45;
      horizon *= 0.42;
    }

    vec3 sky = mix(horizon, zenith, pow(up, 0.55));
    // Soft sun halo & disc above horizon
    float sdot = max(dot(rd, sunD), 0.0);
    float dayVis = clamp(1.0 - uNightMix * 1.4, 0.0, 1.0);
    vec3 sunTint = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.64, 0.30), golden);
    sky += sunTint * pow(sdot, 16.0) * 0.28 * dayVis;
    sky += sunTint * smoothstep(0.9988, 0.9996, sdot) * 4.5 * dayVis;

    // Below horizon subtle architectural studio fade
    if (rd.y < 0.0) {
      vec3 gCol = mix(vec3(0.68, 0.70, 0.68), vec3(0.03, 0.04, 0.06), max(uNightMix, uDarkMode * 0.75));
      sky = mix(horizon, gCol, clamp(-rd.y * 5.0, 0.0, 1.0));
    }

    vec3 mapped = pow(aces(sky), vec3(1.0 / 2.2));
    gl_FragColor = vec4(mapped, 1.0);
  }
`

const SHADOW_VS = `
  attribute vec3 aPos;
  uniform mat4 uLightMvp;
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = aPos;
    gl_Position = uLightMvp * vec4(aPos, 1.0);
  }
`

const SHADOW_FS = `
  precision highp float;
  uniform float uClipY;
  varying vec3 vWorldPos;

  vec4 packDepth(float d) {
    const vec4 bitShift = vec4(1.0, 255.0, 65025.0, 16581375.0);
    const vec4 bitMask = vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);
    vec4 res = fract(d * bitShift);
    res -= res.yzww * bitMask;
    return res;
  }

  void main() {
    if (vWorldPos.y > uClipY) discard;
    gl_FragColor = packDepth(gl_FragCoord.z);
  }
`

const PBR_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  uniform mat4 uMvp;
  uniform mat4 uLightMvp;
  varying vec3 vWorldPos;
  varying vec3 vNorm;
  varying vec4 vLightPos;
  void main() {
    vWorldPos = aPos;
    vNorm = aNorm;
    vLightPos = uLightMvp * vec4(aPos, 1.0);
    gl_Position = uMvp * vec4(aPos, 1.0);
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
  uniform float uClipY;
  uniform float uDarkMode;
  uniform sampler2D uShadowMap;
  uniform float uShadowEnabled;
  uniform vec3 uPointLights[12];
  uniform int uPointLightCount;
  uniform float uLightBoost;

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
    float bias = max(0.0024 * (1.0 - ndl), 0.0008);
    float texel = 1.0 / 2048.0;
    float lit = 0.0;
    for (int ix = -1; ix <= 1; ix++) {
      for (int iy = -1; iy <= 1; iy++) {
        vec2 off = vec2(float(ix), float(iy)) * texel * 1.35;
        float closest = unpackDepth(texture2D(uShadowMap, proj.xy + off));
        lit += (proj.z - bias <= closest) ? 1.0 : 0.0;
      }
    }
    return lit / 9.0;
  }

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    if (vWorldPos.y > uClipY) discard;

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

    if (mid == 0) {
      // Walls: fine architectural stucco plaster grain + subtle plinth & slab-ceiling contact AO
      float grain = vnoise(triUv * 18.0) * 0.055 + vnoise(triUv * 6.0) * 0.035;
      albedo *= (0.955 + grain);
      float storyY = fract(max(wp.y, 0.0) / 3.2);
      float floorAo = mix(0.82, 1.0, smoothstep(0.0, 0.14, storyY));
      float ceilAo = mix(0.88, 1.0, smoothstep(1.0, 0.90, storyY));
      albedo *= floorAo * ceilAo;
    } else if (mid == 1) {
      // Columns: smooth architectural dark concrete
      float c = vnoise(triUv * 12.0) * 0.09;
      albedo *= (0.92 + c);
    } else if (mid == 2) {
      // Slabs: 60x60cm polished Granit Tile grid with subtle marble veining & glossy finish
      vec2 tileUv = fract(wp.xz / 0.60);
      float groutX = smoothstep(0.0, 0.016, tileUv.x) * smoothstep(0.0, 0.016, 1.0 - tileUv.x);
      float groutZ = smoothstep(0.0, 0.016, tileUv.y) * smoothstep(0.0, 0.016, 1.0 - tileUv.y);
      float grout = groutX * groutZ;
      float vein = vnoise(wp.xz * 4.5 + vnoise(wp.xz * 2.2) * 1.4);
      albedo *= mix(0.68, 0.94 + vein * 0.11, grout);
      rough = mix(0.75, 0.22, grout);
    } else if (mid == 4) {
      // Roof: corrugated genteng / standing-seam tile courses + wave normal perturbation
      float rib = sin(wp.x * 32.0);
      float course = fract(wp.z * 3.2);
      float stepShade = smoothstep(0.0, 0.12, course) * 0.14 + 0.86;
      albedo *= stepShade * (0.94 + rib * 0.06);
      N = normalize(N + vec3(rib * 0.14, 0.0, (course - 0.5) * 0.12));
      rough = 0.46;
    } else if (mid == 5) {
      // Wood: warm teak wood grain + vertical slat shading
      float g = sin(triUv.x * 28.0 + vnoise(triUv * 7.0) * 4.5) * 0.5 + 0.5;
      float plank = smoothstep(0.0, 0.06, fract(triUv.x * 8.0));
      albedo *= mix(0.78, 1.06, g * 0.65 + 0.35) * mix(0.80, 1.0, plank);
      rough = mix(0.68, 0.42, g);
    } else if (mid == 7) {
      // Fabric: woven linen cushion weave
      float wv = (sin(triUv.x * 90.0) * sin(triUv.y * 90.0)) * 0.035;
      albedo *= (0.96 + wv + vnoise(triUv * 8.0) * 0.05);
    } else if (mid == 9) {
      // BrickWall: running-bond terracotta bricks (24x7.5cm) with pale mortar
      float row = floor(wp.y / 0.075);
      float bx = fract((triUv.x + mod(row, 2.0) * 0.12) / 0.24);
      float by = fract(wp.y / 0.075);
      float mortar = smoothstep(0.0, 0.06, bx) * smoothstep(0.0, 0.06, 1.0 - bx)
                   * smoothstep(0.0, 0.11, by) * smoothstep(0.0, 0.11, 1.0 - by);
      float bvar = hash21(vec2(floor((triUv.x + mod(row, 2.0) * 0.12) / 0.24), row));
      vec3 brickCol = albedo * (0.80 + bvar * 0.38);
      vec3 mortarCol = vec3(0.45, 0.43, 0.40);
      albedo = mix(mortarCol, brickCol, mortar);
      rough = mix(0.95, 0.78, mortar);
    } else if (mid == 10) {
      // StoneWall: stacked dark andesite natural stone blocks
      float row = floor(wp.y / 0.14);
      float sx = fract((triUv.x + mod(row, 2.0) * 0.18) / 0.38);
      float sy = fract(wp.y / 0.14);
      float seam = smoothstep(0.0, 0.04, sx) * smoothstep(0.0, 0.08, sy);
      float svar = hash21(vec2(floor(triUv.x / 0.38), row));
      albedo *= mix(0.55, 0.82 + svar * 0.32, seam) * (0.92 + vnoise(triUv * 24.0) * 0.16);
      rough = 0.78;
    } else if (mid == 11) {
      // Lawn: organic tropical grass patches
      float n1 = vnoise(wp.xz * 1.4);
      float n2 = vnoise(wp.xz * 7.5);
      albedo = mix(albedo * 0.78, albedo * 1.20, n1 * 0.65 + n2 * 0.35);
      rough = 0.94;
    } else if (mid == 12) {
      // Foliage: dappled tropical canopy leaf clusters + sunlit warm subsurface highlight
      float leaf = vnoise(triUv * 9.5) * 0.6 + vnoise(triUv * 24.0) * 0.4;
      float sss = pow(max(dot(-V, L), 0.0), 3.0) * (1.0 - uNightMix);
      albedo = mix(albedo * 0.72, albedo * 1.32, leaf) + vec3(0.18, 0.26, 0.05) * sss;
      rough = 0.84;
    } else if (mid == 13) {
      // Asphalt: realistic neighborhood road aggregate grain + subtle sheen
      float agg = vnoise(wp.xz * 26.0) * 0.12 + vnoise(wp.xz * 4.0) * 0.06;
      albedo *= (0.90 + agg);
      rough = 0.78;
    } else if (mid == 99) {
      // Extended architectural context ground surround
      float g = vnoise(wp.xz * 0.35);
      albedo *= (0.94 + g * 0.10);
      rough = 0.95;
    }

    // Physical Glass path: sharp Fresnel sky reflection + sun glint
    if (mid == 3) {
      float ndv = max(dot(N, V), 0.0);
      float fresnel = 0.06 + 0.88 * pow(1.0 - ndv, 4.0);
      vec3 R = reflect(-V, N);
      vec3 skyRefl = mix(
        mix(vec3(0.75, 0.84, 0.94), vec3(0.18, 0.44, 0.80), clamp(R.y, 0.0, 1.0)),
        vec3(0.05, 0.08, 0.15),
        uNightMix
      );
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 120.0) * (1.0 - uNightMix) * 2.2;
      vec3 glassCol = mix(albedo * 0.35, skyRefl, fresnel) + vec3(1.0, 0.97, 0.90) * spec;
      vec3 mappedG = pow(aces(glassCol), vec3(1.0 / 2.2));
      gl_FragColor = vec4(mappedG, clamp(alpha + fresnel * 0.45, 0.24, 0.88));
      return;
    }

    // Cook-Torrance GGX Direct Sunlight + PCF Soft Shadows
    float sunElev = clamp(L.y, -0.2, 1.0);
    float golden = clamp(1.0 - abs(sunElev - 0.16) * 3.4, 0.0, 1.0) * (1.0 - uNightMix);
    vec3 sunColor = mix(vec3(1.0, 0.96, 0.90), vec3(1.0, 0.68, 0.36), golden) * (2.6 * (1.0 - uNightMix * 0.94));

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

    // Hemisphere Sky/Ground Ambient IBL + Fake Bounce Fill
    float hemi = 0.5 + 0.5 * N.y;
    vec3 skyAmb = mix(vec3(0.55, 0.68, 0.88), vec3(0.06, 0.09, 0.16), uNightMix);
    vec3 gndAmb = mix(vec3(0.38, 0.36, 0.31), vec3(0.03, 0.035, 0.045), uNightMix);
    if (uDarkMode > 0.5 && uNightMix < 0.5) {
      skyAmb *= 0.72;
      gndAmb *= 0.68;
    }
    vec3 amb = albedo * mix(gndAmb, skyAmb, hemi) * 0.72 * (1.0 - metal * 0.55);

    // Subtle specular sky reflection on glossy floors & metal frames
    vec3 R = reflect(-V, N);
    vec3 envRefl = mix(gndAmb, skyAmb, clamp(0.5 + 0.5 * R.y, 0.0, 1.0));
    amb += envRefl * F0 * (1.0 - rough) * 0.55;

    // Real-time Interior MEP Warm Point Lights (3000K warm-white glow at dusk/night with smooth radial fade!)
    vec3 interiorLit = vec3(0.0);
    if (uLightBoost > 0.01) {
      vec3 warmCol = vec3(1.0, 0.74, 0.42) * (1.85 * uLightBoost);
      for (int i = 0; i < 12; i++) {
        if (i >= uPointLightCount) break;
        vec3 toL = uPointLights[i] - wp;
        float d2 = dot(toL, toL);
        if (d2 > 36.0) continue;
        float dist = sqrt(d2);
        vec3 pDir = toL / max(dist, 0.05);
        float pNdl = max(dot(N, pDir), 0.10);
        float smoothCut = smoothstep(36.0, 6.0, d2);
        float atten = smoothCut / (1.0 + 0.45 * dist + 0.24 * d2);
        interiorLit += albedo * warmCol * pNdl * atten;
      }
    }

    vec3 color = amb + direct + interiorLit;

    // Gentle aerial distance fog fading distant ground into sky horizon
    float camDist = length(uCamPos - wp);
    float fogT = smoothstep(26.0, 92.0, camDist);
    vec3 fogCol = mix(
      mix(vec3(0.76, 0.86, 0.95), vec3(0.96, 0.68, 0.44), golden * 0.65),
      vec3(0.05, 0.075, 0.13),
      uNightMix
    );
    if (uDarkMode > 0.5 && uNightMix < 0.5) fogCol *= 0.42;
    color = mix(color, fogCol, fogT * (mid == 99 ? 0.96 : 0.45));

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

export class OrthoViewer3D {
  private canvas: HTMLCanvasElement
  private gl: WebGLRenderingContext | null = null
  private skyProg: WebGLProgram | null = null
  private shadowProg: WebGLProgram | null = null
  private pbrProg: WebGLProgram | null = null
  private postProg: WebGLProgram | null = null
  private skyQuadBuf: WebGLBuffer | null = null
  private groundPosBuf: WebGLBuffer | null = null
  private groundNormBuf: WebGLBuffer | null = null
  private groundIdxBuf: WebGLBuffer | null = null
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
  private supportsUint32 = false

  // Bounding box of current GLB in meters (Y-up)
  private center: [number, number, number] = [3, 1.8, -6]
  private radius = 9
  private maxY = 5

  // Camera & lighting state
  public mode: "orbit" | "walk" = "orbit"
  public showRoof = true
  public fxEnabled = true
  public cutawayLevel = 0 // 0 = full height, 1 = Lantai 1 cutaway, 2 = Lantai 2 cutaway
  public sunHour = 9.5    // 6.0 .. 22.0 (morning -> noon -> sunset -> night!)
  public northDeg = 0
  public darkMode = false
  public pointLights: PointLight3D[] = []

  private yaw = 0.56
  private pitch = 0.36
  private dist = 14.8
  private target: [number, number, number] = [3, 1.8, -6]

  // First-person walkthrough state
  private walkPos: [number, number, number] = [3.5, 1.65, -2.5]
  private walkYaw = 0.0
  private walkPitch = -0.04
  private keysHeld = new Set<string>()
  private animFrame: number | null = null
  private lastTick = 0

  private dragging = false
  private panning = false
  private downMouse = { x: 0, y: 0 }
  private lastMouse = { x: 0, y: 0 }
  private recording = false
  public onPickRay: ((origin: [number, number, number], dir: [number, number, number]) => void) | null = null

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
    this.skyProg = linkProgram(gl, SKY_VS, SKY_FS)
    this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS)
    this.pbrProg = linkProgram(gl, PBR_VS, PBR_FS)
    this.postProg = linkProgram(gl, POST_VS, POST_FS)
    this.initStaticBuffers()
    this.initShadowFbo()
    this.bindInput()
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
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h)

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

    // Wide architectural context ground plane (y = -0.265 m)
    const S = 85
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
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE)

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

  public loadGlb(glb: Uint8Array, _lotWidthM: number, _lotDepthM: number) {
    const gl = this.gl
    if (!gl || glb.length < 28) return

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
    const binStart = 20 + jsonLen + 8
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

      const matIdx = pr.material ?? 0
      const mat = gltf.materials?.[matIdx]
      const isLawn = mat?.name === "Lawn" || mat?.name === "Asphalt" || matIdx === 11 || matIdx === 13
      const isFoliage = mat?.name === "Foliage" || matIdx === 12
      if (!isLawn && !isFoliage && posAcc.min && posAcc.max) {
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

      const pbr = mat?.pbrMetallicRoughness ?? {}
      const cf = pbr.baseColorFactor ?? [0.85, 0.85, 0.85, 1.0]
      this.prims.push({
        posBuf,
        normBuf,
        idxBuf,
        idxCount: idxAcc.count,
        matIndex: matIdx,
        color: [cf[0], cf[1], cf[2], cf[3]],
        metallic: pbr.metallicFactor ?? 0.0,
        roughness: pbr.roughnessFactor ?? 0.78,
        isTransparent: mat?.alphaMode === "BLEND" || cf[3] < 0.99,
        isRoof: mat?.name === "Roof" || matIdx === 4,
        isLawn,
      })
    }

    if (Number.isFinite(minX)) {
      this.center = [(minX + maxX) * 0.5, (minY + maxY) * 0.42, (minZ + maxZ) * 0.5]
      this.radius = Math.max(4.5, Math.hypot(maxX - minX, maxZ - minZ) * 0.65)
      this.maxY = Math.max(3.5, maxY)
      this.target = [...this.center]
      this.dist = Math.max(10.5, this.radius * 2.15)
      this.walkPos = [(minX + maxX) * 0.5, 1.65, maxZ + 2.4]
      this.walkYaw = 0
      this.walkPitch = -0.04
    }

    this.shadowDirty = true
    this.render()
  }

  public setCameraPreset(preset: "exterior" | "birdeye" | "living" | "rear") {
    if (preset === "exterior") {
      this.setMode("orbit")
      this.target = [...this.center]
      this.yaw = 0.56
      this.pitch = 0.34
      this.dist = Math.max(10.5, this.radius * 2.1)
    } else if (preset === "birdeye") {
      this.setMode("orbit")
      this.target = [...this.center]
      this.yaw = 0.72
      this.pitch = 0.86
      this.dist = Math.max(13.0, this.radius * 2.45)
    } else if (preset === "rear") {
      this.setMode("orbit")
      this.target = [...this.center]
      this.yaw = 2.62
      this.pitch = 0.38
      this.dist = Math.max(11.0, this.radius * 2.15)
    } else if (preset === "living") {
      this.walkPos = [this.center[0] + 1.1, 1.65, this.center[2] + 1.8]
      this.walkYaw = -0.22
      this.walkPitch = -0.03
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

  private getCameraBasis(aspect: number): {
    eye: [number, number, number]
    fwd: [number, number, number]
    right: [number, number, number]
    up: [number, number, number]
    tanHalfFov: number
  } {
    const fovRad = (45 * Math.PI) / 180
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
      if (this.mode === "walk") this.animFrame = requestAnimationFrame(step)
      else this.animFrame = null
    }
    this.animFrame = requestAnimationFrame(step)
  }

  private bindInput() {
    this.canvas.addEventListener("contextmenu", e => e.preventDefault())
    this.canvas.addEventListener("mousedown", e => {
      if (e.button === 0) this.dragging = true
      else if (e.button === 1 || e.button === 2) this.panning = true
      this.downMouse = { x: e.clientX, y: e.clientY }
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
        this.pitch = Math.max(0.05, Math.min(1.42, this.pitch + dy * 0.006))
      } else if (this.panning) {
        const panScale = this.dist * 0.0014
        const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw)
        this.target[0] -= rx * dx * panScale
        this.target[2] -= rz * dx * panScale
        this.target[1] += dy * panScale
      }
      this.render()
    })
    window.addEventListener("mouseup", e => {
      const wasDrag = this.dragging
      this.dragging = false
      this.panning = false
      if (wasDrag && e.button === 0 && this.onPickRay && Math.hypot(e.clientX - this.downMouse.x, e.clientY - this.downMouse.y) < 5) {
        const rect = this.canvas.getBoundingClientRect()
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1
          const ndcY = 1 - ((e.clientY - rect.top) / rect.height) * 2
          const aspect = rect.width / Math.max(1, rect.height)
          const cam = this.getCameraBasis(aspect)
          const dx = cam.fwd[0] + ndcX * aspect * cam.tanHalfFov * cam.right[0] + ndcY * cam.tanHalfFov * cam.up[0]
          const dy = cam.fwd[1] + ndcX * aspect * cam.tanHalfFov * cam.right[1] + ndcY * cam.tanHalfFov * cam.up[1]
          const dz = cam.fwd[2] + ndcX * aspect * cam.tanHalfFov * cam.right[2] + ndcY * cam.tanHalfFov * cam.up[2]
          const dl = Math.hypot(dx, dy, dz) || 1
          this.onPickRay(cam.eye, [dx / dl, dy / dl, dz / dl])
        }
      }
    })
    this.canvas.addEventListener("wheel", e => {
      e.preventDefault()
      if (this.mode === "walk") {
        const step = e.deltaY < 0 ? 0.65 : -0.65
        this.walkPos[0] += Math.sin(this.walkYaw) * step
        this.walkPos[2] -= Math.cos(this.walkYaw) * step
      } else {
        this.dist = Math.max(3.2, Math.min(50, this.dist * (e.deltaY < 0 ? 0.9 : 1.11)))
      }
      this.render()
    }, { passive: false })
  }

  private getSunParams(): { sunDir: [number, number, number]; nightMix: number } {
    const h = this.sunHour
    const nightMix = h >= 18.0
      ? Math.min(1.0, (h - 17.5) / 1.2)
      : h <= 6.2
      ? Math.min(1.0, (6.5 - h) / 0.8)
      : 0.0
    const clampedH = Math.max(6.2, Math.min(17.8, h))
    const sunT = ((clampedH - 6.0) / 12.0) * Math.PI
    const elev = Math.max(0.14, Math.sin(sunT) * 1.15)
    const azim = Math.cos(sunT) * 1.45 + (this.northDeg * Math.PI) / 180 + 0.35
    const sx = Math.cos(elev) * Math.sin(azim)
    const sy = Math.sin(elev)
    const sz = Math.cos(elev) * Math.cos(azim)
    return { sunDir: [sx, sy, sz], nightMix }
  }

  private renderShadowPass(sunDir: [number, number, number], clipY: number) {
    const gl = this.gl!
    if (!this.shadowFbo || !this.shadowProg) return

    const r = Math.max(10.0, this.radius * 1.55)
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
    gl.uniformMatrix4fv(gl.getUniformLocation(this.shadowProg, "uLightMvp"), false, this.cachedLightMvp)
    gl.uniform1f(gl.getUniformLocation(this.shadowProg, "uClipY"), clipY)
    const locPos = gl.getAttribLocation(this.shadowProg, "aPos")
    const idxType = this.supportsUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT

    for (const p of this.prims) {
      if (p.isTransparent || p.isLawn) continue
      if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0)) continue
      gl.bindBuffer(gl.ARRAY_BUFFER, p.posBuf)
      gl.enableVertexAttribArray(locPos)
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.idxBuf)
      gl.drawElements(gl.TRIANGLES, p.idxCount, idxType, 0)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.shadowDirty = false
  }

  public getStatusText(): string {
    if (this.mode === "walk") {
      return `WALKTHROUGH PBR · Tinggi ${this.walkPos[1].toFixed(2)}m · WASD jalan · Q/E naik-turun · Drag lihat`
    }
    const cutLbl = this.cutawayLevel === 1 ? "Potong Lt.1" : this.cutawayLevel === 2 ? "Potong Lt.2" : this.showRoof ? "Penuh" : "Tanpa Atap"
    const nightLbl = this.sunHour >= 18 ? " · Mode Malam + Lampu MEP" : ""
    return `3D PBR (${cutLbl}${nightLbl}) · Drag orbit · Scroll zoom`
  }

  public render(overrideW?: number, overrideH?: number) {
    const gl = this.gl
    if (!gl || !this.pbrProg || !this.skyProg) return
    let w = overrideW ?? 0
    let h = overrideH ?? 0
    if (!w || !h) {
      const rect = this.canvas.getBoundingClientRect()
      if (rect.width < 10 || rect.height < 10) return
      const dpr = window.devicePixelRatio || 1
      w = Math.round(rect.width * dpr)
      h = Math.round(rect.height * dpr)
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w
        this.canvas.height = h
      }
    }

    const { sunDir, nightMix } = this.getSunParams()
    const clipY = this.cutawayLevel === 1 ? 2.45 : this.cutawayLevel === 2 ? 5.65 : 99.0

    // 1. Cached 2048x2048 Sun Shadow Pass (re-runs only when sun/cutaway/model changes!)
    if (this.shadowDirty && this.shadowFbo && nightMix < 0.92) {
      this.renderShadowPass(sunDir, clipY)
    }

    // 2. Main Camera & Basis Vectors
    const fovRad = (45 * Math.PI) / 180
    const aspect = w / Math.max(1, h)
    const proj = mat4Perspective(fovRad, aspect, 0.12, 180)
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
    const view = mat4LookAt(eye, lookAtPt, [0, 1, 0])
    const mvp = mat4Mul(proj, view)

    // Camera orthonormal basis for physical Sky Dome ray reconstruction
    let fx = lookAtPt[0] - eye[0], fy = lookAtPt[1] - eye[1], fz = lookAtPt[2] - eye[2]
    let fl = Math.hypot(fx, fy, fz) || 1
    fx /= fl; fy /= fl; fz /= fl
    let rx = -fz, ry = 0, rz = fx
    let rl = Math.hypot(rx, ry, rz) || 1
    rx /= rl; rz /= rl
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx

    const usePost = Boolean(this.fxEnabled && this.postProg && this.ensureSceneFbo(w, h))
    gl.bindFramebuffer(gl.FRAMEBUFFER, usePost ? this.sceneFbo : null)
    gl.viewport(0, 0, w, h)
    gl.clear(gl.DEPTH_BUFFER_BIT)

    // 3. Physical Sky Dome pass
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.disable(gl.BLEND)
    gl.useProgram(this.skyProg)
    gl.uniform3f(gl.getUniformLocation(this.skyProg, "uCamFwd"), fx, fy, fz)
    gl.uniform3f(gl.getUniformLocation(this.skyProg, "uCamRight"), rx, ry, rz)
    gl.uniform3f(gl.getUniformLocation(this.skyProg, "uCamUp"), ux, uy, uz)
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uTanHalfFov"), Math.tan(fovRad * 0.5))
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uAspect"), aspect)
    gl.uniform3f(gl.getUniformLocation(this.skyProg, "uSunDir"), sunDir[0], sunDir[1], sunDir[2])
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uNightMix"), nightMix)
    gl.uniform1f(gl.getUniformLocation(this.skyProg, "uDarkMode"), this.darkMode ? 1.0 : 0.0)
    const locSky = gl.getAttribLocation(this.skyProg, "aQuad")
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf)
    gl.enableVertexAttribArray(locSky)
    gl.vertexAttribPointer(locSky, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    // 4. PBR Architecture, Furniture & Soft Shadows Pass
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.useProgram(this.pbrProg)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pbrProg, "uMvp"), false, mvp)
    gl.uniformMatrix4fv(gl.getUniformLocation(this.pbrProg, "uLightMvp"), false, this.cachedLightMvp)
    gl.uniform3f(gl.getUniformLocation(this.pbrProg, "uCamPos"), eye[0], eye[1], eye[2])
    gl.uniform3f(gl.getUniformLocation(this.pbrProg, "uSunDir"), sunDir[0], sunDir[1], sunDir[2])
    gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uNightMix"), nightMix)
    gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uClipY"), clipY)
    gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uDarkMode"), this.darkMode ? 1.0 : 0.0)

    if (this.shadowTex) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex)
      gl.uniform1i(gl.getUniformLocation(this.pbrProg, "uShadowMap"), 0)
      gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uShadowEnabled"), 1.0)
    } else {
      gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uShadowEnabled"), 0.0)
    }

    // Upload MEP interior point lights (active softly at dusk, glowing brightly at night!)
    const lightBoost = this.sunHour >= 16.5 ? Math.min(1.0, (this.sunHour - 16.0) / 2.2) : 0.08
    const flatLights = new Float32Array(36)
    const pCount = Math.min(12, this.pointLights.length)
    for (let i = 0; i < pCount; i++) {
      flatLights[i * 3] = this.pointLights[i].x
      flatLights[i * 3 + 1] = this.pointLights[i].y
      flatLights[i * 3 + 2] = this.pointLights[i].z
    }
    gl.uniform3fv(gl.getUniformLocation(this.pbrProg, "uPointLights"), flatLights)
    gl.uniform1i(gl.getUniformLocation(this.pbrProg, "uPointLightCount"), pCount)
    gl.uniform1f(gl.getUniformLocation(this.pbrProg, "uLightBoost"), lightBoost)

    const locPos = gl.getAttribLocation(this.pbrProg, "aPos")
    const locNorm = gl.getAttribLocation(this.pbrProg, "aNorm")
    const uColor = gl.getUniformLocation(this.pbrProg, "uColor")
    const uMetal = gl.getUniformLocation(this.pbrProg, "uMetallic")
    const uRough = gl.getUniformLocation(this.pbrProg, "uRoughness")
    const uMatId = gl.getUniformLocation(this.pbrProg, "uMatId")

    // Extended studio/ground horizon plane (matId = 99)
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

    const idxType = this.supportsUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
    const drawPrim = (p: GlbPrim) => {
      if (p.isRoof && (!this.showRoof || this.cutawayLevel > 0)) return
      gl.uniform4f(uColor, p.color[0], p.color[1], p.color[2], p.color[3])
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
      gl.drawElements(gl.TRIANGLES, p.idxCount, idxType, 0)
    }

    // Pass A: Opaque PBR geometry
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    for (const p of this.prims) {
      if (!p.isTransparent) drawPrim(p)
    }

    // Pass B: Physical Fresnel reflective Glass
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    for (const p of this.prims) {
      if (p.isTransparent) drawPrim(p)
    }
    gl.depthMask(true)
    gl.disable(gl.BLEND)

    // 5. Enscape-Lite Post-Processing Pass (Screen-Space Cavity AO + Warm Night Bloom + Vignette)
    if (usePost && this.postProg && this.sceneTex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.DEPTH_TEST)
      gl.depthMask(false)
      gl.disable(gl.BLEND)
      gl.useProgram(this.postProg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex)
      gl.uniform1i(gl.getUniformLocation(this.postProg, "uSceneTex"), 0)
      gl.uniform2f(gl.getUniformLocation(this.postProg, "uTexel"), 1.0 / w, 1.0 / h)
      gl.uniform1f(gl.getUniformLocation(this.postProg, "uNightMix"), nightMix)
      gl.uniform1f(gl.getUniformLocation(this.postProg, "uFxEnabled"), this.fxEnabled ? 1.0 : 0.0)
      const locPost = gl.getAttribLocation(this.postProg, "aQuad")
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadBuf)
      gl.enableVertexAttribArray(locPost)
      gl.vertexAttribPointer(locPost, 2, gl.FLOAT, false, 0, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.depthMask(true)
    }
  }
}
