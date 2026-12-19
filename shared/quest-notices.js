export function hasResidentQuestNotice(quests, residentId, pendingReads) {
    return Object.values(quests || {}).some(chain => chain.residentId === residentId
        && (chain.steps.some(step => step.ready)
            || (!chain.started && !chain.completed && chain.unread === true && !pendingReads?.has(chain.id))));
}
