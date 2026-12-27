import locales from './sheet-locales.js';

function sheetLocaleFiles(lang) {
    return locales.map(name => 'src/locales/' + lang + '/' + name + '.json');
}

// Fill the cache used by the synchronous eager glob without blocking the UI.
export async function preloadSheetLocales(root, lang) {
    const files = sheetLocaleFiles(lang).values();
    await Promise.all(Array.from({ length: 12 }, async () => {
        for (const file of files) await globalThis.$lif.boot.require_cjs_async(null, root + file);
    }));
}

// Paths for import.meta.glob, relative to each application's root.
export function appFiles(id) {
    switch (id) {
        case 'help-desk':
            return ['src/views/admin-rules.js'];
        case 'property-management':
            return ['src/views/compose.js'];
        case 'photo-studio':
            return ['watermark', 'border', 'rename-layers', 'color-swatches', 'export-layer-sizes', 'documents-grid']
                .map(name => 'src/features/scripting/samples/' + name + '.js');
        case 'spreadsheet':
            return [
                ...['budget', 'calendar', 'expenses', 'gradebook', 'habits', 'invoice', 'loan', 'schedule', 'timeline', 'todo']
                    .map(name => 'src/assets/template-thumbnails/' + name + '.svg'),
                ...['en', 'zh-Hans'].flatMap(sheetLocaleFiles),
            ];
        default:
            return [];
    }
}
