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

const profileConsole = document.querySelector("#profile-console");
const launchConsole = document.querySelector("#terminal-launch");
if (profileConsole && launchConsole) {
  const consoleText = profileConsole.querySelector("#console-text");
  const consoleClose = profileConsole.querySelector(".console-close");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const profileScript = [
    "$ whoami",
    "Дмитрий — начинающий веб-разработчик",
    "",
    "$ cat about.txt",
    "Учусь создавать красивые и действительно рабочие сайты.",
    "Изучаю HTML и CSS, проверяю, чтобы страницы были удобны на телефоне.",
    "",
    "$ ls ~/projects",
    "Пока пусто — собираю свой первый проект.",
    "",
    "$ echo $NEXT",
    "Больше практики. Больше готовых работ."
  ].join("\n");
  let typingTimer;
  let erasingTimer;
  let closingTimer;
  let isClosing = false;

  const clearConsoleTimers = () => {
    window.clearTimeout(typingTimer);
    window.clearTimeout(erasingTimer);
    window.clearTimeout(closingTimer);
  };

  const typeProfile = () => {
    let position = 0;
    const typeNext = () => {
      if (position >= profileScript.length || isClosing) return;
      const character = profileScript[position++];
      consoleText.textContent += character;
      const delay = character === "\n" ? 110 : character === " " ? 7 : 13;
      typingTimer = window.setTimeout(typeNext, delay);
    };

    if (reduceMotion) {
      consoleText.textContent = profileScript;
      return;
    }
    typeNext();
  };

  const finishClose = () => {
    profileConsole.classList.remove("is-visible");
    closingTimer = window.setTimeout(() => {
      if (profileConsole.open) profileConsole.close();
    }, reduceMotion ? 180 : 660);
  };

  const eraseProfile = () => {
    const eraseNext = () => {
      const visibleText = consoleText.textContent;
      if (!visibleText.length) {
        finishClose();
        return;
      }
      consoleText.textContent = visibleText.slice(0, Math.max(0, visibleText.length - 4));
      erasingTimer = window.setTimeout(eraseNext, reduceMotion ? 0 : 11);
    };

    eraseNext();
  };

  const closeProfileConsole = () => {
    if (!profileConsole.open || isClosing) return;
    isClosing = true;
    window.clearTimeout(typingTimer);
    consoleClose.disabled = true;
    eraseProfile();
  };

  launchConsole.addEventListener("click", () => {
    if (profileConsole.open) return;
    clearConsoleTimers();
    isClosing = false;
    consoleText.textContent = "";
    profileConsole.showModal();
    window.requestAnimationFrame(() => profileConsole.classList.add("is-visible"));
    consoleClose.focus({ preventScroll: true });
    typingTimer = window.setTimeout(typeProfile, reduceMotion ? 0 : 520);
  });

  consoleClose.addEventListener("click", closeProfileConsole);
  profileConsole.addEventListener("click", (event) => {
    if (event.target === profileConsole) closeProfileConsole();
  });
  profileConsole.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeProfileConsole();
  });
  profileConsole.addEventListener("close", () => {
    clearConsoleTimers();
    profileConsole.classList.remove("is-visible");
    consoleText.textContent = "";
    consoleClose.disabled = false;
    isClosing = false;
    launchConsole.focus({ preventScroll: true });
  });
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
