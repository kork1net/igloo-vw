const fs = require('node:fs');
const path = require('node:path');
const { questChainRewards } = require('../shared/quest-rewards.js');
const filename = path.join(__dirname, '../shared/resident-quests.json');
const chains = require('./quest-content-updates.cjs')(JSON.parse(fs.readFileSync(filename, 'utf8')));
for (const chain of chains) {
    const rewards = questChainRewards(chain);
    chain.steps = chain.steps.map((step,index) => ({ ...step,
        ...rewards[index] }));
}
fs.writeFileSync(filename, JSON.stringify(chains, null, 2) + '\n');
console.log('Balanced currency and ranking rewards for ' + chains.length + ' resident quest chains');
