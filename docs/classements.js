/* ---------- classements : les 20 équipes de D2 et tous les joueurs de D2, saison en cours ---------- */
// Toujours TOUS les matchs joués de la saison, sans seuil. Tirs et engagements : la FFHG ne les saisit que sur une partie
// des matchs ; on compte tout ce qui existe sur la saison (le chiffre se complète chaque semaine) et on l'indique.
const moyD = (p, k) => { const d = p.S.detail || []; return d.length ? d.reduce((s, x) => s + x[k], 0) / d.length : null; };
const CL_EQ = [
  ['Pts/m', 'Points par match', p => p.n ? p.S.js.reduce((s, j) => s + j.pts, 0) / p.n : null, 1, f1],
  ['B+/m', 'Buts marqués par match', p => p.bpm, 1, f1],
  ['B−/m', 'Buts encaissés par match', p => p.bcm, -1, f1],
  ['Diff/m', 'Différence de buts par match', p => p.bpm - p.bcm, 1, sg],
  ['Sup.', 'Supériorité : part des séquences converties en but', p => p.pp, 1, pc],
  ['Inf.', 'Infériorité : part des séquences sans but encaissé', p => p.pk, 1, pc],
  ['Inf./m', 'Infériorités subies par match (discipline)', p => p.penm, -1, f1],
  ['1er but', 'Matchs où l\'équipe ouvre le score', p => p.premier, 1, pc],
  ['1er t.', 'Différence de buts au 1er tiers, par match', p => p.t1, 1, sg],
  ['2e t.', 'Différence de buts au 2e tiers, par match', p => p.t2, 1, sg],
  ['3e t.', 'Différence de buts au 3e tiers, par match', p => p.t3, 1, sg],
  ['Dom.', 'Points par match à domicile', p => p.ptsDom, 1, f1],
  ['Ext.', 'Points par match à l\'extérieur', p => p.ptsExt, 1, f1],
  ['Tirs/m', 'Tirs cadrés par match (matchs où la FFHG saisit les tirs)', p => moyD(p, 'tp'), 1, f1],
  ['Tirs c./m', 'Tirs cadrés concédés par match (matchs où la FFHG saisit les tirs)', p => moyD(p, 'tc'), -1, f1],
  ['Eng.', 'Engagements gagnés (matchs où la FFHG saisit les engagements)', p => { const d = (p.S.detail || []).filter(x => x.et); const t = d.reduce((s, x) => s + x.et, 0); return t ? d.reduce((s, x) => s + x.eg, 0) / t : null; }, 1, pc],
];
let CL_TRI = 0, CL_IND = 'pts', CL_POSTE = '';

function clEquipes() {
  return [...D.actuelles].map(T => sansFiltre(() => profil(T))).filter(p => p.n > 0)
    .map(p => ({ T: p.T, n: p.n, v: CL_EQ.map(c => c[2](p)) }));
}

// chiffres calculés sur tous les matchs joués de la saison (saison régulière), joueur par joueur
function clExtras() {
  const X = {}, x = id => X[id] = X[id] || { bsup: 0, pinf: 0, gw: 0, egal: 0, plus: 0, tirs: 0, bt: 0, eng: 0, engN: 0, gTirs: 0, gBut: 0 };
  const ids = new Set(D.joues.map(m => m.id)), cov = { tirs: new Set(), eng: new Set(), eg: 0, egOk: 0 };
  for (const m of D.joues) {
    const bm = D.butsM[m.id] || [], totD = bm.filter(b => b.equipe_id === m.dom_id).length, totE = bm.length - totD;
    const gagnant = totD > totE ? m.dom_id : totE > totD ? m.ext_id : null, nPerdant = Math.min(totD, totE);
    let sd = 0, se = 0;
    if (m.detail_tirs) cov.tirs.add(m.id);
    for (const b of bm) {
      const dom = b.equipe_id === m.dom_id; if (dom) sd++; else se++;
      const sit = b.situation || '';
      if (b.buteur_id) {
        if (sd === se) x(b.buteur_id).egal++;                                        // remet les deux équipes à égalité
        if (gagnant === b.equipe_id && (dom ? sd : se) === nPerdant + 1) x(b.buteur_id).gw++;  // le but qui fait la victoire
        if (/^SUP/.test(sit)) x(b.buteur_id).bsup++;
        if (m.detail_tirs) { x(b.buteur_id).tirs++; x(b.buteur_id).bt++; }
      }
      if (/^INF/.test(sit)) for (const id of [b.buteur_id, b.assist1_id, b.assist2_id]) if (id) x(id).pinf++;
      if (sit === 'EG') {
        const gl = D.glace[b.id] || [];
        for (const s of gl) if (s.signe > 0) x(s.joueur_id).plus++;
        cov.eg++; if (gl.filter(s => s.equipe_id !== b.equipe_id).length >= 3) cov.egOk++;
      }
      if (m.detail_tirs && b.gardien_id && !b.cage_vide) { x(b.gardien_id).gTirs++; x(b.gardien_id).gBut++; }
    }
  }
  for (const t of D.tirs) if (ids.has(t.match_id)) { cov.tirs.add(t.match_id); if (t.tireur_id) x(t.tireur_id).tirs++; if (t.gardien_id) x(t.gardien_id).gTirs++; }
  for (const e of D.engagements) if (ids.has(e.match_id)) {
    const m = D.m[e.match_id]; cov.eng.add(e.match_id);
    for (const [id, eq] of [[e.joueur_dom_id, m.dom_id], [e.joueur_ext_id, m.ext_id]]) if (id) { x(id).engN++; if (e.equipe_gagnante_id === eq) x(id).eng++; }
  }
  return { X, cov: { tirs: cov.tirs.size, tirsC: D.joues.filter(m => m.detail_tirs).length, eng: cov.eng.size, n: D.joues.length, eg: cov.eg, egOk: cov.egOk } };
}

// tous les joueurs de D2 de la saison (un joueur passé par deux clubs : ses chiffres additionnés)
function clJoueurs() {
  const J = {}, { X, cov } = clExtras();
  for (const T of D.actuelles) {
    const S = sansFiltre(() => profil(T)).S;
    for (const p of S.joueurs) {
      const x = J[p.id] = J[p.id] || { id: p.id, eqs: [], mj: 0, b: 0, a: 0, pp: 0, pim: 0, pen: 0, pm: 0, poste: p.poste, num: p.num };
      x.eqs.push(T); x.mj += p.mj; x.b += p.b; x.a += p.a; x.pp += p.pp; x.pim += p.pim; x.pen += p.pen || 0; x.pm += p.pm || 0;
      if (p.poste) x.poste = p.poste;
    }
    for (const g of S.gardiens) {
      const x = J[g.id] = J[g.id] || { id: g.id, eqs: [T], mj: 0, b: 0, a: 0, pp: 0, pim: 0, pen: 0, pm: 0, poste: 'GB' };
      x.sec = (x.sec || 0) + g.sec; x.enc = (x.enc || 0) + g.enc; x.tit = (x.tit || 0) + g.tit; x.poste = 'GB';
    }
  }
  const vide = { bsup: 0, pinf: 0, gw: 0, egal: 0, plus: 0, tirs: 0, bt: 0, eng: 0, engN: 0, gTirs: 0, gBut: 0 };
  return { liste: Object.values(J).map(j => ({ ...vide, ...(X[j.id] || {}), ...j })), cov };
}

// [libellé, valeur, sens (1 = plus haut mieux), format, qui, moyenne ?, partiel ('tirs'|'eng'|'pm'), détail affiché, volume pour départager]
const CL_IND_J = {
  pts: ['Points (buts + passes)', x => x.b + x.a, 1, v => v, 'patineurs'],
  b: ['Buts', x => x.b, 1, v => v, 'patineurs'],
  a: ['Passes décisives', x => x.a, 1, v => v, 'patineurs'],
  ptsm: ['Points par match', x => x.mj ? (x.b + x.a) / x.mj : null, 1, f1, 'patineurs', true],
  pp: ['Points en supériorité', x => x.pp, 1, v => v, 'patineurs'],
  bsup: ['Buts en supériorité', x => x.bsup, 1, v => v, 'patineurs'],
  pinf: ['Points en infériorité (buts + passes en jouant à moins)', x => x.pinf, 1, v => v, 'patineurs'],
  gw: ['Buts gagnants (le but qui fait la victoire)', x => x.gw, 1, v => v, 'patineurs'],
  egal: ['Buts égalisateurs', x => x.egal, 1, v => v, 'patineurs'],
  plus: ['Sur la glace lors des buts marqués à 5 contre 5 (+)', x => x.plus, 1, v => v, 'patineurs'],
  pm: ['Plus/moins à 5 contre 5 (+/−)', x => x.pm, 1, v => (v > 0 ? '+' : '') + v, 'patineurs', false, 'pm'],
  tirs: ['Tirs cadrés (buts compris)', x => x.tirs, 1, v => v, 'patineurs', false, 'tirs'],
  tpct: ['Réussite au tir (buts / tirs cadrés)', x => x.tirs ? x.bt / x.tirs : null, 1, pc, 'patineurs', false, 'tirs', x => `${x.bt}/${x.tirs}`, x => x.tirs],
  eng: ['Engagements gagnés', x => x.engN ? x.eng : null, 1, v => v, 'patineurs', false, 'eng', x => `sur ${x.engN}`, x => x.engN],
  engpct: ['Engagements : % gagnés', x => x.engN ? x.eng / x.engN : null, 1, pc, 'patineurs', false, 'eng', x => `${x.eng}/${x.engN}`, x => x.engN],
  pim: ['Minutes de pénalité', x => x.pim, -1, v => v, 'patineurs'],
  pen: ['Nombre de pénalités', x => x.pen, -1, v => v, 'patineurs'],
  gaa: ['Gardiens : buts encaissés par match', x => x.sec ? x.enc * 3600 / x.sec : null, -1, f1, 'gardiens', true],
  svpct: ['Gardiens : % d\'arrêts', x => x.gTirs ? 1 - x.gBut / x.gTirs : null, 1, pc, 'gardiens', false, 'tirs', x => `${x.gTirs - x.gBut}/${x.gTirs}`, x => x.gTirs],
};

function pageClassements() {
  return `<h1>Classements</h1><p class="sub">Toute la Division 2, saison ${sais(CUR)} : où se situe ${esc(D.eq[moi()].nom_court)} parmi les 20 équipes, et ses joueurs parmi tous les joueurs de D2.</p>
    <div class="card"><h2>Les équipes ${badge('mesuré')}</h2><p class="note" style="margin:0 0 8px">Cliquez sur une colonne pour classer les équipes sur cet indicateur. Le rang affiché est celui de la colonne choisie.</p><div id="cl-eq"></div><p class="note" id="cl-eq-note"></p></div>
    <div class="card"><h2>Les joueurs <span id="cl-badge">${badge('mesuré')}</span></h2>
      <div class="cl-f"><label>Indicateur <select id="cl-ind">${Object.entries(CL_IND_J).map(([k, v]) => `<option value="${k}"${k === CL_IND ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label>Poste <select id="cl-poste"><option value="">tous</option><option value="A">attaquants</option><option value="D">défenseurs</option></select></label></div>
      <div class="grid2" style="margin:10px 0 0"><div id="cl-top"></div><div id="cl-nous"></div></div></div>
    <p class="note">Tiré des feuilles de match FFHG : tous les matchs joués de la saison ${sais(CUR)} sont comptés, mis à jour chaque semaine.</p>`;
}

function montrerClassements() {
  const me = moi(), E = clEquipes(), c = CL_EQ[CL_TRI];
  const cle = v => v == null ? -Infinity : c[3] * v;                                // sans chiffre : en bas, quel que soit le sens
  const ordre = [...E].sort((x, y) => cle(y.v[CL_TRI]) - cle(x.v[CL_TRI]));
  const rang = x => 1 + E.filter(y => y.v[CL_TRI] != null && c[3] * y.v[CL_TRI] > c[3] * x.v[CL_TRI]).length;
  $('#cl-eq').innerHTML = `<div class="scroll"><table class="cl-t"><thead><tr><th class="n">Rang</th><th>Équipe</th><th class="n">MJ</th>${CL_EQ.map((k, i) =>
    `<th class="n cl-h${i === CL_TRI ? ' on' : ''}" data-i="${i}" data-tip="${esc(k[1])}${k[3] < 0 ? ' (plus bas = mieux)' : ''}">${esc(k[0])}${i === CL_TRI ? ' ▼' : ''}</th>`).join('')}</tr></thead><tbody>${ordre.map(x =>
    `<tr class="${x.T === me ? 'me' : ''}"><td class="n">${x.v[CL_TRI] == null ? '–' : rang(x)}</td><td>${lienEq(x.T)}</td><td class="n">${x.n}</td>${x.v.map((v, i) => `<td class="n${i === CL_TRI ? ' on' : ''}">${v == null ? '–' : CL_EQ[i][4](v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  document.querySelectorAll('#cl-eq .cl-h').forEach(h => { h.onclick = () => { CL_TRI = +h.dataset.i; montrerClassements(); }; });
  // joueurs
  const { liste, cov } = clJoueurs();
  $('#cl-eq-note').textContent = `Tirs et engagements : la FFHG ne les saisit que sur une partie des matchs (tirs notés sur ${cov.tirs} des ${cov.n} matchs joués, dont ${cov.tirsC} en entier ; engagements sur ${cov.eng}) ; tous sont comptés, les colonnes Tirs des équipes utilisent les matchs où les tirs sont notés en entier. « – » = aucun match saisi pour l'équipe.`;
  const [lab, f, sens, fmt, qui, parMatch, partiel, det, vol] = CL_IND_J[CL_IND];
  $('#cl-badge').innerHTML = badge(partiel === 'tirs' || partiel === 'eng' ? 'partiel' : 'mesuré');
  // tous les joueurs ayant joué au moins un match (gardiens : au moins un passage dans la cage), sans seuil
  const tous = liste.filter(x => qui === 'gardiens' ? x.poste === 'GB' && x.sec > 0 : x.poste !== 'GB' && x.mj > 0 && (!CL_POSTE || x.poste === CL_POSTE))
    .map(x => ({ ...x, v: f(x) })).filter(x => x.v != null);
  const depart = x => vol ? vol(x) : x.mj;
  tous.sort((x, y) => sens * (y.v - x.v) || depart(y) - depart(x));
  const rk = x => 1 + tous.filter(y => sens * (y.v - x.v) > 0).length, n = tous.length;
  const eq = x => x.eqs.map(T => D.eq[T].abreviation).filter((a, i, l) => l.indexOf(a) === i).join('/');
  const ligne = x => `<tr class="${x.eqs.includes(me) ? 'me' : ''}"><td class="n">${rk(x)}</td><td>${esc(nomJ(x.id))}</td><td>${eq(x)}</td><td>${esc(x.poste || '')}</td><td class="n">${qui === 'gardiens' ? (x.tit || 0) : x.mj}</td><td class="n"><b>${fmt(x.v)}</b>${det ? ` <small class="muted">${det(x)}</small>` : ''}</td></tr>`;
  const tete = `<thead><tr><th class="n">Rang</th><th>Joueur</th><th>Équipe</th><th>Poste</th><th class="n">${qui === 'gardiens' ? 'Tit.' : 'MJ'}</th><th class="n">${esc(lab.split(' : ').pop().split(' (')[0])}</th></tr></thead>`;
  $('#cl-top').innerHTML = `<h3>Les 15 premiers sur ${n}</h3><div class="scroll"><table>${tete}<tbody>${tous.slice(0, 15).map(ligne).join('')}</tbody></table></div>`;
  const nous = tous.filter(x => x.eqs.includes(me));
  const tiers = x => { if (sens > 0 && x.v === 0) return '<span class="tag">aucun</span>'; const r = rk(x) / n; return r <= 1 / 3 ? '<span class="tag fort">haut</span>' : r > 2 / 3 ? '<span class="tag faible">bas</span>' : '<span class="tag">milieu</span>'; };
  const avert = partiel === 'tirs' ? `Les tirs ne sont notés par la FFHG que sur ${cov.tirs} des ${cov.n} matchs joués (en entier sur ${cov.tirsC}) : tous sont comptés, les joueurs des autres matchs n'ont pas (encore) de chiffre. `
    : partiel === 'eng' ? `Les engagements ne sont saisis par la FFHG que sur ${cov.eng} des ${cov.n} matchs joués : tous sont comptés, les joueurs des autres matchs n'ont pas (encore) de chiffre. `
    : partiel === 'pm' ? `Le « − » est sous-estimé : les feuilles ne notent les joueurs sur la glace de l'équipe qui encaisse que sur ${cov.eg ? Math.round(100 * cov.egOk / cov.eg) : 0} % des buts à 5 contre 5 (le « + » est bien noté). ` : '';
  $('#cl-nous').innerHTML = `<h3>Les joueurs de ${esc(D.eq[me].nom_court)} parmi les ${n}</h3>${nous.length ? `<div class="scroll"><table>${tete.replace('</tr></thead>', '<th>Place</th></tr></thead>')}<tbody>${nous.map(x => ligne(x).replace(/<\/tr>$/, `<td>${tiers(x)}</td></tr>`)).join('')}</tbody></table></div>` : '<p class="muted">Aucun joueur de Brest pour ces critères.</p>'}
    <p class="note">${avert}Tous les ${qui === 'gardiens' ? 'gardiens' : 'joueurs'} de D2 de la saison, tous matchs joués comptés${parMatch ? ' (moyenne par match : un joueur avec peu de matchs peut être très haut ou très bas, voir la colonne ' + (qui === 'gardiens' ? 'Tit.' : 'MJ') + ')' : ''}${det ? ' ; le petit chiffre gris donne le détail (un pourcentage sur peu de tentatives varie beaucoup)' : ''}. ${sens < 0 ? 'Plus bas = mieux classé. ' : ''}Haut / milieu / bas : tiers du classement. Ex aequo : même rang.</p>`;
  for (const [id, set] of [['#cl-ind', v => CL_IND = v], ['#cl-poste', v => CL_POSTE = v]]) {
    const s = $(id); s.onchange = () => { set(s.value); montrerClassements(); };
  }
  $('#cl-poste').value = CL_POSTE;
  $('#cl-poste').disabled = qui === 'gardiens';
}
