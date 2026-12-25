/* Estimation « marché » des objets signés (montres, joaillerie, maroquinerie) :
 * comparaison avec les adjudications réellement relevées (même marque, même modèle,
 * même type d'objet, même métal). Aucun prix n'est inventé : sans comparable, rien. */
(function (root) {
  'use strict';

  const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

  const BRANDS = ['van cleef', 'jaeger-lecoultre', 'louis vuitton', 'tag heuer', 'bell & ross', 'dinh van', 'patek philippe',
    'audemars piguet', 'vacheron constantin', 'baume & mercier', 'saint-laurent', 'saint laurent', 'cartier', 'rolex', 'hermes',
    'chanel', 'bulgari', 'boucheron', 'chopard', 'chaumet', 'omega', 'piaget', 'breitling', 'fred', 'messika', 'pomellato',
    'tiffany', 'dior', 'gucci', 'panerai', 'zenith', 'longines', 'hublot', 'iwc', 'breguet', 'mauboussin', 'buccellati',
    'chloe', 'prada', 'goyard', 'celine', 'fendi', 'tudor', 'ebel', 'corum', 'blancpain', 'girard-perregaux'];

  const TYPES = [
    ['montre', /\bmontre|\bchronographe/], ['sac', /\bsac\b|\bpochette\b|\bcabas\b|\bbesace\b|\bsacoche\b/],
    ['petite maroquinerie', /\bportefeuille|\bporte-(monnaie|cartes|cles)|\bagenda|\betui/], ['ceinture', /\bceinture/],
    ['carré', /\bcarre\b|\bfoulard|\bchale\b|\betole/], ['bague', /\bbague|\balliance|\bsolitaire/],
    ['boucles', /\bboucles? d'oreille|\bpendants? d'oreille|\bpuces?\b/], ['collier', /\bcollier|\bsautoir|\bchaine\b/],
    ['bracelet', /\bbracelet|\bjonc\b|\bgourmette/], ['broche', /\bbroche|\bclip\b/], ['pendentif', /\bpendentif|\bmedaille/],
    ['chaussures', /\bescarpins|\bsandales|\bmocassins|\bbottes|\bbaskets/],
    ['vêtement', /\bveste|\brobe\b|\bmanteau|\bblouse|\bjupe\b|\bchemise|\bpull\b/]
  ];

  function signature(lot) {
    const t = norm(lot.desc && lot.desc !== 'NUL' ? lot.desc : lot.title);
    const head = t.slice(0, 80);
    const brand = BRANDS.find(b => head.includes(b)) || null;
    let type = null, at = Infinity;
    for (const [k, re] of TYPES) {
      const m = re.exec(t);
      if (m && m.index < at) { at = m.index; type = k; }
    }
    if (/\bmontre/.test(head)) type = 'montre';
    let model = null;
    if (brand) {
      const quoted = /(?:modele |« ?|")([^«»",.;:()]{2,30}?) ?(?:»|")/.exec(t.slice(0, 160));
      const after = new RegExp(brand + '(?: paris)?, ([^.,;:]{2,28})[.,]').exec(t.slice(0, 120));
      const found = quoted ? quoted[1] : after ? after[1] : null;
      if (found && !/^(montre|modele|paris|la collection|bague|bracelet|collier|sac)$/.test(found.trim())) model = found.replace(/^modele |[«»"]/g, '').trim();
    }
    const gold = /\bor (jaune|rose|gris|blanc)? ?(750|585|375)|\ben or\b/.test(t), steel = /\bacier\b/.test(t);
    const metal = gold && steel ? 'or et acier' : gold ? 'or' : steel ? 'acier' : /\bargent\b/.test(t) ? 'argent' : /\bplatine\b/.test(t) ? 'platine' : '';
    return { brand, model, type, metal };
  }

  const median = list => { const s = list.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  /* refs : [{ id, adj, date, n, title, url, sig }] */
  function compare(sig, refs, selfId) {
    if (!sig.brand || !sig.model || !sig.type) return null;
    const list = refs.filter(r => r.id !== selfId && r.sig.brand === sig.brand && r.sig.model === sig.model &&
      r.sig.type === sig.type && r.sig.metal === sig.metal);
    if (!list.length) return null;
    const prices = list.map(r => r.adj);
    return { median: median(prices), lo: Math.min(...prices), hi: Math.max(...prices), n: list.length, list: list.sort((a, b) => String(b.date).localeCompare(String(a.date))) };
  }

  const query = (sig, title) => sig.brand ? [sig.brand, sig.model, sig.type].filter(Boolean).join(' ') : String(title || '').slice(0, 60);

  function links(sig, title) {
    const q = encodeURIComponent(query(sig, title));
    const out = [['eBay (ventes conclues)', 'https://www.ebay.fr/sch/i.html?LH_Sold=1&LH_Complete=1&_nkw=' + q],
      ['Vestiaire Collective', 'https://fr.vestiairecollective.com/search/?q=' + q]];
    if (sig.type === 'montre') out.unshift(['Chrono24', 'https://www.chrono24.fr/search/index.htm?query=' + q]);
    return out;
  }

  const Market = { signature, compare, links };
  if (typeof module !== 'undefined') module.exports = Market;
  else root.Market = Market;
})(this);
