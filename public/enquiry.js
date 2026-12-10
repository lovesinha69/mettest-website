// All enquiry dialogs submit to the same public Formspree endpoint.
const enquiryDialog = document.getElementById('contactModal');
const enquiryForm = document.getElementById('contactForm');
let enquiryOpener;
function openContactModal(opener) {
  enquiryOpener = opener || document.activeElement;
  enquiryDialog.classList.add('open');
  document.body.style.overflow = 'hidden';
  document.getElementById('modalFormView').style.display = 'block';
  document.getElementById('modalSuccessView').style.display = 'none';
  enquiryDialog.querySelector('.modal-box').scrollTop = 0;
  enquiryDialog.querySelector('.modal-close').focus({preventScroll:true});
}
function closeContactModal() {
  if (!enquiryDialog.classList.contains('open')) return;
  enquiryDialog.classList.remove('open');
  document.body.style.overflow = '';
  if (enquiryOpener?.isConnected) enquiryOpener.focus({preventScroll:true});
}
enquiryDialog.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeContactModal();
    return;
  }
  if (event.key !== 'Tab') return;
  const controls = [...enquiryDialog.querySelectorAll('button, input, select, textarea, a[href]')]
    .filter(element => element.tabIndex >= 0 && !element.disabled && element.getClientRects().length);
  const current = controls.indexOf(document.activeElement);
  const next = event.shiftKey ? current - 1 : current + 1;
  event.preventDefault();
  controls[(next + controls.length) % controls.length].focus();
});
function showFormError(message) {
  document.getElementById('cf-error-text').textContent = message + ' ';
  document.getElementById('cf-error').style.display = 'block';
}
async function submitContactForm(event) {
  event.preventDefault();
  const button = document.getElementById('cf-submit');
  if (button.disabled || !enquiryForm.reportValidity()) return;
  document.getElementById('cf-error').style.display = 'none';
  const label = button.textContent;
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 30000);
  button.disabled = true;
  button.textContent = 'Sending…';
  try {
    const response = await fetch(enquiryForm.action, {
      method: 'POST',
      headers: {Accept:'application/json'},
      body: new FormData(enquiryForm),
      signal: request.signal
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const details = Array.isArray(body?.errors) ? body.errors.map(e => e.message).filter(Boolean).join(' ') : '';
      showFormError(('Your enquiry could not be sent. ' + details).trim());
      return;
    }
    enquiryForm.reset();
    document.getElementById('modalFormView').style.display = 'none';
    const success = document.getElementById('modalSuccessView');
    success.style.display = 'block';
    if (enquiryDialog.classList.contains('open')) success.querySelector('h2').focus();
  } catch {
    showFormError(request.signal.aborted
      ? 'Delivery could not be confirmed in time. Your details are still here. You can contact us by email or phone.'
      : 'Your enquiry could not be confirmed. Please check your connection.');
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
    button.textContent = label;
  }
}
