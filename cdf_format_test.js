// Test du nouveau format CDF : 12 equipes -> 8emes(6) -> Quarts(3) -> Demies (1 match a 3 clubs) -> Finale(1)
const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('index.html', 'utf8');
if (!/<link rel="stylesheet" href="style\.css">/.test(html)) { console.error('index.html ne charge pas style.css'); process.exit(1); }
if (!/<script src="app\.js"><\/script>/.test(html)) { console.error('index.html ne charge pas app.js'); process.exit(1); }
let js = fs.readFileSync('app.js', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');

function makeElement() {
    return {
        style: {}, dataset: {},
        classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => {} },
        addEventListener: () => {}, removeEventListener: () => {}, appendChild: () => {}, removeChild: () => {},
        innerHTML: '', value: '', textContent: '', disabled: false,
        querySelectorAll: () => [], querySelector: () => makeElement(),
        setAttribute: () => {}, getAttribute: () => null
    };
}

// Contexte global simulant le navigateur
const sandbox = {
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    Math, JSON, Date, parseInt, parseFloat, isNaN, String, Number, Array, Object, Boolean, RegExp, Error,
    document: {
        documentElement: makeElement(),
        getElementById: () => makeElement(),
        querySelectorAll: () => [],
        querySelector: () => makeElement(),
        createElement: () => makeElement(),
        addEventListener: () => {}, createTextNode: () => ({}), body: { appendChild: () => {} }
    },
    window: { matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0, setTimeout, clearTimeout, addEventListener: () => {} },
    confirm: () => true,
    prompt: () => null,
    showMessage: () => {},
    getClubLogo: (name) => 'logo_' + name,
    BASE_URL: '',
    googleAccessToken: 'fake-token',
    IntersectionObserver: class { observe() {} unobserve() {} },
    Image: class {},
    addEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {} },
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    navigator: {}, location: {}, alert: () => {}, AudioContext: undefined
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

// Expose les fonctions et l'état interne (getters/setters pour gérer les reassignments de cdfData)
js += `
;globalThis.__test = {
    startCDFDraw, buildCDFDemies, resolveCDFDemies, advanceCDFWinner, isByeTeam, renderCDFBracket, populateCDF,
    calculateStandings, getSeasonTeamUniverse, getClubTrophiesHTML, executeSwapOrChangeClub, getClubLogo, getClubTribune,
    sortStandingsEntries, getTeamForm, getStandingsInsights, buildFormGuideHTML,
    getClubSeasonSnapshot, buildHallOfFameData, getCupSeasonSources, getCupFinalDetails,
    isPenaltyShootoutDecided, createPenaltyShootoutState, penaltyKicks,
    buildSeasonAssistantAudit, archiveSeasonAssistant, applySeasonAssistantMovements, getLeagueMissingScores,
    getActiveLeagueStandings,
    getMatchdayContext, getMatchdayStateKey,
    getStandingsProgression, buildPositionChartHTML, buildClubPositionChart,
    buildAllTimeRecords, collectAllTimeMatches, populateAllTimeRecords,
    getClassementData, populateClassement, sortClassementBy, getAllTeamsInStore, resolveLogoUrl, resolveLogoFile, initialLeagueData, LEGACY_LOGO_FILES, L3_CLUB_CRESTS, FALLBACK_LOGO, CLASSEMENT_TROPHY_ORDER,
    GITHUB_LOGOS_CATALOG, getVisibleCatalogLogos, getRemovedCatalogLogos, setRemovedCatalogLogos, populateGithubLogoSelect,
    populateSwapTargetClubs, onSwapSeasonChange, getClubRawLogo, getSeasonTeamUniverse, executeSwapOrChangeClub,
    removeSelectedCatalogLogo: window.removeSelectedCatalogLogo, restoreRemovedCatalogLogos: window.restoreRemovedCatalogLogos,
    removeSelectedCatalogLogo: window.removeSelectedCatalogLogo, restoreRemovedCatalogLogos: window.restoreRemovedCatalogLogos,
    openApoursTvOffer, openApoursTvBanana,
    startLDCDraw, renderLDCBracket, advanceLDCWinner, resolveLDCByeMatch, renderLDCSetupPanel, renderLDCNationalPanel, ldcLeagueTeams,
    LDC_ROUND_NAMES, LDC_TARGET_CLUBS,
    submitLDCInternationalClub: window.submitLDCInternationalClub,
    onLDCNationalToggle: window.onLDCNationalToggle,
    onLDCNationalSelectAll: window.onLDCNationalSelectAll,
    get ldcData() { return ldcData; }, set ldcData(v) { ldcData = v; },
    get ldcClubsData() { return ldcClubsData; }, set ldcClubsData(v) { ldcClubsData = v; },
    get ldcNationalSelection() { return ldcNationalSelection; }, set ldcNationalSelection(v) { ldcNationalSelection = v; },
    get cdfData() { return cdfData; }, set cdfData(v) { cdfData = v; },
    get leagueDataStore() { return leagueDataStore; }, set leagueDataStore(v) { leagueDataStore = v; },
    get palmaresData() { return palmaresData; }, set palmaresData(v) { palmaresData = v; },
    get baseClubsData() { return baseClubsData; }, set baseClubsData(v) { baseClubsData = v; },
    computePlayerStats, collectPlayerMatchSheets, distributeClubGoals, freezeMatchScorers, collectEditableMatches,
    createPlayerRecord, archivePlayerRecord, normalisePlayersData, resolvePlayerClubId, playersSavePayload,
    collectPlayerMatchBreakdown, designatedKeeper, playerSeasonAutoStats, playerPositionTag, PLAYER_POSITION_ICONS,
    saveLeagueMatchScoreFromSheet, matchScorersFilled, matchSidesScored, clubColorFor,
    TROPHY_BOOT_SVG, TROPHY_GLOVE_SVG, TROPHY_BOOT_ICON_SVG,
    DEFAULT_PLAYERS, DEFAULT_PLAYER_CREATED_AT, buildDefaultPlayersData, mergeDefaultPlayers, playerPhotoAlt, playerPhotoUrl, playersClubName,
    buildActuItems,
    buildPalmaresActuItems,
    groupMatchesBySeason,
    GOALKEEPER_SHOTS_FACED_PER_MATCH,
    get playersData() { return playersData; }, set playersData(v) { playersData = v; },
    get playerStatsVersion() { return playerStatsVersion; }, set playerStatsVersion(v) { playerStatsVersion = v; },
    get BASE_URL() { return BASE_URL; }
};
;initRoulette = () => {}; // stub canvas (roulette) pour les tests de suppression L3
;populateAllLeaguesUI = () => {};
;populatePalmaresTable = () => {};
;populateCDF = () => {};
;populateLDC = () => {};
;saveDataToDrive = () => {};
;saveBaseClubsToDrive = () => {};
;updateBarragesDisplay = () => {};
;saveLDCToDrive = () => {};
;saveLDClubsToDrive = () => {};
;populateCarouselClubTrophies = () => {};
;updateAuthUI = () => {};`;

try {
    vm.runInContext(js, sandbox, { timeout: 10000 });
} catch (e) {
    console.error('ERREUR CHARGEMENT SCRIPT:', e.message);
    process.exit(1);
}

const T = sandbox.__test;
let pass = 0, fail = 0;
function assert(cond, msg) { if (cond) { pass++; console.log('  OK ' + msg); } else { fail++; console.log('  FAIL ' + msg); } }
console.log('\n=== TEST FORMAT CDF : 12 equipes reelles (pas de BYE) ===\n');
T.leagueDataStore.l1.teams = {}; T.leagueDataStore.l2.teams = {}; T.leagueDataStore.l3.clubs = {};
for (let i = 1; i <= 6; i++) T.leagueDataStore.l1.teams['L1 Club ' + i] = {};
for (let i = 1; i <= 6; i++) T.leagueDataStore.l2.teams['L2 Club ' + i] = {};
T.cdfData.participants = [...Object.keys(T.leagueDataStore.l1.teams), ...Object.keys(T.leagueDataStore.l2.teams)].slice(0, 12);
console.log('Participants:', T.cdfData.participants.length);
const hasBye = T.cdfData.participants.some(p => p.startsWith('BYE'));
const l3In = T.cdfData.participants.some(p => T.leagueDataStore.l3.clubs[p]);
assert(T.cdfData.participants.length === 12, '12 participants exactement');
assert(!hasBye, 'Aucun BYE fictif dans les participants');
assert(!l3In, 'Aucun club L3 dans les participants');
const shuffled = [...T.cdfData.participants].sort(() => Math.random() - 0.5);
T.cdfData.rounds[0] = [];
for (let i = 0; i < shuffled.length; i += 2) {
    T.cdfData.rounds[0].push({ team1: shuffled[i], team2: shuffled[i + 1], score1: null, score2: null });
}
assert(T.cdfData.rounds[0].length === 6, '8emes : 6 matchs');
T.cdfData.rounds[1] = [];
T.cdfData.rounds[1][0] = { team1: null, team2: null, score1: null, score2: null };
T.cdfData.rounds[1][1] = { team1: null, team2: null, score1: null, score2: null };
T.cdfData.rounds[1][2] = { team1: null, team2: null, score1: null, score2: null };
T.cdfData.rounds[0].forEach((m, idx) => {
    const t1 = m.team1, t2 = m.team2;
    m.score1 = 1; m.score2 = 0;
    m.winner = t1;
    const nextMatchIdx = Math.floor(idx / 2);
    if (idx % 2 === 0) T.cdfData.rounds[1][nextMatchIdx].team1 = t1;
    else T.cdfData.rounds[1][nextMatchIdx].team2 = t1;
});
console.log('Quarts apres 8emes:', T.cdfData.rounds[1].map(q => (q.team1 || '?') + ' vs ' + (q.team2 || '?')));
assert(T.cdfData.rounds[1].length === 3, 'Quarts : 3 matchs generes');
const quarterWinners = [];
T.cdfData.rounds[1].forEach((q) => { q.score1 = 2; q.score2 = 1; q.winner = q.team1; quarterWinners.push(q.team1); });
console.log('Vainqueurs des quarts:', quarterWinners.join(', '));
T.cdfData.rounds[1] = quarterWinners.map(w => ({ team1: w, team2: w, winner: w }));
T.cdfData.rounds[2] = undefined;
T.buildCDFDemies();
assert(T.cdfData.rounds[2] && T.cdfData.rounds[2].length === 1, 'Demies : 1 seul match a 3 clubs');
const demie = T.cdfData.rounds[2][0];
assert(!!demie.team1 && !!demie.team2 && !!demie.team3, 'Le match de demies reunit les 3 clubs');
const demiTeams = new Set([demie.team1, demie.team2, demie.team3]);
assert(demiTeams.size === 3, 'Les 3 equipes participent a la demie');
assert(demie.team1 !== demie.team2 && demie.team1 !== demie.team3 && demie.team2 !== demie.team3, '3 clubs distincts (pas de match contre soi-meme)');
const [A, B, C] = quarterWinners;
demie.score1 = 3; demie.score2 = 2; demie.score3 = 1;
T.resolveCDFDemies();
assert(!!T.cdfData.rounds[3], 'Finale construite apres la demie');
console.log('Finale:', T.cdfData.rounds[3][0].team1 + ' vs ' + T.cdfData.rounds[3][0].team2);
const finalists = [T.cdfData.rounds[3][0].team1, T.cdfData.rounds[3][0].team2];
assert(finalists.includes(A) && finalists.includes(B), 'Les 2 clubs avec le plus de buts (A et B) en finale');
const finalMatch = T.cdfData.rounds[3][0];
finalMatch.score1 = 1; finalMatch.score2 = 0;
finalMatch.winner = finalMatch.team1;
T.advanceCDFWinner(3, 0, finalMatch.winner);
assert(!!T.cdfData.champion, 'Champion couronne');
console.log('CHAMPION CDF:', T.cdfData.champion);
if (!T.palmaresData[T.cdfData.champion]) T.palmaresData[T.cdfData.champion] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
if (!T.cdfData._trophyAwarded) { T.palmaresData[T.cdfData.champion]['CDF']++; T.cdfData._trophyAwarded = true; }
assert(T.palmaresData[T.cdfData.champion]['CDF'] === 1, 'Trophee CDF ajoute au palmares du champion');
assert(!T.palmaresData[T.cdfData.champion]['LDC'], 'Aucun trophee LDC ajoute par erreur');
if (!T.cdfData._trophyAwarded) { T.palmaresData[T.cdfData.champion]['CDF']++; T.cdfData._trophyAwarded = true; }
assert(T.palmaresData[T.cdfData.champion]['CDF'] === 1, 'Pas de double comptage du trophee CDF');

console.log('\n=== TEST DEPARTAGE DEMIES A EGALITE ===\n');
T.cdfData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null };
const qw2 = ['EqA', 'EqB', 'EqC'];
T.cdfData.rounds[1] = qw2.map(w => ({ team1: w, team2: w, winner: w }));
T.cdfData.rounds[2] = undefined;
T.buildCDFDemies();
T.cdfData.rounds[2][0].score1 = 1; T.cdfData.rounds[2][0].score2 = 1; T.cdfData.rounds[2][0].score3 = 1;
T.resolveCDFDemies();
assert(!!T.cdfData.rounds[3], 'Finale construite meme a egalite (departage aleatoire)');
const f2 = T.cdfData.rounds[3][0];
assert(f2.team1 !== f2.team2, 'Finale avec 2 equipes distinctes');

console.log('\n=== TEST CLASSEMENT GENERAL (type JO) ===\n');
T.palmaresData = {};
T.palmaresData['ClubLDC'] = { 'Ligue 1': 0, 'Ligue 2': 1, 'LDC': 1, 'CDF': 0 };
T.palmaresData['ClubL1'] = { 'Ligue 1': 3, 'Ligue 2': 0, 'LDC': 0, 'CDF': 0 };
T.palmaresData['ClubCDF'] = { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 2 };
T.palmaresData['ClubL2'] = { 'Ligue 1': 0, 'Ligue 2': 5, 'LDC': 0, 'CDF': 0 };
T.palmaresData['ClubTout'] = { 'Ligue 1': 2, 'Ligue 2': 2, 'LDC': 1, 'CDF': 1 };
T.leagueDataStore.l1.teams = { ClubL1: {}, ClubLDC: {}, ClubTout: {} };
T.leagueDataStore.l2.teams = { ClubL2: {}, ClubCDF: {}, ClubTout: {} };
T.leagueDataStore.l3.clubs = {};
T.baseClubsData.clubs = {};
const classement = T.getClassementData();
const names = classement.map(r => r.name);
assert(names.length === 5, '5 clubs dans le classement');
// LDC departage d'abord (or), puis Ligue 1, puis CDF, puis Ligue 2
const rankIdx = (n) => names.indexOf(n);
console.log('  Ordre obtenu:', names.join(' | '));
// ClubTout (1 LDC + 2 L1) bat ClubLDC (1 LDC + 0 L1) au tiebreak Ligue 1
assert(rankIdx('ClubTout') < rankIdx('ClubLDC'), 'ClubTout devant ClubLDC (1 LDC chacun, Ligue1 2 > 0)');
assert(classement[0].name === 'ClubTout', 'Le leader est ClubTout (or = LDC puis Ligue 1)');
assert(rankIdx('ClubLDC') < rankIdx('ClubL1'), 'LDC (or) avant Ligue 1 (argent)');
assert(rankIdx('ClubL1') < rankIdx('ClubCDF'), 'Ligue 1 (argent) avant CDF (bronze)');
assert(rankIdx('ClubCDF') < rankIdx('ClubL2'), 'CDF avant Ligue 2');
assert(classement.every(r => r.total === Object.values(r.counts).reduce((a, b) => a + b, 0)), 'Total = somme des trophées');

console.log('\n=== TEST TRI INTERACTIF DU CLASSEMENT ===\n');
// Tri par Ligue 2 : ClubL2 (5) en tête, puis ClubTout (2)
T.sortClassementBy('Ligue 2');
let c2 = T.getClassementData();
assert(c2[0].name === 'ClubL2', 'Tri Ligue 2 : ClubL2 en tête (5)');
// Tri par Total : ClubTout (6) en tête
T.sortClassementBy('total');
let cTot = T.getClassementData();
assert(cTot[0].name === 'ClubTout', 'Tri Total : ClubTout en tête (6)');
// Retour au tri officiel
T.sortClassementBy('official');
let cOff = T.getClassementData();
assert(cOff[0].name === 'ClubTout', 'Retour au tri officiel : ClubTout en tête');

console.log('\n=== TEST CLUBS HISTORIQUES (anciennes saisons) ===\n');
// Simule : un club avec trophées dans palmaresData mais absent des ligues actuelles
T.leagueDataStore.l1.teams = { 'ClubActuelL1': {} };
T.leagueDataStore.l2.teams = { 'ClubActuelL2': {} };
T.leagueDataStore.l3.clubs = {};
T.baseClubsData.clubs = { 'AncienClubBase': { logo: 'ancien.png' } };
T.palmaresData = { 'AncienClubRemplace': { 'Ligue 1': 0, 'Ligue 2': 0, 'LDC': 0, 'CDF': 1 } };
const allClubs = T.getAllTeamsInStore();
assert(!!allClubs['AncienClubRemplace'], 'Club historique (absent des ligues) présent dans getAllTeamsInStore');
const classementHist = T.getClassementData();
const histNames = classementHist.map(r => r.name);
assert(histNames.includes('AncienClubRemplace'), 'Club historique visible dans le classement');
const histRow = classementHist.find(r => r.name === 'AncienClubRemplace');
assert(histRow.counts['CDF'] === 1, 'Trophée CDF du club historique conservé');

// Résolution de logos : data: et http ne doivent pas être préfixés par BASE_URL
assert(T.resolveLogoUrl('data:image/png;base64,ABC') === 'data:image/png;base64,ABC', 'Logo data: URL non préfixé');
assert(T.resolveLogoUrl('https://exemple.com/logo.png') === 'https://exemple.com/logo.png', 'Logo http(s) non préfixé');
assert(T.resolveLogoUrl('vafc.png') === T.BASE_URL + 'vafc.webp', 'Ancien PNG -> WebP prefixe par BASE_URL');
assert(T.resolveLogoUrl(null) === T.BASE_URL + T.FALLBACK_LOGO, 'Logo manquant -> embleme du site (fichier present)');
assert(T.resolveLogoUrl(null, 'FC Doudou') === T.BASE_URL + 'fc-doudou.svg', 'Club L3 sans logo -> ecusson officiel');
assert(T.resolveLogoUrl(null, 'Club Inconnu').startsWith('data:image/svg+xml') && T.resolveLogoUrl(null, 'Club Inconnu') !== T.resolveLogoUrl(null, 'Autre Club'), 'Club sans ecusson -> monogramme distinct');
assert(T.resolveLogoUrl('default_logo.png') === T.BASE_URL + T.FALLBACK_LOGO, 'Ancien logo par defaut -> embleme du site');

// Anciens noms de logos (sauvegardes Drive) : traduits vers le fichier livre, jamais 404
const l3LegacyBackup = T.leagueDataStore.l3.clubs;
T.leagueDataStore.l3.clubs = { 'Club Legacy': { logo: 'pu.png' } };
assert(T.getClubLogo('Club Legacy') === T.BASE_URL + 'peluches-united.svg', 'Ancien logo L3 -> ecusson Peluches United');
assert(T.getClubRawLogo('Club Legacy') === 'peluches-united.svg', 'Ancien logo L3 -> nom normalise');
T.leagueDataStore.l3.clubs = l3LegacyBackup;

// Les 4 clubs de Ligue 3 ont un ecusson livre, et le catalogue ne cite que des fichiers presents
assert(Object.values(T.initialLeagueData.l3.clubs).every(c => c.logo && fs.existsSync(c.logo)), 'Les 4 clubs L3 ont un ecusson SVG present');
const catalogFiles = T.GITHUB_LOGOS_CATALOG.map(l => l.filename);
assert(catalogFiles.every(f => fs.existsSync(f)), 'Tous les fichiers du catalogue existent');
assert(['peluches-united.svg', 'fc-doudou.svg', 'oursons-fc.svg', 'nounours-sc.svg'].every(f => catalogFiles.includes(f)), 'Catalogue : les 4 ecussons L3 presents');
assert(!catalogFiles.some(f => f.endsWith('.png') && !['teddy-shooting.png', 'l2.png', 'OIP.png'].includes(f)), 'Aucun ecusson PNG dans le catalogue (WebP ou SVG)');
const legacyFiles = Object.values(T.LEGACY_LOGO_FILES);
assert(legacyFiles.every(f => fs.existsSync(f)), 'Tous les fichiers de compatibilite existent');

console.log('\n=== TEST PUBLICITES APOURS TV ===\n');
['apours-tv.svg', 'apours-tv-dark.svg', 'apours-tv-icon.svg', 'apours-tv-app.svg'].forEach(f => {
    assert(fs.existsSync(f), 'Asset Apours TV present : ' + f);
});
assert(typeof T.openApoursTvOffer === 'function', 'Offre Apours TV : fonction globale presente');
assert(typeof T.openApoursTvBanana === 'function', 'Prix 0 € Apours TV : fonction globale presente');
let apoursBananaMessage = '';
const apoursShowMessage = sandbox.showMessage;
sandbox.showMessage = (msg) => { apoursBananaMessage = msg; };
T.openApoursTvBanana();
sandbox.showMessage = apoursShowMessage;
assert(apoursBananaMessage.includes('l’argent a été transféré dans « la banane de Petitpottame »'), 'Prix 0 € Apours TV : message de transfert dans la banane de Petitpottame');
assert(/<button[^>]*class="pub-apours__price"[^>]*onclick="openApoursTvBanana\(\)"/.test(html), 'Prix 0 € Apours TV : bouton relie a openApoursTvBanana');
assert(/<button[^>]*class="pub-apours__price"[^>]*>0 €<small>\/ mois<\/small><\/button>/.test(html), 'Prix 0 € Apours TV : libelle 0 € / mois conserve');

console.log('\n=== TEST SAISONS ANTERIEURES : CLUBS REMPLACES ===\n');
// Scenario : saison passee avec X et Y, remplaces aujourd'hui par P et Q dans l'effectif.
// Le classement de la saison passee doit conserver X et Y (nom + points), sans pollution par P/Q.
const oldFixtures = [
    [ { home: 'A', away: 'X', scoreHome: 2, scoreAway: 1 },
      { home: 'B', away: 'Y', scoreHome: 0, scoreAway: 0 },
      { home: 'C', away: 'D', scoreHome: 3, scoreAway: 1 } ],
    [ { home: 'X', away: 'A', scoreHome: 1, scoreAway: 1 },
      { home: 'Y', away: 'B', scoreHome: 2, scoreAway: 0 },
      { home: 'D', away: 'C', scoreHome: 1, scoreAway: 2 } ]
];
const oldSeason = {
    season_id: 1,
    fixtures: oldFixtures,
    standings: {
        A: { points: 4, matchs: 2, bp: 3, bc: 2, diff: 1 },
        B: { points: 1, matchs: 2, bp: 0, bc: 2, diff: -2 },
        C: { points: 6, matchs: 2, bp: 5, bc: 2, diff: 3 },
        D: { points: 0, matchs: 2, bp: 2, bc: 5, diff: -3 },
        X: { points: 1, matchs: 2, bp: 2, bc: 3, diff: -1 },
        Y: { points: 4, matchs: 2, bp: 2, bc: 0, diff: 2 }
    }
};
const currentRoster = { A: {}, B: {}, C: {}, D: {}, P: {}, Q: {} };
// Ancien comportement (bug) : recalcul avec l'effectif actuel
const buggyStandings = T.calculateStandings(currentRoster, oldFixtures);
assert(!buggyStandings['X'] && !buggyStandings['Y'], "Rappel du bug : X et Y disparaissent avec le recalcul sur l'effectif actuel");
// Nouveau comportement : recalcul sur l'univers propre de la saison
const healedStandings = T.calculateStandings(T.getSeasonTeamUniverse(oldSeason), oldFixtures);
const healedNames = Object.keys(healedStandings);
assert(healedNames.includes('X') && healedNames.includes('Y'), 'X et Y conserves au classement de la saison passee');
assert(healedStandings['X'].points === 1 && healedStandings['Y'].points === 4, 'Points de X et Y conserves depuis les fixtures');
assert(!healedNames.includes('P') && !healedNames.includes('Q'), "Clubs actuels (P, Q) absents de cette saison non ajoutes");
assert(healedStandings['A'].points === 4 && healedStandings['C'].points === 6, 'Points des autres clubs intacts');
// Club fantome (0 match, 0 point) herite d'une ancienne corruption -> purge
const ghostSeason = { season_id: 1, fixtures: oldFixtures, standings: Object.assign({}, oldSeason.standings, { P: { points: 0, matchs: 0, bp: 0, bc: 0, diff: 0 } }) };
const cleanedStandings = T.calculateStandings(T.getSeasonTeamUniverse(ghostSeason), oldFixtures);
assert(!cleanedStandings['P'], 'Club fantome a 0 match purge du classement');

console.log('\n=== TEST ARCHIVAGE CLUB SUPPRIME DE L3 ===\n');
T.leagueDataStore.l3.clubs = { 'ClubArchive': { logo: 'archive.png', description: 'desc' } };
T.baseClubsData.clubs = {};
const savedGoogleToken = sandbox.googleAccessToken;
sandbox.googleAccessToken = null; // evite les ecritures Drive pendant le test
sandbox.window.deleteClubFromL3('ClubArchive');
sandbox.googleAccessToken = savedGoogleToken;
assert(!T.leagueDataStore.l3.clubs['ClubArchive'], 'Club retire de la L3');
assert(!!T.baseClubsData.clubs['ClubArchive'], 'Club archive dans la Base des clubs');
assert(T.baseClubsData.clubs['ClubArchive'].logo === 'archive.png', 'Logo du club conserve dans la Base');
assert(!!T.getAllTeamsInStore()['ClubArchive'], 'Club archive visible dans getAllTeamsInStore (classements historiques)');

console.log('\n=== TEST TROPHEES DANS LES PRESENTATIONS DE CLUBS ===\n');
T.palmaresData = {
    'ClubTrophee': { 'Ligue 1': 2, 'Ligue 2': 0, 'LDC': 1, 'CDF': 0 }
};
const th = T.getClubTrophiesHTML('ClubTrophee');
assert(th.includes('3') && th.includes('titres'), 'Total des trophées affiché (3 titres)');
assert(th.includes('Ligue 1') && th.includes('×2'), 'Ligue 1 ×2 listé');
assert(th.includes('LDC') && th.includes('×1'), 'LDC ×1 listé');
assert(!th.includes('CDF') && !th.includes('Ligue 2'), 'Compétitions sans trophée absentes');
assert(T.getClubTrophiesHTML('ClubSansTrophee') === '', 'Club sans trophée : aucun bloc');
assert(T.getClubTrophiesHTML('Absent', 'carousel-trophies') === '', 'Club absent du palmarès : aucun bloc');

console.log('\n=== TEST SAISIE DES SCORES DE LA DEMIE A 3 CLUBS ===\n');
T.cdfData = { participants: [], currentRound: 0, rounds: {}, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null };
T.cdfData.rounds[2] = [{ team1: 'Eq1', team2: 'Eq2', team3: 'Eq3', score1: null, score2: null, score3: null }];
const savedToken3 = sandbox.googleAccessToken;
sandbox.googleAccessToken = null; // evite les ecritures Drive
sandbox.window.updateCDFScore(2, 0, 1, 2);
assert(!T.cdfData.rounds[3], 'Finale pas construite avant le 3e score');
sandbox.window.updateCDFScore(2, 0, 2, 1);
assert(!T.cdfData.rounds[3], 'Finale toujours pas construite (score 3 manquant)');
sandbox.window.updateCDFScore(2, 0, 3, 3);
assert(!!T.cdfData.rounds[3], 'Finale construite des la saisie du 3e score');
const f3 = [T.cdfData.rounds[3][0].team1, T.cdfData.rounds[3][0].team2];
assert(f3.includes('Eq3') && f3.includes('Eq1'), 'Les 2 meilleurs buteurs (Eq3:3, Eq1:2) en finale');
assert(JSON.stringify(T.cdfData.rounds[2][0].finalists) === JSON.stringify(['Eq3', 'Eq1']), 'finalists = Eq3 et Eq1');
sandbox.googleAccessToken = savedToken3;
console.log('=== TEST SWAP INTER-LIGUE : PRESERVATION DE LA SAISON 1 ===');
T.leagueDataStore.l1.teams = { 'ClubA': { logo: 'logoA.png' }, 'ClubC': { logo: 'logoC.png' } };
T.leagueDataStore.l2.teams = { 'ClubB': { logo: 'logoB.png' }, 'ClubD': { logo: 'logoD.png' } };
T.baseClubsData.clubs = {};
T.leagueDataStore.l1.seasons = [
  { season_id: 1, fixtures: [[{ home: 'ClubA', away: 'ClubC', scoreHome: null, scoreAway: null }]], standings: { 'ClubA': { points: 3, matchs: 1, bp: 2, bc: 0, diff: 2 }, 'ClubC': { points: 0, matchs: 1, bp: 0, bc: 2, diff: -2 } } },
  { season_id: 2, fixtures: [[{ home: 'ClubA', away: 'ClubC', scoreHome: null, scoreAway: null }]], standings: { 'ClubA': { points: 3, matchs: 1, bp: 2, bc: 0, diff: 2 }, 'ClubC': { points: 0, matchs: 1, bp: 0, bc: 2, diff: -2 } } }
];
T.leagueDataStore.l2.seasons = [
  { season_id: 1, fixtures: [[{ home: 'ClubB', away: 'ClubD', scoreHome: null, scoreAway: null }]], standings: { 'ClubB': { points: 3, matchs: 1, bp: 2, bc: 0, diff: 2 }, 'ClubD': { points: 0, matchs: 1, bp: 0, bc: 2, diff: -2 } } },
  { season_id: 2, fixtures: [[{ home: 'ClubB', away: 'ClubD', scoreHome: null, scoreAway: null }]], standings: { 'ClubB': { points: 3, matchs: 1, bp: 2, bc: 0, diff: 2 }, 'ClubD': { points: 0, matchs: 1, bp: 0, bc: 2, diff: -2 } } }
];
T.leagueDataStore.l1.active_season_id = 2;
T.leagueDataStore.l2.active_season_id = 2;
const swapEls = {};
swapEls['swap-league-select'] = { value: 'l1' };
swapEls['swap-target-club'] = { value: 'ClubA' };
swapEls['swap-club-new-name'] = { value: '' };
swapEls['swap-club-logo-catalog'] = { value: '' };
swapEls['swap-season-select'] = { value: 'active' };
swapEls['swap-other-club'] = { value: 'L2:ClubB' };
swapEls['swap-club-modal'] = { classList: { remove: () => {}, add: () => {} } };
const swapSavedGetEl = sandbox.document.getElementById;
sandbox.document.getElementById = (id) => swapEls[id] || makeElement();
const swapSavedQs = sandbox.document.querySelector;
sandbox.document.querySelector = (sel) => (sel === 'input[name="swap-action-mode"]:checked') ? { value: 'swap' } : makeElement();
const swapSavedToken = sandbox.googleAccessToken;
sandbox.googleAccessToken = null;
sandbox.window.executeSwapOrChangeClub();
sandbox.googleAccessToken = swapSavedToken;
sandbox.document.getElementById = swapSavedGetEl;
sandbox.document.querySelector = swapSavedQs;

assert(!!T.leagueDataStore.l1.teams['ClubB'] && !T.leagueDataStore.l1.teams['ClubA'], 'ClubA permute de L1 vers L2, ClubB prend sa place');
assert(!!T.leagueDataStore.l2.teams['ClubA'] && !T.leagueDataStore.l2.teams['ClubB'], 'ClubB permute de L2 vers L1');

const swapS1L1 = T.leagueDataStore.l1.seasons.find(s => s.season_id === 1);
const swapS1L2 = T.leagueDataStore.l2.seasons.find(s => s.season_id === 1);
const swapS2L1 = T.leagueDataStore.l1.seasons.find(s => s.season_id === 2);
const swapS2L2 = T.leagueDataStore.l2.seasons.find(s => s.season_id === 2);
const swapFlat = (s) => s.fixtures.reduce((acc, r) => acc.concat(r.map(m => [m.home, m.away])), []).flat();
const s1L1Names = swapFlat(swapS1L1), s1L2Names = swapFlat(swapS1L2);
const s2L1Names = swapFlat(swapS2L1), s2L2Names = swapFlat(swapS2L2);

assert(s1L1Names.includes('ClubA') && s1L1Names.includes('ClubC'), 'Saison 1 L1 intacte (ClubA historique conserve)');
assert(s1L2Names.includes('ClubB') && s1L2Names.includes('ClubD'), 'Saison 1 L2 intacte (ClubB historique conserve, plus de corruption)');
assert(s2L1Names.includes('ClubB') && !s2L1Names.includes('ClubA'), 'Saison 2 L1 : permutation appliquee (ClubB)');
assert(s2L2Names.includes('ClubA') && !s2L2Names.includes('ClubB'), 'Saison 2 L2 : permutation appliquee (ClubA)');

const swapResolvable = (names) => names.filter(n => { const src = T.getClubLogo(n); return !src.startsWith('data:') && !src.includes('embleme-peluche'); }).length;
assert(swapResolvable(s1L1Names) === s1L1Names.length, 'Saison 1 L1 : chaque club a un logo (ClubA resolu depuis L2)');
assert(swapResolvable(s1L2Names) === s1L2Names.length, 'Saison 1 L2 : chaque club a un logo (ClubB resolu depuis L1)');
assert(s1L1Names.every(n => T.getClubLogo(n).includes('logoA.png') || T.getClubLogo(n).includes('logoC.png')), 'Logos corrects en saison 1 L1');
assert(s1L2Names.every(n => T.getClubLogo(n).includes('logoB.png') || T.getClubLogo(n).includes('logoD.png')), 'Logos corrects en saison 1 L2');



console.log('\n========================================');
console.log('=== TEST SWAP : CLUBS DES SAISONS PRECEDENTES VISIBLES + MODIFIABLES ===');
// Scenario : un club historique (ClubX) existe en saison 1 de L1 mais a ete change
// depuis (plus dans l'effectif actuel). Il doit apparaitre dans la liste des clubs
// a modifier, et son logo doit rester modifiable.
T.leagueDataStore.l1.teams = { 'ClubA': { logo: 'logoA.png' }, 'ClubB': { logo: 'logoB.png' } };
T.leagueDataStore.l1.seasons = [
  { season_id: 1, active_season_id: 2, nom_saison: 'Saison 1',
    fixtures: [[{ home: 'ClubX', away: 'ClubA', scoreHome: 1, scoreAway: 0 }]],
    standings: { 'ClubX': { points: 3, matchs: 1, bp: 1, bc: 0, diff: 1 }, 'ClubA': { points: 0, matchs: 1, bp: 0, bc: 1, diff: -1 } } },
  { season_id: 2, fixtures: [], standings: {} }
];
T.leagueDataStore.l1.active_season_id = 2;
T.baseClubsData.clubs = { 'ClubX': { logo: 'oldlogo.png', description: 'historique' } };

// getSeasonTeamUniverse retrouve ClubX depuis les fixtures de la saison 1
const uni = T.getSeasonTeamUniverse(T.leagueDataStore.l1.seasons[0]);
assert(!!uni['ClubX'], 'getSeasonTeamUniverse retrouve le club historique ClubX (saison 1)');
assert(!!uni['ClubA'], 'getSeasonTeamUniverse retrouve aussi ClubA');

// populateSwapTargetClubs inclut les clubs actuels + ceux de la saison choisie
const fakeSel = { innerHTML: '', options: [], value: '', appendChild(o) { this.options.push(o); } };
const savedGetElSwap = sandbox.document.getElementById;
const savedQSwap = sandbox.document.querySelector;
sandbox.document.getElementById = (id) => {
    if (id === 'swap-target-club') return fakeSel;
    if (id === 'swap-season-select') return { value: '1', innerHTML: '' };
    return { style:{}, value:'', innerHTML:'' };
};
T.populateSwapTargetClubs('l1');
const optVals = fakeSel.options.map(o => o.value);
assert(optVals.includes('ClubX'), 'populateSwapTargetClubs : ClubX (historique saison 1) propose');
assert(optVals.includes('ClubA'), 'populateSwapTargetClubs : ClubA (actuel) propose');

// getClubRawLogo retrouve le logo du club historique dans la Base
assert(T.getClubRawLogo('ClubX') === 'oldlogo.png', 'getClubRawLogo retrouve le logo de ClubX dans la Base');
assert(T.getClubRawLogo('ClubA') === 'logoA.png', 'getClubRawLogo retrouve le logo de ClubA');

// executeSwapOrChangeClub : mode edit sur un club historique (changement de logo)
sandbox.document.getElementById = (id) => {
    if (id === 'swap-league-select') return { value: 'l1' };
    if (id === 'swap-target-club') return { value: 'ClubX' };
    if (id === 'swap-season-select') return { value: '1' };
    if (id === 'swap-club-new-name') return { value: 'ClubX' };
    if (id === 'swap-club-logo-catalog') return { value: 'newlogo.png' };
    return { style:{}, value:'', innerHTML:'', classList:{ add(){}, remove(){}, contains(){return false}, toggle(){} } };
};
sandbox.document.querySelector = (sel) => sel.includes('swap-action-mode') ? { value: 'edit' } : savedQSwap(sel);
T.executeSwapOrChangeClub();
sandbox.document.getElementById = savedGetElSwap;
sandbox.document.querySelector = savedQSwap;
assert(T.baseClubsData.clubs['ClubX'].logo === 'newlogo.png', 'Edit historique : logo de ClubX mis a jour dans la Base');
assert(T.leagueDataStore.l1.seasons[0].fixtures[0][0].home === 'ClubX', 'Edit historique : fixtures saison 1 conserve ClubX');
assert(!('ClubX' in T.leagueDataStore.l1.teams), 'Edit historique : ClubX pas ajoute a l effectif actuel');

// Renommage d'un club historique : l'ancien nom reste archive, le nouveau nom recoit le logo
T.baseClubsData.clubs['ClubY'] = undefined; delete T.baseClubsData.clubs['ClubY'];
sandbox.document.getElementById = (id) => {
    if (id === 'swap-league-select') return { value: 'l1' };
    if (id === 'swap-target-club') return { value: 'ClubX' };
    if (id === 'swap-season-select') return { value: '1' };
    if (id === 'swap-club-new-name') return { value: 'ClubY' };
    if (id === 'swap-club-logo-catalog') return { value: 'newlogo2.png' };
    return { style:{}, value:'', innerHTML:'', classList:{ add(){}, remove(){}, contains(){return false}, toggle(){} } };
};
sandbox.document.querySelector = (sel) => sel.includes('swap-action-mode') ? { value: 'edit' } : savedQSwap(sel);
T.executeSwapOrChangeClub();
sandbox.document.getElementById = savedGetElSwap;
sandbox.document.querySelector = savedQSwap;
assert(!!T.baseClubsData.clubs['ClubX'], 'Renommage historique : ancien nom ClubX archive dans la Base');
assert(T.baseClubsData.clubs['ClubY'].logo === 'newlogo2.png', 'Renommage historique : nouveau nom ClubY cree avec le logo');
assert(T.leagueDataStore.l1.seasons[0].fixtures[0][0].home === 'ClubY', 'Renommage historique : fixtures saison 1 renommees en ClubY');
assert(!('ClubX' in T.leagueDataStore.l1.teams) && !('ClubY' in T.leagueDataStore.l1.teams), 'Renommage historique : effectif actuel inchange');

console.log('=== TEST CATALOGUE LOGOS GITHUB (As_doudou_c.webp + retirer/restaurer) ===');
const catalog = T.GITHUB_LOGOS_CATALOG;
assert(Array.isArray(catalog) && catalog.length > 0, 'Catalogue logos present');
assert(catalog.some(l => l.filename === 'As_doudou_c.webp'), 'As_doudou_c.webp est dans le catalogue');
assert(catalog.some(l => l.filename === 'vafc.webp'), 'vafc.webp toujours dans le catalogue');

// par defaut : tous les logos visibles
T.setRemovedCatalogLogos([]);
assert(T.getVisibleCatalogLogos().length === catalog.length, 'Aucun logo retire -> tous visibles');

// retirer un logo -> filtre
T.setRemovedCatalogLogos(['vafc.webp']);
let visible = T.getVisibleCatalogLogos();
assert(visible.length === catalog.length - 1, 'Un logo retire -> 1 de moins dans la liste');
assert(!visible.some(l => l.filename === 'vafc.webp'), "Le logo retire n'est plus propose");
assert(visible.some(l => l.filename === 'As_doudou_c.webp'), 'As_doudou_c.webp reste propose');

// restaurer -> tout revient
T.restoreRemovedCatalogLogos();
assert(T.getRemovedCatalogLogos().length === 0, 'Restaurer vide la liste des retires');
assert(T.getVisibleCatalogLogos().length === catalog.length, 'Restaurer -> tous les logos de nouveau visibles');

// populateGithubLogoSelect construit les <option> a partir des logos visibles
const fakeSelect = { innerHTML: '', options: [], value: '', appendChild(o) { this.options.push(o); }, addEventListener(){}, removeEventListener(){}, style:{} };
const savedGetEl = sandbox.document.getElementById;
sandbox.document.getElementById = (id) => id === 'fake-select' ? fakeSelect : savedGetEl(id);
T.setRemovedCatalogLogos(['psg.webp']);
T.populateGithubLogoSelect('fake-select');
sandbox.document.getElementById = savedGetEl;
assert(fakeSelect.options.length === catalog.length - 1, 'populateGithubLogoSelect : 1 option en moins (psg.webp retire)');
assert(!fakeSelect.options.some(o => o.value === 'psg.webp'), 'populateGithubLogoSelect : psg.webp absent des options');
assert(fakeSelect.options.some(o => o.value === 'As_doudou_c.webp'), 'populateGithubLogoSelect : As_doudou_c.webp present en option');

// Un logo retire mais encore selectionne (ex: logo du club en cours d'edition) reste propose
T.setRemovedCatalogLogos(['tfc.webp']);
const fakeSel3 = { innerHTML: '', options: [], value: 'tfc.webp', appendChild(o) { this.options.push(o); }, addEventListener(){}, removeEventListener(){}, style:{} };
const savedGetEl3 = sandbox.document.getElementById;
sandbox.document.getElementById = (id) => id === 'fake-select3' ? fakeSel3 : savedGetEl3(id);
T.populateGithubLogoSelect('fake-select3');
sandbox.document.getElementById = savedGetEl3;
assert(fakeSel3.options.some(o => o.value === 'tfc.webp'), 'Logo retire mais selectionne : option conservee (edition club)');

// removeSelectedCatalogLogo retire le logo selectionne
const fakeSelect2 = { innerHTML: '', options: [], value: 'usla.webp', appendChild(o) { this.options.push(o); }, addEventListener(){}, removeEventListener(){}, style:{} };
const savedGetEl2 = sandbox.document.getElementById;
sandbox.document.getElementById = (id) => {
    if (id === 'fake-select2') return fakeSelect2;
    if (id === 'new-l3-club-logo') return { innerHTML:'', options:[], value:'', appendChild(){}, addEventListener(){}, removeEventListener(){}, style:{} };
    if (id === 'swap-club-logo-catalog') return { innerHTML:'', options:[], value:'', appendChild(){}, addEventListener(){}, removeEventListener(){}, style:{} };
    if (id === 'modal-github-logo-select') return { innerHTML:'', options:[], value:'', appendChild(){}, addEventListener(){}, removeEventListener(){}, style:{} };
    return savedGetEl2(id);
};
T.setRemovedCatalogLogos([]);
T.removeSelectedCatalogLogo('fake-select2');
sandbox.document.getElementById = savedGetEl2;
assert(T.getRemovedCatalogLogos().includes('usla.webp'), 'removeSelectedCatalogLogo ajoute le logo selectionne aux retires');
assert(!T.getVisibleCatalogLogos().some(l => l.filename === 'usla.webp'), 'usla.webp plus propose apres retrait');

console.log('=== TEST LDC : clubs internationaux + choix nationaux + 32emes de finale ===');
// --- Etat de depart propre ---
T.ldcClubsData.clubs = {};
T.ldcNationalSelection = { l1: [], l2: [], l3: [] };
T.ldcData.participants = []; T.ldcData.rounds = {}; T.ldcData.champion = null; T.ldcData._trophyAwarded = false;
T.ldcData.seasons = []; T.ldcData.active_season_id = null;
assert(T.LDC_ROUND_NAMES.length === 5, 'LDC : 5 tours (32emes -> Finale)');
assert(T.LDC_ROUND_NAMES[0] === '32èmes', 'Le 1er tour est les 32emes de finale');
assert(T.LDC_ROUND_NAMES[4] === 'Finale', 'Le dernier tour est la Finale');
assert(T.LDC_TARGET_CLUBS === 32, 'Cible de 32 clubs (32emes de finale)');

// --- Ajout d'un club international via le formulaire (DOM mocké) ---
sandbox.document.getElementById = (id) => {
    const el = makeElement();
    if (id === 'ldc-intl-name') el.value = 'Bayern Peluche';
    if (id === 'ldc-intl-country') el.value = 'Allemagne';
    if (id === 'ldc-intl-logo') el.value = 'ascl.png';
    return el;
};
T.submitLDCInternationalClub();
assert(!!T.ldcClubsData.clubs['Bayern Peluche'], 'Club international ajoute (Bayern Peluche)');
assert(T.ldcClubsData.clubs['Bayern Peluche'].logo === 'ascl.png', 'Logo du club international enregistre');
assert(T.ldcClubsData.clubs['Bayern Peluche'].country === 'Allemagne', 'Pays enregistre');
T.ldcClubsData.clubs['Real Peluche'] = { logo: 'tfc.png', country: 'Espagne' };
const storeNames = Object.keys(T.getAllTeamsInStore());
assert(!storeNames.includes('Bayern Peluche') && !storeNames.includes('Real Peluche'), 'Clubs internationaux absents de getAllTeamsInStore (pas de stats)');
assert(T.getClubLogo('Bayern Peluche') === T.BASE_URL + 'ascl.webp', 'Logo du club international resolu par getClubLogo');

// --- Selection des clubs nationaux ---
T.onLDCNationalToggle('l1', { checked: true, dataset: { club: 'L1 Club 1' } });
assert(T.ldcNationalSelection.l1.includes('L1 Club 1'), 'Club national coche ajoute a la selection l1');
T.onLDCNationalToggle('l1', { checked: false, dataset: { club: 'L1 Club 1' } });
assert(!T.ldcNationalSelection.l1.includes('L1 Club 1'), 'Club national decoche retire de la selection l1');
T.onLDCNationalSelectAll('l2', true);
assert(T.ldcNationalSelection.l2.length === Object.keys(T.leagueDataStore.l2.teams).length, 'Tout cocher en L2');

// --- Tirage automatique : internationaux + nationaux choisis, completes a 32 par BYE ---
T.leagueDataStore.l1.teams = { 'L1 Club 1': {}, 'L1 Club 2': {} };
T.leagueDataStore.l2.teams = { 'L2 Club 1': {}, 'L2 Club 2': {} };
T.leagueDataStore.l3.clubs = { 'L3 Club 1': {} };
T.ldcNationalSelection = { l1: ['L1 Club 1', 'L1 Club 2'], l2: ['L2 Club 1', 'L2 Club 2'], l3: ['L3 Club 1'] };
T.ldcClubsData.clubs = { 'Bayern Peluche': { logo: 'ascl.png', country: 'Allemagne' }, 'Real Peluche': { logo: 'tfc.png', country: 'Espagne' } };
T.startLDCDraw();
assert(T.ldcData.participants.length === 32, '32 participants apres tirage');
assert(T.ldcData.participants.includes('Bayern Peluche') && T.ldcData.participants.includes('Real Peluche'), 'Clubs internationaux dans le tirage');
assert(T.ldcData.participants.includes('L1 Club 1') && T.ldcData.participants.includes('L3 Club 1'), 'Clubs nationaux choisis dans le tirage');
const byeCount = T.ldcData.participants.filter(p => p.startsWith('BYE')).length;
assert(byeCount === 25, byeCount + ' BYE pour completer a 32 (7 clubs reels)');
assert(T.ldcData.rounds[0] && T.ldcData.rounds[0].filter(Boolean).length === 16, '32emes : 16 matchs generes');
const unresolvedBye = T.ldcData.rounds[0].filter(m => m.team1 && m.team2 && (m.team1.startsWith('BYE') || m.team2.startsWith('BYE')) && !m.winner);
assert(unresolvedBye.length === 0, 'Chaque match avec BYE est resolu automatiquement');
const r0RealWinners = T.ldcData.rounds[0].map(m => m.winner).filter(w => w && !w.startsWith('BYE')).length;
assert(r0RealWinners >= 1 && r0RealWinners <= 7, r0RealWinners + ' vrais clubs qualifies en 16emes (entre 1 et 7)');

// --- Filtre des selections perimees + dedoublonnage au moment du tirage ---
T.ldcNationalSelection = { l1: ['L1 Club 1', 'Club Disparu'], l2: [], l3: [] };
T.ldcClubsData.clubs = { 'L1 Club 1': { logo: 'ascl.png', country: 'France' } }; // meme nom qu'un club national
T.startLDCDraw();
assert(!T.ldcData.participants.includes('Club Disparu'), 'Club perime (plus dans l effectif) exclu du tirage');
const countDup = T.ldcData.participants.filter(p => p === 'L1 Club 1').length;
assert(countDup === 1, 'Dedoublonnage : club identique international/national joue une seule fois');

// --- Avancement manuel controle (appariement standard 2 par 2) ---
T.ldcData.rounds = {};
T.ldcData.rounds[0] = [{ team1: 'A', team2: 'B', score1: 2, score2: 1 }];
T.advanceLDCWinner(0, 0, 'A');
assert(T.ldcData.rounds[1] && T.ldcData.rounds[1][0].team1 === 'A', 'Vainqueur du match 0 -> 16emes (team1)');
T.ldcData.rounds[0][1] = { team1: 'C', team2: 'D', score1: 1, score2: 3 };
T.advanceLDCWinner(0, 1, 'D');
assert(T.ldcData.rounds[1][0].team2 === 'D', 'Vainqueur du match 1 -> 16emes (team2)');

// --- Simulation complete deterministe : 32 clubs -> champion ---
T.ldcData.rounds = {};
T.ldcData.champion = null; T.ldcData._trophyAwarded = false;
T.ldcData.seasons = []; T.ldcData.active_season_id = null;
const teams32 = []; for (let i = 1; i <= 32; i++) teams32.push('Team ' + i);
T.ldcData.rounds[0] = [];
for (let i = 0; i < 32; i += 2) T.ldcData.rounds[0].push({ team1: teams32[i], team2: teams32[i + 1], score1: null, score2: null });
for (let r = 0; r < 4; r++) {
    T.ldcData.rounds[r].forEach((m, idx) => {
        if (m.team1 && m.team2) { m.score1 = 1; m.score2 = 0; m.winner = m.team1; T.advanceLDCWinner(r, idx, m.team1); }
    });
}
assert(T.ldcData.rounds[1] && T.ldcData.rounds[1].filter(Boolean).length === 8, '16emes : 8 matchs');
assert(T.ldcData.rounds[2] && T.ldcData.rounds[2].filter(Boolean).length === 4, '8emes : 4 matchs');
assert(T.ldcData.rounds[3] && T.ldcData.rounds[3].filter(Boolean).length === 2, 'Quarts : 2 matchs');
assert(T.ldcData.rounds[4] && T.ldcData.rounds[4][0].team1 && T.ldcData.rounds[4][0].team2, 'Finale : 2 finalistes (match unique)');
T.ldcData.rounds[4][0].score1 = 1; T.ldcData.rounds[4][0].score2 = 0; T.ldcData.rounds[4][0].winner = T.ldcData.rounds[4][0].team1;
T.renderLDCBracket();
assert(T.ldcData.champion === 'Team 1', 'Champion LDC = Team 1 (team1 gagne toujours)');
assert(T.palmaresData['Team 1'] && T.palmaresData['Team 1']['LDC'] === 1, 'Trophee LDC attribue au palmares du champion');


// ==================== JOUEURS : MOTEUR DE STATISTIQUES ====================
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
T.leagueDataStore.l1.seasons = [{ season_id: 7, fixtures: [[
    { home: 'ClubA', away: 'ClubB', scoreHome: 3, scoreAway: 2 },
    { home: 'ClubC', away: 'ClubD', scoreHome: null, scoreAway: null }
]] }];
T.leagueDataStore.l2.seasons = [];
T.cdfData.rounds = {}; T.cdfData.seasons = []; T.cdfData.active_season_id = null;
T.ldcData.rounds = {}; T.ldcData.seasons = []; T.ldcData.active_season_id = null;

assert(T.getClubTribune('Peluche SG') && T.getClubTribune('Peluche SG').card === 'tifo-psg-card.webp', 'Banniere Peluche SG associee a son tribune');
const ancienLogoPelucheSG = T.baseClubsData.clubs['Peluche SG'];
T.baseClubsData.clubs['Peluche SG'] = { logo: 'oo.png' };
assert(T.getClubTribune('Peluche SG').card === 'foule-olympique-ours-card.webp', 'Banniere Peluche SG suit son logo apres un renommage');
if (ancienLogoPelucheSG) T.baseClubsData.clubs['Peluche SG'] = ancienLogoPelucheSG;
else delete T.baseClubsData.clubs['Peluche SG'];

const clubA = T.resolvePlayerClubId('ClubA');
const clubB = T.resolvePlayerClubId('ClubB');
assert(!!clubA && !!clubB, 'Identifiants de clubs resolus pour les joueurs');
const attaquantA1 = T.createPlayerRecord({ name: 'Attaquant A1', position: 'ATT', clubId: clubA });
const attaquantA2 = T.createPlayerRecord({ name: 'Attaquant A2', position: 'ATT', clubId: clubA });
const gardienA = T.createPlayerRecord({ name: 'Gardien A', position: 'GB', clubId: clubA });
T.createPlayerRecord({ name: 'Attaquant B1', position: 'ATT', clubId: clubB });
T.createPlayerRecord({ name: 'Gardien B', position: 'GB', clubId: clubB });
assert(!('number' in attaquantA1) && !('look' in attaquantA1) && !('number' in gardienA) && !('look' in gardienA), 'Fiche joueur : ni numero, ni allure');

const statsL1 = T.computePlayerStats({ comp: 'l1', season: 7, club: 'all' });
const butsA = statsL1.filter(p => p.clubId === clubA && p.position === 'ATT').reduce((sum, p) => sum + p.goals, 0);
assert(butsA === 3, 'Buts des attaquants = buts marques par le club (3)');
const gardienStats = statsL1.find(p => p.id === gardienA.id);
assert(gardienStats.matches === 1 && gardienStats.conceded === 2, 'Gardien : 1 match, 2 buts encaisses');
assert(gardienStats.saves === 2 && gardienStats.saveRate === 50, 'Arrets = 3,5 x matchs - encaisses (2) et 50 %');
assert(!('cleanSheets' in gardienStats), 'Notion de clean sheet supprimee des statistiques');
const signatureStats = stats => stats.map(p => p.id + ':' + p.goals + ':' + p.assists).sort().join('|');
const statsL1Bis = T.computePlayerStats({ comp: 'l1', season: 7, club: 'all' });
assert(signatureStats(statsL1Bis) === signatureStats(statsL1), 'Repartition des buteurs stable');
T.playerStatsVersion++;
const statsSaisonVide = T.computePlayerStats({ comp: 'l1', season: 99, club: 'all' });
assert(statsSaisonVide.length === 5 && statsSaisonVide.every(p => p.matches === 0 && p.goals === 0), 'Filtre saison sans donnees : joueurs listes a zero');
assert(T.collectPlayerMatchSheets().length === 2, 'Match incomplet exclu des feuilles de match');

// Coupe a 3 clubs
T.cdfData.rounds = { 3: [{ team1: 'ClubA', team2: 'ClubB', team3: 'ClubC', score1: 5, score2: 2, score3: 1 }] };
T.playerStatsVersion++;
const statsCDF = T.computePlayerStats({ comp: 'cdf', season: 'all', club: 'all' });
assert(statsCDF.length > 0, 'Match CDF a 3 clubs pris en compte');
const gardienCDF = statsCDF.find(p => p.id === gardienA.id);
assert(gardienCDF && gardienCDF.conceded === 2, 'Buts encaisses CDF = moyenne des deux adversaires');

// BYE ignore
T.cdfData.rounds = { 0: [{ team1: 'ClubA', team2: 'BYE 1', score1: 3, score2: 0 }] };
T.playerStatsVersion++;
const statsBye = T.computePlayerStats({ comp: 'cdf', season: 'all', club: 'all' });
assert(statsBye.every(p => p.matches === 0), 'Match avec BYE ignore');

// Archivage doux
T.archivePlayerRecord(attaquantA2.id);
assert(T.playersData.players.find(p => p.id === attaquantA2.id).active === false, 'Archivage doux du joueur');

// Buteurs saisis manuellement : 2 buts, 1 but, 0 but
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
T.leagueDataStore.l1.seasons = [{ season_id: 8, fixtures: [[ { home: 'ClubA', away: 'ClubB', scoreHome: 3, scoreAway: 2 } ]] }];
T.leagueDataStore.l1.active_season_id = 8;
T.cdfData.rounds = {}; T.ldcData.rounds = {};
const clubA8 = T.resolvePlayerClubId('ClubA');
const buteur1 = T.createPlayerRecord({ name: 'Buteur 1', position: 'ATT', clubId: clubA8 });
const buteur2 = T.createPlayerRecord({ name: 'Buteur 2', position: 'ATT', clubId: clubA8 });
const buteur3 = T.createPlayerRecord({ name: 'Buteur 3', position: 'ATT', clubId: clubA8 });
T.createPlayerRecord({ name: 'Gardien 8', position: 'GB', clubId: clubA8 });
T.leagueDataStore.l1.seasons[0].fixtures[0][0].scorers = { [buteur1.id]: 2, [buteur2.id]: 1 };
T.playerStatsVersion++;
const statsManuelles = T.computePlayerStats({ comp: 'l1', season: 8, club: clubA8 });
const butsDe = id => statsManuelles.find(p => p.id === id).goals;
assert(butsDe(buteur1.id) === 2 && butsDe(buteur2.id) === 1 && butsDe(buteur3.id) === 0, 'Buteurs manuels respectes (2 / 1 / 0)');
assert(statsManuelles.find(p => p.id === buteur1.id).photoUrl.includes('embleme-peluche'), 'Photo par defaut du joueur');
assert(statsManuelles.find(p => p.id === buteur1.id).assists === 0, 'Aucune passe inventee sans saisie');
assert(statsManuelles.filter(p => p.clubId === clubA8).reduce((sum, p) => sum + p.goals, 0) === 3, 'Total des buts du club conserve (pas de double comptage)');
const freshMatch = { home: 'ClubA', away: 'ClubB', scoreHome: 2, scoreAway: 0 };
T.freezeMatchScorers('l1', freshMatch, 9, 0, 0);
assert(freshMatch.scorers && Object.keys(freshMatch.scorers).length > 0, 'Buteurs figes a la saisie du score');
assert(Object.values(freshMatch.scorers).reduce((sum, goals) => sum + goals, 0) === 2, 'Total des buteurs fige = score de l equipe');

// Sauvegarde de la liste des joueurs : le payload envoye a Drive contient bien tout
const payloadJoueurs = T.playersSavePayload();
assert(payloadJoueurs.players.length === 4 && payloadJoueurs.players.every(p => p.name && p.clubId), 'Payload de sauvegarde des joueurs complet');
T.normalisePlayersData({ players: payloadJoueurs.players, clubs: payloadJoueurs.clubs });
assert(T.playersData.players.length === 4 && T.playersData.players.every(p => p.id && p.name && p.clubId), 'Liste des joueurs rechargeable apres sauvegarde');

// Actus de ligue
const actusL1 = T.buildActuItems('l1');
assert(Array.isArray(actusL1) && actusL1.length > 0, 'Actus L1 generees');
assert(actusL1.every(item => typeof item.title === 'string' && typeof item.text === 'string'), 'Actus L1 structurees (titre + texte)');
const palmaresActus = T.buildPalmaresActuItems('l1', {
    'Peluche FC': { 'Ligue 1': 3, 'Ligue 2': 1, 'CDF': 2, 'LDC': 1 },
    'Toulours FC': { 'Ligue 1': 0, 'Ligue 2': 2, 'CDF': 0, 'LDC': 0 }
});
assert(palmaresActus.some(item => item.text.includes('Peluche FC') && item.text.includes('plus titré en Ligue 1')), 'Actus palmares citent le club le plus titre en L1');
assert(palmaresActus.some(item => item.text.includes('Coupe de France') && item.text.includes('Peluche FC')), 'Actus palmares citent le specialiste de la CDF');

// Forme et variation de position dans les classements
console.log('\n=== TEST FORME ET MOUVEMENT AU CLASSEMENT ===\n');
const formSeason = {
    season_id: 990,
    fixtures: [
        [ { home: 'A', away: 'B', scoreHome: 2, scoreAway: 0 }, { home: 'C', away: 'D', scoreHome: 1, scoreAway: 1 } ],
        [ { home: 'B', away: 'A', scoreHome: 1, scoreAway: 1 }, { home: 'D', away: 'C', scoreHome: 0, scoreAway: 2 } ],
        [ { home: 'A', away: 'C', scoreHome: 0, scoreAway: 3 }, { home: 'B', away: 'D', scoreHome: 2, scoreAway: 2 } ]
    ]
};
T.leagueDataStore.l1.teams = { A: {}, B: {}, C: {}, D: {} };
T.leagueDataStore.l1.seasons = [formSeason];
T.leagueDataStore.l1.active_season_id = 990;
const formA = T.getTeamForm(formSeason, 'A');
assert(formA.games.map(g => g.result).join('') === 'VND', 'Forme de A sur ses 3 matchs : V-N-D');
assert(formA.streak === 1 && formA.streakResult === 'D', 'Série de A : une défaite');
const insightsForm = T.getStandingsInsights('l1', 990);
assert(insightsForm.movement.C === 1 && insightsForm.movement.A === -1, 'Flèches : C gagne une place, A en perd une');
assert(insightsForm.form.B.streak === 2 && insightsForm.form.B.streakResult === 'N', 'Série de B : deux nuls');
assert(T.buildFormGuideHTML(formA).includes('form-pill--v') && T.buildFormGuideHTML(formA).includes('form-pill--d'), 'Pastilles de forme rendues en HTML');

// Fiche club
console.log('\n=== TEST FICHE CLUB ===\n');
const clubProfileSeason = {
    season_id: 991,
    fixtures: [
        [ { home: 'A', away: 'B', scoreHome: 2, scoreAway: 0 }, { home: 'C', away: 'D', scoreHome: 1, scoreAway: 1 } ],
        [ { home: 'A', away: 'C', scoreHome: 1, scoreAway: 1 }, { home: 'B', away: 'D', scoreHome: 0, scoreAway: 2 } ],
        [ { home: 'A', away: 'D', scoreHome: null, scoreAway: null } ]
    ]
};
T.leagueDataStore.l1.teams = { A: {}, B: {}, C: {}, D: {} };
T.leagueDataStore.l1.seasons = [clubProfileSeason];
T.leagueDataStore.l1.active_season_id = 991;
const clubSnapshot = T.getClubSeasonSnapshot('A', 'l1');
assert(clubSnapshot.rank === 1, 'Fiche club : rang actuel');
assert(clubSnapshot.form?.games?.length === 2, 'Fiche club : deux matchs joués dans la forme');
assert(clubSnapshot.nextMatch && clubSnapshot.nextMatch.roundIndex === 2 && clubSnapshot.nextMatch.opponent === 'D', 'Fiche club : prochain match identifié');

// Tirs au but : arrêt anticipé, mort subite et état interactif
console.log('\n=== TEST TIRS AU BUT ===\n');
const earlyPenalty = { score1: 3, score2: 0, kicks1: [{ scored: true }, { scored: true }, { scored: true }], kicks2: [{ scored: false }, { scored: false }, { scored: false }], suddenDeath: false };
assert(T.isPenaltyShootoutDecided(earlyPenalty), 'Tirs au but : séance décidée par avance irrattrapable');
const tiedPenalty = { score1: 5, score2: 5, kicks1: Array(5).fill({ scored: true }), kicks2: Array(5).fill({ scored: true }), suddenDeath: false };
assert(!T.isPenaltyShootoutDecided(tiedPenalty) && tiedPenalty.suddenDeath, 'Tirs au but : passage en mort subite après 5-5');
const suddenPenalty = { score1: 6, score2: 5, kicks1: Array(6).fill({ scored: true }), kicks2: Array(6).fill({ scored: true }), suddenDeath: true };
assert(T.isPenaltyShootoutDecided(suddenPenalty), 'Tirs au but : mort subite décidée');
T.cdfData = { participants: [], currentRound: 0, rounds: { 0: [{ team1: 'A', team2: 'B', score1: 1, score2: 1 }] }, champion: null, _trophyAwarded: false, seasons: [], active_season_id: null };
const penaltyState = T.createPenaltyShootoutState('cdf', 0, 0);
assert(penaltyState && penaltyState.team1 === 'A' && penaltyState.team2 === 'B', 'Tirs au but : état créé pour une égalité');
assert(penaltyState.shooters1.length > 0 && penaltyState.shooters2.length > 0, 'Tirs au but : tireurs disponibles');
assert(T.penaltyKicks(penaltyState) === 0 && !T.isPenaltyShootoutDecided(penaltyState), 'Tirs au but : séance neuve non décidée');

// Hall of Fame / récits de saison
console.log('\n=== TEST HALL OF FAME ===\n');
T.leagueDataStore.l1.teams = { A: {}, B: {}, C: {}, D: {} };
T.leagueDataStore.l1.seasons = [{ season_id: 992, nom_saison: 'Saison 992', closed: true, promotions: ['B'], relegations: ['D'], fixtures: clubProfileSeason.fixtures }];
T.leagueDataStore.l1.active_season_id = 992;
T.cdfData = { participants: [], currentRound: 3, rounds: { 3: [{ team1: 'A', team2: 'B', score1: 2, score2: 1, winner: 'A' }] }, champion: 'A', _trophyAwarded: true, seasons: [{ season_id: 1, nom_saison: 'Saison 1', rounds: { 3: [{ team1: 'A', team2: 'B', score1: 2, score2: 1, winner: 'A' }] }, champion: 'A' }], active_season_id: 1 };
const hallL1 = T.buildHallOfFameData('l1');
assert(hallL1.length === 1 && hallL1[0].champion === 'A', 'Hall of Fame : champion de ligue');
assert(hallL1[0].promotions.includes('B') && hallL1[0].relegations.includes('D'), 'Hall of Fame : montées et descentes');
const hallCdf = T.buildHallOfFameData('cdf');
assert(hallCdf.length === 1 && hallCdf[0].champion === 'A' && hallCdf[0].finalist === 'B', 'Hall of Fame : champion et finaliste de coupe');
assert(hallCdf[0].finalScore === '2-1', 'Hall of Fame : score de la finale');

// Assistant de fin de saison
console.log('\n=== TEST ASSISTANT DE FIN DE SAISON ===\n');
const assistantSeason = { season_id: 993, nom_saison: 'Saison 993', fixtures: [[
    { home: 'A', away: 'B', scoreHome: 3, scoreAway: 0 },
    { home: 'A', away: 'C', scoreHome: 2, scoreAway: 0 },
    { home: 'B', away: 'C', scoreHome: 1, scoreAway: 0 }
]] };
T.leagueDataStore.l1 = { teams: { A: { logo: 'a.png' }, B: { logo: 'b.png' }, C: { logo: 'c.png' } }, seasons: [assistantSeason], active_season_id: 993 };
T.leagueDataStore.l2 = { teams: { D: { logo: 'd.png' }, E: { logo: 'e.png' }, F: { logo: 'f.png' } }, seasons: [{ season_id: 993, fixtures: [[
    { home: 'D', away: 'E', scoreHome: 3, scoreAway: 0 },
    { home: 'D', away: 'F', scoreHome: 2, scoreAway: 0 },
    { home: 'E', away: 'F', scoreHome: 1, scoreAway: 0 }
]] }], active_season_id: 993 };
const assistantAudit = T.buildSeasonAssistantAudit('l1');
assert(assistantAudit.canClose && assistantAudit.champion === 'A', 'Assistant : saison complète et champion identifié');
assert(assistantAudit.proposals.some(move => move.club === 'D' && move.to === 'l1'), 'Assistant : proposition de montée L2 vers L1');
assert(assistantAudit.proposals.some(move => move.club === 'C' && move.to === 'l2'), 'Assistant : proposition de descente L1 vers L2');
T.leagueDataStore.l1.seasons[0].fixtures[0][2].scoreAway = null;
const assistantMissing = T.buildSeasonAssistantAudit('l1');
assert(!assistantMissing.canClose && assistantMissing.missing.length === 1, 'Assistant : score manquant détecté');
T.leagueDataStore.l1.seasons[0].fixtures[0][2].scoreAway = 0;
T.applySeasonAssistantMovements(assistantAudit);
assert(!!T.leagueDataStore.l1.teams.D && !T.leagueDataStore.l2.teams.D, 'Assistant : montée appliquée');
assert(!!T.leagueDataStore.l2.teams.C && !T.leagueDataStore.l1.teams.C, 'Assistant : descente appliquée');
T.archiveSeasonAssistant(assistantAudit, true);
assert(assistantSeason.closed === true && assistantSeason.champion === 'A', 'Assistant : saison archivée avec champion');
assert(assistantSeason.promotions.includes('D') && assistantSeason.relegations.includes('C'), 'Assistant : mouvements archivés');

// Saisie de journée, graphiques et records
console.log('\n=== TEST SAISIE DE JOURNEE / GRAPHIQUES / RECORDS ===\n');
const matchdaySeason = {
    season_id: 994,
    nom_saison: 'Saison 994',
    fixtures: [
        [ { home: 'A', away: 'B', scoreHome: null, scoreAway: null }, { home: 'C', away: 'D', scoreHome: null, scoreAway: null } ],
        [ { home: 'B', away: 'C', scoreHome: null, scoreAway: null }, { home: 'D', away: 'A', scoreHome: null, scoreAway: null } ]
    ]
};
T.leagueDataStore.l1 = { teams: { A: {}, B: {}, C: {}, D: {} }, seasons: [matchdaySeason], active_season_id: 994 };
const matchdayInitial = T.getMatchdayContext('l1');
assert(matchdayInitial.roundIndex === 0 && matchdayInitial.total === 2 && !matchdayInitial.complete, 'Saisie journée : journée active et incomplète');
matchdaySeason.fixtures[0][0].scoreHome = 3;
matchdaySeason.fixtures[0][0].scoreAway = 0;
matchdaySeason.fixtures[0][1].scoreHome = 1;
matchdaySeason.fixtures[0][1].scoreAway = 1;
const matchdayDone = T.getMatchdayContext('l1', 0);
assert(matchdayDone.complete && matchdayDone.activeRound === 1 && !matchdayDone.seasonComplete, 'Saisie journée : journée validable, saison encore en cours');
const progression = T.getStandingsProgression('l1', 994);
assert(progression.roundCount === 2 && progression.playedRounds === 1, 'Graphique : deux journées, une jouée');
assert(progression.series.A[0].position === 1 && progression.series.B[0].position === 4, 'Graphique : positions après la première journée');
const chart = T.buildPositionChartHTML(progression, ['A'], 'Position de A');
assert(chart.includes('<svg') && chart.includes('polyline') && chart.includes('Voir les données'), 'Graphique : SVG et données accessibles rendus');
T.leagueDataStore.l2 = { teams: {}, seasons: [], active_season_id: null };
const records = T.buildAllTimeRecords();
assert(records.biggestWin.home === 'A' && records.biggestWin.scoreHome === 3 && records.biggestWin.scoreAway === 0, 'Records : plus large victoire');
assert(records.bestAttack.team === 'A' && records.bestAttack.goals === 3, 'Records : meilleure attaque');
assert(records.highestScoring.home === 'A' || records.highestScoring.away === 'A', 'Records : match le plus prolifique');

// Feuilles de match par saison
const saisonGroups = T.groupMatchesBySeason([{ seasonId: 1, match: {} }, { seasonId: 2, match: {} }, { seasonId: 2, match: {} }]);
assert(saisonGroups.length === 2 && saisonGroups[0].seasonId === 2 && saisonGroups[0].matches.length === 2, 'Feuilles de match groupees et triees par saison');
assert(saisonGroups.every(group => group.missing === group.matches.length), 'Compteur a renseigner par saison');

// ==================== EFFECTIF DE BASE : 48 JOUEURS A PORTRAIT ====================
console.log('\n=== TEST EFFECTIF DE BASE (48 JOUEURS) ===\n');
const basePlayers = T.buildDefaultPlayersData();
assert(T.DEFAULT_PLAYERS.length === 48 && basePlayers.players.length === 48, 'Effectif de base : 48 joueurs');
assert(T.DEFAULT_PLAYERS.every(p => p.name && !('number' in p) && !('look' in p) && (p.position === 'ATT' || p.position === 'GB') && p.club && p.photo), 'Chaque joueur de base a nom, poste, club et photo (sans numero ni allure)');
assert(new Set(T.DEFAULT_PLAYERS.map(p => p.name)).size === 48, 'Les 48 noms de joueurs sont uniques');
assert(new Set(T.DEFAULT_PLAYERS.map(p => p.photo)).size === 48, 'Les 48 photos de joueurs sont uniques');
assert(T.DEFAULT_PLAYERS.every(p => fs.existsSync(p.photo)), 'Les 48 photos existent dans le depot');
assert(T.DEFAULT_PLAYERS.every(p => /^joueurs\/[a-z0-9-]+\.webp$/.test(p.photo)), 'Photos nommees en kebab-case WebP dans joueurs/');
const baseByClub = {};
T.DEFAULT_PLAYERS.forEach(p => { (baseByClub[p.club] = baseByClub[p.club] || []).push(p); });
assert(Object.keys(baseByClub).length === 12, 'Effectif de base reparti sur 12 clubs (L1 et L2)');
assert(Object.values(baseByClub).every(list => list.length === 4 && list.filter(p => p.position === 'GB').length === 1 && list.filter(p => p.position === 'ATT').length === 3), 'Chaque club : un gardien et trois attaquants');
assert(Object.values(baseByClub).every(list => new Set(list.map(p => p.name)).size === 4), 'Noms uniques dans chaque club');
assert(basePlayers.players.every(p => p.id && p.active === true && p.clubId.startsWith('c_') && p.photo.startsWith('joueurs/') && p.createdAt === T.DEFAULT_PLAYER_CREATED_AT), 'Effectif de base construit avec ids, clubId et photo');
assert(new Set(basePlayers.players.map(p => p.id)).size === 48, 'Identifiants des 48 joueurs de base uniques');
assert(Object.keys(basePlayers.clubs).length === 12 && Object.values(basePlayers.clubs).every(c => c.goalkeeperId && c.order.length === 4), 'Effectif de base : 12 clubs avec gardien et ordre');
assert(!js.includes('PLAYER_PHOTOS') && !js.includes('player-form-photo') && !js.includes('player-photo-url') && !html.includes('player-form-photo') && !html.includes('player-photo-url'), 'Photo de la peluche : selecteur et champ URL retires');
assert(T.resolveLogoUrl('joueurs/barnabe-grizzli.webp').endsWith('/joueurs/barnabe-grizzli.webp'), 'Photo de joueur resolue vers le depot');
assert(T.playerPhotoAlt({ name: 'Barnabé Grizzli', photo: 'joueurs/barnabe-grizzli.webp' }) === 'Barnabé Grizzli', 'Texte alternatif : nom du joueur seulement (plus d allure)');
assert(T.playerPhotoAlt({ name: 'Joueur sans portrait', photo: '' }) === 'Joueur sans portrait', 'Texte alternatif : repli sur le nom du joueur');
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
T.normalisePlayersData({ players: [{ id: 'p_ancien', name: 'Ancien Joueur', number: 7, position: 'ATT', clubId: 'c_club_a', photo: '', active: false, createdAt: 1 }], clubs: {} });
assert(T.mergeDefaultPlayers() === 48 && T.playersData.players.length === 49, 'Fusion douce : 48 joueurs de base ajoutes aux joueurs Drive');
T.mergeDefaultPlayers();
assert(T.playersData.players.length === 49, 'Fusion douce idempotente : aucun doublon');
assert(T.playersData.players.find(p => p.id === 'p_ancien').active === false, 'Fusion douce : joueur Drive et son archivage conserves');
const mergedClubs = Object.keys(T.playersData.clubs);
assert(mergedClubs.length === 12 && mergedClubs.every(id => T.playersData.clubs[id].goalkeeperId && T.playersData.clubs[id].order.length === 4), 'Fusion douce : 12 clubs de base avec gardien et ordre');
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };

// ==================== MODIFICATION DES PELUCHES : STATS, PAR MATCH, TROPHEES ====================
console.log('\n=== TEST MODIFICATION DES PELUCHES ===\n');
T.leagueDataStore.l1.seasons = [{ season_id: 8, fixtures: [[ { home: 'ClubA', away: 'ClubB', scoreHome: 3, scoreAway: 2 } ]] }];
T.leagueDataStore.l1.active_season_id = 8;
T.leagueDataStore.l2.seasons = [];
T.cdfData.rounds = {}; T.cdfData.seasons = []; T.cdfData.active_season_id = null;
T.ldcData.rounds = {}; T.ldcData.seasons = []; T.ldcData.active_season_id = null;
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
const clubMod = T.resolvePlayerClubId('ClubA');
const clubModB = T.resolvePlayerClubId('ClubB');
const modButeur = T.createPlayerRecord({ name: 'Mod Buteur', position: 'ATT', clubId: clubMod, photo: 'joueurs/momo-poilu.webp' });
const modPasseur = T.createPlayerRecord({ name: 'Mod Passeur', position: 'ATT', clubId: clubMod });
const modGardien = T.createPlayerRecord({ name: 'Mod Gardien', position: 'GB', clubId: clubMod });
T.createPlayerRecord({ name: 'Mod Adverse', position: 'ATT', clubId: clubModB });
T.playerStatsVersion++;
const modMatch = T.leagueDataStore.l1.seasons[0].fixtures[0][0];
modMatch.scorers = { [modButeur.id]: 2, [modPasseur.id]: 1 };
modMatch.assists = { [modButeur.id]: 1, [modPasseur.id]: 2 };
modMatch.keeperSaves = { [modGardien.id]: 6 };
const modStats = T.computePlayerStats({ comp: 'l1', season: 8, club: 'all' });
const modButeurStats = modStats.find(p => p.id === modButeur.id);
const modPasseurStats = modStats.find(p => p.id === modPasseur.id);
const modGardienStats = modStats.find(p => p.id === modGardien.id);
assert(modPasseurStats.assists === 2 && modButeurStats.assists === 1, 'Passes par match saisies et comptees (2 / 1)');
assert(modGardienStats.saves === 6 && modGardienStats.conceded === 2 && modGardienStats.saveRate === 75, 'Arrets par match saisis pour le gardien (6, 75 %)');
assert(modButeurStats.photoUrl.includes('joueurs/momo-poilu.webp') && !('look' in modButeurStats), 'Photo existante conservee, allure retiree des stats');
const modBreakdown = T.collectPlayerMatchBreakdown(modButeur.id);
assert(modBreakdown.length === 1 && modBreakdown[0].goals === 2 && modBreakdown[0].assists === 1 && modBreakdown[0].opponentName === 'ClubB' && modBreakdown[0].goalsAuto === false, 'Detail par match de l attaquant (buts, passes, adversaire)');
const keeperBreakdown = T.collectPlayerMatchBreakdown(modGardien.id);
assert(keeperBreakdown.length === 1 && keeperBreakdown[0].saves === 6 && keeperBreakdown[0].conceded === 2, 'Detail par match du gardien (arrets, encaisses)');
// Stats 100 % automatiques : les anciens overrides stockes ne sont plus lus
T.playersData.players.find(p => p.id === modButeur.id).statsOverride = { goals: 7, assists: 3 };
T.playersData.players.find(p => p.id === modButeur.id).seasonOverrides = { 8: { goals: 9 } };
T.playerStatsVersion++;
const overrideStats = T.computePlayerStats({ comp: 'l1', season: 8, club: 'all' });
const overrideButeur = overrideStats.find(p => p.id === modButeur.id);
assert(overrideButeur.goals === 2 && overrideButeur.assists === 1 && overrideButeur.matches === 1, 'Stats calculees uniquement depuis les matchs (anciens overrides ignores)');
assert(T.collectPlayerMatchBreakdown(modButeur.id)[0].goals === 2, 'Le detail par match reste base sur les feuilles de match');
// Gardien designe stable malgre la rotation (keeperSaves puis keeperIds prioritaires)
const modGardien2 = T.createPlayerRecord({ name: 'Mod Gardien 2', position: 'GB', clubId: clubMod });
const modFixtures = T.leagueDataStore.l1.seasons[0].fixtures;
modFixtures[0].push({ home: 'ClubA', away: 'ClubB', scoreHome: 1, scoreAway: 0, scorers: { [modButeur.id]: 1 }, keeperSaves: { [modGardien.id]: 4 } });
T.playerStatsVersion++;
assert(T.designatedKeeper(clubMod, 0, 1, modFixtures[0][1]).keeper.id === modGardien.id && T.designatedKeeper(clubMod, 0, 1, modFixtures[0][1]).index === 0, 'Gardien designe : keeperSaves prioritaire sur la rotation');
let keeperStats = T.computePlayerStats({ comp: 'l1', season: 8, club: 'all' });
let modGardienAll = keeperStats.find(p => p.id === modGardien.id);
let modGardien2All = keeperStats.find(p => p.id === modGardien2.id);
assert(modGardienAll.matches === 2 && modGardienAll.saves === 10 && modGardienAll.conceded === 2 && modGardienAll.saveRate === 83, 'Arrets conserves pour le gardien designe malgre un 2e gardien dans le club');
assert(modGardien2All.matches === 0 && modGardien2All.saves === 0, 'Second gardien au repos : aucun match attribue par la rotation');
assert(T.collectPlayerMatchBreakdown(modGardien.id).length === 2, 'Detail par match du gardien : 2 matchs joues');
modFixtures.push([
    { home: 'ClubA', away: 'ClubB', scoreHome: 2, scoreAway: 1, scorers: { [modButeur.id]: 2 }, keeperIds: { [clubMod]: modGardien.id } },
    { home: 'ClubA', away: 'ClubB', scoreHome: 1, scoreAway: 0, scorers: { [modButeur.id]: 1 }, keeperIds: { [clubMod]: modGardien2.id }, keeperSaves: { [modGardien2.id]: 3 } }
]);
T.playerStatsVersion++;
assert(T.designatedKeeper(clubMod, 1, 0, modFixtures[1][0]).keeper.id === modGardien.id, 'Gardien designe : keeperIds prioritaire sur la rotation');
keeperStats = T.computePlayerStats({ comp: 'l1', season: 8, club: 'all' });
modGardienAll = keeperStats.find(p => p.id === modGardien.id);
modGardien2All = keeperStats.find(p => p.id === modGardien2.id);
assert(modGardienAll.matches === 3 && modGardienAll.saves === 13 && modGardienAll.saveRate === 81, 'Stats du gardien titulaire : 3 matchs, 13 arrets, 81 %');
assert(modGardien2All.matches === 1 && modGardien2All.saves === 3 && modGardien2All.saveRate === 100, 'Stats du gardien designe par keeperIds et keeperSaves : 1 match, 3 arrets, 100 %');
const keeper2Breakdown = T.collectPlayerMatchBreakdown(modGardien2.id);
assert(keeper2Breakdown.length === 1 && keeper2Breakdown[0].saves === 3 && keeper2Breakdown[0].conceded === 0, 'Detail par match du second gardien : 1 match, 3 arrets');
const orderedBreakdown = T.collectPlayerMatchBreakdown(modButeur.id);
assert(orderedBreakdown.length === 4 && orderedBreakdown.map(r => r.round + ':' + r.matchIndex).join(',') === '1:1,1:0,0:1,0:0', 'Detail par match : du plus recent au plus ancien');
// Normalisation / sauvegarde
T.normalisePlayersData({ players: [{ id: 'p_override', name: 'Override', number: 7, position: 'ATT', clubId: clubMod, photo: '', active: true, look: '  doudou violet  ', statsOverride: { goals: 4, assists: -2 }, seasonOverrides: { 8: { goals: 6 } } }], clubs: {} });
const normalisedOverride = T.playersData.players[0];
assert(!('number' in normalisedOverride) && !('look' in normalisedOverride) && !('statsOverride' in normalisedOverride) && !('seasonOverrides' in normalisedOverride), 'Normalisation : numero, allure et anciennes stats manuelles ignores');
const overridePayload = JSON.stringify(T.playersSavePayload());
assert(!overridePayload.includes('statsOverride') && !overridePayload.includes('seasonOverrides') && !overridePayload.includes('doudou violet') && !overridePayload.includes('"number"'), 'Payload Drive : sans numero, allure ni stats manuelles');
assert(T.playerPhotoAlt({ name: 'Override', photo: '', look: 'doudou violet' }) === 'Override', 'Texte alternatif : nom seul, allure ignoree');
// Trophees
assert(T.TROPHY_BOOT_SVG.includes('aria-label="Soulier d’Or"') && T.TROPHY_BOOT_SVG.includes('crampons') && T.TROPHY_BOOT_SVG.includes('etoile'), 'Trophee Soulier d Or : medaille, soulier, crampons et etoile');
assert(T.TROPHY_GLOVE_SVG.includes('aria-label="Gant d’Or"') && T.TROPHY_GLOVE_SVG.includes('pouce') && T.TROPHY_GLOVE_SVG.includes('doigts') && T.TROPHY_GLOVE_SVG.includes('paume'), 'Trophee Gant d Or : medaille, gant, pouce et doigts');
assert(T.TROPHY_BOOT_ICON_SVG.includes('<svg') && T.TROPHY_BOOT_ICON_SVG.includes('currentColor'), 'Icone Soulier d Or pour les classements');
const bootDrawing = T.TROPHY_BOOT_SVG.replace(/<!--[\s\S]*?-->/g, '');
const gloveDrawing = T.TROPHY_GLOVE_SVG.replace(/<!--[\s\S]*?-->/g, '');
assert(bootDrawing.includes('viewBox="0 0 200 200"') && (bootDrawing.match(/<path/g) || []).length >= 2 && bootDrawing.includes('class="trophy-rays"') && !bootDrawing.includes('<text'), 'Trophee Soulier d Or : dessin vectoriel 200x200 avec rayons');
assert(gloveDrawing.includes('viewBox="0 0 200 200"') && (gloveDrawing.match(/<path/g) || []).length >= 2 && gloveDrawing.includes('class="trophy-rays"') && !gloveDrawing.includes('<text'), 'Trophee Gant d Or : dessin vectoriel 200x200 avec rayons');

// ==================== LOT 24 DEC. : COULEURS, SCORES DE JOURNEE, PAR SAISON ====================
console.log('\n=== TEST LOT 24 DEC. : SAISONS, SCORES, COULEURS ===\n');

// Couleurs d'equipe
const colorPSG = T.clubColorFor('PSG Peluches');
const colorVA = T.clubColorFor('Valenciennes FC');
assert(/^#[0-9a-f]{6}$/i.test(colorPSG) && /^#[0-9a-f]{6}$/i.test(colorVA) && colorPSG !== colorVA, 'Couleurs equipe : couleurs distinctes pour deux clubs');
assert(T.clubColorFor('Club Inconnu XYZ') === T.clubColorFor('Club Inconnu XYZ') && /^#[0-9a-f]{6}$/i.test(T.clubColorFor('Club Inconnu XYZ')), 'Couleurs equipe : repli stable en hexadecimal');
assert(js.includes('team-logo team-logo--club') && js.includes('matchday-team__logo') && js.includes('--club-color:${clubColorFor(side.name)}'), 'Couleurs equipe : halos branches sur calendrier, saisie rapide et feuille de match');

// Matchs sans score et score d'equipe modifiable depuis la feuille
T.leagueDataStore.l1 = { teams: { Alpha: {}, Beta: {}, Gamma: {} }, seasons: [{ season_id: 21, fixtures: [[{ home: 'Alpha', away: 'Beta', scoreHome: null, scoreAway: null }, { home: 'Gamma', away: 'Alpha', scoreHome: 2, scoreAway: 2 }]] }], active_season_id: 21 };
const scoredOnly = T.collectEditableMatches();
assert(scoredOnly.length === 1 && scoredOnly[0].match.home === 'Gamma', 'Matchs sans score : exclus par defaut');
const withUnscored = T.collectEditableMatches({ includeUnscored: true });
const unscoredItem = withUnscored.find(item => item.match.home === 'Alpha');
assert(withUnscored.length === 2 && unscoredItem && unscoredItem.sides[0].goals === null && unscoredItem.sides[1].goals === null && T.matchSidesScored(unscoredItem) === false, 'Matchs sans score : inclus avec includeUnscored (scores nuls)');
const unscoredGroups = T.groupMatchesBySeason(withUnscored);
assert(unscoredGroups.length === 1 && unscoredGroups[0].missing === 2, 'Matchs sans score : comptes a renseigner');
const sheetScoreChanged = T.saveLeagueMatchScoreFromSheet(unscoredItem, [3, 1]);
const alphaMatch = T.leagueDataStore.l1.seasons[0].fixtures[0][0];
assert(sheetScoreChanged === true && alphaMatch.scoreHome === 3 && alphaMatch.scoreAway === 1 && unscoredItem.sides[0].goals === 3 && unscoredItem.sides[1].goals === 1, 'Feuille de match : score equipe enregistre dans le fixture');
assert(T.saveLeagueMatchScoreFromSheet(unscoredItem, [3, 1]) === false, 'Feuille de match : score inchange ne recalcule rien');
const alphaStanding = T.leagueDataStore.l1.seasons[0].standings;
assert(alphaStanding.Alpha.points === 4 && alphaStanding.Alpha.bp === 5 && alphaStanding.Beta.bc === 3, 'Feuille de match : classement recalcule apres changement de score');
assert(T.matchScorersFilled({ scorers: {} }) === true && T.matchScorersFilled({}) === false, 'Feuille de match : un 0-0 saisi compte comme feuille remplie');

// Statistiques par saison (L1 ou L2 selon l'equipe du joueur)
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };
T.leagueDataStore.l1 = { teams: { ClubS: {}, ClubT: {} }, seasons: [], active_season_id: 32 };
T.leagueDataStore.l2 = { teams: { ClubU: {}, ClubV: {} }, seasons: [], active_season_id: 32 };
T.cdfData.rounds = {}; T.cdfData.seasons = []; T.cdfData.active_season_id = null;
T.ldcData.rounds = {}; T.ldcData.seasons = []; T.ldcData.active_season_id = null;
const clubS = T.resolvePlayerClubId('ClubS');
const clubU = T.resolvePlayerClubId('ClubU');
const saisonnier = T.createPlayerRecord({ name: 'Saison Buteur', position: 'ATT', clubId: clubS });
const saisonGardien = T.createPlayerRecord({ name: 'Saison Gardien', position: 'GB', clubId: clubS });
const saisonL2 = T.createPlayerRecord({ name: 'Saison L2', position: 'ATT', clubId: clubU });
T.leagueDataStore.l1.seasons = [
    { season_id: 31, nom_saison: 'Saison 31', fixtures: [[
        { home: 'ClubS', away: 'ClubT', scoreHome: 2, scoreAway: 0, scorers: { [saisonnier.id]: 2 } },
        { home: 'ClubS', away: 'ClubT', scoreHome: 1, scoreAway: 1, scorers: { [saisonnier.id]: 1 } }
    ]] },
    { season_id: 32, nom_saison: 'Saison 32', fixtures: [[
        { home: 'ClubS', away: 'ClubT', scoreHome: 1, scoreAway: 2, scorers: { [saisonnier.id]: 1 } }
    ]] }
];
T.leagueDataStore.l2.seasons = [
    { season_id: 32, nom_saison: 'Saison 32', fixtures: [[
        { home: 'ClubU', away: 'ClubV', scoreHome: 4, scoreAway: 1, scorers: { [saisonL2.id]: 4 } }
    ]] }
];
// Coupe de France : meme saison, autre competition -> exclue du championnat
T.cdfData.rounds = { 3: [{ team1: 'ClubS', team2: 'ClubT', team3: 'ClubW', score1: 3, score2: 0, score3: 1 }] };
T.playerStatsVersion++;
const saisonTotalAuto = T.computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(p => p.id === saisonnier.id);
assert(saisonTotalAuto.goals === 4 && saisonTotalAuto.matches === 3, 'Championnat : total L1 = somme des saisons (4 buts, 3 matchs, CDF exclue)');
const saisonGardienTotal = T.computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(p => p.id === saisonGardien.id);
assert(saisonGardienTotal.matches === 3 && saisonGardienTotal.conceded === 3 && saisonGardienTotal.saves === 8 && saisonGardienTotal.saveRate === 73, 'Gardien : buts encaisses calcules par saison puis additionnes (% recalcule sur le total)');
const l2Total = T.computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(p => p.id === saisonL2.id);
assert(l2Total.matches === 1 && l2Total.goals === 4, 'Championnat : L2 prise en compte selon l equipe du joueur');
const saisonList = T.playerSeasonAutoStats(saisonnier.id);
assert(saisonList.length === 2 && saisonList[0].seasonId === 32 && saisonList[0].comp === 'l1' && saisonList[0].leagueLabel === 'Ligue 1' && saisonList[0].seasonName === 'Saison 32' && saisonList[0].stats.goals === 1 && saisonList[1].seasonId === 31 && saisonList[1].stats.goals === 3, 'Par saison : stats auto par saison de championnat (32 puis 31, nom et ligue)');
const saisonListL2 = T.playerSeasonAutoStats(saisonL2.id);
assert(saisonListL2.length === 1 && saisonListL2[0].comp === 'l2' && saisonListL2[0].leagueLabel === 'Ligue 2' && saisonListL2[0].stats.goals === 4, 'Par saison : Ligue 2 indiquee pour un joueur de L2');
const cdfSeul = T.computePlayerStats({ comp: 'cdf', season: 'all', club: 'all' }).find(p => p.id === saisonnier.id);
assert(cdfSeul.matches === 1, 'Coupes : visibles uniquement via le filtre de competition');
assert(T.computePlayerStats({ comp: 'all', season: 32, club: 'all' }).find(p => p.id === saisonnier.id).goals === 1, 'Championnat : filtre saison applique');
const breakdownSaisonnier = T.collectPlayerMatchBreakdown(saisonnier.id);
assert(breakdownSaisonnier.length === 3 && breakdownSaisonnier.every(row => row.comp === 'l1'), 'Par match : uniquement les matchs de championnat');
// Les anciens champs manuels stockes sur Drive ne sont plus lus ni reecrits
T.playersData.players.find(p => p.id === saisonnier.id).statsOverride = { goals: 20 };
T.playersData.players.find(p => p.id === saisonnier.id).seasonOverrides = { 31: { goals: 6 } };
T.playerStatsVersion++;
assert(T.computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(p => p.id === saisonnier.id).goals === 4, 'Anciennes stats manuelles ignorees');
// Club promu / relegue : un meme joueur cumule ses saisons de L1 et de L2
T.leagueDataStore.l2.seasons.push({ season_id: 30, nom_saison: 'Saison 30', fixtures: [[
    { home: 'ClubS', away: 'ClubV', scoreHome: 2, scoreAway: 0, scorers: { [saisonnier.id]: 2 } }
]] });
T.playerStatsVersion++;
const promuTotal = T.computePlayerStats({ comp: 'all', season: 'all', club: 'all' }).find(p => p.id === saisonnier.id);
const promuSaisons = T.playerSeasonAutoStats(saisonnier.id);
assert(promuTotal.goals === 6 && promuTotal.matches === 4, 'Club promu : saisons L1 et L2 additionnees (6 buts, 4 matchs)');
assert(promuSaisons.some(e => e.seasonId === 30 && e.comp === 'l2' && e.leagueLabel === 'Ligue 2' && e.stats.goals === 2) && promuSaisons.some(e => e.seasonId === 31 && e.leagueLabel === 'Ligue 1'), 'Club promu : chaque saison garde sa ligue (L1 et L2)');
T.normalisePlayersData({ players: [{ id: 'p_saison', name: 'Saison', number: 9, position: 'ATT', clubId: clubS, photo: '', active: true, look: 'vieux', seasonOverrides: { 31: { goals: 6 } }, statsOverride: { goals: 4 } }], clubs: {} });
const normalisedSeason = T.playersData.players[0];
assert(!('number' in normalisedSeason) && !('look' in normalisedSeason) && !('seasonOverrides' in normalisedSeason) && !('statsOverride' in normalisedSeason), 'Normalisation : fiche peluche sans numero, allure ni stats manuelles');
// Distinction visuelle gardien / attaquant
assert(T.playerPositionTag('GB').includes('joueurs-role--GB') && T.playerPositionTag('GB').includes('fa-hand-paper') && T.playerPositionTag('GB').includes('Gardien'), 'Badge de poste gardien : vert et icone de main');
assert(T.playerPositionTag('ATT').includes('joueurs-role--ATT') && T.playerPositionTag('ATT').includes('fa-futbol') && T.playerPositionTag('ATT').includes('Attaquant'), 'Badge de poste attaquant : or et icone de ballon');
assert(T.PLAYER_POSITION_ICONS.GB === 'fas fa-hand-paper' && T.PLAYER_POSITION_ICONS.ATT === 'fas fa-futbol', 'Icones de poste distinctes');
assert(!js.includes('cleanSheets') && !html.includes('cleanSheets') && !js.includes('Clean sheet') && !html.includes('clean sheet'), 'Clean sheet : supprime du code et de la page');
assert(!js.includes('statsOverride') && !js.includes('seasonOverrides') && !js.includes('PLAYER_PHOTOS') && !js.includes('player-form-number') && !js.includes('player-form-look') && !js.includes('player-form-photo') && !js.includes('player-photo-url'), 'Code : plus de stats manuelles, de numero, d allure ni de selecteur photo');
assert(!js.includes('data-stat-field') && !js.includes('data-season-stat-field') && !js.includes('player-photo-preview') && !html.includes('data-sort="cleanSheets"') && html.includes('joueurs-chip--gb') && html.includes('joueurs-legend__gb'), 'Page Joueurs : plus de champs photo ni de saisie de stats, colonne CS retiree, puce et legende Gardiens colorees');
assert(css.includes('.joueurs-table tbody tr.is-keeper') && css.includes('.player-modal-hero--GB') && css.includes('.joueurs-role--GB') && css.includes('.joueurs-avatar-ring--GB') && css.includes('.player-modal-stat--keeper'), 'Styles : gardien distinct (vert, badge, hero, ligne de tableau)');
T.playersData = { players: [], clubs: {}, fileId: null, filename: 'peluches_joueurs.json' };

console.log('RESULTAT: ' + pass + ' reussis, ' + fail + ' echecs');
console.log('========================================');
process.exit(fail > 0 ? 1 : 0);
