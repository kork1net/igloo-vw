const AFK_AFTER_MS = 2 * 60 * 1000;

function createIdlePresence(onChange, now = Date.now) {
    let lastActivity = now();
    let active = false;
    const set = value => {
        if (active === value) return;
        active = value;
        onChange(value);
    };
    return {
        activity() { lastActivity = now(); set(false); },
        tick() { if (now() - lastActivity >= AFK_AFTER_MS) set(true); },
        manual(value) { lastActivity = now(); set(value); }
    };
}

module.exports = { createIdlePresence, AFK_AFTER_MS };
