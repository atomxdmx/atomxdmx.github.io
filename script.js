document.documentElement.classList.add("js");

const contactMenu = document.querySelector(".contact-menu");
if (contactMenu) {
  const toggle = contactMenu.querySelector(".contact-toggle");
  const panel = contactMenu.querySelector(".menu-panel");
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  let closeTimer;

  const openMenu = () => {
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    window.requestAnimationFrame(() => contactMenu.classList.add("is-open"));
  };

  const closeMenu = (restoreFocus = false) => {
    if (panel.hidden) return;
    window.clearTimeout(closeTimer);
    contactMenu.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    closeTimer = window.setTimeout(() => {
      panel.hidden = true;
      if (restoreFocus) toggle.focus();
    }, motionPreference.matches ? 0 : 300);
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
const closeConsoleButton = document.querySelector("#console-close");
if (profileDialog && launchConsole) {
  const consoleText = profileDialog.querySelector("#console-text");
  const consoleOutput = profileDialog.querySelector(".console-output");
  const consoleStatus = profileDialog.querySelector("#terminal-status");
  const profileLines = [
    "whoami",
    "Дмитрий",
    "",
    "about",
    "Начинающий веб-разработчик.",
    "Учусь создавать красивые и рабочие сайты.",
    "",
    "learning",
    "HTML, CSS и адаптация интерфейсов.",
    "",
    "projects",
    "Пока нет, собираю первый.",
    "",
    "contact",
    "Telegram: @atomxdmx",
    "Email: Latutadimagame@gmail.com",
    "GitHub: github.com/atomxdmx"
  ];
  const profileOutput = profileLines.join("\n");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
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
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
    typingTimer = window.setTimeout(typeNext, character === "\n" ? 110 : 16);
  };

  const eraseNext = () => {
    const currentText = consoleText.textContent;
    if (currentText.length === 0) return;
    consoleText.textContent = currentText.slice(0, Math.max(0, currentText.length - 7));
    eraseTimer = window.setTimeout(eraseNext, 8);
  };

  const openConsole = () => {
    if (profileDialog.open) return;
    clearTimers();
    consoleText.textContent = "";
    mode = "typing";
    consoleStatus.textContent = "Печатаю профиль…";
    profileDialog.showModal();
    window.requestAnimationFrame(() => profileDialog.classList.add("is-visible"));
    typingTimer = window.setTimeout(typeNext, 280);
  };

  const closeConsole = (restoreFocus = true) => {
    if (!profileDialog.open || mode === "closing") return;
    clearTimers();
    mode = "closing";
    consoleStatus.textContent = "Стираю вывод…";
    profileDialog.classList.remove("is-visible");
    profileDialog.classList.add("is-closing");
    eraseNext();
    closeTimer = window.setTimeout(() => {
      profileDialog.close();
      profileDialog.classList.remove("is-closing", "is-visible");
      consoleText.textContent = "";
      consoleStatus.textContent = "Профиль готов к запуску.";
      mode = "idle";
      if (restoreFocus) launchConsole.focus();
    }, prefersReducedMotion.matches ? 30 : 360);
  };

  launchConsole.addEventListener("click", openConsole);
  closeConsoleButton.addEventListener("click", () => closeConsole());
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
  }, { threshold: 0.12 });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-in"));
}

const matrixCanvas = document.querySelector("#matrix-field");
if (matrixCanvas) {
  const matrixContext = matrixCanvas.getContext("2d", { alpha: true });
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const glyphs = "01<>[]{}()/";
  const matrixColors = getComputedStyle(document.documentElement);
  const trailColor = matrixColors.getPropertyValue("--color-matrix-trail").trim();
  const glyphColor = matrixColors.getPropertyValue("--color-matrix-glyph").trim();
  const headColor = matrixColors.getPropertyValue("--color-matrix-head").trim();
  const fontFamily = matrixColors.getPropertyValue("--font-mono").trim();
  let matrixWidth = 0;
  let matrixHeight = 0;
  let fontSize = 15;
  let columns = [];
  let rafId = 0;
  let lastFrameTime = 0;
  let visible = false;

  const resizeMatrix = () => {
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
    matrixContext.clearRect(0, 0, matrixWidth, matrixHeight);
    if (reduceMotion.matches) {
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
    }
  };

  const drawMatrix = (time) => {
    rafId = 0;
    if (!visible || document.hidden || reduceMotion.matches) return;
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
    if (visible && !document.hidden && !reduceMotion.matches && !rafId) {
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
  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) stopMatrix();
    else startMatrix();
  });
}
