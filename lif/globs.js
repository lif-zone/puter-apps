// Vite expands these imports by scanning the source tree. Over HTTP the
// caller supplies the known files, with the same keys and lazy loaders.
async function loadMessages(root, language) {
    const { default: names } = await import('./sheet-locales.js');
    const entries = {};
    const queue = names.slice();
    async function load() {
        while (queue.length) {
            const file = queue.pop() + '.json';
            const response = await fetch(root + 'src/locales/' + language + '/' + file);
            if (!response.ok) throw new Error('Cannot read ' + language + '/' + file);
            entries[file] = await response.json();
        }
    }
    await Promise.all(Array.from({ length: 12 }, load));
    return entries;
}

export async function appGlob(id, root) {
    const messages = {};
    if (id === 'spreadsheet') {
        const { browserLanguages, negotiateLanguage } = await import(root + 'src/i18n/languages.js');
        const preference = new URLSearchParams(location.search).get('lang')
            || localStorage.getItem('spreadsheet:language');
        messages.en = await loadMessages(root, 'en');
        if (preference === 'zh-Hans' || ((!preference || preference === 'auto')
            && negotiateLanguage(browserLanguages()) === 'zh-Hans')) {
            messages['zh-Hans'] = await loadMessages(root, 'zh-Hans');
        }
    }
    return function glob(pattern) {
        const url = path => new URL(path, this.url).href;
        if (pattern === './admin-rules.js' || pattern === '../compose.js') {
            return { [pattern]: () => import(url(pattern)) };
        }
        if (pattern === './samples/*.js') {
            const scripts = ['watermark', 'border', 'rename-layers', 'color-swatches', 'export-layer-sizes', 'documents-grid'];
            return Object.fromEntries(scripts.map(name => {
                const path = './samples/' + name + '.js';
                return [path, async () => (await import(url(path) + '?raw')).default];
            }));
        }
        if (pattern === '../assets/template-thumbnails/*.svg') {
            const images = ['budget', 'calendar', 'expenses', 'gradebook', 'habits', 'invoice', 'loan', 'schedule', 'timeline', 'todo'];
            return Object.fromEntries(images.map(name => {
                const path = pattern.replace('*', name);
                return [path, url(path)];
            }));
        }
        const language = pattern.split('/').at(-2);
        if (pattern.endsWith('/*.json') && Object.hasOwn(messages, language)) {
            return Object.fromEntries(Object.entries(messages[language]).map(([file, value]) =>
                [pattern.replace('*.json', file), value]));
        }
        throw new Error('Unknown Vite glob ' + pattern);
    };
}
