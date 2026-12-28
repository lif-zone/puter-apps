const lifUtil = globalThis.$lif && await import('lif-kernel/util');

// Directory names are also stable IDs for bookmarks and local app data.
export const apps = new Map([
    ['documents', 'Documents'],
    ['spreadsheet', 'Spreadsheet'],
    ['presentation', 'Presentation'],
    ['pdf', 'PDF'],
    ['whiteboard', 'Whiteboard'],
    ['notes', 'Notes'],
    ['records', 'Records'],
    ['contacts', 'Contacts'],
    ['calendar', 'Calendar'],
    ['meetings', 'Meetings'],
    ['teamchat', 'Teamchat'],
    ['email', 'Email'],
    ['signatures', 'Signatures'],
    ['photo-studio', 'Photo Studio'],
    ['video-studio', 'Video Studio'],
    ['vector-studio', 'Vector Studio'],
    ['audio-studio', 'Audio Studio'],
    ['music-studio', 'Music Studio'],
    ['3d', '3D Studio'],
    ['cad', 'CAD'],
    ['parametric', 'Parametric'],
    ['circuits', 'Circuits'],
    ['building-design', 'Building Design'],
    ['tasks', 'Tasks'],
    ['projects', 'Projects'],
    ['wiki', 'Wiki'],
    ['time-tracking', 'Time Tracking'],
    ['survey', 'Surveys'],
    ['accounting', 'Accounting'],
    ['invoicing', 'Invoicing'],
    ['expense', 'Expenses'],
    ['cap-table', 'Cap Table'],
    ['crm', 'CRM'],
    ['help-desk', 'Help Desk'],
    ['contracts', 'Contracts'],
    ['pos', 'Point of Sale'],
    ['inventory', 'Inventory'],
    ['hiring', 'Hiring'],
    ['shifts', 'Shifts'],
    ['childcare', 'Childcare'],
    ['field-service', 'Field Service'],
    ['legal', 'Legal'],
    ['fleet', 'Fleet'],
    ['property-management', 'Property Management'],
    ['api-client', 'API Client'],
    ['chess', 'Chess'],
    ['backgammon', 'Backgammon'],
    ['checkers', 'Checkers'],
    ['solitaire', 'Solitaire'],
    ['sudoku', 'Sudoku'],
]);

export function appRoot(id) {
    if (!apps.has(id)) throw new Error('Unknown Puter app');
    // LIF uses // after a subpackage to resolve its own package.json and dependencies.
    const root = new URL('../', import.meta.url).href.replace(/\/\/$/, '/');
    return root + 'src/' + id + '//';
}

export function pageUrl() {
    return lifUtil ? lifUtil.lif_url_parse() : new URL(location.href);
}

function appUrl(id, source) {
    const url = pageUrl();
    url.searchParams.delete('app');
    url.hash = '';
    const local = new URL(source).pathname.startsWith('/.lif/local/');
    if (lifUtil && !local && url.name && !url.searchParams.has('webapp')) {
        url.args = id ? [id] : [];
    } else if (id) {
        url.searchParams.set('app', id);
    }
    return url;
}

export function catalogUrl() {
    return appUrl(null, import.meta.url);
}

export function appLink(id, source = import.meta.url) {
    if (!apps.has(id)) throw new Error('Unknown Puter app');
    return appUrl(id, source).href;
}
