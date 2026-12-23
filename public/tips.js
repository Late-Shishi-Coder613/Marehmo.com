/* Shows a short explanation when the mouse rests on a button, or when the keyboard reaches it. Used by the site and the backend. */
(function () {
  'use strict';
  var WHAT = 'a,button,summary,label,select,.chip,dt,[data-tip]';
  window.JFM_TIPS = function (explain) {
    var box = document.createElement('div'), on = null, timer = 0;
    box.id = 'tip'; box.setAttribute('role', 'tooltip'); box.hidden = true;
    document.body.appendChild(box);
    function find(t) { // the nearest thing that has an explanation
      for (var n = t && t.closest ? t.closest(WHAT) : null; n; n = n.parentElement && n.parentElement.closest(WHAT)) {
        var s = n.getAttribute('data-tip') || explain(n);
        if (s) return { node: n, text: s };
      }
      return null;
    }
    function hide() { clearTimeout(timer); if (on) on.removeAttribute('aria-describedby'); on = null; box.hidden = true; }
    function show(f) {
      hide(); on = f.node; box.textContent = f.text; box.hidden = false; on.setAttribute('aria-describedby', 'tip');
      var r = on.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, below = r.bottom + 8;
      box.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - 8)) + 'px';
      box.style.top = (below + h > window.innerHeight - 8 && r.top - h - 8 > 0 ? r.top - h - 8 : below) + 'px';
    }
    document.addEventListener('mouseover', function (ev) {
      var f = find(ev.target);
      if (f && f.node === on) return;
      hide();
      if (f && !window.matchMedia('(any-hover:none)').matches) timer = setTimeout(function () { if (document.contains(f.node)) show(f); }, 350);
    });
    document.addEventListener('focusin', function (ev) {
      var keys = false; try { keys = ev.target.matches(':focus-visible'); } catch (e) { /* older browser */ }
      if (!keys || /^(INPUT|TEXTAREA)$/.test(ev.target.tagName) && ev.target.type !== 'checkbox') return hide();
      var f = find(ev.target); if (f) show(f); else hide();
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') hide(); });
    ['mousedown', 'focusout'].forEach(function (k) { document.addEventListener(k, hide); });
    window.addEventListener('scroll', hide, true);
    window.JFM_TIPS.find = find;
  };
})();
