/* Moteur d'analyse d'un lot : catégorie, métaux, poids d'or et triple contrôle.
 * Entrée : { n, title, desc }. Aucune donnée inventée : tout ce qui n'est pas écrit
 * au catalogue est une hypothèse, listée dans `deductions` avec sa fourchette. */
(function (root) {
  'use strict';

  const CATEGORIES = ['Or 9K', 'Or 14K', 'Or 18K', 'Or 22K', 'Or 24K', 'Argent',
    'Platine 85%', 'Platine 95%', 'Sans or', 'Mix', 'Bullion', 'Montres', 'Haute joaillerie', 'Maroquinerie & luxe'];
  const LUXURY = ['Montres', 'Haute joaillerie', 'Maroquinerie & luxe'];

  // Poids (g) et titre des monnaies courantes
  const COINS = {
    franc: { 5: [1.6129, .9], 10: [3.2258, .9], 20: [6.4516, .9], 40: [12.903, .9], 50: [16.129, .9], 100: [32.258, .9] },
    lire: { 20: [6.4516, .9], 40: [12.903, .9], 100: [32.258, .9] },
    souverain: { 1: [7.988, .9167], 0.5: [3.994, .9167] },
    ducat: { 1: [3.49, .986], 4: [13.96, .986] },
    dollar: { 1: [1.672, .9], 2.5: [4.18, .9], 5: [8.359, .9], 10: [16.718, .9], 20: [33.436, .9] },
    peso: { 2: [1.667, .9], 2.5: [2.083, .9], 5: [4.167, .9], 10: [8.333, .9], 20: [16.667, .9], 50: [41.667, .9] },
    mark: { 5: [1.991, .9], 10: [3.982, .9], 20: [7.965, .9] },
    florin: { 4: [3.2258, .9], 8: [6.4516, .9], 10: [6.729, .9] },
    rouble: { 5: [4.301, .9], 10: [8.603, .9] },
    couronne: { 10: [3.3875, .9], 20: [6.775, .9], 100: [33.875, .9] },
    krugerrand: { 1: [33.931, .9167] }
  };
  const UNIT = [[/^(frf|frcs?|francs?|fr)$/, 'franc'], [/^lires?$/, 'lire'], [/^dollars?$/, 'dollar'],
    [/^pesos?$/, 'peso'], [/marks?$/, 'mark'], [/^(florins?|forints?)$/, 'florin'], [/^roubles?$/, 'rouble'],
    [/^(couronnes?|coronas?)$/, 'couronne'], [/^ducats?$/, 'ducat']];

  const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const num = s => parseFloat(String(s).replace(',', '.'));
  const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const karatOf = f => f < 460 ? 9 : f < 660 ? 14 : f < 860 ? 18 : f < 960 ? 22 : 24;
  const NOMINAL = { 9: 375, 14: 585, 18: 750, 22: 916, 24: 999 };
  const NUMBERS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10 };

  function articleOf(t) {
    const defs = [
      ['watch', /\bbracelet ?- ?montre|\bmontre|\bchronographe/],
      ['coin', /\bpieces? (de|d'|en|or)|\bsouverains?\b|\blingot|\bducats?\b|^\d+ pieces|\bpieces de monnaie/],
      ['ring', /\bbague|\balliance|\banneau|\bsolitaire|\bchevaliere/],
      ['earrings', /\bboucles? d'oreille|\bpendants? d'oreille|\bdormeuses?\b|\bpuces?\b|\bboutons? (clips )?d'oreille|\bcreoles?\b/],
      ['cufflinks', /\bboutons? de manchette/],
      ['necklace', /\bcollier|\bsautoir|\bchaine\b|\bnegligee?\b/],
      ['bracelet', /\bbracelet|\bjonc\b|\bgourmette/],
      ['brooch', /\bbroche|\bbarr?ette|\bclip\b|\bepingle/],
      ['pendant', /\bpendentif|\bmedaille|\bcroix\b|\bbreloque/],
      ['object', /\bbriquet|\bstylo|\bsac\b|\betui|\bboite\b|\blunettes/]
    ];
    let best = 'other', at = Infinity;
    for (const [k, re] of defs) {
      const m = re.exec(t);
      if (m && m.index < at) { at = m.index; best = k; }
    }
    return best;
  }

  function weightsOf(t) {
    const out = { gross: null, goldStated: null };
    let m;
    const goldNet = /(\d+(?:[.,]\d+)?) ?g\.? (?:brut |net )?d'or\b/.exec(t);
    if (goldNet) out.goldStated = num(goldNet[1]);
    const total = /poids (?:total|brut)(?: total)? ?:? ?(\d+(?:[.,]\d+)?) ?(?:g|gr)\b/.exec(t);
    if (total) { out.gross = num(total[1]); return out; }
    const re = /(\d+(?:[.,]\d+)?) ?(?:g|gr|grs|grammes)\b/g;
    while ((m = re.exec(t))) out.gross = num(m[1]);
    return out;
  }

  function coinsOf(t) {
    const list = [];
    const metalAfter = pos => {
      const m = /\b(argent|or)\b[^.;(]{0,12}?(\d{3}) ?(?:mil|‰)?/.exec(t.slice(pos, pos + 160));
      if (m) return m[1];
      return /\bargent\b/.test(t) && !/\bor\b/.test(t) ? 'argent' : 'or';
    };
    const push = (count, type, face, index, end) => {
      const ref = (COINS[type] || {})[face];
      if (!ref) return;
      list.push({ count, type, face, weight: ref[0], fineness: ref[1], metal: metalAfter(end), at: index });
    };
    let m;
    const re = /(?:\b(\d{1,3}|un|une|deux|trois|quatre|cinq|six|sept|huit|dix) ?(?:x ?)?(?:pieces? )?(?:de |d')?)?\b(\d{1,3}(?:[.,]5)?) ?(frf|frcs?|francs?|fr|lires?|dollars?|pesos?|deutsche ?marks?|marks?|florins?|forints?|roubles?|couronnes?|coronas?|ducats?)\b/g;
    while ((m = re.exec(t))) {
      const unit = UNIT.find(u => u[0].test(m[3]));
      if (!unit) continue;
      let count = m[1] ? (NUMBERS[m[1]] || num(m[1])) : 1, face = num(m[2]);
      // « 4 ducats » : le nombre est la valeur faciale de la pièce
      push(count, unit[1], face, m.index, re.lastIndex);
    }
    const re2 = /(?:\b(\d{1,3}|un|une|deux|trois|quatre|cinq|six|sept|huit|dix) )?(demi[- ])?\b(souverains?|krugerrands?)\b/g;
    while ((m = re2.exec(t))) {
      const count = m[1] ? (NUMBERS[m[1]] || num(m[1])) : 1;
      push(count, m[3].startsWith('k') ? 'krugerrand' : 'souverain', m[2] ? 0.5 : 1, m.index, re2.lastIndex);
    }
    return list;
  }

  function metalsOf(t) {
    const clean = t.split(/\bon y joint\b/)[0]
      .replace(/\b(plaque|double)s?( d'| en)? ?or\b/g, 'plaque')
      .replace(/traces? de soudures?( d'| en)? ?(argent|metal)?/g, '')
      .replace(/metal (dore|argente|blanc|jaune)/g, 'metal');
    const gold = [];
    let m;
    const reF = /\bors?\b(?: (?:jaune|rose|gris|blanc|rouge|tresse|de couleurs?|a))* (375|416|585|750|800|840|850|900|916|917|920|986|990|999)\b/g;
    while ((m = reF.exec(clean))) gold.push({ fineness: num(m[1]), at: m.index, text: m[0] });
    const reK = /\bors?\b(?: (?:jaune|rose|gris|blanc))* (9|14|18|22|24) ?(?:k\b|carats?|kt\b|cts?\b)/g;
    while ((m = reK.exec(clean))) gold.push({ fineness: NOMINAL[num(m[1])], at: m.index, text: m[0] });
    // second titre énuméré : « en or 750 et 585 »
    const reE = /\bors?\b[^.;]{0,30}?(?:375|585|750) ?(?:mil\.?)? et (375|585|750) ?mil/g;
    while ((m = reE.exec(clean))) if (!gold.some(g => g.fineness === num(m[1]))) gold.push({ fineness: num(m[1]), at: m.index, text: m[0] });
    let assumed = false;
    if (!gold.length) {
      const bare = /\b(?:en|d'|monture|boitier|bracelet|fermoir) ?or\b(?! ?\d)/.exec(clean);
      if (bare) { gold.push({ fineness: 750, at: bare.index, text: bare[0] }); assumed = true; }
    }
    let plat = null;
    const p = /\bplatine\b ?(850|900|950|999)?/.exec(clean);
    if (p) plat = { fineness: p[1] ? num(p[1]) : 850, at: p.index, assumed: !p[1] };
    const s = /\bargent\b ?(?:dore )?(800|835|900|925|950|999)?|\bvermeil\b/.exec(clean);
    const steel = /\bacier\b/.exec(clean.replace(/\((?:boucle|fermoir)[^)]*\)/g, ''));
    return { gold, assumed, plat, silver: s ? { at: s.index, fineness: s[1] ? num(s[1]) : 800 } : null, steel: steel ? { at: steel.index } : null, clean };
  }

  /* ---------- déductions (grammes retirés du poids brut) : [bas, central, haut] ---------- */
  function stonesAndParts(t, article, gross) {
    const out = [];
    const add = (label, lo, mid, hi, note) => out.push({ label, lo: round(lo), mid: round(mid), hi: round(hi), note });
    const big = article === 'necklace' || article === 'bracelet';
    const pair = article === 'earrings' || article === 'cufflinks';

    // Carats écrits au catalogue : 1 ct = 0,2 g
    let ct = 0, m;
    const reCt = /(?:(\d) ?x ?)?(\d+(?:[.,]\d+)?) ?(?:ct|cts|carats?)\b(?! ?or)/g;
    while ((m = reCt.exec(t))) {
      if (/\bor \d*$/.test(t.slice(Math.max(0, m.index - 6), m.index))) continue;
      if (!m[1] && [9, 14, 18, 22, 24].includes(num(m[2])) && /\bor\b[^.]{0,12}$/.test(t.slice(Math.max(0, m.index - 14), m.index))) continue;
      ct += num(m[2]) * (m[1] ? num(m[1]) : 1);
    }
    if (ct > 0) add('Pierres pesées (' + round(ct) + ' ct)', ct * .2, ct * .2, ct * .25, 'Catalogue : ' + round(ct) + ' ct × 0,2 g');

    // Petits diamants / pierres d'accompagnement sans poids
    if (/diamant|diamante|brillants?\b|\broses?\b|16\/16|8\/8|rubis|saphirs?\b|emeraudes?\b/.test(t)) {
      const many = /pavage|pave\b|pavee|toi et moi|entierement|serti[es]* de diamants/.test(t);
      const some = /ligne|entourage|entoure|epaul|rehauss|bordee?|chute|diamante|diamants|roses|8\/8|16\/16/.test(t);
      const tiny = /petits? diamants?|petites? (pierres|roses)|quelques/.test(t);
      let v = many ? .5 : tiny ? .15 : some ? .25 : 0;
      if (v) {
        if (big) v *= 2.5; else if (pair) v *= 1.5;
        add('Petites pierres serties', v * .4, v, v * 2, 'Estimation : poids non précisé');
      }
      if (!ct && !some && !many && !tiny) {
        const v1 = (pair ? 2 : 1) * .25;
        add('Pierre principale', v1 * .5, v1, v1 * 2, 'Estimation : ~1,2 ct');
      }
    }

    // Grosses pierres ornementales et pierres de couleur
    const beadM = /(?:(\d|deux|trois|quatre|cinq|six) rangs?|rang|collier|sautoir|bracelet)[^.;]{0,40}?\bboules? (?:de |d')(quartz|grenat|corail|jade|onyx|amethyste|lapis|agate|turquoise|ambre|cristal|cornaline|hematite|oeil de tigre|malachite)/.exec(t);
    const beads = beadM && (article === 'necklace' || article === 'bracelet');
    const lengthCm = () => { const l = /long[a-z]*\.? ?:? ?(\d+(?:[.,]\d+)?) ?cm/.exec(t) || /tour de poignet ?:? ?(\d+(?:[.,]\d+)?)/.exec(t); return l ? num(l[1]) : article === 'bracelet' ? 18 : 45; };
    const rowsOf = () => { const r = /(\d|deux|trois|quatre|cinq|six) rangs/.exec(t); return r ? (NUMBERS[r[1]] || num(r[1])) : 1; };
    if (beads) {
      const dm = /(\d+(?:[.,]\d+)?)(?: ?(?:a|-) ?(\d+(?:[.,]\d+)?))? ?mm/.exec(t);
      const d = dm ? (num(dm[1]) + num(dm[2] || dm[1])) / 2 : 6;
      const count = Math.round(lengthCm() * 10 / d * rowsOf());
      const density = { grenat: 3.9, ambre: 1.08, hematite: 5.1, malachite: 3.9, lapis: 2.8 }[beadM[2]] || 2.65;
      const wb = Math.min(Math.PI / 6 * Math.pow(d / 10, 3) * density * count, (gross || 99) * .96);
      add('Boules de ' + beadM[2] + ' : ' + count + ' × ' + round(d, 1) + ' mm', wb * .9, wb, Math.min(wb * 1.1, (gross || 99) * .97), 'Calcul : diamètre et longueur du catalogue');
    }

    const bigStone = /(quartz|citrine|amethyste|topaze|aigues?[- ]marines?|camee|intaille|onyx|corail|jade|lapis|agate|turquoise|ambre|opale|grenat|peridot|tourmaline|rhodolite|cornaline|malachite|chrysoprase|oeil de tigre|hematite|cabochons?|pierres? (de couleurs?|decoratives?|fines?))/.exec(t);
    if (bigStone) {
      const large = /quartz|citrine|amethyste|topaze|aigue|camee|turquoise|cabochon|peridot/.test(t) && !/petits? (cabochons?|turquoises?|camees?)/.test(t);
      const base = /disques?|pastilles?|petits? cabochons?/.test(t) ? 1 : { ring: large ? 3.5 : .9, earrings: large ? 3 : 1.2, cufflinks: 2, necklace: 3.5, bracelet: 3, brooch: 2.5, pendant: 2.5, watch: .5 }[article] || 1.5;
      let mid = base;
      const mm3 = /(\d+(?:[.,]\d+)?) ?x ?(\d+(?:[.,]\d+)?) ?x ?(\d+(?:[.,]\d+)?) ?mm/.exec(t);
      if (mm3) mid = .52 * num(mm3[1]) * num(mm3[2]) * num(mm3[3]) / 1000 * 2.65;
      const big2 = /(\d+(?:[.,]\d+)?) ?x ?(\d+(?:[.,]\d+)?) ?cm/.exec(t);
      if (!mm3 && big2 && /quartz|citrine|amethyste|topaze|camee|corail|jade|lapis|agate|ambre|onyx/.test(bigStone[1]) && article !== 'necklace' && article !== 'bracelet') {
        const a = num(big2[1]), b = num(big2[2]);
        mid = Math.max(base, .52 * a * b * Math.min(a, b) * .35 * 2.65 * .55);
      }
      mid = Math.min(mid, (gross || mid * 3) * .45);
      if (!beads) add('Pierre(s) : ' + bigStone[1], mid * .5, mid, Math.min(mid * 1.7, (gross || 99) * .6), 'Estimation : poids non précisé');
    } else if (!ct && /(saphir|rubis|emeraude)s?\b/.test(t)) {
      add('Pierre de couleur', .1, .25, .5, 'Estimation : poids non précisé');
    }
    if (/pierres? (d'imitation|imitations?|fausses?|synthetiques?)|\bstrass\b|verre colore/.test(t))
      add("Pierres d'imitation", .1, big ? 1 : .3, big ? 2.5 : .8, 'Estimation');

    // Perles : masse d'une sphère de nacre (2,7 g/cm³)
    if (/perles?\b/.test(t.replace(/semences? de perles?/g, '')) && !/perles? (rainurees?|d'or|en or|metal)/.test(t)) {
      const dm = /perles?[^.;]{0,70}?(\d+(?:[.,]\d+)?)(?: ?(?:a|-) ?(\d+(?:[.,]\d+)?))? ?mm/.exec(t) || /diam[^)]{0,12}?(\d+(?:[.,]\d+)?)(?: ?(?:a|-) ?(\d+(?:[.,]\d+)?))? ?mm/.exec(t);
      // grosses perles souvent cotées en cm : on exige le mot « diam » pour ne pas prendre une longueur
      const cm = /perles?[^.;]{0,50}?diam[^.;)]{0,20}?(\d+(?: ?[.,] ?\d+)?) ?cm/.exec(t);
      const cmValue = cm ? num(cm[1].replace(/ /g, '')) : 0;
      const bigPearl = cmValue >= .5 && cmValue <= 2.2 ? cmValue * 10 : 0;
      const d = bigPearl || (dm ? (num(dm[1]) + num(dm[2] || dm[1])) / 2 : /petites perles/.test(t) ? 4 : 7);
      // une perle mabé est une demi-perle
      const one = Math.PI / 6 * Math.pow(d / 10, 3) * 2.7 * (/mabe/.test(t) ? .55 : 1);
      let count = 1;
      const nb = /(\d{1,3}|deux|trois|quatre|cinq) perles?/.exec(t);
      if (nb) count = NUMBERS[nb[1]] || num(nb[1]);
      else if ((article === 'necklace' || article === 'bracelet') && /(rangs?|collier|sautoir) de perles/.test(t)) {
        count = Math.round(lengthCm() * 10 / d * rowsOf());
      } else if (article === 'bracelet' && /perles de/.test(t)) count = 8;
      else if (pair) count = 2;
      else if (/perles/.test(t)) count = 3;
      const w = Math.min(one * count, (gross || 99) * .96);
      add('Perle(s) : ' + count + ' × ' + round(d, 1) + ' mm', w * .85, w, w * 1.1, dm || bigPearl ? 'Calcul : diamètre du catalogue' : 'Estimation : diamètre supposé');
    }
    if (/semences? de perle/.test(t)) add('Semences de perle', .1, .2, .5, 'Estimation');

    if (/plaque de nacre/.test(t)) add('Plaque de nacre', 2, 5, 7, 'Estimation');
    else if (/\bnacre\b/.test(t) && article !== 'watch') add('Nacre', .3, .8, 2, 'Estimation');
    if (/\bemaille?\b|\bemail\b/.test(t)) add('Émail', .1, .3, .8, 'Estimation');
    if (/\bcordon\b|\bruban de (soie|tissu)|\btissu\b/.test(t) && article !== 'watch') add('Cordon / tissu', .3, .8, 1.5, 'Estimation');
    if (/(fermoir|systeme)s?[^.;,)]{0,20}metal/.test(t)) add('Fermoir / système métal', .2, .3, .6, 'Estimation');

    if (article === 'watch') {
      const lady = /de dame|femme/.test(t) || (/diam[^)]{0,8}?(\d{2}) ?mm/.exec(t) || [0, 40])[1] < 30;
      const quartz = /quartz/.test(t);
      if (lady) add('Mouvement, cadran, verre (dame)', quartz ? 2.5 : 3, quartz ? 3.5 : 4.5, 6.5, 'Estimation');
      else add('Mouvement, cadran, verre (homme)', 9, /chronographe|automatique/.test(t) ? 18 : 12, 24, 'Estimation');
      if (/cuir|tissu|nato|caoutchouc|satin|ruban/.test(t)) add('Bracelet cuir / tissu', lady ? 1.5 : 4, lady ? 3 : 7, lady ? 5 : 12, 'Estimation');
    }
    return out;
  }

  const MINOR = /(chainette( de (surete|securite))?|fermoir|systeme|boucle(?! d'oreille)|huit de surete|agrafes?|couronne|remontoir|attaches?|belieres?|intercalaires?|plume)/;
  const MINOR_G = { chainette: .6, fermoir: 1.2, systeme: .5, boucle: 2.5, huit: .3, agrafe: .4, couronne: .15, remontoir: .15, attache: .6, beliere: .3, intercalaire: 1.5, plume: .6 };
  const minorWeight = w => w.split(' et ').reduce((s, p) => s + (MINOR_G[Object.keys(MINOR_G).find(k => p.startsWith(k))] || .5), 0);

  /* La mention d'or porte-t-elle sur un simple accessoire ? (« fermoir en or 585 ») */
  function minorPart(t, mention) {
    const clause = t.slice(0, mention.at).split(/[,.;:(]| et (?=une? )/).pop().slice(-45);
    const m = MINOR.exec(clause);
    if (!m) return null;
    const all = [...clause.matchAll(new RegExp(MINOR.source, 'g'))].map(x => x[1]);
    return all.join(' et ');
  }

  /* ---------- « Lots d'or » : composition par titre écrite au catalogue ---------- */
  function analyzeComposition(t) {
    const from = t.indexOf('composition a titre indicatif');
    if (from < 0) return null;
    // contenu de la parenthèse « (composition …) », parenthèses imbriquées comprises
    let depth = 0, end = from, parts = [''];
    for (; end < t.length; end++) {
      const c = t[end];
      if (c === '(') depth++;
      if (c === ')') { if (!depth) break; depth--; }
      if (c === ';' && !depth) parts.push(''); else parts[parts.length - 1] += c;
    }
    parts[0] = parts[0].replace(/^composition a titre indicatif ?:?/, '');
    const head = /(\d+(?:[.,]\d+)?) ?g\b/.exec(t.slice(0, from));
    const gross = head ? num(head[1]) : null;

    const r = { article: 'lot', gross, coins: [], deductions: [], gold: [], platinum: null, silver: null, category: 'Sans or', tags: ['Lot d’or brisé'], reasons: [], checks: [] };
    let listed = 0, complete = true, gross_ = false;
    for (const part of parts) {
      const bare = part.replace(/\(.*\)/g, ' ');
      const fins = [...bare.split('=')[0].matchAll(/\b(375|585|750|840|900|916|986|999)\b/g)].map(m => num(m[1]));
      const above = /superieur a 750/.test(bare);
      const eq = /= ?(\d+(?:[.,]\d+)?) ?g\b\.? ?(brut)?/.exec(bare);
      let weight = eq ? num(eq[1]) : parts.length === 1 ? gross : null;
      const brut = eq ? !!eq[2] : /\bg\.? brut/.test(t.slice(0, from));
      if (/platine/.test(bare) && weight) { r.platinum = { fineness: 850, grams: round(weight * .3) }; weight *= .7; r.reasons.push('Or et platine non séparés : 30 % de platine supposé'); }
      if (!fins.length) continue;
      if (weight == null) { complete = false; continue; }
      listed += eq ? num(eq[1]) : weight;
      let lo = weight, mid = weight, hi = weight;
      const dont = /dont [^)]*?de (\d+(?:[.,]\d+)?) ?g/.exec(part);
      if (dont) {
        const y = num(dont[1]);
        const nonGold = /perles? de|corail|boules/.test(part) ? [.98, .93, .85] : /montre/.test(part) ? [.55, .4, .25] : [.7, .45, .2];
        lo = weight - y * nonGold[0]; mid = weight - y * nonGold[1]; hi = weight - y * nonGold[2];
        r.deductions.push({ label: 'Éléments non-or signalés (' + round(y) + ' g brut)', lo: round(y * nonGold[2]), mid: round(y * nonGold[1]), hi: round(y * nonGold[0]), note: 'Estimation d’après la mention « dont … »' });
        r.reasons.push('Le lot contient des objets non entièrement en or');
      } else if (brut) {
        gross_ = true;
        lo = weight * .85; mid = weight * .94; hi = weight;
        r.deductions.push({ label: 'Pierres et corps étrangers (poids « brut »)', lo: 0, mid: round(weight * .06), hi: round(weight * .15), note: 'Estimation : 6 % en moyenne' });
      }
      const list = [...new Set(fins)];
      list.forEach(f => r.gold.push({ karat: karatOf(f), fineness: f, lo: round(lo / list.length), mid: round(mid / list.length), hi: round(hi / list.length), source: (above && f === 750 ? 'Supérieur à 750 ‰, compté à 750' : 'Composition du catalogue') + (list.length > 1 ? ' (partage supposé)' : '') }));
      if (list.length > 1) r.reasons.push('Plusieurs titres sans détail : partage supposé');
    }
    const plat = /lot de platine ?: ?(\d+(?:[.,]\d+)?) ?g/.exec(t);
    if (plat) r.platinum = { fineness: 850, grams: round((r.platinum ? r.platinum.grams : 0) + num(plat[1]) * .9) };

    const karats = [...new Set(r.gold.map(g => g.karat))];
    r.category = karats.length > 1 || (karats.length && r.platinum) ? 'Mix' : karats.length ? 'Or ' + karats[0] + 'K' : r.platinum ? 'Platine 85%' : 'Sans or';
    r.weight = {
      lo: round(r.gold.reduce((s, g) => s + g.lo, 0)),
      mid: round(r.gold.reduce((s, g) => s + g.mid, 0)),
      hi: round(r.gold.reduce((s, g) => s + g.hi, 0))
    };
    r.checks.push({ name: '1 · Composition écrite au catalogue', ok: complete && r.gold.length > 0, detail: complete ? 'Poids lus titre par titre' : 'Un titre est cité sans son poids' });
    const gap = gross && listed ? (listed - gross) / gross : 0;
    r.checks.push({ name: '2 · Somme des titres = poids du lot', ok: !gross || gap <= .02, detail: gross ? round(listed) + ' g détaillés pour ' + gross + ' g annoncés' : 'Poids total absent' });
    r.checks.push({ name: '3 · Cohérence physique', ok: !gross || r.weight.mid <= gross * 1.01, detail: 'Fourchette ' + r.weight.lo + ' – ' + r.weight.hi + ' g' });
    if (!complete) r.reasons.push('Composition incomplète');
    if (gross && gap > .02) r.reasons.push('La somme des titres dépasse le poids annoncé');
    const failed = r.checks.filter(c => !c.ok).length;
    r.confidence = failed || r.reasons.length > 1 ? 'Basse' : r.reasons.length || gross_ ? 'Moyenne' : 'Haute';
    r.review = r.confidence === 'Basse';
    r.reasons = [...new Set(r.reasons)];
    return r;
  }

  // Famille « objet de marque » : elle prime sur le métal pour le classement (le poids d'or reste calculé).
  function familyOf(lot, saleTitle, r) {
    const sale = norm(saleTitle), t = norm((lot.desc || '') === 'NUL' ? lot.title : (lot.desc || lot.title));
    if (/lots? d ?' ?or/.test(sale)) return null;
    if (/horlog|montre/.test(sale) || r.article === 'watch') return 'Montres';
    if (/joaill/.test(sale)) return 'Haute joaillerie';
    if (/hermes|vuitton|chanel|maroquin/.test(sale) || /^.{0,50}\b(sac|pochette|portefeuille)\b/.test(t)) return 'Maroquinerie & luxe';
    return null;
  }

  function analyze(lot, saleTitle) {
    const r = analyzeLot(lot), family = familyOf(lot, saleTitle, r);
    if (family) r.category = family;
    return r;
  }

  function analyzeLot(lot) {
    const t = norm((lot.desc || '') === 'NUL' ? '' : (lot.desc || lot.title));
    const composed = analyzeComposition(t);
    if (composed) return composed;
    const article = articleOf(t);
    const w = weightsOf(t);
    const coins = coinsOf(t);
    const met = metalsOf(t);
    const goldCoins = coins.filter(c => c.metal === 'or');
    const coinOnly = article === 'coin' && coins.length > 0;
    const coinGold = goldCoins.reduce((s, c) => s + c.count * c.weight, 0);

    let gold = met.gold;
    if (coins.length) gold = gold.filter(g => ![900, 916, 917, 986].includes(g.fineness));
    const karats = [...new Set(gold.map(g => karatOf(g.fineness)))];

    const reasons = [];
    const result = {
      article, gross: w.gross, coins, deductions: [], gold: [], platinum: null, silver: null,
      category: 'Sans or', tags: [], reasons, checks: []
    };
    if (article === 'watch') result.tags.push('Montre');
    if (/diamant/.test(t)) result.tags.push('Diamants');
    if (/\b[23] ors\b|ors de couleurs?/.test(t)) result.tags.push('Plusieurs ors');
    else if (/or gris|or blanc/.test(t)) result.tags.push('Or gris');
    if (coins.length) result.tags.push('Pièces');

    /* ---- catégorie ---- */
    const lingot = /\blingot/.test(t);
    if (coinOnly) {
      const metals = new Set(coins.map(c => c.metal));
      result.category = metals.size > 1 ? 'Mix' : metals.has('or') ? 'Bullion' : 'Argent';
    } else if (lingot && karats.length) result.category = 'Bullion';
    else if (karats.length) {
      const mixed = karats.length > 1 || met.plat || met.silver || met.steel || goldCoins.length;
      result.category = mixed ? 'Mix' : 'Or ' + karats[0] + 'K';
    } else if (goldCoins.length) result.category = 'Mix';
    else if (met.plat) result.category = met.plat.fineness >= 950 ? 'Platine 95%' : 'Platine 85%';
    else if (met.silver) result.category = 'Argent';

    let gross = w.gross;
    const addGold = (fineness, lo, mid, hi, source, coin) => {
      if (hi <= 0) return;
      result.gold.push({ karat: karatOf(fineness), fineness, lo: round(Math.max(0, lo)), mid: round(Math.max(0, mid)), hi: round(Math.max(0, hi)), source, ...coin });
    };

    /* ---- pièces et lingots : poids officiels ---- */
    if (coinOnly) {
      const table = goldCoins.reduce((s, c) => s + c.count * c.weight, 0);
      if (!gross) gross = result.gross = round(coins.reduce((s, c) => s + c.count * c.weight, 0));
      const factor = result.category === 'Bullion' && table > 0 && gross < table ? gross / table : 1;
      for (const c of goldCoins) addGold(round(c.fineness * 1000, 0), c.count * c.weight * factor * .995, c.count * c.weight * factor, c.count * c.weight * factor, c.count + ' × ' + c.face + ' ' + c.type + ' (' + c.weight + ' g)', { coin: c.type + ':' + c.face, unit: c.weight });
      const silverG = coins.filter(c => c.metal === 'argent').reduce((s, c) => s + c.count * c.weight, 0);
      if (/\bargent\b/.test(t)) result.silver = { fineness: met.silver ? met.silver.fineness : 900, grams: round(result.category === 'Argent' ? gross : Math.max(silverG, gross - table)) };
      const expected = coins.reduce((s, c) => s + c.count * c.weight, 0);
      if (result.category === 'Bullion') {
        const diff = Math.abs(table - gross) / gross;
        result.checks.push({ name: 'Poids officiel des pièces', value: round(table), ok: diff <= .03, detail: round(table) + ' g attendus pour ' + gross + ' g au catalogue (écart ' + round(diff * 100, 1) + ' %)' });
        if (diff > .03) reasons.push('Le poids des pièces reconnues ne correspond pas au poids du catalogue');
      }
      if (!expected) reasons.push('Pièces non reconnues');
    } else if (result.category === 'Bullion') {
      const f = gold[0].fineness;
      addGold(f, gross, gross, gross, 'Lingot : poids catalogue', { coin: 'lingot', unit: gross });
    } else if (karats.length || goldCoins.length) {
      if (!gross) reasons.push('Poids absent du catalogue');
      else {
        /* ---- bijoux et montres ---- */
        const ded = stonesAndParts(t, article, gross);
        result.deductions = ded;
        const sum = k => ded.reduce((s, d) => s + d[k], 0);
        let lo = gross - sum('hi'), mid = gross - sum('mid'), hi = gross - sum('lo');
        const floor = gross * .08;
        lo = Math.max(floor * .5, lo); mid = Math.max(floor, mid); hi = Math.max(mid, Math.min(gross, hi));

        const main = gold.filter(g => !minorPart(met.clean, g));
        const minors = gold.filter(g => minorPart(met.clean, g));
        const onlyAccessory = gold.length > 0 && main.length === 0 && !goldCoins.length;
        const push = (label, l, m, h, note) => ded.push({ label, lo: round(l), mid: round(m), hi: round(h), note });

        // Pièces montées : la pièce a un poids officiel, le reste est la monture
        if (goldCoins.length) {
          const cg = Math.min(coinGold, gross);
          for (const c of goldCoins) addGold(round(c.fineness * 1000, 0), c.count * c.weight * .98, Math.min(c.count * c.weight, gross), c.count * c.weight, 'Pièce ' + c.face + ' ' + c.type + ' montée');
          lo = Math.max(0, lo - cg); mid = Math.max(0, mid - cg); hi = Math.max(0, hi - cg);
          if (coinGold > gross * 1.02) reasons.push('Les pièces reconnues pèsent plus que le lot');
        }

        if (w.goldStated) {
          lo = hi = mid = w.goldStated;
          addGold((main[0] || gold[0] || { fineness: 750 }).fineness, lo, mid, hi, 'Poids d’or indiqué au catalogue');
        }
        else if (onlyAccessory) {
          // ex. collier de perles : seul le fermoir est en or
          let tot = 0;
          for (const g of gold) { const v = minorWeight(minorPart(met.clean, g)); addGold(g.fineness, v * .5, v, v * 1.8, 'Accessoire en or seulement (' + minorPart(met.clean, g) + ')'); tot += v; }
          reasons.push('Seul un accessoire est en or : poids supposé');
          lo = mid = hi = 0;
        } else {
          // Autres métaux : part restant à l'or (dépend de l'ordre et de la tournure du catalogue)
          let share = [1, 1, 1];
          const gAt = (main[0] || gold[0] || { at: 0 }).at;
          const other = [['platine', met.plat], ['argent', met.silver], ['acier', met.steel]].filter(o => o[1] && gold.length);
          if (other.length) {
            const [name, o] = other[0];
            const goldFirst = gAt < o.at;
            const accent = !goldFirst && /(rehauss|orn|applique|motif)[^.]{0,45}\bor\b/.test(t.slice(o.at));
            if (article === 'watch' && name === 'platine' && /bracelet[^.]{0,30}\bor\b|tour de bras[^.]{0,30}\bor\b/.test(t)) share = [.55, .68, .78];
            else if (name === 'acier') share = accent || !goldFirst ? [.08, .2, .35] : [.25, .45, .65];
            else if (accent) share = [.12, .25, .4];
            else if (name === 'argent') share = goldFirst ? [.35, .55, .75] : [.2, .35, .55];
            else share = goldFirst ? [.5, .7, .85] : [.2, .4, .6];
            push('Part en ' + name, mid * (1 - share[2]), mid * (1 - share[1]), mid * (1 - share[0]), 'Estimation : répartition non précisée au catalogue');
            reasons.push('Répartition or / ' + name + ' supposée');
          }
          lo *= share[0]; mid *= share[1]; hi *= share[2];

          // Plusieurs titres d'or : accessoires d'abord, puis le corps principal
          const mainK = [...new Set((main.length ? main : gold).map(g => g.fineness))];
          let restLo = lo, restMid = mid, restHi = hi;
          for (const g of minors.filter(g => !mainK.includes(g.fineness))) {
            const v = Math.min(minorWeight(minorPart(met.clean, g)), restMid * .4);
            addGold(g.fineness, v * .5, v, v * 1.8, 'Accessoire : ' + minorPart(met.clean, g));
            restLo -= v; restMid -= v; restHi -= v;
          }
          if (mainK.length === 1) addGold(mainK[0], restLo, restMid, restHi, 'Corps principal');
          else if (mainK.length > 1) {
            const shares = mainK.length === 2 ? [.65, .35] : [.5, .3, .2];
            mainK.slice(0, 3).forEach((f, i) => addGold(f, restLo * shares[i], restMid * shares[i], restHi * shares[i], 'Répartition supposée entre titres'));
            reasons.push('Plusieurs titres d’or : répartition supposée');
          }
        }
        if (/\bcreux\b|\bcreuse\b/.test(t)) reasons.push('Bijou creux : vérifier sur place');
      }
    }

    /* ---- platine et argent ---- */
    if (met.plat && gross) {
      const goldMid = result.gold.reduce((s, g) => s + g.mid, 0);
      const ded = result.deductions.reduce((s, d) => s + (/^Part en/.test(d.label) ? 0 : d.mid), 0);
      const base = karats.length ? Math.max(0, gross - ded - goldMid) : Math.max(0, gross - stonesAndParts(t, article, gross).reduce((s, d) => s + d.mid, 0));
      result.platinum = { fineness: met.plat.fineness, grams: round(base) };
      if (!karats.length) result.deductions = stonesAndParts(t, article, gross);
    }
    if (met.silver && !result.silver && gross) {
      result.silver = { fineness: met.silver.fineness, grams: result.category === 'Argent' ? gross : round(Math.max(0, gross - result.gold.reduce((s, g) => s + g.mid, 0)) * .7) };
    }

    result.weight = {
      lo: round(result.gold.reduce((s, g) => s + g.lo, 0)),
      mid: round(result.gold.reduce((s, g) => s + g.mid, 0)),
      hi: round(result.gold.reduce((s, g) => s + g.hi, 0))
    };
    if (met.assumed && result.gold.length) reasons.push('Titre de l’or non précisé : 750 supposé');
    verify(result, t, w, coinOnly);
    return result;
  }

  /* ---------- triple contrôle ---------- */
  function verify(r, t, w, coinOnly) {
    const g = r.weight.mid, gross = r.gross;
    const add = (name, ok, detail, value) => r.checks.push({ name, ok, detail, value });
    if (!r.gold.length) {
      const needsGold = /^(Or|Mix|Bullion)/.test(r.category);
      r.confidence = needsGold ? 'Basse' : 'Haute';
      r.review = needsGold;
      return;
    }
    let gap = 0;
    if (!coinOnly) {
      add('1 · Déductions détaillées', true, 'Poids brut ' + gross + ' g moins les éléments non-or = ' + g + ' g', g);

      // 2 : ratio or / brut habituel pour ce type d'article (méthode sans lien avec la 1)
      let ratio = { ring: .93, earrings: .9, cufflinks: .93, necklace: .97, bracelet: .97, brooch: .92, pendant: .95, watch: .55, coin: 1, other: .93, object: .4 }[r.article];
      if (r.article === 'watch') ratio = /cuir|tissu|nato|caoutchouc|satin/.test(t) ? (/de dame/.test(t) ? .38 : .4) : .8;
      else {
        if (/diamant|pierre|saphir|rubis|emeraude/.test(t)) ratio -= .04;
        if (/pavage|pave\b|quartz|camee|corail|jade|turquoise|cabochon|amethyste|citrine|topaze|aigue/.test(t)) ratio -= .14;
        if (/perle/.test(t)) ratio -= /(rangs?|collier) de perles/.test(t) ? .8 : .1;
      }
      if (r.deductions.some(d => /^Part en (platine|argent)/.test(d.label))) ratio *= .6;
      if (r.deductions.some(d => /^Part en acier/.test(d.label))) ratio *= .4;
      if (r.coins.length) ratio = 1;
      const second = round(gross * Math.max(0, ratio));
      gap = g ? Math.abs(second - g) / Math.max(g, second) : 1;
      add('2 · Ratio habituel du type d’article', gap <= .15, '≈ ' + second + ' g attendus (' + Math.round(ratio * 100) + ' % du brut) — écart ' + Math.round(gap * 100) + ' %', second);

      // 3 : cohérence physique
      const spread = g ? (r.weight.hi - r.weight.lo) / g : 1;
      const phys = g <= gross * 1.001 && r.weight.lo >= 0 && g >= gross * .15;
      add('3 · Cohérence physique', phys && spread <= .35, 'Fourchette ' + r.weight.lo + ' – ' + r.weight.hi + ' g, ' + (phys ? 'compatible avec le poids brut' : 'part d’or très faible ou incohérente'), spread);
      if (!phys) r.reasons.push('Part d’or très faible ou incohérente avec le poids brut');
      else if (spread > .35) r.reasons.push('Fourchette large (± ' + Math.round(spread * 50) + ' %)');
    }
    const failed = r.checks.filter(c => !c.ok).length;
    const assumed = r.reasons.length;
    r.confidence = failed === 0 && assumed === 0 && gap <= .08 ? 'Haute' : failed <= 1 && assumed <= 1 && gap <= .2 ? 'Moyenne' : 'Basse';
    r.review = r.confidence === 'Basse';
    if (r.review && !r.reasons.length) r.reasons.push('Les méthodes de calcul divergent');
  }

  const Engine = { analyze, CATEGORIES, LUXURY, karatOf, NOMINAL };
  if (typeof module !== 'undefined') module.exports = Engine;
  else root.Engine = Engine;
})(this);
