const { randomUUID, randomInt } = require('node:crypto');

const vectors = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function trace(board) {
    let x = -1, y = board.entry, direction = 0, target = 0;
    const path = [[x, y]], seen = new Set();
    for (let step = 0; step < 200; step++) {
        x += vectors[direction][0]; y += vectors[direction][1]; path.push([x, y]);
        if (x < 0 || y < 0 || x >= 7 || y >= 6) break;
        const key = `${x},${y},${direction}`;
        if (seen.has(key)) break;
        seen.add(key);
        if (board.rocks.some(cell => cell.x === x && cell.y === y)) break;
        const crystal = board.targets.findIndex(cell => cell.x === x && cell.y === y);
        if (crystal !== -1) {
            if (crystal !== target) break;
            if (++target === board.targets.length) return { success: true, path };
        }
        const mirror = board.mirrors.find(cell => cell.x === x && cell.y === y);
        if (mirror) direction = mirror.angle === 0 ? 3 - direction : direction ^ 1;
    }
    return { success: false, path };
}

function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = randomInt(i + 1); [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function createRoute(turns) {
    // Search random segment lengths and left/right turns instead of selecting
    // a predefined shape. A cell is visited once, so the authored ray is valid.
    const entry = randomInt(6), occupied = new Set();
    let budget = 5000;
    function extend(x, y, direction, remaining, route, mirrors) {
        if (--budget < 0) return null;
        for (const length of shuffle([1, 2, 3, 4, 5, 6])) {
            const segment = [];
            let cx = x, cy = y;
            for (let i = 0; i < length; i++) {
                cx += vectors[direction][0]; cy += vectors[direction][1];
                if (cx < 0 || cy < 0 || cx >= 7 || cy >= 6 || occupied.has(`${cx},${cy}`)) break;
                segment.push({ x: cx, y: cy });
            }
            if (segment.length !== length) continue;
            segment.forEach(cell => occupied.add(`${cell.x},${cell.y}`));
            const nextRoute = [...route, ...segment];
            if (!remaining) return { entry, route: nextRoute, mirrors };
            for (const outgoing of shuffle([(direction + 1) % 4, (direction + 3) % 4])) {
                const mirror = { x: cx, y: cy, angle: 3 - direction === outgoing ? 0 : 1 };
                const result = extend(cx, cy, outgoing, remaining - 1, nextRoute, [...mirrors, mirror]);
                if (result) return result;
            }
            segment.forEach(cell => occupied.delete(`${cell.x},${cell.y}`));
        }
        return null;
    }
    return extend(-1, entry, 0, turns, [], []);
}

function easySolution(board, budget) {
    const probe = { ...board, mirrors: board.mirrors.map(mirror => ({ ...mirror })) };
    // At most 12 mirrors: a bounded search rejects accidental shortcuts through
    // decoys, rather than assuming the intended route is the only solution.
    for (let mask = 0; mask < 2 ** board.mirrors.length; mask++) {
        let changes = 0;
        probe.mirrors.forEach((mirror, index) => {
            mirror.angle = (mask >> index) & 1;
            if (mirror.angle !== board.mirrors[index].angle) changes++;
        });
        if (changes <= budget && trace(probe).success) return true;
    }
    return false;
}

function generate(stage) {
    const baseTurns = stage <= 2 ? stage : Math.min(8, 2 + Math.floor((stage - 2) / 2));
    const minimumChanges = Math.min(5, Math.max(1, Math.floor((stage + 1) / 3)));
    const decoys = stage < 3 ? 0 : Math.min(4, 1 + Math.floor((stage - 3) / 4));
    const obstacles = stage < 4 ? 0 : Math.min(7, 1 + Math.floor((stage - 4) / 2));
    const extraMoves = stage <= 3 ? 3 : stage <= 7 ? 2 : stage <= 11 ? 1 : 0;
    let fallback;
    for (let attempt = 0; attempt < 40; attempt++) {
        const authored = createRoute(Math.min(8, baseTurns + (stage >= 5 ? randomInt(2) : 0)));
        if (!authored) continue;
        const { entry, route, mirrors } = authored;
        const at = (cells, cell) => cells.some(other => other.x === cell.x && other.y === cell.y);
        const targetCount = stage >= 12 ? 3 : stage >= 6 ? 2 : 1;
        const targetCells = route.slice(0, -1).filter(cell => !at(mirrors, cell));
        if (targetCells.length < targetCount - 1) continue;
        const targets = shuffle([...targetCells]).slice(0, targetCount - 1)
            .sort((a, b) => route.indexOf(a) - route.indexOf(b));
        targets.push(route.at(-1));
        const spare = [];
        for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) if (!at(route, { x, y })) spare.push({ x, y });
        shuffle(spare);
        const rocks = spare.splice(0, Math.min(spare.length, obstacles));
        const count = Math.min(decoys, 12 - mirrors.length, spare.length);
        const indices = shuffle(mirrors.map((_, index) => index));
        const changes = randomInt(Math.max(minimumChanges, Math.ceil(mirrors.length * 0.7)), mirrors.length + 1);
        for (const index of indices.slice(0, changes)) mirrors[index].angle ^= 1;
        for (const cell of spare.slice(0, count)) mirrors.push({ ...cell, angle: randomInt(2) });
        // IDs and array order must not reveal which mirrors form the real path.
        shuffle(mirrors).forEach((mirror, id) => { mirror.id = id; });
        const board = { id: randomUUID(), entry, mirrors, targets, rocks, moves: changes + extraMoves };
        if (!easySolution(board, minimumChanges - 1)) return board;
        // Generation is bounded even if many candidates admit shortcuts. Keep a
        // playable unsolved random candidate, never a repeated template.
        if (!easySolution(board, 0)) fallback = board;
    }
    if (fallback) return fallback;
    throw new Error('לא ניתן ליצור חידה כרגע. נסו שוב.');
}

function puzzleDuration(stage = 1) {
    return Math.max(10000, 45000 - (stage - 1) * 2000);
}

function magicRewards(rewardUnits) {
    if (!Number.isSafeInteger(rewardUnits) || rewardUnits < 0) throw new Error('ניקוד פרסים לא תקין.');
    return { coins: Math.floor(rewardUnits / 5000), rankingPoints: Math.floor(rewardUnits / 7500) };
}

class MagicRound {
    constructor(owner, now = Date.now) {
        this.now = now; this.started = now(); this.puzzleStarted = this.started;
        this.id = randomUUID(); this.owner = owner; this.stage = 1; this.score = 0;
        this.rewardUnits = 0; this.solved = 0;
        this.lives = 3; this.revision = 0; this.phase = 'playing'; this.used = 0;
        this.board = generate(this.stage); this.initial = structuredClone(this.board);
        this.duration = puzzleDuration(this.stage); this.deadline = this.now() + this.duration;
    }
    advance() {
        if (this.finished) return;
        const expired = !(this.phase === 'feedback' && this.shot?.success) && this.now() >= this.deadline;
        if (expired || this.now() - this.started >= 2 * 60 * 60 * 1000) {
            this.phase = 'finished'; this.reason = expired ? 'timeout' : 'session'; this.revision++;
        }
    }
    act(action, request) {
        if (request.id !== this.id) throw new Error('המשחק אינו פעיל.');
        this.advance();
        if (this.finished && this.reason === 'timeout') return;
        if (request.revision !== this.revision) throw new Error('המסך השתנה. נסו שוב.');
        if (this.finished) throw new Error('המשחק הסתיים.');
        if (action === 'finish') { this.phase = 'finished'; this.reason = 'exit'; }
        else if (action === 'next' && this.phase === 'feedback') {
            if (this.now() - this.puzzleStarted < 1500) throw new Error('המתינו רגע עד שהקסם יסתיים.');
            if (this.shot.success) {
                this.board = generate(++this.stage);
                this.duration = puzzleDuration(this.stage); this.deadline = this.now() + this.duration;
            }
            else this.board = structuredClone(this.initial);
            this.initial = structuredClone(this.board); this.used = 0; this.shot = null; this.phase = 'playing'; this.puzzleStarted = this.now();
        } else if (this.phase === 'playing' && action === 'rotate') {
            const mirror = this.board.mirrors.find(item => item.id === request.mirror);
            if (!mirror || this.used >= this.board.moves) throw new Error('לא נשארו סיבובים. שגרו את הקסם כדי לבדוק את המסלול.');
            mirror.angle ^= 1; this.used++;
        } else if (this.phase === 'playing' && action === 'fire') {
            this.shotTimeLeft = Math.max(0, this.deadline - this.now());
            this.shot = trace(this.board);
            if (this.shot.success) {
                this.solved++;
                const earned = 100 + this.stage * 20 + (this.board.moves - this.used) * 15;
                this.score += earned;
                // Bank each solved puzzle at its own difficulty. Reaching a
                // later stage never retroactively multiplies introductory wins.
                const weight = this.stage <= 3 ? 15 : this.stage <= 5 ? 35 : this.stage <= 8 ? 60 : 100;
                this.rewardUnits += earned * weight;
            }
            else this.lives--;
            this.phase = this.lives ? 'feedback' : 'finished';
            if (!this.lives) this.reason = 'lives';
        } else throw new Error('הפעולה אינה זמינה כרגע.');
        this.revision++;
    }
    get finished() { return this.phase === 'finished'; }
    snapshot() {
        this.advance();
        return { id: this.id, stage: this.stage, score: this.score, lives: this.lives,
            revision: this.revision, phase: this.phase, board: this.board,
            remaining: this.board.moves - this.used, shot: this.shot, result: this.result,
            reason: this.reason, duration: this.duration,
            nextReadyIn: this.phase === 'feedback' ? Math.max(0, 1500 - (this.now() - this.puzzleStarted)) : 0,
            timeLeft: this.reason === 'timeout' ? 0 : this.phase === 'feedback' && this.shot?.success
                ? this.shotTimeLeft : Math.max(0, this.deadline - this.now()) };
    }
}
class MagicGames {
    constructor() { this.rounds = new Map(); }
    start(user, owner) {
        const existing = this.rounds.get(user);
        if (existing && existing.owner === owner && !existing.finished) return existing;
        const round = new MagicRound(owner); this.rounds.set(user, round); return round;
    }
    get(user, owner) {
        const round = this.rounds.get(user);
        if (!round || round.owner !== owner) throw new Error('המשחק אינו פעיל.');
        return round;
    }
    cancel(user, owner) { if (this.rounds.get(user)?.owner === owner) this.rounds.delete(user); }
}
module.exports = { MagicGames, MagicRound, trace, generate, puzzleDuration, magicRewards };
