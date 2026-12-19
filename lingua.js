// Flora2050 : langue de l'interface, français ou italien.
// Ordre : ?lang=it|fr dans l'adresse (gardé ensuite), sinon le choix déjà fait dans ce navigateur, sinon la langue du navigateur.
// Dans le code : T('texte français', 'testo italiano'). Dans les pages : data-it (texte), data-it-html, data-it-placeholder,
// data-it-title, data-it-aria-label, et des blocs doublés .l-fr / .l-it (le CSS cache l'autre langue).
const LANG = (() => {
  const q = new URLSearchParams(location.search).get('lang');
  try {
    if (q === 'it' || q === 'fr') { localStorage.setItem('lingua', q); return q; }
    const s = localStorage.getItem('lingua'); if (s === 'it' || s === 'fr') return s;
  } catch { /* stockage indisponible */ }
  return /^it\b/i.test(navigator.language || '') ? 'it' : 'fr';
})();
const T = (fr, it) => LANG === 'it' ? it : fr;
document.documentElement.lang = LANG;
document.documentElement.dataset.lang = LANG;
function changeLangue(l) {
  compteEvt('langue-' + l);
  try { localStorage.setItem('lingua', l); } catch { /* */ }
  const u = new URL(location.href); u.searchParams.delete('lang');
  location.replace(u.toString());
}
document.addEventListener('DOMContentLoaded', () => {
  if (LANG === 'it') {
    for (const e of document.querySelectorAll('[data-it]')) e.textContent = e.dataset.it;
    for (const e of document.querySelectorAll('[data-it-html]')) e.innerHTML = e.dataset.itHtml;
    for (const a of ['placeholder', 'title', 'aria-label', 'content'])
      for (const e of document.querySelectorAll(`[data-it-${a}]`)) e.setAttribute(a, e.getAttribute(`data-it-${a}`));
    const t = document.querySelector('meta[name="titre-it"]'); if (t) document.title = t.content;
    const h = location.hash && document.getElementById(location.hash.slice(1) + '-it'); if (h) setTimeout(() => h.scrollIntoView(), 0);   // ancres doublées (#beta → #beta-it)
  }
  // bouton « retour » : courriel assemblé ici (absent du texte de la page), avec la page d'origine
  for (const a of document.querySelectorAll('.bouton-retour[data-u]')) {
    const sujet = T('Flora2050 – retour (bêta)', 'Flora2050 – segnalazione (beta)');
    const corps = T('Page : ', 'Pagina: ') + location.href + '\n\n' + T('Erreur, plante manquante ou idée :\n', 'Errore, pianta mancante o idea:\n');
    a.href = `mailto:${a.dataset.u}@${a.dataset.d}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
    a.addEventListener('click', () => compteEvt('retour'));
  }
  const nav = document.querySelector('nav.pages');           // sélecteur FR | IT à droite des pages
  if (nav) {
    const s = document.createElement('span'); s.className = 'langues'; s.setAttribute('role', 'group'); s.setAttribute('aria-label', T('Langue', 'Lingua'));
    s.innerHTML = ['fr', 'it'].map(l => `<button type="button" data-l="${l}" aria-pressed="${l === LANG}" lang="${l}" title="${l === 'fr' ? 'Français' : 'Italiano'}">${l.toUpperCase()}</button>`).join('');
    s.addEventListener('click', e => { const l = e.target.dataset.l; if (l && l !== LANG) changeLangue(l); });
    nav.after(s);
  }
});

// Compteur de visites GoatCounter (sans cookies) : événements anonymes.
function compteEvt(nom) {
  try { window.goatcounter?.count?.({ path: nom, title: nom, event: true }); } catch {}
}
