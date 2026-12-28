const updates = require('../shared/quest-content-updates.json');

module.exports = function updateContent(chains) {
    return chains.map(chain => ({ ...chain, steps: chain.steps.map(step => ({ ...step,
        ...(updates[chain.id]?.[step.id] || {}) })) }));
};
