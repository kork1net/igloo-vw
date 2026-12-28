import rules from '../../../docs/game-rules.md?raw';
import privacy from '../../../docs/privacy-policy.md?raw';

const documents = {
    rules: { title: 'כללי המשחק', content: rules },
    privacy: { title: 'מדיניות פרטיות', content: privacy }
};

// These are local, trusted documents. Build text and links as DOM nodes rather
// than interpreting document content as HTML.
function appendText(element, value) {
    const links = /\[([^\]]+)\]\(((?:https:\/\/|mailto:)[^\s)]+)\)/g;
    let position = 0;
    for (const match of value.matchAll(links)) {
        element.append(document.createTextNode(value.slice(position, match.index).replace(/`/g, '')));
        const link = document.createElement('a');
        link.textContent = match[1]; link.href = match[2];
        if (match[2].startsWith('mailto:')) {
            link.dir = 'ltr'; link.style.unicodeBidi = 'isolate';
        } else {
            link.target = '_blank'; link.rel = 'noopener noreferrer';
        }
        element.append(link); position = match.index + match[0].length;
    }
    element.append(document.createTextNode(value.slice(position).replace(/`/g, '')));
}

export function openLegalDocument(scene, kind, trigger) {
    if (scene.legalDocument || !documents[kind]) return;
    const entry = documents[kind];
    const dialog = document.createElement('dialog');
    dialog.className = 'legal-document game-window'; dialog.dir = 'rtl';
    dialog.setAttribute('aria-labelledby', 'legal-document-title');
    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.id = 'legal-document-title'; title.textContent = entry.title;
    const closeButton = document.createElement('button');
    closeButton.type = 'button'; closeButton.className = 'legal-document-close';
    closeButton.setAttribute('aria-label', 'סגירה');
    const icon = document.createElement('img');
    icon.src = 'assets/ui/x-button.png'; icon.alt = '';
    closeButton.append(icon); header.append(title, closeButton);
    const notice = document.createElement('p');
    notice.className = 'legal-document-notice';
    notice.textContent = 'טיוטה - פרטי המפעיל והמדיניות עדיין בהשלמה.';
    const article = document.createElement('article');
    article.tabIndex = 0; article.setAttribute('aria-label', entry.title);
    let list = null;
    for (const block of entry.content.trim().split(/\r?\n\s*\r?\n/)) {
        if (block.startsWith('# ')) continue;
        if (block.startsWith('## ')) {
            list = null;
            const heading = document.createElement('h3');
            heading.textContent = block.slice(3); article.append(heading);
        } else {
            for (const line of block.split(/\r?\n/)) {
                const bullet = line.startsWith('- ');
                if (bullet && !list) { list = document.createElement('ul'); article.append(list); }
                if (!bullet) list = null;
                const paragraph = document.createElement(bullet ? 'li' : 'p');
                appendText(paragraph, bullet ? line.slice(2) : line);
                (bullet ? list : article).append(paragraph);
            }
            list = null;
        }
    }
    dialog.append(header, notice, article);
    document.getElementById('game-container').append(dialog);
    scene.legalDocument = dialog;
    const shutdown = () => { dialog.close(); dialog.remove(); scene.legalDocument = null; };
    dialog.addEventListener('close', () => {
        scene.events.off('shutdown', shutdown);
        dialog.remove(); scene.legalDocument = null;
        if (trigger?.isConnected) trigger.focus();
    }, { once: true });
    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        const rect = dialog.getBoundingClientRect();
        if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right
            || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
    });
    scene.events.once('shutdown', shutdown);
    dialog.showModal();
    closeButton.focus();
}
