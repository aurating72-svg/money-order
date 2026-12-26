(function () {
  var DB_NAME = 'money-order-db';
  var DB_VERSION = 1;
  var SCHEMA_VERSION = 1;
  var dbPromise = null;
  var idSeq = 0;

  var STORES = ['records', 'categories', 'budgets', 'goals', 'pauses', 'reviews', 'settings', 'meta'];

  function DataError(code, message) {
    var err = new Error(message || code);
    err.name = 'DataError';
    err.code = code;
    return err;
  }

  function isSupported() {
    return true;
  }

  function generateId(prefix) {
    prefix = prefix || 'id';
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return prefix + '-' + window.crypto.randomUUID();
    }
    idSeq += 1;
    return prefix + '-' + Date.now().toString(36) + '-' + idSeq.toString(36) + '-' +
      Math.random().toString(36).slice(2, 8);
  }

  function req(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || DataError('DB_ERROR', '本地存储操作失败')); };
    });
  }

  var FB_KEY = 'money-order-fallback-v1';
  var fbStorage = (function () {
    try {
      var t = '__money_order_test__';
      window.localStorage.setItem(t, '1');
      window.localStorage.removeItem(t);
      return window.localStorage;
    } catch (e) {
      return null;
    }
  })();
  var fbData = null;

  function fbLoad() {
    if (fbData) return fbData;
    var parsed = null;
    if (fbStorage) {
      try { parsed = JSON.parse(fbStorage.getItem(FB_KEY) || 'null'); } catch (e) { parsed = null; }
    }
    fbData = {};
    STORES.forEach(function (name) {
      fbData[name] = parsed && Array.isArray(parsed[name]) ? parsed[name] : [];
    });
    return fbData;
  }

  function fbSave() {
    if (!fbStorage) return;
    try { fbStorage.setItem(FB_KEY, JSON.stringify(fbData)); } catch (e) {}
  }

  function fbClone(obj) {
    return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
  }

  function fbStore(tx, name) {
    var keyPath = (name === 'settings' || name === 'meta') ? 'key' : 'id';
    var list = fbLoad()[name];

    function findIndex(key) {
      for (var i = 0; i < list.length; i++) {
        if (list[i][keyPath] === key) return i;
      }
      return -1;
    }

    function request(exec) {
      var r = { result: undefined, error: null, onsuccess: null, onerror: null };
      tx._pending += 1;
      Promise.resolve().then(function () {
        if (tx._aborted) return;
        try {
          r.result = exec();
        } catch (err) {
          r.error = err;
          tx._failed = true;
          tx._finishOne();
          if (r.onerror) r.onerror({ target: r });
          return;
        }
        tx._finishOne();
        if (r.onsuccess) r.onsuccess({ target: r });
      });
      return r;
    }

    function dup() {
      var err = new Error('数据已存在或名称重复');
      err.name = 'ConstraintError';
      return err;
    }

    return {
      add: function (obj) {
        return request(function () {
          if (!obj || obj[keyPath] === undefined) throw DataError('INVALID_KEY', '数据格式不正确');
          if (findIndex(obj[keyPath]) >= 0) throw dup();
          if (name === 'categories') {
            for (var i = 0; i < list.length; i++) {
              if (list[i].name === obj.name) throw dup();
            }
          }
          list.push(fbClone(obj));
          fbSave();
          return obj[keyPath];
        });
      },
      put: function (obj) {
        return request(function () {
          if (!obj || obj[keyPath] === undefined) throw DataError('INVALID_KEY', '数据格式不正确');
          var i = findIndex(obj[keyPath]);
          if (i >= 0) list[i] = fbClone(obj); else list.push(fbClone(obj));
          fbSave();
          return obj[keyPath];
        });
      },
      delete: function (key) {
        return request(function () {
          var i = findIndex(key);
          if (i >= 0) list.splice(i, 1);
          fbSave();
        });
      },
      clear: function () {
        return request(function () {
          list.length = 0;
          fbSave();
        });
      },
      get: function (key) {
        return request(function () {
          var i = findIndex(key);
          return i >= 0 ? fbClone(list[i]) : undefined;
        });
      },
      getAll: function () {
        return request(function () {
          return list.map(fbClone);
        });
      },
      count: function () {
        return request(function () { return list.length; });
      },
      index: function (indexName) {
        return {
          getAll: function (value) {
            return request(function () {
              return list.filter(function (item) { return item[indexName] === value; }).map(fbClone);
            });
          }
        };
      }
    };
  }

  function openFallbackDb() {
    fbLoad();
    return Promise.resolve({
      objectStoreNames: { contains: function () { return true; } },
      transaction: function (storeNames) {
        var names = Array.isArray(storeNames) ? storeNames : [storeNames];
        var tx = {
          _pending: 0,
          _done: false,
          _completed: false,
          _failed: false,
          _aborted: false,
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: function (name) {
            if (names.indexOf(name) < 0) throw DataError('NO_STORE', '未找到数据表');
            return fbStore(tx, name);
          },
          abort: function () {
            if (tx._completed || tx._aborted) return;
            tx._aborted = true;
            if (tx.onabort) tx.onabort();
          }
        };
        tx._finishOne = function () {
          tx._pending -= 1;
          tx._maybeComplete();
        };
        tx._maybeComplete = function () {
          if (!tx._done || tx._pending > 0 || tx._completed || tx._failed || tx._aborted) return;
          tx._completed = true;
          if (tx.oncomplete) tx.oncomplete();
        };
        Promise.resolve().then(function () {
          tx._done = true;
          tx._maybeComplete();
        });
        return tx;
      }
    });
  }

  function openNativeDb() {
    return new Promise(function (resolve, reject) {
      if (typeof window.indexedDB === 'undefined' || window.indexedDB === null) {
        reject(DataError('UNSUPPORTED', '当前浏览器不支持本地存储（IndexedDB）'));
        return;
      }
      var request;
      try {
        request = window.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) {
        reject(DataError('UNSUPPORTED', '无法打开本地存储'));
        return;
      }
      request.onupgradeneeded = function (event) {
        var db = request.result;
        if (!db.objectStoreNames.contains('records')) {
          var records = db.createObjectStore('records', { keyPath: 'id' });
          records.createIndex('month', 'month', { unique: false });
          records.createIndex('date', 'date', { unique: false });
          records.createIndex('cat', 'cat', { unique: false });
          records.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('categories')) {
          var categories = db.createObjectStore('categories', { keyPath: 'id' });
          categories.createIndex('name', 'name', { unique: true });
        }
        if (!db.objectStoreNames.contains('budgets')) {
          var budgets = db.createObjectStore('budgets', { keyPath: 'id' });
          budgets.createIndex('month', 'month', { unique: false });
        }
        if (!db.objectStoreNames.contains('goals')) {
          db.createObjectStore('goals', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('pauses')) {
          var pauses = db.createObjectStore('pauses', { keyPath: 'id' });
          pauses.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('reviews')) {
          var reviews = db.createObjectStore('reviews', { keyPath: 'id' });
          reviews.createIndex('month', 'month', { unique: false });
          reviews.createIndex('type', 'type', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || DataError('OPEN_FAILED', '无法打开本地存储')); };
      request.onblocked = function () { reject(DataError('BLOCKED', '本地存储被其他页面占用，请关闭其他标签页后重试')); };
    });
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    var native;
    if (location.protocol === 'file:') {
      native = Promise.reject(DataError('FILE_ORIGIN', 'file 协议下使用浏览器本地缓存'));
    } else {
      native = openNativeDb();
    }
    dbPromise = native.catch(function (err) {
      if (err && err.code === 'BLOCKED') throw err;
      return openFallbackDb();
    });
    return dbPromise;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split('-');
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function validMonth(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}$/.test(value) && Number(value.slice(5)) >= 1 && Number(value.slice(5)) <= 12;
  }

  function positiveAmount(value) {
    var n = typeof value === 'string' ? Number(value) : value;
    return typeof n === 'number' && isFinite(n) && n > 0 ? n : null;
  }

  function nonNegative(value) {
    var n = typeof value === 'string' ? Number(value) : value;
    return typeof n === 'number' && isFinite(n) && n >= 0 ? n : null;
  }

  function validateRecord(input, isUpdate) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_RECORD', '记录数据格式不正确');
    var amount = positiveAmount(input.amount);
    if (amount === null) throw DataError('INVALID_AMOUNT', '金额必须大于 0');
    if (!validDate(input.date)) throw DataError('INVALID_DATE', '日期无效，请填写正确的日期');
    if (input.type !== 'expense' && input.type !== 'income') throw DataError('INVALID_TYPE', '记录类型不正确');
    if (typeof input.cat !== 'string' || !input.cat.trim()) throw DataError('INVALID_CAT', '请选择或填写分类');
    if (input.note !== undefined && typeof input.note !== 'string') throw DataError('INVALID_NOTE', '备注格式不正确');
    var payback = 0;
    if (input.paybackAmount !== undefined && input.paybackAmount !== null && input.paybackAmount !== '') {
      payback = nonNegative(input.paybackAmount);
      if (payback === null) throw DataError('INVALID_AMOUNT', '待收回金额不能为负');
    }
    if (input.type === 'expense' && payback > amount) {
      throw DataError('INVALID_AMOUNT', '待收回金额不能大于垫付金额');
    }
    if (input.type !== 'expense') payback = 0;
    var awareness = '';
    if (input.awareness !== undefined && input.awareness !== null && input.awareness !== '') {
      if (input.awareness !== 'necessary' && input.awareness !== 'impulse' && input.awareness !== 'emotion') {
        throw DataError('INVALID_AWARENESS', '消费觉察类型不正确');
      }
      awareness = input.awareness;
    }
    if (input.type !== 'expense') awareness = '';
    var out = {
      id: input.id || generateId('rec'),
      date: input.date,
      month: input.date.slice(0, 7),
      cat: input.cat.trim(),
      type: input.type,
      note: (input.note || '').trim(),
      amount: amount,
      isEntertainment: input.type === 'expense' ? !!input.isEntertainment : false,
      paybackAmount: payback,
      awareness: awareness,
      actualAmount: input.type === 'expense' ? amount - payback : amount
    };
    if (isUpdate && !input.id) throw DataError('MISSING_ID', '更新记录需要 id');
    if (input.createdAt) out.createdAt = input.createdAt;
    return out;
  }

  function validateBudget(input, isUpdate) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_BUDGET', '预算数据格式不正确');
    var total = positiveAmount(input.total);
    if (total === null) throw DataError('INVALID_AMOUNT', '预算金额必须大于 0');
    if (!validMonth(input.month)) throw DataError('INVALID_MONTH', '预算月份无效');
    if (typeof input.name !== 'string' || !input.name.trim()) throw DataError('INVALID_NAME', '预算名称不能为空');
    var out = {
      id: input.id || generateId('budget'),
      month: input.month,
      name: input.name.trim(),
      total: total,
      isTotal: !!input.isTotal
    };
    if (input.color) out.color = input.color;
    return out;
  }

  function validateGoal(input) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_GOAL', '目标数据格式不正确');
    var target = positiveAmount(input.target);
    if (target === null) throw DataError('INVALID_AMOUNT', '目标金额必须大于 0');
    var saved = nonNegative(input.saved);
    if (saved === null) throw DataError('INVALID_AMOUNT', '已存金额不能小于 0');
    if (typeof input.name !== 'string' || !input.name.trim()) throw DataError('INVALID_NAME', '目标名称不能为空');
    var out = { id: input.id || generateId('goal'), name: input.name.trim(), target: target, saved: saved };
    if (input.color) out.color = input.color;
    return out;
  }

  function validateCategory(input) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_CATEGORY', '分类数据格式不正确');
    if (typeof input.name !== 'string' || !input.name.trim()) throw DataError('INVALID_NAME', '分类名称不能为空');
    var out = { id: input.id || generateId('cat'), name: input.name.trim() };
    if (input.color) out.color = input.color;
    if (typeof input.order === 'number') out.order = input.order;
    return out;
  }

  var PAUSE_WAITS = [10, 1440, 4320];
  var PAUSE_STATUS = ['等待中', '已买', '不买', '再想想'];

  function validatePause(input) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_PAUSE', '欲望暂停数据格式不正确');
    var out = {
      id: input.id || generateId('pause'),
      name: typeof input.name === 'string' ? input.name.trim() : '',
      reason: typeof input.reason === 'string' ? input.reason.trim() : '',
      createdAt: typeof input.createdAt === 'number' && isFinite(input.createdAt) ? input.createdAt : Date.now(),
      waitMinutes: 10,
      status: '等待中'
    };
    if (input.price !== undefined && input.price !== null && input.price !== '') {
      var price = nonNegative(input.price);
      if (price === null) throw DataError('INVALID_AMOUNT', '价格不能为负');
      out.price = price;
    }
    if (input.waitMinutes !== undefined && input.waitMinutes !== null && input.waitMinutes !== '') {
      var wm = Number(input.waitMinutes);
      if (PAUSE_WAITS.indexOf(wm) === -1) throw DataError('INVALID_WAIT', '等待时长只能选择 10 分钟、24 小时或 72 小时');
      out.waitMinutes = wm;
    } else if (input.wait === '24h') out.waitMinutes = 1440;
    else if (input.wait === '72h') out.waitMinutes = 4320;
    if (input.status !== undefined) {
      if (PAUSE_STATUS.indexOf(input.status) === -1) throw DataError('INVALID_STATUS', '状态不正确');
      out.status = input.status;
    }
    if (input.answers !== undefined) {
      if (!Array.isArray(input.answers)) throw DataError('INVALID_ANSWERS', '六问答案格式不正确');
      out.answers = input.answers.map(function (a) {
        if (!a || typeof a !== 'object') throw DataError('INVALID_ANSWERS', '六问答案格式不正确');
        return {
          step: a.step,
          label: typeof a.label === 'string' ? a.label : '',
          weight: typeof a.weight === 'string' ? a.weight : '',
          reason: typeof a.reason === 'string' ? a.reason : '',
          note: typeof a.note === 'string' ? a.note : ''
        };
      });
    }
    if (input.decidedAt !== undefined && input.decidedAt !== null && input.decidedAt !== '') {
      if (typeof input.decidedAt !== 'number' || !isFinite(input.decidedAt)) throw DataError('INVALID_DATE', '决定时间不正确');
      out.decidedAt = input.decidedAt;
    }
    if (typeof input.source === 'string') out.source = input.source;
    return out;
  }

  function validateReview(input) {
    if (!input || typeof input !== 'object') throw DataError('INVALID_REVIEW', '复盘数据格式不正确');
    if (input.type !== 'week' && input.type !== 'month' && input.type !== 'report') throw DataError('INVALID_TYPE', '复盘类型不正确');
    if (!validMonth(input.month)) throw DataError('INVALID_MONTH', '复盘月份无效');
    var out = {};
    for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) out[k] = input[k];
    if (!out.id) out.id = generateId('review');
    return out;
  }

  function validateByStore(storeName, input, isUpdate) {
    switch (storeName) {
      case 'records': return validateRecord(input, isUpdate);
      case 'budgets': return validateBudget(input, isUpdate);
      case 'goals': return validateGoal(input);
      case 'categories': return validateCategory(input);
      case 'pauses': return validatePause(input);
      case 'reviews': return validateReview(input);
      case 'settings':
        if (!input || typeof input !== 'object' || typeof input.key !== 'string' || !input.key) {
          throw DataError('INVALID_SETTING', '设置项格式不正确');
        }
        return { key: input.key, value: input.value };
      case 'meta':
        if (!input || typeof input !== 'object' || typeof input.key !== 'string' || !input.key) {
          throw DataError('INVALID_META', '版本信息格式不正确');
        }
        return { key: input.key, value: input.value };
      default:
        throw DataError('UNKNOWN_STORE', '未知的数据表：' + storeName);
    }
  }

  function write(tx, storeName, op, payload) {
    return new Promise(function (resolve, reject) {
      var os = tx.objectStore(storeName);
      var request;
      if (op === 'add') request = os.add(payload);
      else if (op === 'put') request = os.put(payload);
      else if (op === 'delete') request = os.delete(payload);
      else { reject(DataError('BAD_OP', '未知操作')); return; }
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        var err = request.error || DataError('WRITE_FAILED', '保存失败');
        if (err && err.name === 'ConstraintError') err = DataError('DUPLICATE', '数据已存在或名称重复');
        reject(err);
      };
    });
  }

  function runTx(storeNames, mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = db.transaction(storeNames, mode);
        } catch (e) {
          reject(DataError('TX_FAILED', '保存失败：无法写入本地存储'));
          return;
        }
        var result;
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = function () { reject(tx.error || DataError('WRITE_FAILED', '保存失败')); };
        tx.onabort = function () { reject(tx.error || DataError('WRITE_FAILED', '保存失败，已取消本次写入')); };
        try {
          var p = fn(tx, function (value) { result = value; });
          if (p && typeof p.then === 'function') {
            p.catch(function (err) { try { tx.abort(); } catch (e) {} reject(err); });
          }
        } catch (err) {
          try { tx.abort(); } catch (e) {}
          reject(err);
        }
      });
    });
  }

  function get(storeName, id) {
    return openDb().then(function (db) {
      return req(db.transaction(storeName, 'readonly').objectStore(storeName).get(id));
    });
  }

  function getAll(storeName) {
    return openDb().then(function (db) {
      return req(db.transaction(storeName, 'readonly').objectStore(storeName).getAll());
    });
  }

  function getByIndex(storeName, indexName, value) {
    return openDb().then(function (db) {
      var index = db.transaction(storeName, 'readonly').objectStore(storeName).index(indexName);
      return req(index.getAll(value));
    });
  }

  function add(storeName, data) {
    var record;
    try { record = validateByStore(storeName, data, false); }
    catch (err) { return Promise.reject(err); }
    return runTx([storeName], 'readwrite', function (tx) {
      return write(tx, storeName, 'add', record);
    }).then(function () { return record; });
  }

  function update(storeName, data) {
    var record;
    var keyName = (storeName === 'settings' || storeName === 'meta') ? 'key' : 'id';
    try {
      if (!data || !data[keyName]) throw DataError('MISSING_ID', '更新数据需要 id');
      record = validateByStore(storeName, data, true);
    } catch (err) { return Promise.reject(err); }
    return get(storeName, record[keyName]).then(function (existing) {
      if (!existing) throw DataError('NOT_FOUND', '要更新的数据不存在');
      if (storeName === 'records' && existing.createdAt && !record.createdAt) record.createdAt = existing.createdAt;
      return runTx([storeName], 'readwrite', function (tx) {
        return write(tx, storeName, 'put', record);
      }).then(function () { return record; });
    });
  }

  function remove(storeName, id) {
    if (!id) return Promise.reject(DataError('MISSING_ID', '删除数据需要 id'));
    return runTx([storeName], 'readwrite', function (tx) {
      return write(tx, storeName, 'delete', id);
    }).then(function () { return id; });
  }

  function recordsByMonth(month) {
    if (!validMonth(month)) return Promise.reject(DataError('INVALID_MONTH', '月份格式应为 YYYY-MM'));
    return getByIndex('records', 'month', month).then(function (list) {
      return list.sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return a.id < b.id ? 1 : -1;
      });
    });
  }

  function getSetting(key) {
    return get('settings', key).then(function (doc) { return doc ? doc.value : undefined; });
  }

  function setSetting(key, value) {
    if (typeof key !== 'string' || !key) return Promise.reject(DataError('INVALID_SETTING', '设置项格式不正确'));
    return putDoc('settings', { key: key, value: value }).then(function () { return value; });
  }

  function currentMonthValue() {
    var d = new Date();
    var m = d.getMonth() + 1;
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : String(m));
  }

  function seedArr(list) {
    return Array.isArray(list) ? list : [];
  }

  function seed(db) {
    var M = window.MockData || {};
    var currentMonth = validMonth(M.currentMonth) ? M.currentMonth : currentMonthValue();
    var now = Date.now();
    var tx;
    try {
      tx = db.transaction(STORES, 'readwrite');
    } catch (e) {
      return Promise.reject(DataError('SEED_FAILED', '初始化示例数据失败'));
    }
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || DataError('SEED_FAILED', '初始化示例数据失败')); };
      tx.onabort = function () { reject(tx.error || DataError('SEED_FAILED', '初始化示例数据失败')); };
      try {
        var osRecords = tx.objectStore('records');
        seedArr(M.records).forEach(function (r) {
          osRecords.add({
            id: 'rec-' + r.id,
            date: r.date,
            month: r.date.slice(0, 7),
            cat: r.cat,
            type: r.type,
            note: r.note,
            amount: r.amount,
            isEntertainment: false,
            paybackAmount: 0,
            actualAmount: r.amount,
            createdAt: now
          });
        });
        var osCats = tx.objectStore('categories');
        seedArr(M.categories).forEach(function (c, i) {
          osCats.add({ id: 'cat-' + (i + 1), name: c.name, color: c.color, order: i });
        });
        var osBudgets = tx.objectStore('budgets');
        if (M.summary && M.summary.budgetTotal > 0) {
          osBudgets.add({ id: 'budget-total-' + currentMonth, month: currentMonth, name: '总预算', total: M.summary.budgetTotal, isTotal: true });
        }
        seedArr(M.budgets).forEach(function (b, i) {
          osBudgets.add({ id: 'budget-' + currentMonth + '-' + (i + 1), month: currentMonth, name: b.name, total: b.total, color: b.color, isTotal: false });
        });
        var osGoals = tx.objectStore('goals');
        seedArr(M.plans).forEach(function (p, i) {
          osGoals.add({ id: 'goal-' + (i + 1), name: p.name, target: p.target, saved: p.saved, color: p.color });
        });
        var osReviews = tx.objectStore('reviews');
        if (M.weekReview && M.weekReview.range) {
          osReviews.add({
            id: 'review-example-week', type: 'week', month: currentMonth,
            range: M.weekReview.range, spent: M.weekReview.spent,
            observation: M.weekReview.observation, pause: M.weekReview.pause,
            tryNext: M.weekReview.tryNext, isExample: true
          });
        }
        if (M.monthReview && M.monthReview.note) {
          osReviews.add({
            id: 'review-example-month', type: 'month', month: currentMonth,
            topCategory: M.monthReview.topCategory, note: M.monthReview.note, isExample: true
          });
        }
        var osSettings = tx.objectStore('settings');
        osSettings.put({ key: 'currentMonth', value: currentMonth });
        osSettings.put({ key: 'userName', value: M.userName || '生活主理人' });
        var osMeta = tx.objectStore('meta');
        osMeta.put({ key: 'schemaVersion', value: SCHEMA_VERSION });
        osMeta.put({ key: 'seededAt', value: now });
        osMeta.put({ key: 'seeded', value: true });
      } catch (err) {
        try { tx.abort(); } catch (e) {}
        reject(err);
      }
    });
  }

  function ensureSeeded(db) {
    return req(db.transaction('meta', 'readonly').objectStore('meta').get('seeded')).then(function (seeded) {
      if (seeded && seeded.value) return false;
      return req(db.transaction('records', 'readonly').objectStore('records').count()).then(function (count) {
        if (count > 0) return false;
        return seed(db).then(function () { return true; });
      });
    });
  }

  function migrateCategories(db) {
    return req(db.transaction('meta', 'readonly').objectStore('meta').get('categoriesVersion')).then(function (doc) {
      if (doc && doc.value === 2) return;
      var M = window.MockData || {};
      var cats = seedArr(M.categories);
      if (!cats.length) return;
      return runTx(['categories', 'meta'], 'readwrite', function (tx) {
        var os = tx.objectStore('categories');
        os.clear();
        cats.forEach(function (c, i) {
          os.put({ id: 'cat-' + (i + 1), name: c.name, color: c.color, order: i });
        });
        tx.objectStore('meta').put({ key: 'categoriesVersion', value: 2 });
      });
    });
  }

  function putDoc(storeName, input) {
    var record;
    try { record = validateByStore(storeName, input, false); }
    catch (err) { return Promise.reject(err); }
    return runTx([storeName], 'readwrite', function (tx) {
      return write(tx, storeName, 'put', record);
    }).then(function () { return record; });
  }

  function setMeta(key, value) {
    return putDoc('meta', { key: key, value: value });
  }

  function snapshotAll() {
    return Promise.all(STORES.map(function (name) { return getAll(name); })).then(function (lists) {
      var data = {};
      STORES.forEach(function (name, i) { data[name] = lists[i]; });
      return { schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: data };
    });
  }

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: '备份文件不是有效的 JSON 对象' };
    if (typeof obj.schemaVersion !== 'number' || !isFinite(obj.schemaVersion)) {
      return { ok: false, error: '备份文件缺少版本号（schemaVersion）' };
    }
    if (obj.schemaVersion < 1 || obj.schemaVersion > SCHEMA_VERSION) {
      return { ok: false, error: '备份文件版本不受支持（备份版本 ' + obj.schemaVersion + '，当前版本 ' + SCHEMA_VERSION + '）' };
    }
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      return { ok: false, error: '备份文件缺少 data 数据段' };
    }
    var out = {};
    try {
      for (var i = 0; i < STORES.length; i++) {
        var name = STORES[i];
        var list = obj.data[name];
        if (!Array.isArray(list)) throw DataError('INVALID_BACKUP', '备份文件缺少「' + name + '」数据或格式不正确');
        out[name] = list.map(function (item) {
          return validateByStore(name, item, false);
        });
      }
    } catch (err) {
      return { ok: false, error: (err && err.message) || '备份数据结构不正确' };
    }
    return { ok: true, data: out };
  }

  function replaceAll(backup) {
    var res = validateBackup(backup);
    if (!res.ok) return Promise.reject(DataError('INVALID_BACKUP', res.error));
    var data = res.data;
    return runTx(STORES, 'readwrite', function (tx) {
      STORES.forEach(function (name) {
        var os = tx.objectStore(name);
        os.clear();
        data[name].forEach(function (item) { os.put(item); });
      });
    }).then(function () { return data; });
  }

  function monthOfTs(ts) {
    if (typeof ts !== 'number' || !isFinite(ts)) return '';
    var d = new Date(ts);
    var m = d.getMonth() + 1;
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : String(m));
  }

  function clearMonth(month) {
    if (!validMonth(month)) return Promise.reject(DataError('INVALID_MONTH', '月份格式应为 YYYY-MM'));
    return Promise.all([getAll('records'), getAll('budgets'), getAll('reviews'), getAll('pauses')]).then(function (res) {
      var removeRecords = res[0].filter(function (r) { return r.month === month; });
      var removeBudgets = res[1].filter(function (b) { return b.month === month; });
      var removeReviews = res[2].filter(function (r) { return r.month === month; });
      var removePauses = res[3].filter(function (p) { return monthOfTs(p.createdAt) === month; });
      return runTx(['records', 'budgets', 'reviews', 'pauses'], 'readwrite', function (tx) {
        removeRecords.forEach(function (r) { tx.objectStore('records').delete(r.id); });
        removeBudgets.forEach(function (b) { tx.objectStore('budgets').delete(b.id); });
        removeReviews.forEach(function (r) { tx.objectStore('reviews').delete(r.id); });
        removePauses.forEach(function (p) { tx.objectStore('pauses').delete(p.id); });
      }).then(function () {
        return {
          records: removeRecords.length,
          budgets: removeBudgets.length,
          reviews: removeReviews.length,
          pauses: removePauses.length
        };
      });
    });
  }

  function clearAll() {
    var now = Date.now();
    return runTx(STORES, 'readwrite', function (tx) {
      STORES.forEach(function (name) { tx.objectStore(name).clear(); });
      var osMeta = tx.objectStore('meta');
      osMeta.put({ key: 'seeded', value: true });
      osMeta.put({ key: 'schemaVersion', value: SCHEMA_VERSION });
      osMeta.put({ key: 'clearedAt', value: now });
    });
  }

  var initPromise = null;

  function init() {
    if (initPromise) return initPromise;
    initPromise = openDb().then(function (db) {
      return ensureSeeded(db).then(function () { return migrateCategories(db); }).then(function () { return db; });
    }).catch(function (err) {
      initPromise = null;
      throw err;
    });
    return initPromise;
  }

  window.Store = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    SCHEMA_VERSION: SCHEMA_VERSION,
    STORES: STORES,
    DataError: DataError,
    isSupported: isSupported,
    generateId: generateId,
    open: openDb,
    init: init,
    get: get,
    getAll: getAll,
    add: add,
    update: update,
    remove: remove,
    getByIndex: getByIndex,
    recordsByMonth: recordsByMonth,
    getSetting: getSetting,
    setSetting: setSetting,
    setMeta: setMeta,
    snapshotAll: snapshotAll,
    validateBackup: validateBackup,
    replaceAll: replaceAll,
    clearMonth: clearMonth,
    clearAll: clearAll,
    validateRecord: validateRecord,
    validateBudget: validateBudget,
    validateGoal: validateGoal
  };
})();
