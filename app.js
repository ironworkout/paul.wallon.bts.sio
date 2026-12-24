/* Application du Championnat des Peluches.
Extraite de index.html le 5 déc. 2026, dans le même ordre, puis réindentée (8 espaces retirés).
Script classique volontairement : les fonctions restent globales pour les attributs
onclick/onchange du HTML et pour cdf_format_test.js. */
const GOOGLE_CLIENT_ID = "731283926358-viam3ulpgna14flfdeb9m92l8s620hoi.apps.googleusercontent.com";
const GOOGLE_DRIVE_SCOPES = 'https://www.googleapis.com/auth/drive.file';
const BASE_URL = "https://ironworkout.github.io/paul.wallon.bts.sio/";
// Seul logo de secours générique : un fichier réellement versionné dans le dépôt.
const FALLBACK_LOGO = 'embleme-peluche.svg';
// Écussons des clubs de Ligue 3, livrés en SVG (nets à toute taille, ~4 Ko chacun).
// Ils servent aussi de repli quand une sauvegarde Drive ne contient aucun logo.
const L3_CLUB_CRESTS = {
    'Peluches United': 'peluches-united.svg',
    'FC Doudou': 'fc-doudou.svg',
    'Oursons FC': 'oursons-fc.svg',
    'Nounours SC': 'nounours-sc.svg'
};
// Anciens noms de fichiers encore présents dans les sauvegardes Drive.
// Les écussons PNG (jusqu'à 1 Mo) ont été convertis en WebP 256 px : un ancien nom
// continue donc de fonctionner, sans 404 et sans réenregistrement du nom disparu.
const LEGACY_LOGO_FILES = {
    'default_logo.png': FALLBACK_LOGO,
    'pu.png': L3_CLUB_CRESTS['Peluches United'],
    'fcd.png': L3_CLUB_CRESTS['FC Doudou'],
    'ofc.png': L3_CLUB_CRESTS['Oursons FC'],
    'nsc.png': L3_CLUB_CRESTS['Nounours SC'],
    'vafc.png': 'vafc.webp',
    'tfc.png': 'tfc.webp',
    'pfc.png': 'pfc.webp',
    'psg.png': 'psg.webp',
    'oo.png': 'oo.webp',
    'ascl.png': 'ascl.webp',
    'As_doudou_c.png': 'As_doudou_c.webp',
    'asset.png': 'asset.webp',
    'patapouf.png': 'patapouf.webp',
    'tours.png': 'tours.webp',
    'usla.png': 'usla.webp',
    'clermandala.png': 'clermandala.webp',
    'fcp.png': 'fcp.webp'
};
function normalizeLogoFilename(logo) {
    return (logo && LEGACY_LOGO_FILES[logo]) || logo || '';
}
// Journal Drive : silencieux par défaut, passer à true pour diagnostiquer.
const DRIVE_DEBUG = false;
function driveLog(...args) { if (DRIVE_DEBUG) console.log(...args); }

// ---- Session Drive mémorisée : le lien Google survit au rechargement de la page ----
// Le jeton Google (1 h) est conservé avec sa date d'expiration. Tant que la session Google
// du navigateur est active, il est renouvelé sans aucune fenêtre (prompt: '').
const DRIVE_SESSION_KEY = 'peluches_drive_session';
const DRIVE_REMEMBER_KEY = 'peluches_drive_remember';
let driveRefreshTimer = null;
let driveSilentRefreshInFlight = false;
let driveSilentRefreshTimer = null;
let driveRefreshWaiters = [];
let driveRestorePending = false;

function driveRemembered() {
    try { return localStorage.getItem(DRIVE_REMEMBER_KEY) === '1'; } catch (e) { return false; }
}

// allowExpired=true sert à décider s'il faut tenter un renouvellement silencieux.
function readDriveSession(allowExpired = false) {
    try {
        const raw = localStorage.getItem(DRIVE_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.token || !parsed.expiresAt) return null;
        if (!allowExpired && parsed.expiresAt <= Date.now() + 60000) return null;
        return parsed;
    } catch (e) { return null; }
}

function writeDriveSession(tokenResponse) {
    try {
        const ttl = Math.max(300, (tokenResponse.expires_in || 3600) - 120);
        localStorage.setItem(DRIVE_SESSION_KEY, JSON.stringify({
            token: tokenResponse.access_token,
            expiresAt: Date.now() + ttl * 1000
        }));
        localStorage.setItem(DRIVE_REMEMBER_KEY, '1');
    } catch (e) {}
}

function resolveDriveRefreshWaiters(success) {
    const waiters = driveRefreshWaiters;
    driveRefreshWaiters = [];
    waiters.forEach(resolve => { try { resolve(!!success); } catch (e) {} });
}

function clearDriveSession() {
    try { localStorage.removeItem(DRIVE_SESSION_KEY); } catch (e) {}
    if (driveRefreshTimer) { clearTimeout(driveRefreshTimer); driveRefreshTimer = null; }
    if (driveSilentRefreshTimer) { clearTimeout(driveSilentRefreshTimer); driveSilentRefreshTimer = null; }
    driveSilentRefreshInFlight = false;
    driveRestorePending = false;
    resolveDriveRefreshWaiters(false);
}

// Renouvellement sans interface : Google répond directement si l'accès a déjà été accordé.
function requestDriveTokenSilently() {
    if (googleAccessToken) return false;
    if (!tokenClient) return false;
    if (driveSilentRefreshInFlight) return true;
    driveSilentRefreshInFlight = true;
    try {
        tokenClient.requestAccessToken({ prompt: '' });
    } catch (e) {
        driveSilentRefreshInFlight = false;
        return false;
    }
    if (driveSilentRefreshTimer) clearTimeout(driveSilentRefreshTimer);
    driveSilentRefreshTimer = setTimeout(() => {
        driveSilentRefreshInFlight = false;
        resolveDriveRefreshWaiters(false);
    }, 12000);
    return true;
}

function refreshDriveTokenAndWait() {
    if (googleAccessToken && readDriveSession()) return Promise.resolve(true);
    return new Promise(resolve => {
        driveRefreshWaiters.push(resolve);
        if (!requestDriveTokenSilently()) {
            driveRefreshWaiters = driveRefreshWaiters.filter(r => r !== resolve);
            resolve(false);
        }
    });
}

// Appelé quand Drive renvoie 401/403 : on renouvelle le jeton et on rejoue la requête.
async function handleDriveAuthExpiry() {
    refreshDriveStatusLabel('Reconnexion…', 'loading');
    const refreshed = await refreshDriveTokenAndWait();
    if (!refreshed) {
        googleAccessToken = null;
        refreshDriveStatusLabel('Cliquez sur Drive', 'error');
        showMessage('Google Drive demande une reconnexion : cliquez sur le bouton Drive.', 6000);
    }
    return refreshed;
}

// Toutes les requêtes Drive passent ici : le jeton est ajouté à la volée et la requête
// est rejouée une fois après un renouvellement silencieux.
async function driveFetch(url, options = {}) {
    const withToken = () => Object.assign({}, options, {
        headers: Object.assign({}, options.headers, { 'Authorization': `Bearer ${googleAccessToken}` })
    });
    let response = await fetch(url, withToken());
    if (response.status === 401 || response.status === 403) {
        const refreshed = await handleDriveAuthExpiry();
        if (refreshed) response = await fetch(url, withToken());
    }
    return response;
}

function scheduleDriveRefresh() {
    if (driveRefreshTimer) { clearTimeout(driveRefreshTimer); driveRefreshTimer = null; }
    const session = readDriveSession(true);
    if (!session || !driveRemembered()) return;
    // Renouvellement 5 minutes avant l'expiration, puis nouvelle programmation.
    const delay = Math.max(30000, session.expiresAt - Date.now() - 300000);
    driveRefreshTimer = setTimeout(async () => {
        driveRefreshTimer = null;
        if (googleAccessToken && readDriveSession()) { scheduleDriveRefresh(); return; }
        const refreshed = await refreshDriveTokenAndWait();
        if (refreshed) scheduleDriveRefresh();
        else if (driveRemembered()) driveRefreshTimer = setTimeout(scheduleDriveRefresh, 120000);
    }, delay);
}

function refreshDriveStatusLabel(text, stateClass) {
    const status = document.getElementById('drive-status');
    const statusText = document.getElementById('drive-status-text');
    if (status && stateClass) { status.className = stateClass; status.style.display = 'inline-flex'; }
    if (statusText && text) statusText.textContent = text;
}

function tryDriveRestoreSilently() {
    if (!driveRestorePending || googleAccessToken || !tokenClient) return;
    driveRestorePending = false;
    if (!requestDriveTokenSilently()) {
        refreshDriveStatusLabel('Cliquez sur Drive', 'error');
        updateAuthUI(false);
    }
}

async function restoreDriveSession() {
    if (googleAccessToken) return;
    const session = readDriveSession();
    if (session) {
        googleAccessToken = session.token;
        updateAuthUI(true);
        refreshDriveStatusLabel('Connecté', 'success');
        try {
            await loadAllDataFromDrive();
            populateAllLeaguesUI(); populatePalmaresTable(); populateCDF(); populateLDC(); updateBarragesDisplay(); populateCarouselClubTrophies();
            scheduleDriveRefresh();
        } catch (e) {
            console.warn('Reprise de session Drive impossible :', e);
            handleDriveAuthExpiry();
        }
        return;
    }
    // Jeton expiré (ou absent) mais appareil déjà autorisé : on tente le renouvellement muet.
    if (readDriveSession(true) || driveRemembered()) {
        driveRestorePending = true;
        refreshDriveStatusLabel('Reconnexion…', 'loading');
        tryDriveRestoreSilently();
    }
}

// Au retour sur l'onglet, on prolonge la session avant qu'elle n'expire.
if (typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
        if (document.hidden || !driveRemembered()) return;
        const session = readDriveSession(true);
        if (!googleAccessToken || !session || session.expiresAt - Date.now() < 300000) requestDriveTokenSilently();
    });
}

function setupDriveStatusClick() {
    const status = document.getElementById('drive-status');
    if (!status || status.dataset.logoutReady === '1') return;
    status.dataset.logoutReady = '1';
    status.title = 'Cliquer pour déconnecter Google Drive sur cet appareil';
    status.addEventListener('click', () => {
        if (!googleAccessToken) return;
        if (!window.confirm('Déconnecter Google Drive sur cet appareil ?')) return;
        try { if (window.google && google.accounts && google.accounts.oauth2 && google.accounts.oauth2.revoke) google.accounts.oauth2.revoke(googleAccessToken, () => {}); } catch (e) {}
        googleAccessToken = null;
        clearDriveSession();
        try { localStorage.removeItem(DRIVE_REMEMBER_KEY); } catch (e) {}
        updateAuthUI(false);
        showMessage('Déconnecté de Google Drive.', 3000);
    });
}

// --- Modales accessibles : dialogue ARIA, focus rendu à la fermeture, fermeture par Échap ---
let lastFocusedElement = null;
function openModalAccessible(modal) {
    if (!modal) return;
    lastFocusedElement = document.activeElement;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.classList.add('active');
    const focusable = modal.querySelector('button, input, select, textarea, a[href]');
    if (focusable && typeof focusable.focus === 'function') focusable.focus();
}
function closeModalAccessible(modal) {
    if (!modal) return;
    modal.classList.remove('active');
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') lastFocusedElement.focus();
    lastFocusedElement = null;
}
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const opened = document.querySelector('.modal-overlay.active');
    if (opened) closeModalAccessible(opened);
});
const GIS_CHECK_INTERVAL = 100;
const GIS_MAX_RETRIES = 50;

const GITHUB_LOGOS_CATALOG = [
    { filename: 'vafc.webp', name: 'Valenciennes FC (vafc.webp)' },
    { filename: 'tfc.webp', name: 'Toulours FC (tfc.webp)' },
    { filename: 'pfc.webp', name: 'Peluche FC (pfc.webp)' },
    { filename: 'psg.webp', name: 'PSG Peluches (psg.webp)' },
    { filename: 'oo.webp', name: 'Olympique Ours (oo.webp)' },
    { filename: 'ascl.webp', name: 'AS Carrotes (ascl.webp)' },
    { filename: 'As_doudou_c.webp', name: 'AS Doudou C (As_doudou_c.webp)' },
    { filename: 'asset.webp', name: 'AS Saint-Ettours (asset.webp)' },
    { filename: 'patapouf.webp', name: 'Patapouf FC (patapouf.webp)' },
    { filename: 'tours.webp', name: 'Tours FC (tours.webp)' },
    { filename: 'usla.webp', name: 'USL Abeille (usla.webp)' },
    { filename: 'clermandala.webp', name: 'Clermandala 63 (clermandala.webp)' },
    { filename: 'fcp.webp', name: 'FC Poussins (fcp.webp)' },
    { filename: 'peluches-united.svg', name: 'Peluches United (peluches-united.svg)' },
    { filename: 'fc-doudou.svg', name: 'FC Doudou (fc-doudou.svg)' },
    { filename: 'oursons-fc.svg', name: 'Oursons FC (oursons-fc.svg)' },
    { filename: 'nounours-sc.svg', name: 'Nounours SC (nounours-sc.svg)' },
    { filename: 'rabbit-goalkeeper.webp', name: 'Lapin Gardien (rabbit-goalkeeper.webp)' },
    { filename: 'teddy-crowd.webp', name: 'Supporters Ours (teddy-crowd.webp)' },
    { filename: 'teddy-shooting.png', name: 'Tir Ours (teddy-shooting.png)' },
    { filename: 'tifo-peluches.webp', name: 'Tifo Peluches (tifo-peluches.webp)' },
    { filename: 'peluches-celebration.webp', name: 'Célébration (peluches-celebration.webp)' },
    { filename: 'peluches-bras-dessus-bras-dessous.webp', name: 'Bras Dessus (peluches-bras-dessus-bras-dessous.webp)' },
    { filename: 'valenciennes-supporters.webp', name: 'Supporters VAFC (valenciennes-supporters.webp)' },
    { filename: 'l2.png', name: 'Logo Ligue 2 (l2.png)' },
    { filename: 'OIP.png', name: 'OIP (OIP.png)' },
    { filename: FALLBACK_LOGO, name: 'Emblème du Championnat (embleme-peluche.svg)' }
];

// ---- Gestion des logos retires des listes deroulantes (persiste en localStorage) ----
const REMOVED_CATALOG_LOGOS_KEY = 'peluches_removed_catalog_logos';
let removedCatalogLogosCache = null;

function getRemovedCatalogLogos() {
    if (removedCatalogLogosCache !== null) return removedCatalogLogosCache;
    try {
        const raw = localStorage.getItem(REMOVED_CATALOG_LOGOS_KEY);
        // Les anciens noms (.png) deviennent les noms livrés, sinon un logo masqué
        // réapparaîtrait dans les listes après la conversion WebP.
        removedCatalogLogosCache = (raw ? (JSON.parse(raw) || []) : []).map(normalizeLogoFilename);
    } catch (e) {
        removedCatalogLogosCache = [];
    }
    return removedCatalogLogosCache;
}

function setRemovedCatalogLogos(list) {
    removedCatalogLogosCache = list.slice();
    try { localStorage.setItem(REMOVED_CATALOG_LOGOS_KEY, JSON.stringify(list)); } catch (e) {}
}

// Liste des logos encore proposes dans les listes deroulantes
function getVisibleCatalogLogos() {
    const removed = getRemovedCatalogLogos();
    return GITHUB_LOGOS_CATALOG.filter(l => !removed.includes(l.filename));
}

function refreshAllCatalogSelects() {
    populateGithubLogoSelect('new-l3-club-logo', 'new-l3-logo-preview');
    populateGithubLogoSelect('swap-club-logo-catalog', 'swap-logo-preview');
    populateGithubLogoSelect('modal-github-logo-select', 'modal-logo-preview');
}

// Retirer le logo actuellement selectionne de toutes les listes deroulantes
window.removeSelectedCatalogLogo = function (selectId) {
    const select = document.getElementById(selectId);
    if (!select || !select.value) {
        showMessage("Sélectionnez d'abord un logo dans la liste pour le retirer.", 3500, true);
        return;
    }
    const removed = getRemovedCatalogLogos();
    if (!removed.includes(select.value)) removed.push(select.value);
    setRemovedCatalogLogos(removed);
    select.value = '';
    refreshAllCatalogSelects();
    // Masquer l'apercu du logo retire
    if (select._logoPreviewId) {
        const preview = document.getElementById(select._logoPreviewId);
        if (preview) { preview.src = ''; preview.style.display = 'none'; }
    }
};

// Remettre tous les logos retires dans les listes
window.restoreRemovedCatalogLogos = function () {
    setRemovedCatalogLogos([]);
    refreshAllCatalogSelects();
};

function populateGithubLogoSelect(selectId, previewId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select._logoPreviewId = previewId || null;
    select.innerHTML = '<option value="">-- Choisir un logo de la BDD GitHub --</option>';
    const removed = getRemovedCatalogLogos();
    const currentVal = select.value;
    // Si le logo actuellement selectionne (ex: logo d'un club en cours d'edition) a ete retire
    // de la liste, on le garde visible pour ne pas perdre la selection.
    if (currentVal && removed.includes(currentVal)) {
        const option = document.createElement('option');
        option.value = currentVal;
        option.textContent = currentVal;
        select.appendChild(option);
    }
    getVisibleCatalogLogos().forEach(logo => {
        const option = document.createElement('option');
        option.value = logo.filename;
        option.textContent = logo.name;
        select.appendChild(option);
    });
    if (previewId) {
        select.removeEventListener('change', select._logoPreviewHandler);
        select._logoPreviewHandler = () => {
            const val = select.value;
            const preview = document.getElementById(previewId);
            if (preview) {
                if (val) {
                    preview.src = resolveLogoUrl(val);
                    preview.style.display = 'block';
                }
            }
        };
        select.addEventListener('change', select._logoPreviewHandler);
    }
}

const initialLeagueData = {
    'l1': {
        teams: {
            "Valenciennes FC": { "logo": "vafc.webp", "description": "Les Athéniens, fondés en 1913, au Stade du Hainaut." },
            "Toulours FC": { "logo": "tfc.webp", "description": "Les pingouins du Toulours, club de 1937." },
            "Peluche FC": { "logo": "pfc.webp", "description": "Le Paris FC : la capitale depuis 1969, au Stade Charléty." },
            "PSG Peluches": { "logo": "psg.webp", "description": "Bleu et rouge depuis 1970, au Parc des Princes." },
            "Olympique Ours": { "logo": "oo.webp", "description": "Les Gones de Lyon, club fondé en 1950." },
            "AS Carrotes": { "logo": "ascl.webp", "description": "Oreilles hautes et carottes en tribune." }
        },
        seasons: [], active_season_id: null, fileId: null, filename: 'peluches_l1_data.json',
        teamsGridId: 'l1-teams-grid', fixtureBodyId: 'l1-fixtures-body', standingsBodyId: 'l1-standings-body'
    },
    'l2': {
        teams: {
            "AS Saint-Ettours": { "logo": "asset.webp", "description": "Les Verts : 1933, dix titres, le Chaudron." },
            "Patapouf FC": { "logo": "patapouf.webp", "description": "La puissance éléphantesque." },
            "Tours FC": { "logo": "tours.webp", "description": "Les Ciel et Noir, à la Vallée du Cher." },
            "USL Abeille": { "logo": "usla.webp", "description": "Le dard offensif de la ruche." },
            "Clermandala 63": { "logo": "clermandala.webp", "description": "Le Clermont Foot 63, né en 1990, à Gabriel-Montpied." },
            "FC Poussins": { "logo": "fcp.webp", "description": "Les Canaris : jaune et vert depuis 1943." }
        },
        seasons: [], active_season_id: null, fileId: null, filename: 'peluches_l2_data.json',
        teamsGridId: 'l2-teams-grid', fixtureBodyId: 'l2-fixtures-body', standingsBodyId: 'l2-standings-body'
    },
    'l3': {
        // Écussons vectoriels dédiés, également proposés dans le catalogue de logos.
        clubs: {
            "Peluches United": { "logo": "peluches-united.svg", "description": "L'Union Faite Force." },
            "FC Doudou": { "logo": "fc-doudou.svg", "description": "La Douceur du Jeu." },
            "Oursons FC": { "logo": "oursons-fc.svg", "description": "La Puissance Douce." },
            "Nounours SC": { "logo": "nounours-sc.svg", "description": "Câlins et Victoires." }
        },
        fileId: null, filename: 'peluches_l3_data.json',
        teamsGridId: 'l3-teams-grid'
    }
};

let leagueDataStore = JSON.parse(JSON.stringify(initialLeagueData));
let palmaresData = {};

// Couleur d'équipe : halo des logos dans les matchs (calendrier, saisie rapide, feuille de match).
const CLUB_COLOR_PALETTE = ['#1746d1', '#c8102e', '#0d7a5f', '#d9820b', '#7a3fd6', '#0e7490', '#b83745', '#3f6212', '#b45309', '#be123c', '#1d4ed8', '#6d28d9'];
const CLUB_COLORS = {
    'valenciennes fc': '#c8102e',
    'toulours fc': '#0e7490',
    'peluche fc': '#475569',
    'psg peluches': '#0b2a6f',
    'olympique ours': '#2563eb',
    'as carrottes': '#e8751a',
    'as saint-ettours': '#0b7a4b',
    'patapouf fc': '#6d5bd0',
    'tours fc': '#0891b2',
    'usl abeille': '#a16207',
    'clermandala 63': '#b91c3c',
    'fc poussins': '#eab308',
    'peluches united': '#c0392b',
    'fc doudou': '#d6558f',
    'oursons fc': '#8b5a2b',
    'nounours sc': '#4f6bd8',
    'real de madrours': '#c9a227',
    'dourstmund': '#e0b000',
    'popoglimt': '#d4a017',
    'liverpours': '#b91c1c'
};

function normaliseClubColorKey(name) {
    return String(name || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

// Couleur stable pour chaque equipe : table dediee, sinon palette determinee par le nom.
function clubColorFor(name) {
    const key = normaliseClubColorKey(name);
    if (key && CLUB_COLORS[key]) return CLUB_COLORS[key];
    return CLUB_COLOR_PALETTE[playerHashSeed(key || 'peluche') % CLUB_COLOR_PALETTE.length];
}
let palmaresFileId = null;

// Nouvelles données
let baseClubsData = { clubs: {}, fileId: null, filename: 'peluches_base_clubs.json' };
let cdfData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null, fileId: null, filename: 'peluches_cdf_data.json' };
let ldcData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null, fileId: null, filename: 'peluches_ldc_data.json' };
// Clubs internationaux de la LDC : pas de stats, non selectionnables pour L1/L2/L3.
// Ces quatre clubs sont la base fournie avec le site ; le Drive peut en ajouter d'autres.
const DEFAULT_LDC_CLUBS = {
    'Real de Madrours': { logo: 'embleme-peluche.svg', country: 'Espagne' },
    'Dourstmund': { logo: 'embleme-peluche.svg', country: 'Allemagne' },
    'PopoGlimt': { logo: 'embleme-peluche.svg', country: 'Norvège' },
    'Liverpours': { logo: 'embleme-peluche.svg', country: 'Angleterre' }
};

function isSameClubName(a, b) {
    const ka = normaliseClubKey(a), kb = normaliseClubKey(b);
    if (!ka || !kb) return false;
    if (ka === kb) return true;
    const ta = ka.split(' '), tb = kb.split(' ');
    const shorter = ta.length <= tb.length ? ta : tb;
    const longer = ta.length <= tb.length ? tb : ta;
    return shorter.every(token => longer.includes(token));
}

// Ajoute les clubs fournis par le site sans écraser ceux déjà enregistrés dans le Drive.
function mergeDefaultLdcClubs(clubs) {
    const merged = Object.assign({}, clubs || {});
    Object.entries(DEFAULT_LDC_CLUBS).forEach(([name, info]) => {
        const alreadyThere = Object.keys(merged).some(existing => isSameClubName(existing, name));
        if (!alreadyThere) merged[name] = Object.assign({}, info);
    });
    return merged;
}

let ldcClubsData = { clubs: mergeDefaultLdcClubs({}), fileId: null, filename: 'peluches_ldc_clubs.json' };
// Clubs nationaux (L1/L2/L3) selectionnes par l'utilisateur pour participer a la LDC
let ldcNationalSelection = { l1: [], l2: [], l3: [] };
let barragesData = { ldc: { team1: null, team2: null, goals1: { home: null, away: null }, goals2: { home: null, away: null }, winner: null }, fileId: null, filename: 'peluches_barrages_data.json' };

let googleAccessToken = null, tokenClient = null;
let isSavingDriveData = false;
let messageArea = null;
let messageTimeoutId = null;
let gisCheckRetries = 0;
let audioContext = null;
let currentPlayingAudio = null;
let audioElements = {};

let logoChangeTarget = { league: null, club: null, seasonId: null, storedName: null };
let rouletteClubs = [];
let rouletteWinner = null;

function initAudioContext() {
    if (audioContext && audioContext.state === 'running') return;
    if (!audioContext) { try { window.AudioContext = window.AudioContext || window.webkitAudioContext; if (window.AudioContext) audioContext = new AudioContext(); else return; } catch (e) { return; } }
    if (audioContext.state === 'suspended') {
        audioContext.resume().catch(e => console.warn("Reprise AudioContext échouée:", e));
    }
}

function showMessage(msg, duration = 3000, isError = false) {
    if (!messageArea) { messageArea = document.getElementById('message-area'); if (!messageArea) return; }
    messageArea.textContent = msg; messageArea.classList.add('visible'); messageArea.classList.toggle('error-message', isError);
    if (messageTimeoutId) clearTimeout(messageTimeoutId);
    messageTimeoutId = setTimeout(() => { messageArea.classList.remove('visible'); }, duration);
}

// ==================== CONFETTIS TROPHÉES ====================
// Réutilise le système de particules de l'ancienne section DNCG :
// de petits rectangles colorés qui tombent depuis le haut de l'écran.
// Palette adaptée au trophée : or (L1 / LDC), argent (L2), orange (CDF).
const CONFETTI_PALETTES = {
    'Ligue 1': ['#ffd700', '#ffe66d', '#ffc107', '#fff3b0', '#f9e08a', '#b8860b'],
    'Ligue 2': ['#c0c0c0', '#e8e8e8', '#dcdcdc', '#ffffff', '#b8b8b8', '#9e9e9e'],
    'CDF': ['#ff9f43', '#ffb56b', '#ff7f00', '#ffd28f', '#e67e22', '#ffc085'],
    'LDC': ['#ffd700', '#ffe66d', '#ffc107', '#fff3b0', '#9b59b6', '#d9b3ff']
};
const CONFETTI_DEFAULT_PALETTE = ['#ffd700', '#ff6b6b', '#4ecdc4', '#ffe66d', '#a29bfe', '#ff9f43', '#c0c0c0'];

function launchConfetti(trophyType) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const palette = CONFETTI_PALETTES[trophyType] || CONFETTI_DEFAULT_PALETTE;
    const particleCount = 80;
    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.classList.add('confetti');
        particle.style.left = `${Math.random() * 100}%`;
        particle.style.backgroundColor = palette[Math.floor(Math.random() * palette.length)];
        const delay = Math.random() * 1.5;
        const duration = 2.5 + Math.random() * 1.5;
        particle.style.animationDelay = `${delay.toFixed(2)}s`;
        particle.style.animationDuration = `${duration.toFixed(2)}s`;
        const size = 6 + Math.random() * 10;
        particle.style.width = `${size.toFixed(1)}px`;
        particle.style.height = `${(size * (0.6 + Math.random() * 0.9)).toFixed(1)}px`;
        particle.style.borderRadius = Math.random() > 0.6 ? '50%' : '2px';
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), (delay + duration + 0.3) * 1000);
    }
}

async function gisInitInternal() {
    if (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2) {
        try {
            tokenClient = google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: GOOGLE_DRIVE_SCOPES, callback: tokenCallback, error_callback: handleTokenError });
            if (tokenClient && !googleAccessToken && (readDriveSession() || driveRemembered())) {
                driveRestorePending = true;
                tryDriveRestoreSilently();
            }
            const signInButton = document.getElementById('signin-button'); if (signInButton) signInButton.disabled = false;
        } catch (error) { console.error("Erreur GIS initTokenClient:", error); showMessage("Erreur initialisation Google.", 5000, true); updateAuthUI(false); const signInButton = document.getElementById('signin-button'); if (signInButton) signInButton.disabled = true; }
    } else { console.warn("API Google (GIS) non chargée."); const signInButton = document.getElementById('signin-button'); if (signInButton) signInButton.disabled = true; }
}
function checkAndInitGis() {
    if (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2 && typeof google.accounts.oauth2.initTokenClient === 'function') gisInitInternal();
    else if (gisCheckRetries < GIS_MAX_RETRIES) { gisCheckRetries++; setTimeout(checkAndInitGis, GIS_CHECK_INTERVAL); }
    else { console.error("Échec détection API Google."); showMessage("Erreur critique: API Google non disponible.", 10000, true); const signInButton = document.getElementById('signin-button'); if (signInButton) signInButton.disabled = true; }
}
function handleTokenError(error) {
    const wasSilent = driveSilentRefreshInFlight || driveRestorePending;
    driveSilentRefreshInFlight = false;
    driveRestorePending = false;
    if (driveSilentRefreshTimer) { clearTimeout(driveSilentRefreshTimer); driveSilentRefreshTimer = null; }
    resolveDriveRefreshWaiters(false);
    if (wasSilent) {
        refreshDriveStatusLabel('Cliquez sur Drive', 'error');
        updateAuthUI(false);
        return;
    }
    let userMessage = `Erreur Auth Google: ${error.type || error.error || 'Inconnue'}`;
    if (error.type === 'popup_closed_by_user' || error.error === 'popup_closed_by_user') userMessage = "Fenêtre de connexion Google fermée.";
    else if (error.type === 'popup_failed_to_open') userMessage = "Impossible d'ouvrir la fenêtre de connexion.";
    else if (error.type === 'USER_CANCELLED' || error.error === 'access_denied') userMessage = "Accès Drive refusé.";
    const driveStatusElement = document.getElementById('drive-status'); const driveStatusTextElement = document.getElementById('drive-status-text');
    if (driveStatusElement) { driveStatusElement.className = 'error'; driveStatusElement.style.display = 'inline-flex'; }
    showMessage(userMessage, 7000, true); if (driveStatusTextElement) driveStatusTextElement.textContent = 'Erreur Auth'; updateAuthUI(false);
}
async function tokenCallback(tokenResponse) {
    const driveStatusElement = document.getElementById('drive-status'); const driveStatusTextElement = document.getElementById('drive-status-text');
    const isRenewal = !!googleAccessToken;
    if (driveStatusElement) driveStatusElement.className = '';
    if (tokenResponse.error) { if (tokenResponse.error !== "popup_failed_to_open" && tokenResponse.error !== "popup_closed_by_user") handleTokenError(tokenResponse); else { driveSilentRefreshInFlight = false; driveRestorePending = false; resolveDriveRefreshWaiters(false); updateAuthUI(false); } return; }
    if (tokenResponse && tokenResponse.access_token) {
        driveSilentRefreshInFlight = false;
        driveRestorePending = false;
        if (driveSilentRefreshTimer) { clearTimeout(driveSilentRefreshTimer); driveSilentRefreshTimer = null; }
        googleAccessToken = tokenResponse.access_token; writeDriveSession(tokenResponse); scheduleDriveRefresh();
        resolveDriveRefreshWaiters(true);
        updateAuthUI(true);
        refreshDriveStatusLabel('Connecté', 'success');
        if (isRenewal) { showMessage("Session Google Drive prolongée automatiquement.", 2500); return; }
        showMessage("Connecté ! Chargement des données...", 2500);
        if (driveStatusElement) { driveStatusElement.classList.remove('error', 'success'); driveStatusElement.classList.add('loading'); driveStatusElement.style.display = 'inline-flex'; }
        if (driveStatusTextElement) driveStatusTextElement.textContent = 'Chargement...';
        try {
            await loadAllDataFromDrive();
            showMessage("Toutes les données chargées.", 3000);
            if (driveStatusElement) { driveStatusElement.classList.remove('loading', 'error'); driveStatusElement.classList.add('success'); }
            if (driveStatusTextElement) driveStatusTextElement.textContent = 'Connecté';
        } catch (error) {
            console.error("Erreur majeure chargement Drive:", error); showMessage("Erreur majeure chargement données Drive.", 6000, true);
            if (driveStatusElement) { driveStatusElement.classList.remove('loading', 'success'); driveStatusElement.classList.add('error'); }
            if (driveStatusTextElement) driveStatusTextElement.textContent = 'Erreur Données';
        } finally { updateAuthUI(true); populateAllLeaguesUI(); populatePalmaresTable(); populateCDF(); populateLDC(); updateBarragesDisplay(); populateCarouselClubTrophies(); }
    } else handleTokenError({ error: "Réponse de token invalide" });
}
function handleAuthClick() {
    initAudioContext();
    if (!tokenClient) { showMessage("Services Google non prêts.", 3000); checkAndInitGis(); return; }
    const driveStatusElement = document.getElementById('drive-status'); const driveStatusTextElement = document.getElementById('drive-status-text');
    if (driveStatusElement) { driveStatusElement.classList.remove('error', 'success'); driveStatusElement.classList.add('loading'); driveStatusElement.style.display = 'inline-flex'; }
    if (driveStatusTextElement) driveStatusTextElement.textContent = 'Connexion...';
    driveSilentRefreshInFlight = false;
    driveRestorePending = false;
    tokenClient.requestAccessToken({ prompt: '' });
}

function updateAuthUI(isLoggedIn) {
    const signInButton = document.getElementById('signin-button');
    const driveStatusElement = document.getElementById('drive-status');
    const driveStatusTextElement = document.getElementById('drive-status-text');
    const nouvelleSaisonButtons = document.querySelectorAll('.nouvelle-saison-btn');
    const clotureButtons = document.querySelectorAll('.cloture-saison-btn');
    const sauvegardeButtons = document.querySelectorAll('.sauvegarde-json-btn');
    const deleteSeasonButtons = document.querySelectorAll('.delete-season-btn');

    if (signInButton) signInButton.style.display = isLoggedIn ? 'none' : 'inline-flex';
    if (driveStatusElement && driveStatusTextElement) {
        driveStatusElement.style.display = isLoggedIn ? 'inline-flex' : 'none';
    }
    nouvelleSaisonButtons.forEach(btn => btn.disabled = !isLoggedIn);
    clotureButtons.forEach(btn => btn.disabled = !isLoggedIn);
    sauvegardeButtons.forEach(btn => btn.disabled = !isLoggedIn);
    deleteSeasonButtons.forEach(btn => {
        const target = btn.id.split('-')[2];
        if (target === 'ldc' || target === 'cdf') {
            const comp = target === 'ldc' ? ldcData : cdfData;
            btn.disabled = !isLoggedIn || !comp.seasons || comp.seasons.length <= 1;
        } else {
            const league = leagueDataStore[target];
            btn.disabled = !isLoggedIn || !league || !league.seasons || league.seasons.length <= 1;
        }
    });

    // Nouveaux boutons
    // (removed dead code: forEach on single element)
    // Roulette et ajout club L3 sont accessibles sans login
    // (La montée vers L2 nécessitera le login au moment de la confirmation)
    const tirageCdfBtn = document.getElementById('tirage-cdf-btn');
    if (tirageCdfBtn) tirageCdfBtn.disabled = !isLoggedIn;
    const resetCdfBtn = document.getElementById('reset-cdf-btn');
    if (resetCdfBtn) resetCdfBtn.disabled = !isLoggedIn;
    const tirageLdcBtn = document.getElementById('tirage-ldc-btn');
    if (tirageLdcBtn) tirageLdcBtn.disabled = !isLoggedIn;
    const resetLdcBtn = document.getElementById('reset-ldc-btn');
    if (resetLdcBtn) resetLdcBtn.disabled = !isLoggedIn;
}

async function findOrCreateFile(filename, defaultContentStr = "{}", mimeType = 'application/json') {
    if (!googleAccessToken) { console.warn("findOrCreateFile appelé sans token Google."); return null; }
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=name='${encodeURIComponent(filename)}'+and+trashed=false&spaces=drive&fields=files(id,name)`;
    try {
        const searchRes = await driveFetch(searchUrl);
        if (!searchRes.ok) { if (searchRes.status === 401 || searchRes.status === 403) handleDriveAuthExpiry(); console.error(`Erreur ${searchRes.status} lors de la recherche du fichier ${filename}.`); return null; }
        const searchData = await searchRes.json();
        if (searchData.files && searchData.files.length > 0) { driveLog(`Fichier Drive '${filename}' trouvé avec ID: ${searchData.files[0].id}`); return searchData.files[0].id; }
        driveLog(`Fichier Drive '${filename}' non trouvé. Création...`);
        const createUrl = `https://www.googleapis.com/drive/v3/files`;
        const metadata = { name: filename, mimeType: mimeType };
        const createRes = await driveFetch(createUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(metadata) });
        if (!createRes.ok) { console.error(`Erreur ${createRes.status} lors de la création du fichier ${filename}.`); return null; }
        const createData = await createRes.json();
        const newFileId = createData.id;
        driveLog(`Fichier Drive '${filename}' créé avec ID: ${newFileId}.`);
        const writeSuccess = await updateFileContent(newFileId, defaultContentStr);
        return writeSuccess ? newFileId : null;
    } catch (error) { console.error(`Exception dans findOrCreateFile pour ${filename}:`, error); showMessage(`Erreur Drive gestion fichier ${filename}.`, 5000, true); return null; }
}

async function readFileContent(fileId) {
    if (!googleAccessToken || !fileId) { console.warn("readFileContent appelé sans token ou fileId."); return null; }
    const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
    try {
        const response = await driveFetch(url);
        if (!response.ok) { if (response.status === 404) { driveLog(`Fichier ID ${fileId} non trouvé (erreur 404).`); return ""; } if (response.status === 401 || response.status === 403) handleDriveAuthExpiry(); console.error(`Erreur ${response.status} lors de la lecture du fichier ID ${fileId}.`); return null; }
        driveLog(`Lecture réussie du fichier ID ${fileId}.`); return await response.text();
    } catch (error) { console.error(`Exception dans readFileContent pour ID ${fileId}:`, error); showMessage(`Erreur Drive lecture fichier.`, 5000, true); return null; }
}

async function updateFileContent(fileId, content) {
    if (!googleAccessToken || !fileId) { console.warn("updateFileContent appelé sans token ou fileId."); return false; }
    if (isSavingDriveData) { console.warn("Sauvegarde Drive en cours, requête ignorée."); return false; }
    isSavingDriveData = true;
    const driveStatusElement = document.getElementById('drive-status'); const driveStatusTextElement = document.getElementById('drive-status-text');
    if (driveStatusElement && driveStatusTextElement) { driveStatusTextElement.textContent = 'Synchro...'; driveStatusElement.className = 'loading'; }
    const url = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
    const isJson = typeof content === 'object';
    const contentToSend = isJson ? JSON.stringify(content, null, 2) : content;
    const contentType = isJson ? 'application/json; charset=UTF-8' : 'text/plain; charset=UTF-8';
    let success = false;
    try {
        const response = await driveFetch(url, { method: 'PATCH', headers: { 'Content-Type': contentType }, body: contentToSend });
        if (!response.ok) { if (response.status === 401 || response.status === 403) handleDriveAuthExpiry(); console.error(`Erreur ${response.status} écriture ID ${fileId}.`); throw new Error(`HTTP error ${response.status}`); }
        else { driveLog(`Écriture réussie ID ${fileId}.`); success = true; }
    } catch (error) { console.error(`Exception dans updateFileContent pour ID ${fileId}:`, error); showMessage(`Erreur sauvegarde Drive.`, 5000, true); if (driveStatusElement && driveStatusTextElement) { driveStatusTextElement.textContent = 'Erreur Synchro'; driveStatusElement.className = 'error'; } }
    finally { isSavingDriveData = false; if (driveStatusElement && driveStatusTextElement && !driveStatusElement.classList.contains('error')) { driveStatusTextElement.textContent = 'Connecté'; driveStatusElement.className = 'success'; } updateAuthUI(!!googleAccessToken); }
    return success;
}

function getDefaultLeagueData(leagueId) { return JSON.parse(JSON.stringify(initialLeagueData[leagueId])); }

async function loadAllDataFromDrive() {
    // Charger ligues
    for (const leagueId of ['l1', 'l2', 'l3']) {
        const ref = leagueDataStore[leagueId];
        if (!ref) continue;
        driveLog(`Chargement ${leagueId.toUpperCase()} depuis Drive...`);
        ref.fileId = await findOrCreateFile(ref.filename, JSON.stringify(initialLeagueData[leagueId]));
        if (ref.fileId) {
            const content = await readFileContent(ref.fileId);
            if (content && content.trim() !== "") {
                try {
                    const parsedData = JSON.parse(content);
                    if (parsedData) {
                        leagueDataStore[leagueId] = parsedData;
                        driveLog(`Données ${leagueId.toUpperCase()} chargées.`);
                    }
                } catch (e) {
                    console.error(`Erreur parsing ${leagueId}:`, e);
                    leagueDataStore[leagueId] = getDefaultLeagueData(leagueId);
                }
            } else {
                leagueDataStore[leagueId] = getDefaultLeagueData(leagueId);
                if (googleAccessToken && ref.fileId) await saveDataToDrive(leagueId);
            }
        }
    }

    // Charger palmares
    const palmaresFileId = await findOrCreateFile('peluches_palmares_global.json', JSON.stringify({}));
    if (palmaresFileId) {
        const content = await readFileContent(palmaresFileId);
        if (content) {
            try { palmaresData = JSON.parse(content); } catch (e) { palmaresData = {}; }
        }
    }

    // Charger base clubs
    baseClubsData.fileId = await findOrCreateFile(baseClubsData.filename, JSON.stringify({ clubs: {} }));
    if (baseClubsData.fileId) {
        const content = await readFileContent(baseClubsData.fileId);
        if (content) {
            try { baseClubsData = JSON.parse(content); baseClubsData.filename = 'peluches_base_clubs.json'; } catch (e) { baseClubsData = { clubs: {}, fileId: baseClubsData.fileId, filename: 'peluches_base_clubs.json' }; }
        }
    }

    // Charger clubs internationaux LDC
    ldcClubsData.fileId = await findOrCreateFile(ldcClubsData.filename, JSON.stringify({ clubs: {} }));
    if (ldcClubsData.fileId) {
        const ldcClubsContent = await readFileContent(ldcClubsData.fileId);
        if (ldcClubsContent) {
            try {
                const parsed = JSON.parse(ldcClubsContent);
                ldcClubsData.clubs = mergeDefaultLdcClubs(parsed.clubs || {});
                ldcClubsData.selection = parsed.selection || { l1: [], l2: [], l3: [] };
                ldcNationalSelection = ldcClubsData.selection;
                ldcClubsData.filename = 'peluches_ldc_clubs.json';
            } catch (e) { ldcClubsData.clubs = mergeDefaultLdcClubs({}); }
        }
    }

    // Charger CDF
    cdfData.fileId = await findOrCreateFile(cdfData.filename, JSON.stringify({ seasons: [], active_season_id: null }));
    if (cdfData.fileId) {
        const content = await readFileContent(cdfData.fileId);
        if (content) {
            try {
                const parsed = JSON.parse(content);
                cdfData = migrateCompData(parsed, cdfData, 'peluches_cdf_data.json');
                loadCompSeason('cdf', cdfData.active_season_id);
            } catch (e) { cdfData = resetCompData('cdf', cdfData.fileId); }
        }
    }

    // Charger LDC
    ldcData.fileId = await findOrCreateFile(ldcData.filename, JSON.stringify({ seasons: [], active_season_id: null }));
    if (ldcData.fileId) {
        const content = await readFileContent(ldcData.fileId);
        if (content) {
            try {
                const parsed = JSON.parse(content);
                ldcData = migrateCompData(parsed, ldcData, 'peluches_ldc_data.json');
                loadCompSeason('ldc', ldcData.active_season_id);
            } catch (e) { ldcData = resetCompData('ldc', ldcData.fileId); }
        }
    }

    // Charger barrages
    barragesData.fileId = await findOrCreateFile(barragesData.filename, JSON.stringify({ ldc: { team1: null, team2: null, goals1: { home: null, away: null }, goals2: { home: null, away: null }, winner: null } }));
    if (barragesData.fileId) {
        const content = await readFileContent(barragesData.fileId);
        if (content) {
            try {
                const parsed = JSON.parse(content);
                barragesData = { ...barragesData, ...parsed, fileId: barragesData.fileId, filename: 'peluches_barrages_data.json' };
            } catch (e) { barragesData = { ldc: { team1: null, team2: null, goals1: { home: null, away: null }, goals2: { home: null, away: null }, winner: null }, fileId: barragesData.fileId, filename: 'peluches_barrages_data.json' }; }
        }
    }

    // Charger les joueurs
    playersData.fileId = await findOrCreateFile(playersData.filename, JSON.stringify({ players: [], clubs: {} }));
    let playersLoadedFromDrive = false;
    if (playersData.fileId) {
        const playersContent = await readFileContent(playersData.fileId);
        if (playersContent) {
            try { normalisePlayersData(JSON.parse(playersContent)); } catch (e) { normalisePlayersData({}); }
            playersLoadedFromDrive = true;
        }
    }

    // Identité unique des clubs : attribue un clubId stable à chaque club (migration) et
    // reconstruit le registre (nom actuel + anciens noms) pour tracer les entités renommées.
    const identityChanged = ensureClubIdentity();
    rebuildClubRegistry();
    // Harmonisation : réécrit les anciens noms encore présents dans les données stockées
    // (fixtures, classements, coupes, barrages, sélection LDC, palmarès) vers les noms
    // actuels du registre. Une seule passe, idempotente, persistée si des changements.
    const harmonized = harmonizeStoredClubNames();
    if (harmonized) rebuildClubRegistry();

    // Effectif de base (48 joueurs à portrait) : fusion douce avec les joueurs du Drive,
    // sans écraser un joueur déjà enregistré ni son état archivé.
    mergeDefaultPlayers();
    if (playersLoadedFromDrive) {
        const loadedPlayers = playersData.players.filter(player => player.active !== false).length;
        setPlayersSaveStatus(loadedPlayers
            ? `${loadedPlayers} joueur${loadedPlayers > 1 ? 's' : ''} chargé${loadedPlayers > 1 ? 's' : ''} depuis Drive.`
            : 'Aucun joueur enregistré sur Drive pour le moment.', 'ok');
    }
    if ((identityChanged || harmonized) && googleAccessToken) {
        await saveDataToDrive('l1');
        await saveDataToDrive('l2');
        await saveDataToDrive('l3');
        await saveBaseClubsToDrive();
        await saveLDClubsToDrive();
        await savePalmaresToDrive();
        await saveCDFToDrive();
        await saveLDCToDrive();
        await saveBarragesToDrive();
    }

    refreshPlayersTabIfVisible();
    refreshActuTickers();
    driveLog("Toutes les données chargées depuis Drive.");
}

async function saveDataToDrive(leagueId) {
    const leagueData = leagueDataStore[leagueId];
    if (!googleAccessToken || !leagueData || !leagueData.filename) return;
    if (!leagueData.fileId) {
        leagueData.fileId = await findOrCreateFile(leagueData.filename, JSON.stringify(leagueData));
        if (!leagueData.fileId) return;
    }
    const activeSeason = leagueData.seasons?.find(s => s.season_id === leagueData.active_season_id);
    if (activeSeason && leagueId !== 'l3') {
        activeSeason.standings = calculateStandings(getSeasonTeamUniverse(activeSeason), activeSeason.fixtures);
    }
    await updateFileContent(leagueData.fileId, leagueData);
}

async function savePalmaresToDrive() {
    if (!googleAccessToken) return;
    const fileId = await findOrCreateFile('peluches_palmares_global.json', JSON.stringify(palmaresData));
    if (fileId) { palmaresFileId = fileId; await updateFileContent(fileId, palmaresData); showMessage("Palmarès sauvegardé !", 2000); }
}

async function saveBaseClubsToDrive() {
    if (!googleAccessToken) return;
    if (!baseClubsData.fileId) {
        baseClubsData.fileId = await findOrCreateFile(baseClubsData.filename, JSON.stringify(baseClubsData));
    }
    if (baseClubsData.fileId) {
        await updateFileContent(baseClubsData.fileId, baseClubsData);
        showMessage("Historique des clubs sauvegardé !", 2000);
    }
}

async function saveLDClubsToDrive() {
    if (!googleAccessToken) return;
    // Persister clubs internationaux + selection des clubs nationaux dans le meme fichier
    const payload = { clubs: ldcClubsData.clubs, selection: ldcNationalSelection };
    if (!ldcClubsData.fileId) {
        ldcClubsData.fileId = await findOrCreateFile(ldcClubsData.filename, JSON.stringify(payload));
    }
    if (ldcClubsData.fileId) {
        await updateFileContent(ldcClubsData.fileId, payload);
        showMessage("Clubs internationaux LDC sauvegardés !", 2000);
    }
}

async function saveCDFToDrive() {
    if (!googleAccessToken) return;
    syncActiveCompSeason('cdf');
    if (!cdfData.fileId) {
        cdfData.fileId = await findOrCreateFile(cdfData.filename, JSON.stringify(cdfData));
    }
    if (cdfData.fileId) {
        await updateFileContent(cdfData.fileId, cdfData);
        showMessage("CDF sauvegardée !", 2000);
    }
}

async function saveLDCToDrive() {
    if (!googleAccessToken) return;
    syncActiveCompSeason('ldc');
    if (!ldcData.fileId) {
        ldcData.fileId = await findOrCreateFile(ldcData.filename, JSON.stringify(ldcData));
    }
    if (ldcData.fileId) {
        await updateFileContent(ldcData.fileId, ldcData);
        showMessage("LDC sauvegardé !", 2000);
    }
}

async function saveBarragesToDrive() {
    if (!googleAccessToken) return;
    if (!barragesData.fileId) {
        barragesData.fileId = await findOrCreateFile(barragesData.filename, JSON.stringify(barragesData));
    }
    if (barragesData.fileId) {
        await updateFileContent(barragesData.fileId, barragesData);
        showMessage("Barrages sauvegardés !", 2000);
    }
}

function populateSeasonSelector(leagueId) {
    const selector = document.getElementById(`${leagueId}-season-selector`);
    const deleteBtn = document.getElementById(`delete-season-${leagueId}-btn`);
    if (!selector || !leagueDataStore[leagueId]) return;
    selector.innerHTML = '';
    const league = leagueDataStore[leagueId];
    if (league.seasons && league.seasons.length > 0) {
        league.seasons.sort((a, b) => b.season_id - a.season_id);
        league.seasons.forEach(season => {
            const option = document.createElement('option'); option.value = season.season_id;
            option.textContent = season.nom_saison || `Saison ${season.season_id}`;
            if (season.season_id === league.active_season_id) option.selected = true;
            selector.appendChild(option);
        });
        if (deleteBtn) deleteBtn.disabled = !googleAccessToken || league.seasons.length <= 1;
    } else {
        const option = document.createElement('option'); option.textContent = "Aucune saison";
        selector.appendChild(option);
        if (deleteBtn) deleteBtn.disabled = true;
    }
}

function handleSeasonChange(event) {
    const leagueId = event.target.dataset.league;
    const selectedSeasonId = parseInt(event.target.value);
    if (!leagueDataStore[leagueId] || isNaN(selectedSeasonId)) return;
    leagueDataStore[leagueId].active_season_id = selectedSeasonId;
    populateSingleLeagueUI(leagueId);
    if (googleAccessToken) saveDataToDrive(leagueId);
}

function shuffleArray(array) { for (let i = array.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[array[i], array[j]] = [array[j], array[i]]; } }
function generateBergerFixtures(teamNamesInput) {
    let teams = [...teamNamesInput]; if (teams.length === 0) return [];
    const isOdd = teams.length % 2 !== 0; if (isOdd) teams.push("BYE");
    const numTeams = teams.length; const numRounds = numTeams - 1; const matchesPerRound = numTeams / 2; const rounds = [];
    for (let r = 0; r < numRounds; r++) {
        const currentRoundMatches = [];
        for (let i = 0; i < matchesPerRound; i++) {
            const home = teams[i]; const away = teams[numTeams - 1 - i];
            if (home !== "BYE" && away !== "BYE") {
                if (r % 2 === 0 || i > 0) currentRoundMatches.push({ home, away, scoreHome: null, scoreAway: null });
                else currentRoundMatches.push({ home: away, away: home, scoreHome: null, scoreAway: null });
            }
        }
        rounds.push(currentRoundMatches);
        const last = teams.pop(); teams.splice(1, 0, last);
    }
    return rounds;
}
function generateFullSeasonFixtures(teamNames) { if (teamNames.length < 2) return []; const firstHalf = generateBergerFixtures(teamNames); const secondHalf = firstHalf.map(round => round.map(match => ({ home: match.away, away: match.home, scoreHome: null, scoreAway: null }))); return [...firstHalf, ...secondHalf]; }

function calculateStandings(teamsInfo, fixturesData) {
    const standings = {};
    if (!teamsInfo || typeof teamsInfo !== 'object') { console.error("teamsInfo est invalide"); return standings; }
    Object.keys(teamsInfo).forEach(name => { standings[name] = { points: 0, matchs: 0, bp: 0, bc: 0, diff: 0 }; });
    (fixturesData || []).forEach(round => {
        (round || []).forEach(match => {
            if (match && typeof match.scoreHome === 'number' && typeof match.scoreAway === 'number' && standings[match.home] && standings[match.away]) {
                const home = standings[match.home]; const away = standings[match.away];
                home.matchs++; away.matchs++; home.bp += match.scoreHome; home.bc += match.scoreAway; away.bp += match.scoreAway; away.bc += match.scoreHome;
                if (match.scoreHome > match.scoreAway) home.points += 3; else if (match.scoreAway > match.scoreHome) away.points += 3; else { home.points += 1; away.points += 1; }
            }
        });
    });
    Object.values(standings).forEach(team => team.diff = team.bp - team.bc);
    return standings;
}

// Construit la liste des clubs d'une saison à partir de SES propres données
// (fixtures + classement stocké), et non de l'effectif actuel de la ligue.
// Permet de préserver les clubs changés/échangés entre saisons dans les
// classements historiques.
function getSeasonTeamUniverse(season) {
    const names = new Set();
    let hasFixtures = false;
    (season?.fixtures || []).forEach(round => {
        (round || []).forEach(match => {
            if (!match) return;
            hasFixtures = true;
            if (match.home) names.add(match.home);
            if (match.away) names.add(match.away);
        });
    });
    // Conserve aussi les clubs déjà présents au classement (sauf "fantômes" à 0
    // match apparus suite à d'anciens recalculs basés sur l'effectif actuel)
    Object.keys(season?.standings || {}).forEach(name => {
        const st = season.standings[name];
        if (!hasFixtures || (st && (st.matchs > 0 || st.points > 0))) names.add(name);
    });
    const teamsInfo = {};
    names.forEach(n => teamsInfo[n] = {});
    return teamsInfo;
}

// Tri commun des classements (points, différence, buts pour, puis nom).
function sortStandingsEntries(standings) {
    return Object.entries(standings || {})
        .filter(([name, data]) => name !== 'BYE' && data)
        .sort(([nameA, a], [nameB, b]) => {
            if (b.points !== a.points) return b.points - a.points;
            if (b.diff !== a.diff) return b.diff - a.diff;
            if (b.bp !== a.bp) return b.bp - a.bp;
            return String(nameA).localeCompare(String(nameB), 'fr');
        });
}

// Forme d'un club : matchs terminés dans l'ordre chronologique, 5 derniers conservés.
// Le résultat est V (victoire), N (nul) ou D (défaite) du point de vue du club.
function getTeamForm(season, teamName, limit = 5) {
    const isScore = value => typeof value === 'number' && Number.isFinite(value);
    const games = [];
    (season?.fixtures || []).forEach((round, roundIndex) => {
        (round || []).forEach((match, matchIndex) => {
            if (!match || !isScore(match.scoreHome) || !isScore(match.scoreAway)) return;
            if (match.home !== teamName && match.away !== teamName) return;
            const isHome = match.home === teamName;
            const goalsFor = isHome ? match.scoreHome : match.scoreAway;
            const goalsAgainst = isHome ? match.scoreAway : match.scoreHome;
            games.push({
                roundIndex, matchIndex, isHome,
                opponent: isHome ? match.away : match.home,
                goalsFor, goalsAgainst,
                result: goalsFor > goalsAgainst ? 'V' : (goalsFor < goalsAgainst ? 'D' : 'N')
            });
        });
    });
    games.sort((a, b) => a.roundIndex - b.roundIndex || a.matchIndex - b.matchIndex);
    let streak = 0;
    let streakResult = null;
    for (let i = games.length - 1; i >= 0; i--) {
        if (streakResult === null) { streakResult = games[i].result; streak = 1; }
        else if (games[i].result === streakResult) streak++;
        else break;
    }
    return { games: games.slice(-Math.max(1, limit)), streak, streakResult };
}

// Classement courant + variation par rapport au début de la dernière journée jouée.
// Permet d'afficher les flèches même quand la journée en cours n'est pas terminée.
function getStandingsInsights(leagueId, seasonId) {
    const league = leagueDataStore[leagueId];
    const season = (league?.seasons || []).find(s => Number(s.season_id) === Number(seasonId));
    if (!season) return null;
    const fixtures = season.fixtures || [];
    const universe = getSeasonTeamUniverse(season);
    const current = sortStandingsEntries(calculateStandings(universe, fixtures));
    const currentRanks = new Map(current.map(([name], index) => [name, index + 1]));

    let lastRoundWithResult = -1;
    for (let i = fixtures.length - 1; i >= 0; i--) {
        const hasResult = (fixtures[i] || []).some(match => match &&
            typeof match.scoreHome === 'number' && typeof match.scoreAway === 'number');
        if (hasResult) { lastRoundWithResult = i; break; }
    }

    const previousRanks = new Map();
    if (lastRoundWithResult >= 0) {
        const previousFixtures = fixtures.map((round, index) => index === lastRoundWithResult
            ? (round || []).map(match => match ? Object.assign({}, match, { scoreHome: null, scoreAway: null }) : match)
            : round);
        sortStandingsEntries(calculateStandings(universe, previousFixtures))
            .forEach(([name], index) => previousRanks.set(name, index + 1));
    }

    const movement = {};
    const form = {};
    current.forEach(([name]) => {
        const previous = previousRanks.get(name);
        movement[name] = previous ? previous - currentRanks.get(name) : 0;
        form[name] = getTeamForm(season, name, 5);
    });
    return { season, current, movement, form, lastRoundWithResult };
}

function escapeStandingsHTML(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function buildFormGuideHTML(formInfo) {
    if (!formInfo || !Array.isArray(formInfo.games) || formInfo.games.length === 0) {
        return '<span class="form-empty" aria-label="Aucun match joué">—</span>';
    }
    const labels = { V: 'Victoire', N: 'Nul', D: 'Défaite' };
    const pills = formInfo.games.map(game => {
        const title = `J${game.roundIndex + 1} · ${game.goalsFor}-${game.goalsAgainst} contre ${game.opponent}`;
        return `<span class="form-pill form-pill--${game.result.toLowerCase()}" title="${escapeStandingsHTML(title)}" aria-label="${labels[game.result]} ${game.goalsFor}-${game.goalsAgainst} contre ${escapeStandingsHTML(game.opponent)}">${game.result}</span>`;
    }).join('');
    const streak = formInfo.streak >= 2
        ? `<span class="form-streak" title="Série en cours">${formInfo.streak}${formInfo.streakResult}</span>`
        : '';
    return `<div class="form-guide">${pills}${streak}</div>`;
}

// Logo d'un club dans le contexte d'une SAISON : priorité à l'override local de la saison
// (season.logos, clé = nom stocké OU nom affiché), sinon logo global du club.
function resolveSeasonLogo(seasonLogos, storedName, displayName) {
    if (seasonLogos) {
        if (seasonLogos[storedName]) return resolveLogoUrl(seasonLogos[storedName], displayName);
        if (seasonLogos[displayName]) return resolveLogoUrl(seasonLogos[displayName], displayName);
    }
    return getClubLogo(displayName);
}

// Journée « en cours » : la première dont tous les résultats ne sont pas saisis.
function findActiveRound(fixturesData) {
    const isEmpty = value => value === null || value === undefined || value === '';
    const rounds = fixturesData || [];
    for (let i = 0; i < rounds.length; i++) {
        const pending = (rounds[i] || []).some(match => match && (isEmpty(match.scoreHome) || isEmpty(match.scoreAway)));
        if (pending) return i;
    }
    return Math.max(0, rounds.length - 1);
}

function getFixtureStatus(match, roundIndex, activeRound) {
    const isEmpty = value => value === null || value === undefined || value === '';
    if (!isEmpty(match.scoreHome) && !isEmpty(match.scoreAway)) return 'done';
    return roundIndex === activeRound ? 'live' : 'upcoming';
}

function buildFixtureStatusHTML(status) {
    if (status === 'live') return '<span class="fixture-status fixture-status--live"><span class="fixture-status__dot" aria-hidden="true"></span>En cours</span>';
    if (status === 'done') return '<span class="fixture-status fixture-status--done">Terminé</span>';
    return '<span class="fixture-status fixture-status--upcoming">À venir</span>';
}

function populateFixturesDOM(fixturesBodyId, fixturesData, teamsInfo, leagueId, seasonLogos) {
    const fixturesBody = document.getElementById(fixturesBodyId); if (!fixturesBody) return; fixturesBody.innerHTML = '';
    const matchesPerDay = (teamsInfo && Math.floor(Object.keys(teamsInfo).length / 2)) || 3;
    const activeRound = findActiveRound(fixturesData);
    (fixturesData || []).forEach((round, index) => {
        const row = document.createElement('tr');
        row.className = index === activeRound ? 'is-active-round' : '';
        let roundHtml = `<td><span class="fixture-day">J.${index + 1}</span></td>`;
        (round || []).forEach((match, matchIdx) => {
            if (!match) { roundHtml += '<td class="fixture-empty">-</td>'; return; }
            const scoreHomeInputId = `${leagueId}-r${index}-m${matchIdx}-h`; const scoreAwayInputId = `${leagueId}-r${index}-m${matchIdx}-a`;
            const scoreHomeVal = match.scoreHome !== null ? match.scoreHome : ''; const scoreAwayVal = match.scoreAway !== null ? match.scoreAway : '';
            // Resolution d'identite : les fixtures stockent le nom de l'epoque ; on affiche
            // le nom actuel du club via le registre (anciens noms -> nom courant).
            const displayHome = resolveCurrentClubName(match.home);
            const displayAway = resolveCurrentClubName(match.away);
            const status = getFixtureStatus(match, index, activeRound);
            const homeShot = leagueId === 'ldc' ? getClubTribune(displayHome) : null;
            const shotAttr = homeShot ? ` style="--fixture-shot:url('${homeShot.card}')"` : '';
            roundHtml += `<td><div class="fixture-match${homeShot ? ' fixture-match--shot' : ''}"${shotAttr}><div class="fixture-line"><div class="fixture-team home"><span>${displayHome}</span><img src="${resolveSeasonLogo(seasonLogos, match.home, displayHome)}" alt="${displayHome}" class="team-logo team-logo--club" style="--club-color:${clubColorFor(displayHome)}"></div><div class="fixture-score-inputs"><input type="number" class="fixture-score-input" id="${scoreHomeInputId}" value="${scoreHomeVal}" min="0" data-round="${index}" data-matchidx="${matchIdx}" data-team="home" data-league="${leagueId}" aria-label="Score de ${escapeStandingsHTML(displayHome)} contre ${escapeStandingsHTML(displayAway)}, domicile"><span class="vs-separator">-</span><input type="number" class="fixture-score-input" id="${scoreAwayInputId}" value="${scoreAwayVal}" min="0" data-round="${index}" data-matchidx="${matchIdx}" data-team="away" data-league="${leagueId}" aria-label="Score de ${escapeStandingsHTML(displayHome)} contre ${escapeStandingsHTML(displayAway)}, extérieur"></div><div class="fixture-team away"><img src="${resolveSeasonLogo(seasonLogos, match.away, displayAway)}" alt="${displayAway}" class="team-logo team-logo--club" style="--club-color:${clubColorFor(displayAway)}"><span>${displayAway}</span></div></div>${buildFixtureStatusHTML(status)}</div></td>`;
        });
        for (let i = (round || []).length; i < matchesPerDay; i++) roundHtml += '<td class="fixture-empty">-</td>';
        row.innerHTML = roundHtml; fixturesBody.appendChild(row);
    });
    document.querySelectorAll(`#${fixturesBodyId} .fixture-score-input`).forEach(input => input.addEventListener('change', handleScoreChange));
}

function populateStandingsDOM(standingsBodyId, calculatedStandings, teamsForLogos, seasonLogos, leagueId, seasonId) {
    const standingsBody = document.getElementById(standingsBodyId); if (!standingsBody) return; standingsBody.innerHTML = '';
    if (!calculatedStandings || Object.keys(calculatedStandings).length === 0) { standingsBody.innerHTML = '<tr><td colspan="8">Aucune donnée de classement.</td></tr>'; return; }
    const insights = leagueId && seasonId ? getStandingsInsights(leagueId, seasonId) : null;
    const sortedTeams = sortStandingsEntries(calculatedStandings);
    sortedTeams.forEach(([teamName, teamData], index) => {
        if (teamName === "BYE") return;
        const displayName = resolveCurrentClubName(teamName);
        const row = document.createElement('tr');
        const logoSrc = resolveSeasonLogo(seasonLogos, teamName, displayName);
        const movement = insights?.movement?.[teamName] || 0;
        const movementHTML = movement === 0 ? ''
            : `<span class="rank-delta ${movement > 0 ? 'is-up' : 'is-down'}" title="${movement > 0 ? '+' : ''}${movement} place${Math.abs(movement) > 1 ? 's' : ''} depuis la dernière journée" aria-label="${movement > 0 ? 'Gagne' : 'Perd'} ${Math.abs(movement)} place${Math.abs(movement) > 1 ? 's' : ''}">${movement > 0 ? '▲' : '▼'}</span>`;
        const formHTML = buildFormGuideHTML(insights?.form?.[teamName]);
        row.innerHTML = `<td class="rank-cell">${index + 1}${movementHTML}</td><td class="team-info"><img src="${logoSrc}" alt="${displayName}" class="team-logo"><span>${displayName}</span></td><td>${teamData.points}</td><td>${teamData.matchs}</td><td>${teamData.bp}</td><td>${teamData.bc}</td><td>${teamData.diff >= 0 ? '+' : ''}${teamData.diff}</td><td class="form-cell">${formHTML}</td>`;
        // Clic droit sur un club du classement : changer son logo — si la saison affichée
        // n'est pas la saison actuelle, la modification restera locale à CETTE saison.
        if (leagueId) {
            const infoCell = row.querySelector('.team-info');
            if (infoCell) {
                infoCell.style.cursor = 'context-menu';
                infoCell.title = 'Clic droit : changer le logo (saison affichée)';
                infoCell.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openLogoModal(displayName, leagueId, seasonId, teamName);
                });
            }
        }
        standingsBody.appendChild(row);
    });
}

// ==================== VISUELS DE TRIBUNE PAR CLUB ====================
// Chaque club parodié dispose de son stade : la photo est posée sur sa carte, dans la
// ligue où il évolue (et dans le panneau LDC pour les clubs internationaux).
const CLUB_TRIBUNE_SHOTS = {
    'Valenciennes FC': 'stade-vafc',
    'VAFC': 'stade-vafc',
    'Toulours FC': 'foule-toulours',
    'PSG Peluches': 'tifo-psg',
    'PSG': 'tifo-psg',
    'Paris SG': 'tifo-psg',
    'Paris SG Peluches': 'tifo-psg',
    'Paris Saint-Germain': 'tifo-psg',
    'Olympique Ours': 'foule-olympique-ours',
    "Olympique d'Ours": 'foule-olympique-ours',
    'AS Carrotes': 'foule-orange-blanc',
    'AS Saint-Ettours': 'stade-saint-ettours',
    'Patapouf FC': 'tifo-patapouf',
    'Tours FC': 'foule-tours',
    'FC Poussins': 'tifo-poussins',
    'Clermandala 63': 'foule-clermandala',
    'Clermandala FC': 'foule-clermandala',
    'Oursons FC': 'stade-oursons',
    'FC Doudou': 'tifo-doudou',
    'AS Doudou Club': 'tifo-doudou',
    'Real Madrours': 'stade-madrours',
    'Real de Madrours': 'stade-madrours',
    'Dourstmund': 'tifo-dourstmund',
    'PopoGlimt': 'tribune-popolglimt',
    'Liverpours': 'tifo-peluches'
};

// Un club renommé garde son logo : la bannière doit suivre le logo, pas seulement le nom.
// Cela évite qu'un « Peluche SG » renommé depuis Olympique Ours récupère le tifo du PSG.
const CLUB_TRIBUNE_LOGO_SHOTS = {
    'vafc.webp': 'stade-vafc',
    'tfc.webp': 'foule-toulours',
    'psg.webp': 'tifo-psg',
    'oo.webp': 'foule-olympique-ours',
    'ascl.webp': 'foule-orange-blanc',
    'asset.webp': 'stade-saint-ettours',
    'patapouf.webp': 'tifo-patapouf',
    'tours.webp': 'foule-tours',
    'clermandala.webp': 'foule-clermandala',
    'fcp.webp': 'tifo-poussins'
};
const CLUB_TRIBUNE_NAME_ALIASES = {
    'Peluche SG': 'tifo-psg',
    'Peluche PSG': 'tifo-psg',
    'Peluche Paris SG': 'tifo-psg',
    'Peluche Saint-Germain': 'tifo-psg',
    'Peluche St-Germain': 'tifo-psg'
};

// Clé de comparaison tolérante : accents, casse, ponctuation et mots de club ignorés.
function normaliseClubKey(name) {
    return String(name || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\b(fc|cf|sc|as|us|club|football)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const CLUB_TRIBUNE_INDEX = (() => {
    const index = {};
    Object.entries(CLUB_TRIBUNE_SHOTS).forEach(([name, slug]) => {
        const key = normaliseClubKey(name);
        if (key && !index[key]) index[key] = slug;
    });
    return index;
})();

function getClubTribune(clubName) {
    const nameSlug = CLUB_TRIBUNE_SHOTS[clubName] || CLUB_TRIBUNE_INDEX[normaliseClubKey(clubName)];
    const logoSlug = CLUB_TRIBUNE_LOGO_SHOTS[getClubRawLogo(clubName)];
    const slug = nameSlug || logoSlug || CLUB_TRIBUNE_NAME_ALIASES[clubName];
    return slug ? { card: `${slug}-card.webp`, full: `${slug}.webp` } : null;
}

function populateTeamsGridDOM(teamsGridId, teamsData) {
    const teamsGrid = document.getElementById(teamsGridId); if (!teamsGrid) return; teamsGrid.innerHTML = '';
    if (!teamsData) return;
    Object.entries(teamsData).forEach(([teamName, teamData]) => {
        if (teamName === "BYE") return;
        const teamCard = document.createElement('div');
        const logoSrc = resolveLogoUrl(teamData?.logo, teamName);
        const tribune = getClubTribune(teamName);
        teamCard.className = tribune ? 'team-card has-photo' : 'team-card';
        const shotHtml = tribune
            ? `<figure class="team-card__shot has-photo">
                    <span class="team-card__clip">
                        <img class="team-card__shot-img" src="${tribune.card}" srcset="${tribune.card} 760w, ${tribune.full} 1600w"
                            sizes="(max-width: 640px) 92vw, 300px" width="760" height="428" loading="lazy" decoding="async"
                            alt="Tribune de ${teamName}">
                    </span>
                    <img class="team-card__crest" src="${logoSrc}" alt="${teamName}" onerror="this.onerror=null;this.src='embleme-peluche.svg'">
                </figure>`
            : `<figure class="team-card__shot team-card__shot--empty">
                    <img class="team-card__crest" src="${logoSrc}" alt="${teamName}" onerror="this.onerror=null;this.src='embleme-peluche.svg'">
                </figure>`;
        teamCard.innerHTML = `${shotHtml}<div class="team-card__body"><h4>${teamName}</h4>${getClubAliasBadgeHTML(teamName)}${getClubTrophiesHTML(teamName)}</div>`;

        // Poubelle de suppression uniquement pour les clubs de L3
        if (teamsGridId.includes('l3')) {
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-club-btn';
            deleteBtn.title = `Supprimer ${teamName} de la L3`;
            deleteBtn.innerHTML = '<i class="fas fa-trash-alt"></i>';
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                window.deleteClubFromL3(teamName);
            });
            deleteBtn.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
            teamCard.appendChild(deleteBtn);
        }

        const cardLeagueId = teamsGridId.includes('l2') ? 'l2' : (teamsGridId.includes('l3') ? 'l3' : 'l1');
        teamCard.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            openLogoModal(teamName, cardLeagueId);
        });
        teamCard.addEventListener('click', (event) => {
            if (event.target.closest('.delete-club-btn')) return;
            openClubProfile(teamName, cardLeagueId);
        });
        teamCard.tabIndex = 0;
        teamCard.setAttribute('role', 'button');
        teamCard.setAttribute('aria-label', `Ouvrir la fiche de ${teamName}`);
        teamCard.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            openClubProfile(teamName, cardLeagueId);
        });

        teamsGrid.appendChild(teamCard);
    });
}

function handleScoreChange(event) {
    const input = event.target; const roundIndex = parseInt(input.dataset.round); const matchIndex = parseInt(input.dataset.matchidx);
    const teamType = input.dataset.team; const leagueId = input.dataset.league; let score = input.value === '' ? null : parseInt(input.value);
    let league = leagueDataStore[leagueId]; if (!league) return;
    const activeSeason = league.seasons?.find(s => s.season_id === league.active_season_id);
    if (!activeSeason || !activeSeason.fixtures || !activeSeason.fixtures[roundIndex] || !activeSeason.fixtures[roundIndex][matchIndex]) return;
    if (score !== null && (isNaN(score) || score < 0)) { input.value = activeSeason.fixtures[roundIndex][matchIndex][teamType === 'home' ? 'scoreHome' : 'scoreAway'] || ''; return; }
    if (teamType === 'home') activeSeason.fixtures[roundIndex][matchIndex].scoreHome = score; else activeSeason.fixtures[roundIndex][matchIndex].scoreAway = score;
    activeSeason.standings = calculateStandings(getSeasonTeamUniverse(activeSeason), activeSeason.fixtures);
    freezeMatchScorers(leagueId, activeSeason.fixtures[roundIndex][matchIndex], activeSeason.season_id, roundIndex, matchIndex);
    playerStatsVersion++;
    refreshPlayersTabIfVisible();
    refreshActuTickers();
    if (document.getElementById(initialLeagueData[leagueId]?.standingsBodyId)) populateStandingsDOM(initialLeagueData[leagueId].standingsBodyId, activeSeason.standings, league.teams, activeSeason.logos || {}, leagueId, activeSeason.season_id);
    syncMatchdayFromMatch(leagueId, roundIndex, matchIndex);
}

function createNewSeason(leagueId) {
    const league = leagueDataStore[leagueId]; if (!league || !league.teams) return;
    const newSeasonId = league.seasons.length > 0 ? Math.max(...league.seasons.map(s => s.season_id)) + 1 : 1;
    const newSeasonName = `Saison ${newSeasonId}`;
    let teamNames = Object.keys(league.teams); shuffleArray(teamNames);
    let newFixtures = generateFullSeasonFixtures(teamNames);

    league.seasons.push({ season_id: newSeasonId, nom_saison: newSeasonName, fixtures: newFixtures, standings: calculateStandings(league.teams, newFixtures) });
    league.active_season_id = newSeasonId;

    populateSeasonSelector(leagueId); populateSingleLeagueUI(leagueId);
    showMessage(`Nouvelle saison "${newSeasonName}" créée pour ${leagueId.toUpperCase()}!`, 2500);
    if (googleAccessToken) saveDataToDrive(leagueId);
}

function deleteSelectedSeason(leagueId) {
    const league = leagueDataStore[leagueId];
    if (!league || !league.seasons || league.seasons.length <= 1) { showMessage("Impossible de supprimer la dernière saison.", 3000, true); return; }
    const selector = document.getElementById(`${leagueId}-season-selector`);
    const seasonIdToDelete = parseInt(selector.value);
    const seasonNameToDelete = league.seasons.find(s => s.season_id === seasonIdToDelete)?.nom_saison || `Saison ${seasonIdToDelete}`;
    if (confirm(`Êtes-vous sûr de vouloir supprimer la "${seasonNameToDelete}" ?`)) {
        league.seasons = league.seasons.filter(s => s.season_id !== seasonIdToDelete);
        if (league.active_season_id === seasonIdToDelete) league.active_season_id = league.seasons.length > 0 ? league.seasons[league.seasons.length - 1].season_id : null;
        populateSeasonSelector(leagueId); populateSingleLeagueUI(leagueId);
        showMessage("Saison supprimée.", 2000); if (googleAccessToken) saveDataToDrive(leagueId);
    }
}

// ==================== SAISIE RAPIDE DE JOURNÉE ====================
function hasCompleteMatchScore(match) {
    const valid = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
    return !!match && valid(match.scoreHome) && valid(match.scoreAway);
}

const matchdayRoundState = {};

function getMatchdayStateKey(leagueId) {
    const season = getActiveLeagueSeason(leagueId);
    return season ? `${leagueId}:${season.season_id}` : null;
}

function getMatchdayContext(leagueId, roundOverride = null) {
    const season = getActiveLeagueSeason(leagueId);
    if (!season || !Array.isArray(season.fixtures) || season.fixtures.length === 0) return null;
    const activeRound = findActiveRound(season.fixtures);
    const roundIndex = roundOverride === null || roundOverride === undefined
        ? activeRound
        : Math.max(0, Math.min(season.fixtures.length - 1, Number(roundOverride)));
    const matches = season.fixtures[roundIndex] || [];
    const total = matches.filter(Boolean).length;
    const filled = matches.filter(match => match && hasCompleteMatchScore(match)).length;
    const seasonComplete = season.fixtures.every(round => (round || []).every(match => !match || hasCompleteMatchScore(match)));
    return { season, roundIndex, activeRound, matches, total, filled, complete: total > 0 && filled === total, seasonComplete };
}

function matchdayInput(leagueId, roundIndex, matchIndex, team) {
    return document.querySelector(`#${leagueId}-matchday-entry .matchday-score-input[data-round="${roundIndex}"][data-matchidx="${matchIndex}"][data-team="${team}"]`);
}

function updateMatchdayProgress(leagueId) {
    const entry = document.getElementById(`${leagueId}-matchday-entry`);
    const key = getMatchdayStateKey(leagueId);
    const context = key ? getMatchdayContext(leagueId, matchdayRoundState[key]) : null;
    if (!entry || !context) return;
    let filled = 0;
    context.matches.forEach((match, matchIndex) => {
        if (!match) return;
        const home = matchdayInput(leagueId, context.roundIndex, matchIndex, 'home');
        const away = matchdayInput(leagueId, context.roundIndex, matchIndex, 'away');
        const valid = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
        if (home && away && valid(home.value) && valid(away.value)) filled++;
    });
    const progress = entry.querySelector('[data-matchday-progress]');
    if (progress) progress.textContent = `${filled}/${context.total}`;
    const button = entry.querySelector('[data-matchday-validate]');
    if (button) {
        button.disabled = filled !== context.total || context.total === 0;
        button.textContent = context.seasonComplete ? 'Sauvegarder la saison' : 'Valider la journée';
    }
}

function syncMatchdayFromMatch(leagueId, roundIndex, matchIndex) {
    const key = getMatchdayStateKey(leagueId);
    const context = key ? getMatchdayContext(leagueId, matchdayRoundState[key]) : null;
    if (!context || context.roundIndex !== roundIndex) return;
    const match = context.matches[matchIndex];
    if (!match) return;
    ['home', 'away'].forEach(team => {
        const input = matchdayInput(leagueId, roundIndex, matchIndex, team);
        if (input) input.value = match[team === 'home' ? 'scoreHome' : 'scoreAway'] ?? '';
    });
    updateMatchdayProgress(leagueId);
}

function syncFixtureFromMatchday(leagueId, roundIndex, matchIndex, team, value) {
    const input = document.getElementById(`${leagueId}-r${roundIndex}-m${matchIndex}-${team === 'home' ? 'h' : 'a'}`);
    if (input) input.value = value;
}

function renderMatchdayEntry(leagueId) {
    const entry = document.getElementById(`${leagueId}-matchday-entry`);
    if (!entry) return;
    const key = getMatchdayStateKey(leagueId);
    if (!key) { entry.innerHTML = ''; return; }
    if (matchdayRoundState[key] === null || matchdayRoundState[key] === undefined) {
        matchdayRoundState[key] = getMatchdayContext(leagueId)?.activeRound ?? 0;
    }
    const context = getMatchdayContext(leagueId, matchdayRoundState[key]);
    if (!context || !context.total) {
        entry.innerHTML = '';
        return;
    }
    matchdayRoundState[key] = context.roundIndex;
    const seasonLogos = context.season.logos || {};
    const cards = context.matches.map((match, matchIndex) => {
        if (!match) return '';
        const homeDisplay = resolveCurrentClubName(match.home);
        const awayDisplay = resolveCurrentClubName(match.away);
        const homeLogo = resolveSeasonLogo(seasonLogos, match.home, homeDisplay);
        const awayLogo = resolveSeasonLogo(seasonLogos, match.away, awayDisplay);
        return `<div class="matchday-card">
            <div class="matchday-team"><span>${escapeStandingsHTML(homeDisplay)}</span><img class="matchday-team__logo" src="${homeLogo}" alt="" style="--club-color:${clubColorFor(homeDisplay)}"></div>
            <div class="matchday-score">
                <input class="matchday-score-input" type="number" min="0" max="99" inputmode="numeric" value="${match.scoreHome ?? ''}" data-round="${context.roundIndex}" data-matchidx="${matchIndex}" data-team="home" data-league="${leagueId}" aria-label="Score de ${escapeStandingsHTML(homeDisplay)} contre ${escapeStandingsHTML(awayDisplay)}, domicile">
                <span aria-hidden="true">–</span>
                <input class="matchday-score-input" type="number" min="0" max="99" inputmode="numeric" value="${match.scoreAway ?? ''}" data-round="${context.roundIndex}" data-matchidx="${matchIndex}" data-team="away" data-league="${leagueId}" aria-label="Score de ${escapeStandingsHTML(homeDisplay)} contre ${escapeStandingsHTML(awayDisplay)}, extérieur">
            </div>
            <div class="matchday-team"><span>${escapeStandingsHTML(awayDisplay)}</span><img class="matchday-team__logo" src="${awayLogo}" alt="" style="--club-color:${clubColorFor(awayDisplay)}"></div>
        </div>`;
    }).join('');
    entry.innerHTML = `<div class="matchday-entry__head">
        <div><span class="matchday-entry__kicker">Saisie rapide</span><h3 class="matchday-entry__title">Journée ${context.roundIndex + 1}</h3></div>
        <span class="matchday-entry__progress" data-matchday-progress>${context.filled}/${context.total}</span>
    </div>
    <div class="matchday-grid">${cards}</div>
    <div class="matchday-entry__footer">
        <p class="matchday-entry__hint">Entrée passe au champ suivant. Validez quand tous les scores sont saisis.</p>
        <button class="btn btn-success matchday-entry__validate" type="button" data-matchday-validate ${context.complete ? '' : 'disabled'}>Valider la journée</button>
    </div>`;
    entry.onchange = event => {
        if (event.target.classList.contains('matchday-score-input')) handleMatchdayScoreChange(event);
    };
    entry.oninput = event => {
        if (event.target.classList.contains('matchday-score-input')) updateMatchdayProgress(leagueId);
    };
    entry.onkeydown = handleMatchdayKeydown;
    entry.onclick = event => {
        if (event.target.closest('[data-matchday-validate]')) validateMatchday(leagueId);
    };
    updateMatchdayProgress(leagueId);
}

function handleMatchdayScoreChange(event) {
    const input = event.target;
    if (!input.classList.contains('matchday-score-input')) return;
    const leagueId = input.dataset.league;
    handleScoreChange(event);
    syncFixtureFromMatchday(leagueId, Number(input.dataset.round), Number(input.dataset.matchidx), input.dataset.team, input.value);
    updateMatchdayProgress(leagueId);
}

function handleMatchdayKeydown(event) {
    if (event.key !== 'Enter') return;
    const entry = event.currentTarget;
    const inputs = [...entry.querySelectorAll('.matchday-score-input')];
    const index = inputs.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    if (inputs[index + 1]) {
        inputs[index + 1].focus();
        inputs[index + 1].select();
    } else {
        entry.querySelector('[data-matchday-validate]')?.focus();
    }
}

function validateMatchday(leagueId) {
    const key = getMatchdayStateKey(leagueId);
    const context = key ? getMatchdayContext(leagueId, matchdayRoundState[key]) : null;
    if (!context || !context.complete) {
        showMessage('Complétez tous les scores de la journée avant de la valider.', 3000, true);
        return;
    }
    const validatedRound = context.roundIndex + 1;
    if (context.roundIndex + 1 < context.season.fixtures.length) {
        matchdayRoundState[key] = context.roundIndex + 1;
    }
    if (googleAccessToken) saveDataToDrive(leagueId);
    populateSingleLeagueUI(leagueId);
    const next = getMatchdayContext(leagueId, matchdayRoundState[key]);
    document.getElementById(`${leagueId}-matchday-entry`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    showMessage(next?.seasonComplete ? 'Saison complète : tous les scores sont saisis.' : `Journée ${validatedRound} validée.`, 3000);
}

function populateSingleLeagueUI(leagueId) {
    const league = leagueDataStore[leagueId]; if (!league) return;
    const refIds = initialLeagueData[leagueId];
    if (!refIds) return;

    if (leagueId === 'l3') {
        populateTeamsGridDOM(refIds.teamsGridId, league.clubs);
        initRoulette();
        return;
    }

    const activeSeason = league.seasons?.find(s => s.season_id === league.active_season_id);
    const fixturesBody = document.getElementById(refIds.fixtureBodyId);
    const standingsBody = document.getElementById(refIds.standingsBodyId);

    if (activeSeason) {
        // Recalcule le classement de la saison affichée à partir de SES propres fixtures
        // (et non de l'effectif actuel) : les clubs d'anciennes saisons gardent ainsi
        // leur nom, leur logo et leurs statistiques au classement.
        activeSeason.standings = calculateStandings(getSeasonTeamUniverse(activeSeason), activeSeason.fixtures);
        const seasonLogos = activeSeason.logos || {};
        if (fixturesBody) populateFixturesDOM(refIds.fixtureBodyId, activeSeason.fixtures, league.teams, leagueId, seasonLogos);
        if (standingsBody) populateStandingsDOM(refIds.standingsBodyId, activeSeason.standings, league.teams, seasonLogos, leagueId, activeSeason.season_id);
        renderMatchdayEntry(leagueId);
        renderStandingsChart(leagueId);
    } else {
        if (fixturesBody) fixturesBody.innerHTML = '<tr><td colspan="4">Sélectionnez ou créez une saison.</td></tr>';
        if (standingsBody) standingsBody.innerHTML = '<tr><td colspan="8">Sélectionnez ou créez une saison.</td></tr>';
        const matchday = document.getElementById(`${leagueId}-matchday-entry`);
        if (matchday) matchday.innerHTML = '';
        const chart = document.getElementById(`${leagueId}-standings-chart`);
        if (chart) chart.innerHTML = '';
    }
    if (league.teams) populateTeamsGridDOM(refIds.teamsGridId, league.teams);
    populateSeasonSelector(leagueId);
    const deleteBtn = document.getElementById(`delete-season-${leagueId}-btn`);
    if (deleteBtn) deleteBtn.disabled = !googleAccessToken || !league.seasons || league.seasons.length <= 1;
}

function populateAllLeaguesUI() {
    for (const leagueId in leagueDataStore) {
        populateSingleLeagueUI(leagueId);
    }
}

// ==================== ASSISTANT DE FIN DE SAISON ====================
let currentSeasonAssistantLeague = null;

function getActiveLeagueSeason(leagueId) {
    const league = leagueDataStore[leagueId];
    if (!league?.seasons?.length) return null;
    return league.seasons.find(season => Number(season.season_id) === Number(league.active_season_id)) || null;
}

function getLeagueMissingScores(leagueId) {
    const season = getActiveLeagueSeason(leagueId);
    const missing = [];
    (season?.fixtures || []).forEach((round, roundIndex) => {
        (round || []).forEach((match, matchIndex) => {
            if (!match?.home || !match?.away) return;
            const hasHome = match.scoreHome !== null && match.scoreHome !== undefined && match.scoreHome !== '' && Number.isFinite(Number(match.scoreHome));
            const hasAway = match.scoreAway !== null && match.scoreAway !== undefined && match.scoreAway !== '' && Number.isFinite(Number(match.scoreAway));
            if (!hasHome || !hasAway) {
                missing.push({ round: roundIndex + 1, match: matchIndex + 1, home: match.home, away: match.away });
            }
        });
    });
    return missing;
}

function getActiveLeagueStandings(leagueId) {
    const season = getActiveLeagueSeason(leagueId);
    if (!season) return [];
    return sortStandingsEntries(calculateStandings(getSeasonTeamUniverse(season), season.fixtures))
        .map(([name, stats]) => ({ name, ...stats }));
}

function getCupTrophyAudit(compId) {
    const data = getCompData(compId);
    if (!data) return { comp: compId, label: compId.toUpperCase(), champion: null, finalist: null, score: '', awarded: false, ready: false, missing: 0 };
    const season = getActiveCompSeason(compId);
    const source = season
        ? { ...season, rounds: (data.rounds && Object.keys(data.rounds).length) ? data.rounds : season.rounds, champion: data.champion || season.champion }
        : { rounds: data.rounds, champion: data.champion, _trophyAwarded: data._trophyAwarded };
    const final = getCupFinalDetails(compId, source);
    let missing = 0;
    Object.values(source.rounds || {}).forEach(round => {
        (round || []).forEach(match => {
            if (!match?.team1 || !match?.team2 || match.team3) return;
            const has1 = match.score1 !== null && match.score1 !== undefined && match.score1 !== '' && Number.isFinite(Number(match.score1));
            const has2 = match.score2 !== null && match.score2 !== undefined && match.score2 !== '' && Number.isFinite(Number(match.score2));
            if (!has1 || !has2) missing++;
        });
    });
    return {
        comp: compId,
        label: compId === 'cdf' ? 'Coupe de France' : 'Ligue des Champions',
        champion: final.champion || null,
        finalist: final.finalist || null,
        score: final.score || '',
        penaltyNote: final.penaltyNote || '',
        awarded: !!(data._trophyAwarded === true || season?._trophyAwarded === true),
        ready: !!final.champion,
        missing
    };
}

function buildSeasonAssistantAudit(leagueId) {
    const league = leagueDataStore[leagueId];
    const season = getActiveLeagueSeason(leagueId);
    if (!league || !season) return { leagueId, error: 'Aucune saison active à clôturer.' };
    const standings = getActiveLeagueStandings(leagueId);
    const missing = getLeagueMissingScores(leagueId);
    const champion = standings[0]?.name || null;
    const trophyAwarded = !!(season._trophyAwarded === true || (season.closed === true && season._trophyAwarded !== false));
    const proposals = [];
    let promotions = [];
    let relegations = [];

    if (leagueId === 'l1') {
        const l2Top = getActiveLeagueStandings('l2').slice(0, 2);
        const l1Bottom = standings.slice(-2);
        promotions = l2Top.map(team => team.name);
        relegations = l1Bottom.map(team => team.name);
        l2Top.forEach(team => proposals.push({ club: team.name, from: 'l2', to: 'l1', direction: 'up' }));
        l1Bottom.forEach(team => proposals.push({ club: team.name, from: 'l1', to: 'l2', direction: 'down' }));
    } else if (leagueId === 'l2') {
        const l2Top = standings.slice(0, 2);
        const l2Bottom = standings.slice(-2);
        const l1Bottom = getActiveLeagueStandings('l1').slice(-2);
        promotions = l2Top.map(team => team.name);
        relegations = l2Bottom.map(team => team.name);
        l2Top.forEach(team => proposals.push({ club: team.name, from: 'l2', to: 'l1', direction: 'up' }));
        l1Bottom.forEach(team => proposals.push({ club: team.name, from: 'l1', to: 'l2', direction: 'down' }));
        l2Bottom.forEach(team => proposals.push({ club: team.name, from: 'l2', to: 'l3', direction: 'down' }));
        if (rouletteWinner && leagueDataStore.l3?.clubs?.[rouletteWinner]) {
            proposals.push({ club: rouletteWinner, from: 'l3', to: 'l2', direction: 'up' });
        }
    }

    const relatedMissing = leagueId === 'l1'
        ? getLeagueMissingScores('l2')
        : (leagueId === 'l2' ? getLeagueMissingScores('l1') : []);
    return {
        leagueId,
        leagueLabel: leagueId === 'l1' ? 'Ligue 1' : 'Ligue 2',
        season,
        seasonName: season.nom_saison || `Saison ${season.season_id}`,
        standings,
        champion,
        trophyAwarded,
        missing,
        relatedMissing,
        canClose: missing.length === 0,
        canApplyMoves: missing.length === 0 && relatedMissing.length === 0,
        proposals,
        promotions,
        relegations,
        cups: [getCupTrophyAudit('cdf'), getCupTrophyAudit('ldc')]
    };
}

function renderSeasonAssistant(audit) {
    const body = document.getElementById('season-assistant-body');
    const confirmBtn = document.getElementById('confirm-season-assistant');
    if (!body) return;
    if (!audit || audit.error) {
        body.innerHTML = `<p class="assistant-empty">${escapeStandingsHTML(audit?.error || 'Aucune saison active.')}</p>`;
        if (confirmBtn) confirmBtn.disabled = true;
        return;
    }

    const missingHTML = audit.missing.length
        ? `<span class="assistant-status assistant-status--bad"><i class="fas fa-triangle-exclamation"></i> ${audit.missing.length} score${audit.missing.length > 1 ? 's' : ''} manquant${audit.missing.length > 1 ? 's' : ''}</span>
           <ul class="assistant-list">${audit.missing.slice(0, 10).map(m => `<li>J.${m.round} · ${escapeStandingsHTML(m.home)} — ${escapeStandingsHTML(m.away)}</li>`).join('')}${audit.missing.length > 10 ? `<li>… et ${audit.missing.length - 10} autre${audit.missing.length - 10 > 1 ? 's' : ''}</li>` : ''}</ul>`
        : '<span class="assistant-status assistant-status--ok"><i class="fas fa-circle-check"></i> Tous les scores sont renseignés</span>';

    const trophyHTML = audit.champion
        ? `<div class="assistant-trophy"><strong>${escapeStandingsHTML(audit.champion)}</strong><span class="assistant-status ${audit.trophyAwarded ? 'assistant-status--ok' : 'assistant-status--warn'}">${audit.trophyAwarded ? 'Trophée déjà attribué' : 'Trophée à attribuer'}</span></div>`
        : '<p class="assistant-empty">Aucun classement disponible.</p>';

    const movesHTML = audit.proposals.length
        ? `<div class="assistant-moves">${audit.proposals.map(move => `<div class="assistant-move">
            <span class="assistant-move__arrow ${move.direction === 'up' ? 'up' : 'down'}">${move.direction === 'up' ? '▲' : '▼'}</span>
            <span>${escapeStandingsHTML(move.club)}</span>
            <span class="assistant-move__league">${move.from.toUpperCase()} → ${move.to.toUpperCase()}</span>
        </div>`).join('')}</div>`
        : '<p class="assistant-empty">Aucun mouvement à proposer.</p>';

    const cupsHTML = audit.cups.map(cup => {
        const status = cup.awarded ? 'Trophée attribué' : (cup.ready ? 'Trophée à attribuer' : 'Finale non jouée');
        const detail = cup.champion
            ? `${escapeStandingsHTML(cup.champion)}${cup.score ? ` · finale ${escapeStandingsHTML(cup.score + cup.penaltyNote)}` : ''}`
            : '';
        return `<div class="assistant-cup"><strong>${escapeStandingsHTML(cup.label)}</strong><span>${detail}</span><span class="assistant-status ${cup.awarded ? 'assistant-status--ok' : (cup.ready ? 'assistant-status--warn' : 'assistant-status--bad')}">${status}</span></div>`;
    }).join('');

    const applyDisabled = !audit.canApplyMoves || audit.proposals.length === 0;
    body.innerHTML = `<div class="assistant-audit">
        <div class="assistant-block">
            <h3>1. Audit des scores — ${escapeStandingsHTML(audit.seasonName)}</h3>
            ${missingHTML}
            ${audit.relatedMissing.length ? `<p class="assistant-hint"><i class="fas fa-triangle-exclamation"></i> ${audit.relatedMissing.length} score(s) manquant(s) dans l'autre ligue : les mouvements sont désactivés tant que ce n'est pas complété.</p>` : ''}
        </div>
        <div class="assistant-block">
            <h3>2. Trophée ${escapeStandingsHTML(audit.leagueLabel)}</h3>
            ${trophyHTML}
        </div>
        <div class="assistant-block">
            <h3>3. Montées / descentes proposées</h3>
            ${movesHTML}
            <p class="assistant-hint">Les clubs de L3 peuvent compléter la L2 via le tirage de montée.</p>
        </div>
        <div class="assistant-block">
            <h3>4. Trophées des coupes</h3>
            <div class="assistant-cups">${cupsHTML}</div>
        </div>
        <div class="assistant-block">
            <h3>5. Archivage</h3>
            <div class="assistant-options">
                <label><input type="checkbox" id="assistant-apply-moves" ${applyDisabled ? 'disabled' : 'checked'}> Appliquer les mouvements proposés</label>
                <label><input type="checkbox" id="assistant-create-next" checked> Créer la saison suivante après archivage</label>
            </div>
            <p class="assistant-hint">La saison clôturée reste consultable dans l'historique et le Hall of Fame. Les logos, fixtures, scores et classements sont conservés.</p>
            ${!googleAccessToken ? '<p class="assistant-hint"><i class="fas fa-lock"></i> Connectez-vous à Google Drive pour valider l’archivage.</p>' : ''}
        </div>
    </div>`;
    if (confirmBtn) {
        confirmBtn.disabled = !audit.canClose || !googleAccessToken;
        confirmBtn.innerHTML = '<i class="fas fa-flag-checkered"></i> Archiver et créer la saison suivante';
    }
}

function openSeasonAssistant(leagueId) {
    currentSeasonAssistantLeague = leagueId;
    const audit = buildSeasonAssistantAudit(leagueId);
    renderSeasonAssistant(audit);
    const modal = document.getElementById('season-assistant-modal');
    if (modal) openModalAccessible(modal);
}

function closeSeasonAssistant() {
    const modal = document.getElementById('season-assistant-modal');
    if (modal) closeModalAccessible(modal);
    currentSeasonAssistantLeague = null;
}

function moveClubBetweenLeagues(clubName, fromId, toId) {
    const source = fromId === 'l3' ? leagueDataStore.l3?.clubs : leagueDataStore[fromId]?.teams;
    const target = toId === 'l3' ? leagueDataStore.l3?.clubs : leagueDataStore[toId]?.teams;
    if (!source?.[clubName] || !target || target[clubName]) return false;
    target[clubName] = source[clubName];
    delete source[clubName];
    return true;
}

function applySeasonAssistantMovements(audit) {
    if (!audit?.canApplyMoves) return 0;
    let moved = 0;
    audit.proposals.forEach(move => {
        if (moveClubBetweenLeagues(move.club, move.from, move.to)) moved++;
    });
    return moved;
}

function awardLeagueTrophyIfNeeded(audit) {
    if (!audit?.champion) return false;
    audit.season._trophyAwarded = true;
    if (audit.trophyAwarded) return false;
    const trophyType = audit.leagueId === 'l1' ? 'Ligue 1' : 'Ligue 2';
    if (!palmaresData[audit.champion]) palmaresData[audit.champion] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
    palmaresData[audit.champion][trophyType]++;
    launchConfetti(trophyType);
    return true;
}

function awardCupTrophyIfNeeded(cup) {
    if (!cup?.ready || cup.awarded || !cup.champion) return false;
    const data = getCompData(cup.comp);
    const season = getActiveCompSeason(cup.comp);
    const trophyType = cup.comp === 'cdf' ? 'CDF' : 'LDC';
    const champion = resolveCurrentClubName(cup.champion);
    if (!palmaresData[champion]) palmaresData[champion] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
    palmaresData[champion][trophyType]++;
    data.champion = cup.champion;
    data._trophyAwarded = true;
    if (season) {
        season.champion = cup.champion;
        season._trophyAwarded = true;
    }
    syncActiveCompSeason(cup.comp);
    launchConfetti(trophyType);
    return true;
}

function archiveSeasonAssistant(audit, movesApplied) {
    const season = audit.season;
    season.closed = true;
    season.closed_at = new Date().toISOString();
    season.champion = audit.champion || season.champion || null;
    season._trophyAwarded = true;
    season.final_standings = audit.standings.map(team => ({ name: team.name, points: team.points, matchs: team.matchs, bp: team.bp, bc: team.bc, diff: team.diff }));
    season.promotions = movesApplied ? audit.promotions.slice() : [];
    season.relegations = movesApplied ? audit.relegations.slice() : [];
}

async function confirmSeasonAssistant() {
    const audit = buildSeasonAssistantAudit(currentSeasonAssistantLeague);
    if (!audit || audit.error || !audit.canClose) { showMessage("Complétez les scores manquants avant de clôturer la saison.", 3500, true); return; }
    if (!googleAccessToken) { showMessage("Connectez-vous à Google Drive pour archiver la saison.", 3500, true); return; }
    const confirmBtn = document.getElementById('confirm-season-assistant');
    const applyMoves = !!document.getElementById('assistant-apply-moves')?.checked && audit.canApplyMoves;
    const createNext = !!document.getElementById('assistant-create-next')?.checked;
    if (confirmBtn) confirmBtn.disabled = true;
    try {
        const awardedLeague = awardLeagueTrophyIfNeeded(audit);
        const awardedCups = audit.cups.filter(cup => awardCupTrophyIfNeeded(cup));
        const moved = applyMoves ? applySeasonAssistantMovements(audit) : 0;
        archiveSeasonAssistant(audit, applyMoves);
        if (awardedLeague || awardedCups.length) await savePalmaresToDrive();
        for (const cup of awardedCups) await saveCompToDrive(cup.comp);
        await saveDataToDrive('l1');
        await saveDataToDrive('l2');
        await saveDataToDrive('l3');
        if (createNext) createNewSeason(audit.leagueId);
        populateAllLeaguesUI();
        populatePalmaresTable();
        populateCDF();
        populateLDC();
        populateHallOfFame();
        closeSeasonAssistant();
        const suffix = createNext ? ' La saison suivante a été créée.' : ' La saison suivante n’a pas été créée.';
        showMessage(`Saison ${audit.seasonName} archivée${moved ? ` · ${moved} club(s) déplacé(s)` : ''}.${suffix}`, 5000);
    } catch (error) {
        console.error('Erreur assistant de fin de saison:', error);
        showMessage("Erreur pendant l’archivage. Vérifiez Drive et réessayez.", 5000, true);
        if (confirmBtn) confirmBtn.disabled = false;
    }
}

document.querySelectorAll('.cloture-saison-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const leagueId = btn.id.split('-')[btn.id.split('-').length - 1];
        openSeasonAssistant(leagueId);
    });
});

// ==================== ROULETTE L3 (CANVAS) ====================
let rouletteCurrentRotation = 0;
let rouletteIsSpinning = false;
let rouletteImageCache = {};
let rouletteAnimFrame = null;

const ROULETTE_WHEEL_UNITS = 1000;
const ROULETTE_WHEEL_RADIUS = 396;

function rouletteLogoSrc(name) {
    const logo = resolveLogoFile((leagueDataStore.l3.clubs[name] || {}).logo, name);
    // Aucun écusson connu : le canvas dessine les initiales du club (repli plus bas),
    // plutôt que de répéter le même emblème sur quatre jetons.
    if (!logo) return '';
    return (logo.startsWith('data:') || logo.startsWith('http')) ? logo : `${BASE_URL}${logo}`;
}

function preloadRouletteLogos() {
    rouletteClubs.forEach(name => {
        const src = rouletteLogoSrc(name);
        if (!src) return;
        if (Object.prototype.hasOwnProperty.call(rouletteImageCache, src)) return;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
            rouletteImageCache[src] = img;
            if (!rouletteIsSpinning) drawRouletteCanvas();
        };
        img.onerror = () => { rouletteImageCache[src] = null; };
        img.src = src;
    });
}

function drawRouletteCanvas() {
    const canvas = document.getElementById('roulette-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Le canvas est rendu à la résolution réelle de l'écran pour rester net.
    const cssSize = canvas.clientWidth || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.max(240, Math.round(cssSize * dpr));
    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
    }

    const S = ROULETTE_WHEEL_UNITS;
    const scale = pixelSize / S;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, S, S);

    const cx = S / 2;
    const cy = S / 2;
    const R = ROULETTE_WHEEL_RADIUS;
    const n = rouletteClubs ? rouletteClubs.length : 0;
    if (n > 0) canvas.setAttribute('aria-label', `Roue du tirage de montée en Ligue 2 : ${rouletteClubs.join(', ')}`);

    if (n === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = '#0a1322';
        ctx.fill();
        ctx.fillStyle = 'rgba(210, 226, 250, 0.7)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '600 30px Oswald, Inter, sans-serif';
        ctx.fillText('Aucun club en Ligue 3', cx, cy - 16);
        ctx.font = '400 20px Inter, sans-serif';
        ctx.fillText('Ajoutez des clubs pour lancer le tirage', cx, cy + 24);
        return;
    }

    const slice = (Math.PI * 2) / n;
    const rimGradient = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimGradient.addColorStop(0, '#f9edb6');
    rimGradient.addColorStop(0.32, '#c9a227');
    rimGradient.addColorStop(0.58, '#7f6419');
    rimGradient.addColorStop(1, '#f4d67a');

    ctx.save();
    ctx.translate(cx, cy);

    // Jante dorée
    ctx.beginPath();
    ctx.arc(0, 0, R + 14, 0, Math.PI * 2);
    ctx.lineWidth = 26;
    ctx.strokeStyle = rimGradient;
    ctx.stroke();

    // Graduations de la jante
    for (let i = 0; i < 72; i++) {
        const angle = (i / 72) * Math.PI * 2;
        const long = i % 6 === 0;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * (R + 2), Math.sin(angle) * (R + 2));
        ctx.lineTo(Math.cos(angle) * (R - (long ? 16 : 8)), Math.sin(angle) * (R - (long ? 16 : 8)));
        ctx.strokeStyle = long ? 'rgba(255, 246, 210, 0.55)' : 'rgba(255, 246, 210, 0.2)';
        ctx.lineWidth = long ? 5 : 3;
        ctx.stroke();
    }

    // Disque tournant
    ctx.save();
    ctx.rotate((rouletteCurrentRotation * Math.PI) / 180);

    for (let i = 0; i < n; i++) {
        const start = i * slice - Math.PI / 2;
        const end = start + slice;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R, start, end);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#0d1729' : '#15223b';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, R - 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Logos des clubs, poses a plat sur chaque part (aucun nom dans la roue)
    const chipRadius = n <= 8 ? 46 : n <= 12 ? 39 : n <= 18 ? 32 : n <= 26 ? 26 : 21;
    const chipDistance = R * 0.66;
    for (let i = 0; i < n; i++) {
        const mid = i * slice - Math.PI / 2 + slice / 2;
        const name = rouletteClubs[i] || '';
        const px = Math.cos(mid) * chipDistance;
        const py = Math.sin(mid) * chipDistance;
        const img = n <= 32 ? rouletteImageCache[rouletteLogoSrc(name)] : null;

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, chipRadius + 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(3, 7, 14, 0.55)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, chipRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#f7fbff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.5)';
        ctx.stroke();

        if (img) {
            const box = chipRadius * 1.62;
            const ratio = (img.width || 1) / (img.height || 1);
            const w = ratio >= 1 ? box : box * ratio;
            const h = ratio >= 1 ? box / ratio : box;
            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, chipRadius - 3, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(img, px - w / 2, py - h / 2, w, h);
            ctx.restore();
        } else {
            const initials = (name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2) || '?').toUpperCase();
            ctx.fillStyle = '#0b1526';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `700 ${Math.round(chipRadius * 0.82)}px Oswald, Inter, sans-serif`;
            ctx.fillText(initials, px, py + 1);
        }
        ctx.restore();
    }

    // Voile radial pour la profondeur
    const shade = ctx.createRadialGradient(0, 0, R * 0.18, 0, 0, R);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
    shade.addColorStop(0.72, 'rgba(0, 0, 0, 0.04)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();

    ctx.restore();
    ctx.restore();
}

function initRoulette() {
    const clubs = (leagueDataStore.l3 && leagueDataStore.l3.clubs) || {};
    rouletteClubs = Object.keys(clubs);
    rouletteCurrentRotation = 0;
    rouletteWinner = null;
    rouletteIsSpinning = false;
    rouletteImageCache = {};
    if (rouletteAnimFrame) {
        cancelAnimationFrame(rouletteAnimFrame);
        rouletteAnimFrame = null;
    }

    const stage = document.getElementById('roulette-stage');
    if (stage) stage.classList.remove('is-spinning');

    const countEl = document.getElementById('roulette-count');
    if (countEl) countEl.textContent = `${rouletteClubs.length} club${rouletteClubs.length > 1 ? 's' : ''}`;

    const button = document.getElementById('spin-roulette-btn');
    if (button) button.disabled = rouletteClubs.length < 2;

    const resultEl = document.getElementById('roulette-result');
    if (resultEl) {
        resultEl.className = 'roulette-result';
        resultEl.innerHTML = rouletteClubs.length < 2
            ? `<span class="roulette-result__kicker">Tirage Ligue 3</span><span class="roulette-result__name">En attente de clubs</span><span class="roulette-result__meta">Il faut au moins 2 clubs en Ligue 3 pour lancer la roue.</span>`
            : `<span class="roulette-result__kicker">Prêt pour le tirage</span><span class="roulette-result__name">${rouletteClubs.length} clubs en lice</span><span class="roulette-result__meta">Cliquez sur « Lancer le tirage » pour désigner le club promu en Ligue 2.</span>`;
    }

    preloadRouletteLogos();
    drawRouletteCanvas();
}

function secureRouletteIndex(max) {
    try {
        const buffer = new Uint32Array(1);
        crypto.getRandomValues(buffer);
        return buffer[0] % max;
    } catch (e) {
        return Math.floor(Math.random() * max);
    }
}

function spinRoulette() {
    if (rouletteIsSpinning) return;
    if (!rouletteClubs || rouletteClubs.length < 2) {
        showMessage('Il faut au moins 2 clubs en L3 !', 3000, true);
        return;
    }

    const n = rouletteClubs.length;
    const sliceDeg = 360 / n;
    const winnerIndex = secureRouletteIndex(n);
    const currentMod = ((rouletteCurrentRotation % 360) + 360) % 360;
    const targetMod = ((-((winnerIndex + 0.5) * sliceDeg)) % 360 + 360) % 360;
    const turns = 7 + secureRouletteIndex(3);
    const delta = turns * 360 + ((targetMod - currentMod + 360) % 360);

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduceMotion ? 700 : 6400;
    const startRot = rouletteCurrentRotation;
    const startTime = performance.now();
    const canvas = document.getElementById('roulette-canvas');
    const resultEl = document.getElementById('roulette-result');
    const button = document.getElementById('spin-roulette-btn');
    const stage = document.getElementById('roulette-stage');

    rouletteIsSpinning = true;
    rouletteWinner = null;
    if (stage) stage.classList.add('is-spinning');
    if (button) button.disabled = true;
    if (resultEl) {
        resultEl.className = 'roulette-result is-spinning';
        resultEl.innerHTML = `<span class="roulette-result__kicker">Tirage en cours</span><span class="roulette-result__name">La roue tourne…</span><span class="roulette-result__meta">Ligue 3 · ${n} clubs en lice</span>`;
    }

    let previousRotation = startRot;

    const frame = (now) => {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = t < 0.16
            ? 0.05 * Math.pow(t / 0.16, 2)
            : 0.05 + 0.95 * (1 - Math.pow(1 - (t - 0.16) / 0.84, 4.6));
        rouletteCurrentRotation = startRot + delta * eased;
        drawRouletteCanvas();

        if (canvas) {
            const speed = Math.abs(rouletteCurrentRotation - previousRotation);
            canvas.style.filter = speed > 1.2 ? `blur(${Math.min(2.8, speed / 5).toFixed(2)}px)` : '';
        }
        previousRotation = rouletteCurrentRotation;

        if (t < 1) {
            rouletteAnimFrame = requestAnimationFrame(frame);
            return;
        }
        finishRouletteSpin(winnerIndex);
    };

    rouletteAnimFrame = requestAnimationFrame(frame);
}

function finishRouletteSpin(winnerIndex) {
    rouletteAnimFrame = null;
    rouletteCurrentRotation = ((rouletteCurrentRotation % 360) + 360) % 360;
    rouletteIsSpinning = false;
    rouletteWinner = rouletteClubs[winnerIndex];

    const canvas = document.getElementById('roulette-canvas');
    if (canvas) canvas.style.filter = '';
    const stage = document.getElementById('roulette-stage');
    if (stage) stage.classList.remove('is-spinning');
    const button = document.getElementById('spin-roulette-btn');
    if (button) button.disabled = rouletteClubs.length < 2;

    drawRouletteCanvas();

    const resultEl = document.getElementById('roulette-result');
    if (resultEl) {
        const logo = getClubLogo(rouletteWinner);
        const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
        resultEl.className = 'roulette-result winner';
        resultEl.innerHTML = `
            <span class="roulette-result__kicker">Promu en Ligue 2</span>
            <span class="roulette-result__name"><img class="roulette-result__logo" src="${logo}" alt="">${rouletteWinner}</span>
            <span class="roulette-result__meta">Tirage Ligue 3 · ${date}</span>`;
    }

    // Proposer la montée vers L2 (uniquement si connecté)
    setTimeout(() => {
        if (googleAccessToken && confirm(`Confirmer la montée de ${rouletteWinner} en Ligue 2 ?`)) {
            const clubData = leagueDataStore.l3.clubs[rouletteWinner];
            if (clubData) {
                leagueDataStore.l2.teams[rouletteWinner] = clubData;
                delete leagueDataStore.l3.clubs[rouletteWinner];
                saveDataToDrive('l2');
                saveDataToDrive('l3');
                populateAllLeaguesUI();
                initRoulette();
                showMessage(`🎉 ${rouletteWinner} monte en L2 !`, 3500);
            }
        } else if (!googleAccessToken) {
            showMessage(`🏆 ${rouletteWinner} est le club tiré ! (Connexion requise pour valider la montée)`, 4000);
        }
    }, 450);
}

document.getElementById('spin-roulette-btn')?.addEventListener('click', spinRoulette);

document.getElementById('lancer-roulette-btn')?.addEventListener('click', () => {
    initRoulette();
    showMessage('Roulette réinitialisée !', 1500);
});

// Modal Ajouter Club L3
document.getElementById('add-club-l3-btn')?.addEventListener('click', () => {
    populateGithubLogoSelect('new-l3-club-logo', 'new-l3-logo-preview');
    const nameInput = document.getElementById('new-l3-club-name');
    const descInput = document.getElementById('new-l3-club-desc');
    const confirmBtn = document.getElementById('confirm-add-l3-btn');
    if (nameInput) nameInput.value = '';
    if (descInput) descInput.value = '';
    if (confirmBtn) confirmBtn.disabled = true;
    document.getElementById('add-club-l3-modal')?.classList.add('active');
});

document.getElementById('new-l3-club-name')?.addEventListener('input', function() {
    const btn = document.getElementById('confirm-add-l3-btn');
    if (btn) btn.disabled = this.value.trim() === '';
});

document.getElementById('close-add-club-l3-modal')?.addEventListener('click', () => {
    document.getElementById('add-club-l3-modal')?.classList.remove('active');
});
document.getElementById('cancel-add-l3-btn')?.addEventListener('click', () => {
    document.getElementById('add-club-l3-modal')?.classList.remove('active');
});

document.getElementById('confirm-add-l3-btn')?.addEventListener('click', () => {
    const name = document.getElementById('new-l3-club-name')?.value.trim();
    if (!name) return;
    const logoSelect = document.getElementById('new-l3-club-logo');
    const logo = (logoSelect && logoSelect.value) ? logoSelect.value : FALLBACK_LOGO;
    const desc = document.getElementById('new-l3-club-desc')?.value.trim() || '';
    leagueDataStore.l3.clubs[name] = { logo, description: desc };
    document.getElementById('add-club-l3-modal')?.classList.remove('active');
    initRoulette();
    populateTeamsGridDOM('l3-teams-grid', leagueDataStore.l3.clubs);
    if (googleAccessToken) saveDataToDrive('l3');
    showMessage(`${name} ajouté en L3 !`, 2000);
});

// Supprimer un club de la L3 (bouton poubelle sur sa carte)
window.deleteClubFromL3 = function (clubName) {
    if (!leagueDataStore.l3.clubs[clubName]) return;
    if (!confirm(`Archiver le club "${clubName}" (retiré de la L3) dans l'historique ?`)) return;
    const clubData = leagueDataStore.l3.clubs[clubName];
    // Archive le club dans l'historique (avec son logo) pour que son nom,
    // son logo et ses trophées restent visibles dans les classements et le
    // palmarès des saisons précédentes.
    const baseLogo = baseClubsData.clubs[clubName]?.logo;
    const archivedLogo = resolveLogoFile(clubData.logo, clubName)
        || resolveLogoFile(baseLogo, clubName)
        || FALLBACK_LOGO;
    if (baseClubsData.clubs[clubName]) {
        baseClubsData.clubs[clubName].logo = archivedLogo;
    } else {
        baseClubsData.clubs[clubName] = {
            logo: archivedLogo,
            description: (clubData.description || '') + ' (retiré de la L3)'
        };
    }
    delete leagueDataStore.l3.clubs[clubName];
    initRoulette();
    populateTeamsGridDOM('l3-teams-grid', leagueDataStore.l3.clubs);
    if (googleAccessToken) { saveDataToDrive('l3'); saveBaseClubsToDrive(); }

    populatePalmaresTable();
    showMessage(`${clubName} archivé dans l'historique (retiré de la L3).`, 2500);
};

// ==================== SAISONS LDC / CDF (comme les ligues) ====================
function getCompData(compId) { return compId === 'ldc' ? ldcData : cdfData; }

function getActiveCompSeason(compId) {
    const data = getCompData(compId);
    return (data.seasons || []).find(s => s.season_id === data.active_season_id) || null;
}

// Synchronise l'état de travail (participants/rounds/champion) vers la saison active archivée
function syncActiveCompSeason(compId) {
    const data = getCompData(compId);
    const season = getActiveCompSeason(compId);
    if (!season) return;
    season.participants = data.participants;
    season.currentRound = data.currentRound;
    season.rounds = data.rounds;
    season.champion = data.champion;
    season._trophyAwarded = data._trophyAwarded || false;
}

// Charge une saison archivée dans l'état de travail
function loadCompSeason(compId, seasonId) {
    const data = getCompData(compId);
    const season = (data.seasons || []).find(s => s.season_id === seasonId);
    if (!season) return;
    data.active_season_id = seasonId;
    data.participants = season.participants || [];
    data.currentRound = season.currentRound || 0;
    data.rounds = season.rounds || {};
    data.champion = season.champion || null;
    data._trophyAwarded = season._trophyAwarded || false;
}

function populateCompSeasonSelector(compId) {
    const data = getCompData(compId);
    const selector = document.getElementById(`${compId}-season-selector`);
    const deleteBtn = document.getElementById(`delete-season-${compId}-btn`);
    if (!selector) return;
    selector.innerHTML = '';
    const seasons = data.seasons || [];
    if (seasons.length > 0) {
        [...seasons].sort((a, b) => b.season_id - a.season_id).forEach(season => {
            const option = document.createElement('option');
            option.value = season.season_id;
            option.textContent = season.nom_saison || `Saison ${season.season_id}`;
            if (season.season_id === data.active_season_id) option.selected = true;
            selector.appendChild(option);
        });
        if (deleteBtn) deleteBtn.disabled = !googleAccessToken || seasons.length <= 1;
    } else {
        const option = document.createElement('option'); option.textContent = "Aucune saison";
        selector.appendChild(option);
        if (deleteBtn) deleteBtn.disabled = true;
    }
}

function handleCompSeasonChange(event) {
    const compId = event.target.dataset.comp;
    const selectedSeasonId = parseInt(event.target.value);
    const data = getCompData(compId);
    if (!data || isNaN(selectedSeasonId)) return;
    syncActiveCompSeason(compId); // archive la saison en cours
    data.active_season_id = selectedSeasonId;
    loadCompSeason(compId, selectedSeasonId);
    if (compId === 'ldc') populateLDC(); else populateCDF();
    populateCompSeasonSelector(compId);
    if (googleAccessToken) saveCompToDrive(compId);
}

async function saveCompToDrive(compId) {
    // saveLDCToDrive / saveCDFToDrive synchronisent déjà la saison active
    if (compId === 'ldc') await saveLDCToDrive(); else await saveCDFToDrive();
}

function createNewCompSeason(compId) {
    const data = getCompData(compId);
    if (!data) return;
    const seasons = Array.isArray(data.seasons) ? data.seasons : [];
    // Si aucune saison archivée mais qu'un tirage est déjà en cours, on l'archive en Saison 1
    if (seasons.length === 0 && (data.rounds && Object.keys(data.rounds).length > 0)) {
        seasons.push({ season_id: 1, nom_saison: 'Saison 1', participants: data.participants || [], currentRound: data.currentRound || 0, rounds: data.rounds || {}, champion: data.champion || null, _trophyAwarded: data._trophyAwarded || false });
    } else if (seasons.length > 0) {
        syncActiveCompSeason(compId);
    }
    const newSeasonId = seasons.length > 0 ? Math.max(...seasons.map(s => s.season_id)) + 1 : 1;
    const newSeasonName = `Saison ${newSeasonId}`;
    seasons.push({ season_id: newSeasonId, nom_saison: newSeasonName, participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false });
    data.seasons = seasons;
    data.active_season_id = newSeasonId;
    // Réinitialise l'état de travail pour la nouvelle saison
    data.participants = []; data.currentRound = 0; data.rounds = {}; data.champion = null; data._trophyAwarded = false;
    resetCompUI(compId);
    populateCompSeasonSelector(compId);
    if (compId === 'ldc') populateLDC(); else populateCDF();
    showMessage(`Nouvelle saison "${newSeasonName}" créée pour ${compId.toUpperCase()} !`, 2500);
    if (googleAccessToken) saveCompToDrive(compId);
}

function deleteCompSeason(compId) {
    const data = getCompData(compId);
    if (!data || !data.seasons || data.seasons.length <= 1) { showMessage("Impossible de supprimer la dernière saison.", 3000, true); return; }
    const selector = document.getElementById(`${compId}-season-selector`);
    const seasonIdToDelete = parseInt(selector.value);
    const seasonNameToDelete = data.seasons.find(s => s.season_id === seasonIdToDelete)?.nom_saison || `Saison ${seasonIdToDelete}`;
    if (confirm(`Êtes-vous sûr de vouloir supprimer la "${seasonNameToDelete}" ?`)) {
        data.seasons = data.seasons.filter(s => s.season_id !== seasonIdToDelete);
        if (data.active_season_id === seasonIdToDelete) {
            data.active_season_id = data.seasons[data.seasons.length - 1].season_id;
            loadCompSeason(compId, data.active_season_id);
            if (compId === 'ldc') populateLDC(); else populateCDF();
        }
        populateCompSeasonSelector(compId);
        showMessage("Saison supprimée.", 2000);
        if (googleAccessToken) saveCompToDrive(compId);
    }
}

function resetCompUI(compId) {
    const isLdc = compId === 'ldc';
    const drawSection = document.getElementById(isLdc ? 'ldc-draw-section' : 'cdf-draw-section');
    if (drawSection) drawSection.style.display = 'none';
    const bracket = document.getElementById(isLdc ? 'ldc-bracket-container' : 'cdf-bracket-container');
    if (bracket) bracket.innerHTML = '';
    const celebration = document.getElementById(isLdc ? 'ldc-champion-celebration' : 'cdf-champion-celebration');
    if (celebration) { celebration.style.display = 'none'; celebration.innerHTML = ''; }
    const tirageBtn = document.getElementById(isLdc ? 'tirage-ldc-btn' : 'tirage-cdf-btn');
    if (tirageBtn) tirageBtn.style.display = 'inline-block';
}

function migrateCompData(parsed, fallback, filename) {
    // Nouveau format avec seasons[] (même vide)
    if (Array.isArray(parsed.seasons)) {
        const activeId = parsed.active_season_id || (parsed.seasons.length > 0 ? parsed.seasons[parsed.seasons.length - 1].season_id : null);
        return { ...fallback, seasons: parsed.seasons, active_season_id: activeId, filename };
    }
    // Ancien format plat (participants/rounds/champion) → devient Saison 1
    const legacySeason = {
        season_id: 1, nom_saison: 'Saison 1',
        participants: parsed.participants || [], currentRound: parsed.currentRound || 0,
        rounds: parsed.rounds || {}, champion: parsed.champion || null,
        _trophyAwarded: parsed._trophyAwarded || false
    };
    return { ...fallback, seasons: [legacySeason], active_season_id: 1, participants: legacySeason.participants, currentRound: legacySeason.currentRound, rounds: legacySeason.rounds, champion: legacySeason.champion, _trophyAwarded: legacySeason._trophyAwarded, filename };
}

function resetCompData(compId, fileId) {
    const isLdc = compId === 'ldc';
    return { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null, fileId, filename: isLdc ? 'peluches_ldc_data.json' : 'peluches_cdf_data.json' };
}

// Garantit qu'une saison active existe (crée la Saison 1 si besoin) et la charge dans l'état de travail
function ensureCompActiveSeason(compId) {
    const data = getCompData(compId);
    if (!Array.isArray(data.seasons) || data.seasons.length === 0) {
        data.seasons = [{ season_id: 1, nom_saison: 'Saison 1', participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false }];
        data.active_season_id = 1;
    } else if (!data.seasons.some(s => s.season_id === data.active_season_id)) {
        data.active_season_id = data.seasons[data.seasons.length - 1].season_id;
    }
    loadCompSeason(compId, data.active_season_id);
}

// ==================== CDF ====================
// 12 équipes réelles (L1+L2, sans BYE) : 8èmes (6 matchs) -> Quarts (3) -> Demies (1 match à 3 clubs) -> Finale (1)
const CDF_ROUND_NAMES = ['8èmes', 'Quarts', 'Demies', 'Finale'];
const CDF_FINAL_ROUND = CDF_ROUND_NAMES.length - 1;

function startCDFDraw() {
    const drawSection = document.getElementById('cdf-draw-section');
    if (!drawSection) return;

    // S'assurer qu'une saison active existe avant de tirer
    ensureCompActiveSeason('cdf');

    // Réinitialiser l'état (si un tirage précédent était en cours)
    document.getElementById('tirage-cdf-btn').style.display = 'none';
    document.getElementById('cdf-bracket-container').innerHTML = '';
    const celebrationDiv = document.getElementById('cdf-champion-celebration');
    if (celebrationDiv) { celebrationDiv.style.display = 'none'; celebrationDiv.innerHTML = ''; }

    // La CDF ne concerne que les clubs de L1 et L2 (pas de L3) : 12 clubs réels, sans fictifs
    const l1Teams = Object.keys(leagueDataStore.l1.teams || {});
    const l2Teams = Object.keys(leagueDataStore.l2.teams || {});

    cdfData.participants = [...l1Teams, ...l2Teams].slice(0, 12);
    cdfData.currentRound = 0;
    cdfData.rounds = {};
    cdfData.champion = null;
    cdfData._trophyAwarded = false;

    if (l1Teams.length + l2Teams.length > 12) {
        showMessage(`${l1Teams.length + l2Teams.length} clubs trouvés en L1 + L2, seuls 12 participent à la CDF.`, 3500);
    }

    if (cdfData.participants.length < 2) {
        showMessage("Pas assez de clubs (L1 + L2) pour la CDF.", 4000, true);
        document.getElementById('tirage-cdf-btn').style.display = 'inline-block';
        return;
    }

    // Compléter avec des BYE jusqu'à 12 équipes si besoin (cas où L1+L2 < 12 clubs)
    if (cdfData.participants.length < 12) {
        let byeCounter = 1;
        while (cdfData.participants.length < 12) {
            cdfData.participants.push(`BYE ${byeCounter++}`);
        }
    }

    // TIRAGE AU SORT 100% AUTOMATIQUE : mélange puis appariement direct 2 à 2 (6 matchs de 8èmes)
    const shuffled = [...cdfData.participants].sort(() => Math.random() - 0.5);
    cdfData.rounds[0] = [];

    for (let i = 0; i < shuffled.length; i += 2) {
        const matchIdx = cdfData.rounds[0].length;
        const team1 = shuffled[i];
        const team2 = shuffled[i + 1];
        cdfData.rounds[0].push({ team1, team2, score1: null, score2: null });
        const matchNum = matchIdx + 1;

        // BYE : qualification automatique de l'équipe réelle
        if (isByeTeam(team1) && !isByeTeam(team2)) {
            advanceCDFWinner(0, matchIdx, team2);
        } else if (isByeTeam(team2) && !isByeTeam(team1)) {
            advanceCDFWinner(0, matchIdx, team1);
        } else if (isByeTeam(team1) && isByeTeam(team2)) {
            advanceCDFWinner(0, matchIdx, team1);
        } else {
        }
    }

    drawSection.style.display = 'none';

    populateCompSeasonSelector('cdf');
    saveCDFToDrive();
    renderCDFBracket();
}

const isByeTeam = (t) => typeof t === 'string' && t.startsWith('BYE');

// ==================== TABLEAUX DE QUALIFICATION (ARBRE) ====================
// Un seul rendu pour les deux diffuseurs : Canal Plours (LDC) et bePeluche Sports (CDF).
// Colonnes par tour, une carte par confrontation, traits de connexion dessinés en SVG.

function bracketAttr(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// D'où vient chaque équipe : permet de relier les cartes entre deux tours.
function bracketSourceFor(kind, round, matchIdx, slot) {
    if (round === 0) return null;
    if (kind === 'cdf' && round === 2) return { round: 1, match: slot - 1 };
    if (kind === 'cdf' && round === 3) return { round: 2, match: 0 };
    return { round: round - 1, match: matchIdx * 2 + (slot - 1) };
}

// ---- Actu live Canal Plours : le prochain match à jouer, stade contre stade ----
function findLDCLiveMatch() {
    const rounds = (typeof ldcData !== 'undefined' && ldcData.rounds) ? ldcData.rounds : {};
    for (let r = 0; r < LDC_ROUND_NAMES.length; r++) {
        const matches = rounds[r];
        if (!matches || matches.filter(Boolean).length === 0) break;
        for (let i = 0; i < matches.length; i++) {
            const match = matches[i];
            if (!match || !match.team1 || !match.team2) continue;
            if (isByeTeam(match.team1) || isByeTeam(match.team2)) continue;
            if (match.winner) continue;
            return { round: r, index: i, match };
        }
    }
    return null;
}

function buildBracketLiveBanner() {
    const spot = findLDCLiveMatch();
    if (!spot) return '';
    const name1 = resolveCurrentClubName(spot.match.team1);
    const name2 = resolveCurrentClubName(spot.match.team2);
    if (!name1 || !name2) return '';

    const side = (name, mirrored) => {
        const shot = getClubTribune(name);
        const media = shot
            ? `<img src="${shot.card}" width="760" height="428" loading="lazy" decoding="async" alt="Tribune de ${bracketAttr(name)}">`
            : `<div class="live-banner__logo-wrap"><img src="${getClubLogo(name)}" alt="Écusson de ${bracketAttr(name)}" loading="lazy" decoding="async"></div>`;
        return `<div class="live-banner__side${mirrored ? ' live-banner__side--right' : ''}">
            <div class="live-banner__media">${media}</div>
            <div class="live-banner__team">
                <img class="live-banner__badge" src="${getClubLogo(name)}" alt="" loading="lazy" decoding="async">
                <span class="live-banner__name">${bracketAttr(name)}</span>
            </div>
        </div>`;
    };

    return `<section class="live-banner" aria-label="Actu live Canal Plours">
        <div class="live-banner__head">
            <span class="live-banner__mark" aria-hidden="true">+</span>
            <span class="live-banner__brand">Canal Plours</span>
            <span class="live-banner__live"><i aria-hidden="true"></i>En direct</span>
            <span class="live-banner__round">${LDC_ROUND_NAMES[spot.round]} · Match ${spot.index + 1}</span>
        </div>
        <div class="live-banner__body">
            ${side(name1, false)}
            <div class="live-banner__vs"><strong>VS</strong><span>À suivre</span></div>
            ${side(name2, true)}
        </div>
    </section>`;
}

// ---- Places restantes avant le tirage (32 clubs) ----
function ldcSelectedTeams() {
    const seen = new Set();
    const list = [];
    Object.keys(ldcClubsData.clubs || {}).forEach(name => {
        if (name && !seen.has(name)) { seen.add(name); list.push(name); }
    });
    [['l1', ldcNationalSelection.l1 || []], ['l2', ldcNationalSelection.l2 || []], ['l3', ldcNationalSelection.l3 || []]].forEach(([leagueId, selection]) => {
        const teams = ldcLeagueTeams(leagueId);
        selection.forEach(name => {
            if (teams[name] && !seen.has(name)) { seen.add(name); list.push(name); }
        });
    });
    return list;
}

function renderLDCSelectionSummary() {
    const box = document.getElementById('ldc-selection-summary');
    if (!box) return;
    const selected = ldcSelectedTeams().length;
    const target = LDC_TARGET_CLUBS;
    const remaining = Math.max(0, target - selected);
    const extra = Math.max(0, selected - target);
    const ratio = Math.min(100, Math.round((selected / target) * 100));
    box.className = `ldc-selection-summary${remaining === 0 && extra === 0 ? ' is-full' : ''}${extra > 0 ? ' is-over' : ''}`;
    const message = extra > 0
        ? `${extra} club${extra > 1 ? 's' : ''} en trop : seuls ${target} participeront au tirage.`
        : remaining === 0
            ? 'Complet : les 32 clubs sont prêts pour le tirage.'
            : `${remaining} place${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''} avant le tirage (complétées par des BYE).`;
    box.innerHTML = `
        <div class="ldc-selection-summary__count">${selected}<span class="ldc-selection-summary__total"> / ${target}</span></div>
        <div class="ldc-selection-summary__info">
            <div class="ldc-selection-summary__label">${message}</div>
            <div class="ldc-selection-summary__bar"><span style="width:${ratio}%"></span></div>
        </div>`;
}

function buildBracketShellOpen(kind, names, rounds) {
    let lastRound = 0;
    for (let r = 0; r < names.length; r++) {
        if (rounds[r] && rounds[r].filter(Boolean).length > 0) lastRound = r;
    }
    const liveBanner = kind === 'ldc' ? buildBracketLiveBanner() : '';
    const chips = names.slice(0, lastRound + 1).map((name, i) =>
        `<button type="button" class="bracket-nav__btn${i === 0 ? ' is-active' : ''}" data-bracket-round="${i}">${name}</button>`
    ).join('');
    return `<div class="bracket-shell bracket-shell--${kind}" data-kind="${kind}">
        ${liveBanner}
        <div class="bracket-toolbar">
            <div class="bracket-nav" role="tablist" aria-label="Tours de la compétition">${chips}</div>
            <p class="bracket-hint"><i class="fas fa-hand-pointer" aria-hidden="true"></i> Cliquez sur un club pour surligner son parcours jusqu'à la finale.</p>
            <p class="bracket-focus-label" hidden></p>
        </div>
        <div class="bracket-scroll">
            <div class="bracket-canvas">
                <svg class="bracket-lines" aria-hidden="true" focusable="false"></svg>`;
}

// ---- Diffusion : tour en cours et chaîne affichée sous chaque match ----
const BRACKET_CHANNELS = ['Canal+360', 'Canal+ Sports', 'Canal+ Foot', 'Canal+ Live 1', 'Canal+ Live 2', 'beIN SPORTS 1', 'beIN SPORTS 2', 'beIN SPORTS 3'];

function bracketCurrentRound(rounds) {
    if (!rounds) return -1;
    for (let r = 0; r < 8; r++) {
        const matches = rounds[r];
        if (!matches || matches.filter(Boolean).length === 0) break;
        const pending = matches.filter(Boolean).some(match => {
            const teams = [match.team1, match.team2, match.team3].filter(Boolean);
            if (teams.length < 2) return false;
            if (teams.every(t => isByeTeam(t))) return false;
            const decided = !!match.winner || (Array.isArray(match.finalists) && match.finalists.length >= 2);
            return !decided;
        });
        if (pending) return r;
    }
    return -1;
}

function bracketChannelFor(kind, round, matchIdx) {
    const seed = `${kind}-${round}-${matchIdx}`;
    let hash = 7;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % 100003;
    return BRACKET_CHANNELS[hash % BRACKET_CHANNELS.length];
}

function bracketBroadcastLine(kind, round, matchIdx, state) {
    if (state === 'done') return '<span class="bracket-channel is-done">Terminé</span>';
    if (state === 'live') return `<span class="bracket-channel is-live"><i aria-hidden="true"></i>En direct sur ${bracketAttr(bracketChannelFor(kind, round, matchIdx))}</span>`;
    return '<span class="bracket-channel">Match à venir</span>';
}

function buildBracketMatch(opts) {
    const kind = opts.kind === 'ldc' ? 'ldc' : 'cdf';
    const rows = (opts.rows || []).filter(Boolean).map(row => {
        const ready = !!row.ready;
        const name = row.name || 'En attente';
        const src = row.src ? ` data-src-round="${row.src.round}" data-src-match="${row.src.match}"` : '';
        const changeAttr = ready ? ` onchange="${opts.handler}(${opts.round}, ${row.matchIdx}, ${row.num}, this.value)"` : '';
        const disabledAttr = ready ? '' : ' disabled title="En attente des équipes / BYE"';
        return `<div class="bracket-row${row.winner ? ' is-winner' : ''}${ready ? '' : ' is-waiting'}" data-team="${bracketAttr(name)}" data-round="${opts.round}" data-match="${row.matchIdx}" data-slot="${row.num}"${src} tabindex="0">
            <img class="bracket-row__logo" src="${row.logo}" alt="" loading="lazy" decoding="async">
            <span class="bracket-row__name">${bracketAttr(name)}</span>
            <input class="bracket-row__score" type="number" min="0" inputmode="numeric" value="${row.score ?? ''}"${changeAttr}${disabledAttr} aria-label="Buts de ${bracketAttr(name)}">
            <span class="bracket-row__tick" aria-hidden="true">✓</span>
        </div>`;
    }).join('');
    const anyWinner = (opts.rows || []).some(row => row && row.winner);
    const broadcastState = anyWinner ? 'done' : (opts.live && !opts.waiting ? 'live' : 'upcoming');
    const footContent = `${opts.foot || ''}${bracketBroadcastLine(kind, opts.round, opts.matchIdx, broadcastState)}`;
    const foot = `<div class="bracket-match__foot">${footContent}</div>`;
    const qualify = opts.qualify ? `<div class="bracket-match__qualify">${opts.qualify}</div>` : '';
    return `<div class="bracket-match bracket-match--${kind}${opts.demi ? ' bracket-match--three' : ''}${opts.waiting ? ' is-waiting' : ''}" data-card="${opts.round}-${opts.matchIdx}">
        <div class="bracket-match__bar">
            <span class="bracket-match__mark" aria-hidden="true">${kind === 'ldc' ? '+' : 'be'}</span>
            <span class="bracket-match__brand">${kind === 'ldc' ? 'Canal Plours' : 'bePeluche Sports'}</span>
            <span class="bracket-match__meta">${opts.meta || 'Match ' + (opts.matchIdx + 1)}</span>
        </div>
        <div class="bracket-match__rows">${rows}</div>
        ${qualify}${foot}
    </div>`;
}

function commitBracket(container, html) {
    container.innerHTML = html;
    bindBracketEvents(container);
    drawBracketLines(container);
    observeBracket(container);
    if (typeof setTimeout === 'function') setTimeout(() => drawBracketLines(container), 260);
}

// Les polices et les écussons peuvent décaler la mise en page : on retrace quand la taille change.
function observeBracket(container) {
    if (!container || container.dataset.bracketObserved === '1' || typeof ResizeObserver !== 'function') return;
    const canvas = container.querySelector ? container.querySelector('.bracket-canvas') : null;
    if (!canvas) return;
    container.dataset.bracketObserved = '1';
    const observer = new ResizeObserver(() => drawBracketLines(container));
    observer.observe(canvas);
    container._bracketObserver = observer;
}

function getBracketShell(container) {
    return container && container.querySelector ? container.querySelector('.bracket-shell') : null;
}

function bindBracketEvents(container) {
    if (!container || typeof container.addEventListener !== 'function' || container.dataset.bracketBound === '1') return;
    container.dataset.bracketBound = '1';
    container.addEventListener('click', event => {
        const target = event.target;
        if (!target || typeof target.closest !== 'function') return;
        const chip = target.closest('[data-bracket-round]');
        if (chip) { scrollBracketRound(container, parseInt(chip.dataset.bracketRound, 10)); return; }
        if (target.closest('input, button')) return;
        const row = target.closest('.bracket-row');
        if (row) toggleBracketFocus(container, row.dataset.team);
    });
    container.addEventListener('keydown', event => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target && event.target.classList && event.target.classList.contains('bracket-row')) {
            event.preventDefault();
            toggleBracketFocus(container, event.target.dataset.team);
        }
    });
}

function scrollBracketRound(container, roundIndex) {
    const shell = getBracketShell(container);
    if (!shell) return;
    const scroll = shell.querySelector('.bracket-scroll');
    const column = shell.querySelector(`.bracket-round[data-round="${roundIndex}"]`);
    if (!scroll || !column || typeof scroll.scrollTo !== 'function') return;
    scroll.scrollTo({ left: Math.max(0, column.offsetLeft - 8), behavior: 'smooth' });
    shell.querySelectorAll('.bracket-nav__btn').forEach(btn => {
        btn.classList.toggle('is-active', parseInt(btn.dataset.bracketRound, 10) === roundIndex);
    });
}

function toggleBracketFocus(container, teamName) {
    const shell = getBracketShell(container);
    if (!shell) return;
    const key = String(teamName || '').trim();
    const current = String(shell.dataset.focus || '').trim();
    shell.dataset.focus = current.toLowerCase() === key.toLowerCase() ? '' : key;
    applyBracketFocus(shell);
}

function applyBracketFocus(shell) {
    if (!shell || !shell.dataset) return;
    const key = String(shell.dataset.focus || '').trim().toLowerCase();
    const same = value => String(value || '').trim().toLowerCase() === key;
    shell.classList.toggle('has-focus', !!key);
    shell.querySelectorAll('.bracket-row').forEach(row => row.classList.toggle('is-path', !!key && same(row.dataset.team)));
    shell.querySelectorAll('.bracket-match').forEach(card => card.classList.toggle('is-path', !!key && !!card.querySelector('.bracket-row.is-path')));
    shell.querySelectorAll('.bracket-line').forEach(line => line.classList.toggle('is-path', !!key && same(line.dataset.team)));
    const label = shell.querySelector('.bracket-focus-label');
    if (label) {
        label.hidden = !key;
        label.textContent = key ? `Parcours de ${shell.dataset.focus} — cliquez à nouveau sur le club pour tout réafficher` : '';
    }
}

// Traits de connexion : depuis le bord droit de la carte source jusqu'à la ligne d'équipe du tour suivant.
function drawBracketLines(container) {
    if (!container || typeof container.querySelector !== 'function') return;
    const canvas = container.querySelector('.bracket-canvas');
    const svg = container.querySelector('.bracket-lines');
    if (!canvas || !svg || typeof canvas.getBoundingClientRect !== 'function') return;
    const base = canvas.getBoundingClientRect();
    if (!base || !base.width) return;

    const cards = new Map();
    canvas.querySelectorAll('.bracket-match').forEach(card => cards.set(card.dataset.card, card));

    const paths = [];
    canvas.querySelectorAll('.bracket-row[data-src-match]').forEach(row => {
        const card = row.closest ? row.closest('.bracket-match') : null;
        const source = cards.get(`${row.dataset.srcRound}-${row.dataset.srcMatch}`);
        if (!card || !source) return;
        const from = source.getBoundingClientRect();
        const to = row.getBoundingClientRect();
        if (!from.width || !to.width) return;
        const x1 = from.right - base.left;
        const y1 = from.top - base.top + from.height / 2;
        const x2 = to.left - base.left;
        const y2 = to.top - base.top + to.height / 2;
        if (x2 <= x1) return;
        const busX = x1 + Math.max(14, (x2 - x1) / 2);
        const team = String(row.dataset.team || '');
        const winner = source.querySelector('.bracket-row.is-winner');
        const won = !!winner && String(winner.dataset.team || '').toLowerCase() === team.toLowerCase();
        paths.push({ d: `M${x1} ${y1} H${busX} V${y2} H${x2}`, team, won });
    });

    const width = canvas.scrollWidth || canvas.offsetWidth || Math.round(base.width);
    const height = canvas.scrollHeight || canvas.offsetHeight || Math.round(base.height);
    const markup = paths.map(p => `<path class="bracket-line${p.won ? ' is-won' : ''}" data-team="${bracketAttr(p.team)}" d="${p.d}"/>`).join('');
    const signature = `${width}x${height}:${markup.length}:${markup}`;
    if (svg.dataset.signature !== signature) {
        svg.dataset.signature = signature;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.setAttribute('width', width);
        svg.setAttribute('height', height);
        svg.innerHTML = markup;
    }
    applyBracketFocus(getBracketShell(container));
}

let bracketResizeTimer = null;
function redrawAllBrackets() {
    ['cdf-bracket-container', 'ldc-bracket-container'].forEach(id => {
        const container = document.getElementById(id);
        if (container) drawBracketLines(container);
    });
}

if (typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => {
        clearTimeout(bracketResizeTimer);
        bracketResizeTimer = setTimeout(redrawAllBrackets, 150);
    });
}

if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(() => redrawAllBrackets());
}

function renderCDFBracket() {
    const currentRound = bracketCurrentRound((typeof cdfData !== 'undefined' && cdfData.rounds) || {});
    const container = document.getElementById('cdf-bracket-container');
    if (!container || !cdfData.rounds || !cdfData.rounds[0]) return;

    const roundNames = CDF_ROUND_NAMES;
    let html = buildBracketShellOpen('cdf', roundNames, cdfData.rounds);

    for (let r = 0; r < roundNames.length; r++) {
        const roundMatches = cdfData.rounds[r];
        const roundCount = roundMatches ? roundMatches.filter(Boolean).length : 0;
        if (!roundMatches || roundCount === 0) break;

        html += `<div class="bracket-round" data-round="${r}">
            <div class="bracket-round__head">
                <span class="bracket-round__name">${roundNames[r] || 'Tour ' + (r + 1)}</span>
                <span class="bracket-round__count">${roundCount} match${roundCount > 1 ? 's' : ''}</span>
            </div>
            <div class="bracket-round__body">`;

        roundMatches.forEach((match, i) => {
            if (!match) return;

            // --- DEMIES : 1 seul match avec les 3 clubs restants ---
            if (match.team3 !== undefined) {
                const f = match.finalists || [];
                const matchReady = !!(match.team1 && match.team2 && match.team3 && !isByeTeam(match.team1) && !isByeTeam(match.team2) && !isByeTeam(match.team3));
                const dT1 = resolveCurrentClubName(match.team1), dT2 = resolveCurrentClubName(match.team2), dT3 = resolveCurrentClubName(match.team3);
                html += buildBracketMatch({
                    kind: 'cdf',
                    handler: 'updateCDFScore',
                    round: r,
                    matchIdx: i,
                    demi: true,
                    waiting: !matchReady,
                live: currentRound === r,
                    meta: `Match ${i + 1} · 3 clubs`,
                    qualify: match.finalists && match.finalists.length === 2 ? `Qualifiés en finale : ${match.finalists.map(resolveCurrentClubName).join(' & ')}` : '',
                    foot: 'Le plus grand nombre de buts passe',
                    rows: [
                        { name: dT1, logo: dT1 ? getClubLogo(dT1) : `${BASE_URL}${FALLBACK_LOGO}`, score: match.score1, winner: f.includes(match.team1), num: 1, matchIdx: i, ready: matchReady, src: bracketSourceFor('cdf', r, i, 1) },
                        { name: dT2, logo: dT2 ? getClubLogo(dT2) : `${BASE_URL}${FALLBACK_LOGO}`, score: match.score2, winner: f.includes(match.team2), num: 2, matchIdx: i, ready: matchReady, src: bracketSourceFor('cdf', r, i, 2) },
                        { name: dT3, logo: dT3 ? getClubLogo(dT3) : `${BASE_URL}${FALLBACK_LOGO}`, score: match.score3, winner: f.includes(match.team3), num: 3, matchIdx: i, ready: matchReady, src: bracketSourceFor('cdf', r, i, 3) }
                    ]
                });
                return;
            }

            const dTeam1 = resolveCurrentClubName(match.team1), dTeam2 = resolveCurrentClubName(match.team2);
            const logo1 = dTeam1 ? getClubLogo(dTeam1) : `${BASE_URL}${FALLBACK_LOGO}`;
            const logo2 = dTeam2 ? getClubLogo(dTeam2) : `${BASE_URL}${FALLBACK_LOGO}`;
            // Un match n'est saisissable que si les 2 équipes sont connues et qu'aucune n'est un BYE (déjà tranché au tirage)
            const matchReady = !!(match.team1 && match.team2 && !isByeTeam(match.team1) && !isByeTeam(match.team2));
            const penaltyNote = match.penaltyShootout ? `Tirs au but · ${resolveCurrentClubName(match.penaltyWinner)} (${match.penaltyScore1 ?? '?'}-${match.penaltyScore2 ?? '?'})` : '';
            html += buildBracketMatch({
                kind: 'cdf',
                handler: 'updateCDFScore',
                round: r,
                matchIdx: i,
                waiting: !matchReady,
                live: currentRound === r,
                meta: match.date ? bracketAttr(match.date) : `Match ${i + 1}`,
                foot: match.team3 !== undefined ? (penaltyNote || 'Le plus grand nombre de buts passe') : buildPenaltyFootHTML('cdf', match, r, i, penaltyNote || (matchReady ? '' : 'En attente des équipes')),
                rows: [
                    { name: dTeam1, logo: logo1, score: match.score1, winner: !!match.winner && match.winner === match.team1, num: 1, matchIdx: i, ready: matchReady, src: bracketSourceFor('cdf', r, i, 1) },
                    { name: dTeam2, logo: logo2, score: match.score2, winner: !!match.winner && match.winner === match.team2, num: 2, matchIdx: i, ready: matchReady, src: bracketSourceFor('cdf', r, i, 2) }
                ]
            });
        });
        html += '</div></div>';
    }

    html += '</div></div>';

    // Afficher le champion si la finale est jouée et a un vainqueur
    const finalRoundIdx = roundNames.length - 1;
    if (cdfData.rounds[finalRoundIdx] && cdfData.rounds[finalRoundIdx][0] && cdfData.rounds[finalRoundIdx][0].winner) {
        cdfData.champion = cdfData.rounds[finalRoundIdx][0].winner;
        const championCDF = resolveCurrentClubName(cdfData.champion);
        html += `<div style="text-align:center; margin: 20px;"><span class="cdf-final-badge cdf-final-badge--cdf"><svg class="trophee trophee--cdf" aria-hidden="true" focusable="false"><use href="#trophee-cdf"/></svg> Champion CDF : ${championCDF}</span></div>`;
        // Auto-ajouter le trophée CDF au palmarès (une seule fois par saison)
        if (!palmaresData[championCDF]) palmaresData[championCDF] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
        if (!cdfData._trophyAwarded) {
            palmaresData[championCDF]['CDF']++;
            cdfData._trophyAwarded = true;
            launchConfetti('CDF');
            savePalmaresToDrive();
            saveCDFToDrive();
            populatePalmaresTable();
        }
        const celebrationDiv = document.getElementById('cdf-champion-celebration');
        if (celebrationDiv) {
            celebrationDiv.style.display = 'block';
            celebrationDiv.innerHTML = `
                <div style="text-align:center; margin-top: 20px;">
                    <img src="${getClubLogo(championCDF)}" alt="${championCDF}" style="width: 90px; height: 90px; object-fit: contain; border-radius: 12px; background: #fff; padding: 8px; box-shadow: 0 0 25px rgba(255,193,7,0.6); display: block; margin: 0 auto 10px;">
                    <h3 style="color: var(--accent-gold); text-shadow: 0 0 15px rgba(255,193,7,0.5);"><svg class="trophee trophee--cdf" style="--t:3.4em;vertical-align:-0.45em" aria-hidden="true" focusable="false"><use href="#trophee-cdf"/></svg> ${championCDF} remporte la Coupe de France !</h3>
                    <img src="${BASE_URL}peluches-celebration.webp" alt="Célébration" loading="lazy" decoding="async" style="max-width: 100%; border-radius: 12px; margin-top: 15px; box-shadow: 0 8px 25px rgba(0,0,0,0.2);">
                </div>`;
        }
    }

    html += '</div>';
    commitBracket(container, html);
}

// Fait avancer un vainqueur vers le tour suivant (helper partagé CDF/BYE)
function advanceCDFWinner(round, matchIdx, winner) {
    if (!cdfData.rounds[round] || !cdfData.rounds[round][matchIdx]) return;
    const match = cdfData.rounds[round][matchIdx];
    match.winner = winner;

    if (round === 0) {
        // 8èmes (6 matchs) -> Quarts (3 matchs) : appariement standard 2 par 2
        const nextRound = 1;
        const nextMatchIdx = Math.floor(matchIdx / 2);
        const isFirstOfPair = matchIdx % 2 === 0;

        if (!cdfData.rounds[nextRound]) cdfData.rounds[nextRound] = [];
        if (!cdfData.rounds[nextRound][nextMatchIdx]) {
            cdfData.rounds[nextRound][nextMatchIdx] = { team1: null, team2: null, score1: null, score2: null };
        }
        if (isFirstOfPair) cdfData.rounds[nextRound][nextMatchIdx].team1 = winner;
        else cdfData.rounds[nextRound][nextMatchIdx].team2 = winner;

        // Si le match du tour suivant est désormais complet avec un BYE, le résoudre en cascade
        resolveCDFByeMatch(nextRound, nextMatchIdx);
    } else if (round === 1) {
        // Quarts (3 matchs) -> Demies : attendre les 3 vainqueurs
        buildCDFDemies();
    } else if (round === 2) {
        // Demies (match à 3) joué -> classement par buts pour la finale
        resolveCDFDemies();
    }
    // Finale (round 3) : champion déterminé dans renderCDFBracket

    renderCDFBracket();
}

// Résout automatiquement un match dont une équipe est un BYE (qualification directe)
function resolveCDFByeMatch(round, matchIdx) {
    const match = cdfData.rounds[round] && cdfData.rounds[round][matchIdx];
    if (!match || !match.team1 || !match.team2 || match.winner) return;
    if (!isByeTeam(match.team1) && !isByeTeam(match.team2)) return;

    // Si les deux équipes sont des BYE, l'une d'elles passe (cas extrême)
    const realTeam = isByeTeam(match.team1) ? match.team2 : match.team1;
    advanceCDFWinner(round, matchIdx, realTeam);
}

// Demies : les 3 vainqueurs des quarts se rencontrent dans UN SEUL match à 3 clubs
function buildCDFDemies() {
    const quarters = cdfData.rounds[1];
    if (!quarters || quarters.length < 3) return;
    const winners = quarters.slice(0, 3).map(q => q && q.winner);
    if (!winners.every(w => w)) return; // pas encore les 3 vainqueurs
    if (cdfData.rounds[2] && cdfData.rounds[2][0] && cdfData.rounds[2][0].team3) return; // déjà construit

    const [A, B, C] = winners;
    cdfData.rounds[2] = [
        { team1: A, team2: B, team3: C, score1: null, score2: null, score3: null }
    ];
}

// Demies (1 match à 3 clubs) : les 2 clubs avec le plus de buts vont en finale
function simulatePenaltyShootout(teamA, teamB) {
    // Séance de tirs au but : 5 tirs par équipe, puis mort subite.
    let scoreA = 0, scoreB = 0;
    const marque = () => Math.random() < 0.75;
    for (let i = 0; i < 5; i++) {
        if (marque()) scoreA++;
        if (marque()) scoreB++;
    }
    while (scoreA === scoreB) {
        if (marque()) scoreA++;
        if (marque()) scoreB++;
    }
    return { winner: scoreA > scoreB ? teamA : teamB, score1: scoreA, score2: scoreB };
}

// ==================== TIRS AU BUT INTERACTIFS ====================
let penaltyShootoutState = null;

function getPenaltyShooters(teamName) {
    const clubId = resolvePlayerClubId(teamName);
    let players = [];
    try { players = playersOfClub(clubId, 'ATT').filter(player => player.active !== false); } catch (error) { players = []; }
    if (players.length > 0) return players.map(player => ({ id: player.id, name: player.name }));
    return [{ id: null, name: 'Tireur 1' }, { id: null, name: 'Tireur 2' }, { id: null, name: 'Tireur 3' }];
}

function clearPenaltyShootout(match) {
    if (!match) return;
    match.penaltyShootout = false;
    match.penaltyWinner = null;
    match.penaltyScore1 = null;
    match.penaltyScore2 = null;
    if (match.penaltyKicks) delete match.penaltyKicks;
}

function createPenaltyShootoutState(comp, round, matchIdx) {
    const data = comp === 'cdf' ? cdfData : ldcData;
    const match = data?.rounds?.[round]?.[matchIdx];
    if (!match || !match.team1 || !match.team2) return null;
    if (typeof match.score1 !== 'number' || typeof match.score2 !== 'number' || match.score1 !== match.score2) return null;
    return {
        comp, round, matchIdx,
        team1: match.team1, team2: match.team2,
        score1: 0, score2: 0,
        kicks1: [], kicks2: [],
        shooterIndex1: 0, shooterIndex2: 0,
        shooters1: getPenaltyShooters(match.team1),
        shooters2: getPenaltyShooters(match.team2),
        turn: 1, suddenDeath: false, finished: false, winner: null,
        message: 'À toi de jouer : choisis un tireur et une direction.',
        detail: '', lastKick: null
    };
}

function penaltyKicks(state) { return state.kicks1.length + state.kicks2.length; }

function isPenaltyShootoutDecided(state) {
    if (!state) return false;
    const taken1 = state.kicks1.length, taken2 = state.kicks2.length;
    if (!state.suddenDeath) {
        // Arrêt anticipé : si l'avance est supérieure aux tirs restants de l'adversaire.
        const remaining1 = Math.max(0, 5 - taken1);
        const remaining2 = Math.max(0, 5 - taken2);
        if (state.score1 > state.score2 + remaining2) return true;
        if (state.score2 > state.score1 + remaining1) return true;
        if (taken1 >= 5 && taken2 >= 5) {
            if (state.score1 !== state.score2) return true;
            state.suddenDeath = true;
        }
        return false;
    }
    return taken1 === taken2 && taken1 >= 6 && state.score1 !== state.score2;
}

function renderPenaltyShootout() {
    const state = penaltyShootoutState;
    const modal = document.getElementById('penalty-modal');
    if (!state || !modal) return;
    const announcer = document.getElementById('penalty-announcer');
    if (announcer) {
        announcer.textContent = state.finished
            ? `${resolveCurrentClubName(state.winner)} remporte la séance ${state.score1}-${state.score2}.`
            : `${state.message || ''}${state.detail ? ` ${state.detail}` : ''}`;
    }
    const title = document.getElementById('penalty-title');
    if (title) title.innerHTML = `<i class="fas fa-futbol"></i> ${escapeStandingsHTML(resolveCurrentClubName(state.team1))} - ${escapeStandingsHTML(resolveCurrentClubName(state.team2))}`;
    const currentTeam = state.turn === 1 ? state.team1 : state.team2;
    const currentShooters = state.turn === 1 ? state.shooters1 : state.shooters2;
    const currentIndex = state.turn === 1 ? state.shooterIndex1 : state.shooterIndex2;
    const historyLine = (team, kicks) => `<div class="penalty-history__line">
        <span class="penalty-history__name">${escapeStandingsHTML(resolveCurrentClubName(team))}</span>
        <span class="penalty-dots">${kicks.length ? kicks.map((kick, index) => `<span class="penalty-dot ${kick.scored ? 'is-goal' : 'is-miss'}" title="Tir ${index + 1} · ${escapeStandingsHTML(kick.shooter)} · ${kick.scored ? 'but' : 'arrêt'}">${kick.scored ? '●' : '×'}</span>`).join('') : '<span class="penalty-dot">—</span>'}</span>
    </div>`;
    const keeperClass = state.lastKick ? `is-${state.lastKick.keeperDive}` : '';
    const finishedBlock = state.finished ? `<div class="penalty-finished">
        <strong>${escapeStandingsHTML(resolveCurrentClubName(state.winner))} remporte la séance ${state.score1}-${state.score2}.</strong>
        <button class="btn btn-success" type="button" onclick="validatePenaltyShootout()"><i class="fas fa-check"></i> Valider la séance</button>
    </div>` : `<div class="penalty-controls">
        <label>Tireur
            <select id="penalty-shooter">${currentShooters.map((player, index) => `<option value="${index}" ${index === currentIndex ? 'selected' : ''}>${escapeStandingsHTML(player.name)}</option>`).join('')}</select>
        </label>
        <div class="penalty-directions">
            <button class="btn" type="button" onclick="takePenaltyShot('gauche')"><i class="fas fa-arrow-left"></i> Gauche</button>
            <button class="btn" type="button" onclick="takePenaltyShot('centre')">Centre</button>
            <button class="btn" type="button" onclick="takePenaltyShot('droite')">Droite <i class="fas fa-arrow-right"></i></button>
        </div>
    </div>`;
    const body = document.getElementById('penalty-body');
    if (body) {
        body.innerHTML = `<div class="penalty-board">
            <div class="penalty-team"><img src="${getClubLogo(state.team1)}" alt=""><span>${escapeStandingsHTML(resolveCurrentClubName(state.team1))}</span></div>
            <div class="penalty-board__score">${state.score1} - ${state.score2}</div>
            <div class="penalty-team penalty-team--right"><span>${escapeStandingsHTML(resolveCurrentClubName(state.team2))}</span><img src="${getClubLogo(state.team2)}" alt=""></div>
            <div class="penalty-board__round">${state.suddenDeath ? 'Mort subite' : `Tirs ${Math.min(5, Math.max(state.kicks1.length, state.kicks2.length) + 1)} / 5`} · ${penaltyKicks(state)} tir${penaltyKicks(state) > 1 ? 's' : ''} tiré${penaltyKicks(state) > 1 ? 's' : ''}</div>
        </div>
        <div class="penalty-stage">
            <div class="penalty-stage__goal"><span class="penalty-stage__keeper ${keeperClass}">🧸</span></div>
            <div class="penalty-stage__message">${escapeStandingsHTML(state.message)}</div>
            <div class="penalty-stage__detail">${escapeStandingsHTML(state.detail)}</div>
        </div>
        <div class="penalty-history">
            ${historyLine(state.team1, state.kicks1)}
            ${historyLine(state.team2, state.kicks2)}
        </div>
        ${finishedBlock}`;
    }
    openModalAccessible(modal);
}

function openPenaltyShootout(comp, round, matchIdx) {
    const state = createPenaltyShootoutState(comp, round, matchIdx);
    const modal = document.getElementById('penalty-modal');
    if (!state || !modal || typeof requestAnimationFrame !== 'function') {
        // Environnement de test / modale absente : on garde l'ancien comportement automatique.
        const data = comp === 'cdf' ? cdfData : ldcData;
        const match = data?.rounds?.[round]?.[matchIdx];
        if (!match) return false;
        const seance = simulatePenaltyShootout(match.team1, match.team2);
        applyPenaltyShootoutResult(comp, round, matchIdx, seance.winner, seance.score1, seance.score2, []);
        return false;
    }
    penaltyShootoutState = state;
    renderPenaltyShootout();
    return true;
}
window.openPenaltyShootout = openPenaltyShootout;

function takePenaltyShot(direction) {
    const state = penaltyShootoutState;
    if (!state || state.finished) return;
    const teamKey = state.turn;
    const shooters = teamKey === 1 ? state.shooters1 : state.shooters2;
    const select = document.getElementById('penalty-shooter');
    const selectedIndex = select ? Math.max(0, Math.min(shooters.length - 1, parseInt(select.value, 10) || 0)) : 0;
    const shooter = shooters[selectedIndex]?.name || 'Tireur';
    if (teamKey === 1) state.shooterIndex1 = (selectedIndex + 1) % shooters.length;
    else state.shooterIndex2 = (selectedIndex + 1) % shooters.length;

    const directions = ['gauche', 'centre', 'droite'];
    const keeperDive = directions[Math.floor(Math.random() * directions.length)];
    const successChance = direction === keeperDive ? 0.42 : (direction === 'centre' ? 0.78 : 0.86);
    const scored = Math.random() < successChance;
    const kick = { team: teamKey, shooter, direction, keeperDive, scored };
    if (teamKey === 1) { state.kicks1.push(kick); if (scored) state.score1++; }
    else { state.kicks2.push(kick); if (scored) state.score2++; }
    state.lastKick = kick;
    state.message = scored ? `But de ${shooter} !` : `Arrêt du gardien sur ${shooter} !`;
    state.detail = `Le gardien plonge à ${keeperDive}.`;
    if (isPenaltyShootoutDecided(state)) {
        state.finished = true;
        state.winner = state.score1 > state.score2 ? state.team1 : state.team2;
    } else {
        state.turn = teamKey === 1 ? 2 : 1;
    }
    renderPenaltyShootout();
}
window.takePenaltyShot = takePenaltyShot;

function applyPenaltyShootoutResult(comp, round, matchIdx, winner, score1, score2, kicks) {
    const data = comp === 'cdf' ? cdfData : ldcData;
    const match = data?.rounds?.[round]?.[matchIdx];
    if (!match) return;
    match.penaltyShootout = true;
    match.penaltyWinner = winner;
    match.penaltyScore1 = score1;
    match.penaltyScore2 = score2;
    if (kicks && kicks.length) match.penaltyKicks = kicks;
    match.winner = winner;
    if (comp === 'cdf') { advanceCDFWinner(round, matchIdx, winner); saveCDFToDrive(); renderCDFBracket(); }
    else { advanceLDCWinner(round, matchIdx, winner); saveLDCToDrive(); renderLDCBracket(); }
    showMessage(`${resolveCurrentClubName(winner)} l'emporte ${score1}-${score2} aux tirs au but !`, 4000);
}

function validatePenaltyShootout() {
    const state = penaltyShootoutState;
    if (!state || !state.finished) return;
    const data = state.comp === 'cdf' ? cdfData : ldcData;
    const match = data?.rounds?.[state.round]?.[state.matchIdx];
    if (!match) return;
    applyPenaltyShootoutResult(state.comp, state.round, state.matchIdx, state.winner, state.score1, state.score2,
        [...state.kicks1.map(kick => Object.assign({ team: state.team1 }, kick)), ...state.kicks2.map(kick => Object.assign({ team: state.team2 }, kick))]);
    closePenaltyShootout();
}
window.validatePenaltyShootout = validatePenaltyShootout;

function closePenaltyShootout() {
    penaltyShootoutState = null;
    const modal = document.getElementById('penalty-modal');
    if (modal) modal.classList.remove('active');
}
window.closePenaltyShootout = closePenaltyShootout;

function buildPenaltyFootHTML(comp, match, round, matchIdx, penaltyNote) {
    if (!match) return penaltyNote || '';
    const tied = typeof match.score1 === 'number' && typeof match.score2 === 'number' && match.score1 === match.score2;
    const pending = tied && !match.winner && !match.penaltyShootout
        ? `<button class="bracket-penalty-btn" type="button" onclick="openPenaltyShootout('${comp}', ${round}, ${matchIdx})">Tirs au but</button>`
        : '';
    return `${penaltyNote || ''}${pending}`;
}

function resolveCDFDemies() {
    const demie = cdfData.rounds[2] && cdfData.rounds[2][0];
    if (!demie || !demie.team3) return;
    if (!demie.team1 || !demie.team2 || !demie.team3) return;
    if (demie.score1 === null || demie.score2 === null || demie.score3 === null) return;
    // Ne pas écraser une finale déjà jouée (si un score de la demie est modifié ensuite)
    if (cdfData.rounds[3] && cdfData.rounds[3][0] && cdfData.rounds[3][0].winner) return;

    const entries = [
        { t: demie.team1, g: demie.score1 },
        { t: demie.team2, g: demie.score2 },
        { t: demie.team3, g: demie.score3 }
    ];
    // Tri par buts marqués (décroissant) ; égalité parfaite = ordre du tirage conservé (pas de hasard)
    const ranked = entries.sort((a, b) => b.g - a.g).map(e => e.t);
    if (ranked.length < 2) return;

    demie.finalists = [ranked[0], ranked[1]];
    cdfData.rounds[3] = [{ team1: ranked[0], team2: ranked[1], score1: null, score2: null }];
}

window.updateCDFScore = function (round, matchIdx, goalNum, value) {
    if (!cdfData.rounds[round]) return;
    const match = cdfData.rounds[round][matchIdx];
    if (!match) return;

    // Demies : match à 3 clubs (3 scores saisis) -> 2 finalistes par classement des buts
    if (match.team3 !== undefined) {
        if (goalNum === 1) match.score1 = value === '' ? null : parseInt(value);
        else if (goalNum === 2) match.score2 = value === '' ? null : parseInt(value);
        else match.score3 = value === '' ? null : parseInt(value);
        if (match.score1 !== null && match.score2 !== null && match.score3 !== null) {
            resolveCDFDemies();
        }
        saveCDFToDrive();
        renderCDFBracket();
        return;
    }

    if (goalNum === 1) match.score1 = value === '' ? null : parseInt(value);
    else match.score2 = value === '' ? null : parseInt(value);

    if (match.score1 !== null && match.score2 !== null && match.team1 && match.team2) {
        // Un match avec un BYE est déjà tranché au tirage
        let winner;
        if (isByeTeam(match.team1)) winner = match.team2;
        else if (isByeTeam(match.team2)) winner = match.team1;
        else if (match.score1 > match.score2) { winner = match.team1; clearPenaltyShootout(match); }
        else if (match.score2 > match.score1) { winner = match.team2; clearPenaltyShootout(match); }
        else {
            // Égalité : on ouvre la séance interactive. Le vainqueur ne sera fixé
            // qu'à la validation de la séance (ou par le bouton « Tirs au but »).
            clearPenaltyShootout(match);
            match.winner = null;
            openPenaltyShootout('cdf', round, matchIdx);
            saveCDFToDrive();
            renderCDFBracket();
            return;
        }

        match.winner = winner;
        advanceCDFWinner(round, matchIdx, winner);
    }
    saveCDFToDrive();
};

document.getElementById('tirage-cdf-btn')?.addEventListener('click', () => {
    startCDFDraw();
});

document.getElementById('reset-cdf-btn')?.addEventListener('click', () => {
    if (!confirm("Reset la saison CDF actuelle ?")) return;
    // Réinitialise la saison active (toutes les saisons restent conservées)
    const active = getActiveCompSeason('cdf');
    if (active) { active.participants = []; active.currentRound = 0; active.rounds = {}; active.champion = null; active._trophyAwarded = false; }
    cdfData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: cdfData.seasons, active_season_id: cdfData.active_season_id, fileId: cdfData.fileId, filename: 'peluches_cdf_data.json' };
    resetCompUI('cdf');
    populateCompSeasonSelector('cdf');
    saveCDFToDrive();
    showMessage("CDF réinitialisée.", 2000);
});

document.getElementById('reset-ldc-btn')?.addEventListener('click', () => {
    if (!confirm("Reset la saison LDC actuelle ?")) return;
    const active = getActiveCompSeason('ldc');
    if (active) { active.participants = []; active.currentRound = 0; active.rounds = {}; active.champion = null; active._trophyAwarded = false; }
    ldcData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: ldcData.seasons, active_season_id: ldcData.active_season_id, fileId: ldcData.fileId, filename: 'peluches_ldc_data.json' };
    resetCompUI('ldc');
    populateCompSeasonSelector('ldc');
    saveLDCToDrive();
    showMessage("LDC réinitialisée.", 2000);
});

function populateCDF() {
    populateCompSeasonSelector('cdf');
    const drawSection = document.getElementById('cdf-draw-section');
    if (drawSection) drawSection.style.display = 'none';
    if (cdfData.rounds && Object.keys(cdfData.rounds).length > 0) {
        renderCDFBracket();
    }
    // Le bouton Tirage reste visible si le tirage n'est pas terminé (6 matchs en 8èmes)
    const expectedMatches = Math.floor((cdfData.participants.length || 16) / 2);
    const drawComplete = !!(cdfData.rounds[0] && cdfData.rounds[0].filter(Boolean).length >= expectedMatches);
    document.getElementById('tirage-cdf-btn').style.display = drawComplete ? 'none' : 'inline-block';
}

// ==================== LDC ====================
// ---- LDC : comme la CDF, tirage 100% auto + saisie des scores ----
// 32 clubs (internationaux + nationaux choisis) : 32èmes -> 16èmes -> 8èmes -> Quarts -> Demies -> Finale
const LDC_ROUND_NAMES = ['32èmes', '16èmes', '8èmes', 'Quarts', 'Finale'];
const LDC_FINAL_ROUND = LDC_ROUND_NAMES.length - 1;
const LDC_TARGET_CLUBS = 32; // 32èmes de finale
let ldcEditingIntl = null; // club international en cours de modification (formulaire)

function ldcLeagueTeams(leagueId) {
    return leagueId === 'l3' ? (leagueDataStore.l3.clubs || {}) : (leagueDataStore[leagueId].teams || {});
}

function renderLDCSetupPanel() {
    const panel = document.getElementById('ldc-setup-panel');
    if (!panel) return;
    const clubs = ldcClubsData.clubs || {};
    const names = Object.keys(clubs).sort((a, b) => a.localeCompare(b));

    // ---- Places restantes (32 clubs au total) ----
    let html = '<div class="ldc-selection-summary" id="ldc-selection-summary"></div>';

    // ---- Clubs internationaux ----
    html += '<h4>🌍 Clubs internationaux <span style="font-size:0.8rem; font-weight:normal; opacity:0.8;">(aucune stat, non sélectionnables en L1/L2/L3)</span></h4>';
    html += '<div class="ldc-intl-list">';
    if (names.length === 0) html += '<p style="opacity:0.75; font-size:0.9rem;">Aucun club international pour l\'instant — ajoutez-en ci-dessous.</p>';
    names.forEach(name => {
        const c = clubs[name];
        const safeName = name.replace(/['"]/g, '');
        const intlShot = getClubTribune(name);
        html += `<div class="ldc-intl-item">
            ${intlShot ? `<img class="ldc-intl-shot" src="${intlShot.card}" width="760" height="428" loading="lazy" decoding="async" alt="Tribune de ${name}">` : ''}
            <img src="${getClubLogo(name)}" alt="${name}">
            <span><strong>${name}</strong>${c.country ? ` <span style="opacity:0.7;">(${c.country})</span>` : ''}</span>
            <button class="btn btn-sm" onclick="editLDCInternationalClub('${safeName}')"><i class="fas fa-pen"></i> Modifier</button>
            <button class="btn btn-sm" style="background:var(--neon-red);" onclick="deleteLDCInternationalClub('${safeName}')"><i class="fas fa-trash"></i></button>
        </div>`;
    });
    html += '</div>';

    html += `<div class="ldc-intl-form">
        <span class="ldc-intl-form-title">➕ Ajouter un club international</span>
        <input type="text" id="ldc-intl-name" placeholder="Nom du club (ex : Bayern Peluche)">
        <input type="text" id="ldc-intl-country" placeholder="Pays (optionnel)">
        <select id="ldc-intl-logo">`;
    getVisibleCatalogLogos().forEach(l => {
        const sel = l.filename === FALLBACK_LOGO ? ' selected' : '';
        html += `<option value="${l.filename}"${sel}>${l.name}</option>`;
    });
    html += `</select>
        <button class="btn btn-success" id="ldc-intl-submit" onclick="submitLDCInternationalClub()"><i class="fas fa-plus"></i> Ajouter le club</button>
        <button class="btn btn-sm" id="ldc-intl-cancel" style="display:none; background:#6c757d;" onclick="cancelEditLDCInternationalClub()">Annuler</button>
    </div>`;

    // ---- Choix des clubs nationaux (sous-panneau séparé pour ne pas effacer le formulaire) ----
    html += '<div class="ldc-nat-section" id="ldc-nat-panel"></div>';
    panel.innerHTML = html;
    renderLDCNationalPanel();
    renderLDCSelectionSummary();
}

function renderLDCNationalPanel() {
    const natPanel = document.getElementById('ldc-nat-panel');
    if (!natPanel) return;
    let html = '<h4>🇫🇷 Clubs nationaux participants</h4>';
    [['l1', 'Ligue 1'], ['l2', 'Ligue 2'], ['l3', 'Ligue 3']].forEach(([lg, label]) => {
        const teamNames = Object.keys(ldcLeagueTeams(lg));
        const sel = ldcNationalSelection[lg] || [];
        html += `<div class="ldc-nat-league"><strong>${label}</strong> (${sel.length}/${teamNames.length})`;
        if (teamNames.length > 0) {
            html += ` <button class="btn btn-sm" onclick="onLDCNationalSelectAll('${lg}', true)">Tout</button> <button class="btn btn-sm" onclick="onLDCNationalSelectAll('${lg}', false)">Aucun</button>`;
        }
        html += `<div class="ldc-nat-checks">`;
        teamNames.forEach(n => {
            const checked = sel.includes(n) ? 'checked' : '';
            html += `<label class="ldc-nat-check"><input type="checkbox" data-league="${lg}" data-club="${n}" ${checked} onchange="onLDCNationalToggle('${lg}', this)"> ${n}</label>`;
        });
        html += '</div></div>';
    });
    natPanel.innerHTML = html;
    renderLDCSelectionSummary();
}

function fillLDCIntlForm(name, country, logo) {
    const nameEl = document.getElementById('ldc-intl-name');
    const countryEl = document.getElementById('ldc-intl-country');
    const logoEl = document.getElementById('ldc-intl-logo');
    if (nameEl) nameEl.value = name || '';
    if (countryEl) countryEl.value = country || '';
    if (logoEl) logoEl.value = logo || FALLBACK_LOGO;
    const submitBtn = document.getElementById('ldc-intl-submit');
    const cancelBtn = document.getElementById('ldc-intl-cancel');
    if (submitBtn) submitBtn.innerHTML = ldcEditingIntl ? '<i class="fas fa-check"></i> Enregistrer la modification' : '<i class="fas fa-plus"></i> Ajouter le club';
    if (cancelBtn) cancelBtn.style.display = ldcEditingIntl ? 'inline-block' : 'none';
}

window.submitLDCInternationalClub = function () {
    const nameEl = document.getElementById('ldc-intl-name');
    if (!nameEl || !nameEl.value.trim()) { showMessage("Donnez un nom au club international.", 3000, true); return; }
    let name = nameEl.value.trim().replace(/["']/g, '');
    const country = (document.getElementById('ldc-intl-country')?.value || '').trim();
    const logo = (document.getElementById('ldc-intl-logo')?.value || FALLBACK_LOGO);
    const clubs = ldcClubsData.clubs;
    if (ldcEditingIntl && ldcEditingIntl !== name) delete clubs[ldcEditingIntl];
    clubs[name] = { logo, country };
    ldcEditingIntl = null;
    fillLDCIntlForm('', '', '');
    saveLDClubsToDrive();
    renderLDCSetupPanel();
    showMessage(`Club international "${name}" enregistré !`, 2000);
};

window.editLDCInternationalClub = function (name) {
    const c = ldcClubsData.clubs[name];
    if (!c) return;
    ldcEditingIntl = name;
    fillLDCIntlForm(name, c.country || '', c.logo || '');
    document.getElementById('ldc-intl-name')?.focus();
    document.getElementById('ldc-setup-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.cancelEditLDCInternationalClub = function () {
    ldcEditingIntl = null;
    fillLDCIntlForm('', '', '');
};

window.deleteLDCInternationalClub = function (name) {
    if (!confirm(`Supprimer le club international "${name}" ?`)) return;
    delete ldcClubsData.clubs[name];
    if (ldcEditingIntl === name) { ldcEditingIntl = null; fillLDCIntlForm('', '', ''); }
    saveLDClubsToDrive();
    renderLDCSetupPanel();
};

window.onLDCNationalToggle = function (league, checkboxEl) {
    const sel = ldcNationalSelection[league] || (ldcNationalSelection[league] = []);
    const idx = sel.indexOf(checkboxEl.dataset.club);
    if (checkboxEl.checked && idx === -1) sel.push(checkboxEl.dataset.club);
    if (!checkboxEl.checked && idx !== -1) sel.splice(idx, 1);
    saveLDClubsToDrive();
    renderLDCNationalPanel();
};

window.onLDCNationalSelectAll = function (league, checked) {
    ldcNationalSelection[league] = checked ? Object.keys(ldcLeagueTeams(league)) : [];
    saveLDClubsToDrive();
    renderLDCNationalPanel();
};

function startLDCDraw() {
    const drawSection = document.getElementById('ldc-draw-section');
    if (!drawSection) return;

    ensureCompActiveSeason('ldc');

    document.getElementById('tirage-ldc-btn').style.display = 'none';
    document.getElementById('ldc-bracket-container').innerHTML = '';
    const celebrationDiv = document.getElementById('ldc-champion-celebration');
    if (celebrationDiv) { celebrationDiv.style.display = 'none'; celebrationDiv.innerHTML = ''; }

    // Participants : clubs internationaux + clubs nationaux choisis (filtrés sur l'effectif actuel : un club renommé/échangé depuis la sélection est ignoré)
    const intl = Object.keys(ldcClubsData.clubs || {});
    const nat = [];
    [['l1', ldcNationalSelection.l1 || []], ['l2', ldcNationalSelection.l2 || []], ['l3', ldcNationalSelection.l3 || []]].forEach(([lg, sel]) => {
        const teams = ldcLeagueTeams(lg);
        sel.forEach(n => { if (teams[n]) nat.push(n); });
    });
    // Dédoublonnage (un club international ne doit pas être aussi en ligue)
    const seen = new Set();
    ldcData.participants = [];
    [...intl, ...nat].forEach(n => { if (!seen.has(n)) { seen.add(n); ldcData.participants.push(n); } });
    ldcData.currentRound = 0;
    ldcData.rounds = {};
    ldcData.champion = null;
    ldcData._trophyAwarded = false;

    if (ldcData.participants.length < 2) {
        showMessage("Il faut au moins 2 clubs (internationaux + nationaux choisis) pour la LDC.", 4000, true);
        document.getElementById('tirage-ldc-btn').style.display = 'inline-block';
        return;
    }

    if (ldcData.participants.length < 16) {
        showMessage("Seulement " + ldcData.participants.length + " clubs réels : des BYE pourraient aller loin dans le tableau.", 4500);
    }

    // Compléter avec des BYE jusqu'à 32 équipes (32èmes de finale)
    let byeCounter = 1;
    while (ldcData.participants.length < LDC_TARGET_CLUBS) {
        ldcData.participants.push(`BYE ${byeCounter++}`);
    }

    // TIRAGE AU SORT 100% AUTOMATIQUE : mélange puis appariement direct 2 à 2 (16 matchs de 32èmes)
    const shuffled = [...ldcData.participants].sort(() => Math.random() - 0.5);
    ldcData.rounds[0] = [];

    for (let i = 0; i < shuffled.length; i += 2) {
        const matchIdx = ldcData.rounds[0].length;
        const team1 = shuffled[i];
        const team2 = shuffled[i + 1];
        ldcData.rounds[0].push({ team1, team2, score1: null, score2: null });
        const matchNum = matchIdx + 1;

        if (isByeTeam(team1) && !isByeTeam(team2)) {
            advanceLDCWinner(0, matchIdx, team2);
        } else if (isByeTeam(team2) && !isByeTeam(team1)) {
            advanceLDCWinner(0, matchIdx, team1);
        } else if (isByeTeam(team1) && isByeTeam(team2)) {
            advanceLDCWinner(0, matchIdx, team1);
        } else {
        }
    }

    drawSection.style.display = 'none';

    populateCompSeasonSelector('ldc');
    saveLDCToDrive();
    renderLDCBracket();
}

function renderLDCBracket() {
    const currentRound = bracketCurrentRound((typeof ldcData !== 'undefined' && ldcData.rounds) || {});
    const container = document.getElementById('ldc-bracket-container');
    if (!container || !ldcData.rounds || !ldcData.rounds[0]) return;

    const roundNames = LDC_ROUND_NAMES;
    let html = buildBracketShellOpen('ldc', roundNames, ldcData.rounds);

    for (let r = 0; r < roundNames.length; r++) {
        const roundMatches = ldcData.rounds[r];
        const roundCount = roundMatches ? roundMatches.filter(Boolean).length : 0;
        if (!roundMatches || roundCount === 0) break;

        html += `<div class="bracket-round" data-round="${r}">
            <div class="bracket-round__head">
                <span class="bracket-round__name">${roundNames[r] || 'Tour ' + (r + 1)}</span>
                <span class="bracket-round__count">${roundCount} match${roundCount > 1 ? 's' : ''}</span>
            </div>
            <div class="bracket-round__body">`;

        roundMatches.forEach((match, i) => {
            if (!match) return;
            const dTeam1 = resolveCurrentClubName(match.team1), dTeam2 = resolveCurrentClubName(match.team2);
            const logo1 = dTeam1 ? getClubLogo(dTeam1) : `${BASE_URL}${FALLBACK_LOGO}`;
            const logo2 = dTeam2 ? getClubLogo(dTeam2) : `${BASE_URL}${FALLBACK_LOGO}`;
            const matchReady = !!(match.team1 && match.team2 && !isByeTeam(match.team1) && !isByeTeam(match.team2));
            const penaltyNote = match.penaltyShootout ? `Tirs au but · ${resolveCurrentClubName(match.penaltyWinner)} (${match.penaltyScore1 ?? '?'}-${match.penaltyScore2 ?? '?'})` : '';
            html += buildBracketMatch({
                kind: 'ldc',
                handler: 'updateLDCScore',
                round: r,
                matchIdx: i,
                waiting: !matchReady,
                live: currentRound === r,
                meta: match.date ? bracketAttr(match.date) : `Match ${i + 1}`,
                foot: buildPenaltyFootHTML('ldc', match, r, i, penaltyNote || (matchReady ? '' : 'En attente des équipes')),
                rows: [
                    { name: dTeam1, logo: logo1, score: match.score1, winner: !!match.winner && match.winner === match.team1, num: 1, matchIdx: i, ready: matchReady, src: bracketSourceFor('ldc', r, i, 1) },
                    { name: dTeam2, logo: logo2, score: match.score2, winner: !!match.winner && match.winner === match.team2, num: 2, matchIdx: i, ready: matchReady, src: bracketSourceFor('ldc', r, i, 2) }
                ]
            });
        });
        html += '</div></div>';
    }

    html += '</div></div>';

    // Champion LDC (jamais un BYE : si un BYE allait jusqu'au bout, pas de trophée)
    const finalRoundIdx = LDC_FINAL_ROUND;
    const finalWinner = ldcData.rounds[finalRoundIdx] && ldcData.rounds[finalRoundIdx][0] && ldcData.rounds[finalRoundIdx][0].winner;
    if (finalWinner && isByeTeam(finalWinner)) {
        html += '<div style="text-align:center; margin: 20px; opacity:0.75;"><span class="cdf-final-badge cdf-final-badge--ldc">Pas de vainqueur : trop peu de clubs réels pour la LDC (BYE)</span></div>';
    }
    if (finalWinner && !isByeTeam(finalWinner)) {
        ldcData.champion = ldcData.rounds[finalRoundIdx][0].winner;
        const championDisplay = resolveCurrentClubName(ldcData.champion);
        html += `<div style="text-align:center; margin: 20px;"><span class="cdf-final-badge cdf-final-badge--ldc"><svg class="ldc-star" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5L2.6 9.4l6.5-.9z" fill="currentColor"/></svg><svg class="trophee trophee--ldc" aria-hidden="true" focusable="false"><use href="#trophee-ldc"/></svg> Champion LDC : ${championDisplay}</span></div>`;
        if (!palmaresData[championDisplay]) palmaresData[championDisplay] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
        if (!ldcData._trophyAwarded) {
            palmaresData[championDisplay]['LDC']++;
            ldcData._trophyAwarded = true;
            launchConfetti('LDC');
            savePalmaresToDrive();
            saveLDCToDrive();
            populatePalmaresTable();
        }
        const celebrationDiv = document.getElementById('ldc-champion-celebration');
        if (celebrationDiv) {
            celebrationDiv.style.display = 'block';
            celebrationDiv.innerHTML = `
                <div style="text-align:center; margin-top: 20px;">
                    <img src="${getClubLogo(ldcData.champion)}" alt="${ldcData.champion}" style="width: 90px; height: 90px; object-fit: contain; border-radius: 12px; background: #fff; padding: 8px; box-shadow: 0 0 25px rgba(255,193,7,0.6); display: block; margin: 0 auto 10px;">
                    <h3 style="color: var(--accent-gold); text-shadow: 0 0 15px rgba(255,193,7,0.5);"><svg class="trophee trophee--ldc" style="--t:3.4em;vertical-align:-0.45em" aria-hidden="true" focusable="false"><use href="#trophee-ldc"/></svg> ${ldcData.champion} remporte la Ligue des Champions des Peluches !</h3>
                    <img src="${BASE_URL}peluches-celebration.webp" alt="Célébration" loading="lazy" decoding="async" style="max-width: 100%; border-radius: 12px; margin-top: 15px; box-shadow: 0 8px 25px rgba(0,0,0,0.2);">
                </div>`;
        }
    }

    html += '</div>';
    commitBracket(container, html);
}

// Fait avancer un vainqueur LDC vers le tour suivant (helper partagé LDC/BYE)
function advanceLDCWinner(round, matchIdx, winner) {
    if (!ldcData.rounds[round] || !ldcData.rounds[round][matchIdx]) return;
    const match = ldcData.rounds[round][matchIdx];
    match.winner = winner;

    if (round < LDC_FINAL_ROUND) {
        const nextRound = round + 1;
        const nextMatchIdx = Math.floor(matchIdx / 2);
        const isFirstOfPair = matchIdx % 2 === 0;

        if (!ldcData.rounds[nextRound]) ldcData.rounds[nextRound] = [];
        if (!ldcData.rounds[nextRound][nextMatchIdx]) {
            ldcData.rounds[nextRound][nextMatchIdx] = { team1: null, team2: null, score1: null, score2: null };
        }
        if (isFirstOfPair) ldcData.rounds[nextRound][nextMatchIdx].team1 = winner;
        else ldcData.rounds[nextRound][nextMatchIdx].team2 = winner;

        resolveLDCByeMatch(nextRound, nextMatchIdx);
    }

    renderLDCBracket();
}

// Résout automatiquement un match LDC dont une équipe est un BYE
function resolveLDCByeMatch(round, matchIdx) {
    const match = ldcData.rounds[round] && ldcData.rounds[round][matchIdx];
    if (!match || !match.team1 || !match.team2 || match.winner) return;
    if (!isByeTeam(match.team1) && !isByeTeam(match.team2)) return;
    const realTeam = isByeTeam(match.team1) ? match.team2 : match.team1;
    advanceLDCWinner(round, matchIdx, realTeam);
}

window.updateLDCScore = function (round, matchIdx, goalNum, value) {
    if (!ldcData.rounds[round]) return;
    const match = ldcData.rounds[round][matchIdx];
    if (!match) return;

    if (goalNum === 1) match.score1 = value === '' ? null : parseInt(value);
    else match.score2 = value === '' ? null : parseInt(value);

    if (match.score1 !== null && match.score2 !== null && match.team1 && match.team2) {
        let winner;
        if (isByeTeam(match.team1)) winner = match.team2;
        else if (isByeTeam(match.team2)) winner = match.team1;
        else if (match.score1 > match.score2) { winner = match.team1; clearPenaltyShootout(match); }
        else if (match.score2 > match.score1) { winner = match.team2; clearPenaltyShootout(match); }
        else {
            // Égalité : séance interactive ; le vainqueur est fixé à la validation.
            clearPenaltyShootout(match);
            match.winner = null;
            openPenaltyShootout('ldc', round, matchIdx);
            saveLDCToDrive();
            renderLDCBracket();
            return;
        }
        match.winner = winner;
        advanceLDCWinner(round, matchIdx, winner);
    }
    saveLDCToDrive();
};

document.getElementById('tirage-ldc-btn')?.addEventListener('click', () => {
    startLDCDraw();
});

function populateLDC() {
    populateCompSeasonSelector('ldc');
    renderLDCSetupPanel();
    const drawSection = document.getElementById('ldc-draw-section');
    if (drawSection) drawSection.style.display = 'none';
    if (ldcData.rounds && Object.keys(ldcData.rounds).length > 0) {
        renderLDCBracket();
    }
    const celebrationDiv = document.getElementById('ldc-champion-celebration');
    if (celebrationDiv && !ldcData.champion) { celebrationDiv.style.display = 'none'; celebrationDiv.innerHTML = ''; }
    const expectedMatches = LDC_TARGET_CLUBS / 2; // 32èmes : 16 matchs
    const drawComplete = !!(ldcData.rounds[0] && ldcData.rounds[0].filter(Boolean).length >= expectedMatches);
    document.getElementById('tirage-ldc-btn').style.display = drawComplete ? 'none' : 'inline-block';
}

// ==================== BARRAAGES ====================
function updateBarragesDisplay() {
    // Mettre à jour les équipes du barrage LDC
    const l1 = leagueDataStore.l1;
    const l2 = leagueDataStore.l2;

    if (!l1.seasons || !l1.seasons.length || !l2.seasons || !l2.seasons.length) return;

    const l1Standings = Object.entries(l1.seasons.find(s => s.season_id === l1.active_season_id)?.standings || {})
        .sort(([, a], [, b]) => { if (b.points !== a.points) return b.points - a.points; return b.diff - a.diff; })
        .map(([name]) => name);

    const l2Standings = Object.entries(l2.seasons.find(s => s.season_id === l2.active_season_id)?.standings || {})
        .sort(([, a], [, b]) => { if (b.points !== a.points) return b.points - a.points; return b.diff - a.diff; })
        .map(([name]) => name);

    const team2L2 = l2Standings[1]; // 2e de L2
    const team5L1 = l1Standings[4]; // 5e de L1

    if (team2L2) {
        const dTeam2L2 = resolveCurrentClubName(team2L2);
        document.querySelector('#barrage-team2-l2 img').src = getClubLogo(dTeam2L2);
        document.querySelector('#barrage-team2-l2 span').textContent = dTeam2L2;
        barragesData.ldc.team1 = dTeam2L2;
    }
    if (team5L1) {
        const dTeam5L1 = resolveCurrentClubName(team5L1);
        document.querySelector('#barrage-team5-l1 img').src = getClubLogo(dTeam5L1);
        document.querySelector('#barrage-team5-l1 span').textContent = dTeam5L1;
        barragesData.ldc.team2 = dTeam5L1;
    }

    // Ajouter les écouteurs sur les inputs
    ['barrage-ldc-goal1-home', 'barrage-ldc-goal1-away', 'barrage-ldc-goal2-home', 'barrage-ldc-goal2-away'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', updateBarrageResult);
    });
}

function updateBarrageResult() {
    const g1h = parseInt(document.getElementById('barrage-ldc-goal1-home')?.value) || 0;
    const g1a = parseInt(document.getElementById('barrage-ldc-goal1-away')?.value) || 0;
    const g2h = parseInt(document.getElementById('barrage-ldc-goal2-home')?.value) || 0;
    const g2a = parseInt(document.getElementById('barrage-ldc-goal2-away')?.value) || 0;

    barragesData.ldc.goals1 = { home: g1h, away: g1a };
    barragesData.ldc.goals2 = { home: g2h, away: g2a };

    const total1 = g1h + g2a;
    const total2 = g1a + g2h;

    document.getElementById('barrage-ldc-total').textContent = `Score total : ${total1} - ${total2}`;

    const winnerEl = document.getElementById('barrage-ldc-winner');
    if (!isNaN(g1h) && !isNaN(g1a) && !isNaN(g2h) && !isNaN(g2a)) {
        let winnerName = null;
        let loserName = null;
        if (total1 > total2) {
            winnerName = barragesData.ldc.team1; // 2e L2
            loserName = barragesData.ldc.team2;  // 5e L1
            winnerEl.innerHTML = `<i class="fas fa-trophy"></i> ${winnerName} gagne et va en LDC !`;
        } else if (total2 > total1) {
            winnerName = barragesData.ldc.team2; // 5e L1
            loserName = barragesData.ldc.team1;  // 2e L2
            winnerEl.innerHTML = `<i class="fas fa-trophy"></i> ${winnerName} gagne et va en LDC !`;
        } else {
            winnerEl.innerHTML = 'Égalité ! Ajoutez les prolongations.';
            barragesData.ldc.winner = null;
        }
        winnerEl.classList.add('show');
        barragesData.ldc.winner = winnerName;
        saveBarragesToDrive();

        // Appliquer le résultat : si le 2e de L2 gagne, il échange sa place avec le 5e de L1
        if (winnerName && winnerName === barragesData.ldc.team1) {
            // Le 2e de L2 monte en L1, le 5e de L1 descend en L2
            const team2L2Name = barragesData.ldc.team1;
            const team5L1Name = barragesData.ldc.team2;
            if (leagueDataStore.l2.teams[team2L2Name] && leagueDataStore.l1.teams[team5L1Name]) {
                if (confirm(`Confirmer : ${team2L2Name} monte en L1 et ${team5L1Name} descend en L2 ?`)) {
                    const clubL2 = leagueDataStore.l2.teams[team2L2Name];
                    const clubL1 = leagueDataStore.l1.teams[team5L1Name];
                    leagueDataStore.l1.teams[team2L2Name] = clubL2;
                    delete leagueDataStore.l2.teams[team2L2Name];
                    leagueDataStore.l2.teams[team5L1Name] = clubL1;
                    delete leagueDataStore.l1.teams[team5L1Name];
                    saveDataToDrive('l1');
                    saveDataToDrive('l2');
                    populateAllLeaguesUI();
                    showMessage(`${team2L2Name} monte en L1 ! ${team5L1Name} descend en L2.`, 4000);
                }
            }
        }
    }
}

// ==================== IDENTITÉ UNIQUE DES CLUBS (clubId stable) ====================
// Chaque club possède un identifiant stable (clubId) INDÉPENDANT de son nom.
// Le nom reste la clé d'affichage (compatibilité avec les données existantes), mais
// toutes les opérations de renommage / permutation / promotion PRÉSERVENT le clubId :
// une même entité reste donc traçable à travers les saisons, les divisions et les noms.
function getAllRosterDicts() {
    return [
        ['l1', leagueDataStore.l1?.teams],
        ['l2', leagueDataStore.l2?.teams],
        ['l3', leagueDataStore.l3?.clubs],
        ['base', baseClubsData.clubs],
        ['ldc', ldcClubsData.clubs]
    ];
}

function slugifyClubName(name) {
    const base = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return (base ? 'c_' + base : 'c_club');
}

// Migration : attribue un clubId stable à chaque club qui n'en a pas encore.
// Retourne true si au moins un id a été créé (à persister ensuite).
function ensureClubIdentity() {
    const used = new Set();
    let changed = false;
    getAllRosterDicts().forEach(([, dict]) => {
        Object.entries(dict || {}).forEach(([name, club]) => {
            if (!club || typeof club !== 'object') return;
            if (!club.id) {
                const base = slugifyClubName(name);
                let id = base;
                let i = 2;
                while (used.has(id)) id = base + '_' + (i++);
                club.id = id;
                changed = true;
            }
            used.add(club.id);
        });
    });
    return changed;
}

// Reconstruit le registre id -> { name (nom actuel), aliases (anciens noms) }.
// Les anciens noms archivés dans la Base (même clubId) deviennent des alias :
// l'entité reste identifiable à travers les saisons, même après renommages successifs.
function rebuildClubRegistry() {
    window.clubRegistry = {};
    const leagueNames = new Set();
    ['l1', 'l2', 'l3'].forEach(lid => {
        const dict = lid === 'l3' ? (leagueDataStore['l3']?.clubs) : (leagueDataStore[lid]?.teams);
        Object.keys(dict || {}).forEach(n => leagueNames.add(n));
    });
    const byId = {};
    getAllRosterDicts().forEach(([, dict]) => {
        Object.entries(dict || {}).forEach(([name, club]) => {
            if (!club || !club.id) return;
            const rec = byId[club.id] || (byId[club.id] = { names: [], isArchive: {} });
            rec.names.push(name);
            rec.isArchive[name] = typeof club.description === 'string' && club.description.includes('anciennement renommé en');
        });
    });
    Object.entries(byId).forEach(([id, rec]) => {
        const uniq = [...new Set(rec.names)];
        // Nom actuel : priorité ligue, puis entrée non-archivée, puis premier nom
        const current = uniq.find(n => leagueNames.has(n)) ||
            uniq.find(n => !rec.isArchive[n]) ||
            uniq[0];
        window.clubRegistry[id] = { name: current, aliases: uniq.filter(n => n !== current) };
    });
    // Fusionne les alias stockés sur les entités elles-mêmes (renommages successifs)
    getAllRosterDicts().forEach(([, dict]) => {
        Object.entries(dict || {}).forEach(([name, club]) => {
            if (!club || !club.id || !Array.isArray(club.aliases)) return;
            const reg = window.clubRegistry[club.id];
            if (!reg) return;
            club.aliases.forEach(a => {
                if (a !== reg.name && !reg.aliases.includes(a)) reg.aliases.push(a);
            });
        });
    });
    return window.clubRegistry;
}

// Retrouve l'objet club par son nom (actuel) dans n'importe quel effectif, ou null.
function findClubEntry(name) {
    for (const [, dict] of getAllRosterDicts()) {
        if (dict && dict[name]) return dict[name];
    }
    return null;
}

// clubId stable d'un club à partir de son nom actuel
function getClubId(name) {
    const entry = findClubEntry(name);
    return (entry && entry.id) || null;
}

// Nom actuel d'une entité à partir de n'importe lequel de ses noms (actuel ou ancien).
// 1) Le nom est trouve dans un effectif (ou archive Base partageant le clubId) : on renvoie
//    le nom actuel du registre pour cette identite.
// 2) Sinon, on cherche le nom dans les alias du registre (anciens noms memorises sur les
//    entites lors d'un renommage/echange) : l'entite reste identifiable.
function resolveCurrentClubName(name) {
    if (!name) return name;
    const entry = findClubEntry(name);
    if (entry && entry.id && window.clubRegistry && window.clubRegistry[entry.id]) {
        return window.clubRegistry[entry.id].name;
    }
    if (window.clubRegistry) {
        for (const id in window.clubRegistry) {
            const reg = window.clubRegistry[id];
            if (reg && Array.isArray(reg.aliases) && reg.aliases.includes(name)) return reg.name;
        }
    }
    return name;
}

// Badge "ex : ancien nom" pour tracer l'identité d'un club renommé
function getClubAliasBadgeHTML(name) {
    const entry = findClubEntry(name);
    if (!entry || !entry.id || !window.clubRegistry || !window.clubRegistry[entry.id]) return '';
    const reg = window.clubRegistry[entry.id];
    const aliases = (reg.aliases || []).filter(a => a !== name);
    if (reg.name === name) {
        if (aliases.length === 0) return '';
        return `<span class="club-alias" title="Identité unique : ${entry.id}">(ex : ${aliases.join(', ')})</span>`;
    }
    // Carte d'archive : ce nom est un ANCIEN nom de l'entite encore active ailleurs
    return `<span class="club-alias" title="Identité unique : ${entry.id}">➜ renommé en ${reg.name}</span>`;
}
window.getClubAliasBadgeHTML = getClubAliasBadgeHTML;

// Applique un renommage / une permutation de noms (changeMap: ancien -> nouveau) aux
// fixtures et au classement d'une saison de ligue. Reconstruction sans collision :
// les deux sens d'une permutation sont appliqués proprement, même si les deux noms
// coexistent dans la même saison.
function applyNameChangeToLeagueSeason(season, changeMap) {
    if (!season || !changeMap) return;
    if (season.fixtures) {
        season.fixtures.forEach(round => {
            (round || []).forEach(match => {
                if (!match) return;
                if (match.home && changeMap[match.home]) match.home = changeMap[match.home];
                if (match.away && changeMap[match.away]) match.away = changeMap[match.away];
            });
        });
    }
    if (season.standings) {
        const newStandings = {};
        Object.entries(season.standings).forEach(([name, st]) => {
            newStandings[changeMap[name] || name] = st;
        });
        season.standings = newStandings;
    }
}

// Idem pour les coupes (participants / rounds / champion) : CDF, LDC et saisons archivées
function applyNameChangeToCompState(compState, changeMap) {
    if (!compState || !changeMap) return;
    if (Array.isArray(compState.participants)) {
        compState.participants = compState.participants.map(n => (changeMap[n] || n));
    }
    Object.values(compState.rounds || {}).forEach(roundMatches => {
        (roundMatches || []).forEach(match => {
            if (!match) return;
            ['team1', 'team2', 'team3', 'winner', 'penaltyWinner'].forEach(k => {
                if (typeof match[k] === 'string' && changeMap[match[k]]) match[k] = changeMap[match[k]];
            });
            if (Array.isArray(match.finalists)) {
                match.finalists = match.finalists.map(n => (changeMap[n] || n));
            }
        });
    });
    if (typeof compState.champion === 'string' && changeMap[compState.champion]) {
        compState.champion = changeMap[compState.champion];
    }
}

// Les trophées suivent l'ENTITÉ (pas le nom) : renommage simple
function moveClubPalmares(oldName, newName) {
    if (oldName === newName || !palmaresData) return;
    if (palmaresData[oldName]) {
        palmaresData[newName] = palmaresData[oldName];
        delete palmaresData[oldName];
    } else if (!palmaresData[newName]) {
        palmaresData[newName] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
    }
}

// Les trophées suivent l'ENTITÉ : échange de noms entre deux clubs (permutation)
function permuteClubPalmares(nameA, nameB) {
    if (nameA === nameB || !palmaresData) return;
    if (!palmaresData[nameA] && !palmaresData[nameB]) return;
    const tmp = palmaresData[nameA];
    palmaresData[nameA] = palmaresData[nameB] || { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
    palmaresData[nameB] = tmp || { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
}

// Barrages + sélection nationale LDC : renommage/permutation cohérente
function applyNameChangeToExtras(changeMap) {
    if (!changeMap) return;
    Object.keys(ldcNationalSelection || {}).forEach(lg => {
        const sel = ldcNationalSelection[lg] || [];
        ldcNationalSelection[lg] = sel.map(n => (changeMap[n] || n));
    });
    const b = barragesData?.ldc;
    if (b) {
        ['team1', 'team2', 'winner'].forEach(k => {
            if (typeof b[k] === 'string' && changeMap[b[k]]) b[k] = changeMap[b[k]];
        });
    }
}

// Applique la permutation/renommage aux coupes en évitant de traiter deux fois la saison
// active (l'état courant partage ses références avec la saison active archivée).
function applyNameChangeToCompetitions(changeMap, seasonChoice) {
    [cdfData, ldcData].forEach(comp => {
        const active = (comp.seasons || []).find(s => s.season_id === comp.active_season_id) || null;
        if (seasonChoice === 'all') {
            (comp.seasons || []).forEach(s => {
                if (s !== active) applyNameChangeToCompState(s, changeMap);
            });
        }
        const coverActive = (seasonChoice === 'all') || (seasonChoice === 'active') ||
            (active && seasonChoice == active.season_id);
        if (coverActive) applyNameChangeToCompState(comp, changeMap);
        if (active) syncActiveCompSeason(comp === cdfData ? 'cdf' : 'ldc');
    });
}

// Harmonisation au chargement : réécrit les anciens noms présents dans les DONNÉES stockées
// (fixtures, classements, coupes, barrages, sélection LDC, palmarès) vers les noms ACTUELS
// connus du registre d'identité. Règle de sécurité : un alias n'est réécrit que s'il n'est
// PAS le nom actuel d'un autre club de ligue (évite de corrompre un club encore vivant sous
// ce nom). Retourne true si au moins un changement a été appliqué (à persister ensuite).
function harmonizeStoredClubNames() {
    if (!window.clubRegistry) return false;
    // Noms actuellement utilisés par les effectifs de ligue (intouchables)
    const liveLeagueNames = new Set();
    ['l1', 'l2', 'l3'].forEach(lid => {
        const dict = lid === 'l3' ? (leagueDataStore['l3']?.clubs) : (leagueDataStore[lid]?.teams);
        Object.keys(dict || {}).forEach(n => liveLeagueNames.add(n));
    });
    // Construit le mapping alias -> nom actuel (seulement pour les alias non vivants)
    const changeMap = {};
    Object.values(window.clubRegistry).forEach(reg => {
        if (!reg || !reg.name) return;
        (reg.aliases || []).forEach(alias => {
            if (alias === reg.name || liveLeagueNames.has(alias)) return;
            if (changeMap[alias] && changeMap[alias] !== reg.name) return; // alias ambigu : on laisse
            changeMap[alias] = reg.name;
        });
    });
    if (Object.keys(changeMap).length === 0) return false;
    // Vraie idempotence : ne signale un changement que si l'ancien nom est réellement
    // encore présent quelque part dans les données (sinon l'archive Base suffirait à
    // refaire une passe inutile à chaque chargement).
    const presentNames = new Set();
    ['l1', 'l2'].forEach(lid => {
        (leagueDataStore[lid]?.seasons || []).forEach(s => {
            (s.fixtures || []).forEach(r => (r || []).forEach(m => { if (m) { presentNames.add(m.home); presentNames.add(m.away); } }));
            Object.keys(s.standings || {}).forEach(n => presentNames.add(n));
        });
    });
    [cdfData, ldcData].forEach(c => {
        if (!c) return;
        (c.participants || []).forEach(n => presentNames.add(n));
        (c.rounds || []).forEach(r => (r || []).forEach(m => { if (m) { presentNames.add(m.team1); presentNames.add(m.team2); } }));
        presentNames.add(c.champion); presentNames.add(c.penaltyWinner);
    });
    ['team1', 'team2', 'winner'].forEach(k => { if (typeof barragesData?.ldc?.[k] === 'string') presentNames.add(barragesData.ldc[k]); });
    Object.keys(ldcNationalSelection || {}).forEach(lg => (ldcNationalSelection[lg] || []).forEach(n => presentNames.add(n)));
    Object.keys(palmaresData || {}).forEach(n => presentNames.add(n));
    Object.keys(changeMap).forEach(k => { if (!presentNames.has(k)) delete changeMap[k]; });
    if (Object.keys(changeMap).length === 0) return false;
    ['l1', 'l2'].forEach(lid => {
        (leagueDataStore[lid]?.seasons || []).forEach(s => applyNameChangeToLeagueSeason(s, changeMap));
    });
    applyNameChangeToCompetitions(changeMap, 'all');
    applyNameChangeToExtras(changeMap);
    // Palmarès : permutation si les deux sens existent, sinon simple déplacement
    const done = new Set();
    Object.entries(changeMap).forEach(([oldN, newN]) => {
        if (done.has(oldN) || done.has(newN)) return;
        if (changeMap[newN] === oldN) { permuteClubPalmares(oldN, newN); done.add(oldN); done.add(newN); }
        else { moveClubPalmares(oldN, newN); done.add(oldN); }
    });
    return true;
}

// ==================== CHANGER / INTERCHANGER CLUB (AVANT-SAISON) ====================
function openSwapClubModal(leagueId = 'l1') {
    const modal = document.getElementById('swap-club-modal');
    if (!modal) return;
    document.getElementById('swap-league-select').value = leagueId;
    populateGithubLogoSelect('swap-club-logo-catalog', 'swap-logo-preview');
    onSwapLeagueChange();
    openModalAccessible(modal);
}
window.openSwapClubModal = openSwapClubModal;

// Logo brut (fichier, sans URL) d'un club, ou qu'il se trouve (L1/L2/L3/Base)
function getClubRawLogo(clubName) {
    const raw =
        leagueDataStore.l1.teams?.[clubName]?.logo ||
        leagueDataStore.l2.teams?.[clubName]?.logo ||
        leagueDataStore.l3.clubs?.[clubName]?.logo ||
        baseClubsData.clubs?.[clubName]?.logo ||
        ldcClubsData.clubs?.[clubName]?.logo ||
        '';
    // Nom de fichier normalisé : les anciens .png deviennent WebP, et un club sans
    // logo reçoit son écusson officiel. Le nom disparu n'est donc jamais réenregistré.
    return resolveLogoFile(raw, clubName) || FALLBACK_LOGO;
}

// Remplit la liste "Club a modifier" avec les clubs actuels + ceux des saisons
// de la ligue (y compris les clubs historiques changes/echanges depuis, qui ne
// sont plus dans l'effectif actuel mais existent encore dans les anciennes saisons).
function populateSwapTargetClubs(leagueId) {
    const targetSelect = document.getElementById('swap-target-club');
    if (!targetSelect) return;
    const seasonChoice = document.getElementById('swap-season-select')?.value || 'active';
    const league = leagueDataStore[leagueId];

    const names = new Set();
    // Effectif actuel de la ligue
    const currentDict = leagueId === 'l3' ? leagueDataStore.l3?.clubs : league?.teams;
    Object.keys(currentDict || {}).forEach(n => { if (n !== 'BYE') names.add(n); });

    // Clubs des saisons de la ligue (selon la saison choisie)
    if (league?.seasons) {
        league.seasons.forEach(s => {
            const isMatch = (seasonChoice === 'all') ||
                (seasonChoice === 'active' && s.season_id === league.active_season_id) ||
                (seasonChoice == s.season_id);
            if (isMatch) {
                Object.keys(getSeasonTeamUniverse(s)).forEach(n => { if (n !== 'BYE') names.add(n); });
            }
        });
    }

    targetSelect.innerHTML = '';
    [...names].sort().forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        const optEntry = findClubEntry(name);
        const optAliases = (optEntry && optEntry.id && window.clubRegistry && window.clubRegistry[optEntry.id] && window.clubRegistry[optEntry.id].aliases) || [];
        if (optAliases.length > 0) opt.textContent += ` — ex : ${optAliases.join(', ')}`;
        targetSelect.appendChild(opt);
    });
}

function onSwapSeasonChange() {
    const leagueId = document.getElementById('swap-league-select')?.value || 'l1';
    populateSwapTargetClubs(leagueId);
    onSwapTargetClubChange();
}
window.onSwapSeasonChange = onSwapSeasonChange;

function onSwapLeagueChange() {
    const leagueId = document.getElementById('swap-league-select')?.value || 'l1';
    const league = leagueDataStore[leagueId];
    const targetSelect = document.getElementById('swap-target-club');
    const seasonSelect = document.getElementById('swap-season-select');
    if (!targetSelect) return;

    if (seasonSelect) {
        seasonSelect.innerHTML = '';
        const optActive = document.createElement('option');
        optActive.value = 'active';
        optActive.textContent = 'Saison active uniquement';
        seasonSelect.appendChild(optActive);

        const optAll = document.createElement('option');
        optAll.value = 'all';
        optAll.textContent = 'Toutes les saisons (Permanente)';
        seasonSelect.appendChild(optAll);

        if (league && league.seasons && league.seasons.length > 0) {
            league.seasons.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.season_id;
                opt.textContent = s.nom_saison || `Saison ${s.season_id}`;
                if (s.season_id === league.active_season_id) opt.selected = true;
                seasonSelect.appendChild(opt);
            });
        }
    }

    populateSwapTargetClubs(leagueId);
    onSwapTargetClubChange();
}
window.onSwapLeagueChange = onSwapLeagueChange;

function onSwapTargetClubChange() {
    const leagueId = document.getElementById('swap-league-select')?.value || 'l1';
    const clubName = document.getElementById('swap-target-club')?.value;
    if (!clubName) return;

    let clubData = null;
    if (leagueId === 'l3') clubData = leagueDataStore.l3?.clubs?.[clubName];
    else clubData = leagueDataStore[leagueId]?.teams?.[clubName];
    // Club historique (plus dans l'effectif actuel) : on remonte son logo depuis la Base
    if (!clubData) clubData = { logo: getClubRawLogo(clubName) };

    document.getElementById('swap-club-new-name').value = clubName;
    const logoCatalogSelect = document.getElementById('swap-club-logo-catalog');
    // Le logo stocké peut être un ancien nom (.png) ou absent (écusson déduit du club) :
    // on présélectionne le fichier réellement proposé, sinon la liste apparaît vide.
    if (logoCatalogSelect) logoCatalogSelect.value = resolveLogoFile(clubData.logo, clubName) || '';
    const preview = document.getElementById('swap-logo-preview');
    if (preview) {
        preview.src = resolveLogoUrl(clubData.logo, clubName);
        preview.style.display = 'block';
    }
    populateSwapOtherClubsSelect();
}
window.onSwapTargetClubChange = onSwapTargetClubChange;

function toggleSwapMode() {
    const mode = document.querySelector('input[name="swap-action-mode"]:checked')?.value;
    const editSec = document.getElementById('swap-mode-edit-section');
    const swapSec = document.getElementById('swap-mode-swap-section');
    if (mode === 'swap') {
        if (editSec) editSec.style.display = 'none';
        if (swapSec) swapSec.style.display = 'block';
    } else {
        if (editSec) editSec.style.display = 'block';
        if (swapSec) swapSec.style.display = 'none';
    }
}
window.toggleSwapMode = toggleSwapMode;

function populateSwapOtherClubsSelect() {
    const otherSelect = document.getElementById('swap-other-club');
    if (!otherSelect) return;
    otherSelect.innerHTML = '';

    const currentLeagueId = document.getElementById('swap-league-select')?.value || 'l1';
    const currentClub = document.getElementById('swap-target-club')?.value;

    const allClubsList = [];
    ['l1', 'l2', 'l3'].forEach(lid => {
        const dict = lid === 'l3' ? leagueDataStore.l3?.clubs : leagueDataStore[lid]?.teams;
        Object.keys(dict || {}).forEach(name => {
            if (name === 'BYE') return;
            if (lid === currentLeagueId && name === currentClub) return;
            allClubsList.push({ name, league: lid.toUpperCase(), data: dict[name] });
        });
    });

    Object.keys(baseClubsData.clubs || {}).forEach(name => {
        if (name === currentClub && currentLeagueId === 'base') return;
        allClubsList.push({ name, league: 'BASE', data: baseClubsData.clubs[name] });
    });

    allClubsList.forEach(item => {
        const opt = document.createElement('option');
        opt.value = `${item.league}:${item.name}`;
        opt.textContent = `[${item.league}] ${item.name}`;
        otherSelect.appendChild(opt);
    });
}

function executeSwapOrChangeClub() {
    const leagueId = document.getElementById('swap-league-select')?.value;
    const oldClubName = document.getElementById('swap-target-club')?.value;
    const mode = document.querySelector('input[name="swap-action-mode"]:checked')?.value;
    const seasonChoice = document.getElementById('swap-season-select')?.value || 'active';

    if (!oldClubName) {
        showMessage("Veuillez sélectionner un club.", 3000, true);
        return;
    }

    ensureClubIdentity();
    rebuildClubRegistry();

    const league = leagueDataStore[leagueId];
    const leagueStore = leagueId === 'l3' ? leagueDataStore.l3.clubs : league?.teams;
    const clubInRoster = !!(leagueStore && leagueStore[oldClubName]);
    // Un club historique (présent dans une saison mais plus dans l'effectif actuel)
    // reste modifiable en mode "Modifier Nom & Logo" : son logo est retrouvé via la Base.
    if (mode !== 'edit' && !clubInRoster) {
        showMessage("La permutation n'est possible que pour un club de l'effectif actuel. Pour un club d'une saison précédente, utilisez « Modifier Nom & Logo ».", 4000, true);
        return;
    }

    if (mode === 'edit') {
        const newName = document.getElementById('swap-club-new-name').value.trim();
        const catalogLogo = document.getElementById('swap-club-logo-catalog').value;

        if (!newName) {
            showMessage("Le nom du club ne peut pas être vide.", 3000, true);
            return;
        }

        // Un ancien logo sans fichier ne doit pas être réenregistré tel quel :
        // on le remplace par l'emblème du site au moment d'écrire.
        const storedLogo = clubInRoster ? leagueStore[oldClubName].logo : getClubRawLogo(oldClubName);
        const oldLogo = resolveLogoFile(storedLogo, oldClubName) || FALLBACK_LOGO;
        const logoToUse = catalogLogo || oldLogo;
        const oldDesc = clubInRoster ? (leagueStore[oldClubName].description || '') : '';

        // --- Collision de noms : le nouveau nom appartient déjà à un AUTRE club ---
        // Ex. « renommer Olympique Ours en Peluche SG » alors que Peluche SG existe déjà.
        // Au lieu d'ÉCRASER l'autre club (perte de données), on ÉCHANGE les noms des deux
        // entités : chacune garde son histoire, ses résultats, son clubId et ses trophées.
        const collidingEntry = findClubEntry(newName);
        const isCollision = !!(collidingEntry && collidingEntry.id && getClubId(oldClubName) &&
            collidingEntry.id !== getClubId(oldClubName));
        if (isCollision && !confirm(`« ${newName} » est déjà un autre club.\n\nVoulez-vous ÉCHANGER les noms des deux clubs ?\nChaque club garde son histoire, ses résultats et ses trophées ; seuls les noms s'échangent.`)) {
            return;
        }

        const changeMap = {};
        changeMap[oldClubName] = newName;
        if (isCollision) changeMap[newName] = oldClubName;

        // ---- 1. Effectifs : l'entité change de nom, son clubId est préservé ----
        if (isCollision) {
            const otherData = findClubEntry(newName); // capturé AVANT tout déplacement
            if (clubInRoster) {
                const clubObj = { ...leagueStore[oldClubName], logo: logoToUse };
                delete leagueStore[oldClubName];
                // L'autre entité (qui portait newName) prend l'ancien nom
                for (const [, dict] of getAllRosterDicts()) {
                    if (dict && dict[newName]) { delete dict[newName]; dict[oldClubName] = otherData; break; }
                }
                leagueStore[newName] = clubObj;
            } else if (otherData) {
                // Club historique : l'autre entité prend simplement son ancien nom
                for (const [, dict] of getAllRosterDicts()) {
                    if (dict && dict[newName]) { delete dict[newName]; dict[oldClubName] = otherData; break; }
                }
            }
            // Trace d'identité pour l'échange de noms : chaque entité garde la mémoire
            // de l'autre nom (visible via le badge « ex : » sur ses cartes).
            const xEntry = clubInRoster ? leagueStore[newName] : null;
            if (xEntry) {
                if (!Array.isArray(xEntry.aliases)) xEntry.aliases = [];
                if (!xEntry.aliases.includes(oldClubName)) xEntry.aliases.push(oldClubName);
            }
            const yEntry = findClubEntry(oldClubName);
            if (yEntry) {
                if (!Array.isArray(yEntry.aliases)) yEntry.aliases = [];
                if (!yEntry.aliases.includes(newName)) yEntry.aliases.push(newName);
            }
        } else if (clubInRoster) {
            const clubObj = { ...leagueStore[oldClubName], logo: logoToUse };
            delete leagueStore[oldClubName];
            leagueStore[newName] = clubObj;
        } else {
            // ---- Club historique (plus dans l'effectif actuel) : archive dans la Base ----
            let histId = getClubId(oldClubName) || slugifyClubName(oldClubName);
            if (newName === oldClubName) {
                if (!baseClubsData.clubs[oldClubName]) {
                    baseClubsData.clubs[oldClubName] = { logo: oldLogo || FALLBACK_LOGO, description: '' };
                }
                baseClubsData.clubs[oldClubName].logo = logoToUse;
                // Logo LOCAL à la/aux saison(s) ciblée(s) (season.logos) : la modif d'un
                // club d'une ancienne saison ne répercute PAS sur les saisons actuelles
                // ni futures ni sur le logo global du club.
                const lg = leagueDataStore[leagueId];
                if (lg && Array.isArray(lg.seasons)) {
                    lg.seasons.forEach(s => {
                        const isMatch = (seasonChoice === 'all') ||
                            (seasonChoice === 'active' && s.season_id === lg.active_season_id) ||
                            (seasonChoice == s.season_id);
                        if (isMatch) {
                            if (!s.logos) s.logos = {};
                            s.logos[oldClubName] = logoToUse;
                        }
                    });
                }
            } else {
                if (!baseClubsData.clubs[oldClubName]) {
                    baseClubsData.clubs[oldClubName] = {
                        logo: oldLogo || FALLBACK_LOGO,
                        description: ` (anciennement renommé en ${newName})`,
                        id: histId
                    };
                }
                if (!baseClubsData.clubs[newName]) {
                    baseClubsData.clubs[newName] = { logo: logoToUse, description: '', id: histId };
                } else {
                    baseClubsData.clubs[newName].logo = logoToUse;
                    baseClubsData.clubs[newName].id = histId;
                }
            }
        }

        // ---- 2. Saisons choisies de TOUTES les ligues : renommage/permutation propre ----
        // (le changeMap est sans effet sur les saisons qui ne contiennent pas ces noms)
        ['l1', 'l2'].forEach(lid => {
            const lg = leagueDataStore[lid];
            if (!lg || !lg.seasons) return;
            lg.seasons.forEach(s => {
                const isMatchSeason = (seasonChoice === 'all') ||
                    (seasonChoice === 'active' && s.season_id === lg.active_season_id) ||
                    (seasonChoice == s.season_id);
                if (isMatchSeason) applyNameChangeToLeagueSeason(s, changeMap);
            });
        });

        // ---- 3. Palmarès : les trophées suivent l'entité, pas le nom ----
        if (isCollision) permuteClubPalmares(oldClubName, newName);
        else moveClubPalmares(oldClubName, newName);

        // ---- 4. Coupes (CDF/LDC), barrages, sélection LDC ----
        applyNameChangeToCompetitions(changeMap, seasonChoice);
        applyNameChangeToExtras(changeMap);

        // ---- 5. Trace d'identité : archive de l'ancien nom (même clubId) dans la Base ----
        if (!isCollision && clubInRoster && newName !== oldClubName) {
            const entId = getClubId(newName);
            if (!baseClubsData.clubs[oldClubName]) {
                baseClubsData.clubs[oldClubName] = {
                    logo: oldLogo || FALLBACK_LOGO,
                    description: oldDesc + ` (anciennement renommé en ${newName})`,
                    id: entId
                };
            } else {
                baseClubsData.clubs[oldClubName].id = entId;
            }
        }

        showMessage(`Changement appliqué pour ${newName} !`, 3000);
    } else if (mode === 'swap') {
        const otherVal = document.getElementById('swap-other-club').value;
        if (!otherVal) return;
        const [otherLeague, otherClubName] = otherVal.split(':');

        let otherStore = null;
        if (otherLeague === 'BASE') otherStore = baseClubsData.clubs;
        else if (otherLeague === 'L3') otherStore = leagueDataStore.l3.clubs;
        else otherStore = leagueDataStore[otherLeague.toLowerCase()].teams;

        if (!otherStore || !otherStore[otherClubName]) return;

        const currentData = leagueStore[oldClubName];
        const otherData = otherStore[otherClubName];

        // Échange des ENTITÉS entre les deux effectifs : chaque club garde son clubId
        delete leagueStore[oldClubName];
        delete otherStore[otherClubName];
        leagueStore[otherClubName] = otherData;
        otherStore[oldClubName] = currentData;

        // Permutation des noms appliquée à l'historique (matchs + classements) pour que
        // les saisons choisies restent cohérentes avec les nouveaux effectifs.
        const changeMap = {};
        changeMap[oldClubName] = otherClubName;
        changeMap[otherClubName] = oldClubName;

        // --- Saisons choisies de TOUTES les ligues : permutation propre ---
        // Les saisons historiques non choisies ne sont pas réécrites : les clubs
        // d'anciennes saisons (désormais dans une autre division) restent visibles.
        ['l1', 'l2'].forEach(lid => {
            const lg = leagueDataStore[lid];
            if (!lg || !lg.seasons) return;
            lg.seasons.forEach(s => {
                const isMatchSeason = (seasonChoice === 'all') ||
                    (seasonChoice === 'active' && s.season_id === lg.active_season_id) ||
                    (seasonChoice == s.season_id);
                if (isMatchSeason) applyNameChangeToLeagueSeason(s, changeMap);
            });
        });

        // --- Palmarès : trophées suivant la même permutation que l'historique ---
        permuteClubPalmares(oldClubName, otherClubName);

        // --- Coupes (CDF/LDC), barrages, sélection LDC ---
        applyNameChangeToCompetitions(changeMap, seasonChoice);
        applyNameChangeToExtras(changeMap);

        showMessage(`Interchange effectué : ${oldClubName} ↔ ${otherClubName} — enregistré et poussé !`, 3000);
    }

    rebuildClubRegistry();
    if (googleAccessToken) {
        saveDataToDrive('l1');
        saveDataToDrive('l2');
        saveDataToDrive('l3');
        savePalmaresToDrive();
        saveBaseClubsToDrive();
        saveCDFToDrive();
        saveLDCToDrive();
        saveLDClubsToDrive();
        saveBarragesToDrive();
    }
    populateAllLeaguesUI();

    populatePalmaresTable();
    document.getElementById('swap-club-modal')?.classList.remove('active');
}
window.executeSwapOrChangeClub = executeSwapOrChangeClub;

// ==================== UTILITAIRES ====================
// Monogramme doré : écusson de secours dessiné à partir des initiales du club.
// Un club sans fichier de logo obtient ainsi un emblème distinct, sans image absente.
function clubMonogramDataUri(label) {
    const initials = (String(label || '').match(/[A-Za-zÀ-ÖØ-öø-ÿ]+/g) || [])
        .slice(0, 3).map((word) => word[0]).join('').toUpperCase() || 'PE';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
        + '<circle cx="50" cy="50" r="48" fill="#0d1730" stroke="#f0b429" stroke-width="3"/>'
        + '<circle cx="50" cy="50" r="39" fill="none" stroke="#f0b429" stroke-opacity=".35" stroke-width=".8" stroke-dasharray="1.5 3"/>'
        + '<text x="50" y="59" text-anchor="middle" font-family="Oswald, Arial, sans-serif" font-size="' + (initials.length > 2 ? 27 : 33) + '" font-weight="700" fill="#ffe7ab" letter-spacing="1">' + initials + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Fichier d'écusson réellement utilisable : nom normalisé, ou écusson officiel du club
// (Ligue 3) quand la sauvegarde ne contient aucun logo. '' si aucun fichier n'existe.
function resolveLogoFile(logo, clubName) {
    const normalized = normalizeLogoFilename(logo);
    if (normalized) return normalized;
    return L3_CLUB_CRESTS[clubName] || '';
}

// Source unique de l'écusson. `label` est fourni quand on connaît le club : sans fichier,
// il permet l'écusson du club puis le monogramme. Sans libellé, l'emblème du Championnat.
function resolveLogoUrl(logo, label) {
    const file = resolveLogoFile(logo, label);
    if (!file) return label ? clubMonogramDataUri(label) : `${BASE_URL}${FALLBACK_LOGO}`;
    return (file.startsWith('data:') || file.startsWith('http://') || file.startsWith('https://')) ? file : `${BASE_URL}${file}`;
}

function getClubLogo(clubName) {
    clubName = resolveCurrentClubName(clubName);
    if (leagueDataStore.l1.teams?.[clubName]) return resolveLogoUrl(leagueDataStore.l1.teams[clubName].logo, clubName);
    if (leagueDataStore.l2.teams?.[clubName]) return resolveLogoUrl(leagueDataStore.l2.teams[clubName].logo, clubName);
    if (leagueDataStore.l3.clubs?.[clubName]) return resolveLogoUrl(leagueDataStore.l3.clubs[clubName].logo, clubName);
    if (baseClubsData.clubs?.[clubName]) return resolveLogoUrl(baseClubsData.clubs[clubName].logo, clubName);
    if (ldcClubsData.clubs?.[clubName]) return resolveLogoUrl(ldcClubsData.clubs[clubName].logo, clubName);
    return `${BASE_URL}${FALLBACK_LOGO}`;
}

// Affiche le palmarès d'un club (nb de trophées + lesquels) sous forme de badges HTML
function getClubTrophiesHTML(clubName, containerClass = 'team-trophies') {
    const p = palmaresData[clubName];
    if (!p) return '';
    // Réutilise l'ordre et les icônes officiels du classement général (LDC > Ligue 1 > CDF > Ligue 2)
    const parts = CLASSEMENT_TROPHY_ORDER.filter(key => (p[key] || 0) > 0);
    if (parts.length === 0) return '';
    const total = parts.reduce((s, key) => s + (p[key] || 0), 0);
    return `<div class="${containerClass}"><span class="trophies-total">🏆 ${total} ${total > 1 ? 'titres' : 'titre'}</span>` +
        parts.map(key => `<span>${CLASSEMENT_TROPHY_ICONS[key]} ${key} ×${p[key]}</span>`).join('') + `</div>`;
}
// Enrichit les légendes des carrousels ("actus") marquées data-club avec le palmarès du club
function populateCarouselClubTrophies() {
    document.querySelectorAll('.carousel-caption[data-club]').forEach(caption => {
        const oldBadge = caption.querySelector('.carousel-trophies');
        if (oldBadge) oldBadge.remove();
        const html = getClubTrophiesHTML(resolveCurrentClubName(caption.dataset.club), 'carousel-trophies');
        if (!html) return;
        const div = document.createElement('div');
        div.innerHTML = html;
        caption.appendChild(div.querySelector('.carousel-trophies'));
    });
}

// ==================== FICHE CLUB ====================
let clubProfileContext = null;

// Rassemble les données d'un club pour la fiche : saison, rang, forme, buteur, prochain match.
function getClubSeasonSnapshot(clubName, leagueId) {
    const league = leagueDataStore[leagueId] || null;
    const season = (league?.seasons || []).find(s => Number(s.season_id) === Number(league.active_season_id)) || null;
    if (!league || !season) return { league, season: null, storedName: clubName, rank: null, teamData: null, form: null, movement: 0, scorer: null, nextMatch: null };
    const insights = getStandingsInsights(leagueId, season.season_id);
    const currentName = resolveCurrentClubName(clubName);
    const storedName = (insights?.current || []).map(([name]) => name)
        .find(name => name === clubName || resolveCurrentClubName(name) === currentName) || clubName;
    const rowIndex = (insights?.current || []).findIndex(([name]) => name === storedName);
    const teamData = rowIndex >= 0 ? insights.current[rowIndex][1] : null;
    const form = insights?.form?.[storedName] || null;

    let scorer = null;
    try {
        const stats = computePlayerStats({ comp: leagueId, season: season.season_id, club: resolvePlayerClubId(clubName) });
        scorer = stats.filter(player => player.position === 'ATT').sort((a, b) =>
            (b.goals - a.goals) || (b.assists - a.assists) || (b.matches - a.matches)
        )[0] || null;
    } catch (error) { scorer = null; }

    let nextMatch = null;
    (season.fixtures || []).forEach((round, roundIndex) => {
        (round || []).forEach((match, matchIndex) => {
            if (nextMatch || !match) return;
            if (match.home !== storedName && match.away !== storedName) return;
            if (match.scoreHome !== null && match.scoreHome !== undefined && match.scoreAway !== null && match.scoreAway !== undefined) return;
            nextMatch = { roundIndex, matchIndex, opponent: match.home === storedName ? match.away : match.home, home: match.home === storedName };
        });
    });

    return {
        league, season, storedName,
        rank: rowIndex >= 0 ? rowIndex + 1 : null,
        teamData, form,
        movement: insights?.movement?.[storedName] || 0,
        scorer, nextMatch
    };
}

function renderClubProfileForm(formInfo) {
    if (!formInfo || !formInfo.games?.length) return '<p class="club-profile__empty">Aucun match terminé pour l’instant.</p>';
    const labels = { V: 'Victoire', N: 'Nul', D: 'Défaite' };
    return `<div class="form-guide club-profile__form">${formInfo.games.slice().reverse().map(game =>
        `<span class="form-pill form-pill--${game.result.toLowerCase()}" title="${escapeStandingsHTML(`J${game.roundIndex + 1} · ${game.goalsFor}-${game.goalsAgainst} contre ${game.opponent}`)}" aria-label="${labels[game.result]} ${game.goalsFor}-${game.goalsAgainst} contre ${escapeStandingsHTML(game.opponent)}">${game.result}</span>`
    ).join('')}</div>`;
}

function renderClubProfileMatches(formInfo) {
    if (!formInfo || !formInfo.games?.length) return '<p class="club-profile__empty">Aucun résultat à afficher.</p>';
    return `<ul class="club-profile__matches">${formInfo.games.slice().reverse().map(game => `
        <li class="club-profile__match">
            <span class="form-pill form-pill--${game.result.toLowerCase()}">${game.result}</span>
            <span class="club-profile__match-opponent">${game.isHome ? 'vs' : '@'} ${escapeStandingsHTML(resolveCurrentClubName(game.opponent))}</span>
            <span class="club-profile__match-score">${game.goalsFor}-${game.goalsAgainst}</span>
        </li>`).join('')}</ul>`;
}

// ==================== GRAPHIQUES DE SAISON ====================
function getStandingsProgression(leagueId, seasonId) {
    const league = leagueDataStore[leagueId];
    const season = (league?.seasons || []).find(item => Number(item.season_id) === Number(seasonId));
    if (!league || !season) return { season: null, teamNames: [], series: {}, roundCount: 0, playedRounds: 0 };
    const fixtures = season.fixtures || [];
    const teamNames = Object.keys(getSeasonTeamUniverse(season)).filter(name => name !== 'BYE');
    const series = {};
    teamNames.forEach(name => { series[name] = []; });
    fixtures.forEach((round, roundIndex) => {
        const partial = fixtures.slice(0, roundIndex + 1);
        const standings = calculateStandings(getSeasonTeamUniverse(season), partial);
        sortStandingsEntries(standings).forEach(([name, stats], index) => {
            if (!series[name]) series[name] = [];
            series[name].push({ round: roundIndex, position: index + 1, points: stats.points });
        });
    });
    const playedRounds = fixtures.filter(round => (round || []).some(match => {
        if (!match) return false;
        const valid = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
        return valid(match.scoreHome) && valid(match.scoreAway);
    })).length;
    return { season, teamNames, series, roundCount: fixtures.length, playedRounds };
}

function buildPositionChartHTML(progression, teamNames, title, hint = '') {
    if (!progression || !progression.roundCount || !progression.playedRounds) {
        return '<p class="matchday-empty">Aucun match joué pour tracer la courbe.</p>';
    }
    const names = (teamNames || []).filter(name => progression.series[name]?.length);
    if (!names.length) return '<p class="matchday-empty">Aucune donnée de classement disponible.</p>';
    const width = 680, height = 250, left = 34, right = 18, top = 18, bottom = 30;
    const plotW = width - left - right, plotH = height - top - bottom;
    const maxPosition = Math.max(2, progression.teamNames.length);
    const x = round => progression.roundCount === 1 ? left + plotW / 2 : left + (round * plotW) / (progression.roundCount - 1);
    const y = position => top + ((position - 1) * plotH) / (maxPosition - 1);
    const ordinal = position => position === 1 ? '1er' : `${position}e`;
    const palette = ['#d4af37', '#5dade2', '#58d68d', '#ec7063', '#af7ac5', '#f5b041', '#48c9b0', '#dc7633'];
    const gridLines = [];
    const step = maxPosition <= 8 ? 1 : 2;
    for (let position = 1; position <= maxPosition; position += step) {
        gridLines.push(`<line x1="${left}" y1="${y(position)}" x2="${width - right}" y2="${y(position)}" stroke="rgba(16,28,58,0.13)" stroke-width="1"/>`);
        gridLines.push(`<text x="${left - 7}" y="${y(position) + 3}" text-anchor="end" font-size="9" fill="#53627a">${ordinal(position)}</text>`);
    }
    const paths = names.map((name, index) => {
        const color = palette[index % palette.length];
        const points = progression.series[name].map(point => `${x(point.round).toFixed(1)},${y(point.position).toFixed(1)}`).join(' ');
        const dots = progression.series[name].map(point => `<circle cx="${x(point.round).toFixed(1)}" cy="${y(point.position).toFixed(1)}" r="3.4" fill="${color}" stroke="#fff" stroke-width="1.4"><title>J${point.round + 1} · ${escapeStandingsHTML(resolveCurrentClubName(name))} : ${ordinal(point.position)}</title></circle>`).join('');
        return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
    }).join('');
    const legend = names.map((name, index) => `<span class="chart-legend__item"><span class="chart-legend__dot" style="background:${palette[index % palette.length]}"></span>${escapeStandingsHTML(resolveCurrentClubName(name))}</span>`).join('');
    const headers = names.map(name => `<th>${escapeStandingsHTML(resolveCurrentClubName(name))}</th>`).join('');
    const rows = Array.from({ length: progression.roundCount }, (_, round) => {
        const cells = names.map(name => {
            const point = progression.series[name].find(item => item.round === round);
            return `<td>${point ? ordinal(point.position) : '—'}</td>`;
        }).join('');
        return `<tr><td>J${round + 1}</td>${cells}</tr>`;
    }).join('');
    return `<div class="chart-card">
        <div class="chart-card__head"><h3 class="chart-card__title">${escapeStandingsHTML(title)}</h3>${hint ? `<p class="chart-card__hint">${escapeStandingsHTML(hint)}</p>` : ''}</div>
        <svg class="position-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeStandingsHTML(title)} : évolution des positions journée par journée">
            ${gridLines.join('')}
            ${paths}
            <text x="${left}" y="${height - 8}" font-size="9" fill="#53627a">J1</text>
            <text x="${width - right}" y="${height - 8}" text-anchor="end" font-size="9" fill="#53627a">J${progression.roundCount}</text>
        </svg>
        <div class="chart-legend">${legend}</div>
        <details class="chart-data"><summary>Voir les données</summary><table><thead><tr><th>Journée</th>${headers}</tr></thead><tbody>${rows}</tbody></table></details>
    </div>`;
}

function buildClubPositionChart(storedName, leagueId) {
    const season = getActiveLeagueSeason(leagueId);
    if (!season) return '<p class="matchday-empty">Aucune saison active.</p>';
    const progression = getStandingsProgression(leagueId, season.season_id);
    const displayName = resolveCurrentClubName(storedName);
    const name = progression.teamNames.find(item => item === storedName || resolveCurrentClubName(item) === displayName);
    return name ? buildPositionChartHTML(progression, [name], `Position de ${displayName}`, 'Place au classement après chaque journée.') : '<p class="matchday-empty">Aucune donnée pour ce club.</p>';
}

function renderStandingsChart(leagueId) {
    const container = document.getElementById(`${leagueId}-standings-chart`);
    if (!container) return;
    const season = getActiveLeagueSeason(leagueId);
    if (!season) { container.innerHTML = ''; return; }
    const standings = getActiveLeagueStandings(leagueId).slice(0, 5).map(team => team.name);
    const progression = getStandingsProgression(leagueId, season.season_id);
    container.innerHTML = standings.length
        ? buildPositionChartHTML(progression, standings, 'Course au titre', 'Top 5 du classement actuel.')
        : '';
}

function openClubProfile(clubName, leagueId) {
    const modal = document.getElementById('club-profile-modal');
    if (!modal) return;
    const displayName = resolveCurrentClubName(clubName);
    const snapshot = getClubSeasonSnapshot(clubName, leagueId);
    const tribune = getClubTribune(displayName);
    const palmares = palmaresData[displayName] || palmaresData[clubName] || {};
    const totalTitles = ['Ligue 1', 'Ligue 2', 'CDF', 'LDC'].reduce((sum, key) => sum + (Number(palmares[key]) || 0), 0);
    const clubData = (leagueId === 'l3' ? leagueDataStore.l3?.clubs?.[clubName] : leagueDataStore[leagueId]?.teams?.[clubName])
        || baseClubsData.clubs?.[clubName] || {};
    const teamData = snapshot.teamData || {};
    const rank = snapshot.rank;
    const movement = snapshot.movement;
    const movementLabel = movement === 0 ? '' : `${movement > 0 ? '▲ +' : '▼ '}${movement}`;
    const scorer = snapshot.scorer;
    const next = snapshot.nextMatch;
    const formHTML = renderClubProfileForm(snapshot.form);
    const matchesHTML = renderClubProfileMatches(snapshot.form);
    const positionChartHTML = snapshot.season ? buildClubPositionChart(snapshot.storedName, leagueId) : '';
    const trophyHTML = getClubTrophiesHTML(displayName, 'team-trophies club-profile__trophies');
    const heroClass = tribune ? 'club-profile__hero has-photo' : 'club-profile__hero';
    const heroStyle = tribune ? ` style="--club-profile-shot: url('${tribune.full}')"` : '';
    const title = document.getElementById('club-profile-title');
    if (title) title.textContent = displayName;
    const body = document.getElementById('club-profile-body');
    if (body) {
        body.innerHTML = `
            <div class="${heroClass}"${heroStyle}>
                <div class="club-profile__identity">
                    <img class="club-profile__crest" src="${getClubLogo(displayName)}" alt="${escapeStandingsHTML(displayName)}">
                    <div>
                        <h4 class="club-profile__name">${escapeStandingsHTML(displayName)}</h4>
                        <p class="club-profile__sub">${clubData.description ? escapeStandingsHTML(clubData.description) : (leagueId === 'l3' ? 'Ligue 3' : leagueId.toUpperCase())}</p>
                    </div>
                </div>
            </div>
            <div class="club-profile__content">
                ${snapshot.season ? `
                <div class="club-profile__stats">
                    <div class="club-profile__stat"><b>${rank ? '#' + rank : '—'}${movementLabel ? ` <span class="rank-delta ${movement > 0 ? 'is-up' : 'is-down'}">${movementLabel}</span>` : ''}</b><small>Classement</small></div>
                    <div class="club-profile__stat"><b>${teamData.points ?? 0}</b><small>Points</small></div>
                    <div class="club-profile__stat"><b>${teamData.matchs ?? 0}</b><small>Matchs</small></div>
                    <div class="club-profile__stat"><b>${teamData.bp ?? 0}-${teamData.bc ?? 0}</b><small>Buts</small></div>
                    <div class="club-profile__stat"><b>${teamData.diff > 0 ? '+' : ''}${teamData.diff ?? 0}</b><small>Différence</small></div>
                    <div class="club-profile__stat"><b>${snapshot.form?.streak ? snapshot.form.streak + snapshot.form.streakResult : '—'}</b><small>Série</small></div>
                </div>` : '<p class="club-profile__empty">Aucune saison active pour ce club.</p>'}
                ${snapshot.season ? `<div class="club-profile__chart"><h4>Courbe de position</h4>${positionChartHTML}</div>` : ''}
                <div class="club-profile__grid">
                    <div class="club-profile__block">
                        <h4>Derniers matchs</h4>
                        ${matchesHTML}
                        <h4 style="margin-top:16px;">Forme récente</h4>
                        ${formHTML}
                    </div>
                    <div class="club-profile__block">
                        <h4>Palmarès</h4>
                        ${totalTitles > 0 ? trophyHTML : '<p class="club-profile__empty">Aucun titre pour l’instant.</p>'}
                        <h4 style="margin-top:16px;">Meilleur buteur</h4>
                        ${scorer ? `<div class="club-profile__scorer">
                            <img src="${scorer.photoUrl || resolveLogoUrl('embleme-peluche.svg')}" alt="${escapeStandingsHTML(scorer.name)}">
                            <div><b>${escapeStandingsHTML(scorer.name)}</b><small>${scorer.goals} but${scorer.goals > 1 ? 's' : ''}${scorer.assists ? ` · ${scorer.assists} passe${scorer.assists > 1 ? 's' : ''} décisive${scorer.assists > 1 ? 's' : ''}` : ''}</small></div>
                        </div>` : '<p class="club-profile__empty">Aucun buteur enregistré.</p>'}
                        <h4 style="margin-top:16px;">Prochain match</h4>
                        ${next ? `<p class="club-profile__next"><b>J${next.roundIndex + 1}</b> · ${next.home ? 'vs' : '@'} ${escapeStandingsHTML(resolveCurrentClubName(next.opponent))}</p>` : '<p class="club-profile__empty">Aucun match à venir.</p>'}
                    </div>
                </div>
            </div>`;
    }
    clubProfileContext = { club: clubName, displayName, leagueId, canShowFixtures: leagueId === 'l1' || leagueId === 'l2' };
    const fixturesBtn = document.getElementById('club-profile-fixtures-btn');
    if (fixturesBtn) fixturesBtn.style.display = clubProfileContext.canShowFixtures ? 'inline-flex' : 'none';
    openModalAccessible(modal);
}
window.openClubProfile = openClubProfile;

function closeClubProfile() {
    const modal = document.getElementById('club-profile-modal');
    if (modal) modal.classList.remove('active');
    clubProfileContext = null;
}
window.closeClubProfile = closeClubProfile;

// ==================== PALMARES ====================
function populatePalmaresTable() {
    const tableBody = document.getElementById('palmares-table-body');
    if (!tableBody) return;
    const trophyColumns = [
        { key: 'Ligue 1' },
        { key: 'Ligue 2' },
        { key: 'CDF' },
        { key: 'LDC' }
    ];
    const escapeText = value => String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    tableBody.innerHTML = '';
    // Union des clubs actuels (ligues + base) ET de tous les clubs présents dans le palmarès
    // (y compris ceux d'anciennes saisons qui ne font plus partie des ligues actuelles)
    const allTeamsInStore = getAllTeamsInStore();

    const seenPalmares = new Set();
    Object.keys(allTeamsInStore).sort().forEach(teamName => {
        if (teamName === "BYE") return;
        const displayName = resolveCurrentClubName(teamName);
        if (seenPalmares.has(displayName)) return; // archive + effectif = même entité : une seule ligne
        seenPalmares.add(displayName);
        const teamGlobalPalmares = palmaresData[displayName] || palmaresData[teamName] || { "Ligue 1": 0, "Ligue 2": 0, "LDC": 0, "CDF": 0 };
        const row = document.createElement('tr');

        const safeJsName = displayName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const totalTitles = trophyColumns.reduce((sum, column) => sum + (Number(teamGlobalPalmares[column.key]) || 0), 0);
        const trophyCells = trophyColumns.map(column => {
            const count = Number(teamGlobalPalmares[column.key]) || 0;
            return `
            <td class="trophy-cell" data-label="${column.key}">
                <span class="trophy-cell__label">${column.key}</span>
                <div class="trophy-cell__body">
                    <span class="trophy-cell__value${count > 0 ? '' : ' is-zero'}">
                        ${CLASSEMENT_TROPHY_ICONS[column.key]}
                        <b class="trophy-cell__count">${count}</b>
                    </span>
                    <span class="action-cell">
                        <button class="add-trophy" type="button" title="Ajouter un titre ${column.key}" aria-label="Ajouter un titre ${column.key} à ${escapeText(displayName)}" onclick="modifyPalmares('${safeJsName}', '${column.key}', true)"><i class="fas fa-plus" aria-hidden="true"></i></button>
                        <button class="remove-trophy" type="button" title="Retirer un titre ${column.key}" aria-label="Retirer un titre ${column.key} à ${escapeText(displayName)}" onclick="modifyPalmares('${safeJsName}', '${column.key}', false)"><i class="fas fa-minus" aria-hidden="true"></i></button>
                    </span>
                </div>
            </td>`;
        }).join('');

        row.innerHTML = `
            <td class="team-info text-left">
                <div class="logo-wrap">
                    <img src="${getClubLogo(displayName)}" alt="${escapeText(displayName)}" class="team-logo">
                    <button class="delete-club-palmares" type="button" title="Supprimer ${escapeText(displayName)} du palmarès" aria-label="Supprimer ${escapeText(displayName)} du palmarès" onclick="deletePalmaresClub('${safeJsName}')"><i class="fas fa-trash-alt" aria-hidden="true"></i></button>
                </div>
                <span>${escapeText(displayName)}</span>
                <span class="palmares-total${totalTitles > 0 ? '' : ' is-zero'}">${totalTitles} titre${totalTitles > 1 ? 's' : ''}</span>
            </td>
            ${trophyCells}
        `;
        tableBody.appendChild(row);
    });
    populateClassement();
    populateHallOfFame();
    populateAllTimeRecords();
}

// ==================== RÉCITS DES SAISONS / HALL OF FAME ====================
const HALL_OF_FAME_LABELS = { l1: 'Ligue 1', l2: 'Ligue 2', cdf: 'Coupe de France', ldc: 'Ligue des Champions' };

function getCupSeasonSources(compId) {
    const data = getCompData(compId);
    if (!data) return [];
    const activeId = data.active_season_id != null ? data.active_season_id : 1;
    const seasons = (Array.isArray(data.seasons) ? data.seasons.slice() : []).map(season =>
        Number(season.season_id) === Number(activeId)
            ? { ...season, rounds: (data.rounds && Object.keys(data.rounds).length) ? data.rounds : season.rounds, champion: data.champion || season.champion }
            : season
    );
    if (!seasons.some(season => Number(season.season_id) === Number(activeId)) && data.rounds && Object.keys(data.rounds).length) {
        seasons.push({
            season_id: activeId,
            nom_saison: `Saison ${activeId}`,
            participants: data.participants || [],
            rounds: data.rounds,
            champion: data.champion,
            _trophyAwarded: data._trophyAwarded
        });
    }
    return seasons;
}

function getCupFinalDetails(compId, season) {
    const finalRound = compId === 'ldc' ? LDC_FINAL_ROUND : CDF_FINAL_ROUND;
    const round = season?.rounds?.[finalRound];
    const match = Array.isArray(round) ? round[0] : null;
    const winner = match?.winner || season?.champion || null;
    if (!winner) return { champion: null, finalist: null, score: '', penaltyNote: '' };
    const finalist = match ? (winner === match.team1 ? match.team2 : match.team1) : null;
    const score = match && typeof match.score1 === 'number' && typeof match.score2 === 'number'
        ? `${match.score1}-${match.score2}` : '';
    const penaltyNote = match?.penaltyShootout
        ? ` (${match.penaltyScore1 ?? '?'}-${match.penaltyScore2 ?? '?'} aux tirs au but)` : '';
    return { champion: winner, finalist, score, penaltyNote, match };
}

function getSeasonTopScorer(compId, seasonId) {
    try {
        const stats = computePlayerStats({ comp: compId, season: seasonId, club: 'all' });
        const best = stats.filter(player => player.goals > 0)
            .sort((a, b) => (b.goals - a.goals) || (b.assists - a.assists) || (b.matches - a.matches))[0];
        return best ? { name: best.name, goals: best.goals, club: playersClubName(best.clubId) } : null;
    } catch (error) { return null; }
}

function buildHallOfFameData(compId) {
    const label = HALL_OF_FAME_LABELS[compId] || compId.toUpperCase();
    if (compId === 'l1' || compId === 'l2') {
        const league = leagueDataStore[compId];
        return ((league?.seasons) || []).slice().sort((a, b) => b.season_id - a.season_id).map(season => {
            const standings = sortStandingsEntries(calculateStandings(getSeasonTeamUniverse(season), season.fixtures));
            const champion = resolveCurrentClubName(season.champion || standings[0]?.[0] || '');
            const podium = standings.slice(0, 3).map(([name]) => resolveCurrentClubName(name));
            return {
                comp: compId, compLabel: label, seasonId: season.season_id,
                name: season.nom_saison || `Saison ${season.season_id}`,
                champion: champion || null,
                podium,
                finalist: null, finalScore: '', penaltyNote: '',
                topScorer: getSeasonTopScorer(compId, season.season_id),
                promotions: season.promotions || [],
                relegations: season.relegations || [],
                closed: !!season.closed
            };
        });
    }
    const sources = getCupSeasonSources(compId);
    return sources.slice().sort((a, b) => b.season_id - a.season_id).map(season => {
        const final = getCupFinalDetails(compId, season);
        return {
            comp: compId, compLabel: label, seasonId: season.season_id,
            name: season.nom_saison || `Saison ${season.season_id}`,
            champion: final.champion ? resolveCurrentClubName(final.champion) : null,
            finalist: final.finalist ? resolveCurrentClubName(final.finalist) : null,
            finalScore: final.score,
            penaltyNote: final.penaltyNote,
            topScorer: getSeasonTopScorer(compId, season.season_id),
            promotions: [], relegations: [],
            closed: !!season.champion
        };
    });
}

function renderHallOfFameCard(story) {
    const champion = story.champion ? `<div class="season-story__champion">
        <img src="${getClubLogo(story.champion)}" alt="" onerror="this.onerror=null;this.src='embleme-peluche.svg'">
        <div><small>Champion</small><strong>${escapeStandingsHTML(story.champion)}</strong></div>
    </div>` : '<p class="hall-of-fame__empty">Champion non désigné.</p>';
    const isCup = story.comp === 'cdf' || story.comp === 'ldc';
    const facts = isCup
        ? `<div class="season-story__fact"><small>Finaliste</small><strong>${story.finalist ? escapeStandingsHTML(story.finalist) : '—'}</strong></div>
           <div class="season-story__fact"><small>Finale</small><strong>${story.finalScore ? escapeStandingsHTML(story.finalScore + story.penaltyNote) : '—'}</strong></div>`
        : `<div class="season-story__fact"><small>Podium</small><strong>${story.podium.slice(1).map((name, index) => `${index + 2}e ${escapeStandingsHTML(name)}`).join(' · ') || '—'}</strong></div>
           <div class="season-story__fact"><small>Saison</small><strong>${story.closed ? 'Clôturée' : 'En cours'}</strong></div>`;
    const scorer = story.topScorer
        ? `<div class="season-story__fact"><small>Meilleur buteur</small><strong>${escapeStandingsHTML(story.topScorer.name)} · ${story.topScorer.goals} but${story.topScorer.goals > 1 ? 's' : ''}</strong></div>`
        : `<div class="season-story__fact"><small>Meilleur buteur</small><strong>—</strong></div>`;
    const moves = !isCup
        ? `<div class="season-story__moves"><b>Montées :</b> ${story.promotions.length ? story.promotions.map(escapeStandingsHTML).join(', ') : 'non renseignées'}<br><b>Descentes :</b> ${story.relegations.length ? story.relegations.map(escapeStandingsHTML).join(', ') : 'non renseignées'}</div>`
        : '';
    return `<article class="season-story">
        <div class="season-story__head">
            <span class="season-story__name">${escapeStandingsHTML(story.name)}</span>
            <span class="season-story__comp">${escapeStandingsHTML(story.compLabel)}</span>
        </div>
        ${champion}
        <div class="season-story__facts">${facts}${scorer}</div>
        ${moves}
    </article>`;
}

function populateHallOfFame() {
    const container = document.getElementById('hall-of-fame-content');
    const selector = document.getElementById('hall-of-fame-comp');
    if (!container) return;
    const compId = selector?.value || 'l1';
    const stories = buildHallOfFameData(compId);
    container.innerHTML = stories.length
        ? `<div class="season-stories">${stories.map(renderHallOfFameCard).join('')}</div>`
        : '<p class="hall-of-fame__empty">Aucune saison terminée pour cette compétition.</p>';
}

// ==================== RECORDS ALL-TIME ====================
function collectAllTimeMatches() {
    const records = [];
    const add = (comp, season, match, round) => {
        if (!match) return;
        const valid = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
        if (!valid(match.scoreHome) || !valid(match.scoreAway)) return;
        if (!match.home || !match.away || String(match.home).startsWith('BYE') || String(match.away).startsWith('BYE')) return;
        records.push({
            comp, compLabel: HALL_OF_FAME_LABELS[comp] || comp.toUpperCase(),
            seasonId: season.season_id, seasonName: season.nom_saison || `Saison ${season.season_id}`,
            round, home: match.home, away: match.away,
            scoreHome: Number(match.scoreHome), scoreAway: Number(match.scoreAway)
        });
    };
    (leagueDataStore.l1?.seasons || []).forEach(season => (season.fixtures || []).forEach((round, index) => (round || []).forEach(match => add('l1', season, match, index + 1))));
    (leagueDataStore.l2?.seasons || []).forEach(season => (season.fixtures || []).forEach((round, index) => (round || []).forEach(match => add('l2', season, match, index + 1))));
    ['cdf', 'ldc'].forEach(comp => getCupSeasonSources(comp).forEach(season => {
        Object.entries(season.rounds || {}).forEach(([roundKey, round]) => (round || []).forEach(match => {
            if (!match || !match.team1 || !match.team2 || match.team3) return;
            add(comp, season, { home: match.team1, away: match.team2, scoreHome: match.score1, scoreAway: match.score2 }, Number(roundKey) + 1);
        }));
    }));
    return records;
}

function buildAllTimeRecords() {
    const matches = collectAllTimeMatches();
    const result = { empty: !matches.length, biggestWin: null, highestScoring: null, bestAttack: null, bestStreak: null, mostTitled: null };
    if (matches.length) {
        result.biggestWin = [...matches].sort((a, b) => (Math.abs(b.scoreHome - b.scoreAway) - Math.abs(a.scoreHome - a.scoreAway)) || ((b.scoreHome + b.scoreAway) - (a.scoreHome + a.scoreAway)))[0];
        result.highestScoring = [...matches].sort((a, b) => ((b.scoreHome + b.scoreAway) - (a.scoreHome + a.scoreAway)) || (Math.abs(b.scoreHome - b.scoreAway) - Math.abs(a.scoreHome - a.scoreAway)))[0];
        const attacks = new Map();
        matches.forEach(match => {
            [['home', match.home, match.scoreHome], ['away', match.away, match.scoreAway]].forEach(([, team, goals]) => {
                const key = `${match.comp}|${match.seasonId}|${team}`;
                const entry = attacks.get(key) || { team, goals: 0, seasonName: match.seasonName, compLabel: match.compLabel };
                entry.goals += Number(goals) || 0;
                attacks.set(key, entry);
            });
        });
        result.bestAttack = [...attacks.values()].sort((a, b) => b.goals - a.goals)[0] || null;
        const streaks = new Map();
        matches.forEach(match => {
            [['home', match.home, match.scoreHome, match.scoreAway], ['away', match.away, match.scoreAway, match.scoreHome]].forEach(([, team, scored, conceded]) => {
                const key = `${match.comp}|${match.seasonId}|${team}`;
                const entry = streaks.get(key) || { team, streak: 0, max: 0, seasonName: match.seasonName, compLabel: match.compLabel };
                entry.streak = scored > conceded ? entry.streak + 1 : 0;
                entry.max = Math.max(entry.max, entry.streak);
                streaks.set(key, entry);
            });
        });
        result.bestStreak = [...streaks.values()].sort((a, b) => b.max - a.max)[0] || null;
    }
    const titles = Object.entries(palmaresData || {}).map(([club, counts]) => ({
        club,
        total: ['Ligue 1', 'Ligue 2', 'CDF', 'LDC'].reduce((sum, key) => sum + (Number(counts?.[key]) || 0), 0)
    })).filter(entry => entry.total > 0).sort((a, b) => b.total - a.total);
    result.mostTitled = titles[0] || null;
    return result;
}

function renderRecordCard(kicker, value, detail, meta) {
    return `<article class="record-card"><span class="record-card__kicker">${escapeStandingsHTML(kicker)}</span><strong class="record-card__value">${escapeStandingsHTML(value)}</strong><p class="record-card__detail">${detail}</p><p class="record-card__meta">${escapeStandingsHTML(meta)}</p></article>`;
}

function populateAllTimeRecords() {
    const container = document.getElementById('records-content');
    if (!container) return;
    const data = buildAllTimeRecords();
    const cards = [];
    if (data.biggestWin) {
        const m = data.biggestWin;
        cards.push(renderRecordCard('Plus large victoire', `${Math.abs(m.scoreHome - m.scoreAway)} but${Math.abs(m.scoreHome - m.scoreAway) > 1 ? 's' : ''} d’écart`, `${escapeStandingsHTML(resolveCurrentClubName(m.home))} ${m.scoreHome}-${m.scoreAway} ${escapeStandingsHTML(resolveCurrentClubName(m.away))}`, `${m.compLabel} · ${m.seasonName} · J${m.round}`));
    }
    if (data.highestScoring) {
        const m = data.highestScoring;
        cards.push(renderRecordCard('Match le plus prolifique', `${m.scoreHome + m.scoreAway} but${m.scoreHome + m.scoreAway > 1 ? 's' : ''}`, `${escapeStandingsHTML(resolveCurrentClubName(m.home))} ${m.scoreHome}-${m.scoreAway} ${escapeStandingsHTML(resolveCurrentClubName(m.away))}`, `${m.compLabel} · ${m.seasonName} · J${m.round}`));
    }
    if (data.bestAttack) {
        const r = data.bestAttack;
        cards.push(renderRecordCard('Meilleure attaque', `${r.goals} but${r.goals > 1 ? 's' : ''}`, escapeStandingsHTML(resolveCurrentClubName(r.team)), `${r.compLabel} · ${r.seasonName}`));
    }
    if (data.bestStreak) {
        const r = data.bestStreak;
        cards.push(renderRecordCard('Plus longue série de victoires', `${r.max} victoire${r.max > 1 ? 's' : ''}`, escapeStandingsHTML(resolveCurrentClubName(r.team)), `${r.compLabel} · ${r.seasonName}`));
    }
    if (data.mostTitled) {
        const r = data.mostTitled;
        cards.push(renderRecordCard('Club le plus titré', `${r.total} titre${r.total > 1 ? 's' : ''}`, escapeStandingsHTML(resolveCurrentClubName(r.club)), 'Toutes compétitions confondues'));
    }
    container.innerHTML = cards.length ? `<div class="records-grid">${cards.join('')}</div>` : '<p class="hall-of-fame__empty">Aucun record pour l’instant : saisissez des scores.</p>';
}

window.modifyPalmares = function (teamName, trophyType, isAdding) {
    if (!googleAccessToken) { showMessage("Connectez-vous pour modifier le palmarès.", 3000, true); return; }
    if (!palmaresData[teamName]) palmaresData[teamName] = { "Ligue 1": 0, "Ligue 2": 0, "LDC": 0, "CDF": 0 };
    if (palmaresData[teamName][trophyType] === undefined) palmaresData[teamName][trophyType] = 0;

    if (isAdding) {
        palmaresData[teamName][trophyType]++;
        launchConfetti(trophyType);
    } else {
        palmaresData[teamName][trophyType] = Math.max(0, palmaresData[teamName][trophyType] - 1);
    }

    populatePalmaresTable();
    // Rafraîchit aussi les cartes clubs, la Base et les badges des actus
    populateAllLeaguesUI();

    populateCarouselClubTrophies();
    savePalmaresToDrive();
};

// Supprime un club du palmarès (bouton poubelle sur son logo). Toutes les identités du
// club (nom actuel + anciens noms via le registre) sont retirées de palmaresData.
window.deletePalmaresClub = function (teamName) {
    if (!googleAccessToken) { showMessage("Connectez-vous pour modifier le palmarès.", 3000, true); return; }
    if (!confirm(`Supprimer « ${teamName} » du palmarès ?`)) return;
    const namesToDelete = new Set([teamName]);
    const entry = findClubEntry(teamName);
    if (entry && entry.id && window.clubRegistry && window.clubRegistry[entry.id]) {
        const reg = window.clubRegistry[entry.id];
        namesToDelete.add(reg.name);
        (reg.aliases || []).forEach(a => namesToDelete.add(a));
    } else if (window.clubRegistry) {
        for (const id in window.clubRegistry) {
            const reg = window.clubRegistry[id];
            if (reg && reg.name === teamName) {
                namesToDelete.add(reg.name);
                (reg.aliases || []).forEach(a => namesToDelete.add(a));
                break;
            }
        }
    }
    namesToDelete.forEach(n => { delete palmaresData[n]; });
    populatePalmaresTable();
    populateAllLeaguesUI();

    populateCarouselClubTrophies();
    savePalmaresToDrive();
    showMessage(`${teamName} supprimé du palmarès — enregistré et poussé !`, 2500);
};

// ==================== CLASSEMENT GENERAL (type JO) ====================
// Ordre de priorité des trophées (comme or/argent/bronze aux JO) :
// LDC > Ligue 1 > CDF > Ligue 2
const CLASSEMENT_TROPHY_ORDER = ['LDC', 'Ligue 1', 'CDF', 'Ligue 2'];
const CLASSEMENT_TROPHY_ICONS = {
    'LDC': '<svg class="trophee trophee--ldc" aria-hidden="true" focusable="false"><use href="#trophee-ldc"/></svg>',
    'Ligue 1': '<svg class="trophee trophee--l1" aria-hidden="true" focusable="false"><use href="#trophee-l1"/></svg>',
    'CDF': '<svg class="trophee trophee--cdf" aria-hidden="true" focusable="false"><use href="#trophee-cdf"/></svg>',
    'Ligue 2': '<svg class="trophee trophee--l2" aria-hidden="true" focusable="false"><use href="#trophee-l2"/></svg>'
};
const CLASSEMENT_RANK_MEDALS = ['🥇', '🥈', '🥉'];
let classementSortKey = null;   // null = tri officiel (JO), sinon 'LDC'|'Ligue 1'|'CDF'|'Ligue 2'|'total'
let classementSortDesc = true;

function getAllTeamsInStore() {
    // Clubs actuels des ligues + base clubs
    const store = {
        ...leagueDataStore.l1.teams,
        ...leagueDataStore.l2.teams,
        ...leagueDataStore.l3.clubs,
        ...baseClubsData.clubs
    };
    // Ajouter les clubs historiques présents dans le palmarès mais absents des ligues actuelles
    // (ex. clubs changés/échangés entre saisons) pour que noms ET trophées restent visibles
    Object.keys(palmaresData || {}).forEach(name => {
        if (name !== 'BYE' && !store[name]) store[name] = {};
    });
    return store;
}

function getClassementData() {
    const allTeamsInStore = getAllTeamsInStore();

    const seenClassement = new Set();
    const rows = Object.keys(allTeamsInStore)
        .filter(name => name !== "BYE")
        .map(name => {
            const displayName = resolveCurrentClubName(name);
            if (seenClassement.has(displayName)) return null; // même entité résolue : une seule ligne
            seenClassement.add(displayName);
            const p = palmaresData[displayName] || palmaresData[name] || { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
            const counts = {
                'LDC': p['LDC'] || 0,
                'Ligue 1': p['Ligue 1'] || 0,
                'CDF': p['CDF'] || 0,
                'Ligue 2': p['Ligue 2'] || 0
            };
            const total = counts['LDC'] + counts['Ligue 1'] + counts['CDF'] + counts['Ligue 2'];
            return { name: displayName, counts, total };
        })
        .filter(Boolean);

    if (classementSortKey && classementSortKey !== 'official') {
        // Tri personnalisé demandé par l'utilisateur (clic sur un en-tête)
        if (classementSortKey === 'name') {
            rows.sort((a, b) => {
                const cmp = a.name.localeCompare(b.name, 'fr');
                return classementSortDesc ? cmp : -cmp;
            });
        } else {
            const key = classementSortKey === 'total' ? 'total' : classementSortKey;
            rows.sort((a, b) => {
                const av = key === 'total' ? a.total : a.counts[key];
                const bv = key === 'total' ? b.total : b.counts[key];
                if (bv !== av) return classementSortDesc ? bv - av : av - bv;
                return a.name.localeCompare(b.name, 'fr');
            });
        }
    } else {
        // Tri olympique officiel : la compétition la plus prestigieuse départage en premier
        rows.sort((a, b) => {
            for (const k of CLASSEMENT_TROPHY_ORDER) {
                if (b.counts[k] !== a.counts[k]) return b.counts[k] - a.counts[k];
            }
            return a.name.localeCompare(b.name, 'fr');
        });
    }

    return rows;
}

function sortClassementBy(key) {
    if (classementSortKey === key) classementSortDesc = !classementSortDesc;
    else { classementSortKey = key; classementSortDesc = true; }
    populateClassement();
}
window.sortClassementBy = sortClassementBy;

function populateClassement() {
    const tableBody = document.getElementById('classement-table-body');
    const podiumDiv = document.getElementById('classement-podium');
    if (!tableBody) return;
    tableBody.innerHTML = '';
    if (podiumDiv) podiumDiv.innerHTML = '';

    // Marquer l'en-tête de tri actif (légende sous le titre)
    const sortLegend = document.getElementById('classement-sort-legend');
    if (sortLegend) {
        if (!classementSortKey || classementSortKey === 'official') {
            sortLegend.innerHTML = 'Tri officiel : <strong>LDC &gt; Ligue 1 &gt; CDF &gt; Ligue 2</strong> — cliquez sur un en-tête pour trier';
        } else {
            const label = classementSortKey === 'total' ? 'Total' : (classementSortKey === 'name' ? 'Nom du club' : classementSortKey);
            sortLegend.innerHTML = `Tri : <strong>${label}</strong> ${classementSortDesc ? '▼' : '▲'} — cliquez sur un en-tête pour changer`;
        }
    }

    const rows = getClassementData();
    if (rows.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:30px; color: var(--palmares-text-light);">Aucun club pour l\'instant.</td></tr>';
        return;
    }

    // Podium (top 3)
    if (podiumDiv) {
        const top3 = rows.slice(0, 3);
        podiumDiv.innerHTML = top3.map((row, idx) => {
            const medal = CLASSEMENT_RANK_MEDALS[idx] || '';
            const displayName = resolveCurrentClubName(row.name);
            return `
                <div class="podium-club podium-${idx + 1}">
                    <span class="podium-medal">${medal}</span>
                    <img src="${getClubLogo(displayName)}" alt="${displayName}">
                    <span class="podium-name">${displayName}</span>
                    <span class="podium-trophies">${row.total} trophée${row.total > 1 ? 's' : ''}</span>
                </div>`;
        }).join('');
    }

    rows.forEach((row, idx) => {
        const rank = idx + 1;
        const tr = document.createElement('tr');
        const rankClass = rank <= 3 ? ` rank-${rank}` : '';
        const rankMedal = rank <= 3 ? `<span class="rank-medal">${CLASSEMENT_RANK_MEDALS[rank - 1]}</span>` : '';
        tr.className = rank <= 3 ? `is-podium is-podium-${rank}` : '';
        const countsHTML = CLASSEMENT_TROPHY_ORDER.map(key =>
            `<td class="medal-count${row.counts[key] ? '' : ' is-zero'}"><span class="trophy-icon-sm">${CLASSEMENT_TROPHY_ICONS[key]}</span>${row.counts[key]}</td>`
        ).join('');

        const displayRowName = resolveCurrentClubName(row.name);
        tr.innerHTML = `
            <td class="rank-cell${rankClass}">${rank}${rankMedal}</td>
            <td class="team-info text-left"><img src="${getClubLogo(displayRowName)}" alt="${displayRowName}" class="team-logo"><span>${displayRowName}</span></td>
            ${countsHTML}
            <td class="classement-total"><span>${row.total}</span></td>
        `;
        tableBody.appendChild(tr);
    });
}

// ==================== NAVIGATION ====================
const allNavLinks = document.querySelectorAll('header nav ul li a');
const tabContents = document.querySelectorAll('.tab-content');

// --- Accessibilité des onglets : rôles ARIA + navigation au clavier ---
const tabLinks = [...allNavLinks].filter(l => l.hasAttribute('data-tab-link'));
tabLinks.forEach(l => {
    l.setAttribute('role', 'tab');
    l.setAttribute('aria-selected', l.classList.contains('tab-active') ? 'true' : 'false');
    l.tabIndex = l.classList.contains('tab-active') ? 0 : -1;
});
tabContents.forEach(c => {
    c.setAttribute('role', 'tabpanel');
    c.setAttribute('aria-hidden', c.classList.contains('active') ? 'false' : 'true');
});
tabLinks.forEach((link, idx) => {
    link.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const step = e.key === 'ArrowRight' ? 1 : -1;
        const next = tabLinks[(idx + step + tabLinks.length) % tabLinks.length];
        next.focus();
        setActiveTab(next.dataset.tabLink);
    });
});
const observer = new IntersectionObserver((entries, obs) => { entries.forEach(entry => { if (entry.isIntersecting) { entry.target.style.opacity = '1'; entry.target.style.transform = 'translateY(0)'; obs.unobserve(entry.target); } }); }, { threshold: 0.05 });

function observeActiveTabSections() {
    document.querySelectorAll('.section').forEach(el => { if (el.style.opacity !== '1') { el.style.opacity = '0'; el.style.transform = 'translateY(25px)'; } observer.observe(el); });
}

function setActiveTab(tabId) {
    allNavLinks.forEach(l => {
        l.classList.remove('active-nav-link', 'tab-active');
        if (l.dataset.tabLink === tabId) {
            l.classList.add('active-nav-link', 'tab-active');
        }
        if (l.hasAttribute('data-tab-link')) {
            const selected = l.dataset.tabLink === tabId;
            l.setAttribute('aria-selected', selected ? 'true' : 'false');
            l.tabIndex = selected ? 0 : -1;
        }
    });

    tabContents.forEach(c => { c.classList.remove('active'); c.setAttribute('aria-hidden', 'true'); });
    const targetContent = document.getElementById(`${tabId}-content`);
    if (targetContent) {
        targetContent.classList.add('active');
        targetContent.setAttribute('aria-hidden', 'false');
        // Les sections masquees ne declenchent pas l observateur d apparition :
        // on force leur etat final des que l onglet devient visible.
        targetContent.querySelectorAll('.section').forEach(section => {
            section.style.opacity = '1';
            section.style.transform = 'translateY(0)';
        });
    }

    // Un tableau de qualifs masqué n'a aucune taille mesurable : ses traits de connexion
    // sont retracés dès que son onglet devient visible.
    if (document.getElementById(`${tabId}-bracket-container`)) {
        setTimeout(() => redrawAllBrackets(), 60);
    }

    observeActiveTabSections();

    if (tabId === 'joueurs') renderPlayersTab();
    if (tabId === 'palmares') { populateHallOfFame(); populateAllTimeRecords(); }

    document.querySelectorAll('.carousel').forEach(carousel => {
        const ci = carousel.carouselInstance;
        if (ci) carousel.closest('.tab-content.active') ? ci.startAutoSlide() : ci.stopAutoSlide();
    });
}

allNavLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        const isTabLink = link.hasAttribute('data-tab-link');
        const href = link.getAttribute('href');

        initAudioContext();

        if (isTabLink && (href === "#" || href.startsWith("#") && document.getElementById(href.substring(1))?.classList.contains('tab-content'))) {
            e.preventDefault();
            const tabId = link.dataset.tabLink;
            setActiveTab(tabId);
        } else if (href && href.startsWith("#") && href !== "#") {
            allNavLinks.forEach(l => l.classList.remove('active-nav-link', 'tab-active'));
            link.classList.add('active-nav-link');
            tabContents.forEach(c => c.classList.remove('active'));
            stopAllLeagueMusic();
            const targetSectionId = href.substring(1);
            const targetSection = document.getElementById(targetSectionId);
            if (targetSection) {
                const parentTabContent = targetSection.closest('.tab-content');
                if (parentTabContent && !parentTabContent.classList.contains('active')) {
                    const parentTabId = parentTabContent.id.replace('-content', '');
                    setActiveTab(parentTabId);
                }
                setTimeout(() => targetSection.scrollIntoView({ behavior: 'smooth' }), 50);
            }
        } else if (href && !href.startsWith("#") && !isTabLink) {
            allNavLinks.forEach(l => l.classList.remove('active-nav-link', 'tab-active'));
            link.classList.add('active-nav-link');
            stopAllLeagueMusic();
        }

        if (window.innerWidth <= 768 && nav.classList.contains('active')) {
            nav.classList.remove('active');
            hamburger.querySelector('i').className = 'fas fa-bars';
        }
    });
});

// Le logo est hors du <nav> : il ramène toujours à l'accueil Ligue 1.
const brandHome = document.querySelector('header .logo[data-tab-link]');
if (brandHome) {
    brandHome.addEventListener('click', (event) => {
        event.preventDefault();
        initAudioContext();
        setActiveTab(brandHome.dataset.tabLink || 'ligue1');
        const reduceScroll = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduceScroll ? 'auto' : 'smooth' });
        if (window.innerWidth <= 768 && nav.classList.contains('active')) {
            nav.classList.remove('active');
            hamburger.querySelector('i').className = 'fas fa-bars';
        }
    });
}

// ==================== AUDIO ====================
function playLeagueMusic(leagueId) {
    initAudioContext();
    Object.values(audioElements).forEach(audio => {
        if (audio && currentPlayingAudio === audio && !audio.paused) return;
        if (audio && !audio.paused) { audio.pause(); audio.currentTime = 0; }
    });

    let audioToPlay = null;
    if (leagueId === 'ligue1' && audioElements.l1) audioToPlay = audioElements.l1;
    else if (leagueId === 'ligue2' && audioElements.l2) audioToPlay = audioElements.l2;
    else if (leagueId === 'ldc' && audioElements.ldc) audioToPlay = audioElements.ldc;
    else if (leagueId === 'cdf' && audioElements.cdf) audioToPlay = audioElements.cdf;

    if (audioToPlay) {
        currentPlayingAudio = audioToPlay;
        currentPlayingAudio.play().catch(e => console.warn("Erreur lecture audio:", leagueId, e));
    }
}

function stopAllLeagueMusic() {
    Object.values(audioElements).forEach(audio => { if (audio && !audio.paused) { audio.pause(); audio.currentTime = 0; } });
    currentPlayingAudio = null;
}

document.querySelectorAll('.league-music-btn').forEach(button => {
    button.addEventListener('click', () => {
        initAudioContext();
        const league = button.dataset.leagueAudio;
        const audioToPlay = audioElements[league];
        const icon = button.querySelector('i');

        if (audioToPlay) {
            if (audioToPlay.paused || audioToPlay.ended) {
                stopAllLeagueMusic();
                audioToPlay.play().catch(e => {
                    console.warn("Erreur lecture audio:", league, e);
                    if (league === 'cdf') showMessage("Hymne CDF indisponible : vérifie le fichier hymne-cdf.mp3 à la racine du site.", 6000, true);
                });
                currentPlayingAudio = audioToPlay;
                icon.classList.remove('fa-play');
                icon.classList.add('fa-pause');
                document.querySelectorAll('.league-music-btn').forEach(btn => {
                    if (btn !== button) {
                        btn.querySelector('i').classList.remove('fa-pause');
                        btn.querySelector('i').classList.add('fa-play');
                    }
                });
            } else {
                audioToPlay.pause();
                currentPlayingAudio = null;
                icon.classList.remove('fa-pause');
                icon.classList.add('fa-play');
            }
        }
    });
});

// ==================== CAROUSEL ====================
function initializeCarousel(carousel) {
    if (carousel.carouselInstance) return;
    const inner = carousel.querySelector('.carousel-inner');
    const items = carousel.querySelectorAll('.carousel-item');
    const dots = carousel.querySelectorAll('.carousel-dot');
    const prevBtn = carousel.querySelector('.carousel-prev');
    const nextBtn = carousel.querySelector('.carousel-next');
    if (!inner || items.length === 0 || !prevBtn || !nextBtn) return;
    if (items.length <= 1) { if (dots && dots.length > 0) dots.forEach(d => d.style.display = 'none'); prevBtn.style.display = 'none'; nextBtn.style.display = 'none'; return; }
    let currentSlide = 0;
    const slideCount = items.length;
    let interval = null;

    function updateCarousel() { items.forEach((item, idx) => item.classList.toggle('active', idx === currentSlide)); if (dots.length > 0) dots.forEach((dot, index) => { dot.classList.toggle('active', index === currentSlide); dot.setAttribute('aria-current', index === currentSlide ? 'true' : 'false'); }); }
    function startAutoSlide() { stopAutoSlide(); if (carousel.closest('.tab-content.active') && slideCount > 1) interval = setInterval(() => { currentSlide = (currentSlide + 1) % slideCount; updateCarousel(); }, 5000); }
    function stopAutoSlide() { if (interval) clearInterval(interval); interval = null; }
    function resetAutoSlide() { stopAutoSlide(); startAutoSlide(); }

    if (dots.length > 0) dots.forEach((dot, index) => {
        dot.setAttribute('role', 'button');
        dot.setAttribute('tabindex', '0');
        dot.setAttribute('aria-label', `Aller à la diapositive ${index + 1}`);
        const goToSlide = () => { currentSlide = index; updateCarousel(); resetAutoSlide(); };
        dot.addEventListener('click', goToSlide);
        dot.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); goToSlide(); }
        });
    });
    [[prevBtn, 'Diapositive précédente'], [nextBtn, 'Diapositive suivante']].forEach(([button, label]) => {
        button.setAttribute('role', 'button');
        button.setAttribute('tabindex', '0');
        button.setAttribute('aria-label', label);
        button.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); button.click(); }
        });
    });
    prevBtn.addEventListener('click', () => { currentSlide = (currentSlide - 1 + slideCount) % slideCount; updateCarousel(); resetAutoSlide(); });
    nextBtn.addEventListener('click', () => { currentSlide = (currentSlide + 1) % slideCount; updateCarousel(); resetAutoSlide(); });
    carousel.addEventListener('mouseenter', stopAutoSlide);
    carousel.addEventListener('mouseleave', startAutoSlide);
    carousel.carouselInstance = { startAutoSlide, stopAutoSlide };
    updateCarousel();
    startAutoSlide();
}

const hamburger = document.querySelector('.hamburger');
const nav = document.querySelector('header nav');
const setMobileNavState = (open) => {
    nav.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    hamburger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    hamburger.querySelector('i').className = open ? 'fas fa-times' : 'fas fa-bars';
};
hamburger.addEventListener('click', (e) => {
    e.preventDefault();
    setMobileNavState(!nav.classList.contains('active'));
});
nav.querySelectorAll('a[data-tab-link]').forEach(link => {
    link.addEventListener('click', () => setMobileNavState(false));
});
document.addEventListener('click', (e) => {
    const target = e.target;
    const isClickInsideNav = nav.contains(target) || hamburger.contains(target);
    if (!isClickInsideNav && nav.classList.contains('active')) setMobileNavState(false);
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('active')) setMobileNavState(false);
});

// ==================== EVENT LISTENERS BOUTONS ====================
document.querySelectorAll('.nouvelle-saison-btn').forEach(btn => {
    const target = btn.id.split('-')[2];
    if (target === 'ldc' || target === 'cdf') {
        btn.addEventListener('click', () => createNewCompSeason(target));
    } else {
        btn.addEventListener('click', () => createNewSeason(target));
    }
});
document.querySelectorAll('.sauvegarde-json-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const id = btn.id;
        if (id.includes('l1')) saveDataToDrive('l1');
        else if (id.includes('l2')) saveDataToDrive('l2');
        else if (id.includes('l3')) saveDataToDrive('l3');
        else if (id.includes('palmares')) savePalmaresToDrive();
        else if (id.includes('cdf')) saveCDFToDrive();
        else if (id.includes('ldc')) saveLDCToDrive();
        else if (id.includes('barrages')) saveBarragesToDrive();
    });
});
document.querySelectorAll('.delete-season-btn').forEach(btn => {
    const target = btn.id.split('-')[2];
    if (target === 'ldc' || target === 'cdf') {
        btn.addEventListener('click', () => deleteCompSeason(target));
    } else {
        btn.addEventListener('click', () => deleteSelectedSeason(target));
    }
});
document.querySelectorAll('.season-selector-container select').forEach(selector => {
    if (selector.dataset.comp) {
        selector.addEventListener('change', handleCompSeasonChange);
    } else {
        selector.addEventListener('change', handleSeasonChange);
    }
});

document.querySelectorAll('a[data-tab-link-footer]').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const tabId = link.dataset.tabLinkFooter;
        const targetNavEquivalent = document.querySelector(`header nav a[data-tab-link="${tabId}"]`);
        if (targetNavEquivalent) {
            targetNavEquivalent.click();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });
});

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    messageArea = document.getElementById('message-area');
    audioElements = { l1: document.getElementById('audio-l1'), l2: document.getElementById('audio-l2'), ldc: document.getElementById('audio-ldc'), cdf: document.getElementById('audio-cdf') };
    setupDriveStatusClick();
    restoreDriveSession();

    // Aucune musique ne doit demarrer sans un clic : pause forcee au chargement
    Object.values(audioElements).forEach(audio => {
        if (audio && !audio.paused) { audio.pause(); audio.currentTime = 0; }
    });
    // et coupure des qu on quitte la page
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        stopAllLeagueMusic();
        document.querySelectorAll('.league-music-btn i').forEach(icon => {
            icon.classList.remove('fa-pause');
            icon.classList.add('fa-play');
        });
    });

    populateAllLeaguesUI();
    populatePalmaresTable();

    populateCDF();
    populateLDC();
    updateBarragesDisplay();
    populateCarouselClubTrophies();

    document.querySelectorAll('.carousel').forEach(initializeCarousel);

    setActiveTab('ligue1');
    checkAndInitGis();
    updateAuthUI(!!googleAccessToken || driveRemembered() || !!readDriveSession(true));
    initRoulette();

    // Initialiser les dropdowns de logos GitHub
    populateGithubLogoSelect('modal-github-logo-select', 'modal-logo-preview');

    // Listeners pour swap-club-modal
    document.getElementById('close-swap-modal')?.addEventListener('click', () => document.getElementById('swap-club-modal')?.classList.remove('active'));
    document.getElementById('cancel-swap-btn')?.addEventListener('click', () => document.getElementById('swap-club-modal')?.classList.remove('active'));

    // ==================== LOGO MODAL ====================
    const logoModal = document.getElementById('logo-modal');
    const closeLogoModalBtn = document.getElementById('close-logo-modal');
    const cancelLogoBtn = document.getElementById('cancel-logo-btn');
    const confirmLogoBtn = document.getElementById('confirm-logo-btn');
    const modalLogoPreview = document.getElementById('modal-logo-preview');

    function openLogoModal(clubName, leagueId, seasonId, storedName) {
        logoChangeTarget = { league: leagueId, club: clubName, seasonId: seasonId || null, storedName: storedName || null };
        document.getElementById('logo-modal-title').innerHTML = `<i class="fas fa-image"></i> Logo: ${clubName}`;
        document.getElementById('logo-target-league').value = leagueId;
        // Note de contexte : précise si la modification sera locale à la saison affichée
        // (ancienne saison) ou globale au club (saison actuelle + futures).
        const ctxEl = document.getElementById('logo-modal-context');
        if (ctxEl) {
            const lg = leagueDataStore[leagueId];
            const seasons = (lg && Array.isArray(lg.seasons)) ? lg.seasons : [];
            const latestId = seasons.length ? Math.max(...seasons.map(s => s.season_id)) : null;
            const seasonLocal = !!seasonId && latestId !== null && seasonId !== latestId;
            const seasonName = seasons.find(s => s.season_id === seasonId)?.nom_saison || (seasonId ? `Saison ${seasonId}` : '');
            ctxEl.textContent = seasonLocal
                ? `⚠️ Modification appliquée à la « ${seasonName} » uniquement — le logo du club reste inchangé pour les saisons actuelles et futures.`
                : 'Logo du club mis à jour partout (saison actuelle, saisons passées et futures incluses).';
        }
        populateGithubLogoSelect('modal-github-logo-select', 'modal-logo-preview');
        if (modalLogoPreview) { modalLogoPreview.style.display = 'none'; modalLogoPreview.src = ''; }
        if (logoModal) openModalAccessible(logoModal);
    }
    window.openLogoModal = openLogoModal;

    if (closeLogoModalBtn) closeLogoModalBtn.addEventListener('click', () => logoModal?.classList.remove('active'));
    if (cancelLogoBtn) cancelLogoBtn.addEventListener('click', () => logoModal?.classList.remove('active'));

    if (confirmLogoBtn) confirmLogoBtn.addEventListener('click', () => {
        const { league, club, seasonId, storedName } = logoChangeTarget;
        if (!club || !league) return;
        const modalSelect = document.getElementById('modal-github-logo-select');
        let newLogoData = modalSelect?.value;
        if (!newLogoData) {
            showMessage("Veuillez sélectionner un logo.", 3000, true);
            return;
        }
        const actualLeague = document.getElementById('logo-target-league')?.value || league;
        const lg = leagueDataStore[actualLeague];
        const seasons = (lg && Array.isArray(lg.seasons)) ? lg.seasons : [];
        const latestSeasonId = seasons.length ? Math.max(...seasons.map(s => s.season_id)) : null;

        // Cas « ancienne ligue » : la modale a été ouverte depuis le classement d'une
        // ancienne saison (seasonId fourni, ≠ saison actuelle). Le logo est alors stocké
        // dans la saison (season.logos) : il persiste et s'affiche pour CETTE saison,
        // sans répercuter sur les saisons actuelles ni futures (logo global intact).
        // Un clic sur une carte d'équipe (seasonId = null, effectif actuel) reste global.
        const seasonLocal = actualLeague !== 'l3' && seasonId !== null && latestSeasonId !== null && seasonId !== latestSeasonId;
        if (seasonLocal) {
            const season = seasons.find(s => s.season_id === seasonId);
            if (season) {
                if (!season.logos) season.logos = {};
                season.logos[club] = newLogoData;
                if (storedName && storedName !== club) season.logos[storedName] = newLogoData;
                saveDataToDrive(actualLeague);
                populateAllLeaguesUI();

                populatePalmaresTable();
                logoModal?.classList.remove('active');
                showMessage(`Logo de ${club} modifié pour la « ${season.nom_saison || 'Saison ' + season.season_id} » uniquement — enregistré et poussé !`, 2500);
                return;
            }
        }

        // Mise à jour globale du club (saison actuelle + historique + futur) — comportement d'origine
        if (actualLeague === 'l3') {
            if (leagueDataStore.l3.clubs[club]) leagueDataStore.l3.clubs[club].logo = newLogoData;
        } else {
            if (leagueDataStore[actualLeague]?.teams?.[club]) leagueDataStore[actualLeague].teams[club].logo = newLogoData;
        }
        // Garde-fou persistance : si le club n'existe plus dans aucun effectif ni dans la
        // Base, on l'archive dans la Base avec le nouveau logo (sinon rien n'était sauvé).
        if (!leagueDataStore.l3.clubs?.[club] && !leagueDataStore.l1.teams?.[club] && !leagueDataStore.l2.teams?.[club] && !baseClubsData.clubs?.[club]) {
            baseClubsData.clubs[club] = { logo: newLogoData, description: '' };
        }
        if (baseClubsData.clubs?.[club]) baseClubsData.clubs[club].logo = newLogoData;

        saveDataToDrive(actualLeague);
        saveBaseClubsToDrive();
        populateAllLeaguesUI();

        populatePalmaresTable();
        logoModal?.classList.remove('active');
        showMessage(`Logo de ${club} mis à jour — enregistré et poussé !`, 2000);
    });

    // Rendre les team-cards cliquables pour changer le logo
    document.querySelectorAll('.team-card').forEach(card => {
        card.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const clubName = card.querySelector('h4')?.textContent;
            if (!clubName) return;
            let leagueId = 'l1';
            if (card.closest('.l2-content')) leagueId = 'l2';
            else if (card.closest('.l3-content')) leagueId = 'l3';
            openLogoModal(clubName, leagueId);
        });
    });

    // ==================== SIGNIN BUTTON ====================
    const signInBtn = document.getElementById('signin-button');
    if (signInBtn) signInBtn.addEventListener('click', handleAuthClick);

    driveLog("Championnat Peluches Élite V3 Initialisé.");
});
// ==================== ONGLET JOUEURS ====================
// Buts et passes saisis match par match, arrets des gardiens deduits des buts encaisses.
const PLAYER_POSITION_LABELS = { ATT: 'Attaquant', GB: 'Gardien' };
const GOALKEEPER_SHOTS_FACED_PER_MATCH = 3.5;

// Effectif de base du championnat : 48 joueurs, 12 clubs de Ligue 1 et Ligue 2,
// un gardien et trois attaquants par club. Chaque joueur porte la photo de son doudou
// (portrait carré WebP rangé dans joueurs/, nommé en kebab-case) et un nom tiré de son apparence.
const DEFAULT_PLAYER_CREATED_AT = Date.UTC(2026, 0, 1);
const DEFAULT_PLAYERS = [
    // Valenciennes FC
    { name: 'Yanis Tempête', number: 1, position: 'GB', club: 'Valenciennes FC', photo: 'joueurs/yanis-tempete.webp', look: 'soldat en armure blanche' },
    { name: 'Loulou Ruban', number: 9, position: 'ATT', club: 'Valenciennes FC', photo: 'joueurs/loulou-ruban.webp', look: 'ourson brun à ruban rose' },
    { name: 'Pilou Lutin', number: 10, position: 'ATT', club: 'Valenciennes FC', photo: 'joueurs/pilou-lutin.webp', look: 'lutin au bonnet bleu pointu' },
    { name: 'Benoît Cocon', number: 11, position: 'ATT', club: 'Valenciennes FC', photo: 'joueurs/benoit-cocon.webp', look: 'agneau blanc dans son coussin orange' },
    // Toulours FC
    { name: 'Polo Manchot', number: 1, position: 'GB', club: 'Toulours FC', photo: 'joueurs/polo-manchot.webp', look: 'pingouin en salopette bleue' },
    { name: 'Hugo Hibou', number: 9, position: 'ATT', club: 'Toulours FC', photo: 'joueurs/hugo-hibou.webp', look: 'hibou à casquette blanche' },
    { name: 'Cédric Piou', number: 10, position: 'ATT', club: 'Toulours FC', photo: 'joueurs/cedric-piou.webp', look: 'petit oiseau bleu' },
    { name: 'Léo Salopette', number: 11, position: 'ATT', club: 'Toulours FC', photo: 'joueurs/leo-salopette.webp', look: 'ours beige à salopette bleue' },
    // Peluche FC
    { name: 'Bobby Boule', number: 1, position: 'GB', club: 'Peluche FC', photo: 'joueurs/bobby-boule.webp', look: 'boule orange souriante' },
    { name: 'Clément Dunk', number: 9, position: 'ATT', club: 'Peluche FC', photo: 'joueurs/clement-dunk.webp', look: 'ours à casquette blanche' },
    { name: 'Rita Pois', number: 10, position: 'ATT', club: 'Peluche FC', photo: 'joueurs/rita-pois.webp', look: 'souris à nœud rouge à pois' },
    { name: 'Nina Nœud', number: 11, position: 'ATT', club: 'Peluche FC', photo: 'joueurs/nina-noeud.webp', look: 'souris à gros nœud rouge' },
    // PSG Peluches
    { name: 'Momo Poilu', number: 1, position: 'GB', club: 'PSG Peluches', photo: 'joueurs/momo-poilu.webp', look: 'monstre rose tout poilu' },
    { name: 'Gaston Brasier', number: 9, position: 'ATT', club: 'PSG Peluches', photo: 'joueurs/gaston-brasier.webp', look: 'grand dragon orange' },
    { name: 'Côme Étoile', number: 10, position: 'ATT', club: 'PSG Peluches', photo: 'joueurs/come-etoile.webp', look: 'ours bleu métallisé à étoile' },
    { name: 'Micka Short', number: 11, position: 'ATT', club: 'PSG Peluches', photo: 'joueurs/micka-short.webp', look: 'souris à short rouge' },
    // Olympique Ours
    { name: 'Barnabé Grizzli', number: 1, position: 'GB', club: 'Olympique Ours', photo: 'joueurs/barnabe-grizzli.webp', look: 'gros ours brun' },
    { name: 'Marcel Caramiel', number: 9, position: 'ATT', club: 'Olympique Ours', photo: 'joueurs/marcel-caramiel.webp', look: 'ours caramel tout doux' },
    { name: 'Gaspard Frisottis', number: 10, position: 'ATT', club: 'Olympique Ours', photo: 'joueurs/gaspard-frisottis.webp', look: 'ours brun frisé' },
    { name: 'Gaétan Grison', number: 11, position: 'ATT', club: 'Olympique Ours', photo: 'joueurs/gaetan-grison.webp', look: 'gros ours gris tout doux' },
    // AS Carrotes
    { name: 'Anselme Museau', number: 1, position: 'GB', club: 'AS Carrotes', photo: 'joueurs/anselme-museau.webp', look: 'âne gris à nez rouge' },
    { name: 'Bibi Bourriquet', number: 9, position: 'ATT', club: 'AS Carrotes', photo: 'joueurs/bibi-bourriquet.webp', look: 'petit âne gris aux grandes oreilles' },
    { name: 'Paulo Laine', number: 10, position: 'ATT', club: 'AS Carrotes', photo: 'joueurs/paulo-laine.webp', look: 'agneau crème aux oreilles roses' },
    { name: 'Milo Grandes-Oreilles', number: 11, position: 'ATT', club: 'AS Carrotes', photo: 'joueurs/milo-grandes-oreilles.webp', look: 'petit extraterrestre vert aux grandes oreilles' },
    // AS Saint-Ettours
    { name: 'Zébulon Zorg', number: 1, position: 'GB', club: 'AS Saint-Ettours', photo: 'joueurs/zebulon-zorg.webp', look: 'alien vert à trois yeux' },
    { name: 'Célestin Vichy', number: 9, position: 'ATT', club: 'AS Saint-Ettours', photo: 'joueurs/celestin-vichy.webp', look: 'ours à chemise vichy verte' },
    { name: 'Anatole Vichy', number: 10, position: 'ATT', club: 'AS Saint-Ettours', photo: 'joueurs/anatole-vichy.webp', look: 'ours à chemise vichy verte' },
    { name: 'Norbert Sieste', number: 11, position: 'ATT', club: 'AS Saint-Ettours', photo: 'joueurs/norbert-sieste.webp', look: 'ours crème allongé à plat ventre' },
    // Patapouf FC
    { name: 'Hippolyte Sacoche', number: 1, position: 'GB', club: 'Patapouf FC', photo: 'joueurs/hippolyte-sacoche.webp', look: 'gros hippopotame à sacoche marron' },
    { name: 'Roméo Trompe', number: 9, position: 'ATT', club: 'Patapouf FC', photo: 'joueurs/romeo-trompe.webp', look: 'éléphant bleu à oreilles vertes' },
    { name: 'Pablo Porc', number: 10, position: 'ATT', club: 'Patapouf FC', photo: 'joueurs/pablo-porc.webp', look: 'cochon rose' },
    { name: 'Davy Flipper', number: 11, position: 'ATT', club: 'Patapouf FC', photo: 'joueurs/davy-flipper.webp', look: 'dauphin gris' },
    // Tours FC
    { name: 'Blaise Blaireau', number: 1, position: 'GB', club: 'Tours FC', photo: 'joueurs/blaise-blaireau.webp', look: 'blaireau noir et blanc' },
    { name: 'Rex Croquette', number: 9, position: 'ATT', club: 'Tours FC', photo: 'joueurs/rex-croquette.webp', look: 'chien noir et beige' },
    { name: 'Séraphin Lavande', number: 10, position: 'ATT', club: 'Tours FC', photo: 'joueurs/seraphin-lavande.webp', look: 'ours bleu lavande' },
    { name: 'Basile Écharpe', number: 11, position: 'ATT', club: 'Tours FC', photo: 'joueurs/basile-echarpe.webp', look: 'ours gris à écharpe' },
    // USL Abeille
    { name: 'Pipo Pyjama', number: 1, position: 'GB', club: 'USL Abeille', photo: 'joueurs/pipo-pyjama.webp', look: 'ours en pyjama jaune' },
    { name: 'Grégoire Pomme', number: 9, position: 'ATT', club: 'USL Abeille', photo: 'joueurs/gregoire-pomme.webp', look: 'ours à manches rayées et pomme rose' },
    { name: 'Sacha Rayures', number: 10, position: 'ATT', club: 'USL Abeille', photo: 'joueurs/sacha-rayures.webp', look: 'chien blanc à oreilles noires et chemise rayée' },
    { name: 'Renaud Roux', number: 11, position: 'ATT', club: 'USL Abeille', photo: 'joueurs/renaud-roux.webp', look: 'renard roux et blanc' },
    // Clermandala 63
    { name: 'Câline Girafon', number: 1, position: 'GB', club: 'Clermandala 63', photo: 'joueurs/caline-girafon.webp', look: 'doudou girafon tout blanc' },
    { name: 'Nino Braise', number: 9, position: 'ATT', club: 'Clermandala 63', photo: 'joueurs/nino-braise.webp', look: 'petit dragon orange à pointes roses' },
    { name: 'Clint Ouest', number: 10, position: 'ATT', club: 'Clermandala 63', photo: 'joueurs/clint-ouest.webp', look: 'cowboy à chemise à carreaux' },
    { name: 'Félix Renardeau', number: 11, position: 'ATT', club: 'Clermandala 63', photo: 'joueurs/felix-renardeau.webp', look: 'renard orange et crème' },
    // FC Poussins
    { name: 'Théo Tortue', number: 1, position: 'GB', club: 'FC Poussins', photo: 'joueurs/theo-tortue.webp', look: 'tortue verte à casquette rouge' },
    { name: 'Titi Canari', number: 9, position: 'ATT', club: 'FC Poussins', photo: 'joueurs/titi-canari.webp', look: 'poussin tout jaune' },
    { name: 'Dédé Longcou', number: 10, position: 'ATT', club: 'FC Poussins', photo: 'joueurs/dede-longcou.webp', look: 'dinosaure vert au long cou' },
    { name: 'Viktor Volt', number: 11, position: 'ATT', club: 'FC Poussins', photo: 'joueurs/viktor-volt.webp', look: 'souris jaune électrique' }
];
const PLAYER_PHOTO_LOOKS = Object.fromEntries(DEFAULT_PLAYERS.map(player => [player.photo, player.look]));

const PLAYER_PHOTOS = [
    { file: 'rabbit-goalkeeper.webp', name: 'Lapin gardien' },
    { file: 'teddy-shooting.png', name: 'Tir de l’ours' },
    { file: 'peluches-celebration.webp', name: 'Célébration' },
    { file: 'peluches-bras-dessus-bras-dessous.webp', name: 'Bras dessus, bras dessous' },
    { file: 'teddy-crowd.webp', name: 'Public de peluches' },
    { file: 'embleme-peluche.svg', name: 'Emblème Peluche Élite' },
    ...DEFAULT_PLAYERS.map(player => ({ file: player.photo, name: `${player.name} — ${player.look}` }))
];

let playersData = buildDefaultPlayersData();
let playerStatsVersion = 0;
let playerStatsCache = { key: '', stats: null };
let playersUIState = { comp: 'all', season: 'all', club: 'all', position: 'all', search: '', sortKey: 'goals', sortDir: 'desc', matchesSeason: 'auto', showUnscored: false };
let playerModalId = null;
let scorerMatchKey = null;
let playerMatchRefs = {};

function playerHashSeed(value) {
    const text = String(value || '');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function playerSeededRandom(seed) {
    let state = seed >>> 0;
    return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function playerSlug(value) {
    const base = String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return base || 'joueur';
}

// Construit l'effectif de base (mêmes ids que createPlayerRecord : p_<nom>_<club>).
function buildDefaultPlayersData() {
    const data = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
    DEFAULT_PLAYERS.forEach(entry => {
        const club = resolveCurrentClubName(entry.club);
        const clubId = resolvePlayerClubId(club);
        const id = `p_${playerSlug(entry.name)}_${playerSlug(clubId)}`;
        const player = {
            id,
            name: entry.name,
            number: entry.number,
            position: entry.position === 'GB' ? 'GB' : 'ATT',
            clubId,
            photo: entry.photo,
            active: true,
            createdAt: DEFAULT_PLAYER_CREATED_AT
        };
        data.players.push(player);
        if (!data.clubs[clubId]) data.clubs[clubId] = { goalkeeperId: null, order: [] };
        data.clubs[clubId].order.push(player.id);
        if (player.position === 'GB' && !data.clubs[clubId].goalkeeperId) data.clubs[clubId].goalkeeperId = player.id;
    });
    return data;
}

// Fusion douce de l'effectif de base avec les joueurs du Drive : un joueur déjà
// enregistré (même id) garde la priorité, y compris s'il a été archivé.
function mergeDefaultPlayers() {
    const defaults = buildDefaultPlayersData();
    const known = new Set(playersData.players.map(player => player.id));
    defaults.players.forEach(player => {
        if (known.has(player.id)) return;
        playersData.players.push(player);
        known.add(player.id);
    });
    Object.entries(defaults.clubs).forEach(([clubId, club]) => {
        if (!playersData.clubs[clubId]) {
            playersData.clubs[clubId] = club;
            return;
        }
        const saved = playersData.clubs[clubId];
        saved.order = Array.isArray(saved.order) ? saved.order : [];
        club.order.forEach(id => { if (!saved.order.includes(id)) saved.order.push(id); });
        if (!saved.goalkeeperId) saved.goalkeeperId = club.goalkeeperId || null;
    });
    playerStatsVersion++;
    playerStatsCache = { key: '', stats: null };
    return defaults.players.length;
}

// Champs de statistiques qu'une peluche peut forcer à la main (sinon calcul depuis les matchs).
const PLAYER_MANUAL_STAT_FIELDS = ['matches', 'goals', 'assists', 'saves', 'conceded', 'cleanSheets'];

function sanitisePlayerStatsOverride(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    PLAYER_MANUAL_STAT_FIELDS.forEach(field => {
        const value = raw[field];
        if (value === undefined || value === null || value === '') return;
        const number = Number(value);
        if (Number.isFinite(number) && number >= 0) out[field] = Math.round(number);
    });
    return Object.keys(out).length ? out : null;
}

// Overrides par saison : { "8": { goals: 10, assists: 4 }, ... } (memes champs que le total).
function sanitisePlayerSeasonOverrides(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    Object.keys(raw).forEach(seasonId => {
        const numericId = Number(seasonId);
        if (!Number.isFinite(numericId) || numericId <= 0) return;
        const override = sanitisePlayerStatsOverride(raw[seasonId]);
        if (override) out[String(Math.round(numericId))] = override;
    });
    return Object.keys(out).length ? out : null;
}

// Texte alternatif d'une photo de joueur : le nom du joueur et l'allure de son doudou.
function playerPhotoAlt(player) {
    const name = (player && player.name) ? String(player.name) : 'Joueur';
    const customLook = player && typeof player.look === 'string' ? player.look.trim() : '';
    const look = customLook || (player && player.photo ? PLAYER_PHOTO_LOOKS[player.photo] : '');
    return look ? `${name}, ${look}` : name;
}

function playerPhotoUrl(player) {
    return resolveLogoUrl((player && player.photo) || 'embleme-peluche.svg');
}

function normalisePlayersData(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    playersData.players = (Array.isArray(source.players) ? source.players : []).filter(player => player && player.id && player.name).map(player => {
        const record = {
            id: String(player.id),
            name: String(player.name),
            number: Number.isFinite(Number(player.number)) && player.number !== '' && player.number !== null ? Number(player.number) : null,
            position: player.position === 'GB' ? 'GB' : 'ATT',
            clubId: String(player.clubId || ''),
            photo: player.photo ? String(player.photo) : '',
            active: player.active !== false,
            createdAt: Number(player.createdAt) || Date.now()
        };
        const look = typeof player.look === 'string' ? player.look.trim() : '';
        if (look) record.look = look;
        const override = sanitisePlayerStatsOverride(player.statsOverride);
        if (override) record.statsOverride = override;
        const seasonOverrides = sanitisePlayerSeasonOverrides(player.seasonOverrides);
        if (seasonOverrides) record.seasonOverrides = seasonOverrides;
        return record;
    }).filter(player => player.clubId);
    playersData.clubs = source.clubs && typeof source.clubs === 'object' ? source.clubs : {};
    playersData.fileId = source.fileId || playersData.fileId || null;
    playersData.filename = source.filename || 'peluches_joueurs.json';
    playerStatsVersion++;
    playerStatsCache = { key: '', stats: null };
}

function playersClubName(clubId) {
    const registry = window.clubRegistry && window.clubRegistry[clubId];
    if (registry && registry.name) return registry.name;
    if (typeof getAllRosterDicts === 'function') {
        for (const entry of getAllRosterDicts()) {
            const dict = entry[1] || {};
            for (const name of Object.keys(dict)) {
                const club = dict[name];
                const id = String((club && club.id) || (typeof slugifyClubName === 'function' ? slugifyClubName(name) : ''));
                if (id === clubId) return name;
            }
        }
    }
    return clubId || 'Club inconnu';
}

function playersClubLogo(clubId) {
    try { return getClubLogo(playersClubName(clubId)); } catch (error) { return `${BASE_URL}${FALLBACK_LOGO}`; }
}

function resolvePlayerClubId(name) {
    if (!name) return '';
    const current = typeof resolveCurrentClubName === 'function' ? resolveCurrentClubName(name) : name;
    const id = typeof getClubId === 'function' ? getClubId(current) : null;
    return String(id || (typeof slugifyClubName === 'function' ? slugifyClubName(current) : playerSlug(current)));
}

function playersActiveClubs() {
    const out = [];
    const seen = new Set();
    const push = (name, club) => {
        if (!name || (typeof isByeTeam === 'function' && isByeTeam(name))) return;
        const current = typeof resolveCurrentClubName === 'function' ? resolveCurrentClubName(name) : name;
        const id = String((club && club.id) || resolvePlayerClubId(current));
        if (!id || seen.has(id)) return;
        seen.add(id);
        out.push({ id, name: current, logo: (club && club.logo) || FALLBACK_LOGO });
    };
    Object.entries((leagueDataStore.l1 && leagueDataStore.l1.teams) || {}).forEach(([name, club]) => push(name, club));
    Object.entries((leagueDataStore.l2 && leagueDataStore.l2.teams) || {}).forEach(([name, club]) => push(name, club));
    Object.entries((leagueDataStore.l3 && leagueDataStore.l3.clubs) || {}).forEach(([name, club]) => push(name, club));
    Object.entries((typeof ldcClubsData !== 'undefined' && ldcClubsData.clubs) || {}).forEach(([name, club]) => push(name, club));
    return out.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

function playersOfClub(clubId, position) {
    return playersData.players
        .filter(player => player && player.active !== false && player.clubId === clubId && (!position || player.position === position))
        .sort((a, b) => (Number(a.number) || 99) - (Number(b.number) || 99) || String(a.name).localeCompare(String(b.name), 'fr'));
}

function findPlayerById(id) {
    return playersData.players.find(player => player.id === id) || null;
}

function playersNumberIsTaken(clubId, number, exceptId) {
    if (number === null || number === undefined || number === '') return false;
    return playersData.players.some(player => player.clubId === clubId && player.id !== exceptId && player.active !== false && Number(player.number) === Number(number));
}

function createPlayerRecord(input) {
    const clubId = String((input && input.clubId) || '');
    const name = String((input && input.name) || '').trim();
    if (!clubId || !name) return null;
    let base = `p_${playerSlug(name)}_${playerSlug(clubId)}`;
    let id = base;
    let index = 2;
    while (playersData.players.some(player => player.id === id)) id = `${base}_${index++}`;
    const player = {
        id,
        name,
        number: Number.isFinite(Number(input.number)) && input.number !== '' && input.number !== null ? Number(input.number) : null,
        position: input.position === 'GB' ? 'GB' : 'ATT',
        clubId,
        photo: input.photo ? String(input.photo) : '',
        active: true,
        createdAt: Date.now()
    };
    const look = typeof input.look === 'string' ? input.look.trim() : '';
    if (look) player.look = look;
    const override = sanitisePlayerStatsOverride(input.statsOverride);
    if (override) player.statsOverride = override;
    const seasonOverrides = sanitisePlayerSeasonOverrides(input.seasonOverrides);
    if (seasonOverrides) player.seasonOverrides = seasonOverrides;
    playersData.players.push(player);
    if (!playersData.clubs[clubId]) playersData.clubs[clubId] = { goalkeeperId: null, order: [] };
    const club = playersData.clubs[clubId];
    club.order = Array.isArray(club.order) ? club.order : [];
    club.order.push(player.id);
    if (player.position === 'GB' && !club.goalkeeperId) club.goalkeeperId = player.id;
    playerStatsVersion++;
    return player;
}

function archivePlayerRecord(playerId) {
    const player = findPlayerById(playerId);
    if (!player) return false;
    player.active = false;
    const club = playersData.clubs[player.clubId];
    if (club && Array.isArray(club.order)) club.order = club.order.filter(id => id !== playerId);
    if (club && club.goalkeeperId === playerId) {
        const nextKeeper = playersOfClub(player.clubId, 'GB').find(other => other.id !== playerId);
        club.goalkeeperId = nextKeeper ? nextKeeper.id : null;
    }
    playerStatsVersion++;
    return true;
}

// Repartition de secours, uniquement quand aucun buteur n a ete saisi pour un match.
function distributeClubGoals(clubId, goals, matchKey) {
    const attackers = playersOfClub(clubId, 'ATT');
    const scorers = {};
    if (!attackers.length || !goals) return { scorers };
    const random = playerSeededRandom(playerHashSeed(`${matchKey}|${clubId}`));
    for (let goal = 0; goal < goals; goal++) {
        const scorer = attackers[Math.floor(random() * attackers.length)];
        scorers[scorer.id] = (scorers[scorer.id] || 0) + 1;
    }
    return { scorers };
}

function freezeMatchScorers(comp, match, seasonId, round, matchIndex) {
    if (!match || match.scorers) return;
    const sides = (comp === 'l1' || comp === 'l2')
        ? [{ name: match.home, goals: match.scoreHome }, { name: match.away, goals: match.scoreAway }]
        : [{ name: match.team1, goals: match.score1 }, { name: match.team2, goals: match.score2 }, { name: match.team3, goals: match.score3 }];
    const key = `${comp}|${seasonId}|${round}|${matchIndex}`;
    const scorers = {};
    let hasScorer = false;
    sides.forEach(side => {
        if (!side.name || !Number.isFinite(side.goals) || side.goals <= 0) return;
        const distribution = distributeClubGoals(resolvePlayerClubId(side.name), side.goals, key);
        Object.keys(distribution.scorers).forEach(id => {
            scorers[id] = (scorers[id] || 0) + distribution.scorers[id];
            hasScorer = true;
        });
    });
    if (hasScorer) match.scorers = scorers;
}

function collectPlayerMatchSheets() {
    const sheets = [];
    const isNumber = value => typeof value === 'number' && Number.isFinite(value);
    const roundsArray = rounds => {
        if (!rounds) return [];
        if (Array.isArray(rounds)) return rounds;
        return Object.keys(rounds).sort((a, b) => Number(a) - Number(b)).map(key => rounds[key]);
    };
    const addSheet = (comp, seasonId, round, matchIndex, clubName, opponentName, goalsFor, goalsAgainst, key, match) => {
        if (!clubName || (typeof isByeTeam === 'function' && isByeTeam(clubName))) return;
        if (!opponentName || (typeof isByeTeam === 'function' && isByeTeam(opponentName))) return;
        sheets.push({
            comp, seasonId, round, matchIndex,
            clubId: resolvePlayerClubId(clubName),
            opponentName,
            goalsFor, goalsAgainst, matchKey: key, match
        });
    };
    ['l1', 'l2'].forEach(comp => {
        const league = leagueDataStore[comp];
        ((league && league.seasons) || []).forEach(season => {
            (season.fixtures || []).forEach((round, roundIndex) => {
                (round || []).forEach((match, matchIndex) => {
                    if (!match || !isNumber(match.scoreHome) || !isNumber(match.scoreAway)) return;
                    const key = `${comp}|${season.season_id}|${roundIndex}|${matchIndex}`;
                    addSheet(comp, season.season_id, roundIndex, matchIndex, match.home, match.away, match.scoreHome, match.scoreAway, key, match);
                    addSheet(comp, season.season_id, roundIndex, matchIndex, match.away, match.home, match.scoreAway, match.scoreHome, key, match);
                });
            });
        });
    });
    [['cdf', typeof cdfData !== 'undefined' ? cdfData : null], ['ldc', typeof ldcData !== 'undefined' ? ldcData : null]].forEach(entry => {
        const comp = entry[0];
        const data = entry[1];
        if (!data) return;
        const sources = (data.seasons || []).map(season => ({ seasonId: season.season_id, rounds: season.rounds || {} }));
        const hasActiveSeason = sources.some(source => Number(source.seasonId) === Number(data.active_season_id));
        if (!hasActiveSeason && data.rounds && Object.keys(data.rounds).length) {
            sources.push({ seasonId: data.active_season_id != null ? data.active_season_id : 1, rounds: data.rounds });
        }
        sources.forEach(source => {
            roundsArray(source.rounds).forEach((round, roundIndex) => {
                (round || []).forEach((match, matchIndex) => {
                    if (!match) return;
                    const key = `${comp}|${source.seasonId}|${roundIndex}|${matchIndex}`;
                    const entries = [
                        { team: match.team1, score: match.score1 },
                        { team: match.team2, score: match.score2 },
                        { team: match.team3, score: match.score3 }
                    ].filter(entryItem => entryItem.team && isNumber(entryItem.score) && !(typeof isByeTeam === 'function' && isByeTeam(entryItem.team)));
                    if (entries.length < 2) return;
                    entries.forEach(entryItem => {
                        const others = entries.filter(other => other !== entryItem);
                        const conceded = Math.round(others.reduce((sum, other) => sum + other.score, 0) / others.length);
                        addSheet(comp, source.seasonId, roundIndex, matchIndex, entryItem.team, others[0].team, entryItem.score, conceded, key, match);
                    });
                });
            });
        });
    });
    return sheets;
}

// Gardien qui joue pour un club sur un match : celui enregistre dans la feuille (keeperIds puis
// keeperSaves), sinon rotation (journee + index du match) % nombre de gardiens.
function designatedKeeper(clubId, round, matchIndex, match) {
    const keepers = playersOfClub(clubId, 'GB');
    if (!keepers.length) return { keepers, keeper: null, index: -1 };
    const data = match || {};
    let index = -1;
    const storedId = data.keeperIds && data.keeperIds[clubId] ? String(data.keeperIds[clubId]) : '';
    if (storedId) index = keepers.findIndex(player => player.id === storedId);
    if (index < 0 && data.keeperSaves && typeof data.keeperSaves === 'object') {
        index = keepers.findIndex(player => {
            const raw = data.keeperSaves[player.id];
            return raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw));
        });
    }
    if (index < 0) index = (Number(round) + Number(matchIndex)) % keepers.length;
    return { keepers, keeper: keepers[index], index };
}

function newPlayerRecord(player) {
    return {
        id: player.id, name: player.name, number: player.number,
        position: player.position, clubId: player.clubId, photo: player.photo, look: player.look || '',
        photoUrl: playerPhotoUrl(player),
        clubName: playersClubName(player.clubId), clubLogo: playersClubLogo(player.clubId),
        matches: 0, goals: 0, assists: 0, conceded: 0, saves: 0, saveRate: 0, cleanSheets: 0,
        manualSaves: 0, manualSavesMatches: 0, manualSavesConceded: 0
    };
}

// Compteurs bruts d'une liste de feuilles de match (avant calcul des arrets et overrides).
function accumulatePlayerSheets(sheets) {
    const records = new Map();
    const ensure = player => {
        if (!records.has(player.id)) records.set(player.id, newPlayerRecord(player));
        return records.get(player.id);
    };
    sheets.forEach(sheet => {
        playersOfClub(sheet.clubId, 'ATT').forEach(player => { ensure(player).matches++; });
        const keeper = designatedKeeper(sheet.clubId, sheet.round, sheet.matchIndex, sheet.match).keeper;
        if (keeper) {
            const keeperRecord = ensure(keeper);
            keeperRecord.matches++;
            keeperRecord.conceded += sheet.goalsAgainst;
            if (sheet.goalsAgainst === 0) keeperRecord.cleanSheets++;
            const storedSaves = sheet.match && sheet.match.keeperSaves ? sheet.match.keeperSaves[keeper.id] : undefined;
            if (storedSaves !== undefined && storedSaves !== null && storedSaves !== '' && Number.isFinite(Number(storedSaves))) {
                keeperRecord.manualSaves += Math.max(0, Math.round(Number(storedSaves)));
                keeperRecord.manualSavesMatches++;
                keeperRecord.manualSavesConceded += sheet.goalsAgainst;
            }
        }
        const stored = sheet.match && sheet.match.scorers;
        if (stored && typeof stored === 'object' && Object.keys(stored).length) {
            Object.keys(stored).forEach(id => {
                const record = records.get(id);
                if (record && record.clubId === sheet.clubId) record.goals += Number(stored[id]) || 0;
            });
            const storedAssists = sheet.match.assists && typeof sheet.match.assists === 'object' ? sheet.match.assists : {};
            Object.keys(storedAssists).forEach(id => {
                const record = records.get(id);
                if (record && record.clubId === sheet.clubId) record.assists += Number(storedAssists[id]) || 0;
            });
        } else {
            const distribution = distributeClubGoals(sheet.clubId, sheet.goalsFor, sheet.matchKey);
            Object.keys(distribution.scorers).forEach(id => {
                const record = records.get(id);
                if (record) record.goals += distribution.scorers[id];
            });
        }
    });
    return records;
}

// Calcule les stats auto d'un gardien puis applique les overrides champ par champ.
function finalisePlayerRecord(record, override) {
    const data = Object.assign({}, record);
    const applied = override || {};
    if (data.position === 'GB') {
        const autoMatches = Math.max(0, data.matches - data.manualSavesMatches);
        const autoConceded = Math.max(0, data.conceded - data.manualSavesConceded);
        data.saves = data.manualSaves + Math.max(0, Math.round(GOALKEEPER_SHOTS_FACED_PER_MATCH * autoMatches) - autoConceded);
    }
    PLAYER_MANUAL_STAT_FIELDS.forEach(field => {
        if (applied[field] !== undefined) data[field] = applied[field];
    });
    if (data.position === 'GB') {
        const faced = data.saves + data.conceded;
        data.saveRate = faced > 0 ? Math.round((data.saves / faced) * 100) : 0;
    }
    delete data.manualSaves;
    delete data.manualSavesMatches;
    delete data.manualSavesConceded;
    return data;
}

function computePlayerStats(options) {
    const state = Object.assign({}, playersUIState, options || {});
    const cacheKey = JSON.stringify({ version: playerStatsVersion, comp: state.comp, season: state.season, club: state.club, auto: !!state.ignoreOverrides });
    if (playerStatsCache.key === cacheKey && playerStatsCache.stats) return playerStatsCache.stats;
    const filterSheet = sheet => {
        if (state.comp !== 'all' && sheet.comp !== state.comp) return false;
        if (state.season !== 'all' && Number(state.season) !== Number(sheet.seasonId)) return false;
        if (state.club !== 'all' && sheet.clubId !== state.club) return false;
        return true;
    };
    const allSheets = collectPlayerMatchSheets();
    const rawRecords = accumulatePlayerSheets(allSheets.filter(filterSheet));
    playersData.players.filter(player => player.active !== false).forEach(player => {
        if (state.club !== 'all' && player.clubId !== state.club) return;
        if (!rawRecords.has(player.id)) rawRecords.set(player.id, newPlayerRecord(player));
    });
    const allowOverrides = !state.ignoreOverrides;
    const seasonFilter = state.season !== 'all' ? String(Math.round(Number(state.season))) : null;
    // Ventilation auto par saison : le total additionne les ecarts des overrides de saison.
    let perSeasonAuto = null;
    const needsSeasonBreakdown = allowOverrides && !seasonFilter && playersData.players.some(player =>
        player.seasonOverrides && Object.keys(player.seasonOverrides).length && (state.club === 'all' || player.clubId === state.club));
    if (needsSeasonBreakdown) {
        perSeasonAuto = new Map();
        const bySeason = new Map();
        allSheets.forEach(sheet => {
            if (state.comp !== 'all' && sheet.comp !== state.comp) return;
            if (state.club !== 'all' && sheet.clubId !== state.club) return;
            const key = String(Number(sheet.seasonId));
            if (!bySeason.has(key)) bySeason.set(key, []);
            bySeason.get(key).push(sheet);
        });
        bySeason.forEach((seasonSheets, key) => {
            accumulatePlayerSheets(seasonSheets).forEach((raw, id) => {
                if (!perSeasonAuto.has(id)) perSeasonAuto.set(id, new Map());
                perSeasonAuto.get(id).set(key, finalisePlayerRecord(raw, {}));
            });
        });
    }
    const stats = [...rawRecords.values()].map(record => {
        const player = playersData.players.find(entry => entry.id === record.id) || null;
        let override = {};
        if (allowOverrides && player) {
            override = Object.assign({}, sanitisePlayerStatsOverride(player.statsOverride) || {});
            if (seasonFilter) {
                override = Object.assign(override, sanitisePlayerStatsOverride(player.seasonOverrides ? player.seasonOverrides[seasonFilter] : null) || {});
            }
        }
        const finalRecord = finalisePlayerRecord(record, override);
        if (perSeasonAuto && player && player.seasonOverrides) {
            const seasonMap = perSeasonAuto.get(player.id) || new Map();
            let keeperChanged = false;
            PLAYER_MANUAL_STAT_FIELDS.forEach(field => {
                if (override[field] !== undefined) return;
                let delta = 0;
                Object.keys(player.seasonOverrides).forEach(key => {
                    const seasonOverride = sanitisePlayerStatsOverride(player.seasonOverrides[key]);
                    if (!seasonOverride || seasonOverride[field] === undefined) return;
                    const auto = seasonMap.get(String(Math.round(Number(key))));
                    const autoValue = auto ? Number(auto[field]) || 0 : 0;
                    delta += seasonOverride[field] - autoValue;
                });
                if (delta !== 0) {
                    finalRecord[field] = Math.max(0, Math.round((Number(finalRecord[field]) || 0) + delta));
                    if (finalRecord.position === 'GB' && (field === 'saves' || field === 'conceded')) keeperChanged = true;
                }
            });
            if (finalRecord.position === 'GB' && keeperChanged) {
                const faced = finalRecord.saves + finalRecord.conceded;
                finalRecord.saveRate = faced > 0 ? Math.round((finalRecord.saves / faced) * 100) : 0;
            }
        }
        return finalRecord;
    });
    playerStatsCache = { key: cacheKey, stats };
    return stats;
}

function playerSeasonOptions(comp) {
    const ids = new Set();
    const add = seasons => (seasons || []).forEach(season => { if (season && season.season_id != null) ids.add(Number(season.season_id)); });
    if (comp === 'all' || comp === 'l1') add(leagueDataStore.l1 && leagueDataStore.l1.seasons);
    if (comp === 'all' || comp === 'l2') add(leagueDataStore.l2 && leagueDataStore.l2.seasons);
    if (comp === 'all' || comp === 'cdf') add(typeof cdfData !== 'undefined' ? cdfData.seasons : []);
    if (comp === 'all' || comp === 'ldc') add(typeof ldcData !== 'undefined' ? ldcData.seasons : []);
    return [...ids].sort((a, b) => b - a);
}

function filteredPlayerStats() {
    const search = playersUIState.search.trim().toLowerCase();
    let list = computePlayerStats();
    if (playersUIState.position !== 'all') list = list.filter(player => player.position === playersUIState.position);
    if (playersUIState.club !== 'all') list = list.filter(player => player.clubId === playersUIState.club);
    if (search) list = list.filter(player => player.name.toLowerCase().includes(search) || player.clubName.toLowerCase().includes(search));
    return list;
}

function sortPlayerStats(list) {
    const key = playersUIState.sortKey;
    const direction = playersUIState.sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
        let left = a[key];
        let right = b[key];
        if (key === 'name' || key === 'club' || key === 'position') {
            left = key === 'club' ? a.clubName : key === 'position' ? PLAYER_POSITION_LABELS[a.position] : a.name;
            right = key === 'club' ? b.clubName : key === 'position' ? PLAYER_POSITION_LABELS[b.position] : b.name;
            return String(left).localeCompare(String(right), 'fr') * direction;
        }
        left = Number(left) || 0;
        right = Number(right) || 0;
        if (left !== right) return (left - right) * direction;
        return a.name.localeCompare(b.name, 'fr');
    });
}

function renderPlayersFilters() {
    const compSelect = document.getElementById('joueurs-comp-select');
    const seasonSelect = document.getElementById('joueurs-season-select');
    const clubSelect = document.getElementById('joueurs-club-select');
    if (compSelect && !compSelect.dataset.filled) {
        compSelect.innerHTML = [
            ['all', 'Toutes les compétitions'], ['l1', 'Ligue 1'], ['l2', 'Ligue 2'], ['ldc', 'Ligue des Champions'], ['cdf', 'Coupe de France']
        ].map(option => `<option value="${option[0]}">${option[1]}</option>`).join('');
        compSelect.dataset.filled = '1';
    }
    if (compSelect) compSelect.value = playersUIState.comp;
    if (seasonSelect) {
        const seasons = playerSeasonOptions(playersUIState.comp);
        if (playersUIState.season !== 'all' && !seasons.includes(Number(playersUIState.season))) playersUIState.season = 'all';
        seasonSelect.innerHTML = `<option value="all">Toutes les saisons</option>` + seasons.map(id => `<option value="${id}">Saison ${id}</option>`).join('');
        seasonSelect.value = playersUIState.season;
    }
    if (clubSelect) {
        const clubs = playersActiveClubs();
        const withPlayers = new Set(playersData.players.filter(player => player.active !== false).map(player => player.clubId));
        const options = [`<option value="all">Tous les clubs</option>`].concat(clubs.map(club => `<option value="${club.id}">${club.name}${withPlayers.has(club.id) ? '' : ' · sans joueur'}</option>`));
        clubSelect.innerHTML = options.join('');
        if (playersUIState.club !== 'all' && !clubs.some(club => club.id === playersUIState.club)) playersUIState.club = 'all';
        clubSelect.value = playersUIState.club;
    }
    document.querySelectorAll('.joueurs-chip').forEach(chip => {
        const active = chip.dataset.position === playersUIState.position;
        chip.classList.toggle('is-active', active);
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const searchInput = document.getElementById('joueurs-search-input');
    if (searchInput && searchInput.value !== playersUIState.search) searchInput.value = playersUIState.search;
}

function playerStatCell(player, key) {
    if (key === 'saves' || key === 'conceded' || key === 'saveRate' || key === 'cleanSheets') {
        return player.position === 'GB' ? player[key] : '—';
    }
    if (key === 'goals' || key === 'assists') {
        return player.position === 'ATT' ? player[key] : '—';
    }
    return player[key];
}

function renderPlayersTab() {
    const container = document.getElementById('joueurs-content');
    if (!container) return;
    renderPlayersFilters();
    const all = computePlayerStats();
    const rows = sortPlayerStats(filteredPlayerStats());

    const deck = document.getElementById('joueurs-hero-deck');
    if (deck) {
        const activePlayers = playersData.players.filter(player => player.active !== false);
        const sample = activePlayers.slice(0, 5);
        deck.innerHTML = `<span class="joueurs-hero__stack">${sample.map(player => `<img src="${escapeStandingsHTML(playerPhotoUrl(player))}" alt="" loading="lazy" decoding="async">`).join('')}</span>
            <span class="joueurs-hero__count"><b>${activePlayers.length}</b> peluches<small>en lice dans le championnat</small></span>`;
    }

    const attackersRanked = all.filter(player => player.position === 'ATT' && player.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists);
    const keepersRanked = all.filter(player => player.position === 'GB' && player.matches > 0)
        .sort((a, b) => b.saves - a.saves || b.saveRate - a.saveRate);
    const leaders = new Set();
    if (attackersRanked[0]) leaders.add(attackersRanked[0].id);
    if (keepersRanked[0]) leaders.add(keepersRanked[0].id);

    const cards = document.getElementById('joueurs-cards');
    if (cards) {
        const goals = all.reduce((sum, player) => sum + player.goals, 0);
        const assists = all.reduce((sum, player) => sum + player.assists, 0);
        const saves = all.reduce((sum, player) => sum + player.saves, 0);
        cards.innerHTML = [
            ['Joueurs', all.length, 'fas fa-users', 'suivis', 'squad'],
            ['Buts', goals, 'fas fa-futbol', 'marqués', 'goals'],
            ['Passes', assists, 'fas fa-shoe-prints', 'décisives', 'assists'],
            ['Arrêts', saves, 'fas fa-hand-paper', 'réalisés', 'saves']
        ].map(card => `<div class="joueurs-card joueurs-card--${card[4]}">
                <span class="joueurs-card__icon"><i class="${card[2]}" aria-hidden="true"></i></span>
                <span class="joueurs-card__value">${card[1]}</span>
                <span class="joueurs-card__label">${card[0]} <small>${card[3]}</small></span>
                <span class="joueurs-card__watermark" aria-hidden="true">${card[0].slice(0, 1)}</span>
            </div>`).join('');
    }

    const podiums = document.getElementById('joueurs-podiums');
    if (podiums) {
        const podium = (modifier, title, subtitle, icon, list, valueOf, unit) => `
            <div class="joueurs-podium joueurs-podium--${modifier}">
                <header class="joueurs-podium__head">
                    <div class="joueurs-podium__title">
                        <span class="joueurs-podium__kicker">Trophée individuel</span>
                        <h3>${title}</h3>
                        <p>${subtitle}</p>
                    </div>
                    <span class="joueurs-podium__trophy">${icon}</span>
                </header>
                ${list.length ? `<ol class="joueurs-podium__list">${list.map((player, index) => `
                    <li class="joueurs-podium__item joueurs-podium__item--${index + 1}" data-player-id="${escapeStandingsHTML(player.id)}" tabindex="0" role="button" aria-label="Ouvrir la fiche de ${escapeStandingsHTML(player.name)}">
                        <span class="joueurs-podium__rank joueurs-podium__rank--${index + 1}">${index + 1}</span>
                        <img class="joueurs-avatar" src="${escapeStandingsHTML(player.photoUrl)}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}" loading="lazy" decoding="async">
                        <span class="joueurs-podium__name">${escapeStandingsHTML(player.name)}<small>${escapeStandingsHTML(player.clubName)} · N° ${player.number != null ? player.number : '—'}</small></span>
                        <span class="joueurs-podium__value">${valueOf(player)}<small>${valueOf(player) === 1 ? (unit === 'buts' ? 'but' : 'arrêt') : unit}</small></span>
                    </li>`).join('')}</ol>` : '<p class="joueurs-empty">Aucune statistique pour le moment.</p>'}
            </div>`;
        podiums.innerHTML = podium('boot', 'Soulier d’Or', 'Meilleurs buteurs', TROPHY_BOOT_SVG, attackersRanked.slice(0, 3), player => player.goals, 'buts')
            + podium('glove', 'Gant d’Or', 'Meilleurs gardiens', TROPHY_GLOVE_SVG, keepersRanked.slice(0, 3), player => player.saves, 'arrêts');
    }

    const body = document.getElementById('joueurs-table-body');
    if (body) {
        if (!rows.length) {
            const noPlayers = playersData.players.filter(player => player.active !== false).length === 0;
            body.innerHTML = `<tr><td colspan="10" class="joueurs-empty">${noPlayers
                ? 'Aucune peluche enregistrée. Ajoute la première avec le bouton « Ajouter une peluche ».'
                : 'Aucune peluche ne correspond à ces filtres.'}</td></tr>`;
        } else {
            body.innerHTML = rows.map(player => {
                const number = player.number != null ? player.number : '—';
                const leader = leaders.has(player.id);
                return `
                <tr data-player-id="${escapeStandingsHTML(player.id)}" tabindex="0" class="joueurs-row ${player.position === 'GB' ? 'is-keeper' : 'is-attacker'}${leader ? ' is-leader' : ''}">
                    <td><div class="joueurs-name"><span class="joueurs-avatar-ring"><img class="joueurs-avatar" src="${escapeStandingsHTML(player.photoUrl)}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}" loading="lazy" decoding="async"></span><span class="joueurs-name__text"><b>${leader ? '<i class="fas fa-crown joueurs-crown" aria-hidden="true"></i>' : ''}${escapeStandingsHTML(player.name)}</b><small><span class="joueurs-jersey">${number}</span>${PLAYER_POSITION_LABELS[player.position]}</small></span></div></td>
                    <td class="joueurs-club"><img src="${escapeStandingsHTML(player.clubLogo)}" alt="" loading="lazy" decoding="async">${escapeStandingsHTML(player.clubName)}</td>
                    <td><span class="joueurs-position joueurs-position--${player.position}">${PLAYER_POSITION_LABELS[player.position]}</span></td>
                    <td>${player.matches}</td>
                    <td>${playerStatCell(player, 'goals')}</td>
                    <td>${playerStatCell(player, 'assists')}</td>
                    <td>${playerStatCell(player, 'saves')}</td>
                    <td>${playerStatCell(player, 'conceded')}</td>
                    <td>${playerStatCell(player, 'saveRate')}${player.position === 'GB' ? '%' : ''}</td>
                    <td>${playerStatCell(player, 'cleanSheets')}</td>
                </tr>`;
            }).join('');
        }
    }
    document.querySelectorAll('.joueurs-sort').forEach(button => {
        const active = button.dataset.sort === playersUIState.sortKey;
        const th = button.closest('th');
        if (th) th.setAttribute('aria-sort', active ? (playersUIState.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
        button.classList.toggle('is-active', active);
    });
    renderPlayerMatches();
    renderPlayerFlops();
}

function collectEditableMatches(options = {}) {
    const includeUnscored = !!(options && options.includeUnscored);
    const list = [];
    const keep = (comp, seasonId, round, matchIndex, match, sides) => {
        const key = `${comp}|${seasonId}|${round}|${matchIndex}`;
        list.push({ key, comp, seasonId, round, matchIndex, match, sides });
    };
    ['l1', 'l2'].forEach(comp => {
        const league = leagueDataStore[comp];
        ((league && league.seasons) || []).forEach(season => {
            (season.fixtures || []).forEach((round, roundIndex) => {
                (round || []).forEach((match, matchIndex) => {
                    if (!match) return;
                    if ((typeof isByeTeam === 'function' && isByeTeam(match.home)) || (typeof isByeTeam === 'function' && isByeTeam(match.away))) return;
                    const hasHome = typeof match.scoreHome === 'number' && Number.isFinite(match.scoreHome);
                    const hasAway = typeof match.scoreAway === 'number' && Number.isFinite(match.scoreAway);
                    if (!includeUnscored && !(hasHome && hasAway)) return;
                    keep(comp, season.season_id, roundIndex, matchIndex, match, [
                        { name: match.home, goals: hasHome ? match.scoreHome : null },
                        { name: match.away, goals: hasAway ? match.scoreAway : null }
                    ]);
                });
            });
        });
    });
    [['cdf', typeof cdfData !== 'undefined' ? cdfData : null], ['ldc', typeof ldcData !== 'undefined' ? ldcData : null]].forEach(entry => {
        const comp = entry[0];
        const data = entry[1];
        if (!data) return;
        const sources = (data.seasons || []).map(season => ({ seasonId: season.season_id, rounds: season.rounds || {} }));
        const hasActiveSeason = sources.some(source => Number(source.seasonId) === Number(data.active_season_id));
        if (!hasActiveSeason && data.rounds && Object.keys(data.rounds).length) sources.push({ seasonId: data.active_season_id != null ? data.active_season_id : 1, rounds: data.rounds });
        sources.forEach(source => {
            const rounds = Array.isArray(source.rounds) ? source.rounds : Object.keys(source.rounds || {}).sort((a, b) => Number(a) - Number(b)).map(key => source.rounds[key]);
            rounds.forEach((round, roundIndex) => {
                (round || []).forEach((match, matchIndex) => {
                    if (!match) return;
                    const sides = [
                        { name: match.team1, goals: match.score1 },
                        { name: match.team2, goals: match.score2 },
                        { name: match.team3, goals: match.score3 }
                    ].filter(side => side.name && typeof side.goals === 'number' && !(typeof isByeTeam === 'function' && isByeTeam(side.name)));
                    if (sides.length < 2) return;
                    keep(comp, source.seasonId, roundIndex, matchIndex, match, sides);
                });
            });
        });
    });
    return list;
}

function matchScorersFilled(match) {
    // Un match 0-0 enregistre une feuille avec un objet scorers vide : c'est quand meme saisi.
    return !!(match && match.scorers && typeof match.scorers === 'object');
}

function matchSidesScored(item) {
    return !(item && item.sides && item.sides.some(side => side.goals === null || side.goals === undefined));
}

function groupMatchesBySeason(matches) {
    const groups = [];
    matches.forEach(item => {
        let group = groups.find(entry => Number(entry.seasonId) === Number(item.seasonId));
        if (!group) {
            group = { seasonId: Number(item.seasonId), matches: [], missing: 0 };
            groups.push(group);
        }
        group.matches.push(item);
        if (!matchScorersFilled(item.match) || !matchSidesScored(item)) group.missing++;
    });
    return groups.sort((a, b) => b.seasonId - a.seasonId);
}

function renderPlayerMatches() {
    const container = document.getElementById('joueurs-matches');
    if (!container) return;
    playerMatchRefs = {};
    const includeUnscored = !!playersUIState.showUnscored;
    const search = playersUIState.search.trim().toLowerCase();
    const matches = collectEditableMatches({ includeUnscored }).filter(item => {
        if (playersUIState.comp !== 'all' && item.comp !== playersUIState.comp) return false;
        if (playersUIState.season !== 'all' && Number(item.seasonId) !== Number(playersUIState.season)) return false;
        if (playersUIState.club !== 'all' && !item.sides.some(side => resolvePlayerClubId(side.name) === playersUIState.club)) return false;
        if (search && !item.sides.some(side => side.name.toLowerCase().includes(search))) return false;
        return true;
    }).sort((a, b) => b.seasonId - a.seasonId || a.round - b.round);
    const missing = matches.filter(item => !matchScorersFilled(item.match) || !matchSidesScored(item)).length;
    const counter = document.getElementById('joueurs-matches-count');
    if (counter) counter.textContent = `${matches.length} match${matches.length > 1 ? 's' : ''} · ${missing} à renseigner`;
    const groups = groupMatchesBySeason(matches);
    const chips = document.getElementById('joueurs-matches-seasons');
    const toggleChip = `<button type="button" class="joueurs-season-chip joueurs-season-chip--unscored ${includeUnscored ? 'is-active' : ''}" data-toggle-unscored aria-pressed="${includeUnscored}"><i class="fas fa-${includeUnscored ? 'eye-slash' : 'eye'}" aria-hidden="true"></i> ${includeUnscored ? 'Masquer les matchs sans score' : 'Afficher les matchs sans score'}</button>`;
    if (!groups.length) {
        if (chips) chips.innerHTML = toggleChip;
        container.innerHTML = `<p class="joueurs-empty">${includeUnscored ? 'Aucun match dans ce périmètre.' : 'Aucun match terminé dans ce périmètre.'}</p>`;
        return;
    }
    if (playersUIState.matchesSeason !== 'all' && !groups.some(group => group.seasonId === Number(playersUIState.matchesSeason))) {
        playersUIState.matchesSeason = groups[0].seasonId;
    }
    if (chips) {
        chips.innerHTML = groups.map(group => {
            const active = Number(playersUIState.matchesSeason) === group.seasonId;
            return `<button type="button" class="joueurs-season-chip ${active ? 'is-active' : ''}" data-match-season="${group.seasonId}" aria-pressed="${active}">Saison ${group.seasonId} <small>${group.matches.length}</small></button>`;
        }).join('') + `<button type="button" class="joueurs-season-chip ${playersUIState.matchesSeason === 'all' ? 'is-active' : ''}" data-match-season="all" aria-pressed="${playersUIState.matchesSeason === 'all'}">Toutes</button>` + toggleChip;
    }
    const visible = playersUIState.matchesSeason === 'all' ? groups : groups.filter(group => group.seasonId === Number(playersUIState.matchesSeason));
    container.innerHTML = visible.map(group => `
        <section class="joueurs-matches-season">
            <h4><span>Saison ${group.seasonId}</span> <small>${group.matches.length} match${group.matches.length > 1 ? 's' : ''} · ${group.missing} à renseigner</small></h4>
            <div class="joueurs-matches-grid">${group.matches.map(item => {
                playerMatchRefs[item.key] = item;
                const filled = matchScorersFilled(item.match) && matchSidesScored(item);
                const label = item.sides.map(side => side.name).join(' · ');
                const scoreLabel = item.sides.map(side => (side.goals === null || side.goals === undefined) ? '–' : side.goals).join(' – ');
                return `<div class="joueurs-match joueurs-match--${item.comp}">
                    <span class="joueurs-match__comp joueurs-match__comp--${item.comp}">${item.comp.toUpperCase()} · S${item.seasonId} · J.${item.round + 1}</span>
                    <span class="joueurs-match__teams">${label}</span>
                    <span class="joueurs-match__score">${scoreLabel}</span>
                    <span class="joueurs-match__badge ${filled ? 'is-filled' : ''}">${filled ? 'Feuille saisie' : 'À renseigner'}</span>
                    <button type="button" class="joueurs-match__btn" data-match-key="${item.key}"><i class="fas fa-pen" aria-hidden="true"></i> ${filled ? 'Modifier' : 'Saisir'}</button>
                </div>`;
            }).join('')}</div>
        </section>`).join('');
}

// Enregistre le score d'un match de championnat (L1/L2) modifie depuis la feuille de match.
function saveLeagueMatchScoreFromSheet(item, scores) {
    if (!item || (item.comp !== 'l1' && item.comp !== 'l2') || !item.match || !Array.isArray(item.sides)) return false;
    const cleanScores = item.sides.map((side, index) => Math.max(0, Math.round(Number(scores[index]) || 0)));
    let changed = false;
    item.sides.forEach((side, index) => {
        const score = cleanScores[index];
        if (side.goals === null || side.goals === undefined || Number(side.goals) !== score) changed = true;
        if (side.name === item.match.home) item.match.scoreHome = score;
        else if (side.name === item.match.away) item.match.scoreAway = score;
        side.goals = score;
    });
    if (!changed) return false;
    const league = leagueDataStore[item.comp];
    const season = league && (league.seasons || []).find(entry => Number(entry.season_id) === Number(item.seasonId));
    if (season) season.standings = calculateStandings(getSeasonTeamUniverse(season), season.fixtures);
    playerStatsVersion++;
    playerStatsCache = { key: '', stats: null };
    return true;
}

function playerHonourLabel(player) {
    if (!player) return '';
    const comp = playersUIState.comp;
    const season = playersUIState.season;
    if (comp === 'all' || season === 'all') return '';
    const leaders = computePlayerStats({ comp, season, club: 'all' })
        .filter(other => other.position === player.position && other.matches > 0)
        .sort((a, b) => player.position === 'GB' ? (b.saves - a.saves) : (b.goals - a.goals));
    if (!leaders.length || leaders[0].id !== player.id) return '';
    return player.position === 'GB' ? `Meilleur gardien · Saison ${season}` : `Meilleur buteur · Saison ${season}`;
}

function updatePlayerPhotoPreview() {
    const preview = document.getElementById('player-photo-preview');
    const select = document.getElementById('player-form-photo');
    const urlInput = document.getElementById('player-photo-url');
    if (!preview) return;
    const value = (urlInput && urlInput.value.trim()) || (select && select.value) || 'embleme-peluche.svg';
    preview.src = resolveLogoUrl(value);
}

function openPlayerModal(playerId, mode) {
    const modal = document.getElementById('player-modal');
    if (!modal) return;
    const isNew = mode === 'new';
    playerModalId = isNew ? null : playerId;
    const player = isNew ? null : findPlayerById(playerId);
    if (!isNew && !player) return;
    const title = document.getElementById('player-modal-title');
    if (title) title.textContent = isNew ? 'Nouvelle peluche' : 'Fiche de la peluche';
    const clubs = playersActiveClubs();
    const clubOptions = clubs.map(club => `<option value="${escapeStandingsHTML(club.id)}" ${player && player.clubId === club.id ? 'selected' : ''}>${escapeStandingsHTML(club.name)}</option>`).join('');
    const stats = player ? playerStatsFor(player.id) : { matches: 0, goals: 0, assists: 0, saves: 0, conceded: 0, saveRate: 0, cleanSheets: 0 };
    const auto = player ? playerAutoStats(player.id) : { matches: 0, goals: 0, assists: 0, saves: 0, conceded: 0, saveRate: 0, cleanSheets: 0 };
    const override = player && player.statsOverride ? player.statsOverride : null;
    const hasSeasonOverrides = !!(player && player.seasonOverrides && Object.keys(player.seasonOverrides).length);
    const hasManualStats = !!(override || hasSeasonOverrides);
    const look = player ? (player.look || PLAYER_PHOTO_LOOKS[player.photo] || '') : '';
    const isKeeperPlayer = player && player.position === 'GB';
    const perMatch = isKeeperPlayer
        ? (stats.matches ? (stats.saves / stats.matches).toFixed(1) : '0.0')
        : (stats.matches ? (stats.goals / stats.matches).toFixed(1) : '0.0');
    const honour = player ? playerHonourLabel(stats) : '';
    const clubLogo = player ? playersClubLogo(player.clubId) : '';
    const identityBlock = player ? `
        <div class="player-modal-hero">
            <span class="player-modal-hero__num" aria-hidden="true">${player.number != null ? player.number : '—'}</span>
            <span class="player-modal-hero__ring"><img class="player-modal-avatar" src="${escapeStandingsHTML(playerPhotoUrl(player))}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}"></span>
            <div class="player-modal-hero__id">
                <span class="player-modal-hero__kicker">${player.active === false ? 'Peluche archivée' : 'Fiche officielle · Édition 2026'}</span>
                <b>${escapeStandingsHTML(player.name)}</b>
                <small><img src="${escapeStandingsHTML(clubLogo)}" alt="" loading="lazy" decoding="async"> ${escapeStandingsHTML(playersClubName(player.clubId))} · ${PLAYER_POSITION_LABELS[player.position]}</small>
                ${honour ? `<span class="player-modal-honour"><i class="fas fa-crown" aria-hidden="true"></i> ${honour}</span>` : ''}
                ${look ? `<span class="player-modal-look">« ${escapeStandingsHTML(look)} »</span>` : ''}
            </div>
        </div>
        <div class="player-modal-stats">
            ${isKeeperPlayer ? `
                <div class="player-modal-stat"><i class="fas fa-shirt" aria-hidden="true"></i><span>${stats.matches}</span><small>Matchs</small></div>
                <div class="player-modal-stat player-modal-stat--gold"><i class="fas fa-hand-paper" aria-hidden="true"></i><span>${stats.saves}</span><small>Arrêts</small></div>
                <div class="player-modal-stat"><i class="fas fa-door-open" aria-hidden="true"></i><span>${stats.conceded}</span><small>Encaissés</small></div>
                <div class="player-modal-stat"><i class="fas fa-chart-line" aria-hidden="true"></i><span>${stats.saveRate}%</span><small>% d’arrêts</small></div>
                <div class="player-modal-stat"><i class="fas fa-lock" aria-hidden="true"></i><span>${stats.cleanSheets}</span><small>Clean sheets</small></div>`
                : `
                <div class="player-modal-stat"><i class="fas fa-shirt" aria-hidden="true"></i><span>${stats.matches}</span><small>Matchs</small></div>
                <div class="player-modal-stat player-modal-stat--gold"><i class="fas fa-futbol" aria-hidden="true"></i><span>${stats.goals}</span><small>Buts</small></div>
                <div class="player-modal-stat"><i class="fas fa-shoe-prints" aria-hidden="true"></i><span>${stats.assists}</span><small>Passes</small></div>
                <div class="player-modal-stat"><i class="fas fa-chart-line" aria-hidden="true"></i><span>${perMatch}</span><small>${isKeeperPlayer ? 'Arrêts / match' : 'Buts / match'}</small></div>`}
        </div>
        ${override ? '<p class="player-modal-manual-note"><i class="fas fa-pen" aria-hidden="true"></i> Certaines statistiques sont saisies à la main : elles remplacent le calcul par match.</p>' : ''}
        ${player.active === false ? '<p class="player-modal-archived">Peluche archivée : elle reste dans l’historique mais ne reçoit plus de statistiques.</p>' : ''}
    ` : `
        <div class="player-modal-new-note"><i class="fas fa-plus-circle" aria-hidden="true"></i> Nouvelle peluche : choisis son portrait, son nom, son club et son poste. Les statistiques et le détail par match s’ajoutent dès l’enregistrement.</div>
    `;
    const photoOptions = PLAYER_PHOTOS.map(item => `<option value="${item.file}" ${player && player.photo === item.file ? 'selected' : ''}>${item.name}</option>`).join('');
    const customPhoto = player && player.photo && !PLAYER_PHOTOS.some(item => item.file === player.photo) ? player.photo : '';
    const statFieldDefs = [
        ['matches', 'Matchs', 'fas fa-shirt'],
        ['goals', 'Buts', 'fas fa-futbol'],
        ['assists', 'Passes', 'fas fa-shoe-prints'],
        ['saves', 'Arrêts', 'fas fa-hand-paper'],
        ['conceded', 'Encaissés', 'fas fa-door-open'],
        ['cleanSheets', 'Clean sheets', 'fas fa-lock']
    ];
    const statInputs = statFieldDefs.map(field => `<label class="player-stat-field">
            <span><i class="${field[2]}" aria-hidden="true"></i> ${field[1]}</span>
            <input type="number" min="0" step="1" inputmode="numeric" id="player-stat-${field[0]}" data-stat-field="${field[0]}" data-auto="${Number(auto[field[0]]) || 0}"${playerStatFieldIsManual(player, field[0]) ? ' data-manual="1"' : ''} value="${playerStatsInputValue(player, stats, field[0])}">
        </label>`).join('');
    const seasonStats = player ? playerSeasonAutoStats(player.id) : [];
    const seasonFields = statFieldDefs.filter(field => isKeeperPlayer ? ['matches', 'saves', 'conceded', 'cleanSheets'].includes(field[0]) : ['matches', 'goals', 'assists'].includes(field[0]));
    const seasonBlock = player ? `
        <section class="player-modal-section">
            <header class="player-modal-section__head">
                <h4><i class="fas fa-calendar-days" aria-hidden="true"></i> Statistiques par saison</h4>
                <span class="player-modal-section__hint">${seasonStats.length} saison${seasonStats.length > 1 ? 's' : ''}</span>
            </header>
            <p class="player-form-hint">Modifie un chiffre pour forcer la saison. Le total plus haut s’ajuste tout seul, sauf si tu as forcé le total à la main.</p>
            ${seasonStats.length ? `<div class="player-season-list">${seasonStats.map(entry => `
                <div class="player-season-card" data-season-id="${entry.seasonId}">
                    <div class="player-season-card__head">
                        <b><i class="fas fa-calendar" aria-hidden="true"></i> Saison ${entry.seasonId}</b>
                        <button type="button" class="player-season-reset" data-reset-season="${entry.seasonId}"><i class="fas fa-rotate-left" aria-hidden="true"></i> Auto</button>
                    </div>
                    <div class="player-stats-grid player-stats-grid--season">
                        ${seasonFields.map(field => `<label class="player-stat-field player-stat-field--season">
                            <span><i class="${field[2]}" aria-hidden="true"></i> ${field[1]}</span>
                            <input type="number" min="0" step="1" inputmode="numeric" data-season-stat-field="${field[0]}" data-season-id="${entry.seasonId}" data-auto="${Number(entry.stats[field[0]]) || 0}" value="${playerSeasonStatsInputValue(player, entry.stats, field[0], entry.seasonId)}">
                        </label>`).join('')}
                    </div>
                </div>`).join('')}</div>` : '<p class="joueurs-empty">Aucune saison jouée pour le moment.</p>'}
        </section>` : '';
    const perMatchRows = player ? collectPlayerMatchBreakdown(player.id) : [];
    const breakdownBlock = player ? `
        <section class="player-modal-section">
            <header class="player-modal-section__head">
                <h4><i class="fas fa-list" aria-hidden="true"></i> Par match</h4>
                <span class="player-modal-section__hint">${perMatchRows.length} match${perMatchRows.length > 1 ? 's' : ''} joué${perMatchRows.length > 1 ? 's' : ''}</span>
            </header>
            ${perMatchRows.length ? `<div class="player-match-list">${perMatchRows.slice(0, 24).map(row => {
                const statLine = isKeeperPlayer
                    ? `Arrêts <b>${row.saves != null ? row.saves : 'auto'}</b> · ${row.conceded} encaissé${row.conceded > 1 ? 's' : ''}`
                    : `<b>${row.goals}</b> but${row.goals > 1 ? 's' : ''}${row.goalsAuto ? ' <em>auto</em>' : ''} · <b>${row.assists}</b> passe${row.assists > 1 ? 's' : ''}`;
                return `<div class="player-match-row">
                    <span class="player-match-row__meta">${row.comp.toUpperCase()} · S${row.seasonId} · J.${row.round + 1}</span>
                    <span class="player-match-row__opp">vs ${escapeStandingsHTML(row.opponentName || '—')}</span>
                    <span class="player-match-row__score">${row.goalsFor}–${row.goalsAgainst}</span>
                    <span class="player-match-row__stat">${statLine}</span>
                    <button type="button" class="player-match-row__btn" data-edit-match="${row.key}" aria-label="Modifier la feuille de match ${row.comp.toUpperCase()} saison ${row.seasonId} journée ${row.round + 1}"><i class="fas fa-pen" aria-hidden="true"></i></button>
                </div>`;
            }).join('')}</div>${perMatchRows.length > 24 ? '<p class="player-form-hint">Les 24 matchs les plus récents sont affichés. Tous restent modifiables dans « Feuilles de match ».</p>' : ''}` : '<p class="joueurs-empty">Aucun match terminé pour cette peluche.</p>'}
        </section>` : '';
    const body = document.getElementById('player-modal-body');
    if (body) {
        body.innerHTML = `${identityBlock}
            <section class="player-modal-section">
                <header class="player-modal-section__head">
                    <h4><i class="fas fa-tag" aria-hidden="true"></i> Identité de la peluche</h4>
                    <span class="player-modal-section__hint">Nom, poste, club, photo et allure</span>
                </header>
                <div class="player-form-photo">
                    <span class="player-form-photo__frame"><img id="player-photo-preview" src="${escapeStandingsHTML(player ? playerPhotoUrl(player) : resolveLogoUrl('embleme-peluche.svg'))}" alt="Aperçu de la photo de la peluche"></span>
                    <div>
                        <label class="form-label" for="player-form-photo">Photo de la peluche</label>
                        <select class="form-control" id="player-form-photo">${photoOptions}</select>
                        <input type="text" class="form-control" id="player-photo-url" placeholder="ou URL d’une image" value="${escapeStandingsHTML(customPhoto)}">
                    </div>
                </div>
                <div class="player-form-row">
                    <div><label class="form-label" for="player-form-name">Nom de la peluche *</label><input type="text" class="form-control" id="player-form-name" value="${player ? escapeStandingsHTML(player.name) : ''}" placeholder="Ex : Toudou du Duvet"></div>
                    <div><label class="form-label" for="player-form-number">Numéro</label><input type="number" min="1" max="99" class="form-control" id="player-form-number" value="${player && player.number != null ? player.number : ''}"></div>
                </div>
                <div class="player-form-row">
                    <div><label class="form-label" for="player-form-position">Poste</label><select class="form-control" id="player-form-position">
                        <option value="ATT" ${!player || player.position === 'ATT' ? 'selected' : ''}>Attaquant</option>
                        <option value="GB" ${player && player.position === 'GB' ? 'selected' : ''}>Gardien</option>
                    </select></div>
                    <div><label class="form-label" for="player-form-club">Club</label><select class="form-control" id="player-form-club">${clubOptions}</select></div>
                </div>
                <div class="player-form-row player-form-row--full">
                    <div><label class="form-label" for="player-form-look">Allure de la peluche</label><input type="text" maxlength="120" class="form-control" id="player-form-look" value="${escapeStandingsHTML(look)}" placeholder="Ex : gros ours brun à écharpe rouge"><p class="player-form-hint">Décrit la peluche dans le texte alternatif de sa photo.</p></div>
                </div>
            </section>
            <section class="player-modal-section player-modal-section--stats">
                <header class="player-modal-section__head">
                    <h4><i class="fas fa-chart-line" aria-hidden="true"></i> Statistiques · total</h4>
                    <span class="player-modal-section__hint" id="player-stats-mode">${hasManualStats ? 'Stats manuelles actives' : 'Calculées depuis les matchs'}</span>
                </header>
                <p class="player-form-hint">Modifie un chiffre pour forcer le score total (toutes saisons). Laisse-le tel quel pour garder le calcul automatique depuis les feuilles de match et les saisons.</p>
                <div class="player-stats-grid">${statInputs}</div>
                <div class="player-stats-actions">
                    <button type="button" class="player-stats-reset" id="player-stats-reset"><i class="fas fa-calculator" aria-hidden="true"></i> Revenir au calcul par match</button>
                    <span class="player-stats-auto-summary">Auto : ${auto.matches} match${auto.matches > 1 ? 's' : ''} · ${auto.goals} but${auto.goals > 1 ? 's' : ''} · ${auto.assists} passe${auto.assists > 1 ? 's' : ''} · ${auto.saves} arrêt${auto.saves > 1 ? 's' : ''} · ${auto.conceded} encaissé${auto.conceded > 1 ? 's' : ''}</span>
                </div>
            </section>
            ${seasonBlock}
            ${breakdownBlock}`;
    }
    const footer = document.getElementById('player-modal-footer');
    if (footer) {
        footer.innerHTML = `${player && player.active !== false ? '<button class="btn player-archive-btn" id="player-form-archive" type="button"><i class="fas fa-box-archive"></i> Archiver</button>' : ''}
            <button class="btn player-cancel-btn" id="player-form-cancel" type="button">Annuler</button>
            <button class="btn btn-success player-save-btn" id="player-form-save" type="button"><i class="fas fa-save"></i> Enregistrer</button>`;
    }
    modal.classList.add('active');
    const photoSelect = document.getElementById('player-form-photo');
    const photoUrl = document.getElementById('player-photo-url');
    const lookInput = document.getElementById('player-form-look');
    if (photoSelect) photoSelect.addEventListener('change', () => {
        if (photoUrl) photoUrl.value = '';
        updatePlayerPhotoPreview();
        if (lookInput && PLAYER_PHOTO_LOOKS[photoSelect.value]) lookInput.placeholder = `Ex : ${PLAYER_PHOTO_LOOKS[photoSelect.value]}`;
    });
    if (photoUrl) photoUrl.addEventListener('input', updatePlayerPhotoPreview);
    const modalBody = document.getElementById('player-modal-body');
    if (modalBody) modalBody.scrollTop = 0;
    const nameInput = document.getElementById('player-form-name');
    if (nameInput) setTimeout(() => nameInput.focus(), 60);
}

function playerStatsFor(playerId) {
    return computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(player => player.id === playerId)
        || { goals: 0, assists: 0, matches: 0, saves: 0, conceded: 0, saveRate: 0, cleanSheets: 0 };
}

// Statistiques purement calculees depuis les matchs, sans les valeurs forcees a la main.
function playerAutoStats(playerId) {
    return computePlayerStats({ comp: 'all', season: 'all', club: 'all', ignoreOverrides: true }).find(player => player.id === playerId)
        || { goals: 0, assists: 0, matches: 0, saves: 0, conceded: 0, saveRate: 0, cleanSheets: 0 };
}

// Un total deja force a la main (statsOverride) reste "manuel" : les saisies de saison ne l'ecrasent pas.
function playerStatFieldIsManual(player, field) {
    return !!(player && player.statsOverride && player.statsOverride[field] !== undefined);
}

function playerStatsInputValue(player, stats, field) {
    if (playerStatFieldIsManual(player, field)) return player.statsOverride[field];
    return stats ? (Number(stats[field]) || 0) : 0;
}

// Stats auto d'une peluche pour chaque saison ou elle a joue (ou avec un override de saison).
function playerSeasonAutoStats(playerId) {
    const player = findPlayerById(playerId);
    if (!player) return [];
    const seasonIds = new Set();
    collectPlayerMatchSheets().forEach(sheet => {
        if (sheet.clubId === player.clubId) seasonIds.add(Number(sheet.seasonId));
    });
    Object.keys(player.seasonOverrides || {}).forEach(key => {
        const id = Number(key);
        if (Number.isFinite(id)) seasonIds.add(id);
    });
    return [...seasonIds].filter(Number.isFinite).sort((a, b) => b - a).map(seasonId => {
        const stats = computePlayerStats({ comp: 'all', season: seasonId, club: 'all', ignoreOverrides: true }).find(playerEntry => playerEntry.id === playerId)
            || { matches: 0, goals: 0, assists: 0, saves: 0, conceded: 0, saveRate: 0, cleanSheets: 0 };
        return { seasonId, stats };
    }).filter(entry => entry.stats.matches > 0 || (player.seasonOverrides && player.seasonOverrides[String(entry.seasonId)]));
}

function playerSeasonStatsInputValue(player, autoStats, field, seasonId) {
    const override = player && player.seasonOverrides ? sanitisePlayerStatsOverride(player.seasonOverrides[String(seasonId)]) : null;
    if (override && override[field] !== undefined) return override[field];
    return autoStats ? (Number(autoStats[field]) || 0) : 0;
}

// Detail match par match d'une peluche : buts et passes pour un attaquant, arrets et buts
// encaisses pour un gardien (le gardien joue selon la rotation de computePlayerStats).
function collectPlayerMatchBreakdown(playerId) {
    const player = findPlayerById(playerId);
    if (!player) return [];
    const isKeeper = player.position === 'GB';
    const rows = [];
    collectPlayerMatchSheets().forEach(sheet => {
        if (sheet.clubId !== player.clubId) return;
        if (isKeeper) {
            const designated = designatedKeeper(sheet.clubId, sheet.round, sheet.matchIndex, sheet.match).keeper;
            if (!designated || designated.id !== player.id) return;
        }
        const match = sheet.match || {};
        const storedScorers = match.scorers && typeof match.scorers === 'object' && Object.keys(match.scorers).length ? match.scorers : null;
        const storedAssists = match.assists && typeof match.assists === 'object' ? match.assists : {};
        let goals = 0;
        let goalsAuto = false;
        let saves = null;
        if (isKeeper) {
            const rawSaves = match.keeperSaves ? match.keeperSaves[player.id] : undefined;
            saves = rawSaves !== undefined && rawSaves !== null && rawSaves !== '' && Number.isFinite(Number(rawSaves)) ? Math.max(0, Math.round(Number(rawSaves))) : null;
        } else if (storedScorers) {
            goals = Number(storedScorers[player.id]) || 0;
        } else {
            goals = distributeClubGoals(player.clubId, sheet.goalsFor, sheet.matchKey).scorers[player.id] || 0;
            goalsAuto = true;
        }
        rows.push({
            key: sheet.matchKey, comp: sheet.comp, seasonId: sheet.seasonId, round: sheet.round, matchIndex: sheet.matchIndex,
            opponentName: sheet.opponentName || '', goalsFor: sheet.goalsFor, goalsAgainst: sheet.goalsAgainst,
            goals, goalsAuto, assists: Number(storedAssists[player.id]) || 0, saves, conceded: sheet.goalsAgainst
        });
    });
    return rows.sort((a, b) => Number(b.seasonId) - Number(a.seasonId) || b.round - a.round || b.matchIndex - a.matchIndex);
}

// Le total (non force a la main) suit les ecarts saisis dans « Statistiques par saison ».
function syncPlayerTotalInputsFromSeasons() {
    const modal = document.getElementById('player-modal');
    if (!modal) return;
    PLAYER_MANUAL_STAT_FIELDS.forEach(field => {
        const totalInput = document.getElementById(`player-stat-${field}`);
        if (!totalInput || totalInput.dataset.manual === '1') return;
        const seasonInputs = [...modal.querySelectorAll(`[data-season-stat-field="${field}"]`)];
        if (!seasonInputs.length) return;
        let value = Number(totalInput.dataset.auto) || 0;
        seasonInputs.forEach(input => {
            const autoValue = Number(input.dataset.auto) || 0;
            const current = Math.max(0, Math.round(Number(input.value) || 0));
            value += current - autoValue;
        });
        totalInput.value = Math.max(0, value);
    });
    const mode = document.getElementById('player-stats-mode');
    if (mode) {
        const differs = input => input.dataset.manual === '1' || Math.max(0, Math.round(Number(input.value) || 0)) !== (Number(input.dataset.auto) || 0);
        const manual = [...modal.querySelectorAll('[data-stat-field], [data-season-stat-field]')].some(differs);
        mode.textContent = manual ? 'Stats manuelles actives' : 'Calculées depuis les matchs';
    }
}

function resetPlayerSeasonInputs(seasonId) {
    const modal = document.getElementById('player-modal');
    if (!modal) return;
    const card = modal.querySelector(`.player-season-card[data-season-id="${Number(seasonId)}"]`);
    if (!card) return;
    card.querySelectorAll('[data-season-stat-field]').forEach(input => {
        input.value = input.dataset.auto != null ? input.dataset.auto : '0';
    });
    syncPlayerTotalInputsFromSeasons();
    showMessage(`Saison ${seasonId} remise sur le calcul automatique. Enregistre pour valider.`, 2400);
}

function resetPlayerStatsInputs() {
    const modal = document.getElementById('player-modal');
    if (modal) {
        modal.querySelectorAll('[data-stat-field], [data-season-stat-field]').forEach(input => {
            input.value = input.dataset.auto != null ? input.dataset.auto : '0';
            delete input.dataset.manual;
        });
    }
    const mode = document.getElementById('player-stats-mode');
    if (mode) mode.textContent = 'Calcul automatique · enregistre pour valider';
    showMessage('Statistiques remises sur le calcul par match. Enregistre pour valider.', 2600);
}

function closePlayerModal() {
    const modal = document.getElementById('player-modal');
    if (modal) modal.classList.remove('active');
    playerModalId = null;
}

async function savePlayerFromModal() {
    const nameInput = document.getElementById('player-form-name');
    const numberInput = document.getElementById('player-form-number');
    const positionInput = document.getElementById('player-form-position');
    const clubInput = document.getElementById('player-form-club');
    const photoSelect = document.getElementById('player-form-photo');
    const photoUrl = document.getElementById('player-photo-url');
    const lookInput = document.getElementById('player-form-look');
    if (!nameInput || !clubInput) return;
    const name = nameInput.value.trim();
    const clubId = clubInput.value;
    const position = positionInput && positionInput.value === 'GB' ? 'GB' : 'ATT';
    const number = numberInput && numberInput.value !== '' ? Number(numberInput.value) : null;
    const photo = (photoUrl && photoUrl.value.trim()) || (photoSelect && photoSelect.value) || '';
    const look = lookInput ? lookInput.value.trim() : '';
    if (!name) { showMessage('Le nom de la peluche est obligatoire.', 2500, true); return; }
    if (number !== null && (!Number.isInteger(number) || number < 1 || number > 99)) { showMessage('Le numéro doit être un entier entre 1 et 99.', 2800, true); return; }
    if (!clubId) { showMessage('Choisissez un club.', 2500, true); return; }
    if (playersNumberIsTaken(clubId, number, playerModalId)) { showMessage('Ce numéro est déjà pris dans ce club.', 3000, true); return; }
    let player = null;
    if (playerModalId) {
        player = findPlayerById(playerModalId);
        if (!player) return;
        const previousClub = player.clubId;
        const previousPosition = player.position;
        player.name = name;
        player.number = number;
        player.position = position;
        player.clubId = clubId;
        player.photo = photo;
        if (previousClub !== clubId) {
            const oldClub = playersData.clubs[previousClub];
            if (oldClub && Array.isArray(oldClub.order)) oldClub.order = oldClub.order.filter(id => id !== player.id);
            if (oldClub && oldClub.goalkeeperId === player.id) {
                const otherKeeper = playersData.players.find(p => p.id !== player.id && p.clubId === previousClub && p.position === 'GB' && p.active !== false);
                oldClub.goalkeeperId = otherKeeper ? otherKeeper.id : null;
            }
            if (!playersData.clubs[clubId]) playersData.clubs[clubId] = { goalkeeperId: null, order: [] };
            const newClub = playersData.clubs[clubId];
            newClub.order = Array.isArray(newClub.order) ? newClub.order : [];
            if (!newClub.order.includes(player.id)) newClub.order.push(player.id);
        }
        if (!playersData.clubs[clubId]) playersData.clubs[clubId] = { goalkeeperId: null, order: [] };
        if (position === 'GB' && !playersData.clubs[clubId].goalkeeperId) playersData.clubs[clubId].goalkeeperId = player.id;
        if (previousPosition === 'GB' && position !== 'GB') {
            const currentClub = playersData.clubs[clubId];
            if (currentClub && currentClub.goalkeeperId === player.id) {
                const otherKeeper = playersData.players.find(p => p.id !== player.id && p.clubId === clubId && p.position === 'GB' && p.active !== false);
                currentClub.goalkeeperId = otherKeeper ? otherKeeper.id : null;
            }
        }
    } else {
        player = createPlayerRecord({ name, number, position, clubId, photo });
        if (!player) return;
    }
    if (look) player.look = look; else delete player.look;
    // Statistiques par saison : seuls les champs differents du calcul auto sont stockes.
    const saveBody = document.getElementById('player-modal-body');
    const seasonOverrides = {};
    if (saveBody) {
        saveBody.querySelectorAll('.player-season-card[data-season-id]').forEach(card => {
            const seasonId = String(card.dataset.seasonId || '');
            if (!seasonId) return;
            const entry = {};
            card.querySelectorAll('[data-season-stat-field]').forEach(input => {
                const field = input.dataset.seasonStatField;
                const value = Math.max(0, Math.round(Number(input.value) || 0));
                if (value !== (Number(input.dataset.auto) || 0)) entry[field] = value;
            });
            if (Object.keys(entry).length) seasonOverrides[seasonId] = entry;
        });
    }
    const sanitisedSeasons = sanitisePlayerSeasonOverrides(seasonOverrides);
    if (sanitisedSeasons) player.seasonOverrides = sanitisedSeasons; else delete player.seasonOverrides;
    // Total : compare a la somme auto + ecarts par saison, pour laisser le total suivre les saisons.
    const auto = playerAutoStats(player.id);
    const override = {};
    PLAYER_MANUAL_STAT_FIELDS.forEach(field => {
        const input = document.getElementById(`player-stat-${field}`);
        if (!input) return;
        const value = Math.max(0, Math.round(Number(input.value) || 0));
        let base = Number(auto[field]) || 0;
        if (sanitisedSeasons && saveBody) {
            Object.keys(sanitisedSeasons).forEach(seasonId => {
                if (sanitisedSeasons[seasonId][field] === undefined) return;
                const seasonInput = saveBody.querySelector(`.player-season-card[data-season-id="${seasonId}"] [data-season-stat-field="${field}"]`);
                const autoSeason = seasonInput ? Number(seasonInput.dataset.auto) || 0 : 0;
                base += sanitisedSeasons[seasonId][field] - autoSeason;
            });
        }
        base = Math.max(0, base);
        if (value !== base) override[field] = value;
    });
    if (Object.keys(override).length) player.statsOverride = override; else delete player.statsOverride;
    playerStatsVersion++;
    playerStatsCache = { key: '', stats: null };
    closePlayerModal();
    renderPlayersTab();
    const saved = await savePlayersToDrive();
    showMessage(saved ? 'Peluche enregistrée et sauvegardée sur Drive.' : 'Peluche enregistrée. Connecte-toi à Google Drive pour la conserver.', saved ? 2400 : 4200, !saved);
}

async function archivePlayerFromModal() {
    if (!playerModalId) return;
    const player = findPlayerById(playerModalId);
    if (!player) return;
    if (!confirm(`Archiver ${player.name} ? Il sort des effectifs actifs mais reste dans l’historique.`)) return;
    archivePlayerRecord(player.id);
    closePlayerModal();
    renderPlayersTab();
    const saved = await savePlayersToDrive();
    showMessage(saved ? `${player.name} archivé et sauvegardé.` : `${player.name} archivé. Connecte-toi à Google Drive pour conserver ce changement.`, saved ? 2500 : 4200, !saved);
}

function openScorersModal(matchKey) {
    const item = playerMatchRefs[matchKey] || collectEditableMatches({ includeUnscored: true }).find(entry => entry.key === matchKey);
    if (!item) return;
    scorerMatchKey = matchKey;
    const modal = document.getElementById('scorers-modal');
    const title = document.getElementById('scorers-modal-title');
    if (title) title.textContent = `Feuille de match · ${item.comp.toUpperCase()} · S${item.seasonId} · J${item.round + 1}`;
    const body = document.getElementById('scorers-modal-body');
    if (!body) return;
    const isLeagueMatch = item.comp === 'l1' || item.comp === 'l2';
    body.innerHTML = item.sides.map(side => {
        const clubId = resolvePlayerClubId(side.name);
        const attackers = playersOfClub(clubId, 'ATT');
        const keepers = playersOfClub(clubId, 'GB');
        const stored = item.match.scorers || {};
        const hasStored = Object.keys(stored).length > 0;
        const storedAssists = item.match.assists || {};
        const storedSaves = item.match.keeperSaves || {};
        const hasScore = typeof side.goals === 'number' && Number.isFinite(side.goals);
        const expectedGoals = hasScore ? side.goals : 0;
        const fallback = hasStored ? {} : distributeClubGoals(clubId, expectedGoals, matchKey).scorers;
        const keeperInfo = designatedKeeper(clubId, item.round, item.matchIndex, item.match);
        const keeperIndex = keeperInfo.index;
        const scoreControl = isLeagueMatch
            ? `<label class="scorer-side__score"><span class="scorer-side__score-label">Score</span><input type="number" min="0" max="99" step="1" inputmode="numeric" value="${hasScore ? side.goals : ''}" placeholder="0" data-side-score aria-label="Score de ${escapeStandingsHTML(side.name)}"></label>`
            : `<span>${hasScore ? side.goals : '—'} but${hasScore && side.goals > 1 ? 's' : ''}</span>`;
        const rows = attackers.map(player => {
            const goalValue = stored[player.id] !== undefined ? Number(stored[player.id]) || 0 : (fallback[player.id] || 0);
            const assistValue = Number(storedAssists[player.id]) || 0;
            return `<div class="scorer-row">
                <img class="joueurs-avatar" src="${escapeStandingsHTML(playerPhotoUrl(player))}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}">
                <span>${escapeStandingsHTML(player.name)}<small>N° ${player.number != null ? player.number : '—'} · Attaquant</small></span>
                <label class="scorer-input"><small>Buts</small><input type="number" min="0" value="${goalValue}" data-club-id="${escapeStandingsHTML(clubId)}" data-player-id="${escapeStandingsHTML(player.id)}" data-stat="goals" aria-label="Buts de ${escapeStandingsHTML(player.name)}"></label>
                <label class="scorer-input"><small>Passes</small><input type="number" min="0" value="${assistValue}" data-club-id="${escapeStandingsHTML(clubId)}" data-player-id="${escapeStandingsHTML(player.id)}" data-stat="assists" aria-label="Passes décisives de ${escapeStandingsHTML(player.name)}"></label>
            </div>`;
        }).join('');
        const keeperRows = keepers.map((player, index) => {
            const rawSaves = storedSaves[player.id];
            const hasSaves = rawSaves !== undefined && rawSaves !== null && rawSaves !== '' && Number.isFinite(Number(rawSaves));
            const plays = index === keeperIndex;
            return `<div class="scorer-row scorer-row--keeper${plays ? '' : ' is-resting'}">
                <img class="joueurs-avatar" src="${escapeStandingsHTML(playerPhotoUrl(player))}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}">
                <span>${escapeStandingsHTML(player.name)}<small>N° ${player.number != null ? player.number : '—'} · Gardien</small></span>
                ${plays
                    ? `<label class="scorer-input"><small>Arrêts</small><input type="number" min="0" placeholder="auto" value="${hasSaves ? Number(rawSaves) : ''}" data-club-id="${escapeStandingsHTML(clubId)}" data-player-id="${escapeStandingsHTML(player.id)}" data-stat="saves" aria-label="Arrêts de ${escapeStandingsHTML(player.name)}"></label>`
                    : '<span class="scorer-row__rest">Au repos (rotation)</span>'}
            </div>`;
        }).join('');
        return `<section class="scorer-side" data-club-id="${escapeStandingsHTML(clubId)}" data-goals="${expectedGoals}" data-keeper-id="${escapeStandingsHTML(keeperInfo.keeper ? keeperInfo.keeper.id : '')}" style="--club-color:${clubColorFor(side.name)}">
            <header><b><img class="scorer-side__logo" src="${escapeStandingsHTML(playersClubLogo(clubId))}" alt="" loading="lazy" decoding="async">${escapeStandingsHTML(side.name)}</b>${scoreControl}</header>
            ${attackers.length ? `<div class="scorer-table-head"><span>Attaquant</span><span>Buts</span><span>Passes</span></div>${rows}` : '<p class="joueurs-empty">Aucun attaquant dans ce club. Ajoutez-en un depuis l’onglet Joueurs.</p>'}
            ${keeperRows ? `<div class="scorer-keeper-block"><span class="scorer-keeper-block__label">Gardien${keepers.length > 1 ? 's' : ''}</span>${keeperRows}</div>` : ''}
            <p class="scorer-total">Total buts saisi : <b class="scorer-total__value">0</b> / <span class="scorer-total__target">${hasScore ? side.goals : '—'}</span></p>
        </section>`;
    }).join('') + '<p class="player-form-hint">Chaque but doit être attribué à un attaquant. Pour le championnat (L1/L2), le score de chaque équipe se modifie en haut de sa fiche : les totaux de buts s’ajustent tout seuls. Passes et arrêts sont facultatifs : laisse « auto » pour garder le calcul par match (arrêts estimés : 3,5 tirs cadrés par match moins les buts encaissés).</p>';
    const footer = document.getElementById('scorers-modal-footer');
    if (footer) {
        footer.innerHTML = `<button class="btn" type="button" id="scorers-cancel">Annuler</button>
            <button class="btn btn-success" type="button" id="scorers-save"><i class="fas fa-save"></i> Enregistrer la feuille</button>`;
    }
    modal.classList.add('active');
    const refreshTotals = () => {
        modal.querySelectorAll('.scorer-side').forEach(section => {
            const scoreInput = section.querySelector('[data-side-score]');
            let expected = Number(section.dataset.goals) || 0;
            if (scoreInput) {
                const raw = scoreInput.value.trim();
                const parsed = raw === '' ? NaN : Number(raw);
                const validScore = Number.isFinite(parsed) && parsed >= 0;
                expected = validScore ? Math.round(parsed) : 0;
                section.dataset.goals = String(expected);
                section.classList.toggle('is-score-missing', !validScore);
                const targetScore = section.querySelector('.scorer-total__target');
                if (targetScore) targetScore.textContent = validScore ? String(expected) : '—';
            }
            const goalInputs = [...section.querySelectorAll('input[data-stat="goals"]')];
            goalInputs.forEach(input => { input.max = String(expected); });
            const total = goalInputs.reduce((sum, input) => sum + Math.max(0, Math.round(Number(input.value) || 0)), 0);
            const target = section.querySelector('.scorer-total__value');
            if (target) target.textContent = total;
            section.classList.toggle('is-invalid', total !== expected);
        });
    };
    modal.querySelectorAll('.scorer-side input').forEach(input => input.addEventListener('input', refreshTotals));
    refreshTotals();
}

function closeScorersModal() {
    const modal = document.getElementById('scorers-modal');
    if (modal) modal.classList.remove('active');
    scorerMatchKey = null;
}

function saveScorersFromModal() {
    if (!scorerMatchKey) return;
    const item = playerMatchRefs[scorerMatchKey] || collectEditableMatches({ includeUnscored: true }).find(entry => entry.key === scorerMatchKey);
    if (!item) return;
    const modal = document.getElementById('scorers-modal');
    const scorers = {};
    const assists = {};
    const keeperSaves = {};
    const keeperIds = {};
    const teamScores = [];
    let invalid = false;
    let scoreMissing = false;
    modal.querySelectorAll('.scorer-side').forEach((section, index) => {
        const scoreInput = section.querySelector('[data-side-score]');
        let expected = Number(section.dataset.goals) || 0;
        if (scoreInput) {
            const rawScore = scoreInput.value.trim();
            const parsedScore = rawScore === '' ? NaN : Number(rawScore);
            if (!Number.isFinite(parsedScore) || parsedScore < 0) { scoreMissing = true; return; }
            expected = Math.round(parsedScore);
            section.dataset.goals = String(expected);
        }
        teamScores[index] = expected;
        const clubId = section.dataset.clubId;
        const keeperId = section.dataset.keeperId;
        if (clubId && keeperId) keeperIds[clubId] = keeperId;
        let total = 0;
        section.querySelectorAll('input[data-stat="goals"]').forEach(input => {
            const goals = Math.max(0, Math.round(Number(input.value) || 0));
            total += goals;
            if (goals > 0) scorers[input.dataset.playerId] = (scorers[input.dataset.playerId] || 0) + goals;
        });
        if (total !== expected) invalid = true;
        section.querySelectorAll('input[data-stat="assists"]').forEach(input => {
            const value = Math.max(0, Math.round(Number(input.value) || 0));
            if (value > 0) assists[input.dataset.playerId] = (assists[input.dataset.playerId] || 0) + value;
        });
        section.querySelectorAll('input[data-stat="saves"]').forEach(input => {
            if (input.value === '' || input.value === null) return;
            keeperSaves[input.dataset.playerId] = Math.max(0, Math.round(Number(input.value) || 0));
        });
    });
    if (scoreMissing) { showMessage('Renseigne un score valide pour chaque équipe.', 3200, true); return; }
    if (invalid) { showMessage('Le total des buts doit égaler le score de chaque équipe.', 3200, true); return; }
    const scoreChanged = saveLeagueMatchScoreFromSheet(item, teamScores);
    item.match.scorers = scorers;
    if (Object.keys(assists).length) item.match.assists = assists; else delete item.match.assists;
    if (Object.keys(keeperSaves).length) item.match.keeperSaves = keeperSaves; else delete item.match.keeperSaves;
    if (Object.keys(keeperIds).length) item.match.keeperIds = keeperIds; else delete item.match.keeperIds;
    playerStatsVersion++;
    playerStatsCache = { key: '', stats: null };
    closeScorersModal();
    renderPlayersTab();
    if (item.comp === 'l1' || item.comp === 'l2') {
        if (scoreChanged) {
            const league = leagueDataStore[item.comp];
            if (league && Number(league.active_season_id) === Number(item.seasonId) && typeof populateSingleLeagueUI === 'function') populateSingleLeagueUI(item.comp);
            refreshActuTickers();
        }
        saveDataToDrive(item.comp);
    }
    else if (item.comp === 'cdf') saveCDFToDrive();
    else saveLDCToDrive();
    showMessage(scoreChanged ? 'Feuille de match et score enregistrés.' : 'Feuille de match enregistrée.', 2200);
}

function playersSavePayload() {
    return {
        players: playersData.players.map(player => ({ ...player })),
        clubs: JSON.parse(JSON.stringify(playersData.clubs || {}))
    };
}

function setPlayersSaveStatus(text, state) {
    const element = document.getElementById('joueurs-save-status');
    if (!element || !element.classList) return;
    element.textContent = text || '';
    element.classList.remove('is-ok', 'is-error');
    if (state === 'ok') element.classList.add('is-ok');
    else if (state === 'error') element.classList.add('is-error');
}

async function savePlayersToDrive(options = {}) {
    const silent = !!(options && options.silent);
    if (!googleAccessToken) {
        if (!silent) setPlayersSaveStatus('Connexion Google Drive requise pour sauvegarder.', 'error');
        return false;
    }
    if (!silent) setPlayersSaveStatus('Sauvegarde en cours…', '');
    try {
        if (!playersData.fileId) {
            playersData.fileId = await findOrCreateFile(playersData.filename, JSON.stringify({ players: [], clubs: {} }));
        }
        if (!playersData.fileId) throw new Error('Fichier joueurs introuvable');
        const saved = await updateFileContent(playersData.fileId, playersSavePayload());
        if (!saved) throw new Error('Écriture Drive refusée');
        if (!silent) {
            const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
            setPlayersSaveStatus(`Liste des joueurs sauvegardée à ${time}.`, 'ok');
        }
        return true;
    } catch (error) {
        driveLog('Sauvegarde des joueurs impossible', error);
        if (!silent) setPlayersSaveStatus('Sauvegarde impossible. Vérifie la connexion Drive.', 'error');
        return false;
    }
}

function refreshPlayersTabIfVisible() {
    const content = document.getElementById('joueurs-content');
    if (!content || !content.classList || !content.classList.contains('active')) return;
    renderPlayersTab();
}

function renderLeagueTopScorers(standingsBodyId, leagueId, seasonId) {
    if (leagueId !== 'l1' && leagueId !== 'l2') return;
    const body = document.getElementById(standingsBodyId);
    if (!body || typeof body.closest !== 'function') return;
    const container = body.closest('.table-container');
    if (!container || !container.parentNode) return;
    const top = computePlayerStats({ comp: leagueId, season: seasonId != null ? seasonId : 'all', club: 'all' })
        .filter(player => player.position === 'ATT' && player.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
        .slice(0, 5);
    let panel = container.parentNode.querySelector('.league-top-scorers');
    if (!panel) {
        panel = document.createElement('div');
        panel.className = 'league-top-scorers';
        container.parentNode.appendChild(panel);
    }
    if (!top.length) { panel.innerHTML = ''; panel.style.display = 'none'; return; }
    panel.style.display = '';
    panel.innerHTML = `<h3 class="league-top-scorers__title">${TROPHY_BOOT_ICON_SVG}<span>Soulier d’Or ${leagueId.toUpperCase()}</span></h3>
        <ol class="league-top-scorers__list">${top.map(player => `<li><img class="joueurs-avatar" src="${escapeStandingsHTML(player.photoUrl)}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}"><span>${escapeStandingsHTML(player.name)}<small>${escapeStandingsHTML(player.clubName)}</small></span><b>${player.goals}</b></li>`).join('')}</ol>`;
}

function initPlayersUI() {
    const content = document.getElementById('joueurs-content');
    if (!content) return;
    const compSelect = document.getElementById('joueurs-comp-select');
    if (compSelect) compSelect.addEventListener('change', () => { playersUIState.comp = compSelect.value; playersUIState.season = 'all'; playersUIState.matchesSeason = 'auto'; renderPlayersTab(); });
    const seasonSelect = document.getElementById('joueurs-season-select');
    if (seasonSelect) seasonSelect.addEventListener('change', () => { playersUIState.season = seasonSelect.value; playersUIState.matchesSeason = 'auto'; renderPlayersTab(); });
    const clubSelect = document.getElementById('joueurs-club-select');
    if (clubSelect) clubSelect.addEventListener('change', () => { playersUIState.club = clubSelect.value; renderPlayersTab(); });
    const searchInput = document.getElementById('joueurs-search-input');
    if (searchInput) {
        let timer = null;
        searchInput.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => { playersUIState.search = searchInput.value; renderPlayersTab(); }, 150);
        });
    }
    document.querySelectorAll('.joueurs-chip').forEach(chip => chip.addEventListener('click', () => {
        playersUIState.position = chip.dataset.position || 'all';
        renderPlayersTab();
    }));
    document.querySelectorAll('.joueurs-sort').forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.sort;
        if (playersUIState.sortKey === key) playersUIState.sortDir = playersUIState.sortDir === 'asc' ? 'desc' : 'asc';
        else { playersUIState.sortKey = key; playersUIState.sortDir = key === 'name' || key === 'club' ? 'asc' : 'desc'; }
        renderPlayersTab();
    }));
    const tableBody = document.getElementById('joueurs-table-body');
    if (tableBody) {
        tableBody.addEventListener('click', event => {
            const row = event.target.closest('tr[data-player-id]');
            if (row) openPlayerModal(row.dataset.playerId);
        });
        tableBody.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const row = event.target.closest('tr[data-player-id]');
            if (!row) return;
            event.preventDefault();
            openPlayerModal(row.dataset.playerId);
        });
    }
    const podiums = document.getElementById('joueurs-podiums');
    if (podiums) {
        podiums.addEventListener('click', event => {
            const item = event.target.closest('[data-player-id]');
            if (item) openPlayerModal(item.dataset.playerId);
        });
        podiums.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const item = event.target.closest('[data-player-id]');
            if (!item) return;
            event.preventDefault();
            openPlayerModal(item.dataset.playerId);
        });
    }
    const matches = document.getElementById('joueurs-matches');
    if (matches) matches.addEventListener('click', event => {
        const button = event.target.closest('[data-match-key]');
        if (button) openScorersModal(button.dataset.matchKey);
    });
    const matchSeasons = document.getElementById('joueurs-matches-seasons');
    if (matchSeasons) matchSeasons.addEventListener('click', event => {
        const toggle = event.target.closest('[data-toggle-unscored]');
        if (toggle) {
            playersUIState.showUnscored = !playersUIState.showUnscored;
            renderPlayerMatches();
            return;
        }
        const chip = event.target.closest('[data-match-season]');
        if (!chip) return;
        playersUIState.matchesSeason = chip.dataset.matchSeason === 'all' ? 'all' : Number(chip.dataset.matchSeason);
        renderPlayerMatches();
    });
    const addBtn = document.getElementById('joueurs-add-btn');
    if (addBtn) addBtn.addEventListener('click', () => openPlayerModal(null, 'new'));
    const savePlayersBtn = document.getElementById('joueurs-save-btn');
    if (savePlayersBtn) savePlayersBtn.addEventListener('click', async () => {
        savePlayersBtn.disabled = true;
        const saved = await savePlayersToDrive();
        savePlayersBtn.disabled = false;
        if (saved) showMessage('Liste des joueurs sauvegardée sur Google Drive.', 2600);
    });
    const playerModal = document.getElementById('player-modal');
    if (playerModal) {
        playerModal.addEventListener('click', event => { if (event.target === playerModal) closePlayerModal(); });
        playerModal.addEventListener('click', event => {
            if (event.target.closest('[data-close-player-modal]')) closePlayerModal();
            else if (event.target.closest('#player-form-save')) savePlayerFromModal();
            else if (event.target.closest('#player-form-cancel')) closePlayerModal();
            else if (event.target.closest('#player-form-archive')) archivePlayerFromModal();
            else if (event.target.closest('#player-stats-reset')) resetPlayerStatsInputs();
            else {
                const resetSeason = event.target.closest('[data-reset-season]');
                if (resetSeason) { resetPlayerSeasonInputs(resetSeason.dataset.resetSeason); return; }
                const editMatch = event.target.closest('[data-edit-match]');
                if (editMatch) {
                    const key = editMatch.dataset.editMatch;
                    closePlayerModal();
                    openScorersModal(key);
                }
            }
        });
        playerModal.addEventListener('input', event => {
            const target = event.target;
            if (!target || typeof target.closest !== 'function') return;
            if (target.closest('[data-season-stat-field]')) {
                syncPlayerTotalInputsFromSeasons();
            } else if (target.closest('[data-stat-field]')) {
                target.dataset.manual = '1';
                syncPlayerTotalInputsFromSeasons();
            }
        });
    }
    const scorersModal = document.getElementById('scorers-modal');
    if (scorersModal) {
        scorersModal.addEventListener('click', event => { if (event.target === scorersModal) closeScorersModal(); });
        scorersModal.addEventListener('click', event => {
            if (event.target.closest('[data-close-scorers-modal]')) closeScorersModal();
            else if (event.target.closest('#scorers-cancel')) closeScorersModal();
            else if (event.target.closest('#scorers-save')) saveScorersFromModal();
        });
    }
    const penaltyModal = document.getElementById('penalty-modal');
    if (penaltyModal) {
        penaltyModal.addEventListener('click', event => {
            if (event.target === penaltyModal || event.target.closest('[data-close-penalty]')) closePenaltyShootout();
        });
    }
    const clubProfileModal = document.getElementById('club-profile-modal');
    if (clubProfileModal) {
        clubProfileModal.addEventListener('click', event => {
            if (event.target === clubProfileModal || event.target.closest('[data-close-club-profile]')) closeClubProfile();
        });
        document.getElementById('club-profile-logo-btn')?.addEventListener('click', () => {
            const context = clubProfileContext;
            if (!context) return;
            closeClubProfile();
            if (typeof window.openLogoModal === 'function') window.openLogoModal(context.displayName, context.leagueId);
        });
        document.getElementById('club-profile-fixtures-btn')?.addEventListener('click', () => {
            const context = clubProfileContext;
            if (!context || !context.canShowFixtures) return;
            closeClubProfile();
            setActiveTab(context.leagueId);
            setTimeout(() => document.getElementById(`${context.leagueId}-fixtures-section`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
        });
    }
    document.getElementById('hall-of-fame-comp')?.addEventListener('change', populateHallOfFame);
    document.getElementById('hall-of-fame-print')?.addEventListener('click', () => window.print());
    document.getElementById('close-season-assistant-modal')?.addEventListener('click', closeSeasonAssistant);
    document.getElementById('cancel-season-assistant')?.addEventListener('click', closeSeasonAssistant);
    document.getElementById('confirm-season-assistant')?.addEventListener('click', confirmSeasonAssistant);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') { closePlayerModal(); closeScorersModal(); closeClubProfile(); closePenaltyShootout(); closeSeasonAssistant(); }
    });
}

['updateCDFScore', 'updateLDCScore'].forEach(name => {
    const original = window[name];
    if (typeof original !== 'function') return;
    window[name] = function (round, matchIdx) {
        const result = original.apply(this, arguments);
        const comp = name === 'updateCDFScore' ? 'cdf' : 'ldc';
        const data = comp === 'cdf' ? cdfData : ldcData;
        const match = data && data.rounds && data.rounds[round] ? data.rounds[round][matchIdx] : null;
        freezeMatchScorers(comp, match, data && data.active_season_id, round, matchIdx);
        playerStatsVersion++;
        playerStatsCache = { key: '', stats: null };
        refreshPlayersTabIfVisible();
        refreshActuTickers();
        return result;
    };
});

const originalPopulateStandingsDOM = populateStandingsDOM;
populateStandingsDOM = function (standingsBodyId, calculatedStandings, teamsForLogos, seasonLogos, leagueId, seasonId) {
    const result = originalPopulateStandingsDOM.apply(this, arguments);
    try { renderLeagueTopScorers(standingsBodyId, leagueId, seasonId); } catch (error) { driveLog('Buteurs indisponibles', error); }
    return result;
};

// ---- Trophées vectoriels (nets a toutes les resolutions) ----
// Medailles or : soulier (Soulier d'Or) et gant de gardien (Gant d'Or), lisibles des 32 px.
const TROPHY_BOOT_ICON_SVG = `<svg class="trophy-inline-icon" viewBox="44 42 132 108" aria-hidden="true" focusable="false"><path fill="currentColor" d="M57 55C58 50 63 48 69 48L84 48C91 48 96 52 99 59L107 82C111 90 119 95 127 98C144 104 158 112 165 122C169 128 167 132 160 132L66 132C57 132 51 127 51 118L52 88C52 74 54 63 57 55Z"/><path fill="currentColor" d="M50 134H158C165 134 170 137 170 140C170 143 166 144 161 144H58C53 144 49 142 48 138Z"/></svg>`;

const TROPHY_BOOT_SVG = `<svg class="joueurs-trophy-svg" viewBox="0 0 200 200" role="img" aria-label="Soulier d’Or">
<defs>
        <radialGradient id="trophyBootMedal" cx="0.5" cy="0.34" r="0.78">
            <stop offset="0" stop-color="#27408f"/>
            <stop offset="0.55" stop-color="#111c48"/>
            <stop offset="1" stop-color="#060b20"/>
        </radialGradient>
        <linearGradient id="trophyBootGold" gradientUnits="userSpaceOnUse" x1="48" y1="46" x2="160" y2="138">
            <stop offset="0" stop-color="#fff8d8"/>
            <stop offset="0.28" stop-color="#ffdf82"/>
            <stop offset="0.6" stop-color="#f0b429"/>
            <stop offset="1" stop-color="#9c6a0a"/>
        </linearGradient>
        <linearGradient id="trophyBootSole" gradientUnits="userSpaceOnUse" x1="50" y1="128" x2="166" y2="150">
            <stop offset="0" stop-color="#e3a51e"/>
            <stop offset="0.55" stop-color="#b07a10"/>
            <stop offset="1" stop-color="#6b4505"/>
        </linearGradient>
        <linearGradient id="trophyBootRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff3c0"/>
            <stop offset="0.45" stop-color="#e9b53a"/>
            <stop offset="1" stop-color="#8a5a08"/>
        </linearGradient>
        <radialGradient id="trophyBootGlow" cx="0.5" cy="0.46" r="0.52">
            <stop offset="0" stop-color="#ffd766" stop-opacity="0.55"/>
            <stop offset="0.6" stop-color="#ffbd39" stop-opacity="0.16"/>
            <stop offset="1" stop-color="#ffbd39" stop-opacity="0"/>
        </radialGradient>
    </defs>
    <circle cx="100" cy="96" r="96" fill="url(#trophyBootGlow)"/>
    <g class="trophy-rays" fill="#ffd15c" opacity="0.32">
        <path d="M100 24 L96 2 H104 Z"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(30 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(60 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(90 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(120 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(150 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(180 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(210 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(240 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(270 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(300 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(330 100 96)"/>
    </g>
    <circle cx="100" cy="96" r="86" fill="none" stroke="#ffe4a0" stroke-width="1" stroke-dasharray="1.5 6.5" opacity="0.45"/>
    <circle cx="100" cy="96" r="80" fill="none" stroke="url(#trophyBootRing)" stroke-width="2.2"/>
    <circle cx="100" cy="96" r="74" fill="url(#trophyBootMedal)" stroke="url(#trophyBootRing)" stroke-width="3"/>
    <circle cx="100" cy="96" r="66" fill="none" stroke="#ffdf8f" stroke-width="0.9" opacity="0.26"/>
    <!-- halo derriere le soulier -->
    <ellipse cx="100" cy="102" rx="58" ry="44" fill="#ffcf5e" opacity="0.08"/>
    <!-- ombre au sol -->
    <ellipse cx="106" cy="150" rx="54" ry="8" fill="#000" opacity="0.5"/>
    <!-- crampons -->
    <g fill="#3a2603">
        <rect x="64" y="140" width="10" height="9" rx="3"/>
        <rect x="84" y="140" width="10" height="9" rx="3"/>
        <rect x="104" y="140" width="10" height="9" rx="3"/>
        <rect x="124" y="140" width="10" height="9" rx="3"/>
        <rect x="144" y="140" width="10" height="8" rx="3"/>
    </g>
    <!-- semelle -->
    <path d="M50 128 L158 128 C165 128 170 131 170 136 C170 140 166 142 161 142 L58 142 C53 142 49 139 48 133 Z" fill="url(#trophyBootSole)" stroke="#5e3c05" stroke-width="2" stroke-linejoin="round"/>
    <!-- tige du soulier -->
    <path d="M57 55 C58 50 63 48 69 48 L84 48 C91 48 96 52 99 59 L107 82 C111 90 119 95 127 98 C144 104 158 112 165 122 C169 128 167 132 160 132 L66 132 C57 132 51 127 51 118 L52 88 C52 74 54 63 57 55 Z" fill="url(#trophyBootGold)" stroke="#5e3c05" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- ouverture du col -->
    <ellipse cx="73" cy="53" rx="17" ry="5.4" fill="#33200a" stroke="#5e3c05" stroke-width="1.4"/>
    <path d="M59 52 C65 48 81 48 87 52" stroke="#ffe6a0" stroke-width="1.4" fill="none" opacity="0.8" stroke-linecap="round"/>
    <!-- patte de laçage -->
    <path d="M88 56 L97 58 L115 92 L105 96 Z" fill="#b98112" opacity="0.5"/>
    <!-- laçage -->
    <g stroke="#4d3204" stroke-width="2.4" stroke-linecap="round">
        <path d="M88 66 L98 59"/>
        <path d="M92 74 L102 67"/>
        <path d="M96 82 L106 75"/>
        <path d="M100 90 L110 83"/>
    </g>
    <g stroke="#ffe9ad" stroke-width="0.9" stroke-linecap="round" opacity="0.6">
        <path d="M88 65 L98 58"/>
        <path d="M92 73 L102 66"/>
        <path d="M96 81 L106 74"/>
        <path d="M100 89 L110 82"/>
    </g>
    <!-- couture talon -->
    <path d="M82 56 C78 78 78 106 82 131" stroke="#7a4f08" stroke-width="1.5" fill="none" opacity="0.5"/>
    <!-- reflets -->
    <path d="M60 62 C58 80 57 100 58 120" stroke="#fff8d8" stroke-width="3.2" fill="none" opacity="0.55" stroke-linecap="round"/>
    <path d="M128 102 C144 108 156 115 162 124" stroke="#fff2b0" stroke-width="2.4" fill="none" opacity="0.55" stroke-linecap="round"/>
    <path d="M64 124 C80 128 104 128 132 126" stroke="#fff2b0" stroke-width="1.4" fill="none" opacity="0.3" stroke-linecap="round"/>
    <!-- etoile gravee -->
    <path d="M73 86 L76.4 94.3 L85.4 95 L78.5 100.8 L80.6 109.5 L73 104.8 L65.4 109.5 L67.5 100.8 L60.6 95 L69.6 94.3 Z" fill="#fff0bd" opacity="0.95"/>
    <!-- petite etoile scintillante -->
    <path class="trophy-sparkle" d="M148 56 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2 Z" fill="#fff5c9" opacity="0.9"/>
</svg>`;

const TROPHY_GLOVE_SVG = `<svg class="joueurs-trophy-svg" viewBox="0 0 200 200" role="img" aria-label="Gant d’Or">
<defs>
        <radialGradient id="trophyGloveMedal" cx="0.5" cy="0.34" r="0.78">
            <stop offset="0" stop-color="#15566b"/>
            <stop offset="0.55" stop-color="#0b2a3f"/>
            <stop offset="1" stop-color="#04101c"/>
        </radialGradient>
        <linearGradient id="trophyGloveGold" gradientUnits="userSpaceOnUse" x1="34" y1="34" x2="146" y2="170">
            <stop offset="0" stop-color="#fff8d8"/>
            <stop offset="0.28" stop-color="#ffdf82"/>
            <stop offset="0.6" stop-color="#f0b429"/>
            <stop offset="1" stop-color="#9c6a0a"/>
        </linearGradient>
        <linearGradient id="trophyGloveCuff" gradientUnits="userSpaceOnUse" x1="64" y1="140" x2="136" y2="172">
            <stop offset="0" stop-color="#e3a51e"/>
            <stop offset="0.55" stop-color="#b07a10"/>
            <stop offset="1" stop-color="#6b4505"/>
        </linearGradient>
        <linearGradient id="trophyGloveRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff3c0"/>
            <stop offset="0.45" stop-color="#e9b53a"/>
            <stop offset="1" stop-color="#8a5a08"/>
        </linearGradient>
        <radialGradient id="trophyGloveGlow" cx="0.5" cy="0.46" r="0.52">
            <stop offset="0" stop-color="#ffd766" stop-opacity="0.55"/>
            <stop offset="0.6" stop-color="#ffbd39" stop-opacity="0.16"/>
            <stop offset="1" stop-color="#ffbd39" stop-opacity="0"/>
        </radialGradient>
    </defs>
    <circle cx="100" cy="96" r="96" fill="url(#trophyGloveGlow)"/>
    <g class="trophy-rays" fill="#ffd15c" opacity="0.32">
        <path d="M100 24 L96 2 H104 Z"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(30 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(60 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(90 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(120 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(150 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(180 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(210 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(240 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(270 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(300 100 96)"/>
        <path d="M100 24 L96 2 H104 Z" transform="rotate(330 100 96)"/>
    </g>
    <circle cx="100" cy="96" r="86" fill="none" stroke="#ffe4a0" stroke-width="1" stroke-dasharray="1.5 6.5" opacity="0.45"/>
    <circle cx="100" cy="96" r="80" fill="none" stroke="url(#trophyGloveRing)" stroke-width="2.2"/>
    <circle cx="100" cy="96" r="74" fill="url(#trophyGloveMedal)" stroke="url(#trophyGloveRing)" stroke-width="3"/>
    <circle cx="100" cy="96" r="66" fill="none" stroke="#ffdf8f" stroke-width="0.9" opacity="0.26"/>
    <ellipse cx="100" cy="102" rx="58" ry="44" fill="#ffcf5e" opacity="0.08"/>
    <ellipse cx="100" cy="163" rx="44" ry="7" fill="#000" opacity="0.45"/>
    <!-- poignet / sangle -->
    <rect x="64" y="136" width="72" height="30" rx="10" fill="url(#trophyGloveCuff)" stroke="#5e3c05" stroke-width="2.2"/>
    <rect x="64" y="147" width="72" height="9" fill="#3a2603" opacity="0.65"/>
    <rect x="92" y="143" width="16" height="17" rx="4" fill="#ffe7ab" stroke="#5e3c05" stroke-width="1.6"/>
    <path d="M96 151 H104" stroke="#7a4f08" stroke-width="1.8" stroke-linecap="round"/>
    <!-- pouce -->
    <rect x="48" y="80" width="18" height="52" rx="9" transform="rotate(-44 57 106)" fill="url(#trophyGloveGold)" stroke="#5e3c05" stroke-width="2.2"/>
    <!-- doigts -->
    <g fill="url(#trophyGloveGold)" stroke="#5e3c05" stroke-width="2.2">
        <rect x="67" y="52" width="16" height="58" rx="8" transform="rotate(-7 75 84)"/>
        <rect x="87" y="40" width="17" height="68" rx="8.5" transform="rotate(-2 95 76)"/>
        <rect x="106" y="45" width="16" height="64" rx="8" transform="rotate(4 114 79)"/>
        <rect x="123" y="60" width="14" height="52" rx="7" transform="rotate(11 130 88)"/>
    </g>
    <!-- paume -->
    <path d="M64 103 C64 93 72 87 83 87 L117 87 C128 87 136 94 136 104 L138 137 C127 146 73 146 62 137 Z" fill="url(#trophyGloveGold)" stroke="#5e3c05" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- zone latex -->
    <path d="M76 109 C76 104 80 101 86 101 L114 101 C120 101 124 105 124 110 L125 130 C117 137 83 137 75 130 Z" fill="#ffe08a" opacity="0.42"/>
    <path d="M76 109 C76 104 80 101 86 101 L114 101 C120 101 124 105 124 110 L125 130 C117 137 83 137 75 130 Z" fill="none" stroke="#7a4f08" stroke-width="1.3" opacity="0.55" stroke-dasharray="3 3"/>
    <!-- etoile sur la paume -->
    <path d="M100 114 L102.8 121.1 L110.5 121.6 L104.6 126.5 L106.5 133.9 L100 129.8 L93.5 133.9 L95.4 126.5 L89.5 121.6 L97.2 121.1 Z" fill="#0b2a3f" opacity="0.9"/>
    <!-- coutures des doigts -->
    <g stroke="#7a4f08" stroke-width="1.3" stroke-linecap="round" opacity="0.45">
        <path d="M74 68 H84"/>
        <path d="M73 79 H84"/>
        <path d="M92 58 H103"/>
        <path d="M91 70 H104"/>
        <path d="M110 63 H120"/>
        <path d="M110 75 H121"/>
        <path d="M128 79 H136"/>
        <path d="M129 89 H136"/>
    </g>
    <!-- reflets -->
    <g stroke="#fff8d8" stroke-width="2.6" stroke-linecap="round" opacity="0.5" fill="none">
        <path d="M72 62 C71 68 71 74 72 80"/>
        <path d="M92 50 C91 58 91 66 92 74"/>
        <path d="M111 56 C111 62 111 68 112 74"/>
        <path d="M128 70 C128 74 129 78 130 82"/>
    </g>
    <path d="M70 118 C66 112 68 102 74 96" stroke="#fff8d8" stroke-width="2.2" fill="none" opacity="0.35" stroke-linecap="round"/>
    <!-- scintillement -->
    <path class="trophy-sparkle" d="M48 56 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2 Z" fill="#fff5c9" opacity="0.9"/>
</svg>`;

// ---- Le Mur de la honte ----
const PLAYER_JABS = [
    'Il cadre moins souvent qu’un rayon de soleil en novembre.',
    'Son ombre a demandé un transfert.',
    'Même le poteau commence à le connaître par son prénom.',
    'Il vise la lune, mais la lune a fermé ses rideaux.',
    'Ses tirs finissent plus souvent en tribune qu’au fond des filets.',
    'Le gardien adverse lui envoie des cartes postales.',
    'Il a touché plus de poteaux que de ballons cette saison.',
    'Son entraîneur lui a offert des jumelles pour viser juste.',
    'Les filets ont déposé une demande de protection.',
    'Il chauffe le banc mieux que personne.',
    'Il a demandé une carte de fidélité au poteau.',
    'Son pied droit et son pied gauche ne se parlent plus.'
];

const KEEPER_JABS = [
    'Ses gants ont été déclarés zone sinistrée.',
    'Il plonge avec l’élégance d’un coussin, mais un peu moins vite.',
    'Le ballon lui demande maintenant une autorisation de passage.',
    'Il compte les buts plutôt que les arrêts.',
    'Son armoire à trophées est surtout remplie de pots de confiture.',
    'Il a confondu la ligne de but avec une proposition de vacances.',
    'Il regarde les buts avec le recul critique d’un cinéphile.',
    'Ses coéquipiers lui offrent des mouchoirs à chaque match.',
    'Il a essayé de négocier avec les poteaux, sans succès.'
];

function renderPlayerFlops() {
    const container = document.getElementById('joueurs-flops');
    if (!container) return;
    const stats = computePlayerStats({ comp: 'all', season: 'all', club: 'all' });
    const attackers = stats.filter(player => player.position === 'ATT' && player.matches >= 2)
        .sort((a, b) => a.goals - b.goals || b.matches - a.matches || a.assists - b.assists);
    const keepers = stats.filter(player => player.position === 'GB' && player.matches >= 2)
        .sort((a, b) => a.saveRate - b.saveRate || b.conceded - a.conceded);
    const worstAttacker = attackers[0] || null;
    const worstKeeper = keepers[0] || null;
    if (!worstAttacker && !worstKeeper) { container.innerHTML = ''; return; }
    const card = (kind, label, player, statLine, jab) => `
        <article class="flop-card flop-card--${kind}">
            <span class="flop-card__tag">${label}</span>
            <img class="joueurs-avatar" src="${escapeStandingsHTML(player.photoUrl)}" alt="${escapeStandingsHTML(playerPhotoAlt(player))}">
            <div class="flop-card__id"><b>${escapeStandingsHTML(player.name)}</b><small>${escapeStandingsHTML(player.clubName)}</small></div>
            <span class="flop-card__stat">${statLine}</span>
            <p>« ${jab} »</p>
        </article>`;
    container.innerHTML = `
        <header class="flops-head">
            <h3><i class="fas fa-face-grin-tears" aria-hidden="true"></i> Le Mur de la honte</h3>
            <p>Les anti-trophées de la saison — avec toute la tendresse du monde.</p>
        </header>
        <div class="flops-grid">
            ${worstAttacker ? card('att', 'La Savate de Plomb', worstAttacker, `${worstAttacker.goals} but${worstAttacker.goals > 1 ? 's' : ''} en ${worstAttacker.matches} matchs`, PLAYER_JABS[playerHashSeed(worstAttacker.id) % PLAYER_JABS.length]) : ''}
            ${worstKeeper ? card('gb', 'Le Gant de Beurre', worstKeeper, `${worstKeeper.saveRate}% d’arrêts · ${worstKeeper.conceded} encaissés`, KEEPER_JABS[playerHashSeed(worstKeeper.id) % KEEPER_JABS.length]) : ''}
        </div>`;
}

// ---- Actus aleatoires L1 / L2 ----
const ACTU_RANDOM_LINES = [
    'Le marché des peluches s’agite : un doudou aurait été aperçu à l’entraînement.',
    'La pelouse sent la lessive : les groundskeepers ont encore frappé.',
    'Un supporter a promis de ne plus mordre son coussin après le prochain but.',
    'Le kop a répété toute la nuit, les voisins portent plainte pour excès de câlins.',
    'La buvette innove : chocolat chaud et guimauves à volonté.',
    'Le club cherche un préparateur mental spécialiste des doudous vexés.',
    'Un joueur a battu le record de sieste avant match : trois heures et douze minutes.',
    'La VAR a demandé une pause : elle ne distinguait plus les oreilles.',
    'Le stade sera plein, les peluches ont réservé leurs places en tribune.',
    'Un maillot est ressorti de la machine à laver avec trois tailles de moins.',
    'Le speaker a promis d’arrêter de confondre les ours et les lapins.',
    'La mascotte réclame une augmentation, en guimauves évidemment.'
];

const ACTU_TICKERS = { l1: null, l2: null };

function buildPalmaresActuItems(leagueId, palmares = (typeof palmaresData !== 'undefined' && palmaresData) || {}) {
    const items = [];
    const leagueKey = leagueId === 'l2' ? 'Ligue 2' : 'Ligue 1';
    const logoOf = name => {
        try { return typeof getClubLogo === 'function' ? getClubLogo(name) : ''; } catch (error) { return ''; }
    };
    const entries = Object.keys(palmares || {}).map(name => {
        const counts = palmares[name] || {};
        const l1 = Number(counts['Ligue 1']) || 0;
        const l2 = Number(counts['Ligue 2']) || 0;
        const cdf = Number(counts.CDF) || 0;
        const ldc = Number(counts.LDC) || 0;
        return { name, l1, l2, cdf, ldc, total: l1 + l2 + cdf + ldc, league: leagueKey === 'Ligue 2' ? l2 : l1 };
    }).filter(entry => entry.total > 0);
    const push = (title, text, logo) => items.push({ title, text, logo: logo || '' });
    const topLeague = entries.filter(entry => entry.league > 0)
        .sort((a, b) => b.league - a.league || b.total - a.total)[0];
    if (topLeague) {
        push('Palmarès', `${topLeague.name} est le club le plus titré en ${leagueKey} avec ${topLeague.league} titre${topLeague.league > 1 ? 's' : ''}.`, logoOf(topLeague.name));
    }
    const topOverall = entries.slice().sort((a, b) => b.total - a.total || b.ldc - a.ldc)[0];
    if (topOverall) {
        push('Palmarès', `Avec ${topOverall.total} titre${topOverall.total > 1 ? 's' : ''} toutes compétitions confondues, ${topOverall.name} trône au sommet du palmarès.`, logoOf(topOverall.name));
    }
    const topCdf = entries.filter(entry => entry.cdf > 0).sort((a, b) => b.cdf - a.cdf)[0];
    if (topCdf) {
        push('Coupe de France', `${topCdf.name} a soulevé la Coupe de France ${topCdf.cdf} fois. Un habitué du marbre.`, logoOf(topCdf.name));
    }
    const topLdc = entries.filter(entry => entry.ldc > 0).sort((a, b) => b.ldc - a.ldc)[0];
    if (topLdc) {
        push('Ligue des Champions', `${topLdc.name} compte ${topLdc.ldc} Ligue${topLdc.ldc > 1 ? 's' : ''} des Champions au palmarès.`, logoOf(topLdc.name));
    }
    if (typeof leagueDataStore !== 'undefined' && leagueDataStore[leagueId] && leagueDataStore[leagueId].teams) {
        const known = new Set(entries.map(entry => entry.name));
        const blank = Object.keys(leagueDataStore[leagueId].teams).filter(name => name !== 'BYE' && !known.has(name))[0];
        if (blank) {
            push('Palmarès', `${blank} n’a encore rien gagné, mais le vestiaire y croit très fort.`, logoOf(blank));
        }
    }
    return items;
}

function buildActuItems(leagueId) {
    const stats = computePlayerStats({ comp: leagueId, season: 'all', club: 'all' });
    const statsItems = [];
    const add = (title, text, logo) => statsItems.push({ title, text, logo: logo || '' });
    const attackers = stats.filter(player => player.position === 'ATT' && player.goals > 0)
        .sort((a, b) => b.goals - a.goals || b.assists - a.assists);
    const keepers = stats.filter(player => player.position === 'GB' && player.matches > 0)
        .sort((a, b) => b.saves - a.saves || b.saveRate - a.saveRate);
    const passers = stats.filter(player => player.position === 'ATT' && player.assists > 0)
        .sort((a, b) => b.assists - a.assists || b.goals - a.goals);
    if (attackers[0]) {
        const top = attackers[0];
        add(top.name, `${top.name} est élu meilleur joueur de la saison : ${top.goals} but${top.goals > 1 ? 's' : ''} en ${top.matches} match${top.matches > 1 ? 's' : ''} avec ${top.clubName}.`, top.clubLogo);
    }
    if (attackers[1]) {
        const second = attackers[1];
        add(second.name, `Le dauphin ${second.name} suit avec ${second.goals} but${second.goals > 1 ? 's' : ''} : la course au Soulier d’Or reste ouverte.`, second.clubLogo);
    }
    if (keepers[0]) {
        const keeper = keepers[0];
        add(keeper.name, `${keeper.name} est élu meilleur gardien de la saison : ${keeper.saves} arrêts et ${keeper.saveRate}% de tirs repoussés.`, keeper.clubLogo);
    }
    if (passers[0]) {
        const passer = passers[0];
        add(passer.name, `${passer.name} est le meilleur passeur avec ${passer.assists} passe${passer.assists > 1 ? 's' : ''} décisive${passer.assists > 1 ? 's' : ''}.`, passer.clubLogo);
    }
    const quiet = stats.filter(player => player.position === 'ATT' && player.matches >= 2 && player.goals === 0)
        .sort((a, b) => b.matches - a.matches)[0];
    if (quiet) {
        add(quiet.name, `${quiet.name} est élu joueur le plus nase : toujours 0 but après ${quiet.matches} matchs.`, quiet.clubLogo);
    }
    const randomize = list => list.map(value => ({ value, order: Math.random() })).sort((a, b) => a.order - b.order).map(entry => entry.value);
    const palmaresItems = buildPalmaresActuItems(leagueId);
    const lines = ACTU_RANDOM_LINES.map(line => ({ title: 'En bref', text: line, logo: '' }));
    return [
        ...randomize(statsItems).slice(0, 4),
        ...randomize(palmaresItems).slice(0, 2),
        ...randomize(lines).slice(0, 2)
    ].sort(() => Math.random() - 0.5);
}

function paintActuTicker(leagueId) {
    const state = ACTU_TICKERS[leagueId];
    const element = document.getElementById(`${leagueId}-actu-ticker`);
    if (!state || !element || !state.items.length || typeof element.querySelector !== 'function') return;
    const item = state.items[state.index % state.items.length];
    const logo = element.querySelector('.actu-ticker__logo');
    if (logo) {
        if (item.logo) { logo.src = item.logo; logo.style.display = ''; } else { logo.style.display = 'none'; }
    }
    const title = element.querySelector('.actu-ticker__title');
    const text = element.querySelector('.actu-ticker__text');
    if (title) title.textContent = item.title;
    if (text) text.textContent = item.text;
    const dots = element.querySelector('.actu-ticker__dots');
    if (dots) dots.textContent = `${state.index + 1} / ${state.items.length}`;
    element.classList.remove('is-flashing');
    void element.offsetWidth;
    element.classList.add('is-flashing');
}

function startActuTicker(leagueId) {
    if (!document.getElementById(`${leagueId}-actu-ticker`)) return;
    const state = ACTU_TICKERS[leagueId] || (ACTU_TICKERS[leagueId] = { items: [], index: 0, timer: null });
    if (state.timer) clearInterval(state.timer);
    state.items = buildActuItems(leagueId);
    state.index = 0;
    paintActuTicker(leagueId);
    state.timer = setInterval(() => {
        if (!state.items.length) return;
        const step = 1 + Math.floor(Math.random() * Math.max(1, state.items.length - 1));
        state.index = (state.index + step) % state.items.length;
        paintActuTicker(leagueId);
    }, 7000);
}

function refreshActuTickers() {
    ['l1', 'l2'].forEach(startActuTicker);
}

function initActuTickers() {
    refreshActuTickers();
}

initPlayersUI();
initActuTickers();

/* ==================== Régie publicitaire ==================== */
// Apours TV est la plateforme de télé fictive du championnat : le bouton
// de l'annonce renvoie une réponse d'ours, pas une vraie souscription.
function openApoursTvOffer() {
    showMessage('Apours TV : plateforme fictive. Aucun ours n’a été débité — ils n’ont pas de carte bancaire.', 4500);
}

// Le prix « 0 € / mois » du spot est cliquable : l'argent ne va pas plus loin
// qu'une banane, celle de Petitpottame.
function openApoursTvBanana() {
    showMessage('Apours TV : l’argent a été transféré dans « la banane de Petitpottame ». Aucun ours n’a été débité — la banane est blindée.', 5000);
}

/* ==================== Habillage 2026 (sceau, révélation, projecteur) ==================== */
/* =================================================================
   PELUCHE ÉLITE — HABILLAGE 2026
   Sceau, pastille de saison, révélation au défilement, projecteur.
   Aucune dépendance aux données : le site fonctionne sans ce bloc.
   ================================================================= */
(() => {
    'use strict';
    const doc = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    /* Progression de lecture */
    const progress = document.querySelector('.page-progress > i');
    if (progress) {
        let frame = 0;
        const paint = () => {
            frame = 0;
            const max = doc.scrollHeight - window.innerHeight;
            const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
            progress.style.transform = `scaleX(${ratio.toFixed(4)})`;
        };
        const requestPaint = () => { if (!frame) frame = window.requestAnimationFrame(paint); };
        window.addEventListener('scroll', requestPaint, { passive: true });
        window.addEventListener('resize', requestPaint, { passive: true });
        paint();
    }

    /* Filet de sécurité : logos absents ou indisponibles */
    const monogramLogo = clubMonogramDataUri;
    document.addEventListener('error', (event) => {
        const image = event.target;
        if (!(image instanceof HTMLImageElement) || image.dataset.logoFallback === '1') return;
        image.dataset.logoFallback = '1';
        const label = (image.alt || '').trim();
        const isClubLogo = image.classList.contains('team-logo') || image.classList.contains('logo-preview');
        image.classList.add('is-logo-fallback');
        if (isClubLogo && label) {
            image.classList.add('is-logo-monogram');
            image.src = monogramLogo(label);
        } else {
            image.src = 'embleme-peluche.svg';
        }
    }, true);

    /* Préchargement discret des visuels du carrousel */
    const warmCarouselImages = () => {
        document.querySelectorAll('.tab-content.active .carousel img').forEach((image) => {
            if (!image.getAttribute('src')) return;
            const warm = new Image();
            warm.decoding = 'async';
            warm.src = image.getAttribute('src');
        });
    };
    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(warmCarouselImages, { timeout: 2600 });
    } else {
        window.setTimeout(warmCarouselImages, 1200);
    }
    const warmAfterNavigation = (event) => {
        const link = event.target.closest ? event.target.closest('[data-tab-link]') : null;
        if (!link) return;
        window.setTimeout(warmCarouselImages, 180);
    };
    document.addEventListener('click', warmAfterNavigation, true);
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        warmAfterNavigation(event);
    }, true);

    /* Sceau et pastille de saison sur les héros */
    document.querySelectorAll('.carousel').forEach((carousel, index) => {
        if (carousel.querySelector('.hero-seal')) return;
        const live = document.createElement('span');
        live.className = 'hero-live';
        live.setAttribute('aria-hidden', 'true');
        live.innerHTML = '<i></i> Saison 2026';
        const seal = document.createElement('div');
        seal.className = 'hero-seal';
        seal.setAttribute('aria-hidden', 'true');
        seal.innerHTML = '<svg class="hero-seal__ring" viewBox="0 0 120 120" aria-hidden="true" focusable="false">'
            + '<defs><path id="hero-seal-path-' + index + '" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0"/></defs>'
            + '<text><textPath href="#hero-seal-path-' + index + '" startOffset="0">CHAMPIONNAT DES PELUCHES · ÉDITION 2026 · </textPath></text>'
            + '</svg><img src="embleme-peluche.svg" alt="" width="48" height="48" loading="lazy" decoding="async">';
        carousel.append(live, seal);
    });

    /* Révélation douce des blocs au défilement */
    const revealables = Array.from(document.querySelectorAll(
        '.tab-content .carousel, .tab-content .banner-coupe, .tab-content .joueurs-hero, .tab-content .pub-l1, .tab-content .pub-apours--compact, .pub-apours, .backcover'
    ));
    if (!reduceMotion && 'IntersectionObserver' in window && revealables.length) {
        doc.classList.add('ui-motion');
        revealables.forEach((element, index) => {
            element.classList.add('reveal');
            element.style.setProperty('--reveal-i', String(index % 6));
        });
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-in');
                observer.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
        revealables.forEach((element) => observer.observe(element));
        window.setTimeout(() => {
            revealables.forEach((element) => {
                const rect = element.getBoundingClientRect();
                if (rect.top < window.innerHeight && rect.bottom > 0) element.classList.add('is-in');
            });
        }, 1400);
    }

    /* Projecteur doré sur les feuillets et les cartes */
    if (canHover && !reduceMotion) {
        let spotFrame = 0;
        let spotTarget = null;
        let spotX = 0;
        let spotY = 0;
        const paintSpot = () => {
            spotFrame = 0;
            if (!spotTarget) return;
            spotTarget.style.setProperty('--mx', spotX.toFixed(1) + 'px');
            spotTarget.style.setProperty('--my', spotY.toFixed(1) + 'px');
        };
        document.addEventListener('pointermove', (event) => {
            const target = event.target.closest
                ? event.target.closest('.section:not(.action-buttons), .team-card, .record-card, .podium-club')
                : null;
            if (!target) return;
            const rect = target.getBoundingClientRect();
            spotTarget = target;
            spotX = event.clientX - rect.left;
            spotY = event.clientY - rect.top;
            if (!spotFrame) spotFrame = window.requestAnimationFrame(paintSpot);
        }, { passive: true });
    }
})();
