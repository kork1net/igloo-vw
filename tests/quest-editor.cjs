const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { QuestEditor } = require('../server/quest-editor.cjs');
const { chains } = require('../server/resident-quests.cjs');
const { chain } = require('../server/quests.cjs');
const { views } = require('../server/resident-quests.cjs');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vw-quest-editor-'));
const originals = {};
try {
    for (const file of ['leo-quests.json', 'resident-quests.json']) {
        originals[file] = fs.readFileSync(path.join(__dirname, '../shared', file), 'utf8');
        fs.writeFileSync(path.join(directory, file), originals[file]);
    }
    const stale = JSON.parse(originals['resident-quests.json']).filter(value=>value.release!=='high-rank-quests');
    const display = stale.find(value => value.id === 'rani-display');
    display.level = 4;
    display.introduction = 'Preserved resident dialogue';
    display.steps[0].target = 999;
    display.steps[0].story = 'Preserved stage dialogue';
    const oldCocoa = stale.find(value => value.id === 'mia-cocoa-reserve').steps[0];
    delete oldCocoa.progressVersion;
    oldCocoa.story = 'Outdated cumulative objective';
    const oldSpool=stale.find(value=>value.id==='rani-runaway-spool').steps[0];
    delete oldSpool.textVersion;
    oldSpool.story='Outdated explicit location hint';
    const oldStar=stale.find(value=>value.id==='limit-star-pages');
    oldStar.steps=[...oldStar.steps.slice(0,3),{...oldStar.steps.at(-1),rule:'magicScore',target:4100,textVersion:2,story:'Old 4100 score requirement'}];
    stale.splice(stale.findIndex(value => value.id === 'square-winter'), 1);
    fs.writeFileSync(path.join(directory, 'resident-quests.json'), JSON.stringify(stale));
    const editor = new QuestEditor(directory);
    const restoredDisplay = editor.list('rani').find(value => value.id === 'rani-display');
    assert.equal(restoredDisplay.level, 3, 'Persistent text must not restore an outdated unlock rank');
    assert.equal(restoredDisplay.introduction, 'Preserved resident dialogue');
    assert.equal(restoredDisplay.steps[0].story, 'Preserved stage dialogue');
    assert.equal(restoredDisplay.steps[0].target, 24);
    const currentCocoa = editor.list('mia').find(value => value.id === 'mia-cocoa-reserve').steps[0];
    assert.equal(currentCocoa.rule, 'coffeeOrdersRun');
    assert.notEqual(currentCocoa.story, 'Outdated cumulative objective');
    const currentSpool=editor.list('rani').find(value=>value.id==='rani-runaway-spool').steps[0];
    assert.equal(currentSpool.textVersion,3);
    assert.notEqual(currentSpool.story,'Outdated explicit location hint');
    const currentStar=editor.list('limit').find(value=>value.id==='limit-star-pages');
    assert.equal(currentStar.steps.length,7);
    assert.ok(currentStar.steps.every(step=>step.rule==='find'));
    assert.notEqual(currentStar.steps.at(-1).story,'Old 4100 score requirement');
    assert.ok(chains.some(value => value.id === 'square-winter'), 'New shipped quests survive an older persistent copy');
    assert.equal(chains.filter(value=>value.release==='high-rank-quests').length,5,'High-rank chains ship through an old persistent quest file');
    assert.equal(views({ rankingPoints: 259 }, {})['rani-display'], undefined);
    assert.equal(views({ rankingPoints: 260 }, {})['rani-display'].residentId, 'rani');
    assert.equal(views({ rankingPoints: 260 }, {})['rani-display'].completed, false);
    assert.throws(() => editor.list('__proto__'));
    const quests = editor.list('leo');
    const delivery = quests.find(chain => chain.id === 'lost-delivery');
    assert.equal(delivery.steps.length, 3);
    assert.ok(editor.list('rani').some(chain => chain.id === 'lost-delivery'), 'Cross-resident chains included');
    const request = { chainId: delivery.id, stepId: 'parcels', revision: delivery.revision,
        changes: { title: 'Edited title', story: '<b>Plain text</b> {username}' } };
    assert.throws(() => editor.save('mia', request));
    assert.throws(() => editor.save('leo', { ...request, changes: { target: 1 } }));
    assert.throws(() => editor.save('leo', { ...request, changes: { id: 'changed' } }));
    assert.throws(() => editor.save('leo', { ...request, changes: { title: '' } }));
    assert.throws(() => editor.save('leo', { ...request, changes: { story: 'x'.repeat(6001) } }));
    const updated = editor.save('leo', request).find(chain => chain.id === delivery.id);
    assert.equal(updated.steps[0].title, 'Edited title');
    assert.equal(chains.find(chain => chain.id === delivery.id).steps[0].title, 'Edited title');
    assert.equal(updated.steps[0].target, delivery.steps[0].target);
    assert.notEqual(updated.revision, delivery.revision);
    assert.throws(() => editor.save('leo', request), /עודכנו/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'resident-quests.json')))[0].steps[0].title, 'Edited title');
    const tutorial = editor.list('leo').find(value => value.id === 'leo-welcome');
    editor.save('leo', { chainId: tutorial.id, revision: tutorial.revision, changes: { introduction: 'New introduction' } });
    assert.equal(chain.introduction, 'New introduction');
    // A failed disk replacement must not publish uncommitted edits.
    const current = editor.list('leo').find(value => value.id === delivery.id);
    const rename = fs.renameSync;
    try {
        fs.renameSync = () => { throw Error('disk failure'); };
        assert.throws(() => editor.save('leo', { ...request, revision: current.revision, changes: { title: 'Must not publish' } }), /disk failure/);
    } finally { fs.renameSync = rename; }
    assert.equal(chains.find(chain => chain.id === delivery.id).steps[0].title, 'Edited title');
    assert.equal(fs.readdirSync(directory).filter(file => file.endsWith('.tmp')).length, 0);
    for (const [file, original] of Object.entries(originals)) {
        assert.equal(fs.readFileSync(path.join(__dirname, '../shared', file), 'utf8'), original);
    }
    console.log('PASS quest editor: full chains, text validation, live updates, atomic persistence, stale edits, no progression changes');
} finally {
    assert.equal(path.dirname(fs.realpathSync(directory)), fs.realpathSync(os.tmpdir()));
    fs.rmSync(directory, { recursive: true });
}
