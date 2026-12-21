'use strict';
// Händler: Waren kaufen, Taschen verkaufen – im gemeinsamen Dienstfenster (serviceWindow), wie Schmied & Co.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Händler

function openShop(merchant) {
  const p = RUN.player;
  const sellValue = c => (c.item ? gearSellValue(c.item) : stackValue(c.stack));
  // Warum ein Kauf gerade nicht geht (Knopf ausgegraut, Grund im Detailfeld)
  const buyWhy = s => {
    if (!s) return '';
    if (p.gold < stockPrice(s)) return shortGold(stockPrice(s));
    if (s.kind === 'gear' && bagFull(p)) return T('Eure Taschen sind voll.');
    if (s.kind === 'potion' || s.kind === 'scroll') {
      const kind = s.kind === 'potion' ? 'potion' : 'cons';
      if (roomFor(p, kind, s.type) <= 0) return kind === 'potion' ? T`Ihr könnt nicht mehr als ${potionMax()} davon tragen.` : T('Euer Gürtel ist voll.');
    }
    return '';
  };
  const stockTip = s => (s.kind === 'gear' ? itemTooltip(s.item) : s.kind === 'potion' ? slotTooltip({ kind: 'potion', id: s.type })
    : s.kind === 'scroll' ? slotTooltip({ kind: 'cons', id: s.type })
    : `<div class="tt-title">${T('Taschenerweiterung')}</div><div class="tt-desc">${T`Vergrößert Eure Taschen dauerhaft um ${BAG_UP_SLOTS} Plätze (jetzt ${p.bagSize}). Beim Händler noch ${bagUpsLeft(p)} von ${BAG_MERCHANT_UPS} Erweiterungen – unabhängig von den Plätzen aus dem Vermächtnis. Jede weitere wird teurer.`}</div>`);
  const buyRows = sel => merchant.stock.map((s, i) => {
    const price = stockPrice(s), afford = p.gold >= price, name = esc(stockName(s));
    const ic = s.kind === 'gear' ? itemIcon(s.item) : iconSvg(s.kind === 'bag' ? 'bag' : s.type);
    const cx = s.kind === 'gear' ? cxKeyOfItem(s.item) : s.kind === 'potion' || s.kind === 'scroll' ? 'stack:' + s.type : '';
    return `<div class="shop-row ${sel === i ? 'sel' : ''}" data-act="r${i}"${cx ? ` data-cx="${cx}"` : ''}>` +
      `<span class="row-ic">${ic}</span><span style="color:${stockColor(s)}">${name}</span>${s.buyback ? ` <small class="muted">${T('Rückkauf')}</small>` : ''}` +
      `${s.kind === 'potion' ? ` <small class="muted">×${s.qty}</small>` : ''}${s.kind === 'gear' ? ' ' + upMark(s.item) : ''}` +
      `<b class="price ${afford ? '' : 'poor'}">${T`${price} Gold`}</b></div>`;
  }).join('') || emptyState(T('Ausverkauft.'));
  const sellRows = sel => bagCells(p).map((c, i) => {
    const n = c.stack ? stackCount(p, c.stack) : 1;
    return `<div class="shop-row ${sel === i ? 'sel' : ''}" data-act="r${i}" data-cx="${cxKeyOfCell(c)}">` +
      `<span class="row-ic">${c.item ? itemIcon(c.item) : stackIcon(c.stack)}</span>` +
      // Listen: Namen ohne Klammern (Klammern nur im Fließtext und im Log)
      `<span style="color:${cellColor(c)}">${c.item ? esc(c.item.name) : esc(stackName(c.stack))}</span>` +
      `${c.stack ? ` <small class="muted">×${n}</small>` : ''}${c.item ? ' ' + upMark(c.item) : ''}` +
      (c.item && c.item.heirloom ? `<b class="price muted">${T('gebunden')}</b>` : `<b class="price">+${T`${sellValue(c)} Gold`}</b>`) + '</div>';
  }).join('') || emptyState(T('Eure Taschen sind leer.'));
  // Reiter: Waren (kaufen) und Verkaufen (Ausrüstung und einzelne Stücke aus Stapeln) – siehe serviceWindow
  const render = (tab, i) => {
    if (tab === 'buy') {
      const s = merchant.stock[i], why = buyWhy(s);
      return { count: merchant.stock.length, list: buyRows(i), detail: s ? stockTip(s) : '', why, ok: !!s && !why,
        label: s ? T`Kaufen (${stockPrice(s)} Gold)` : T('Kaufen'), run: () => { buyStock(merchant, i); return null; } };
    }
    const c = bagCells(p)[i], bound = !!(c && c.item && c.item.heirloom);
    const sell = () => { if (c.item) sellItem(i, merchant); else sellStack(c.stack, merchant); };
    return { count: bagCells(p).length, list: sellRows(i), detail: c ? cellTooltip(c) : '', why: bound ? T('Erbstücke sind gebunden.') : '', ok: !!c && !bound,
      label: c && !bound ? T`Verkaufen (+${sellValue(c)} Gold)` : T('Verkaufen'),
      // Episch und besser: erst nachfragen (danach öffnet resume das Fenster mit derselben Auswahl wieder)
      run: resume => (Settings.confirm && c.item && c.item.rarity >= R_EPIC
        ? confirmThen(T`${c.item.name} verkaufen?`, T`Für ${sellValue(c)} Gold.`, T('Verkaufen'), sell, resume)
        : (sell(), null)) };
  };
  // Plunder: graue und weiße Teile in den Taschen (Angelegtes liegt nicht in den Taschen, Erbstücke sind Seltenheit 6)
  const sellJunk = () => {
    let n = 0;
    for (let i = p.bag.length - 1; i >= 0; i--) if (p.bag[i].rarity <= R_COMMON) { sellItem(i, merchant); n++; }
    return n ? null : T('Ihr habt keinen Plunder (grau oder weiß).');
  };
  log(T`${merchant.name}: „Willkommen, Reisender!“`, 'info');
  serviceWindow(merchant, merchant.name, T('„Frische Ware aus der Oberwelt! Und ich kaufe alles, was glänzt.“'),
    () => [['buy', T('Waren')], ['sell', `${T('Verkaufen')} <small>${bagUsed(p)}/${p.bagSize}</small>`]], render, null, merchant.stock.length ? 'buy' : 'sell',
    { act: 'junk', key: 'KeyV', label: T('Plunder verkaufen'), tip: T('Verkauft alle grauen und weißen Gegenstände in Euren Taschen.'), run: sellJunk });
}
UI.openShop = openShop;
