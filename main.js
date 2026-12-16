/**
 * NOCTIS — Scrollytelling Engine & Interactive UI
 * Plain vanilla JS, single shared rAF loop, zero external dependencies.
 */
(() => {
  "use strict";

  const CFG = window.NOCTIS_CONFIG;
  if (!CFG) return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasFinePointer = window.matchMedia("(pointer: fine)").matches;

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  const formatPad = (num, width) => String(num).padStart(width, "0");

  const framePath = (seqCfg, indexZeroBased, isMobile) => {
    const dir = isMobile ? seqCfg.mobileDir : seqCfg.desktopDir;
    const num = formatPad(indexZeroBased + 1, seqCfg.pad);
    return `${dir}/${seqCfg.prefix}${num}${seqCfg.ext}`;
  };

  /* Apply configurable section heights cleanly */
  document.documentElement.style.setProperty("--hero-height", `${CFG.layout.heroHeightVh}vh`);
  document.documentElement.style.setProperty("--dismantle-height", `${CFG.layout.dismantleHeightVh}vh`);

  /* ========================================================================
     1. Fixed Film-Grain Overlay (8Hz random tile shift, no vignette)
     ======================================================================== */
  function initFilmGrain() {
    const grainEl = document.getElementById("film-grain");
    if (!grainEl || prefersReducedMotion) return;

    const size = CFG.grain.tileSize;
    const tile = document.createElement("canvas");
    tile.width = size;
    tile.height = size;
    const ctx = tile.getContext("2d");
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    grainEl.style.backgroundImage = `url(${tile.toDataURL("image/png")})`;

    let lastTick = 0;
    const interval = 1000 / CFG.grain.fps;
    return (now) => {
      if (now - lastTick >= interval) {
        lastTick = now;
        const dx = Math.round((Math.random() - 0.5) * 64);
        const dy = Math.round((Math.random() - 0.5) * 64);
        grainEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
    };
  }

  /* ========================================================================
     2. Custom "Headlight" Cursor (desktop fine pointer only)
     ======================================================================== */
  function initCustomCursor() {
    const cursorEl = document.getElementById("cursor");
    const labelEl = document.getElementById("cursor-label");
    if (!cursorEl || !labelEl || !hasFinePointer || prefersReducedMotion) {
      return () => {};
    }

    document.documentElement.classList.add("has-custom-cursor");

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let pressTimer = null;

    const updateCursorTarget = (target) => {
      if (!target || typeof target.closest !== "function") {
        cursorEl.classList.remove("is-bar");
        labelEl.textContent = "";
        return;
      }

      const labeled = target.closest("[data-cursor-label], a, button");
      if (!labeled) {
        cursorEl.classList.remove("is-bar");
        labelEl.textContent = "";
        return;
      }

      let label = labeled.getAttribute("data-cursor-label");
      if (!label) {
        if (labeled.classList.contains("lineup-slide")) {
          label = labeled.classList.contains("is-open") ? "CONFIGURE" : "OPEN";
        } else {
          label = "VIEW";
        }
      }

      cursorEl.classList.add("is-bar");
      labelEl.textContent = label;
    };

    window.addEventListener(
      "mousemove",
      (e) => {
        targetX = e.clientX;
        targetY = e.clientY;
        if (!visible) {
          currentX = targetX;
          currentY = targetY;
          visible = true;
          cursorEl.classList.add("is-active");
        }
        updateCursorTarget(e.target);
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => {
      visible = false;
      cursorEl.classList.remove("is-active");
    });

    window.addEventListener("mousedown", () => {
      cursorEl.classList.add("is-pressed");
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        cursorEl.classList.remove("is-pressed");
      }, CFG.cursor.clickFlashMs);
    });

    /* Exposed refresh when lineup open slide changes under stationary pointer */
    window.__refreshNoctisCursor = (el) => {
      if (el) updateCursorTarget(el);
    };

    return () => {
      if (!visible) return;
      currentX += (targetX - currentX) * CFG.cursor.lerp;
      currentY += (targetY - currentY) * CFG.cursor.lerp;
      cursorEl.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
    };
  }

  /* ========================================================================
     3. Navigation Hide/Show on Scroll
     ======================================================================== */
  function initNav() {
    const nav = document.getElementById("site-nav");
    if (!nav) return;

    let lastY = window.scrollY;
    window.addEventListener(
      "scroll",
      () => {
        const y = window.scrollY;
        if (y <= 64) {
          nav.classList.remove("is-hidden");
        } else if (y > lastY + 4) {
          nav.classList.add("is-hidden");
        } else if (y < lastY - 4) {
          nav.classList.remove("is-hidden");
        }
        lastY = y;
      },
      { passive: true }
    );
  }

  /* ========================================================================
     4. Frame Sequence Store & Sequential Preloader
     ======================================================================== */
  class SequenceStore {
    constructor(seqCfg) {
      this.cfg = seqCfg;
      this.count = seqCfg.count;
      this.isMobile = window.innerWidth < CFG.layout.mobileBreakpoint;
      this.frames = new Array(this.count);
      this.loadedCount = 0;
      this.onFrameReady = null;
    }

    setBreakpoint(isMobile) {
      if (this.isMobile === isMobile) return;
      this.isMobile = isMobile;
      this.frames = new Array(this.count);
      this.loadedCount = 0;
    }

    loadFrame(index) {
      if (index < 0 || index >= this.count) return Promise.resolve(null);
      const existing = this.frames[index];
      if (existing && (existing.status === "loading" || existing.status === "ready")) {
        return existing.promise;
      }

      const img = new Image();
      img.decoding = "async";
      const src = framePath(this.cfg, index, this.isMobile);

      const entry = {
        img,
        status: "loading",
        promise: null,
      };

      entry.promise = new Promise((resolve) => {
        let settled = false;
        const done = (result) => {
          if (settled) return;
          settled = true;
          resolve(result);
        };

        const timer = setTimeout(() => {
          entry.status = "error";
          done(null);
        }, 6000);

        img.onload = () => {
          const finish = () => {
            clearTimeout(timer);
            entry.status = "ready";
            this.loadedCount += 1;
            if (typeof this.onFrameReady === "function") {
              this.onFrameReady(index);
            }
            done(img);
          };

          if (typeof img.decode === "function") {
            const decodeTimer = setTimeout(finish, 1000);
            img
              .decode()
              .then(() => {
                clearTimeout(decodeTimer);
                finish();
              })
              .catch(() => {
                clearTimeout(decodeTimer);
                finish();
              });
          } else {
            finish();
          }
        };

        img.onerror = () => {
          clearTimeout(timer);
          entry.status = "error";
          done(null);
        };
      });

      this.frames[index] = entry;
      img.src = src;
      return entry.promise;
    }

    getNearestLoaded(targetIndex) {
      const clamped = clamp(targetIndex, 0, this.count - 1);
      const exact = this.frames[clamped];
      if (exact && exact.status === "ready") return exact.img;

      for (let offset = 1; offset < this.count; offset++) {
        const back = clamped - offset;
        if (back >= 0 && this.frames[back] && this.frames[back].status === "ready") {
          return this.frames[back].img;
        }
        const fwd = clamped + offset;
        if (fwd < this.count && this.frames[fwd] && this.frames[fwd].status === "ready") {
          return this.frames[fwd].img;
        }
      }
      return null;
    }

    loadRange(start, end, onProgress) {
      const from = clamp(start, 0, this.count - 1);
      const to = clamp(end, 0, this.count - 1);
      if (from > to) return Promise.resolve();

      const total = to - from + 1;
      let completed = 0;
      let cursor = from;
      const concurrency = CFG.preloader.concurrency;

      const worker = async () => {
        while (cursor <= to) {
          const idx = cursor++;
          await this.loadFrame(idx);
          completed += 1;
          if (typeof onProgress === "function") {
            onProgress(completed, total);
          }
        }
      };

      const workers = [];
      for (let i = 0; i < Math.min(concurrency, total); i++) {
        workers.push(worker());
      }
      return Promise.all(workers);
    }
  }

  /* ========================================================================
     5. Canvas Stage Controller (Hero & Dismantle)
     ======================================================================== */
  class ScrollyCanvasStage {
    constructor({ wrapper, canvas, progressBar, store, onUpdate }) {
      this.wrapper = wrapper;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.progressBar = progressBar;
      this.store = store;
      this.onUpdate = onUpdate;

      this.cssW = 0;
      this.cssH = 0;
      this.currentFrameFloat = 0;
      this.lastDrawnIndex = -1;
      this.needsRedraw = true;
      this.drawRect = { x: 0, y: 0, w: 0, h: 0 };
      this.lastProgress = -1;
      this.onDemandEnabled = false;

      this.store.onFrameReady = (idx) => {
        if (Math.abs(idx - Math.round(this.currentFrameFloat)) <= 2 || this.lastDrawnIndex === -1) {
          this.needsRedraw = true;
        }
      };
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, CFG.layout.maxDevicePixelRatio);
      this.cssW = Math.max(1, rect.width);
      this.cssH = Math.max(1, rect.height);
      const targetW = Math.round(this.cssW * dpr);
      const targetH = Math.round(this.cssH * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.needsRedraw = true;
    }

    computeProgress() {
      const rect = this.wrapper.getBoundingClientRect();
      const maxScroll = Math.max(1, this.wrapper.offsetHeight - window.innerHeight);
      return clamp(-rect.top / maxScroll, 0, 1);
    }

    drawImageFitted(img) {
      const cw = this.cssW;
      const ch = this.cssH;
      const iw = img.naturalWidth || img.width || 1600;
      const ih = img.naturalHeight || img.height || 900;

      const isPortrait = ch > cw;
      const scale = isPortrait ? Math.min(cw / iw, ch / ih) : Math.max(cw / iw, ch / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (cw - dw) * 0.5;
      const dy = (ch - dh) * 0.5;

      this.drawRect = { x: dx, y: dy, w: dw, h: dh };

      this.ctx.fillStyle = "#07080A";
      this.ctx.fillRect(0, 0, cw, ch);
      this.ctx.drawImage(img, dx, dy, dw, dh);
    }

    tick() {
      const progress = this.computeProgress();
      const progressChanged = Math.abs(progress - this.lastProgress) > 0.0001;
      const wasResized = this.needsRedraw;
      this.lastProgress = progress;

      if (progressChanged && this.progressBar) {
        this.progressBar.style.transform = `scaleX(${progress})`;
      }

      const targetIndex = Math.round(progress * (this.store.count - 1));
      this.currentFrameFloat += (targetIndex - this.currentFrameFloat) * CFG.scrolly.lerp;

      const roundedIndex = clamp(Math.round(this.currentFrameFloat), 0, this.store.count - 1);

      if (this.onDemandEnabled && progress > 0 && !this.store.frames[targetIndex]) {
        this.store.loadFrame(targetIndex);
        this.store.loadFrame(targetIndex + 1);
      }

      if (roundedIndex !== this.lastDrawnIndex || this.needsRedraw) {
        const img = this.store.getNearestLoaded(roundedIndex);
        if (img) {
          this.drawImageFitted(img);
          this.lastDrawnIndex = roundedIndex;
          this.needsRedraw = false;
        }
      }

      if ((progressChanged || wasResized) && typeof this.onUpdate === "function") {
        this.onUpdate(progress, this.drawRect);
      }
    }
  }

  /* ========================================================================
     6. Hero Chapter & HUD Updates (Scroll-Driven Line Reveals)
     ======================================================================== */
  function initHeroController(heroCanvas) {
    const chapterEls = Array.from(document.querySelectorAll(".hero-chapter"));
    const hudChapterNum = document.getElementById("hud-chapter-num");
    const hudSpeed = document.getElementById("hud-speed");
    const hudDistance = document.getElementById("hud-distance");

    // Pre-cache line elements inside each hero chapter for scroll-driven slide-up
    const chapters = CFG.hero.chapters.map((chCfg, idx) => {
      const el = chapterEls[idx];
      const lines = el ? Array.from(el.querySelectorAll(".line-inner")) : [];
      return { cfg: chCfg, el, lines };
    });

    const update = (progress) => {
      // Fade hero canvas to solid black over the last 5% of scroll
      const fadeStart = CFG.scrolly.heroFadeBlackStart;
      const canvasAlpha =
        progress <= fadeStart
          ? 1
          : clamp(1 - (progress - fadeStart) / (1 - fadeStart), 0, 1);
      heroCanvas.style.opacity = String(canvasAlpha);

      // Update HUD counters & active chapter number
      const hud = CFG.hero.hud;
      const speed = Math.round(hud.speedStart + (hud.speedEnd - hud.speedStart) * progress);
      const dist = (hud.distanceStart + (hud.distanceEnd - hud.distanceStart) * progress).toFixed(1);
      if (hudSpeed) hudSpeed.textContent = `${formatPad(speed, 3)} ${hud.speedUnit}`;
      if (hudDistance) hudDistance.textContent = `${dist} ${hud.distanceUnit}`;

      let activeChapterIdx = 0;
      if (progress >= 0.72) activeChapterIdx = 3;
      else if (progress >= 0.45) activeChapterIdx = 2;
      else if (progress >= 0.16) activeChapterIdx = 1;
      if (hudChapterNum) hudChapterNum.textContent = formatPad(activeChapterIdx + 1, 2);

      // Drive each text chapter opacity + line-by-line translateY from scroll progress
      chapters.forEach(({ cfg, el, lines }) => {
        if (!el) return;

        let alpha = 0;
        if (progress >= cfg.start && progress <= cfg.end) {
          if (cfg.enterEnd > cfg.start && progress < cfg.enterEnd) {
            alpha = (progress - cfg.start) / (cfg.enterEnd - cfg.start);
          } else if (cfg.fadeOutStart < cfg.end && progress > cfg.fadeOutStart) {
            alpha = 1 - (progress - cfg.fadeOutStart) / (cfg.end - cfg.fadeOutStart);
          } else {
            alpha = 1;
          }
        }
        alpha = clamp(alpha, 0, 1);
        el.style.opacity = String(alpha);
        el.classList.toggle("is-interactive", Boolean(cfg.interactive && alpha > 0.35));

        // Drive line slide-up from 100% -> 0% with stagger across the entry range
        const entrySpan = Math.max(0.01, cfg.enterEnd - cfg.start);
        lines.forEach((line, lineIdx) => {
          if (cfg.enterEnd === cfg.start) {
            // Chapter 0 uses CSS .is-visible transition once preloader exits
            return;
          }
          const staggerOffset = lineIdx * 0.015;
          const localP = clamp((progress - (cfg.start + staggerOffset)) / entrySpan, 0, 1);
          // Ease-out cubic approximation for crisp scrub deceleration
          const eased = 1 - Math.pow(1 - localP, 3);
          const yPct = (1 - eased) * 100;
          line.style.transition = "none";
          line.style.transform = `translate3d(0, ${yPct.toFixed(2)}%, 0)`;
        });
      });
    };

    return update;
  }

  /* ========================================================================
     7. Section 2: Statement Word-by-Word Scroll Reveal
     ======================================================================== */
  function initStatementReveal() {
    const quote = document.querySelector("[data-word-reveal]");
    const section = document.getElementById("statement");
    if (!quote || !section) return () => {};

    const words = quote.textContent.trim().split(/\s+/);
    quote.textContent = "";
    const wordSpans = words.map((word, idx) => {
      const span = document.createElement("span");
      span.className = "word";
      span.textContent = word;
      quote.appendChild(span);
      if (idx < words.length - 1) {
        quote.appendChild(document.createTextNode(" "));
      }
      return span;
    });

    if (prefersReducedMotion) {
      wordSpans.forEach((s) => (s.style.opacity = "1"));
      return () => {};
    }

    return () => {
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      // Progress from section entering bottom-mid (0.85vh) to centered/past (0.15vh)
      const p = clamp((vh * 0.8 - rect.top) / (vh * 0.72), 0, 1);
      const total = wordSpans.length;

      for (let i = 0; i < total; i++) {
        const start = (i / total) * 0.78;
        const end = start + 0.22;
        const wp = clamp((p - start) / (end - start), 0, 1);
        wordSpans[i].style.opacity = String((0.15 + wp * 0.85).toFixed(3));
      }
    };
  }

  /* ========================================================================
     8. Section 3: Dismantle Callouts Overlay
     ======================================================================== */
  function initDismantleCallouts() {
    const svg = document.getElementById("callouts-svg");
    const nodesContainer = document.getElementById("callouts-nodes");
    if (!svg || !nodesContainer) return () => {};

    const NS = "http://www.w3.org/2000/svg";
    const items = CFG.dismantle.callouts.map((c) => {
      const line = document.createElementNS(NS, "line");
      line.setAttribute("class", "callout-line");
      line.style.opacity = "0";
      svg.appendChild(line);

      const node = document.createElement("div");
      node.className = "callout-node";

      const dot = document.createElement("span");
      dot.className = "callout-dot";

      const card = document.createElement("div");
      card.className = `callout-card${c.align === "right" ? " callout-card--right" : ""}`;

      const title = document.createElement("div");
      title.className = "mono callout-title";
      title.textContent = c.label;

      const desc = document.createElement("p");
      desc.className = "callout-desc";
      desc.textContent = c.text;

      card.appendChild(title);
      card.appendChild(desc);
      node.appendChild(dot);
      node.appendChild(card);
      nodesContainer.appendChild(node);

      return { cfg: c, line, node, dot, card };
    });

    const isMobileLayout = () => window.innerWidth < CFG.layout.mobileBreakpoint;

    return (progress, drawRect) => {
      const startBase = CFG.dismantle.calloutRevealStart;
      const stagger = CFG.dismantle.calloutStagger;
      const span = CFG.dismantle.calloutFadeSpan;
      const mobile = isMobileLayout();

      items.forEach((item, idx) => {
        const threshold = startBase + idx * stagger;
        const alpha = prefersReducedMotion
          ? 1
          : clamp((progress - threshold) / span, 0, 1);

        item.node.style.opacity = String(alpha);
        item.line.style.opacity = String(alpha);

        if (mobile || !drawRect || drawRect.w <= 0) return;

        // Project percentage coordinates onto the actual drawn 16:9 image rect
        const dotX = drawRect.x + (item.cfg.dot.x / 100) * drawRect.w;
        const dotY = drawRect.y + (item.cfg.dot.y / 100) * drawRect.h;
        const ancX = drawRect.x + (item.cfg.anchor.x / 100) * drawRect.w;
        const ancY = drawRect.y + (item.cfg.anchor.y / 100) * drawRect.h;

        item.dot.style.left = `${dotX.toFixed(1)}px`;
        item.dot.style.top = `${dotY.toFixed(1)}px`;

        item.card.style.left = `${ancX.toFixed(1)}px`;
        item.card.style.top = `${ancY.toFixed(1)}px`;

        item.line.setAttribute("x1", dotX.toFixed(1));
        item.line.setAttribute("y1", dotY.toFixed(1));
        item.line.setAttribute("x2", ancX.toFixed(1));
        item.line.setAttribute("y2", ancY.toFixed(1));
      });
    };
  }

  /* ========================================================================
     9. Section 4: Lineup Hover Accordion
     ======================================================================== */
  function initLineup(onConfigureSelect) {
    const track = document.getElementById("lineup-track");
    if (!track) return;

    const models = CFG.lineup.models;
    let activeId = CFG.lineup.defaultOpenId || models[0].id;
    let hoverTimer = null;
    const slideMap = new Map();

    const setOpenSlide = (id, moveFocus = false) => {
      if (!slideMap.has(id)) return;
      activeId = id;

      slideMap.forEach((slideEl, slideId) => {
        const isOpen = slideId === id;
        slideEl.classList.toggle("is-open", isOpen);
        slideEl.setAttribute("aria-expanded", String(isOpen));
        slideEl.setAttribute("data-cursor-label", isOpen ? "CONFIGURE" : "OPEN");

        if (isOpen && moveFocus) {
          slideEl.focus({ preventScroll: true });
        }
      });

      const activeEl = slideMap.get(id);
      if (activeEl && window.__refreshNoctisCursor) {
        // Keep cursor label synced if mouse hovers the newly opened slide
        const hovered = document.querySelector(".lineup-slide:hover");
        if (hovered) window.__refreshNoctisCursor(hovered);
      }
    };

    models.forEach((model, idx) => {
      const isDefaultOpen = model.id === activeId;
      const slide = document.createElement("div");
      slide.className = `lineup-slide${isDefaultOpen ? " is-open" : ""}`;
      slide.setAttribute("role", "button");
      slide.setAttribute("tabindex", "0");
      slide.setAttribute("aria-expanded", String(isDefaultOpen));
      slide.setAttribute("aria-label", `${model.num} NOCTIS ${model.name} — ${model.tagline}`);
      slide.setAttribute("data-model-id", model.id);
      slide.setAttribute("data-cursor-label", isDefaultOpen ? "CONFIGURE" : "OPEN");
      slide.style.transitionDelay = `${idx * 0.08}s, ${idx * 0.08}s, ${idx * 0.08}s`;

      // Background studio photography (two synchronized layers for smooth closed->open crossfade)
      const media = document.createElement("div");
      media.className = "slide-media";

      const applyFallback = (imgEl) => {
        imgEl.addEventListener("error", () => {
          if (imgEl.dataset.fallbackApplied) return;
          imgEl.dataset.fallbackApplied = "1";
          imgEl.src = CFG.lineup.placeholderImage;
        });
      };

      const imgClosed = document.createElement("img");
      imgClosed.className = "slide-img-closed";
      imgClosed.src = model.image;
      imgClosed.alt = "";
      imgClosed.setAttribute("aria-hidden", "true");
      imgClosed.loading = "lazy";
      imgClosed.decoding = "async";
      applyFallback(imgClosed);

      const img = document.createElement("img");
      img.className = "slide-img";
      img.src = model.image;
      img.alt = model.alt;
      img.loading = "lazy";
      img.decoding = "async";
      applyFallback(img);

      media.appendChild(imgClosed);
      media.appendChild(img);

      // Closed rail UI
      const closedUi = document.createElement("div");
      closedUi.className = "slide-closed-ui";
      closedUi.innerHTML = `
        <span class="mono slide-index">${model.num}</span>
        <span class="mono slide-vertical-name">NOCTIS ${model.name}</span>
      `;

      // Open panel UI
      const openUi = document.createElement("div");
      openUi.className = "slide-open-ui";

      const openTop = document.createElement("div");
      openTop.className = "slide-open-top";
      openTop.innerHTML = `
        <h3 class="display-chapter slide-model-title">${model.name}</h3>
        <span class="mono slide-open-num">${model.num}</span>
      `;

      const openBottom = document.createElement("div");
      openBottom.className = "slide-open-bottom";

      const tagline = document.createElement("p");
      tagline.className = "slide-tagline slide-reveal";
      tagline.textContent = model.tagline;

      const specsRow = document.createElement("div");
      specsRow.className = "slide-specs slide-reveal";
      model.specs.forEach((sp) => {
        const cell = document.createElement("div");
        cell.className = "spec-cell";
        cell.innerHTML = `
          <span class="mono spec-label">${sp.label}</span>
          <span class="mono spec-value">${sp.value}</span>
        `;
        specsRow.appendChild(cell);
      });

      const footerRow = document.createElement("div");
      footerRow.className = "slide-footer-row slide-reveal";

      const swatchRow = document.createElement("div");
      swatchRow.className = "swatch-row";
      swatchRow.setAttribute("role", "group");
      swatchRow.setAttribute("aria-label", `${model.name} exterior finish`);

      let activeFinishName = model.swatches[0].name;

      model.swatches.forEach((sw, swIdx) => {
        const swBtn = document.createElement("button");
        swBtn.type = "button";
        swBtn.className = `swatch${swIdx === 0 ? " is-active" : ""}`;
        swBtn.style.backgroundColor = sw.hex;
        swBtn.setAttribute("aria-label", sw.name);
        swBtn.setAttribute("aria-pressed", String(swIdx === 0));
        swBtn.setAttribute("data-cursor-label", "VIEW");

        swBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          activeFinishName = sw.name;
          swatchRow.querySelectorAll(".swatch").forEach((b, bIdx) => {
            const on = bIdx === swIdx;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-pressed", String(on));
          });
          onConfigureSelect(model, activeFinishName);
        });

        swatchRow.appendChild(swBtn);
      });

      const configLink = document.createElement("a");
      configLink.href = "#reserve";
      configLink.className = "mono slide-configure";
      configLink.setAttribute("data-cursor-label", "CONFIGURE");
      configLink.innerHTML = 'Configure <span aria-hidden="true">&rarr;</span>';
      configLink.addEventListener("click", (e) => {
        e.stopPropagation();
        onConfigureSelect(model, activeFinishName);
      });

      footerRow.appendChild(swatchRow);
      footerRow.appendChild(configLink);

      openBottom.appendChild(tagline);
      openBottom.appendChild(specsRow);
      openBottom.appendChild(footerRow);

      openUi.appendChild(openTop);
      openUi.appendChild(openBottom);

      slide.appendChild(media);
      slide.appendChild(closedUi);
      slide.appendChild(openUi);
      track.appendChild(slide);
      slideMap.set(model.id, slide);

      // Desktop debounced hover (80ms)
      slide.addEventListener("mouseenter", () => {
        if (window.innerWidth < CFG.layout.mobileBreakpoint) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          setOpenSlide(model.id);
        }, CFG.lineup.hoverDebounceMs);
      });

      slide.addEventListener("mouseleave", () => {
        clearTimeout(hoverTimer);
      });

      // Click / tap (all viewports) and keyboard focus
      slide.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) return;
        setOpenSlide(model.id);
        if (isDefaultOpen || slide.classList.contains("is-open")) {
          onConfigureSelect(model, activeFinishName);
        }
      });

      slide.addEventListener("focus", () => {
        setOpenSlide(model.id);
      });

      slide.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target === slide) {
            e.preventDefault();
            setOpenSlide(model.id);
          }
          return;
        }
        const prevKeys = ["ArrowLeft", "ArrowUp"];
        const nextKeys = ["ArrowRight", "ArrowDown"];
        if (prevKeys.includes(e.key)) {
          e.preventDefault();
          const prevIdx = (idx - 1 + models.length) % models.length;
          setOpenSlide(models[prevIdx].id, true);
        } else if (nextKeys.includes(e.key)) {
          e.preventDefault();
          const nextIdx = (idx + 1) % models.length;
          setOpenSlide(models[nextIdx].id, true);
        }
      });
    });

    // Clear initial reveal stagger delay once entrance finishes so flex-grow responds instantly
    const onReveal = () => {
      track.classList.add("is-in-view");
      setTimeout(() => {
        slideMap.forEach((s) => {
          s.style.transitionDelay = "0s";
        });
      }, 1100);
    };

    if (prefersReducedMotion) {
      onReveal();
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              onReveal();
              io.disconnect();
            }
          });
        },
        { threshold: 0.16 }
      );
      io.observe(track);
    }

    // Allow external jumps (Hero CTA & Footer fleet links) to open a model cleanly
    window.__selectNoctisModel = (id) => setOpenSlide(id);
  }

  /* ========================================================================
     10. IntersectionObserver Headline Reveals (Non-Pinned Sections)
     ======================================================================== */
  function initHeadingReveals() {
    const headings = Array.from(document.querySelectorAll(".reveal-heading"));
    if (!headings.length) return;

    if (prefersReducedMotion) {
      headings.forEach((h) => h.classList.add("is-visible"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.25 }
    );

    headings.forEach((h) => io.observe(h));
  }

  /* ========================================================================
     11. Reserve Interaction & Footer Model Jump
     ======================================================================== */
  function initReserveAndLinks() {
    const reserveSel = document.getElementById("reserve-selection");
    const reserveBtn = document.getElementById("reserve-button");
    const formWrap = document.getElementById("reserve-form-wrap");
    const form = document.getElementById("reserve-form");
    const status = document.getElementById("reserve-status");

    let selectedSummary = "N-1 · OBSIDIAN GRAPHITE";

    const updateSelection = (model, finishName) => {
      selectedSummary = `${model.name} · ${finishName.toUpperCase()}`;
      if (reserveSel) {
        reserveSel.textContent = `SELECTED CONFIGURATION — ${selectedSummary}`;
      }
    };

    if (reserveBtn && formWrap) {
      reserveBtn.addEventListener("click", () => {
        const isHidden = formWrap.hasAttribute("hidden");
        if (isHidden) {
          formWrap.removeAttribute("hidden");
          reserveBtn.setAttribute("aria-expanded", "true");
          const input = document.getElementById("reserve-email");
          if (input) input.focus();
        } else {
          formWrap.setAttribute("hidden", "");
          reserveBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    if (form && status) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const emailInput = document.getElementById("reserve-email");
        const email = emailInput ? emailInput.value.trim() : "";
        if (!email) return;
        status.textContent = `ALLOCATION REGISTERED FOR ${selectedSummary} — DOSSIER QUEUED FOR ${email.toUpperCase()}`;
        form.reset();
      });
    }

    // Hero "Discover the N-1" and footer model links
    const heroLink = document.getElementById("discover-hero-link");
    if (heroLink) {
      heroLink.addEventListener("click", () => {
        if (window.__selectNoctisModel) window.__selectNoctisModel("n-1");
      });
    }

    document.querySelectorAll("[data-model-jump]").forEach((link) => {
      link.addEventListener("click", () => {
        const id = link.getAttribute("data-model-jump");
        if (id && window.__selectNoctisModel) {
          window.__selectNoctisModel(id);
        }
      });
    });

    return updateSelection;
  }

  /* ========================================================================
     12. Reduced-Motion Static Galleries (Hero 0/35/65/100 + Dismantle 0/100)
     ======================================================================== */
  function populateReducedMotionGalleries() {
    const isMobile = window.innerWidth < CFG.layout.mobileBreakpoint;
    const heroContainer = document.getElementById("hero-reduced");
    const dismantleContainer = document.getElementById("dismantle-reduced");

    if (heroContainer) {
      CFG.hero.reducedProgressStops.forEach((stop, idx) => {
        const frameIdx = Math.round(stop * (CFG.frames.hero.count - 1));
        const img = document.createElement("img");
        img.src = framePath(CFG.frames.hero, frameIdx, isMobile);
        img.alt = `NOCTIS N-1 chapter ${idx + 1} still frame`;
        img.loading = "lazy";
        heroContainer.appendChild(img);
      });
    }

    if (dismantleContainer) {
      [0, CFG.frames.dismantle.count - 1].forEach((frameIdx, idx) => {
        const img = document.createElement("img");
        img.src = framePath(CFG.frames.dismantle, frameIdx, isMobile);
        img.alt = idx === 0 ? "NOCTIS N-1 fully assembled airframe" : "NOCTIS N-1 exploded airframe components";
        img.loading = "lazy";
        dismantleContainer.appendChild(img);
      });
    }
  }

  /* ========================================================================
     13. Bootstrap & Single rAF Loop
     ======================================================================== */
  function boot() {
    const preloader = document.getElementById("preloader");
    const preloaderBar = document.getElementById("preloader-bar-fill");
    const preloaderPct = document.getElementById("preloader-percent");

    initNav();
    initHeadingReveals();
    const updateSelection = initReserveAndLinks();
    initLineup(updateSelection);

    if (prefersReducedMotion) {
      populateReducedMotionGalleries();
      if (preloader) preloader.classList.add("is-done");
      return;
    }

    const updateGrain = initFilmGrain();
    const updateCursor = initCustomCursor();
    const updateStatement = initStatementReveal();
    const updateCallouts = initDismantleCallouts();

    const heroStore = new SequenceStore(CFG.frames.hero);
    const dismantleStore = new SequenceStore(CFG.frames.dismantle);

    const heroCanvas = document.getElementById("hero-canvas");
    const dismantleCanvas = document.getElementById("dismantle-canvas");

    const heroStage = new ScrollyCanvasStage({
      wrapper: document.getElementById("hero"),
      canvas: heroCanvas,
      progressBar: document.getElementById("hero-progress"),
      store: heroStore,
      onUpdate: initHeroController(heroCanvas),
    });

    const dismantleStage = new ScrollyCanvasStage({
      wrapper: document.getElementById("dismantle"),
      canvas: dismantleCanvas,
      progressBar: document.getElementById("dismantle-progress"),
      store: dismantleStore,
      onUpdate: updateCallouts,
    });
    dismantleStage.onDemandEnabled = true;

    const handleResize = () => {
      const mobile = window.innerWidth < CFG.layout.mobileBreakpoint;
      const heroChanged = heroStore.isMobile !== mobile;
      const dismantleChanged = dismantleStore.isMobile !== mobile;

      heroStore.setBreakpoint(mobile);
      dismantleStore.setBreakpoint(mobile);

      heroStage.resize();
      dismantleStage.resize();

      if (heroChanged) {
        heroStore.loadRange(0, CFG.frames.hero.count - 1);
      }
      if (dismantleChanged) {
        dismantleStore.loadRange(0, CFG.frames.dismantle.count - 1);
      }
    };

    heroStage.resize();
    dismantleStage.resize();
    window.addEventListener("resize", handleResize, { passive: true });

    // Single requestAnimationFrame loop driving canvas scrubbing, overlays, grain, and cursor
    const frameLoop = (now) => {
      heroStage.tick();
      dismantleStage.tick();
      updateStatement();
      if (updateGrain) updateGrain(now);
      if (updateCursor) updateCursor();
      requestAnimationFrame(frameLoop);
    };
    requestAnimationFrame(frameLoop);

    // Preload hero frames 1-40 first, reveal page, then load rest of hero + dismantle
    const initialCount = Math.min(CFG.preloader.initialHeroFrames, CFG.frames.hero.count);
    let revealed = false;

    const revealExperience = () => {
      if (revealed) return;
      revealed = true;
      if (preloaderBar) preloaderBar.style.transform = "scaleX(1)";
      if (preloaderPct) preloaderPct.textContent = "100";

      // Briefly brighten the xenon line before fading out preloader & revealing Hero intro
      const introChapter = document.querySelector(".hero-chapter--intro");
      if (preloader) {
        preloader.classList.add("is-leaving");
        setTimeout(() => {
          preloader.classList.add("is-done");
          if (introChapter) introChapter.classList.add("is-visible");
        }, CFG.preloader.exitFlashMs);
      } else if (introChapter) {
        introChapter.classList.add("is-visible");
      }
    };

    const preloaderSafetyTimer = setTimeout(revealExperience, 5000);

    heroStore
      .loadRange(0, initialCount - 1, (loaded, total) => {
        if (revealed) return;
        const pct = Math.round((loaded / total) * 100);
        if (preloaderBar) preloaderBar.style.transform = `scaleX(${pct / 100})`;
        if (preloaderPct) preloaderPct.textContent = formatPad(pct, 3);
      })
      .then(() => {
        clearTimeout(preloaderSafetyTimer);
        revealExperience();

        // Background queue: remaining hero frames, then dismantle frames
        return heroStore.loadRange(initialCount, CFG.frames.hero.count - 1);
      })
      .then(() => {
        return dismantleStore.loadRange(0, CFG.frames.dismantle.count - 1);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
