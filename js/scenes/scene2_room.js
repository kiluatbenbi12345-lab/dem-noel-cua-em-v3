import * as THREE from "../../vendor/three.module.min.js";
import { GIFT_CONFIG } from "../config.js";
import {
  createCrestTexture,
  createExtrudedStarGeometry,
  createGiftWrapTexture,
  createGlowTexture,
  createRugTexture,
  createSkyGradientMaterial,
  createSnowflakeTexture,
  createStudioEnvironment,
  createWoodFloorTexture,
} from "../textures.js";

export class Scene2Room {
  constructor(renderer, camera, audio, uiCallbacks) {
    this.renderer = renderer;
    this.camera = camera;
    this.audio = audio;
    this.ui = uiCallbacks;

    this.scene = new THREE.Scene();
    this.isPaused = false;

    this._disposables = [];
    this._textures = [];
    this._raycaster = new THREE.Raycaster();

    this._fairyBulbs = [];
    this._starOrbs = [];
    this._embers = [];
    this._litOrderCount = 0;
    this._outsideSnow = null;

    this._giftSpawned = false;
    this._giftDropProgress = 0;
    this._giftReadyForPin = false;
    this._unlocked = false;
    this._unlockElapsed = 0;
    this._completeFired = false;

    this._burstParticles = [];
    this._vortexParticles = [];
  }

  async init() {
    this.scene.background = new THREE.Color("#140d18");
    this.scene.fog = new THREE.FogExp2("#18101c", 0.028);
    this.scene.environment = createStudioEnvironment(this.renderer);

    this._glowTex = this._trackTex(createGlowTexture(128));
    this._snowTex = this._trackTex(createSnowflakeTexture(128));
    this._rugTex = this._trackTex(createRugTexture(512));
    this._giftTex = this._trackTex(createGiftWrapTexture(512));
    this._woodTex = this._trackTex(createWoodFloorTexture(512));
    this._tagTex = this._trackTex(
      createCrestTexture(GIFT_CONFIG.monogram.label, 512, 160)
    );

    this._buildLights();
    this._buildParlorRoom();
    this._buildEmberStorm();
    this._buildChristmasTree();
    this._buildStarOrbs();
    this._buildGiftBox();
    this._buildBurstAndVortexPools();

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
    this.scene.add(new THREE.AmbientLight("#ffe2c8", 0.65));
    this.scene.add(new THREE.HemisphereLight("#ffe8d0", "#2f191d", 0.72));

    const keyLight = new THREE.DirectionalLight("#fff1dc", 0.85);
    keyLight.position.set(-2.5, 5.5, 4.5);
    this.scene.add(keyLight);

    this.treeLight = new THREE.PointLight("#ffd685", 1.25, 14);
    this.treeLight.position.set(0, 2.7, 1.5);
    this.scene.add(this.treeLight);

    this.hearthLight = new THREE.PointLight("#ff803d", 2.3, 11);
    this.hearthLight.position.set(2.8, 1.0, -2.5);
    this.scene.add(this.hearthLight);

    this.giftSpotlight = new THREE.SpotLight(
      "#ffebb8",
      0,
      12,
      Math.PI * 0.24,
      0.45
    );
    this.giftSpotlight.position.set(0.4, 5.2, 3.2);
    this.giftSpotlight.target.position.set(0, 0.5, 2.05);
    this.scene.add(this.giftSpotlight);
    this.scene.add(this.giftSpotlight.target);
  }

  _buildParlorRoom() {
    const skyMat = this._track(
      createSkyGradientMaterial("#120b18", "#201321", "#2b1922")
    );
    this.scene.add(
      new THREE.Mesh(this._track(new THREE.SphereGeometry(35, 24, 16)), skyMat)
    );

    const woodFloorMat = this._track(
      new THREE.MeshStandardMaterial({
        map: this._woodTex,
        roughness: 0.42,
        metalness: 0.12,
      })
    );
    const woodWallMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#3b221a", roughness: 0.8 })
    );
    const trimMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#5e3625", roughness: 0.65 })
    );

    const floor = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(16, 16)),
      woodFloorMat
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(16, 10)),
      woodWallMat
    );
    backWall.position.set(0, 4.5, -4.2);
    this.scene.add(backWall);

    const rug = new THREE.Mesh(
      this._track(new THREE.CircleGeometry(2.65, 48)),
      this._track(
        new THREE.MeshStandardMaterial({
          map: this._rugTex,
          roughness: 0.88,
        })
      )
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.015, 0.95);
    this.scene.add(rug);

    // Frosted snowy mullioned window (back-left)
    const winGroup = new THREE.Group();
    winGroup.position.set(-2.45, 2.65, -4.12);
    winGroup.add(
      new THREE.Mesh(
        this._track(new THREE.PlaneGeometry(1.75, 2.2)),
        this._track(new THREE.MeshBasicMaterial({ color: "#0b1a3b" }))
      )
    );

    const wSnowCount = 45;
    const wPos = new Float32Array(wSnowCount * 3);
    for (let i = 0; i < wSnowCount; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 1.55;
      wPos[i * 3 + 1] = (Math.random() - 0.5) * 2.0;
      wPos[i * 3 + 2] = 0.03;
    }
    const wGeo = this._track(new THREE.BufferGeometry());
    wGeo.setAttribute("position", new THREE.BufferAttribute(wPos, 3));
    this._outsideSnow = new THREE.Points(
      wGeo,
      this._track(
        new THREE.PointsMaterial({
          size: 0.11,
          map: this._snowTex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        })
      )
    );
    winGroup.add(this._outsideSnow);

    for (const [bx, by, bz, bw, bh, bd] of [
      [0, 1.12, 0.05, 1.9, 0.12, 0.08],
      [0, -1.12, 0.05, 1.9, 0.12, 0.08],
      [-0.9, 0, 0.05, 0.12, 2.3, 0.08],
      [0.9, 0, 0.05, 0.12, 2.3, 0.08],
      [0, 0, 0.05, 1.75, 0.06, 0.06],
      [0, 0, 0.05, 0.06, 2.2, 0.06],
    ]) {
      const bar = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(bw, bh, bd)),
        trimMat
      );
      bar.position.set(bx, by, bz);
      winGroup.add(bar);
    }
    this.scene.add(winGroup);

    // Warm Hearth / Fireplace (back-right)
    const hearth = new THREE.Group();
    hearth.position.set(2.55, 0, -3.7);
    const stoneMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#524a4c", roughness: 0.9 })
    );
    const mantel = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(2.1, 2.1, 0.85)),
      stoneMat
    );
    mantel.position.y = 1.05;
    hearth.add(mantel);

    const shelf = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(2.35, 0.18, 0.98)),
      trimMat
    );
    shelf.position.y = 2.15;
    hearth.add(shelf);

    const firebox = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.15, 0.95, 0.2)),
      this._track(new THREE.MeshBasicMaterial({ color: "#1c0905" }))
    );
    firebox.position.set(0, 0.55, 0.36);
    hearth.add(firebox);

    this.fireGlow = new THREE.Sprite(
      this._track(
        new THREE.SpriteMaterial({
          map: this._glowTex,
          color: "#ff7e33",
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    this.fireGlow.scale.set(1.4, 1.0, 1);
    this.fireGlow.position.set(0, 0.52, 0.5);
    hearth.add(this.fireGlow);

    const stockMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#a81d31", roughness: 0.78 })
    );
    for (const sx of [-0.45, 0.45]) {
      const sock = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.18, 0.36, 0.08)),
        stockMat
      );
      sock.position.set(sx, 1.82, 0.48);
      hearth.add(sock);
    }

    this.scene.add(hearth);
  }

  // ThreeUI EmberStorm-inspired floating golden embers around fireplace & parlor
  _buildEmberStorm() {
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: i % 2 === 0 ? "#ffb347" : "#ffe08a",
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      sp.scale.setScalar(0.09 + (i % 3) * 0.045);
      const bx = 2.2 + (Math.random() - 0.5) * 3.8;
      const by = 0.3 + Math.random() * 3.6;
      const bz = -3.1 + Math.random() * 4.2;
      sp.position.set(bx, by, bz);
      this.scene.add(sp);
      this._embers.push({
        sprite: sp,
        baseX: bx,
        y: by,
        z: bz,
        speed: 0.35 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _buildChristmasTree() {
    this.treeGroup = new THREE.Group();
    this.treeGroup.position.set(0, 0, -0.55);

    const trunk = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.24, 0.32, 0.9, 12)),
      this._track(
        new THREE.MeshStandardMaterial({ color: "#4d2b1a", roughness: 0.88 })
      )
    );
    trunk.position.y = 0.45;
    this.treeGroup.add(trunk);

    const pineMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#144d3b", roughness: 0.75 })
    );
    const snowMat = this._track(
      new THREE.MeshStandardMaterial({ color: "#f3f7ff", roughness: 0.82 })
    );

    const tiers = [
      { y: 1.15, r: 1.58, h: 1.25 },
      { y: 1.82, r: 1.36, h: 1.15 },
      { y: 2.45, r: 1.14, h: 1.02 },
      { y: 3.02, r: 0.9, h: 0.9 },
      { y: 3.55, r: 0.66, h: 0.78 },
      { y: 4.02, r: 0.44, h: 0.64 },
    ];
    tiers.forEach((t, idx) => {
      const cone = new THREE.Mesh(
        this._track(new THREE.ConeGeometry(t.r, t.h, 16)),
        pineMat
      );
      cone.position.y = t.y;
      cone.rotation.y = idx * 0.35;
      this.treeGroup.add(cone);

      const snowRim = new THREE.Mesh(
        this._track(new THREE.ConeGeometry(t.r * 0.82, t.h * 0.3, 16)),
        snowMat
      );
      snowRim.position.y = t.y + t.h * 0.28;
      snowRim.rotation.y = idx * 0.35;
      this.treeGroup.add(snowRim);
    });

    const garlandPts = [];
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const y = 0.8 + f * 3.35;
      const r = 1.52 * (1 - f * 0.76);
      const a = f * Math.PI * 10.5;
      garlandPts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const garlandGeo = this._track(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(garlandPts),
        120,
        0.035,
        8,
        false
      )
    );
    const garlandMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        metalness: 0.85,
        roughness: 0.2,
        clearcoat: 0.4,
      })
    );
    this.treeGroup.add(new THREE.Mesh(garlandGeo, garlandMat));

    const baubleColors = ["#b81d33", "#f3c978", "#fdf4e1", "#3de6d8"];
    const baubleGeo = this._track(new THREE.SphereGeometry(0.095, 16, 16));
    for (let i = 0; i < 26; i++) {
      const frac = i / 26;
      const y = 0.92 + frac * 2.95;
      const radius = 1.44 * (1 - frac * 0.72);
      const angle = i * 2.35;
      const b = new THREE.Mesh(
        baubleGeo,
        this._track(
          new THREE.MeshPhysicalMaterial({
            color: baubleColors[i % baubleColors.length],
            metalness: 0.72,
            roughness: 0.12,
            clearcoat: 0.9,
          })
        )
      );
      b.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      this.treeGroup.add(b);
    }

    const bulbGeo = this._track(new THREE.SphereGeometry(0.048, 8, 8));
    const bulbPalette = ["#ffd875", "#ff6b8b", "#5cefe3"];
    for (let i = 0; i < 52; i++) {
      const frac = i / 52;
      const y = 0.82 + frac * 3.25;
      const radius = 1.47 * (1 - frac * 0.74);
      const angle = frac * Math.PI * 10.5 + 0.45;
      const col = bulbPalette[i % bulbPalette.length];
      const bulb = new THREE.Mesh(
        bulbGeo,
        this._track(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.35,
            roughness: 0.18,
          })
        )
      );
      bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      this.treeGroup.add(bulb);
      this._fairyBulbs.push({ mesh: bulb, phase: i * 0.45 });
    }

    this.topperMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        emissive: "#f3c978",
        emissiveIntensity: 0.5,
        metalness: 0.92,
        roughness: 0.15,
        clearcoat: 0.6,
      })
    );
    this.topper = new THREE.Mesh(
      this._track(createExtrudedStarGeometry(0.32, 0.14, 0.08)),
      this.topperMat
    );
    this.topper.position.set(0, 4.46, 0);
    this.treeGroup.add(this.topper);

    this.scene.add(this.treeGroup);
  }

  _buildStarOrbs() {
    const coords = [
      [-1.25, 1.32, 0.95],
      [1.25, 1.58, 0.95],
      [-1.05, 2.35, 0.85],
      [1.05, 2.62, 0.85],
      [0.0, 3.38, 0.95],
    ];

    const starGeo = this._track(createExtrudedStarGeometry(0.24, 0.1, 0.065));
    const ringGeo = this._track(new THREE.TorusGeometry(0.34, 0.012, 8, 28));
    const hitGeo = this._track(new THREE.SphereGeometry(0.64, 10, 10));
    const hitMat = this._track(
      new THREE.MeshBasicMaterial({ visible: false })
    );

    coords.forEach(([x, y, z], idx) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);

      const mat = this._track(
        new THREE.MeshPhysicalMaterial({
          color: "#ffe69e",
          emissive: "#f3c978",
          emissiveIntensity: 0.65,
          metalness: 0.88,
          roughness: 0.18,
          clearcoat: 0.6,
        })
      );
      const core = new THREE.Mesh(starGeo, mat);
      group.add(core);

      const dustRing = new THREE.Mesh(
        ringGeo,
        this._track(
          new THREE.MeshBasicMaterial({
            color: "#ffe8a3",
            transparent: true,
            opacity: 0.45,
          })
        )
      );
      dustRing.rotation.x = Math.PI / 2.6;
      group.add(dustRing);

      const halo = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: "#ffe199",
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(0.92, 0.92, 1);
      group.add(halo);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { starOrbIndex: idx };
      group.add(hitMesh);

      this.scene.add(group);
      this._starOrbs.push({
        group,
        core,
        dustRing,
        halo,
        hitMesh,
        mat,
        lit: false,
        basePos: new THREE.Vector3(x, y, z),
      });
    });
  }

  _buildGiftBox() {
    this.giftGroup = new THREE.Group();
    this.giftGroup.visible = false;
    this.giftGroup.position.set(0, 6.5, 2.05);

    const wrapMat = this._track(
      new THREE.MeshPhysicalMaterial({
        map: this._giftTex,
        roughness: 0.38,
        metalness: 0.22,
        clearcoat: 0.35,
      })
    );
    const ribbonMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#f3c978",
        metalness: 0.85,
        roughness: 0.18,
        clearcoat: 0.5,
      })
    );
    const hollyMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#1c7a46",
        roughness: 0.38,
        clearcoat: 0.4,
      })
    );
    const berryMat = this._track(
      new THREE.MeshPhysicalMaterial({
        color: "#d6223a",
        roughness: 0.2,
        clearcoat: 0.8,
      })
    );

    const base = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.18, 0.88, 1.18)),
      wrapMat
    );
    base.position.y = 0.44;
    this.giftGroup.add(base);

    const r1 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.21, 0.89, 0.18)),
      ribbonMat
    );
    r1.position.y = 0.44;
    this.giftGroup.add(r1);

    const r2 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.18, 0.89, 1.21)),
      ribbonMat
    );
    r2.position.y = 0.44;
    this.giftGroup.add(r2);

    this.giftLidGroup = new THREE.Group();
    this.giftLidGroup.position.set(0, 0.9, -0.62);

    const lid = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.28, 0.22, 1.28)),
      wrapMat
    );
    lid.position.set(0, 0.08, 0.62);
    this.giftLidGroup.add(lid);

    const lidRib1 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(1.31, 0.24, 0.2)),
      ribbonMat
    );
    lidRib1.position.set(0, 0.08, 0.62);
    this.giftLidGroup.add(lidRib1);

    const lidRib2 = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.2, 0.24, 1.31)),
      ribbonMat
    );
    lidRib2.position.set(0, 0.08, 0.62);
    this.giftLidGroup.add(lidRib2);

    for (let i = 0; i < 4; i++) {
      const loop = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.16, 0.045, 10, 20)),
        ribbonMat
      );
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      loop.position.set(Math.cos(a) * 0.14, 0.28, 0.62 + Math.sin(a) * 0.14);
      loop.rotation.y = -a;
      loop.rotation.x = 0.55;
      this.giftLidGroup.add(loop);
    }

    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.08, 8, 8)),
        hollyMat
      );
      leaf.scale.set(1.5, 0.45, 0.8);
      leaf.position.set(side * 0.22, 0.22, 0.84);
      leaf.rotation.y = side * 0.4;
      this.giftLidGroup.add(leaf);
    }
    const berry = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.045, 8, 8)),
      berryMat
    );
    berry.position.set(0.12, 0.24, 0.88);
    this.giftLidGroup.add(berry);

    this.giftGroup.add(this.giftLidGroup);

    this.giftTag = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(0.62, 0.2)),
      this._track(
        new THREE.MeshBasicMaterial({
          map: this._tagTex,
          transparent: true,
        })
      )
    );
    this.giftTag.position.set(0.28, 0.52, 0.61);
    this.giftTag.rotation.z = -0.14;
    this.giftGroup.add(this.giftTag);

    this.giftHitMesh = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.95, 10, 10)),
      this._track(new THREE.MeshBasicMaterial({ visible: false }))
    );
    this.giftHitMesh.position.set(0, 0.55, 0);
    this.giftHitMesh.userData = { isGiftBox: true };
    this.giftGroup.add(this.giftHitMesh);

    this.scene.add(this.giftGroup);
  }

  _buildBurstAndVortexPools() {
    for (let i = 0; i < 45; i++) {
      const sp = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: i % 2 === 0 ? "#f3c978" : "#fff1c2",
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      sp.scale.setScalar(0.36);
      this.scene.add(sp);
      this._burstParticles.push({
        sprite: sp,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
      });
    }

    for (let i = 0; i < 55; i++) {
      const sp = new THREE.Sprite(
        this._track(
          new THREE.SpriteMaterial({
            map: this._glowTex,
            color: i % 3 === 0 ? "#3de6d8" : "#f3c978",
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      sp.scale.setScalar(0.32);
      this.scene.add(sp);
      this._vortexParticles.push({
        sprite: sp,
        angle: (i / 55) * Math.PI * 6,
        height: (i / 55) * 4.2,
        radius: 0.25 + (i / 55) * 1.4,
      });
    }
  }

  _emitBurst(origin) {
    for (const p of this._burstParticles) {
      p.sprite.position.copy(origin);
      const t = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const spd = 1.6 + Math.random() * 2.8;
      p.vel.set(
        Math.sin(phi) * Math.cos(t) * spd,
        Math.cos(phi) * spd + 1.2,
        Math.sin(phi) * Math.sin(t) * spd
      );
      p.life = 0.01;
      p.maxLife = 0.8 + Math.random() * 0.4;
      p.sprite.material.opacity = 1;
    }
  }

  _lightOrb(orb) {
    if (orb.lit) return;
    orb.lit = true;
    const quoteIdx = this._litOrderCount;
    this._litOrderCount = Math.min(5, this._litOrderCount + 1);

    orb.mat.emissive.set("#ffdf73");
    orb.mat.emissiveIntensity = 1.9;
    orb.halo.material.color.set("#ffdf73");
    orb.halo.scale.set(1.35, 1.35, 1);

    this._emitBurst(orb.basePos);
    this.audio?.playSfx("star");

    this.ui?.setHud({
      badge: "02 · NĂM NGÔI SAO",
      headerLabel: GIFT_CONFIG.headerShort,
      showStars: true,
      starCount: this._litOrderCount,
      showSkip: true,
      showPause: true,
      showLetterBtn: true,
      showHeroTitle: false,
      showGauge: false,
    });

    const quote = GIFT_CONFIG.starQuotes[quoteIdx] || "";
    this.ui?.showStarMessage?.(quoteIdx, quote);

    if (this._litOrderCount >= 5 && !this._giftSpawned) {
      this._spawnGiftBox();
    }
  }

  _spawnGiftBox() {
    this._giftSpawned = true;
    this._giftDropProgress = 0;
    this._giftReadyForPin = false;
    this.giftGroup.visible = true;
    this.giftGroup.position.set(0, 6.2, 2.05);
    this.giftLidGroup.rotation.x = 0;
    this.audio?.playSfx("chime");
    this.ui?.setHud({
      badge: "02 · HỘP QUÀ BÍ MẬT",
      subtitle: "Chạm vào hộp quà trên thảm đỏ để mở khóa nhé!",
    });
  }

  debugLightAllStars() {
    for (const orb of this._starOrbs) {
      if (!orb.lit) {
        orb.lit = true;
        orb.mat.emissive.set("#ffdf73");
        orb.mat.emissiveIntensity = 1.9;
        orb.halo.scale.set(1.35, 1.35, 1);
      }
    }
    this._litOrderCount = 5;
    this.ui?.setHud({
      badge: "02 · HỘP QUÀ BÍ MẬT",
      showStars: true,
      starCount: 5,
      subtitle: "Chạm vào hộp quà trên thảm đỏ để mở khóa nhé!",
    });
    if (!this._giftSpawned) {
      this._spawnGiftBox();
    }
  }

  debugSpawnGift() {
    this.debugLightAllStars();
    this._giftDropProgress = 1;
    this._giftReadyForPin = true;
    this.giftGroup.position.set(0, 0.02, 2.05);
    this.giftSpotlight.intensity = 3.2;
  }

  triggerUnlock() {
    if (this._unlocked) return;
    this._unlocked = true;
    this._unlockElapsed = 0;
    this._completeFired = false;
    this._emitBurst(new THREE.Vector3(0, 1.0, 2.05));
    this.audio?.playSfx("unlock");
    this.audio?.playSfx("fanfare");
    this.ui?.setHud({
      badge: "02 · MỞ KHÓA KÝ ỨC",
      subtitle: "Đang mở hộp quà bí mật...",
    });
  }

  enter() {
    this.isPaused = false;
    this._litOrderCount = 0;
    this._giftSpawned = false;
    this._giftDropProgress = 0;
    this._giftReadyForPin = false;
    this._unlocked = false;
    this._unlockElapsed = 0;
    this._completeFired = false;

    this.giftGroup.visible = false;
    this.giftLidGroup.rotation.x = 0;
    this.giftSpotlight.intensity = 0;

    for (const orb of this._starOrbs) {
      orb.lit = false;
      orb.mat.emissive.set("#f3c978");
      orb.mat.emissiveIntensity = 0.65;
      orb.halo.scale.set(0.92, 0.92, 1);
    }

    this.camera.position.set(0, 2.95, 7.9);
    this.camera.lookAt(0, 2.25, 0);

    this.audio?.playNoel();
    this.ui?.setHud({
      badge: "02 · NĂM NGÔI SAO",
      headerLabel: GIFT_CONFIG.headerShort,
      showStars: true,
      starCount: 0,
      showSkip: true,
      showPause: true,
      showLetterBtn: true,
      showHeroTitle: false,
      showGauge: false,
      subtitle: "Chạm vào 5 ngôi sao quanh cây thông để thắp sáng!",
    });
  }

  exit() {}

  onPointerDown(ndcX, ndcY) {
    if (this.isPaused || this._unlocked) return;
    this._raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);

    const targets = [];
    for (const orb of this._starOrbs) {
      if (!orb.lit) targets.push(orb.hitMesh);
    }
    if (this._giftSpawned && this._giftReadyForPin) {
      targets.push(this.giftHitMesh);
    }

    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const hitData = hits[0].object.userData;
    if (hitData.isGiftBox) {
      this.audio?.playSfx("click");
      this.ui?.openPinModal?.(() => this.triggerUnlock());
      return;
    }

    if (typeof hitData.starOrbIndex === "number") {
      this._lightOrb(this._starOrbs[hitData.starOrbIndex]);
    }
  }

  setPaused(paused) {
    this.isPaused = Boolean(paused);
  }

  update(dt, elapsed, pointer = { x: 0, y: 0 }) {
    if (this.isPaused) return;
    const clampedDt = Math.min(dt, 0.05);

    const targetCamPos = new THREE.Vector3(
      (pointer?.x || 0) * 0.55,
      2.9 + (pointer?.y || 0) * 0.3,
      7.9
    );
    this.camera.position.lerp(targetCamPos, 0.08);
    this.camera.lookAt(0, 2.2, 0);

    this.hearthLight.intensity =
      2.0 + Math.sin(elapsed * 9) * 0.25 + Math.cos(elapsed * 14) * 0.15;
    this.fireGlow.scale.set(
      1.35 + Math.sin(elapsed * 7) * 0.12,
      1.0 + Math.cos(elapsed * 11) * 0.1,
      1
    );

    // EmberStorm rising embers
    for (const e of this._embers) {
      e.y += e.speed * clampedDt;
      if (e.y > 4.2) e.y = 0.25;
      e.sprite.position.set(
        e.baseX + Math.sin(elapsed * 1.8 + e.phase) * 0.25,
        e.y,
        e.z
      );
      e.sprite.material.opacity =
        Math.sin(((e.y - 0.25) / 3.95) * Math.PI) * 0.55;
    }

    if (this._outsideSnow) {
      const pos = this._outsideSnow.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.55 * clampedDt;
        if (y < -1.0) y = 1.0;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    const starBoost = 0.35 + (this._litOrderCount / 5) * 1.45;
    this.treeLight.intensity = 1.05 + (this._litOrderCount / 5) * 1.65;
    this.topper.rotation.y = elapsed * 0.8;
    this.topperMat.emissiveIntensity = 0.5 + (this._litOrderCount / 5) * 1.3;

    for (const b of this._fairyBulbs) {
      b.mesh.material.emissiveIntensity =
        starBoost * (0.65 + 0.35 * Math.sin(elapsed * 3.2 + b.phase));
    }

    this._starOrbs.forEach((orb, idx) => {
      orb.group.position.y =
        orb.basePos.y + Math.sin(elapsed * 2.2 + idx * 1.1) * 0.08;
      orb.core.rotation.y = elapsed * 1.4 + idx;
      orb.dustRing.rotation.z = elapsed * (idx % 2 === 0 ? 0.9 : -0.9);
      if (!orb.lit) {
        orb.core.scale.setScalar(0.88 + 0.16 * Math.sin(elapsed * 3.8 + idx));
      }
    });

    if (this._giftSpawned && this._giftDropProgress < 1) {
      this._giftDropProgress = Math.min(
        1,
        this._giftDropProgress + clampedDt * 1.15
      );
      const t = this._giftDropProgress;
      const bounce =
        t < 0.7
          ? (t / 0.7) * (t / 0.7)
          : 1 - Math.abs(Math.sin(((t - 0.7) / 0.3) * Math.PI)) * 0.08;
      this.giftGroup.position.y = 6.2 - (6.2 - 0.02) * bounce;
      this.giftSpotlight.intensity = 3.2 * t;
      if (this._giftDropProgress >= 1) {
        this._giftReadyForPin = true;
      }
    }

    if (this.giftTag) {
      this.giftTag.rotation.z = -0.14 + Math.sin(elapsed * 2.4) * 0.06;
    }

    if (this._unlocked) {
      this._unlockElapsed += clampedDt;
      const k = Math.min(1, this._unlockElapsed / 0.6);
      const spring = 1 - Math.pow(1 - k, 3) * Math.cos(k * Math.PI * 2.5);
      this.giftLidGroup.rotation.x = -spring * 1.65;

      for (const vp of this._vortexParticles) {
        vp.angle += clampedDt * 5.2;
        vp.height = (vp.height + clampedDt * 2.8) % 4.4;
        const r = 0.22 + vp.height * 0.38;
        vp.sprite.position.set(
          Math.cos(vp.angle) * r,
          0.7 + vp.height,
          2.05 + Math.sin(vp.angle) * r
        );
        vp.sprite.material.opacity =
          Math.min(1, this._unlockElapsed * 2.2) * (1 - vp.height / 4.6);
      }

      if (this._unlockElapsed >= 1.65 && !this._completeFired) {
        this._completeFired = true;
        this.ui?.onSceneComplete?.(3);
      }
    }

    for (const p of this._burstParticles) {
      if (p.life > 0) {
        p.life += clampedDt;
        const k = p.life / p.maxLife;
        if (k >= 1) {
          p.life = 0;
          p.sprite.material.opacity = 0;
        } else {
          p.vel.y -= 3.5 * clampedDt;
          p.sprite.position.addScaledVector(p.vel, clampedDt);
          p.sprite.material.opacity = 1 - k;
        }
      }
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
