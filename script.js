document.documentElement.classList.add("js");

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Контактное меню: закрывается по повторному нажатию, Escape и клику снаружи.
const contactMenu = document.querySelector(".contact-menu");
if (contactMenu) {
  const toggle = contactMenu.querySelector(".contact-toggle");
  const panel = contactMenu.querySelector(".menu-panel");
  let closeTimer;

  const closeMenu = (restoreFocus = false) => {
    if (panel.hidden) return;
    window.clearTimeout(closeTimer);
    contactMenu.classList.remove("is-open");
    panel.inert = true;
    toggle.setAttribute("aria-expanded", "false");
    closeTimer = window.setTimeout(() => {
      panel.hidden = true;
      if (restoreFocus) toggle.focus();
    }, reduceMotion.matches ? 0 : 360);
  };

  toggle.addEventListener("click", () => {
    if (!panel.hidden) {
      closeMenu();
      return;
    }
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    panel.inert = false;
    toggle.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => contactMenu.classList.add("is-open"));
  });
  document.addEventListener("pointerdown", (event) => {
    if (!contactMenu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu(true);
  });
  panel.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => closeMenu()));
}

// Консоль печатает профиль и при закрытии быстро стирает строку за строкой.
const profileDialog = document.querySelector("#profile-console");
const launchConsole = document.querySelector("#terminal-launch");
if (profileDialog && launchConsole) {
  const output = profileDialog.querySelector("#console-text");
  const screen = profileDialog.querySelector("#terminal-screen");
  const status = profileDialog.querySelector("#terminal-status");
  const dialogTitle = profileDialog.querySelector("#console-tab-title");
  const closeButtons = profileDialog.querySelectorAll(".console-close");
  const lines = [
    "Microsoft Windows [Version 10.0.26200.9168]",
    "(c) Microsoft Corporation. All rights reserved.",
    "",
    "C:\\Users\\Latut> whoami",
    "",
    "Дмитрий Латута",
    "Начинающий фронтендер, который любит чистый код.",
    "",
    "C:\\Users\\Latut> dir projects",
    "Сайт-портфолио",
    "",
    "C:\\Users\\Latut> type about.txt",
    "Учусь создавать красивые и действительно рабочие сайты.",
    "",
    "Контакты:",
    "  Telegram: @atomxdmx",
    "  Email: Latutadimagame@gmail.com",
    "  GitHub: github.com/atomxdmx",
    "",
    "C:\\Users\\Latut>"
  ];
  const profile = lines.join("\n");
  let cursor = 0;
  let mode = "idle";
  let typeTimer;
  let eraseTimer;
  let finishTimer;

  const clearTimers = () => {
    window.clearTimeout(typeTimer);
    window.clearTimeout(eraseTimer);
    window.clearTimeout(finishTimer);
  };
  const scrollOutput = () => { screen.scrollTop = screen.scrollHeight; };

  const typeNext = () => {
    if (mode !== "typing") return;
    if (cursor >= profile.length) {
      mode = "complete";
      status.textContent = "Профиль загружен.";
      return;
    }
    const character = profile[cursor++];
    output.textContent += character;
    scrollOutput();
    typeTimer = window.setTimeout(typeNext, character === "\n" ? 55 : 11);
  };

  const eraseNext = () => {
    if (!output.textContent.length) return;
    output.textContent = output.textContent.slice(0, -Math.min(5, output.textContent.length));
    scrollOutput();
    eraseTimer = window.setTimeout(eraseNext, 5);
  };

  const openConsole = () => {
    if (profileDialog.open) return;
    clearTimers();
    output.textContent = "";
    cursor = 0;
    mode = "typing";
    status.textContent = "Печатаю профиль…";
    profileDialog.showModal();
    dialogTitle?.focus({ preventScroll: true });
    requestAnimationFrame(() => profileDialog.classList.add("is-visible"));
    typeTimer = window.setTimeout(typeNext, 240);
  };

  const closeConsole = (restoreFocus = true) => {
    if (!profileDialog.open || mode === "closing") return;
    clearTimers();
    mode = "closing";
    status.textContent = "Стираю вывод…";
    profileDialog.classList.remove("is-visible");
    profileDialog.classList.add("is-closing");
    if (reduceMotion.matches) output.textContent = "";
    else eraseNext();
    finishTimer = window.setTimeout(() => {
      clearTimers();
      profileDialog.close();
      profileDialog.classList.remove("is-closing", "is-visible");
      output.textContent = "";
      status.textContent = "Профиль готов к запуску.";
      mode = "idle";
      if (restoreFocus) launchConsole.focus();
    }, reduceMotion.matches ? 20 : 430);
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
  window.addEventListener("scroll", () => {
    if (profileDialog.open) closeConsole(false);
  }, { passive: true });
  document.addEventListener("wheel", (event) => {
    if (profileDialog.open && Math.abs(event.deltaY) > 0) closeConsole(false);
  }, { passive: true });
  document.addEventListener("touchmove", () => {
    if (profileDialog.open) closeConsole(false);
  }, { passive: true });
}

// Спокойное появление секций по мере прокрутки.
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

// TechText: имя рисуется canvas-ом, контуры букв реагируют на курсор.
const techText = document.querySelector("[data-tech-text]");
if (techText) {
  const canvas = techText.querySelector(".tech-canvas");
  const context = canvas?.getContext("2d", { alpha: true });
  if (context) {
    const text = "Дмитрий";
    const characters = Array.from(text);
    const palette = getComputedStyle(document.documentElement);
    const accent = palette.getPropertyValue("--color-moss").trim();
    const ink = palette.getPropertyValue("--color-ink").trim();
    let width = 0;
    let height = 0;
    let scale = 1;
    let positions = [];
    let activeIndex = -1;
    let pointerY = -1;
    let visible = false;
    let introAt = 0;
    let introStarted = false;
    let frame = 0;
    let kickIndex = -1;
    let kickAt = 0;

    const requestDraw = () => {
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
    };

    const layout = () => {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      const style = getComputedStyle(techText);
      let size = parseFloat(style.fontSize) || 72;
      const gap = parseFloat(style.letterSpacing) || 0;
      const font = () => { context.font = `${style.fontWeight || 600} ${size}px ${style.fontFamily || "sans-serif"}`; };
      font();
      const measure = context.measureText(text).width + gap * (characters.length - 1);
      if (measure > width) { size *= (width - 4) / measure; font(); }
      const metrics = context.measureText(text);
      const ascent = metrics.actualBoundingBoxAscent || size * .77;
      const descent = metrics.actualBoundingBoxDescent || size * .2;
      const baseline = (height - ascent - descent) / 2 + ascent;
      positions = [];
      let x = 0;
      characters.forEach((character) => {
        const charWidth = context.measureText(character).width;
        positions.push({ character, x, width: charWidth });
        x += charWidth + gap;
      });
      const offsetX = Math.max(0, (width - x + gap) / 2);
      positions.forEach((item) => { item.x += offsetX; });
      techText.classList.add("is-ready");
      requestDraw();
    };

    const draw = (time) => {
      frame = 0;
      context.clearRect(0, 0, width, height);
      if (!positions.length) return;
      const style = getComputedStyle(techText);
      const size = parseFloat(style.fontSize) || height;
      context.font = `${style.fontWeight || 600} ${size}px ${style.fontFamily || "sans-serif"}`;
      context.textBaseline = "alphabetic";
      const metrics = context.measureText("Д");
      const ascent = metrics.actualBoundingBoxAscent || height * .74;
      const descent = metrics.actualBoundingBoxDescent || height * .18;
      const baseline = (height - ascent - descent) / 2 + ascent;
      const boxY = baseline - ascent - Math.max(4, size * .055);
      const boxHeight = Math.min(height - 4, ascent + descent + Math.max(8, size * .11));
      const introElapsed = introStarted ? time - introAt : Infinity;
      const kickElapsed = time - kickAt;
      const kicking = kickIndex >= 0 && kickElapsed < 560 && !reduceMotion.matches;
      const pointerOnLetter = activeIndex >= 0 && pointerY >= boxY - 12 && pointerY <= boxY + boxHeight + 12;

      positions.forEach((item, index) => {
        const introOutline = introStarted && !reduceMotion.matches && introElapsed - index * 68 < 230;
        const focused = index === activeIndex && pointerY >= boxY - 12 && pointerY <= boxY + boxHeight + 12;
        const distance = Math.abs(index - kickIndex);
        const offset = kicking && distance < 4 ? -Math.sin(Math.PI * Math.min(1, kickElapsed / 560)) * Math.max(0, 13 - distance * 3) : 0;
        context.fillStyle = focused ? accent : ink;
        context.fillText(item.character, item.x, baseline + offset);
        if (focused || introOutline) {
          context.strokeStyle = focused ? ink : accent;
          context.lineWidth = 1.4;
          context.setLineDash([3.5, 2.5]);
          context.lineDashOffset = reduceMotion.matches ? 0 : (time / 80) % 6;
          context.strokeText(item.character, item.x, baseline + offset);
          context.setLineDash([]);
        }
      });

      const typing = introStarted && !reduceMotion.matches && introElapsed < characters.length * 68 + 230;
      if (typing || kicking || (pointerOnLetter && !reduceMotion.matches)) requestDraw();
    };

    const updatePointer = (event) => {
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      pointerY = event.clientY - bounds.top;
      activeIndex = positions.findIndex((item) => item.character !== " " && x >= item.x - 2 && x <= item.x + item.width + 2);
      requestDraw();
    };

    canvas.addEventListener("pointermove", updatePointer, { passive: true });
    canvas.addEventListener("pointerenter", updatePointer, { passive: true });
    canvas.addEventListener("pointerleave", () => { activeIndex = -1; pointerY = -1; requestDraw(); });
    canvas.addEventListener("pointerdown", (event) => {
      updatePointer(event);
      if (activeIndex >= 0 && !reduceMotion.matches) { kickIndex = activeIndex; kickAt = performance.now(); requestDraw(); }
    });

    const startIntro = () => {
      if (!introStarted) { introStarted = true; introAt = performance.now(); }
      requestDraw();
    };
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) startIntro();
        else if (frame) { cancelAnimationFrame(frame); frame = 0; }
      }, { threshold: .35 });
      observer.observe(techText);
    } else { visible = true; startIntro(); }
    if ("ResizeObserver" in window) new ResizeObserver(layout).observe(techText);
    else window.addEventListener("resize", layout, { passive: true });
    document.fonts?.ready.then(layout);
    document.addEventListener("visibilitychange", requestDraw);
    reduceMotion.addEventListener("change", requestDraw);
    layout();
  }
}

// Переключатель HTML / CSS / JavaScript с поддержкой клавиатуры.
const buildTabs = Array.from(document.querySelectorAll(".build-tab"));
if (buildTabs.length) {
  const panel = document.querySelector("#build-panel");
  const description = document.querySelector("#build-description");
  const code = document.querySelector("#build-code");
  const rail = document.querySelector("#build-rail-fill");
  let panelAnimationTimer;
  const steps = [
    { title: "tab-html", description: "Сначала размечаю смысл: заголовок, текст, ссылки и кнопки.", code: "<main>\n  <h1>Моя первая страница</h1>\n</main>" },
    { title: "tab-css", description: "Затем задаю странице характер: цвета, шрифты, ритм и адаптацию.", code: "main {\n  max-width: 72rem;\n  margin-inline: auto;\n  padding: 2rem;\n}" },
    { title: "tab-js", description: "Добавляю поведение: меню, понятные реакции на нажатия и движение.", code: "button.addEventListener(\n  'click', openMenu\n);" }
  ];
  const selectStep = (index, moveFocus = false) => {
    const step = steps[index];
    buildTabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) panel.setAttribute("aria-labelledby", tab.id);
    });
    description.textContent = step.description;
    code.textContent = step.code;
    if (rail) rail.style.transform = `translateX(${index * 100}%)`;
    panel.classList.remove("is-changing");
    void panel.offsetWidth;
    panel.classList.add("is-changing");
    window.clearTimeout(panelAnimationTimer);
    panelAnimationTimer = window.setTimeout(() => panel.classList.remove("is-changing"), reduceMotion.matches ? 10 : 700);
    if (moveFocus) buildTabs[index].focus();
  };
  buildTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectStep(index));
    tab.addEventListener("keydown", (event) => {
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % buildTabs.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + buildTabs.length) % buildTabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buildTabs.length - 1;
      else return;
      event.preventDefault();
      selectStep(next, true);
    });
  });
}

// Dot field на карточке: точки расходятся от курсора, клик посылает волну.
const buildCanvas = document.querySelector("[data-build-field]");
if (buildCanvas) {
  const buildCard = buildCanvas.closest(".build-demo");
  const context = buildCanvas.getContext("2d", { alpha: true });
  if (context && buildCard) {
    const spacing = 26;
    let width = 0;
    let height = 0;
    let scale = 1;
    let points = [];
    let waves = [];
    let visible = false;
    let frame = 0;
    let stopPointerTimer;
    let autoWaveTimer;
    let hasEntered = false;
    let pointer = { x: -1000, y: -1000, active: false };

    const requestDraw = () => {
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
    };
    const resize = () => {
      const bounds = buildCard.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      scale = Math.min(window.devicePixelRatio || 1, 1.5);
      buildCanvas.width = Math.round(width * scale);
      buildCanvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      points = [];
      for (let y = spacing / 2; y < height; y += spacing) {
        for (let x = spacing / 2; x < width; x += spacing) points.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0 });
      }
      requestDraw();
    };
    const scheduleAutoWave = () => {
      window.clearTimeout(autoWaveTimer);
      if (!visible || document.hidden || reduceMotion.matches) return;
      autoWaveTimer = window.setTimeout(() => {
        if (!visible || document.hidden || reduceMotion.matches) return;
        waves.push({ x: width * .76, y: height * .48, started: performance.now() });
        if (waves.length > 2) waves.shift();
        requestDraw();
        scheduleAutoWave();
      }, 3600);
    };
    const draw = (time) => {
      frame = 0;
      if (!visible || document.hidden) return;
      context.clearRect(0, 0, width, height);
      waves = reduceMotion.matches ? [] : waves.filter((wave) => time - wave.started < 980);
      let moving = false;
      points.forEach((point) => {
        let targetX = 0;
        let targetY = 0;
        let glow = 0;
        let waveX = 0;
        let waveY = 0;
        if (!reduceMotion.matches && pointer.active) {
          const dx = point.x - pointer.x;
          const dy = point.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          const force = Math.max(0, 1 - distance / 104);
          glow = force;
          if (distance > 0 && force > 0) {
            targetX = dx / distance * force * force * 17;
            targetY = dy / distance * force * force * 17;
          }
        }
        waves.forEach((wave) => {
          const dx = point.x - wave.x;
          const dy = point.y - wave.y;
          const distance = Math.hypot(dx, dy);
          const progress = (time - wave.started) / 980;
          const radius = progress * Math.max(width, height) * .8;
          const intensity = Math.max(0, 1 - Math.abs(distance - radius) / 24) * (1 - progress * .45);
          glow = Math.max(glow, intensity);
          if (distance > 0 && intensity > 0) {
            waveX += dx / distance * intensity * 5;
            waveY += dy / distance * intensity * 5;
          }
        });
        point.vx += (targetX - point.dx) * .13;
        point.vy += (targetY - point.dy) * .13;
        point.vx *= .76;
        point.vy *= .76;
        point.dx += point.vx;
        point.dy += point.vy;
        if (Math.abs(point.dx) > .08 || Math.abs(point.dy) > .08 || Math.abs(point.vx) > .08 || Math.abs(point.vy) > .08) moving = true;
        context.beginPath();
        context.fillStyle = `rgba(194, 198, 194, ${.18 + glow * .65})`;
        context.arc(point.x + point.dx + waveX, point.y + point.dy + waveY, 1.1 + glow * 1.5, 0, Math.PI * 2);
        context.fill();
      });
      if (!reduceMotion.matches && (pointer.active || waves.length || moving)) requestDraw();
      else if (moving) requestDraw();
    };
    const localPoint = (event) => {
      const bounds = buildCard.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    };

    buildCard.addEventListener("pointermove", (event) => {
      const position = localPoint(event);
      pointer = { ...position, active: !reduceMotion.matches };
      window.clearTimeout(stopPointerTimer);
      stopPointerTimer = window.setTimeout(() => { pointer.active = false; requestDraw(); }, 720);
      requestDraw();
    }, { passive: true });
    buildCard.addEventListener("pointerleave", () => {
      window.clearTimeout(stopPointerTimer);
      pointer.active = false;
      requestDraw();
    });
    buildCard.addEventListener("pointerdown", (event) => {
      if (reduceMotion.matches) return;
      const position = localPoint(event);
      waves.push({ ...position, started: performance.now() });
      if (waves.length > 2) waves.shift();
      requestDraw();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) {
          if (!hasEntered && !reduceMotion.matches) {
            hasEntered = true;
            waves.push({ x: width * .76, y: height * .48, started: performance.now() });
          }
          requestDraw();
          scheduleAutoWave();
        } else {
          window.clearTimeout(autoWaveTimer);
          if (frame) { cancelAnimationFrame(frame); frame = 0; }
        }
      }, { rootMargin: "80px" });
      observer.observe(buildCard);
    } else {
      visible = true;
      if (!reduceMotion.matches) {
        hasEntered = true;
        waves.push({ x: width * .76, y: height * .48, started: performance.now() });
        scheduleAutoWave();
      }
    }
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(buildCard);
    else window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        window.clearTimeout(autoWaveTimer);
        pointer.active = false;
        waves = [];
        if (frame) { cancelAnimationFrame(frame); frame = 0; }
      } else {
        requestDraw();
        scheduleAutoWave();
      }
    });
    reduceMotion.addEventListener("change", () => {
      if (reduceMotion.matches) {
        window.clearTimeout(autoWaveTimer);
        pointer.active = false;
        waves = [];
        points.forEach((point) => { point.dx = 0; point.dy = 0; point.vx = 0; point.vy = 0; });
      } else {
        scheduleAutoWave();
      }
      requestDraw();
    });
    resize();
  }
}

// Книжный макет раскрывает реальную страницу проекта и её исходный код.
const folioToggle = document.querySelector("#folio-toggle");
if (folioToggle) {
  const spread = document.querySelector("#folio-spread");
  const page = document.querySelector("#folio-page");
  const book = document.querySelector(".folio-book");
  const label = folioToggle.querySelector("span:first-child");
  folioToggle.addEventListener("click", () => {
    const isOpen = folioToggle.getAttribute("aria-expanded") === "true";
    folioToggle.setAttribute("aria-expanded", String(!isOpen));
    spread.classList.toggle("is-open", !isOpen);
    book.classList.toggle("is-open", !isOpen);
    label.textContent = isOpen ? "Открыть лист проекта" : "Закрыть лист проекта";
    if (isOpen) {
      page.inert = true;
      page.hidden = true;
      folioToggle.focus();
    } else {
      page.hidden = false;
      page.inert = false;
    }
  });
}
