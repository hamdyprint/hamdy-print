/* حمدي برنت — لوحة شغل المطبعة
   بيانات على الجهاز، شغل + سجل + حاسبة أمتار. */

(function () {
  'use strict';

  var KEY = 'hamdyprint.v1';
  var BUILD = '7';

  var STATUSES = [
    { key: 'new', label: 'جديد', tone: 'grey' },
    { key: 'design', label: 'تصميم', tone: 'blue' },
    { key: 'approve', label: 'موافقة العميل', tone: 'ochre' },
    { key: 'print', label: 'طباعة', tone: 'orange' },
    { key: 'finish', label: 'تشطيب', tone: 'purple' },
    { key: 'ready', label: 'جاهز للتسليم', tone: 'teal' },
    { key: 'done', label: 'اتسلّم', tone: 'green' },
    { key: 'cancel', label: 'ملغي', tone: 'grey' }
  ];

  var NEXT = {
    new: 'design', design: 'approve', approve: 'print',
    print: 'finish', finish: 'ready', ready: 'done', done: null, cancel: null
  };

  var MATERIALS = ['فينيل', 'بانر', 'استيكر', 'كانفاس', 'فوم بورد', 'أكريليك'];
  var FINISHES = ['لحام حواف', 'عيون', 'شريط لاصق', 'لامينيشن', 'قص'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  /* ---------- تخزين ---------- */

  var storageOk = true;

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  var DEFAULT_MATERIALS = ['فليكس', 'بانر', 'استيكر', 'كانفاس', 'فوم بورد', 'أكريليك', 'فينيل'];

  function defaultPrices() {
    return DEFAULT_MATERIALS.map(function (name) {
      return { id: uid('p'), name: name, price: '' };
    });
  }

  function blankDb() {
    return { v: 1, customers: [], jobs: [], calc: [calcRow()], prices: defaultPrices(), calcMaterial: '', calcUnit: 'cm' };
  }

  function priceOf(name) {
    var key = String(name || '').trim();
    if (!key) return 0;
    for (var i = 0; i < db.prices.length; i++) {
      if (db.prices[i].name.trim() === key) return num(db.prices[i].price);
    }
    return 0;
  }

  function calcRow() {
    return { id: uid('c'), w: '', h: '', qty: '1' };
  }

  function normalize(raw) {
    if (Array.isArray(raw)) {
      var customers = [];
      var jobs = [];
      raw.forEach(function (item) {
        var name = String(item.client || '').trim();
        var customer = null;
        for (var i = 0; i < customers.length; i++) if (customers[i].name === name) customer = customers[i];
        if (!customer) {
          customer = { id: uid('c'), name: name, sales: item.sales || '' };
          customers.push(customer);
        }
        jobs.push({
          id: item.id || uid('j'),
          customerId: customer.id,
          title: item.desc || '',
          status: item.status || 'new',
          start: item.start || '',
          deadline: item.deadline || '',
          size: item.size || '',
          qty: item.qty || '',
          material: item.material || '',
          finish: Array.isArray(item.finish) ? item.finish : [],
          price: item.price || '',
          note: item.note || '',
          createdAt: item.created || Date.now(),
          updatedAt: item.updatedAt || item.created || Date.now()
        });
      });
      return { v: 1, customers: customers, jobs: jobs, calc: [calcRow()], prices: defaultPrices(), calcMaterial: '', calcUnit: 'cm' };
    }
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.jobs)) return blankDb();
    return {
      v: 1,
      prices: Array.isArray(raw.prices) && raw.prices.length
        ? raw.prices.map(function (item) { return { id: item.id || uid('p'), name: String(item.name || ''), price: String(item.price == null ? '' : item.price) }; })
        : defaultPrices(),
      calcMaterial: raw.calcMaterial || '',
      calcUnit: raw.calcUnit === 'm' ? 'm' : 'cm',
      customers: Array.isArray(raw.customers) ? raw.customers : [],
      jobs: raw.jobs.map(function (job) {
        return {
          id: job.id || uid('j'),
          customerId: job.customerId || '',
          title: job.title || '',
          status: NEXT.hasOwnProperty(job.status) || job.status === 'done' || job.status === 'cancel' ? job.status : 'new',
          start: job.start || '',
          deadline: job.deadline || '',
          size: job.size || '',
          qty: job.qty || '',
          material: job.material || '',
          finish: Array.isArray(job.finish) ? job.finish : [],
          price: job.price || '',
          note: job.note || '',
          createdAt: job.createdAt || Date.now(),
          updatedAt: job.updatedAt || Date.now()
        };
      }),
      calc: Array.isArray(raw.calc) && raw.calc.length ? raw.calc : [calcRow()]
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blankDb();
      return normalize(JSON.parse(raw));
    } catch (error) {
      storageOk = false;
      return blankDb();
    }
  }

  var db = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      storageOk = true;
    } catch (error) {
      storageOk = false;
    }
  }

  /* ---------- أدوات ---------- */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function statusOf(key) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i].key === key) return STATUSES[i];
    return STATUSES[0];
  }

  function isOpen(job) {
    return job.status !== 'done' && job.status !== 'cancel';
  }

  function normalizeDigits(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\u066B\u060C]/g, '.')
      .replace(/[\u066C]/g, '');
  }

  function num(value) {
    var n = parseFloat(normalizeDigits(value).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }

  function fmt(n) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function m2Of(job) {
    var match = String(job.size || '').match(/(\d+(?:[.,]\d+)?)\s*(?:سم)?\s*[×xX*]\s*(\d+(?:[.,]\d+)?)/);
    if (!match) return 0;
    var w = num(match[1]);
    var h = num(match[2]);
    var qty = num(job.qty) || 1;
    if (w <= 0 || h <= 0) return 0;
    return (w * h * qty) / 10000;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var parts = String(iso).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!y || !m || !d) return '';
    var thisYear = new Date().getFullYear();
    return d + ' ' + MONTHS[m - 1] + (y === thisYear ? '' : ' ' + y);
  }

  function daysLeft(iso) {
    if (!iso) return null;
    var parts = String(iso).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!y || !m || !d) return null;
    var now = new Date();
    var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
  }

  function daysWord(n) {
    if (n === 1) return 'يوم';
    if (n === 2) return 'يومين';
    return n <= 10 ? n + ' أيام' : n + ' يوم';
  }

  function customerName(id) {
    for (var i = 0; i < db.customers.length; i++) if (db.customers[i].id === id) return db.customers[i].name;
    return '';
  }

  function customerById(id) {
    for (var i = 0; i < db.customers.length; i++) if (db.customers[i].id === id) return db.customers[i];
    return null;
  }

  function toast(text) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var node = document.createElement('div');
    node.className = 'toast';
    node.textContent = text;
    document.body.appendChild(node);
    setTimeout(function () { node.remove(); }, 2200);
  }

  /* ---------- حالة الواجهة ---------- */

  var ui = { tab: 'jobs', sheet: null, query: '', filter: 'all', confirmDelete: false };

  var view = document.getElementById('view');
  var sheetHost = document.getElementById('sheet');
  var sub = document.getElementById('sub');
  var tabbar = document.getElementById('tabbar');

  /* ---------- كارت الشغل ---------- */

  function jobCard(job) {
    var next = NEXT[job.status];
    var m2 = m2Of(job);
    var price = num(job.price);
    var open = isOpen(job);
    var name = customerName(job.customerId) || 'بدون اسم';
    var s = statusOf(job.status);
    var html = '<article class="card">';
    html += '<div class="card-top"><h3 class="client">' + esc(name) + '</h3><span class="chip ' + s.tone + '">' + esc(s.label) + '</span></div>';
    if (job.title) html += '<p class="desc">' + esc(job.title) + '</p>';

    var line1 = [];
    if (job.size) line1.push(esc(job.size));
    if (job.material) line1.push(esc(job.material));
    if (job.qty) line1.push(esc(job.qty) + ' قطعة');
    if (line1.length) html += '<p class="meta">' + line1.join(' · ') + '</p>';

    var line2 = [];
    if (m2 > 0) line2.push(fmt(m2) + ' م²');
    if (price > 0) line2.push(fmt(price) + ' ج.م');
    if (line2.length) html += '<p class="meta"><b>' + line2.join('</b> · <b>') + '</b></p>';

    if (job.note) html += '<p class="meta">' + esc(job.note) + '</p>';

    if (job.start || job.deadline) {
      var dates = [];
      if (job.start) dates.push('من ' + fmtDate(job.start));
      if (job.deadline) dates.push('التسليم ' + fmtDate(job.deadline));
      html += '<p class="meta">' + esc(dates.join(' · ')) + '</p>';
    }

    if (open) {
      var d = daysLeft(job.deadline);
      if (d !== null && d <= 2) {
        if (d < 0) html += '<p class="due late">متأخر ' + daysWord(Math.abs(d)) + '</p>';
        else if (d === 0) html += '<p class="due soon">التسليم النهاردة</p>';
        else html += '<p class="due soon">فاضل ' + daysWord(d) + '</p>';
      }
    }

    html += '<div class="actions">';
    if (open && next) html += '<button type="button" class="btn primary" data-act="advance" data-id="' + job.id + '">التالي: ' + esc(statusOf(next).label) + '</button>';
    html += '<button type="button" class="btn" data-act="edit" data-id="' + job.id + '">تعديل</button>';
    html += '</div>';
    html += '<button type="button" class="link-btn" data-act="duplicate" data-id="' + job.id + '">شغلانة تانية لنفس العميل</button>';
    html += '</article>';
    return html;
  }

  /* ---------- الشغل ---------- */

  function openJobs() {
    return db.jobs.filter(isOpen);
  }

  function renderJobs() {
    var jobs = openJobs().sort(function (a, b) {
      var da = daysLeft(a.deadline);
      var db2 = daysLeft(b.deadline);
      var ka = da === null ? 99999 : da;
      var kb = db2 === null ? 99999 : db2;
      if (ka !== kb) return ka - kb;
      return b.createdAt - a.createdAt;
    });

    var html = '';
    if (!storageOk) html += '<p class="warn">متصفح الجهاز رافض يحفظ البيانات. جرّب تفتح التطبيق من الشاشة الرئيسية تاني.</p>';
    html += '<div class="section-head"><h2>الشغل الحالي</h2><span class="count">مرتّب بالديدلاين</span></div>';
    html += '<button type="button" class="btn primary block" data-act="new">+ شغلانة جديدة</button>';

    if (!jobs.length) {
      html += '<div class="empty"><p class="t">مفيش شغل متسجل</p><p class="d">اضغط «شغلانة جديدة» وسجّل أول شغلانة.</p></div>';
    } else {
      jobs.forEach(function (job) { html += jobCard(job); });
    }

    view.innerHTML = html;
  }

  /* ---------- السجل ---------- */

  function renderLog() {
    var html = '';
    html += '<div class="section-head"><h2>السجل</h2><span class="count">' + db.jobs.length + ' شغل · ' + db.customers.length + ' عميل</span></div>';
    html += '<input type="search" id="q" placeholder="ابحث بالعميل أو الشغل" value="' + esc(ui.query) + '">';
    html += '<div class="chips" id="filters">';
    [['all', 'الكل'], ['open', 'شغال'], ['done', 'اتسلّم']].forEach(function (pair) {
      html += '<button type="button" class="tag' + (ui.filter === pair[0] ? ' on' : '') + '" data-filter="' + pair[0] + '">' + pair[1] + '</button>';
    });
    html += '</div>';
    html += '<div id="logList" class="stack"></div>';
    html += backupBox();
    view.innerHTML = html;
    renderLogList();

    var q = document.getElementById('q');
    q.addEventListener('input', function () {
      ui.query = q.value;
      renderLogList();
    });
    document.getElementById('filters').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-filter]');
      if (!btn) return;
      ui.filter = btn.getAttribute('data-filter');
      var tags = document.querySelectorAll('#filters .tag');
      for (var i = 0; i < tags.length; i++) tags[i].classList.toggle('on', tags[i].getAttribute('data-filter') === ui.filter);
      renderLogList();
    });
  }

  function renderLogList() {
    var box = document.getElementById('logList');
    if (!box) return;
    var term = ui.query.trim();
    var jobs = db.jobs.filter(function (job) {
      if (ui.filter === 'open' && !isOpen(job)) return false;
      if (ui.filter === 'done' && job.status !== 'done') return false;
      if (!term) return true;
      var hay = [customerName(job.customerId), job.title, job.size, job.material, job.note].concat(job.finish || []).join(' ');
      return hay.indexOf(term) !== -1;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });

    if (!jobs.length) {
      box.innerHTML = '<div class="empty"><p class="t">' + (db.jobs.length ? 'مفيش نتايج بالبحث ده' : 'السجل فاضي') + '</p><p class="d">' + (db.jobs.length ? 'جرّب كلمة تانية.' : 'كل شغلانة تحفظها بتتسجل هنا.') + '</p></div>';
      return;
    }
    box.innerHTML = jobs.map(jobCard).join('');
  }

  function backupBox() {
    var html = '<div class="backup"><div class="box">';
    html += '<h3>نسخة احتياطية</h3>';
    html += '<p>نزّل نسخة من كل شغلك على الجهاز. لو مسحت التطبيق أو غيّرت الموبايل، ترجّعها من هنا.</p>';
    html += '<div class="row2">';
    html += '<button type="button" class="btn primary" data-act="export">نزّل نسخة</button>';
    html += '<button type="button" class="btn" data-act="import">استرجع من نسخة</button>';
    html += '</div>';
    html += '<input type="file" id="importFile" accept="application/json,.json" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">';
    html += '<p class="hint">البيانات محفوظة على جهازك بس، مش على سيرفر. · الإصدار ' + BUILD + '</p>';
    html += '</div></div>';
    return html;
  }

  /* ---------- الأسعار ---------- */

  function renderPrices() {
    var html = '<div class="section-head"><h2>الأسعار</h2><span class="count">سعر المتر المربع</span></div>';
    html += '<p class="hint">حدّد سعر المتر لكل خامة. الحاسبة والشغل بيحسبوا بالسعر ده.</p>';
    html += '<div class="card" id="priceBox">';
    db.prices.forEach(function (item) {
      html += '<div class="price-row" data-pid="' + item.id + '">';
      html += '<input type="text" class="price-name" value="' + esc(item.name) + '" placeholder="اسم الخامة" autocomplete="off">';
      html += '<input type="text" inputmode="decimal" class="price-val" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م/م²</span>';
      html += '<button type="button" class="row-del" data-act="price-del" data-id="' + item.id + '" aria-label="امسح الخامة">×</button>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="price-add">+ أضف خامة</button>';
    html += '<p class="hint">بيتحفظ لوحده أول ما تكتب، والجديد بيظهر في الحاسبة والشغل.</p>';
    view.innerHTML = html;
  }

  /* ---------- الحاسبة ---------- */

  function renderCalc() {
    var rows = db.calc.length ? db.calc : [calcRow()];
    var unit = db.calcUnit === 'm' ? 'm' : 'cm';
    var html = '<div class="section-head"><h2>حاسبة الأمتار</h2><span class="count">أمتار وسعر</span></div>';
    html += '<div class="chips" id="calcUnits">';
    html += '<button type="button" class="tag' + (unit === 'cm' ? ' on' : '') + '" data-unit="cm">سنتيمتر</button>';
    html += '<button type="button" class="tag' + (unit === 'm' ? ' on' : '') + '" data-unit="m">متر</button>';
    html += '</div>';
    var mats = db.prices.filter(function (item) { return String(item.name).trim(); });
    html += '<div class="chips" id="calcMats">';
    mats.forEach(function (item) {
      var on = String(item.name).trim() === String(db.calcMaterial).trim();
      html += '<button type="button" class="tag' + (on ? ' on' : '') + '" data-mat="' + esc(item.name) + '">' + esc(item.name) + '</button>';
    });
    html += '</div>';
    html += '<div class="card" id="calcBox">';
    rows.forEach(function (row, index) {
      html += '<div class="calc-row" data-row="' + row.id + '">';
      html += '<label class="field"><span class="label">العرض</span><input type="text" inputmode="decimal" autocomplete="off" data-k="w" value="' + esc(row.w) + '" placeholder="0"></label>';
      html += '<label class="field"><span class="label">الطول</span><input type="text" inputmode="decimal" autocomplete="off" data-k="h" value="' + esc(row.h) + '" placeholder="0"></label>';
      html += '<label class="field"><span class="label">العدد</span><input type="text" inputmode="numeric" autocomplete="off" data-k="qty" value="' + esc(row.qty) + '" placeholder="1"></label>';
      html += '<button type="button" class="row-del" data-act="row-del" data-id="' + row.id + '" aria-label="امسح المقاس">×</button>';
      html += '<p class="row-m2" data-m2="' + row.id + '"></p>';
      html += '</div>';
    });
    html += '<div class="actions" style="margin-top:14px">';
    html += '<button type="button" class="btn primary" data-act="calc-run">احسب</button>';
    html += '<button type="button" class="btn" data-act="row-add">أضف مقاس تاني</button>';
    html += '<button type="button" class="btn ghost" data-act="calc-clear">مسح الكل</button>';
    html += '</div>';
    html += '<div class="total"><div><p class="k">الإجمالي</p><p class="v" id="calcTotal">0 م²</p><p class="calc-price" id="calcPrice"></p></div><p class="pieces" id="calcPieces"></p></div>';
    html += '</div>';
    html += '<div class="calc-spacer"></div>';
    html += '<div class="calc-bar"><div class="calc-bar-left"><span class="k">الإجمالي</span><b id="calcBarTotal">0 م²</b><span class="calc-bar-price" id="calcBarPrice"></span></div><span class="calc-bar-pieces" id="calcBarPieces">0 قطعة</span></div>';
    view.innerHTML = html;
    updateCalc();
    syncCalcBar();
  }

  function syncCalcBar() {
    var bar = document.querySelector('.calc-bar');
    if (!bar) return;
    var vv = window.visualViewport;
    var gap = 0;
    if (vv) gap = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
    if (gap > 60) {
      bar.style.bottom = gap + 'px';
    } else {
      bar.style.bottom = '';
    }
  }

  function rowArea(row) {
    var w = num(row.w);
    var h = num(row.h);
    var qty = num(row.qty) || 1;
    if (w <= 0 || h <= 0) return 0;
    var area = db.calcUnit === 'm' ? w * h : (w * h) / 10000;
    return area * qty;
  }

  function updateCalc() {
    var total = 0;
    var pieces = 0;
    db.calc.forEach(function (row) {
      var rowM2 = rowArea(row);
      total += rowM2;
      pieces += num(row.qty) || 1;
      var node = document.querySelector('[data-m2="' + row.id + '"]');
      if (node) node.textContent = rowM2 > 0 ? fmt(rowM2) + ' م²' : '';
    });

    var unitPrice = priceOf(db.calcMaterial);
    var price = Math.round(total * unitPrice);

    var totalNode = document.getElementById('calcTotal');
    var piecesNode = document.getElementById('calcPieces');
    var barTotal = document.getElementById('calcBarTotal');
    var barPieces = document.getElementById('calcBarPieces');
    var priceNode = document.getElementById('calcPrice');
    var barPrice = document.getElementById('calcBarPrice');
    var priceText = unitPrice > 0 && total > 0 ? fmt(price) + ' ج.م' : '';

    if (totalNode) totalNode.textContent = fmt(total) + ' م²';
    if (piecesNode) piecesNode.textContent = pieces + ' قطعة';
    if (barTotal) barTotal.textContent = fmt(total) + ' م²';
    if (barPieces) barPieces.textContent = pieces + ' قطعة';
    if (priceNode) priceNode.textContent = priceText;
    if (barPrice) barPrice.textContent = priceText;
    return { total: total, price: price, unitPrice: unitPrice };
  }

  /* ---------- الشيت (إضافة/تعديل) ---------- */

  function blankJob(customerId) {
    return {
      id: uid('j'), customerId: customerId || '', title: '', status: 'new',
      start: '', deadline: '', size: '', qty: '', material: '', finish: [],
      price: '', note: '', createdAt: Date.now(), updatedAt: Date.now()
    };
  }

  function openSheet(mode, job) {
    ui.sheet = { mode: mode, job: job };
    ui.confirmDelete = false;
    ui.priceTouched = false;
    renderSheet();
  }

  function closeSheet() {
    ui.sheet = null;
    sheetHost.innerHTML = '';
    document.body.style.overflow = '';
  }

  function renderSheet() {
    if (!ui.sheet) { sheetHost.innerHTML = ''; return; }
    var job = ui.sheet.job;
    var editing = ui.sheet.mode === 'edit';
    var client = customerName(job.customerId);
    var quick = db.customers.slice(0, 6);

    var html = '<div class="sheet-back"><div class="sheet" data-stop="1">';
    html += '<div class="grabber"></div>';
    html += '<div class="sheet-head"><h2>' + (editing ? 'تعديل الشغل' : 'شغلانة جديدة') + '</h2><button type="button" class="btn ghost" data-act="sheet-close">إغلاق</button></div>';
    html += '<div class="sheet-body" id="jobForm">';

    html += '<label class="field full"><span class="label">العميل</span><input type="text" id="f-client" value="' + esc(client) + '" placeholder="اسم العميل أو الشركة" autocomplete="off"></label>';
    if (quick.length && !editing) {
      html += '<div class="chips" id="quickClients">';
      quick.forEach(function (c) {
        html += '<button type="button" class="tag' + (c.name === client ? ' on' : '') + '" data-client="' + esc(c.name) + '">' + esc(c.name) + '</button>';
      });
      html += '</div>';
    }

    html += '<div class="grid">';
    html += '<label class="field"><span class="label">السيلز</span><input type="text" id="f-sales" value="' + esc(customerById(job.customerId) ? customerById(job.customerId).sales : '') + '" placeholder="اسم السيلز"></label>';
    html += '<label class="field"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" id="f-qty" value="' + esc(job.qty) + '" placeholder="عدد القطع"></label>';
    html += '<label class="field full"><span class="label">الشغل</span><input type="text" id="f-title" value="' + esc(job.title) + '" placeholder="مثال: رول أب لمعرض"></label>';
    html += '<label class="field"><span class="label">المقاس (سم)</span><input type="text" id="f-size" value="' + esc(job.size) + '" placeholder="85×200" inputmode="text"></label>';
    html += '<label class="field"><span class="label">السعر (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" id="f-price" value="' + esc(job.price) + '" placeholder="اختياري"><span class="hint" id="f-pricehint"></span></label>';
    html += '</div>';

    var materialNames = db.prices.map(function (item) { return String(item.name).trim(); }).filter(Boolean);
    html += '<div class="field"><span class="label">الخامة</span><div class="chips" id="materials">';
    materialNames.forEach(function (m) {
      html += '<button type="button" class="tag' + (job.material === m ? ' on' : '') + '" data-material="' + esc(m) + '">' + esc(m) + '</button>';
    });
    html += '</div><input type="text" id="f-material" value="' + esc(job.material) + '" placeholder="أو اكتب الخامة"></div>';

    html += '<div class="field"><span class="label">التشطيب</span><div class="chips" id="finishes">';
    html += '<button type="button" class="tag' + (job.finish.length === 0 ? ' on' : '') + '" data-finish="__none">بدون</button>';
    FINISHES.forEach(function (f) {
      html += '<button type="button" class="tag' + (job.finish.indexOf(f) !== -1 ? ' on' : '') + '" data-finish="' + esc(f) + '">' + esc(f) + '</button>';
    });
    html += '</div></div>';

    html += '<div class="field"><span class="label">الأمتار</span><p class="m2-line" id="f-m2"></p></div>';

    html += '<div class="grid">';
    html += '<label class="field"><span class="label">تاريخ البدء</span><input type="date" id="f-start" value="' + esc(job.start) + '"></label>';
    html += '<label class="field"><span class="label">الديدلاين</span><input type="date" id="f-deadline" value="' + esc(job.deadline) + '"></label>';
    html += '</div>';

    html += '<label class="field"><span class="label">ملاحظات</span><input type="text" id="f-note" value="' + esc(job.note) + '" placeholder="أي تفاصيل تفتكرها"></label>';

    html += '<div class="field"><span class="label">الحالة</span><div class="chips" id="statuses">';
    STATUSES.forEach(function (s) {
      html += '<button type="button" class="tag' + (job.status === s.key ? ' on' : '') + '" data-status="' + s.key + '">' + esc(s.label) + '</button>';
    });
    html += '</div></div>';

    html += '<p class="err" id="formErr" hidden></p>';
    html += '</div>';

    html += '<div class="sheet-foot">';
    html += '<button type="button" class="btn primary" data-act="save">حفظ</button>';
    html += '<button type="button" class="btn ghost" data-act="sheet-close">إلغاء</button>';
    if (editing) html += '<button type="button" class="btn danger" id="delBtn" data-act="delete">حذف الشغل</button>';
    html += '</div>';

    html += '</div></div>';
    sheetHost.innerHTML = html;
    document.body.style.overflow = 'hidden';

    var form = document.getElementById('jobForm');
    form.addEventListener('input', function (event) {
      if (event.target && event.target.id === 'f-price') ui.priceTouched = true;
      updateFormM2();
    });
    form.addEventListener('click', function (event) {
      var mat = event.target.closest('[data-material]');
      if (mat) {
        var value = mat.getAttribute('data-material');
        var input = document.getElementById('f-material');
        var next = input.value === value ? '' : value;
        input.value = next;
        syncTags('#materials [data-material]', 'data-material', next);
        ui.priceTouched = false;
        updateFormM2();
        return;
      }
      var fin = event.target.closest('[data-finish]');
      if (fin) {
        var f = fin.getAttribute('data-finish');
        if (f === '__none') {
          job.finish = [];
        } else {
          var at = job.finish.indexOf(f);
          if (at === -1) job.finish.push(f); else job.finish.splice(at, 1);
        }
        syncFinishTags();
        return;
      }
      var st = event.target.closest('[data-status]');
      if (st) {
        job.status = st.getAttribute('data-status');
        syncTags('#statuses [data-status]', 'data-status', job.status);
        return;
      }
      var qc = event.target.closest('[data-client]');
      if (qc) {
        var name = qc.getAttribute('data-client');
        document.getElementById('f-client').value = name;
        syncTags('#quickClients [data-client]', 'data-client', name);
        var found = null;
        for (var i = 0; i < db.customers.length; i++) if (db.customers[i].name === name) found = db.customers[i];
        if (found && found.sales && !document.getElementById('f-sales').value) {
          document.getElementById('f-sales').value = found.sales;
        }
      }
    });

    updateFormM2();
  }

  function syncTags(selector, attr, value) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('on', nodes[i].getAttribute(attr) === value);
    }
  }

  function syncFinishTags() {
    var job = ui.sheet.job;
    var nodes = document.querySelectorAll('#finishes [data-finish]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-finish');
      var on = key === '__none' ? job.finish.length === 0 : job.finish.indexOf(key) !== -1;
      nodes[i].classList.toggle('on', on);
    }
  }

  function updateFormM2() {
    var node = document.getElementById('f-m2');
    if (!node) return;
    var sizeInput = document.getElementById('f-size');
    var qtyInput = document.getElementById('f-qty');
    var priceInput = document.getElementById('f-price');
    var matInput = document.getElementById('f-material');
    var hint = document.getElementById('f-pricehint');

    var m2 = m2Of({ size: sizeInput.value, qty: qtyInput.value });
    var unitPrice = priceOf(matInput.value);

    if (priceInput && unitPrice > 0 && m2 > 0 && !ui.priceTouched) {
      priceInput.value = String(Math.round(m2 * unitPrice));
    }

    var price = num(priceInput ? priceInput.value : '');
    node.textContent = m2 > 0
      ? fmt(m2) + ' م²' + (price > 0 ? ' · ' + fmt(price) + ' ج.م' : '')
      : 'اكتب المقاس والكمية وبتتحسب لوحدها';

    if (hint) {
      hint.textContent = unitPrice > 0
        ? 'سعر المتر: ' + fmt(unitPrice) + ' ج.م — السعر محسوب لوحده وتقدر تغيّره.'
        : 'مفيش سعر متر للخامة دي. حطّه من تاب الأسعار.';
    }
  }

  function saveSheet() {
    var job = ui.sheet.job;
    var clientInput = document.getElementById('f-client');
    var name = clientInput.value.trim();
    var err = document.getElementById('formErr');
    if (!name) {
      err.textContent = 'اكتب اسم العميل الأول.';
      err.hidden = false;
      clientInput.focus();
      return;
    }

    var sales = document.getElementById('f-sales').value.trim();
    var customer = null;
    for (var i = 0; i < db.customers.length; i++) {
      if (db.customers[i].name.toLowerCase() === name.toLowerCase()) customer = db.customers[i];
    }
    if (!customer) {
      customer = { id: uid('c'), name: name, sales: sales };
      db.customers.unshift(customer);
    } else if (sales && !customer.sales) {
      customer.sales = sales;
    }

    job.customerId = customer.id;
    job.title = document.getElementById('f-title').value.trim();
    job.size = document.getElementById('f-size').value.trim();
    job.qty = document.getElementById('f-qty').value.trim();
    job.material = document.getElementById('f-material').value.trim();
    job.price = document.getElementById('f-price').value.trim();
    job.note = document.getElementById('f-note').value.trim();
    job.start = document.getElementById('f-start').value;
    job.deadline = document.getElementById('f-deadline').value;
    job.updatedAt = Date.now();

    var exists = false;
    for (var j = 0; j < db.jobs.length; j++) if (db.jobs[j].id === job.id) exists = true;
    if (exists) {
      db.jobs = db.jobs.map(function (item) { return item.id === job.id ? job : item; });
    } else {
      db.jobs.unshift(job);
    }

    save();
    closeSheet();
    render();
    toast(ui.tab === 'jobs' ? 'اتحفظت' : 'اتحفظ');
  }

  /* ---------- أفعال ---------- */

  document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-act]');
    var tabBtn = event.target.closest('[data-tab]');

    if (tabBtn) {
      ui.tab = tabBtn.getAttribute('data-tab');
      closeSheet();
      render();
      return;
    }

    var unitBtn = event.target.closest('[data-unit]');
    if (unitBtn) {
      db.calcUnit = unitBtn.getAttribute('data-unit');
      save();
      renderCalc();
      return;
    }

    var matBtn = event.target.closest('[data-mat]');
    if (matBtn) {
      db.calcMaterial = matBtn.getAttribute('data-mat');
      save();
      renderCalc();
      return;
    }

    if (!target) {
      if (event.target.classList && event.target.classList.contains('sheet-back')) closeSheet();
      return;
    }

    var act = target.getAttribute('data-act');
    var id = target.getAttribute('data-id');

    if (act === 'sheet-close') { closeSheet(); return; }
    if (act === 'new') { openSheet('new', blankJob('')); return; }

    if (act === 'edit') {
      var job = db.jobs.filter(function (j) { return j.id === id; })[0];
      if (job) openSheet('edit', JSON.parse(JSON.stringify(job)));
      return;
    }

    if (act === 'advance') {
      var target2 = db.jobs.filter(function (j) { return j.id === id; })[0];
      if (!target2) return;
      var next = NEXT[target2.status];
      if (!next) return;
      target2.status = next;
      target2.updatedAt = Date.now();
      save();
      render();
      toast('الحالة: ' + statusOf(next).label);
      return;
    }

    if (act === 'duplicate') {
      var source = db.jobs.filter(function (j) { return j.id === id; })[0];
      if (!source) return;
      ui.tab = 'jobs';
      openSheet('new', blankJob(source.customerId));
      render();
      return;
    }

    if (act === 'save') { saveSheet(); return; }

    if (act === 'delete') {
      var btn = document.getElementById('delBtn');
      if (!ui.confirmDelete) {
        ui.confirmDelete = true;
        btn.classList.add('armed');
        btn.textContent = 'متأكد؟ امسح خالص';
        setTimeout(function () {
          ui.confirmDelete = false;
          if (btn) { btn.classList.remove('armed'); btn.textContent = 'حذف الشغل'; }
        }, 4000);
        return;
      }
      db.jobs = db.jobs.filter(function (j) { return j.id !== ui.sheet.job.id; });
      save();
      closeSheet();
      render();
      toast('اتمسح');
      return;
    }

    if (act === 'export') { exportBackup(); return; }
    if (act === 'import') {
      var file = document.getElementById('importFile');
      if (file) file.click();
      return;
    }

    if (act === 'calc-run') {
      var result = updateCalc();
      toast('الإجمالي ' + fmt(result.total) + ' م²' + (result.price > 0 ? ' · ' + fmt(result.price) + ' ج.م' : ''));
      return;
    }
    if (act === 'price-add') { db.prices.push({ id: uid('p'), name: '', price: '' }); save(); renderPrices(); return; }
    if (act === 'price-del') {
      db.prices = db.prices.filter(function (item) { return item.id !== id; });
      save();
      renderPrices();
      return;
    }
    if (act === 'row-add') { db.calc.push(calcRow()); save(); renderCalc(); return; }
    if (act === 'calc-clear') { db.calc = [calcRow()]; save(); renderCalc(); return; }
    if (act === 'row-del') {
      db.calc = db.calc.filter(function (r) { return r.id !== id; });
      if (!db.calc.length) db.calc = [calcRow()];
      save();
      renderCalc();
      return;
    }
  });

  document.addEventListener('input', function (event) {
    var priceInput = event.target.closest('#priceBox input');
    if (priceInput) {
      var priceRow = priceInput.closest('[data-pid]');
      var pid = priceRow ? priceRow.getAttribute('data-pid') : '';
      db.prices.forEach(function (item) {
        if (item.id !== pid) return;
        if (priceInput.classList.contains('price-name')) item.name = priceInput.value;
        else item.price = priceInput.value;
      });
      save();
      return;
    }

    var input = event.target.closest('#calcBox input[data-k]');
    if (!input) return;
    var rowNode = input.closest('[data-row]');
    var rowId = rowNode.getAttribute('data-row');
    var key = input.getAttribute('data-k');
    db.calc.forEach(function (row) { if (row.id === rowId) row[key] = input.value; });
    save();
    updateCalc();
  });

  document.addEventListener('change', function (event) {
    if (event.target && event.target.id === 'importFile') {
      var file = event.target.files && event.target.files[0];
      if (file) importBackup(file);
    }
  });

  function exportBackup() {
    var text = JSON.stringify(db, null, 1);
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var today = new Date();
    var stamp = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    a.href = url;
    a.download = 'hamdy-print-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    toast('النسخة اتنزلت');
  }

  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (error) {
        toast('الملف مش نسخة صحيحة');
        return;
      }
      var next = normalize(parsed);
      if (!next.jobs.length && !next.customers.length) {
        toast('النسخة مفيهاش شغل');
        return;
      }
      var ok = window.confirm('النسخة فيها ' + next.jobs.length + ' شغل. نستبدل اللي على الجهاز؟');
      if (!ok) return;
      db = next;
      save();
      render();
      toast('رجّعنا الشغل من النسخة');
    };
    reader.readAsText(file);
  }

  /* ---------- رسم ---------- */

  function render() {
    var open = openJobs();
    var late = open.filter(function (job) {
      var d = daysLeft(job.deadline);
      return d !== null && d < 0;
    }).length;

    sub.textContent = open.length
      ? open.length + ' شغل مفتوح' + (late ? ' · ' + late + ' متأخر' : '')
      : 'مفيش شغل مفتوح';

    var tabs = tabbar.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-tab') === ui.tab ? 'true' : 'false');
    }

    if (ui.tab === 'jobs') renderJobs();
    else if (ui.tab === 'log') renderLog();
    else if (ui.tab === 'prices') renderPrices();
    else renderCalc();

    window.scrollTo(0, 0);
  }

  render();

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncCalcBar);
    window.visualViewport.addEventListener('scroll', syncCalcBar);
  }
  window.addEventListener('orientationchange', syncCalcBar);

  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (registration) {
        registration.update().catch(function () {});
        setInterval(function () { registration.update().catch(function () {}); }, 3600000);
      }).catch(function () {});
    });
  }
})();
