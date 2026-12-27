import locales from './sheet-locales.js';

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
                ...['en', 'zh-Hans'].flatMap(lang => locales.map(name => 'src/locales/' + lang + '/' + name + '.json')),
            ];
        default:
            return [];
    }
}
