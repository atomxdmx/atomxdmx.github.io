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

const codeTabs = [...document.querySelectorAll("[data-code-tab]")];
const codePanels = [...document.querySelectorAll("[data-code-panel]")];
codeTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = document.getElementById(tab.getAttribute("aria-controls"));
    if (!target || !target.hidden) return;

    codeTabs.forEach((item) => {
      const selected = item === tab;
      item.classList.toggle("is-selected", selected);
      item.setAttribute("aria-pressed", String(selected));
    });

    codePanels.forEach((panel) => {
      panel.hidden = panel !== target;
      panel.classList.remove("is-entering");
    });

    target.hidden = false;
    target.classList.add("is-entering");
    window.requestAnimationFrame(() => target.classList.remove("is-entering"));
  });
});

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
