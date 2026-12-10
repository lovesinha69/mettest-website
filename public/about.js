const photoViewer = document.getElementById('photoLightbox');
photoViewer.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = [...photoViewer.querySelectorAll('button')].filter(button => button.offsetWidth);
  const first = controls[0], last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
