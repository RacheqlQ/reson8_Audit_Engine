const doc = globalThis.document;
const win = globalThis.window;
const root = doc?.documentElement;

if (root) root.classList.add("js");

export function magneticOffset(pointerX, pointerY, rect, radius = 80, strength = 0.25, maxOffset = 8) {
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const dx = pointerX - centerX;
  const dy = pointerY - centerY;
  const distance = Math.hypot(dx, dy);

  if (distance >= radius || radius <= 0) return { x: 0, y: 0 };

  const limit = (value) => Math.max(-maxOffset, Math.min(maxOffset, value));
  return {
    x: limit(dx * strength),
    y: limit(dy * strength),
  };
}

export function pointerEffectsAllowed({ hover = false, pointer = "coarse", reducedMotion = false } = {}) {
  return hover && pointer === "fine" && !reducedMotion;
}

export function shouldStartReveal({ isBelowFold = false, reducedMotion = false } = {}) {
  return isBelowFold && !reducedMotion;
}

export function dropdownKeyAction(key, activeIndex, itemCount) {
  if (itemCount < 1) return null;
  if (key === "Escape") return { type: "close-focus-trigger" };
  if (key === "Tab") return { type: "close" };
  if (key === "Home") return { type: "focus", index: 0 };
  if (key === "End") return { type: "focus", index: itemCount - 1 };
  if (key === "ArrowDown") return { type: "focus", index: (activeIndex + 1 + itemCount) % itemCount };
  if (key === "ArrowUp") return { type: "focus", index: (activeIndex - 1 + itemCount) % itemCount };
  return null;
}

function safeInit(initializer) {
  try {
    initializer();
  } catch {
    // A UI effect should never stop the intake app if its own setup fails.
  }
}

function reducedMotion() {
  return Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function pointerMotionAllowed() {
  return pointerEffectsAllowed({
    hover: Boolean(win?.matchMedia?.("(hover: hover)").matches),
    pointer: win?.matchMedia?.("(pointer: fine)").matches ? "fine" : "coarse",
    reducedMotion: reducedMotion(),
  });
}

function initStickyNavigation() {
  const rail = doc.querySelector("[data-sticky-nav]");
  const nav = rail?.querySelector(".nav");
  if (!rail || !nav) return;

  const shell = rail.closest(".app-shell");
  const toggle = doc.querySelector("#sidebarToggle");
  const mobile = win.matchMedia("(max-width: 900px)");
  let lastY = win.scrollY;
  let frame = 0;
  let anchorFocusUntil = 0;

  const updateOffset = () => {
    const offset = mobile.matches ? Math.ceil(rail.getBoundingClientRect().height) + 8 : 0;
    root.style.setProperty("--sticky-nav-offset", `${offset}px`);
  };

  const setCollapsed = (collapsed, persist = true) => {
    rail.classList.toggle("is-collapsed", collapsed);
    shell?.classList.toggle("sidebar-collapsed", collapsed);
    toggle?.setAttribute("aria-expanded", String(!collapsed));
    toggle?.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
    if (toggle) {
      toggle.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
      const icon = toggle.querySelector("span");
      if (icon) icon.textContent = collapsed ? "›" : "‹";
    }
    updateOffset();
    if (persist) {
      try { win.localStorage.setItem("reson8.sidebar-collapsed.v1", String(collapsed)); } catch { /* storage can be disabled */ }
    }
  };

  try {
    if (win.localStorage.getItem("reson8.sidebar-collapsed.v1") === "true") setCollapsed(true, false);
  } catch { /* storage can be disabled */ }
  toggle?.addEventListener("click", () => setCollapsed(!rail.classList.contains("is-collapsed")));

  const onScroll = () => {
    if (frame) return;
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      const y = Math.max(0, win.scrollY);
      const delta = y - lastY;
      const hashTarget = win.location.hash ? doc.getElementById(win.location.hash.slice(1)) : null;
      const preserveNavForAnchor = Date.now() <= anchorFocusUntil || hashTarget === doc.activeElement;
      rail.classList.toggle("is-compact", y > 40);

      if (y <= 40 || delta < -3) {
        rail.classList.remove("is-hidden");
      } else if (mobile.matches && y > 220 && delta > 3 && !preserveNavForAnchor && !nav.contains(doc.activeElement)) {
        rail.classList.add("is-hidden");
      }

      lastY = y;
      updateOffset();
    });
  };

  updateOffset();
  win.addEventListener("scroll", onScroll, { passive: true });
  win.addEventListener("resize", updateOffset, { passive: true });
  mobile.addEventListener?.("change", updateOffset);
  if ("ResizeObserver" in win) new win.ResizeObserver(updateOffset).observe(rail);

  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const targets = links
    .map((link) => ({ link, target: doc.getElementById(decodeURIComponent(link.hash.slice(1))) }))
    .filter(({ target }) => target);

  const setActive = (activeLink) => {
    nav.querySelectorAll(".nav-item").forEach((item) => {
      item.classList.remove("active");
      item.removeAttribute("aria-current");
    });
    const trigger = activeLink.closest("[data-dropdown]")?.querySelector(".nav-disclosure-trigger");
    const current = trigger || activeLink;
    current.classList.add("active");
    current.setAttribute("aria-current", "location");
  };

  const syncActive = () => {
    if (!targets.length) return;
    const offset = mobile.matches ? rail.getBoundingClientRect().height + 12 : 28;
    const candidates = targets
      .map((entry) => ({ ...entry, rect: entry.target.getBoundingClientRect() }))
      .filter(({ rect }) => rect.bottom > offset && rect.top < win.innerHeight * 0.48)
      .sort((a, b) => b.rect.top - a.rect.top);
    const currentHash = win.location.hash;
    const hashMatch = targets.find(({ link }) => link.hash === currentHash);
    const selected = candidates[0] || hashMatch || targets[0];
    setActive(selected.link);
  };

  if ("IntersectionObserver" in win) {
    const observer = new win.IntersectionObserver(syncActive, { threshold: [0, 0.15, 0.5] });
    targets.forEach(({ target }) => observer.observe(target));
  }
  win.addEventListener("hashchange", syncActive);
  syncActive();

  doc.addEventListener("click", (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || !nav.contains(link) || event.defaultPrevented) return;
    const target = doc.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!target) return;

    anchorFocusUntil = Date.now() + 1600;
    rail.classList.remove("is-hidden");
  });
}

function placeDropdown(wrapper, trigger, menu) {
  if (win.matchMedia("(max-width: 900px)").matches) {
    menu.style.removeProperty("position");
    menu.style.removeProperty("top");
    menu.style.removeProperty("left");
    menu.style.removeProperty("max-height");
    return;
  }

  const triggerRect = trigger.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const gutter = 8;
  let left = triggerRect.left;
  if (left + menuRect.width > win.innerWidth - gutter) left = triggerRect.right - menuRect.width;
  left = Math.max(gutter, Math.min(left, win.innerWidth - menuRect.width - gutter));

  let top = triggerRect.bottom + 6;
  if (top + menuRect.height > win.innerHeight - gutter) top = triggerRect.top - menuRect.height - 6;
  top = Math.max(gutter, Math.min(top, win.innerHeight - menuRect.height - gutter));

  menu.style.position = "fixed";
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  menu.style.maxHeight = `calc(100vh - ${gutter * 2}px)`;
}

function initDropdowns() {
  const wrappers = [...doc.querySelectorAll("[data-dropdown]")];
  if (!wrappers.length) return;
  const hover = pointerMotionAllowed();

  for (const wrapper of wrappers) {
    const trigger = wrapper.querySelector("[aria-controls]");
    const menuId = trigger?.getAttribute("aria-controls");
    const menu = menuId ? doc.getElementById(menuId) : null;
    if (!trigger || !menu) continue;

    let hoverOpenTimer = 0;
    let hoverCloseTimer = 0;
    const items = () => [...menu.querySelectorAll('[role="menuitem"]')];

    const close = (returnFocus = false) => {
      win.clearTimeout(hoverOpenTimer);
      win.clearTimeout(hoverCloseTimer);
      trigger.setAttribute("aria-expanded", "false");
      menu.hidden = true;
      wrapper.classList.remove("is-open");
      menu.style.removeProperty("position");
      menu.style.removeProperty("top");
      menu.style.removeProperty("left");
      menu.style.removeProperty("max-height");
      if (returnFocus) win.requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
    };

    const open = (focusIndex = -1) => {
      win.clearTimeout(hoverCloseTimer);
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      wrapper.classList.add("is-open");
      placeDropdown(wrapper, trigger, menu);
      if (focusIndex >= 0) items()[focusIndex]?.focus();
    };

    trigger.addEventListener("click", () => {
      if (trigger.getAttribute("aria-expanded") === "true") close();
      else open();
    });

    const onKeyDown = (event, fromTrigger = false) => {
      if (fromTrigger && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End")) {
        event.preventDefault();
        const list = items();
        if (list.length) open(event.key === "ArrowUp" || event.key === "End" ? list.length - 1 : 0);
        return;
      }

      const list = items();
      const index = list.indexOf(doc.activeElement);
      const action = dropdownKeyAction(event.key, index, list.length);
      if (!action) return;
      if (action.type === "focus") {
        event.preventDefault();
        open(action.index);
      } else if (action.type === "close-focus-trigger") {
        event.preventDefault();
        close(true);
      } else {
        close(false);
      }

      root.classList.add("ui-keyboard-nav");
      root.classList.remove("ui-cursor-interactive", "ui-cursor-pressed");
    };

    trigger.addEventListener("keydown", (event) => onKeyDown(event, true));
    menu.addEventListener("keydown", (event) => onKeyDown(event));
    menu.addEventListener("click", (event) => {
      if (event.target.closest?.('[role="menuitem"]')) close(false);
    });
    wrapper.addEventListener("focusout", (event) => {
      if (!wrapper.contains(event.relatedTarget)) close();
    });

    if (hover) {
      wrapper.addEventListener("pointerenter", () => {
        win.clearTimeout(hoverCloseTimer);
        hoverOpenTimer = win.setTimeout(() => open(), 120);
      }, { passive: true });
      wrapper.addEventListener("pointerleave", () => {
        win.clearTimeout(hoverOpenTimer);
        hoverCloseTimer = win.setTimeout(() => close(), 120);
      }, { passive: true });
    }
  }

  doc.addEventListener("click", (event) => {
    wrappers.forEach((wrapper) => {
      if (!wrapper.contains(event.target)) {
        const trigger = wrapper.querySelector("[aria-controls]");
        if (trigger?.getAttribute("aria-expanded") === "true") {
          const menu = doc.getElementById(trigger.getAttribute("aria-controls"));
          if (menu) {
            trigger.setAttribute("aria-expanded", "false");
            menu.hidden = true;
            wrapper.classList.remove("is-open");
            menu.style.removeProperty("position");
            menu.style.removeProperty("top");
            menu.style.removeProperty("left");
            menu.style.removeProperty("max-height");
          }
        }
      }
    });
  });

  const closeAll = () => wrappers.forEach((wrapper) => {
    const trigger = wrapper.querySelector("[aria-controls]");
    const menu = trigger && doc.getElementById(trigger.getAttribute("aria-controls"));
    if (trigger && menu && trigger.getAttribute("aria-expanded") === "true") {
      trigger.setAttribute("aria-expanded", "false");
      menu.hidden = true;
      wrapper.classList.remove("is-open");
      menu.style.removeProperty("position");
      menu.style.removeProperty("top");
      menu.style.removeProperty("left");
      menu.style.removeProperty("max-height");
    }
  });
  win.addEventListener("hashchange", closeAll);
  win.addEventListener("popstate", closeAll);
  win.addEventListener("resize", () => wrappers.forEach((wrapper) => {
    const trigger = wrapper.querySelector("[aria-controls]");
    const menu = trigger && doc.getElementById(trigger.getAttribute("aria-controls"));
    if (trigger?.getAttribute("aria-expanded") === "true" && menu) placeDropdown(wrapper, trigger, menu);
  }), { passive: true });
  win.addEventListener("scroll", () => wrappers.forEach((wrapper) => {
    const trigger = wrapper.querySelector("[aria-controls]");
    const menu = trigger && doc.getElementById(trigger.getAttribute("aria-controls"));
    if (trigger?.getAttribute("aria-expanded") === "true" && menu && !win.matchMedia("(max-width: 900px)").matches) {
      placeDropdown(wrapper, trigger, menu);
    }
  }), { passive: true });
}

function initReveal() {
  const elements = [...doc.querySelectorAll("[data-reveal]")];
  if (!elements.length || reducedMotion() || !("IntersectionObserver" in win)) return;

  const groupCounts = new Map();
  const visibleEnough = win.innerHeight * 0.85;
  const candidates = elements.filter((element) => {
    const belowFold = element.getBoundingClientRect().top >= visibleEnough;
    if (!shouldStartReveal({ isBelowFold: belowFold, reducedMotion: false })) return false;
    const group = element.closest("[data-reveal-group]");
    const index = group ? (groupCounts.get(group) || 0) : 0;
    if (group) groupCounts.set(group, index + 1);
    element.style.setProperty("--reveal-delay", `${Math.min(index, 7) * 70}ms`);
    return true;
  });

  if (!candidates.length) return;
  const observer = new win.IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.15) return;
      entry.target.classList.add("is-revealed");
      entry.target.classList.remove("reveal-pending");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15 });
  candidates.forEach((element) => {
    element.classList.add("reveal-pending");
    try {
      observer.observe(element);
    } catch {
      element.classList.remove("reveal-pending");
      element.classList.add("is-revealed");
    }
  });
}

function initMagneticButtons() {
  if (!pointerMotionAllowed()) return;
  const elements = [...doc.querySelectorAll("[data-magnetic]")];

  for (const element of elements) {
    let rect = null;
    let latest = null;
    let frame = 0;
    let frozen = false;
    const writeOffset = () => {
      frame = 0;
      if (!latest || frozen || element.matches(":disabled")) return;
      const offset = magneticOffset(latest.clientX, latest.clientY, rect);
      element.style.setProperty("--magnetic-x", `${offset.x.toFixed(2)}px`);
      element.style.setProperty("--magnetic-y", `${offset.y.toFixed(2)}px`);
      element.classList.add("is-magnetic-active");
    };
    const queueOffset = (event) => {
      if (!pointerMotionAllowed() || element.matches(":disabled") || !rect) return;
      latest = event;
      if (!frame) frame = win.requestAnimationFrame(writeOffset);
    };

    element.addEventListener("pointerenter", (event) => {
      rect = element.getBoundingClientRect();
      frozen = false;
      queueOffset(event);
    }, { passive: true });
    element.addEventListener("pointermove", queueOffset, { passive: true });
    element.addEventListener("pointerdown", () => { frozen = true; }, { passive: true });
    element.addEventListener("pointerup", () => win.setTimeout(() => { frozen = false; }, 0), { passive: true });
    element.addEventListener("pointerleave", () => {
      frozen = false;
      latest = null;
      element.style.setProperty("--magnetic-x", "0px");
      element.style.setProperty("--magnetic-y", "0px");
      element.classList.remove("is-magnetic-active");
    }, { passive: true });
  }
}

function initTiltCards() {
  if (!pointerMotionAllowed()) return;
  const elements = [...doc.querySelectorAll("[data-tilt]")].filter((element) =>
    !element.matches("input,textarea,select,[contenteditable='true'],[draggable='true'],[data-drag-area]")
    && !element.querySelector("input,textarea,select,[contenteditable='true'],[draggable='true'],[data-drag-area]"));

  for (const element of elements) {
    let rect = null;
    let frame = 0;
    let pointer = null;
    const render = () => {
      frame = 0;
      if (!pointer || !rect) return;
      const x = Math.max(0, Math.min(1, (pointer.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (pointer.clientY - rect.top) / rect.height));
      element.style.setProperty("--tilt-x", `${((0.5 - y) * 12).toFixed(2)}deg`);
      element.style.setProperty("--tilt-y", `${((x - 0.5) * 12).toFixed(2)}deg`);
      element.style.setProperty("--tilt-highlight-x", `${(x * 100).toFixed(1)}%`);
      element.style.setProperty("--tilt-highlight-y", `${(y * 100).toFixed(1)}%`);
    };
    const queue = (event) => {
      if (!pointerMotionAllowed()) return;
      pointer = event;
      if (!frame) frame = win.requestAnimationFrame(render);
    };

    element.addEventListener("pointerenter", (event) => {
      rect = element.getBoundingClientRect();
      element.style.willChange = "transform";
      element.classList.add("is-tilting");
      queue(event);
    }, { passive: true });
    element.addEventListener("pointermove", queue, { passive: true });
    element.addEventListener("pointerleave", () => {
      pointer = null;
      element.style.setProperty("--tilt-x", "0deg");
      element.style.setProperty("--tilt-y", "0deg");
      element.classList.remove("is-tilting");
      win.setTimeout(() => { element.style.willChange = "auto"; }, 260);
    }, { passive: true });
  }
}

function initSpotlights() {
  if (!pointerMotionAllowed()) return;
  const elements = [...doc.querySelectorAll("[data-spotlight]")];
  for (const element of elements) {
    let rect = null;
    let frame = 0;
    let latest = null;
    element.addEventListener("pointerenter", (event) => {
      if (!pointerMotionAllowed()) return;
      rect = element.getBoundingClientRect();
      latest = event;
      if (!frame) frame = win.requestAnimationFrame(writeSpotlight);
    }, { passive: true });
    element.addEventListener("pointermove", (event) => {
      if (!pointerMotionAllowed()) return;
      latest = event;
      if (!frame) frame = win.requestAnimationFrame(writeSpotlight);
    }, { passive: true });
    const writeSpotlight = () => {
      frame = 0;
      if (!rect || !latest) return;
      element.style.setProperty("--mx", `${(latest.clientX - rect.left).toFixed(1)}px`);
      element.style.setProperty("--my", `${(latest.clientY - rect.top).toFixed(1)}px`);
    };
  }
}

function initCustomCursor() {
  if (!pointerMotionAllowed()) return;
  const nativeTargets = "input,textarea,select,[contenteditable='true'],[data-dropdown] a,[role='menuitem'],label[for='audioFile']";
  let dot = null;
  let ring = null;
  let targetX = 0;
  let targetY = 0;
  let ringX = 0;
  let ringY = 0;
  let frame = 0;
  let animating = false;

  const destroy = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    animating = false;
    dot?.remove();
    ring?.remove();
    dot = null;
    ring = null;
    root.classList.remove("has-ui-cursor", "ui-native-cursor", "ui-cursor-interactive", "ui-cursor-pressed");
  };

  const animateRing = () => {
    if (!ring) return;
    ringX += (targetX - ringX) * 0.18;
    ringY += (targetY - ringY) * 0.18;
    ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0) translate(-50%, -50%)`;
    if (Math.abs(targetX - ringX) > 0.2 || Math.abs(targetY - ringY) > 0.2) {
      frame = win.requestAnimationFrame(animateRing);
    } else {
      frame = 0;
      animating = false;
    }
  };

  const onPointerMove = (event) => {
    if (!pointerMotionAllowed()) {
      destroy();
      return;
    }
    root.classList.remove("ui-keyboard-nav");
    const nativeCursor = event.target?.closest?.(nativeTargets);
    root.classList.toggle("ui-native-cursor", Boolean(nativeCursor));
    const interactive = !nativeCursor && Boolean(event.target?.closest?.("a,button,[role='button']"));
    root.classList.toggle("ui-cursor-interactive", interactive);
    if (!dot || !ring) {
      dot = doc.createElement("span");
      ring = doc.createElement("span");
      dot.className = "ui-cursor-dot";
      ring.className = "ui-cursor-ring";
      dot.setAttribute("aria-hidden", "true");
      ring.setAttribute("aria-hidden", "true");
      doc.body.append(dot, ring);
      root.classList.add("has-ui-cursor");
      targetX = ringX = event.clientX;
      targetY = ringY = event.clientY;
    }
    targetX = event.clientX;
    targetY = event.clientY;
    dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;
    if (!animating) {
      animating = true;
      frame = win.requestAnimationFrame(animateRing);
    }
  };

  doc.addEventListener("pointermove", onPointerMove, { passive: true });
  doc.addEventListener("pointerdown", () => root.classList.add("ui-cursor-pressed"), { passive: true });
  doc.addEventListener("pointerup", () => root.classList.remove("ui-cursor-pressed"), { passive: true });
  win.addEventListener("blur", destroy);
  win.addEventListener("mouseleave", (event) => { if (!event.relatedTarget) destroy(); });
  win.matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", (event) => {
    if (event.matches) destroy();
  });
}

function initSmoothAnchorFocus() {
  doc.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || link.hasAttribute("download")) return;
    let targetId = "";
    try {
      targetId = decodeURIComponent(new URL(link.href, win.location.href).hash.slice(1));
    } catch {
      return;
    }
    const target = targetId ? doc.getElementById(targetId) : null;
    if (!target) return;
    if (!target.hasAttribute("tabindex") && !target.matches("a,button,input,textarea,select,[tabindex]")) {
      target.setAttribute("tabindex", "-1");
    }
    win.requestAnimationFrame(() => target.focus({ preventScroll: true }));
  });
}

function initBackToTop() {
  const button = doc.querySelector(".back-to-top");
  const main = doc.querySelector("main");
  const footer = doc.querySelector(".footer");
  if (!button || !main) return;

  const update = () => {
    const threshold = Math.max(600, win.innerHeight * 1.5);
    button.hidden = win.scrollY < threshold;
  };
  const updateFooterSpace = () => {
    const clearance = footer ? Math.ceil(footer.getBoundingClientRect().height) + 16 : 0;
    root.style.setProperty("--back-to-top-clearance", `${clearance}px`);
  };

  win.addEventListener("scroll", update, { passive: true });
  win.addEventListener("resize", update, { passive: true });
  win.addEventListener("resize", updateFooterSpace, { passive: true });
  if (footer && "ResizeObserver" in win) new win.ResizeObserver(updateFooterSpace).observe(footer);
  updateFooterSpace();
  update();

  button.addEventListener("click", () => {
    win.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    main.focus({ preventScroll: true });
  });
}

function initReducedMotionGuard() {
  const preference = win.matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener?.("change", (event) => {
    if (!event.matches) return;
    root.classList.remove("has-ui-cursor", "ui-native-cursor", "ui-cursor-interactive", "ui-cursor-pressed");
    doc.querySelectorAll(".ui-cursor-dot, .ui-cursor-ring").forEach((cursor) => cursor.remove());
    doc.querySelectorAll("[data-magnetic]").forEach((element) => {
      element.style.setProperty("--magnetic-x", "0px");
      element.style.setProperty("--magnetic-y", "0px");
      element.classList.remove("is-magnetic-active");
    });
    doc.querySelectorAll("[data-tilt]").forEach((element) => {
      element.style.setProperty("--tilt-x", "0deg");
      element.style.setProperty("--tilt-y", "0deg");
      element.style.willChange = "auto";
      element.classList.remove("is-tilting");
    });
    doc.querySelectorAll("[data-spotlight]").forEach((element) => {
      element.style.removeProperty("--mx");
      element.style.removeProperty("--my");
    });
    doc.querySelectorAll("[data-reveal].reveal-pending").forEach((element) => {
      element.classList.remove("reveal-pending");
      element.classList.add("is-revealed");
    });
  });
}

if (doc && win && root) {
  safeInit(initStickyNavigation);
  safeInit(initDropdowns);
  safeInit(initSmoothAnchorFocus);
  safeInit(initReveal);
  safeInit(initMagneticButtons);
  safeInit(initTiltCards);
  safeInit(initSpotlights);
  safeInit(initCustomCursor);
  safeInit(initBackToTop);
  safeInit(initReducedMotionGuard);
}
