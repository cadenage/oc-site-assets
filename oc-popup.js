/*!
 * oc-popup.js: open GHL popups from custom-HTML buttons, make them keyboard
 * accessible, and (optionally) replace GHL's form thank-you screen with a toast.
 * Styles: oc-style components/_ghl-popup.scss and _toast.scss.
 *
 * Each page registers its popups (before or after this file loads):
 *
 *   <script>
 *     window.ocPopups = window.ocPopups || [];
 *     ocPopups.push({
 *       opener: '.js-wwd-open',             // your buttons/links (CSS selector)
 *       openerText: 'Contact Us',           // optional: also GHL nav links with this exact text
 *       trigger: '.oc-trigger-wwd',         // class you added to the hidden GHL "Open Popup" button
 *       toast: {                            // optional: omit to keep GHL's thank-you screen
 *         title: 'Thanks — we’ve got it.',
 *         body: 'Dana’s team will reach out by email or phone to find the right fit.'
 *       }
 *     });
 *   </script>
 *
 * In GHL, for each popup:
 *   - add a Button element with action "Open Popup", hide it on all devices, and give it
 *     a class (e.g. oc-trigger-wwd). Use the class, not GHL's #button-… id: the id is
 *     different on every page and changes if the button is re-added.
 *   - set the popup's "Show popup on" to None so only these buttons open it.
 */
(function () {
  'use strict';

  var TOAST_TIME = 8000; // ms; paused while the toast is hovered or focused

  // Return focus to the opener, but ask first: oc-header.js cancels this event when
  // the opener is inside the closed mobile menu, and focuses the menu toggle instead.
  function returnFocus(opener) {
    if (!opener || !opener.isConnected) return;
    var allowed = opener.dispatchEvent(new CustomEvent('oc:returnfocus', { bubbles: true, cancelable: true }));
    if (allowed) opener.focus();
  }
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), ' +
    'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var configs = [];
  var opener = null;
  var region = null;

  // ---------- Toast ----------
  function toastRegion() {
    if (region) return region;
    region = document.createElement('div');
    region.className = 'oc-toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
    return region;
  }

  function showToast(text) {
    var host = toastRegion();
    host.textContent = '';
    var toast = document.createElement('div');
    toast.className = 'oc-toast';
    toast.innerHTML =
      '<span class="oc-toast__icon" aria-hidden="true"></span>' +
      '<div class="oc-toast__text"><p class="oc-toast__title"></p><p class="oc-toast__body"></p></div>' +
      '<button class="oc-toast__close" type="button" aria-label="Dismiss"></button>';
    toast.querySelector('.oc-toast__title').textContent = text.title || '';
    toast.querySelector('.oc-toast__body').textContent = text.body || '';
    if (!text.body) toast.querySelector('.oc-toast__body').remove();

    var timer = null;
    function dismiss() {
      clearTimeout(timer);
      var hadFocus = toast.contains(document.activeElement);
      toast.remove();
      if (hadFocus) returnFocus(opener);
    }
    function start() {
      clearTimeout(timer);
      timer = setTimeout(dismiss, TOAST_TIME);
    }
    toast.querySelector('.oc-toast__close').addEventListener('click', dismiss);
    toast.addEventListener('mouseenter', function () { clearTimeout(timer); });
    toast.addEventListener('mouseleave', start);
    toast.addEventListener('focusin', function () { clearTimeout(timer); });
    toast.addEventListener('focusout', start);
    host.appendChild(toast);
    start();
  }

  // ---------- Popup ----------
  function openPopup() { return document.querySelector('.hl_main_popup.show'); }

  function prepare(popup, config) {
    // Your custom-HTML title, or the first GHL Heading element in the popup
    var title = popup.querySelector('.modal-title, .c-heading h1, .c-heading h2, .c-heading h3');
    var close = popup.querySelector('.closeLPModal');
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-modal', 'true');
    if (title) {
      title.id = title.id || popup.id + '-title';
      title.setAttribute('tabindex', '-1');
      popup.setAttribute('aria-labelledby', title.id);
    }
    if (close) {
      close.setAttribute('role', 'button');
      close.setAttribute('tabindex', '0');
      close.setAttribute('aria-label', 'Close');
    }

    // GHL adds .thank-you-message after a successful submit
    var formWatcher = null;
    function sent() { return popup.querySelector('.thank-you-message'); }
    function finish() {
      if (formWatcher) formWatcher.disconnect();
      showToast(config.toast);
      if (close) close.click();
    }

    // When the popup closes, return focus to the opener. Websites swap .show for
    // .hide; funnel pages remove the popup from the page, so watch for both.
    var hideWatcher = new MutationObserver(function () {
      if (popup.isConnected && popup.classList.contains('show')) return;
      hideWatcher.disconnect();
      if (formWatcher) formWatcher.disconnect();
      returnFocus(opener);
    });
    hideWatcher.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });

    if (config.toast) {
      if (sent()) { finish(); return; } // reopened after sending
      formWatcher = new MutationObserver(function () { if (sent()) finish(); });
      formWatcher.observe(popup, { childList: true, subtree: true });
    }
    (title || close || popup).focus();
  }

  function whenShown(config, tries) {
    var popup = openPopup();
    if (popup) { prepare(popup, config); return; }
    if (tries > 0) setTimeout(function () { whenShown(config, tries - 1); }, 50);
  }

  function open(config, button) {
    var trigger = document.querySelector(config.trigger);
    if (!trigger) return false;
    opener = button;
    (trigger.querySelector('button, a') || trigger).click();
    whenShown(config, 20);
    return true;
  }

  function configFor(target) {
    for (var i = 0; i < configs.length; i++) {
      var c = configs[i];
      var hit = c.opener && target.closest(c.opener);
      if (!hit && c.openerText) {
        var link = target.closest('.mega-menu-link');
        if (link && link.textContent.trim() === c.openerText) hit = link;
      }
      if (hit) return { config: c, button: hit };
    }
    return null;
  }

  // Capture phase, so it runs before GHL's own nav-link handling
  document.addEventListener('click', function (event) {
    var match = configFor(event.target);
    if (!match) return;
    if (open(match.config, match.button)) event.preventDefault();
  }, true);

  // Esc closes, Enter/Space work on the close button, Tab stays inside the popup
  document.addEventListener('keydown', function (event) {
    var popup = openPopup();
    if (!popup) return;
    var close = popup.querySelector('.closeLPModal');
    if (event.key === 'Escape' && close) { close.click(); return; }
    if ((event.key === 'Enter' || event.key === ' ') && event.target === close) {
      event.preventDefault();
      close.click();
      return;
    }
    if (event.key !== 'Tab') return;
    var items = Array.prototype.filter.call(popup.querySelectorAll(FOCUSABLE), function (el) {
      return el.offsetParent !== null;
    });
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !popup.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // ---------- Registration ----------
  function register(config) {
    if (config && config.trigger) configs.push(config);
  }
  var queued = window.ocPopups || [];
  window.ocPopups = { push: register };
  for (var i = 0; i < queued.length; i++) register(queued[i]);
})();
