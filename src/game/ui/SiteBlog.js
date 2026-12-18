import content from '../../../shared/blog-posts.json';
import { createBlogAuthorPortrait } from './BlogAuthorPortrait';

function postImage(post) {
    const image = document.createElement('img');
    image.className = 'site-blog-image'; image.src = post.image;
    image.alt = post.imageAlt || post.title; image.decoding = 'async';
    return image;
}

function openBlogPost(scene, post, trigger) {
    if (scene.blogPostDialog) return;
    const dialog = document.createElement('dialog');
    const controller = new AbortController();
    dialog.className = 'blog-post-dialog game-window'; dialog.dir = 'rtl';
    dialog.setAttribute('aria-labelledby', 'blog-post-title');
    const header = document.createElement('header');
    const heading = document.createElement('h2'); heading.id = 'blog-post-title'; heading.textContent = post.title;
    const close = document.createElement('button');
    close.className = 'legal-document-close'; close.type = 'button'; close.setAttribute('aria-label', 'סגירה');
    close.innerHTML = '<img src="assets/ui/x-button.png" alt="" />';
    header.append(heading, close);
    const article = document.createElement('article'); article.tabIndex = 0;
    const author = document.createElement('p'); author.className = 'blog-post-author';
    const authorName = document.createElement('span');
    authorName.textContent = `מאת ${post.authorRole ? `ה${post.authorRole} ` : ''}${post.author || 'צוות איגלו'}`;
    author.append(createBlogAuthorPortrait(post, controller.signal), authorName);
    article.append(author);
    if (post.image) article.append(postImage(post));
    for (const paragraph of (post.body || '').split(/\n\s*\n/).filter(text => text.trim())) {
        const text = document.createElement('p');
        const link = '[הירשמו](register)';
        const parts = paragraph.split(link);
        parts.forEach((part, index) => {
            if (index) {
                const register = document.createElement('a');
                register.className = 'blog-register-link'; register.href = '#register'; register.textContent = 'הירשמו';
                register.addEventListener('click', event => {
                    event.preventDefault(); dialog.close();
                    if (scene.registry.get('auth')?.user) scene.showItemNotice?.('אתם כבר מחוברים לאיגלו. נתראה בעולם!');
                    else scene.events.emit('site:register');
                });
                text.append(register);
            }
            text.append(document.createTextNode(part));
        });
        article.append(text);
    }
    dialog.append(header, article);
    document.getElementById('game-container').append(dialog);
    scene.blogPostDialog = dialog;
    const shutdown = () => { dialog.close(); dialog.remove(); scene.blogPostDialog = null; };
    dialog.addEventListener('close', () => {
        controller.abort();
        scene.events.off('shutdown', shutdown);
        dialog.remove(); scene.blogPostDialog = null;
        if (trigger.isConnected && trigger.getClientRects().length) trigger.focus();
    }, { once: true });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    scene.events.once('shutdown', shutdown);
    dialog.showModal(); close.focus();
}

export function createSiteBlog(scene) {
    const section = document.createElement('section');
    section.className = 'site-blog'; section.hidden = true;
    section.setAttribute('aria-labelledby', 'site-blog-title');
    const title = document.createElement('h2'); title.id = 'site-blog-title'; title.textContent = 'הבלוג של איגלו';
    const intro = document.createElement('p'); intro.className = 'site-blog-intro';
    intro.textContent = 'חדשות, עדכונים וכל מה שקורה בעולם שלנו';
    section.append(title, intro);
    const posts = content.posts.filter(post => post.published === true)
        .sort((a, b) => b.date.localeCompare(a.date));
    if (!posts.length) {
        const empty = document.createElement('div'); empty.className = 'site-blog-empty';
        empty.innerHTML = '<span aria-hidden="true">✦</span><h3>החדשות שלנו בדרך</h3><p>כאן נפרסם עדכונים, הצצות ודברים חדשים שמגיעים לאיגלו.</p>';
        section.append(empty);
    }
    const grid = document.createElement('div'); grid.className = 'site-blog-grid';
    section.append(grid);
    for (const post of posts) {
        const article = document.createElement('button'); article.type = 'button';
        article.className = 'site-blog-post site-blog-card';
        article.setAttribute('aria-haspopup', 'dialog');
        const date = document.createElement('time'); date.dateTime = post.date;
        date.textContent = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long', timeZone: 'Asia/Jerusalem' })
            .format(new Date(`${post.date}T12:00:00Z`));
        const heading = document.createElement('h3'); heading.textContent = post.title;
        if (post.image) article.append(postImage(post));
        const caption = document.createElement('div'); caption.className = 'site-blog-caption';
        const excerpt = document.createElement('p');
        excerpt.textContent = post.excerpt || (post.body || '').split(/\n\s*\n/)[0];
        caption.append(date, heading, excerpt);
        article.append(caption);
        article.setAttribute('aria-label', `${post.title} - ${date.textContent}`);
        article.addEventListener('click', event => {
            event.stopPropagation();
            scene.sound.play('wood-tap-ui'); openBlogPost(scene, post, article);
        });
        grid.append(article);
    }
    return section;
}
