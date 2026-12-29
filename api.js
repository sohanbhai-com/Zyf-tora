/* Tiny API client + polling helpers (shared by the site and the admin panel) */
(function () {
    const TS_FIELDS = ['date', 'createdAt', 'updatedAt', 'addedAt'];

    function wrapTs(row) {
        const out = {};
        for (const k in row) {
            const v = row[k];
            if (TS_FIELDS.includes(k) && typeof v === 'number') {
                out[k] = { toDate: () => new Date(v), toMillis: () => v };
            } else out[k] = v;
        }
        return out;
    }
    function mkDoc(row) {
        return { id: row && row.id, exists: !!row, data: () => (row ? wrapTs(row) : undefined) };
    }
    function mkSnap(rows) {
        rows = rows || [];
        const docs = rows.map(mkDoc);
        return { empty: docs.length === 0, size: docs.length, docs, forEach: (fn) => docs.forEach(fn) };
    }

    async function req(method, url, body) {
        const opt = { method, credentials: 'same-origin', headers: {} };
        if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
        let res;
        try { res = await fetch(url, opt); }
        catch (e) { const er = new Error('Network error. Please check your connection.'); er.code = 'network'; throw er; }
        let data = null;
        try { data = await res.json(); } catch (e) { /* empty body */ }
        if (!res.ok) {
            const er = new Error((data && data.error) || ('Request failed (' + res.status + ')'));
            er.code = (data && data.code) || String(res.status);
            er.status = res.status;
            throw er;
        }
        return data;
    }

    const watchers = new Set();
    function startWatch(url, ms, handler) {
        const w = { url, last: null, stopped: false, handler };
        w.run = async () => {
            if (w.stopped || document.hidden && w.last !== null) return;
            try {
                const data = await req('GET', url);
                const s = JSON.stringify(data);
                if (s !== w.last) { w.last = s; if (!w.stopped) w.handler(data); }
            } catch (e) { if (w.onError && !w.stopped) w.onError(e); }
        };
        w.timer = setInterval(function () { if (!document.hidden) w.run(); }, Math.max(ms || 0, 20000));
        w.run();
        watchers.add(w);
        return () => { w.stopped = true; clearInterval(w.timer); watchers.delete(w); };
    }

    window.API = {
        req,
        get: (u) => req('GET', u),
        post: (u, b) => req('POST', u, b === undefined ? {} : b),
        put: (u, b) => req('PUT', u, b),
        del: (u) => req('DELETE', u),
        snap: (u) => req('GET', u).then(mkSnap),
        mkSnap, mkDoc, wrapTs,
        /* list endpoint -> cb(snapshot); the 3rd arg may be an interval (ms) or an error callback */
        watch(url, cb, ms, errCb) {
            if (typeof ms === 'function') { errCb = ms; ms = undefined; }
            const stop = startWatch(url, ms || 20000, (rows) => cb(mkSnap(rows)));
            if (errCb) [...watchers].pop().onError = errCb;
            return stop;
        },
        /* single-object endpoint -> cb(doc) */
        watchDoc(url, cb, ms, errCb) {
            if (typeof ms === 'function') { errCb = ms; ms = undefined; }
            const stop = startWatch(url, ms || (url === '/api/me' ? 6000 : 30000), (obj) => cb(mkDoc(obj)));
            if (errCb) [...watchers].pop().onError = errCb;
            return stop;
        },
        /* re-fetch everything right now (e.g. after a purchase) */
        pollNow() { watchers.forEach((w) => { w.last = w.last; w.run(); }); }
    };
    window.mkSnap = mkSnap;
})();
