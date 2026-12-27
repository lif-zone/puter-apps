import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { apps, appLink, appRoot } from './catalog.js';
import { appGlob } from './globs.js';
import { localSDK } from './sdk.js';
import names from './sheet-locales.js';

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

test('app links keep the local override and GitHub webapp and clear dashboard state', t => {
    t.after(() => { delete globalThis.location; });
    for (const href of ['http://localhost:3000/?apps=local#files', 'https://lif.net/?webapp=github:lif-zone/puter#apps']) {
        globalThis.location = new URL(href);
        const url = new URL(appLink('calendar'));
        assert.equal(url.hash, '');
        assert.equal(url.searchParams.get('app'), 'calendar');
        url.searchParams.delete('app');
        assert.deepEqual([...url.searchParams], [...location.searchParams]);
    }
});

test('Spreadsheet locale manifest matches both source directories', () => {
    for (const lang of ['en', 'zh-Hans']) {
        const directory = new URL('spreadsheet/src/locales/' + lang, source);
        assert.deepEqual(names.map(name => name + '.json').sort(), readdirSync(directory).sort());
    }
});

test('thumbnail and sample script lists cover upstream files', async () => {
    for (const [id, path, pattern] of [
        ['spreadsheet', 'src/ui/template-thumbnail.js', '../assets/template-thumbnails/*.svg'],
        ['photo-studio', 'src/features/scripting/samples.ts', './samples/*.js'],
    ]) {
        const url = new URL(id + '/' + path, source);
        const glob = await appGlob(id === 'spreadsheet' ? 'thumbnails' : id);
        const files = Object.keys(glob.call({ url }, pattern)).map(p => p.split('/').pop());
        assert.deepEqual(files.sort(), readdirSync(new URL(pattern.split('*')[0], url)).sort());
    }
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
