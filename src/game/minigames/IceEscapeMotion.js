// Predict only the displayed movement. Tiles, pickups, falls and rewards remain
// authoritative on the server. Acknowledged input timing allows pending local
// direction changes to be replayed without waiting for another network update.
export class IceEscapeMotion {
    constructor() { this.inputs = []; this.state = null; this.receivedAt = 0; }
    record(sequence, dx, dy, at) {
        this.inputs.push({ sequence, dx, dy, at });
        if (this.inputs.length > 160) this.inputs.shift();
    }
    sync(state, at) {
        this.state = state; this.receivedAt = at;
        this.inputs = this.inputs.filter(input => input.sequence >= state.sequence);
    }
    position(now) {
        const state = this.state;
        if (!state) return { x: 380, y: 284 };
        let { x, y } = state.player;
        if (state.phase !== 'playing') return { x, y };
        const acknowledged = this.inputs.find(input => input.sequence === state.sequence);
        let at = acknowledged ? acknowledged.at + state.inputAge : this.receivedAt;
        const end = Math.min(now, at + 600);
        let dx = acknowledged?.dx || 0, dy = acknowledged?.dy || 0;
        let activeUntil = acknowledged ? acknowledged.at + 400 : at;
        const move = until => {
            const dt = Math.max(0, Math.min(until, activeUntil) - at) / 1000;
            const speed = state.player.speed * (dx && dy ? Math.SQRT1_2 : 1);
            x += dx * speed * dt; y += dy * speed * dt; at = until;
        };
        for (const input of this.inputs) {
            if (input.sequence <= state.sequence || input.at > end) continue;
            if (input.at > at) move(input.at);
            dx = input.dx; dy = input.dy; activeUntil = input.at + 400;
        }
        if (end > at) move(end);
        return { x, y };
    }
}
