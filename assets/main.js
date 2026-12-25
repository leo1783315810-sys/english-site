document.addEventListener('DOMContentLoaded', function () {

  /* Header: solid background after scrolling past the hero top */
  var header = document.getElementById('header');
  function onScroll() {
    if (window.scrollY > 40) header.classList.add('scrolled');
    else header.classList.remove('scrolled');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Reveal on scroll */
  var revealTargets = document.querySelectorAll(
    '.section-head, .cat, .why-item, .feature-band-media, .feature-band-text, .steps li, .cta-text, .contact-form'
  );
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

    revealTargets.forEach(function (el, i) {
      el.classList.add('reveal');
      el.style.transitionDelay = (Math.min(i % 3, 2) * 70) + 'ms';
      io.observe(el);
    });
  }

  /* Smooth anchor offset for fixed header */
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var id = this.getAttribute('href');
      if (id === '#' || id.length < 2) return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      var top = target.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });

  /* Inquiry form */
  var form = document.getElementById('inquiry-form') || document.querySelector('.contact-form');
  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      var note = form.querySelector('.form-note');
      var submitBtn = form.querySelector('button[type="submit"]');
      var originalLabel = submitBtn ? submitBtn.textContent : 'Send inquiry';
      var nameField = form.querySelector('[name="name"]');
      var contactField = form.querySelector('[name="contact"]');
      var needField = form.querySelector('[name="need"]');
      var honeyField = form.querySelector('[name="_honey"]');

      var name = nameField ? String(nameField.value).trim() : '';
      var contact = contactField ? String(contactField.value).trim() : '';
      var need = needField ? String(needField.value).trim() : '';
      var honey = honeyField ? String(honeyField.value).trim() : '';

      var successMessage = 'Inquiry sent — we will reply shortly. For the fastest response, message us on WhatsApp: +86 186 7676 5341.';
      var errorMessage = 'Could not send right now — please message us directly on WhatsApp (+86 186 7676 5341) or email 1783315810@qq.com.';

      function setNote(text, isError) {
        if (!note) return;
        note.textContent = text;
        if (isError) note.classList.add('is-error');
        else note.classList.remove('is-error');
      }

      function restoreButton() {
        if (!submitBtn) return;
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }

      if (honey) {
        setNote(successMessage, false);
        form.reset();
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }
      if (note) note.classList.remove('is-error');
      setNote('Sending your inquiry...', false);

      var payload = {
        name: name,
        contact: contact,
        need: need,
        page: window.location.href,
        _subject: 'New Wholesale Inquiry — damonsurplus.com',
        _template: 'table',
        _captcha: 'false',
        _honey: ''
      };
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        payload._replyto = contact;
      }

      try {
        var response = await fetch('https://formsubmit.co/ajax/leo1783315810@gmail.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        });
        var data = {};
        try {
          data = await response.json();
        } catch (parseError) {
          data = {};
        }
        if (response.ok && (data.success === true || data.success === 'true')) {
          setNote(successMessage, false);
          form.reset();
        } else {
          setNote(errorMessage, true);
        }
      } catch (networkError) {
        setNote(errorMessage, true);
      } finally {
        restoreButton();
      }
    });
  }
});
