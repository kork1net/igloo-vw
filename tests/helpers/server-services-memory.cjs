// Rendering/movement fixtures use no disk; beta/log authorization has real network tests.
module.exports = {
    BetaWhitelist: class {
        constructor() { this.data = { enabled: false, users: [] }; }
        access() { return { allowed: true, enabled: false, message: '' }; }
    },
    StaffLog: class { record() {} close() {} },
    Coupons: class { syncDefinitions() {} }
};
