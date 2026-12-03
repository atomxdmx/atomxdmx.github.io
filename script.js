document.documentElement.classList.add("js");

const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");

const contactMenu = document.querySelector(".contact-menu");
if (contactMenu) {
  const toggle = contactMenu.querySelector(".contact-toggle");
  const panel = contactMenu.querySelector(".menu-panel");
  let closeTimer;

  const openMenu = () => {
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    panel.inert = false;
    toggle.setAttribute("aria-expanded", "true");
    window.requestAnimationFrame(() => contactMenu.classList.add("is-open"));
  };

  const closeMenu = (restoreFocus = false) => {
    if (panel.hidden) return;
    window.clearTimeout(closeTimer);
    contactMenu.classList.remove("is-open");
    panel.inert = true;
    toggle.setAttribute("aria-expanded", "false");
    closeTimer = window.setTimeout(() => {
      panel.hidden = true;
      if (restoreFocus) toggle.focus();
    }, motionPreference.matches ? 0 : 380);
  };

  toggle.addEventListener("click", () => {
    if (toggle.getAttribute("aria-expanded") === "true") closeMenu();
    else openMenu();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!contactMenu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu(true);
  });
  panel.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => closeMenu()));
}

const profileDialog = document.querySelector("#profile-console");
const launchConsole = document.querySelector("#terminal-launch");
if (profileDialog && launchConsole) {
  const consoleText = profileDialog.querySelector("#console-text");
  const consoleBody = profileDialog.querySelector("#terminal-screen");
  const consoleStatus = profileDialog.querySelector("#terminal-status");
  const closeButtons = profileDialog.querySelectorAll(".console-close");
  const profileLines = [
    "Microsoft Windows [Version 10.0.26200.9168]",
    "(c) Microsoft Corporation. All rights reserved.",
    "",
    "C:\\Users\\Dmitry> profile.bat",
    "",
    "Имя: Дмитрий",
    "О себе: учусь создавать красивые и действительно рабочие сайты.",
    "Проекты: пока нет.",
    "",
    "Контакты:",
    "  Telegram: @atomxdmx",
    "  Email: Latutadimagame@gmail.com",
    "  GitHub: github.com/atomxdmx",
    "",
    "C:\\Users\\Dmitry>"
  ];
  const profileOutput = profileLines.join("\n");
  let mode = "idle";
  let cursor = 0;
  let typingTimer;
  let eraseTimer;
  let closeTimer;

  const clearTimers = () => {
    window.clearTimeout(typingTimer);
    window.clearTimeout(eraseTimer);
    window.clearTimeout(closeTimer);
  };

  const typeNext = () => {
    if (mode !== "typing") return;
    if (cursor >= profileOutput.length) {
      mode = "complete";
      consoleStatus.textContent = "Профиль загружен.";
      return;
    }
    const character = profileOutput[cursor++];
    consoleText.textContent += character;
    consoleBody.scrollTop = consoleBody.scrollHeight;
    typingTimer = window.setTimeout(typeNext, character === "\n" ? 70 : 14);
  };

  const eraseNext = () => {
    const currentText = consoleText.textContent;
    if (currentText.length === 0) return;
    consoleText.textContent = currentText.slice(0, Math.max(0, currentText.length - 7));
    consoleBody.scrollTop = consoleBody.scrollHeight;
    eraseTimer = window.setTimeout(eraseNext, 7);
  };

  const openConsole = () => {
    if (profileDialog.open) return;
    clearTimers();
    consoleText.textContent = "";
    mode = "typing";
    consoleStatus.textContent = "Печатаю профиль…";
    profileDialog.showModal();
    window.requestAnimationFrame(() => profileDialog.classList.add("is-visible"));
    typingTimer = window.setTimeout(typeNext, 260);
  };

  const closeConsole = (restoreFocus = true) => {
    if (!profileDialog.open || mode === "closing") return;
    clearTimers();
    mode = "closing";
    consoleStatus.textContent = "Стираю вывод…";
    profileDialog.classList.remove("is-visible");
    profileDialog.classList.add("is-closing");
    if (motionPreference.matches) consoleText.textContent = "";
    else eraseNext();
    closeTimer = window.setTimeout(() => {
      clearTimers();
      profileDialog.close();
      profileDialog.classList.remove("is-closing", "is-visible");
      consoleText.textContent = "";
      consoleStatus.textContent = "Профиль готов к запуску.";
      mode = "idle";
      if (restoreFocus) launchConsole.focus();
    }, motionPreference.matches ? 20 : 390);
  };

  launchConsole.addEventListener("click", openConsole);
  closeButtons.forEach((button) => button.addEventListener("click", () => closeConsole()));
  profileDialog.addEventListener("click", (event) => {
    if (event.target === profileDialog) closeConsole();
  });
  profileDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeConsole();
  });
  document.addEventListener("wheel", (event) => {
    if (profileDialog.open && Math.abs(event.deltaY) > 0) closeConsole(false);
  }, { passive: true });
  document.addEventListener("touchmove", () => {
    if (profileDialog.open) closeConsole(false);
  }, { passive: true });
}

const revealItems = document.querySelectorAll("[data-reveal]");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -7% 0px", threshold: 0.08 });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-in"));
}

const matrixCanvas = document.querySelector("#matrix-field");
if (matrixCanvas) {
  const matrixContext = matrixCanvas.getContext("2d", { alpha: true });
  const reduceMatrixMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const glyphs = "01<>[]{}()/";
  const matrixColors = getComputedStyle(document.documentElement);
  const trailColor = matrixColors.getPropertyValue("--color-matrix-trail").trim();
  const glyphColor = matrixColors.getPropertyValue("--color-matrix-glyph").trim();
  const headColor = matrixColors.getPropertyValue("--color-matrix-head").trim();
  const fontFamily = matrixColors.getPropertyValue("--font-code").trim();
  let matrixWidth = 0;
  let matrixHeight = 0;
  let fontSize = 15;
  let columns = [];
  let rafId = 0;
  let lastFrameTime = 0;
  let visible = false;

  const drawStaticMatrix = () => {
    if (!matrixContext) return;
    matrixContext.clearRect(0, 0, matrixWidth, matrixHeight);
    matrixContext.fillStyle = trailColor;
    matrixContext.fillRect(0, 0, matrixWidth, matrixHeight);
    columns.forEach((column, index) => {
      const x = index * fontSize * 1.4;
      const head = Math.random() * (matrixHeight / fontSize);
      for (let tail = 0; tail < 7; tail += 1) {
        const y = (head - tail) * fontSize;
        if (y < 0 || y > matrixHeight) continue;
        matrixContext.fillStyle = tail === 0 ? headColor : glyphColor;
        matrixContext.fillText(glyphs[(column.char + tail) % glyphs.length], x, y);
      }
    });
  };

  const resizeMatrix = () => {
    if (!matrixContext) return;
    const bounds = matrixCanvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.35);
    matrixWidth = bounds.width;
    matrixHeight = bounds.height;
    matrixCanvas.width = Math.floor(matrixWidth * scale);
    matrixCanvas.height = Math.floor(matrixHeight * scale);
    matrixContext.setTransform(scale, 0, 0, scale, 0, 0);
    fontSize = matrixWidth < 680 ? 14 : 16;
    matrixContext.font = fontSize + "px " + fontFamily;
    columns = Array.from({ length: Math.ceil(matrixWidth / (fontSize * 1.4)) }, () => ({
      y: Math.random() * -30,
      speed: .18 + Math.random() * .42,
      char: Math.floor(Math.random() * glyphs.length)
    }));
    if (reduceMatrixMotion.matches) drawStaticMatrix();
  };

  const drawMatrix = (time) => {
    rafId = 0;
    if (!visible || document.hidden || reduceMatrixMotion.matches || !matrixContext) return;
    if (time - lastFrameTime < 42) {
      rafId = window.requestAnimationFrame(drawMatrix);
      return;
    }
    lastFrameTime = time;
    matrixContext.fillStyle = trailColor;
    matrixContext.fillRect(0, 0, matrixWidth, matrixHeight);
    columns.forEach((column, index) => {
      const x = index * fontSize * 1.4;
      const y = column.y * fontSize;
      matrixContext.fillStyle = Math.random() > .985 ? headColor : glyphColor;
      matrixContext.fillText(glyphs[column.char], x, y);
      if (Math.random() > .92) column.char = Math.floor(Math.random() * glyphs.length);
      column.y += column.speed;
      if (y > matrixHeight && Math.random() > .975) {
        column.y = Math.random() * -18;
        column.speed = .18 + Math.random() * .42;
      }
    });
    rafId = window.requestAnimationFrame(drawMatrix);
  };

  const startMatrix = () => {
    if (visible && !document.hidden && !reduceMatrixMotion.matches && !rafId) {
      rafId = window.requestAnimationFrame(drawMatrix);
    }
  };
  const stopMatrix = () => {
    if (!rafId) return;
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  };

  resizeMatrix();
  if ("IntersectionObserver" in window) {
    const matrixObserver = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible) startMatrix();
      else stopMatrix();
    }, { rootMargin: "80px" });
    matrixObserver.observe(matrixCanvas);
  } else {
    visible = true;
    startMatrix();
  }
  window.addEventListener("resize", resizeMatrix, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopMatrix();
    else startMatrix();
  });
  reduceMatrixMotion.addEventListener("change", () => {
    if (reduceMatrixMotion.matches) {
      stopMatrix();
      drawStaticMatrix();
    } else startMatrix();
  });
}

const dotCanvas = document.querySelector("#dot-field-canvas");
const waveButton = document.querySelector("#dot-wave");
if (dotCanvas && waveButton) {
  const context = dotCanvas.getContext("2d", { alpha: true });
  const colorTokens = getComputedStyle(document.documentElement);
  const baseColor = colorTokens.getPropertyValue("--color-dot").trim();
  const activeColor = colorTokens.getPropertyValue("--color-dot-active").trim();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 28;
  let width = 0;
  let height = 0;
  let points = [];
  let waves = [];
  let animationId = 0;
  let pointerTimer;
  let visible = false;
  let pointer = { x: -1000, y: -1000, active: false };

  const requestDraw = () => {
    if (visible && !document.hidden && context && !animationId) {
      animationId = window.requestAnimationFrame(draw);
    }
  };

  const resize = () => {
    if (!context) return;
    const bounds = dotCanvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    width = bounds.width;
    height = bounds.height;
    dotCanvas.width = Math.floor(width * scale);
    dotCanvas.height = Math.floor(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    points = [];
    for (let y = spacing / 2; y < height; y += spacing) {
      for (let x = spacing / 2; x < width; x += spacing) {
        points.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0 });
      }
    }
    requestDraw();
  };

  const burst = (x, y) => {
    if (reducedMotion.matches) return;
    waves.push({ x, y, started: performance.now() });
    if (waves.length > 3) waves.shift();
    requestDraw();
  };

  const draw = (time) => {
    animationId = 0;
    if (!visible || document.hidden || !context) return;
    context.clearRect(0, 0, width, height);
    const runningWaves = reducedMotion.matches ? [] : waves.filter((wave) => time - wave.started < 900);
    waves = runningWaves;
    let movingPoints = false;

    points.forEach((point) => {
      let targetX = 0;
      let targetY = 0;
      let pointerGlow = 0;
      let waveGlow = 0;
      let waveShiftX = 0;
      let waveShiftY = 0;

      if (!reducedMotion.matches && pointer.active) {
        const dx = point.x - pointer.x;
        const dy = point.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        const force = Math.max(0, 1 - distance / 116);
        pointerGlow = force;
        if (distance > 0 && force > 0) {
          const push = force * force * 18;
          targetX = dx / distance * push;
          targetY = dy / distance * push;
        }
      }

      runningWaves.forEach((wave) => {
        const dx = point.x - wave.x;
        const dy = point.y - wave.y;
        const distance = Math.hypot(dx, dy);
        const progress = (time - wave.started) / 900;
        const radius = progress * Math.max(width, height) * .78;
        const intensity = Math.max(0, 1 - Math.abs(distance - radius) / 22) * (1 - progress * .45);
        waveGlow = Math.max(waveGlow, intensity);
        if (distance > 0 && intensity > 0) {
          waveShiftX += dx / distance * intensity * 5;
          waveShiftY += dy / distance * intensity * 5;
        }
      });

      point.vx += (targetX - point.dx) * .12;
      point.vy += (targetY - point.dy) * .12;
      point.vx *= .76;
      point.vy *= .76;
      point.dx += point.vx;
      point.dy += point.vy;
      if (Math.abs(point.dx) > .08 || Math.abs(point.dy) > .08 || Math.abs(point.vx) > .08 || Math.abs(point.vy) > .08) movingPoints = true;

      const highlight = Math.max(pointerGlow, waveGlow);
      const radius = 1.25 + highlight * 1.7;
      context.beginPath();
      context.fillStyle = highlight > .06 ? activeColor : baseColor;
      context.arc(point.x + point.dx + waveShiftX, point.y + point.dy + waveShiftY, radius, 0, Math.PI * 2);
      context.fill();
    });

    if (!reducedMotion.matches && (pointer.active || runningWaves.length > 0 || movingPoints)) requestDraw();
  };

  const localPoint = (event) => {
    const bounds = dotCanvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  dotCanvas.addEventListener("pointermove", (event) => {
    const point = localPoint(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.active = !reducedMotion.matches;
    window.clearTimeout(pointerTimer);
    pointerTimer = window.setTimeout(() => {
      pointer.active = false;
      requestDraw();
    }, 850);
    requestDraw();
  }, { passive: true });
  dotCanvas.addEventListener("pointerleave", () => {
    window.clearTimeout(pointerTimer);
    pointer.active = false;
    requestDraw();
  });
  dotCanvas.addEventListener("pointerdown", (event) => {
    const point = localPoint(event);
    pointer.x = point.x;
    pointer.y = point.y;
    burst(point.x, point.y);
  });
  waveButton.addEventListener("click", () => burst(width / 2, height / 2));
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      pointer.active = false;
      waves = [];
      points.forEach((point) => {
        point.dx = 0;
        point.dy = 0;
        point.vx = 0;
        point.vy = 0;
      });
    }
    requestDraw();
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible) requestDraw();
      else if (animationId) {
        window.cancelAnimationFrame(animationId);
        animationId = 0;
      }
    }, { rootMargin: "80px" });
    observer.observe(dotCanvas);
  } else {
    visible = true;
  }
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", requestDraw);
  resize();
}
