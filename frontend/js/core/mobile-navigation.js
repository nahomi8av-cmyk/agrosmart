export function initializeMobileNavigation() {
  const app = document.getElementById("app");
  const sidebar = document.getElementById("app-sidebar");
  const overlay = document.getElementById("sidebar-overlay");

  const main = document.querySelector(".app-main");
  const skipLink = document.querySelector(".skip-link");

  const toggleButton = document.getElementById(
    "sidebar-toggle-button"
  );

  const closeButton = document.getElementById(
    "sidebar-close-button"
  );

  const mobileMedia = window.matchMedia(
    "(max-width: 1024px)"
  );

  let isOpen = false;

  function openSidebar() {
    if (!mobileMedia.matches || isOpen) {
      return;
    }

    isOpen = true;

    app.classList.add("sidebar-open");
    document.body.classList.add("sidebar-scroll-lock");

    sidebar.inert = false;
    main.inert = true;
    skipLink.inert = true;

    overlay.hidden = false;

    toggleButton.setAttribute("aria-expanded", "true");

    sidebar.setAttribute("role", "dialog");
    sidebar.setAttribute("aria-modal", "true");

    closeButton.focus();
  }

  function closeSidebar({ restoreFocus = true } = {}) {
    const wasOpen = isOpen;

    isOpen = false;

    app.classList.remove("sidebar-open");
    document.body.classList.remove("sidebar-scroll-lock");

    main.inert = false;
    skipLink.inert = false;

    overlay.hidden = true;

    toggleButton.setAttribute("aria-expanded", "false");

    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");

    if (mobileMedia.matches && wasOpen && restoreFocus) {
      toggleButton.focus();
    }

    sidebar.inert = mobileMedia.matches;
  }

  function synchronizeLayout() {
    const isMobile = mobileMedia.matches;
    const focusedElement = document.activeElement;

    toggleButton.hidden = !isMobile;
    closeButton.hidden = !isMobile;

    closeSidebar({ restoreFocus: false });

    if (isMobile && sidebar.contains(focusedElement)) {
      toggleButton.focus();
    }

    if (
      !isMobile &&
      [toggleButton, closeButton].includes(focusedElement)
    ) {
      sidebar.querySelector(
        ".sidebar-link.is-active"
      )?.focus();
    }
  }

  toggleButton.addEventListener("click", openSidebar);

  closeButton.addEventListener("click", () => {
    closeSidebar();
  });

  overlay.addEventListener("click", () => {
    closeSidebar();
  });

  sidebar.addEventListener("click", (event) => {
    const navigationLink = event.target.closest(
      'a[href^="#/"]'
    );

    if (navigationLink && isOpen) {
      closeSidebar();
    }
  });

  window.addEventListener("hashchange", () => {
    if (isOpen) {
      closeSidebar();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!isOpen) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeSidebar();
      return;
    }

    if (event.key === "Tab") {
      const focusableElements = [
        ...sidebar.querySelectorAll(
          "a[href], button:not([disabled]):not([hidden])"
        )
      ];

      const first = focusableElements[0];
      const last = focusableElements.at(-1);

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first?.focus();
      }
    }
  });

  mobileMedia.addEventListener(
    "change",
    synchronizeLayout
  );

  synchronizeLayout();
}