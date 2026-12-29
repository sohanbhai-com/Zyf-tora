/* Admin data layer: a small, Firestore-style helper on top of /api/admin/*.
   (All requests are checked on the server by the admin session.) */
(function () {
    const FieldValue = { increment: (n) => ({ __op: 'inc', n }), delete: () => ({ __op: 'del' }) };
    const listeners = [];

    function ser(v) {
        if (v instanceof Date) return v.getTime();
        if (Array.isArray(v)) return v.map(ser);
        if (v && typeof v === 'object' && !v.__op) { const o = {}; for (const k in v) o[k] = ser(v[k]); return o; }
        return v;
    }
    const write = (ops) => API.post('/api/admin/write', { ops }).then((r) => { API.pollNow(); return r; });

    class Query {
        constructor(path, q) { this.path = path; this.q = q || {}; }
        orderBy(f, dir) { return new Query(this.path, { ...this.q, orderBy: [f, dir || 'asc'] }); }
        where(f, op, v) { return new Query(this.path, { ...this.q, where: [...(this.q.where || []), [f, op, v]] }); }
        limit(n) { return new Query(this.path, { ...this.q, limit: n }); }
        url() { return '/api/admin/data?path=' + encodeURIComponent(this.path) + '&q=' + encodeURIComponent(JSON.stringify(this.q)); }
        get() { return API.snap(this.url()); }
        onSnapshot(cb, errCb) {
            const stop = API.watch(this.url(), cb, 3000, errCb || ((e) => console.error(e)));
            listeners.push(stop);
            return stop;
        }
    }
    class Collection extends Query {
        doc(id) { return new Doc(this.path + '/' + id); }
        add(data) { return write([{ op: 'add', path: this.path, data: ser(data) }]).then((r) => new Doc(this.path + '/' + r.ids[0])); }
    }
    class Doc {
        constructor(path) { this.path = path; this.id = path.split('/').pop(); }
        collection(name) { return new Collection(this.path + '/' + name); }
        get() { return API.get('/api/admin/doc?path=' + encodeURIComponent(this.path)).then(API.mkDoc); }
        update(d) { return write([{ op: 'update', path: this.path, data: ser(d) }]); }
        set(d, opts) { return write([{ op: 'set', path: this.path, data: ser(d), merge: !!(opts && opts.merge) }]); }
        delete() { return write([{ op: 'delete', path: this.path }]); }
    }
    class Batch {
        constructor() { this.ops = []; }
        set(ref, d, opts) { this.ops.push({ op: 'set', path: ref.path, data: ser(d), merge: !!(opts && opts.merge) }); return this; }
        update(ref, d) { this.ops.push({ op: 'update', path: ref.path, data: ser(d) }); return this; }
        delete(ref) { this.ops.push({ op: 'delete', path: ref.path }); return this; }
        commit() { return write(this.ops); }
    }
    const db = {
        collection: (name) => new Collection(name),
        batch: () => new Batch()
    };
    window.Store = {
        db, FieldValue,
        stopAll() { while (listeners.length) { try { listeners.pop()(); } catch (e) {} } }
    };
})();
