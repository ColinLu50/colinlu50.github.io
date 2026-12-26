(function () {
  "use strict";

  // Keep the sky flush with the fixed navbar, including font changes and the
  // expanded mobile menu. CSS supplies the normal height before JS arrives.
  var navbar = document.querySelector(".navbar");
  function syncNavbarHeight() {
    var height = navbar.getBoundingClientRect().height;
    if (height) document.body.style.setProperty("--home-nav-height", height + "px");
  }
  if (navbar) {
    syncNavbarHeight();
    if ("ResizeObserver" in window) {
      var navbarObserver = new ResizeObserver(syncNavbarHeight);
      navbarObserver.observe(navbar);
    } else window.addEventListener("resize", syncNavbarHeight, { passive: true });
  }

  var motionQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduceMotion = motionQuery && motionQuery.matches;

  function setupNavbarAtmosphere() {
    var page = document.querySelector(".home-page");
    if (!navbar || !page) return;
    var frame = 0;

    function sync() {
      frame = 0;
      if (page.classList.contains("is-classic")) {
        navbar.classList.remove("is-nav-scrolled");
        navbar.style.removeProperty("--scroll-progress");
        navbar.style.removeProperty("--scroll-progress-opacity");
        return;
      }
      var y = window.scrollY || 0;
      var scrolled = y > 14;
      navbar.classList.toggle("is-nav-scrolled", scrolled);
      var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var progress = Math.max(0, Math.min(1, y / maxScroll));
      navbar.style.setProperty("--scroll-progress", progress.toFixed(4));
      navbar.style.setProperty("--scroll-progress-opacity", scrolled ? "1" : "0");
    }

    function schedule() {
      if (frame) return;
      frame = window.requestAnimationFrame(sync);
    }

    document.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("pageshow", sync);
    new MutationObserver(sync).observe(page, { attributeFilter: ["class"] });
    sync();
  }
  setupNavbarAtmosphere();

  // Zero-rebound directional magnetic settle for full-screen desktop sections:
  // Never snaps backward against your scroll direction; only gently completes
  // a transition forward once you have clearly scrolled well into the next screen.
  function setupDirectionalSettle() {
    var page = document.querySelector(".home-page");
    if (!page || reduceMotion) return;
    var sections = Array.prototype.slice.call(
      page.querySelectorAll(".home-hero, .home-journey, .home-news, .home-publications")
    );
    if (sections.length < 2) return;

    var lastY = window.scrollY || 0;
    var lastDir = 0;
    var idleTimer = 0;
    var settling = false;
    var settleEndAt = 0;

    function navOffset() {
      return navbar ? Math.round(navbar.getBoundingClientRect().height) : 57;
    }

    function sectionAnchor(el, idx) {
      if (idx === 0) return 0;
      return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - navOffset()));
    }

    function cancelSettle() {
      clearTimeout(idleTimer);
      settling = false;
    }

    function trySettle() {
      if (page.classList.contains("is-classic")) return;
      if (window.innerWidth < 992 || window.innerHeight < 720) return;
      if (motionQuery && motionQuery.matches) return;
      if (!lastDir) return;

      var y = window.scrollY || 0;
      var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (y <= 2 || y >= maxScroll - 2) return;

      var anchors = sections.map(sectionAnchor);
      var vh = window.innerHeight;
      var maxDist = vh * 0.44;
      var best = null;
      var bestDist = Infinity;

      for (var i = 0; i < anchors.length; i++) {
        var delta = anchors[i] - y;
        // Strictly same direction as user's scroll — NEVER rebound backward!
        if (lastDir > 0 && (delta <= 6 || delta > maxDist)) continue;
        if (lastDir < 0 && (delta >= -6 || -delta > maxDist)) continue;
        var abs = Math.abs(delta);
        if (abs < bestDist) {
          bestDist = abs;
          best = anchors[i];
        }
      }

      if (best === null) return;
      settling = true;
      settleEndAt = Date.now() + 650;
      window.scrollTo({ top: best, behavior: "smooth" });
    }

    window.addEventListener("wheel", function () { cancelSettle(); }, { passive: true });
    window.addEventListener("touchstart", function () { cancelSettle(); }, { passive: true });
    window.addEventListener("keydown", function () { cancelSettle(); }, { passive: true });

    window.addEventListener("scroll", function () {
      var y = window.scrollY || 0;
      var dy = y - lastY;
      lastY = y;
      if (settling) {
        if (Date.now() > settleEndAt) settling = false;
        return;
      }
      if (Math.abs(dy) >= 2) lastDir = dy > 0 ? 1 : -1;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(trySettle, 160);
    }, { passive: true });
  }
  setupDirectionalSettle();

  function setupTitleMorph() {
    var page = document.querySelector(".home-page");
    var scene = page && page.querySelector("[data-sky-scene]");
    var primary = scene && scene.querySelector(".home-name-primary");
    var brand = navbar && navbar.querySelector(".navbar-brand");
    var target = brand && brand.querySelector("strong");
    if (!primary || !target) return;

    var secondary = scene.querySelector(".home-name-secondary");
    var morph = document.createElement("span");
    morph.className = "home-title-morph";
    morph.textContent = primary.textContent;
    morph.setAttribute("aria-hidden", "true");
    morph.hidden = true;
    document.body.appendChild(morph);

    var geometry, titleColor, brandColor;
    var frame = 0;
    var lastScroll = -1;

    function smoothstep(t) {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    }

    function render() {
      var g = geometry;
      if (!g) return;
      var scroll = Math.max(0, Math.min(window.scrollY, g.dockScroll));
      if (scroll === lastScroll) return;
      lastScroll = scroll;

      if (g.reduced) {
        // Crossfade while the original line passes beneath the bar.
        var fade = smoothstep(1 + (scroll - g.dockScroll) / g.height);
        brand.classList.toggle("is-brand-docked", fade > 0);
        brand.style.setProperty("--brand-opacity", fade);
        primary.style.opacity = 1 - fade;
        if (secondary) secondary.style.opacity = 1 - fade;
        return;
      }

      var arriveProgress = Math.min(1, scroll / g.arriveScroll);
      var settled = scroll >= g.dockScroll;
      var handoff = settled ? 1
        : scroll <= g.arriveScroll ? 0
        : smoothstep((scroll - g.arriveScroll) / g.settleScroll);

      primary.style.opacity = scroll > 0 ? 0 : 1;
      if (secondary) secondary.style.opacity = 1 - smoothstep(arriveProgress / .35);
      brand.classList.toggle("is-brand-docked", handoff > 0);
      brand.style.setProperty("--brand-opacity", handoff);

      morph.hidden = scroll === 0 || settled;
      if (morph.hidden) return;

      // Follow the line of text at scroll speed, decelerate cleanly onto the
      // native brand rect, then crossfade in-place with zero spatial offset.
      var t = smoothstep(arriveProgress);
      var scale = 1 + (g.scale - 1) * t;
      var x = g.left + (g.dockLeft - g.left) * t;
      var remaining = Math.max(0, g.arriveScroll - scroll);
      var center = g.dockCenter + (remaining > 2 * g.brake
        ? remaining - g.brake : remaining * remaining / (4 * g.brake));
      var height = g.height * scale;
      var y = center - height / 2;
      morph.style.letterSpacing = (g.fromTracking + (g.toTracking - g.fromTracking) * t).toFixed(4) + "em";
      morph.style.opacity = (1 - handoff).toFixed(4);
      morph.style.transform = "translate3d(" + x + "px," + y + "px,0) scale(" + scale + ")";

      // Retain contrast against a night sky until the letters cross the glass.
      var ink = handoff > 0 ? 1 : .2 * t + .8 * smoothstep((g.navBottom - y) / height);
      morph.style.color = titleColor === brandColor ? titleColor :
        "color-mix(in srgb, " + titleColor + ", " + brandColor + " " + ink * 100 + "%)";
    }

    function syncColors() {
      titleColor = getComputedStyle(primary).color;
      brandColor = getComputedStyle(target).color;
      lastScroll = -1;
      render();
    }

    function measure() {
      if (page.classList.contains("is-classic")) {
        geometry = null;
        morph.hidden = true;
        brand.classList.remove("is-brand-docked");
        brand.style.removeProperty("--brand-opacity");
        brand.removeAttribute("href");
        return;
      }

      var source = primary.getBoundingClientRect();
      if (!source.width || !source.height) return;
      var top = source.top + window.scrollY;
      var primaryStyle = getComputedStyle(primary);
      var fromTracking = -0.048;
      var toTracking = -0.042;
      morph.style.fontSize = primaryStyle.fontSize;
      brand.setAttribute("href", "#top");

      var wasHidden = morph.hidden;
      morph.style.visibility = "hidden";
      morph.style.transform = "none";
      morph.style.letterSpacing = toTracking + "em";
      morph.hidden = false;
      var endWidth = morph.getBoundingClientRect().width || source.width;
      morph.hidden = wasHidden;
      morph.style.visibility = "";

      var dock = target.getBoundingClientRect();
      var navBottom = navbar.getBoundingClientRect().bottom;
      var dockCenter = dock.top + dock.height / 2;
      var brake = source.height * .32;
      var reduced = motionQuery && motionQuery.matches;
      if (reduced) morph.hidden = true;
      var arriveScroll = Math.max(1, reduced
        ? top + source.height - navBottom
        : top + source.height / 2 - dockCenter + brake);
      var settleScroll = reduced ? 0 : 18;
      geometry = {
        left: source.left,
        height: source.height,
        scale: dock.width / endWidth,
        fromTracking: fromTracking,
        toTracking: toTracking,
        dockLeft: dock.left,
        dockCenter: dockCenter,
        navBottom: navBottom,
        brake: brake,
        reduced: reduced,
        arriveScroll: arriveScroll,
        settleScroll: settleScroll,
        dockScroll: arriveScroll + settleScroll
      };
      syncColors();
    }

    document.addEventListener("scroll", function () {
      if (frame || !geometry) return;
      frame = window.requestAnimationFrame(function () {
        frame = 0;
        render();
      });
    }, { passive: true });

    new MutationObserver(measure).observe(page, { attributeFilter: ["class"] });
    new MutationObserver(syncColors).observe(scene, { attributeFilter: ["data-sky-theme"] });
    if ("ResizeObserver" in window) {
      var observer = new ResizeObserver(measure);
      [navbar, scene, primary, primary.closest(".home-hero-copy")].forEach(function (node) {
        observer.observe(node);
      });
    }
    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("pageshow", measure);
    if (motionQuery && motionQuery.addEventListener) motionQuery.addEventListener("change", measure);
    if (document.fonts) document.fonts.ready.then(measure);
    measure();
  }
  setupTitleMorph();

  var newsBrowser = document.querySelector("[data-news-browser]");
  var newsStage = newsBrowser ? newsBrowser.querySelector("[data-news-stage]") : null;
  var newsTabs = newsBrowser ? Array.prototype.slice.call(newsBrowser.querySelectorAll("[data-news-year]")) : [];
  var newsPanels = newsBrowser ? Array.prototype.slice.call(newsBrowser.querySelectorAll("[data-news-panel]")) : [];
  var newsDecks = newsBrowser ? Array.prototype.slice.call(newsBrowser.querySelectorAll("[data-news-deck]")) : [];
  var newsRail = newsBrowser ? newsBrowser.querySelector("[data-news-rail]") : null;
  var newsThumb = newsBrowser ? newsBrowser.querySelector("[data-news-thumb]") : null;

  function updateNewsAperture(deck) {
    if (!deck || !newsStage) return;
    var panel = deck.closest("[data-news-panel]");
    if (!panel || panel.hidden) return;

    var maxScroll = Math.max(0, deck.scrollHeight - deck.clientHeight);
    var scrollable = maxScroll > 6;
    var scrollTop = deck.scrollTop;
    var progress = scrollable ? Math.max(0, Math.min(1, scrollTop / maxScroll)) : 0;
    var visibleRatio = deck.scrollHeight ? Math.min(1, deck.clientHeight / deck.scrollHeight) : 1;

    newsStage.classList.toggle("has-top-fade", scrollable && scrollTop > 10);
    newsStage.classList.toggle("has-bottom-fade", scrollable && scrollTop < maxScroll - 10);

    if (newsRail && newsThumb) {
      newsRail.hidden = !scrollable;
      if (scrollable) {
        var thumbPct = Math.max(16, visibleRatio * 100);
        var trackH = newsRail.clientHeight || 1;
        var thumbH = trackH * (thumbPct / 100);
        var travel = Math.max(0, trackH - thumbH) * progress;
        newsThumb.style.height = thumbPct.toFixed(2) + "%";
        newsThumb.style.transform = "translate3d(0," + travel.toFixed(1) + "px,0)";
      }
    }

    // Scroll-driven focus depth: rows entering/exiting the aperture soften and scale subtly
    var items = Array.prototype.slice.call(deck.querySelectorAll("[data-news-item]"));
    var viewH = deck.clientHeight || 1;
    items.forEach(function (item) {
      if (!scrollable || reduceMotion) {
        item.style.setProperty("--row-opacity", "1");
        item.style.setProperty("--row-scale", "1");
        return;
      }
      var top = item.offsetTop - scrollTop;
      var center = top + item.offsetHeight * .5;
      var topFade = Math.max(0, Math.min(1, (center + 16) / 68));
      var botFade = Math.max(0, Math.min(1, (viewH - center + 16) / 86));
      var focus = Math.min(topFade, botFade);
      var opacity = 0.34 + focus * 0.66;
      var scale = 0.978 + focus * 0.022;
      item.style.setProperty("--row-opacity", opacity.toFixed(3));
      item.style.setProperty("--row-scale", scale.toFixed(4));
    });
  }

  function selectNewsYear(year, moveFocus) {
    newsTabs.forEach(function (tab) {
      var selected = tab.getAttribute("data-news-year") === year;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.setAttribute("tabindex", selected ? "0" : "-1");
      if (selected && moveFocus) tab.focus();
    });

    newsPanels.forEach(function (panel) {
      var selected = panel.getAttribute("data-news-panel") === year;
      panel.hidden = !selected;
      panel.classList.toggle("is-active", selected);
      if (selected) {
        var deck = panel.querySelector("[data-news-deck]");
        if (deck) {
          deck.scrollTop = 0;
          if (!reduceMotion) {
            Array.prototype.slice.call(deck.querySelectorAll("[data-news-item]")).forEach(function (item, idx) {
              item.classList.remove("is-entering");
              void item.offsetWidth;
              item.style.animationDelay = Math.min(idx, 5) * 28 + "ms";
              item.classList.add("is-entering");
            });
          }
          window.requestAnimationFrame(function () { updateNewsAperture(deck); });
        }
      }
    });
  }

  newsTabs.forEach(function (tab, index) {
    tab.addEventListener("click", function () {
      selectNewsYear(tab.getAttribute("data-news-year"), false);
    });

    tab.addEventListener("keydown", function (event) {
      var nextIndex = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % newsTabs.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + newsTabs.length) % newsTabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = newsTabs.length - 1;
      if (nextIndex === index) return;
      event.preventDefault();
      selectNewsYear(newsTabs[nextIndex].getAttribute("data-news-year"), true);
    });
  });

  newsDecks.forEach(function (deck) {
    var scrollFrame = 0;
    deck.addEventListener("scroll", function () {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(function () {
        updateNewsAperture(deck);
        scrollFrame = 0;
      });
    }, { passive: true });

    if ("ResizeObserver" in window) {
      new ResizeObserver(function () { updateNewsAperture(deck); }).observe(deck);
    }
  });

  if (newsPanels.length) {
    window.requestAnimationFrame(function () {
      var firstDeck = newsPanels[0].querySelector("[data-news-deck]");
      if (firstDeck) updateNewsAperture(firstDeck);
    });
  }
  var revealElements = document.querySelectorAll(".home-reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealElements.forEach(function (element) { revealObserver.observe(element); });
  } else {
    revealElements.forEach(function (element) { element.classList.add("is-visible"); });
  }

  // Editorial Monitor ("TV") + Silent Scrollable Research Cards Aperture (focus-only animation playback).
  var researchTheater = document.querySelector("[data-research-theater]");
  if (researchTheater) {
    var tvBezel = researchTheater.querySelector(".home-research-tv-bezel");
    if (tvBezel && !reduceMotion) {
      tvBezel.addEventListener("pointermove", function (event) {
        if (event.pointerType === "touch") return;
        var rect = tvBezel.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        tvBezel.style.setProperty("--gx", ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + "%");
        tvBezel.style.setProperty("--gy", ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + "%");
      }, { passive: true });
    }
    var tvSlides = Array.prototype.slice.call(researchTheater.querySelectorAll("[data-research-slide]"));
    var cardsStage = researchTheater.querySelector("[data-research-cards-stage]");
    var cardsList = researchTheater.querySelector("[data-research-cards]");
    var paperCards = cardsList ? Array.prototype.slice.call(cardsList.querySelectorAll("[data-research-card]")) : [];
    var researchDots = Array.prototype.slice.call(researchTheater.querySelectorAll("[data-research-dot]"));

    if (tvSlides.length && paperCards.length && cardsList) {
      var totalPapers = paperCards.length;
      var activePaper = 0;
      var manualLockUntil = 0;

      var syncCardStep = function () {
        if (window.innerWidth <= 991) return;
        var maxH = 0;
        paperCards.forEach(function (card) {
          maxH = Math.max(maxH, card.offsetHeight || 0);
        });
        if (maxH > 0) {
          // Leave clean optical breathing room between center card and upper/lower peeks
          cardsList.style.setProperty("--card-step", Math.round(maxH + 16) + "px");
        }
      };

      var setActivePaper = function (idx, scrollIntoView) {
        activePaper = Math.max(0, Math.min(totalPapers - 1, idx));
        var isRow = window.innerWidth <= 991;

        paperCards.forEach(function (card, i) {
          var d = i - activePaper;
          var on = d === 0;
          var adjacent = Math.abs(d) === 1;

          card.style.setProperty("--card-offset", String(d));
          card.classList.toggle("is-active", on);
          card.classList.toggle("is-adjacent", adjacent);
          card.setAttribute("aria-selected", on ? "true" : "false");
        });

        researchDots.forEach(function (dot, i) {
          var on = i === activePaper;
          dot.classList.toggle("is-active", on);
          dot.setAttribute("aria-selected", on ? "true" : "false");
        });

        tvSlides.forEach(function (slide, i) {
          var on = i === activePaper;
          slide.classList.toggle("is-active", on);
          slide.setAttribute("data-research-focused", on ? "true" : "false");
          var vp = slide.querySelector(".research-demo-viewport");
          if (vp && vp.__researchVisual && typeof vp.__researchVisual.setFocus === "function") {
            vp.__researchVisual.setFocus(on);
          }
        });

        if (isRow && scrollIntoView && paperCards[activePaper]) {
          manualLockUntil = Date.now() + 480;
          paperCards[activePaper].scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "nearest",
            inline: "center"
          });
        }
      };

      // Gesture-latched wheel & trackpad stepping:
      // Absorbs macOS/smooth-wheel kinetic inertia tails so 1 flick or 1 wheel notch
      // always advances strictly 1 card, while a fresh flick or direction reversal stays crisp.
      var wheelAccum = 0;
      var gestureLocked = false;
      var lockedDir = 0;
      var tailFloor = Infinity;
      var lastStepAt = 0;
      var wheelIdleTimer = 0;
      var wheelTarget = cardsStage || cardsList;

      var unlockGesture = function () {
        gestureLocked = false;
        lockedDir = 0;
        tailFloor = Infinity;
        wheelAccum = 0;
      };

      wheelTarget.addEventListener("wheel", function (event) {
        if (window.innerWidth <= 991 || totalPapers < 2) return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

        var rawDelta = event.deltaMode === 1 ? event.deltaY * 28 : event.deltaMode === 2 ? event.deltaY * 120 : event.deltaY;
        var absDelta = Math.abs(rawDelta);
        if (absDelta < 0.5) return;

        var dir = rawDelta > 0 ? 1 : -1;
        var now = Date.now();
        clearTimeout(wheelIdleTimer);
        wheelIdleTimer = setTimeout(unlockGesture, 180);

        // At start/end boundaries: absorb leftover inertia from the just-finished step,
        // then let subsequent scrolls pass naturally back to the page.
        var atStart = activePaper === 0 && dir < 0;
        var atEnd = activePaper === totalPapers - 1 && dir > 0;
        if (atStart || atEnd) {
          if (gestureLocked) {
            event.preventDefault();
            tailFloor = Math.min(tailFloor, absDelta);
          }
          wheelAccum = 0;
          return;
        }

        event.preventDefault();

        if (gestureLocked) {
          var elapsed = now - lastStepAt;
          // Detect an intentional new gesture mid-tail: direction reversal, or a sharp
          // re-acceleration spike after kinetic deceleration (real macOS inertia only decays).
          var reversed = dir !== lockedDir && elapsed >= 140 && absDelta >= 12;
          var reaccelerated = dir === lockedDir && elapsed >= 380 && absDelta >= 24 && absDelta > tailFloor * 1.65 + 10;
          if (!reversed && !reaccelerated) {
            tailFloor = Math.min(tailFloor, absDelta);
            return;
          }
          unlockGesture();
        }

        if (wheelAccum !== 0 && (wheelAccum > 0 ? 1 : -1) !== dir) {
          wheelAccum = 0;
        }
        wheelAccum += rawDelta;

        if (Math.abs(wheelAccum) >= 36) {
          var step = wheelAccum > 0 ? 1 : -1;
          wheelAccum = 0;
          gestureLocked = true;
          lockedDir = step;
          tailFloor = absDelta;
          lastStepAt = now;
          setActivePaper(activePaper + step, false);
        }
      }, { passive: false });

      // Touch swipe support on desktop touchscreens (non-looping)
      var touchStartY = null;
      cardsList.addEventListener("touchstart", function (event) {
        if (window.innerWidth <= 991 || !event.touches.length) return;
        touchStartY = event.touches[0].clientY;
      }, { passive: true });
      cardsList.addEventListener("touchend", function (event) {
        if (window.innerWidth <= 991 || touchStartY === null || !event.changedTouches.length) return;
        var dy = touchStartY - event.changedTouches[0].clientY;
        touchStartY = null;
        if (Math.abs(dy) >= 28) setActivePaper(activePaper + (dy > 0 ? 1 : -1), false);
      }, { passive: true });

      paperCards.forEach(function (card, idx) {
        card.addEventListener("click", function (event) {
          if (idx === activePaper && event.target.closest("a")) return;
          if (idx !== activePaper) event.preventDefault();
          setActivePaper(idx, true);
        });
      });

      researchDots.forEach(function (dot, idx) {
        dot.addEventListener("click", function () {
          setActivePaper(idx, true);
        });
      });

      cardsList.addEventListener("keydown", function (event) {
        if (event.key === "ArrowDown" || event.key === "ArrowRight") {
          event.preventDefault();
          setActivePaper(activePaper + 1, true);
        } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
          event.preventDefault();
          setActivePaper(activePaper - 1, true);
        } else if (event.key === "Home") {
          event.preventDefault();
          setActivePaper(0, true);
        } else if (event.key === "End") {
          event.preventDefault();
          setActivePaper(totalPapers - 1, true);
        }
      });

      // Mobile horizontal carousel center-snap tracking
      var cardsFrame = 0;
      var syncMobileScroll = function () {
        if (window.innerWidth > 991 || Date.now() < manualLockUntil) return;
        var center = cardsList.scrollLeft + cardsList.clientWidth * .5;
        var best = activePaper, bestDist = Infinity;
        paperCards.forEach(function (card, i) {
          var cardCenter = card.offsetLeft + card.offsetWidth * .5;
          var dist = Math.abs(cardCenter - center);
          if (dist < bestDist) { bestDist = dist; best = i; }
        });
        if (best !== activePaper) setActivePaper(best, false);
      };

      cardsList.addEventListener("scroll", function () {
        if (window.innerWidth > 991 || cardsFrame) return;
        cardsFrame = window.requestAnimationFrame(function () {
          syncMobileScroll();
          cardsFrame = 0;
        });
      }, { passive: true });

      if ("ResizeObserver" in window) {
        new ResizeObserver(syncCardStep).observe(cardsList);
      } else {
        window.addEventListener("resize", syncCardStep, { passive: true });
      }

      syncCardStep();
      setActivePaper(0, false);
      window.requestAnimationFrame(syncCardStep);
    }
  }
}());
