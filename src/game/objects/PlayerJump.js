import motions from '../../../shared/player-motions.json';

export function jumpPose(startedAt, now = Date.now()) {
    const pose = { height: 0, crouch: 0, reach: 0, tuck: 0 };
    if (!Number.isFinite(startedAt)) return pose;
    const progress = (Math.max(0, now - startedAt) % motions.jumpDuration) / motions.jumpDuration;
    if (progress < 0.14) {
        pose.crouch = Math.round(3 * Math.sin(progress / 0.14 * Math.PI / 2));
    } else if (progress < 0.70) {
        const air = (progress - 0.14) / 0.56;
        pose.height = Math.round(4 * motions.jumpHeight * air * (1 - air));
        pose.reach = Math.sin(Math.PI * air);
        pose.tuck = pose.reach;
    } else if (progress < 0.84) {
        pose.crouch = Math.round(3 * Math.sin((progress - 0.70) / 0.14 * Math.PI));
    }
    return pose;
}

export function updateJumpShadow(shadow, height) {
    const fraction = height / motions.jumpHeight;
    shadow.setScale(1 - fraction * 0.3).setAlpha(1 - fraction * 0.4);
}
