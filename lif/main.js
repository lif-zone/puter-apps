import { apps, appRoot, appLink } from './catalog.js';

function showApps() {
    document.title = 'Puter Apps · LIF';
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./catalog.css', import.meta.url).href;
    document.head.append(viewport, css);
    const heading = document.createElement('h1');
    heading.textContent = 'Puter Apps';
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Search apps';
    search.setAttribute('aria-label', search.placeholder);
    const grid = document.createElement('main');
    for (const [id, title] of apps) {
        const link = document.createElement('a');
        link.href = appLink(id);
        const icon = document.createElement('img');
        icon.alt = '';
        icon.loading = 'lazy';
        icon.src = appRoot(id) + 'icon-128.png';
        link.append(icon, title);
        grid.append(link);
    }
    search.oninput = () => {
        const query = search.value.trim().toLowerCase();
        for (const link of grid.children) link.hidden = !link.textContent.toLowerCase().includes(query);
    };
    document.body.append(heading, search, grid);
}

const id = globalThis.$lif?.boot?.pkg?.lif?.args?.app
    || location.hostname.split('.')[0].split('--')[1]
    || new URLSearchParams(location.search).get('app');
if (!id) showApps();
else {
    const { launch } = await import('./launch.js');
    await launch(id);
}
