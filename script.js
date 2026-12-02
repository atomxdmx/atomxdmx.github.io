const menu = document.querySelector(".contact-menu");
if (menu) {
  const toggle = menu.querySelector(".contact-toggle");
  const panel = menu.querySelector(".menu-panel");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let closeTimer;

  const openMenu = () => {
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    window.requestAnimationFrame(() => {
      menu.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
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

    if (reduceMotion) finishClose();
    else closeTimer = window.setTimeout(finishClose, 230);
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

const revealItems = document.querySelectorAll(".section-title, .two-col, .work-card, .contact-row");
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12 });

  revealItems.forEach((item) => {
    item.classList.add("reveal");
    observer.observe(item);
  });
}
