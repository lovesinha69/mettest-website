(() => {
  const nav = document.querySelector('nav.nav');
  const links = document.getElementById('navLinks');
  const toggle = nav.querySelector('.nav-toggle');
  function closeMenu() {
    links.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && links.classList.contains('open')) {
      closeMenu();
      toggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target) || event.target.closest('a')) closeMenu();
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget && !nav.contains(event.relatedTarget)) closeMenu();
  });
  matchMedia('(max-width:860px)').addEventListener('change', closeMenu);
  window.addEventListener('pageshow', closeMenu);
})();
