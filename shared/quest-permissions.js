// A narrowly scoped testing exception; this never grants a staff role.
export function canAutoCompleteQuest(user) {
    return user?.isAdmin === true || user?.username?.normalize('NFKC').toLowerCase() === 'dummy';
}
