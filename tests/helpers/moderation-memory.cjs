module.exports = {
    Moderation: class {
        constructor() { this.data = { reports: [] }; }
        banMessage() { return null; }
        networkBanMessage() { return null; }
        rememberNetwork() {}
        chat(user, room, message) {
            if (typeof message !== 'string' || !message.trim()) throw Error('Empty chat');
            return message.trim().slice(0, 70);
        }
    },
    staff: user => user?.isAdmin === true || user?.isModerator === true
};
