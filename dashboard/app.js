// Token Launch Radar dashboard: renders window.RADAR (written by main.ts as
// data.js) with no network. Tabs: Board, Live tokens, The model. The board is
// searchable, filterable by category and chain, sortable, and every row opens
// a detail view with the model's breakdown and the protocol's farm plan.
//
// Deep links used by the screenshots: ?view=detail&slug=<slug> opens one
// protocol's detail; ?view=filtered&category=<name> opens a filtered board.

(function () {
  var D = window.RADAR;
  if (!D) { document.body.textContent = 'No radar data loaded.'; return; }

  var money = function (n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  };
  var pct = function (n) {
    if (n === null || n === undefined) return '—';
    var s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
    return '<span class="' + (n >= 0 ? 'up' : 'down') + '">' + s + '</span>';
  };
  var age = function (d) {
    if (d === null || d === undefined) return '—';
    if (d < 365) return d + 'd';
    return (d / 365).toFixed(1) + 'y';
  };
  var esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };

  // Header stats.
  var watch = {};
  D.watchlist.forEach(function (s) { watch[s] = true; });
  document.getElementById('stats').innerHTML =
    '<div class="stat"><b>' + D.board_size + '</b><span>ranked</span></div>' +
    '<div class="stat"><b>' + D.watchlist_size + '</b><span>watchlist</span></div>' +
    '<div class="stat"><b>' + D.early_size + '</b><span>below floor</span></div>' +
    '<div class="stat"><b>' + money(D.rows[0].implied_value_usd) + '</b><span>top implied</span></div>';
  document.getElementById('source').textContent = D.source;
  document.getElementById('asof').textContent = D.as_of;
  document.getElementById('mver').textContent = D.model_version;
  document.getElementById('srcLine').textContent =
    'Multiples are medians of market-cap / TVL among live-token protocols in this snapshot; ' +
    'the global median is ' + D.global_multiple.toFixed(3) + '. Snapshot: ' + D.source + '.';

  // Tabs.
  var tabs = document.querySelectorAll('#tabs button');
  function showTab(name) {
    tabs.forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    document.querySelectorAll('.tabpage').forEach(function (p) { p.hidden = p.id !== 'tab-' + name; });
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });

  // Filter controls.
  var cats = [];
  D.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  var catSel = document.getElementById('cat');
  cats.forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o);
  });
  var chains = [];
  D.rows.forEach(function (r) { r.chains.forEach(function (ch) { if (chains.indexOf(ch) < 0) chains.push(ch); }); });
  chains.sort();
  var chainSel = document.getElementById('chain');
  chains.forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; chainSel.appendChild(o);
  });

  var q = document.getElementById('q');
  var watchBox = document.getElementById('watch');
  var sortSel = document.getElementById('sort');
  var watchSet = {};
  D.watchlist.forEach(function (s) { watchSet[s] = true; });
  // The watchlist is the snapshot's own list, carried in data.js; the gate's
  // coverage is checked on board.json, not here.
  function isWatch(r) { return !!watchSet[r.slug]; }

  function filtered() {
    var needle = q.value.trim().toLowerCase();
    var rows = D.rows.filter(function (r) {
      if (needle && r.name.toLowerCase().indexOf(needle) < 0 && r.slug.indexOf(needle) < 0) return false;
      if (catSel.value && r.category !== catSel.value) return false;
      if (chainSel.value && r.chains.indexOf(chainSel.value) < 0) return false;
      if (watchBox.checked && !isWatch(r)) return false;
      return true;
    });
    var key = sortSel.value;
    rows.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (key === 'age') return (b.age_days || 0) - (a.age_days || 0);
      if (key === 'implied') return b.implied_value_usd - a.implied_value_usd;
      return a.rank - b.rank;
    });
    return rows;
  }

  var tbody = document.getElementById('rows');
  var countEl = document.getElementById('count');
  function renderBoard() {
    var rows = filtered();
    countEl.textContent = rows.length + ' of ' + D.rows.length + ' pre-token protocols shown. ' +
      'Implied values are the model’s claim, not a prediction of a launch.';
    tbody.innerHTML = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td>' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b>' + (isWatch(r) ? '<span class="tag">watchlist</span>' : '') +
        '<br><span class="hint">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + r.category_multiple.toFixed(2) + '×</td></tr>';
    }).join('');
  }

  // Detail view: model breakdown + farm plan for one protocol.
  var detail = document.getElementById('detail');
  function showDetail(slug) {
    var r = null;
    D.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) return;
    tbody.querySelectorAll('tr').forEach(function (tr) { tr.classList.toggle('sel', tr.dataset.slug === slug); });
    var base = Math.round(r.tvl_usd * r.category_multiple);
    detail.hidden = false;
    detail.innerHTML =
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.slug) + ' · ' + esc(r.category || 'uncategorised') + ' · ' +
      esc(r.chains.join(', ')) + ' · tracked since ' + (r.listed_at || 'unknown date') +
      ' · records no token.</p>' +
      '<div class="grid">' +
      '<div class="cell"><b>' + money(r.implied_value_usd) + '</b><span>implied value</span></div>' +
      '<div class="cell"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="cell"><b>' + money(base) + '</b><span>base (TVL × ' + r.category_multiple.toFixed(2) + '×)</span></div>' +
      '<div class="cell"><b>' + r.growth_multiplier.toFixed(2) + '×</b><span>growth (' + (r.change_7d === null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '% 7d') + ')</span></div>' +
      '<div class="cell"><b>' + r.maturity_multiplier.toFixed(2) + '×</b><span>maturity (' + age(r.age_days) + ' tracked)</span></div>' +
      '<div class="cell"><b>' + r.breadth_multiplier.toFixed(2) + '×</b><span>breadth (' + r.chains.length + ' chains)</span></div>' +
      '</div>' +
      '<h3>Farm plan — what to do, what it costs, how long it takes</h3>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="hint">A plan is a starting point, not a promise: airdrops are never guaranteed, and no step here asks you to pay anyone to claim.</p>';
    detail.scrollIntoView({ block: 'nearest' });
  }
  tbody.addEventListener('click', function (e) {
    var tr = e.target.closest('tr');
    if (tr) showDetail(tr.dataset.slug);
  });

  [q, catSel, chainSel, watchBox, sortSel].forEach(function (el) {
    el.addEventListener('input', renderBoard);
    el.addEventListener('change', renderBoard);
  });

  // Live token table.
  document.getElementById('liveRows').innerHTML = D.live.map(function (p) {
    return '<tr><td><b>' + esc(p.name) + '</b></td><td>' + esc(p.category || '—') + '</td>' +
      '<td>' + esc(p.chains.slice(0, 3).join(', ')) + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num"><b>' + money(p.mcap_usd || 0) + '</b></td>' +
      '<td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');

  // Multiples table.
  document.getElementById('multRows').innerHTML = D.multiples.map(function (m) {
    return '<tr><td>' + esc(m.category) + '</td><td class="num"><b>' + m.multiple.toFixed(3) + '×</b></td>' +
      '<td class="num">' + m.samples + '</td><td>' + m.source + '</td></tr>';
  }).join('') +
    '<tr><td><b>Global (fallback)</b></td><td class="num"><b>' + D.global_multiple.toFixed(3) + '×</b></td>' +
    '<td class="num">—</td><td>global median</td></tr>';

  // Deep links for the screenshots.
  var params = new URLSearchParams(location.search);
  renderBoard();
  if (params.get('view') === 'detail' && params.get('slug')) {
    showTab('board');
    // Deep link for the detail screenshot: hide the long table so the
    // detail panel sits at the top of the viewport.
    document.getElementById('board').style.display = 'none';
    document.querySelector('.controls').style.display = 'none';
    document.getElementById('count').style.display = 'none';
    showDetail(params.get('slug'));
  } else if (params.get('view') === 'filtered') {
    showTab('board');
    if (params.get('category')) catSel.value = params.get('category');
    if (params.get('chain')) chainSel.value = params.get('chain');
    if (params.get('q')) q.value = params.get('q');
    renderBoard();
  } else if (params.get('view') === 'live') {
    showTab('live');
  } else if (params.get('view') === 'model') {
    showTab('model');
  }
})();
