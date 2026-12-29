/* Telegram Mini App: অটো লগইন ও মনিটেগ অ্যাড */
(function () {
    setTimeout(function () { var s = document.getElementById('splash'); if (s) s.remove(); }, 1500);
    var tg = window.Telegram && window.Telegram.WebApp;
    if (!tg || !tg.initData) return;   // টেলিগ্রামের বাইরে কিছুই হবে না
    var zone = document.currentScript.getAttribute('data-zone');
    tg.ready();
    tg.expand();

    API.get('/api/auth/me').then(function (before) {
        return API.post('/api/auth/telegram', { initData: tg.initData }).then(function (after) {
            var btn = document.getElementById('nav-admin');
            if (btn && after.user.isAdmin) btn.style.display = 'flex';
            var changed = !before.user || before.user.uid !== after.user.uid;
            // কুকি ব্লক থাকলে বারবার রিলোড যেন না হয়
            if (changed && !sessionStorage.getItem('tgReload')) {
                sessionStorage.setItem('tgReload', '1');
                location.reload();
            }
        });
    }).catch(function (e) { console.warn('Telegram login:', e.message); });

    var show = zone && window['show_' + zone];
    if (show) {
        // In-App Interstitial: প্রতি ৬ মিনিটে সর্বোচ্চ ২টি, ব্যবধান ৩০ সেকেন্ড
        show({ type: 'inApp', inAppSettings: { frequency: 2, capping: 0.1, interval: 30, timeout: 5, everyPage: false } });
    }
})();
