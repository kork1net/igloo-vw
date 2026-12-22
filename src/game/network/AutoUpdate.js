const storageKey = 'vw.autoUpdateTarget';

export function installAutoUpdate(version, options = {}) {
    const host = options.window || window;
    const doc = host.document;
    const fetchVersion = options.fetch || host.fetch.bind(host);
    let timer, reloadTimer, request, candidate = null, busy = false, stopped = false, refreshing = false;
    try {
        if (host.sessionStorage.getItem(storageKey) === version) host.sessionStorage.removeItem(storageKey);
    } catch { /* Version checks also work when storage is unavailable. */ }

    const check = async () => {
        if (busy || stopped || refreshing) return;
        host.clearTimeout(timer);
        if (doc.hidden) { timer = host.setTimeout(check, 15000); return; }
        busy = true;
        request = new AbortController();
        const timeout = host.setTimeout(() => request?.abort(), 8000);
        try {
            const response = await fetchVersion(new URL('version.json', host.location.href).href,
                { cache: 'no-store', credentials: 'same-origin', signal: request.signal });
            if (!response.ok) { candidate = null; return; }
            const next = (await response.json()).version;
            if (stopped || typeof next !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(next) || next === version) {
                candidate = null; return;
            }
            // Two successful reads avoid reloading during a transient deployment.
            if (candidate !== next) { candidate = next; return; }
            try {
                // If a stale cached page survived a reload, don't loop endlessly.
                if (host.sessionStorage.getItem(storageKey) === next) { candidate = null; return; }
                host.sessionStorage.setItem(storageKey, next);
            } catch { /* Storage is optional; the page still refreshes once. */ }
            refreshing = true;
            const notice = doc.createElement('p'); notice.className = 'site-update-notice';
            notice.setAttribute('role', 'status'); notice.textContent = 'המשחק התעדכן, מרעננים...';
            doc.body.append(notice);
            reloadTimer = host.setTimeout(() => host.location.reload(), 600);
        } catch {
            // Server restarts, offline connections and incomplete responses are
            // not evidence of a new client version.
            candidate = null;
        } finally {
            host.clearTimeout(timeout); request = null; busy = false;
            if (!stopped && !refreshing) timer = host.setTimeout(check, candidate ? 2000 : 15000);
        }
    };
    const visible = () => { if (!doc.hidden) void check(); };
    const stop = () => {
        stopped = true; host.clearTimeout(timer); host.clearTimeout(reloadTimer); request?.abort();
        doc.removeEventListener('visibilitychange', visible);
        host.removeEventListener('focus', visible); host.removeEventListener('online', visible);
        host.removeEventListener('pagehide', stop);
    };
    doc.addEventListener('visibilitychange', visible);
    host.addEventListener('focus', visible); host.addEventListener('online', visible);
    host.addEventListener('pagehide', stop);
    timer = host.setTimeout(check, 1000);
    return { check, stop };
}
