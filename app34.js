/* حمدي برنت - لوحة شغل المطبعة
   النهارده · الشغل · المطبعة · الحاسبة · العملاء · فواتير. البيانات على الجهاز. */

(function () {
  'use strict';

  var KEY = 'hamdyprint.v1';
  var BUILD = '44';

  var STATUSES = [
    { key: 'new', label: 'جديد', tone: 'grey' },
    { key: 'work', label: 'شغال', tone: 'orange' },
    { key: 'ready', label: 'جاهز', tone: 'teal' },
    { key: 'done', label: 'اتسلّم', tone: 'green' }
  ];

  var NEXT = { new: 'work', work: 'ready', ready: 'done', done: null };
  var NEXT_LABEL = { new: 'ابدأ الشغل', work: 'خلصت', ready: 'اتسلّم' };

  var TYPES = ['رول أب', 'بوب أب', 'بانر', 'فينيل', 'استيكر', 'كانفس', 'طباعة وقطع', 'أخرى'];

  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var WEEKDAYS = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  var DEFAULT_MATERIALS = ['فليكس', 'بانر', 'استيكر', 'كانفاس', 'فوم بورد', 'أكريليك', 'فينيل'];
  var DEFAULT_PRODUCTS = ['رول أب بانر 1×2', 'رول أب جلوسي 1×2', 'ستاند X', 'بوبر', 'بوب أب', 'مشبك أرضي', 'بانر بعيون', 'فينيل أرضي'];
  var DEFAULT_FINISHES = ['لحام', 'عيون', 'قص', 'كابوليتش', 'بادج', 'تركيب'];
  var EXTRA_FINISHES = ['لامينيشن', 'عيون وشرشوبة'];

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

  function defaultFinishes() {
    return DEFAULT_FINISHES.map(function (name) { return { id: uid('f'), name: name, price: '' }; });
  }

  function calcRow(material) {
    return { id: uid('c'), w: '', h: '', qty: '1', material: str(material) };
  }

  function blankDb() {
    return {
      v: 2,
      seq: { year: new Date().getFullYear(), n: 0 },
      customers: [],
      jobs: [],
      prices: defaultMaterials(),
      products: defaultProducts(),
      finishes: defaultFinishes(),
      minCharge: '',
      salesNames: [],
      calc: [calcRow()],
      calcMaterial: '',
      calcUnit: 'cm',
      calcMode: 'material',
      calcProduct: '',
      calcQty: '1'
    };
  }

  function str(value) {
    return value == null ? '' : String(value);
  }

  function normFinish(item) {
    if (typeof item === 'string') return { name: item, price: '' };
    if (item && typeof item === 'object') return { name: str(item.name), price: str(item.price) };
    return null;
  }

  function normPrices(list, defaults) {
    if (!Array.isArray(list) || !list.length) return defaults();
    return list.map(function (item) {
      return { id: item.id || uid('x'), name: str(item.name), price: str(item.price) };
    });
  }

  function ensureNames(list, names) {
    names.forEach(function (name) {
      var has = false;
      for (var i = 0; i < list.length; i++) if (str(list[i].name).trim() === name) has = true;
      if (!has) list.push({ id: uid('x'), name: name, price: '' });
    });
    return list;
  }

  function mapStatus(status) {
    if (status === 'press') return 'press';
    if (status === 'done') return 'done';
    if (status === 'ready') return 'ready';
    if (status === 'cancel') return 'cancel';
    if (status === 'new') return 'new';
    if (status === 'design' || status === 'approve' || status === 'print' || status === 'finish') return 'work';
    return 'new';
  }

  function normalize(raw) {
    if (Array.isArray(raw)) raw = { jobs: raw };

    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.jobs)) return blankDb();

    var prices = normPrices(raw.prices, defaultMaterials);
    var products = normPrices(raw.products, defaultProducts);
    var finishes = normPrices(raw.finishes, defaultFinishes);

    if (!raw.v10) {
      ensureNames(products, DEFAULT_PRODUCTS);
      ensureNames(finishes, DEFAULT_FINISHES.concat(EXTRA_FINISHES));
    }

    var customers = Array.isArray(raw.customers) ? raw.customers.map(function (item) {
      var inv = item.invoice && typeof item.invoice === 'object' ? item.invoice : {};
      return {
        id: item.id || uid('c'), name: str(item.name), phone: str(item.phone), sales: str(item.sales), createdAt: item.createdAt || Date.now(),
        invoice: {
          desc: str(inv.desc),
          total: str(inv.total),
          paid: str(inv.paid),
          locked: !!inv.locked,
          lockedAt: inv.lockedAt || 0
        }
      };
    }) : [];

    var salesNames = Array.isArray(raw.salesNames) ? raw.salesNames.filter(Boolean).map(str) : [];

    var year = new Date().getFullYear();
    var seq = raw.seq && typeof raw.seq === 'object' ? { year: raw.seq.year || year, n: raw.seq.n || 0 } : { year: year, n: 0 };

    var jobs = raw.jobs.map(function (job) {
      var mode = job.mode === 'product' ? 'product' : 'material';
      var finish = Array.isArray(job.finish) ? job.finish.map(normFinish).filter(Boolean) : [];
      var priceManual = !!job.priceManual || job.priceEdited === true || num(job.price) > 0;
      var st = mapStatus(job.status);
      var out = {
        id: job.id || uid('j'),
        no: str(job.no),
        customerId: str(job.customerId),
        sales: str(job.sales),
        type: str(job.type),
        desc: str(job.title || job.desc),
        status: st,
        mode: mode,
        size: mode === 'product' ? '' : str(job.size),
        qty: job.qty == null || job.qty === '' ? '1' : str(job.qty),
        unit: job.unit === 'm' ? 'm' : 'cm',
        material: str(job.material),
        lines: Array.isArray(job.lines) ? job.lines.map(function (line) {
          return {
            id: line && line.id ? line.id : uid('l'),
            w: str(line && line.w),
            h: str(line && line.h),
            qty: line && line.qty != null && line.qty !== '' ? str(line.qty) : '1',
            material: str(line && line.material)
          };
        }) : [],
        productId: str(job.productId),
        productName: str(job.productName),
        finish: finish,
        price: str(job.price),
        priceManual: priceManual,
        discount: str(job.discount),
        deposit: str(job.deposit),
        payments: Array.isArray(job.payments) ? job.payments.map(function (pay) {
          return { id: str(pay.id) || uid('p'), amount: str(pay.amount), at: pay.at || Date.now() };
        }) : [],
        paid: str(job.paid),
        start: str(job.start),
        due: str(job.due || job.deadline),
        note: str(job.note),
        photo: str(job.photo),
        photos: (function (list, single) {
          var arr = Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string' && x; }) : [];
          if (!arr.length && single) arr = [str(single)];
          return arr;
        })(job.photos, job.photo),
        createdAt: job.createdAt || Date.now(),
        updatedAt: job.updatedAt || job.createdAt || Date.now(),
        finished: !!job.finished || st === 'done' || st === 'ready',
        finishedAt: job.finishedAt || 0,
        pressAt: job.pressAt || 0
      };
      if (mode === 'product' && !out.productName && out.productId) {
        var product = null;
        for (var i = 0; i < products.length; i++) if (products[i].id === out.productId) product = products[i];
        if (product) out.productName = product.name;
      }
      if (out.sales && salesNames.indexOf(out.sales) === -1) salesNames.push(out.sales);
      return out;
    });

    jobs.sort(function (a, b) { return a.createdAt - b.createdAt; });
    jobs.forEach(function (job) {
      if (!job.no) {
        seq.n += 1;
        job.no = seq.year + '-' + ('00' + seq.n).slice(-3);
      } else {
        var parts = job.no.split('-');
        var n = parseInt(parts[1], 10);
        if (n > seq.n) seq.n = n;
      }
    });

    return {
      v: 2,
      v10: true,
      seq: seq,
      customers: customers,
      jobs: jobs,
      prices: prices,
      products: products,
      finishes: finishes,
      minCharge: str(raw.minCharge),
      salesNames: salesNames,
      calc: Array.isArray(raw.calc) && raw.calc.length ? raw.calc.map(function (row) {
        return { id: row.id || uid('c'), w: str(row.w), h: str(row.h), qty: row.qty == null || row.qty === '' ? '1' : str(row.qty), material: str(row.material || raw.calcMaterial) };
      }) : [calcRow(str(raw.calcMaterial))],
      calcMaterial: str(raw.calcMaterial),
      calcUnit: raw.calcUnit === 'm' ? 'm' : 'cm',
      calcMode: raw.calcMode === 'product' ? 'product' : 'material',
      calcProduct: str(raw.calcProduct),
      calcQty: raw.calcQty == null || raw.calcQty === '' ? '1' : str(raw.calcQty)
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
      toast('مساحة التخزين اتملّت. امسح صورة قديمة من شغل قديم.');
    }
  }

  var saveTimer = null;

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      save();
    }, 400);
  }

  /* ---------- أدوات ---------- */

  function esc(value) {
    return str(value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function normalizeDigits(value) {
    return str(value)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\u066B\u060C]/g, '.')
      .replace(/\u066C/g, '');
  }

  function num(value) {
    var n = parseFloat(normalizeDigits(value).replace(/,/g, '.'));
    return isFinite(n) ? n : 0;
  }

  function fmt(n) {
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function money(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function parseSize(text) {
    var match = normalizeDigits(str(text)).match(/(\d+(?:[.,]\d+)?)\s*(?:سم)?\s*[×xX*]\s*(\d+(?:[.,]\d+)?)/);
    if (!match) return null;
    var w = num(match[1]);
    var h = num(match[2]);
    if (w <= 0 || h <= 0) return null;
    return { w: w, h: h };
  }

  function areaOf(sizeText, qty, unit) {
    var parsed = parseSize(sizeText);
    if (!parsed) return 0;
    var area = unit === 'm' ? parsed.w * parsed.h : (parsed.w * parsed.h) / 10000;
    return area * (qty || 1);
  }

  function extraLines(job) {
    if (!job || !Array.isArray(job.lines)) return [];
    return job.lines.filter(function (line) { return line && typeof line === 'object'; });
  }

  function lineSize(line) {
    var w = str(line && line.w).trim();
    var h = str(line && line.h).trim();
    return w && h ? w + '×' + h : '';
  }

  function lineArea(line, unit) {
    return areaOf(lineSize(line), num(line && line.qty) || 1, unit);
  }

  function jobQtyTotal(job) {
    var qty = num(job.qty) || 1;
    extraLines(job).forEach(function (line) { qty += num(line.qty) || 1; });
    return qty;
  }

  function jobLineList(job) {
    var unit = job.unit;
    var list = [];
    if (job.mode === 'product') return list;
    list.push({ size: job.size, area: areaOf(job.size, num(job.qty) || 1, unit), material: job.material, qty: num(job.qty) || 1 });
    extraLines(job).forEach(function (line) {
      list.push({ size: lineSize(line), area: lineArea(line, unit), material: str(line.material), qty: num(line.qty) || 1 });
    });
    return list;
  }

  function jobSizeLabel(job) {
    var extras = extraLines(job).length;
    if (!extras) return job.size;
    var first = job.size || lineSize(extraLines(job)[0]);
    return (first ? first + ' ' : '') + '+' + extras + ' سطر';
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function linePrice(area, rate) {
    return Math.round(round2(area) * rate);
  }

  function statusOf(key) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i].key === key) return STATUSES[i];
    if (key === 'press') return { key: 'press', label: 'في المطبعة', tone: 'orange' };
    if (key === 'cancel') return { key: 'cancel', label: 'ملغي', tone: 'grey' };
    return STATUSES[0];
  }

  function isOpen(job) {
    return job.status !== 'done' && job.status !== 'cancel';
  }

  function customerById(id) {
    for (var i = 0; i < db.customers.length; i++) if (db.customers[i].id === id) return db.customers[i];
    return null;
  }

  function customerName(id) {
    var customer = customerById(id);
    return customer ? customer.name : '';
  }

  function priceOf(name) {
    var key = str(name).trim();
    if (!key) return 0;
    for (var i = 0; i < db.prices.length; i++) if (str(db.prices[i].name).trim() === key) return num(db.prices[i].price);
    return 0;
  }

  function productOf(id) {
    for (var i = 0; i < db.products.length; i++) if (db.products[i].id === id) return db.products[i];
    return null;
  }

  function finishOf(name) {
    for (var i = 0; i < db.finishes.length; i++) if (str(db.finishes[i].name).trim() === str(name).trim()) return db.finishes[i];
    return null;
  }

  function jobArea(job) {
    if (job.mode === 'product') return 0;
    var total = round2(areaOf(job.size, num(job.qty) || 1, job.unit));
    extraLines(job).forEach(function (line) { total += round2(lineArea(line, job.unit)); });
    return round2(total);
  }

  function jobFinishes(job) {
    var qty = jobQtyTotal(job);
    return (job.finish || []).reduce(function (sum, f) { return sum + num(f.price) * qty; }, 0);
  }

  function jobBase(job) {
    var qty = num(job.qty) || 1;
    if (job.mode === 'product') {
      var product = productOf(job.productId);
      return product ? num(product.price) * qty : 0;
    }
    var base = linePrice(areaOf(job.size, qty, job.unit), priceOf(job.material));
    extraLines(job).forEach(function (line) { base += linePrice(lineArea(line, job.unit), priceOf(line.material)); });
    return base;
  }

  function jobComputed(job) {
    var total = jobBase(job) + jobFinishes(job);
    var min = num(db.minCharge);
    if (total > 0 && min > 0 && total < min) total = min;
    return Math.round(total);
  }

  function jobTotal(job) {
    if (job.priceManual && num(job.price) > 0) return num(job.price);
    var computed = jobComputed(job);
    return computed > 0 ? computed : num(job.price);
  }

  function paymentsSum(job) {
    var list = Array.isArray(job.payments) ? job.payments : [];
    var sum = 0;
    list.forEach(function (pay) { sum += num(pay.amount); });
    return sum;
  }

  function jobPaid(job) {
    return num(job.deposit) + num(job.paid) + paymentsSum(job);
  }

  function jobBalance(job) {
    return jobTotal(job) - num(job.discount) - jobPaid(job);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function addDaysISO(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function parseISO(iso) {
    if (!iso) return null;
    var parts = str(iso).split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!y || !m || !d) return null;
    return { y: y, m: m, d: d };
  }

  function fmtDate(iso) {
    var p = parseISO(iso);
    if (!p) return '';
    var thisYear = new Date().getFullYear();
    return p.d + ' ' + MONTHS[p.m - 1] + (p.y === thisYear ? '' : ' ' + p.y);
  }

  function daysLeft(iso) {
    var p = parseISO(iso);
    if (!p) return null;
    var now = new Date();
    var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.UTC(p.y, p.m - 1, p.d) - today) / 86400000);
  }

  function daysWord(n) {
    if (n === 1) return 'يوم';
    if (n === 2) return 'يومين';
    return n <= 10 ? n + ' أيام' : n + ' يوم';
  }

  function dueText(job) {
    var d = daysLeft(job.due);
    if (d === null) return 'من غير ميعاد';
    if (d < 0) return 'متأخر ' + daysWord(Math.abs(d));
    if (d === 0) return 'النهاردة';
    if (d === 1) return 'بكره';
    return 'بعد ' + daysWord(d);
  }

  function phoneDigits(phone) {
    var digits = str(phone).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.indexOf('00') === 0) digits = digits.slice(2);
    if (digits.charAt(0) === '0') digits = '20' + digits.slice(1);
    return digits;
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

  function nextNo() {
    var year = new Date().getFullYear();
    if (!db.seq || db.seq.year !== year) db.seq = { year: year, n: 0 };
    db.seq.n += 1;
    return year + '-' + ('00' + db.seq.n).slice(-3);
  }

  /* ---------- حالة الواجهة ---------- */

  var ui = {
    tab: 'board',
    sheet: null,
    query: '',
    boardStatus: 'all',
    boardFilter: 'all',
    customer: null,
    priceTouched: false,
    custQuery: '',
    entry: null,
    report: null,
    confirmDelete: false
  };

  var view = document.getElementById('view');
  var sheetHost = document.getElementById('sheet');
  var sub = document.getElementById('sub');
  var tabbar = document.getElementById('tabbar');

  (function injectTableStyles() {
    var el = document.createElement('style');
    el.textContent = '.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:14px;box-shadow:0 1px 3px rgba(43,35,37,.08);background:#fff;margin-top:12px}'
      + '.jobs-table{width:100%;border-collapse:collapse;font-size:12px;background:#fff}'
      + '.jobs-table th{background:#f3ede9;color:#6b615f;font-weight:700;padding:9px 8px;text-align:right;white-space:nowrap}'
      + '.jobs-table td{padding:9px 8px;border-top:1px solid #efe7e2;white-space:nowrap;color:#2b2325}'
      + '.jobs-table td.owed{color:#c0392b;font-weight:700}'
      + '.jobs-table tbody tr:active{background:#faf6f3}'
      + '.calc-spacer{height:150px !important}'
      + '.inline-card .sheet-back{position:static;inset:auto;background:none;padding:0;display:block}'
      + '.inline-card .sheet{max-height:none;height:auto;border-radius:18px;box-shadow:0 1px 3px rgba(43,35,37,.08);margin:0 0 24px}'
      + '.inline-card .grabber{display:none}'
      + '.inline-card .sheet-foot{position:sticky;bottom:0}'
      + '.select{width:100%;padding:14px 12px;border-radius:12px;border:1px solid #e6dcd6;background:#fff;font-size:15px;font-family:inherit;color:#2b2325;appearance:none;-webkit-appearance:none;text-align:right}'
      + '.press-row{background:#fff;border-radius:16px;padding:14px 14px 12px;box-shadow:0 1px 3px rgba(43,35,37,.08);display:block}'
      + '.row-x{position:absolute;top:8px;left:8px;width:30px;height:30px;border:0;border-radius:50%;background:#f3ede9;color:#a4463a;font-size:17px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2}'
      + '.row-x:active{background:#e9dcd5}'
      + '.press-head{display:flex;align-items:center;gap:10px;justify-content:space-between;margin-bottom:8px}'
      + '.press-name{font-size:17px;font-weight:800;color:#2b2325}'
      + '.press-num{width:26px;height:26px;border-radius:50%;background:#f3ede9;color:#6b615f;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto}'
      + '.press-data p{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0;padding:7px 0;border-bottom:1px solid #f2eae5;font-size:15px}'
      + '.press-data p:last-child{border-bottom:0}'
      + '.press-data span{color:#7a6f6c;font-size:13.5px;font-weight:600}'
      + '.press-data b{font-weight:800;color:#2b2325;text-align:left}'
      + '.cust-table td{font-size:12.5px;padding:9px 6px}'
      + '.cust-table th{font-size:11.5px;padding:8px 6px}'
      + '.cust-table .link-name{font-size:12.5px}'
      + '.link-name{background:none;border:0;padding:0;font:inherit;font-weight:800;color:#1d5f7a;text-decoration:underline;cursor:pointer}'
      + '.inv-table th{font-size:12.5px;padding:9px 6px}'
      + '.inv-table th .u{display:block;font-size:9px;font-weight:600;color:#9a928f;margin-top:2px}'
      + '.inv-table td{font-size:13px;padding:11px 6px}'
      + '.inv-table .c-no{width:24px;text-align:center;color:#7a6f6c;font-size:11.5px;font-weight:700}'
      + '.inv-table .link-name{font-size:12.5px}'
      + '.inv-table .inv-in{color:#3f6b5e;font-weight:800}'
      + '.inv-table .inv-owed{color:#c0392b;font-weight:800}'
      + '.inv-table .inv-total{color:#2b2325;font-weight:800}'
      + '.inv-table tfoot td{background:#f3ede9;border-top:2px solid #e6dcd6;padding:10px 6px;vertical-align:top}'
      + '.inv-table tfoot .tf-label{font-size:12px;font-weight:800;color:#2b2325}'
      + '.inv-table tfoot b{display:block;font-size:13.5px}'
      + '.inv-table tfoot .inv-in b{color:#3f6b5e}'
      + '.inv-table tfoot .inv-owed b{color:#c0392b}'
      + '.inv-table tfoot span{display:block;font-size:9.5px;font-weight:600;color:#8a7f7c;margin-top:2px}'
      + '.inv-table .inv-empty td{font-size:12.5px;color:#7a6f6c;white-space:normal;padding:14px 10px;line-height:1.5}'
      + '.row-x2{width:26px;height:26px;border:0;border-radius:50%;background:#f3ede9;color:#a4463a;font-size:16px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}'
      + '.item{padding:10px 0 4px;border-bottom:1px solid #f2eae5}'
      + '.item:last-child{border-bottom:0}'
      + '.item-grid{display:grid;grid-template-columns:1fr 1fr 56px 1.1fr 28px;gap:6px;align-items:end}'
      + '.item-grid .label{font-size:10.5px}'
      + '.item-grid input,.item-grid select{padding:11px 8px;font-size:13px}'
      + '.item-x{width:28px;height:42px;border:0;background:none;color:#a4463a;font-size:19px;line-height:1;cursor:pointer}'
      + '.item-m2{margin:7px 0 0;font-size:14.5px;font-weight:800;color:#2f5f52;min-height:19px}'
      + '.items-total{margin-top:12px;padding-top:10px;border-top:1px solid #efe7e2}'
      + '.jline{border:1px solid #efe7e2;border-radius:14px;padding:10px 12px 2px;margin:10px 0 0;background:#fffdfc}'
      + '.jline-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:2px}'
      + '.jline-no{font-size:12.5px;font-weight:800;color:#7a6f6c}'
      + '.jline .row-del{width:34px;height:34px;font-size:20px}'
      + '.jline .row-m2{margin:-2px 0 6px;font-weight:700;color:#2b2325}'
      + '.picker{position:relative}'
      + '.picker-btn{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px;border:1px solid #e6ddd8;border-radius:12px;background:#fff;font:inherit;font-size:15px;font-weight:700;color:#2b2325}'
      + '.picker-btn .chev{font-size:12px;color:#8a7f7c}'
      + '.picker-list{margin-top:6px;border:1px solid #e6ddd8;border-radius:12px;background:#fff;overflow:hidden}'
      + '.picker-row{display:flex;align-items:center;border-bottom:1px solid #f2eae5}'
      + '.picker-row.on{background:#f3ede9}'
      + '.picker-name{flex:1 1 auto;text-align:right;padding:13px 12px;border:0;background:none;font:inherit;font-size:15px;font-weight:700;color:#2b2325}'
      + '.picker-x{width:46px;height:46px;border:0;background:none;color:#a4463a;font-size:18px;line-height:1}'
      + '.picker-add{width:100%;padding:13px 12px;border:0;background:#fbf7f4;font:inherit;font-size:15px;font-weight:800;color:#3f6b5e;text-align:right}'
      + '.picker-new{display:flex;gap:8px;padding:8px}'
      + '.picker-new input{flex:1 1 auto}'
      + '.shots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}'
      + '.shot-thumb{position:relative;aspect-ratio:1/1;border-radius:12px;overflow:hidden;background:#efe7e2}'
      + '.shot-thumb img{width:100%;height:100%;object-fit:cover;display:block}'
      + '.shot-x{position:absolute;top:2px;left:2px;width:24px;height:24px;border:0;border-radius:50%;background:rgba(43,35,37,.72);color:#fff;font-size:14px;line-height:1}'
      + '.photo-full{position:fixed;inset:0;z-index:120;background:rgba(20,16,17,.94);display:flex;align-items:center;justify-content:center;padding:12px}'
      + '.photo-full img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px}'
      + '.st-chips{display:flex;gap:8px;margin:10px 0 6px}'
      + '.st-chip{flex:1 1 0;padding:10px 6px;border-radius:12px;border:1px solid #e6ddd8;background:#fff;font:inherit;font-size:12.5px;font-weight:800;color:#8a7f7c}'
      + '.st-chip.green.on{background:#e6f4ec;border-color:#1f7a4d;color:#1f7a4d}'
      + '.st-chip.amber.on{background:#fdf3dc;border-color:#b8860b;color:#8a6108}'
      + '.st-chip.red.on{background:#fdecea;border-color:#c0392b;color:#c0392b}'
      + '.st-dot{display:inline-block;width:10px;height:10px;border-radius:50%}'
      + '.inv-card{border:1px solid #efe7e2;border-radius:16px;background:#fff;padding:12px;margin-top:12px}'
      + '.inv-card .inv-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}'
      + '.inv-card .inv-name{font-size:15px;font-weight:800}'
      + '.inv-card .inv-meta{font-size:11.5px;color:#8a7f7c;font-weight:700}'
      + '.press-done-table{font-size:12.5px}'
      + '.press-done-table th,.press-done-table td{padding:8px 6px;white-space:nowrap}'
      + '.pay-list{margin-top:10px;border-top:1px solid #f2eae5}'
      + '.pay-row{display:flex;align-items:center;gap:10px;justify-content:space-between;margin:0;padding:9px 0;border-bottom:1px solid #f7f1ed;font-size:13.5px}'
      + '.pay-row span{color:#6b615f}'
      + '.pay-row b{color:#2f5f52;font-weight:800}'
      + '.pay-x{width:30px;height:30px;border:0;background:none;color:#a4463a;font-size:16px}'
      + '.pay-add{display:flex;gap:8px;margin-top:10px}'
      + '.pay-add input{flex:1 1 auto}'
      + '.mat-table{margin-top:12px;border:1px solid #efe7e2;border-radius:12px;overflow:hidden}'
      + '.mat-head,.mat-row{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:6px;align-items:center;padding:9px 10px;font-size:13.5px}'
      + '.mat-head{background:#fbf7f4;font-weight:800;color:#6b615f;font-size:12px}'
      + '.mat-row{border-top:1px solid #f2eae5;font-weight:700}'
      + '.mat-row span:last-child{text-align:left;color:#2f5f52;font-weight:800}'
      + '.mat-row.total{background:#fbf7f4}'
      + '.sales-add{display:flex;gap:8px;margin-top:8px}'
      + '.sales-add input{flex:1 1 auto}'
      + '.sales-add .btn{flex:0 0 auto}'
      + '.sales-chips{margin-top:8px}'
      + '.sales-chip{display:inline-flex;align-items:center;gap:6px;background:#f3ede9;border-radius:999px;padding:6px 10px;font-size:13px;font-weight:700;color:#2b2325}'
      + '.sales-x{border:0;background:none;color:#a4463a;font-size:15px;line-height:1;padding:0 2px;cursor:pointer}'
      + '.calc-row{display:grid;grid-template-columns:1fr 1fr 56px 1.1fr 28px;gap:6px;align-items:end}'
      + '.calc-row .label{font-size:10.5px}'
      + '.calc-row input,.calc-row select{padding:11px 8px;font-size:13px}'
      + '.calc-row .calc-mat{grid-column:auto}'
      + '.calc-row .row-m2{grid-column:1 / -1}'
      + '.calc-row{padding-bottom:10px;border-bottom:1px solid #f2eae5;margin-bottom:6px}'
      + '.calc-row:last-of-type{border-bottom:0}'
      + '.total{display:block;text-align:right}'
      + '.tot-line{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:6px 0 0}'
      + '.tot-line .k{margin:0;font-size:12.5px;color:#6b615f;font-weight:600}'
      + '.tot-line .v{margin:0;font-size:26px;font-weight:800;line-height:1.15;letter-spacing:-.01em}'
      + '.tot-line .v.price{color:#3f6b5e}';
    document.head.appendChild(el);
  })();

  /* ---------- صف الشغل ---------- */

  function jobRow(job) {
    var status = statusOf(job.status);
    var name = customerName(job.customerId) || 'بدون اسم';
    var qty = num(job.qty) || 0;
    var balance = jobBalance(job);
    var total = jobTotal(job);

    var meta = [];
    if (job.type) meta.push(esc(job.type));
    if (job.size || extraLines(job).length) meta.push(esc(jobSizeLabel(job)));
    if (qty) meta.push(qty + ' قطعة');
    if (job.mode === 'product' && job.productName) meta.unshift(esc(job.productName));

    var html = '<button type="button" class="job-row" data-act="open-job" data-id="' + job.id + '">';
    html += '<div class="row-top"><span class="row-client">' + esc(name) + '</span><span class="chip ' + status.tone + '">' + esc(status.label) + '</span></div>';
    if (job.desc) html += '<p class="row-desc">' + esc(job.desc) + '</p>';
    if (meta.length) html += '<p class="row-meta">' + meta.join(' · ') + '</p>';
    html += '<div class="row-bottom"><span class="row-no">' + esc(job.no) + '</span>';
    if (total > 0) html += '<span class="row-money">' + money(total) + ' ج.م</span>';
    if (balance > 0) html += '<span class="row-owed">باقي ' + money(balance) + '</span>';
    html += '<span class="row-due">' + esc(dueText(job)) + '</span></div>';
    html += '</button>';
    return html;
  }
  /* ---------- النهارده ---------- */

  function sortedOpen(jobs) {
    return jobs.slice().sort(function (a, b) {
      var da = daysLeft(a.due);
      var dbb = daysLeft(b.due);
      var ka = da === null ? 99999 : da;
      var kb = dbb === null ? 99999 : dbb;
      if (ka !== kb) return ka - kb;
      return b.createdAt - a.createdAt;
    });
  }

  function renderToday() {
    var now = new Date();
    var open = db.jobs.filter(isOpen);
    var late = open.filter(function (job) { var d = daysLeft(job.due); return d !== null && d < 0; });
    var dueToday = open.filter(function (job) { return daysLeft(job.due) === 0; });
    var ready = db.jobs.filter(function (job) { return job.status === 'ready'; });
    var list = sortedOpen(open);

    var html = '';
    if (!storageOk) html += '<p class="warn">متصفح الجهاز رافض يحفظ البيانات. جرّب تفتح التطبيق من الشاشة الرئيسية تاني.</p>';
    html += '<div class="today-head"><p class="today-date">' + WEEKDAYS[now.getDay()] + ' ' + fmtDate(todayISO()) + '</p><h2>النهارده</h2></div>';

    html += '<div class="stats">';
    html += '<button type="button" class="stat' + (late.length ? ' alert' : '') + '" data-act="go-board" data-filter="late"><b>' + late.length + '</b><span>متأخر</span></button>';
    html += '<button type="button" class="stat" data-act="go-board" data-filter="today"><b>' + dueToday.length + '</b><span>النهارده</span></button>';
    html += '<button type="button" class="stat" data-act="go-board" data-status="ready"><b>' + ready.length + '</b><span>جاهز للتسليم</span></button>';
    html += '</div>';

    html += '<div class="section-head"><h2>الشغل المفتوح</h2><span class="count">' + open.length + ' شغلانة</span></div>';
    if (!list.length) {
      html += '<div class="empty"><p class="t">مفيش شغل مفتوح</p><p class="d">اضغط «+» وسجّل أول شغلانة.</p></div>';
    } else {
      html += '<div class="stack">' + list.map(jobRow).join('') + '</div>';
    }

    view.innerHTML = html;
  }

  /* ---------- الشغل ---------- */

  function renderBoard() {
    var activeJobs = db.jobs.filter(function (job) { return !job.finished && job.status !== 'press'; });
    var openJobs = activeJobs.filter(isOpen);
    var lateJobs = openJobs.filter(function (job) { var d = daysLeft(job.due); return d !== null && d < 0; });
    var todayJobs = openJobs.filter(function (job) { return daysLeft(job.due) === 0; });
    var readyJobs = db.jobs.filter(function (job) { return job.status === 'ready'; });
    var now = new Date();

    var html = '<div class="today-head"><p class="today-date">' + WEEKDAYS[now.getDay()] + ' ' + fmtDate(todayISO()) + '</p><h2>الشغل</h2></div>';
    html += '<div class="section-head"><h2>تسجيل شغلانة</h2><span class="count">' + activeJobs.length + ' مفتوحة</span></div>';
    html += '<div id="inlineHost"></div>';
    view.innerHTML = html;

    var job = ui.entry ? ui.entry.job : blankJob('');
    openJobCard(job, 'new', true);
  }

  function renderBoardList() {
    var box = document.getElementById('boardList');
    if (!box) return;
    return;
  }

  function legacyBoardList() {

    var box = document.getElementById('boardList');
    if (!box) return;
    var term = ui.query.trim().toLowerCase();
    var jobs = db.jobs.filter(function (job) {
      if (job.finished) return false;
      if (ui.boardStatus !== 'all') {
        if (ui.boardStatus === 'done') { if (job.status !== 'done' && job.status !== 'cancel') return false; }
        else if (job.status !== ui.boardStatus) return false;
      }
      var d = daysLeft(job.due);
      if (ui.boardFilter === 'late' && !(d !== null && d < 0)) return false;
      if (ui.boardFilter === 'today' && d !== 0) return false;
      if (!term) return true;
      var customer = customerById(job.customerId);
      var hay = [customer ? customer.name : '', customer ? customer.phone : '', job.no, job.desc, job.type, job.size, job.material, job.productName, job.note]
        .join(' ').toLowerCase();
      return hay.indexOf(term) !== -1;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });

    if (!jobs.length) {
      box.innerHTML = '<div class="empty"><p class="t">مفيش شغل هنا</p><p class="d">' + (term ? 'جرّب كلمة تانية أو غيّر الحالة.' : 'غيّر الحالة من فوق.') + '</p></div>';
      return;
    }
    box.innerHTML = jobs.map(jobRow).join('');
  }

  /* ---------- المطبعة ---------- */

  function pressJobs() {
    return db.jobs.filter(function (job) { return job.status === 'press'; })
      .sort(function (a, b) { return (a.pressAt || a.updatedAt || 0) - (b.pressAt || b.updatedAt || 0); });
  }

  function workTextOf(job) {
    return [job.type, job.desc, job.mode === 'product' ? job.productName : jobSizeLabel(job)]
      .filter(function (x) { return !!x; }).join(' · ');
  }

  function renderPress() {
    var list = pressJobs();
    var html = '<div class="today-head"><p class="today-date">' + WEEKDAYS[new Date().getDay()] + ' ' + fmtDate(todayISO()) + '</p><h2>المطبعة</h2></div>';
    html += '<div class="section-head"><h2>اللي في المطبعة</h2><span class="count">' + list.length + ' شغلانة</span></div>';
    if (!list.length) {
      html += '<div class="empty"><p class="t">مفيش حاجة في المطبعة</p><p class="d">سجّل شغلانة في «الشغل» ودوس «تصدير للمطبعة».</p></div>';
    } else {
      html += '<div class="stack">';
      list.forEach(function (job, index) {
        var c = customerById(job.customerId);
        var qty = num(job.qty) || 1;
        var area = job.mode === 'product' ? 0 : areaOf(job.size, qty, job.unit);
        html += '<div class="press-row">';
        html += '<div class="press-head"><span class="press-num">' + (index + 1) + '</span><b class="press-name">' + esc(c ? c.name : 'بدون اسم') + '</b></div>';
        html += '<div class="press-data">';
        html += '<p><span>رقم الشغل</span><b>' + esc(job.no) + '</b></p>';
        if (c && c.phone) html += '<p><span>التليفون</span><b dir="ltr">' + esc(c.phone) + '</b></p>';
        if (job.mode === 'product') {
          if (job.productName) html += '<p><span>المنتج</span><b>' + esc(job.productName) + '</b></p>';
          html += '<p><span>الكمية</span><b>' + qty + '</b></p>';
        } else if (extraLines(job).length) {
          jobLineList(job).forEach(function (line, lineIndex) {
            var bits = [line.size || 'من غير مقاس', line.material || 'من غير خامة', fmt(round2(line.area)) + ' م²', line.qty + ' قطعة'];
            html += '<p><span>' + (lineIndex === 0 ? 'البند' : 'و') + '</span><b>' + esc(bits.join(' · ')) + '</b></p>';
          });
          html += '<p><span>كل الأمتار</span><b>' + fmt(round2(jobArea(job))) + ' م²</b></p>';
          html += '<p><span>كل القطع</span><b>' + jobQtyTotal(job) + '</b></p>';
        } else {
          if (job.size) html += '<p><span>المقاس</span><b>' + esc(job.size) + '</b></p>';
          if (area > 0) html += '<p><span>الأمتار</span><b>' + fmt(Math.round(area * 100) / 100) + ' م²</b></p>';
          if (job.material) html += '<p><span>الخامة</span><b>' + esc(job.material) + '</b></p>';
          html += '<p><span>الكمية</span><b>' + qty + '</b></p>';
        }
        if (job.note) html += '<p><span>ملاحظات</span><b>' + esc(job.note) + '</b></p>';
        html += '<p><span>التصدير</span><b>' + (job.pressAt ? fmtDate(new Date(job.pressAt).toISOString().slice(0, 10)) : 'مش مسجل') + '</b></p>';
        html += '</div>';
        html += '<div class="actions" style="margin-top:12px">';
        html += '<button type="button" class="btn primary" data-act="press-done" data-id="' + job.id + '">منتهى</button>';
        html += '</div>';
        html += '</div>';
      });
      html += '</div>';
    }

    var doneList = db.jobs.filter(function (job) { return job.finished || job.status === 'done'; })
      .sort(function (a, b) { return (b.finishedAt || b.updatedAt || 0) - (a.finishedAt || a.updatedAt || 0); });
    html += '<div class="section-head" style="margin-top:26px"><h2>اللي خلص</h2><span class="count">' + doneList.length + ' شغلانة</span></div>';
    if (!doneList.length) {
      html += '<p class="hint">لسه مفيش شغل خلص. اللي تدوس عليه «منتهى» بييجي هنا.</p>';
    } else {
      html += '<div class="table-wrap"><table class="jobs-table press-done-table"><thead><tr><th>خلص يوم</th><th>رقم الشغل</th><th>العميل</th><th>الإجمالي</th><th>الباقي</th></tr></thead><tbody>';
      doneList.slice(0, 40).forEach(function (job) {
        var dc = customerById(job.customerId);
        var dBal = jobBalance(job);
        html += '<tr data-act="open-job" data-id="' + job.id + '">';
        html += '<td>' + (job.finishedAt ? fmtDate(new Date(job.finishedAt).toISOString().slice(0, 10)) : 'مفيش') + '</td>';
        html += '<td>' + esc(job.no) + '</td>';
        html += '<td>' + esc(dc ? dc.name : 'بدون اسم') + '</td>';
        html += '<td>' + money(jobTotal(job)) + '</td>';
        html += '<td class="' + (dBal > 0 ? 'owed' : '') + '">' + money(dBal) + '</td>';
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      if (doneList.length > 40) html += '<p class="hint">باقي ' + (doneList.length - 40) + ' شغلانة أقدم في «العملاء».</p>';
    }
    view.innerHTML = html;
  }

  /* ---------- تجميعات الاستيكر ---------- */

  function imposeOf() {
    if (!db.impose || typeof db.impose !== 'object') {
      db.impose = { w: '100', sw: '5', sh: '5', gap: '0.5', count: '100', mat: '' };
    }
    return db.impose;
  }

  function imposeCalc(w, sw, sh, gap, count) {
    var W = num(w), SW = num(sw), SH = num(sh), G = num(gap), N = num(count);
    if (!(W > 0) || !(SW > 0) || !(SH > 0) || !(N > 0)) return null;
    var g = G > 0 ? G : 0;
    if (SW > W) return { fits: false };
    var cols = Math.floor((W + g) / (SW + g));
    if (cols < 1) return { fits: false };
    var rows = Math.ceil(N / cols);
    var lengthCm = rows * SH + (rows - 1) * g;
    var lengthM = lengthCm / 100;
    var area = (W / 100) * lengthM;
    var perMetreRows = Math.floor((100 + g) / (SH + g));
    var perMetre = perMetreRows > 0 ? cols * perMetreRows : 0;
    return { fits: true, cols: cols, rows: rows, lengthCm: lengthCm, lengthM: lengthM, area: area, perMetre: perMetre, count: N };
  }

  function trim3(value) {
    var v = Math.round(num(value) * 1000) / 1000;
    return String(v);
  }

  function renderImpose() {
    var imp = imposeOf();
    var mats = db.prices.filter(function (item) { return str(item.name).trim(); });
    var html = '<div class="section-head"><h2>تجميعات</h2><span class="count">استيكر على رول</span></div>';
    html += '<p class="hint">اكتب عرض الرول ومقاس الاستيكر والمسافة بينهم والعدد، ويطلعلك الطول اللي محتاجه والمساحة والتكلفة.</p>';

    html += '<div class="card">';
    html += '<div class="grid">';
    html += '<label class="field"><span class="label">عرض الرول (سم)</span><input type="text" inputmode="decimal" autocomplete="off" id="imp-w" value="' + esc(imp.w) + '" placeholder="100"></label>';
    html += '<label class="field"><span class="label">المسافة بينهم (سم)</span><input type="text" inputmode="decimal" autocomplete="off" id="imp-gap" value="' + esc(imp.gap) + '" placeholder="0.5"></label>';
    html += '</div>';
    html += '<div class="grid">';
    html += '<label class="field"><span class="label">عرض الاستيكر (سم)</span><input type="text" inputmode="decimal" autocomplete="off" id="imp-sw" value="' + esc(imp.sw) + '" placeholder="5"></label>';
    html += '<label class="field"><span class="label">طول الاستيكر (سم)</span><input type="text" inputmode="decimal" autocomplete="off" id="imp-sh" value="' + esc(imp.sh) + '" placeholder="5"></label>';
    html += '</div>';
    html += '<div class="grid">';
    html += '<label class="field"><span class="label">العدد المطلوب</span><input type="text" inputmode="numeric" autocomplete="off" id="imp-count" value="' + esc(imp.count) + '" placeholder="1000"></label>';
    html += '<label class="field"><span class="label">الخامة (للسعر)</span><select class="select" id="imp-mat" aria-label="الخامة">';
    html += '<option value="">من غير سعر</option>';
    mats.forEach(function (item) {
      var rate = num(item.price);
      html += '<option value="' + esc(item.name) + '"' + (str(imp.mat) === str(item.name) ? ' selected' : '') + '>' + esc(item.name) + (rate > 0 ? ' · ' + money(rate) + ' ج.م/م²' : '') + '</option>';
    });
    html += '</select></label>';
    html += '</div>';
    html += '</div>';

    html += '<div class="card">';
    html += '<div class="tot-line"><span class="k">الطول المطلوب</span><b class="v" id="imp-len">0</b></div>';
    html += '<div class="tot-line"><span class="k">المساحة</span><b class="v" id="imp-area">0</b></div>';
    html += '<div class="tot-line"><span class="k">التكلفة</span><b class="v price" id="imp-cost">0</b></div>';
    html += '<p class="hint" id="imp-rows"></p>';
    html += '<p class="hint" id="imp-alt"></p>';
    html += '</div>';

    view.innerHTML = html;
    updateImpose();
  }

  function updateImpose() {
    var imp = imposeOf();
    var get = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    imp.w = get('imp-w');
    imp.sw = get('imp-sw');
    imp.sh = get('imp-sh');
    imp.gap = get('imp-gap');
    imp.count = get('imp-count');
    if (document.getElementById('imp-mat')) imp.mat = get('imp-mat');

    var res = imposeCalc(imp.w, imp.sw, imp.sh, imp.gap, imp.count);
    var lenNode = document.getElementById('imp-len');
    var areaNode = document.getElementById('imp-area');
    var costNode = document.getElementById('imp-cost');
    var rowsNode = document.getElementById('imp-rows');
    var altNode = document.getElementById('imp-alt');

    if (!res) {
      if (lenNode) { lenNode.textContent = 'اكتب المقاسات'; lenNode.style.fontSize = ''; lenNode.style.lineHeight = ''; }
      if (areaNode) areaNode.textContent = '0 م²';
      if (costNode) costNode.textContent = 'مفيش سعر';
      if (rowsNode) rowsNode.textContent = '';
      if (altNode) altNode.textContent = '';
      return;
    }

    if (!res.fits) {
      if (lenNode) { lenNode.textContent = 'مش داخل في العرض ده'; lenNode.style.fontSize = '19px'; lenNode.style.lineHeight = '1.6'; }
      if (areaNode) areaNode.textContent = '0 م²';
      if (costNode) costNode.textContent = 'مفيش سعر';
      if (rowsNode) rowsNode.textContent = 'عرض الاستيكر ' + trim3(num(imp.sw)) + ' سم أكبر من عرض الرول ' + trim3(num(imp.w)) + ' سم.';
      if (altNode) altNode.textContent = altLine(imp);
      return;
    }

    if (lenNode) { lenNode.textContent = trim3(res.lengthM) + ' م'; lenNode.style.fontSize = ''; lenNode.style.lineHeight = ''; }
    if (areaNode) areaNode.textContent = fmt(round2(res.area)) + ' م²';
    var rate = priceOf(imp.mat);
    var cost = rate > 0 ? linePrice(round2(res.area), rate) : 0;
    if (costNode) costNode.textContent = cost > 0 ? money(cost) + ' ج.م' : (str(imp.mat).trim() ? 'مفيش سعر للخامة' : 'اختار خامة');
    if (rowsNode) {
      rowsNode.textContent = 'الاستيكر في العرض: ' + res.cols + ' · الصفوف: ' + res.rows + ' · الطول: ' + trim3(res.lengthCm) + ' سم · في المتر الطولي: ' + (res.perMetre > 0 ? res.perMetre + ' استيكر' : 'مفيش استيكر كامل في المتر الطولي');
    }
    if (altNode) altNode.textContent = altLine(imp);
  }

  function altLine(imp) {
    var parts = [];
    [50, 100, 150].forEach(function (widthCm) {
      var alt = imposeCalc(widthCm, imp.sw, imp.sh, imp.gap, imp.count);
      if (!alt) return;
      parts.push('عرض ' + widthCm + ' سم: ' + (alt.fits ? trim3(alt.lengthM) + ' م' : 'مش داخل'));
    });
    return parts.length ? 'لو عرض الرول: ' + parts.join(' · ') : '';
  }

  /* ---------- العملاء ---------- */

  function customerStats(customer) {
    var jobs = db.jobs.filter(function (job) { return job.customerId === customer.id; });
    var total = 0;
    var paid = 0;
    var balance = 0;
    var last = 0;
    jobs.forEach(function (job) {
      if (job.status !== 'cancel') {
        total += jobTotal(job);
        paid += jobPaid(job);
        var b = jobBalance(job);
        if (b > 0) balance += b;
      }
      if (job.createdAt > last) last = job.createdAt;
    });
    return { jobs: jobs, total: total, paid: paid, balance: balance, last: last };
  }

  function renderCustomers() {
    var html = '<div class="section-head"><h2>العملاء</h2><span class="count" id="custCount"></span></div>';
    html += '<input type="search" id="cq" placeholder="ابحث بالاسم أو رقم التليفون أو رقم الشغل" value="' + esc(ui.custQuery) + '">';
    html += '<div id="custList"></div>';
    html += '<div class="section-head" style="margin-top:24px"><h2>الشغل في الملف</h2><span class="count" id="finCount"></span></div>';
    html += '<div id="custTable"></div>';
    view.innerHTML = html;

    var q = document.getElementById('cq');
    if (q) {
      q.addEventListener('input', function () {
        ui.custQuery = q.value;
        renderCustList();
        renderCustTable();
      });
    }

    renderCustTable();
    renderCustList();
  }

  function custJobRow(job) {
    var c = customerById(job.customerId);
    var dateISO = job.finishedAt ? new Date(job.finishedAt).toISOString().slice(0, 10) : '';
    var workText = [job.type, job.desc, job.productName, jobSizeLabel(job), extraLines(job).length ? '' : job.material].filter(function (x) { return !!x; }).join(' · ');
    var bal = jobBalance(job);
    var dotTone = job.status === 'done' ? '#1f7a4d' : (job.status === 'ready' ? '#b8860b' : (job.status === 'cancel' ? '#c0392b' : '#b9b1ad'));
    var html = '<tr data-act="open-job" data-id="' + job.id + '">';
    html += '<td><span class="st-dot" style="background:' + dotTone + '"></span></td>';
    html += '<td>' + esc(dateISO ? fmtDate(dateISO) : 'مفيش') + '</td>';
    html += '<td>' + esc(job.no) + '</td>';
    html += '<td>' + esc(c ? c.name : 'بدون اسم') + '</td>';
    html += '<td dir="ltr">' + esc(c && c.phone ? c.phone : 'مفيش') + '</td>';
    html += '<td>' + esc(workText || 'مفيش') + '</td>';
    html += '<td>' + money(jobTotal(job)) + '</td>';
    html += '<td>' + money(jobPaid(job)) + '</td>';
    html += '<td class="' + (bal > 0 ? 'owed' : '') + '">' + money(bal) + '</td>';
    html += '</tr>';
    return html;
  }

  function custTableHtml(rows) {
    var html = '<div class="table-wrap"><table class="jobs-table"><thead><tr><th></th><th>التاريخ</th><th>رقم الشغل</th><th>العميل</th><th>التليفون</th><th>الشغل</th><th>الإجمالي</th><th>المدفوع</th><th>الباقي</th></tr></thead><tbody>';
    rows.forEach(function (job) { html += custJobRow(job); });
    html += '</tbody></table></div>';
    return html;
  }

  function renderCustTable() {
    var box = document.getElementById('custTable');
    if (!box) return;
    var term = str(ui.custQuery).trim().toLowerCase();
    var archived = db.jobs.filter(function (job) { return job.finished; })
      .sort(function (a, b) { return (b.finishedAt || b.updatedAt || 0) - (a.finishedAt || a.updatedAt || 0); });

    var countNode = document.getElementById('finCount');
    if (countNode) countNode.textContent = archived.length + ' شغلانة في الملف';

    if (!archived.length) {
      box.innerHTML = '<div class="empty"><p class="t">مفيش شغل في الملف لسه</p><p class="d">سجّل شغلانة في «الشغل» واضغط «تصدير للمطبعة».</p></div>';
      return;
    }

    var filtered = archived.filter(function (job) {
      if (!term) return true;
      var c = customerById(job.customerId);
      var hay = [c ? c.name : '', c ? c.phone : '', job.no, job.desc, job.type, job.size, job.material, job.productName].join(' ').toLowerCase();
      return hay.indexOf(term) !== -1;
    });

    if (!filtered.length) {
      box.innerHTML = '<div class="empty"><p class="t">مفيش نتيجة للبحث</p><p class="d">جرّب اسم تاني أو رقم تليفون.</p></div>';
      return;
    }

    var ready = filtered.filter(function (job) { return job.status === 'ready'; });
    var done = filtered.filter(function (job) { return job.status !== 'ready'; });

    var html = '';
    html += '<h3 class="price-title">جاهز للتسليم (' + ready.length + ')</h3>';
    html += ready.length ? custTableHtml(ready) : '<p class="hint">مفيش شغل جاهز للتسليم دلوقتي.</p>';
    html += '<h3 class="price-title" style="margin-top:20px">شغل منتهي (' + done.length + ')</h3>';
    html += done.length ? custTableHtml(done) : '<p class="hint">مفيش شغل منتهي لسه.</p>';
    box.innerHTML = html;
  }

  function renderCustList() {
    var box = document.getElementById('custList');
    if (!box) return;
    var term = str(ui.custQuery).trim().toLowerCase();
    var list = db.customers.filter(function (c) {
      if (!term) return true;
      return (str(c.name) + ' ' + str(c.phone)).toLowerCase().indexOf(term) !== -1;
    }).slice().sort(function (a, b) {
      var sa = customerStats(a);
      var sb = customerStats(b);
      if (sa.last !== sb.last) return sb.last - sa.last;
      return a.name.localeCompare(b.name);
    });
    var countNode = document.getElementById('custCount');
    if (countNode) countNode.textContent = db.customers.length + ' عميل';

    if (!list.length) {
      box.innerHTML = '<div class="empty"><p class="t">مفيش عملاء لسه</p><p class="d">أول شغلانة تحفظها بتضيف العميل هنا لوحده.</p></div>';
      return;
    }

    var html = '<div class="table-wrap"><table class="jobs-table cust-table"><thead><tr><th>العميل</th><th>التليفون</th><th>شغل</th><th>الإجمالي</th><th>الباقي</th><th></th></tr></thead><tbody>';
    list.forEach(function (customer) {
      var stats = customerStats(customer);
      html += '<tr>';
      html += '<td><button type="button" class="link-name" data-act="open-customer" data-id="' + customer.id + '">' + esc(customer.name) + '</button></td>';
      html += '<td dir="ltr">' + esc(customer.phone || 'مفيش') + '</td>';
      html += '<td>' + stats.jobs.length + '</td>';
      html += '<td>' + money(stats.total) + '</td>';
      html += '<td class="' + (stats.balance > 0 ? 'owed' : '') + '">' + money(stats.balance) + '</td>';
      html += '<td><button type="button" class="row-x2" data-act="ask-del-customer" data-id="' + customer.id + '" aria-label="امسح العميل">×</button></td>';
      html += '</tr>';
    });
    html += '</tbody></table></div>';
    box.innerHTML = html;
  }

  function openCustomer(id) {
    ui.customer = id;
    ui.report = id;
    render();
  }

  function reportJobCard(job) {
    var st = statusOf(job.status);
    var qty = num(job.qty) || 1;
    var area = job.mode === 'product' ? 0 : areaOf(job.size, qty, job.unit);
    var bal = jobBalance(job);
    var html = '<div class="press-row" style="margin-top:12px">';
    html += '<div class="press-head"><b class="press-name">' + esc(job.no) + '</b><span class="chip ' + st.tone + '">' + esc(st.label) + '</span></div>';
    html += '<div class="st-chips">';
    html += '<button type="button" class="st-chip green' + (job.status === 'done' ? ' on' : '') + '" data-act="cust-status" data-id="' + job.id + '" data-st="done">✓ استلم</button>';
    html += '<button type="button" class="st-chip amber' + (job.status === 'ready' ? ' on' : '') + '" data-act="cust-status" data-id="' + job.id + '" data-st="ready">⏳ جاهز</button>';
    html += '<button type="button" class="st-chip red' + (job.status === 'cancel' ? ' on' : '') + '" data-act="cust-status" data-id="' + job.id + '" data-st="cancel">✕ اتلغى</button>';
    html += '</div>';
    html += '<div class="press-data">';
    if (job.mode === 'product') {
      if (job.productName) html += '<p><span>المنتج</span><b>' + esc(job.productName) + '</b></p>';
      html += '<p><span>الكمية</span><b>' + qty + '</b></p>';
    } else if (extraLines(job).length) {
      jobLineList(job).forEach(function (line, lineIndex) {
        var bits = [line.size || 'من غير مقاس', line.material || 'من غير خامة', fmt(round2(line.area)) + ' م²', line.qty + ' قطعة'];
        html += '<p><span>' + (lineIndex === 0 ? 'البند' : 'و') + '</span><b>' + esc(bits.join(' · ')) + '</b></p>';
      });
      html += '<p><span>كل الأمتار</span><b>' + fmt(round2(jobArea(job))) + ' م²</b></p>';
      html += '<p><span>كل القطع</span><b>' + jobQtyTotal(job) + '</b></p>';
    } else {
      if (job.size) html += '<p><span>المقاس</span><b>' + esc(job.size) + '</b></p>';
      if (area > 0) html += '<p><span>الأمتار</span><b>' + fmt(Math.round(area * 100) / 100) + ' م²</b></p>';
      if (job.material) html += '<p><span>الخامة</span><b>' + esc(job.material) + '</b></p>';
      html += '<p><span>الكمية</span><b>' + qty + '</b></p>';
    }
    if (job.type) html += '<p><span>النوع</span><b>' + esc(job.type) + '</b></p>';
    if (job.desc) html += '<p><span>الوصف</span><b>' + esc(job.desc) + '</b></p>';
    html += '<p><span>الإجمالي</span><b>' + money(jobTotal(job)) + ' ج.م</b></p>';
    html += '<p><span>دفع</span><b>' + money(jobPaid(job)) + ' ج.م</b></p>';
    html += '<p><span>الباقي</span><b class="' + (bal > 0 ? 'owed' : 'done') + '">' + money(bal) + ' ج.م</b></p>';
    html += '<p><span>دخل</span><b>' + fmtDate(new Date(job.createdAt).toISOString().slice(0, 10)) + '</b></p>';
    if (job.status === 'press') {
      html += '<p><span>في المطبعة من</span><b>' + fmtDate(new Date(job.pressAt || job.updatedAt).toISOString().slice(0, 10)) + '</b></p>';
    } else if (job.finished && job.finishedAt) {
      html += '<p><span>خلص</span><b>' + fmtDate(new Date(job.finishedAt).toISOString().slice(0, 10)) + '</b></p>';
    } else {
      html += '<p><span>الحالة</span><b>لسه شغال</b></p>';
    }
    if (job.note) html += '<p><span>ملاحظات</span><b>' + esc(job.note) + '</b></p>';
    html += '</div>';
    var payList = Array.isArray(job.payments) ? job.payments : [];
    if (payList.length) {
      html += '<div class="pay-list">';
      payList.forEach(function (pay, payIndex) {
        var when = pay.at ? fmtDate(new Date(pay.at).toISOString().slice(0, 10)) : '';
        html += '<p class="pay-row"><span>دفعة ' + (payIndex + 1) + (when ? ' · ' + when : '') + '</span><b>' + money(num(pay.amount)) + ' ج.م</b><button type="button" class="pay-x" data-act="pay-del" data-job="' + job.id + '" data-pay="' + esc(pay.id) + '" aria-label="امسح الدفعة">×</button></p>';
      });
      html += '</div>';
    }
    html += '<div class="pay-add"><input type="text" inputmode="numeric" autocomplete="off" id="pay-' + job.id + '" aria-label="مبلغ دفعة" placeholder="مبلغ دفعة"><button type="button" class="btn primary small" data-act="pay-add" data-job="' + job.id + '">أضيف</button></div>';
    var custPhotos = Array.isArray(job.photos) ? job.photos : [];
    if (custPhotos.length) {
      html += '<div class="shots">';
      custPhotos.forEach(function (src) {
        html += '<div class="shot-thumb"><img src="' + src + '" data-act="cust-photo" alt=""></div>';
      });
      html += '</div>';
    }
    html += '<div class="actions" style="margin-top:10px">';
    html += '<button type="button" class="btn ghost small" data-act="open-job" data-id="' + job.id + '">افتح الشغلانة</button>';
    html += '<button type="button" class="btn ghost small" data-act="ask-del-job" data-id="' + job.id + '">امسحها</button>';
    html += '</div>';
    html += '</div>';
    return html;
  }

  function renderReport() {
    var customer = customerById(ui.report);
    if (!customer) { ui.report = null; render(); return; }
    var stats = customerStats(customer);
    var jobs = stats.jobs.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });

    var html = '<div class="section-head"><button type="button" class="btn ghost small" data-act="back-customers">رجوع</button><span class="count">ملف العميل</span></div>';
    html += '<div class="today-head"><h2>' + esc(customer.name) + '</h2>';
    if (customer.phone) html += '<p class="row-meta" dir="ltr">' + esc(customer.phone) + '</p>';
    html += '</div>';

    html += '<div class="stats">';
    html += '<div class="stat"><b>' + money(stats.total) + '</b><span>إجمالي الشغل (ج.م)</span></div>';
    html += '<div class="stat"><b>' + money(stats.paid) + '</b><span>دفع (ج.م)</span></div>';
    html += '<div class="stat' + (stats.balance > 0 ? ' alert' : '') + '"><b>' + money(stats.balance) + '</b><span>الباقي (ج.م)</span></div>';
    html += '</div>';

    if (!jobs.length) {
      html += '<div class="empty"><p class="t">مفيش شغل مسجل</p><p class="d">أول شغلانة تحفظها بتظهر هنا.</p></div>';
    }

    var years = {};
    jobs.forEach(function (job) {
      var y = String(new Date(job.createdAt).getFullYear());
      if (!years[y]) years[y] = [];
      years[y].push(job);
    });
    Object.keys(years).sort(function (a, b) { return b - a; }).forEach(function (y) {
      html += '<div class="section-head" style="margin-top:22px"><h2>' + y + '</h2><span class="count">' + years[y].length + ' شغلانة</span></div>';
      years[y].forEach(function (job) { html += reportJobCard(job); });
    });

    html += '<div class="actions" style="margin-top:18px">';
    html += '<button type="button" class="btn ghost small" data-act="ask-del-customer" data-id="' + customer.id + '">امسح العميل</button>';
    html += '</div>';
    view.innerHTML = html;
    updateFab();
  }

  function askDelete(kind, id) {
    var html = '<div class="sheet-back"><div class="sheet"><div class="grabber"></div>';
    html += '<div class="sheet-head"><h2>' + (kind === 'customer' ? 'حذف العميل' : 'حذف الشغلانة') + '</h2><button type="button" class="btn ghost" data-act="close-sheet">إلغاء</button></div>';
    html += '<div class="sheet-body">';
    if (kind === 'customer') {
      var c = customerById(id);
      var count = db.jobs.filter(function (j) { return j.customerId === id; }).length;
      html += '<p><b>' + esc(c ? c.name : '') + '</b> · ' + count + ' شغلانة.</p>';
      html += '<p class="hint">لو مسحت العميل، شغله وفلوسه هتتشال خالص من التطبيق.</p>';
      html += '<div class="actions"><button type="button" class="btn danger" data-act="del-customer" data-id="' + id + '">امسح العميل وشغله</button>';
    } else {
      var job = null;
      for (var i = 0; i < db.jobs.length; i++) if (db.jobs[i].id === id) job = db.jobs[i];
      html += '<p><b>' + esc(job ? job.no : '') + '</b> ' + esc(job ? workTextOf(job) : '') + '</p>';
      html += '<p class="hint">الشغلانة هتتشال من التطبيق خالص.</p>';
      html += '<div class="actions"><button type="button" class="btn danger" data-act="del-job" data-id="' + id + '">امسح الشغلانة</button>';
    }
    html += '<button type="button" class="btn" data-act="close-sheet">إلغاء</button></div>';
    html += '</div></div></div>';
    sheetHost.innerHTML = html;
    document.body.style.overflow = 'hidden';
    updateFab();
  }

  function renderCustomerSheet() {
    var customer = customerById(ui.customer);
    if (!customer) { sheetHost.innerHTML = ''; return; }
    var stats = customerStats(customer);
    var jobs = stats.jobs.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });

    var html = '<div class="sheet-back"><div class="sheet">';
    html += '<div class="grabber"></div>';
    html += '<div class="sheet-head"><h2>' + esc(customer.name) + '</h2><button type="button" class="btn ghost" data-act="close-sheet">إغلاق</button></div>';
    html += '<div class="sheet-body">';

    html += '<div class="card">';
    if (customer.phone) html += '<p class="row-meta">' + esc(customer.phone) + '</p>';
    html += '<p class="row-meta">' + jobs.length + ' شغلانة · إجمالي ' + money(stats.total) + ' ج.م</p>';
    html += '<p class="row-meta"><b>' + (stats.balance > 0 ? 'الباقي عليه ' + money(stats.balance) + ' ج.م' : 'مفيش باقي عليه') + '</b></p>';
    html += '</div>';

    html += '<div class="actions">';
    html += '<button type="button" class="btn primary" data-act="new-for-customer" data-id="' + customer.id + '">شغل جديد لنفس العميل</button>';
    if (phoneDigits(customer.phone)) html += '<button type="button" class="btn" data-act="wa-customer" data-id="' + customer.id + '">واتساب</button>';
    html += '</div>';

    html += '<div class="section-head"><h2>شغله</h2><span class="count">' + jobs.length + '</span></div>';
    html += '<div class="stack">' + (jobs.length ? jobs.map(jobRow).join('') : '<div class="empty"><p class="t">مفيش شغل مسجل</p></div>') + '</div>';

    html += '</div></div></div>';
    sheetHost.innerHTML = html;
    document.body.style.overflow = 'hidden';
    updateFab();
  }

  /* ---------- فواتير ---------- */

  function looseNum(value) {
    var clean = String(value == null ? '' : value).replace(/[^0-9.]/g, '');
    return num(clean);
  }

  function invOf(customer) {
    if (!customer.invoice || typeof customer.invoice !== 'object') {
      customer.invoice = { desc: '', total: '', paid: '', locked: false, lockedAt: 0 };
    }
    return customer.invoice;
  }

  function invValues(row) {
    var inv = invOf(row.customer);
    var total = str(inv.total).trim() !== '' ? looseNum(inv.total) : row.total;
    var paid = str(inv.paid).trim() !== '' ? looseNum(inv.paid) : row.paid;
    return { desc: str(inv.desc), total: total, paid: paid, balance: total - paid };
  }

  function renderMoney() {
    var live = db.jobs.filter(function (job) { return job.status !== 'cancel'; });

    var people = db.customers.map(function (customer) {
      var jobs = live.filter(function (job) { return job.customerId === customer.id; });
      var total = 0, paid = 0, bal = 0, last = 0;
      jobs.forEach(function (job) {
        total += jobTotal(job);
        paid += jobPaid(job);
        var b = jobBalance(job);
        if (b > 0) bal += b;
        var stamp = job.finishedAt || job.updatedAt || job.createdAt || 0;
        if (stamp > last) last = stamp;
      });
      return { customer: customer, jobs: jobs, total: total, paid: paid, balance: bal, last: last };
    }).filter(function (row) { return row.jobs.length > 0; })
      .sort(function (a, b) { return b.balance - a.balance || b.last - a.last; });

    var openList = people.filter(function (row) { return !invOf(row.customer).locked; });
    var lockedList = people.filter(function (row) { return invOf(row.customer).locked; })
      .sort(function (a, b) { return (invOf(b.customer).lockedAt || 0) - (invOf(a.customer).lockedAt || 0); });

    var html = '<div class="section-head"><h2>فواتير</h2><span class="count">' + openList.length + ' مفتوحة · ' + lockedList.length + ' مقفولة</span></div>';
    html += '<p class="hint">عدّل أي حاجة في الفاتورة (الخدمة، الإجمالي، المدفوع)، ولما تخلص دوس «قفل الفاتورة» تنزل في الجدول تحت.</p>';

    html += '<div class="section-head"><h2>مفتوحة</h2><span class="count">' + openList.length + '</span></div>';
    if (!openList.length) {
      html += '<p class="hint">مفيش فواتير مفتوحة. سجّل شغلانة الأول.</p>';
    } else {
      openList.forEach(function (row) {
        var v = invValues(row);
        var cid = row.customer.id;
        html += '<div class="inv-card" data-inv="' + cid + '">';
        html += '<div class="inv-top"><b class="inv-name">' + esc(row.customer.name) + '</b><span class="inv-meta">' + row.jobs.length + ' شغلانة</span></div>';
        html += '<label class="field"><span class="label">الخدمة</span><input type="text" autocomplete="off" data-invk="desc" data-id="' + cid + '" value="' + esc(v.desc) + '" placeholder="اسم الخدمة"></label>';
        html += '<div class="grid">';
        html += '<label class="field"><span class="label">الإجمالي (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" data-invk="total" data-id="' + cid + '" value="' + (v.total > 0 ? String(Math.round(v.total)) : '') + '" placeholder="0"></label>';
        html += '<label class="field"><span class="label">المدفوع (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" data-invk="paid" data-id="' + cid + '" value="' + (v.paid > 0 ? String(Math.round(v.paid)) : '') + '" placeholder="0"></label>';
        html += '</div>';
        html += '<div class="tot-line"><span class="k">الباقي</span><b class="v price" data-invbal="' + cid + '">' + (v.balance > 0 ? money(v.balance) + ' ج.م' : 'خلص') + '</b></div>';
        html += '<div class="actions"><button type="button" class="btn primary" data-act="inv-lock" data-id="' + cid + '">قفل الفاتورة</button></div>';
        html += '</div>';
      });
    }

    var sumIn = 0, sumOwed = 0, sumTotal = 0;
    lockedList.forEach(function (row) {
      var v = invValues(row);
      sumIn += v.paid;
      sumOwed += v.balance > 0 ? v.balance : 0;
      sumTotal += v.total;
    });

    html += '<div class="section-head" style="margin-top:26px"><h2>الجدول</h2><span class="count">' + lockedList.length + ' فاتورة مقفولة</span></div>';
    html += '<div class="table-wrap"><table class="jobs-table inv-table">';
    html += '<thead><tr><th class="c-no">م</th><th>العميل</th><th>الخدمة</th>';
    html += '<th>له<span class="u">ج.م</span></th><th>عليه<span class="u">ج.م</span></th><th>الإجمالي<span class="u">ج.م</span></th><th></th>';
    html += '</tr></thead><tbody>';
    if (!lockedList.length) {
      html += '<tr class="inv-empty"><td colspan="7">مفيش فواتير مقفولة. اقفل فاتورة من فوق وهتلاقيها هنا.</td></tr>';
    } else {
      lockedList.forEach(function (row, index) {
        var v = invValues(row);
        html += '<tr>';
        html += '<td class="c-no">' + (index + 1) + '</td>';
        html += '<td><button type="button" class="link-name" data-act="open-customer" data-id="' + row.customer.id + '">' + esc(row.customer.name) + '</button></td>';
        html += '<td>' + esc(v.desc || 'مفيش') + '</td>';
        html += '<td class="inv-in">' + money(v.paid) + '</td>';
        html += '<td class="inv-owed">' + money(v.balance > 0 ? v.balance : 0) + '</td>';
        html += '<td class="inv-total">' + money(v.total) + '</td>';
        html += '<td><button type="button" class="btn ghost small" data-act="inv-unlock" data-id="' + row.customer.id + '">فتح</button></td>';
        html += '</tr>';
      });
    }
    html += '</tbody><tfoot><tr>';
    html += '<td colspan="3" class="tf-label">الإجمالي</td>';
    html += '<td class="inv-in"><b>' + money(sumIn) + '</b><span>دفع</span></td>';
    html += '<td class="inv-owed"><b>' + money(sumOwed) + '</b><span>عليه</span></td>';
    html += '<td class="inv-total"><b>' + money(sumTotal) + '</b><span>الإجمالي</span></td>';
    html += '<td></td>';
    html += '</tr></tfoot></table></div>';

    html += backupBox();
    view.innerHTML = html;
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
    var html = '<div class="section-head"><h2>الخامات</h2><button type="button" class="btn ghost small" data-act="back-calc">رجوع للحاسبة</button></div>';
    html += '<p class="hint">اكتب سعر كل بند هنا مرة واحدة، والحاسبة والشغل هيستخدموه على طول.</p>';

    html += '<h3 class="price-title">الخامات (سعر المتر)</h3>';
    html += '<div class="card" id="priceBox">';
    db.prices.forEach(function (item) {
      html += '<div class="price-row" data-pid="' + item.id + '">';
      html += '<input type="text" class="price-name" aria-label="اسم الخامة" value="' + esc(item.name) + '" placeholder="اسم الخامة" autocomplete="off">';
      html += '<input type="text" inputmode="decimal" class="price-val" aria-label="سعر المتر" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للمتر</span>';
      html += '<button type="button" class="row-del" data-act="price-del" data-id="' + item.id + '" aria-label="امسح الخامة">×</button>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="price-add">+ أضف خامة</button>';

    html += '<h3 class="price-title">الاستاندات والمنتجات الجاهزة (سعر القطعة)</h3>';
    html += '<p class="hint">المنتج الجاهز اسمه وسعره الكامل للقطعة، من غير أمتار ولا مقاس.</p>';
    html += '<div class="card" id="productBox">';
    db.products.forEach(function (item) {
      html += '<div class="prod-row" data-did="' + item.id + '">';
      html += '<input type="text" class="prod-name" aria-label="اسم المنتج" value="' + esc(item.name) + '" placeholder="اسم المنتج" autocomplete="off">';
      html += '<div class="prod-line">';
      html += '<input type="text" inputmode="decimal" class="prod-price" aria-label="سعر القطعة" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للقطعة</span>';
      html += '<button type="button" class="row-del" data-act="prod-del" data-id="' + item.id + '" aria-label="امسح المنتج">×</button>';
      html += '</div>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="prod-add">+ أضف استاند / منتج</button>';

    html += '<h3 class="price-title">الإضافات (سعر القطعة)</h3>';
    html += '<p class="hint">تشطيب بيتضاف على القطعة: لحام، عيون، قص، كابوليتش…</p>';
    html += '<div class="card" id="finishBox">';
    db.finishes.forEach(function (item) {
      html += '<div class="price-row" data-fid="' + item.id + '">';
      html += '<input type="text" class="finish-name" aria-label="اسم الإضافة" value="' + esc(item.name) + '" placeholder="اسم الإضافة" autocomplete="off">';
      html += '<input type="text" inputmode="decimal" class="finish-val" aria-label="سعر الإضافة" value="' + esc(item.price) + '" placeholder="0">';
      html += '<span class="price-unit">ج.م للقطعة</span>';
      html += '<button type="button" class="row-del" data-act="finish-del" data-id="' + item.id + '" aria-label="امسح الإضافة">×</button>';
      html += '</div>';
    });
    html += '</div>';
    html += '<button type="button" class="btn block" data-act="finish-add">+ أضف إضافة</button>';

    html += '<h3 class="price-title">أقل سعر للشغلانة</h3>';
    html += '<p class="hint">لو حساب الشغلانة طلع أقل من الرقم ده، السعر بيبقى الرقم ده لوحده.</p>';
    html += '<div class="card"><div class="price-row"><input type="text" id="minCharge" inputmode="decimal" value="' + esc(db.minCharge) + '" placeholder="0" aria-label="أقل سعر للشغلانة"><span class="price-unit">ج.م للشغلانة</span></div></div>';

    view.innerHTML = html;
  }

  /* ---------- الحاسبة ---------- */

  function calcRowHtml(row, rowIndex) {
    var unit = db.calcUnit === 'm' ? 'm' : 'cm';
    var html = '<div class="calc-row" data-row="' + row.id + '">';
    html += '<label class="field"><span class="label">العرض (' + (unit === 'm' ? 'م' : 'سم') + ')</span><input type="text" inputmode="decimal" autocomplete="off" data-k="w" aria-label="العرض" value="' + esc(row.w) + '" placeholder="0"></label>';
    html += '<label class="field"><span class="label">الطول (' + (unit === 'm' ? 'م' : 'سم') + ')</span><input type="text" inputmode="decimal" autocomplete="off" data-k="h" aria-label="الطول" value="' + esc(row.h) + '" placeholder="0"></label>';
    html += '<label class="field"><span class="label">العدد</span><input type="text" inputmode="numeric" autocomplete="off" data-k="qty" aria-label="العدد" value="' + esc(row.qty) + '" placeholder="1"></label>';
    html += '<label class="field calc-mat"><span class="label">الخامة</span>';
    html += '<select class="select" data-row-mat="' + row.id + '" aria-label="الخامة">' + materialOptions(str(row.material)) + '</select></label>';
    html += '<button type="button" class="row-del" data-act="row-del" data-id="' + row.id + '" aria-label="امسح المقاس">×</button>';
    html += '<p class="row-m2" data-m2="' + row.id + '"></p>';
    html += '</div>';
    return html;
  }

  function renderCalc() {
    var mode = db.calcMode === 'product' ? 'product' : 'material';
    var unit = db.calcUnit === 'm' ? 'm' : 'cm';
    var html = '<div class="section-head"><h2>الحاسبة</h2><span class="count">أمتار وسعر</span></div>';
    html += '<button type="button" class="btn block" data-act="go-prices">الخامات · عدّل أسعارك</button>';

    html += '<div class="chips" id="calcModes">';
    html += '<button type="button" class="tag' + (mode === 'material' ? ' on' : '') + '" data-mode="material">بالمتر</button>';
    html += '<button type="button" class="tag' + (mode === 'product' ? ' on' : '') + '" data-mode="product">منتج جاهز</button>';
    html += '</div>';

    if (mode === 'material') {
      html += '<div class="chips" id="calcUnits">';
      html += '<button type="button" class="tag' + (unit === 'cm' ? ' on' : '') + '" data-unit="cm">سنتيمتر</button>';
      html += '<button type="button" class="tag' + (unit === 'm' ? ' on' : '') + '" data-unit="m">متر</button>';
      html += '</div>';
      html += '<div class="card" id="calcBox">';
      db.calc.forEach(function (row, rowIndex) {
        html += calcRowHtml(row, rowIndex);
      });
      html += '<div class="actions" style="margin-top:14px">';
      html += '<button type="button" class="btn primary" data-act="calc-run">احسب</button>';
      html += '<button type="button" class="btn ghost" data-act="calc-clear">مسح الكل</button>';
      html += '</div>';
    } else {
      html += '<div class="chips" id="calcProds">';
      db.products.forEach(function (item) {
        if (!str(item.name).trim()) return;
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
      html += '<label class="field" style="max-width:140px"><span class="label">العدد</span><input type="text" inputmode="numeric" autocomplete="off" id="calcQty" aria-label="العدد" value="' + esc(db.calcQty) + '" placeholder="1"></label>';
      html += '<div class="actions" style="margin-top:14px"><button type="button" class="btn primary" data-act="calc-run">احسب</button></div>';
    }

    html += '<div class="total">';
    html += '<div class="tot-line"><span class="k">إجمالي السعر</span><b class="v price" id="calcTotal">0</b></div>';
    if (mode === 'material') html += '<div class="tot-line"><span class="k">إجمالي الأمتار</span><b class="v" id="calcM2">0</b></div>';
    html += '<p class="calc-price" id="calcPrice"></p>';
    html += '<p class="pieces" id="calcPieces"></p>';
    if (mode === 'material') html += '<div class="mat-table" id="calcMatTable" hidden></div>';
    html += '</div>';
    html += '</div>';

    html += '<div id="calcNotice"></div>';
    html += '<div class="actions"><button type="button" class="btn" data-act="calc-to-job">حوّلها شغلانة</button></div>';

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
    var missingMat = '';
    var blankMat = false;

    if (isProduct) {
      var product = productOf(db.calcProduct);
      var qty = num(db.calcQty) || 1;
      pieces = qty;
      if (product) price = Math.round(num(product.price) * qty);
    } else {
      db.calc.forEach(function (row) {
        var rowM2 = round2(rowArea(row));
        var rate = priceOf(row.material);
        var rowPrice = linePrice(rowM2, rate);
        total += rowM2;
        price += rowPrice;
        pieces += num(row.qty) || 1;
        var node = document.querySelector('[data-m2="' + row.id + '"]');
        if (node) {
          if (rowM2 <= 0) node.textContent = '';
          else if (rate > 0) node.textContent = fmt(rowM2) + ' م² · ' + money(rowPrice) + ' ج.م';
          else node.textContent = fmt(rowM2) + ' م² · ' + (str(row.material).trim() ? 'مفيش سعر للخامة' : 'اختار الخامة');
        }
        if (rowM2 > 0 && !(rate > 0)) {
          if (str(row.material).trim()) {
            if (!missingMat) missingMat = str(row.material).trim();
          } else {
            blankMat = true;
          }
        }
      });
    }

    var min = num(db.minCharge);
    var minApplied = price > 0 && min > 0 && price < min;
    if (minApplied) price = min;

    if (!isProduct) {
      var calcEntries = db.calc.map(function (row) {
        return { size: (row.w && row.h) ? row.w + '×' + row.h : '', qty: num(row.qty) || 1, material: row.material };
      });
      renderMatTable(document.getElementById('calcMatTable'), materialBreakdown(db.calcUnit === 'm' ? 'm' : 'cm', calcEntries), price, minApplied);
    }

    var mainText = price > 0 ? money(price) + ' ج.م' : 'مفيش سعر';
    var m2Text = fmt(round2(total)) + ' م²';
    var subText = '';
    if (isProduct) {
      var selProduct = productOf(db.calcProduct);
      subText = selProduct && price > 0 ? money(num(selProduct.price)) + ' ج.م للقطعة × ' + (num(db.calcQty) || 1) : '';
    } else if (db.calc.length > 1) {
      subText = db.calc.length + ' سطور';
    }
    var piecesText = pieces ? pieces + ' قطعة' : '';

    var totalNode = document.getElementById('calcTotal');
    var m2Node = document.getElementById('calcM2');
    var piecesNode = document.getElementById('calcPieces');
    var barTotal = document.getElementById('calcBarTotal');
    var barPieces = document.getElementById('calcBarPieces');
    var priceNode = document.getElementById('calcPrice');
    var barPrice = document.getElementById('calcBarPrice');

    if (totalNode) totalNode.textContent = mainText;
    if (m2Node) m2Node.textContent = m2Text;
    if (piecesNode) piecesNode.textContent = piecesText;
    if (barTotal) barTotal.textContent = mainText;
    if (barPieces) barPieces.textContent = piecesText;
    if (priceNode) priceNode.textContent = isProduct ? subText : '';
    if (barPrice) barPrice.textContent = isProduct ? subText : m2Text;

    var noticeNode = document.getElementById('calcNotice');
    if (noticeNode) {
      if (isProduct) {
        var chosen = productOf(db.calcProduct);
        if (!chosen) noticeNode.innerHTML = '<p class="hint">اختار منتج من فوق عشان السعر يظهر.</p>';
        else if (price <= 0) noticeNode.innerHTML = '<div class="card" style="margin-top:12px"><p class="hint" style="margin:0 0 10px">مفيش سعر للمنتج «' + esc(chosen.name) + '».</p><button type="button" class="btn primary small" data-act="go-prices" data-price-prod="' + esc(chosen.id) + '">حدد السعر</button></div>';
        else noticeNode.innerHTML = '';
      } else {
        if (total <= 0) noticeNode.innerHTML = '<p class="hint">اكتب العرض والارتفاع عشان السعر يظهر.</p>';
        else if (blankMat) noticeNode.innerHTML = '<p class="hint">اختار الخامة في كل سطر عشان السعر يظهر.</p>';
        else if (missingMat) noticeNode.innerHTML = '<div class="card" style="margin-top:12px"><p class="hint" style="margin:0 0 10px">مفيش سعر للخامة «' + esc(missingMat) + '».</p><button type="button" class="btn primary small" data-act="go-prices" data-price-mat="' + esc(missingMat) + '">حدد السعر</button></div>';
        else noticeNode.innerHTML = '';
      }
    }

    return { total: total, price: price, pieces: pieces };
  }
  /* ---------- كارت الشغل ---------- */

  function blankJob(customerId) {
    var customer = customerById(customerId);
    return {
      id: uid('j'),
      no: '',
      customerId: customerId || '',
      sales: customer ? customer.sales : (db.salesNames[0] || ''),
      type: '',
      desc: '',
      status: 'new',
      mode: 'material',
      size: '',
      qty: '1',
      unit: 'cm',
      lines: [],
      material: (function () {
        var preferred = str(db.calcMaterial).trim();
        if (preferred && priceOf(preferred) > 0) return preferred;
        for (var i = 0; i < db.prices.length; i++) {
          var nm = str(db.prices[i].name).trim();
          if (nm && num(db.prices[i].price) > 0) return nm;
        }
        return preferred || '';
      })(),
      productId: '',
      productName: '',
      finish: [],
      price: '',
      priceManual: false,
      discount: '',
      deposit: '',
      paid: '',
      start: '',
      due: '',
      note: '',
      photo: '',
      photos: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  function openJobCard(job, mode, inline) {
    if (!Array.isArray(job.finish)) job.finish = [];
    if (!job.no) job.no = nextNo();
    var keep = inline && ui.entry && ui.entry.job === job ? ui.entry : null;
    ui.sheet = {
      mode: mode || 'new',
      inline: !!inline,
      job: job,
      client: keep ? keep.client : (ui.entry && inline && ui.entry.job === job ? ui.entry.client : customerName(job.customerId)),
      phone: keep ? keep.phone : (customerById(job.customerId) || {}).phone || ''
    };
    if (inline) ui.entry = ui.sheet;
    ui.priceTouched = !!job.priceManual;
    ui.confirmDelete = false;
    renderJobCard();
  }

  function closeSheet() {
    updateFab();
    ui.sheet = null;
    sheetHost.innerHTML = '';
    document.body.style.overflow = '';
  }

  function sizeParts(job) {
    var parsed = parseSize(job.size);
    if (!parsed) return { w: '', h: '' };
    return { w: String(parsed.w), h: String(parsed.h) };
  }

  function captureCard() {
    if (!ui.sheet) return;
    var job = ui.sheet.job;
    var get = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    ui.sheet.client = get('f-client');
    ui.sheet.phone = get('f-phone');
    if (document.getElementById('f-sales')) job.sales = get('f-sales');
    if (document.getElementById('f-type')) job.type = get('f-type');
    if (document.getElementById('f-desc')) job.desc = get('f-desc');
    job.qty = get('f-qty');
    if (document.getElementById('f-start')) job.start = get('f-start');
    job.due = get('f-due');
    job.note = get('f-note');
    job.discount = get('f-discount');
    job.deposit = '';
    job.paid = get('f-paid');
    if (document.getElementById('f-material')) job.material = get('f-material');
    if (document.getElementById('f-w')) {
      var w = normalizeDigits(get('f-w').trim());
      var h = normalizeDigits(get('f-h').trim());
      job.size = w && h ? w + '×' + h : '';
    }
    if (document.getElementById('f-price')) {
      job.price = get('f-price');
      job.priceManual = true;
    }
    job.lines = readLinesFromDom();
  }

  function readLinesFromDom() {
    var nodes = document.querySelectorAll('[data-jline]');
    var out = [];
    Array.prototype.forEach.call(nodes, function (node) {
      var pick = function (key) {
        var input = node.querySelector('[data-jk="' + key + '"]');
        return input ? normalizeDigits(input.value.trim()) : '';
      };
      var select = node.querySelector('[data-jmat]');
      if (!pick('w') && !pick('h')) return;
      out.push({
        id: node.getAttribute('data-jline'),
        w: pick('w'),
        h: pick('h'),
        qty: pick('qty') || '1',
        material: select ? select.value : ''
      });
    });
    return out;
  }

  function draftFromDom() {
    var job = ui.sheet.job;
    var get = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var draft = {
      mode: job.mode,
      qty: get('f-qty'),
      unit: job.unit,
      material: get('f-material'),
      productId: job.productId,
      finish: job.finish,
      size: ''
    };
    if (document.getElementById('f-w')) {
      var w = get('f-w').trim();
      var h = get('f-h').trim();
      if (w && h) draft.size = w + '×' + h;
    }
    draft.lines = readLinesFromDom();
    return draft;
  }

  function draftTotals(job, draft) {
    var unit = draft.unit || job.unit;
    var qty = num(draft.qty) || 1;
    var area = job.mode === 'product' ? 0 : round2(areaOf(draft.size, qty, unit));
    var base = job.mode === 'product'
      ? (productOf(job.productId) ? num(productOf(job.productId).price) * qty : 0)
      : linePrice(areaOf(draft.size, qty, unit), priceOf(draft.material));
    var totalQty = qty;
    var missing = [];
    (draft.lines || []).forEach(function (line) {
      var lineQty = num(line.qty) || 1;
      var size = line.w && line.h ? line.w + '×' + line.h : '';
      var lArea = round2(areaOf(size, lineQty, unit));
      area += lArea;
      base += linePrice(lArea, priceOf(line.material));
      totalQty += lineQty;
      if (lArea > 0 && !(priceOf(line.material) > 0)) missing.push(str(line.material).trim());
    });
    var finTotal = (job.finish || []).reduce(function (sum, f) { return sum + num(f.price) * totalQty; }, 0);
    return { qty: qty, totalQty: totalQty, area: area, base: base, finTotal: finTotal, missing: missing };
  }

  function refreshCard() {
    if (!ui.sheet) return;
    var job = ui.sheet.job;
    var draft = draftFromDom();
    var totals = draftTotals(job, draft);
    var qty = totals.qty;
    var area = totals.area;
    var base = totals.base;
    var finTotal = totals.finTotal;
    var isMulti = (draft.lines || []).length > 0;
    var computed = Math.round(base + finTotal);
    var min = num(db.minCharge);
    var belowMin = computed > 0 && min > 0 && computed < min;
    if (belowMin) computed = min;

    var areaNode = document.getElementById('area-line');
    if (areaNode) areaNode.textContent = job.mode === 'product' ? '' : (area > 0 ? fmt(area) + ' م²' : 'اكتب المقاس');

    var rateNode = document.getElementById('rate-line');
    if (rateNode) {
      if (job.mode === 'product') {
        var product = productOf(job.productId);
        rateNode.textContent = product && num(product.price) > 0
          ? money(num(product.price)) + ' ج.م للقطعة × ' + qty
          : 'اختار منتج بسعر من الأسعار';
      } else if (isMulti) {
        rateNode.textContent = finTotal > 0 ? 'الأسعار محسوبة لكل سطر + تشطيب ' + money(finTotal) : '';
      } else {
        var rate = priceOf(draft.material);
        rateNode.textContent = rate > 0
          ? money(rate) + ' ج.م للمتر × ' + fmt(area) + ' م²' + (finTotal > 0 ? ' + تشطيب ' + money(finTotal) : '')
          : 'اختار خامة ليها سعر من الأسعار';
      }
      if (belowMin) rateNode.textContent += ' · أقل سعر للشغلانة ' + money(min);
    }

    var priceInput = document.getElementById('f-price');
    if (priceInput && !ui.priceTouched) priceInput.value = computed > 0 ? String(computed) : '';

    var shown = ui.priceTouched ? num(priceInput ? priceInput.value : 0) : computed;
    var totalNode = document.getElementById('total-line');
    if (totalNode) totalNode.textContent = shown > 0 ? money(shown) + ' ج.م' : 'مفيش سعر';

    var matRows = [];
    if (job.mode !== 'product') {
      var unitNow = draft.unit || job.unit;
      var entries = [];
      entries.push({ size: draft.size, qty: qty, material: draft.material });
      (draft.lines || []).forEach(function (line) {
        entries.push({ size: line.w && line.h ? line.w + '×' + line.h : '', qty: num(line.qty) || 1, material: line.material });
      });
      matRows = materialBreakdown(unitNow, entries);
    }
    renderMatTable(document.getElementById('matTable'), matRows, shown, belowMin);

    var discount = num(document.getElementById('f-discount') ? document.getElementById('f-discount').value : 0);
    var paid = num(document.getElementById('f-paid') ? document.getElementById('f-paid').value : 0);
    var balance = shown - discount - paid;
    var grandNode = document.getElementById('grand-line');
    if (grandNode) grandNode.textContent = shown > 0 ? money(shown) + ' ج.م' : 'مفيش سعر';
    var cardNotice = document.getElementById('cardNotice');
    if (cardNotice) {
      if (shown > 0) {
        cardNotice.innerHTML = '';
      } else if (job.mode !== 'product' && !(area > 0)) {
        cardNotice.innerHTML = '<p class="hint">اكتب العرض والارتفاع عشان السعر يظهر.</p>';
      } else if (job.mode === 'product') {
        var chosenProd = productOf(job.productId);
        cardNotice.innerHTML = chosenProd
          ? '<div class="card" style="margin-top:12px"><p class="hint" style="margin:0 0 10px">مفيش سعر للمنتج «' + esc(chosenProd.name) + '».</p><button type="button" class="btn primary small" data-act="go-prices" data-price-prod="' + esc(chosenProd.id) + '">حدد السعر</button></div>'
          : '<p class="hint">اختار المنتج عشان السعر يظهر.</p>';
      } else if (isMulti && totals.missing.length) {
        var missingMat = str(totals.missing[0]).trim();
        cardNotice.innerHTML = missingMat
          ? '<div class="card" style="margin-top:12px"><p class="hint" style="margin:0 0 10px">مفيش سعر للخامة «' + esc(missingMat) + '».</p><button type="button" class="btn primary small" data-act="go-prices" data-price-mat="' + esc(missingMat) + '">حدد السعر</button></div>'
          : '<p class="hint">اختار الخامة في كل سطر عشان السعر يظهر.</p>';
      } else {
        var matNameCard = str(draft.material).trim();
        cardNotice.innerHTML = matNameCard
          ? '<div class="card" style="margin-top:12px"><p class="hint" style="margin:0 0 10px">مفيش سعر للخامة «' + esc(matNameCard) + '».</p><button type="button" class="btn primary small" data-act="go-prices" data-price-mat="' + esc(matNameCard) + '">حدد السعر</button></div>'
          : '<p class="hint">اختار الخامة عشان السعر يظهر.</p>';
      }
    }
    var firstNode = document.getElementById('first-line-m2');
    if (firstNode) {
      if (job.mode === 'product') {
        firstNode.textContent = '';
      } else {
        var l1Area = round2(areaOf(draft.size, qty, draft.unit));
        var l1Rate = priceOf(draft.material);
        if (l1Area <= 0) firstNode.textContent = 'اكتب المقاس';
        else if (!(l1Rate > 0)) firstNode.textContent = fmt(l1Area) + ' م² · ' + (str(draft.material).trim() ? 'مفيش سعر للخامة' : 'اختار الخامة');
        else firstNode.textContent = fmt(l1Area) + ' م² · ' + money(linePrice(l1Area, l1Rate)) + ' ج.م';
      }
    }
    var lineNodes = document.querySelectorAll('[data-jm2]');
    Array.prototype.forEach.call(lineNodes, function (node) {
      var id = node.getAttribute('data-jm2');
      var line = null;
      for (var li = 0; li < (draft.lines || []).length; li++) if (draft.lines[li].id === id) line = draft.lines[li];
      if (!line) { node.textContent = ''; return; }
      var size = line.w && line.h ? line.w + '×' + line.h : '';
      var lArea = round2(areaOf(size, num(line.qty) || 1, draft.unit));
      var rate = priceOf(line.material);
      if (lArea <= 0) { node.textContent = 'اكتب المقاس'; return; }
      if (!(rate > 0)) { node.textContent = fmt(lArea) + ' م² · ' + (str(line.material).trim() ? 'مفيش سعر للخامة' : 'اختار الخامة'); return; }
      node.textContent = fmt(lArea) + ' م² · ' + money(linePrice(lArea, rate)) + ' ج.م';
    });
    var balanceNode = document.getElementById('balance-line');
    if (balanceNode) {
      if (shown <= 0) {
        balanceNode.textContent = '0 ج.م';
        balanceNode.className = 'm2-line';
      } else if (balance > 0) {
        balanceNode.textContent = money(balance) + ' ج.م';
        balanceNode.className = 'm2-line owed';
      } else if (balance === 0) {
        balanceNode.textContent = 'خلص';
        balanceNode.className = 'm2-line owed done';
      } else {
        balanceNode.textContent = 'دفع زيادة ' + money(Math.abs(balance)) + ' ج.م';
        balanceNode.className = 'm2-line owed done';
      }
    }
    var sumNode = document.getElementById('cust-summary');
    if (sumNode) {
      var typedName = str((document.getElementById('f-client') || {}).value).trim();
      var found = null;
      for (var ci = 0; ci < db.customers.length; ci++) {
        if (str(db.customers[ci].name).trim().toLowerCase() === typedName.toLowerCase()) { found = db.customers[ci]; break; }
      }
      if (found) {
        var others = db.jobs.filter(function (x) { return x.customerId === found.id && x.id !== job.id && x.status !== 'cancel'; });
        var running = others.reduce(function (sum, x) { return sum + jobTotal(x); }, 0);
        var st = customerStats(found);
        var countAll = others.length + 1;
        var runningAll = running + shown;
        sumNode.textContent = found.name + ' · شغله ' + countAll + ' · إجمالي ' + money(runningAll) + ' ج.م' + (st.balance > 0 ? ' · عليه باقي ' + money(st.balance) + ' ج.م' : '');
        sumNode.hidden = false;
      } else {
        sumNode.textContent = typedName ? 'عميل جديد' : '';
        sumNode.hidden = !typedName;
      }
    }

    return { area: area, computed: computed, shown: shown, balance: balance };
  }

  function materialBreakdown(unit, entries) {
    var out = [];
    var index = {};
    entries.forEach(function (entry) {
      var area = round2(areaOf(entry.size, entry.qty, unit));
      if (!(area > 0)) return;
      var name = str(entry.material).trim();
      var key = name || '__none';
      if (!index[key]) {
        index[key] = { material: name, area: 0, price: 0, rate: priceOf(entry.material) };
        out.push(index[key]);
      }
      index[key].area = round2(index[key].area + area);
      index[key].price += linePrice(area, priceOf(entry.material));
    });
    return out;
  }

  function renderMatTable(node, rows, shownTotal, minApplied) {
    if (!node) return;
    if (!rows || rows.length < 2) { node.hidden = true; node.innerHTML = ''; return; }
    var sum = 0;
    rows.forEach(function (row) { sum += row.price; });
    var html = '<div class="mat-head"><span>الخامة</span><span>الأمتار</span><span>السعر</span></div>';
    rows.forEach(function (row) {
      var name = row.material || 'من غير خامة';
      var priceText = row.rate > 0 ? money(row.price) + ' ج.م' : 'مفيش سعر';
      html += '<div class="mat-row"><b>' + esc(name) + '</b><span>' + fmt(row.area) + ' م²</span><span>' + priceText + '</span></div>';
    });
    if (minApplied && shownTotal > sum) {
      html += '<div class="mat-row"><b>أقل سعر للشغلانة</b><span></span><span>+' + money(shownTotal - sum) + ' ج.م</span></div>';
    }
    html += '<div class="mat-row total"><b>الإجمالي</b><span>' + fmt(round2(rows.reduce(function (t, r) { return t + r.area; }, 0))) + ' م²</span><span>' + (shownTotal > 0 ? money(shownTotal) + ' ج.م' : 'مفيش سعر') + '</span></div>';
    node.innerHTML = html;
    node.hidden = false;
  }

  function rowFilled(node) {
    var w = node.querySelector('[data-jk="w"]');
    var h = node.querySelector('[data-jk="h"]');
    return !!(w && h && w.value.trim() && h.value.trim());
  }

  function ensureCardTrailingLine() {
    if (!ui.sheet) return;
    var job = ui.sheet.job;
    if (job.mode === 'product') return;
    var host = document.getElementById('extraLines');
    if (!host) return;
    var rows = Array.prototype.slice.call(host.querySelectorAll('[data-jline]'));
    var lastRow = rows[rows.length - 1];
    var filled;
    if (lastRow) {
      filled = rowFilled(lastRow);
    } else {
      var w1 = document.getElementById('f-w');
      var h1 = document.getElementById('f-h');
      filled = !!(w1 && h1 && w1.value.trim() && h1.value.trim());
    }
    if (!filled) return;
    var material = lastRow && lastRow.querySelector('[data-jmat]') ? lastRow.querySelector('[data-jmat]').value : job.material;
    var line = { id: uid('l'), w: '', h: '', qty: '1', material: material };
    var current = readLinesFromDom();
    current.push(line);
    job.lines = current;
    host.insertAdjacentHTML('beforeend', extraLineBlock(line, current.length - 1));
    refreshCard();
  }

  function ensureCalcTrailingRow() {
    var box = document.getElementById('calcBox');
    if (!box) return;
    var last = db.calc[db.calc.length - 1];
    if (!last) return;
    if (!(num(last.w) > 0 && num(last.h) > 0)) return;
    var row = calcRow(last.material);
    db.calc.push(row);
    var html = calcRowHtml(row, db.calc.length - 1);
    var actions = box.querySelector('.actions');
    if (actions) actions.insertAdjacentHTML('beforebegin', html);
    else box.insertAdjacentHTML('beforeend', html);
    scheduleSave();
  }

  function materialOptions(selected) {
    var html = '<option value="">اختار الخامة</option>';
    var seen = [];
    db.prices.forEach(function (item) {
      var name = str(item.name).trim();
      if (!name || seen.indexOf(name) !== -1) return;
      seen.push(name);
      html += '<option value="' + esc(name) + '"' + (selected === name ? ' selected' : '') + '>' + esc(name) + '</option>';
    });
    if (selected && seen.indexOf(selected) === -1) {
      html += '<option value="' + esc(selected) + '" selected>' + esc(selected) + '</option>';
    }
    return html;
  }

  function extraLineBlock(line, index) {
    var html = '<div class="item" data-jline="' + line.id + '">';
    html += '<div class="item-grid">';
    html += '<label class="field"><span class="label">العرض</span><input type="text" inputmode="decimal" autocomplete="off" data-jk="w" aria-label="العرض" value="' + esc(str(line.w)) + '" placeholder="0"></label>';
    html += '<label class="field"><span class="label">الارتفاع</span><input type="text" inputmode="decimal" autocomplete="off" data-jk="h" aria-label="الارتفاع" value="' + esc(str(line.h)) + '" placeholder="0"></label>';
    html += '<label class="field"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" data-jk="qty" aria-label="الكمية" value="' + esc(str(line.qty) || '1') + '" placeholder="1"></label>';
    html += '<label class="field"><span class="label">الخامة</span><select class="select" data-jmat="' + line.id + '" aria-label="الخامة">' + materialOptions(str(line.material)) + '</select></label>';
    html += '<button type="button" class="item-x" data-act="line-del" data-id="' + line.id + '" aria-label="امسح البند">×</button>';
    html += '</div>';
    html += '<p class="item-m2" data-jm2="' + line.id + '"></p>';
    html += '</div>';
    return html;
  }

  function renderJobCard() {
    if (!ui.sheet) { sheetHost.innerHTML = ''; return; }
    var job = ui.sheet.job;
    var editing = ui.sheet.mode === 'edit';
    var isProduct = job.mode === 'product';
    var size = sizeParts(job);
    var status = statusOf(job.status);

    var html = (ui.sheet && ui.sheet.inline ? '<div class="inline-card"><div class="sheet-back"><div class="sheet">' : '<div class="sheet-back"><div class="sheet">');
    html += '<div class="grabber"></div>';
    html += '<div class="sheet-head"><div><p class="sheet-no">' + esc(job.no) + '</p><h2>' + (editing ? 'كارت الشغل' : 'شغلانة جديدة') + '</h2></div><button type="button" class="btn ghost" data-act="close-sheet">إغلاق</button></div>';
    html += '<div class="sheet-body" id="jobForm">';

    html += '<div class="field"><span class="label">العميل</span>';
    html += '<input type="text" id="f-client" aria-label="اسم العميل" value="' + esc(ui.sheet.client) + '" placeholder="اسم العميل أو الشركة" autocomplete="off">';
    if (db.customers.length && !editing) {
      html += '<div class="chips" id="quickClients">';
      db.customers.slice(0, 8).forEach(function (c) {
        html += '<button type="button" class="tag' + (c.name === ui.sheet.client ? ' on' : '') + '" data-client="' + c.id + '">' + esc(c.name) + '</button>';
      });
      html += '</div>';
    }
    html += '</div>';

    html += '<p class="hint" id="cust-summary" hidden></p>';
    html += '<label class="field"><span class="label">موبايل العميل</span><input type="tel" id="f-phone" aria-label="موبايل العميل" value="' + esc(ui.sheet.phone) + '" placeholder="01xxxxxxxxx" autocomplete="off"></label>';

    html += '<div class="field"><span class="label">السيلز</span>';
    var salesSeen = [];
    db.salesNames.forEach(function (name) {
      var clean = str(name).trim();
      if (!clean || salesSeen.indexOf(clean) !== -1) return;
      salesSeen.push(clean);
    });
    var curSales = str(job.sales).trim();
    if (curSales && salesSeen.indexOf(curSales) === -1) salesSeen.push(curSales);
    html += '<div class="picker">';
    html += '<button type="button" class="picker-btn" data-act="sales-toggle" aria-label="السيلز"><span>' + esc(curSales || 'اختار السيلز') + '</span><b class="chev">▾</b></button>';
    html += '<div class="picker-list" id="salesList"' + (ui.salesOpen ? '' : ' hidden') + '>';
    salesSeen.forEach(function (name) {
      html += '<div class="picker-row' + (name === curSales ? ' on' : '') + '">';
      html += '<button type="button" class="picker-name" data-act="sales-pick" data-name="' + esc(name) + '">' + esc(name) + '</button>';
      html += '<button type="button" class="picker-x" data-act="sales-del" data-name="' + esc(name) + '" aria-label="امسح السيلز">×</button>';
      html += '</div>';
    });
    html += '<div id="salesAddRow"><button type="button" class="picker-add" data-act="sales-new">إضافة</button></div>';
    html += '</div></div>';
    html += '</div>';


    html += '<div class="field"><span class="label">بالمتر ولا منتج جاهز</span><div class="chips" id="jobModes">';
    html += '<button type="button" class="tag' + (!isProduct ? ' on' : '') + '" data-jmode="material">بالمتر</button>';
    html += '<button type="button" class="tag' + (isProduct ? ' on' : '') + '" data-jmode="product">منتج جاهز</button>';
    html += '</div></div>';

    var isMulti = extraLines(job).length > 0;

    var noticeBlock = '<p class="hint" id="rate-line"></p>';
    noticeBlock += '<div id="cardNotice"></div>';
    if (ui.priceTouched) {
      noticeBlock += '<div class="grid"><label class="field"><span class="label">السعر بإيدك (ج.م)</span><input type="text" inputmode="numeric" autocomplete="off" id="f-price" aria-label="السعر" value="' + esc(job.price) + '" placeholder="0"></label>';
      noticeBlock += '<div class="field"><span class="label"> </span><button type="button" class="btn ghost" data-act="price-auto">رجّع للحساب</button></div></div>';
    } else {
      noticeBlock += '<div class="actions"><button type="button" class="btn ghost small" data-act="price-edit">تعديل السعر</button></div>';
    }

    if (isProduct) {
      html += '<div class="field"><span class="label">المنتج</span><div class="chips" id="jproducts">';
      db.products.forEach(function (item) {
        if (!str(item.name).trim()) return;
        html += '<button type="button" class="tag' + (item.id === job.productId ? ' on' : '') + '" data-jprod="' + item.id + '">' + esc(item.name) + '</button>';
      });
      html += '</div></div>';
      html += '<label class="field" style="max-width:160px"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" id="f-qty" aria-label="الكمية" value="' + esc(job.qty) + '" placeholder="1"></label>';
      html += '<div class="items-total">';
      html += '<div class="tot-line"><span class="k">إجمالي السعر</span><b class="v price" id="total-line">مفيش سعر</b></div>';
      html += '</div>';
      html += noticeBlock;
    } else {
      html += '<div class="field"><span class="label">المقاس</span>';
      html += '<div class="chips small" id="jobUnits">';
      html += '<button type="button" class="tag' + (job.unit !== 'm' ? ' on' : '') + '" data-unit="cm">سنتيمتر</button>';
      html += '<button type="button" class="tag' + (job.unit === 'm' ? ' on' : '') + '" data-unit="m">متر</button>';
      html += '</div></div>';

      html += '<div id="itemRows">';
      html += '<div class="item">';
      html += '<div class="item-grid">';
      html += '<label class="field"><span class="label">العرض</span><input type="text" inputmode="decimal" autocomplete="off" id="f-w" aria-label="العرض" value="' + esc(size.w) + '" placeholder="0"></label>';
      html += '<label class="field"><span class="label">الارتفاع</span><input type="text" inputmode="decimal" autocomplete="off" id="f-h" aria-label="الارتفاع" value="' + esc(size.h) + '" placeholder="0"></label>';
      html += '<label class="field"><span class="label">الكمية</span><input type="text" inputmode="numeric" autocomplete="off" id="f-qty" aria-label="الكمية" value="' + esc(job.qty) + '" placeholder="1"></label>';
      html += '<label class="field"><span class="label">الخامة</span><select id="f-material" class="select" aria-label="الخامة">' + materialOptions(job.material) + '</select></label>';
      html += '</div>';
      html += '<p class="item-m2" id="first-line-m2"></p>';
      html += '</div>';

      html += '<div id="extraLines">';
      extraLines(job).forEach(function (line, index) {
        html += extraLineBlock(line, index);
      });
      html += '</div>';
      html += '</div>';

      html += '<div class="items-total">';
      html += '<div class="tot-line"><span class="k">إجمالي الأمتار</span><b class="v" id="area-line">اكتب المقاس</b></div>';
      html += '<div class="tot-line"><span class="k">إجمالي السعر</span><b class="v price" id="total-line">مفيش سعر</b></div>';
      html += '</div>';
      html += '<div class="mat-table" id="matTable" hidden></div>';
      html += noticeBlock;
    }

    html += '<div class="field"><span class="label">التشطيب</span><div class="chips" id="jfinishes">';
    db.finishes.forEach(function (item) {
      var name = str(item.name).trim();
      if (!name) return;
      var on = (job.finish || []).some(function (f) { return f.name === name; });
      var price = num(item.price);
      html += '<button type="button" class="tag' + (on ? ' on' : '') + '" data-jfinish="' + esc(name) + '">' + esc(name) + (price > 0 ? ' +' + money(price) : '') + '</button>';
    });
    html += '</div></div>';

    html += '<div class="field"><span class="label">ميعاد التسليم</span>';
    html += '<input type="date" id="f-due" aria-label="ميعاد التسليم" value="' + esc(job.due) + '">';
    html += '<div class="chips small" id="dueQuick">';
    html += '<button type="button" class="tag" data-due="today">النهارده</button>';
    html += '<button type="button" class="tag" data-due="tomorrow">بكره</button>';
    html += '<button type="button" class="tag" data-due="2">بعد يومين</button>';
    html += '<button type="button" class="tag" data-due="none">من غير ميعاد</button>';
    html += '</div></div>';

    html += '<label class="field"><span class="label">ملاحظات</span><input type="text" id="f-note" aria-label="ملاحظات" value="' + esc(job.note) + '" placeholder="أي تفاصيل تفتكرها"></label>';

    html += '<div class="field"><span class="label">صورة (اختياري)</span>';
    var photoList = Array.isArray(job.photos) ? job.photos : [];
    if (photoList.length) {
      html += '<div class="shots">';
      photoList.forEach(function (src, photoIndex) {
        html += '<div class="shot-thumb"><img src="' + src + '" alt="' + (photoIndex + 1) + '" data-act="photo-open" data-i="' + photoIndex + '"><button type="button" class="shot-x" data-act="photo-del" data-i="' + photoIndex + '" aria-label="x">×</button></div>';
      });
      html += '</div>';
    }
    html += '<div class="actions">';
    html += '<button type="button" class="btn" data-act="photo">صوّر بالكاميرا</button>';
    html += '<button type="button" class="btn" data-act="photo-album">من الألبوم</button>';
    html += '</div>';
    html += '<input type="file" id="f-photo" accept="image/*" multiple style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">';
    html += '<input type="file" id="f-photo-cam" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">';
    html += '</div>';

    html += '<div class="card">';
    html += '<div class="field"><span class="label">الإجمالي</span><p class="m2-line" id="grand-line">مفيش سعر</p></div>';
    html += '<div class="grid">';
    html += '<label class="field"><span class="label">خصم</span><input type="text" inputmode="numeric" autocomplete="off" id="f-discount" aria-label="خصم" value="' + esc(job.discount) + '" placeholder="0"></label>';
    html += '<label class="field"><span class="label">المدفوع</span><input type="text" inputmode="numeric" autocomplete="off" id="f-paid" aria-label="مدفوع" value="' + esc(paidValue(job)) + '" placeholder="0"></label>';
    html += '</div>';
    html += '<div class="field"><span class="label">المتبقي</span><p class="m2-line" id="balance-line">0 ج.م</p></div>';
    html += '</div>';

    if (!(ui.sheet && ui.sheet.inline)) {
      html += '<div class="field"><span class="label">الحالة</span><div class="chips" id="statuses">';
      STATUSES.forEach(function (s) {
        html += '<button type="button" class="tag' + (job.status === s.key ? ' on' : '') + '" data-status="' + s.key + '">' + esc(s.label) + '</button>';
      });
      if (job.status === 'cancel') html += '<button type="button" class="tag on" data-status="cancel">ملغي</button>';
      html += '</div></div>';
    }

    html += '<div class="actions">';
    if (job.status === 'done' && refreshBalanceGuess() > 0) html += '<button type="button" class="btn primary" data-act="collect-now">اتحصّل</button>';
    html += '<button type="button" class="btn" data-act="quote">ابعت عرض السعر</button>';
    html += '</div>';

    html += '<p class="err" id="formErr" hidden></p>';
    html += '</div>';

    html += '<div class="sheet-foot">';
    if (ui.sheet && ui.sheet.inline) {
      html += '<button type="button" class="btn primary" data-act="export-job">تصدير للمطبعة</button>';
      html += '<button type="button" class="btn ghost" data-act="clear-entry">مسح البيانات</button>';
    } else {
      html += '<button type="button" class="btn primary" data-act="save">حفظ</button>';
      html += '<button type="button" class="btn ghost" data-act="close-sheet">إلغاء</button>';
      if (editing) html += '<button type="button" class="btn danger" data-act="delete">حذف</button>';
    }
    html += '</div>';

    html += (ui.sheet && ui.sheet.inline ? '</div></div></div>' : '</div></div>');
    var oldSheet = document.querySelector('.sheet');
    var keepSheetTop = oldSheet ? oldSheet.scrollTop : 0;
    var keepWinTop = window.scrollY || 0;
    if (ui.sheet && ui.sheet.inline) {
      var inlineHost = document.getElementById('inlineHost');
      if (inlineHost) inlineHost.innerHTML = html;
    } else {
      sheetHost.innerHTML = html;
      document.body.style.overflow = 'hidden';
    }
    var newSheet = document.querySelector('.sheet');
    if (newSheet && keepSheetTop) newSheet.scrollTop = keepSheetTop;
    if (keepWinTop) window.scrollTo(0, keepWinTop);
    updateFab();

    var form = document.getElementById('jobForm');
    form.addEventListener('input', function (event) {
      if (event.target && event.target.id === 'f-price') ui.priceTouched = true;
      refreshCard();
      ensureCardTrailingLine();
    });
    form.addEventListener('keydown', function (event) {
      if (event.target && event.target.id === 'f-sales-new' && event.key === 'Enter') {
        event.preventDefault();
        var saveBtn = document.querySelector('[data-act="sales-add"]');
        if (saveBtn) saveBtn.click();
        return;
      }
      if (!event.target || event.key !== 'Enter') return;
      if (!event.target.closest || !event.target.closest('#itemRows')) return;
      event.preventDefault();
      refreshCard();
      ensureCardTrailingLine();
      var host = document.getElementById('extraLines');
      var rows = host ? host.querySelectorAll('[data-jline]') : [];
      var last = rows[rows.length - 1];
      var focusEl = last ? last.querySelector('[data-jk="w"]') : document.getElementById('f-w');
      if (focusEl) focusEl.focus();
      var box = document.getElementById('jobForm');
      if (box && last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
    });
    form.addEventListener('change', function (event) {
      if (event.target && (event.target.id === 'f-photo' || event.target.id === 'f-photo-cam')) handlePhoto(event.target.files);
      if (event.target && event.target.id === 'f-type') { ui.sheet.job.type = event.target.value; }
      if (event.target && event.target.id === 'f-material') { ui.sheet.job.material = event.target.value; refreshCard(); }
      var lineMat = event.target && event.target.getAttribute ? event.target.getAttribute('data-jmat') : null;
      if (lineMat) {
        var lineList = ui.sheet.job.lines || [];
        for (var li = 0; li < lineList.length; li++) if (lineList[li].id === lineMat) lineList[li].material = event.target.value;
        refreshCard();
      }
    });

    refreshCard();
    ensureCardTrailingLine();
  }

  function refreshBalanceGuess() {
    var priceInput = document.getElementById('f-price');
    var shown = ui.priceTouched && priceInput ? num(priceInput.value) : 0;
    if (!shown) {
      var job = ui.sheet ? ui.sheet.job : {};
      var draft = draftFromDom();
      var guess = draftTotals(job, draft);
      shown = Math.round(guess.base + guess.finTotal);
      var min = num(db.minCharge);
      if (shown > 0 && min > 0 && shown < min) shown = min;
    }
    var discount = num(document.getElementById('f-discount') ? document.getElementById('f-discount').value : 0);
    var paid = num(document.getElementById('f-paid') ? document.getElementById('f-paid').value : 0);
    return shown - discount - paid;
  }

  function paidValue(job) {
    var v = num(job.paid) + num(job.deposit);
    return v > 0 ? String(v) : '';
  }
  /* ---------- أحداث كارت الشغل ---------- */

  function onCardClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (!ui.sheet) return;
    var job = ui.sheet.job;

    var typeNode = target.closest('[data-type]');
    if (typeNode) {
      captureCard();
      var typeValue = typeNode.getAttribute('data-type');
      job.type = job.type === typeValue ? '' : typeValue;
      renderJobCard();
      return;
    }

    var unitNode = target.closest('[data-unit]');
    if (unitNode) {
      captureCard();
      job.unit = unitNode.getAttribute('data-unit') === 'm' ? 'm' : 'cm';
      renderJobCard();
      return;
    }

    var matNode = target.closest('[data-material]');
    if (matNode) {
      captureCard();
      var matValue = matNode.getAttribute('data-material');
      job.material = job.material === matValue ? '' : matValue;
      renderJobCard();
      return;
    }

    var finNode = target.closest('[data-jfinish]');
    if (finNode) {
      captureCard();
      var finName = finNode.getAttribute('data-jfinish');
      var at = -1;
      for (var i = 0; i < job.finish.length; i++) if (job.finish[i].name === finName) at = i;
      if (at === -1) {
        var config = finishOf(finName);
        job.finish.push({ name: finName, price: config ? str(config.price) : '' });
      } else {
        job.finish.splice(at, 1);
      }
      renderJobCard();
      return;
    }

    var modeNode = target.closest('[data-jmode]');
    if (modeNode) {
      captureCard();
      job.mode = modeNode.getAttribute('data-jmode') === 'product' ? 'product' : 'material';
      renderJobCard();
      return;
    }

    var prodNode = target.closest('[data-jprod]');
    if (prodNode) {
      captureCard();
      var product = productOf(prodNode.getAttribute('data-jprod'));
      job.productId = product ? product.id : '';
      job.productName = product ? product.name : '';
      renderJobCard();
      return;
    }

    var statusNode = target.closest('[data-status]');
    if (statusNode) {
      captureCard();
      job.status = statusNode.getAttribute('data-status');
      renderJobCard();
      return;
    }

    var dueNode = target.closest('[data-due]');
    if (dueNode) {
      var due = document.getElementById('f-due');
      var which = dueNode.getAttribute('data-due');
      if (due) {
        due.value = which === 'today' ? todayISO() : which === 'tomorrow' ? addDaysISO(1) : which === '2' ? addDaysISO(2) : '';
        job.due = due.value;
        syncTags('#dueQuick [data-due]', 'data-due', '');
      }
      return;
    }

    var clientNode = target.closest('[data-client]');
    if (clientNode) {
      var customer = customerById(clientNode.getAttribute('data-client'));
      if (customer) {
        var nameInput = document.getElementById('f-client');
        var phoneInput = document.getElementById('f-phone');
        var salesInput = document.getElementById('f-sales');
        nameInput.value = customer.name;
        ui.sheet.client = customer.name;
        if (phoneInput && customer.phone) { phoneInput.value = customer.phone; ui.sheet.phone = customer.phone; }
        if (salesInput && !salesInput.value && customer.sales) salesInput.value = customer.sales;
        else if (!salesInput && customer.sales) { job.sales = customer.sales; }
        job.customerId = customer.id;
        syncTags('#quickClients [data-client]', 'data-client', customer.id);
      }
      return;
    }

    var actNode = target.closest('[data-act]');
    if (!actNode) return;
    var act = actNode.getAttribute('data-act');

    if (act === 'close-sheet') {
      if (ui.sheet && ui.sheet.inline) { ui.entry = null; render(); return; }
      closeSheet();
      return;
    }
    if (act === 'save') { saveJob(); return; }
    if (act === 'delete') {
      if (!ui.confirmDelete) {
        ui.confirmDelete = true;
        actNode.textContent = 'متأكد؟ اضغط تاني';
        actNode.classList.add('confirm');
        return;
      }
      db.jobs = db.jobs.filter(function (item) { return item.id !== job.id; });
      save();
      closeSheet();
      render();
      toast('الشغل اتمسح');
      return;
    }
    if (act === 'sales-toggle') {
      var listNode = document.getElementById('salesList');
      if (listNode) { listNode.hidden = !listNode.hidden; ui.salesOpen = !listNode.hidden; }
      return;
    }
    if (act === 'sales-pick') {
      captureCard();
      job.sales = actNode.getAttribute('data-name');
      ui.salesOpen = false;
      save();
      renderJobCard();
      return;
    }
    if (act === 'sales-new') {
      var addRow = document.getElementById('salesAddRow');
      if (!addRow) return;
      ui.salesOpen = true;
      addRow.innerHTML = '<div class="picker-new"><input type="text" id="f-sales-new" aria-label="اسم السيلز" placeholder="اسم السيلز" autocomplete="off"><button type="button" class="btn small" data-act="sales-add">حفظ</button></div>';
      var newInput = document.getElementById('f-sales-new');
      if (newInput) newInput.focus();
      return;
    }
    if (act === 'sales-add') {
      captureCard();
      var newSales = str((document.getElementById('f-sales-new') || {}).value).trim();
      if (!newSales) { toast('اكتب اسم السيلز الأول'); return; }
      if (db.salesNames.indexOf(newSales) === -1) db.salesNames.push(newSales);
      job.sales = newSales;
      ui.salesOpen = false;
      save();
      renderJobCard();
      toast('اتضاف: ' + newSales);
      return;
    }
    if (act === 'sales-del') {
      var delSales = actNode.getAttribute('data-name');
      captureCard();
      db.salesNames = db.salesNames.filter(function (name) { return str(name).trim() !== delSales; });
      if (str(job.sales).trim() === delSales) job.sales = '';
      ui.salesOpen = true;
      save();
      renderJobCard();
      return;
    }
    if (act === 'line-add') {
      captureCard();
      var lastLine = job.lines.length ? job.lines[job.lines.length - 1] : null;
      job.lines.push({
        id: uid('l'),
        w: '',
        h: '',
        qty: '1',
        material: lastLine ? lastLine.material : job.material
      });
      renderJobCard();
      return;
    }
    if (act === 'line-del') {
      var delLine = actNode.getAttribute('data-id');
      captureCard();
      job.lines = job.lines.filter(function (line) { return line.id !== delLine; });
      renderJobCard();
      return;
    }
    if (act === 'price-edit') {
      captureCard();
      ui.priceTouched = true;
      job.priceManual = true;
      renderJobCard();
      var priceInput = document.getElementById('f-price');
      if (priceInput) { priceInput.focus(); priceInput.select(); }
      return;
    }
    if (act === 'price-auto') {
      ui.priceTouched = false;
      job.priceManual = false;
      job.price = '';
      renderJobCard();
      return;
    }
    if (act === 'ready') {
      if (!finishJob(job, 'ready')) return;
      if (ui.sheet && ui.sheet.inline) { ui.entry = null; render(); }
      else { closeSheet(); render(); }
      toast('جاهز للتسليم · راح على العملاء');
      return;
    }
    if (act === 'export-job') {
      if (!finishJob(job, 'press')) return;
      ui.entry = null;
      render();
      toast('اتصدّر · راح لصفحة المطبعة');
      return;
    }
    if (act === 'clear-entry') {
      ui.entry = null;
      render();
      return;
    }
    if (act === 'finish') {
      if (!finishJob(job, 'done')) return;
      if (ui.sheet && ui.sheet.inline) { ui.entry = null; render(); }
      else { closeSheet(); render(); }
      toast('راح على العملاء');
      return;
    }
    if (act === 'advance') {
      captureCard();
      advanceJob(job);
      renderJobCard();
      return;
    }
    if (act === 'collect-now') {
      captureCard();
      settle(job);
      renderJobCard();
      return;
    }
    if (act === 'photo') {
      var camInput = document.getElementById('f-photo-cam');
      if (camInput) camInput.click();
      return;
    }
    if (act === 'photo-album') {
      var albInput = document.getElementById('f-photo');
      if (albInput) albInput.click();
      return;
    }
    if (act === 'photo-del') {
      var delIndex = num(actNode.getAttribute('data-i'));
      var delList = Array.isArray(job.photos) ? job.photos.slice() : [];
      delList.splice(delIndex, 1);
      job.photos = delList;
      job.photo = delList[0] || '';
      renderJobCard();
      return;
    }
    if (act === 'photo-open') {
      var openIndex = num(actNode.getAttribute('data-i'));
      var openList = Array.isArray(job.photos) ? job.photos : [];
      if (openList[openIndex]) showPhoto(openList[openIndex]);
      return;
    }
    if (act === 'quote') {
      captureCard();
      sendQuote(job);
      return;
    }
  }

  function persistJob(job) {
    var found = false;
    for (var i = 0; i < db.jobs.length; i++) if (db.jobs[i].id === job.id) found = true;
    if (found) {
      db.jobs = db.jobs.map(function (item) { return item.id === job.id ? job : item; });
    } else {
      db.jobs.unshift(job);
    }
  }

  function advanceJob(job) {
    var next = NEXT[job.status];
    if (!next) return;
    job.status = next;
    job.updatedAt = Date.now();
    persistJob(job);
    save();
    if (!ui.sheet) render();
    toast('بقى ' + statusOf(next).label);
  }

  function settle(job) {
    var balance = jobBalance(job);
    if (balance <= 0) return;
    job.paid = str(num(job.paid) + balance);
    job.updatedAt = Date.now();
    persistJob(job);
    save();
    toast('اتحصّل ' + money(balance) + ' ج.م');
  }

  function showPhoto(src) {
    var back = document.createElement('div');
    back.className = 'photo-full';
    back.innerHTML = '<img src="' + src + '" alt="photo">';
    back.addEventListener('click', function () { back.remove(); });
    document.body.appendChild(back);
  }

  function handlePhoto(files) {
    if (!files || !files.length || !ui.sheet) return;
    var job = ui.sheet.job;
    if (!Array.isArray(job.photos)) job.photos = job.photo ? [job.photo] : [];
    var list = Array.prototype.slice.call(files);
    var done = 0;
    list.forEach(function (file) {
      var reader = new FileReader();
      reader.onload = function () {
        var image = new Image();
        image.onload = function () {
          var max = 900;
          var scale = Math.min(1, max / Math.max(image.width, image.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          job.photos.push(canvas.toDataURL('image/jpeg', 0.7));
          job.photo = job.photos[0] || '';
          done += 1;
          if (done >= list.length) renderJobCard();
        };
        image.onerror = function () { toast('bad photo'); };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function quoteText(job) {
    var lines = ['حمدي برنت'];
    var customer = customerById(job.customerId);
    if (customer) lines.push('العميل: ' + customer.name);
    var title = [job.type, job.desc].filter(Boolean).join(' - ');
    if (title) lines.push('الشغل: ' + title);
    var qty = num(job.qty) || 1;
    if (job.mode === 'product') {
      if (job.productName) lines.push('المنتج: ' + job.productName + ' × ' + qty);
    } else if (extraLines(job).length) {
      var unitWord = job.unit === 'm' ? 'م' : 'سم';
      jobLineList(job).forEach(function (line, lineIndex) {
        lines.push('سطر ' + (lineIndex + 1) + ': ' + (line.size || 'من غير مقاس') + ' ' + unitWord + ' · ' + (line.material || 'من غير خامة') + ' · ' + fmt(round2(line.area)) + ' م² · ' + line.qty + ' قطعة');
      });
      lines.push('كل الأمتار: ' + fmt(round2(jobArea(job))) + ' م²');
    } else if (job.size) {
      lines.push('المقاس: ' + job.size + ' ' + (job.unit === 'm' ? 'م' : 'سم') + ' × ' + qty);
      if (job.material) lines.push('الخامة: ' + job.material);
    }
    var total = jobTotal(job);
    if (total > 0) lines.push('السعر: ' + money(total) + ' ج.م');
    var deposit = num(job.deposit);
    if (deposit > 0) lines.push('العربون: ' + money(deposit) + ' ج.م');
    var balance = jobBalance(job);
    if (balance > 0 && total > 0) lines.push('الباقي: ' + money(balance) + ' ج.م');
    if (job.due) lines.push('التسليم: ' + fmtDate(job.due));
    return lines.join('\n');
  }

  function sendQuote(job) {
    var customer = customerById(job.customerId);
    var phone = phoneDigits(customer ? customer.phone : ui.sheet.phone);
    var text = quoteText(job);
    if (!phone) {
      toast('اكتب موبايل العميل الأول');
      return;
    }
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(text), '_blank');
  }

  function ensureCustomer(name, phone, job) {
    var customer = null;
    for (var i = 0; i < db.customers.length; i++) {
      if (str(db.customers[i].name).toLowerCase() === str(name).toLowerCase()) customer = db.customers[i];
    }
    if (!customer) {
      customer = { id: uid('c'), name: name, phone: phone, sales: job.sales, createdAt: Date.now() };
      db.customers.unshift(customer);
    } else {
      if (phone) customer.phone = phone;
      if (job.sales && !customer.sales) customer.sales = job.sales;
    }
    return customer;
  }

  function finishJob(job, finalStatus) {
    var clientInput = document.getElementById('f-client');
    var name = clientInput ? clientInput.value.trim() : '';
    var err = document.getElementById('formErr');
    if (!name) {
      if (err) { err.textContent = 'اكتب اسم العميل الأول.'; err.hidden = false; }
      if (clientInput) clientInput.focus();
      return false;
    }
    captureCard();
    var phone = document.getElementById('f-phone') ? document.getElementById('f-phone').value.trim() : '';
    var customer = ensureCustomer(name, phone, job);
    job.customerId = customer.id;
    if (job.sales && db.salesNames.indexOf(job.sales) === -1) db.salesNames.push(job.sales);
    if (job.mode === 'product') {
      var product = productOf(job.productId);
      job.productName = product ? product.name : job.productName;
      job.size = '';
      job.material = '';
    } else {
      job.productId = '';
      job.productName = '';
    }
    if (!job.no) job.no = nextNo();
    var final = finalStatus || 'done';
    job.status = final;
    if (final === 'press') {
      job.pressAt = Date.now();
      job.finished = false;
      job.finishedAt = 0;
    } else {
      job.finished = true;
      job.finishedAt = Date.now();
    }
    job.updatedAt = Date.now();
    persistJob(job);
    save();
    return true;
  }

  function saveJob() {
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
    var descEl = document.getElementById('f-desc');
    var desc = descEl ? descEl.value.trim() : '';
    var hasSize = job.mode === 'product' || (document.getElementById('f-w') && document.getElementById('f-w').value.trim() && document.getElementById('f-h').value.trim());
    if (!desc && !job.type && !hasSize && !num(document.getElementById('f-price') ? document.getElementById('f-price').value : 0)) {
      err.textContent = 'اكتب الشغل عبارة عن إيه، أو المقاس، أو السعر.';
      err.hidden = false;
      return;
    }

    captureCard();

    var phone = document.getElementById('f-phone').value.trim();
    var customer = ensureCustomer(name, phone, job);
    job.customerId = customer.id;

    if (job.sales && db.salesNames.indexOf(job.sales) === -1) db.salesNames.push(job.sales);
    if (job.mode === 'product') {
      var product = productOf(job.productId);
      job.productName = product ? product.name : job.productName;
      job.size = '';
      job.material = '';
    } else {
      job.productId = '';
      job.productName = '';
    }
    if (!job.no) job.no = nextNo();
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

  /* ---------- أحداث الشاشات ---------- */

  function syncTags(selector, attr, value) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('on', nodes[i].getAttribute(attr) === value);
  }

  function onViewInput(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    if (target.id && target.id.indexOf('imp-') === 0) {
      updateImpose();
      scheduleSave();
      return;
    }

    var invInput = target.closest('[data-invk]');
    if (invInput) {
      var invCid = invInput.getAttribute('data-id');
      var invKey = invInput.getAttribute('data-invk');
      var invCust = customerById(invCid);
      if (invCust) {
        var inv = invOf(invCust);
        inv[invKey] = invKey === 'desc' ? invInput.value : normalizeDigits(invInput.value.trim());
        scheduleSave();
        var invCard = invInput.closest('.inv-card');
        if (invCard) {
          var tIn = invCard.querySelector('[data-invk=total]');
          var pIn = invCard.querySelector('[data-invk=paid]');
          var balNode = invCard.querySelector('[data-invbal]');
          if (tIn && pIn && balNode) {
            var balVal = looseNum(tIn.value) - looseNum(pIn.value);
            balNode.textContent = balVal > 0 ? money(balVal) + ' ج.م' : 'خلص';
          }
        }
      }
      return;
    }

    var priceRow = target.closest('[data-pid]');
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

    var finishRow = target.closest('[data-fid]');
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

    var prodRow = target.closest('[data-did]');
    if (prodRow) {
      var did = prodRow.getAttribute('data-did');
      for (var k = 0; k < db.products.length; k++) {
        if (db.products[k].id !== did) continue;
        if (target.classList.contains('prod-name')) db.products[k].name = target.value;
        if (target.classList.contains('prod-price')) db.products[k].price = target.value;
      }
      scheduleSave();
      return;
    }

    if (target.id === 'minCharge') {
      db.minCharge = target.value;
      scheduleSave();
      return;
    }

    var calcRowNode = target.closest('[data-row]');
    if (calcRowNode && target.getAttribute('data-k')) {
      var rowId = calcRowNode.getAttribute('data-row');
      var key = target.getAttribute('data-k');
      for (var m = 0; m < db.calc.length; m++) {
        if (db.calc[m].id !== rowId) continue;
        db.calc[m][key] = target.value;
      }
      scheduleSave();
      updateCalc();
      ensureCalcTrailingRow();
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
    if (ui.sheet && ui.sheet.inline && target.closest('#inlineHost')) { onCardClick(event); return; }
    var actNode = target.closest('[data-act]');
    var act = actNode ? actNode.getAttribute('data-act') : '';

    if (act === 'cust-photo') {
      var picSrc = actNode.getAttribute('src');
      if (picSrc) showPhoto(picSrc);
      return;
    }
    if (act === 'cust-status') {
      var csId = actNode.getAttribute('data-id');
      var csKey = actNode.getAttribute('data-st');
      for (var csi = 0; csi < db.jobs.length; csi++) {
        if (db.jobs[csi].id !== csId) continue;
        var csJob = db.jobs[csi];
        csJob.status = csKey;
        csJob.updatedAt = Date.now();
        if (csKey === 'done') {
          csJob.finished = true;
          if (!csJob.finishedAt) csJob.finishedAt = Date.now();
        } else if (csKey === 'ready') {
          csJob.finished = true;
          if (!csJob.finishedAt) csJob.finishedAt = Date.now();
        }
        save();
      }
      render();
      toast(csKey === 'done' ? 'اتعلم: استلم' : (csKey === 'ready' ? 'اتعلم: جاهز' : 'اتعلم: اتلغى'));
      return;
    }
    if (act === 'inv-lock') {
      var lockCust = customerById(actNode.getAttribute('data-id'));
      if (lockCust) {
        var lockInv = invOf(lockCust);
        var lockCard = actNode.closest('.inv-card');
        if (lockCard) {
          var lt = lockCard.querySelector('[data-invk=total]');
          var lp = lockCard.querySelector('[data-invk=paid]');
          var ld = lockCard.querySelector('[data-invk=desc]');
          if (lt) lockInv.total = String(looseNum(lt.value));
          if (lp) lockInv.paid = String(looseNum(lp.value));
          if (ld) lockInv.desc = ld.value;
        }
        lockInv.locked = true;
        lockInv.lockedAt = Date.now();
        save();
        render();
        toast('الفاتورة اتقفلت ونزلت في الجدول');
      }
      return;
    }
    if (act === 'inv-unlock') {
      var openCust = customerById(actNode.getAttribute('data-id'));
      if (openCust) {
        var openInv = invOf(openCust);
        openInv.locked = false;
        save();
        render();
        toast('الفاتورة اتفتحت للتعديل');
      }
      return;
    }

    var modeNode = target.closest('[data-mode]');
    if (modeNode) {
      db.calcMode = modeNode.getAttribute('data-mode') === 'product' ? 'product' : 'material';
      save();
      renderCalc();
      return;
    }
    var unitNode = target.closest('[data-unit]');
    if (unitNode && ui.tab === 'calc') {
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
      case 'new-job':
        openJobCard(blankJob(''), 'new');
        break;
      case 'open-job': {
        var jobId = actNode.getAttribute('data-id');
        var found = null;
        for (var i = 0; i < db.jobs.length; i++) if (db.jobs[i].id === jobId) found = db.jobs[i];
        if (found) openJobCard(JSON.parse(JSON.stringify(found)), 'edit');
        break;
      }
      case 'go-board':
        if (actNode.getAttribute('data-filter')) ui.boardFilter = actNode.getAttribute('data-filter');
        if (actNode.getAttribute('data-status')) {
          ui.boardStatus = actNode.getAttribute('data-status');
          ui.boardFilter = 'all';
        }
        setTab('board');
        break;
      case 'open-customer':
        openCustomer(actNode.getAttribute('data-id'));
        break;
      case 'back-customers':
        ui.report = null;
        render();
        break;
      case 'ask-del-customer':
        askDelete('customer', actNode.getAttribute('data-id'));
        break;
      case 'ask-del-job':
        askDelete('job', actNode.getAttribute('data-id'));
        break;
      case 'del-customer': {
        var dcId = actNode.getAttribute('data-id');
        db.jobs = db.jobs.filter(function (j) { return j.customerId !== dcId; });
        db.customers = db.customers.filter(function (c) { return c.id !== dcId; });
        if (ui.report === dcId) ui.report = null;
        save();
        closeSheet();
        render();
        toast('العميل اتمسح');
        break;
      }
      case 'del-job': {
        var djId = actNode.getAttribute('data-id');
        db.jobs = db.jobs.filter(function (j) { return j.id !== djId; });
        save();
        closeSheet();
        render();
        toast('الشغلانة اتمسحت');
        break;
      }
      case 'pay-add': {
        var payJobId = actNode.getAttribute('data-job');
        var payInput = document.getElementById('pay-' + payJobId);
        var payAmount = payInput ? normalizeDigits(payInput.value.trim()) : '';
        if (!(num(payAmount) > 0)) { toast('اكتب المبلغ الأول'); return; }
        var payJob = null;
        for (var pj = 0; pj < db.jobs.length; pj++) if (db.jobs[pj].id === payJobId) payJob = db.jobs[pj];
        if (!payJob) return;
        if (!Array.isArray(payJob.payments)) payJob.payments = [];
        payJob.payments.push({ id: uid('p'), amount: payAmount, at: Date.now() });
        payJob.updatedAt = Date.now();
        save();
        render();
        toast('اتسجلت دفعة ' + money(num(payAmount)) + ' ج.م');
        break;
      }
      case 'pay-del': {
        var pdJobId = actNode.getAttribute('data-job');
        var pdPayId = actNode.getAttribute('data-pay');
        for (var pdj = 0; pdj < db.jobs.length; pdj++) {
          if (db.jobs[pdj].id !== pdJobId) continue;
          if (!Array.isArray(db.jobs[pdj].payments)) break;
          db.jobs[pdj].payments = db.jobs[pdj].payments.filter(function (pay) { return pay.id !== pdPayId; });
          db.jobs[pdj].updatedAt = Date.now();
        }
        save();
        render();
        toast('الدفعة اتشالت');
        break;
      }
      case 'press-done': {
        var pdId = actNode.getAttribute('data-id');
        var pdJob = null;
        for (var pi = 0; pi < db.jobs.length; pi++) if (db.jobs[pi].id === pdId) pdJob = db.jobs[pi];
        if (pdJob) {
          pdJob.status = 'done';
          pdJob.finished = true;
          pdJob.finishedAt = Date.now();
          pdJob.updatedAt = Date.now();
          save();
          render();
          toast('خلص · راح على العملاء');
        }
        break;
      }
      case 'close-sheet':
        closeSheet();
        break;
      case 'new-for-customer': {
        var customerId = actNode.getAttribute('data-id');
        closeSheet();
        openJobCard(blankJob(customerId), 'new');
        break;
      }
      case 'wa-customer': {
        var cust = customerById(actNode.getAttribute('data-id'));
        var digits = cust ? phoneDigits(cust.phone) : '';
        if (digits) window.open('https://wa.me/' + digits, '_blank');
        else toast('مفيش موبايل للعميل ده');
        break;
      }
      case 'collect': {
        var collectId = actNode.getAttribute('data-id');
        var collectJob = null;
        for (var c = 0; c < db.jobs.length; c++) if (db.jobs[c].id === collectId) collectJob = db.jobs[c];
        if (collectJob) {
          settle(collectJob);
          render();
        }
        break;
      }
      case 'back-calc':
        setTab('calc');
        break;
      case 'go-prices':
        goPrices(actNode.getAttribute('data-price-mat'), actNode.getAttribute('data-price-prod'));
        break;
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
        db.products.push({ id: uid('d'), name: '', price: '' });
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
      case 'row-add': {
        var lastRow = db.calc[db.calc.length - 1];
        db.calc.push(calcRow(lastRow ? lastRow.material : db.calcMaterial));
        save();
        renderCalc();
        break;
      }
      case 'row-del': {
        var rowId = actNode.getAttribute('data-id');
        db.calc = db.calc.filter(function (row) { return row.id !== rowId; });
        if (!db.calc.length) db.calc = [calcRow()];
        save();
        renderCalc();
        break;
      }
      case 'calc-clear':
        db.calc = [calcRow(db.calcMaterial)];
        db.calcQty = '1';
        save();
        renderCalc();
        toast('اتمسح');
        break;
      case 'calc-to-job': {
        var job = blankJob('');
        job.mode = db.calcMode === 'product' ? 'product' : 'material';
        if (job.mode === 'product') {
          job.productId = db.calcProduct;
          var product = productOf(db.calcProduct);
          job.productName = product ? product.name : '';
          job.qty = db.calcQty || '1';
        } else {
          var first = db.calc[0];
          if (first && first.w && first.h) job.size = first.w + '×' + first.h;
          job.qty = String(num(first && first.qty) || 1);
          job.material = first ? str(first.material) : '';
          job.unit = db.calcUnit;
          job.lines = db.calc.slice(1).map(function (row) {
            return {
              id: uid('l'),
              w: normalizeDigits(str(row.w).trim()),
              h: normalizeDigits(str(row.h).trim()),
              qty: str(row.qty) || '1',
              material: str(row.material)
            };
          });
        }
        openJobCard(job, 'new');
        break;
      }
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
    if (target && target.id === 'imp-mat') {
      updateImpose();
      scheduleSave();
      return;
    }
    if (target && target.id === 'importFile' && target.files && target.files[0]) {
      importData(target.files[0]);
      target.value = '';
      return;
    }
    var rowMat = target && target.getAttribute ? target.getAttribute('data-row-mat') : null;
    if (rowMat) {
      for (var ri = 0; ri < db.calc.length; ri++) {
        if (db.calc[ri].id !== rowMat) continue;
        db.calc[ri].material = target.value;
        if (ri === 0) db.calcMaterial = target.value;
      }
      save();
      updateCalc();
      return;
    }
    if (target && target.id === 'calcMat') {
      db.calcMaterial = target.value;
      save();
      updateCalc();
    }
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
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1500);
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

  /* ---------- الشاشات والتشغيل ---------- */

  function goPrices(material, productId) {
    setTab('prices');
    setTimeout(function () {
      var target = null;
      if (productId) {
        var rows = document.querySelectorAll('[data-did]');
        for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute('data-did') === productId) target = rows[i];
      } else if (material) {
        var prows = document.querySelectorAll('[data-pid]');
        for (var j = 0; j < prows.length; j++) {
          var nameInput = prows[j].querySelector('.price-name');
          if (nameInput && str(nameInput.value).trim() === str(material).trim()) target = prows[j];
        }
      }
      if (target) {
        var field = target.querySelector('.price-val') || target.querySelector('.prod-price');
        if (target.scrollIntoView) target.scrollIntoView({ block: 'center' });
        if (field) field.focus();
      }
    }, 120);
  }

  function updateFab() {
    var f = document.getElementById('fab');
    if (!f) return;
    if (ui.report) { f.style.display = 'none'; return; }
    f.style.display = (ui.sheet || ui.tab === 'board' || ui.tab === 'press' || ui.tab === 'calc' || ui.tab === 'prices' || ui.tab === 'impose') ? 'none' : '';
  }

  function setTab(tab) {
    if (ui.sheet && ui.sheet.inline && tab !== 'board') captureCard();
    if (ui.sheet && ui.sheet.inline && tab !== 'board') ui.sheet = null;
    if (tab !== 'customers') ui.report = null;
    ui.tab = tab;
    var buttons = tabbar.querySelectorAll('[data-tab]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('on', buttons[i].getAttribute('data-tab') === tab);
    }
    updateFab();
    if (sub) {
      sub.textContent = tab === 'board' ? 'كل الشغل' : tab === 'press' ? 'المطبعة' : tab === 'calc' ? 'أمتار وسعر' : tab === 'customers' ? 'العملاء' : tab === 'prices' ? 'أسعارك' : tab === 'impose' ? 'تجميعات الاستيكر' : 'فواتير';
    }
    render();
  }

  function render() {
    if (ui.report) { renderReport(); window.scrollTo(0, 0); return; }
    if (ui.tab === 'calc') renderCalc();
    else if (ui.tab === 'impose') renderImpose();
    else if (ui.tab === 'press') renderPress();
    else if (ui.tab === 'customers') renderCustomers();
    else if (ui.tab === 'money') renderMoney();
    else if (ui.tab === 'prices') renderPrices();
    else renderBoard();
    window.scrollTo(0, 0);
  }

  tabbar.addEventListener('click', function (event) {
    var button = event.target.closest('[data-tab]');
    if (!button) return;
    if (ui.sheet && ui.sheet.inline) captureCard();
    if (ui.sheet) closeSheet();
    setTab(button.getAttribute('data-tab'));
  });

  var fab = document.getElementById('fab');
  if (fab) fab.addEventListener('click', function () { ui.entry = null; setTab('board'); });

  view.addEventListener('input', onViewInput);
  view.addEventListener('click', onViewClick);
  view.addEventListener('change', onViewChange);

  sheetHost.addEventListener('click', function (event) {
    if (event.target.classList && event.target.classList.contains('sheet-back')) {
      closeSheet();
      return;
    }
    if (ui.sheet) {
      onCardClick(event);
      return;
    }
    onViewClick(event);
  });

  window.addEventListener('resize', syncCalcBar);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncCalcBar);
    window.visualViewport.addEventListener('scroll', syncCalcBar);
  }

  var todayTab = tabbar.querySelector('[data-tab="today"]');
  if (todayTab && todayTab.parentNode) todayTab.parentNode.removeChild(todayTab);
  setTab('board');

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
