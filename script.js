document.documentElement.classList.add("js");

const menu = document.querySelector(".contact-menu");
if (menu) {
  const toggle = menu.querySelector(".contact-toggle");
  const panel = menu.querySelector(".menu-panel");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const closeDuration = reduceMotion ? 150 : 360;
  let closeTimer;

  const openMenu = () => {
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    window.requestAnimationFrame(() => {
      if (toggle.getAttribute("aria-expanded") === "true") menu.classList.add("is-open");
    });
  };

  const closeMenu = (restoreFocus = false) => {
    if (panel.hidden) return;
    window.clearTimeout(closeTimer);
    menu.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");

    const finishClose = () => {
      panel.hidden = true;
      if (restoreFocus) toggle.focus();
    };

    closeTimer = window.setTimeout(finishClose, closeDuration);
  };

  toggle.addEventListener("click", () => {
    if (toggle.getAttribute("aria-expanded") === "true") closeMenu();
    else openMenu();
  });

  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target)) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu(true);
  });

  menu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => closeMenu());
  });
}

const terminalCard = document.querySelector(".terminal-card");
const launchConsole = document.querySelector("#terminal-launch");
if (terminalCard && launchConsole) {
  const consoleText = terminalCard.querySelector("#console-text");
  const terminalScreen = terminalCard.querySelector("#terminal-screen");
  const terminalStatus = terminalCard.querySelector("#terminal-status");
  const launchLabel = terminalCard.querySelector("#terminal-launch-label");
  const idleMessage = "Нажми кнопку ниже, чтобы запустить профиль.";
  const profileScript = [
    "whoami",
    "Дмитрий, начинающий веб-разработчик",
    "",
    "cat about.txt",
    "Учусь создавать красивые и рабочие сайты.",
    "Изучаю HTML и CSS, проверяю сайты на телефоне.",
    "",
    "ls ~/projects",
    "Пока нет проектов. Собираю первый."
  ].join("\n");
  // The user opts into this functional typewriter by pressing the launch button.
  const TYPE_DELAY = 18;
  const ERASE_DELAY = 8;
  let typingTimer;
  let erasingTimer;
  let position = 0;
  let mode = "idle";

  const setMode = (nextMode) => {
    mode = nextMode;
    terminalCard.dataset.consoleState = nextMode;
    terminalScreen.classList.toggle("is-running", nextMode === "typing" || nextMode === "complete");
    launchLabel.textContent = nextMode === "typing" || nextMode === "complete" ? "Очистить консоль" : nextMode === "erasing" ? "Стираю вывод" : "Запустить профиль";
    launchConsole.disabled = nextMode === "erasing";
    terminalStatus.textContent = {
      idle: "Ожидает запуска",
      typing: "Печатает",
      complete: "Профиль загружен",
      erasing: "Очищает вывод"
    }[nextMode];
  };

  const clearTimers = () => {
    window.clearTimeout(typingTimer);
    window.clearTimeout(erasingTimer);
  };

  const resetConsole = () => {
    clearTimers();
    position = 0;
    consoleText.textContent = idleMessage;
    setMode("idle");
  };

  const eraseConsole = () => {
    if (mode === "idle" || mode === "erasing") return;
    clearTimers();
    setMode("erasing");

    const eraseNext = () => {
      const current = consoleText.textContent;
      if (current.length === 0) {
        resetConsole();
        return;
      }
      consoleText.textContent = current.slice(0, Math.max(0, current.length - 4));
      erasingTimer = window.setTimeout(eraseNext, ERASE_DELAY);
    };

    eraseNext();
  };

  const typeNext = () => {
    if (mode !== "typing") return;
    if (position >= profileScript.length) {
      setMode("complete");
      return;
    }
    const character = profileScript[position++];
    consoleText.textContent += character;
    const pause = character === "\n" ? 125 : TYPE_DELAY;
    typingTimer = window.setTimeout(typeNext, pause);
  };

  launchConsole.addEventListener("click", () => {
    if (mode === "typing" || mode === "complete") {
      eraseConsole();
      return;
    }
    if (mode === "erasing") return;
    clearTimers();
    consoleText.textContent = "";
    position = 0;
    setMode("typing");
    typingTimer = window.setTimeout(typeNext, 240);
  });

  if ("IntersectionObserver" in window) {
    const terminalObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) eraseConsole();
      });
    }, { threshold: 0.08 });
    terminalObserver.observe(terminalCard);
  }
}

const revealItems = document.querySelectorAll("[data-reveal]");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.14 });

  revealItems.forEach((item) => observer.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add("is-in"));
}
