import { appFiles, preloadSheetLocales } from './globs.js';
import { apps, appRoot, catalogUrl } from './catalog.js';
import { localSDK } from './sdk.js';

// Vite serves each app's public icons at the origin root. The app also
// creates images after installPage(), including in notifications.
export function iconExports(root) {
    const dir = new URL(root).pathname.slice(1); // .lif/.../src/APP//
    const exports = { './icon.png': dir + 'icon.png' };
    for (const path of ['app-icon.png', 'icon-*.png', 'icon.svg', 'icons/*', 'app-icons/*', 'favicon*', 'apple-touch-icon.png']) {
        exports['./' + path] = dir + 'public/' + path;
    }
    return exports;
}

// Read the upstream HTML for each app. Keep its actual UI, but omit analytics,
// the cloud SDK, service-worker manifests and Vite's development scripts.
export function installPage(html, root) {
    const page = new DOMParser().parseFromString(html, 'text/html');
    const entry = page.querySelector('script[type="module"][src]')?.getAttribute('src');
    if (!/^\.?\/src\/main\.(js|ts)$/.test(entry)) throw new Error('Unexpected application entry');
    page.querySelectorAll('script, noscript, base, link[rel="manifest"]').forEach(el => el.remove());
    document.documentElement.lang = page.documentElement.lang || 'en';
    document.head.querySelector('meta[name="viewport"]')?.remove();
    for (const el of page.querySelectorAll('head style, head meta[name="viewport"], head link[rel="stylesheet"]')) {
        if (el.hasAttribute('href')) {
            const href = el.getAttribute('href').replace(/^\.?\//, '');
            if (href.includes(':')) continue;
            el.href = root + href;
        }
        document.head.append(el);
    }
    for (const el of page.body.querySelectorAll('img[src], source[src]')) {
        const src = el.getAttribute('src');
        if (!src.includes(':')) {
            const file = src.replace(/^\.?\//, '');
            el.src = root + (file === 'icon.png' ? file : 'public/' + file);
        }
    }
    for (const attr of page.body.attributes) document.body.setAttribute(attr.name, attr.value);
    document.body.replaceChildren(...page.body.childNodes);
    return root + entry.replace(/^\.?\//, '');
}

export async function launch(id, storage) {
    let progress;
    try {
        const root = appRoot(id);
        document.title = apps.get(id) + ' · LIF';
        const loader = globalThis.$lif && await import('lif-kernel/load_progress');
        progress = loader?.load_progress_get?.();
        const icon = document.createElement('link');
        icon.rel = 'icon';
        icon.href = root + 'icon-128.png';
        document.head.append(icon);
        const [response, backend] = await Promise.all([
            fetch(root + 'index.html'),
            storage ?? import('/.lif/git/github.com/lif-zone/puter/lif/storage.js'),
        ]);
        if (!response.ok) throw new Error('Cannot load app HTML (' + response.status + ')');
        const services = backend.localServices(await backend.openStorage());
        const dir = '/local/AppData/' + id + (id === 'email' ? '/local/.mail/objects' : '');
        await services.fs.mkdir(dir, { createMissingParents: true }).catch(error => {
            if (error.code !== 'item_with_same_name_exists') throw error;
        });
        window.puter = localSDK(id, services);
        if (globalThis.$lif) {
            globalThis.$lif.env = { BASE_URL: root + 'public/', MODE: 'lif', DEV: false, PROD: false, SSR: false };
            await globalThis.$lif.boot.web_exports_set?.(iconExports(root));
            const files = appFiles(id);
            if (files.length) globalThis.$lif.boot.filelist_set(root, files);
        }
        const html = await response.text();
        progress?.remove();
        const entry = installPage(html, root);
        progress = loader?.load_progress();
        if (progress) progress.elm.style.top = '64px'; // Below the splash icon.
        if (globalThis.$lif && id === 'spreadsheet') {
            await preloadSheetLocales(root, 'en');
            const { resolveLanguage } = await import(root + 'src/i18n/index.js');
            if (resolveLanguage() === 'zh-Hans') await preloadSheetLocales(root, 'zh-Hans');
        }
        await import(entry);
    } catch (error) {
        progress?.remove();
        console.error(error);
        const message = document.createElement('pre');
        message.style.cssText = 'padding:24px;white-space:pre-wrap;overflow-wrap:anywhere';
        message.textContent = (apps.get(id) || 'Puter Apps') + ' · LIF\n' + error.message;
        const back = document.createElement('a');
        back.href = catalogUrl().href;
        back.textContent = 'Back to Apps';
        message.append('\n\n', back);
        document.body.replaceChildren(message);
    } finally {
        progress?.remove();
    }
}
