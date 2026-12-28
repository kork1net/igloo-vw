// Only rank-two introduction chains have a shared total. From rank three,
// every objective is priced independently by the work it requires.
export const questRewardTotals = { 2: 25 };

// Advanced tasks pay for the actual objective. Rank, step position and the
// number of other steps in a chain never multiply these rewards.
export function questObjectiveReward(step) {
    if (step.rewardOverride) {
        const { coins, rankingPoints } = step.rewardOverride;
        if (![coins, rankingPoints].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Invalid objective reward override');
        return { coins, rankingPoints };
    }
    const target = Number.isFinite(step.target) ? Math.max(0, step.target) : 0;
    let amount;
    switch (step.rule) {
        case 'talk': amount = 10; break;
        case 'find': case 'search': amount = 15; break;
        case 'collect': amount = Math.max(target * .8, 12 + Math.max(0, target - 30) * 3); break;
        case 'purchaseNew': amount = target * 10; break;
        case 'coffeeOrders': amount = 20 + target * .9; break;
        case 'coffeeOrdersRun': amount = 30 + target * 4; break;
        case 'coffeeScore': amount = 40 + Math.pow(target / 1000, 1.35) * 30; break;
        case 'magicSolved': amount = target * 4; break;
        case 'magicSolvedRun': amount = 30 + target * 15; break;
        case 'magicTotal': amount = target * .006; break;
        case 'magicScore': amount = 40 + Math.pow(target / 1000, 1.25) * 30; break;
        case 'snowTotal': amount = target * .008; break;
        case 'snowScore': amount = 40 + target * .1; break;
        case 'escapeGems': amount = target * 2.5; break;
        case 'escapeScore': amount = 40 + target * .45; break;
        case 'escapeSurvival': amount = 30 + Math.pow(target / 30, 1.5) * 35; break;
        default: amount = 40;
    }
    const reward = Math.max(5, Math.round(amount / 5) * 5);
    return { coins: reward, rankingPoints: reward };
}

export function questRewardBudget(chain) {
    if (chain.level >= 3) return chain.steps.reduce((sum, step) => sum + questObjectiveReward(step).coins, 0);
    const total = questRewardTotals[chain.level];
    if (!total || !chain.steps.length) throw new Error('Unsupported quest reward chain');
    return total;
}

export function questChainRewards(chain) {
    if (chain.level >= 3) return chain.steps.map(questObjectiveReward);
    const total = questRewardBudget(chain);
    const weights = chain.steps.map((step, index) =>
        (step.rule === 'talk' ? .4 : step.rule === 'find' ? .8 : 1) + (index === chain.steps.length - 1 ? .5 : 0));
    const weight = weights.reduce((sum, value) => sum + value, 0);
    const exact = weights.map(value => total * value / weight);
    const amounts = exact.map(Math.floor);
    const remainders = exact.map((value, index) => ({ index, value: value - amounts[index] }))
        .sort((a, b) => b.value - a.value || a.index - b.index);
    const remaining = total - amounts.reduce((sum, value) => sum + value, 0);
    for (let i = 0; i < remaining; i++) amounts[remainders[i].index]++;
    return amounts.map(value => ({ coins: value, rankingPoints: value }));
}
