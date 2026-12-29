const updates = require('../shared/quest-content-updates.json');
const starFindStages = require('../shared/limit-star-find-stages.json');

module.exports = function updateContent(chains) {
    return chains.map(chain => {
        const steps = chain.id === 'limit-star-pages'
            ? [...chain.steps.filter(step => ['stage-1','stage-2','stage-3'].includes(step.id)), ...starFindStages]
            : chain.steps;
        return ({ ...chain, steps: steps.map(step => ({ ...step,
        ...(updates[chain.id]?.[step.id] || {}) })) });
    });
};
