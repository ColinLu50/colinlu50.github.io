import "./leaf-walker.js";
import { AntRenderer } from "./ant-renderer.js?v=20261209-sky-dial";
import { SkyRenderer } from "./sky-renderer.js?v=20261225-cloud-sea";
import { SkyMotion, formatHour, normalizeHour } from "./sky-motion.js?v=20261209-sky-dial";

(function () {
  "use strict";
  var hero = document.querySelector("[data-sky-scene]");
  if (!hero) return;
  var controls = hero.querySelector("[data-sky-controls]");
  var clock = hero.querySelector("[data-sky-clock-text]");
  var reset = hero.querySelector("[data-sky-reset]");
  var dial = hero.querySelector("[data-sky-dial]");
  var dialArm = hero.querySelector("[data-sky-arm]");
  var copy = hero.querySelector(".home-hero-copy");
  var antButton = hero.querySelector("[data-sky-ant]");
  var antCanvas = hero.querySelector("[data-ant-canvas]");
  var antAnnouncement = hero.querySelector("[data-ant-announcement]");
  var skyCanvas = hero.querySelector("[data-sky-canvas]");

  var skyRenderer = null;
  try { skyRenderer = new SkyRenderer(skyCanvas); }
  catch (error) { console.warn("Using the gradient sky fallback.", error); }
  var antRenderer = null;
  try { antRenderer = new AntRenderer(antCanvas); }
  catch (error) { console.warn("The foreground insect needs WebGL; the sky remains available.", error); }

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var paused = reduced.matches;
  var visible = false;
  var manualHour = null;
  var isDragging = false;
  var frame = 0;
  var pendingDraw = 0;
  var previous = 0;
  var initialized = false;
  var motion = new SkyMotion();
  var pointer = motion.pointer;
  var ant = antRenderer ? new window.LeafWalker(antRenderer.grass.surface) : null;
  var hovered = false;
  var keyboard = false;

  function currentLocalHour(now) {
    return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  }

  // Map 24h clock to circular dial angle: 12:00 -> 0deg (top), 18:00 -> 90deg (right),
  // 00:00 -> 180deg (bottom), 06:00 -> 270deg (left). Mirrors physical sun arc!
  function hourToDialDeg(hour) {
    return ((normalizeHour(hour) - 12) / 24) * 360;
  }

  function pointerToHour(event) {
    var rect = dial.getBoundingClientRect();
    var cx = rect.left + rect.width * .5;
    var cy = rect.top + rect.height * .5;
    // Angle clockwise from 12 o'clock (top) in [0, 360)
    var rad = Math.atan2(event.clientX - cx, -(event.clientY - cy));
    var deg = ((rad * 180 / Math.PI) + 360) % 360;
    return normalizeHour(12 + (deg / 360) * 24);
  }

  function syncClockUI(hour) {
    var normalized = normalizeHour(hour);
    var label = formatHour(normalized);
    if (clock) {
      clock.textContent = label;
      clock.dateTime = label;
    }
    var minutes = Math.round(normalized * 60) % 1440;
    if (dial) {
      dial.setAttribute("aria-valuenow", String(minutes));
      dial.setAttribute("aria-valuetext", label);
    }
    if (dialArm) {
      dialArm.style.setProperty("--dial-angle", hourToDialDeg(normalized).toFixed(2) + "deg");
    }
    if (controls) controls.dataset.skyManual = String(manualHour !== null);
  }

  function applyLighting() {
    var theme = motion.weights.night > .5 ? "night" : "day";
    if (hero.dataset.skyTheme !== theme) hero.dataset.skyTheme = theme;
    if (hero.dataset.skyLook !== motion.look) hero.dataset.skyLook = motion.look;
    if (skyRenderer) skyRenderer.setBlend(motion.weights, motion.hour);
    if (antRenderer) antRenderer.setBlend(motion.weights, motion.hour);
    syncClockUI(motion.hour);
  }

  function drawScene() {
    if (skyRenderer) skyRenderer.render(0, pointer);
    drawAnt(0);
  }

  function scheduleDraw() {
    if (frame || pendingDraw) return;
    pendingDraw = requestAnimationFrame(function () {
      pendingDraw = 0;
      applyLighting();
      drawScene();
    });
  }

  function updateTime(options) {
    options = options || {};
    var targetHour = manualHour !== null ? manualHour : currentLocalHour(new Date());
    var immediate = Boolean(options.immediate) || paused || !visible || document.hidden || !initialized || !skyRenderer;
    initialized = true;
    motion.setHour(targetHour, immediate, { shortestPath: options.shortestPath !== false });
    if (options.coalesce) {
      applyLighting();
      scheduleDraw();
      return;
    }
    applyLighting();
    drawScene();
  }

  if (dial) {
    dial.addEventListener("pointerdown", function (event) {
      if (event.button && event.button !== 0) return;
      isDragging = true;
      dial.classList.add("is-dragging");
      if (dial.setPointerCapture) dial.setPointerCapture(event.pointerId);
      manualHour = pointerToHour(event);
      updateTime({ immediate: paused, shortestPath: true, coalesce: !paused });
    });

    dial.addEventListener("pointermove", function (event) {
      if (!isDragging) return;
      manualHour = pointerToHour(event);
      updateTime({ immediate: true, shortestPath: true, coalesce: true });
    });

    var endDialDrag = function (event) {
      if (!isDragging) return;
      isDragging = false;
      dial.classList.remove("is-dragging");
      if (event && dial.hasPointerCapture && dial.hasPointerCapture(event.pointerId)) {
        dial.releasePointerCapture(event.pointerId);
      }
    };
    dial.addEventListener("pointerup", endDialDrag);
    dial.addEventListener("pointercancel", endDialDrag);

    // Wheel over the circular dial steps smoothly around the 24h loop
    dial.addEventListener("wheel", function (event) {
      event.preventDefault();
      var base = manualHour !== null ? manualHour : motion.hour;
      var step = (event.deltaY > 0 ? 1 : -1) * 0.35;
      manualHour = normalizeHour(base + step);
      updateTime({ immediate: paused, shortestPath: true });
    }, { passive: false });

    // Keyboard navigation wraps seamlessly across midnight
    dial.addEventListener("keydown", function (event) {
      var base = manualHour !== null ? manualHour : motion.hour;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault();
        manualHour = normalizeHour(base + 0.5);
        updateTime({ immediate: paused, shortestPath: true });
      } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault();
        manualHour = normalizeHour(base - 0.5);
        updateTime({ immediate: paused, shortestPath: true });
      } else if (event.key === "Home") {
        event.preventDefault();
        manualHour = null;
        updateTime({ shortestPath: true });
      }
    });
  }

  if (reset) {
    reset.addEventListener("click", function () {
      manualHour = null;
      updateTime({ shortestPath: true });
    });
  }

  function syncMotion() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    var stopped = paused || !visible || document.hidden;
    hero.dataset.skyPaused = String(stopped);
    if (stopped) {
      motion.release(true);
      if (motion.transitioning) { motion.finish(); applyLighting(); }
      drawScene();
    }
    if (!stopped) frame = requestAnimationFrame(animate);
  }

  reduced.addEventListener("change", function () {
    paused = reduced.matches;
    motion.release(true);
    syncMotion();
  });

  function drawAnt(dt) {
    if (!antRenderer) return;
    antButton.hidden = ant.state === "away";
    antCanvas.hidden = false;
    var focused = ant.state !== "away" && (hovered || keyboard || ant.reacting);
    antButton.dataset.antState = ant.state;
    var position = antRenderer.render(ant, focused, dt);
    antButton.style.transform = "translate3d(" + (position.x - 40).toFixed(2) + "px," + (position.y - 40).toFixed(2) + "px,0)";
  }
  function updateAttention() {
    if (!ant) return;
    ant.setAttention(hovered || keyboard);
    drawAnt();
  }
  antButton.addEventListener("pointerenter", function (event) {
    if (event.pointerType !== "touch") hovered = true;
    updateAttention();
  });
  antButton.addEventListener("pointerleave", function () { hovered = false; updateAttention(); });
  antButton.addEventListener("focus", function () { keyboard = antButton.matches(":focus-visible"); updateAttention(); });
  antButton.addEventListener("blur", function () { keyboard = false; updateAttention(); });
  antButton.addEventListener("click", function () {
    if (!ant) return;
    if (paused) {
      antAnnouncement.textContent = "The ant is resting while reduced motion is enabled.";
    } else {
      ant.react();
      antAnnouncement.textContent = "The ant startles and scurries away.";
    }
    drawAnt();
  });
  if (paused && ant) ant.showResting();
  antCanvas.addEventListener("webglcontextlost", function () {
    antButton.hidden = antCanvas.hidden = true;
    antRenderer = ant = null;
    hero.dataset.antRenderer = "unavailable";
  });
  skyCanvas.addEventListener("webglcontextlost", function () {
    skyCanvas.hidden = true;
    hero.dataset.skyRenderer = "gradient";
    skyRenderer = null;
    motion.finish();
    applyLighting();
    drawAnt(0);
  });

  function animate(now) {
    frame = 0;
    if (paused || !visible || document.hidden) return;
    if (previous && now - previous < 32) { frame = requestAnimationFrame(animate); return; }
    var dt = previous ? Math.min((now - previous) / 1000, .06) : .033;
    previous = now;
    if (motion.step(dt)) applyLighting();
    if (skyRenderer) skyRenderer.render(dt, pointer);
    if (antRenderer) ant.tick(dt);
    drawAnt(dt);
    frame = requestAnimationFrame(animate);
  }
  hero.addEventListener("pointermove", function (event) {
    if (paused || !visible || event.pointerType === "touch") return;
    var rect = hero.getBoundingClientRect();
    if (rect.width && rect.height) motion.move((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1);
  }, { passive: true });
  hero.addEventListener("pointerleave", function () { motion.release(); });
  window.addEventListener("blur", function () { motion.release(); });

  function resize() {
    if (!hero.clientWidth || !hero.clientHeight) return;
    var width = hero.clientWidth, height = hero.clientHeight;
    var frameRect = hero.getBoundingClientRect();
    if (skyRenderer) {
      var regions = Array.from(hero.querySelectorAll(".home-eyebrow, .home-name, .home-hero-thesis, .home-position, .home-bio, .home-profile-links, .home-portrait-caption, [data-sky-controls]"))
        .filter(function (element) { return element.textContent.trim() && element.clientHeight; })
        .map(function (element) {
          var range = document.createRange(); range.selectNodeContents(element);
          var r = range.getBoundingClientRect();
          return { left: r.left - frameRect.left, top: r.top - frameRect.top,
            right: r.right - frameRect.left, bottom: r.bottom - frameRect.top };
        });
      var portraitElement = hero.querySelector(".home-portrait");
      var portraitTop = portraitElement && portraitElement.clientHeight ? portraitElement.getBoundingClientRect().top - frameRect.top : 260;
      skyRenderer.resize(width, height, regions, portraitTop, window.innerHeight);
      skyRenderer.render(0, pointer);
    }
    if (antRenderer) antRenderer.resize(width, height);
    if (ant) ant.resizeSurface();
    drawAnt();
  }
  if ("ResizeObserver" in window) {
    var layoutObserver = new ResizeObserver(resize);
    layoutObserver.observe(hero); layoutObserver.observe(copy);
  } else window.addEventListener("resize", resize);
  if ("IntersectionObserver" in window) new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; syncMotion(); }).observe(hero);
  else visible = true;
  document.addEventListener("visibilitychange", function () { if (manualHour === null) updateTime(); syncMotion(); });
  window.addEventListener("pageshow", function () { visible = hero.getBoundingClientRect().bottom > 0; if (manualHour === null) updateTime(); syncMotion(); });
  window.addEventListener("pagehide", function () { visible = false; syncMotion(); });
  controls.hidden = false;
  hero.dataset.skyRenderer = skyRenderer ? "procedural" : "gradient";
  hero.dataset.antRenderer = antRenderer ? "three-webgl" : "unavailable";
  resize();
  updateTime({ immediate: true });
  syncMotion();
  setInterval(function () { if (manualHour === null) updateTime(); }, 15000);
}());
