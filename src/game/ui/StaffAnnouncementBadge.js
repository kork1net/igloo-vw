import { getClothingTexture } from '../items/Clothing';

// Canvas counterpart of the map badges, for HTML announcement windows.
export function createStaffAnnouncementBadge(scene, role) {
    const admin = role === 'admin';
    const source = scene.textures.get('admin-symbol').getSourceImage();
    const texture = admin ? 'admin-symbol' : getClothingTexture(scene, {
        texture: 'admin-symbol', frameWidth: source.width, frameHeight: source.height,
        palette: { '#8ebfff': '#ffe878', '#5791de': '#f2c52e', '#004cb0': '#a87508' },
    });
    const frame = scene.textures.getFrame(texture, 0);
    const canvas = document.createElement('canvas');
    canvas.width = 120; canvas.height = 90;
    canvas.className = 'staff-announcement-badge';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', admin ? 'מנהל' : 'מפקח');
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const silhouette = document.createElement('canvas');
    silhouette.width = frame.cutWidth; silhouette.height = frame.cutHeight;
    const mask = silhouette.getContext('2d');
    mask.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
        0, 0, frame.cutWidth, frame.cutHeight);
    mask.globalCompositeOperation = 'source-in';
    mask.fillStyle = admin ? '#428dff' : '#ffdd58';
    mask.fillRect(0, 0, silhouette.width, silhouette.height);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let animation;
    const draw = time => {
        ctx.clearRect(0, 0, 120, 90);
        const pulse = reducedMotion ? 1 : 1 + (admin ? 0.12 : 0.08)
            * (1 - Math.cos(time / (admin ? 1100 : 1400) * Math.PI)) / 2;
        const height = 44 * pulse, width = height * frame.cutWidth / frame.cutHeight;
        const x = (120 - width) / 2, y = (90 - height) / 2;
        const cycle = time % (admin ? 3500 : 4600) / (admin ? 3500 : 4600);
        const glow = reducedMotion ? 0 : admin
            ? (cycle >= 0.64 && cycle <= 0.94 ? Math.sin((cycle - 0.64) / 0.3 * Math.PI) : 0)
            : (cycle > 0.6 ? Math.sin((cycle - 0.6) / 0.4 * Math.PI) * 0.8 : 0);
        const offsets = admin ? [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]
            : [[-2, 0], [2, 0], [0, -2], [0, 2]];
        ctx.globalAlpha = glow * (admin ? 0.22 : 0.2);
        for (const [dx, dy] of offsets) ctx.drawImage(silhouette, x + dx * 2, y + dy * 2, width, height);
        ctx.globalAlpha = 1;
        ctx.drawImage(frame.source.image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, width, height);
        if (admin) {
            ctx.globalAlpha = glow * 0.3;
            ctx.drawImage(silhouette, x, y, width, height);
        }
        if (!reducedMotion) for (let i = 0; i < (admin ? 4 : 2); i++) {
            const phase = time / (admin ? 2300 : 2900) + i * Math.PI / (admin ? 2 : 1);
            const alpha = Math.max(0, Math.sin(time / (admin ? 480 : 650) + i * (admin ? 1.8 : 2.1)));
            if (alpha < (admin ? 0.18 : 0.3)) continue;
            const sx = Math.round(60 + Math.cos(phase) * (admin ? 34 : 30));
            const sy = Math.round(45 + Math.sin(phase) * (admin ? 24 : 20));
            const size = admin && alpha > 0.75 ? 6 : 4;
            ctx.globalAlpha = alpha * (admin ? 0.9 : 0.8);
            ctx.fillStyle = admin ? '#ffffff' : '#fff3b5';
            ctx.fillRect(sx - size, sy, size * 2 + 2, 2);
            ctx.fillRect(sx, sy - size, 2, size * 2 + 2);
        }
        ctx.globalAlpha = 1;
        if (!reducedMotion) animation = requestAnimationFrame(draw);
    };
    draw(0);
    const stop = () => { cancelAnimationFrame(animation); scene.events.off('shutdown', stop); };
    scene.events.once('shutdown', stop);
    return { canvas, stop };
}
