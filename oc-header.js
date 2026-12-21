/*!
 * Overachiever Central — site header: cart count + mobile menu (+ footer year).
 *
 * Markup hooks (classes only; no ids from GHL):
 *
 *   Cart link
 *     <a class="js-cart-link" href="/cart">
 *       <i class="fa-regular fa-cart-shopping js-cart-icon" aria-hidden="true"></i>
 *       <span class="header__cart-count js-cart-count" aria-hidden="true" hidden></span>
 *       <span class="sr-only js-cart-label">Shopping cart</span>
 *     </a>
 *     - The icon switches fa-regular → fa-solid when the cart has items.
 *     - The badge shows the item count (99+ above 99) and is [hidden] when empty.
 *     - The screen-reader label reads "Shopping cart, 2 items".
 *     - The link gets [data-cart-full] when the cart has items (styling hook).
 *     GHL keeps the cart in localStorage under "cart_details_<websiteId>". That's
 *     undocumented: if GHL changes it, the link still works and simply looks empty.
 *
 *   Mobile menu
 *     <button class="js-menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu">…</button>
 *     <nav id="site-menu">…</nav>
 *     - The toggle must be display:none at sizes where the menu isn't collapsed:
 *       that's how the script knows it's in mobile mode (no breakpoint in JS).
 *     - Open: aria-expanded="true", <header> gets .is-menu-open, <html> gets
 *       .oc-menu-open (e.g. to lock page scroll). Everything outside the <header>
 *       is made inert, so Tab only reaches what's visible in the header and menu.
 *     - Closed (mobile): the menu is inert, so its links can't take focus even
 *       while it animates out.
 *     - Esc closes and returns focus to the toggle. Choosing a menu item closes it.
 *       Resizing up to desktop closes it.
 */
(function () {
  'use strict';

  var CART_PREFIX = 'cart_details_';

  /* ---------------- Cart count ---------------- */

  // Item count; 0 when there's no cart yet; null when the cart can't be read.
  function readCartCount() {
    try {
      var store = window.localStorage;
      var key = null;
      for (var i = 0; i < store.length; i++) {
        var k = store.key(i);
        if (k && k.indexOf(CART_PREFIX) === 0) { key = k; break; }
      }
      if (!key) return 0;
      var data = JSON.parse(store.getItem(key));
      if (!data || !Array.isArray(data.products)) return null;
      return data.products.reduce(function (sum, item) {
        var qty = Number(item && item.quantity);
        return sum + (qty > 0 ? Math.floor(qty) : 0);
      }, 0);
    } catch (e) {
      return null;
    }
  }

  function renderCart() {
    var count = readCartCount();
    var full = count > 0;
    var links = document.querySelectorAll('.js-cart-link');
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      var icon = link.querySelector('.js-cart-icon');
      var badge = link.querySelector('.js-cart-count');
      var label = link.querySelector('.js-cart-label');

      if (icon) {
        icon.classList.toggle('fa-solid', full);
        icon.classList.toggle('fa-regular', !full);
      }
      if (badge) {
        badge.textContent = full ? (count > 99 ? '99+' : String(count)) : '';
        badge.hidden = !full;
      }
      if (label) {
        label.textContent = full
          ? 'Shopping cart, ' + count + (count === 1 ? ' item' : ' items')
          : 'Shopping cart';
      }
      if (full) link.setAttribute('data-cart-full', '');
      else link.removeAttribute('data-cart-full');
    }
  }

  var cartQueued = false;
  function queueCart() {
    if (cartQueued) return;
    cartQueued = true;
    setTimeout(function () { cartQueued = false; renderCart(); }, 0);
  }

  function watchCart() {
    // Same tab: GHL writes the cart with localStorage.setItem, which fires no event,
    // so note writes to the cart key (Add to Cart, Buy Now, quantity changes, removal).
    try {
      ['setItem', 'removeItem'].forEach(function (name) {
        var original = Storage.prototype[name];
        Storage.prototype[name] = function (key) {
          var result = original.apply(this, arguments);
          if (String(key).indexOf(CART_PREFIX) === 0) queueCart();
          return result;
        };
      });
    } catch (e) { /* storage unavailable: load-time count only */ }

    // Other tabs, back/forward cache, and coming back to the tab.
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key.indexOf(CART_PREFIX) === 0) queueCart();
    });
    window.addEventListener('pageshow', queueCart);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) queueCart();
    });
  }

  /* ---------------- Mobile menu ---------------- */

  var inerted = [];

  function menuParts() {
    var toggle = document.querySelector('.js-menu-toggle[aria-controls]');
    var menu = toggle && document.getElementById(toggle.getAttribute('aria-controls'));
    if (!menu) return null;
    return { toggle: toggle, menu: menu, header: toggle.closest('header') || menu.parentElement };
  }

  function isOpen(p) { return p.toggle.getAttribute('aria-expanded') === 'true'; }

  // The toggle is only displayed when the menu is collapsed.
  function isMobile(p) { return p.toggle.getClientRects().length > 0; }

  function setInert(el, on) {
    if (on) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }

  // Make everything outside the header inert: each ancestor's siblings, up to <body>.
  function inertOutside(header, on) {
    if (!on) {
      inerted.forEach(function (el) { setInert(el, false); });
      inerted = [];
      return;
    }
    for (var el = header; el && el.parentElement && el !== document.body; el = el.parentElement) {
      var siblings = el.parentElement.children;
      for (var i = 0; i < siblings.length; i++) {
        var sib = siblings[i];
        if (sib === el || sib.hasAttribute('inert') || /^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(sib.tagName)) continue;
        setInert(sib, true);
        inerted.push(sib);
      }
    }
  }

  function setMenu(p, open, returnFocus) {
    p.toggle.setAttribute('aria-expanded', String(open));
    p.header.classList.toggle('is-menu-open', open);
    document.documentElement.classList.toggle('oc-menu-open', open);
    setInert(p.menu, isMobile(p) && !open);
    inertOutside(p.header, open);
    if (!open && returnFocus) p.toggle.focus();
  }

  function syncMenu() {
    var p = menuParts();
    if (!p) return;
    if (!p.toggle.hasAttribute('aria-expanded')) p.toggle.setAttribute('aria-expanded', 'false');
    if (isOpen(p) && !isMobile(p)) setMenu(p, false, false);
    else setInert(p.menu, isMobile(p) && !isOpen(p));
  }

  function watchMenu() {
    // Delegated, so it keeps working if GHL re-renders the header.
    document.addEventListener('click', function (e) {
      var p = menuParts();
      if (!p) return;
      if (p.toggle.contains(e.target)) {
        setMenu(p, !isOpen(p), false); // focus stays on the toggle
        return;
      }
      // A menu choice: close without moving focus (the next page, the section
      // or the popup takes it).
      if (isOpen(p) && p.menu.contains(e.target) && e.target.closest('a[href], button')) {
        setMenu(p, false, false);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var p = menuParts();
      if (p && isOpen(p)) setMenu(p, false, true);
    });

    // oc-popup.js asks before returning focus to an opener. If the opener is a
    // menu button that's now hidden, send focus to the menu toggle instead.
    document.addEventListener('oc:returnfocus', function (e) {
      var p = menuParts();
      if (p && p.menu.contains(e.target) && p.menu.hasAttribute('inert')) {
        e.preventDefault();
        p.toggle.focus();
      }
    });

    var resizeQueued = false;
    window.addEventListener('resize', function () {
      if (resizeQueued) return;
      resizeQueued = true;
      requestAnimationFrame(function () { resizeQueued = false; syncMenu(); });
    });
  }

  /* ---------------- Start ---------------- */

  /* ---------------- Footer year ---------------- */

  // <span class="js-year">2026</span> keeps the copyright year current.
  function renderYear() {
    var year = String(new Date().getFullYear());
    var spans = document.querySelectorAll('.js-year');
    for (var i = 0; i < spans.length; i++) spans[i].textContent = year;
  }

  function refresh() { renderCart(); syncMenu(); renderYear(); }

  watchCart();
  watchMenu();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
  window.addEventListener('load', refresh); // after GHL finishes rendering
})();
