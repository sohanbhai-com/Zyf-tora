
    // Declared early so init code can safely use them
    let recentOrdersUnsub = null;
    let tutorialLink = '';
    let supportLink = '';
    let sliderInterval = null;
    let sliderIdx = 0;
    let sliderBound = false;
    let currentDepositAmount = 0;
    let currentPaymentMethod = '';
    let currentSenderNumber = '';

    let currentUser = null;
    let userPhotoURL = '';
    let userBalance = 0;
    let selectedProduct = null
    let howToVideoId = "dQw4w9WgXcQ"; // Default video ID

    // --- Load How to Claim Coin Video from Admin Panel ---
    function loadHowToVideo() {
        API.get('/api/settings').then((doc) => {
            if (doc && doc.howToAddMoney) {
                howToVideoId = doc.howToAddMoney;
                updateVideoFrame();
            }
        }).catch((error) => {
            console.log("Error loading video settings:", error);
        });
    }

    // --- Update Video Frame ---
    function updateVideoFrame() {
        const videoFrame = document.getElementById("new-tutorial-video");
        if (videoFrame) {
            videoFrame.src = `https://www.youtube.com/embed/${howToVideoId}`;
        }
        const oldFrame = document.getElementById("how-to-add-money-video");
        if(oldFrame) oldFrame.src = `https://www.youtube.com/embed/${howToVideoId}`;
    }
    let selectedGameId = null;
    let selectedGameName = "";
    let selectedGameType = 'uid';
    let gamesData = {};
    let siteTitle = document.title;
    let currentSecId = 'home';
    let markGamesReady;
    const gamesReady = new Promise((resolve) => { markGamesReady = resolve; });

    // --- গেমের আলাদা লিংক: /topup/(গেমের-নাম)/(স্লট নাম্বার) ---
    function gameSlug(name) {
        return String(name || '').toLowerCase().replace(/[\uFE00-\uFE0F\u200D]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'game';
    }
    function gamePath(gameId) {
        const slot = Object.keys(gamesData).indexOf(gameId) + 1;
        return slot ? '/topup/' + encodeURIComponent(gameSlug(gamesData[gameId].name)) + '/' + slot : '/topup';
    }
    function gameIdFromURL() {
        const m = location.pathname.match(/^\/topup\/([^/]+)\/(\d+)\/?$/i);
        if (!m) return null;
        let slug;
        try { slug = decodeURIComponent(m[1]).toLowerCase(); } catch (e) { return null; }
        const ids = Object.keys(gamesData);
        const bySlot = ids[Number(m[2]) - 1];
        if (bySlot && gameSlug(gamesData[bySlot].name) === slug) return bySlot;
        return ids.find((id) => gameSlug(gamesData[id].name) === slug) || null;
    }
    function updateTitle() {
        const game = currentSecId === 'topup' && gamesData[selectedGameId];
        document.title = game ? (siteTitle + ' ' + String(game.name).trim() + '').trim() : siteTitle;
    }
    function openGameFromURL() {
        const path = location.pathname;
        gamesReady.then(() => {
            if (location.pathname !== path) return;   // এর মধ্যে অন্য পেজে চলে গেলে
            const id = gameIdFromURL();
            if (!id) { showSec('home', { replace: true }); return; }
            const g = gamesData[id];
            if (g.type === 'link') {
                if (/^https?:\/\//i.test((g.targetLink || '').trim())) location.replace(g.targetLink.trim());
                else showSec('home', { replace: true });
                return;
            }
            openTopUpPage(id, g.name, g.image);
        });
    }
    // ✅ Auto Payment Flag
    let isAutoPayEnabled = false;
    // ✅ New State for Payment Selection
    let selectedPaymentMethod = 'wallet'; // 'wallet' or 'instant'
    // ✅ State to track if we are in Direct Buy mode (Instant Pay)
    let isDirectBuy = false;
    let pendingDirectOrder = null;


    function loadGlobalSettings() {
        API.watchDoc('/api/settings', (doc) => {
            if (doc.exists) {
                const data = doc.data();
                const logoUrl = '/logo.png';
                                
                isAutoPayEnabled = data.autoPayEnabled === true;
                coinsPerTaka = data.instantPay ? Number(data.coinsPerTaka) : 0;
                updateNeed();
                
                // document.getElementById('auth-logo-img').src = logoUrl; // Removed in new UI
                document.getElementById('header-logo-img').src = logoUrl;

                // Sync logos for new payment UI
                document.getElementById('step2-logo').src = logoUrl;
                document.getElementById('step2-center-logo').src = logoUrl;
                document.getElementById('pay-site-logo-small').src = logoUrl;

                if (data.siteName && data.siteName.trim()) {
                    const nm = data.siteName.trim();
                    siteTitle = nm;
                    updateTitle();
                    document.querySelectorAll('.site-name, .am-site-name').forEach(el => el.textContent = nm);
                }
            }
        });
    }
    loadGlobalSettings();
    loadHowToVideo();

    // --- 2. AUTH LOGIC ---
    function toggleAuth(view) {
        if(view === 'login') {
            document.getElementById('login-view').classList.remove('hidden');
            document.getElementById('register-view').classList.add('hidden');
        } else {
            document.getElementById('login-view').classList.add('hidden');
            document.getElementById('register-view').classList.remove('hidden');
        }
    }

    function handleRegister() {
        const name = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const pass = document.getElementById('reg-pass').value;
        const pass2 = document.getElementById('reg-pass2').value;
        const phone = document.getElementById('reg-phone').value.trim();
        if(!name || !email || !pass) return Swal.fire('Error', 'Please fill all fields', 'error');
        if(pass !== pass2) return Swal.fire('Error', 'Passwords do not match', 'error');

        Swal.showLoading();
        API.post('/api/auth/register', { name, email, password: pass, phone })
            .then((r) => {
                onAuthChanged(r.user);
                Swal.fire('Success', 'Account Created!', 'success');
                showSec('home');
            })
            .catch((err) => Swal.fire('Error', err.message, 'error'));
    }

    function handleLogin() {
        const email = document.getElementById('login-email').value.trim();
        const pass = document.getElementById('login-pass').value;
        if(!email || !pass) return;
        Swal.showLoading();
        API.post('/api/auth/login', { email, password: pass })
            .then((r) => {
                onAuthChanged(r.user);
                showSec('home');
                Swal.close();
            })
            .catch((err) => Swal.fire('Login Failed', err.message, 'error'));
    }

    function openProfileDrawer() {
        const panel = document.getElementById('drawer-panel');
        panel.removeAttribute('inert');
        panel.classList.add('open');
        const ov = document.getElementById('drawer-overlay');
        ov.classList.remove('opacity-0', 'pointer-events-none');
        document.getElementById('profile-drawer').classList.remove('pointer-events-none');
        // Bottom nav stays on top: drawer slides in behind it
        const nav = document.getElementById('bottom-nav');
        if (nav) {
            nav.style.zIndex = '75';
            panel.style.bottom = nav.offsetHeight + 'px';
        }
    }
    function closeProfileDrawer() {
        const panel = document.getElementById('drawer-panel');
        if (panel.contains(document.activeElement)) document.activeElement.blur();
        panel.setAttribute('inert', '');
        panel.classList.remove('open');
        const ov = document.getElementById('drawer-overlay');
        ov.classList.add('opacity-0', 'pointer-events-none');
        const wrap = document.getElementById('profile-drawer');
        wrap.classList.add('pointer-events-none');
        const nav = document.getElementById('bottom-nav');
        if (nav) setTimeout(() => { if (panel.hasAttribute('inert')) nav.style.zIndex = ''; }, 300);
        // make sure the clipped wrapper never stays scrolled sideways
        wrap.scrollLeft = 0;
        if (wrap.firstElementChild) wrap.firstElementChild.scrollLeft = 0;
    }
    function drawerGo(sec) {
        closeProfileDrawer();
        showSec(sec);
    }
    function drawerSoon(name) {
        closeProfileDrawer();
        Swal.fire({ title: name, text: 'This feature is coming soon!', icon: 'info', returnFocus: false });
    }

    // Notice ticker: constant reading speed regardless of text length
    function updateNoticeSpeed() {
        const track = document.getElementById('notice-track');
        const scroller = document.getElementById('notice-scroll');
        if (!track || !scroller) return;
        const cw = track.clientWidth;
        const tw = scroller.scrollWidth;
        if (!cw || !tw) return;
        const speed = 45; // pixels per second
        scroller.style.setProperty('--from', cw + 'px');
        scroller.style.setProperty('--to', (-tw) + 'px');
        scroller.style.animationDuration = Math.max(8, (cw + tw) / speed) + 's';
    }
    window.addEventListener('load', updateNoticeSpeed);
    window.addEventListener('resize', updateNoticeSpeed);
    (function () {
        const t = document.getElementById('notice-text');
        if (t && window.MutationObserver) {
            new MutationObserver(updateNoticeSpeed).observe(t, { childList: true, characterData: true, subtree: true });
        }
        updateNoticeSpeed();
    })();

    function updateTopupAuthState() {
        const loggedIn = !!currentUser;
        const set = (id, show) => { const el = document.getElementById(id); if (el) el.classList.toggle('hidden', !show); };
        set('topup-balance-row', loggedIn);
        set('buy-now-btn', loggedIn);
        set('topup-login-prompt', !loggedIn);
        set('topup-login-btn', !loggedIn);
        set('need-prefix', loggedIn);
        set('need-suffix', !loggedIn);
        set('need-dot', loggedIn);
        const need = document.getElementById('need-suffix');
        if (need && !loggedIn) need.textContent = ' টাকা।';
        else if (need) need.textContent = ' টাকা';
    }

    function openTutorial() {
        if (tutorialLink) {
            window.open(tutorialLink, '_blank', 'noopener');
        } else {
            showSec('tutorial');
        }
    }

    function showAuthPage() {
        showSec('auth');
    }

    function handleLogout() {
        API.post('/api/auth/logout').catch(() => {}).finally(() => {
            if (window._userUnsub) { window._userUnsub(); window._userUnsub = null; }
            onAuthChanged(null);
            showSec('home');
        });
    }

    function onAuthChanged(user) {
        setTimeout(initialRoute, 0);   // প্রথমবার লোডে URL অনুযায়ী পেজ খোলা
        if (user) {
            currentUser = user;
            setTimeout(updateTopupAuthState, 0);
            if(!document.getElementById('auth-sec').classList.contains('hidden')){
                showSec('home');
            }
            document.getElementById('header-login-container').classList.add('hidden');
            document.getElementById('header-balance-container').classList.remove('hidden');
            document.getElementById('header-balance-container').classList.add('flex');
            document.getElementById('nav-guest').classList.add('hidden');
            document.getElementById('nav-user').classList.remove('hidden');

            loadUserData(user.uid);
            calculateUserStats(user.uid);
        } else {
            currentUser = null;
            userBalance = 0;
            setTimeout(updateTopupAuthState, 0);
            document.getElementById('header-login-container').classList.remove('hidden');
            document.getElementById('header-balance-container').classList.add('hidden');
            document.getElementById('header-balance-container').classList.remove('flex');
            document.getElementById('nav-user').classList.add('hidden');
            document.getElementById('nav-guest').classList.remove('hidden');

            const emptyName = "-";
            if(document.getElementById('acc-profile-name')) document.getElementById('acc-profile-name').innerText = emptyName;
            if(document.getElementById('acc-email')) document.getElementById('acc-email').innerText = emptyName;
        }
    }

    // Session check on page load (replaces the old auth-state listener)
    API.get('/api/auth/me').then((r) => onAuthChanged(r.user), () => onAuthChanged(null));

    // Always load content
    loadAppContent();

    // --- Google Sign-In (shown only when a Client ID is set in config.php) ---
    (function initGoogleLogin() {
        API.get('/api/settings').then((s) => {
            if (!s || !s.googleClientId) return;
            const sc = document.createElement('script');
            sc.src = 'https://accounts.google.com/gsi/client';
            sc.async = true; sc.defer = true;
            sc.onload = () => {
                try {
                    google.accounts.id.initialize({ client_id: s.googleClientId, callback: handleGoogleCredential, ux_mode: 'popup' });
                    document.querySelectorAll('.google-login-box').forEach((b) => b.classList.remove('hidden'));
                    document.querySelectorAll('.google-btn').forEach((el) => {
                        const w = Math.max(200, Math.min(400, Math.round(el.parentElement.getBoundingClientRect().width) || 300));
                        google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: w, logo_alignment: 'left' });
                    });
                } catch (e) { console.error(e); }
            };
            document.head.appendChild(sc);
        }).catch(() => {});
    })();

    function handleGoogleCredential(resp) {
        Swal.fire({ title: 'Signing in...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
        API.post('/api/auth/google', { credential: resp.credential })
            .then((r) => { onAuthChanged(r.user); showSec('home'); Swal.close(); })
            .catch((err) => Swal.fire('Google Login Failed', err.message, 'error'));
    }

    function loadUserData(uid) {
        if (window._userUnsub) window._userUnsub();
        window._userUnsub = API.watchDoc('/api/me', (doc) => {
            if (doc.exists) {
                const data = doc.data();
                userBalance = data.balance || 0;
                const userName = data.name || "User";
                userPhotoURL = data.photoURL || (currentUser && currentUser.photoURL) || '';
                const userEmail = data.email || "";

                // Update Header
                document.getElementById('header-balance').innerText = userBalance;
                document.getElementById('drawer-name').innerText = userName;
                document.getElementById('drawer-email').innerText = userEmail;
                const dImg = document.getElementById('drawer-img');
                const dInit = document.getElementById('drawer-initial');
                if (data.photoURL) {
                    dImg.src = data.photoURL;
                    dImg.classList.remove('hidden');
                    dInit.classList.add('hidden');
                } else {
                    dImg.classList.add('hidden');
                    dInit.classList.remove('hidden');
                    dInit.innerText = userName.charAt(0).toUpperCase();
                }
                const hImg = document.getElementById('header-avatar-img');
                const hInit = document.getElementById('header-avatar-initial');
                if (data.photoURL) {
                    hImg.src = data.photoURL;
                    hImg.classList.remove('hidden');
                    hInit.classList.add('hidden');
                } else {
                    hImg.classList.add('hidden');
                    hInit.classList.remove('hidden');
                    hInit.innerText = userName.charAt(0).toUpperCase();
                }
                document.getElementById('topup-balance-display').innerText = userBalance.toFixed(2);

                // Update New Account Section
                const accNameEl = document.getElementById('acc-profile-name');
                const accEmailEl = document.getElementById('acc-email');
                const accBalEl = document.getElementById('acc-profile-balance');
                const accBalCardEl = document.getElementById('acc-balance-card');
                const accPinEl = document.getElementById('acc-support-pin');
                
                // Profile Image / Initial Logic
                const imgContainer = document.getElementById('acc-profile-img');
                const initialContainer = document.getElementById('profile-initial');
                
                if(data.photoURL) {
                    imgContainer.src = data.photoURL;
                    imgContainer.classList.remove('hidden');
                    initialContainer.classList.add('hidden');
                } else {
                    imgContainer.classList.add('hidden');
                    initialContainer.classList.remove('hidden');
                    initialContainer.innerText = userName.charAt(0).toUpperCase();
                }

                if(accNameEl) accNameEl.innerText = userName;
                if(accEmailEl) accEmailEl.innerText = userEmail;
                if(accBalEl) accBalEl.innerText = userBalance;
                if(accBalCardEl) accBalCardEl.innerText = userBalance.toFixed(2);
                
                // Generate Support Pin from UID (Real Info)
                if(accPinEl) accPinEl.innerText = uid.substring(0, 6).toUpperCase();
                const accNameRow = document.getElementById('acc-name-row');
                const accPhoneEl = document.getElementById('acc-phone');
                const accUidEl = document.getElementById('acc-user-id');
                if(accNameRow) accNameRow.innerText = userName;
                if(accPhoneEl) accPhoneEl.innerText = data.phone || data.phoneNumber || '';
                if(accUidEl) accUidEl.innerText = uid.substring(0, 6).toUpperCase();
            }
        });
    }

    // --- RANK SYSTEM (based on total spend) ---
    const RANKS = [
        { name:'Bronze', img:'/rank-bronze.webp', min:0,      max:100,    label:'0 - 100 🪙',          c1:'#e08a3c', c2:'#5a2d0c', bg:'linear-gradient(160deg,#5e3114 0%,#8a4f20 45%,#c98544 100%)' },
        { name:'Silver', img:'/rank-silver.webp', min:101,    max:1000,   label:'101 - 1,000 🪙',      c1:'#aebfdc', c2:'#1e4fa3', bg:'linear-gradient(160deg,#3b4a63 0%,#64748b 50%,#a3b1c6 100%)' },
        { name:'Gold', img:'/rank-gold.webp', min:1001,   max:5000,   label:'1,001 - 5,000 🪙',    c1:'#f6c344', c2:'#7a4a00', bg:'linear-gradient(160deg,#6b4500 0%,#b9800f 50%,#f0be3c 100%)' },
        { name:'Platinum', img:'/rank-platinum.webp', min:5001,   max:10000,  label:'5,001 - 10,000 🪙',   c1:'#3b82f6', c2:'#0b1f6b', bg:'linear-gradient(160deg,#10245e 0%,#1d4ed8 55%,#60a5fa 100%)' },
        { name:'Diamond', img:'/rank-diamond.webp', min:10001,  max:25000,  label:'10,001 - 25,000 🪙',  c1:'#a855f7', c2:'#3b0764', bg:'linear-gradient(160deg,#35105e 0%,#6d28d9 55%,#c084fc 100%)' },
        { name:'Heroic', img:'/rank-heroic.webp', min:25001,  max:50000,  label:'25,001 - 50,000 🪙',  c1:'#ef4444', c2:'#5f1010', bg:'linear-gradient(160deg,#5f1010 0%,#b91c1c 55%,#f87171 100%)' },
        { name:'Master', img:'/rank-master.webp', min:50001,  max:100000, label:'50,001 - 100,000 🪙', c1:'#f59e0b', c2:'#5b2a06', bg:'linear-gradient(160deg,#5b2a06 0%,#c2620c 55%,#fbbf24 100%)' },
        { name:'Grand Master', img:'/rank-grand-master.webp', min:100001, max:Infinity, label:'100,000+ 🪙',       c1:'#facc15', c2:'#8a3b05', bg:'linear-gradient(160deg,#78350f 0%,#d97706 50%,#fde047 100%)' }
    ];

    function rankBadge(r, w) {
        const h = Math.round(w * 1.15);
        const fileName = r.img;
        return `<img src="${fileName}" width="${w}" height="${h}" alt="${r.name}" style="object-fit:contain; display:block;">`;
    }

    function updateRankUI(spent) {
        spent = Number(spent) || 0;
        let idx = 0;
        RANKS.forEach((r, i) => { if (spent >= r.min) idx = i; });
        const r = RANKS[idx];
        const next = RANKS[idx + 1];
        const isTop = !next;
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
        const html = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };

        const card = document.getElementById('rk-card');
        if (card) card.style.background = r.bg;
        html('rk-badge', rankBadge(r, 54));
        html('member-badge', rankBadge(r, 28));
        set('member-title', r.name + ' Member');
        set('member-sub', 'Level ' + (idx + 1) + ' / Current Rank');
        set('rk-level', 'Level ' + (idx + 1));
        set('rk-name', r.name);
        set('acc-rank-name', r.name);
        set('rk-count', (idx + 1) + '/' + RANKS.length);
        set('rk-tagline', idx === 0 ? 'Start your journey from Bronze.' : (isTop ? 'You have reached the top rank!' : 'Keep topping up to climb higher.'));
        set('rk-range', r.label);

        const pct = isTop ? 100 : Math.min(100, Math.max(1, Math.round((spent - r.min) / (r.max - r.min + 1) * 100)));
        set('rk-percent', pct + '%');
        const bar = document.getElementById('rk-bar');
        if (bar) bar.style.width = pct + '%';
        html('rk-need', isTop
            ? 'You are at the highest rank'
            : 'Need only <b>' + (next.min - spent).toLocaleString('en-US') + ' 🪙</b> to unlock <b>' + next.name + '</b>');

        // Journey list
        const list = document.getElementById('rk-list');
        if (!list) return;
        let out = '<div class="absolute" style="left:27px; top:31px; bottom:31px; width:2px; background:#dbe5f7;"></div>';
        if (idx > 0) out += '<div class="absolute" style="left:27px; top:31px; height:' + (idx * 62) + 'px; width:2px; background:#2563eb;"></div>';
        else out += '<div class="absolute" style="left:27px; top:31px; height:62px; width:2px; background:#2563eb;"></div>';
        RANKS.forEach((rk, i) => {
            const cur = i === idx, done = i < idx;
            const pill = cur
                ? '<span class="inline-flex items-center justify-center gap-[6px] w-[85px] h-[27px] rounded-full text-[13px] font-bold" style="background:#eaf1fe; border:1px solid #bcd0f7; color:#2563eb;"><i class="fas fa-check text-[11px]"></i>Current</span>'
                : done
                ? '<span class="inline-flex items-center justify-center gap-[6px] w-[85px] h-[27px] rounded-full text-[13px] font-bold" style="background:#dcfce7; border:1px solid #bbf7d0; color:#15803d;"><i class="fas fa-check text-[11px]"></i>Done</span>'
                : '<span class="inline-flex items-center justify-center gap-[6px] w-[85px] h-[27px] rounded-full text-[13px] font-bold" style="background:#f1f5f9; border:1px solid #dde5f1; color:#64748b;"><i class="fas fa-lock text-[11px]"></i>Locked</span>';
            const badge = cur
                ? '<span class="relative z-[1] shrink-0 w-[52px] h-[52px] rounded-full flex items-center justify-center" style="background:#eef3fd; border:2px solid #2563eb; box-shadow:0 0 0 6px rgba(37,99,235,.14);">' + rankBadge(rk, 26) + '</span>'
                : '<span class="relative z-[1] shrink-0 w-[44px] h-[44px] rounded-full flex items-center justify-center" style="background:#eef3fd; border:2px solid #dbe6fa;">' + rankBadge(rk, 20) + '</span>';
            out += '<div class="relative h-[62px] flex items-center ' + (cur ? 'rounded-[18px] pr-[15px]' : 'pr-[15px]') + '" style="' + (cur ? 'background:#eef3fe; border-left:4px solid #2563eb; padding-left:9px;' : 'padding-left:13px;') + '">'
                + badge
                + '<div class="ml-[13px] flex-1 min-w-0"><p class="' + (cur ? 'text-[20px]' : 'text-[19px]') + ' leading-[24px] font-bold truncate" style="color:' + (cur ? '#2563eb' : '#0b1220') + ';">' + rk.name + '</p>'
                + '<p class="text-[14px] leading-[18px]" style="color:#94a3b8;">' + rk.label + '</p></div>'
                + pill + '</div>';
        });
        list.innerHTML = out;
    }

    function refreshAccountStats() {
        const btn = document.getElementById('acc-refresh-btn');
        if (btn) { btn.firstElementChild.style.animation = 'accSpin .7s linear 1'; setTimeout(() => { btn.firstElementChild.style.animation = ''; }, 750); }
        if (currentUser) calculateUserStats(currentUser.uid);
    }

    updateRankUI(0);

    function calculateUserStats(uid) {
        const totalOrdersEl = document.getElementById('acc-total-orders');
        const totalSpentEl = document.getElementById('acc-total-spent');
        const weeklySpentEl = document.getElementById('acc-weekly-spent');

        if(totalOrdersEl) totalOrdersEl.innerText = "0";
        if(totalSpentEl) totalSpentEl.innerText = "0";
        if(weeklySpentEl) weeklySpentEl.innerText = "0";
        
        API.snap('/api/me/orders?all=1').then((snapshot) => {
            let totalOrders = 0;
            let totalSpent = 0;
            let weeklySpent = 0;

            const now = new Date();
            const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

            snapshot.forEach((doc) => {
                const data = doc.data();
                totalOrders++;
                const status = data.status ? data.status.toLowerCase() : '';
                
                if (status === 'success' || status === 'complete' || status === 'completed' || status === 'pending') {
                    const price = parseInt(data.price || 0);
                    totalSpent += price;

                    // Calculate Weekly Spent (Real Info)
                    if (data.date) {
                        const orderDate = data.date.toDate ? data.date.toDate() : new Date(data.date);
                        if (orderDate >= oneWeekAgo) {
                            weeklySpent += price;
                        }
                    }
                }
            });

            if(totalOrdersEl) totalOrdersEl.innerText = totalOrders;
            if(totalSpentEl) totalSpentEl.innerText = totalSpent;
            if(weeklySpentEl) weeklySpentEl.innerText = weeklySpent;
            updateRankUI(totalSpent);

        }).catch(err => {
            console.error("Stats Error:", err);
        });
    }

    // --- 3. APP CONTENT & FEATURES ---

    function loadAppContent() {
        API.watchDoc('/api/settings', (doc) => {
            if(doc.exists) {
                const data = doc.data();
                if(data.notice) document.getElementById('notice-text').innerText = data.notice;
                const waNum = data.whatsapp ? String(data.whatsapp).replace(/\s/g, '') : "0";
                const tgLink = data.telegram || "#";
                const appLink = data.appLink || "#";
                window.appDownloadLink = (data.appLink || "").trim();
                const fbLink = data.facebook || "#";
                const ytLink = data.youtube || "#";
                const waLink = `https://wa.me/${waNum}`;
                tutorialLink = (data.tutorialLink || '').trim();
                supportLink = (data.supportLink || '').trim();

                const promoContainer = document.getElementById('promo-banner-container');
                const promoImg = document.getElementById('promo-banner-img');
                const promoLink = document.getElementById('promo-banner-link');
                if(data.promoImageUrl && promoContainer && promoImg && promoLink) {
                    promoImg.src = data.promoImageUrl;
                    promoLink.href = data.promoImageLink || "#";
                    promoContainer.classList.remove('hidden');
                } else if(promoContainer) {
                    promoContainer.classList.add('hidden');
                }

                document.getElementById('link-whatsapp').href = waLink;
                document.getElementById('link-telegram').href = tgLink;

                const setLink = (id, url) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    el.classList.remove('hidden');
                    if (url && url !== "#") { el.href = url; el.onclick = null; }
                    else { el.href = "#"; el.onclick = (e) => e.preventDefault(); }
                };
                setLink('about-facebook', fbLink);
                setLink('about-youtube', ytLink);
                setLink('about-whatsapp', waLink);
                const mailEl = document.getElementById('about-mail');
                if (mailEl) { mailEl.classList.remove('hidden'); mailEl.removeAttribute('target'); mailEl.href = 'mailto:' + (data.email || ''); mailEl.onclick = null; }
                setLink('contact-telegram', tgLink);
            }
        });

        loadCategoryList();
        loadTutorials();
        loadExtraLinks();
        loadBanners();
        loadRecentOrdersGlobal(); 
    }

    async function loadCategoryList() {
        const listContainer = document.getElementById('services-list');
        listContainer.innerHTML = `<div class="category-grid"><div class="sk-card"><div class="sk sk-img"></div><div class="sk sk-line"></div></div><div class="sk-card"><div class="sk sk-img"></div><div class="sk sk-line"></div></div><div class="sk-card"><div class="sk sk-img"></div><div class="sk sk-line"></div></div><div class="sk-card"><div class="sk sk-img"></div><div class="sk sk-line"></div></div></div>`;
        gamesData = {};

        try {
            const _cat = await API.get('/api/catalog');
            const servicesSnap = mkSnap(_cat.services);

            if (servicesSnap.empty) {
                listContainer.innerHTML = `<div class="text-center text-gray-700">No Category Found</div>`;
                return;
            }

            const games = [];
            servicesSnap.forEach(doc => {
                const game = { id: doc.id, ...doc.data() };
                gamesData[doc.id] = game;
                games.push(game);
            });

            const gameCardHTML = (item) => `
                <div onclick="handleGameClick('${item.id}')" class="game-card">
                    <div class="game-card-img">
                        <img src="${item.image}" loading="lazy" alt="" onerror="this.src='https://placehold.co/200'">
                    </div>
                    <p class="game-card-name line-clamp-2">${item.name}</p>
                </div>`;

            listContainer.innerHTML = `<div class="category-grid">${games.map(gameCardHTML).join('')}</div>`;

            const gl = document.getElementById('gamelist-services');
            if (gl) gl.innerHTML = listContainer.innerHTML;
            markGamesReady();

        } catch (error) {
            console.error("Failed to load categories:", error);
            listContainer.innerHTML = `<div class="text-center text-red-500">Failed to load categories. Please try again later.</div>`;
        }
    }

    // --- Extra links (set from admin panel) ---
    const EXTRA_ICONS = {
        'Telegram': 'fab fa-telegram-plane', 'Facebook': 'fab fa-facebook-f', 'WhatsApp': 'fab fa-whatsapp',
        'Instagram': 'fab fa-instagram', 'YouTube': 'fab fa-youtube', 'Twitter': 'fab fa-twitter',
        'Messenger': 'fab fa-facebook-messenger', 'TikTok': 'fab fa-tiktok', 'Imo': 'fas fa-comment-dots'
    };
    function loadExtraLinks() {
        API.watch('/api/extra-links', (snap) => {
            const box = document.getElementById('extra-links');
            if (!box) return;
            box.innerHTML = '';
            let count = 0;
            snap.forEach((doc) => {
                const d = doc.data();
                if (!d.link || !/^(https?:\/\/|tg:|mailto:)/i.test(d.link)) return;
                count++;
                const platform = d.platform || '';
                const isOtherPlatform = platform === 'Other';
                const typeLabel = d.type === 'Other' ? (d.customType || '') : (d.type || '');
                const main = isOtherPlatform ? (d.customName || 'Link') : platform;

                const a = document.createElement('a');
                a.href = d.link;
                a.target = '_blank';
                a.rel = 'noopener';
                a.className = 'flex items-center gap-2 rounded-xl px-2.5 py-2.5 no-underline text-white active:scale-95 transition min-w-0';
                a.style.cssText = 'background:linear-gradient(135deg,#0b1f36,#001b2e); box-shadow:0 6px 12px rgba(0,27,46,0.22); font-family:Roboto,Poppins,sans-serif;';

                const ic = document.createElement('span');
                ic.className = 'w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0';
                ic.style.color = '#001b2e';
                if (isOtherPlatform && d.imageUrl && /^(https?:\/\/|data:image\/)/i.test(d.imageUrl)) {
                    const im = document.createElement('img');
                    im.src = d.imageUrl;
                    im.alt = main;
                    im.className = 'w-5 h-5 object-contain rounded-full';
                    im.onerror = () => { ic.innerHTML = '<i class="fas fa-link text-sm"></i>'; };
                    ic.appendChild(im);
                } else {
                    ic.innerHTML = '<i class="' + (EXTRA_ICONS[platform] || 'fas fa-link') + ' text-sm"></i>';
                }

                const tx = document.createElement('span');
                tx.className = 'min-w-0 leading-tight';
                const l1 = document.createElement('span');
                l1.className = 'block text-[9px] font-medium uppercase tracking-wide extra-l1';
                l1.style.color = 'rgba(255,255,255,0.7)';
                l1.textContent = typeLabel || main;
                const l2 = document.createElement('span');
                l2.className = 'block text-[12px] font-bold extra-l2';
                l2.textContent = main;
                tx.appendChild(l1);
                tx.appendChild(l2);

                a.appendChild(ic);
                a.appendChild(tx);
                box.appendChild(a);
            });
            box.classList.toggle('hidden', count === 0);
        }, (err) => console.error('Extra links error:', err));
    }

    function loadTutorials() {
        API.watch('/api/tutorials', (snapshot) => {
            const container = document.getElementById('tutorial-list-container');
            container.innerHTML = "";
            
            if (snapshot.empty) {
                container.innerHTML = `
                    <div class="text-center py-12">
                        <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                            <i class="fas fa-video text-gray-700 text-2xl"></i>
                        </div>
                        <p class="text-gray-500 text-sm">No tutorials available yet</p>
                    </div>
                `;
                return;
            }
            
            snapshot.forEach(doc => {
                const data = doc.data();
                container.innerHTML += `
                    <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all duration-300 group">
                        <div class="relative" onclick="window.open('${data.link}', '_blank')">
                            <div class="aspect-video bg-gray-100 overflow-hidden">
                                <img src="${data.thumbnail}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                            </div>
                            <div class="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                <div class="bg-white/90 backdrop-blur-sm rounded-full w-14 h-14 flex items-center justify-center shadow-lg">
                                    <i class="fas fa-play text-sky-600 text-xl ml-1"></i>
                                </div>
                            </div>
                            <div class="absolute top-3 right-3 bg-black/60 text-white px-2 py-1 rounded-full text-xs font-medium backdrop-blur-sm">
                                <i class="fas fa-play mr-1"></i> Tutorial
                            </div>
                        </div>
                        <div class="p-4">
                            <h3 class="font-semibold text-gray-800 text-sm leading-tight line-clamp-2">${data.title}</h3>
                            <div class="mt-3 flex items-center justify-between">
                                <span class="text-xs text-gray-500">
                                    <i class="fas fa-clock mr-1"></i> Watch now
                                </span>
                                <button onclick="window.open('${data.link}', '_blank')" class="bg-sky-50 text-sky-600 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-sky-100 transition-colors">
                                    <i class="fas fa-external-link-alt mr-1"></i> Watch
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            });
        });
    }

    // --- 4. TOPUP SYSTEM ---
    // Link-type service: open the Target Link added in the admin panel
    function handleGameClick(gameId) {
        const g = gamesData[gameId];
        if (!g) return;
        if (g.type === 'link') {
            const url = (g.targetLink || '').trim();
            if (/^https?:\/\//i.test(url)) {
                window.open(url, '_blank', 'noopener');
            } else {
                Swal.fire('Link not available', 'এই সার্ভিসের লিংক সেট করা নেই।', 'info');
            }
            return;
        }
        openTopUpPage(g.id, g.name, g.image);
    }

    function openTopUpPage(gameId, gameName, gameImg) {
        // ALLOW GUESTS TO VIEW PAGE - Removed login check here
        
        selectedGameId = gameId;
        selectedGameName = gameName;
        selectedProduct = null;
        selectedGameType = gamesData[gameId].type || 'uid'; 
        
        // Reset Logic
        selectPaymentOption('wallet'); // Default to wallet
        isDirectBuy = false;

        document.getElementById('total-price').innerText = "0";
        document.getElementById('topup-need-display').innerText = "0";
        document.getElementById('game-player-id').value = "";
        document.getElementById('topup-game-title').innerText = gameName;
        document.getElementById('topup-sub-title').innerText = "";
        document.getElementById('topup-game-img').src = gameImg;

        const playerSection = document.getElementById('player-id-section');
        playerSection.classList.toggle('hidden', selectedGameType === 'code');

        // Label / placeholder: WhatsApp number for subscription, Player ID otherwise
        const _isSub = selectedGameType === 'subscription';
        const _pLabel = playerSection.querySelector('label');
        const _pInput = document.getElementById('game-player-id');
        if (_pLabel) _pLabel.innerText = _isSub ? 'এখানে আপনার হোয়াটসঅ্যাপ নাম্বার দিন' : 'এখানে গেমের আইডি কোড দিন';
        _pInput.placeholder = _isSub ? 'হোয়াটসঅ্যাপ নাম্বার (যেমন: 01XXXXXXXXX)' : 'আপনার গেমের আইডি কোড দিন';
        const _chk = document.getElementById('uid-check-wrap');
        if (_chk) _chk.classList.toggle('hidden', !(selectedGameType === 'uid' || selectedGameType === 'auto-topup'));
        resetUidCheck();
        _pInput.type = _isSub ? 'tel' : 'text';
        _pInput.setAttribute('inputmode', _isSub ? 'tel' : 'text');
        
        if (selectedGameType === 'code') {
            document.getElementById('topup-sub-title').innerText = "ইনস্ট্যান্ট ভাউচার";
        } else if (selectedGameType === 'auto-topup') {
            document.getElementById('topup-sub-title').innerText = "২ সেকেন্ডে ডেলিভারি";
        } else if (selectedGameType === 'subscription') {
            document.getElementById('topup-sub-title').innerText = "সাবস্ক্রিপশন";
        } else {
            document.getElementById('topup-sub-title').innerText = "ম্যানুয়াল টপআপ";
        }

        const rulesBox = document.getElementById('game-rules-box');
        const rulesText = document.getElementById('game-rules-text');
        const rawRules = gamesData[gameId] ? gamesData[gameId].rules : null;
        const cleanRules = (typeof rawRules === 'string') ? rawRules.trim() : '';
        if (cleanRules && !['null', 'undefined'].includes(cleanRules.toLowerCase())) {
            let rulesHtml = "";
            cleanRules.split('\n').forEach(rule => {
                if (rule.trim()) rulesHtml += `<p class="flex items-start gap-1"><i class="far fa-dot-circle mt-1 text-[8px] text-gray-400"></i> ${rule}</p>`;
            });
            if (rulesHtml) {
                rulesText.innerHTML = rulesHtml;
                rulesBox.classList.remove('hidden');
            } else {
                rulesBox.classList.add('hidden');
            }
        } else {
            rulesBox.classList.add('hidden');
        }

        updateTopupAuthState();
        showSec('topup');
        
        const grid = document.getElementById('products-grid');
        const loader = document.getElementById('product-loader');
        grid.innerHTML = "";
        loader.classList.remove('hidden');

        API.snap('/api/services/' + encodeURIComponent(gameId) + '/products')
            .then((snapshot) => {
                loader.classList.add('hidden');
                if(snapshot.empty) {
                    grid.innerHTML = `<div class="col-span-2 text-center text-gray-700 py-4">No files available</div>`;
                    return;
                }
                snapshot.forEach(doc => {
                    const prod = doc.data();
                    const card = document.createElement('div');
                    card.className = "product-card";

                    const isStockType = (selectedGameType === 'code' || selectedGameType === 'auto-topup');
                    const outOfStock = (prod.inStock === false) || (isStockType && !prod.hasFile && !((prod.stockCount || 0) > 0));

                    if (outOfStock) {
                        card.classList.add('out-of-stock');
                        card.onclick = () => Swal.fire('Out of Stock', 'Sorry, these files are currently unavailable.', 'info');
                        card.innerHTML = `
                            <span class="oos-badge">Out of stock</span>
                            <span class="oos-name">${prod.name}</span>
                            <span class="oos-price">🪙 ${prod.price}</span>`;
                    } else {
                        card.onclick = () => selectProduct(card, prod.name, prod.price, doc.id);
                        card.innerHTML = `
                            <div class="flex items-center min-w-0">
                                <div class="product-bullet"></div>
                                <span class="text-[11px] leading-tight block" style="font-family:'Bree Serif',serif; color:#2d3748;">${prod.name}</span>
                            </div>
                            <span class="font-bold text-[11px] whitespace-nowrap" style="color:#f97316; font-family:'Roboto',sans-serif;">🪙 ${prod.price}</span>`;
                    }
                    grid.appendChild(card);
                });
            });
    }

    let coinsPerTaka = 0;
    function takaFor(coins) { return Math.max(1, Math.ceil(coins / coinsPerTaka - 0.000001)); }
    function updateNeed() {
        const price = selectedProduct ? selectedProduct.price : 0;
        const taka = selectedPaymentMethod === 'instant' && coinsPerTaka > 0;
        document.getElementById('need-prefix').innerText = taka ? '৳ ' : '🪙 ';
        document.getElementById('topup-need-display').innerText = taka && price ? takaFor(price) : price;
    }

    function selectProduct(element, name, price, id) {
        document.querySelectorAll('.product-card').forEach(el => el.classList.remove('selected'));
        element.classList.add('selected');
        selectedProduct = { id: id, name: name, price: parseInt(price) };
        document.getElementById('total-price').innerText = selectedProduct.price;
        updateNeed();
    }

    function refreshTopupBalance() {
        if (!currentUser) return;
        const icon = document.getElementById('topup-refresh-icon');
        icon.classList.add('fa-spin');
        API.get('/api/me').then((u) => {
            if (u) {
                userBalance = u.balance || 0;
                document.getElementById('topup-balance-display').innerText = userBalance.toFixed(2);
            }
        }).catch(() => {}).finally(() => icon.classList.remove('fa-spin'));
    }

    function selectPaymentOption(option) {
        selectedPaymentMethod = option;
        document.querySelectorAll('.pay-option-card').forEach(el => el.classList.remove('selected'));
        document.getElementById('opt-' + option).classList.add('selected');
        updateNeed();
    }

    async function processOrder() {
        // CHECK LOGIN HERE BEFORE PROCESSING
        if (!currentUser) {
            Swal.fire({
                title: 'Login Required',
                text: 'Please login to purchase this item',
                icon: 'info',
                confirmButtonText: 'Login',
                showCancelButton: true,
                cancelButtonText: 'Cancel'
            }).then((result) => {
                if (result.isConfirmed) {
                    showSec('auth');
                }
            });
            return;
        }

        let playerId = "N/A";
        
        if(selectedGameType === 'subscription') {
            playerId = document.getElementById('game-player-id').value.trim().replace(/[\s-]/g, '');
            if(!playerId) return Swal.fire({ icon: 'warning', title: 'WhatsApp Number', text: 'Please enter your WhatsApp number!' });
            if(!/^\+?\d{10,15}$/.test(playerId)) return Swal.fire({ icon: 'warning', title: 'Invalid Number', text: 'Please enter a valid WhatsApp number!' });
        } else if(selectedGameType === 'uid' || selectedGameType === 'auto-topup') {
            playerId = document.getElementById('game-player-id').value.trim();
            if(!playerId) return Swal.fire({ icon: 'warning', title: 'Missing ID', text: 'Please enter Player ID!' });
        } else {
            playerId = "Voucher Request";
        }
        
        if(!selectedProduct) return Swal.fire({ icon: 'warning', title: 'Select Files', text: 'Please select files!' });

        
        // --- LOGIC BRANCHING START ---
        
        if (selectedPaymentMethod === 'instant') {
            if (!coinsPerTaka) return Swal.fire('Notice', 'Instant Pay এখন চালু নেই।', 'info');
            const ok = await Swal.fire({
                title: 'Instant Pay',
                text: `${selectedProduct.name}: ৳${takaFor(selectedProduct.price)}`,
                icon: 'question', showCancelButton: true, confirmButtonText: 'Pay Now'
            });
            if (!ok.isConfirmed) return;
            Swal.fire({ title: 'অপেক্ষা করুন...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
            try {
                const r = await API.post('/api/pay/create', { serviceId: selectedGameId, productId: selectedProduct.id, playerId: playerId });
                location.href = r.url;
            } catch (e) {
                Swal.fire('Payment Failed', e.message, 'error');
            }
            return;
        }

        // --- WALLET PAY FLOW (Existing Logic) ---
        if(userBalance < selectedProduct.price) return Swal.fire({ icon: 'error', title: 'Low Balance', text: 'কয়েন যথেষ্ট নেই। আগে কয়েন ক্লেইম করুন।' });

        const result = await Swal.fire({
            title: 'Confirm Purchase?',
            html: `Item: ${selectedProduct.name}<br>Price: 🪙${selectedProduct.price}`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#03a9f4',
            confirmButtonText: 'Yes, Buy Now'
        });

        if (result.isConfirmed) {
            Swal.showLoading();
            placeOrder(playerId);
        }
    }
    
    // Order placing now happens on the server (balance, stock and price are all checked there)
    async function placeOrder(playerId) {
        try {
            const r = await API.post('/api/orders', {
                serviceId: selectedGameId,
                productId: selectedProduct.id,
                playerId: playerId
            });
            if (r.balance != null) {
                userBalance = r.balance;
                const hb = document.getElementById('header-balance'); if (hb) hb.innerText = userBalance;
            }
            API.pollNow();
            const o = r.order || {};
            if (o.type === 'code') {
                Swal.fire('Success', 'Voucher Purchased! Check History for Code.', 'success');
                showSec('home');
            } else if (o.type === 'auto-topup') {
                Swal.fire({
                    icon: 'info',
                    title: 'Processing Order',
                    text: 'Your top-up is being processed automatically. Please wait.',
                    timer: 7000,
                    timerProgressBar: true,
                    didOpen: () => { Swal.showLoading() }
                });
                setTimeout(async () => {
                    try { await API.get('/api/orders/' + encodeURIComponent(o.id)); } catch (e) {}
                    API.pollNow();
                    Swal.fire('Success!', 'Your Top-Up has been completed successfully.', 'success');
                    showSec('home');
                }, 7200);
            } else {
                Swal.fire('Success', 'Order Placed Successfully!', 'success');
                showSec('home');
            }
        } catch (e) {
            if (e.code === 'out_of_stock') {
                Swal.fire('Out of Stock', 'Sorry, these files are currently unavailable.', 'info');
                openTopUpPage(selectedGameId, selectedGameName, document.getElementById('topup-game-img').src);
            } else if (e.code === 'low_balance') {
                Swal.fire({ icon: 'error', title: 'Low Balance', text: 'কয়েন যথেষ্ট নেই। আগে কয়েন ক্লেইম করুন।' });
            } else if (e.code === 'config') {
                Swal.fire('Configuration Error', e.message, 'error');
            } else {
                Swal.fire('Transaction Failed', e.message, 'error');
            }
        }
    }

    function resetUidCheck() {
        const r = document.getElementById('uidNameResult');
        if (r) { r.classList.add('hidden'); r.textContent = ''; }
    }

    function showUidResult(text, ok) {
        const r = document.getElementById('uidNameResult');
        if (!r) return;
        const okIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l3 3 5-6"/></svg>';
        const errIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>';
        r.innerHTML = '';
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;align-items:center;gap:22px;padding:7px 14px;border-radius:18px;font-weight:600;font-size:16px;line-height:22px;text-align:left;white-space:pre-line;'
            + 'background:' + (ok ? '#ecfdf5' : '#fef2f2') + ';'
            + 'color:' + (ok ? '#047857' : '#b91c1c') + ';'
            + 'border:1.5px solid ' + (ok ? '#a7f3d0' : '#fecaca') + ';';
        box.innerHTML = ok ? okIcon : errIcon;
        const span = document.createElement('span');
        span.textContent = text;
        box.appendChild(span);
        r.appendChild(box);
        r.classList.remove('hidden');
    }

    function uidCheck() {
        const uid = (document.getElementById('game-player-id').value || '').trim();
        const btn = document.getElementById('uidCheckBtn');

        if (!uid) {
            showUidResult('আগে প্লেয়ার আইডি দিন!', false);
            return;
        }

        const label = 'আপনার গেম আইডির নাম চেক করুন';
        btn.disabled = true;
        btn.style.opacity = '0.8';
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> নাম লোড হচ্ছে...';
        resetUidCheck();

        // ⚠️ API বেস URL এখানে বদলান (শেষে ?uid= থাকতে হবে)
        const UID_API_BASE = 'https://auraffxserverinfocheckerapi.onrender.com/api/player?uid=';
        const apiURL = UID_API_BASE + encodeURIComponent(uid);

        // fetch text with timeout
        const getText = (url) => {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 45000);
            return fetch(url, { signal: ctrl.signal, cache: 'no-store' })
                .then(r => r.text())
                .finally(() => clearTimeout(t));
        };

        // রেসপন্স থেকে শুধু প্লেয়ারের নাম বের করা: { "key": "name", "value": "..." }
        const extractName = (txt) => {
            if (!txt) return null;
            try {
                const walk = (o, d = 0) => {
                    if (!o || typeof o !== 'object' || d > 6) return '';
                    if (!Array.isArray(o) && o.key === 'name' && typeof o.value === 'string' && o.value.trim()) return o.value.trim();
                    for (const k of Object.keys(o)) { const r = walk(o[k], d + 1); if (r) return r; }
                    return '';
                };
                const n = walk(JSON.parse(txt));
                if (n) return n;
            } catch (e) { /* not clean JSON, try regex */ }
            const m = txt.match(/"key"\s*:\s*"name"[^}]*?"value"\s*:\s*"((?:[^"\\]|\\.)*)"/);
            if (m) { try { return JSON.parse('"' + m[1] + '"').trim(); } catch (e) { return m[1].trim(); } }
            return null;
        };

        // 1) direct call  2) fallbacks through CORS proxies (if the host blocks browser requests)
        const attempts = [
            apiURL,
            'https://api.allorigins.win/raw?url=' + encodeURIComponent(apiURL),
            'https://corsproxy.io/?' + encodeURIComponent(apiURL),
            'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(apiURL)
        ];

        (async () => {
            let reached = false;
            let botBlocked = false;
            for (const url of attempts) {
                try {
                    const txt = await getText(url);
                    reached = true;
                    const name = extractName(txt);
                    // শুধু nickname-টাই দেখানো হবে, আর কিছু না
                    if (name) { showUidResult(name, true); return; }
                    if (/slowAES|aes\.js|__test|<script/i.test(txt) && !/nickname/i.test(txt)) {
                        botBlocked = true;
                        reached = false;
                        console.warn('uid check: host returned a bot-protection page, not JSON');
                    } else {
                        console.warn('uid check: no nickname in response from', url, txt.slice(0, 200));
                    }
                } catch (e) {
                    console.warn('uid check failed for', url, e);
                }
            }
            if (reached) showUidResult('এই আইডির কোনো প্লেয়ার পাওয়া যায়নি!', false);
            else if (botBlocked) showUidResult('এপিআই সার্ভার রিকোয়েস্ট ব্লক করছে। অ্যাডমিনকে জানান।', false);
            else showUidResult('নাম চেক করা যায়নি, আবার চেষ্টা করুন।', false);
        })().finally(() => {
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.innerHTML = label;
        });
    }

    // --- OTHER HELPERS ---
    // --- URL ROUTES (প্রতিটি পেজের নিজস্ব লিংক, যেমন /add-money) ---
    const ROUTES = {
        home: '/',
        history: '/orders',
        addmoney: '/claim-coin',
        codes: '/codes',
        account: '/account',
        gamelist: '/games',
        transaction: '/transactions',
        referral: '/referral',
        topup: '/topup',
        auth: '/login',
        tutorial: '/tutorial',
        about: '/about',
        terms: '/terms',
        privacy: '/privacy',
        refund: '/refund',
        delete: '/deleteaccount',
        contact: '/contact'
    };
    const PATH_TO_SEC = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [v, k]));

    function currentPathKey() {
        let path = (location.pathname || '/').replace(/\/index\.html$/i, '/').replace(/\.html$/i, '');
        if (path.length > 1) path = path.replace(/\/+$/, '');
        return path.toLowerCase() || '/';
    }
    function secFromURL() {
        if (/^\/topup\/[^/]+\/\d+$/.test(currentPathKey())) return 'topup';
        return PATH_TO_SEC[currentPathKey()] || 'home';
    }
    function syncRoute(secId, opts) {
        if (opts && opts.fromRoute && !opts.replace) return;   // back/forward বাটন থেকে এলে URL আগেই ঠিক আছে
        const target = secId === 'topup' ? gamePath(selectedGameId) : ROUTES[secId];
        if (!target || !/^https?:$/.test(location.protocol)) return;
        try {
            if (currentPathKey() === target.toLowerCase()) return;
            const fn = (opts && opts.replace) ? 'replaceState' : 'pushState';
            history[fn]({ sec: secId }, '', target + location.search);
        } catch (e) { /* কিছু পরিবেশে history কাজ করে না, সমস্যা নেই */ }
    }
    window.addEventListener('popstate', () => {
        const sec = secFromURL();
        if (sec === 'topup') { openGameFromURL(); return; }
        showSec(sec, { fromRoute: true, replace: true });
    });


    let initialRouteDone = false;
    function initialRoute() {
        if (initialRouteDone) return;
        initialRouteDone = true;
        const sec = secFromURL();
        if (sec === 'topup' && /^\/topup\/[^/]+\/\d+$/.test(currentPathKey())) { openGameFromURL(); return; }
        // top-up পেজ গেম সিলেক্ট ছাড়া খোলা যায় না
        if (sec === 'home' || sec === 'topup') { syncRoute('home', { replace: true }); return; }
        if (sec === 'auth' && currentUser) { showSec('home', { replace: true }); return; }
        showSec(sec, { replace: true });
    }

    function showSec(secId, opts) {
        // Guard restricted sections
        if ((secId === 'history' || secId === 'account' || secId === 'addmoney' || secId === 'codes' || secId === 'transaction' || secId === 'referral') && !currentUser) {
            showSec('auth', opts);
            return;
        }

        document.querySelectorAll('main section').forEach(s => s.classList.add('hidden'));
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active-tab'));
        document.getElementById(secId + '-sec').classList.remove('hidden');
        // Stay Connected footer: সব পেজে দেখাবে, শুধু Login/Register পেজে লুকানো
        const siteFooter = document.getElementById('site-footer');
        if (siteFooter) siteFooter.classList.toggle('hidden', secId === 'auth');
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.classList.toggle('has-footer', secId !== 'auth');
        document.querySelectorAll('[data-nav="' + secId + '"]').forEach(b => b.classList.add('active-tab'));
        currentSecId = secId;
        updateTitle();
        
        if (['about', 'terms', 'privacy', 'refund', 'delete', 'contact'].includes(secId)) window.scrollTo(0, 0);
        const noticeSection = document.getElementById('notice-section');
        if(secId === 'home') {
            noticeSection.classList.remove('hidden');
            if (typeof updateNoticeSpeed === 'function') updateNoticeSpeed();
        } else {
            noticeSection.classList.add('hidden');
        }
        
        if(secId === 'addmoney') {
            // Reset to Step 1 every time we enter Claim Coin section
            isDirectBuy = false; // Reset direct buy flag
            document.getElementById('am-step-1').classList.remove('hidden');
            document.getElementById('am-step-2').classList.add('hidden');
            document.getElementById('am-step-3').classList.add('hidden');
        }
        if(secId === 'history') {
            loadHistory();
        }
        if(secId === 'codes') {
            loadCodes();
        }
        if(secId === 'transaction') {
            loadTransactions();
        }
        if(secId === 'account') {
            if (currentUser) calculateUserStats(currentUser.uid);
        }
        
        window.scrollTo({ top: 0, behavior: 'instant' });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        syncRoute(secId, opts);
    }
    
    function loadHistory() {
        const list = document.getElementById('history-list');
        if (!currentUser) return;

        list.innerHTML = '<div class="sk-rows"><div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-row"></div></div>';

        API.snap('/api/me/orders')
            .then(snapshot => {
                if (snapshot.empty) {
                    list.innerHTML = `
                        <div class="bg-white rounded-3xl shadow-[0_6px_20px_rgba(15,23,42,0.06)] border border-slate-100 px-6 py-9 flex flex-col items-center text-center">
                            <p class="text-base mb-4" style="font-family:'Bree Serif',serif; color:#2d3748;">No order data found !</p>
                            <button onclick="showSec('gamelist')" class="px-6 py-2 rounded-full text-white font-bold text-sm tracking-wide active:scale-95 transition" style="background-color:#001b2e; font-family:'Roboto',sans-serif;">ORDER NOW</button>
                        </div>`;
                    return;
                }

                const orders = [];
                snapshot.forEach(doc => {
                    orders.push({ ...doc.data(), _docId: doc.id });
                });

                orders.sort((a, b) => {
                    const dateA = a.date ? a.date.toDate() : new Date(0);
                    const dateB = b.date ? b.date.toDate() : new Date(0);
                    return dateB - dateA;
                });

                list.innerHTML = "";
                
                const fmtDate = (ts) => {
                    if (!ts || !ts.toDate) return { date: 'N/A', time: '' };
                    const dt = ts.toDate();
                    const dd = String(dt.getDate()).padStart(2,'0');
                    const mm = String(dt.getMonth()+1).padStart(2,'0');
                    const hh12 = dt.getHours() % 12 || 12;
                    const min = String(dt.getMinutes()).padStart(2,'0');
                    const ss = String(dt.getSeconds()).padStart(2,'0');
                    const ampm = dt.getHours() >= 12 ? 'PM' : 'AM';
                    return { date: `${dd}-${mm}-${dt.getFullYear()}`, time: `${String(hh12).padStart(2,'0')}:${min}:${ss} ${ampm}` };
                };
                const ic = (p, c, w) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w||1.7}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
                const icCube = (c) => ic('<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>', c);
                const icCard = (c) => ic('<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>', c);
                const icUser = (c) => ic('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>', c);
                const icCal = (c) => ic('<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4M16 3v4M4 11h16"/>', c, 1.8);
                const icRefresh = (c) => ic('<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.6L20 16"/><path d="M20 21v-5h-5"/>', c, 1.8);

                orders.forEach(d => {
                    const orderNum = d.orderId || d._docId.slice(-7).toUpperCase();
                    const od = fmtDate(d.date);
                    const ud = fmtDate(d.updatedAt || d.date);

                    const status = (d.status || 'pending').toLowerCase();
                    const pill = (bg, fg, path, label) => `<span style="display:inline-flex;align-items:center;gap:5px;background:${bg};color:${fg};border-radius:999px;padding:6px 14px;font-size:14px;font-weight:500;flex-shrink:0;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${path}</svg>${label}</span>`;
                    let badge;
                    if (status === 'success' || status === 'complete' || status === 'completed') {
                        badge = pill('#dcfce7', '#15803d', '<polyline points="20 6 9 17 4 12"/>', 'Completed');
                    } else if (status === 'cancel' || status === 'cancelled' || status === 'rejected') {
                        badge = pill('#fee2e2', '#dc2626', '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', 'Cancelled');
                    } else {
                        badge = pill('#fef3c7', '#b45309', '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>', 'Pending');
                    }

                    const row = (icon, label, value, extra) => `
                        <div style="display:flex;justify-content:space-between;align-items:center;height:36px;">
                            <div style="display:flex;align-items:center;gap:12px;color:#6b7280;">${icon}<span style="font-size:15px;font-weight:400;">${label}</span></div>
                            <span style="font-size:15px;font-weight:500;color:#111827;text-align:right;${extra||''}">${value}</span>
                        </div>`;

                    const priceNum = Number(d.price);
                    const priceStr = isNaN(priceNum) ? (d.price || '0') : priceNum.toFixed(2);
                    const lastRow = d.fileId
                        ? `<a href="/api/orders/${d.id || doc.id}/file" style="display:block;text-align:center;background:#000;color:#fff;border-radius:10px;padding:10px;font-weight:700;">⬇ Download</a>`
                        : d.redeemCode
                        ? row(icUser('#6b7280'), 'Voucher Code', d.redeemCode, 'font-family:monospace;user-select:all;word-break:break-all;max-width:60%;')
                        : (d.playerId ? row(icUser('#6b7280'), d.serviceType === 'subscription' ? 'WhatsApp' : 'Player ID', d.playerId, 'user-select:all;') : '');

                    const dateBox = (icon, label, dt, left) => `
                        <div style="display:flex;align-items:center;gap:10px;${left ? 'border-left:1px solid #e5e7eb;padding-left:12px;' : ''}">
                            <div style="width:38px;height:38px;border-radius:50%;background:#fff;border:1px solid #e5e7eb;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${icon}</div>
                            <div style="line-height:1.3;">
                                <p style="font-size:12px;font-weight:500;color:#111827;">${label}</p>
                                <p style="font-size:14px;font-weight:500;color:#111827;">${dt.date}</p>
                                <p style="font-size:12px;color:#6b7280;">${dt.time}</p>
                            </div>
                        </div>`;

                    list.innerHTML += `
                    <div style="background:#fff;border:1px solid #eef0f4;border-radius:18px;margin-bottom:14px;padding:16px 18px 18px;box-shadow:0 2px 10px rgba(15,23,42,0.06);font-family:'Roboto','Poppins',sans-serif;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
                                <div style="width:38px;height:38px;border-radius:12px;background:#fdeef5;border:1px solid #f9d5e5;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${icCube('#d6336c')}</div>
                                <span style="font-size:20px;font-weight:500;color:#111827;white-space:nowrap;">Order #${orderNum}</span>
                            </div>
                            ${badge}
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;margin-top:19px;">
                            ${dateBox(icCal('#ef4444'), 'Order Date', od, false)}
                            ${dateBox(icRefresh('#ef4444'), 'Updated', ud, true)}
                        </div>
                        <div style="height:1px;background:#e5e7eb;margin:18px 0 10px;"></div>
                        ${row(icCube('#6b7280'), 'Files', d.productName || d.gameName || 'N/A')}
                        ${row(icCard('#6b7280'), 'Total Price', '🪙' + priceStr)}
                        ${lastRow}
                    </div>`;
                });
            })
            .catch(error => {
                console.error("Error loading order history: ", error);
                list.innerHTML = `<div class="text-center text-red-500 py-4 text-xs font-mono">Error: ${error.message}</div>`;
            });
    }


    function loadTransactions() {
        const body = document.getElementById('transaction-body');
        if (!currentUser || !body) return;
        const cell = 'border:1px solid #d1d5db;height:49px;padding:4px 6px;text-align:center;font-size:16px;color:#111827;word-break:break-all;';
        body.innerHTML = `<tr><td colspan="3" style="${cell}"><i class="fas fa-spinner fa-spin text-sky-500"></i></td></tr>`;

        API.snap('/api/me/deposits')
            .then(snapshot => {
                const rows = [];
                snapshot.forEach(doc => rows.push(doc.data()));
                rows.sort((a, b) => {
                    const da = a.date && a.date.toDate ? a.date.toDate() : new Date(a.date || 0);
                    const dbb = b.date && b.date.toDate ? b.date.toDate() : new Date(b.date || 0);
                    return dbb - da;
                });

                let total = 0;
                let html = '';
                rows.forEach(d => {
                    const st = (d.status || 'pending').toLowerCase();
                    let label = 'Pending', color = '#d97706';
                    if (st === 'approved' || st === 'success' || st === 'completed' || st === 'complete') { label = 'Approved'; color = '#16a34a'; total += Number(d.amount) || 0; }
                    else if (st === 'rejected' || st === 'cancel' || st === 'cancelled') { label = 'Rejected'; color = '#dc2626'; }
                    html += `<tr>
                        <td style="${cell}">${d.senderNumber || '-'}</td>
                        <td style="${cell}">${d.amount != null ? d.amount : '-'}</td>
                        <td style="${cell}color:${color};font-weight:600;">${label}</td>
                    </tr>`;
                });

                if (!rows.length) {
                    html = `<tr><td colspan="3" style="${cell}color:#6b7280;">No transaction found</td></tr>`;
                } else {
                    html += `<tr>
                        <td style="${cell}text-align:right;padding-right:12px;font-weight:700;">Total:</td>
                        <td style="${cell}">${total}</td>
                        <td style="height:49px;"></td>
                    </tr>`;
                }
                body.innerHTML = html;
            })
            .catch(err => {
                body.innerHTML = `<tr><td colspan="3" style="${cell}color:#dc2626;font-size:12px;">Error: ${err.message}</td></tr>`;
            });
    }

    function loadCodes() {
        const list = document.getElementById('codes-list');
        if (!currentUser) return;

        list.innerHTML = '<div class="sk-rows"><div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-row"></div></div>';

        API.snap('/api/me/orders?all=1')
            .then(snapshot => {
                // Filter only orders that have a redeemCode
                const codeOrders = [];
                snapshot.forEach(doc => {
                    const data = doc.data();
                    if (data.redeemCode) {
                        data._docId = doc.id;
                        codeOrders.push(data);
                    }
                });

                if (codeOrders.length === 0) {
                    list.innerHTML = `
                        <div style="background:#fff;border-radius:22px;border:1px solid #e4eaf2;padding:44px 24px;display:flex;flex-direction:column;align-items:center;text-align:center;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
                            <div style="width:60px;height:60px;border-radius:20px;background:#f1f5fb;display:flex;align-items:center;justify-content:center;margin-bottom:16px;border:1.5px solid #e0e7f0;">
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10h6M7 14h3M16 14h.01"/></svg>
                            </div>
                            <p style="font-size:16px;font-weight:700;color:#1e293b;margin-bottom:6px;font-family:'Bree Serif',serif;">No code data found !</p>
                            <p style="font-size:12px;color:#94a3b8;margin-bottom:20px;">You haven't ordered any voucher codes yet.</p>
                            <button onclick="showSec('gamelist')" style="background:#0b1220;color:#fff;border:none;border-radius:999px;padding:11px 32px;font-size:13px;font-weight:800;letter-spacing:0.04em;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,0.18);" class="active:scale-95 transition">ORDER NOW</button>
                        </div>`;
                    return;
                }

                // Sort newest first
                codeOrders.sort((a, b) => {
                    const da = a.date ? a.date.toDate() : new Date(0);
                    const db2 = b.date ? b.date.toDate() : new Date(0);
                    return db2 - da;
                });

                list.innerHTML = '';

                codeOrders.forEach(d => {
                    const orderNum = d.orderId || d._docId.slice(-7).toUpperCase();

                    const fmtDate = (ts) => {
                        if (!ts || !ts.toDate) return { date: 'N/A', time: '' };
                        const dt = ts.toDate();
                        const dd = String(dt.getDate()).padStart(2,'0');
                        const mm = String(dt.getMonth()+1).padStart(2,'0');
                        const yyyy = dt.getFullYear();
                        const hh12 = dt.getHours() % 12 || 12;
                        const min = String(dt.getMinutes()).padStart(2,'0');
                        const ss = String(dt.getSeconds()).padStart(2,'0');
                        const ampm = dt.getHours() >= 12 ? 'PM' : 'AM';
                        return { date: `${dd}-${mm}-${yyyy}`, time: `${String(hh12).padStart(2,'0')}:${min}:${ss} ${ampm}` };
                    };

                    const od = fmtDate(d.date);
                    const ud = fmtDate(d.updatedAt || d.date);

                    const status = (d.status || '').toLowerCase();
                    let statusBadge = '';
                    if (status === 'success' || status === 'complete' || status === 'completed') {
                        statusBadge = `<span style="display:inline-flex;align-items:center;gap:5px;background:#e6f9f0;color:#16a34a;border:1px solid #bbf0d0;border-radius:999px;padding:4px 13px;font-size:12px;font-weight:700;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Completed</span>`;
                    } else if (status === 'cancel' || status === 'cancelled' || status === 'rejected') {
                        statusBadge = `<span style="display:inline-flex;align-items:center;gap:5px;background:#fff0f0;color:#dc2626;border:1px solid #fecaca;border-radius:999px;padding:4px 13px;font-size:12px;font-weight:700;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Cancelled</span>`;
                    } else {
                        statusBadge = `<span style="display:inline-flex;align-items:center;gap:5px;background:#fffbeb;color:#d97706;border:1px solid #fde68a;border-radius:999px;padding:4px 13px;font-size:12px;font-weight:700;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Pending</span>`;
                    }

                    list.innerHTML += `
                    <div style="background:#fff;border:1.5px solid #e4eaf2;border-radius:18px;margin-bottom:14px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.06);">
                        <!-- Header -->
                        <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 15px 11px;">
                            <div style="display:flex;align-items:center;gap:10px;">
                                <div style="width:38px;height:38px;border-radius:12px;background:#f0f4ff;display:flex;align-items:center;justify-content:center;border:1.5px solid #dde6fb;flex-shrink:0;">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10h6M7 14h3M16 14h.01"/></svg>
                                </div>
                                <span style="font-weight:800;font-size:15px;color:#0f1b2d;font-family:'Roboto','Poppins',sans-serif;">Order #${orderNum}</span>
                            </div>
                            ${statusBadge}
                        </div>

                        <div style="height:1px;background:#f0f4f8;margin:0 15px;"></div>

                        <!-- Dates -->
                        <div style="display:grid;grid-template-columns:1fr 1fr;padding:11px 15px 10px;">
                            <div style="display:flex;align-items:center;gap:8px;">
                                <div style="width:30px;height:30px;border-radius:50%;background:#f1f5fb;border:1px solid #dde3ec;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                </div>
                                <div>
                                    <p style="font-size:10px;color:#94a3b8;font-weight:600;margin-bottom:1px;">Order Date</p>
                                    <p style="font-size:12px;font-weight:700;color:#1e293b;">${od.date}</p>
                                    <p style="font-size:10px;color:#64748b;">${od.time}</p>
                                </div>
                            </div>
                            <div style="display:flex;align-items:center;gap:8px;border-left:1px solid #f0f4f8;padding-left:12px;">
                                <div style="width:30px;height:30px;border-radius:50%;background:#f1f5fb;border:1px solid #dde3ec;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                                </div>
                                <div>
                                    <p style="font-size:10px;color:#94a3b8;font-weight:600;margin-bottom:1px;">Updated</p>
                                    <p style="font-size:12px;font-weight:700;color:#1e293b;">${ud.date}</p>
                                    <p style="font-size:10px;color:#64748b;">${ud.time}</p>
                                </div>
                            </div>
                        </div>

                        <div style="height:1px;background:#f0f4f8;"></div>

                        <!-- Details -->
                        <div style="padding:11px 15px 13px;">
                            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px;">
                                <div style="display:flex;align-items:center;gap:7px;color:#94a3b8;">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
                                    <span style="font-size:12px;font-weight:600;">Files</span>
                                </div>
                                <span style="font-size:13px;font-weight:800;color:#0f1b2d;">${d.productName || d.gameName || 'N/A'}</span>
                            </div>
                            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px;">
                                <div style="display:flex;align-items:center;gap:7px;color:#94a3b8;">
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                                    <span style="font-size:12px;font-weight:600;">Total Price</span>
                                </div>
                                <span style="font-size:13px;font-weight:800;color:#0f1b2d;">🪙${d.price || '0'}.00</span>
                            </div>
                            <!-- Voucher Code Box -->
                            <div style="margin-top:10px;background:linear-gradient(135deg,#f0fdf4,#dcfce7);border:1.5px solid #86efac;border-radius:14px;padding:12px 14px;">
                                <p style="font-size:10px;color:#15803d;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:5px;display:flex;align-items:center;gap:5px;">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                                    Your Voucher Code
                                </p>
                                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                    <p style="font-size:16px;font-family:monospace;font-weight:800;color:#14532d;word-break:break-all;user-select:all;letter-spacing:0.06em;">${d.redeemCode}</p>
                                    <button onclick="navigator.clipboard.writeText('${d.redeemCode}').then(()=>Swal.fire({toast:true,icon:'success',title:'Copied!',position:'top',showConfirmButton:false,timer:1500}))" style="flex-shrink:0;background:#16a34a;color:#fff;border:none;border-radius:9px;padding:6px 12px;font-size:11px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:4px;" class="active:scale-95 transition">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                                        Copy
                                    </button>
                                </div>
                            </div>
                            <!-- Redeem Button -->
                            <a href="https://shop.garena.my/?app=100067&amp;channel=202953" target="_blank" rel="noopener" style="display:flex;align-items:center;justify-content:center;gap:7px;margin-top:10px;background:#0b1220;color:#fff;border-radius:12px;padding:11px;font-size:13px;font-weight:700;text-decoration:none;" class="active:scale-95 transition">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M7 7h10v10"/></svg>
                                Redeem Now
                            </a>
                        </div>
                    </div>`;
                });
            })
            .catch(err => {
                list.innerHTML = `<div class="text-center text-red-500 py-4 text-xs">Error: ${err.message}</div>`;
            });
    }

    function refreshRecentOrders() {
        const icon = document.getElementById('recent-refresh-icon');
        if (icon) { icon.classList.add('fa-spin'); setTimeout(() => icon.classList.remove('fa-spin'), 800); }
        loadRecentOrdersGlobal();
    }

    function loadRecentOrdersGlobal() {
        const container = document.getElementById('latest-orders-list');
        if (recentOrdersUnsub) { recentOrdersUnsub(); recentOrdersUnsub = null; }

        const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const avatarColors = ['#8d6e63', '#33691e', '#bf360c', '#1565c0', '#6a1b9a', '#00695c', '#c2185b', '#ef6c00', '#37474f'];

        const statusBadge = (raw) => {
            const st = String(raw || 'pending').toLowerCase();
            if (['success', 'complete', 'completed', 'done'].includes(st)) {
                return `<div class="flex items-center gap-2 pl-1.5 pr-4 py-1.5 rounded-full whitespace-nowrap" style="background:#e3f6e8; color:#16a34a;"><span class="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs" style="background:#16a34a;"><i class="fas fa-check"></i></span><span class="text-sm font-bold">Done</span></div>`;
            }
            if (['cancel', 'cancelled', 'canceled', 'failed', 'rejected', 'refunded'].includes(st)) {
                return `<div class="flex items-center gap-2 pl-1.5 pr-4 py-1.5 rounded-full whitespace-nowrap" style="background:#fee2e2; color:#dc2626;"><span class="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs" style="background:#dc2626;"><i class="fas fa-xmark"></i></span><span class="text-sm font-bold">Cancel</span></div>`;
            }
            return `<div class="flex items-center gap-2 pl-1.5 pr-4 py-1.5 rounded-full whitespace-nowrap" style="background:#e0eaff; color:#2563eb;"><span class="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px]" style="background:#2563eb;"><i class="fas fa-hourglass-half"></i></span><span class="text-sm font-bold">Pending</span></div>`;
        };

        recentOrdersUnsub = API.watch('/api/orders/recent', (snapshot) => {
              if (snapshot.empty) {
                  container.innerHTML = '<div class="text-center text-gray-500 text-sm py-6">No recent orders</div>'; return;
              }
              let html = "";
              snapshot.forEach(doc => {
                  const data = doc.data();
                  let displayName = "Customer";
                  if (data.userName) { displayName = data.userName.includes('@') ? data.userName.split('@')[0] : data.userName; }
                  const firstChar = esc(displayName.charAt(0).toUpperCase());
                  const color = avatarColors[(displayName.charCodeAt(0) || 0) % avatarColors.length];
                  const photo = data.userPhoto || data.photoURL || '';
                  const avatar = photo
                      ? `<img src="${esc(photo)}" class="w-full h-full object-cover" onerror="this.parentElement.style.background='${color}'; this.outerHTML='${firstChar}'">`
                      : firstChar;
                  html += `
                  <div class="flex items-center justify-between gap-3 px-4 py-5" style="border-top:2px solid #eef2f7;">
                      <div class="flex items-center gap-3 min-w-0">
                          <div class="w-12 h-12 min-w-[48px] rounded-full flex items-center justify-center text-white text-xl font-medium overflow-hidden" style="background:${color}; box-shadow:0 0 0 2px #fff, 0 0 0 3px #dbe3ee;">${avatar}</div>
                          <div class="flex flex-col min-w-0">
                              <span class="text-base font-medium truncate" style="color:#0b1220;">${esc(displayName)}</span>
                              <span class="text-sm font-medium truncate" style="color:#64748b;">${esc(data.productName)} - 🪙${esc(data.price)}</span>
                          </div>
                      </div>
                      ${statusBadge(data.status)}
                  </div>`;
              });
              container.innerHTML = html;
          }, (error) => {
               console.error("Error loading recent orders: ", error);
               container.innerHTML = `<div class="text-center text-red-500 py-4 text-xs font-mono">Could not load recent orders.</div>`;
          });
    }

    function showPolicy(title) {
        Swal.fire({ title: title, text: 'This page will be available soon.', icon: 'info', confirmButtonColor: '#001b2e' });
    }

    function openSupport() {
        if (typeof closeProfileDrawer === 'function') closeProfileDrawer();
        if (supportLink) {
            window.open(supportLink, '_blank', 'noopener');
        } else {
            openContactUs();
        }
    }

    function openContactUs() {
        const wa = (document.getElementById('link-whatsapp') || {}).href || '#';
        const tg = (document.getElementById('link-telegram') || {}).href || '#';
        [['contact-page-whatsapp', wa], ['contact-page-telegram', tg]].forEach(([id, url]) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.href = url;
            el.onclick = (url === '#' || url.endsWith('#')) ? (e) => e.preventDefault() : null;
        });
        if (typeof closeProfileDrawer === 'function') closeProfileDrawer();
        showSec('contact');
    }

    function toggleFabMenu() {
        const fabContainer = document.getElementById('fab-container');
        fabContainer.classList.toggle('is-open');
    }
    
    function loadBanners() {
        API.watch('/api/banners', (snapshot) => {
            const wrapper = document.getElementById('slider-wrapper');
            let slidesHTML = "";
            snapshot.forEach((doc) => {
                const b = doc.data();
                if (!b.image) return;
                const link = (b.targetLink || '').trim();
                const safeLink = link.replace(/"/g, '&quot;');
                slidesHTML += `<img src="${b.image}" data-link="${safeLink}" class="w-full h-full object-cover flex-shrink-0 select-none" style="${link ? 'cursor:pointer;' : ''}" draggable="false">`;
            });
            if(slidesHTML) { wrapper.innerHTML = slidesHTML; startSlider(); }
        });
    }

    // Banner click: open the target link only if one is set (and it was not a swipe)
    let bannerDragged = false;
    (function bindBannerClick() {
        const box = document.getElementById('banner-container');
        if (!box) return;
        box.addEventListener('click', () => {
            if (bannerDragged) { bannerDragged = false; return; }
            const wrapper = document.getElementById('slider-wrapper');
            const slide = wrapper && wrapper.children[sliderIdx];
            const link = slide && slide.getAttribute('data-link');
            if (link && /^(https?:\/\/|tg:|mailto:)/i.test(link)) window.open(link, '_blank', 'noopener');
        });
    })();

    function renderSliderDots() {
        const wrapper = document.getElementById('slider-wrapper');
        const dots = document.getElementById('slider-dots');
        const count = wrapper.children.length;
        dots.innerHTML = '';
        if (count <= 1) return;
        for (let i = 0; i < count; i++) {
            const d = document.createElement('button');
            d.setAttribute('aria-label', 'Slide ' + (i + 1));
            d.className = 'slider-dot' + (i === sliderIdx ? ' on' : '');
            d.onclick = () => { goToSlide(i); restartAutoSlide(); };
            dots.appendChild(d);
        }
    }

    function goToSlide(i) {
        const wrapper = document.getElementById('slider-wrapper');
        const count = wrapper.children.length;
        sliderIdx = Math.max(0, Math.min(i, count - 1));
        wrapper.style.transition = '';
        wrapper.style.transform = `translateX(-${sliderIdx * 100}%)`;
        Array.from(document.getElementById('slider-dots').children).forEach((d, k) => {
            d.classList.toggle('on', k === sliderIdx);
        });
    }

    function restartAutoSlide() {
        clearInterval(sliderInterval);
        const count = document.getElementById('slider-wrapper').children.length;
        if (count <= 1) return;
        sliderInterval = setInterval(() => {
            goToSlide((sliderIdx + 1) % count);
        }, 3000);
    }

    function startSlider() {
        sliderIdx = 0;
        const wrapper = document.getElementById('slider-wrapper');
        wrapper.style.transform = 'translateX(0)';
        renderSliderDots();
        restartAutoSlide();
        bindSliderSwipe();
    }

    function bindSliderSwipe() {
        if (sliderBound) return;
        sliderBound = true;
        const box = document.getElementById('banner-container');
        const wrapper = document.getElementById('slider-wrapper');
        let startX = 0, startY = 0, dx = 0, dragging = false, locked = false;

        const onDown = (e) => {
            bannerDragged = false;
            if (wrapper.children.length <= 1) return;
            dragging = true; locked = false; dx = 0;
            startX = e.clientX; startY = e.clientY;
            clearInterval(sliderInterval);
        };
        const onMove = (e) => {
            if (!dragging) return;
            dx = e.clientX - startX;
            if (!locked && Math.abs(dx) > 6) {
                locked = true;
                wrapper.style.transition = 'none';
                try { box.setPointerCapture(e.pointerId); } catch (_) {}
            }
            if (locked) {
                const w = box.offsetWidth;
                wrapper.style.transform = `translateX(${-sliderIdx * w + dx}px)`;
            }
        };
        const onUp = () => {
            if (!dragging) return;
            dragging = false;
            bannerDragged = locked;
            const w = box.offsetWidth;
            const count = wrapper.children.length;
            let next = sliderIdx;
            if (locked && Math.abs(dx) > w * 0.15) next = dx < 0 ? sliderIdx + 1 : sliderIdx - 1;
            goToSlide(Math.max(0, Math.min(next, count - 1)));
            restartAutoSlide();
        };

        box.addEventListener('pointerdown', onDown);
        box.addEventListener('pointermove', onMove);
        box.addEventListener('pointerup', onUp);
        box.addEventListener('pointercancel', onUp);
    }

    // ============================================
    // === NEW LOGIC FOR UPDATED ADD MONEY UI ===
    // ============================================


    // Amount input -> button look (ready when amount is valid)
    function amUpdateBtn() {
        const btn = document.getElementById('am-proceed-btn');
        const v = parseFloat(document.getElementById('new-amount-input').value);
        if (btn) btn.classList.toggle('am-btn-ready', !isNaN(v) && v >= 10);
    }

    // Step 1 -> Step 2
    function goToMethodStep() {
        const inputVal = document.getElementById('new-amount-input').value;
        if (!inputVal || inputVal < 10) {
            return Swal.fire('Error', 'Please enter a valid amount (Min 10 Tk)', 'error');
        }
        currentDepositAmount = parseInt(inputVal);
        
        document.getElementById('am-step-1').classList.add('hidden');
        document.getElementById('am-step-2').classList.remove('hidden');
    }

    // Step 2 -> Step 1 (Back)
    function backToAmountStep() {
        if (isDirectBuy) {
            // If in direct buy mode, back goes to TopUp Page
            document.getElementById('am-step-2').classList.add('hidden');
            document.getElementById('addmoney-sec').classList.add('hidden'); // Fix: Hide parent section
            document.getElementById('topup-sec').classList.remove('hidden');
            isDirectBuy = false;
        } else {
            document.getElementById('am-step-2').classList.add('hidden');
            document.getElementById('am-step-1').classList.remove('hidden');
        }
    }

    // Step 2 -> Step 3 (Payment Page)
    function goToPaymentPage(method, themeClass, logoUrl) {
        currentPaymentMethod = method;
        const _si = document.getElementById('pay-sender-input'); if (_si) _si.value = '';
        const _ti = document.getElementById('pay-trx-input'); if (_ti) _ti.value = '';
        
        // Update UI Elements for Payment Page
        document.getElementById('pay-method-logo').src = logoUrl;
        document.getElementById('pay-amount-display').innerText = currentDepositAmount;
        document.getElementById('pay-amount-text').innerText = currentDepositAmount;
        
        // Update Method Names in Instruction Text
        document.querySelectorAll('.method-name').forEach(el => el.innerText = method);
        
        // Reset and Apply Theme Color
        const themeCard = document.getElementById('payment-theme-card');
        themeCard.className = `rounded-xl shadow-lg overflow-hidden text-white mb-6 relative transition-colors duration-300 ${themeClass}`;

        // Fetch Number from Admin Panel
        document.getElementById('pay-admin-number').innerText = "• • •";
        API.get('/api/payment-numbers').then(doc => {
            if(doc) {
                const num = doc[method.toLowerCase()] || "Not Available";
                document.getElementById('pay-admin-number').innerText = num;
            }
        });

        document.getElementById('am-step-2').classList.add('hidden');
        document.getElementById('am-step-3').classList.remove('hidden');
    }

    // Step 3 -> Step 2 (Back)
    function backToMethodStep() {
        document.getElementById('am-step-3').classList.add('hidden');
        document.getElementById('am-step-2').classList.remove('hidden');
    }

    // Copy Logic
    function copyPayNumber() {
        const num = document.getElementById('pay-admin-number').innerText;
        navigator.clipboard.writeText(num);
        Swal.fire({
            toast: true,
            icon: 'success',
            title: 'Number Copied!',
            position: 'top',
            showConfirmButton: false,
            timer: 1500
        });
    }

    // Main Verify Handler
    function handleNewVerify() {
        const trxId = document.getElementById('pay-trx-input').value.trim();
        const senderNum = (document.getElementById('pay-sender-input').value || '').trim();
        if (!/^01\d{9}$/.test(senderNum)) {
            return Swal.fire('Required', 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেই ১১ ডিজিটের নম্বরটি দিন।', 'warning');
        }
        currentSenderNumber = senderNum;
        
        if (!trxId) {
            return Swal.fire('Required', 'Please enter the Transaction ID.', 'warning');
        }

        if (isAutoPayEnabled) {
            verifyAutoPayment(trxId, currentDepositAmount);
        } else {
            if (isDirectBuy) {
                Swal.fire('Notice', 'Manual verification is not supported for Instant Buy. Please contact support.', 'warning');
            } else {
                submitDeposit(trxId, currentDepositAmount);
            }
        }
    }

    // --- REUSED EXISTING LOGIC FUNCTIONS ---

    // Manual Deposit Logic
    function submitDeposit(trxId, amount) {
        Swal.showLoading();
        API.post('/api/deposits', { amount: parseInt(amount), trxId: trxId.toUpperCase(), senderNumber: currentSenderNumber, method: currentPaymentMethod }).then(() => {
            Swal.fire({
                title: 'Request Submitted', 
                text: 'Your deposit request has been sent. Please wait for admin approval.', 
                icon: 'success',
                confirmButtonColor: '#d33'
            }).then(() => {
                showSec('home'); // Go home after success
            });
        }).catch(err => Swal.fire('Error', err.message, 'error'));
    }

    // Auto Payment Logic (verified on the server)
    async function verifyAutoPayment(trxId, amount) {
        Swal.fire({
            title: 'Verifying...',
            text: 'Please wait while we check your transaction.',
            didOpen: () => { Swal.showLoading() }
        });
        let r;
        try {
            r = await API.post('/api/deposits/verify', {
                trxId: trxId.toUpperCase(),
                amount: parseInt(amount),
                senderNumber: currentSenderNumber,
                method: currentPaymentMethod
            });
        } catch (e) {
            const titles = { used: 'Used', not_found: 'Not Found', mismatch: 'Mismatch' };
            return Swal.fire(titles[e.code] || 'Failed', e.message, 'error');
        }
        userBalance = r.balance;
        const hb = document.getElementById('header-balance'); if (hb) hb.innerText = userBalance;
        API.pollNow();

        if (isDirectBuy && pendingDirectOrder) {
            Swal.fire({ title: 'Payment Verified!', text: 'Processing your order now...', icon: 'success', timer: 2000, showConfirmButton: false });
            const pd = pendingDirectOrder;
            isDirectBuy = false;
            pendingDirectOrder = null;
            await placeOrder(pd.playerId);
        } else {
            Swal.fire('Success', `Successfully added 🪙${r.added} to your wallet.`, 'success').then(() => showSec('home'));
        }
    }

    let deferredInstallPrompt = null;
    const INSTALL_KEY = 'installBarHiddenOn';
    const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
    // true if this user already clicked Install or Close today
    const installHiddenToday = () => { try { return localStorage.getItem(INSTALL_KEY) === todayStr(); } catch (e) { return false; } };
    const hideInstallForToday = () => { try { localStorage.setItem(INSTALL_KEY, todayStr()); } catch (e) {} };

    const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        closeInstallBar();
    });

    function closeInstallBar() {
        hideInstallForToday();
        const b = document.getElementById('install-bar');
        if (b) b.style.display = 'none';
    }

    // APK ফাইলটি এই HTML-এর ভিতরেই এমবেড করা আছে (আলাদা ফাইল লাগবে না)
    const APK_FILE = 'app.apk';
function installAppNow() {
        if (window.appDownloadLink) window.open(window.appDownloadLink, '_blank');
        closeInstallBar(); return;
        const a = document.createElement('a');
        a.href = '/download/' + APK_FILE;
        a.download = APK_FILE;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => a.remove(), 3000);
    }
    function _installAppNowOld() {
        const _link = '';
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            deferredInstallPrompt.userChoice.finally(() => { deferredInstallPrompt = null; });
            return;
        }
        const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
        const msg = isIOS
            ? 'Safari-র Share বাটনে চাপ দিয়ে "Add to Home Screen" সিলেক্ট করুন।'
            : 'ব্রাউজারের ⋮ মেনুতে চাপ দিয়ে "Install app" অথবা "Add to Home screen" সিলেক্ট করুন।';
        Swal.fire({ title: 'Install App', text: msg, icon: 'info', confirmButtonColor: '#000' });
    }

    // Keep the bar just above the bottom nav, hide when nav is hidden
    setInterval(() => {
        const bar = document.getElementById('install-bar');
        const nav = document.getElementById('bottom-nav');
        if (!bar) return;
        const navVisible = nav && nav.offsetHeight > 0 && getComputedStyle(nav).display !== 'none' && getComputedStyle(nav).visibility !== 'hidden';
        if (!window.appDownloadLink || installHiddenToday() || isStandalone() || !navVisible) { bar.style.display = 'none'; return; }
        bar.style.display = 'block';
        bar.style.bottom = (nav.offsetHeight + 6) + 'px';
    }, 1500);



/* রেফারেল */
(function(){ try { var r=new URLSearchParams(location.search).get('ref'); if(r) localStorage.setItem('ref',r); } catch(e){} })();
var refTried=false;
function applyRef(){ var r; try{r=localStorage.getItem('ref')}catch(e){} if(!r||refTried) return; refTried=true;
    API.post('/api/referral/apply',{ref:r}).then(function(){localStorage.removeItem('ref')}).catch(function(e){ if(e.code==='auth') refTried=false; else localStorage.removeItem('ref'); }); }
setInterval(applyRef,5000);

/* Instant Pay থেকে ফিরে আসার বার্তা */
(function () {
    const q = new URLSearchParams(location.search), k = q.get('pay');
    const m = {
        ok: ['success', 'পেমেন্ট সফল! আপনার অর্ডার নেওয়া হয়েছে।'],
        wallet: ['info', 'পেমেন্ট সফল, তবে অর্ডার করা যায়নি। কয়েন আপনার ওয়ালেটে যোগ হয়েছে।'],
        pending: ['info', 'পেমেন্ট এখনো যাচাই বাকি। Transaction ID সহ সাপোর্টে জানান।'],
        cancel: ['warning', 'পেমেন্ট বাতিল করা হয়েছে।'],
        failed: ['error', 'পেমেন্ট যাচাই করা যায়নি। টাকা কেটে থাকলে সাপোর্টে যোগাযোগ করুন।']
    };
    if (!m[k]) return;
    history.replaceState(null, '', location.pathname);
    window.addEventListener('load', () => Swal.fire({ icon: m[k][0], text: m[k][1] }));
})();
