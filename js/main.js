import * as THREE from '../vendor/three.module.min.js';
import { GIFT_CONFIG } from './config.js';
import { AudioManager } from './audio.js';
import { Scene1Flight } from './scenes/scene1_flight.js';
import { Scene2Room } from './scenes/scene2_room.js';
import { Scene3Tunnel } from './scenes/scene3_tunnel.js';
import { Scene4Stage } from './scenes/scene4_stage.js';
import { CanvasUiFx } from './canvasUiFx.js';
import { LetterController } from './letter.js';
import { exportKeepsakeCard, renderKeepsakeDataUrl } from './cardExporter.js';

const stageShell = document.getElementById('stage-shell');
const canvas = document.getElementById('webgl-canvas');
const uiFxCanvas = document.getElementById('ui-fx-canvas');
const fadeEl = document.getElementById('scene-fade');

const hud = {
  headerLabel: document.getElementById('header-label'),
  btnSound: document.getElementById('btn-sound'),
  btnPause: document.getElementById('btn-pause'),
  btnReplay: document.getElementById('btn-replay'),
  btnToLetter: document.getElementById('btn-to-letter'),
  starProgress: document.getElementById('star-progress'),
  starSlots: Array.from(document.querySelectorAll('#star-progress .star-slot')),
  starToast: document.getElementById('star-toast'),
  starToastIndex: document.getElementById('star-toast-index'),
  starToastText: document.getElementById('star-toast-text'),
  heroOverlay: document.getElementById('hero-overlay'),
  btnParachute: document.getElementById('btn-parachute'),
  gaugeOverlay: document.getElementById('gauge-overlay'),
  gaugeLabel: document.getElementById('gauge-label'),
  gaugeIndicator: document.getElementById('gauge-indicator'),
  bottomScrim: document.getElementById('hud-bottom-scrim'),
  sceneBadge: document.getElementById('scene-badge'),
  subtitleText: document.getElementById('subtitle-text'),
  btnSkip: document.getElementById('btn-skip'),
};

const pinUI = {
  modal: document.getElementById('pin-modal'),
  card: document.getElementById('pin-card'),
  closeBtn: document.getElementById('pin-close'),
  question: document.getElementById('pin-question'),
  boxes: Array.from(document.querySelectorAll('#pin-digits .pin-box')),
  feedback: document.getElementById('pin-feedback'),
  keys: Array.from(document.querySelectorAll('.pin-keypad .pin-key')),
};

// =========================================================
// Ambient Desktop Snowfall
// =========================================================
function initAmbientSnow() {
  const snowCanvas = document.getElementById('ambient-snow-canvas');
  if (!snowCanvas || window.innerWidth <= 520) return;

  const ctx = snowCanvas.getContext('2d');
  let w = 0;
  let h = 0;

  const flakes = Array.from({ length: 75 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1 + Math.random() * 2.4,
    vy: 0.035 + Math.random() * 0.06,
    vx: (Math.random() - 0.5) * 0.018,
    alpha: 0.25 + Math.random() * 0.55,
    phase: Math.random() * Math.PI * 2,
  }));

  function resize() {
    w = snowCanvas.width = window.innerWidth;
    h = snowCanvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  let last = performance.now();
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (w > 520) {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(now * 0.001 + f.phase) * 0.006) * dt;
        if (f.y > 1.02) {
          f.y = -0.02;
          f.x = Math.random();
        }
        if (f.x < -0.02) f.x = 1.02;
        if (f.x > 1.02) f.x = -0.02;

        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 250, 240, ${f.alpha})`;
        ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// =========================================================
// WebGL Renderer, Camera & Canvas UI FX
// =========================================================
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 500);

function resizeStage() {
  const rect = stageShell.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

resizeStage();
window.addEventListener('resize', resizeStage);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeStage).observe(stageShell);
}

const uiFx = new CanvasUiFx({
  container: stageShell,
  canvas: uiFxCanvas,
  trackedIds: ['btn-parachute', 'btn-save-card'],
});

// =========================================================
// Audio, Letter & PIN Controllers
// =========================================================
const audio = new AudioManager();
let isPaused = false;
let currentSceneIndex = 1;
let isTransitioning = false;
let starToastTimer = null;

const letter = new LetterController(
  GIFT_CONFIG,
  audio,
  () => exportKeepsakeCard(GIFT_CONFIG),
  uiFx
);

function syncMuteUI() {
  const muted = Boolean(audio.isMuted);
  hud.btnSound?.classList.toggle('muted', muted);
  letter.updateMusicButton();
}

function syncPauseUI() {
  hud.btnPause?.classList.toggle('paused', isPaused);
}

// PIN Modal state
let pinCodeBuffer = '';
let pinOnSuccess = null;
let pinLocked = false;
let pinWrongAttempts = 0;

function renderPinDigits() {
  pinUI.boxes.forEach((box, idx) => {
    const ch = pinCodeBuffer[idx];
    box.textContent = ch ?? '_';
    box.classList.toggle('filled', ch !== undefined);
  });
}

function openPinModal(onSuccess) {
  pinOnSuccess = onSuccess;
  pinCodeBuffer = '';
  pinLocked = false;
  pinWrongAttempts = 0;
  if (pinUI.question && GIFT_CONFIG?.pin?.question) {
    pinUI.question.textContent = GIFT_CONFIG.pin.question;
  }
  if (pinUI.feedback) {
    pinUI.feedback.textContent = '';
    pinUI.feedback.classList.remove('success');
  }
  pinUI.card?.classList.remove('shake', 'unlocked');
  renderPinDigits();
  pinUI.modal?.classList.remove('hidden');
}

function closePinModal() {
  pinUI.modal?.classList.add('hidden');
  pinCodeBuffer = '';
  pinLocked = false;
}

function submitPinAttempt() {
  const expected = String(GIFT_CONFIG?.pin?.code || '1111');
  if (pinCodeBuffer === expected) {
    pinLocked = true;
    audio.playSfx?.('unlock');
    uiFx.burst('unlock', 0.5, 0.44);
    if (pinUI.feedback) {
      pinUI.feedback.textContent = '✦ Đúng rồi! Đang mở hộp quà... ✦';
      pinUI.feedback.classList.add('success');
    }
    pinUI.card?.classList.add('unlocked');
    const cb = pinOnSuccess;
    pinOnSuccess = null;
    window.setTimeout(() => {
      closePinModal();
      cb?.();
    }, 520);
  } else {
    pinLocked = true;
    pinWrongAttempts += 1;
    audio.playSfx?.('error');
    pinUI.card?.classList.remove('shake');
    void pinUI.card?.offsetWidth;
    pinUI.card?.classList.add('shake');
    if (pinUI.feedback) {
      pinUI.feedback.classList.remove('success');
      pinUI.feedback.textContent =
        pinWrongAttempts >= 2
          ? GIFT_CONFIG?.pin?.hint || GIFT_CONFIG?.pin?.wrongHint || 'Gợi ý: Ngày đôi mình bắt đầu — 11/11 nhé!'
          : GIFT_CONFIG?.pin?.wrongHint || 'Chưa đúng rồi, thử nhớ ngày đôi mình bắt đầu xem (gợi ý: tháng 11 nè!)';
    }
    window.setTimeout(() => {
      pinCodeBuffer = '';
      pinLocked = false;
      renderPinDigits();
    }, 440);
  }
}

function handlePinKey(key) {
  if (pinLocked || !pinUI.modal || pinUI.modal.classList.contains('hidden')) return;
  audio.unlock?.();
  if (key === 'clear') {
    audio.playSfx?.('click');
    pinCodeBuffer = '';
    renderPinDigits();
    return;
  }
  if (key === 'back') {
    audio.playSfx?.('click');
    pinCodeBuffer = pinCodeBuffer.slice(0, -1);
    renderPinDigits();
    return;
  }
  if (/^\d$/.test(key) && pinCodeBuffer.length < 4) {
    audio.playSfx?.('click');
    pinCodeBuffer += key;
    renderPinDigits();
    if (pinCodeBuffer.length === 4) {
      submitPinAttempt();
    }
  }
}

pinUI.keys.forEach((btn) => {
  btn.addEventListener('click', () => handlePinKey(btn.dataset.key || ''));
});
pinUI.closeBtn?.addEventListener('click', closePinModal);
window.addEventListener('keydown', (e) => {
  if (!pinUI.modal || pinUI.modal.classList.contains('hidden')) return;
  if (e.key >= '0' && e.key <= '9') {
    handlePinKey(e.key);
  } else if (e.key === 'Backspace') {
    handlePinKey('back');
  } else if (e.key === 'Escape') {
    closePinModal();
  }
});

// =========================================================
// HUD Callbacks Contract for 3D Scenes
// =========================================================
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function updateStarProgress(count) {
  const safeCount = Math.max(0, Math.min(5, Number(count) || 0));
  hud.starSlots.forEach((slot, idx) => {
    slot.classList.toggle('lit', idx < safeCount);
  });
}

function setGauge(active, normPos = 0.5, label) {
  hud.gaugeOverlay?.classList.toggle('hidden', !active);
  if (hud.gaugeIndicator && typeof normPos === 'number') {
    const pct = clamp01(normPos) * 100;
    hud.gaugeIndicator.style.left = `${pct.toFixed(2)}%`;
  }
  if (label && hud.gaugeLabel) {
    hud.gaugeLabel.textContent = label;
  }
}

function showStarMessage(index, text) {
  const count = Math.max(1, Math.min(5, Number(index) + 1));
  updateStarProgress(count);
  hud.starProgress?.classList.remove('hidden');
  uiFx.burst('star', 0.5, 0.08);

  if (hud.starToast && hud.starToastIndex && hud.starToastText) {
    hud.starToastIndex.textContent = `NGÔI SAO ${String(count).padStart(2, '0')} / 05`;
    hud.starToastText.textContent = text || '';
    hud.starToast.classList.remove('hidden');

    if (starToastTimer) clearTimeout(starToastTimer);
    starToastTimer = window.setTimeout(() => {
      hud.starToast?.classList.add('hidden');
    }, 4800);
  }
}

function setHud(opts = {}) {
  if (opts.badge !== undefined && hud.sceneBadge) {
    hud.sceneBadge.textContent = opts.badge;
    hud.sceneBadge.classList.toggle('hidden', !opts.badge);
  }
  if (opts.headerLabel !== undefined && hud.headerLabel) {
    hud.headerLabel.textContent = opts.headerLabel;
  }
  if (opts.showStars !== undefined) {
    hud.starProgress?.classList.toggle('hidden', !opts.showStars);
  }
  if (opts.starCount !== undefined) {
    updateStarProgress(opts.starCount);
  }
  if (opts.showSkip !== undefined) {
    hud.btnSkip?.classList.toggle('hidden', !opts.showSkip);
  }
  if (opts.showPause !== undefined) {
    hud.btnPause?.classList.toggle('hidden', !opts.showPause);
  }
  if (opts.showLetterBtn !== undefined) {
    hud.btnToLetter?.classList.toggle('hidden', !opts.showLetterBtn);
  }
  if (opts.showHeroTitle !== undefined) {
    hud.heroOverlay?.classList.toggle('hidden', !opts.showHeroTitle);
  }
  if (opts.showGauge !== undefined) {
    setGauge(opts.showGauge, opts.gaugeValue ?? 0.5);
  } else if (opts.gaugeValue !== undefined && hud.gaugeIndicator) {
    hud.gaugeIndicator.style.left = `${(clamp01(opts.gaugeValue) * 100).toFixed(2)}%`;
  }
  if (opts.subtitle !== undefined && hud.subtitleText) {
    const text = Array.isArray(opts.subtitle) ? opts.subtitle.join('\n') : String(opts.subtitle || '');
    hud.subtitleText.textContent = text;
    hud.subtitleText.classList.toggle('hidden', text.trim().length === 0);
  }
}

function resetTransientHud() {
  if (starToastTimer) {
    clearTimeout(starToastTimer);
    starToastTimer = null;
  }
  hud.starToast?.classList.add('hidden');
  hud.starProgress?.classList.add('hidden');
  hud.heroOverlay?.classList.add('hidden');
  hud.gaugeOverlay?.classList.add('hidden');
  hud.subtitleText?.classList.add('hidden');
}

const uiCallbacks = {
  setHud,
  setGauge,
  showStarMessage,
  openPinModal,
  onSceneComplete: (nextIdx) => {
    if (nextIdx !== currentSceneIndex) {
      goToScene(nextIdx);
    }
  },
};

// =========================================================
// Scenes Instantiation & Lifecycle
// =========================================================
const scenes = {
  1: new Scene1Flight(renderer, camera, audio, uiCallbacks),
  2: new Scene2Room(renderer, camera, audio, uiCallbacks),
  3: new Scene3Tunnel(renderer, camera, audio, uiCallbacks),
  4: new Scene4Stage(renderer, camera, audio, uiCallbacks),
};

const initializedScenes = new Set();

async function ensureSceneInit(idx) {
  const s = scenes[idx];
  if (!s || initializedScenes.has(idx)) return s;
  initializedScenes.add(idx);
  await Promise.resolve(s.init());
  return s;
}

function getActiveScene() {
  const sceneKey = currentSceneIndex === 5 ? 4 : currentSceneIndex;
  return scenes[sceneKey];
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function goToScene(
  targetIndex,
  { subScene = null, parachute = false, openPin = false, openEaster = false, instantFade = false } = {}
) {
  const idx = Math.max(1, Math.min(5, Number(targetIndex) || 1));
  if (isTransitioning && !instantFade) return;
  isTransitioning = true;

  try {
    if (!instantFade) {
      fadeEl?.classList.add('active');
      await wait(360);
    }

    const prevScene = getActiveScene();
    const nextEngineIdx = idx === 5 ? 4 : idx;
    const nextScene = await ensureSceneInit(nextEngineIdx);

    if (prevScene && prevScene !== nextScene) {
      prevScene.exit?.();
    }

    closePinModal();
    if (idx !== 5) {
      letter.close();
      letter.closeEasterEgg();
    }

    isPaused = false;
    syncPauseUI();
    resetTransientHud();

    currentSceneIndex = idx;

    if (idx <= 3) {
      audio.playNoel?.();
    }

    if (prevScene !== nextScene || idx === 1) {
      nextScene.enter?.();
    }

    if (idx === 4 && subScene && typeof nextScene.jumpToSubScene === 'function') {
      nextScene.jumpToSubScene(subScene);
    }

    if (idx === 1 && parachute && typeof nextScene.startParachuteGame === 'function') {
      hud.heroOverlay?.classList.add('hidden');
      nextScene.startParachuteGame();
    }

    if (idx === 2 && openPin) {
      nextScene.debugLightAllStars?.();
      nextScene.debugSpawnGift?.();
      openPinModal(() => nextScene.triggerUnlock?.());
    }

    if (idx === 5) {
      if (typeof nextScene.jumpToSubScene === 'function') {
        nextScene.jumpToSubScene(subScene || '08');
      }
      setHud({
        badge: GIFT_CONFIG?.stageSubtitles?.['09']?.badge || '09 · GỬI BẢO GIANG',
        headerLabel: GIFT_CONFIG?.coupleHeader || 'Bảo Giang & Đăng Khoa',
        showStars: false,
        showSkip: false,
        showHeroTitle: false,
        showGauge: false,
        subtitle: '',
      });
      letter.open(openEaster ? 4 : 0);
      if (openEaster) {
        letter.finishCurrentPage();
        letter.openEasterEgg();
      }
    } else if (openEaster) {
      letter.open(4, { instant: true });
      letter.openEasterEgg();
    }

    if (!instantFade) {
      await wait(60);
      fadeEl?.classList.remove('active');
    }
  } finally {
    isTransitioning = false;
  }
}

// =========================================================
// HUD Controls & Pointer / Parallax Input
// =========================================================
function unlockAudioOnce() {
  audio.unlock?.();
  if (currentSceneIndex <= 3) {
    audio.playNoel?.();
  }
}

window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });
window.addEventListener('noel:mute-changed', syncMuteUI);

hud.btnSound?.addEventListener('click', () => {
  audio.unlock?.();
  audio.toggleMute?.();
  syncMuteUI();
});

hud.btnPause?.addEventListener('click', () => {
  audio.unlock?.();
  audio.playSfx?.('click');
  isPaused = !isPaused;
  getActiveScene()?.setPaused?.(isPaused);
  syncPauseUI();
});

hud.btnReplay?.addEventListener('click', () => {
  audio.unlock?.();
  audio.playSfx?.('whoosh');
  goToScene(1);
});

hud.btnToLetter?.addEventListener('click', () => {
  audio.unlock?.();
  audio.playSfx?.('page');
  goToScene(5);
});

hud.btnParachute?.addEventListener('click', () => {
  audio.unlock?.();
  audio.playSfx?.('whoosh');
  hud.heroOverlay?.classList.add('hidden');
  scenes[1]?.startParachuteGame?.();
});

hud.btnSkip?.addEventListener('click', () => {
  audio.unlock?.();
  audio.playSfx?.('whoosh');
  const next = currentSceneIndex < 5 ? currentSceneIndex + 1 : 5;
  goToScene(next);
});

const rawPointer = { x: 0, y: 0 };
const smoothPointer = { x: 0, y: 0 };

function updatePointerFromClient(clientX, clientY) {
  const rect = stageShell.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  rawPointer.x = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
  rawPointer.y = Math.max(-1, Math.min(1, -(((clientY - rect.top) / rect.height) * 2 - 1)));
}

stageShell.addEventListener('pointermove', (e) => {
  updatePointerFromClient(e.clientX, e.clientY);
});

window.addEventListener('deviceorientation', (e) => {
  if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
    rawPointer.x = Math.max(-1, Math.min(1, e.gamma / 30));
    rawPointer.y = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock?.();
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  getActiveScene()?.onPointerDown?.(ndcX, ndcY);
});

// =========================================================
// Render Loop
// =========================================================
let lastFrameTime = performance.now();
let elapsedTime = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  smoothPointer.x += (rawPointer.x - smoothPointer.x) * Math.min(1, dt * 6);
  smoothPointer.y += (rawPointer.y - smoothPointer.y) * Math.min(1, dt * 6);

  if (!isPaused) {
    elapsedTime += dt;
  }

  const active = getActiveScene();
  if (active && active.scene) {
    active.update?.(isPaused ? 0 : dt, elapsedTime, smoothPointer);
    renderer.render(active.scene, camera);
  }

  uiFx.render(dt, elapsedTime);
}

// =========================================================
// Bootstrap & QA Query Params
// =========================================================
async function bootstrap() {
  initAmbientSnow();

  const params = new URLSearchParams(window.location.search);
  const sceneParam = Number(params.get('scene')) || 1;
  const subParam = params.get('sub');
  const parachuteParam = params.get('parachute') === '1';
  const pinParam = params.get('pin') === '1';
  const easterParam = params.get('easter') === '1';

  const initialScene = subParam && !params.has('scene') ? 4 : sceneParam;

  await goToScene(initialScene, {
    subScene: subParam,
    parachute: parachuteParam,
    openPin: pinParam,
    openEaster: easterParam,
    instantFade: true,
  });

  // Pre-warm remaining scenes quietly in background
  [1, 2, 3, 4].forEach((idx) => {
    if (!initializedScenes.has(idx)) {
      ensureSceneInit(idx).catch((err) => console.warn(`Preload scene ${idx} warning:`, err));
    }
  });

  window.__NOEL_APP__ = {
    config: GIFT_CONFIG,
    audio,
    letter,
    uiFx,
    scenes,
    goToScene,
    getCurrentSceneIndex: () => currentSceneIndex,
    getActiveScene,
    openPinModal,
    openLetterModal: (page = 0) => letter.open(page, { instant: true }),
    openEasterModal: () => letter.openEasterEgg(),
    renderKeepsakeDataUrl: () => renderKeepsakeDataUrl(GIFT_CONFIG),
    exportKeepsakeCard: () => exportKeepsakeCard(GIFT_CONFIG),
  };

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('NoelGift 3D bootstrap error:', err);
});
