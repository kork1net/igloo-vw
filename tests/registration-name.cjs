const assert = require('node:assert/strict');
const { registrationNameError } = require('../shared/registration-name.js');
const { Accounts } = require('../server/accounts.cjs');

(async () => {
    const accounts = Object.create(Accounts.prototype);
    for (const username of ['Abc', 'Abcdefghijklm', '6666666666666', '1234', 'aaaa', 'aAaA', 'אאאא', 'bad-name', '用户名称', 'Fuck123', 'Fuuuck', 'Sh1t123', 'מניאק123', 'NiceBitch', 'חרא123']) {
        assert.ok(registrationNameError(username), username);
        await assert.rejects(accounts.register({ birthDate: '2000-01-01', username, password: 'test-password' }));
    }
    for (const username of ['Koko', 'אבגד', 'Abcdefghijkl', 'Player123', 'a111', 'Assaf', 'קוזין', 'Shira']) {
        assert.equal(registrationNameError(username), '', username);
    }
    assert.doesNotThrow(() => accounts.credentials({ username: '6666666666666', password: 'test-password' }),
        'Previously registered names remain valid for login');
    console.log('PASS: 4-12 registration characters, digits-only and repeated-letter rejection, shared validation and legacy login');
})().catch(error => { console.error(error); process.exitCode = 1; });
