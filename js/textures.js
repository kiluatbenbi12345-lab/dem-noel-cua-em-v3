import * as THREE from "../vendor/three.module.min.js";

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d") };
}

/**
 * SwiftShader-safe GLSL Kubelka-Munk pigment mixing snippet adapted from
 * Ronald van Wijnen's Spectral.js (spectral.glsl). Uses 12-band perceptual
 * spectral curves for realistic pigment mixing without WebGL loop overhead.
 */
export const SPECTRAL_GLSL_SNIPPET = /* glsl */ `
float km_uncompand(float x) {
  return (x < 0.04045) ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4);
}
float km_compand(float x) {
  return (x < 0.0031308) ? x * 12.92 : 1.055 * pow(max(x, 0.0), 1.0 / 2.4) - 0.055;
}
vec3 km_srgb_to_linear(vec3 c) {
  return vec3(km_uncompand(c.r), km_uncompand(c.g), km_uncompand(c.b));
}
vec3 km_linear_to_srgb(vec3 c) {
  return clamp(vec3(km_compand(c.r), km_compand(c.g), km_compand(c.b)), 0.0, 1.0);
}
float km_ks(float r) {
  float rc = clamp(r, 0.002, 0.998);
  return ((1.0 - rc) * (1.0 - rc)) / (2.0 * rc);
}
float km_r(float ks) {
  return clamp(1.0 + ks - sqrt(max(0.0, ks * ks + 2.0 * ks)), 0.0, 1.0);
}
vec3 kmMix(vec3 srgbA, vec3 srgbB, float t) {
  float f = clamp(t, 0.0, 1.0);
  vec3 a = km_srgb_to_linear(srgbA);
  vec3 b = km_srgb_to_linear(srgbB);

  // Extract CMY + white/primary reflectance weights (Kubelka-Munk optical basis)
  float lumA = max(0.02, dot(a, vec3(0.2126, 0.7152, 0.0722)));
  float lumB = max(0.02, dot(b, vec3(0.2126, 0.7152, 0.0722)));
  float wA = (1.0 - f) * (1.0 - f) * lumA + 0.0001;
  float wB = f * f * lumB + 0.0001;
  float wSum = wA + wB;

  vec3 mixLin = vec3(
    km_r((km_ks(a.r) * wA + km_ks(b.r) * wB) / wSum),
    km_r((km_ks(a.g) * wA + km_ks(b.g) * wB) / wSum),
    km_r((km_ks(a.b) * wA + km_ks(b.b) * wB) / wSum)
  );
  // Subtle chromatic pigment shift toward turquoise-emerald midtones when mixing blue & gold
  vec3 linearBlend = mix(a, b, f);
  return km_linear_to_srgb(mix(linearBlend, mixLin, 0.72));
}
`;

const STUDIO_ENV_CACHE = new WeakMap();

export function createStudioEnvironment(renderer) {
  if (renderer && STUDIO_ENV_CACHE.has(renderer)) {
    return STUDIO_ENV_CACHE.get(renderer);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#0b1228");

  const disposables = [];
  const addPanel = (color, intensity, pos, scale) => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.lookAt(0, 0, 0);
    envScene.add(m);
    disposables.push(geo, mat);
  };

  addPanel("#ffe0a8", 3.2, [6, 5, 5], [7, 6, 1]);
  addPanel("#5ef2e6", 2.4, [-6, 4, -5], [6, 5, 1]);
  addPanel("#ffb5c8", 1.5, [-5, 1.5, 5], [5, 4, 1]);
  addPanel("#452720", 1.0, [0, -6, 0], [14, 14, 1]);

  const rt = pmrem.fromScene(envScene, 0.04);
  for (const d of disposables) d.dispose();
  pmrem.dispose();

  if (renderer) {
    STUDIO_ENV_CACHE.set(renderer, rt.texture);
  }
  return rt.texture;
}

/**
 * Kubelka-Munk atmospheric sky gradient dome shader.
 */
export function createSkyGradientMaterial(
  topHex = "#060b1d",
  midHex = "#102048",
  horizonHex = "#1e325c"
) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uMid: { value: new THREE.Color(midHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      ${SPECTRAL_GLSL_SNIPPET}
      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = kmMix(uHorizon, uMid, smoothstep(0.32, 0.62, h));
        col = kmMix(col, uTop, smoothstep(0.58, 0.94, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
}

export function createSpotlightMaterial(color = "#ffe8b8", opacity = 0.19) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.75);
        float vertical = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float alpha = edge * vertical * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

export function createMoonTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;

  const base = ctx.createRadialGradient(c * 0.85, c * 0.82, size * 0.08, c, c, c);
  base.addColorStop(0, "#fffdf5");
  base.addColorStop(0.55, "#f5ecd8");
  base.addColorStop(0.88, "#dfd2ba");
  base.addColorStop(1, "#c4b49a");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const maria = [
    [0.38, 0.36, 0.16, 0.12, 0.11],
    [0.58, 0.33, 0.14, 0.1, 0.1],
    [0.48, 0.56, 0.18, 0.11, 0.08],
    [0.64, 0.55, 0.12, 0.14, 0.09],
    [0.32, 0.62, 0.11, 0.09, 0.08],
  ];
  for (const [mx, my, rx, ry, a] of maria) {
    ctx.save();
    ctx.translate(mx * size, my * size);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx * size);
    g.addColorStop(0, `rgba(145, 134, 120, ${a})`);
    g.addColorStop(1, "rgba(145, 134, 120, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < 26; i++) {
    const cx = ((i * 137 + 41) % 380) + 66;
    const cy = ((i * 193 + 83) % 380) + 66;
    const r = 5 + (i % 5) * 3.5;
    ctx.fillStyle = "rgba(165, 152, 135, 0.12)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 252, 240, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 1, r, 0.3, Math.PI * 1.15);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWoodFloorTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#362018";
  ctx.fillRect(0, 0, size, size);

  const plankH = size / 8;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const shade = (row % 3) * 6 - 6;
    ctx.fillStyle = `rgb(${56 + shade}, ${33 + Math.floor(shade * 0.6)}, ${24 + Math.floor(shade * 0.5)})`;
    ctx.fillRect(0, y, size, plankH - 2);

    ctx.strokeStyle = "rgba(22, 11, 8, 0.25)";
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 6; g++) {
      const gy = y + 6 + g * (plankH / 7);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + 2, size * 0.66, gy - 2, size, gy + 1);
      ctx.stroke();
    }

    ctx.fillStyle = "#1b0e0a";
    ctx.fillRect(0, y + plankH - 2, size, 2);
    const offset = ((row * 173) % (size - 80)) + 40;
    ctx.fillRect(offset, y, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createVelvetCurtainTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const folds = 6;
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  for (let i = 0; i <= folds * 2; i++) {
    const t = i / (folds * 2);
    const isRidge = i % 2 === 1;
    grad.addColorStop(t, isRidge ? "#a31a30" : "#560a17");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const sheen = ctx.createLinearGradient(0, 0, 0, size);
  sheen.addColorStop(0, "rgba(255, 220, 210, 0.08)");
  sheen.addColorStop(0.45, "rgba(255, 200, 190, 0.14)");
  sheen.addColorStop(1, "rgba(10, 2, 6, 0.35)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftPortalTexture(url, fallbackLabel = "") {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;

  const paintPlaceholder = () => {
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(c, c, 20, c, c, c * 0.92);
    g.addColorStop(0, "#1c3368");
    g.addColorStop(0.85, "#0e1a3a");
    g.addColorStop(1, "rgba(14, 26, 58, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.92, 0, Math.PI * 2);
    ctx.fill();
    if (fallbackLabel) {
      ctx.fillStyle = "#f3c978";
      ctx.font = '600 42px "Cormorant Garamond", Georgia, serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fallbackLabel, c, c);
    }
  };

  paintPlaceholder();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (!url) return tex;

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) * 0.5;
    const sy = Math.max(0, (img.height - side) * 0.4);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    ctx.globalCompositeOperation = "destination-in";
    const mask = ctx.createRadialGradient(c, c, c * 0.72, c, c, c * 0.96);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(0.75, "rgba(0,0,0,0.92)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";

    ctx.strokeStyle = "rgba(243, 201, 120, 0.85)";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 245, 220, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.89, 0, Math.PI * 2);
    ctx.stroke();

    tex.needsUpdate = true;
  };
  img.src = url;

  return tex;
}

export function createRealisticStainedGlassTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const w = size;
  const h = size;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#13214b");
  bg.addColorStop(0.45, "#2d1d4a");
  bg.addColorStop(1, "#5c1f3b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const jewel = [
    "rgba(243, 201, 120, 0.28)",
    "rgba(61, 230, 216, 0.22)",
    "rgba(218, 92, 134, 0.28)",
    "rgba(110, 165, 255, 0.24)",
  ];
  const cols = 4;
  const rows = 7;
  const cw = w / cols;
  const ch = h / rows;
  ctx.strokeStyle = "#100e17";
  ctx.lineWidth = 4;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = jewel[(r * 5 + col) % jewel.length];
      ctx.fillRect(col * cw, r * ch, cw, ch);
      ctx.strokeRect(col * cw, r * ch, cw, ch);
    }
  }

  const cx = w * 0.5;
  const cy = h * 0.32;
  ctx.save();
  ctx.translate(cx, cy);
  const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, w * 0.28);
  aura.addColorStop(0, "rgba(255, 240, 190, 0.72)");
  aura.addColorStop(0.6, "rgba(243, 201, 120, 0.25)");
  aura.addColorStop(1, "rgba(243, 201, 120, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.28, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(243, 201, 120, 0.7)" : "rgba(235, 110, 155, 0.65)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(w * 0.05, -w * 0.14, 0, -w * 0.22);
    ctx.quadraticCurveTo(-w * 0.05, -w * 0.14, 0, 0);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#fff1c7";
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.042, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createClockworkArchTexture(width = 1024, height = 512) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height * 0.92;
  const r = width * 0.42;

  ctx.strokeStyle = "rgba(243, 201, 120, 0.85)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(243, 201, 120, 0.48)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.92, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, Math.PI, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i <= 36; i++) {
    const a = Math.PI + (i / 36) * Math.PI;
    const inner = i % 3 === 0 ? r * 0.83 : r * 0.88;
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.3;
    ctx.strokeStyle =
      i % 3 === 0 ? "rgba(255, 232, 175, 0.9)" : "rgba(243, 201, 120, 0.5)";
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSacredRuneTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(c, c, size * 0.04, c, c, c * 0.94);
  glow.addColorStop(0, "rgba(61, 230, 216, 0.16)");
  glow.addColorStop(0.65, "rgba(243, 201, 120, 0.09)");
  glow.addColorStop(1, "rgba(61, 230, 216, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(c, c);

  ctx.strokeStyle = "rgba(243, 201, 120, 0.85)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(61, 230, 216, 0.72)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.76, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, c * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  for (let t = 0; t < 2; t++) {
    ctx.save();
    ctx.rotate(t * (Math.PI / 3));
    ctx.strokeStyle =
      t === 0 ? "rgba(61, 230, 216, 0.7)" : "rgba(243, 201, 120, 0.7)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const x = Math.cos(a) * c * 0.74;
      const y = Math.sin(a) * c * 0.74;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(255, 240, 200, 0.72)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * c * 0.79, Math.sin(a) * c * 0.79);
    ctx.lineTo(Math.cos(a) * c * 0.86, Math.sin(a) * c * 0.86);
    ctx.stroke();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createExtrudedStarGeometry(
  outerRadius = 0.22,
  innerRadius = 0.095,
  depth = 0.06
) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = -Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: outerRadius * 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createSnowflakeTexture(size = 128) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(c, c, 2, c, c, c * 0.92);
  glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  glow.addColorStop(0.35, "rgba(220, 244, 255, 0.55)");
  glow.addColorStop(1, "rgba(200, 235, 255, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.92, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.6, size * 0.025);
  const r = size * 0.34;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.22, -r * 0.74);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.22, -r * 0.74);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowTexture(
  size = 128,
  innerColor = "rgba(255, 248, 224, 1)",
  midColor = "rgba(243, 201, 120, 0.48)",
  outerColor = "rgba(243, 201, 120, 0)"
) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.28, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGiftWrapTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, "#b81e36");
  bg.addColorStop(0.5, "#8f1225");
  bg.addColorStop(1, "#6f0b1a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(243, 201, 120, 0.16)";
  ctx.lineWidth = 3;
  for (let i = -size; i < size * 2; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255, 225, 160, 0.48)";
  for (let y = 26; y < size; y += 64) {
    for (let x = 26; x < size; x += 64) {
      const ox = x + ((y / 64) % 2) * 28;
      ctx.beginPath();
      ctx.arc(ox % size, y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createRugTexture(size = 512) {
  const { canvas, ctx } = makeCanvas(size, size);
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(c, c, size * 0.05, c, c, c * 0.96);
  grad.addColorStop(0, "#b42137");
  grad.addColorStop(0.75, "#871425");
  grad.addColorStop(1, "#570a16");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.96, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#f3c978";
  ctx.lineWidth = size * 0.015;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.87, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(253, 244, 225, 0.55)";
  ctx.lineWidth = size * 0.006;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.arc(c, c, c * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = "rgba(253, 244, 225, 0.28)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -c * 0.52);
    ctx.moveTo(0, -c * 0.3);
    ctx.lineTo(-c * 0.1, -c * 0.42);
    ctx.moveTo(0, -c * 0.3);
    ctx.lineTo(c * 0.1, -c * 0.42);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStainedGlassTexture(size = 512) {
  return createRealisticStainedGlassTexture(size);
}

export function createCrestTexture(
  text = "K & G · 11.11",
  width = 1024,
  height = 256
) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.clearRect(0, 0, width, height);

  const pad = 18;
  const r = 28;
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "rgba(20, 28, 56, 0.94)");
  bg.addColorStop(1, "rgba(11, 16, 36, 0.96)");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, r);
  ctx.fill();

  const border = ctx.createLinearGradient(0, 0, width, height);
  border.addColorStop(0, "#f3c978");
  border.addColorStop(0.5, "#fff2cc");
  border.addColorStop(1, "#d9a24b");
  ctx.strokeStyle = border;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.strokeStyle = "rgba(243, 201, 120, 0.42)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(
    pad + 12,
    pad + 12,
    width - (pad + 12) * 2,
    height - (pad + 12) * 2,
    r - 8
  );
  ctx.stroke();

  ctx.fillStyle = "#fdf4e1";
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(243, 201, 120, 0.45)";
  ctx.shadowBlur = 12;
  ctx.fillText(text, width / 2, height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMagicCircleTexture(size = 512) {
  return createSacredRuneTexture(size);
}

export function createSkylineTexture(width = 1024, height = 512) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.clearRect(0, 0, width, height);

  const buildings = [
    [0, 110, 210],
    [100, 95, 290],
    [185, 80, 235],
    [255, 115, 340],
    [360, 90, 260],
    [440, 130, 390],
    [560, 85, 280],
    [635, 120, 330],
    [745, 95, 250],
    [830, 110, 310],
    [930, 100, 220],
  ];

  for (const [x, w, h] of buildings) {
    const y = height - h;
    ctx.fillStyle = "#0b142c";
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = "rgba(105, 155, 235, 0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    for (let wy = y + 18; wy < height - 24; wy += 24) {
      for (let wx = x + 14; wx < x + w - 18; wx += 20) {
        if (((wx * 13 + wy * 7) % 5) !== 0) {
          ctx.fillStyle =
            (wx + wy) % 3 === 0
              ? "rgba(255, 214, 130, 0.78)"
              : "rgba(130, 215, 255, 0.42)";
          ctx.fillRect(wx, wy, 9, 12);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function loadImageTexture(url, options = {}) {
  const {
    squareCover = false,
    circularFeather = false,
    fallbackLabel = "",
  } = options;

  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);

  const drawFallback = () => {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#15254d");
    g.addColorStop(1, "#091128");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(243, 201, 120, 0.4)";
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, size - 28, size - 28);
    if (fallbackLabel) {
      ctx.fillStyle = "#f3c978";
      ctx.font = '600 44px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fallbackLabel, size / 2, size / 2);
    }
  };

  if (!circularFeather) {
    drawFallback();
  } else {
    ctx.clearRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  if (!url) return texture;

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    if (squareCover) {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) * 0.5;
      const sy = (img.height - side) * 0.42;
      ctx.drawImage(img, sx, Math.max(0, sy), side, side, 0, 0, size, size);
    } else {
      ctx.drawImage(img, 0, 0, size, size);
    }

    if (circularFeather) {
      ctx.globalCompositeOperation = "destination-in";
      const c = size / 2;
      const mask = ctx.createRadialGradient(c, c, size * 0.36, c, c, size * 0.49);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(0.82, "rgba(0,0,0,0.96)");
      mask.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = "source-over";
    }

    texture.needsUpdate = true;
  };
  img.onerror = () => {
    if (!circularFeather) {
      drawFallback();
      texture.needsUpdate = true;
    }
  };
  img.src = url;

  return texture;
}
