// Flora2050. Données en zones (voir script/build_zone.py) :
//   dati/base.json        espèces, photos, pépinières, couverture des mailles avec la région d'origine Végétal local
//   dati/zone/I_J.json    espèces observées par maille, chargées à la demande
//   dati/distrib/CD.json  répartition d'une espèce (fiche), chargée à la demande
const COND = [   // indice dans la ligne espèce, libellés aux deux bouts de l'échelle EIVE (0–10)
  { k: 'L', i: 7, nom: 'Lumière',   bas: 'ombre profonde', haut: 'plein soleil', def: 7 },
  { k: 'M', i: 4, nom: 'Humidité',  bas: 'très sec',       haut: 'inondé',       def: 5, mots: ['très sec', 'plutôt sec', 'moyen', 'frais à humide', 'humide à inondé'] },
  { k: 'R', i: 6, nom: 'Sol (pH)',  bas: 'très acide',     haut: 'calcaire',     def: 6 },
  { k: 'N', i: 5, nom: 'Fertilité', bas: 'très pauvre',    haut: 'très riche',   def: 5 },
];
const STATUT = { P: 'indigène', E: 'endémique', S: 'subendémique', C: 'cryptogène', I: 'introduite', J: 'envahissante',
                 M: 'introduite non établie', B: 'occasionnelle', Y: 'introduite éteinte' };
const INDIGENE = new Set(['P', 'E', 'S']);
// Italie : statut par région d'après la checklist de la flore d'Italie (Bartolucci et al. 2024, Galasso et al. 2024),
// D.it[i] = [nom italien, une lettre par région dans l'ordre de D.regioni_it, 1 si endémique d'Italie]
const NOMS_REG_IT = { FVG: 'Frioul-Vénétie julienne', VEN: 'Vénétie', TAA: 'Trentin-Haut-Adige', LOM: 'Lombardie', PIE: 'Piémont',
  VDA: 'Vallée d\'Aoste', LIG: 'Ligurie', EMR: 'Émilie-Romagne', TOS: 'Toscane', UMB: 'Ombrie', MAR: 'Marches', ABR: 'Abruzzes',
  MOL: 'Molise', LAZ: 'Latium', CAM: 'Campanie', CAL: 'Calabre', BAS: 'Basilicate', PUG: 'Pouilles', SIC: 'Sicile', SAR: 'Sardaigne' };
const STATUT_IT = { N: 'indigène', I: 'envahissante', T: 'naturalisée', C: 'occasionnelle', '-': 'absente de la checklist régionale', '?': 'absente de la checklist d\'Italie' };
let regItSite = null;                                                // indice de la région italienne du site, ou null hors d'Italie
const nomRegIt = () => regItSite == null ? '' : NOMS_REG_IT[D.regioni_it[regItSite]];
const statutIt = i => regItSite == null ? null : (D.it[i]?.[1][regItSite] ?? '?');
const indigeneIci = i => regItSite == null ? INDIGENE.has(D.specie[i][3]) : statutIt(i) === 'N';
const majuscule = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const nomCommun = (i, s) => s[1] || majuscule(D.it[i]?.[0]) || s[0];
const lienFiche = s => s[9] > 0 ? `<a href="https://inpn.mnhn.fr/espece/cd_nom/${s[9]}" target="_blank" rel="noopener">fiche INPN</a>`
                                : `<a href="https://www.gbif.org/species/${-s[9]}" target="_blank" rel="noopener">fiche GBIF</a>`;
const PORTS = [['arbre', 'Arbres'], ['arbuste', 'Arbustes'], ['sous-arbrisseau', 'Sous-arbrisseaux'], ['grimpante', 'Grimpantes'],
               ['vivace', 'Vivaces'], ['bulbeuse', 'Bulbeuses'], ['graminoide', 'Graminées, laîches'], ['fougere', 'Fougères'],
               ['annuelle', 'Annuelles'], ['aquatique', 'Aquatiques'], ['', 'Port inconnu']];
const NOM_PORT = { 'arbre': 'arbre', 'arbuste': 'arbuste', 'sous-arbrisseau': 'sous-arbrisseau', 'grimpante': 'grimpante', 'vivace': 'vivace',
                   'bulbeuse': 'bulbeuse', 'graminoide': 'graminoïde', 'fougere': 'fougère', 'annuelle': 'annuelle', 'aquatique': 'aquatique' };
const portsActifs = new Set();      // vide = tous
// usages (data/usi.json : u.n nicchia climatica, u.c [villes, arbres, alignement, plantés récemment], u.a allergie RNSA 0/1/2)
const USAGES = [
  ['alignement', 'Arbre d\'alignement', (s, u) => u?.c?.[2] >= 50, 'planté en alignement (≥ 50 arbres de rue) à Paris, Bordeaux, Rennes ou Lyon'],
  ['ville', 'Arbre de ville', (s, u) => u?.c?.[0] >= 2, 'planté (≥ 30 arbres) dans au moins 2 des 8 villes'],
  ['recent', 'Planté récemment en ville', (s, u) => u?.c?.[3] >= 100, 'au moins 100 jeunes arbres ou plantations depuis 2015 dans les inventaires'],
  ['guide', 'Guide des essences de Paris', (s, u) => u?.g?.[2].includes('1'), 'retenu par le Guide des essences de la Ville de Paris pour au moins un site de plantation'],
  ['petit', 'Petit développement (≤ 8 m)', s => s[11] > 0 && s[11] <= 80, 'hauteur adulte LEDA ≤ 8 m : petits jardins, cours, pieds d\'immeuble'],
  ['sec', 'Résiste à la sécheresse', (s, u) => (s[4] >= 0 && s[4] <= 35) || u?.n?.[2] <= 60 || u?.p?.[1] === 2, 'humidité EIVE ≤ 3,5, ou présente là où l\'été cumule moins de 60 mm, ou « tolérant » à la sécheresse du sol pour Plaine Commune (Plan Arbre 2030)'],
  ['pollen', 'Sans pollen très allergisant', (s, u) => u?.a !== 2, 'exclut le potentiel allergisant « fort » du RNSA (bouleaux, cyprès, frênes, graminées…)'],
  ['mellifere', 'Mellifère', (s, u) => u?.m && Math.max(u.m[0], u.m[1]) >= 2, 'intérêt nectar ou pollen ≥ 2 sur 3 dans la Liste de plantes attractives pour les abeilles (Ministère de l\'Agriculture, 2017), pour l\'espèce ou son genre'],
  ['sols', 'Sols pollués', (s, u) => u?.f?.some(e => e[0] !== 'A'), 'plantes citées pour stabiliser, extraire ou dégrader les polluants des sols (guide ADEME-INERIS 2017 et publications scientifiques) : liste courte, chaque fiche donne sa source'],
  ['sanstox', 'Ni toxique ni irritante', (s, u) => !/[134]/.test(u?.t || ''), 'exclut les plantes toxiques par ingestion, irritantes ou phototoxiques de l\'arrêté du 4 septembre 2020 (cours d\'école, crèches, jardins partagés)'],
];
const usagesActifs = new Set();
// parasites obligatoires et plantes sans chlorophylle (vivent des champignons du sol) : ni plantation ni pépinière
const NON_PLANTABLES = new Set(['Viscum', 'Loranthus', 'Arceuthobium', 'Cuscuta', 'Orobanche', 'Phelipanche', 'Lathraea', 'Cytinus', 'Cynomorium',
  'Monotropa', 'Hypopitys', 'Neottia', 'Epipogium', 'Limodorum', 'Corallorhiza']);
// hémiparasites : vivent en partie sur les racines d'autres plantes ; se sèment au pied de leurs hôtes, ne s'achètent pas en godet
const HEMIPARASITES = new Set(['Rhinanthus', 'Melampyrum', 'Euphrasia', 'Odontites', 'Pedicularis', 'Thesium', 'Bartsia', 'Bellardia', 'Parentucellia', 'Tozzia']);
// inventaires (même ordre que script/usi.py) ; « récent » selon la ville : null = pas de donnée
const VILLES = [['Paris', 'arbres « jeunes »'], ['Bordeaux', 'plantés depuis 2015'], ['Rennes', null],
                ['Toulouse', 'stade « jeune »'], ['Nantes', 'moins de 20 ans'], ['Strasbourg', null],
                ['Lyon', 'plantés depuis 2015'], ['Metz', null]];
// schede RHS (Royal Horticultural Society), aggiunte a mano: nome GBIF → id della pagina rhs.org.uk/plants/ID
const RHS = { 'Celtis australis': '28947/celtis-australis', 'Gleditsia triacanthos': '33602/gleditsia-triacanthos',
  'Koelreuteria paniculata': '9772/koelreuteria-paniculata', 'Styphnolobium japonicum': '231724/styphnolobium-japonicum',
  'Zelkova serrata': '19206/zelkova-serrata', 'Zelkova carpinifolia': '79372/zelkova-carpinifolia', 'Tilia tomentosa': '18245/tilia-tomentosa',
  'Carpinus ostrya': '12012/ostrya-carpinifolia', 'Ostrya carpinifolia': '12012/ostrya-carpinifolia', 'Quercus cerris': '14246/quercus-cerris',
  'Quercus frainetto': '14253/quercus-frainetto', 'Fraxinus ornus': '7316/fraxinus-ornus' };
// pour les autres espèces : la recherche RHS sur le nom latin (les fiches RHS sont sous droits réservés : lien seulement)
const urlRHS = nom => RHS[nom] ? `https://www.rhs.org.uk/plants/${RHS[nom]}/details` : `https://www.rhs.org.uk/plants/search-results?query=${encodeURIComponent(nom)}`;
const lienRHS = s => ` · <a href="${urlRHS(s[0])}" target="_blank" rel="noopener">${RHS[s[0]] ? 'fiche RHS' : 'RHS'}</a>`;
// Guide des essences de Paris (u.g, script/guide_paris.py) : sites de plantation, exposition, sols, dans l'ordre des chaînes 0/1
const GUIDE_SITES = ['alignement', 'place', 'espaces verts', 'cimetière', 'cœur d’îlot', 'cour d’école', 'forêt urbaine', 'noue et bassin', 'quai et berge', 'espace intermédiaire'];
const GUIDE_EXPO = ['soleil', 'mi-ombre', 'ombre'], GUIDE_EAU = ['saturé', 'humide', 'frais', 'mésophile', 'sec'];
const GUIDE_TAILLE = { P: 'petit', M: 'moyen', G: 'grand' }, GUIDE_IND = { R: 'indigène d’Île-de-France', N: 'indigène en France', E: 'exotique', H: 'horticole' };
const pris = (bits, noms) => noms.filter((_, k) => bits[k] === '1');
function guideHTML(g) {
  const sites = pris(g[2], GUIDE_SITES), pdf = g[6] ? `https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/fiches-essences-du-guide-des-essences-de-paris/files/${g[6]}` : '';
  return `<div><b>Guide des essences de Paris</b> : ${sites.length ? `à planter en ${sites.join(', ')}` : '<b>déconseillé</b> par la Ville'} ;
    ${[GUIDE_TAILLE[g[0]] && `développement ${GUIDE_TAILLE[g[0]]}`, g[1] && `port ${g[1].toLowerCase()}`, GUIDE_IND[g[5]]].filter(Boolean).join(', ')} ;
    exposition ${pris(g[3], GUIDE_EXPO).join(', ') || '–'} ; sols ${pris(g[4], GUIDE_EAU).join(', ') || '–'}${g[7].length ? ` ; aussi ${g[7].join(', ')}` : ''}${pdf ? ` · <a href="${pdf}" target="_blank" rel="noopener">fiche PDF</a>` : ''}</div>${guidePdfHTML(g[8])}`;
}
// champs lus dans la fiche PDF (script/guide_paris_ocr.py, lecture automatique : à vérifier sur la fiche)
function guidePdfHTML(x) {
  if (!x || !Object.keys(x).length) return '';
  const SV = ['climat local', 'eau', 'biodiversité'];
  const l = [
    x.fl && `floraison ${floraison(x.fl)}${x.ft ? ` (${x.ft.replace(/^./, c => c.toLowerCase())})` : ''}`, x.fr && `fructification ${floraison(x.fr)}`,
    x.sv && x.sv.some(v => v != null) && `services Sésame ${x.sv.map((v, k) => v != null ? `${SV[k]} ${v}/10` : '').filter(Boolean).join(', ')}`,
    x.sec && `sécheresse : ${x.sec.replace(/^./, c => c.toLowerCase())}`, x.ch && `chaleur : ${x.ch.replace(/^./, c => c.toLowerCase())}`, x.ru && `rusticité : ${x.ru.replace(/^./, c => c.toLowerCase())}`,
    x.ta && `taille : ${x.ta.replace(/^./, c => c.toLowerCase())}`, x.ec === 'Oui' && 'sensible aux échaudures', x.dr === 'Oui' && 'drageonne', x.ep === 'Oui' && 'épineux',
    x.ge && !/^(aucune?|ras|non)\b/i.test(x.ge) && `gêne : ${x.ge.replace(/^./, c => c.toLowerCase())}`].filter(Boolean);
  return l.length ? `<div class="guide-pdf"><small>${l.join(' ; ')}</small></div>` : '';
}
// Plaine Commune, Plan Arbre 2030 : liste des essences présumées adaptées au changement climatique (u.p, script/plaine_commune.py)
function plaineHTML(p) {
  const SEC = ['modérément sensible', 'modérément tolérant', 'tolérant'], RUST = ['peu rustique', 'modérément rustique', 'très rustique'],
        IDRO = ['sensible', 'modérément sensible', 'modérément tolérant', 'tolérant'];
  return `<div><b>Plaine Commune, essences adaptées au changement climatique</b>${p[0] === 'd' ? ' (« idées pour demain », disponibilité à vérifier)' : ''} :
    sécheresse du sol ${SEC[p[1]]}${p[2] ? ', résiste à la cavitation' : ''} ; ${RUST[p[3]]} ; engorgement ${IDRO[p[4]] || '–'}
    · <a href="https://plainecommune.fr/fileadmin/user_upload/Portail_Plaine_Commune/2_Projets/Plan_Arbre/Liste_des_essences_pr%C3%A9sum%C3%A9es_adapt%C3%A9es_au_changement_climatique.pdf" target="_blank" rel="noopener">liste 2023</a></div>`;
}
// Liste de plantes attractives pour les abeilles, MAA 2017 (u.m, script/mellifere.py) : [nectar 0-3, pollen 0-3, confiance 1-3, floraison 12×0/1, genre, *]
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const points = (v, n = 3) => '●'.repeat(v) + '○'.repeat(n - v);
function floraison(b) {                       // «avril–juin» ; les floraisons d'hiver passent de décembre à février
  const on = [...b].map(Number), deb = on.findIndex((x, k) => x && !on[(k + 11) % 12]);
  if (deb < 0) return on.every(Boolean) ? 'toute l\'année' : '';
  let fin = deb; while (on[(fin + 1) % 12] && (fin + 1) % 12 !== deb) fin = (fin + 1) % 12;
  return deb === fin ? MOIS[deb] : `${MOIS[deb]}–${MOIS[fin]}`;
}
function melliHTML(m, nom) {
  return `<div><b>Abeilles</b> : nectar ${points(m[0])}, pollen ${points(m[1])}${floraison(m[3]) ? ` ; floraison ${floraison(m[3])}` : ''}
    ${m[4] ? `(valeur donnée pour le genre <i>${nom.split(' ')[0]}</i>) ` : ''}${m[5] ? '; peut devenir envahissante dans certains milieux ' : ''}
    · <a href="https://agriculture.gouv.fr/telecharger/85673" target="_blank" rel="noopener">liste du Ministère de l'Agriculture, 2017</a> (confiance ${points(m[2])})</div>`;
}
// Baseflor, Julve 1998 ff. (u.b, script/baseflor.py) : [floraison 12×0/1, couleurs « jaune,blanc », type biologique, 1 = pollinisée par le vent]
// Baseflor n'a ni rouge ni violet : « rose » couvre aussi les rouges et pourpres, « bleu » les violets
const COUL = { jaune: ['#e8c22e', 'jaunes'], blanc: ['#f7f4ec', 'blanches'], rose: ['#d9739b', 'roses à pourpres'], bleu: ['#6f7fd1', 'bleues à violettes'],
  vert: ['#9bb36a', 'vertes'], marron: ['#8b5e3c', 'brunes'], noir: ['#3a3a3a', 'noires'] };
// fleurs discrètes : pollinisées par le vent (chatons, épillets), sauf si la liste MAA en fait une plante pour les abeilles (tilleuls, saules)
const discrete = i => { const u = D.usi[i]; return !!u?.b?.[3] && !(u.m && Math.max(u.m[0], u.m[1]) >= 2); };
const couleurs = i => discrete(i) ? [] : (D.usi[i]?.b?.[1] || '').split(',').filter(c => COUL[c]);
const DISC = 'fleurs discrètes, pollinisées par le vent';
const pastilles = i => discrete(i) ? `<span class="coul disc" title="${DISC}"></span>` : couleurs(i).map(c => `<span class="coul" style="background:${COUL[c][0]}" title="fleurs ${COUL[c][1]}"></span>`).join('');
const nomCouleurs = i => discrete(i) ? DISC : couleurs(i).map(c => COUL[c][1]).join(', ');
const URL_BASEFLOR = 'https://www.tela-botanica.org/projets/phytosociologie/porte-documents/';
function fleursHTML(i) {
  const b = D.usi[i]?.b; if (!b || !(b[0] || couleurs(i).length || discrete(i))) return '';
  const c = discrete(i) || couleurs(i).length;
  return `<div><b>Fleurs</b> : ${c ? `${pastilles(i)} ${nomCouleurs(i)}` : ''}${b[0] && c ? ' ; ' : ''}${b[0] ? `floraison ${floraison(b[0])}` : ''}${socialite(i) ? ` · plantation ${SOCIAL[socialite(i)][1]} (${SOCIAL[socialite(i)][0]}, estimée)` : ''}
    · <a href="${URL_BASEFLOR}" target="_blank" rel="noopener">Baseflor</a> (Julve, flore de France)</div>`;
}
// socialité de Hansen & Stahl (Die Stauden und ihre Lebensbereiche) : comment planter une vivace, de l'individu isolé à la nappe.
// Estimée ici d'après le mode de croissance (type biologique Baseflor : stolons, rhizomes, tiges couchées, touffes, rosettes, bulbes) et la hauteur.
const SOCIAL = { I: ['I', 'isolée ou par 1 à 3'], II: ['II', 'par petits groupes de 3 à 10'], III: ['III', 'par groupes de 10 à 20'],
  IV: ['IV', 'en colonies, par nappes'], V: ['V', 'en grandes surfaces'], S: ['IV', 'à semer, en nappe'] };
function socialite(i) {
  const s = D.specie[i], p = s[10], h = s[11], tb = (D.usi[i]?.b?.[2] || '').replace(/\(.*?\)/g, '').toLowerCase();
  if (!['vivace', 'graminoide', 'fougere', 'bulbeuse', 'annuelle', 'sous-arbrisseau'].includes(p)) return null;
  if (p === 'annuelle' || /^t/.test(tb)) return 'S';                             // annuelles : semis en nappe
  if (p === 'bulbeuse' || /bul|tub/.test(tb)) return 'III';
  if (/sto|rhi|rep|cou|rpt/.test(tb)) return h > 0 && h <= 4 ? 'V' : 'IV';        // s'étendent : stolons, rhizomes, tiges couchées
  if (/^c/.test(tb) && h > 0 && h <= 6) return 'IV';                              // chaméphytes bas : tapis (thym, pervenche)
  if (h <= 0) return null;
  if (p === 'graminoide') return h >= 15 ? 'I' : h >= 5 ? 'II' : 'III';           // les grandes touffes isolées : miscanthus, herbe de la pampa
  return h >= 10 ? 'I' : h >= 5 ? 'II' : 'III';                                   // touffes et rosettes : selon la hauteur
}
// arrêté du 4 septembre 2020 (u.t, script/tossiche.py) : 1 toxique par ingestion · 2 pollen allergisant · 3 réactions cutanéomuqueuses · 4 phytophotodermatose
const TOX = { 1: 'toxique en cas d\'ingestion', 2: 'pollen allergisant', 3: 'irritante pour la peau, les yeux, la bouche', 4: 'brûlures de la peau au soleil après contact' };
// sols pollués et air (u.f, script/fitorimediazione.py) : [[rôle, polluants, note, source, url], …]
const FITO = { E: 'Sols pollués, phytoextraction', S: 'Sols pollués, phytostabilisation', D: 'Sols pollués, dégradation', A: 'Air, particules' };
const fitoHTML = f => f.map(([r, pol, note, src, url]) => `<div><b>${FITO[r]}</b> (${pol}) : ${note} · ${url ? `<a href="${url}" target="_blank" rel="noopener">${src}</a>` : src}</div>`).join('');
const toxHTML = t => `<div><b>Santé</b> : ${[...t].map(c => TOX[c]).join(' ; ')}
  · <a href="https://www.legifrance.gouv.fr/search/all?query=SSAP2009553A" target="_blank" rel="noopener">arrêté du 4 septembre 2020</a> (information obligatoire à la vente)</div>`;
const SANS_ALIGN = new Set(['Toulouse', 'Nantes', 'Strasbourg', 'Metz']);    // inventaires sans la mention alignement
const villesDe = (u, k) => (u?.v || []).map((x, j) => [VILLES[j][0], x[k]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
const PERIODES = { att: 'aujourd\'hui (1981–2010)', ssp370: '2041–2070, réchauffement modéré (SSP3-7.0)', ssp585: '2041–2070, réchauffement fort (SSP5-8.5)' };
let periode = (location.hash.match(/c=(ssp370|ssp585)/) || [, 'att'])[1];      // lien partageable : …#48.85,2.35&c=ssp370
const vignette = f => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=160`;
const hauteur = dm => dm < 0 ? '' : dm >= 10 ? `${Math.round(dm / 10)} m` : `${dm * 10} cm`;
const TOL = 2.5;          // écart maximal accepté sur chaque condition (échelle 0–10)

let D, choix = null, marque = null, carre = null, regionSite = null;
const etat = Object.fromEntries(COND.map(c => [c.k, { on: true, v: c.def }]));
const palette = JSON.parse(localStorage.getItem('palette') || '[]');
const masquees = new Set(JSON.parse(localStorage.getItem('masquees') || '[]'));   // plantes retirées de la liste (nom latin)
const $ = s => document.querySelector(s);

// --- carte (rendu canvas : des milliers de mailles restent fluides)
const carte = L.map('carte', { preferCanvas: true }).setView([46.6, 2.4], 5);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(carte);
// choix du site (étape 1) : clic sur la carte, bouton ◎ ou adresse
function choisitSite(p, zoom) {
  choix = L.latLng(p);
  if (zoom) carte.setView(choix, Math.max(carte.getZoom(), zoom));
  majPeriode(); dessine(); calcule(); majPassi();
}
carte.on('click', e => choisitSite(e.latlng));
// bouton « Me localiser » : le GPS du téléphone choisit le site (utile sur le terrain)
const Ici = L.Control.extend({ options: { position: 'topleft' }, onAdd() {
  const b = L.DomUtil.create('button', 'ici');
  b.type = 'button'; b.title = 'Me localiser'; b.setAttribute('aria-label', 'Me localiser'); b.textContent = '◎';
  L.DomEvent.disableClickPropagation(b);
  b.onclick = () => {
    if (!navigator.geolocation) return alert('La localisation n\'est pas disponible sur cet appareil.');
    b.classList.add('attente');
    navigator.geolocation.getCurrentPosition(p => {
      b.classList.remove('attente');
      choisitSite([p.coords.latitude, p.coords.longitude], 10);
    }, err => { b.classList.remove('attente'); alert('Position indisponible : ' + err.message); },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  };
  return b;
} });
new Ici().addTo(carte);
const h = location.hash.match(/^#(-?[\d.]+),(-?[\d.]+)/);           // lien partageable : …/#48.85,2.35
if (h) { choix = L.latLng(+h[1], +h[2]); carte.setView(choix, 8); }

// --- conditions
$('#conditions').innerHTML = COND.map(c => `
  <div class="cond" id="c-${c.k}">
    <div class="titre"><label class="case"><input type="checkbox" checked data-k="${c.k}"> <b>${c.nom}</b></label>
      <span class="val" id="v-${c.k}"></span></div>
    <input type="range" min="0" max="10" step="0.5" value="${c.def}" data-k="${c.k}">
    <div class="bornes"><span>${c.bas}</span><span>${c.haut}</span></div>
  </div>`).join('');
const mot = (c, v) => c.mots ? c.mots[v <= 2 ? 0 : v <= 4 ? 1 : v < 6 ? 2 : v < 8 ? 3 : 4]   // mêmes seuils ; l'humidité a ses propres mots (6 = sol frais, pas inondé)
  : v <= 2 ? c.bas : v >= 8 ? c.haut : v <= 4 ? 'plutôt ' + c.bas.replace(/^très /, '') : v >= 6 ? 'plutôt ' + c.haut.replace(/^(très|plein) /, '') : 'moyen';
function majCond() {
  for (const c of COND) {
    $(`#v-${c.k}`).textContent = etat[c.k].on ? `${etat[c.k].v} · ${mot(c, etat[c.k].v)}` : 'indifférent';
    $(`#c-${c.k}`).classList.toggle('off', !etat[c.k].on);
  }
}
$('#conditions').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return;
  if (e.target.type === 'checkbox') etat[k].on = e.target.checked; else etat[k].v = +e.target.value;
  majCond(); calcule();
});
majCond();
$('#ports').innerHTML = PORTS.map(([k, l]) => `<button class="puce" data-port="${k}">${l}</button>`).join('');
$('#ports').addEventListener('click', e => {
  const k = e.target.dataset.port; if (k === undefined || e.target.disabled) return;
  portsActifs.has(k) ? portsActifs.delete(k) : portsActifs.add(k);
  e.target.classList.toggle('on', portsActifs.has(k)); majCompat(); calcule();
});
// usages « arbre » (inventaires des villes) : seulement arbres et arbustes ; un port herbacé les rend sans objet, et inversement
const LIGNEUX = new Set(['arbre', 'arbuste']), USAGES_ARBRE = new Set(['alignement', 'ville', 'recent', 'guide']);
function majCompat() {
  const usArbre = [...usagesActifs].some(u => USAGES_ARBRE.has(u)), portHerbe = [...portsActifs].some(p => !LIGNEUX.has(p));
  for (const b of $('#ports').children) {
    const off = usArbre && !LIGNEUX.has(b.dataset.port);
    b.disabled = off; b.title = off ? 'Sans objet avec un usage « arbre de ville » : les inventaires des villes ne comptent que les arbres et arbustes' : '';
  }
  for (const b of $('#usages').children) {
    const off = portHerbe && USAGES_ARBRE.has(b.dataset.usage);
    b.disabled = off; b.title = off ? 'Sans objet pour les ports herbacés choisis : seulement arbres et arbustes' : USAGES.find(u => u[0] === b.dataset.usage)[3];
  }
}
function majPeriode(ecrire = true) {
  for (const b of $('#periodes').children) b.classList.toggle('on', b.dataset.periode === periode);
  if (choix && ecrire) history.replaceState(null, '', `#${choix.lat.toFixed(4)},${choix.lng.toFixed(4)}${periode !== 'att' ? '&c=' + periode : ''}`);
}
majPeriode(false);                                                   // au chargement, garder le lien tel quel (fiche p=…)
$('#usages').innerHTML = USAGES.map(([k, l, , t]) => `<button class="puce" data-usage="${k}" title="${t}">${l}</button>`).join('');
$('#usages').addEventListener('click', e => {
  const k = e.target.dataset.usage; if (!k || e.target.disabled) return;
  usagesActifs.has(k) ? usagesActifs.delete(k) : usagesActifs.add(k);
  e.target.classList.toggle('on', usagesActifs.has(k)); majCompat(); calcule();
});
$('#periodes').addEventListener('click', e => {
  const k = e.target.dataset.periode; if (!k) return;
  periode = k; majPeriode(); calcule();
});
$('#climat').addEventListener('click', e => {
  if (e.target.id !== 'voir-ana' || !calqueAna) return;
  e.preventDefault();
  const pts = [choix]; calqueAna.eachLayer(l => l.getLatLng && pts.push(l.getLatLng()));
  carte.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
});
$('#climat').addEventListener('input', e => { if (['analogues', 'limite'].includes(e.target.id)) calcule(); });
for (const id of ['#rayon', '#indigenes', '#vl', '#rares']) $(id).addEventListener('input', () => { dessine(); calcule(); });

// --- données
const coin = (i, j) => [D.origine[0] + i * D.passo[0], D.origine[1] + j * D.passo[1]];
fetch('dati/base.json').then(r => r.json()).then(d => {
  D = d; D.zones = new Map();
  D.region = new Map(d.copertura.map(([i, j, r]) => [`${i},${j}`, r]));
  D.clim = new Map(d.copertura.filter(c => c[3]).map(([i, j, , v]) => [`${i},${j}`, { i, j, att: v.slice(0, 5), ssp370: v.slice(5, 10), ssp585: v.slice(10, 15) }]));
  $('#maj').textContent = `Données du ${d.creato}` + (d.doi ? `, GBIF doi:${d.doi}.` : '.');
  const [dl, dn] = d.passo;
  for (const [i, j] of d.copertura) { const [a, b] = coin(i, j); L.rectangle([[a, b], [a + dl, b + dn]], { weight: 0, fillOpacity: .07, fillColor: '#3d6b35', interactive: false }).addTo(carte); }
  rendPalette(); dessine(); calcule();
  const hp = location.hash.match(/p=(-?\d+)/);                       // fiche partageable : …/#p=79734 (code TAXREF)
  if (hp) { const i = D.specie.findIndex(s => s[9] === +hp[1]); if (i >= 0) afficheFiche(i); }
  const pp = new URLSearchParams(location.search).get('palette');    // palette partagée : ?palette=79734,-2882803 (TAXREF, ou −GBIF)
  if (pp) { const codes = pp.split(',').map(Number); vuePalette(D.specie.flatMap((s, i) => codes.includes(s[9]) ? [i] : []), true); }
});
function zone(z) {                                                   // une zone = un fichier, gardé en mémoire
  if (!D.zones.has(z)) D.zones.set(z, fetch(`dati/zone/${z}.json`).then(r => r.ok ? r.json() : {}).catch(() => ({})));
  return D.zones.get(z);
}

function cadre(p) {
  const [dl, dn] = D.passo, r = +$('#rayon').value;
  const i0 = Math.floor((p.lat - D.origine[0]) / dl + 1e-9), j0 = Math.floor((p.lng - D.origine[1]) / dn + 1e-9);
  const [sud, ouest] = coin(i0 - r, j0 - r), [nord, est] = coin(i0 + r + 1, j0 + r + 1);
  return { i0, j0, r, sud, ouest, nord, est };
}
async function maillesAutour(p) {
  const z = cadre(p), [ti, tj] = D.riquadro, res = [];
  for (let i = z.i0 - z.r; i <= z.i0 + z.r; i++) for (let j = z.j0 - z.r; j <= z.j0 + z.r; j++) {
    const c = (await zone(`${Math.floor(i / ti)}_${Math.floor(j / tj)}`))[`${i},${j}`];
    if (c) res.push(c);
  }
  const r = D.region.get(`${z.i0},${z.j0}`);
  return { ...z, res, region: r >= 0 ? D.regioni[r] : null, regIt: D.celle_it?.[`${z.i0},${z.j0}`] ?? null };
}

function dessine() {
  if (!choix || !D) return;
  const z = cadre(choix);
  if (marque) marque.remove(); if (carre) carre.remove();
  marque = L.circleMarker(choix, { radius: 6, color: '#b5782a', weight: 2, fillOpacity: .8 }).addTo(carte);
  carre = L.rectangle([[z.sud, z.ouest], [z.nord, z.est]], { color: '#3d6b35', weight: 1.5, fillOpacity: .08, interactive: false }).addTo(carte);
}

// --- pépinières : d'abord celles qui produisent l'espèce pour la région d'origine du site
const vivaioIt = v => v[0] > 1000;                                   // id > 1000 : pépinières forestières régionales italiennes (vivai_it.py)
const origineSite = () => regItSite != null ? D.regioni_it[regItSite] : regionSite;
const etiqVivai = () => regItSite != null ? 'pépinière régionale' : 'Végétal local';
const tousIci = i => (D.vivai[i] || []).filter(v => regItSite != null || !vivaioIt(v));   // en France : sans les pépinières italiennes
const vivaiLocaux = i => { const o = origineSite(); return tousIci(i).filter(v => o ? v[2] === o : !vivaioIt(v)); };   // en Italie : pépinières de la même région

// --- climat : [T max du mois le plus chaud, T min du mois le plus froid, pluie annuelle, pluie du trimestre le plus sec,
//               bilan estival de Gaussen = pluie du trimestre le plus chaud − 6 × sa température moyenne (mm ; négatif = été sec)]
const fmt = (x, u) => `${u === '°C' ? x.toFixed(1).replace('.', ',') : Math.round(x)} ${u}`;
// l'espèce supporte-t-elle ce climat ? niche u.n = [T max supportée, T min supportée, trimestre sec minimal, pluie annuelle minimale,
//   bilan estival minimal, puis le cœur de l'aire : T max 90e centile, bilan estival 10e, trimestre sec 10e]
function tientClimat(i, f) {
  const n = D.usi[i]?.n; if (!n) return null;
  return f[0] <= n[0] + 0.5 && f[1] >= n[1] - 0.5 && f[3] >= n[2] * 0.9 && f[2] >= n[3] * 0.9 && f[4] >= n[4] - 10;
}
// hors du cœur de son aire : l'espèce tient encore, mais à la limite (raisons en clair)
function limite(i, f) {
  const n = D.usi[i]?.n; if (!f || !n || n.length < 8) return [];
  const r = [];
  if (f[0] > n[5]) r.push(`été plus chaud (${fmt(f[0], '°C')}) que dans 90 % de son aire`);
  if (f[4] < n[6]) r.push(`été plus sec (bilan ${fmt(f[4], 'mm')}) que dans 90 % de son aire`);
  if (f[3] < n[7]) r.push(`trimestre sec plus sec que dans 90 % de son aire`);
  return r;
}
// sites analogues : mailles dont le climat d'aujourd'hui ressemble le plus au climat futur du site
function analogues(f, z) {
  const d = c => Math.hypot((c.att[0] - f[0]) / 1.5, (c.att[1] - f[1]) / 2, Math.log((c.att[2] + 1) / (f[2] + 1)) / 0.25, Math.log((c.att[3] + 1) / (f[3] + 1)) / 0.3, (c.att[4] - f[4]) / 25);
  return [...D.clim.values()].filter(c => Math.abs(c.i - z.i0) > z.r + 1 || Math.abs(c.j - z.j0) > z.r + 1)
    .map(c => ({ c, d: d(c) })).filter(x => x.d < 1.5).sort((a, b) => a.d - b.d).slice(0, 6);
}
let calqueAna = null;
function climatHTML(cl, f, ana) {
  const L4 = [['Été, max. du mois le plus chaud', 0, '°C'], ['Hiver, min. du mois le plus froid', 1, '°C'], ['Pluie annuelle', 2, 'mm'], ['Pluie du trimestre le plus sec', 3, 'mm'], ['Bilan estival (Gaussen)', 4, 'mm']];
  let h = '<table>' + L4.map(([n, k, u]) => `<tr><td>${n}</td><td>${fmt(cl.att[k], u)}</td>${f ? `<td>→ <b>${fmt(f[k], u)}</b></td>` : ''}</tr>`).join('') + '</table>';
  if (f) h += `<label class="case"><input type="checkbox" id="limite" ${$('#limite')?.checked ? 'checked' : ''}> Masquer les espèces à la limite</label>`
    + `<label class="case"><input type="checkbox" id="analogues" ${$('#analogues')?.checked === false ? '' : 'checked'}> Ajouter les plantes des sites analogues</label>`
    + `<p class="note"><a href="villes.html?clim=${f.map(x => +x.toFixed(1)).join(',')}&lieu=${encodeURIComponent($('#cherche-lieu').value.split(',')[0].trim() || 'votre site')}&c=${periode}">Les arbres que plantent aujourd'hui les villes au climat de votre 2050 →</a></p>`
    + `<p class="note">${ana.length ? `Le climat de 2050 ressemble au climat actuel de ${ana.length} maille${ana.length > 1 ? 's' : ''} (en violet, <a href="#" id="voir-ana">voir sur la carte</a>), à ${Math.round(Math.min(...ana.map(a => a.km)))}–${Math.round(Math.max(...ana.map(a => a.km)))} km.` : 'Aucune maille de France ou d\'Italie n\'a aujourd\'hui un climat assez proche.'}</p>`;
  return h;
}

// --- calcul de la liste
let tour = 0;
async function calcule() {
  if (!choix || !D) return;
  const moi = ++tour, z = await maillesAutour(choix);
  if (moi !== tour) return;                                          // un calcul plus récent est en cours
  regionSite = z.region; regItSite = z.regIt;
  const cl = D.clim.get(`${z.i0},${z.j0}`), f = cl && periode !== 'att' ? cl[periode] : null;
  let ana = f ? analogues(f, z) : [];
  const avecAna = f && $('#analogues')?.checked !== false;
  const anaObs = new Map();
  if (avecAna) {
    const [ti, tj] = D.riquadro;
    for (const a of ana) {
      const c = (await zone(`${Math.floor(a.c.i / ti)}_${Math.floor(a.c.j / tj)}`))[`${a.c.i},${a.c.j}`] || [];
      for (let k = 0; k < c.length; k += 2) anaObs.set(c[k], (anaObs.get(c[k]) || 0) + c[k + 1]);
    }
    if (moi !== tour) return;
  }
  const [dl, dn] = D.passo;
  ana = ana.map(a => ({ ...a, km: carte.distance(choix, coin(a.c.i + .5, a.c.j + .5)) / 1000 }));
  if (calqueAna) calqueAna.remove();
  // carré de la maille + cercle de taille fixe à l'écran, visible même à petite échelle
  calqueAna = L.layerGroup(ana.flatMap(a => { const [p, q] = coin(a.c.i, a.c.j); return [
    L.rectangle([[p, q], [p + dl, q + dn]], { color: '#6b3d8f', weight: 1.5, fillOpacity: .35, interactive: false }),
    L.circleMarker([p + dl / 2, q + dn / 2], { radius: 7, color: '#6b3d8f', weight: 2, fillOpacity: .5 }).bindTooltip(`Site analogue · ${Math.round(a.km)} km`)]; })).addTo(carte);
  $('#climat').innerHTML = cl ? climatHTML(cl, f, ana) : '<p class="note">Climat inconnu ici.</p>';
  if (!z.res.length) { $('#resume').textContent = 'Pas de données ici : Flora2050 couvre seulement la France métropolitaine et l\'Italie.'; $('#liste').innerHTML = ''; $('#strates').innerHTML = ''; return; }
  const obs = new Map();
  for (const c of z.res) for (let k = 0; k < c.length; k += 2) obs.set(c[k], (obs.get(c[k]) || 0) + c[k + 1]);
  const ici = obs.size;
  for (const [k, n] of anaObs) if (!obs.has(k)) obs.set(k, -n);     // négatif = observée seulement dans les sites analogues
  let aRisque = 0, nLim = 0;
  const sansLim = f && $('#limite')?.checked;
  const actives = COND.filter(c => etat[c.k].on);
  const reglees = new Set(actives.filter(c => etat[c.k].v !== c.def).map(c => c.k));   // curseurs déplacés : seuls à compter pour l'ordre
  const seulInd = $('#indigenes').checked, seulVL = $('#vl').checked, minObs = $('#rares').checked ? 3 : 1;
  const lignes = [];
  const usages = USAGES.filter(u => usagesActifs.has(u[0]));
  const pool = [];                                                   // réserve des cartes : tous ports, toute lumière
  let nMasq = 0, nParas = 0;
  for (const [i, n] of obs) {
    const s = D.specie[i], u = D.usi[i];
    if (masquees.has(s[0])) { nMasq++; continue; }                  // retirée à la main : ni liste ni cartes
    if (NON_PLANTABLES.has(s[0].split(' ')[0])) { nParas++; continue; }   // parasites : ne se plantent pas
    const portOK = !portsActifs.size || portsActifs.has(s[10]);
    if (Math.abs(n) < minObs || (seulInd && !indigeneIci(i)) || (seulVL && !vivaiLocaux(i).length)) continue;
    if (usages.some(x => !x[2](s, u))) continue;
    if (f && !tientClimat(i, f)) { if (n > 0 && portOK) aRisque++; continue; }
    const lim = limite(i, f);
    if (lim.length) { if (sansLim) continue; }
    let ecart = 0, ok = true, lumiereOK = true;
    for (const c of actives) {
      const v = s[c.i];
      const d = v < 0 ? 1.5 : Math.abs(v / 10 - etat[c.k].v);     // valeur inconnue : pénalité modérée
      if (c.k === 'L' && d > TOL) { lumiereOK = false; continue; }  // les cartes choisissent leur propre lumière
      if (d > TOL) { ok = false; break; }
      if (reglees.has(c.k)) ecart += d;
    }
    if (!ok) continue;
    pool.push({ i, n, lim });
    if (!lumiereOK || !portOK) continue;
    const accord = reglees.size ? 1 - ecart / reglees.size / TOL : 1;      // valeurs par défaut : pas une information sur le site
    if (lim.length) nLim++;
    lignes.push({ i, n, accord, lim, rang: accord * 0.7 + Math.min(1, Math.log10(Math.abs(n)) / 4) * 0.3 - (n < 0 ? 0.1 : 0) - (lim.length ? 0.15 : 0) });     // en 2050, les espèces solides d'abord
  }
  lignes.sort((a, b) => b.rang - a.rang);
  const nVL = lignes.filter(l => vivaiLocaux(l.i).length).length, nAna = lignes.filter(l => l.n < 0).length;
  $('#resume').innerHTML = `<b>${lignes.length}</b> espèces adaptées sur ${ici} observées dans la zone (${z.res.length} maille${z.res.length > 1 ? 's' : ''})`
    + (f ? ` · climat <b>${PERIODES[periode]}</b> : ${aRisque} espèces d'ici écartées (hors de leur climat connu)${nLim ? `, <b>${nLim}</b> à la limite` : ''}${nAna ? `, ${nAna} venues des sites analogues` : ''}` : '')
    + (regionSite ? ` · région d'origine <b>${regionSite}</b> · <b>${nVL}</b> disponibles en Végétal local de cette origine` : '')
    + (regItSite != null ? ` · Italie, <b>${nomRegIt()}</b> : statut d'après la checklist de la flore d'Italie${nVL ? ` · <b>${nVL}</b> en pépinière forestière régionale` : ''}` : '');
  const ville = usages.some(x => ['alignement', 'ville', 'recent'].includes(x[0]));
  const notes = [];
  if (ville && seulInd) notes.push('Beaucoup d\'arbres de ville sont introduits (sophora, micocoulier, platane…) : décochez « Espèces indigènes seulement » pour les voir.');
  if (usagesActifs.has('sec') && etat.M.on && etat.M.v >= 6.5) notes.push('« Résiste à la sécheresse » avec un sol humide : restent les espèces de sols frais présentes aussi là où l\'été est sec (moins de 60 mm).');
  if (nParas) notes.push(`${nParas} plante${nParas > 1 ? 's' : ''} parasite${nParas > 1 ? 's' : ''} écartée${nParas > 1 ? 's' : ''} (gui, orobanches, cuscutes…) : elles ne se plantent pas et ne se trouvent pas en pépinière.`);
  if (ville && regItSite != null) notes.push('Les usages « arbre de ville » viennent des inventaires de huit villes françaises.');
  $('#note-usages').hidden = !notes.length;
  $('#note-usages').textContent = notes.join(' ');
  $('#note-masquees').hidden = !nMasq;
  $('#note-masquees').innerHTML = `${nMasq} plante${nMasq > 1 ? 's' : ''} retirée${nMasq > 1 ? 's' : ''} de la liste · <button class="lien" data-reaffiche>tout réafficher</button>`;
  const criteres = [...usages.map(u => u[1]), ...[...portsActifs].map(p => (PORTS.find(x => x[0] === p) || [, p])[1]),
                    ...(seulVL ? [$('#vl').parentElement.textContent.trim()] : []), ...(seulInd ? ['espèces indigènes'] : []),
                    ...actives.filter(c => etat[c.k].v <= 2 || etat[c.k].v >= 8).map(c => `${c.nom.toLowerCase()} ${mot(c, etat[c.k].v)}`)];
  derniereListe = lignes; ouvertes.clear();
  if (lignes.length) rendListe();
  else { $('#strates').innerHTML = ''; $('#liste').innerHTML = `<li class="meta">Aucune espèce ne réunit tous ces critères ici${criteres.length ? ` (${criteres.join(' · ')})` : ''}. Retirez-en un pour élargir la liste.</li>`; }
  reserveCartes = pool;
  if (vue === 'cartes') rendCartes();
}

// --- cartes de plantation : des communautés de 7 à 9 plantes qui poussent ensemble
// Rôles d'après Rainer & West (Planting in a Post-Wild World) ; milieux d'après Hansen & Stahl (Lebensbereiche) ;
// affinité = coefficient phi de co-présence dans les mailles GBIF (script/sinergie.py), comme en phytosociologie.
// --- liste par strates : de la canopée au sol ; dans chaque strate, l'ordre d'adaptation au site
const STRATES = [['arboree', 'Strate arborée', 'arbres', ['arbre']], ['arbustive', 'Strate arbustive', 'arbustes et sous-arbrisseaux', ['arbuste', 'sous-arbrisseau']],
  ['grimpantes', 'Grimpantes', 'lianes et plantes grimpantes', ['grimpante']], ['herbacee', 'Strate herbacée', 'vivaces, graminées, fougères, bulbes', ['vivace', 'graminoide', 'fougere', 'bulbeuse']],
  ['annuelles', 'Annuelles', 'à semer', ['annuelle']], ['aquatiques', 'Aquatiques', 'mares, berges', ['aquatique']], ['inconnu', 'Port inconnu', '', ['']]];
const PAR_STRATE = 40;                                               // lignes visibles par strate avant « afficher la suite »
let derniereListe = [];
const ouvertes = new Set();
function rendListe() {
  const groupes = STRATES.map(([k, nom, desc, ports]) => [k, nom, desc, derniereListe.filter(l => ports.includes(D.specie[l.i][10] || ''))]).filter(g => g[3].length);
  $('#strates').innerHTML = groupes.length > 1 ? groupes.map(([k, nom, , g]) => `<button class="puce" data-strate="${k}">${nom} · ${g.length}</button>`).join('') : '';
  $('#liste').innerHTML = groupes.map(([k, nom, desc, g]) => {
    const vus = ouvertes.has(k) ? g : g.slice(0, PAR_STRATE);
    return `<li class="strate" id="strate-${k}"><b>${nom}</b> <span>${g.length} espèce${g.length > 1 ? 's' : ''}${desc ? ' · ' + desc : ''}</span></li>`
      + vus.map(ligneHTML).join('')
      + (g.length > vus.length ? `<li class="meta suite"><button class="lien" data-suite="${k}">afficher les ${g.length} ${nom.toLowerCase().replace('strate ', 'espèces de la strate ')}</button></li>` : '');
  }).join('');
}
let vue = 'liste', reserveCartes = [], ordreCartes = 'role';
const ROLES = [
  ['charpente', 'Charpente', 'arbres : la structure et l\'ombre'],
  ['arbustes', 'Arbustes', 'la structure intermédiaire, la lisière'],
  ['theme', 'Thème saisonnier', 'les vivaces et graminées qui font l\'image de la saison'],
  ['couvre', 'Couvre-sol', 'les plantes basses qui ferment le sol (environ la moitié des surfaces)'],
  ['ponctuation', 'Ponctuation', 'bulbes et annuelles qui comblent les vides'],
];
const MILIEUX = [   // lumière EIVE (0–10) et nombre de plantes par rôle
  { k: 'ouvert', nom: 'Milieu ouvert', desc: 'prairie, friche fleurie, massif au soleil', L: [6.5, 10], q: { charpente: 0, arbustes: 1, theme: 3, couvre: 2, ponctuation: 1 } },
  { k: 'lisiere', nom: 'Lisière', desc: 'bord de bois, haie, mi-ombre', L: [4.5, 7.5], q: { charpente: 1, arbustes: 2, theme: 2, couvre: 2, ponctuation: 1 } },
  { k: 'bois', nom: 'Sous-bois', desc: 'ombre des arbres, forêt urbaine', L: [0, 5], q: { charpente: 1, arbustes: 1, theme: 2, couvre: 2, ponctuation: 1 } },
];
function role(s) {
  const p = s[10], h = s[11];
  if (p === 'arbre') return 'charpente';
  if (p === 'arbuste' || (p === 'grimpante' && h >= 15)) return 'arbustes';     // pas les petites lianes (liseron)
  if (p === 'bulbeuse' || p === 'annuelle') return 'ponctuation';
  if (['vivace', 'graminoide', 'fougere', 'sous-arbrisseau'].includes(p)) return h > 0 && h <= 4 ? 'couvre' : 'theme';
  return null;
}
async function sinergies() {
  if (!D.sin) D.sin = fetch('dati/sinergie.json').then(r => r.json()).then(d => {
    const m = new Map();
    for (const [i, l] of Object.entries(d.legami)) { const x = new Map(); for (let k = 0; k < l.length; k += 2) x.set(l[k], l[k + 1] / 100); m.set(+i, x); }
    return m;
  }).catch(() => new Map());
  return D.sin;
}
const phi = (S, a, b) => S.get(a)?.get(b) ?? S.get(b)?.get(a) ?? 0;
const genre = i => D.specie[i][0].split(' ')[0];

// genres frappés par un pathogène majeur en France : déconseillés en charpente, signalés dans la carte
const SANITAIRE = { Fraxinus: 'chalarose du frêne', Ulmus: 'graphiose de l\'orme', Buxus: 'pyrale du buis', Platanus: 'chancre coloré', Aesculus: 'mineuse du marronnier' };
// une carte : la graine (la plante la mieux adaptée de son rôle), puis à chaque place la plante la plus liée au groupe
function composeCarte(S, cand, mil, graine) {
  const choisis = [graine], genres = new Set([genre(graine.i)]);
  for (const [r] of ROLES) {
    let reste = mil.q[r] - choisis.filter(c => c.role === r).length;
    while (reste-- > 0) {
      let mieux = null, note = -1;
      for (const c of cand) {
        if (c.role !== r || genres.has(genre(c.i))) continue;
        const lien = choisis.reduce((t, x) => t + phi(S, c.i, x.i), 0) / choisis.length;
        const v = lien + 0.04 * Math.log10(Math.abs(c.n) + 1) + (c.vl ? 0.08 : 0) - (SANITAIRE[genre(c.i)] ? 0.2 : 0);   // à lien égal : produite en Végétal local, puis la plus présente ici
        if (v > note) { note = v; mieux = c; }
      }
      if (!mieux) break;
      choisis.push(mieux); genres.add(genre(mieux.i));
    }
  }
  let t = 0, k = 0;
  for (let a = 0; a < choisis.length; a++) for (let b = a + 1; b < choisis.length; b++) { t += phi(S, choisis[a].i, choisis[b].i); k++; }
  return { mil, membres: choisis, cohesion: k ? t / k : 0 };
}
async function rendCartes() {
  const el = $('#cartes');
  if (!choix) { el.innerHTML = '<p class="note">Choisissez un site sur la carte.</p>'; return; }
  if (!reserveCartes.length) { el.innerHTML = '<p class="note">Aucune espèce ne réunit les critères choisis : retirez un usage ou un filtre pour composer des cartes.</p>'; return; }
  el.innerHTML = '<p class="note">Composition des cartes…</p>';
  const S = await sinergies();
  const cartes = [];
  for (const mil of MILIEUX) {
    const cand = reserveCartes.map(x => ({ ...x, role: role(D.specie[x.i]), L: D.specie[x.i][7] / 10 }))
      .filter(x => x.role && x.L >= mil.L[0] && x.L <= mil.L[1] && D.specie[x.i][5] < 75)   // sans les nitrophiles (adventices, friches à orties)
      .map(x => ({ ...x, vl: tousIci(x.i).length > 0 }))
      .filter(x => x.vl || D.specie[x.i][10] !== 'annuelle');                    // annuelles : seulement celles qu'on peut semer (Végétal local)
    const premier = ROLES.find(([r]) => mil.q[r] > 0 && cand.some(c => c.role === r))?.[0];
    const graines = cand.filter(c => c.role === premier && S.has(c.i) && !SANITAIRE[genre(c.i)]).sort((a, b) => b.vl - a.vl || b.n - a.n).slice(0, 2);
    for (const g of graines) cartes.push(composeCarte(S, cand, mil, g));
  }
  if (ordreCartes === 'cohesion') cartes.sort((a, b) => b.cohesion - a.cohesion);
  el.innerHTML = `<div class="cartes-tete"><p class="note">Pour chaque milieu, deux communautés de plantes adaptées au site (conditions, climat, filtres) qui
      <b>poussent ensemble</b> dans la nature : chaque plante est choisie pour sa co-présence avec les autres dans les mailles d'observation.
      Les filtres « Port » et « Lumière » sont remplacés par les rôles et les milieux.</p>
    <label>Présenter <select id="ordre-cartes"><option value="role">par rôle</option><option value="hauteur">par hauteur</option><option value="cohesion">les plus cohérentes d'abord</option></select></label></div>`
    + (cartes.length ? cartes.map(carteHTML).join('') : '<p class="note">Pas assez d\'espèces pour composer des cartes : élargissez le rayon ou les filtres.</p>');
  $('#ordre-cartes').value = ordreCartes;
}
function profilSVG(membres) {   // coupe : une barre par plante, hauteur sur échelle logarithmique (10 cm → 30 m)
  const hs = membres.map(m => D.specie[m.i][11]), W = 22, H = 70, y = dm => dm > 0 ? H * Math.min(1, Math.log10(dm) / Math.log10(300)) : 4;
  return `<svg class="profil" viewBox="0 0 ${membres.length * W} ${H + 2}" role="img" aria-label="Profil des hauteurs">${hs.map((h, k) =>
    `<rect x="${k * W + 3}" y="${H - y(h) + 1}" width="${W - 6}" height="${y(h)}" rx="2" class="r-${membres[k].role}"><title>${D.specie[membres[k].i][0]} · ${hauteur(h) || 'hauteur inconnue'}</title></rect>`).join('')}</svg>`;
}
// calendrier de la communauté : une ligne par plante, les mois en fleur dans la couleur de la fleur
function calendrierCarte(membres) {
  const lignes = membres.map(x => [x, floBits(x.i)]), connus = lignes.filter(l => l[1]);
  if (connus.length < 2) return '';
  const tot = Array(12).fill(0); for (const [x, b] of connus) if (!discrete(x.i)) [...b].forEach((v, k) => tot[k] += +v);
  const trous = MOIS.filter((m, k) => k >= 2 && k <= 9 && !tot[k]);
  const fond = x => COUL[couleurs(x.i)[0]]?.[0] || '#aaa597';                       // gris : couleur non renseignée
  return `<div class="cal-carte" role="img" aria-label="Calendrier de floraison"><div class="cc-mois"><span></span>${'JFMAMJJASOND'.split('').map(m => `<i>${m}</i>`).join('')}</div>`
    + lignes.map(([x, b]) => `<div><span class="cc-nom">${D.specie[x.i][1] || D.specie[x.i][0]}</span>${b ? [...b].map((v, k) => `<i${v === '1' ? (discrete(x.i) ? ` class="on disc" title="${MOIS[k]} : ${DISC}"` : ` class="on" style="background:${fond(x)}" title="${MOIS[k]}"`) : ` title="${MOIS[k]}"`}></i>`).join('') : '<em>floraison non renseignée</em>'}</div>`).join('')
    + `<small>${trous.length ? `aucune fleur visible en ${trous.join(', ')}` : 'des fleurs visibles sans interruption de mars à octobre'}${connus.some(([x]) => discrete(x.i)) ? ' · <i class="disc"></i> fleurs discrètes (vent)' : ''} · ${connus.length} plantes renseignées sur ${membres.length}</small></div>`;
}
function carteHTML(c, k) {
  let m = [...c.membres];
  if (ordreCartes === 'hauteur') m.sort((a, b) => D.specie[b.i][11] - D.specie[a.i][11]);
  else m.sort((a, b) => ROLES.findIndex(r => r[0] === a.role) - ROLES.findIndex(r => r[0] === b.role));
  const vl = m.filter(x => vivaiLocaux(x.i).length).length;
  const lignes = m.map(x => {
    const s = D.specie[x.i], ph = D.foto[x.i], nom = ROLES.find(r => r[0] === x.role);
    return `<li><span class="pastille r-${x.role}" title="${nom[2]}"></span>${ph ? `<img loading="lazy" src="${vignette(ph[0])}" alt="">` : '<span class="img-vide"></span>'}
      <span><b>${s[1] || s[0]}</b> ${pastilles(x.i)} <i>${s[0]}</i><br><small>${nom[1]}${s[11] > 0 ? ' · ' + hauteur(s[11]) : ''}${socialite(x.i) ? ` · <span class="social" title="socialité ${SOCIAL[socialite(x.i)][0]} (Hansen & Stahl), estimée d'après le mode de croissance et la hauteur : planter ${SOCIAL[socialite(x.i)][1]}">${SOCIAL[socialite(x.i)][1]}</span>` : ''}${SANITAIRE[genre(x.i)] ? ` · <span class="alerte">⚠ ${SANITAIRE[genre(x.i)]}</span>` : ''}${vivaiLocaux(x.i).length ? ' · ' + etiqVivai() : ''}${x.n < 0 ? ' · site analogue' : ''}</small></span></li>`;
  }).join('');
  return `<article class="carte-pl"><header><h3>${c.mil.nom}</h3><span class="note">${c.mil.desc}</span>
      <span class="cohesion" title="affinité moyenne entre les plantes (phi de co-présence, 0 = indépendantes)">cohésion ${c.cohesion.toFixed(2).replace('.', ',')}</span></header>
    ${profilSVG(m)}<ul>${lignes}</ul>${calendrierCarte(m)}
    <footer><span class="note">${m.length} plantes · ${vl} en ${etiqVivai()}</span>
      <button data-carte="${k}" data-membres="${m.map(x => x.i).join(',')}">+ toute la carte à la palette</button></footer></article>`;
}
$('#onglets').addEventListener('click', e => {
  const v = e.target.dataset.vue; if (!v) return;
  vue = v;
  for (const b of $('#onglets').children) b.classList.toggle('on', b.dataset.vue === vue);
  $('#liste').hidden = vue !== 'liste'; $('#cartes').hidden = vue !== 'cartes';
  if (vue === 'cartes') rendCartes();
});
$('#cartes').addEventListener('change', e => { if (e.target.id === 'ordre-cartes') { ordreCartes = e.target.value; rendCartes(); } });
$('#cartes').addEventListener('click', e => {
  const l = e.target.dataset.membres; if (!l) return;
  for (const i of l.split(',').map(Number)) if (!dansPalette(D.specie[i][0])) basculePalette(i);
  e.target.textContent = '✓ ajoutée à la palette';
});

function ligneHTML({ i, n, accord, lim = [] }) {
  const s = D.specie[i], loc = vivaiLocaux(i), tous = tousIci(i);
  const st = s[3], sti = statutIt(i), end = regItSite != null && D.it[i]?.[2] ? '<span class="badge end" title="endémique d\'Italie">endémique</span>' : '';
  const badge = sti ? (sti === 'N' ? end : sti === 'I' ? '<span class="badge inv">envahissante</span>' : `<span class="badge intro">${STATUT_IT[sti]}</span>`)
    : st === 'J' ? '<span class="badge inv">envahissante</span>' : INDIGENE.has(st) ? '' : `<span class="badge intro">${STATUT[st] || st}</span>`;
  const jauges = COND.map(c => `<span class="jauge" title="${c.nom}">${c.nom.split(' ')[0]}<i>${s[c.i] >= 0 ? `<b style="left:calc(${s[c.i]}% - 1px)"></b>` : ''}</i></span>`).join('');
  const nb = new Set(loc.map(x => x[0])).size;
  const vl = nb ? `<span class="badge vl" data-vivai="${i}">${regItSite != null ? 'Pépinière régionale' : 'Végétal local'} · ${nb} producteur${nb > 1 ? 's' : ''}</span>`
           : tous.length ? `<span class="badge vl autre" data-vivai="${i}">${regItSite != null ? 'Pépinières' : 'Végétal local'}, autre origine</span>` : '';
  const ph = D.foto[i];
  const photo = ph ? `<a class="photo" href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(ph[0])}" target="_blank" rel="noopener" title="${(ph[1] + ' · ' + ph[2]).replace(/"/g, '')}"><img loading="lazy" src="${vignette(ph[0])}" alt="${s[0]}"><small>${ph[1] ? ph[1].slice(0, 28) + ' · ' : ''}${ph[2]}</small></a>` : '<span class="photo vide"></span>';
  const port = [NOM_PORT[s[10]], hauteur(s[11])].filter(Boolean).join(' · ');
  const u = D.usi[i] || {}, us = [];
  const tip = k => villesDe(u, k).map(([v, n]) => `${v} ${n}`).join(' · ');
  if (u.c?.[2] >= 50) us.push(`<span class="badge ville" title="Alignement : ${tip(1)}">alignement</span>`);
  else if (u.c?.[0] >= 2) us.push(`<span class="badge ville" title="Arbres plantés : ${tip(0)}">arbre de ville</span>`);
  if (usagesActifs.has('recent') && u.c?.[3]) us.push(`<span class="badge ville" title="Plantations récentes">récent : ${villesDe(u, 2).slice(0, 3).map(([v]) => v).join(', ')}</span>`);
  if (u.g?.[2].includes('1')) us.push(`<span class="badge ville" title="Guide des essences de Paris : ${pris(u.g[2], GUIDE_SITES).join(', ')}">guide Paris</span>`);
  if (HEMIPARASITES.has(s[0].split(' ')[0])) us.push('<span class="badge limite" title="vit en partie sur les racines d’autres plantes : se sème au pied de ses hôtes (prairies), ne s’achète pas en godet">hémiparasite, semis</span>');
  if (u.a === 2) us.push('<span class="badge pollen" title="potentiel allergisant fort (RNSA)">pollen allergisant</span>');
  if (/[134]/.test(u.t || '')) us.push(`<span class="badge tox" title="${[...u.t].map(c => TOX[c]).join(' ; ')} (arrêté du 4 septembre 2020)">${u.t.includes('1') ? 'toxique' : 'irritante'}</span>`);
  if (usagesActifs.has('sols') && u.f) us.push(`<span class="badge ville" title="${u.f.map(e => FITO[e[0]] + ' : ' + e[1]).join(' ; ')}">sols pollués</span>`);
  if (usagesActifs.has('mellifere') && u.m) us.push(`<span class="badge melli" title="nectar ${u.m[0]}/3, pollen ${u.m[1]}/3${floraison(u.m[3]) ? ', floraison ' + floraison(u.m[3]) : ''}">mellifère</span>`);
  if (lim.length) us.push(`<span class="badge limite" title="${lim.join(' ; ')}">à la limite</span>`);
  if (n < 0) us.push('<span class="badge ana" title="observée dans les sites au climat analogue, pas encore autour du site">site analogue</span>');
  return `<li data-i="${i}"><div class="ligne">${photo}<div>
      <div class="nom-fr">${nomCommun(i, s)}${badge}${vl}${us.join('')}</div>
      <div class="nom-lat">${s[0]} — ${s[2]}${regItSite != null && D.it[i]?.[0] && s[1] ? ` · <i lang="it">${D.it[i][0]}</i>` : ''}</div>
      ${port ? `<div class="port">${port}</div>` : ''}
      <div class="jauges">${jauges}</div>
      <div class="meta">${n > 0 ? `${n} observation${n > 1 ? 's' : ''} dans la zone` : `${-n} observation${n < -1 ? 's' : ''} dans les sites analogues`} · ${lienFiche(s)}${lienRHS(s)}</div>
    </div><div><div class="score">${Math.round(accord * 100)} %</div>
      <button class="ajout" data-ajout="${i}">${dansPalette(s[0]) ? '✓' : '+ palette'}</button>
      <button class="retire" data-masque="${i}" title="Retirer de la liste" aria-label="Retirer ${(s[1] || s[0]).replace(/"/g, '')} de la liste">× retirer</button></div></div></li>`;
}

// --- producteurs
$('#strates').addEventListener('click', e => {
  const k = e.target.dataset.strate; if (!k) return;
  const h = $('#strate-' + k), l = $('#liste');
  if (h) l.scrollTo({ top: h.offsetTop - l.offsetTop, behavior: 'smooth' });
});
$('#liste').addEventListener('click', e => {
  const su = e.target.dataset.suite;
  if (su) { ouvertes.add(su); const y = $('#liste').scrollTop; rendListe(); $('#liste').scrollTop = y; return; }
  const iv = e.target.dataset.vivai, ia = e.target.dataset.ajout;
  if (iv !== undefined) {
    const li = e.target.closest('li'), deja = li.querySelector('.vivai');
    if (deja) { deja.remove(); return; }
    const div = document.createElement('div'); div.className = 'vivai'; div.innerHTML = vivaiHTML(iv);
    li.querySelector('.ligne > div').appendChild(div);
  }
  if (ia !== undefined) { basculePalette(+ia); e.target.textContent = dansPalette(D.specie[ia][0]) ? '✓' : '+ palette'; }
  const im = e.target.dataset.masque;
  if (im !== undefined) { masquees.add(D.specie[im][0]); localStorage.setItem('masquees', JSON.stringify([...masquees])); calcule(); return; }
  // clic sur le nom (pas sur un badge) : la fiche s'ouvre en haut, comme depuis la recherche
  if (iv === undefined && !e.target.closest('.badge') && e.target.closest('.nom-fr, .nom-lat')) afficheFiche(+e.target.closest('li').dataset.i);
});

function vivaiHTML(i) {
  const km = pid => { const p = D.produttori[pid]; return choix && p && p[4] != null ? carte.distance(choix, [p[4], p[5]]) / 1000 : 1e9; };
  const bloc = lignes => {
    const par = new Map();
    for (const [pid, gamme, reg] of lignes) { if (!par.has(pid)) par.set(pid, new Set()); par.get(pid).add(`${gamme} (${NOMS_REG_IT[reg] || reg})`); }
    return [...par].sort((a, b) => km(a[0]) - km(b[0])).map(([pid, g]) => {     // le plus proche du site d'abord
      const p = D.produttori[pid] || ['?', '', '', ''];
      const dist = km(pid) < 1e9 ? ` · ${Math.round(km(pid))} km` : '';
      const url = pid > 1000 ? p[3] : `https://catalogue.vegetal-local.fr/fiche-producteur/${pid}`;
      return `<div><a href="${url}" target="_blank" rel="noopener">${p[0]}</a> — ${p[1]} (${p[2].slice(0, 2)})${dist}<br><small>${[...g].join(' · ')}</small></div>`;
    }).join('');
  };
  const o = origineSite(), nomO = regItSite != null ? nomRegIt() : regionSite;
  const tous = tousIci(i), loc = tous.filter(v => v[2] === o), autres = tous.filter(v => v[2] !== o);
  if (!o) return bloc(tous);
  return (loc.length ? `<div class="vivai-titre">Origine ${nomO} (adaptée au site)</div>${bloc(loc)}` : `<div class="vivai-titre">Aucun producteur pour l'origine ${nomO}</div>`)
       + (autres.length ? `<details><summary>Autres origines (${new Set(autres.map(v => v[0])).size} producteurs)</summary>${bloc(autres)}</details>` : '');
}

let presence = null;                                               // répartition de la plante ouverte en fiche
document.addEventListener('click', e => { if (!e.target.closest('.recherche')) { $('#lieux').hidden = true; $('#plantes').hidden = true; } });
$('#note-masquees').addEventListener('click', e => {
  if (e.target.dataset.reaffiche === undefined) return;
  masquees.clear(); localStorage.removeItem('masquees'); calcule();
});

// --- recherche d'une plante (étape 3) : dans toute la base, indépendante du site et des filtres ; ouvre sa fiche
const sansAccent = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
$('#cherche-plante').addEventListener('input', e => {
  const q = sansAccent(e.target.value.trim()), ul = $('#plantes');
  if (q.length < 2 || !D) { ul.hidden = true; return; }
  if (!D.recherche) D.recherche = D.specie.map((s, i) => sansAccent(s[0] + ' | ' + s[1] + ' | ' + (D.it[i]?.[0] || '')));
  const res = [];
  D.recherche.forEach((t, i) => { const k = t.indexOf(q); if (k >= 0) res.push([k === 0 || t[k - 1] === ' ' ? 0 : 1, D.specie[i][1] || D.it[i]?.[0] ? 0 : 1, i]); });
  res.sort((a, b) => a[0] - b[0] || a[1] - b[1] || D.specie[a[2]][0].localeCompare(D.specie[b[2]][0]));
  ul.innerHTML = res.slice(0, 12).map(([, , i]) => `<li data-fiche="${i}"><b>${nomCommun(i, D.specie[i])}</b> <i>${D.specie[i][0]}</i>${masquees.has(D.specie[i][0]) ? ' <small>(retirée de la liste)</small>' : ''}</li>`).join('')
    || '<li class="meta">Aucune plante trouvée</li>';
  ul.hidden = false;
});
$('#cherche-plante').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const li = $('#plantes [data-fiche]'); if (li && !$('#plantes').hidden) li.click(); }
});
$('#plantes').addEventListener('click', e => {
  const li = e.target.closest('[data-fiche]'); if (!li) return;
  $('#plantes').hidden = true; $('#cherche-plante').value = '';
  const i = +li.dataset.fiche;
  if (masquees.delete(D.specie[i][0])) { localStorage.setItem('masquees', JSON.stringify([...masquees])); calcule(); }   // cherchée = de nouveau voulue
  afficheFiche(i);
});

// --- recherche d'un lieu (étape 1) : Base Adresse Nationale pour la France, Photon (OpenStreetMap) pour l'Italie
let attenteLieu = null, tourLieu = 0;
const echappe = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
$('#cherche-lieu').addEventListener('input', e => {
  clearTimeout(attenteLieu);
  const q = e.target.value.trim(), ul = $('#lieux'), moi = ++tourLieu;
  if (q.length < 3) { ul.hidden = true; return; }
  ul.innerHTML = '<li class="meta">Recherche…</li>'; ul.hidden = false;   // jamais les résultats d'une recherche précédente
  attenteLieu = setTimeout(async () => {
    let html;
    try {
      const [fr, it] = await Promise.all([
        fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=6`).then(r => r.json()).catch(() => ({})),
        fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=fr&bbox=6.6,35.4,18.6,47.1`).then(r => r.json()).catch(() => ({}))]);
      const li = (lat, lng, a, b, sc) => ({ sc, cle: `${a}|${b}`, h: `<li data-lat="${lat}" data-lng="${lng}"><b>${echappe(a)}</b> <i>${echappe(b)}</i></li>` });
      const lieux = [
        ...(fr.features || []).map(f => { const [lng, lat] = f.geometry.coordinates, pr = f.properties;
          return li(lat, lng, pr.name, pr.type === 'municipality' ? pr.context : pr.postcode + ' ' + pr.city, pr.score || 0); }),
        ...(it.features || []).filter(f => f.properties.countrycode === 'IT').slice(0, 5).map(f => { const [lng, lat] = f.geometry.coordinates, pr = f.properties;
          return li(lat, lng, pr.name, [pr.city !== pr.name && pr.city, pr.county, pr.state, 'Italie'].filter(Boolean).join(', '), 0.6); }),
      ];
      if (!fr.features && !it.features) throw new Error('hors ligne');
      const vus = new Set();                                             // Photon renvoie souvent le même lieu plusieurs fois
      html = lieux.sort((a, b) => b.sc - a.sc).filter(x => !vus.has(x.cle) && vus.add(x.cle)).slice(0, 8).map(x => x.h).join('') || '<li class="meta">Aucun lieu trouvé</li>';
    } catch { html = '<li class="meta">Recherche d\'adresse indisponible (hors ligne ?) : cliquez sur la carte.</li>'; }
    if (moi !== tourLieu) return;
    ul.innerHTML = html; ul.hidden = false;
  }, 300);
});
$('#cherche-lieu').addEventListener('keydown', e => {             // Entrée : le premier lieu proposé
  if (e.key === 'Enter') { const li = $('#lieux [data-lat]'); if (li && !$('#lieux').hidden) li.click(); }
});
$('#lieux').addEventListener('click', e => {
  const li = e.target.closest('[data-lat]'); if (!li) return;
  $('#lieux').hidden = true; $('#cherche-lieu').value = li.querySelector('b').textContent;
  choisitSite([+li.dataset.lat, +li.dataset.lng], 11);
});

// --- les 4 étapes : ✓ quand l'étape est faite ; 2 et 3 atténuées tant qu'il n'y a pas de lieu
let exporte = false;
function majPassi() {
  const fait = { 1: !!choix, 2: false, 3: palette.length > 0, 4: exporte && palette.length > 0 };
  for (const k of [1, 2, 3, 4]) {
    const h = $(`#passo-${k}`); if (!h) continue;
    h.classList.toggle('fait', fait[k]);
    h.querySelector('.num').textContent = fait[k] ? '✓' : k;
  }
  for (const id of ['#etape-2', '#etape-3']) $(id)?.classList.toggle('attenue', !choix);
}

function italieFiche(i) {                                           // statut en Italie : la région du site, sinon le nombre de régions
  const t = D.it[i]; if (!t) return '';
  const end = t[2] ? ', endémique d\'Italie' : '';
  if (regItSite != null) return ` · ${STATUT_IT[t[1][regItSite]]} en ${nomRegIt()}${end}`;
  const n = [...t[1]].filter(x => x === 'N').length, al = [...t[1]].filter(x => 'ITC'.includes(x)).length;
  return n ? ` · indigène dans ${n} région${n > 1 ? 's' : ''} d'Italie sur 20${end}` : al ? ` · introduite en Italie (${al} région${al > 1 ? 's' : ''})` : '';
}
async function afficheFiche(i) {
  const s = D.specie[i], ph = D.foto[i];
  // répartition sur la carte : chaque maille où l'espèce est observée, plus foncée si plus d'observations
  if (presence) presence.remove();
  presence = L.layerGroup().addTo(carte);
  const dist = await fetch(`dati/distrib/${s[9]}.json`).then(r => r.ok ? r.json() : []).catch(() => []);
  const [dl, dn] = D.passo; let total = 0;
  for (const [ci, cj, n] of dist) {
    total += n; const [a, b] = coin(ci, cj);
    L.rectangle([[a, b], [a + dl, b + dn]], { weight: 0, fillColor: '#b5782a', fillOpacity: Math.min(.8, .25 + Math.log10(n) / 4), interactive: false }).addTo(presence);
  }
  const nb = dist.length;
  const cond = COND.map(c => `<div><b>${c.nom}</b> : ${s[c.i] >= 0 ? `${(s[c.i] / 10).toFixed(1)} · ${mot(c, s[c.i] / 10)}` : 'non renseigné'}</div>`).join('');
  const port = [NOM_PORT[s[10]], hauteur(s[11])].filter(Boolean).join(' · ');
  const u = D.usi[i] || {}, ALL = ['faible', 'modéré', 'fort'];
  const plus = [
    u.n ? `<div><b>Climat supporté</b> (France et Italie) : été jusqu'à ${fmt(u.n[0], '°C')}, hiver jusqu'à ${fmt(u.n[1], '°C')}, trimestre sec dès ${fmt(u.n[2], 'mm')}, bilan estival dès ${fmt(u.n[4], 'mm')}${u.n.length > 5 ? ` (le plus souvent : été ≤ ${fmt(u.n[5], '°C')}, bilan ≥ ${fmt(u.n[6], 'mm')})` : ''}</div>` : '',
    u.v ? `<div><b>En ville</b> (inventaires open data) :<table class="villes"><tr><th></th><th>arbres</th><th>alignement</th><th>récents</th></tr>`
      + VILLES.map(([v, def], j) => u.v[j][0] ? `<tr><td><a href="villes.html?villes=${v}&espece=${encodeURIComponent(s[0])}" title="${v} dans Les arbres des villes">${v}</a></td><td>${u.v[j][0]}</td><td>${SANS_ALIGN.has(v) ? '–' : u.v[j][1]}</td><td title="${def || 'pas de date de plantation'}">${def ? u.v[j][2] : '–'}</td></tr>` : '').join('')
      + `</table><small><a href="villes.html?villes=${VILLES.filter((x, j) => u.v[j][0]).map(x => x[0]).join(',')}&espece=${encodeURIComponent(s[0])}">Comparer ces villes</a> · Récents : ${VILLES.filter(x => x[1]).map(([v, d]) => `${v} ${d}`).join(' ; ')}. – = donnée absente.</small></div>` : '',
    ['arbre', 'arbuste'].includes(s[10]) && s[11] >= 30 ? `<div><b>En rue</b> : <a href="coupe.html?espece=${encodeURIComponent(s[0])}&nom=${encodeURIComponent(nomCommun(i, s))}&h=${s[11] / 10}">étudier cet arbre dans une coupe de rue</a> (ombre, vent, chaleur ressentie)</div>` : '',
    u.a !== undefined ? `<div><b>Pollen</b> : potentiel allergisant ${ALL[u.a]} (RNSA)</div>` : '',
    u.g ? guideHTML(u.g) : '',
    u.p ? plaineHTML(u.p) : '',
    fleursHTML(i),
    u.m ? melliHTML(u.m, s[0]) : '',
    u.t ? toxHTML(u.t) : '',
    u.f ? fitoHTML(u.f) : '',
  ].join('');
  $('#fiche').innerHTML = `<button class="fermer" id="fermer-fiche">× Fermer</button>
    <div class="fiche-tete">
      ${ph ? `<a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(ph[0])}" target="_blank" rel="noopener"><img src="https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(ph[0])}?width=400" alt="${s[0]}"></a>` : ''}
      <div>
        <h2>${nomCommun(i, s)}</h2>
        <div class="nom-lat">${s[0]} — ${s[2]}${D.it[i]?.[0] ? ` · <i lang="it">${D.it[i][0]}</i>` : ''}</div>
        ${port ? `<div class="port">${port}</div>` : ''}
        <div class="meta">${s[3] ? `${STATUT[s[3]] || s[3]} en France` : 'absente de la flore de France'}${italieFiche(i)} · ${total ? `${total} observations dans ${nb} maille${nb > 1 ? 's' : ''} (en orange sur la carte)` : 'pas d\'observation dans la zone couverte'}</div>
        <div class="fiche-cond">${cond}${plus}</div>
        <div class="meta">${lienFiche(s)}${lienRHS(s)}
          ${ph ? ` · photo ${ph[1] || ''} (${ph[2]})` : ''}</div>
        <button class="ajout" data-ajout="${i}">${dansPalette(s[0]) ? '✓ dans la palette' : '+ palette'}</button>
      </div>
    </div>
    ${tousIci(i).length ? `<h3>${regItSite != null ? 'Pépinières' : 'Producteurs Végétal local'}</h3><div class="vivai">${vivaiHTML(i)}</div>` : `<p class="meta">Pas de producteur ${regItSite != null ? '' : 'Végétal local '}connu pour cette espèce.</p>`}`;
  $('#fiche').hidden = false;
  $('#fiche').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#fiche').addEventListener('click', e => {
  if (e.target.id === 'fermer-fiche') { $('#fiche').hidden = true; if (presence) { presence.remove(); presence = null; } return; }
  const ia = e.target.dataset.ajout;
  if (ia !== undefined) { basculePalette(+ia); e.target.textContent = dansPalette(D.specie[ia][0]) ? '✓ dans la palette' : '+ palette'; calcule(); }
});

// --- palette
const dansPalette = nom => palette.some(p => p.lat === nom);
function basculePalette(i) {
  const s = D.specie[i], k = palette.findIndex(p => p.lat === s[0]);
  if (k >= 0) palette.splice(k, 1);
  else palette.push({ lat: s[0], fr: s[1], fam: s[2], port: [NOM_PORT[s[10]], hauteur(s[11])].filter(Boolean).join(', '), statut: regItSite != null ? `${STATUT_IT[statutIt(i)]} (${nomRegIt()})` : STATUT[s[3]] || s[3], eive: COND.map(c => s[c.i] >= 0 ? s[c.i] / 10 : ''),
                      origine: regionSite || nomRegIt(), clim: D.usi[i]?.n ? `${D.usi[i].n[0]} °C / ${D.usi[i].n[1]} °C / ${D.usi[i].n[2]} mm / ${D.usi[i].n[4]} mm` : '',
                      ville: D.usi[i]?.c ? villesDe(D.usi[i], 0).map(([v, n]) => `${v} ${n}`).join(', ') : '', recent: D.usi[i]?.c ? villesDe(D.usi[i], 2).map(([v, n]) => `${v} ${n}`).join(', ') : '', pollen: D.usi[i]?.a !== undefined ? ['faible', 'modéré', 'fort'][D.usi[i].a] : '',
                      melli: D.usi[i]?.m ? `nectar ${D.usi[i].m[0]}/3, pollen ${D.usi[i].m[1]}/3, ${floraison(D.usi[i].m[3])}` : '', sante: D.usi[i]?.t ? [...D.usi[i].t].map(c => TOX[c]).join(' ; ') : '',
                      fito: D.usi[i]?.f ? D.usi[i].f.map(e => `${FITO[e[0]]} (${e[1]}) : ${e[3]}`).join(' ; ') : '', vl: [...new Set(vivaiLocaux(i).map(x => (D.produttori[x[0]] || [''])[0]))].join(' / ') });
  localStorage.setItem('palette', JSON.stringify(palette)); rendPalette();
}
function rendPalette() {
  $('#nb-palette').textContent = palette.length ? `(${palette.length})` : '';
  $('#palette').innerHTML = palette.map((p, k) => `<li>${p.fr || p.lat} <span>${p.lat}</span> <button data-suppr="${k}" title="Retirer">×</button></li>`).join('');
  $('#export').disabled = $('#voir-palette').disabled = !palette.length;
  $('#palette-vide').hidden = palette.length > 0;
  majPassi();
}
$('#palette').addEventListener('click', e => {
  const k = e.target.dataset.suppr; if (k === undefined) return;
  palette.splice(+k, 1); localStorage.setItem('palette', JSON.stringify(palette)); rendPalette(); calcule();
});
// --- vue de la palette : tableau regroupé (strate, floraison, sol, lumière, famille), imprimable et partageable
let vpListe = [], vpPartagee = false;
const indicePalette = () => palette.map(p => D.specie.findIndex(s => s[0] === p.lat)).filter(i => i >= 0);
const strateDe = i => STRATES.find(st => st[3].includes(D.specie[i][10] || '')) || STRATES.at(-1);
function groupeDe(i, g) {                                            // → [ordre, libellé]
  const s = D.specie[i];
  if (g === 'strate') { const st = strateDe(i); return [STRATES.indexOf(st), st[1]]; }
  if (g === 'famille') return [s[2] || '~', s[2] || 'famille inconnue'];
  if (g === 'couleur') { if (discrete(i)) return [8, 'Fleurs discrètes (vent)']; const c = couleurs(i)[0]; return c ? [Object.keys(COUL).indexOf(c), `Fleurs ${COUL[c][1]}`] : [9, 'couleur non renseignée']; }
  if (g === 'floraison') { const b = floBits(i); if (!b) return [13, 'floraison non renseignée']; const on = [...b].map(Number);
    const d = on.findIndex((x, k) => x && !on[(k + 11) % 12]); return d < 0 ? [12, 'toute l\'année'] : [d, `à partir ${/^[ao]/.test(MOIS[d]) ? 'd’' : 'de '}${MOIS[d]}`]; }
  const c = COND.find(x => x.k === g), v = s[c.i];
  if (v < 0) return [9, 'non renseigné'];
  const k = v <= 20 ? 0 : v <= 40 ? 1 : v < 60 ? 2 : v < 80 ? 3 : 4;            // mêmes seuils que mot()
  return [k, `${c.nom} : ${mot(c, v / 10)}`];
}
const vlCourt = v => { const l = (v || '').split(' / ').filter(Boolean);
  return !l.length ? '–' : l.length <= 2 ? l.join(', ') : `<span title="${l.join(', ')}">${l.slice(0, 2).join(', ')} <b>+${l.length - 2}</b></span>`; };
const floBits = i => D.usi[i]?.g?.[8]?.fl || D.usi[i]?.m?.[3] || D.usi[i]?.b?.[0] || '';   // mois de floraison : Guide de Paris, liste MAA, puis Baseflor
const barreFlo = b => b ? `<span class="flo" title="${floraison(b)}">${[...b].map((x, k) => `<i class="${x === '1' ? 'on' : ''}" title="${MOIS[k]}"></i>`).join('')}</span>` : '<span class="meta">–</span>';
function vuePalette(liste, partagee = false) {
  vpListe = liste; vpPartagee = partagee;
  $('#vp-garder').hidden = !partagee;
  $('#vp-titre').textContent = partagee ? 'Palette partagée' : 'Ma palette';
  rendVuePalette(); $('#vue-palette').hidden = false; document.body.classList.add('vp-ouverte');
}
// synthèse de la palette : calendrier, strates, diversité 10-20-30, origine, usages, services, cohérence des conditions
const SECHE = i => { const s = D.specie[i], u = D.usi[i] || {}, sec = u.g?.[8]?.sec || '';
  return u.p?.[1] === 2 || /^(très )?résistant/i.test(sec) || (s[4] >= 0 && s[4] <= 35); };
function syntheseHTML(liste) {
  const N = liste.length; if (!N) return '';
  const pc = n => `${n}<span class="sur"> / ${N}</span>`;
  // calendrier : plantes en fleur et en fruit par mois
  const fl = Array(12).fill(0), fr = Array(12).fill(0); let nFl = 0, nFr = 0;
  for (const i of liste) { const b = floBits(i), f = D.usi[i]?.g?.[8]?.fr;
    if (b && !discrete(i)) { nFl++; [...b].forEach((x, k) => fl[k] += +x); } if (f) { nFr++; [...f].forEach((x, k) => fr[k] += +x); } }
  const max = Math.max(1, ...fl, ...fr), nDisc = liste.filter(i => floBits(i) && discrete(i)).length;
  const trous = nFl >= 3 ? MOIS.filter((m, k) => k >= 2 && k <= 9 && !fl[k]) : [];   // mars–octobre sans floraison
  const cal = `<div class="vp-cal">${MOIS.map((m, k) => `<div title="${m} : ${fl[k]} en fleur, ${fr[k]} en fruit"><span class="b fl" style="height:${fl[k] / max * 3}rem"></span><span class="b fr" style="height:${fr[k] / max * 3}rem"></span><i>${m[0].toUpperCase()}</i></div>`).join('')}</div>
    <small><span class="pt fl"></span> en fleur (${nFl} plante${nFl > 1 ? 's' : ''} renseignée${nFl > 1 ? 's' : ''}${nDisc ? `, sans les ${nDisc} à fleurs discrètes pollinisées par le vent` : ''}) · <span class="pt fr"></span> en fruit (${nFr})${trous.length ? ` · <b>aucune floraison en ${trous.join(', ')}</b>` : ''}</small>`;
  // strates
  const st = STRATES.map(x => [x[1], liste.filter(i => strateDe(i) === x).length]).filter(x => x[1]);
  // diversité 10-20-30 (Santamour) : au plus 10 % d'une espèce, 20 % d'un genre, 30 % d'une famille — sur le nombre d'espèces
  const compte = f => { const c = new Map(); for (const i of liste) { const k = f(i); if (k) c.set(k, (c.get(k) || 0) + 1); } return [...c].sort((a, b) => b[1] - a[1]); };
  const fam = compte(i => D.specie[i][2]), gen = compte(i => D.specie[i][0].split(' ')[0]);
  const alerteDiv = [fam[0] && fam[0][1] / N > .3 && `${fam[0][0]} : ${Math.round(fam[0][1] / N * 100)} % des espèces (plus de 30 %)`,
                     gen[0] && gen[0][1] / N > .2 && `<i>${gen[0][0]}</i> : ${Math.round(gen[0][1] / N * 100)} % (plus de 20 %)`].filter(Boolean);
  // origine et disponibilité
  const ind = liste.filter(i => D.specie[i] && (regItSite != null || D.specie[i][3]) && indigeneIci(i)).length;
  const vl = liste.filter(i => (palette.find(p => p.lat === D.specie[i][0])?.vl || '').length || (regionSite && vivaiLocaux(i).length)).length;
  // usages et contraintes
  const mel = liste.filter(i => { const m = D.usi[i]?.m; return m && Math.max(m[0], m[1]) >= 2; }).length;
  const sec = liste.filter(SECHE).length;
  const coul = Object.keys(COUL).map(c => [c, liste.filter(i => couleurs(i).includes(c)).length]).filter(x => x[1]), disc = liste.filter(discrete).length;
  const tox = liste.filter(i => /[134]/.test(D.usi[i]?.t || '')).length, all = liste.filter(i => D.usi[i]?.a === 2).length;
  // services Sésame (Guide de Paris)
  const sv = [0, 1, 2].map(k => { const v = liste.map(i => D.usi[i]?.g?.[8]?.sv?.[k]).filter(x => x != null); return v.length ? [v.reduce((a, b) => a + b, 0) / v.length, v.length] : null; });
  // cohérence des conditions EIVE : écart entre la plus « basse » et la plus « haute » des plantes
  const coh = COND.map(c => { const v = liste.map(i => D.specie[i][c.i]).filter(x => x >= 0).map(x => x / 10); if (v.length < 2) return null;
    const a = Math.min(...v), b = Math.max(...v); return { c, a, b, large: b - a >= 4 }; }).filter(Boolean);
  const tuile = (t, v, note = '') => `<div class="tuile"><span>${t}</span><b>${v}</b>${note ? `<small>${note}</small>` : ''}</div>`;
  return `<h3>Synthèse</h3>
    <div class="vp-syn">
      <div class="vp-syn-cal"><span class="lib">Floraison et fructification</span>${cal}</div>
      <div class="tuiles">
        ${tuile('Strates', st.map(([n, k]) => `${k} ${n.replace('Strate ', '')}`).join(' · '))}
        ${tuile('Diversité', `${fam.length} familles, ${gen.length} genres`, alerteDiv.length ? '⚠ règle 10-20-30 : ' + alerteDiv.join(' ; ') : 'règle 10-20-30 respectée')}
        ${tuile(regItSite != null ? 'Indigènes de la région' : 'Indigènes', pc(ind))}
        ${tuile(regItSite != null ? 'En pépinière régionale' : 'En Végétal local', pc(vl))}
        ${coul.length || disc ? tuile('Couleurs des fleurs', coul.map(([c, n]) => `<span class="coul" style="background:${COUL[c][0]}"></span>${n}`).join(' ') + (disc ? ` <span class="coul disc"></span>${disc}` : ''), [...coul.map(([c, n]) => `${n} ${COUL[c][1]}`), disc ? `${disc} discrètes (vent)` : ''].filter(Boolean).join(', ')) : ''}
        ${tuile('Mellifères', pc(mel), 'nectar ou pollen ≥ 2/3')}
        ${tuile('Résistent à la sécheresse', pc(sec), 'EIVE, Guide de Paris, Plaine Commune')}
        ${tuile('Santé', `${tox} toxique${tox > 1 ? 's' : ''} ou irritante${tox > 1 ? 's' : ''} · ${all} pollen allergisant`)}
        ${sv.some(Boolean) ? tuile('Services Sésame (moyenne)', ['climat', 'eau', 'biodiversité'].map((n, k) => sv[k] ? `${n} ${sv[k][0].toFixed(1)}` : '').filter(Boolean).join(' · '), `sur ${Math.max(...sv.map(x => x ? x[1] : 0))} essence(s) du Guide de Paris, notes sur 10`) : ''}
      </div>
      ${coh.length ? `<div class="vp-coh">${coh.map(({ c, a, b, large }) => `<span class="${large ? 'large' : ''}"><b>${c.nom}</b> : de ${mot(c, a)} à ${mot(c, b)}${large ? ' ⚠' : ''}</span>`).join('')}
        ${coh.some(x => x.large) ? '<small>⚠ écart fort : ces plantes ne vont pas dans la même zone du site, à répartir selon l’humidité, le sol ou la lumière.</small>' : ''}</div>` : ''}
    </div>`;
}
// colonnes de la vue palette : « Plante » toujours, les autres au choix (gardé dans le navigateur)
const cellEive = c => i => { const s = D.specie[i]; return s[c.i] >= 0 ? `<td title="${c.nom} ${(s[c.i] / 10).toFixed(1)} (EIVE)">${mot(c, s[c.i] / 10)}</td>` : '<td class="meta">–</td>'; };
const COLS_VP = [
  { k: 'pl', nom: 'Plante', w: 'pl', th: 'Plante', td: i => { const s = D.specie[i]; return `<td><b>${nomCommun(i, s)}</b> ${pastilles(i)}<br><i>${s[0]}</i> <small class="meta">${s[2] || ''}</small></td>`; } },
  { k: 'port', nom: 'Port', w: 'port', th: 'Port', td: i => `<td>${[NOM_PORT[D.specie[i][10]], hauteur(D.specie[i][11])].filter(Boolean).join(', ') || '–'}</td>` },
  { k: 'flo', nom: 'Floraison', w: 'flo', th: () => `Floraison<br><span class="flo mois">${'JFMAMJJASOND'.split('').map(m => `<i>${m}</i>`).join('')}</span>`, td: i => `<td>${barreFlo(floBits(i))}</td>` },
  { k: 'coul', nom: 'Couleur des fleurs', w: 'coul', th: 'Couleur', td: i => `<td>${discrete(i) ? `${pastilles(i)} discrètes (vent)` : nomCouleurs(i) ? `${pastilles(i)} ${nomCouleurs(i)}` : '–'}</td>` },
  { k: 'soc', nom: 'Socialité (Hansen & Stahl)', w: 'soc', th: 'Planter', td: i => { const x = socialite(i); return `<td${x ? ` title="socialité ${SOCIAL[x][0]}, estimée"` : ''}>${x ? SOCIAL[x][1] : '–'}</td>`; } },
  ...COND.map(c => ({ k: c.k, nom: c.nom, w: 'eive', th: c.nom, td: cellEive(c) })),
  { k: 'sec', nom: 'Sécheresse', w: 'sec', th: 'Sécheresse', td: i => `<td>${SECHE(i) ? 'résistante' : '–'}</td>` },
  { k: 'ab', nom: 'Abeilles', w: 'ab', th: 'Abeilles', td: i => { const m = D.usi[i]?.m; return `<td class="ab">${m ? `nectar ${points(m[0])}<br>pollen ${points(m[1])}` : '–'}</td>`; } },
  { k: 'sante', nom: 'Santé', w: 'sante', th: 'Santé', td: i => { const u = D.usi[i] || {}; return `<td>${[u.a === 2 ? 'pollen allergisant' : '', ...[...(u.t || '')].filter(c => c !== '2').map(c => TOX[c])].filter(Boolean).join(' ; ') || '–'}</td>`; } },
  { k: 'vl', nom: 'Végétal local / pépinières', w: 'vl', th: () => regItSite != null ? 'Pépinières' : 'Végétal local', td: i => `<td>${vlCourt(palette.find(x => x.lat === D.specie[i][0])?.vl)}</td>` },
  { k: 'liens', nom: 'Fiches (INPN, RHS)', w: 'liens', th: 'Fiches', td: i => `<td class="liens">${lienFiche(D.specie[i])}<br><a href="${urlRHS(D.specie[i][0])}" target="_blank" rel="noopener">RHS</a></td>` },
];
const COLS_DEFAUT = ['port', 'flo', 'L', 'M', 'R', 'N', 'ab', 'sante', 'vl', 'liens'];
const colsVP = new Set(JSON.parse(localStorage.getItem('colonnes-vp') || 'null') || COLS_DEFAUT);
$('#vp-cols-liste').innerHTML = COLS_VP.filter(c => c.k !== 'pl').map(c => `<label><input type="checkbox" value="${c.k}"${colsVP.has(c.k) ? ' checked' : ''}> ${c.nom}</label>`).join('')
  + '<button class="lien" id="vp-cols-defaut">colonnes par défaut</button>';
$('#vp-cols-liste').addEventListener('change', e => {
  if (e.target.checked) colsVP.add(e.target.value); else colsVP.delete(e.target.value);
  localStorage.setItem('colonnes-vp', JSON.stringify([...colsVP])); rendVuePalette();
});
$('#vp-cols-liste').addEventListener('click', e => {
  if (e.target.id !== 'vp-cols-defaut') return;
  colsVP.clear(); COLS_DEFAUT.forEach(k => colsVP.add(k)); localStorage.removeItem('colonnes-vp');
  for (const c of $('#vp-cols-liste').querySelectorAll('input')) c.checked = colsVP.has(c.value);
  rendVuePalette();
});
function rendVuePalette() {
  $('#vp-synthese').innerHTML = syntheseHTML(vpListe);
  const g = $('#vp-groupe').value, groupes = new Map();
  for (const i of vpListe) { const [o, l] = groupeDe(i, g); if (!groupes.has(l)) groupes.set(l, [o, []]); groupes.get(l)[1].push(i); }
  const tri = [...groupes].sort((a, b) => a[1][0] < b[1][0] ? -1 : a[1][0] > b[1][0] ? 1 : 0);
  const cols = COLS_VP.filter(c => c.k === 'pl' || colsVP.has(c.k));
  const ligne = i => `<tr>${cols.map(c => c.td(i)).join('')}</tr>`;
  $('#vp-note').textContent = `${vpListe.length} plante${vpListe.length > 1 ? 's' : ''}. Sol et lumière : indicateurs écologiques EIVE (milieux où l'espèce pousse spontanément). `
    + `Floraison : Guide des essences de Paris, sinon liste des plantes attractives pour les abeilles (Ministère de l'Agriculture, 2017), sinon Baseflor (Julve, flore de France) ; connue pour ${vpListe.filter(floBits).length} plante(s) sur ${vpListe.length}.`;
  $('#vp-corps').innerHTML = tri.map(([l, [, is]]) => `<h3>${l} <small>· ${is.length}</small></h3>
    <table class="vp"><colgroup>${cols.map(c => `<col class="c-${c.w}">`).join('')}</colgroup>
    <thead><tr>${cols.map(c => `<th>${typeof c.th === 'function' ? c.th() : c.th}</th>`).join('')}</tr></thead>
    <tbody>${is.map(ligne).join('')}</tbody></table>`).join('');
}
const fermeVue = () => { $('#vue-palette').hidden = true; document.body.classList.remove('vp-ouverte'); };
$('#voir-palette').addEventListener('click', () => vuePalette(indicePalette()));
$('#vp-groupe').addEventListener('change', rendVuePalette);
$('#vp-fermer').addEventListener('click', fermeVue);
$('#vue-palette').addEventListener('click', e => { if (e.target.id === 'vue-palette') fermeVue(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#vue-palette').hidden) fermeVue(); });
$('#vp-imprimer').addEventListener('click', () => window.print());
$('#vp-lien').addEventListener('click', async e => {
  const url = `${location.origin}${location.pathname}?palette=${vpListe.map(i => D.specie[i][9]).join(',')}${location.hash}`;
  try { await navigator.clipboard.writeText(url); e.target.textContent = '✓ Lien copié'; } catch { prompt('Lien de la palette :', url); }
  setTimeout(() => e.target.textContent = 'Copier le lien', 2500);
});
$('#vp-garder').addEventListener('click', () => {
  for (const i of vpListe) if (!dansPalette(D.specie[i][0])) basculePalette(i);
  vuePalette(indicePalette()); calcule();
});
$('#export').addEventListener('click', () => {
  const t = [['Nom latin', 'Nom français', 'Famille', 'Port, hauteur', 'Statut', ...COND.map(c => c.nom + ' (EIVE)'), 'Région d\'origine', 'Producteurs Végétal local (cette origine)',
              'Climat supporté (été max / hiver min / trimestre sec / bilan estival)', 'Arbres plantés par ville', 'Plantations récentes par ville', 'Potentiel allergisant (RNSA)', 'Abeilles (MAA 2017)', 'Santé (arrêté du 4/9/2020)', 'Sols pollués et air (source)', 'Floraison', 'Couleur des fleurs (Baseflor)', 'Socialité (Hansen & Stahl, estimée)', 'RHS'],
             ...palette.map(p => [p.lat, p.fr, p.fam, p.port || '', p.statut, ...p.eive, p.origine || '', p.vl, p.clim || '', p.ville || '', p.recent || '', p.pollen || '', p.melli || '', p.sante || '', p.fito || '', ...(i => i < 0 ? ['', '', ''] : [floraison(floBits(i) || '000000000000'), nomCouleurs(i), socialite(i) ? `${SOCIAL[socialite(i)][0]} : ${SOCIAL[socialite(i)][1]}` : ''])(D.specie.findIndex(s => s[0] === p.lat)), urlRHS(p.lat)])];
  const csv = '﻿' + t.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); exporte = true; majPassi(); a.download = 'palette-vegetale.csv'; a.click();
});
