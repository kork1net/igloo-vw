const locks = new WeakMap();

// Canvas dialogs and stacked HTML dialogs share the same underlying DOM input.
// Keep it blocked until the last window (including its closing animation) leaves.
export function suspendWorldChat(scene) {
    const input = scene?.chatInput?.node;
    if (!input) return () => {};
    let state = locks.get(input);
    if (!state) {
        state = { count: 0, disabled: input.disabled, visibility: input.style.visibility };
        locks.set(input, state);
    }
    state.count++;
    input.disabled = true;
    input.style.visibility = 'hidden';
    input.dispatchEvent(new Event('igloo:chatblocked'));
    if (document.activeElement === input) input.blur();
    let released = false;
    return () => {
        if (released) return;
        released = true;
        if (--state.count) return;
        input.disabled = state.disabled;
        input.style.visibility = state.visibility;
        locks.delete(input);
    };
}
