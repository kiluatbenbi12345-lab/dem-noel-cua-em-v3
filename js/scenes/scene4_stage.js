import * as THREE from "../../vendor/three.module.min.js";
import { GIFT_CONFIG } from "../config.js";
import {
  createClockworkArchTexture,
  createCrestTexture,
  createExtrudedStarGeometry,
  createGlowTexture,
  createMoonTexture,
  createRealisticStainedGlassTexture,
  createSacredRuneTexture,
  createSkyGradientMaterial,
  createSpotlightMaterial,
  createStudioEnvironment,
  createVelvetCurtainTexture,
  createWoodFloorTexture,
  loadImageTexture,
} from "../textures.js";

const SUB_ORDER = ["03", "04", "05", "06", "07", "08", "09"];
const SUB_DURATIONS = {
  "03": 5.4,
  "04": 5.4,
  "05": 4.6,
  "06": 6.0,
  "07": 7.6,
  "08": 8.4,
  "09": 1.3,
};

function createHeartOutlineCurve(scale = 1.0) {
  const pts = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    pts.push(new THREE.Vector3((x / 16) * scale, (y / 16) * scale, 0));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

function createHeartShapeGeo(scale = 0.2) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.25 * scale);
  shape.bezierCurveTo(0, 0.25 * scale, -0.05 * scale, 0, -0.25 * scale, 0);
  shape.bezierCurveTo(
    -0.55 * scale,
    0,
    -0.55 * scale,
    0.35 * scale,
    -0.55 * scale,
    0.35 * scale
  );
  shape.bezierCurveTo(
    -0.55 * scale,
    0.55 * scale,
    -0.35 * scale,
    0.77 * scale,
    0,
    0.95 * scale
  );
  shape.bezierCurveTo(
    0.35 * scale,
    0.77 * scale,
    0.55 * scale,
    0.55 * scale,
    0.55 * scale,
    0.35 * scale
  );
  shape.bezierCurveTo(
    0.55 * scale,
    0.35 * scale,
    0.55 * scale,
    0,
    0.25 * scale,
    0
  );
  shape.bezierCurveTo(0.1 * scale, 0, 0, 0.25 * scale, 0, 0.25 * scale);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08 * scale,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03 * scale,
    bevelThickness: 0.03 * scale,
  });
  geo.center();
  geo.rotateX(Math.PI);
  return geo;
}

function createMusicNoteTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = "#f3c978";
  ctx.font = "bold 86px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(255, 175, 210, 0.75)";
  ctx.shadowBlur = 12;
  ctx.fillText("♫", 64, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Scene4Stage {
  constructor(renderer, camera, audio, uiCallbacks) {
    this.renderer = renderer;
    this.camera = camera;
    this.audio = audio;
    this.ui = uiCallbacks;

    this.scene = new THREE.Scene();
    this.isPaused = false;

    this._currentSub = "03";
    this._subElapsed = 0;
    this._completeFired = false;
    this._act07LineSwitched = false;

    this._disposables = [];
    this._textures = [];
    this._haloRings = [];
    this._spotBeams = [];
    this._risingHearts = [];
    this._candles = [];
    this._musicNotes = [];
    this._fireworkParticles = [];
    this._stormSwirls = [];
  }

  async init() {
    this.scene.background = new THREE.Color("#080c20");
    this.scene.fog = new THREE.FogExp2("#0f1430", 0.02);
    this.scene.environment = createStudioEnvironment(this.renderer);

    this._glowTex = this._trackTex(createGlowTexture(128));
    this._moonTex = this._trackTex(createMoonTexture(512));
    this._woodTex = this._trackTex(createWoodFloorTexture(512));
    this._velvetTex = this._trackTex(createVelvetCurtainTexture(512));
    this._magicTex = this._trackTex(createSacredRuneTexture(512));
    this._stainedTex = this._trackTex(createRealisticStainedGlassTexture(512));
    this._crestTex = this._trackTex(
      createCrestTexture(GIFT_CONFIG.monogram.crest, 1024, 256)
    );
    this._clockArchTex = this._trackTex(createClockworkArchTexture(1024, 512));
    this._noteTex = this._trackTex(createMusicNoteTexture());

    this._bgFaceTex = this._trackTex(
      loadImageTexture(GIFT_CONFIG.assets.bgFace, { circularFeather: true })
    );
    this._khoaFaceTex = this._trackTex(
      loadImageTexture(GIFT_CONFIG.assets.khoaFace, { circularFeather: true })
    );

    this._buildLights();
    this._buildStageShell();
    this._buildCharacters();
    this._buildAct03StormProps();
    this._buildAct04MagicCircle();
    this._buildAct06Hearts();
    this._buildAct07AisleProps();
    this._buildAct08SerenadeProps();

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
    this.ambientLight = new THREE.AmbientLight("#ffe8d8", 0.74);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight("#cfe0ff", "#2e1a24", 0.82);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight("#fff2de", 1.15);
    this.keyLight.position.set(2.2, 5.2, 6.4);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight("#ffaac9", 0.82);
    this.rimLight.position.set(-3.5, 4.2, -3.0);
    this.scene.add(this.rimLight);

    this.stageSpot = new THREE.SpotLight(
      "#ffeec8",
      2.6,
      20,
      Math.PI * 0.28,
      0.45
    );
    this.stageSpot.position.set(0, 7.6, 4.6);
    this.scene.add(this.stageSpot);
    this.scene.add(this.stageSpot.target);

    this.moodLight = new THREE.PointLight("#3de6d8", 0.7, 16);
    this.moodLight.position.set(0, 3.6, -2.2);
    this.scene.add(this.moodLight);
  }

  _buildStageShell() {
    const skyMat = this._track(
      createSkyGradientMaterial("#070c22", "#1c1c46", "#4f2d48")
    );
    this.scene.add(
      new THREE.Mesh(this._track(new THREE.SphereGeometry(60, 32, 24)), skyMat)
    );

    const floor = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(5.6, 5.8, 0.45, 48)),
      this._track(
        new THREE.MeshStandardMaterial({
          map: this._woodTex,
          roughness: 0.34,
          metalness: 0.16,
        })
      )
    );
    floor.position.y = -0.225;
    this.scene.add(floor);

    const brassApron = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(5.62, 0.055, 10, 64)),
      this._track(
        new THREE.MeshPhysicalMaterial({
          color: "#f3c978",
          metalness: 0.88,
          roughness: 0.2,
          clearcoat: 0.5,
        })
      )
    );
    brassApron.rotation.x = Math.PI / 2;
    this.scene.add(brassApron);

    const bulbGeo = this._track(new THREE.SphereGeometry(0.06, 10, 10));
    const bulbMat = this._track(
      new THREE.MeshBasicMaterial({ color: "#ffe396" })
    );
    for (let i = 0; i < 19; i++) {
      const a = Math.PI * 0.22 + (i / 18) * Math.PI * 0.56;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(Math.cos(a) * 5.3, 0.05, Math.sin(a) * 5.3);
      this.scene.add(bulb);
    }

    const velvetMat = this._track(
      new THREE.MeshPhysicalMaterial({
        map: this._velvetTex,
        color: "#b01d35",
        roughness: 0.78,
        sheen: 0.75,
        sheenColor: new THREE.Color("#ff7b93"),
      })
    );
    const goldMat = this._track(
      new THREE.MeshStandardMaterial({
        color: "#f3c978",
        metalness: 0.85,
        roughness: 0.22,
      })
    );

    for (const side of [-1, 1]) {
      for (let p = 0; p < 3; p++) {
        const pleat = new THREE.Mesh(
          this._track(new THREE.CylinderGeometry(0.32, 0.4, 7.2, 14)),
          velvetMat
        );
        pleat.position.set(side * (2.68 + p * 0.42), 3.4, -1.8 + p * 0.25);
        this.scene.add(pleat);
      }
    }

    const valance = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(7.4, 0.85, 0.55)),
      velvetMat
    );
    valance.position.set(0, 6.45, -1.4);
    this.scene.add(valance);

    const valanceTrim = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(7.4, 0.07, 0.58)),
      goldMat
    );
    valanceTrim.position.set(0, 6.02, -1.4);
    this.scene.add(valanceTrim);

    const mountainMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#151d42", roughness: 0.92 })
    );
    for (const [mx, my, mz, mr, mh] of [
      [-3.1, 1.5, -5.8, 2.8, 3.2],
      [-0.5, 1.7, -6.2, 3.2, 3.6],
      [2.7, 1.4, -5.6, 2.9, 3.0],
    ]) {
      const m = new THREE.Mesh(
        this._track(new THREE.ConeGeometry(mr, mh, 6)),
        mountainMat
      );
      m.position.set(mx, my, mz);
      this.scene.add(m);
    }

    for (let i = 0; i < 16; i++) {
      const bokeh = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: i % 2 === 0 ? "#ffd994" : "#89e8e0",
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      bokeh.scale.setScalar(0.35 + (i % 3) * 0.15);
      bokeh.position.set(
        (Math.random() - 0.5) * 6.5,
        0.5 + Math.random() * 1.4,
        -5.0
      );
      this.scene.add(bokeh);
    }

    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(2.2 + i * 0.55, 0.022, 10, 64)),
        this._track(
          new THREE.MeshBasicMaterial({
            color: i === 0 ? "#f3c978" : "#5cefe3",
            transparent: true,
            opacity: 0.42,
          })
        )
      );
      ring.position.set(0, 2.75, -3.7);
      this.scene.add(ring);
      this._haloRings.push(ring);
    }

    for (const side of [-1, 1]) {
      const beamMat = this._track(createSpotlightMaterial("#ffe7ba", 0.17));
      const beam = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.16, 1.75, 8.2, 24, 1, true)),
        beamMat
      );
      beam.position.set(side * 1.45, 3.1, -0.35);
      beam.rotation.z = side * 0.24;
      this.scene.add(beam);
      this._spotBeams.push({ mesh: beam, side });
    }
  }

  _buildStylizedHead(faceTex) {
    const headGroup = new THREE.Group();
    // Compact warm skin-rim core strictly behind the face cutout so ZERO black sphere protrudes
    const innerCore = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.2, 18, 18)),
      this._track(
        new THREE.MeshPhysicalMaterial({
          color: "#f7d4be",
          roughness: 0.45,
          clearcoat: 0.18,
        })
      )
    );
    innerCore.position.z = -0.06;
    headGroup.add(innerCore);

    const facePlane = new THREE.Mesh(
      this._track(new THREE.CircleGeometry(0.41, 40)),
      this._track(
        new THREE.MeshBasicMaterial({
          map: faceTex,
          transparent: true,
          alphaTest: 0.04,
        })
      )
    );
    facePlane.position.set(0, 0.01, 0.29);
    headGroup.add(facePlane);

    return headGroup;
  }

  _buildChibiBG() {
    const g = new THREE.Group();
    const hairMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#2b1f2d",
        roughness: 0.38,
        clearcoat: 0.36,
      })
    );
    const dressMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f288ab",
        roughness: 0.45,
        sheen: 0.55,
        sheenColor: new THREE.Color("#ffd4e4"),
        clearcoat: 0.2,
      })
    );
    const sherpaMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#faf6f0", roughness: 0.85 })
    );
    const satinRoseMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f8a7c3",
        roughness: 0.28,
        clearcoat: 0.48,
      })
    );
    const goldMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        metalness: 0.9,
        roughness: 0.16,
        clearcoat: 0.5,
      })
    );
    const bootMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#fdf7f2",
        roughness: 0.42,
        clearcoat: 0.25,
      })
    );

    const makeLeg = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 0.4, 0);
      const m = new THREE.Mesh(
        this._track(new THREE.CapsuleGeometry(0.072, 0.22, 8, 12)),
        bootMat
      );
      m.position.y = -0.18;
      p.add(m);
      return p;
    };
    const leftLeg = makeLeg(-0.12);
    const rightLeg = makeLeg(0.12);
    g.add(leftLeg, rightLeg);

    // Continuous LatheGeometry bell winter coat
    const coatPts = [
      new THREE.Vector2(0.01, 0.3),
      new THREE.Vector2(0.36, 0.32),
      new THREE.Vector2(0.32, 0.48),
      new THREE.Vector2(0.22, 0.68),
      new THREE.Vector2(0.18, 0.9),
      new THREE.Vector2(0.01, 0.92),
    ];
    g.add(
      new THREE.Mesh(
        this._track(new THREE.LatheGeometry(coatPts, 24)),
        dressMat
      )
    );

    const hemTrim = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.355, 0.042, 10, 24)),
      sherpaMat
    );
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.31;
    g.add(hemTrim);

    const collarTrim = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.185, 0.046, 10, 18)),
      sherpaMat
    );
    collarTrim.rotation.x = Math.PI / 2;
    collarTrim.position.y = 0.91;
    g.add(collarTrim);

    const waistBelt = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.215, 0.022, 8, 20)),
      satinRoseMat
    );
    waistBelt.rotation.x = Math.PI / 2;
    waistBelt.position.y = 0.69;
    g.add(waistBelt);

    for (const side of [-1, 1]) {
      const bow = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.045, 0.016, 6, 12)),
        satinRoseMat
      );
      bow.position.set(side * 0.045, 0.69, 0.225);
      bow.rotation.z = side * 0.35;
      g.add(bow);
    }

    const makeArm = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 0.84, 0);
      const sleeve = new THREE.Mesh(
        this._track(new THREE.CapsuleGeometry(0.066, 0.22, 8, 12)),
        dressMat
      );
      sleeve.position.y = -0.14;
      p.add(sleeve);
      const cuff = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.068, 0.024, 8, 14)),
        sherpaMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.24;
      p.add(cuff);
      return p;
    };
    const leftArm = makeArm(-0.24);
    const rightArm = makeArm(0.24);
    g.add(leftArm, rightArm);

    // V3 FIXED BG Head: ZERO bulky trapezoid hair block!
    // Slender curved locks behind shoulders + slim fitted crown + contour-hugging headband + gold star clip
    const head = this._buildStylizedHead(this._bgFaceTex);
    head.position.set(0, 1.22, 0);

    const slimBackCap = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.245, 18, 18)),
      hairMat
    );
    slimBackCap.scale.set(0.98, 1.0, 0.82);
    slimBackCap.position.set(0, 0.02, -0.11);
    head.add(slimBackCap);

    // Slender curved locks tucked neatly behind shoulders
    for (const side of [-1, 1]) {
      const lockCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, 0.02, -0.12),
        new THREE.Vector3(side * 0.19, -0.16, -0.16),
        new THREE.Vector3(side * 0.15, -0.32, -0.15),
      ]);
      head.add(
        new THREE.Mesh(
          this._track(new THREE.TubeGeometry(lockCurve, 12, 0.048, 8, false)),
          hairMat
        )
      );
    }

    // Contour-hugging blush-pink satin headband + cute tiny bow + 3D gold star clip
    const headband = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.268, 0.024, 10, 28, Math.PI * 0.88)),
      satinRoseMat
    );
    headband.position.set(0, 0.04, 0.04);
    headband.rotation.z = Math.PI * 0.06;
    head.add(headband);

    for (const s of [-1, 1]) {
      const bowEar = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.036, 0.012, 6, 12)),
        satinRoseMat
      );
      bowEar.position.set(-0.19 + s * 0.028, 0.22, 0.08);
      bowEar.rotation.z = 0.55;
      head.add(bowEar);
    }

    const starClip = new THREE.Mesh(
      this._track(createExtrudedStarGeometry(0.056, 0.024, 0.018)),
      goldMat
    );
    starClip.position.set(0.2, 0.17, 0.23);
    starClip.rotation.z = -0.25;
    head.add(starClip);

    g.add(head);
    return { group: g, head, leftArm, rightArm, leftLeg, rightLeg };
  }

  _buildChibiKhoa() {
    const g = new THREE.Group();
    const hairMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#222130",
        roughness: 0.42,
        clearcoat: 0.28,
      })
    );
    const hoodieMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f4f2ee",
        roughness: 0.55,
        sheen: 0.3,
        clearcoat: 0.12,
      })
    );
    const pocketMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#e5e3de", roughness: 0.65 })
    );
    const agletMat = this._track(
      new THREE.MeshStandardMaterial({
        color: "#d4dce6",
        metalness: 0.9,
        roughness: 0.18,
      })
    );
    const pantsMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#2f3644", roughness: 0.72 })
    );
    const sneakerMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#15161c",
        roughness: 0.4,
        clearcoat: 0.35,
      })
    );
    const soleMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 })
    );

    const makeLeg = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 0.45, 0);
      const pant = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.11, 0.125, 0.34, 14)),
        pantsMat
      );
      pant.position.y = -0.17;
      p.add(pant);

      const shoe = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.155, 0.1, 0.23)),
        sneakerMat
      );
      shoe.position.set(0, -0.37, 0.03);
      p.add(shoe);

      const sole = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.16, 0.032, 0.24)),
        soleMat
      );
      sole.position.set(0, -0.43, 0.03);
      p.add(sole);
      return p;
    };

    const leftLeg = makeLeg(-0.13);
    const rightLeg = makeLeg(0.13);
    g.add(leftLeg, rightLeg);

    const torso = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.28, 0.32, 0.56, 18)),
      hoodieMat
    );
    torso.position.y = 0.72;
    g.add(torso);

    const pocket = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.28, 0.15, 0.05)),
      pocketMat
    );
    pocket.position.set(0, 0.56, 0.295);
    g.add(pocket);

    const hoodFold = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.23, 0.072, 10, 20)),
      hoodieMat
    );
    hoodFold.rotation.x = Math.PI / 2.2;
    hoodFold.position.set(0, 0.98, -0.04);
    g.add(hoodFold);

    for (const side of [-0.065, 0.065]) {
      const string = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6)),
        pocketMat
      );
      string.position.set(side, 0.85, 0.295);
      g.add(string);

      const aglet = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.012, 0.012, 0.032, 6)),
        agletMat
      );
      aglet.position.set(side, 0.74, 0.295);
      g.add(aglet);
    }

    const makeArm = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 0.92, 0);
      const sleeve = new THREE.Mesh(
        this._track(new THREE.CapsuleGeometry(0.084, 0.25, 8, 12)),
        hoodieMat
      );
      sleeve.position.y = -0.16;
      p.add(sleeve);
      return p;
    };
    const leftArm = makeArm(-0.31);
    const rightArm = makeArm(0.31);
    g.add(leftArm, rightArm);

    // V3 FIXED Khoa Head: low-profile compact back shell strictly behind real cutout hairline
    const head = this._buildStylizedHead(this._khoaFaceTex);
    head.position.set(0, 1.32, 0);

    const compactBackHair = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.245, 18, 18)),
      hairMat
    );
    compactBackHair.scale.set(0.96, 0.98, 0.84);
    compactBackHair.position.set(0, 0.02, -0.11);
    head.add(compactBackHair);

    g.add(head);
    return { group: g, head, leftArm, rightArm, leftLeg, rightLeg };
  }

  _buildCharacters() {
    this.bg = this._buildChibiBG();
    this.khoa = this._buildChibiKhoa();
    this.scene.add(this.bg.group);
    this.scene.add(this.khoa.group);
  }

  _buildAct03StormProps() {
    this.act03Group = new THREE.Group();
    this.act03Group.visible = false;

    const spirit = new THREE.Group();
    spirit.position.set(0, 0.1, -1.65);

    const armorMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#2b3563",
        metalness: 0.82,
        roughness: 0.24,
        clearcoat: 0.4,
      })
    );
    const capeMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#7a1226",
        roughness: 0.75,
        sheen: 0.6,
        side: THREE.DoubleSide,
      })
    );
    const crystalMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#5ef2e6",
        emissive: "#3de6d8",
        emissiveIntensity: 1.2,
        roughness: 0.12,
        clearcoat: 1.0,
      })
    );
    const goldMat = this._track(
      new THREE.MeshStandardMaterial({
        color: "#f3c978",
        metalness: 0.88,
        roughness: 0.2,
      })
    );

    const body = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.32, 0.44, 1.1, 14)),
      armorMat
    );
    body.position.y = 0.75;
    spirit.add(body);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.2, 12, 12)),
        goldMat
      );
      pauldron.scale.set(1.2, 0.75, 1.0);
      pauldron.position.set(side * 0.4, 1.2, 0);
      spirit.add(pauldron);
    }

    const cape = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.66, 1.28, 14, 1, true)),
      capeMat
    );
    cape.position.set(0, 0.7, -0.14);
    spirit.add(cape);

    const helm = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.29, 16, 16)),
      armorMat
    );
    helm.position.y = 1.52;
    spirit.add(helm);

    const visor = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.32, 0.075, 0.1)),
      crystalMat
    );
    visor.position.set(0, 1.52, 0.26);
    spirit.add(visor);

    const staff = new THREE.Group();
    staff.position.set(0.56, 0.95, 0.2);
    staff.add(
      new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.032, 0.032, 1.8, 8)),
        goldMat
      )
    );
    const hgTop = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.14, 0.22, 12)),
      crystalMat
    );
    hgTop.rotation.x = Math.PI;
    hgTop.position.y = 1.02;
    staff.add(hgTop);

    const hgBot = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.14, 0.22, 12)),
      crystalMat
    );
    hgBot.position.y = 0.8;
    staff.add(hgBot);

    spirit.add(staff);
    this.stormSpirit = spirit;
    this.act03Group.add(spirit);

    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(1.15 + i * 0.45, 0.02, 8, 48)),
        this._track(
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? "#f3c978" : "#5e85ff",
            transparent: true,
            opacity: 0.42,
          })
        )
      );
      ring.rotation.x = Math.PI / 2.3;
      ring.position.y = 0.5 + i * 0.55;
      this.act03Group.add(ring);
      this._stormSwirls.push(ring);
    }

    this.scene.add(this.act03Group);
  }

  _buildAct04MagicCircle() {
    this.magicCircle = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(2.6, 2.6)),
      this._track(
        new THREE.MeshBasicMaterial({
          map: this._magicTex,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      )
    );
    this.magicCircle.rotation.x = -Math.PI / 2;
    this.magicCircle.position.set(-0.55, 0.04, 0.35);
    this.magicCircle.visible = false;
    this.scene.add(this.magicCircle);
  }

  _buildAct06Hearts() {
    this.act06Group = new THREE.Group();
    this.act06Group.visible = false;

    const heartCurve = createHeartOutlineCurve(1.05);
    const heartTubeGeo = this._track(
      new THREE.TubeGeometry(heartCurve, 80, 0.042, 12, true)
    );
    this.neonHeart = new THREE.Mesh(
      heartTubeGeo,
      this._track(
        new THREE.MeshPhysicalMaterial({
          color: "#ff88b0",
          emissive: "#ff3d82",
          emissiveIntensity: 1.6,
          metalness: 0.5,
          roughness: 0.15,
          clearcoat: 0.8,
        })
      )
    );
    this.neonHeart.position.set(0, 1.9, -0.95);
    this.act06Group.add(this.neonHeart);

    const heartGlow = new THREE.Sprite(
      this._track(
        new THREE.SpriteMaterial({
          map: this._glowTex,
          color: "#ff6b9e",
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    heartGlow.scale.set(3.4, 3.4, 1);
    heartGlow.position.set(0, 1.9, -1.1);
    this.act06Group.add(heartGlow);

    const miniHeartGeo = this._track(createHeartShapeGeo(0.2));
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(
        miniHeartGeo,
        this._track(
          new THREE.MeshBasicMaterial({
            color: i % 3 === 0 ? "#f3c978" : "#ff85b3",
            transparent: true,
            opacity: 0.52,
          })
        )
      );
      m.position.set(
        (Math.random() - 0.5) * 3.4,
        Math.random() * 3.2,
        (Math.random() - 0.5) * 1.8
      );
      this.act06Group.add(m);
      this._risingHearts.push({
        mesh: m,
        speed: 0.58 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.scene.add(this.act06Group);
  }

  _buildAct07AisleProps() {
    this.act07Group = new THREE.Group();
    this.act07Group.visible = false;

    const goldMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        metalness: 0.88,
        roughness: 0.2,
        clearcoat: 0.4,
      })
    );

    const carpet = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(1.52, 6.8)),
      this._track(
        new THREE.MeshPhysicalMaterial({
          color: "#8e1125",
          roughness: 0.82,
          sheen: 0.6,
        })
      )
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.02, 0.35);
    this.act07Group.add(carpet);

    for (const side of [-0.77, 0.77]) {
      const trim = new THREE.Mesh(
        this._track(new THREE.PlaneGeometry(0.05, 6.8)),
        goldMat
      );
      trim.rotation.x = -Math.PI / 2;
      trim.position.set(side, 0.024, 0.35);
      this.act07Group.add(trim);
    }

    const glassMat = this._track(
      new THREE.MeshBasicMaterial({ map: this._stainedTex })
    );
    for (const side of [-1, 1]) {
      const win = new THREE.Mesh(
        this._track(new THREE.PlaneGeometry(1.55, 3.4)),
        glassMat
      );
      win.position.set(side * 1.98, 2.35, -2.55);
      win.rotation.y = -side * 0.25;
      this.act07Group.add(win);
    }

    const ivoryMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#fdf4e1",
        roughness: 0.45,
        clearcoat: 0.25,
      })
    );
    for (const side of [-1.26, 1.26]) {
      const pillar = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.1, 0.12, 3.1, 14)),
        ivoryMat
      );
      pillar.position.set(side, 1.55, -0.5);
      this.act07Group.add(pillar);
    }
    const archTop = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(1.26, 0.085, 12, 32, Math.PI)),
      goldMat
    );
    archTop.position.set(0, 3.05, -0.5);
    this.act07Group.add(archTop);

    const crestBanner = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(2.15, 0.54)),
      this._track(
        new THREE.MeshBasicMaterial({
          map: this._crestTex,
          transparent: true,
        })
      )
    );
    crestBanner.position.set(0, 3.55, -0.35);
    this.act07Group.add(crestBanner);

    const waxMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#fdf4e1", roughness: 0.65 })
    );
    const roseRedMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#c91c38",
        roughness: 0.45,
        sheen: 0.4,
      })
    );
    const roseIvoryMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#fbe6e9", roughness: 0.5 })
    );
    const leafMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#1c5e3a", roughness: 0.72 })
    );

    for (let i = 0; i < 6; i++) {
      const z = -1.35 + i * 0.85;
      for (const side of [-0.94, 0.94]) {
        for (let c = 0; c < 2; c++) {
          const h = c === 0 ? 0.36 : 0.24;
          const cx = side + (c === 0 ? 0 : side > 0 ? 0.14 : -0.14);
          const cz = z + (c === 0 ? 0 : 0.16);
          const candle = new THREE.Mesh(
            this._track(new THREE.CylinderGeometry(0.052, 0.058, h, 10)),
            waxMat
          );
          candle.position.set(cx, h / 2, cz);
          this.act07Group.add(candle);

          const flame = new THREE.Sprite(
            this._track(
              new THREE.SpriteMaterial({
                map: this._glowTex,
                color: "#ffbe55",
                transparent: true,
                opacity: 0.92,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            )
          );
          flame.scale.set(0.28, 0.38, 1);
          flame.position.set(cx, h + 0.08, cz);
          this.act07Group.add(flame);
          this._candles.push({ flame, phase: i + side + c });
        }

        const rose = new THREE.Mesh(
          this._track(new THREE.SphereGeometry(0.095, 10, 10)),
          i % 2 === 0 ? roseRedMat : roseIvoryMat
        );
        rose.position.set(side * 1.24, 0.11, z + 0.12);
        this.act07Group.add(rose);

        const leaf = new THREE.Mesh(
          this._track(new THREE.SphereGeometry(0.115, 8, 8)),
          leafMat
        );
        leaf.scale.set(1.2, 0.32, 1.2);
        leaf.position.set(side * 1.24, 0.04, z + 0.12);
        this.act07Group.add(leaf);
      }
    }

    this.scene.add(this.act07Group);
  }

  _buildAct08SerenadeProps() {
    this.act08Group = new THREE.Group();
    this.act08Group.visible = false;

    const moon = new THREE.Mesh(
      this._track(new THREE.CircleGeometry(1.28, 48)),
      this._track(new THREE.MeshBasicMaterial({ map: this._moonTex, fog: false }))
    );
    moon.position.set(0, 4.18, -4.85);
    this.act08Group.add(moon);

    const moonHalo = new THREE.Sprite(
      this._track(
        new THREE.SpriteMaterial({
          map: this._glowTex,
          color: "#ffe4a8",
          transparent: true,
          opacity: 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        })
      )
    );
    moonHalo.scale.set(4.1, 4.1, 1);
    moonHalo.position.set(0, 4.18, -5.45);
    this.act08Group.add(moonHalo);

    const bldgMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#0b142c", roughness: 0.85 })
    );
    const winWarmMat = this._track(
      new THREE.MeshBasicMaterial({ color: "#ffd57a", fog: false })
    );
    const winCoolMat = this._track(
      new THREE.MeshBasicMaterial({ color: "#7cc8ff", fog: false })
    );
    const winGeo = this._track(new THREE.PlaneGeometry(0.08, 0.1));
    for (const [bx, bw, bh] of [
      [-2.4, 0.65, 1.75],
      [-1.7, 0.62, 2.25],
      [-1.05, 0.58, 1.85],
      [-0.42, 0.66, 2.45],
      [0.26, 0.6, 2.05],
      [0.92, 0.68, 2.38],
      [1.6, 0.6, 1.92],
      [2.28, 0.65, 1.65],
    ]) {
      const tower = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(bw, bh, 0.35)),
        bldgMat
      );
      tower.position.set(bx, bh / 2, -3.9);
      this.act08Group.add(tower);

      for (let wy = 0.35; wy < bh - 0.18; wy += 0.24) {
        for (const wx of [-bw * 0.24, 0, bw * 0.24]) {
          if ((Math.round(bx * 10) + Math.round(wy * 10)) % 4 !== 0) {
            const w = new THREE.Mesh(
              winGeo,
              (Math.round(wy * 10) + Math.round(wx * 10)) % 3 === 0
                ? winWarmMat
                : winCoolMat
            );
            w.position.set(bx + wx, wy, -3.72);
            this.act08Group.add(w);
          }
        }
      }
    }

    const clockArchPlane = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(4.4, 2.2)),
      this._track(
        new THREE.MeshBasicMaterial({
          map: this._clockArchTex,
          transparent: true,
          depthWrite: false,
          fog: false,
        })
      )
    );
    clockArchPlane.position.set(0, 1.72, -2.75);
    this.act08Group.add(clockArchPlane);

    const crooner = new THREE.Group();
    crooner.position.set(0, 0, -1.25);

    const tuxRed = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#9e152b",
        roughness: 0.42,
        sheen: 0.65,
        clearcoat: 0.22,
      })
    );
    const lapelBlack = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#15151c",
        roughness: 0.25,
        clearcoat: 0.6,
      })
    );
    const whiteMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#faf7f2", roughness: 0.55 })
    );
    const skinMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#e6b08a",
        roughness: 0.48,
        clearcoat: 0.2,
      })
    );
    const hairMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#181620",
        roughness: 0.28,
        clearcoat: 0.45,
      })
    );
    const goldMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        metalness: 0.92,
        roughness: 0.16,
        clearcoat: 0.6,
      })
    );

    const cBody = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.24, 0.28, 0.68, 16)),
      tuxRed
    );
    cBody.position.y = 0.72;
    crooner.add(cBody);

    const shirt = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.14, 0.36, 0.08)),
      whiteMat
    );
    shirt.position.set(0, 0.82, 0.22);
    crooner.add(shirt);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.06, 0.32, 0.04)),
        lapelBlack
      );
      lapel.position.set(side * 0.085, 0.84, 0.245);
      lapel.rotation.z = side * -0.18;
      crooner.add(lapel);
    }

    const bowTie = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.16, 0.06, 0.08)),
      lapelBlack
    );
    bowTie.position.set(0, 0.98, 0.24);
    crooner.add(bowTie);

    for (const side of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(
        this._track(new THREE.CylinderGeometry(0.085, 0.075, 0.42, 10)),
        tuxRed
      );
      leg.position.set(side, 0.21, 0);
      crooner.add(leg);
    }

    const cHead = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.24, 18, 18)),
      skinMat
    );
    cHead.position.y = 1.24;
    crooner.add(cHead);

    const pompadour = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.26, 16, 16)),
      hairMat
    );
    pompadour.scale.set(1.06, 0.95, 1.12);
    pompadour.position.set(0, 1.34, -0.02);
    crooner.add(pompadour);

    for (const side of [-0.075, 0.075]) {
      const rim = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.058, 0.01, 8, 18)),
        goldMat
      );
      rim.position.set(side, 1.25, 0.225);
      crooner.add(rim);

      const lens = new THREE.Mesh(
        this._track(new THREE.CircleGeometry(0.054, 16)),
        lapelBlack
      );
      lens.position.set(side, 1.25, 0.228);
      crooner.add(lens);
    }
    const bridge = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.04, 0.012, 0.012)),
      goldMat
    );
    bridge.position.set(0, 1.25, 0.228);
    crooner.add(bridge);

    const micStand = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.018, 0.024, 1.15, 8)),
      goldMat
    );
    micStand.position.set(0.18, 0.58, 0.45);
    crooner.add(micStand);

    const micHead = new THREE.Mesh(
      this._track(new THREE.CapsuleGeometry(0.048, 0.06, 6, 12)),
      goldMat
    );
    micHead.position.set(0.18, 1.17, 0.45);
    crooner.add(micHead);

    this.crooner = crooner;
    this.act08Group.add(crooner);

    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._noteTex,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          })
        )
      );
      sp.scale.set(0.36, 0.36, 1);
      sp.position.set(
        (Math.random() - 0.5) * 3.2,
        0.8 + Math.random() * 2.5,
        -1.0
      );
      this.act08Group.add(sp);
      this._musicNotes.push({
        sprite: sp,
        baseX: sp.position.x,
        speed: 0.45 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: i % 2 === 0 ? "#f3c978" : "#ff96bf",
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      sp.scale.set(0.38, 0.38, 1);
      this.act08Group.add(sp);
      this._fireworkParticles.push({
        sprite: sp,
        angle: (i / 24) * Math.PI * 2,
        phase: (i % 4) * 0.9,
      });
    }

    this.scene.add(this.act08Group);
  }

  _resetCharacterPose(chibi) {
    chibi.group.position.set(0, 0, 0);
    chibi.group.rotation.set(0, 0, 0);
    chibi.group.scale.setScalar(1);
    chibi.head.rotation.set(0, 0, 0);
    chibi.leftArm.rotation.set(0, 0, 0);
    chibi.rightArm.rotation.set(0, 0, 0);
    chibi.leftLeg.rotation.set(0, 0, 0);
    chibi.rightLeg.rotation.set(0, 0, 0);
  }

  jumpToSubScene(code) {
    const normalized = SUB_ORDER.includes(String(code)) ? String(code) : "03";
    this._currentSub = normalized;
    this._subElapsed = 0;
    this._act07LineSwitched = false;

    this.act03Group.visible = normalized === "03";
    this.magicCircle.visible = normalized === "04";
    this.act06Group.visible = normalized === "06";
    this.act07Group.visible = normalized === "07";
    this.act08Group.visible = normalized === "08" || normalized === "09";

    this._resetCharacterPose(this.bg);
    this._resetCharacterPose(this.khoa);

    if (normalized === "08") {
      this.audio?.playSerenade();
      this.moodLight.color.set("#ff98c4");
      this.moodLight.intensity = 1.45;
    } else if (normalized === "03" || normalized === "04") {
      this.audio?.playNoel();
      this.moodLight.color.set("#3de6d8");
      this.moodLight.intensity = 1.2;
    } else {
      this.audio?.playNoel();
      this.moodLight.color.set("#ffd996");
      this.moodLight.intensity = 1.15;
    }

    const subCfg = GIFT_CONFIG.stageSubtitles[normalized] || {
      badge: `0${normalized}`,
      lines: [""],
    };
    this.ui?.setHud({
      badge: subCfg.badge,
      headerLabel: GIFT_CONFIG.coupleHeader,
      showStars: false,
      starCount: 0,
      showSkip: true,
      showPause: true,
      showLetterBtn: true,
      showHeroTitle: false,
      showGauge: false,
      subtitle: subCfg.lines[0] || "",
    });
  }

  getCurrentSubScene() {
    return this._currentSub;
  }

  enter() {
    this.isPaused = false;
    this._completeFired = false;

    this.camera.position.set(0, 2.25, 7.35);
    this.camera.lookAt(0, 1.48, 0);
    this.jumpToSubScene("03");
  }

  exit() {}

  onPointerDown() {}

  setPaused(paused) {
    this.isPaused = Boolean(paused);
  }

  update(dt, elapsed, pointer = { x: 0, y: 0 }) {
    if (this.isPaused) return;
    const clampedDt = Math.min(dt, 0.05);
    this._subElapsed += clampedDt;

    this.camera.position.lerp(
      new THREE.Vector3(
        (pointer?.x || 0) * 0.55,
        2.25 + (pointer?.y || 0) * 0.25,
        7.35
      ),
      0.08
    );
    this.camera.lookAt(0, 1.48, 0);

    this._haloRings.forEach((r, idx) => {
      r.rotation.z = elapsed * (idx === 0 ? 0.16 : -0.12);
    });
    for (const b of this._spotBeams) {
      b.mesh.rotation.z =
        b.side * (0.24 + Math.sin(elapsed * 0.7 + b.side) * 0.06);
    }

    const sub = this._currentSub;
    const dur = SUB_DURATIONS[sub] || 5.0;
    const p = Math.min(1, this._subElapsed / dur);

    if (sub === "03") {
      this.bg.group.position.set(-0.75, 0, 0.35);
      this.bg.group.rotation.y = -0.35;
      this.khoa.group.position.set(0.75, 0, 0.35);
      this.khoa.group.rotation.y = 0.35;
      this.stormSpirit.position.y = 0.12 + Math.sin(elapsed * 3) * 0.1;
      this._stormSwirls.forEach((ring, i) => {
        ring.rotation.z = elapsed * (2.0 + i * 0.45);
      });
      this.moodLight.intensity = 1.0 + Math.abs(Math.sin(elapsed * 6.5)) * 0.85;
    } else if (sub === "04") {
      this.magicCircle.rotation.z = elapsed * 1.1;
      const floatY =
        0.35 + Math.sin(Math.min(1, p * 1.3) * (Math.PI / 2)) * 2.0;
      this.bg.group.position.set(
        -0.55 + Math.sin(elapsed * 2.6) * 0.14,
        floatY + Math.sin(elapsed * 3.8) * 0.08,
        0.35
      );
      this.bg.leftArm.rotation.z = 0.65 + Math.sin(elapsed * 7) * 0.22;
      this.bg.rightArm.rotation.z = -0.65 - Math.sin(elapsed * 7) * 0.22;

      this.khoa.group.position.set(0.75, 0, 0.45);
      this.khoa.group.rotation.y = -0.35;
      this.khoa.leftArm.rotation.x = -0.9;
      this.khoa.rightArm.rotation.x = -0.9;
    } else if (sub === "05") {
      const startX = 1.65;
      const endX = 0.0;
      this.khoa.group.position.set(startX + (endX - startX) * p, 0, 0.55);
      this.khoa.group.rotation.y = -0.25;
      this.khoa.group.rotation.x = 0.18;
      const stride = Math.sin(elapsed * 16) * 0.78;
      this.khoa.leftLeg.rotation.x = stride;
      this.khoa.rightLeg.rotation.x = -stride;
      this.khoa.leftArm.rotation.x = -0.8 - stride * 0.55;
      this.khoa.rightArm.rotation.x = -0.8 + stride * 0.55;

      this.bg.group.position.set(
        -0.25 * (1 - p),
        2.35 * (1 - p) + 0.65 * p,
        0.55
      );
    } else if (sub === "06") {
      this._poseBridalCarry(0, 0.45, elapsed);
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.06;
      this.neonHeart.scale.setScalar(pulse);
      for (const h of this._risingHearts) {
        h.mesh.position.y += h.speed * clampedDt;
        h.mesh.position.x += Math.sin(elapsed * 2 + h.phase) * 0.22 * clampedDt;
        if (h.mesh.position.y > 3.6) h.mesh.position.y = 0.1;
      }
    } else if (sub === "07") {
      const walkZ = 1.3 - p * 1.45;
      this._poseBridalCarry(0, walkZ, elapsed);
      this.khoa.leftLeg.rotation.x = Math.sin(elapsed * 5.2) * 0.35;
      this.khoa.rightLeg.rotation.x = -Math.sin(elapsed * 5.2) * 0.35;

      for (const c of this._candles) {
        c.flame.scale.set(
          0.26 + Math.sin(elapsed * 9 + c.phase) * 0.04,
          0.36 + Math.cos(elapsed * 11 + c.phase) * 0.05,
          1
        );
      }

      if (!this._act07LineSwitched && p >= 0.52) {
        this._act07LineSwitched = true;
        this.ui?.setHud({
          badge: GIFT_CONFIG.stageSubtitles["07"].badge,
          subtitle: GIFT_CONFIG.stageSubtitles["07"].lines[1],
        });
      }
    } else if (sub === "08" || sub === "09") {
      this.bg.group.position.set(-0.52, 0, 0.72);
      this.khoa.group.position.set(0.52, 0, 0.72);
      this.bg.group.rotation.y = 0.18;
      this.khoa.group.rotation.y = -0.18;
      this.bg.group.rotation.z = Math.sin(elapsed * 2.1) * 0.04;
      this.khoa.group.rotation.z = Math.sin(elapsed * 2.1) * 0.04;

      this.crooner.rotation.z = Math.sin(elapsed * 2.4) * 0.06;
      this.crooner.position.y = Math.abs(Math.sin(elapsed * 4.8)) * 0.05;

      for (const n of this._musicNotes) {
        n.sprite.position.y += n.speed * clampedDt;
        n.sprite.position.x =
          n.baseX + Math.sin(elapsed * 2.2 + n.phase) * 0.25;
        if (n.sprite.position.y > 4.2) n.sprite.position.y = 0.7;
      }
      this._fireworkParticles.forEach((fp, idx) => {
        const cycle = (elapsed * 0.85 + fp.phase) % 1.4;
        const r = cycle * 1.35;
        const centerX = idx % 2 === 0 ? -1.45 : 1.45;
        fp.sprite.position.set(
          centerX + Math.cos(fp.angle) * r,
          3.4 + Math.sin(fp.angle) * r,
          -3.2
        );
        fp.sprite.material.opacity = Math.max(0, 1 - cycle / 1.4) * 0.78;
      });
    }

    if (this._subElapsed >= dur) {
      const letterModal =
        typeof document !== "undefined"
          ? document.getElementById("letter-modal")
          : null;
      const letterIsOpen =
        letterModal && !letterModal.classList.contains("hidden");
      if (letterIsOpen) {
        this._subElapsed = 0;
        return;
      }

      const idx = SUB_ORDER.indexOf(sub);
      if (idx >= 0 && idx < SUB_ORDER.length - 1) {
        this.jumpToSubScene(SUB_ORDER[idx + 1]);
      } else if (!this._completeFired) {
        this._completeFired = true;
        this.ui?.onSceneComplete?.(5);
      }
    }
  }

  _poseBridalCarry(x, z, elapsed) {
    const bob = Math.sin(elapsed * 3.5) * 0.04;
    this.khoa.group.position.set(x + 0.42, bob, z);
    this.khoa.group.rotation.y = 0.08;
    this.khoa.leftArm.rotation.x = -Math.PI * 0.44;
    this.khoa.rightArm.rotation.x = -Math.PI * 0.44;

    this.bg.group.position.set(x + 0.14, 0.88 + bob, z + 0.46);
    this.bg.group.rotation.set(0, 0.06, Math.PI * 0.25);
    this.bg.head.rotation.z = -Math.PI * 0.18;
    this.bg.leftArm.rotation.x = -0.45;
    this.bg.rightArm.rotation.x = -0.45;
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
