// A local profile for the apps in this fork. No Puter.com session or cloud token.
export function localSDK(id, { fs, kv }) {
    const user = { username: 'local', uuid: 'local', is_temp: false };
    const prefix = 'app:' + id + ':';
    const root = '/local/AppData/' + id;
    const keyOf = key => prefix + (typeof key === 'string' ? key : key.key);

    function pathOf(value) {
        const path = typeof value === 'string' ? value : value.path;
        const relative = path.startsWith(root + '/') ? path.slice(root.length + 1) : path;
        if (path === root || path === '.' || path === '/') return root;
        const parts = relative.split('/').filter(part => part && part !== '.');
        if (parts.includes('..')) throw new Error('Invalid app file path');
        return [root, ...parts].join('/');
    }

    function item(file) {
        return {
            ...file,
            read: () => fs.read(file.path),
            write: async data => item(await fs.write(file.path, data)),
            delete: () => fs.delete(file.path),
        };
    }

    async function list(query = '*', values = false) {
        const { pattern = '*', returnValues, limit, cursor } = typeof query === 'string'
            ? { pattern: query, returnValues: values } : query;
        const keys = await kv.list(prefix + pattern, returnValues);
        const rows = keys.map(row => returnValues ? { ...row, key: row.key.slice(prefix.length) } : row.slice(prefix.length));
        if (!limit) return rows;
        const start = Number(cursor) || 0;
        const end = start + limit;
        return { items: rows.slice(start, end), cursor: rows.length > end ? String(end) : null };
    }

    return {
        env: 'web',
        forAccount: name => localSDK(id + '/account-' + encodeURIComponent(name), { fs, kv }),
        auth: {
            isSignedIn: () => true,
            getUser: async () => user,
            whoami: async () => user,
            signOut: async () => window.alert('Local profile only. Your data stays in this browser.'),
            getProfilePicture: async () => null,
        },
        kv: {
            get: key => kv.get(keyOf(key)),
            set: (key, value) => kv.set(keyOf(key), typeof key === 'string' ? value : key.value),
            del: key => kv.del(keyOf(key)),
            add: (key, items) => kv.add(keyOf(key), items),
            incr: (key, by) => kv.incr(keyOf(key), by),
            list,
        },
        fs: {
            read: path => fs.read(pathOf(path)),
            write: async (path, data, options) => item(await fs.write(pathOf(path), data,
                { createMissingParents: true, ...options })),
            stat: async path => item(await fs.stat(pathOf(path))),
            readdir: async (path = '.') => (await fs.readdir(pathOf(path))).map(item),
            mkdir: async (path, options) => item(await fs.mkdir(pathOf(path), { createMissingParents: true, ...options })),
            move: async (from, to, options) => item((await fs.move({
                ...options, source: pathOf(from), destination: pathOf(to),
            })).moved),
            delete: path => fs.delete(pathOf(path)),
        },
        ui: {
            setWindowTitle: title => { document.title = title; },
        },
    };
}
