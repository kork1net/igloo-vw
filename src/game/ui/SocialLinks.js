const channels = [
    { id: 'youtube', label: 'היוטיוב של איגלו', href: 'https://www.youtube.com/channel/UCWXEeBFxbbOQM-_Rw0gKgfg', image: 'youtube-button.png' },
    { id: 'tiktok', label: 'הטיקטוק של איגלו', href: 'https://www.tiktok.com/@.iglooworld', image: 'tiktok-button.png' }
];

export function createSocialLinks(scene) {
    const navigation = document.createElement('nav');
    navigation.className = 'site-social-links'; navigation.dir = 'rtl';
    navigation.setAttribute('aria-label', 'איגלו ברשתות החברתיות');
    for (const channel of channels) {
        const link = document.createElement('a');
        link.href = channel.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.dataset.social = channel.id; link.setAttribute('aria-label', channel.label);
        const image = document.createElement('img'); image.src = `assets/ui/${channel.image}`;
        image.width = image.height = 52; image.alt = ''; image.draggable = false;
        link.append(image);
        link.addEventListener('click', () => {
            if (scene.sound.locked) scene.sound.unlock();
            scene.sound.play('wood-tap-ui');
        });
        navigation.append(link);
    }
    return navigation;
}
