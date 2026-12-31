// Convert server timestamps to this browser's clock once per motion. Repeated
// presence packets must not restart the loop or assume the clocks agree.
export function localMotionStart(owner, kind, startedAt, serverTime, now = Date.now()) {
    owner.motionClock ||= {};
    if (!Number.isFinite(startedAt)) {
        delete owner.motionClock[kind];
        return null;
    }
    if (!Number.isFinite(serverTime)) return startedAt;
    const previous = owner.motionClock[kind];
    if (previous?.server === startedAt) return previous.local;
    const local = now - Math.max(0, serverTime - startedAt);
    owner.motionClock[kind] = { server: startedAt, local };
    return local;
}

export function rememberMotionStart(owner, kind, server, local) {
    if (!Number.isFinite(server) || !Number.isFinite(local)) return;
    owner.motionClock ||= {};
    owner.motionClock[kind] = { server, local };
}
