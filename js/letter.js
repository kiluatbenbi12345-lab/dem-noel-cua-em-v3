const TYPEWRITER_DELAY_MS = 28;

export class LetterController {
  constructor(config, audio, onSaveCard, uiFx = null) {
    this.config = config;
    this.audio = audio;
    this.onSaveCard = onSaveCard;
    this.uiFx = uiFx;

    this.pages = Array.isArray(config?.letterPages) ? config.letterPages : [];
    this.currentPage = 0;
    this.charIndex = 0;
    this.isPlaying = true;
    this.isTyping = false;
    this.timerId = null;

    this.els = {
      modal: document.getElementById('letter-modal'),
      closeBtn: document.getElementById('letter-close'),
      waxSealBtn: document.getElementById('wax-seal-btn'),
      body: document.getElementById('letter-body'),
      signoff: document.getElementById('letter-signoff'),
      signoffText: document.getElementById('letter-signoff-text'),
      dots: Array.from(document.querySelectorAll('#letter-dots .letter-dot')),
      prevBtn: document.getElementById('btn-letter-prev'),
      nextBtn: document.getElementById('btn-letter-next'),
      playBtn: document.getElementById('btn-letter-play'),
      pageNum: document.getElementById('letter-page-num'),
      musicBtn: document.getElementById('btn-letter-music'),
      musicLabel: document.querySelector('#btn-letter-music .btn-text'),
      saveBtn: document.getElementById('btn-save-card'),
      saveLabel: document.querySelector('#btn-save-card .btn-text'),
      easterModal: document.getElementById('easter-modal'),
      easterClose: document.getElementById('easter-close'),
      easterBackBtn: document.getElementById('btn-easter-back'),
      easterRibbonText: document.querySelector('#easter-ribbon .easter-ribbon-text'),
      easterSubtitle: document.getElementById('easter-subtitle'),
      easterName: document.getElementById('easter-name'),
      easterPhoto: document.getElementById('easter-photo'),
      easterBadges: document.getElementById('easter-badges'),
      easterFooter: document.getElementById('easter-footer'),
      confettiLayer: document.getElementById('heart-confetti-layer'),
    };

    this._hydrateStaticData();
    this._bindEvents();
    this.updateMusicButton();
  }

  _hydrateStaticData() {
    if (this.els.signoffText && this.config?.letterSignoff) {
      this.els.signoffText.textContent = this.config.letterSignoff;
    }

    const egg = this.config?.easterEgg;
    if (egg) {
      if (this.els.easterRibbonText && egg.title) {
        this.els.easterRibbonText.textContent = egg.title;
      }
      if (this.els.easterSubtitle) {
        this.els.easterSubtitle.textContent = 'Trao tặng';
      }
      if (this.els.easterName && this.config?.recipientName) {
        this.els.easterName.textContent = this.config.recipientName;
      }
      if (this.els.easterPhoto && egg.photo) {
        this.els.easterPhoto.src = egg.photo;
      }
      if (this.els.easterBadges && Array.isArray(egg.badges)) {
        this.els.easterBadges.innerHTML = '';
        for (const badgeText of egg.badges) {
          const pill = document.createElement('span');
          pill.className = 'easter-pill';
          pill.textContent = badgeText;
          this.els.easterBadges.appendChild(pill);
        }
      }
      if (this.els.easterFooter && egg.footer) {
        this.els.easterFooter.textContent = egg.footer;
      }
    }
  }

  _bindEvents() {
    this.els.closeBtn?.addEventListener('click', () => this.close());

    this.els.prevBtn?.addEventListener('click', () => {
      if (this.currentPage > 0) {
        this.audio?.playSfx?.('page');
        this.goToPage(this.currentPage - 1);
      }
    });

    this.els.nextBtn?.addEventListener('click', () => {
      this.audio?.playSfx?.('page');
      if (this.currentPage < this.pages.length - 1) {
        this.goToPage(this.currentPage + 1);
      } else {
        this.goToPage(0);
      }
    });

    this.els.playBtn?.addEventListener('click', () => {
      this.audio?.playSfx?.('click');
      this.togglePlay();
    });

    this.els.dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        const idx = Number(dot.dataset.page || 0);
        this.audio?.playSfx?.('page');
        this.goToPage(idx);
      });
    });

    this.els.body?.addEventListener('click', () => {
      if (this.isTyping) {
        this.finishCurrentPage();
      }
    });

    this.els.waxSealBtn?.addEventListener('click', () => {
      this.openEasterEgg();
    });

    this.els.easterClose?.addEventListener('click', () => this.closeEasterEgg());
    this.els.easterBackBtn?.addEventListener('click', () => this.closeEasterEgg());
    this.els.easterModal?.addEventListener('click', (e) => {
      if (e.target === this.els.easterModal) {
        this.closeEasterEgg();
      }
    });

    this.els.musicBtn?.addEventListener('click', () => {
      this.audio?.unlock?.();
      this.audio?.toggleMute?.();
      this.updateMusicButton();
      window.dispatchEvent(new CustomEvent('noel:mute-changed'));
    });

    this.els.saveBtn?.addEventListener('click', async () => {
      if (!this.onSaveCard || !this.els.saveBtn) return;
      const btn = this.els.saveBtn;
      const labelEl = this.els.saveLabel || btn;
      if (btn.dataset.busy === '1') return;

      btn.dataset.busy = '1';
      const original = labelEl.textContent;
      labelEl.textContent = 'Đang tạo thiệp...';
      this.audio?.playSfx?.('chime');
      try {
        await this.onSaveCard();
        this.uiFx?.burst?.('save', 0.72, 0.78);
        labelEl.textContent = '✓ Đã lưu thiệp';
        setTimeout(() => {
          labelEl.textContent = original;
          btn.dataset.busy = '0';
        }, 2000);
      } catch (err) {
        console.error('Save card failed:', err);
        labelEl.textContent = 'Thử lưu lại';
        setTimeout(() => {
          labelEl.textContent = original;
          btn.dataset.busy = '0';
        }, 2000);
      }
    });
  }

  open(startPage = 0, { instant = false } = {}) {
    if (!this.els.modal) return;
    document.fonts?.load?.('700 28px "Dancing Script"').catch(() => {});
    document.fonts?.load?.('400 12px "Departure Mono"').catch(() => {});
    this.els.modal.classList.remove('hidden');
    this.updateMusicButton();
    this.goToPage(startPage, { instant });
  }

  close() {
    this._clearTimer();
    this.isTyping = false;
    this.els.modal?.classList.add('hidden');
  }

  isOpen() {
    return Boolean(this.els.modal && !this.els.modal.classList.contains('hidden'));
  }

  goToPage(index, { instant = false } = {}) {
    if (!this.pages.length) return;
    const clamped = Math.max(0, Math.min(index, this.pages.length - 1));
    this.currentPage = clamped;
    this.charIndex = 0;
    this.isPlaying = true;
    this._clearTimer();

    this._updateChrome();

    const text = this.pages[this.currentPage] || '';
    if (instant) {
      this.finishCurrentPage();
      return;
    }

    if (this.els.body) {
      this.els.body.textContent = '';
      this.els.body.classList.add('typing');
    }
    this.els.signoff?.classList.add('hidden');
    this.isTyping = true;
    this._scheduleNextChar(text);
  }

  finishCurrentPage() {
    this._clearTimer();
    const text = this.pages[this.currentPage] || '';
    this.charIndex = text.length;
    this.isTyping = false;
    if (this.els.body) {
      this.els.body.textContent = text;
      this.els.body.classList.remove('typing');
    }
    if (this.currentPage === this.pages.length - 1) {
      this.els.signoff?.classList.remove('hidden');
    }
    this._updateChrome();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.isPlaying = false;
      this._clearTimer();
      this._updateChrome();
      return;
    }

    this.isPlaying = true;
    const text = this.pages[this.currentPage] || '';
    if (this.charIndex >= text.length) {
      this.goToPage(this.currentPage);
      return;
    }
    this.isTyping = true;
    this.els.body?.classList.add('typing');
    this._updateChrome();
    this._scheduleNextChar(text);
  }

  _scheduleNextChar(text) {
    if (!this.isPlaying) return;
    if (this.charIndex >= text.length) {
      this.finishCurrentPage();
      return;
    }

    this.charIndex += 1;
    if (this.els.body) {
      this.els.body.textContent = text.slice(0, this.charIndex);
    }

    const ch = text[this.charIndex - 1];
    const extraPause = ch === '.' || ch === ',' || ch === '…' ? 95 : 0;
    this.timerId = window.setTimeout(() => {
      this._scheduleNextChar(text);
    }, TYPEWRITER_DELAY_MS + extraPause);
  }

  _clearTimer() {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  _updateChrome() {
    const total = this.pages.length || 5;
    if (this.els.pageNum) {
      const pStr = String(this.currentPage + 1).padStart(2, '0');
      const tStr = String(total).padStart(2, '0');
      this.els.pageNum.textContent = `${pStr} / ${tStr}`;
    }

    if (this.els.prevBtn) {
      this.els.prevBtn.disabled = this.currentPage === 0;
    }

    if (this.els.nextBtn) {
      this.els.nextBtn.textContent =
        this.currentPage === total - 1 ? 'Đọc lại ↻' : 'Trang sau ›';
    }

    if (this.els.playBtn) {
      this.els.playBtn.textContent = this.isPlaying ? '||' : '▶';
      this.els.playBtn.setAttribute(
        'aria-label',
        this.isPlaying ? 'Tạm dừng gõ chữ' : 'Tiếp tục gõ chữ'
      );
    }

    this.els.dots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === this.currentPage);
    });
  }

  updateMusicButton() {
    const labelEl = this.els.musicLabel || this.els.musicBtn;
    if (!labelEl) return;
    const muted = Boolean(this.audio?.isMuted);
    labelEl.textContent = muted ? 'Bật nhạc' : 'Tắt nhạc';
  }

  openEasterEgg() {
    if (!this.els.easterModal) return;
    this.els.easterModal.classList.remove('hidden');
    this.audio?.unlock?.();
    this.audio?.playSfx?.('fanfare');
    window.setTimeout(() => this.audio?.playSfx?.('heart'), 180);
    this.uiFx?.burst?.('heart', 0.5, 0.25);
    this._spawnHeartConfetti();
  }

  closeEasterEgg() {
    this.els.easterModal?.classList.add('hidden');
    if (this.els.confettiLayer) {
      this.els.confettiLayer.innerHTML = '';
    }
  }

  _spawnHeartConfetti() {
    const layer = this.els.confettiLayer;
    if (!layer) return;
    layer.innerHTML = '';
    const glyphs = ['♥', '✦', '👑', '💕'];
    const colors = ['#ff7a93', '#f3c978', '#ff4d6d', '#ffd6e0', '#3de6d8'];

    for (let i = 0; i < 22; i += 1) {
      const el = document.createElement('span');
      el.className = 'confetti-heart';
      el.textContent = glyphs[i % glyphs.length];
      el.style.left = `${(Math.random() * 94 + 3).toFixed(1)}%`;
      el.style.color = colors[i % colors.length];
      el.style.fontSize = `${Math.round(13 + Math.random() * 10)}px`;
      el.style.animationDuration = `${(2.8 + Math.random() * 2.2).toFixed(2)}s`;
      el.style.animationDelay = `${(Math.random() * 0.9).toFixed(2)}s`;
      layer.appendChild(el);
    }
  }
}
