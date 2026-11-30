/* ---------- classements : les 20 équipes de D2 et tous les joueurs de D2, saison en cours ---------- */
// Seuls les chiffres comptés sur toutes les feuilles de match (pas les tirs ni les engagements, saisis sur une partie des matchs).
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
];
let CL_TRI = 0, CL_IND = 'pts', CL_POSTE = '', CL_MIN = 4;

function clEquipes() {
  return [...D.actuelles].map(T => sansFiltre(() => profil(T))).filter(p => p.n > 0)
    .map(p => ({ T: p.T, n: p.n, v: CL_EQ.map(c => c[2](p)) }));
}
// tous les joueurs de D2 de la saison (un joueur passé par deux clubs : ses chiffres additionnés)
function clJoueurs() {
  const J = {};
  for (const T of D.actuelles) {
    const S = sansFiltre(() => profil(T)).S;
    for (const p of S.joueurs) {
      const x = J[p.id] = J[p.id] || { id: p.id, eqs: [], mj: 0, b: 0, a: 0, pp: 0, pim: 0, poste: p.poste, num: p.num };
      x.eqs.push(T); x.mj += p.mj; x.b += p.b; x.a += p.a; x.pp += p.pp; x.pim += p.pim;
      if (p.poste) x.poste = p.poste;
    }
    for (const g of S.gardiens) {
      const x = J[g.id] = J[g.id] || { id: g.id, eqs: [T], mj: 0, b: 0, a: 0, pp: 0, pim: 0, poste: 'GB' };
      x.sec = (x.sec || 0) + g.sec; x.enc = (x.enc || 0) + g.enc; x.tit = (x.tit || 0) + g.tit; x.poste = 'GB';
    }
  }
  return Object.values(J);
}
const CL_IND_J = {
  pts: ['Points (buts + passes)', x => x.b + x.a, 1, v => v, 'patineurs'],
  b: ['Buts', x => x.b, 1, v => v, 'patineurs'],
  a: ['Passes décisives', x => x.a, 1, v => v, 'patineurs'],
  ptsm: ['Points par match', x => x.mj ? (x.b + x.a) / x.mj : null, 1, f1, 'patineurs', true],
  pp: ['Points en supériorité', x => x.pp, 1, v => v, 'patineurs'],
  pim: ['Minutes de pénalité', x => x.pim, -1, v => v, 'patineurs'],
  gaa: ['Gardiens : buts encaissés par match', x => x.sec ? x.enc * 3600 / x.sec : null, -1, f1, 'gardiens', true],
};

// choix « matchs joués au moins » : de 1 au plus grand nombre de matchs joués par un joueur (suit la saison)
function clChoixMin() {
  const max = Math.max(1, ...clJoueurs().map(x => x.mj || 0));
  return Array.from({ length: max }, (_, i) => i + 1);
}

function pageClassements() {
  return `<h1>Classements</h1><p class="sub">Toute la Division 2, saison ${sais(CUR)} : où se situe ${esc(D.eq[moi()].nom_court)} parmi les 20 équipes, et ses joueurs parmi tous les joueurs de D2.</p>
    <div class="card"><h2>Les équipes ${badge('mesuré')}</h2><p class="note" style="margin:0 0 8px">Cliquez sur une colonne pour classer les équipes sur cet indicateur. Le rang affiché est celui de la colonne choisie.</p><div id="cl-eq"></div></div>
    <div class="card"><h2>Les joueurs ${badge('mesuré')}</h2>
      <div class="cl-f"><label>Indicateur <select id="cl-ind">${Object.entries(CL_IND_J).map(([k, v]) => `<option value="${k}"${k === CL_IND ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label>Poste <select id="cl-poste"><option value="">tous</option><option value="A">attaquants</option><option value="D">défenseurs</option></select></label>
      <label>Matchs joués au moins <select id="cl-min">${clChoixMin().map(v => `<option${v === CL_MIN ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="grid2" style="margin:10px 0 0"><div id="cl-top"></div><div id="cl-nous"></div></div></div>
    <p class="note">Tiré des feuilles de match FFHG de la saison ${sais(CUR)}. Tirs, arrêts et engagements ne sont pas classés : ils ne sont saisis que sur une partie des matchs.</p>`;
}

function montrerClassements() {
  const me = moi(), E = clEquipes(), c = CL_EQ[CL_TRI];
  const ordre = [...E].sort((x, y) => (y.v[CL_TRI] ?? -1e9) * c[3] - (x.v[CL_TRI] ?? -1e9) * c[3]);
  const rang = x => 1 + E.filter(y => y.v[CL_TRI] != null && c[3] * y.v[CL_TRI] > c[3] * x.v[CL_TRI]).length;
  $('#cl-eq').innerHTML = `<div class="scroll"><table class="cl-t"><thead><tr><th class="n">Rang</th><th>Équipe</th><th class="n">MJ</th>${CL_EQ.map((k, i) =>
    `<th class="n cl-h${i === CL_TRI ? ' on' : ''}" data-i="${i}" data-tip="${esc(k[1])}${k[3] < 0 ? ' (plus bas = mieux)' : ''}">${esc(k[0])}${i === CL_TRI ? ' ▼' : ''}</th>`).join('')}</tr></thead><tbody>${ordre.map(x =>
    `<tr class="${x.T === me ? 'me' : ''}"><td class="n">${x.v[CL_TRI] == null ? '–' : rang(x)}</td><td>${lienEq(x.T)}</td><td class="n">${x.n}</td>${x.v.map((v, i) => `<td class="n${i === CL_TRI ? ' on' : ''}">${v == null ? '–' : CL_EQ[i][4](v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  document.querySelectorAll('#cl-eq .cl-h').forEach(h => { h.onclick = () => { CL_TRI = +h.dataset.i; montrerClassements(); }; });
  // joueurs
  const [lab, f, sens, fmt, qui, parMatch] = CL_IND_J[CL_IND];
  const tous = clJoueurs().filter(x => qui === 'gardiens' ? x.poste === 'GB' && (x.tit || 0) >= Math.min(CL_MIN, 3) : x.poste !== 'GB' && (!CL_POSTE || x.poste === CL_POSTE))
    .filter(x => qui === 'gardiens' || x.mj >= CL_MIN).map(x => ({ ...x, v: f(x) })).filter(x => x.v != null);
  tous.sort((x, y) => sens * (y.v - x.v) || y.mj - x.mj);
  const rk = x => 1 + tous.filter(y => sens * (y.v - x.v) > 0).length, n = tous.length;
  const eq = x => x.eqs.map(T => D.eq[T].abreviation).filter((a, i, l) => l.indexOf(a) === i).join('/');
  const ligne = x => `<tr class="${x.eqs.includes(me) ? 'me' : ''}"><td class="n">${rk(x)}</td><td>${esc(nomJ(x.id))}</td><td>${eq(x)}</td><td>${esc(x.poste || '')}</td><td class="n">${x.mj || x.tit || ''}</td><td class="n"><b>${fmt(x.v)}</b></td></tr>`;
  const tete = `<thead><tr><th class="n">Rang</th><th>Joueur</th><th>Équipe</th><th>Poste</th><th class="n">${qui === 'gardiens' ? 'Tit.' : 'MJ'}</th><th class="n">${esc(lab.split(' : ').pop().split(' (')[0])}</th></tr></thead>`;
  $('#cl-top').innerHTML = `<h3>Les 15 premiers sur ${n}</h3><div class="scroll"><table>${tete}<tbody>${tous.slice(0, 15).map(ligne).join('')}</tbody></table></div>`;
  const nous = tous.filter(x => x.eqs.includes(me));
  const tiers = x => { const r = rk(x) / n; return r <= 1 / 3 ? '<span class="tag fort">haut</span>' : r > 2 / 3 ? '<span class="tag faible">bas</span>' : '<span class="tag">milieu</span>'; };
  $('#cl-nous').innerHTML = `<h3>Les joueurs de ${esc(D.eq[me].nom_court)} parmi les ${n}</h3>${nous.length ? `<div class="scroll"><table>${tete.replace('</tr></thead>', '<th>Place</th></tr></thead>')}<tbody>${nous.map(x => ligne(x).replace('</tr>', `<td>${tiers(x)}</td></tr>`)).join('')}</tbody></table></div>` : '<p class="muted">Aucun joueur de Brest pour ces critères.</p>'}
    <p class="note">Joueurs avec au moins ${qui === 'gardiens' ? Math.min(CL_MIN, 3) + ' titularisations' : CL_MIN + ' matchs joués'}. ${sens < 0 ? 'Plus bas = mieux classé. ' : ''}Haut / milieu / bas : tiers du classement. Ex aequo : même rang.</p>`;
  for (const [id, set] of [['#cl-ind', v => CL_IND = v], ['#cl-poste', v => CL_POSTE = v], ['#cl-min', v => CL_MIN = +v]]) {
    const s = $(id); s.onchange = () => { set(s.value); montrerClassements(); };
  }
  $('#cl-poste').value = CL_POSTE;
  $('#cl-poste').disabled = qui === 'gardiens';
}
