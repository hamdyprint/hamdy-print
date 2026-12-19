/* حمدي برنت — لوحة شغل المطبعة
   شغل + سجل + أسعار + حاسبة أمتار وسعر. البيانات على الجهاز. */

(function () {
  'use strict';

  var KEY = 'hamdyprint.v1';
  var BUILD = '9';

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

  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  var DEFAULT_MATERIALS = ['فليكس', 'بانر', 'استيكر', 'كانفاس', 'فوم بورد', 'أكريليك', 'فينيل'];
  var DEFAULT_PRODUCTS = ['رول أب بانر 1×2', 'رول أب جلوسي 1×2', 'ستاند X', 'بوبر', 'بوب أب', 'مشبك أرضي', 'بانر بعيون', 'فينيل أرضي'];
  var NEW_PRODUCTS_V9 = ['رول أب بانر 1×2', 'رول أب جلوسي 1×2'];
  var DEFAULT_FINISHES = ['قص', 'لامينيشن', 'عيون وشرشوبة'];

  /* ---------- تخزين ---------- */

  var storageOk = true;

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function defaultMaterials() {
    return DEFAULT_MATERIALS.map(function (name) { return { id: uid('p'), name: name, price: '' }; });
  }

  function defaultProducts() {
    return DEFAULT_PRODUCTS.map(function (name) { return { id: uid('d'), name: name, price: '' }; });
  }

  function withNewProducts(list, alreadyDone) {
    if (alreadyDone) return list;
    NEW_PRODUCTS_V9.forEach(function (name) {
      var has = false;
      for (var i = 0; i < list.length; i++) if (String(list[i].name).trim() === name) has = true;
      if (!has) list.push({ id: uid('d'), name: name, price: '' });
    });
    return list;
  }

  function defaultFinishes() {
    return DEFAULT_FINISHES.map(function (name) { return { id: uid('f'), name: name, price: '' }; });
  }

  function calcRow() {
    return { id: uid('c'), w: '', h: '', qty: '1' };
  }

  function blankDb() {
    return {
      v: 1, v9: true, customers: [], jobs: [], calc: [calcRow()],
      prices: defaultMaterials(), products: defaultProducts(), finishes: defaultFinishes(),
      calcMaterial: '', calcUnit: 'cm', calcMode: 'material', calcProduct: '', calcQty: '1'
    };
  }

  function normFinish(item) {
    if (typeof item === 'string') return { name: item, price: '' };
    if (item && typeof item === 'object') return { name: String(item.name || ''), price: String(item.price == null ? '' : item.price) };
    return null;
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
          mode: 'material',
          size: item.size || '',
          qty: item.qty || '',
          material: item.material || '',
          productId: '',
          productName: '',
          finish: Array.isArray(item.finish) ? item.finish.map(normFinish).filter(Boolean) : [],
          price: item.price || '',
          discount: '',
          paid: '',
          note: item.note || '',
          createdAt: item.created || Date.now(),
          updatedAt: item.created || Date.now()
        });
      });
      var legacy = blankDb();
      legacy.customers = customers;
      legacy.jobs = jobs;
      return legacy;
    }

    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.jobs)) return blankDb();

    return {
      v: 1,
      prices: Array.isArray(raw.prices) && raw.prices.length
        ? raw.prices.map(function (item) { return { id: item.id || uid('p'), name: String(item.name || ''), price: String(item.price == null ? '' : item.price) }; })
        : defaultMaterials(),
      v9: true,
      products: withNewProducts(Array.isArray(raw.products) && raw.products.length
        ? raw.products.map(function (item) { return { id: item.id || uid('d'), name: String(item.name || ''), price: String(item.price == null ? '' : item.price) }; })
        : defaultProducts(), raw.v9),
      finishes: Array.isArray(raw.finishes) && raw.finishes.length
        ? raw.finishes.map(function (item) { return { id: item.id || uid('f'), name: String(item.name || ''), price: String(item.price == null ? '' : item.price) }; })
        : defaultFinishes(),
      calcMaterial: raw.calcMaterial || '',
      calcUnit: raw.calcUnit === 'm' ? 'm' : 'cm',
      calcMode: raw.calcMode === 'product' ? 'product' : 'material',
      calcProduct: raw.calcProduct || '',
      calcQty: raw.calcQty == null ? '1' : String(raw.calcQty),
      customers: Array.isArray(raw.customers) ? raw.customers : [],
      jobs: raw.jobs.map(function (job) {
        return {
          id: job.id || uid('j'),
          customerId: job.customerId || '',
          title: job.title || '',
          status: STATUSES.some(function (s) { return s.key === job.status; }) ? job.status : 'new',
          start: job.start || '',
          deadline: job.deadline || '',
          mode: job.mode === 'product' ? 'product' : 'material',
          size: job.size || '',
          qty: job.qty || '',
          material: job.material || '',
          productId: job.productId || '',
          productName: job.productName || '',
          finish: Array.isArray(job.finish) ? job.finish.map(normFinish).filter(Boolean) : [],
          price: job.price || '',
          discount: job.discount == null ? '' : String(job.discount),
          paid: job.paid == null ? '' : String(job.paid),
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
      .replace(/\u066C/g, '');
  }

  function num(value) {
    var n = parseFloat(normalizeDigits(value).replace(',', '.'));
    return isFinite(n) ? n : 0;
  }

  function fmt(n) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function money(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function parseSize(text) {
    var match = String(text || '').match(/(\d+(?:[.,]\d+)?)\s*(?:سم)?\s*[×xX*]\s*(\d+(?:[.,]\d+)?)/);
    if (!match) return null;
    var w = num(match[1]);
    var h = num(match[2]);
    if (w <= 0 || h <= 0) return null;
    return { w: w, h: h };
  }

  function areaOf(sizeText, qty) {
    var parsed = parseSize(sizeText);
    if (!parsed) return 0;
    return (parsed.w * parsed.h * (qty || 1)) / 10000;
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

  function priceOf(name) {
    var key = String(name || '').trim();
    if (!key) return 0;
    for (var i = 0; i < db.prices.length; i++) if (String(db.prices[i].name).trim() === key) return num(db.prices[i].price);
    return 0;
  }

  function productOf(id) {
    for (var i = 0; i < db.products.length; i++) if (db.products[i].id === id) return db.products[i];
    return null;
  }

  function finishOf(name) {
    for (var i = 0; i < db.finishes.length; i++) if (String(db.finishes[i].name).trim() === String(name).trim()) return db.finishes[i];
    return null;
  }

  function finishesTotal(job) {
    var qty = num(job.qty) || 1;
    return (job.finish || []).reduce(function (sum, item) { return sum + num(item.price) * qty; }, 0);
  }

  function jobArea(job) {
    return areaOf(job.size, num(job.qty) || 1);
  }

  function jobAutoPrice(job) {
    var qty = num(job.qty) || 1;
    var base = 0;
    if (job.mode === 'product') {
      var product = productOf(job.productId);
      if (product) base = num(product.price) * qty;
      else base = num(job.price);
    } else {
      base = jobArea(job) * priceOf(job.material);
    }
    return Math.round(base + finishesTotal(job));
  }

  function toast(text) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var node = document.createElement('div');
    node.className = 'toast';
    node.textContent = text;
    document.body.appendChild(node);
    setTimeout(function () { node.remove(); }, 2400);
  }

  /* ---------- حالة الواجهة ---------- */

  var ui = { tab: 'jobs', sheet: null, query: '', filter: 'all', confirmDelete: false, priceTouched: false };

  var view = document.getElementById('view');
  var sheetHost = document.getElementById('sheet');
  var sub = document.getElementById('sub');
  var tabbar = document.getElementById('tabbar');

  /* ---------- كارت الشغل ---------- */

  function jobCard(job) {
    var next = NEXT[job.status];
    var open = isOpen(job);
    var name = customerName(job.customerId) || 'بدون اسم';
    var s = statusOf(job.status);
    var qty = num(job.qty) || 0;
    var area = jobArea(job);
    var price = num(job.price) || jobAutoPrice(job);

    var html = '<article class="card">';
    html += '<div class="card-top"><h3 class="client">' + esc(name) + '</h3><span class="chip ' + s.tone + '">' + esc(s.label) + '</span></div>';
    if (job.title) html += '<p class="desc">' + esc(job.title) + '</p>';

    var line1 = [];
    if (job.mode === 'product') {
      if (job.productName) line1.push(esc(job.productName));
      if (qty) line1.push(qty + ' قطعة');
    } else {
      if (job.size) line1.push(esc(job.size));
      if (job.material) line1.push(esc(job.material));
      if (qty) line1.push(qty + ' قطعة');
    }
    if (line1.length) html += '<p class="meta">' + line1.join(' · ') + '</p>';

    var line2 = [];
    if (job.mode !== 'product' && area > 0) line2.push(fmt(area) + ' م²');
    if (price > 0) line2.push(money(price) + ' ج.م');
    if (line2.length) html += '<p class="meta"><b>' + line2.join('</b> · <b>') + '</b></p>';

    var discount = num(job.discount);
    var paid = num(job.paid);
    var remaining = price - discount - paid;
    if (discount > 0 || paid > 0) {
      var moneyBits = [];
      if (discount > 0) moneyBits.push('خصم ' + money(discount) + ' ج.م');
      if (paid > 0) moneyBits.push('مدفوع ' + money(paid) + ' ج.م');
      html += '<p class="meta">' + moneyBits.join(' · ') + '</p>';
    }
    if (price > 0) {
      if (remaining > 0) html += '<p class="owed">متبقي ' + money(remaining) + ' ج.م</p>';
      else html += '<p class="owed done">اتدفع بالكامل</p>';
    }

    if (job.finish && job.finish.length) {
      html += '<p class="meta">' + job.finish.map(function (f) { return esc(f.name); }).join(' · ') + '</p>';
    }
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
      var hay = [customerName(job.customerId), job.title, job.size, job.material, job.productName, job.note]
        .concat((job.finish || []).map(function (f) { return f.name; }))
        .join(' ');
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
    html += '<p>نزّل نسخة من كل شغلك وأسعارك على الجهاز. لو مسحت التطبيق أو غيّرت الموبايل، ترجّعها من هنا.</p>';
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
    var html = '<div class="section-head"><h2>الأسعار</h2><span class="count">أسعارك إنت</span></div>';
    html += '<p class="hint">كل سعر بتكتبه بيتحفظ لوحده، والحاسبة والشغل بيستخدموه على طول.</p>';

    html += '<h3 class="price-title">سعر المتر</h3>';
    html += '<div class="card" id="priceBox">';
    db.prices.forEach(function (item) {
      html += '<div class="price-row" data-pid="' + item.id + '">';
      html += '<input type="text" class="price-name" value="' + esc(item.name) + '" placeholder="اسم الخامة" autocomplete="off">';
      html += '<input type="text" inputmode="decimal" class="price-val" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للمتر</span>';
      html += '<button type="button" class="row-del" data-act="price-del" data-id="' + item.id + '" aria-label="امسح الخامة">×</button>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="price-add">+ أضف خامة</button>';

    html += '<h3 class="price-title">أسعار المنتجات</h3>';
    html += '<p class="hint">المنتج الجاهز اسمه وسعره الكامل للقطعة، من غير أمتار ولا مقاس.</p>';
    html += '<div class="card" id="productBox">';
    db.products.forEach(function (item) {
      html += '<div class="prod-row" data-did="' + item.id + '">';
      html += '<input type="text" class="prod-name" value="' + esc(item.name) + '" placeholder="اسم المنتج" autocomplete="off">';
      html += '<div class="prod-line">';
      html += '<input type="text" inputmode="decimal" class="prod-price" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للقطعة</span>';
      html += '<button type="button" class="row-del" data-act="prod-del" data-id="' + item.id + '" aria-label="امسح المنتج">×</button>';
      html += '</div>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="prod-add">+ أضف منتج</button>';

    html += '<h3 class="price-title">الإضافات</h3>';
    html += '<p class="hint">تشطيب بيتضاف على القطعة: قص، لامينيشن، عيون وشرشوبة…</p>';
    html += '<div class="card" id="finishBox">';
    db.finishes.forEach(function (item) {
      html += '<div class="price-row" data-fid="' + item.id + '">';
      html += '<input type="text" class="finish-name" value="' + esc(item.name) + '" placeholder="اسم الإضافة" autocomplete="off">';
      html += '<input type="text" inputmode="decimal" class="finish-val" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للقطعة</span>';
      html += '<button type="button" class="row-del" data-act="finish-del" data-id="' + item.id + '" aria-label="امسح الإضافة">×</button>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="finish-add">+ أضف إضافة</button>';

    view.innerHTML = html;
  }

  /* ---------- الحاسبة ---------- */

  function renderCalc() {
    var mode = db.calcMode === 'product' ? 'product' : 'material';
    var unit = db.calcUnit === 'm' ? 'm' : 'cm';
    var html = '<div class="section-head"><h2>الحاسبة</h2><span class="count">أمتار وسعر</span></div>';

    html += '<div class="chips" id="calcModes">';
    html += '<button type="button" class="tag' + (mode === 'material' ? ' on' : '') + '" data-mode="material">بالمتر</button>';
    html += '<button type="button" class="tag' + (mode === 'product' ? ' on' : '') + '" data-mode="product">منتج جاهز</button>';
    html += '</div>';

    if (mode === 'material') {
      html += '<div class="chips" id="calcUnits">';
      html += '<button type="button" class="tag' + (unit === 'cm' ? ' on' : '') + '" data-unit="cm">سنتيمتر</button>';
      html += '<button type="button" class="tag' + (unit === 'm' ? ' on' : '') + '" data-unit="m">متر</button>';
      html += '</div>';
      html += '<div class="chips" id="calcMats">';
      db.prices.forEach(function (item) {
        if (!String(item.name).trim()) return;
        var on = String(item.name).trim() === String(db.calcMaterial).trim();
        html += '<button type="button" class="tag' + (on ? ' on' : '') + '" data-mat="' + esc(item.name) + '">' + esc(item.name) + '</button>';
      });
      html += '</div>';

      html += '<div class="card" id="calcBox">';
      db.calc.forEach(function (row, index) {
        html += '<div class="calc-row" data-row="' + row.id + '">';
        html += '<label class="field"><span class="label">العرض (' + (unit === 'm' ? 'م' : 'سم') + ')</span><input type="text" inputmode="decimal" autocomplete="off" data-k="w" value="' + esc(row.w) + '" placeholder="0"></label>';
        html += '<label class="field"><span class="label">الطول (' + (unit === 'm' ? 'م' : 'سم') + ')</span><input type="text" inputmode="decimal" autocomplete="off" data-k="h" value="' + esc(row.h) + '" placeholder="0"></label>';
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
    } else {
      html += '<div class="chips" id="calcProds">';
      db.products.forEach(function (item) {
        if (!String(item.name).trim()) return;
        var on = item.id === db.calcProduct;
        html += '<button type="button" class="tag' + (on ? ' on' : '') + '" data-prod="' + item.id + '">' + esc(item.name) + '</button>';
      });
      html += '</div>';

      var selected = productOf(db.calcProduct);
      html += '<div class="card" id="calcBox">';
      if (selected) {
        html += '<p class="meta">' + esc(selected.name) + ' · ' + (num(selected.price) > 0 ? money(num(selected.price)) + ' ج.م للقطعة' : 'مفيش سعر') + '</p>';
      } else {
        html += '<p class="hint">اختار منتج من فوق.</p>';
      }
      html += '<label class="field" style="max-width:140px"><span class="label">العدد</span><input type="text" inputmode="numeric" autocomplete="off" id="calcQty" value="' + esc(db.calcQty) + '" placeholder="1"></label>';
      html += '<div class="actions" style="margin-top:14px"><button type="button" class="btn primary" data-act="calc-run">احسب</button></div>';
    }

    html += '<div class="total">';
    html += '<div><p class="k">الإجمالي</p><p class="v" id="calcTotal">0</p><p class="calc-price" id="calcPrice"></p></div>';
    html += '<p class="pieces" id="calcPieces"></p>';
    html += '</div>';
    html += '</div>';

    html += '<div class="calc-spacer"></div>';
    html += '<div class="calc-bar"><div class="calc-bar-left"><span class="k">الإجمالي</span><b id="calcBarTotal">0</b><span class="calc-bar-price" id="calcBarPrice"></span></div><span class="calc-bar-pieces" id="calcBarPieces"></span></div>';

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
    bar.style.bottom = gap > 60 ? gap + 'px' : '';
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
    var price = 0;
    var isProduct = db.calcMode === 'product';

    if (isProduct) {
      var product = productOf(db.calcProduct);
      var qty = num(db.calcQty) || 1;
      pieces = qty;
      if (product) price = Math.round(num(product.price) * qty);
    } else {
      db.calc.forEach(function (row) {
        var rowM2 = rowArea(row);
        total += rowM2;
        pieces += num(row.qty) || 1;
        var node = document.querySelector('[data-m2="' + row.id + '"]');
        if (node) node.textContent = rowM2 > 0 ? fmt(rowM2) + ' م²' : '';
      });
      price = Math.round(total * priceOf(db.calcMaterial));
    }

    var mainText;
    var subText = '';
    if (isProduct) {
      mainText = price > 0 ? money(price) + ' ج.م' : '—';
    } else {
      mainText = total > 0 ? fmt(total) + ' م²' : '0 م²';
      subText = price > 0 ? money(price) + ' ج.م' : '';
    }
    var piecesText = pieces ? pieces + ' قطعة' : '';

    var totalNode = document.getElementById('calcTotal');
    var piecesNode = document.getElementById('calcPieces');
    var barTotal = document.getElementById('calcBarTotal');
    var barPieces = document.getElementById('calcBarPieces');
    var priceNode = document.getElementById('calcPrice');
    var barPrice = document.getElementById('calcBarPrice');

    if (totalNode) totalNode.textContent = mainText;
    if (piecesNode) piecesNode.textContent = piecesText;
    if (barTotal) barTotal.textContent = mainText;
    if (barPieces) barPieces.textContent = piecesText;
    if (priceNode) priceNode.textContent = subText;
    if (barPrice) barPrice.textContent = subText;

    return { total: total, price: price, pieces: pieces };
  }

  /* ---------- شيت الشغل ---------- */

  function blankJob(customerId) {
    return {
      id: uid('j'), customerId: customerId || '', title: '', status: 'new',
      start: '', deadline: '', mode: 'material', size: '', qty: '1', material: '',
      productId: '', productName: '', finish: [], price: '', discount: '', paid: '', note: '',
      createdAt: Date.now(), updatedAt: Date.now()
    };
  }

  function openSheet(mode, job) {
    if (!Array.isArray(job.finish)) job.finish = [];
    if (job.discount == null) job.discount = '';
    if (job.paid == null) job.paid = '';
    ui.sheet = { mode: mode, job: job, client: customerName(job.customerId), sales: '' };
    var customer = customerById(job.customerId);
    if (customer) ui.sheet.sales = customer.sales || '';
    ui.confirmDelete = false;
    ui.priceTouched = num(job.price) > 0;
    renderSheet();
  }

  function closeSheet() {
    ui.sheet = null;
    sheetHost.innerHTML = '';
    document.body.style.overflow = '';
  }

  function captureSheet() {
    if (!ui.sheet) return;
    var job = ui.sheet.job;
    var get = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    if (document.getElementById('f-client')) ui.sheet.client = get('f-client');
    if (document.getElementById('f-sales')) ui.sheet.sales = get('f-sales');
    job.title = get('f-title');
    job.size = get('f-size');
    job.qty = get('f-qty');
    job.note = get('f-note');
    job.start = get('f-start');
    job.deadline = get('f-deadline');
    job.price = get('f-price');
    job.discount = get('f-discount');
    job.paid = get('f-paid');
    if (document.getElementById('f-material')) job.material = get('f-material');
  }

  function renderSheet() {
    if (!ui.sheet) { sheetHost.innerHTML = ''; return; }
    var job = ui.sheet.job;
    var editing = ui.sheet.mode === 'edit';
    var isProduct = job.mode === 'product';
    var quick = db.customers.slice(0, 6);

    var html = '<div class="sheet-back"><div class="sheet">';
    html += '<div class="grabber"></div>';
    html += '<div class="sheet-head"><h2>' + (editing ? 'تعديل الشغل' : 'شغلانة جديدة') + '</h2><button type="button" class="btn ghost" data-act="sheet-close">إغلاق</button></div>';
    html += '<div class="sheet-body" id="jobForm">';

    html += '<label class="field full"><span class="label">العميل</span><input type="text" id="f-client" value="' + esc(ui.sheet.client) + '" placeholder="اسم العميل أو الشركة" autocomplete="off"></label>';
    if (quick.length && !editing) {
      html += '<div class="chips" id="quickClients">';
      quick.forEach(function (c) {
        html += '<button type="button" class="tag' + (c.name === ui.sheet.client ? ' on' : '') + '" data-client="' + esc(c.name) + '">' + esc(c.name) + '</button>';
      });
      html += '</div>';
    }

    html += '<label class="field"><span class="label">السيلز</span><input type="text" id="f-sales" value="' + esc(ui.sheet.sales) + '" placeholder="اسم السيلز"></label>';
    html += '<label class="field"><span class="label">الشغل عبارة عن إيه</span><input type="text" id="f-title" value="' + esc(job.title) + '" placeholder="مثال: رول أب لمعرض"></label>';

    html += '<div class="field"><span class="label">النوع</span><div class="chips" id="jobModes">';
    html += '<button type="button" class="tag' + (!isProduct ? ' on' : '') + '" data-jmode="material">بالمتر</button>';
    html += '<button type="button" class="tag' + (isProduct ? ' on' : '') + '" data-jmode="product">منتج جاهز</button>';
    html += '</div></div>';

    if (isProduct) {
      html += '<div class="field"><span class="label">المنتج</span><div class="chips" id="jproducts">';
      db.products.forEach(function (item) {
        if (!String(item.name).trim()) return;
        html += '<button type="button" class="tag' + (item.id === job.productId ? ' on' : '') + '" data-jprod="' + item.id + '">' + esc(item.name) + '</button>';
      });
      html += '</div></div>';
      html += '<div class="grid">';
      html += '<label class="field"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" id="f-qty" value="' + esc(job.qty) + '" placeholder="1"></label>';
      html += '<div class="field"><span class="label">سعر القطعة</span><p class="m2-line" id="f-unitline"></p></div>';
      html += '</div>';
    } else {
      html += '<div class="field"><span class="label">الخامة</span><div class="chips" id="materials">';
      db.prices.forEach(function (item) {
        var name = String(item.name).trim();
        if (!name) return;
        html += '<button type="button" class="tag' + (job.material === name ? ' on' : '') + '" data-material="' + esc(name) + '">' + esc(name) + '</button>';
      });
      html += '</div><input type="text" id="f-material" value="' + esc(job.material) + '" placeholder="أو اكتب الخامة"></div>';
      html += '<div class="grid">';
      html += '<label class="field"><span class="label">المقاس (سم)</span><input type="text" id="f-size" value="' + esc(job.size) + '" placeholder="85×200"></label>';
      html += '<label class="field"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" id="f-qty" value="' + esc(job.qty) + '" placeholder="1"></label>';
      html += '</div>';
      html += '<div class="field"><span class="label">سعر المتر</span><p class="m2-line" id="f-unitline"></p></div>';
    }

    html += '<div class="field"><span class="label">إضافات (اختياري)</span><div class="chips" id="jfinishes">';
    db.finishes.forEach(function (item) {
      var name = String(item.name).trim();
      if (!name) return;
      var on = (job.finish || []).some(function (f) { return f.name === name; });
      var price = num(item.price);
      html += '<button type="button" class="tag' + (on ? ' on' : '') + '" data-jfinish="' + esc(name) + '">' + esc(name) + (price > 0 ? ' +' + money(price) : '') + '</button>';
    });
    html += '</div></div>';

    html += '<div class="grid">';
    html += '<label class="field"><span class="label">الإجمالي (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" id="f-price" value="' + esc(job.price) + '" placeholder="0"><span class="hint" id="f-pricehint"></span></label>';
    html += '<label class="field"><span class="label">خصم (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" id="f-discount" value="' + esc(job.discount) + '" placeholder="0"></label>';
    html += '</div>';

    html += '<div class="grid">';
    html += '<label class="field"><span class="label">المدفوع (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" id="f-paid" value="' + esc(job.paid) + '" placeholder="0"></label>';
    html += '<div class="field"><span class="label">المتبقي</span><p class="m2-line" id="f-remaining">—</p></div>';
    html += '</div>';

    html += '<div class="grid">';
    html += '<label class="field"><span class="label">تاريخ البدء</span><input type="date" id="f-start" value="' + esc(job.start) + '"></label>';
    html += '<label class="field"><span class="label">الديدلاين</span><input type="date" id="f-deadline" value="' + esc(job.deadline) + '"></label>';
    html += '</div>';

    html += '<div class="field"><span class="label">الحالة</span><div class="chips" id="statuses">';
    STATUSES.forEach(function (s) {
      html += '<button type="button" class="tag' + (job.status === s.key ? ' on' : '') + '" data-status="' + s.key + '">' + esc(s.label) + '</button>';
    });
    html += '</div></div>';

    html += '<label class="field"><span class="label">ملاحظات</span><input type="text" id="f-note" value="' + esc(job.note) + '" placeholder="أي تفاصيل تفتكرها"></label>';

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
      updateSheetTotals();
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
        updateSheetTotals();
        return;
      }
      var fin = event.target.closest('[data-jfinish]');
      if (fin) {
        var name = fin.getAttribute('data-jfinish');
        var at = -1;
        for (var i = 0; i < job.finish.length; i++) if (job.finish[i].name === name) at = i;
        if (at === -1) {
          var config = finishOf(name);
          job.finish.push({ name: name, price: config ? String(config.price) : '' });
        } else {
          job.finish.splice(at, 1);
        }
        fin.classList.toggle('on');
        ui.priceTouched = false;
        updateSheetTotals();
        return;
      }
      var st = event.target.closest('[data-status]');
      if (st) {
        job.status = st.getAttribute('data-status');
        syncTags('#statuses [data-status]', 'data-status', job.status);
        return;
      }
      var jm = event.target.closest('[data-jmode]');
      if (jm) {
        captureSheet();
        job.mode = jm.getAttribute('data-jmode') === 'product' ? 'product' : 'material';
        ui.priceTouched = false;
        renderSheet();
        return;
      }
      var jp = event.target.closest('[data-jprod]');
      if (jp) {
        captureSheet();
        var product = productOf(jp.getAttribute('data-jprod'));
        job.productId = product ? product.id : '';
        job.productName = product ? product.name : '';
        job.size = '';
        ui.priceTouched = false;
        renderSheet();
        return;
      }
      var qc = event.target.closest('[data-client]');
      if (qc) {
        var clientName = qc.getAttribute('data-client');
        document.getElementById('f-client').value = clientName;
        ui.sheet.client = clientName;
        syncTags('#quickClients [data-client]', 'data-client', clientName);
        var found = null;
        for (var k = 0; k < db.customers.length; k++) if (db.customers[k].name === clientName) found = db.customers[k];
        if (found && found.sales && !document.getElementById('f-sales').value) {
          document.getElementById('f-sales').value = found.sales;
          ui.sheet.sales = found.sales;
        }
      }
    });

    updateSheetTotals();
  }

  function syncTags(selector, attr, value) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('on', nodes[i].getAttribute(attr) === value);
  }

  function updateSheetTotals() {
    if (!ui.sheet) return;
    var job = ui.sheet.job;
    var node = document.getElementById('f-unitline');
    if (!node) return;
    var sizeInput = document.getElementById('f-size');
    var qtyInput = document.getElementById('f-qty');
    var priceInput = document.getElementById('f-price');
    var discountInput = document.getElementById('f-discount');
    var paidInput = document.getElementById('f-paid');
    var hint = document.getElementById('f-pricehint');
    var remainingNode = document.getElementById('f-remaining');

    var qty = num(qtyInput.value) || 1;
    var area = sizeInput ? areaOf(sizeInput.value, qty) : 0;
    var base = 0;
    var unitText = '';
    var hintText = '';

    if (job.mode === 'product') {
      var product = productOf(job.productId);
      if (product && num(product.price) > 0) {
        base = num(product.price) * qty;
        unitText = money(num(product.price)) + ' ج.م × ' + qty + ' قطعة';
        hintText = 'سعر القطعة ' + money(num(product.price)) + ' ج.م × ' + qty;
      } else {
        unitText = 'اختار منتج بسعر من تاب الأسعار';
        hintText = 'مفيش سعر للمنتج ده. حطّه من تاب الأسعار.';
      }
    } else {
      var matInput = document.getElementById('f-material');
      var unitPrice = priceOf(matInput ? matInput.value : '');
      base = area * unitPrice;
      unitText = unitPrice > 0
        ? money(unitPrice) + ' ج.م للمتر × ' + fmt(area) + ' م²'
        : 'مفيش سعر متر للخامة دي';
      hintText = unitPrice > 0
        ? 'سعر المتر ' + money(unitPrice) + ' ج.م × ' + fmt(area) + ' م²'
        : 'حطّ سعر المتر من تاب الأسعار.';
    }

    var finTotal = job.finish.reduce(function (sum, f) { return sum + num(f.price) * qty; }, 0);
    var auto = Math.round(base + finTotal);

    if (!ui.priceTouched && priceInput) {
      priceInput.value = auto > 0 ? String(auto) : '';
    }

    node.textContent = unitText;

    var total = num(priceInput ? priceInput.value : '');
    var discount = num(discountInput ? discountInput.value : '');
    var paid = num(paidInput ? paidInput.value : '');
    var remaining = total - discount - paid;

    if (hint) {
      hint.textContent = hintText + (finTotal > 0 ? ' + إضافات ' + money(finTotal) + ' ج.م' : '') + (ui.priceTouched ? ' — السعر اللي كتبته هو المعتمد.' : '');
    }

    if (remainingNode) {
      if (total <= 0) {
        remainingNode.textContent = '—';
        remainingNode.className = 'm2-line';
      } else if (remaining > 0) {
        remainingNode.textContent = money(remaining) + ' ج.م';
        remainingNode.className = 'm2-line owed';
      } else if (remaining === 0) {
        remainingNode.textContent = 'خلص';
        remainingNode.className = 'm2-line owed done';
      } else {
        remainingNode.textContent = 'دفع زيادة ' + money(Math.abs(remaining)) + ' ج.م';
        remainingNode.className = 'm2-line owed done';
      }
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
    job.qty = document.getElementById('f-qty').value.trim();
    job.note = document.getElementById('f-note').value.trim();
    job.start = document.getElementById('f-start').value;
    job.deadline = document.getElementById('f-deadline').value;
    job.price = document.getElementById('f-price').value.trim();
    job.discount = document.getElementById('f-discount').value.trim();
    job.paid = document.getElementById('f-paid').value.trim();
    if (job.mode === 'material') {
      var sizeEl = document.getElementById('f-size');
      var matEl = document.getElementById('f-material');
      job.size = sizeEl ? sizeEl.value.trim() : '';
      job.material = matEl ? matEl.value.trim() : '';
      job.productId = '';
      job.productName = '';
    } else {
      job.size = '';
      job.material = '';
      var product = productOf(job.productId);
      job.productName = product ? product.name : job.productName;
    }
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
    toast('اتحفظ');
  }

  /* ---------- الحفظ التلقائي ---------- */

  var saveTimer = null;

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      save();
    }, 400);
  }

  /* ---------- نسخة احتياطية ---------- */

  function exportData() {
    var payload = JSON.stringify(db, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var now = new Date();
    var stamp = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'hamdy-print-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
    toast('النسخة اتنزّلت');
  }

  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        db = normalize(parsed);
        save();
        render();
        toast('البيانات اترجعت');
      } catch (error) {
        toast('الملف مش نسخة صحيحة');
      }
    };
    reader.onerror = function () { toast('مش قادر يقرا الملف'); };
    reader.readAsText(file);
  }

  /* ---------- أحداث الشاشات ---------- */

  function findPriceRow(node) {
    return node && node.closest ? node.closest('[data-pid]') : null;
  }

  function findFinishRow(node) {
    return node && node.closest ? node.closest('[data-fid]') : null;
  }

  function findProdRow(node) {
    return node && node.closest ? node.closest('[data-did]') : null;
  }

  function onViewInput(event) {
    var target = event.target;
    if (!target) return;

    var priceRow = findPriceRow(target);
    if (priceRow) {
      var pid = priceRow.getAttribute('data-pid');
      for (var i = 0; i < db.prices.length; i++) {
        if (db.prices[i].id !== pid) continue;
        if (target.classList.contains('price-name')) db.prices[i].name = target.value;
        if (target.classList.contains('price-val')) db.prices[i].price = target.value;
      }
      scheduleSave();
      return;
    }

    var finishRow = findFinishRow(target);
    if (finishRow) {
      var fid = finishRow.getAttribute('data-fid');
      for (var j = 0; j < db.finishes.length; j++) {
        if (db.finishes[j].id !== fid) continue;
        if (target.classList.contains('finish-name')) db.finishes[j].name = target.value;
        if (target.classList.contains('finish-val')) db.finishes[j].price = target.value;
      }
      scheduleSave();
      return;
    }

    var prodRow = findProdRow(target);
    if (prodRow) {
      var did = prodRow.getAttribute('data-did');
      for (var k = 0; k < db.products.length; k++) {
        if (db.products[k].id !== did) continue;
        if (target.classList.contains('prod-name')) db.products[k].name = target.value;
        if (target.classList.contains('prod-size')) db.products[k].size = target.value;
        if (target.classList.contains('prod-price')) db.products[k].price = target.value;
      }
      scheduleSave();
      return;
    }

    var calcRowNode = target.closest ? target.closest('[data-row]') : null;
    if (calcRowNode && target.getAttribute('data-k')) {
      var rowId = calcRowNode.getAttribute('data-row');
      var key = target.getAttribute('data-k');
      for (var m = 0; m < db.calc.length; m++) {
        if (db.calc[m].id !== rowId) continue;
        db.calc[m][key] = target.value;
      }
      scheduleSave();
      updateCalc();
      return;
    }

    if (target.id === 'calcQty') {
      db.calcQty = target.value;
      scheduleSave();
      updateCalc();
    }
  }

  function onViewClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var actNode = target.closest('[data-act]');
    var act = actNode ? actNode.getAttribute('data-act') : '';

    var modeNode = target.closest('[data-mode]');
    if (modeNode) {
      db.calcMode = modeNode.getAttribute('data-mode') === 'product' ? 'product' : 'material';
      save();
      renderCalc();
      return;
    }

    var unitNode = target.closest('[data-unit]');
    if (unitNode) {
      db.calcUnit = unitNode.getAttribute('data-unit') === 'm' ? 'm' : 'cm';
      save();
      renderCalc();
      return;
    }

    var matNode = target.closest('[data-mat]');
    if (matNode) {
      db.calcMaterial = matNode.getAttribute('data-mat');
      save();
      syncTags('#calcMats [data-mat]', 'data-mat', db.calcMaterial);
      updateCalc();
      return;
    }

    var prodNode = target.closest('[data-prod]');
    if (prodNode) {
      db.calcProduct = prodNode.getAttribute('data-prod');
      save();
      renderCalc();
      return;
    }

    if (!act) return;

    switch (act) {
      case 'new':
        openSheet('new', blankJob(''));
        break;

      case 'edit': {
        var jobId = actNode.getAttribute('data-id');
        var found = null;
        for (var i = 0; i < db.jobs.length; i++) if (db.jobs[i].id === jobId) found = db.jobs[i];
        if (found) openSheet('edit', JSON.parse(JSON.stringify(found)));
        break;
      }

      case 'advance': {
        var advId = actNode.getAttribute('data-id');
        db.jobs = db.jobs.map(function (job) {
          if (job.id !== advId) return job;
          var next = NEXT[job.status];
          if (!next) return job;
          var copy = JSON.parse(JSON.stringify(job));
          copy.status = next;
          copy.updatedAt = Date.now();
          return copy;
        });
        save();
        render();
        toast('اتنقل للمرحلة اللي بعدها');
        break;
      }

      case 'duplicate': {
        var dupId = actNode.getAttribute('data-id');
        var source = null;
        for (var s = 0; s < db.jobs.length; s++) if (db.jobs[s].id === dupId) source = db.jobs[s];
        if (source) {
          var copy = blankJob(source.customerId);
          copy.mode = source.mode;
          copy.size = source.size;
          copy.qty = source.qty;
          copy.material = source.material;
          copy.productId = source.productId;
          copy.productName = source.productName;
          copy.finish = JSON.parse(JSON.stringify(source.finish || []));
          openSheet('new', copy);
        }
        break;
      }

      case 'price-add':
        db.prices.push({ id: uid('p'), name: '', price: '' });
        save();
        renderPrices();
        break;

      case 'price-del': {
        var delPid = actNode.getAttribute('data-id');
        db.prices = db.prices.filter(function (item) { return item.id !== delPid; });
        save();
        renderPrices();
        break;
      }

      case 'prod-add':
        db.products.push({ id: uid('d'), name: '', size: '', price: '' });
        save();
        renderPrices();
        break;

      case 'prod-del': {
        var delDid = actNode.getAttribute('data-id');
        db.products = db.products.filter(function (item) { return item.id !== delDid; });
        save();
        renderPrices();
        break;
      }

      case 'finish-add':
        db.finishes.push({ id: uid('f'), name: '', price: '' });
        save();
        renderPrices();
        break;

      case 'finish-del': {
        var delFid = actNode.getAttribute('data-id');
        db.finishes = db.finishes.filter(function (item) { return item.id !== delFid; });
        save();
        renderPrices();
        break;
      }

      case 'calc-run': {
        var result = updateCalc();
        if (result.total > 0 || result.price > 0) toast('الحساب اتحدّث');
        else toast('اكتب المقاس والكمية');
        break;
      }

      case 'row-add':
        db.calc.push(calcRow());
        save();
        renderCalc();
        break;

      case 'row-del': {
        var rowId = actNode.getAttribute('data-id');
        db.calc = db.calc.filter(function (row) { return row.id !== rowId; });
        if (!db.calc.length) db.calc = [calcRow()];
        save();
        renderCalc();
        break;
      }

      case 'calc-clear':
        db.calc = [calcRow()];
        db.calcQty = '1';
        save();
        renderCalc();
        toast('اتمسح');
        break;

      case 'export':
        exportData();
        break;

      case 'import': {
        var fileInput = document.getElementById('importFile');
        if (fileInput) fileInput.click();
        break;
      }
    }
  }

  function onViewChange(event) {
    var target = event.target;
    if (target && target.id === 'importFile' && target.files && target.files[0]) {
      importData(target.files[0]);
      target.value = '';
    }
  }

  /* ---------- أحداث الشيت ---------- */

  function onSheetClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.classList.contains('sheet-back')) {
      closeSheet();
      return;
    }
    var actNode = target.closest('[data-act]');
    if (!actNode) return;
    var act = actNode.getAttribute('data-act');
    if (act === 'sheet-close') {
      closeSheet();
      return;
    }
    if (act === 'save') {
      saveSheet();
      return;
    }
    if (act === 'delete') {
      if (!ui.confirmDelete) {
        ui.confirmDelete = true;
        actNode.textContent = 'متأكد؟ اضغط تاني';
        actNode.classList.add('confirm');
        return;
      }
      var id = ui.sheet.job.id;
      db.jobs = db.jobs.filter(function (job) { return job.id !== id; });
      save();
      closeSheet();
      render();
      toast('الشغل اتمسح');
    }
  }

  /* ---------- الشاشات ---------- */

  function setTab(tab) {
    ui.tab = tab;
    var buttons = tabbar.querySelectorAll('[data-tab]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('on', buttons[i].getAttribute('data-tab') === tab);
    }
    if (sub) {
      sub.textContent = tab === 'jobs' ? 'شغل المطبعة' : tab === 'log' ? 'كل الشغل' : tab === 'prices' ? 'أسعارك' : 'أمتار وسعر';
    }
    render();
  }

  function render() {
    if (ui.tab === 'log') renderLog();
    else if (ui.tab === 'prices') renderPrices();
    else if (ui.tab === 'calc') renderCalc();
    else renderJobs();
    window.scrollTo(0, 0);
  }

  /* ---------- التشغيل ---------- */

  tabbar.addEventListener('click', function (event) {
    var button = event.target.closest('[data-tab]');
    if (!button) return;
    if (ui.sheet) closeSheet();
    setTab(button.getAttribute('data-tab'));
  });

  view.addEventListener('input', onViewInput);
  view.addEventListener('click', onViewClick);
  view.addEventListener('change', onViewChange);
  sheetHost.addEventListener('click', onSheetClick);

  window.addEventListener('resize', syncCalcBar);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncCalcBar);
    window.visualViewport.addEventListener('scroll', syncCalcBar);
  }

  setTab('jobs');

  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (reg && reg.update) reg.update();
      }).catch(function () {});
    });
  }
})();
