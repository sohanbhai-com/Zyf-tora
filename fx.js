/* fx.js — visual effects only (scroll reveal, ripple, progress bar). Never touches app logic. */
(function () {
    'use strict';
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- scroll progress bar ---------- */
    var bar = document.createElement('div');
    bar.id = 'fx-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    var ticking = false;
    function updateBar() {
        var h = document.documentElement;
        var max = (h.scrollHeight - window.innerHeight) || 1;
        var p = Math.min(1, Math.max(0, (window.pageYOffset || h.scrollTop) / max));
        bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        ticking = false;
    }
    window.addEventListener('scroll', function () {
        if (!ticking) { ticking = true; window.requestAnimationFrame(updateBar); }
    }, { passive: true });
    updateBar();

    /* ---------- ripple on tap ---------- */
    var RIPPLE = '.swal2-confirm, #header-login-container button, #app-content button[style*="#001b2e"], .game-card, .product-card, #extra-links a';
    document.addEventListener('pointerdown', function (e) {
        if (reduce) return;
        var t = e.target && e.target.closest ? e.target.closest(RIPPLE) : null;
        if (!t) return;
        t.classList.add('fx-rip');
        var r = t.getBoundingClientRect();
        var size = Math.max(r.width, r.height) * 2;
        var s = document.createElement('span');
        s.className = 'fx-ripple';
        s.style.width = s.style.height = size + 'px';
        s.style.left = (e.clientX - r.left - size / 2) + 'px';
        s.style.top = (e.clientY - r.top - size / 2) + 'px';
        t.appendChild(s);
        setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 700);
    }, { passive: true });

    /* ---------- scroll reveal for dynamically rendered cards ---------- */
    if (reduce || !('IntersectionObserver' in window)) return;

    var SEL = '.game-section-title, .game-card, .step-card, #extra-links a';
    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var el = en.target;
            io.unobserve(el);
            el.classList.remove('fx-pre');
            el.classList.add('fx-in');
            el.addEventListener('animationend', function done(ev) {
                if (ev.target !== el) return;
                el.classList.remove('fx-in');
                el.removeEventListener('animationend', done);
            });
        });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });

    var queued = false;
    function scan() {
        queued = false;
        var list = document.querySelectorAll(SEL);
        var n = 0;
        for (var i = 0; i < list.length; i++) {
            var el = list[i];
            if (el.getAttribute('data-fx')) continue;
            el.setAttribute('data-fx', '1');
            el.style.setProperty('--i', String(Math.min(n, 10)));
            el.classList.add('fx-pre');
            io.observe(el);
            n++;
        }
    }
    function queue() {
        if (!queued) { queued = true; window.requestAnimationFrame(scan); }
    }

    var root = document.getElementById('app-content') || document.body;
    new MutationObserver(queue).observe(root, { childList: true, subtree: true });
    queue();
})();
