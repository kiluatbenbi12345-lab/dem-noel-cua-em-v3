const CARD_W = 1080;
const CARD_H = 1920;

function kmMix(hexA, hexB, t) {
  const sp = window.spectral;
  if (sp?.Color && sp?.mix) {
    try {
      const cA = new sp.Color(hexA);
      const cB = new sp.Color(hexB);
      return sp.mix([cA, 1 - t], [cB, t]).toString({ format: 'hex' });
    } catch {
      // Fallback below
    }
  }
  return t < 0.5 ? hexA : hexB;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  if (!img) return;
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawGuillocheBorder(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;

  // Top & bottom continuous sine-wave guilloche ribbons
  const amp = 6;
  const freq = 0.055;
  for (const edgeY of [y, y + h]) {
    ctx.beginPath();
    for (let px = x + 48; px <= x + w - 48; px += 4) {
      const py = edgeY + Math.sin((px - x) * freq) * amp;
      if (px === x + 48) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.beginPath();
    for (let px = x + 48; px <= x + w - 48; px += 4) {
      const py = edgeY - Math.sin((px - x) * freq) * amp;
      if (px === x + 48) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawHollyAccent(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#2d6a45';
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(-24, -14, -44, -2);
  ctx.quadraticCurveTo(-26, 12, -6, 0);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.quadraticCurveTo(24, -14, 44, -2);
  ctx.quadraticCurveTo(26, 12, 6, 0);
  ctx.fill();

  const berries = [
    { x: 0, y: -3, r: 5.5, c: '#c9293e' },
    { x: -6, y: 4, r: 4.8, c: '#a81d31' },
    { x: 6, y: 4, r: 4.8, c: '#db384e' },
  ];
  for (const b of berries) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.c;
    ctx.fill();
  }
  ctx.restore();
}

export async function renderKeepsakeDataUrl(config) {
  if (document.fonts?.ready) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load('400 22px "Departure Mono"'),
        document.fonts.load('700 54px "Dancing Script"'),
      ]);
    } catch {
      // Proceed even if font load throws
    }
  }

  const heroSrc = config?.assets?.heroSunset || 'assets/memories/hero_sunset.jpg';
  const coupleSrc = config?.assets?.memories?.[2] || 'assets/memories/mem_03.jpg';
  const [heroImg, coupleImg] = await Promise.all([loadImage(heroSrc), loadImage(coupleSrc)]);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');

  // 1. Kubelka-Munk Painterly Midnight Sky + Aurora Teal & Champagne Gold Glow
  const skyTop = '#070b17';
  const skyMid = kmMix('#0a1533', '#1d4f63', 0.34);
  const skyLow = kmMix('#080d1e', '#1a1122', 0.28);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, CARD_H);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(0.52, skyMid);
  skyGrad.addColorStop(1, skyLow);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const auroraGlow = ctx.createRadialGradient(260, 290, 40, 260, 290, 640);
  auroraGlow.addColorStop(0, 'rgba(61, 230, 216, 0.22)');
  auroraGlow.addColorStop(0.55, 'rgba(61, 230, 216, 0.06)');
  auroraGlow.addColorStop(1, 'rgba(7, 11, 23, 0)');
  ctx.fillStyle = auroraGlow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const goldGlow = ctx.createRadialGradient(820, 420, 30, 820, 420, 560);
  goldGlow.addColorStop(0, 'rgba(243, 201, 120, 0.18)');
  goldGlow.addColorStop(1, 'rgba(7, 11, 23, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const crimsonGlow = ctx.createRadialGradient(540, 1680, 30, 540, 1680, 520);
  crimsonGlow.addColorStop(0, 'rgba(168, 29, 49, 0.20)');
  crimsonGlow.addColorStop(1, 'rgba(7, 11, 23, 0)');
  ctx.fillStyle = crimsonGlow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle deterministic starlight & snow bokeh
  for (let i = 0; i < 95; i += 1) {
    const sx = ((i * 197 + 53) % (CARD_W - 80)) + 40;
    const sy = ((i * 313 + 79) % (CARD_H - 80)) + 40;
    const sr = i % 7 === 0 ? 3.1 : i % 3 === 0 ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(243, 201, 120, 0.55)' : 'rgba(255, 250, 240, 0.42)';
    ctx.fill();
  }

  // Editorial subtle starlight film grain pass
  for (let g = 0; g < 1800; g += 1) {
    const gx = (g * 7919 + 104729) % CARD_W;
    const gy = (g * 6271 + 49157) % CARD_H;
    ctx.fillStyle = g % 2 === 0 ? 'rgba(255, 248, 232, 0.024)' : 'rgba(7, 11, 23, 0.032)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // 2. EngravedCertificate Double Gold Hairline + Guilloché + Art-Deco Corners
  ctx.strokeStyle = 'rgba(243, 201, 120, 0.68)';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, 38, 38, CARD_W - 76, CARD_H - 76, 36);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(243, 201, 120, 0.30)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, 54, 54, CARD_W - 108, CARD_H - 108, 28);
  ctx.stroke();

  drawGuillocheBorder(ctx, 54, 54, CARD_W - 108, CARD_H - 108, 'rgba(243, 201, 120, 0.28)');

  const drawCornerDeco = (cx, cy, dx, dy) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(243, 201, 120, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 34);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 34, cy);
    ctx.moveTo(cx + dx * 9, cy + dy * 24);
    ctx.lineTo(cx + dx * 9, cy + dy * 9);
    ctx.lineTo(cx + dx * 24, cy + dy * 9);
    ctx.stroke();
    ctx.restore();
  };
  drawCornerDeco(68, 68, 1, 1);
  drawCornerDeco(CARD_W - 68, 68, -1, 1);
  drawCornerDeco(68, CARD_H - 68, 1, -1);
  drawCornerDeco(CARD_W - 68, CARD_H - 68, -1, -1);

  ctx.fillStyle = '#f3c978';
  ctx.font = '24px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', 84, 96);
  ctx.fillText('✦', CARD_W - 84, 96);
  ctx.fillText('✦', 84, CARD_H - 76);
  ctx.fillText('✦', CARD_W - 84, CARD_H - 76);

  // 3. Top Header & Departure Mono Telemetry Seal (K ♥ G · 11.11)
  ctx.fillStyle = 'rgba(243, 201, 120, 0.14)';
  ctx.strokeStyle = 'rgba(243, 201, 120, 0.68)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, CARD_W / 2 - 165, 88, 330, 52, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f3c978';
  ctx.font = '400 22px "Departure Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('K  ♥  G  ·  11.11', CARD_W / 2, 122);

  ctx.fillStyle = '#fff8eb';
  ctx.font = '600 52px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(config?.coupleHeader || 'Bảo Giang & Đăng Khoa', CARD_W / 2, 198);

  ctx.fillStyle = 'rgba(243, 201, 120, 0.86)';
  ctx.font = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Một năm có em bên cạnh · Mùa Noel đầu tiên', CARD_W / 2, 240);

  // 4. Tilted Polaroid Frame of hero_sunset.jpg + Mini Inset of mem_03.jpg
  ctx.save();
  ctx.translate(CARD_W / 2 - 18, 522);
  ctx.rotate(-0.055);

  const polaroidPaper = kmMix('#fdf7eb', '#f5e2ba', 0.14);

  // Gallery-grade multi-layered Polaroid drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(4, 7, 18, 0.55)';
  ctx.shadowBlur = 52;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = polaroidPaper;
  roundRectPath(ctx, -280, -236, 560, 496, 14);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(7, 11, 23, 0.42)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = polaroidPaper;
  roundRectPath(ctx, -280, -236, 560, 496, 14);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -280, -236, 560, 496, 14);
  ctx.stroke();

  // Inner photo
  ctx.save();
  roundRectPath(ctx, -252, -208, 504, 384, 8);
  ctx.clip();
  if (heroImg) {
    drawCoverImage(ctx, heroImg, -252, -208, 504, 384);
  } else {
    ctx.fillStyle = '#243154';
    ctx.fillRect(-252, -208, 504, 384);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(180, 140, 74, 0.35)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, -252, -208, 504, 384, 8);
  ctx.stroke();

  ctx.fillStyle = '#4f3526';
  ctx.font = '600 31px "Dancing Script", cursive';
  ctx.textAlign = 'center';
  ctx.fillText('Hoàng hôn mình nắm tay nhau', -36, 224);
  ctx.restore();

  // Secondary circular cameo of mem_03.jpg
  if (coupleImg) {
    ctx.save();
    ctx.translate(CARD_W / 2 + 266, 686);
    ctx.rotate(0.08);
    ctx.shadowColor = 'rgba(5, 8, 18, 0.52)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fillStyle = polaroidPaper;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.clip();
    drawCoverImage(ctx, coupleImg, -86, -86, 172, 172);
    ctx.restore();

    ctx.strokeStyle = '#f3c978';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Full 5-Part Heartfelt Message Panel (Kubelka-Munk warm parchment surface)
  const panelX = 86;
  const panelY = 824;
  const panelW = CARD_W - 172;
  const panelH = 838;

  const parchmentTop = kmMix('#fdf4e1', '#ffffff', 0.25);
  const parchmentBot = kmMix('#fdf4e1', '#e8cf9b', 0.16);
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
  panelGrad.addColorStop(0, parchmentTop);
  panelGrad.addColorStop(1, parchmentBot);

  ctx.fillStyle = panelGrad;
  ctx.strokeStyle = 'rgba(243, 201, 120, 0.85)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, panelX, panelY, panelW, panelH, 28);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(181, 140, 68, 0.35)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, panelX + 12, panelY + 12, panelW - 24, panelH - 24, 20);
  ctx.stroke();

  drawGuillocheBorder(ctx, panelX + 18, panelY + 18, panelW - 36, panelH - 36, 'rgba(181, 140, 68, 0.22)');

  const paragraphs = Array.isArray(config?.letterPages) ? config.letterPages : [];
  const textX = panelX + 52;
  const textMaxW = panelW - 104;
  let cursorY = panelY + 68;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#2b1d17';
  ctx.font = '500 28.5px "Cormorant Garamond", Georgia, serif';

  for (let i = 0; i < paragraphs.length; i += 1) {
    const lines = wrapLines(ctx, paragraphs[i], textMaxW);
    for (const line of lines) {
      ctx.fillText(line, textX, cursorY);
      cursorY += 37;
    }
    cursorY += 15;
  }

  // Holly + Signoff inside bottom of parchment card
  drawHollyAccent(ctx, CARD_W / 2, panelY + panelH - 104, 1.25);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#a81d31';
  ctx.font = '700 54px "Dancing Script", cursive';
  ctx.fillText(config?.letterSignoff || 'yêu em nhiềuu', CARD_W / 2, panelY + panelH - 42);

  // 6. Footer stamp
  ctx.fillStyle = 'rgba(243, 201, 120, 0.82)';
  ctx.font = '500 22px "Be Vietnam Pro", sans-serif';
  ctx.fillText(
    `Gửi ${config?.recipientName || 'Nguyễn Bảo Giang'} · Từ ${config?.senderName || 'Lê Hoàng Đăng Khoa'}`,
    CARD_W / 2,
    CARD_H - 122
  );

  return canvas.toDataURL('image/png');
}

export async function exportKeepsakeCard(config) {
  const dataUrl = await renderKeepsakeDataUrl(config);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = 'Thiep_Noel_BaoGiang_DangKhoa.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}
