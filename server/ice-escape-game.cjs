const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const config = require('../shared/ice-escape.json');
const monotonicNow = () => performance.now();
const maxSessionMs = 2 * 60 * 60000;

function escapeRewards(score) {
    if (!Number.isSafeInteger(score) || score < 0) throw Error('תוצאה לא תקינה.');
    return { coins: Math.floor(score / 30), rankingPoints: Math.floor(score / 80) };
}
class IceEscapeRound {
    constructor(owner, clock = monotonicNow, random = Math.random) {
        this.id = randomUUID(); this.owner = owner; this.clock = clock; this.random = random;
        this.startedAt = this.lastClock = clock(); this.elapsed = 0; this.phase = 'playing'; this.score = 0;
        this.player = { x: config.left + config.columns * config.tileSize / 2, y: config.top + config.rows * config.tileSize / 2, vx: 0, vy: 0 };
        this.tiles = Array.from({ length: config.columns * config.rows }, (_, id) => ({ id, breakAt: null, broken: false, crackedAt: null, lifetime: null, returnAt: null, reformedAt: null }));
        this.direction = { x: 0, y: 0 }; this.sequence = -1; this.lastInput = -Infinity;
        this.events = []; this.serial = 0; this.nextRandom = 30000; this.nextPickup = 12000; this.pickup = null; this.freezeUntil = 0;
        this.gem = null; this.nextGemCheck = 0; this.gemsCollected = 0;
        this.speedPickup = null; this.nextSpeedPickup = 8000; this.speedUntil = 0;
        this.crack(this.tileAt(this.player.x, this.player.y));
        this.spawnGem();
    }
    get finished() { return this.phase === 'finished'; }
    get breakDelay() {
        if (this.elapsed < 15000) return 4000;
        if (this.elapsed < 30000) return 3000;
        if (this.elapsed < 45000) return 2800;
        return Math.max(900, 2500 - Math.floor(Math.max(0, this.elapsed - 60000) / 15000) * 180);
    }
    get randomCrackCount() { return Math.min(10, 1 + Math.floor(Math.max(0, this.elapsed - 30000) / 15000)); }
    get randomCrackInterval() { return Math.max(350, 2300 - Math.max(0, this.elapsed - 30000) / 50); }
    get speed() { return config.playerSpeed * (this.speedUntil > this.elapsed ? config.speedMultiplier : 1); }
    tileAt(x, y) {
        const column = Math.floor((x - config.left) / config.tileSize), row = Math.floor((y - config.top) / config.tileSize);
        if (column < 0 || column >= config.columns || row < 0 || row >= config.rows) return null;
        return this.tiles[row * config.columns + column];
    }
    event(type, x, y) {
        this.events.push({ id: ++this.serial, type, x, y, at: this.elapsed });
        if (this.events.length > 35) this.events.shift();
    }
    crack(tile) {
        if (this.freezeUntil > this.elapsed || !tile || tile.broken || tile.breakAt !== null) return;
        tile.crackedAt = this.elapsed; tile.lifetime = this.breakDelay; tile.breakAt = this.elapsed + tile.lifetime;
    }
    reachableTiles() {
        const start = this.tileAt(this.player.x, this.player.y);
        if (!start || start.broken) return [];
        const queue = [{ tile: start, steps: 0 }], seen = new Set([start.id]);
        for (let i = 0; i < queue.length; i++) {
            const { tile, steps } = queue[i], column = tile.id % config.columns, row = Math.floor(tile.id / config.columns);
            for (const [x, y] of [[column - 1, row], [column + 1, row], [column, row - 1], [column, row + 1]]) {
                if (x < 0 || x >= config.columns || y < 0 || y >= config.rows) continue;
                const next = this.tiles[y * config.columns + x];
                if (seen.has(next.id) || next.broken || next.breakAt !== null
                    && next.breakAt <= this.elapsed + (steps + 1) * config.tileSize / this.speed * 1000 + 180) continue;
                seen.add(next.id); queue.push({ tile: next, steps: steps + 1 });
            }
        }
        return queue;
    }
    pickupOn(tile, type) {
        return { id: ++this.serial, type, tile: tile.id,
            x: config.left + (tile.id % config.columns + .5) * config.tileSize,
            y: config.top + (Math.floor(tile.id / config.columns) + .5) * config.tileSize };
    }
    spawnGem(reachable = this.reachableTiles()) {
        const candidates = reachable.filter(({ tile, steps }) => steps > 0 && tile.breakAt === null
            && tile.id !== this.pickup?.tile && tile.id !== this.speedPickup?.tile);
        const distant = candidates.filter(({ steps }) => steps >= 2), options = distant.length ? distant : candidates;
        this.gem = options.length ? this.pickupOn(options[Math.floor(this.random() * options.length)].tile, 'gem') : null;
    }
    input(request) {
        this.advance();
        if (this.finished || !Number.isSafeInteger(request?.sequence) || request.sequence <= this.sequence
            || ![-1, 0, 1].includes(request.dx) || ![-1, 0, 1].includes(request.dy)) return;
        this.sequence = request.sequence; this.lastInput = this.clock();
        this.direction = { x: request.dx, y: request.dy };
    }
    step(ms) {
        const frozenMs = Math.min(ms, Math.max(0, this.freezeUntil - this.elapsed));
        this.elapsed += ms;
        const frozen = this.freezeUntil > this.elapsed;
        for (const tile of this.tiles) {
            if (tile.broken) {
                if (tile.returnAt !== null && frozenMs) tile.returnAt += frozenMs;
                if (tile.returnAt !== null && tile.returnAt <= this.elapsed) {
                    tile.broken = false; tile.breakAt = tile.crackedAt = tile.lifetime = tile.returnAt = null;
                    tile.reformedAt = this.elapsed;
                }
                continue;
            }
            if (tile.breakAt === null) continue;
            if (frozenMs) { tile.breakAt += frozenMs; tile.crackedAt += frozenMs; }
            if (tile.breakAt <= this.elapsed) {
                tile.broken = true;
                tile.returnAt = this.elapsed + config.tileRespawnDelay;
                this.event('break', config.left + (tile.id % config.columns + .5) * config.tileSize,
                    config.top + (Math.floor(tile.id / config.columns) + .5) * config.tileSize);
            }
        }
        let tile = this.tileAt(this.player.x, this.player.y);
        if (!tile || tile.broken) { this.finish('fall', false); return; }
        const liveInput = this.clock() - this.lastInput <= 400;
        const dx = liveInput ? this.direction.x : 0, dy = liveInput ? this.direction.y : 0, norm = dx && dy ? Math.SQRT1_2 : 1;
        this.player.vx = dx * norm * this.speed; this.player.vy = dy * norm * this.speed;
        this.player.x += this.player.vx * ms / 1000; this.player.y += this.player.vy * ms / 1000;
        tile = this.tileAt(this.player.x, this.player.y);
        if (!tile || tile.broken) { this.finish('fall', false); return; }
        this.crack(tile);
        if (this.elapsed >= 90000) {
            const column = tile.id % config.columns, row = Math.floor(tile.id / config.columns);
            for (let y = Math.max(0, row - 1); y <= Math.min(config.rows - 1, row + 1); y++) {
                for (let x = Math.max(0, column - 1); x <= Math.min(config.columns - 1, column + 1); x++) {
                    this.crack(this.tiles[y * config.columns + x]);
                }
            }
        }
        if (!frozen && this.elapsed >= this.nextRandom) {
            const safe = this.tiles.filter(t => !t.broken && t.breakAt === null);
            for (let i = 0; i < this.randomCrackCount && safe.length; i++) {
                const index = Math.floor(this.random() * safe.length);
                this.crack(safe.splice(index, 1)[0]);
            }
            this.nextRandom = this.elapsed + this.randomCrackInterval;
        }
        if (this.pickup && this.pickup.until <= this.elapsed) this.pickup = null;
        if (!this.pickup && this.elapsed >= this.nextPickup) {
            const safe = this.reachableTiles().filter(({ tile, steps }) => steps > 0 && tile.breakAt === null
                && tile.id !== this.gem?.tile && tile.id !== this.speedPickup?.tile);
            if (safe.length) {
                this.pickup = { ...this.pickupOn(safe[Math.floor(this.random() * safe.length)].tile, 'freeze'), until: this.elapsed + 7000 };
            }
            this.nextPickup = this.elapsed + 18000;
        }
        if (this.pickup && this.tiles[this.pickup.tile].broken) this.pickup = null;
        if (this.pickup && Math.hypot(this.player.x - this.pickup.x, this.player.y - this.pickup.y) < 19) {
            this.freezeUntil = this.elapsed + config.freezeDuration; this.event('freeze', this.pickup.x, this.pickup.y); this.pickup = null;
        }
        if (this.speedPickup && (this.speedPickup.until <= this.elapsed || this.tiles[this.speedPickup.tile].broken)) this.speedPickup = null;
        if (!this.speedPickup && this.elapsed >= this.nextSpeedPickup) {
            const safe = this.reachableTiles().filter(({ tile, steps }) => steps > 0 && tile.breakAt === null
                && tile.id !== this.gem?.tile && tile.id !== this.pickup?.tile);
            if (safe.length) this.speedPickup = { ...this.pickupOn(safe[Math.floor(this.random() * safe.length)].tile, 'speed'), until: this.elapsed + 8000 };
            this.nextSpeedPickup = this.elapsed + 17000;
        }
        if (this.speedPickup && Math.hypot(this.player.x - this.speedPickup.x, this.player.y - this.speedPickup.y) < 19) {
            this.speedUntil = this.elapsed + config.speedDuration;
            this.event('speed', this.speedPickup.x, this.speedPickup.y); this.speedPickup = null;
        }
        if (this.gem && this.tiles[this.gem.tile].broken) this.gem = null;
        if (this.gem && Math.hypot(this.player.x - this.gem.x, this.player.y - this.gem.y) < 19) {
            this.score += config.gemPoints; this.gemsCollected++;
            this.event('gem', this.gem.x, this.gem.y); this.gem = null;
        }
        if (!this.gem || this.elapsed >= this.nextGemCheck) {
            const reachable = this.reachableTiles();
            if (!this.gem || !reachable.some(({ tile }) => tile.id === this.gem.tile)) this.spawnGem(reachable);
            this.nextGemCheck = this.elapsed + 1000;
        }
    }
    advance() {
        if (this.finished) return;
        const now = Math.max(this.lastClock, this.clock());
        const elapsed = now - this.lastClock; this.lastClock = now;
        // Account for the entire delay, including server stalls. Small steps
        // preserve collision/deadline ordering and stop at the actual fall;
        // assigning wall time directly would incorrectly credit time in water.
        const remaining = Math.max(0, maxSessionMs - this.elapsed);
        for (let left = Math.min(elapsed, remaining); left > 0 && !this.finished;) {
            const ms = Math.min(20, left); this.step(ms); left -= ms;
        }
        if (!this.finished && elapsed >= remaining) this.finish('session', false);
    }
    finish(reason = 'exit', advance = true) {
        if (advance) this.advance(); if (this.finished) return;
        this.phase = 'finished'; this.reason = reason;
        this.player.vx = this.player.vy = 0;
        if (reason === 'fall') this.event('fall', this.player.x, this.player.y);
    }
    snapshot() {
        this.advance();
        return { id: this.id, phase: this.phase, elapsed: this.elapsed, score: this.score,
            sequence: this.sequence, inputAge: Number.isFinite(this.lastInput) ? Math.max(0, this.clock() - this.lastInput) : 0,
            player: { ...this.player, speed: this.speed }, tiles: this.tiles.map(t => ({ ...t })), breakDelay: this.breakDelay,
            gem: this.gem ? { ...this.gem } : null, gemsCollected: this.gemsCollected,
            speedPickup: this.speedPickup ? { ...this.speedPickup } : null, speedBoost: Math.max(0, this.speedUntil - this.elapsed),
            frozen: Math.max(0, this.freezeUntil - this.elapsed), pickup: this.pickup ? { ...this.pickup } : null,
            events: this.events.map(e => ({ ...e })), reason: this.reason, result: this.result };
    }
}
class IceEscapeGames {
    constructor() { this.rounds = new Map(); }
    start(user, owner) {
        const current = this.rounds.get(user);
        if (current?.owner === owner && !current.finished) return current;
        const round = new IceEscapeRound(owner); this.rounds.set(user, round); return round;
    }
    get(user, owner) {
        const round = this.rounds.get(user);
        if (!round || round.owner !== owner) throw Error('המשחק אינו פעיל.'); return round;
    }
    cancel(user, owner) { if (this.rounds.get(user)?.owner === owner) this.rounds.delete(user); }
}
module.exports = { IceEscapeRound, IceEscapeGames, escapeRewards, config };
