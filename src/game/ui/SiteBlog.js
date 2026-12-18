import content from '../../../shared/blog-posts.json';

export function createSiteBlog() {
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
    for (const post of posts) {
        const article = document.createElement('article'); article.className = 'site-blog-post';
        const date = document.createElement('time'); date.dateTime = post.date;
        date.textContent = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long', timeZone: 'Asia/Jerusalem' })
            .format(new Date(`${post.date}T12:00:00Z`));
        const heading = document.createElement('h3'); heading.textContent = post.title;
        article.append(date, heading);
        for (const paragraph of post.body.split(/\n\s*\n/)) {
            const text = document.createElement('p'); text.textContent = paragraph;
            article.append(text);
        }
        section.append(article);
    }
    return section;
}
