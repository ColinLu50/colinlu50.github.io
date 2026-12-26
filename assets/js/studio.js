/* Smoked-Titanium Studio: scroll-scrubbed cinema scale, sculpted silk light, and wheel-driven research demos. */
(function () {
  "use strict";

  var root = document.querySelector("[data-studio-root]");
  if (!root) return;

  var reduceQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = Boolean(reduceQuery && reduceQuery.matches);

  var clamp = function (v, min, max) { return Math.max(min, Math.min(max, v)); };
  var smoothstep = function (a, b, x) {
    var t = clamp((x - a) / (b - a || 1), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /* ------------------------------------------------------------
     1. Wrap Manifesto copy into word spans for warm silk reveal
     ------------------------------------------------------------ */
  var litTarget = document.querySelector("[data-studio-lit-text]");
  var manifestoWords = [];
  if (litTarget) {
    var frag = document.createDocumentFragment();
    Array.prototype.slice.call(litTarget.childNodes).forEach(function (node) {
      var isAccent = node.nodeType === 1 && node.getAttribute("data-accent") === "true";
      var text = node.textContent || "";
      text.split(/(\s+)/).forEach(function (tok) {
        if (!tok) return;
        if (/^\s+$/.test(tok)) {
          frag.appendChild(document.createTextNode(tok));
        } else {
          var span = document.createElement("span");
          span.className = "studio-word" + (isAccent ? " is-accent" : "");
          span.textContent = tok;
          manifestoWords.push(span);
          frag.appendChild(span);
        }
      });
    });
    litTarget.textContent = "";
    litTarget.appendChild(frag);
  }

  /* ------------------------------------------------------------
     2. Sculpted Brushed-Titanium Light Ribbon Canvas (Zero Sci-Fi Grid)
        Warm photographic softbox caustics reacting smoothly to scroll
     ------------------------------------------------------------ */
  var silkCanvas = document.querySelector("[data-studio-silk-canvas]");
  var silkCtx = silkCanvas ? silkCanvas.getContext("2d") : null;
  var silkW = 0, silkH = 0, silkDpr = 1;

  function resizeSilk() {
    if (!silkCanvas || !silkCtx) return;
    var rect = silkCanvas.getBoundingClientRect();
    silkW = Math.max(1, Math.round(rect.width));
    silkH = Math.max(1, Math.round(rect.height));
    silkDpr = Math.min(window.devicePixelRatio || 1, 2);
    silkCanvas.width = Math.round(silkW * silkDpr);
    silkCanvas.height = Math.round(silkH * silkDpr);
  }

  function drawSilkLight(progress, time) {
    if (!silkCtx || !silkW || !silkH) return;
    var ctx = silkCtx;
    ctx.setTransform(silkDpr, 0, 0, silkDpr, 0, 0);
    ctx.clearRect(0, 0, silkW, silkH);

    var p = clamp(progress, 0, 1);

    // Warm overhead studio softbox key light sweeping gently with scroll
    var keyX = silkW * (0.24 + p * 0.56);
    var keyY = silkH * (0.14 + Math.sin(p * Math.PI) * 0.18);
    var keyGrad = ctx.createRadialGradient(keyX, keyY, 10, keyX, keyY, silkW * 0.72);
    keyGrad.addColorStop(0, "rgba(232, 207, 169, 0.20)");
    keyGrad.addColorStop(0.36, "rgba(196, 168, 138, 0.08)");
    keyGrad.addColorStop(0.72, "rgba(128, 122, 118, 0.025)");
    keyGrad.addColorStop(1, "rgba(20, 19, 22, 0)");
    ctx.fillStyle = keyGrad;
    ctx.fillRect(0, 0, silkW, silkH);

    // Secondary cool-titanium rim reflection on opposite corner for sculptural contrast
    var rimX = silkW * (0.88 - p * 0.32);
    var rimY = silkH * 0.92;
    var rimGrad = ctx.createRadialGradient(rimX, rimY, 8, rimX, rimY, silkW * 0.58);
    rimGrad.addColorStop(0, "rgba(218, 220, 226, 0.11)");
    rimGrad.addColorStop(0.45, "rgba(170, 172, 180, 0.035)");
    rimGrad.addColorStop(1, "rgba(20, 19, 22, 0)");
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, silkW, silkH);

    // Sculpted brushed-metal satin folds (organic layered bezier light waves)
    ctx.save();
    for (var i = 0; i < 6; i++) {
      var k = i / 5;
      var yBase = silkH * (0.58 + k * 0.10 - p * 0.12);
      var amp = silkH * (0.14 + k * 0.035);
      var phase = p * 2.1 + time * 0.12 + k * 0.42;

      var strokeGrad = ctx.createLinearGradient(0, yBase - amp, silkW, yBase + amp);
      strokeGrad.addColorStop(0, "rgba(243, 240, 232, 0)");
      strokeGrad.addColorStop(0.28 + p * 0.18, "rgba(232, 207, 169, " + (0.045 + (1 - k) * 0.075).toFixed(3) + ")");
      strokeGrad.addColorStop(0.66, "rgba(243, 240, 232, " + (0.075 + (1 - k) * 0.065).toFixed(3) + ")");
      strokeGrad.addColorStop(1, "rgba(243, 240, 232, 0)");

      ctx.beginPath();
      for (var s = 0; s <= 40; s++) {
        var u = s / 40;
        var x = u * silkW;
        var wave = Math.sin(u * Math.PI * 1.5 + phase) * amp
          + Math.cos(u * Math.PI * 2.6 - phase * 0.65) * (amp * 0.28);
        var y = yBase + wave * (0.45 + 0.55 * Math.sin(u * Math.PI));
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strokeGrad;
      ctx.lineWidth = i === 0 ? 1.5 : 0.9;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------
     3. Bento Tactile Pointer Specular Reflection
     ------------------------------------------------------------ */
  Array.prototype.slice.call(document.querySelectorAll("[data-bento-card]")).forEach(function (card) {
    card.addEventListener("pointermove", function (event) {
      if (event.pointerType === "touch") return;
      var rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", (event.clientX - rect.left).toFixed(1) + "px");
      card.style.setProperty("--my", (event.clientY - rect.top).toFixed(1) + "px");
    }, { passive: true });
  });

  /* ------------------------------------------------------------
     4. Scroll Reveal Observer for Section Headers & Finale Copy
     ------------------------------------------------------------ */
  var revealNodes = Array.prototype.slice.call(document.querySelectorAll("[data-scroll-reveal]"));
  if ("IntersectionObserver" in window && !reduced) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealNodes.forEach(function (node) { revealObserver.observe(node); });
  } else {
    revealNodes.forEach(function (node) { node.classList.add("is-visible"); });
  }

  /* ------------------------------------------------------------
     5. Scrollytelling Research Theater (Wheel Drives Real Demos!)
     ------------------------------------------------------------ */
  var chapters = Array.prototype.slice.call(document.querySelectorAll("[data-chapter-index]"));
  var slides = Array.prototype.slice.call(document.querySelectorAll("[data-stage-slide]"));
  var pills = Array.prototype.slice.call(document.querySelectorAll("[data-stage-jump]"));
  var stageIndicator = document.querySelector("[data-stage-indicator]");
  var stageCaptionTitle = document.querySelector("[data-stage-caption-title]");
  var activeChapter = 0;

  function formatIdx(n) { return n < 10 ? "0" + n : String(n); }

  function setActiveChapter(index, autoPlay) {
    index = clamp(index, 0, Math.max(0, chapters.length - 1));
    var changed = index !== activeChapter;
    activeChapter = index;

    chapters.forEach(function (ch, i) { ch.classList.toggle("is-active", i === index); });
    slides.forEach(function (sl, i) { sl.classList.toggle("is-active", i === index); });
    pills.forEach(function (pill, i) {
      var on = i === index;
      pill.classList.toggle("is-active", on);
      pill.setAttribute("aria-selected", on ? "true" : "false");
    });

    if (stageIndicator) stageIndicator.textContent = formatIdx(index + 1) + " / " + formatIdx(chapters.length);
    if (stageCaptionTitle && chapters[index]) {
      var h3 = chapters[index].querySelector("h3");
      if (h3) stageCaptionTitle.textContent = h3.textContent.trim();
    }

    if (changed && autoPlay && slides[index]) {
      var vp = slides[index].querySelector(".research-demo-viewport");
      if (vp && vp.__researchVisual && !reduced) {
        vp.__researchVisual.start(true);
      }
    }
  }

  // Click chapter or pill to jump cleanly
  chapters.forEach(function (ch, idx) {
    ch.addEventListener("click", function (event) {
      if (event.target.closest("a, button")) return;
      setActiveChapter(idx, true);
    });
  });

  pills.forEach(function (pill, idx) {
    pill.addEventListener("click", function () {
      setActiveChapter(idx, true);
      if (chapters[idx] && window.innerWidth >= 992) {
        var top = chapters[idx].getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.28;
        window.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
      }
    });
  });

  // Track whether user actually scrolled since last frame so Replay clicks are never overridden
  var lastScrollY = window.scrollY;
  var scrollDirty = false;
  window.addEventListener("scroll", function () { scrollDirty = true; }, { passive: true });

  /* ------------------------------------------------------------
     6. Unified Smooth Scroll-Scrubbing Loop
     ------------------------------------------------------------ */
  var progressBar = document.querySelector("[data-studio-progress]");
  var cinemaWrap = document.querySelector("[data-cinema-wrap]");
  var cinemaFrame = document.querySelector("[data-cinema-frame]");
  var cinemaMeter = document.querySelector("[data-cinema-meter]");
  var cinemaReadout = document.querySelector("[data-cinema-readout]");
  var finaleSection = document.querySelector("[data-finale-section]");
  var finaleGlow = document.querySelector("[data-finale-glow]");
  var finaleLine = document.querySelector("[data-finale-line]");

  var smoothCinemaP = 0.25;
  var clock = 0;
  var lastTime = 0;

  function applyReducedStatic() {
    manifestoWords.forEach(function (w) { w.style.setProperty("--word-lit", "1"); });
    if (cinemaMeter) cinemaMeter.style.transform = "scaleX(1)";
    if (cinemaReadout) cinemaReadout.textContent = "Research Philosophy";
    drawSilkLight(0.35, 0);
  }

  function tick(now) {
    var dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
    lastTime = now;
    clock += dt;

    var docScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var pageP = clamp(window.scrollY / docScroll, 0, 1);
    if (progressBar) progressBar.style.transform = "scaleX(" + pageP.toFixed(4) + ")";

    // Act 1: Scroll-scrubbed Cinema Frame scale + word-by-word warm illumination + silk light
    if (cinemaWrap && cinemaFrame) {
      var rect = cinemaWrap.getBoundingClientRect();
      var vh = window.innerHeight || 1;
      var targetP = clamp((vh * 0.85 - rect.top) / (vh * 0.78 + rect.height * 0.32), 0, 1);
      smoothCinemaP += (targetP - smoothCinemaP) * (1 - Math.exp(-10 * dt));

      var isDesktop = window.innerWidth >= 768;
      if (isDesktop) {
        // Gentle architectural scale-in as frame enters focus, then soft recede
        var focusCurve = Math.sin(clamp(smoothCinemaP, 0, 1) * Math.PI);
        var scale = 0.965 + focusCurve * 0.035;
        var radius = 28 - focusCurve * 10;
        cinemaFrame.style.transform = "scale(" + scale.toFixed(4) + ")";
        cinemaFrame.style.borderRadius = radius.toFixed(1) + "px";
      } else {
        cinemaFrame.style.transform = "none";
      }

      if (rect.bottom > -80 && rect.top < vh + 80) {
        drawSilkLight(smoothCinemaP, clock);
      }

      if (manifestoWords.length) {
        var sweep = smoothstep(0.05, 0.78, smoothCinemaP);
        var total = manifestoWords.length;
        for (var i = 0; i < total; i++) {
          var start = (i / total) * 0.82;
          var lit = smoothstep(start, start + 0.18, sweep);
          manifestoWords[i].style.setProperty("--word-lit", (0.20 + lit * 0.80).toFixed(3));
        }
        if (cinemaMeter) cinemaMeter.style.transform = "scaleX(" + Math.max(0.08, sweep).toFixed(4) + ")";
        if (cinemaReadout) cinemaReadout.textContent = sweep > 0.92 ? "In focus" : Math.round(sweep * 100) + "%";
      }
    }

    // Act 2: Scrollytelling Research Theater — pick active chapter & scrub real Konva/Canvas timeline on wheel
    var scrolledNow = scrollDirty || Math.abs(window.scrollY - lastScrollY) > 0.5;
    if (scrolledNow && chapters.length && window.innerWidth >= 992) {
      var anchorY = window.innerHeight * 0.42;
      var bestIdx = activeChapter;
      var bestDist = Infinity;

      chapters.forEach(function (ch, idx) {
        var r = ch.getBoundingClientRect();
        var center = r.top + r.height * 0.5;
        var dist = Math.abs(center - anchorY);
        if (dist < bestDist) { bestDist = dist; bestIdx = idx; }

        // Per-chapter local scroll progress [0..1]
        var localP = clamp((anchorY - r.top + r.height * 0.25) / (r.height * 1.15), 0, 1);
        var fill = ch.querySelector("[data-chapter-fill]");
        if (fill) fill.style.transform = "scaleX(" + localP.toFixed(4) + ")";

        if (idx === bestIdx && r.top < window.innerHeight * 0.88 && r.bottom > window.innerHeight * 0.12) {
          // Drive the live research diagram timeline smoothly with scroll progress
          var slide = slides[idx];
          if (slide) {
            var vp = slide.querySelector(".research-demo-viewport");
            var visual = vp && vp.__researchVisual;
            if (visual && visual.timeline && visual.scrubProgress === null) {
              visual.playing = false;
              visual.finished = true;
              visual.hasPlayed = true;
              visual.timeline.pause().progress(localP, true);
              visual.draw();
              if (visual.updateControl) visual.updateControl();
            }
          }
        }
      });

      if (bestIdx !== activeChapter) {
        setActiveChapter(bestIdx, false);
      }
    }
    lastScrollY = window.scrollY;
    scrollDirty = false;

    // Act 4: Warm horizon beam expansion in Finale
    if (finaleSection) {
      var fr = finaleSection.getBoundingClientRect();
      var fvh = window.innerHeight || 1;
      var fp = smoothstep(0.05, 0.85, clamp((fvh - fr.top) / (fvh * 0.85), 0, 1));
      if (finaleLine) {
        finaleLine.style.transform = "translate(-50%,-50%) scaleX(" + (0.15 + fp * 0.85).toFixed(4) + ")";
        finaleLine.style.opacity = (0.25 + fp * 0.75).toFixed(3);
      }
      if (finaleGlow) {
        finaleGlow.style.transform = "translate(-50%,-50%) scale(" + (0.75 + fp * 0.35).toFixed(4) + ")";
        finaleGlow.style.opacity = (0.3 + fp * 0.7).toFixed(3);
      }
    }

    if (!document.hidden && !reduced) {
      requestAnimationFrame(tick);
    }
  }

  resizeSilk();
  window.addEventListener("resize", function () {
    resizeSilk();
    if (reduced) applyReducedStatic();
  }, { passive: true });

  if (reduceQuery && reduceQuery.addEventListener) {
    reduceQuery.addEventListener("change", function () {
      reduced = reduceQuery.matches;
      if (reduced) applyReducedStatic();
      else { lastTime = 0; requestAnimationFrame(tick); }
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && !reduced) {
      lastTime = 0;
      requestAnimationFrame(tick);
    }
  });

  if (reduced) {
    applyReducedStatic();
  } else {
    requestAnimationFrame(tick);
  }
}());
