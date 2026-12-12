document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("nav-open", !open);
      document.body.classList.toggle("menu-open", !open);
    });
    nav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
      toggle.setAttribute("aria-expanded", "false");
      nav.classList.remove("nav-open");
      document.body.classList.remove("menu-open");
    }));
  }

  document.querySelectorAll(".newsletter-form").forEach(form => form.addEventListener("submit", event => {
    event.preventDefault();
    const message = form.querySelector(".form-message");
    if (message) message.textContent = "Спасибо! Форма демонстрационная: подписка пока не отправляется на сервер.";
    form.reset();
  }));

  const contactForm = document.querySelector("#contact-form");
  contactForm?.addEventListener("submit", event => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    const message = contactForm.querySelector(".form-message");
    if (message) message.textContent = "Спасибо за сообщение! Это демонстрационная форма — данные никуда не отправлены.";
    contactForm.reset();
  });
});