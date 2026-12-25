import * as THREE from "../../vendor/three.module.min.js";
import { GIFT_CONFIG } from "../config.js";
import {
  SPECTRAL_GLSL_SNIPPET,
  createGlowTexture,
  createSoftPortalTexture,
  createStudioEnvironment,
} from "../textures.js";

const PORTAL_NEBULA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// ThreeUI PortalField-inspired cosmic stream + Kubelka-Munk sapphire-indigo-gold pigment mixing
const PORTAL_NEBULA_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;

  ${SPECTRAL_GLSL_SNIPPET}

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vec2(vUv.x * 8.5 - uTime * 0.24, vUv.y * 3.0);
    float n1 = fbm(uv);
    float n2 = fbm(uv * 1.9 + vec2(uTime * 0.14, -uTime * 0.09));

    vec3 deepSapphire = vec3(0.03, 0.06, 0.19);
    vec3 twilightIndigo = vec3(0.13, 0.24, 0.56);
    vec3 auroraTeal = vec3(0.20, 0.70, 0.76);
    vec3 champagneGold = vec3(0.86, 0.68, 0.36);

    vec3 col = kmMix(deepSapphire, twilightIndigo, smoothstep(0.22, 0.76, n1));
    col = kmMix(col, auroraTeal, smoothstep(0.55, 0.9, n2) * 0.42);
    col = kmMix(col, champagneGold, smoothstep(0.68, 0.95, n1 * n2 * 1.55) * 0.28);

    float spark = pow(noise(vec2(vUv.x * 95.0, vUv.y * 42.0)), 14.0);
    col += vec3(0.95, 0.88, 0.72) * spark * 1.1;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Scene3Tunnel {
  constructor(renderer, camera, audio, uiCallbacks) {
    this.renderer = renderer;
    this.camera = camera;
    this.audio = audio;
    this.ui = uiCallbacks;

    this.scene = new THREE.Scene();
    this.isPaused = false;
    this._duration = 13.5;
    this._elapsed = 0;
    this._completeFired = false;

    this._disposables = [];
    this._textures = [];
    this._astrolabes = [];
    this._portals = [];
    this._speedStreaks = [];
    this._nebulaUniform = { uTime: { value: 0 } };
  }

  async init() {
    this.scene.background = new THREE.Color("#050a1d");
    this.scene.fog = new THREE.FogExp2("#071029", 0.022);
    this.scene.environment = createStudioEnvironment(this.renderer);

    this._glowTex = this._trackTex(createGlowTexture(128));

    this._buildLights();
    this._buildCurveAndWormhole();
    this._buildAstrolabes();
    this._buildPhotoPortals();
    this._buildSpeedStreaks();

    return this;
  }

  _track(obj) {
    this._disposables.push(obj);
    return obj;
  }

  _trackTex(tex) {
    this._textures.push(tex);
    return tex;
  }

  _buildLights() {
    this.scene.add(new THREE.AmbientLight("#c7ddff", 0.95));
    const frontLight = new THREE.PointLight("#ffe6b3", 2.2, 34);
    this.frontLight = frontLight;
    this.scene.add(frontLight);
  }

  _buildCurveAndWormhole() {
    const pts = [];
    const total = 14;
    for (let i = 0; i <= total; i++) {
      const f = i / total;
      const z = -f * 95;
      const x = Math.sin(f * Math.PI * 2.2) * 5.2;
      const y = Math.cos(f * Math.PI * 1.8) * 3.1;
      pts.push(new THREE.Vector3(x, y, z));
    }
    this.curve = new THREE.CatmullRomCurve3(pts);

    const tubeGeo = this._track(
      new THREE.TubeGeometry(this.curve, 160, 4.5, 24, false)
    );
    const tubeMat = this._track(
      new THREE.ShaderMaterial({
        vertexShader: PORTAL_NEBULA_VERT,
        fragmentShader: PORTAL_NEBULA_FRAG,
        uniforms: this._nebulaUniform,
        side: THREE.BackSide,
      })
    );
    this.tunnelMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this.scene.add(this.tunnelMesh);

    const railMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        emissive: "#a67525",
        emissiveIntensity: 0.45,
        metalness: 0.9,
        roughness: 0.18,
        clearcoat: 0.5,
      })
    );

    for (const side of [-1, 1]) {
      const railPts = [];
      for (let i = 0; i <= 90; i++) {
        const t = i / 90;
        const p = this.curve.getPointAt(t);
        const tangent = this.curve.getTangentAt(t);
        const up = new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
        const railPos = p
          .clone()
          .addScaledVector(right, side * 1.55)
          .addScaledVector(up, -1.8);
        railPts.push(railPos);
      }
      const railGeo = this._track(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(railPts),
          120,
          0.04,
          8,
          false
        )
      );
      this.scene.add(new THREE.Mesh(railGeo, railMat));
    }
  }

  _buildAstrolabes() {
    const goldMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        emissive: "#a67525",
        emissiveIntensity: 0.35,
        metalness: 0.9,
        roughness: 0.18,
      })
    );
    const tealMat = this._track(
      new THREE.MeshBasicMaterial({
        color: "#4beee0",
        transparent: true,
        opacity: 0.42,
      })
    );

    const count = 9;
    for (let i = 0; i < count; i++) {
      const t = 0.07 + (i / count) * 0.86;
      const pos = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t);

      const group = new THREE.Group();
      group.position.copy(pos);
      group.lookAt(pos.clone().add(tangent));

      const outerRing = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(3.85, 0.025, 10, 56)),
        goldMat
      );
      group.add(outerRing);

      const innerRing = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(3.35, 0.016, 8, 48)),
        tealMat
      );
      group.add(innerRing);

      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI * 2) / 12;
        const tick = new THREE.Mesh(
          this._track(new THREE.BoxGeometry(0.035, 0.24, 0.035)),
          goldMat
        );
        tick.position.set(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0);
        tick.rotation.z = a + Math.PI / 2;
        outerRing.add(tick);
      }

      this.scene.add(group);
      this._astrolabes.push({
        outerRing,
        innerRing,
        speed: (i % 2 === 0 ? 1 : -1) * (0.38 + (i % 3) * 0.14),
      });
    }
  }

  _buildPhotoPortals() {
    const photoUrls = [
      ...(GIFT_CONFIG.assets?.memories || []),
      GIFT_CONFIG.assets?.heroSunset,
    ].filter(Boolean);

    const total = photoUrls.length;
    photoUrls.forEach((url, idx) => {
      const t = 0.085 + ((idx + 0.35) / total) * 0.82;
      const center = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t);
      const prevPt = this.curve.getPointAt(Math.max(0, t - 0.02));
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

      const side = idx % 2 === 0 ? -1 : 1;
      const portalPos = center
        .clone()
        .addScaledVector(right, side * 1.02)
        .addScaledVector(up, (idx % 3 - 1) * 0.22);

      const portal = new THREE.Group();
      portal.position.copy(portalPos);
      portal.lookAt(prevPt);

      const tex = this._trackTex(createSoftPortalTexture(url, `#${idx + 1}`));

      const photoMesh = new THREE.Mesh(
        this._track(new THREE.CircleGeometry(1.06, 48)),
        this._track(
          new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            side: THREE.DoubleSide,
          })
        )
      );
      portal.add(photoMesh);

      const halo = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: "#ffe4a3",
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(2.8, 2.8, 1);
      halo.position.z = -0.06;
      portal.add(halo);

      this.scene.add(portal);
      this._portals.push({ portal, baseY: portalPos.y, idx });
    });
  }

  _buildSpeedStreaks() {
    const streakMat = this._track(
      new THREE.MeshBasicMaterial({
        color: "#9ef0ff",
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
      })
    );
    const streakGeo = this._track(
      new THREE.CylinderGeometry(0.011, 0.011, 1.9, 5)
    );
    streakGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 95; i++) {
      const t = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.1 + Math.random() * 1.9;
      const mesh = new THREE.Mesh(streakGeo, streakMat);
      this.scene.add(mesh);
      this._speedStreaks.push({
        mesh,
        t,
        angle,
        radius,
        speed: 0.08 + Math.random() * 0.06,
      });
    }
  }

  enter() {
    this.isPaused = false;
    this._elapsed = 0;
    this._completeFired = false;

    const startPt = this.curve.getPointAt(0);
    const lookPt = this.curve.getPointAt(0.04);
    this.camera.position.copy(startPt);
    this.camera.lookAt(lookPt);

    this.audio?.playNoel();
    this.ui?.setHud({
      badge: "✦ DÒNG KÝ ỨC",
      headerLabel: GIFT_CONFIG.coupleHeader,
      showStars: false,
      starCount: 0,
      showSkip: true,
      showPause: true,
      showLetterBtn: true,
      showHeroTitle: false,
      showGauge: false,
      subtitle: "11 khoảnh khắc dịu dàng đôi mình bên nhau...",
    });
  }

  exit() {}

  onPointerDown() {}

  setPaused(paused) {
    this.isPaused = Boolean(paused);
  }

  update(dt, elapsed, pointer = { x: 0, y: 0 }) {
    if (this.isPaused) return;
    const clampedDt = Math.min(dt, 0.05);
    this._elapsed += clampedDt;
    this._nebulaUniform.uTime.value = elapsed;

    const progress = Math.min(0.97, this._elapsed / this._duration);
    const camPt = this.curve.getPointAt(progress);
    const lookT = Math.min(0.995, progress + 0.035);
    const lookPt = this.curve.getPointAt(lookT);

    const parallaxOffset = new THREE.Vector3(
      (pointer?.x || 0) * 0.35,
      (pointer?.y || 0) * 0.25,
      0
    );

    this.camera.position.copy(camPt).add(parallaxOffset);
    this.camera.lookAt(lookPt);
    this.frontLight.position.copy(camPt).lerp(lookPt, 0.3);

    for (const a of this._astrolabes) {
      a.outerRing.rotation.z += clampedDt * a.speed;
      a.innerRing.rotation.z -= clampedDt * a.speed * 1.4;
    }

    for (const p of this._portals) {
      p.portal.position.y = p.baseY + Math.sin(elapsed * 1.8 + p.idx) * 0.12;
    }

    for (const s of this._speedStreaks) {
      s.t -= s.speed * clampedDt;
      if (s.t < 0) s.t += 1;
      const pt = this.curve.getPointAt(s.t);
      const tan = this.curve.getTangentAt(s.t);
      const right = new THREE.Vector3()
        .crossVectors(tan, new THREE.Vector3(0, 1, 0))
        .normalize();
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();

      s.mesh.position
        .copy(pt)
        .addScaledVector(right, Math.cos(s.angle) * s.radius)
        .addScaledVector(up, Math.sin(s.angle) * s.radius);
      s.mesh.lookAt(s.mesh.position.clone().add(tan));
    }

    if (this._elapsed >= this._duration && !this._completeFired) {
      this._completeFired = true;
      this.ui?.onSceneComplete?.(4);
    }
  }

  dispose() {
    for (const d of this._disposables) {
      if (typeof d.dispose === "function") d.dispose();
    }
    for (const t of this._textures) {
      t.dispose();
    }
    this._disposables = [];
    this._textures = [];
  }
}
