/* Analyse : tendances d'une équipe, axes de progression, préconisations face à un adversaire.
   Tout est déduit des feuilles de match ; chaque phrase cite les chiffres qui la justifient. */
const _P = {};
const f1 = v => v.toFixed(1).replace('.', ',');
const sg = v => Math.abs(v) < 0.05 ? '0,0' : (v > 0 ? '+' : '') + f1(v);
const pc = v => Math.round(100 * v) + ' %';
const nomJ = id => D.j[id] || '?';
const liste = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1] : a.join('');

function profil(T) {
  const cle = T + '|' + FILTRE + '|' + AVANT;
  if (_P[cle]) return _P[cle];
  const S = stats(T), n = S.js.length || 1, dom = S.js.filter(j => j.dom), ext = S.js.filter(j => !j.dom);
  const ptsm = a => a.length ? a.reduce((s, j) => s + j.pts, 0) / a.length : null, d = i => (S.tiers[i].p - S.tiers[i].c) / n;
  const champ = a => a.length ? a.reduce((s, j) => s + (D.compM[j.m.id] || []).filter(c => c.equipe_id === T && c.poste !== 'GB').length, 0) / a.length : null;
  return _P[cle] = { T, S, n: S.js.length, dom, ext, bpm: S.pour.length / n, bcm: S.contre.length / n,
    pp: S.occ.sup ? S.ppB / S.occ.sup : null, pk: S.occ.inf ? 1 - S.pkB / S.occ.inf : null, penm: S.occ.inf / n, provm: S.occ.sup / n,
    t1: d(0), t2: d(1), t3: d(2), ptsDom: ptsm(dom), ptsExt: ptsm(ext), premier: S.sc.premier.length / n, champDom: champ(dom), champExt: champ(ext) };
}

const IND = [
  ['Buts marqués par match', 'bpm', 1, f1], ['Buts encaissés par match', 'bcm', -1, f1],
  ['Supériorité (réussite)', 'pp', 1, pc], ['Infériorité (réussite)', 'pk', 1, pc],
  ['Infériorités subies par match', 'penm', -1, f1], ['Supériorités obtenues par match', 'provm', 1, f1],
  ['Différence de buts au 1er tiers, par match', 't1', 1, sg], ['Différence de buts au 2e tiers, par match', 't2', 1, sg], ['Différence de buts au 3e tiers, par match', 't3', 1, sg],
  ['Points par match à domicile', 'ptsDom', 1, f1], ['Points par match à l\'extérieur', 'ptsExt', 1, f1], ['Matchs où l\'équipe ouvre le score', 'premier', 1, pc]];

// place l'équipe parmi toutes les équipes de D2 de la saison sur chaque indicateur
function comparer(T) {
  const tous = [...D.actuelles].map(profil).filter(p => p.n > 0), moi = profil(T);
  return IND.map(([lab, k, sens, fmt]) => {
    const vals = tous.map(p => p[k]).filter(v => v != null), v = moi[k];
    if (v == null) return null;
    const rang = 1 + vals.filter(x => sens * x > sens * v).length, sur = vals.length;
    return { lab, k, v, fmt, moy: vals.reduce((a, b) => a + b, 0) / sur, rang, sur, niveau: rang <= Math.ceil(sur / 3) ? 'fort' : rang > sur - Math.ceil(sur / 3) ? 'faible' : '' };
  }).filter(Boolean);
}

// joueurs habituellement alignés et absents des derniers matchs (la cause n'est pas publiée)
function absences(T) {
  const js = sansFiltre(() => matchsDe(T)); if (js.length < 4) return [];
  const pres = js.map(j => new Set((D.compM[j.m.id] || []).filter(c => c.equipe_id === T).map(c => c.joueur_id))), out = [];
  for (const id of new Set(pres.flatMap(s => [...s]))) {
    const nb = pres.filter(s => s.has(id)).length; let manq = 0;
    for (let i = pres.length - 1; i >= 0 && !pres[i].has(id); i--) manq++;
    if (manq > 0 && nb >= 3 && nb / (js.length - manq) >= 0.6) out.push({ id, manq, nb });
  }
  return out.sort((a, b) => b.nb - a.nb);
}

// points par match cette saison comparés à la saison précédente
function evolution(T) {
  return profil(T).S.joueurs.filter(p => p.poste !== 'GB' && p.mj >= 4).map(p => {
    const av = Object.values(D.car[p.id] || {}).filter(x => x.s === CUR - 1), mj = av.reduce((s, x) => s + x.mj, 0);
    return mj >= 8 ? { id: p.id, now: (p.b + p.a) / p.mj, avant: av.reduce((s, x) => s + x.b + x.a, 0) / mj } : null;
  }).filter(Boolean).map(x => ({ ...x, d: x.now - x.avant })).sort((a, b) => b.d - a.d);
}

/* ---------- lignes probables, déduites des joueurs présents ensemble sur les buts à égalité numérique ---------- */
const _L = {};
function lignes(T, der = 0) {   // der = 1 : seulement le dernier match
  const cle = T + '|' + der + '|' + FILTRE + '|' + AVANT;
  if (_L[cle]) return _L[cle];
  const S = profil(T).S, ids = new Set((der ? S.js.slice(-der) : S.js).map(j => j.m.id)), grp = {}, minTrio = der ? 3 : 5, minPaire = der ? 1 : 2;
  S.joueurs.forEach(p => grp[p.id] = p.poste === 'GB' ? 'G' : p.poste === 'D' ? 'D' : 'A');
  const buts = D.buts.filter(b => ids.has(b.match_id) && b.situation === 'EG').map(b => ({ pour: b.equipe_id === T, j: (D.glace[b.id] || []).filter(x => x.equipe_id === T).map(x => x.joueur_id) }));
  const co = {}, k = (a, b) => a < b ? a + '|' + b : b + '|' + a, n = (a, b) => co[k(a, b)] || 0;
  for (const b of buts) for (const g of ['A', 'D']) { const l = b.j.filter(x => grp[x] === g); for (let i = 0; i < l.length; i++) for (let m = i + 1; m < l.length; m++) co[k(l[i], l[m])] = n(l[i], l[m]) + 1; }
  const bilanL = (membres, min) => { const l = buts.filter(b => membres.filter(x => b.j.includes(x)).length >= min); return { p: l.filter(b => b.pour).length, c: l.filter(b => !b.pour).length }; };
  // attaque : trios dont les trois joueurs se retrouvent le plus souvent ensemble
  let libres = S.joueurs.filter(p => grp[p.id] === 'A').map(p => p.id); const trios = [];
  while (libres.length >= 3) {
    let best = null;
    for (let a = 0; a < libres.length; a++) for (let b = a + 1; b < libres.length; b++) for (let c = b + 1; c < libres.length; c++) {
      const x = libres[a], y = libres[b], z = libres[c], sc = n(x, y) + n(x, z) + n(y, z), mn = Math.min(n(x, y), n(x, z), n(y, z));
      if (mn >= 1 && (!best || sc > best.sc)) best = { j: [x, y, z], sc };
    }
    if (!best || best.sc < minTrio) break;
    trios.push({ ...best, ...bilanL(best.j, 2) }); libres = libres.filter(x => !best.j.includes(x));
  }
  // défense : paires
  let dl = S.joueurs.filter(p => grp[p.id] === 'D').map(p => p.id); const paires = [];
  while (dl.length >= 2) {
    let best = null;
    for (let a = 0; a < dl.length; a++) for (let b = a + 1; b < dl.length; b++) { const sc = n(dl[a], dl[b]); if (!best || sc > best.sc) best = { j: [dl[a], dl[b]], sc }; }
    if (!best || best.sc < minPaire) break;
    paires.push({ ...best, ...bilanL(best.j, 2) }); dl = dl.filter(x => !best.j.includes(x));
  }
  return _L[cle] = { trios, paires, nb: buts.length, couv: S.couv, couvOk: S.couvOk };
}
// paires « actuelles » : celles des 3 derniers matchs si elles diffèrent de la saison
const pairesRecentes = T => lignes(T, 3).paires.length ? lignes(T, 3).paires : lignes(T).paires;
const ligneDe = (T, id) => lignes(T, 1).trios.find(l => l.j.includes(id)) || lignes(T).trios.find(l => l.j.includes(id));
const memeTrio = (a, b) => a.j.every(x => b.j.includes(x));
// joueurs apparus en cours de saison (absents des trois premiers matchs au moins)
function arrivees(T) {
  const js = sansFiltre(() => matchsDe(T)); if (js.length < 4) return [];
  const pres = js.map(j => new Set((D.compM[j.m.id] || []).filter(c => c.equipe_id === T).map(c => c.joueur_id))), S = profil(T).S;
  return S.joueurs.filter(p => p.poste !== 'GB').map(p => ({ p, premier: pres.findIndex(s => s.has(p.id)) })).filter(x => x.premier >= 3)
    .map(x => ({ ...x.p, depuis: js[x.premier].m, passe: Object.values(D.car[x.p.id] || {}).filter(c => c.s < CUR).sort((a, b) => b.s - a.s) }))
    .sort((a, b) => (b.b + b.a) - (a.b + a.a));
}
function phraseArrivee(T, a) {
  const l = lignes(T, 1).trios.find(x => x.j.includes(a.id)), mates = l ? l.j.filter(x => x !== a.id).map(nomJ) : [];
  const passe = a.passe.length ? ` En D2 auparavant : ${a.passe.map(c => `${sais(c.s)} ${D.eq[c.eq] ? D.eq[c.eq].nom_court : '?'}, ${c.mj} matchs, ${c.b} buts et ${c.a} passes`).join(' ; ')}.` : ' Aucun match de D2 sur les deux saisons précédentes.';
  return `${nomJ(a.id)}, aligné depuis le ${dateFr(a.depuis.date)} : ${a.mj} match(s), ${a.b} but(s), ${a.a} passe(s).${mates.length ? ` Au dernier match avec ${liste(mates)}.` : ''}${passe}`;
}
/* ---------- notre équipe : tendances et axes de progression ---------- */
function tendances(T) {
  const P = profil(T), S = P.S, n = P.n, L = [];
  if (!n) return L;
  const d5 = S.js.slice(-3), av = S.js.slice(0, -3), m = (a, k) => a.reduce((s, j) => s + j[k], 0) / a.length;
  if (av.length >= 3) L.push(`Forme : sur les 3 derniers matchs, ${f1(m(d5, 'bp'))} buts marqués et ${f1(m(d5, 'bc'))} encaissés par match, contre ${f1(m(av, 'bp'))} et ${f1(m(av, 'bc'))} sur les ${av.length} précédents.`);
  L.push(`Par tiers : ${S.tiers.slice(0, 3).map((t, i) => `${['1er', '2e', '3e'][i]} ${t.p}-${t.c}`).join(', ')}. ${S.tranches[10].c + S.tranches[11].c} but(s) encaissé(s) et ${S.tranches[10].p + S.tranches[11].p} marqué(s) dans les 10 dernières minutes.`);
  const top = S.joueurs.slice(0, 3), ids = new Set(top.map(p => p.id)), impl = S.pour.filter(b => [b.buteur_id, b.assist1_id, b.assist2_id].some(x => ids.has(x))).length;
  const buteurs = new Set(S.pour.map(b => b.buteur_id)).size, bd = S.joueurs.filter(p => p.poste === 'D').reduce((s, p) => s + p.b, 0);
  L.push(`Production : ${impl} des ${S.pour.length} buts (${pct(impl, S.pour.length)}) impliquent ${liste(top.map(p => nomJ(p.id)))}. ${buteurs} buteurs différents, dont ${bd} but(s) de défenseurs.`);
  const pp = S.joueurs.filter(p => p.pp > 0).sort((a, b) => b.pp - a.pp).slice(0, 4);
  if (pp.length) L.push(`Supériorité : les points viennent de ${liste(pp.map(p => `${nomJ(p.id)} (${p.pp})`))}.`);
  const champ = S.joueurs.filter(p => p.poste !== 'GB' && p.mj >= Math.max(3, n / 2)), encEq = S.contre.filter(b => b.situation === 'EG').length;
  const pire = [...champ].sort((a, b) => b.enc - a.enc)[0], best = [...champ].sort((a, b) => b.pm - a.pm)[0];
  if (pire && best && encEq && S.couvOk) L.push(`À égalité numérique : meilleur +/− de l'équipe ${sg(best.pm).replace(',0', '')}. Le joueur le plus souvent sur la glace lors des buts encaissés y est pour ${pire.enc} des ${encEq} (+/− ${sg(pire.pm).replace(',0', '')}).`);
  const pims = [...S.joueurs].sort((a, b) => b.pim - a.pim).slice(0, 3).filter(p => p.pim > 0), totPim = S.pens.reduce((s, p) => s + (p.minutes || 0), 0);
  if (pims.length) L.push(`Discipline : ${liste(pims.map(p => `${nomJ(p.id)} (${p.pim} min)`))} cumulent ${pims.reduce((s, p) => s + p.pim, 0)} des ${totPim} minutes de pénalité. Tiers le plus pénalisé : le ${['1er', '2e', '3e'][[1, 2, 3].map(p => S.pens.filter(x => x.periode === p).length).reduce((bi, v, i, a) => v > a[bi] ? i : bi, 0)]}.`);
  if (S.detail.length) {
    const tp = S.detail.reduce((s, d) => s + d.tp, 0), tc = S.detail.reduce((s, d) => s + d.tc, 0), eg = S.detail.reduce((s, d) => s + d.eg, 0), et = S.detail.reduce((s, d) => s + d.et, 0), k = S.detail.length;
    const bDet = S.detail.reduce((s, d) => s + d.j.bp, 0), sec = S.joueurs.filter(p => p.tirs >= 10 && p.bDet === 0).map(p => `${nomJ(p.id)} (${p.tirs} tirs)`);
    L.push(`Tirs (${k} matchs saisis) : ${f1(tp / k)} pour et ${f1(tc / k)} contre par match, ${pct(bDet, tp)} de réussite au tir.${sec.length ? ` Sans but malgré le volume : ${liste(sec)}.` : ''}`);
    if (et) L.push(`Engagements : ${pct(eg, et)} gagnés (${eg}/${et}), sur les ${k} matchs où ils sont saisis.`);
  }
  const ev = evolution(T), haut = ev.filter(x => x.d >= 0.3).slice(0, 3), bas = ev.filter(x => x.d <= -0.3).slice(-3).reverse(), fe = x => `${nomJ(x.id)} (${f1(x.now)} pt/match contre ${f1(x.avant)})`;
  if (haut.length || bas.length) L.push(`Par rapport à ${sais(CUR - 1)} : ${haut.length ? 'en hausse ' + liste(haut.map(fe)) : ''}${haut.length && bas.length ? ' ; ' : ''}${bas.length ? 'en baisse ' + liste(bas.map(fe)) : ''}.`);
  const g = S.gardiens.filter(x => x.sec >= 1800);
  if (g[0]) L.push(`Gardiens : ${g.map(x => `${nomJ(x.id)} ${x.tit} titularisation(s), ${f1(x.enc * 3600 / (x.sec || 1))} but(s) encaissé(s) par match${x.tirs ? `, ${f1(100 * x.tirs / (x.tirs + x.encDet))} % d'arrêts sur ${x.tirs + x.encDet} tirs` : ''}`).join(' ; ')}.`);
  arrivees(T).filter(a => a.b + a.a > 0 || a.passe.length).slice(0, 3).forEach(a => L.push('Arrivée en cours de saison : ' + phraseArrivee(T, a)));
  const ab = absences(T);
  if (ab.length) L.push(`Absents du dernier match parmi les joueurs habituels : ${liste(ab.map(a => `${nomJ(a.id)} (${a.manq} match(s) manqué(s) de suite)`))}.`);
  return L;
}

function axes(T) {
  const P = profil(T), S = P.S, n = P.n, C = Object.fromEntries(comparer(T).map(c => [c.k, c])), A = [];
  if (n < 3) return A;
  const rg = c => `${c.rang}e sur ${c.sur} en D2, moyenne ${c.fmt(c.moy)}`;
  if (P.ptsExt != null && P.ptsDom != null && P.ext.length >= 2 && P.ptsDom - P.ptsExt >= 1) {
    const b = a => f1(a.reduce((s, j) => s + j.bp, 0) / a.length);
    A.push(['Jouer à l\'extérieur comme à domicile', `${f1(P.ptsExt)} point par match en déplacement contre ${f1(P.ptsDom)} à domicile ; ${b(P.ext)} buts marqués par match à l'extérieur contre ${b(P.dom)} à domicile. Repère : au moins 1,5 point par déplacement.`]);
  }
  if (P.t3 < P.t1 - 0.4 || (C.t3 && C.t3.niveau === 'faible')) A.push(['Finir les matchs', `3e tiers : ${S.tiers[2].p} buts marqués, ${S.tiers[2].c} encaissés, contre ${S.tiers[0].p}-${S.tiers[0].c} au 1er tiers (${rg(C.t3)}). Pistes à vérifier à la vidéo : longueur des présences en fin de match, rotation des lignes, gestion de l'avance. Repère : une différence de buts positive au 3e tiers.`]);
  if (C.pp && C.pp.v < C.pp.moy) A.push(['Supériorité numérique', `${pc(P.pp)} de réussite (${S.ppB} buts en ${S.occ.sup} supériorités), ${rg(C.pp)}. Repère : repasser au-dessus de la moyenne.`]);
  if (C.pk && C.pk.v < C.pk.moy) A.push(['Infériorité numérique', `${pc(P.pk)} de réussite (${S.pkB} buts encaissés en ${S.occ.inf} infériorités), ${rg(C.pk)}.`]);
  if (C.penm && C.penm.v > C.penm.moy) {
    const pims = [...S.joueurs].sort((a, b) => b.pim - a.pim).slice(0, 3).filter(p => p.pim > 0), tot = S.pens.reduce((s, p) => s + (p.minutes || 0), 0);
    A.push(['Discipline', `${f1(P.penm)} infériorités par match (${rg(C.penm)}).${pims.length && tot ? ` Les ${pims.length} joueurs les plus pénalisés cumulent ${pims.reduce((s, p) => s + p.pim, 0)} des ${tot} minutes : un travail ciblé plus que collectif.` : ''} Repère : passer sous la moyenne.`]);
  }
  if (S.sc.mene.length >= 2 && !S.sc.mene.some(j => j.v)) A.push(['Revenir au score', `Menée après deux tiers : ${S.sc.mene.length} matchs, aucune victoire. Quand l'adversaire ouvre le score : ${bilan(S.sc.second)}.`]);
  if (S.repC >= 3) A.push(['La présence qui suit un but marqué', `${S.repC} buts encaissés dans les 2 minutes après avoir marqué (et ${S.repP} marqués dans les 2 minutes après en avoir encaissé un).`]);
  const top = S.joueurs.slice(0, 3), ids = new Set(top.map(p => p.id)), impl = S.pour.filter(b => [b.buteur_id, b.assist1_id, b.assist2_id].some(x => ids.has(x))).length;
  if (S.pour.length >= 10 && impl / S.pour.length >= 0.55) A.push(['Élargir la production offensive', `${pct(impl, S.pour.length)} des buts passent par les trois meilleurs pointeurs : l'équipe devient lisible si ces joueurs sont neutralisés. Repère : davantage de buts des autres lignes.`]);
  const champ = S.joueurs.filter(p => p.poste !== 'GB' && p.mj >= Math.max(3, n / 2)), encEq = S.contre.filter(b => b.situation === 'EG').length, pire = [...champ].sort((a, b) => b.enc - a.enc)[0];
  const diffEq = S.pour.filter(b => b.situation === 'EG').length - encEq;
  if (S.couvOk && pire && encEq >= 8 && pire.enc / encEq >= 0.35 && pire.pm <= 0 && diffEq > 0) A.push(['Repli défensif d\'une ligne', `${(() => { const l = ligneDe(T, pire.id); return l ? `Une ligne probable a ${l.p} buts pour et ${l.c} contre à égalité numérique (détail dans « Lignes probables »). ` : ''; })()}Un de ses joueurs est sur la glace pour ${pire.enc} des ${encEq} buts encaissés à égalité numérique, +/− de ${sg(pire.pm).replace(',0', '')} alors que l'équipe est à ${sg(diffEq).replace(',0', '')}. À recouper avec la vidéo : les joueurs présents ne sont notés que sur ${S.couv.ok} des ${S.couv.tot} buts encaissés.`]);
  if (S.detail.length) {
    // engagements : chiffres d'équipe seulement (saisis sur une partie des matchs)
    const faibles = S.detail.filter(d => d.et >= 20 && d.eg / d.et < 0.45);
    if (faibles.length >= 2) A.push(['Engagements', `${faibles.length} match(s) sur ${S.detail.length} saisis sous 45 % de mises en jeu gagnées (${faibles.map(d => `${pct(d.eg, d.et)} contre ${D.eq[d.j.adv].nom_court}`).join(', ')}). Pistes : soutien des ailiers sur les palets libres, mises en jeu en zone défensive.`]);
    const sec = S.joueurs.filter(p => p.tirs >= 10 && p.bDet === 0);
    if (sec.length) A.push(['Finition', `${sec.length > 1 ? sec.length + ' joueurs tirent' : 'Un joueur tire'} beaucoup sans marquer (${sec.reduce((s, p) => s + p.tirs, 0)} tirs cadrés sans but au total). À regarder : d'où partent ces tirs et s'il y a du trafic devant le gardien.`]);
  }
  return A;
}

/* ---------- préconisations face à un adversaire ---------- */
function preconisations(O, M) {
  const B = D.ab[ME].id, P = profil(B), Q = profil(O), S = Q.S, R = [];
  if (!Q.n || !P.n) return R;
  const nB = D.eq[B].nom_court, nO = D.eq[O].nom_court, C = Object.fromEntries(comparer(O).map(c => [c.k, c])), CB = Object.fromEntries(comparer(B).map(c => [c.k, c]));
  const proch = M || D.matchs.find(m => m.etat !== 'T' && ((m.dom_id === B && m.ext_id === O) || (m.dom_id === O && m.ext_id === B))), chezNous = proch ? proch.dom_id === B : null;
  // lieu
  if (proch) {
    const a = chezNous ? Q.ext : Q.dom, b = chezNous ? P.dom : P.ext;
    if (a.length && b.length) R.push(['Contexte', `Match ${chezNous ? 'à Brest' : 'chez eux'}. ${nO} ${chezNous ? 'à l\'extérieur' : 'à domicile'} : ${bilan(a)}, ${f1(a.reduce((s, j) => s + j.bp, 0) / a.length)} buts marqués et ${f1(a.reduce((s, j) => s + j.bc, 0) / a.length)} encaissés par match. ${nB} ${chezNous ? 'à domicile' : 'à l\'extérieur'} : ${bilan(b)}, ${f1(b.reduce((s, j) => s + j.bp, 0) / b.length)} marqués et ${f1(b.reduce((s, j) => s + j.bc, 0) / b.length)} encaissés.`]);
  }
  // entame
  const t = S.tiers, tb = P.S.tiers;
  if (t[0].p - t[0].c >= 3 && tb[0].p - tb[0].c >= 3) R.push(['Le 1er tiers sera décisif', `Les deux équipes font la différence d'entrée : ${nO} ${t[0].p}-${t[0].c} au 1er tiers, ${nB} ${tb[0].p}-${tb[0].c}. Celle qui impose son rythme prive l'autre de son point fort.`]);
  else if (t[0].p - t[0].c >= 3) R.push(['Ne pas subir l\'entame', `${nO} fait la différence d'entrée : ${t[0].p} buts marqués et ${t[0].c} encaissés au 1er tiers. ${nB} : ${tb[0].p}-${tb[0].c} sur le même tiers.`]);
  else if (tb[0].p - tb[0].c >= 3) R.push(['Imposer le rythme dès le 1er tiers', `C'est le point fort de ${nB} (${tb[0].p}-${tb[0].c} au 1er tiers) et ${nO} n'y est pas dominant (${t[0].p}-${t[0].c}).`]);
  // fin de match
  const finC = S.tranches[10].c + S.tranches[11].c, finP = S.tranches[10].p + S.tranches[11].p;
  if (t[2].p - t[2].c >= 3 && tb[2].p - tb[2].c <= 0) R.push(['Garder de la fraîcheur pour le 3e tiers', `${nO} finit fort (${t[2].p}-${t[2].c} au 3e tiers, dont ${finP} but(s) dans les 10 dernières minutes) alors que ${nB} est à ${tb[2].p}-${tb[2].c}. Raccourcir les présences et faire tourner le banc plus tôt.`]);
  else if (S.contre.length && finC / S.contre.length >= 0.25) R.push(['Insister en fin de match', `${finC} des ${S.contre.length} buts encaissés par ${nO} tombent dans les 10 dernières minutes.`]);
  // discipline
  if (Q.pp != null) {
    const pp = S.joueurs.filter(p => p.pp > 0).sort((a, b) => b.pp - a.pp).slice(0, 3), qui = pp.length ? ` Points en supériorité : ${liste(pp.map(p => `${nomJ(p.id)} (${p.pp})`))}.` : '';
    if (C.pp.v >= C.pp.moy) R.push(['Rester hors du banc des pénalités', `Leur supériorité tourne à ${pc(Q.pp)} (${S.ppB} buts, ${C.pp.rang}e sur ${C.pp.sur} en D2). ${nB} joue ${f1(P.penm)} infériorités par match.${qui}`]);
    else R.push(['Leur supériorité est peu dangereuse', `${pc(Q.pp)} de réussite (${S.ppB} buts en ${S.occ.sup} supériorités, ${C.pp.rang}e sur ${C.pp.sur}).${qui}`]);
  }
  if (Q.pk != null) {
    const pims = [...S.joueurs].sort((a, b) => b.pen - a.pen).slice(0, 3).filter(p => p.pen >= 2), ppB = P.S.joueurs.filter(p => p.pp > 0).sort((a, b) => b.pp - a.pp).slice(0, 3);
    if (C.pk.v < C.pk.moy || C.penm.v > C.penm.moy) R.push(['Provoquer des fautes', `${nO} joue ${f1(Q.penm)} infériorités par match (moyenne D2 ${f1(C.penm.moy)}) et en tue ${pc(Q.pk)} (${C.pk.rang}e sur ${C.pk.sur}).${pims.length ? ` Les plus pénalisés : ${liste(pims.map(p => `${nomJ(p.id)} (${p.pen} pénalités, ${p.pim} min)`))}.` : ''}${ppB.length ? ` En supériorité, ${nB} s'appuie sur ${liste(ppB.map(p => nomJ(p.id)))}.` : ''}`]);
    else R.push(['Ne pas compter sur la supériorité', `${nO} est discipliné (${f1(Q.penm)} infériorités par match) et tue ${pc(Q.pk)} des pénalités (${C.pk.rang}e sur ${C.pk.sur}) : la différence devra se faire à égalité numérique.`]);
  }
  if (S.shP >= 2) R.push(['Prudence en supériorité', `${nO} a marqué ${S.shP} buts en infériorité : sécuriser la ligne bleue et le dernier défenseur.`]);
  // joueurs à surveiller
  const top = S.joueurs.slice(0, 3).filter(p => p.b + p.a > 0), ids = new Set(top.map(p => p.id)), impl = S.pour.filter(b => [b.buteur_id, b.assist1_id, b.assist2_id].some(x => ids.has(x))).length;
  if (top.length) {
    const defs = P.S.joueurs.filter(p => p.poste === 'D' && p.mj >= P.n / 2).sort((a, b) => b.pm - a.pm).slice(0, 2), duo = S.duos[0];
    const ligne = ligneDe(O, top[0].id), paire = [...pairesRecentes(B)].sort((a, b) => (b.p - b.c) - (a.p - a.c))[0];
    R.push(['Joueurs à neutraliser', `${liste(top.map(p => `${nomJ(p.id)} (${p.b} buts, ${p.a} passes)`))} sont impliqués dans ${impl} des ${S.pour.length} buts (${pct(impl, S.pour.length)}).${ligne ? ` Ligne probable : ${ligne.j.map(nomJ).join(' – ')} (${ligne.p} buts marqués à égalité numérique${lignes(O).couvOk ? `, ${ligne.c} encaissés` : ''}).` : duo ? ` Duo principal : ${nomJ(duo.a)} + ${nomJ(duo.b)} (${duo.n} buts ensemble).` : ''}${paire ? ` Meilleure paire de défense de ${nB} : ${paire.j.map(nomJ).join(' – ')} (${paire.p} buts pour, ${paire.c} contre)` : ''}${paire ? (chezNous === true ? ' ; à domicile, le dernier changement permet de l\'opposer à cette ligne.' : chezNous === false ? ' ; à l\'extérieur, sans le dernier changement, privilégier des présences courtes quand cette ligne est sur la glace.' : '.') : defs.length ? ` Défenseurs de ${nB} les plus solides à égalité numérique : ${liste(defs.map(p => `${nomJ(p.id)} (${sg(p.pm).replace(',0', '')})`))}${chezNous === true ? ' ; à domicile, le dernier changement permet de les opposer à cette ligne.' : chezNous === false ? ' ; à l\'extérieur, sans le dernier changement, privilégier des présences courtes quand cette ligne est sur la glace.' : '.'}` : ''}`]);
  }
  // gardien
  const g = S.gardiens.filter(x => x.sec >= 1800);
  if (g[0]) {
    const tirsB = P.S.detail.length ? ` ${nB} tire ${f1(P.S.detail.reduce((s, d) => s + d.tp, 0) / P.S.detail.length)} fois par match à domicile.` : '';
    R.push(['Gardien', `${g.slice(0, 2).map(x => `${nomJ(x.id)} : ${x.tit} titularisation(s), ${f1(x.enc * 3600 / (x.sec || 1))} but(s) encaissé(s) par match${x.tirs ? `, ${f1(100 * x.tirs / (x.tirs + x.encDet))} % d'arrêts sur ${x.tirs + x.encDet} tirs` : ''}`).join(' ; ')}. Moyenne D2 : ${f1(C.bcm.moy)} buts encaissés par match.${Q.bcm > C.bcm.moy ? ' Tirer tôt et souvent.' : ''}${tirsB}`]);
  }
  // scénario
  if (S.sc.second.length >= 2) R.push([S.sc.second.filter(j => j.v).length / S.sc.second.length < 0.5 ? 'Marquer en premier' : 'Ouvrir le score ne suffit pas', `Quand ${nO} encaisse le premier but : ${bilan(S.sc.second)}. Quand il ouvre le score : ${bilan(S.sc.premier)}.${S.sc.mene.length ? ` Mené après deux tiers : ${bilan(S.sc.mene)}.` : ''}`]);
  if (S.repC >= 2 || S.repP >= 2) R.push(['Juste après un but', `${S.repC >= 2 ? `${nO} encaisse ${S.repC} fois dans les 2 minutes après avoir marqué : envoyer la meilleure ligne sur la présence suivante. ` : ''}${S.repP >= 2 ? `${nO} marque ${S.repP} fois dans les 2 minutes après avoir encaissé : vigilance sur la présence qui suit un but de ${nB}.` : ''}`]);
  // banc
  const ch = chezNous === true ? Q.champExt : chezNous === false ? Q.champDom : null;
  if (ch != null && ch <= 15.5) R.push(['Profiter d\'un banc court', `${nO} aligne en moyenne ${f1(ch)} joueurs de champ ${chezNous ? 'en déplacement' : 'à domicile'} : jeu en vitesse et échec-avant soutenu pour les user avant le 3e tiers.`]);
  const arr = arrivees(O).filter(a => a.b + a.a > 0 || a.passe.length).slice(0, 3);
  if (arr.length) R.push(['Arrivées en cours de saison', arr.map(a => phraseArrivee(O, a)).join(' ')]);
  const ab = absences(O);
  if (ab.length) {   // les plus productifs d'abord, 4 au plus
    const pj = a => S.joueurs.find(x => x.id === a.id), ppm = a => { const p = pj(a); return p && p.mj ? (p.b + p.a) / p.mj : 0; };
    const l = [...ab].sort((a, b) => ppm(b) - ppm(a)), vus = l.slice(0, 4), reste = l.length - vus.length;
    R.push(['Absents à leur dernier match', `${liste(vus.map(a => `${nomJ(a.id)} (${a.manq} match(s) manqué(s), ${(() => { const p = pj(a); return p ? `${p.b + p.a} pts en ${p.mj} matchs` : ''; })()})`).concat(reste ? [`${reste} autre(s) joueur(s) moins utilisé(s)`] : []))}. Cause non publiée (blessure, suspension ou choix) : à vérifier avant le match.`, null, l.some(a => ppm(a) >= 0.7) ? 3.6 : 2.2]);
  }
  if (P.S.enga.length) { const e = P.S.enga.filter(x => x.n >= 15).sort((a, b) => b.g / b.n - a.g / a.n)[0]; if (e) R.push(['Engagements clés', `Mises en jeu défensives et fins de période : les confier au centre le plus fiable de ${nB} (${pct(e.g, e.n)} sur ${e.n}).`]); }
  const H = historique(O).cont;
  if (H.now && H.buts) R.push(['Ce que vaut l\'historique', `${H.restes} des ${H.now} joueurs étaient déjà au club en ${sais(H.prec)} et pesaient ${pct(H.butsRestes, H.buts)} des buts : ${H.butsRestes / H.buts < 0.4 ? 'l\'équipe a beaucoup changé, se fier d\'abord aux matchs de cette saison.' : 'les tendances de la saison passée restent parlantes.'}`]);
  const plus = anglesPlus(O, B, nO, nB, proch);
  // le créneau précis remplace la remarque générale sur la fin de match
  if (plus.some(x => x[0] === 'Leur créneau faible' && /5[05]e/.test(x[1]))) { const i = R.findIndex(x => x[0] === 'Insister en fin de match'); if (i >= 0) R.splice(i, 1); }
  return R.concat(plus);
}

/* ---------- angles précis : chaque point part d'un fait mesuré sur les feuilles de match ----------
   [titre, texte (1re phrase = le fait, la suite = la piste), type e/v, poids (force du fait, pour choisir quoi montrer)] */
const FAMILLES = [
  { re: /^(ACC|OBS|RET|RE-C|TRE)$/, nom: 'de retard (accrocher, retenir, faire trébucher, obstruction)',
    piste: 'Ce sont des fautes de joueurs battus en vitesse : porter le palet vite dans l\'axe, jouer en appui et attaquer leurs défenseurs en un-contre-un.' },
  { re: /^(CIN|HAU|CRO|PIQ)$/, nom: 'de crosse (cinglage, crosse haute, charge avec la crosse)',
    piste: 'Garder le palet près du corps le long des bandes et aller au duel devant leur cage, là où les crosses se lèvent.' },
  { re: /^(DUR|INC|PRO|GEN|COU|CTC|BAG)$/, nom: 'd\'engagement physique (dureté, charge incorrecte, projection, coups)',
    piste: 'Ne pas répondre après le coup de sifflet et continuer à finir les mises en échec proprement : leur nervosité se paie en supériorités.' }];
const _FAM = {};
function partFamilles(pens) {            // part de chaque famille dans une liste de pénalités mineures/majeures
  const l = pens.filter(p => p.minutes === 2 || p.minutes === 5);
  return { n: l.length, f: FAMILLES.map(F => l.filter(p => F.re.test(p.code || '')).length) };
}
function famillesD2() {
  if (_FAM[CUR]) return _FAM[CUR];
  const ids = new Set(D.joues.map(m => m.id));
  return _FAM[CUR] = partFamilles(D.penalites.filter(p => ids.has(p.match_id)));
}
// écart au score de l'équipe T juste avant l'instant t
const ecart = (T, mid, t) => (D.butsM[mid] || []).filter(b => b.temps < t).reduce((s, b) => s + (b.equipe_id === T ? 1 : -1), 0);
// secondes passées menée / à égalité / en tête dans un match
function tempsScore(T, m) {
  const fin = m.fin === 'S' ? 3600 : Math.max(3600, ...(D.butsM[m.id] || []).map(b => b.temps)), r = { mene: 0, egal: 0, tete: 0 };
  let t0 = 0, sc = 0;
  for (const b of (D.butsM[m.id] || [])) { r[sc < 0 ? 'mene' : sc > 0 ? 'tete' : 'egal'] += b.temps - t0; t0 = b.temps; sc += b.equipe_id === T ? 1 : -1; }
  r[sc < 0 ? 'mene' : sc > 0 ? 'tete' : 'egal'] += Math.max(0, fin - t0);
  return r;
}
const minute = i => i === 0 ? 'les 5 premières minutes du match' : `entre la ${i * 5}e et la ${i * 5 + 5}e minute`;

function anglesPlus(O, B, nO, nB, proch) {
  const Q = profil(O), S = Q.S, P = profil(B), R = [], n = Q.n;
  if (n < 3) return R;
  const top = S.joueurs[0];

  // 1. leurs fautes typiques, comparées à la D2
  const F = partFamilles(S.pens), F2 = famillesD2();
  if (F.n >= 8) {
    const k = F.f.map((x, i) => ({ i, x, part: x / F.n, moy: F2.f[i] / F2.n })).sort((a, b) => (b.part - b.moy) - (a.part - a.moy))[0];
    if (k.x >= 5 && k.part - k.moy >= 0.08) R.push(['Leurs fautes typiques', `${k.x} de leurs ${F.n} pénalités sont des fautes ${FAMILLES[k.i].nom}, soit ${pc(k.part)} contre ${pc(k.moy)} en moyenne en D2. ${FAMILLES[k.i].piste}`, 'e', 2 + 10 * (k.part - k.moy)]);
  }

  // 2. pénalités selon le score : craquent-ils quand ils sont menés ?
  let tm = 0, tA = 0, pm = 0, pA = 0;
  for (const j of S.js) { const ts = tempsScore(O, j.m); tm += ts.mene; tA += ts.egal + ts.tete; }
  for (const p of S.pens.filter(p => p.minutes === 2 || p.minutes === 5)) (ecart(O, p.match_id, p.temps) < 0 ? pm++ : pA++);
  if (tm >= 1800 && pm >= 5 && tA && pA) {
    const rM = pm * 3600 / tm, rA = pA * 3600 / tA;
    if (rM >= 1.5 * rA) R.push(['Les mener au score les fait craquer', `Menés, ${nO} prend une pénalité toutes les ${Math.round(tm / 60 / pm)} minutes ; à égalité ou en tête, une toutes les ${Math.round(tA / 60 / pA)} minutes (${pm} pénalités en ${Math.round(tm / 60)} minutes menés). Prendre l'avantage puis garder le palet en zone offensive : les supériorités viennent ensuite.`, 'e', 2 + rM / rA]);
    else if (rA >= 1.6 * rM && pA >= 8) R.push(['Ils se relâchent quand ils mènent', `En tête ou à égalité, ${nO} prend une pénalité toutes les ${Math.round(tA / 60 / pA)} minutes, contre une toutes les ${Math.round(tm / 60 / pm)} minutes quand il est mené. Rester au contact au score : leurs fautes arrivent quand ils pensent avoir le match en main.`, 'e', 1.5 + rA / rM / 2]);
  }

  // 3. bilan contre le haut et le bas du classement
  const cl = classement(B), rang = Object.fromEntries(cl.map((r, i) => [r.id, i + 1])), moitie = Math.ceil(cl.length / 2);
  const hautJ = S.js.filter(j => rang[j.adv] <= moitie), basJ = S.js.filter(j => rang[j.adv] > moitie);
  if (hautJ.length >= 2 && basJ.length >= 2) {
    const ppm = a => a.reduce((s, j) => s + j.pts, 0) / a.length, mb = (a, k) => f1(a.reduce((s, j) => s + j[k], 0) / a.length);
    const txt = `Contre la première moitié du classement : ${bilan(hautJ)}, ${mb(hautJ, 'bp')} buts marqués et ${mb(hautJ, 'bc')} encaissés par match. Contre la seconde moitié : ${bilan(basJ)}, ${mb(basJ, 'bp')} et ${mb(basJ, 'bc')}.`;
    const rB = rang[B] <= moitie;
    if (ppm(basJ) - ppm(hautJ) >= 1.2 && rB) R.push(['Un bilan fait contre le bas du tableau', `${txt} ${nB} est ${rang[B]}e : le match se jouera sur leur version « haut de tableau », pas sur leur moyenne de la saison.`, 'e', 1.5 + ppm(basJ) - ppm(hautJ)]);
    else if (ppm(hautJ) >= ppm(basJ) - 0.3 && ppm(hautJ) >= 1.8) R.push(['Ils montent d\'un cran contre les meilleurs', `${txt} Ne pas se fier à leur classement : ils se mobilisent pour les gros matchs.`, 'v', 2.5 + ppm(hautJ) - ppm(basJ)]);
  }

  // 4. leur meilleur pointeur muet = défaite ?
  if (top && top.b + top.a >= 6) {
    const avec = [], sans = [];
    for (const j of S.js) {
      if (!(D.compM[j.m.id] || []).some(c => c.joueur_id === top.id)) continue;
      const pts = (D.butsM[j.m.id] || []).filter(b => b.equipe_id === O && [b.buteur_id, b.assist1_id, b.assist2_id].includes(top.id)).length;
      (pts ? avec : sans).push(j);
    }
    const v = a => a.filter(j => j.v).length / a.length;
    if (avec.length >= 2 && sans.length >= 2 && v(avec) - v(sans) >= 0.4) R.push(['Priver leur meilleur pointeur de points', `Quand ${nomJ(top.id)} marque ou fait une passe, ${nO} est à ${bilan(avec)} ; quand il est muet, ${bilan(sans)}. Un défenseur et le centre qui suivent ses présences, sans le lâcher en zone neutre.`, 'e', 2 + 3 * (v(avec) - v(sans))]);
    else if (avec.length >= 2 && sans.length >= 2 && v(sans) >= 0.6) R.push(['Le neutraliser ne suffit pas', `Même quand ${nomJ(top.id)} est muet, ${nO} gagne (${bilan(sans)}). Le danger est réparti : surveiller toutes les lignes plutôt qu'un seul joueur.`, 'v', 2 + v(sans)]);
  }

  // 5. menace répartie ou concentrée
  const buteurs = new Set(S.pour.map(b => b.buteur_id)).size, ids3 = new Set(S.joueurs.slice(0, 3).map(p => p.id));
  const impl = S.pour.filter(b => [b.buteur_id, b.assist1_id, b.assist2_id].some(x => ids3.has(x))).length;
  if (S.pour.length >= 15 && impl / S.pour.length <= 0.5 && buteurs >= 10) R.push(['Une menace répartie', `${buteurs} buteurs différents et seulement ${pct(impl, S.pour.length)} des buts pour leurs trois meilleurs pointeurs. Pas de ligne à cibler : la discipline défensive de chaque ligne compte plus qu'un marquage individuel.`, 'v', 2.5]);

  // 6. défenseurs qui marquent
  const dB = S.pour.filter(b => (S.joueurs.find(p => p.id === b.buteur_id) || {}).poste === 'D'), tousD = D.buts.filter(b => D.m[b.match_id] && D.m[b.match_id].saison === CUR && D.m[b.match_id].phase === 'P');
  const partD = tousD.length ? tousD.filter(b => { const c = (D.compM[b.match_id] || []).find(x => x.joueur_id === b.buteur_id); return c && c.poste === 'D'; }).length / tousD.length : 0;
  if (S.pour.length >= 12 && dB.length >= 4 && dB.length / S.pour.length >= partD + 0.07) {
    const qui = Object.entries(by(dB, b => b.buteur_id)).sort((a, b) => b[1].length - a[1].length).slice(0, 2).map(([id, l]) => `${nomJ(+id)} (${l.length})`);
    R.push(['Leurs défenseurs marquent', `${dB.length} des ${S.pour.length} buts de ${nO} (${pct(dB.length, S.pour.length)}) sont marqués par des défenseurs, contre ${pc(partD)} en moyenne en D2 : ${liste(qui)}. Ailier côté palet haut sur leur défenseur, lignes de tir fermées depuis la ligne bleue.`, 'v', 2 + 10 * (dB.length / S.pour.length - partD)]);
  }

  // 7. créneau de 5 minutes le plus faible et le plus fort
  const mC = S.contre.length / 12, mP = S.pour.length / 12;
  const iC = S.tranches.slice(0, 12).reduce((bi, x, i, a) => x.c > a[bi].c ? i : bi, 0), iP = S.tranches.slice(0, 12).reduce((bi, x, i, a) => x.p > a[bi].p ? i : bi, 0);
  if (S.tranches[iC].c >= 4 && S.tranches[iC].c >= 1.8 * mC) R.push(['Leur créneau faible', `${S.tranches[iC].c} des ${S.contre.length} buts encaissés par ${nO} tombent ${minute(iC).replace(/^les/, 'dans les')}, contre ${f1(mC)} en moyenne par tranche de 5 minutes. ${nB} sur ce créneau : ${P.S.tranches[iC].p} marqués, ${P.S.tranches[iC].c} encaissés. Préparer les changements pour avoir la ligne la plus en forme sur la glace à ce moment-là.`, 'e', 1.5 + S.tranches[iC].c / mC / 1.5]);
  if (S.tranches[iP].p >= 5 && S.tranches[iP].p >= 1.8 * mP) R.push(['Leur temps fort', `${S.tranches[iP].p} des ${S.pour.length} buts de ${nO} sont marqués ${minute(iP).replace(/^les/, 'dans les')} (${f1(mP)} en moyenne par tranche de 5 minutes). Présences courtes et jeu simple en sortie de zone sur ce passage.`, 'v', 1.5 + S.tranches[iP].p / mP / 1.5]);

  // 8. reprises après la pause
  const debut = l => l.filter(b => b.periode >= 2 && b.periode <= 3 && (b.temps - 1) % 1200 < 120).length, dC = debut(S.contre), dP = debut(S.pour);
  if (dC >= 3) R.push(['Leurs reprises de tiers', `${nO} a encaissé ${dC} buts dans les deux premières minutes du 2e ou du 3e tiers. Commencer les tiers avec la ligne qui attaque le mieux et tirer tôt.`, 'e', 1.5 + dC / 2]);
  if (dP >= 3) R.push(['Ils sortent fort du vestiaire', `${nO} a marqué ${dP} buts dans les deux premières minutes du 2e ou du 3e tiers. Première présence du tiers : jeu simple, palet profond.`, 'v', 1.5 + dP / 2]);

  // 9. matchs serrés
  const serres = S.js.filter(j => Math.abs(j.bp - j.bc) <= 1 || j.m.fin !== 'S');
  if (serres.length >= 3) {
    const v = serres.filter(j => j.v).length / serres.length;
    if (v <= 0.34) R.push(['Les matchs serrés leur échappent', `Dans les matchs à un but d'écart ou en prolongation, ${nO} est à ${bilan(serres)}. Rester au contact jusqu'au bout : un match qui reste serré en fin de 3e tiers tourne souvent contre eux.`, 'e', 2 + (0.34 - v) * 4 + serres.length / 6]);
    else if (v >= 0.75) R.push(['Ils gagnent les matchs serrés', `Dans les matchs à un but d'écart ou en prolongation, ${nO} est à ${bilan(serres)}. Ne pas attendre la fin du match pour faire la différence.`, 'v', 2 + (v - 0.75) * 4 + serres.length / 6]);
  }

  // 10. rotation des gardiens
  const G = S.gardiens.filter(g => g.tit >= 2);
  if (G.length >= 2) {
    const tit = g => S.js.filter(j => D.gardiens_presence.some(x => x.match_id === j.m.id && x.equipe_id === O && x.joueur_id === g.id && x.entree === 0));
    const l = G.slice(0, 2).map(g => ({ g, js: tit(g), moy: g.enc * 3600 / (g.sec || 1) })), dern = S.js.slice(-1)[0], dG = dern && l.find(x => x.js.includes(dern));
    if (Math.abs(l[0].moy - l[1].moy) >= 0.8) R.push(['Deux gardiens, deux visages', `${l.map(x => `${nomJ(x.g.id)} : ${x.g.tit} titularisations, ${bilan(x.js)}, ${f1(x.moy)} buts encaissés par match`).join(' ; ')}.${dG ? ` Titulaire au dernier match : ${nomJ(dG.g.id)}.` : ''} Regarder qui est dans la cage à l'échauffement ; si c'est ${nomJ((l[0].moy > l[1].moy ? l[0] : l[1]).g.id)}, multiplier les tirs dès la première minute.`, 'e', 2 + Math.abs(l[0].moy - l[1].moy)]);
  }

  // 11. supériorité qui frappe sur la mise en jeu
  const vite = S.ppDelais.filter(x => x <= 30).length;
  if (S.ppDelais.length >= 4 && vite / S.ppDelais.length >= 0.45) R.push(['Leur supériorité frappe d\'entrée', `${vite} des ${S.ppDelais.length} buts de ${nO} en supériorité tombent dans les 30 premières secondes. La mise en jeu qui suit la pénalité est décisive : y envoyer le centre le plus sûr et dégager au premier palet récupéré.`, 'v', 2 + 3 * vite / S.ppDelais.length]);

  // 12. dynamique
  const d3 = S.js.slice(-3);
  let serie = 0; for (let i = S.js.length - 1; i >= 0 && S.js[i].v === S.js[S.js.length - 1].v; i--) serie++;
  if (S.js.length >= 6 && serie >= 3) {
    const g = S.js[S.js.length - 1].v, m3 = k => f1(d3.reduce((s, j) => s + j[k], 0) / 3);
    R.push([g ? 'Une équipe en série' : 'Une équipe qui doute', `${nO} reste sur ${serie} ${g ? 'victoires' : 'défaites'} de suite (${S.js.slice(-serie).map(j => `${j.bp}-${j.bc} ${j.dom ? 'contre' : 'à'} ${D.eq[j.adv].nom_court}`).join(', ')}). Sur les 3 derniers matchs : ${m3('bp')} buts marqués et ${m3('bc')} encaissés par match.${g ? ' Attendre une équipe en confiance : bien entamer pour ne pas la laisser dérouler.' : ' Marquer tôt peut faire ressortir le doute.'}`, g ? 'v' : 'e', 1.5 + serie / 2]);
  }

  // 13. confrontations récentes
  const h2h = D.finis.filter(m => m.saison >= CUR - 1 && ((m.dom_id === B && m.ext_id === O) || (m.dom_id === O && m.ext_id === B)) && (!AVANT || m.date < AVANT));
  if (h2h.length) {
    const ls = h2h.map(m => { const j = jeu(B, m), bO = (D.butsM[m.id] || []).filter(b => b.equipe_id === O);
      const sup = bO.filter(b => /^SUP/.test(b.situation || '')).length;
      return `${dateFr(m.date)} ${sais(m.saison)} ${j.dom ? 'à Brest' : 'chez eux'} : ${nB} ${j.bp}-${j.bc}${m.fin !== 'S' ? ` (${m.fin === 'TAB' ? 'tirs au but' : 'prolongation'})` : ''}${sup ? `, dont ${sup} but(s) de ${nO} en supériorité` : ''}`; });
    const bO = h2h.flatMap(m => (D.butsM[m.id] || []).filter(b => b.equipe_id === O)), qui = Object.entries(by(bO, b => b.buteur_id)).filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 2);
    const cette = h2h.filter(m => m.saison === CUR), vB = h2h.filter(m => jeu(B, m).v).length, vC = cette.filter(m => jeu(B, m).v).length;
    const bon = cette.length ? vC * 2 > cette.length || (vC * 2 === cette.length && vB * 2 > h2h.length) : vB * 2 > h2h.length;
    R.push(['Nos derniers face-à-face', `${ls.join(' ; ')}.${qui.length ? ` Ils nous ont marqué ${bO.length} buts, dont ${liste(qui.map(([id, l]) => `${l.length} par ${nomJ(+id)}`))}.` : ''}`, bon ? 'e' : 'v', 1.5 + h2h.length / 2]);
  }
  return R;
}
