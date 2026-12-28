import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { apps, appLink, appRoot } from './catalog.js';
import { appFiles, preloadSheetLocales } from './globs.js';
import { localSDK } from './sdk.js';

const source = new URL('../src/', import.meta.url);

test('every launchable checkout has a tile, icon and module entry', () => {
    const ready = [];
    for (const id of readdirSync(source)) {
        const root = new URL(id + '/', source);
        const html = readFileSync(new URL('index.html', root), 'utf8');
        const entry = html.match(/<script type="module" src="\.?\/(src\/main\.(?:js|ts))"/)?.[1];
        assert.ok(entry, id);
        if (!existsSync(new URL(entry, root))) continue;
        assert.ok(existsSync(new URL('icon-128.png', root)), id);
        ready.push(id);
    }
    assert.deepEqual([...apps.keys()].sort(), ready.sort());
    assert.throws(() => appRoot('../unknown'));
    assert.ok(appRoot('contacts').endsWith('/src/contacts//'));
});

test('Puter dashboard links open each app on its own LIF origin', async t => {
    const util = new URL('../../lif-kernel/util.js', import.meta.url);
    if (!existsSync(util)) return t.skip('Requires a sibling lif-kernel checkout');
    const { registerHooks } = await import('node:module');
    const hooks = registerHooks({
        resolve(id, context, next) {
            if (id === 'lif-kernel/util') return { url: util.href, shortCircuit: true };
            return next(id, context);
        },
    });
    t.after(() => {
        hooks.deregister();
        delete globalThis.location;
        delete globalThis.$lif;
    });
    globalThis.$lif = {};
    const { appLink, catalogUrl } = await import('./catalog.js?lif');
    for (const [origin, prefix, suffix] of [
        ['https://office.pub.site', 'https://office', '.pub.site'],
        ['https://puter.pub.site', 'https://puter', '.pub.site'],
        ['https://my-office.lif.net', 'https://my-office', '.lif.net'],
        ['https://office.lif', 'https://office', '.lif'],
        ['http://desk.localhost:3000', 'http://desk', '.localhost:3000'],
    ]) {
        for (const id of apps.keys()) {
            globalThis.location = new URL(origin + '/#apps');
            const link = appLink(id);
            assert.equal(link, prefix + '--' + id + suffix + '/');
            globalThis.location = new URL(link + '?app=notes#files');
            assert.equal(catalogUrl().href, origin + '/');
        }
    }
    globalThis.location = new URL('http://my-app.localhost:3000/');
    const local = new URL('/.lif/local/my-app//lif/apps.js', location);
    assert.equal(appLink('calendar', local), location.origin + '/?app=calendar');
    assert.throws(() => appLink('not-an-app'), /Unknown Puter app/);
});

test('app links keep the local override and GitHub webapp and clear dashboard state', t => {
    t.after(() => { delete globalThis.location; });
    for (const href of [
        'http://localhost:3000/?apps=local#files', 'http://127.0.0.1:3000/', 'http://[::1]:3000/',
        'https://pub.site/', 'https://example.org/', 'https://office.pub.site/',
        'https://lif.net/?webapp=github:lif-zone/puter#apps',
    ]) {
        globalThis.location = new URL(href);
        const url = new URL(appLink('calendar'));
        assert.equal(url.origin, location.origin);
        assert.equal(url.hash, '');
        assert.equal(url.searchParams.get('app'), 'calendar');
        url.searchParams.delete('app');
        assert.deepEqual([...url.searchParams], [...location.searchParams]);
    }
});

test('registered glob paths exist in the corresponding app', () => {
    for (const id of apps.keys()) {
        for (const file of appFiles(id)) assert.ok(existsSync(new URL(id + '/' + file, source)), file);
    }
    assert.deepEqual(appFiles('help-desk'), ['src/views/admin-rules.js']);
    assert.deepEqual(appFiles('property-management'), ['src/views/compose.js']);
});

test('glob lists cover both locales, thumbnails and sample scripts', () => {
    for (const [id, directory] of [
        ['spreadsheet', 'src/locales/en/'],
        ['spreadsheet', 'src/locales/zh-Hans/'],
        ['spreadsheet', 'src/assets/template-thumbnails/'],
        ['photo-studio', 'src/features/scripting/samples/'],
    ]) {
        const files = appFiles(id).filter(file => file.startsWith(directory));
        const names = readdirSync(new URL(id + '/' + directory, source));
        assert.deepEqual(files.sort(), names.map(name => directory + name).sort());
    }
});

test('spreadsheet preloads one language at a time with bounded parallel reads', async t => {
    const root = appRoot('spreadsheet');
    const reads = [];
    let active = 0, peak = 0;
    const boot = {
        async require_cjs_async(from, url) {
            reads.push(url);
            peak = Math.max(peak, ++active);
            await Promise.resolve();
            active--;
        },
    };
    t.after(() => { delete globalThis.$lif; });
    globalThis.$lif = { boot };
    await preloadSheetLocales(root, 'en');
    const english = appFiles('spreadsheet').filter(file => file.startsWith('src/locales/en/'));
    assert.deepEqual(reads.sort(), english.map(file => root + file).sort());
    assert.ok(peak > 1 && peak <= 12);
    assert.equal(active, 0);
});

test('apps using identical file and KV names keep their own data', async () => {
    const data = new Map();
    const backend = {
        kv: {
            set: async (k, value) => data.set(k, value),
            get: async k => data.get(k),
            list: async prefix => [...data.keys()].filter(k => k.startsWith(prefix.slice(0, -1))),
        },
        fs: {
            write: async (path, value) => { data.set(path, value); return { path }; },
            read: async path => data.get(path),
        },
    };
    const a = localSDK('notes', backend);
    const b = localSDK('tasks', backend);
    await a.kv.set('settings', 1);
    await a.kv.set('theme', 'dark');
    await b.kv.set('settings', 2);
    assert.equal(await a.kv.get('settings'), 1);
    const page = await a.kv.list({ pattern: '*', limit: 1 });
    assert.deepEqual(page.items, ['settings']);
    assert.deepEqual((await a.kv.list({ limit: 1, cursor: page.cursor })).items, ['theme']);
    const note = await a.fs.write('today.txt', 'note');
    await b.fs.write('today.txt', 'task');
    assert.equal(await a.fs.read(note.path), 'note');
    assert.equal(await b.fs.read('today.txt'), 'task');
    await assert.rejects(a.fs.write('../tasks/today.txt', 'invalid'), /Invalid app file path/);
});
