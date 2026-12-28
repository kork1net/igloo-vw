export function hasOpenMinigame(scene) {
    // Keep notifications deferred through instructions, results and the closing
    // animation, not just while the server considers a round active.
    return Boolean(scene.minigameWindow || scene.snowGame || scene.coffeeGame || scene.coffeeModal || scene.magicGame || scene.magicModal || scene.escapeGame || scene.escapeModal);
}
