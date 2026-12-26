(function () {
  var Store = window.Store;
  var Mock = window.MockData || {};
  var Data = window.Data = {
    currentMonth: '',
    userName: '',
    months: [],
    summary: { income: 0, expense: 0, balance: 0, budgetTotal: 0 },
    categories: [],
    records: [],
    budgets: [],
    plans: [],
    weekReview: { range: '', spent: 0, observation: '', pause: '', tryNext: '' },
    monthReview: { spent: 0, saved: 0, budgetUse: 0, topCategory: '-', note: '' },
    _reviews: [],
    _pauses: [],
    error: null
  };

  function monthLabel(value) {
    var p = value.split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

  function recordAmount(r) {
    if (r.type === 'expense' && typeof r.actualAmount === 'number' && isFinite(r.actualAmount)) return r.actualAmount;
    return r.amount;
  }

  function currentMonthValue() {
    var d = new Date();
    var m = d.getMonth() + 1;
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : String(m));
  }

  function build(records, categories, budgets, goals, reviews, currentMonth, userName, pauses) {
    if (typeof currentMonth !== 'string' || !/^\d{4}-\d{2}$/.test(currentMonth)) {
      currentMonth = (typeof Mock.currentMonth === 'string' && /^\d{4}-\d{2}$/.test(Mock.currentMonth))
        ? Mock.currentMonth : currentMonthValue();
    }
    records = Array.isArray(records) ? records : [];
    categories = Array.isArray(categories) ? categories : [];
    budgets = Array.isArray(budgets) ? budgets : [];
    goals = Array.isArray(goals) ? goals : [];
    reviews = Array.isArray(reviews) ? reviews : [];
    Data.currentMonth = currentMonth;
    Data.userName = userName || '生活主理人';
    Data._records = records;
    Data._categories = categories;
    Data._budgets = budgets;
    Data._goals = goals;
    Data._reviews = reviews || [];
    Data._pauses = pauses || [];
    Data.records = records.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    });

    var monthSet = {};
    monthSet[currentMonth] = true;
    records.forEach(function (r) { monthSet[r.month] = true; });
    Data.months = Object.keys(monthSet).sort().reverse().map(function (m) {
      return { value: m, label: monthLabel(m) };
    });

    var monthRecords = records.filter(function (r) { return r.month === currentMonth; });
    var income = 0, expense = 0;
    monthRecords.forEach(function (r) {
      if (r.type === 'income') income += r.amount;
      else if (r.type === 'expense') expense += recordAmount(r);
    });

    var monthBudgets = budgets.filter(function (b) { return b.month === currentMonth; });
    var totalBudget = 0;
    var hasTotal = false;
    monthBudgets.forEach(function (b) {
      if (b.isTotal) { totalBudget += b.total; hasTotal = true; }
    });
    if (!hasTotal) monthBudgets.forEach(function (b) { totalBudget += b.total; });

    Data.summary = {
      income: income,
      expense: expense,
      balance: income - expense,
      budgetTotal: totalBudget
    };

    var expenseByCat = {};
    monthRecords.forEach(function (r) {
      if (r.type === 'expense') expenseByCat[r.cat] = (expenseByCat[r.cat] || 0) + recordAmount(r);
    });

    Data.categories = categories.slice().sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    }).map(function (c) {
      var amount = expenseByCat[c.name] || 0;
      return {
        name: c.name,
        amount: amount,
        ratio: expense ? Math.round(amount / expense * 100) : 0,
        color: c.color || '#a9b9b0'
      };
    });

    Data.budgets = monthBudgets.filter(function (b) { return !b.isTotal; }).map(function (b) {
      return {
        name: b.name,
        total: b.total,
        used: expenseByCat[b.name] || 0,
        color: b.color || '#a9b9b0'
      };
    });

    Data.plans = goals.map(function (g) {
      return { id: g.id, name: g.name, target: g.target, saved: g.saved, color: g.color || '#a9b9b0' };
    });

    var week = null, monthDoc = null;
    reviews.forEach(function (r) {
      if (r.month !== currentMonth) return;
      if (r.type === 'week') week = r;
      if (r.type === 'month') monthDoc = r;
    });
    if (week) {
      Data.weekReview = {
        range: week.range || '',
        spent: week.spent || 0,
        observation: week.observation || '',
        pause: week.pause || '',
        tryNext: week.tryNext || ''
      };
    } else {
      Data.weekReview = { range: '本周还没有复盘', spent: 0, observation: '还没有记录。', pause: '还没有记录。', tryNext: '还没有记录。' };
    }

    var top = null;
    Data.categories.forEach(function (c) { if (!top || c.amount > top.amount) top = c; });
    var budgetUse = totalBudget ? Math.floor(expense / totalBudget * 100) : 0;
    Data.monthReview = {
      spent: expense,
      saved: income - expense,
      budgetUse: budgetUse,
      topCategory: top && top.amount > 0 ? top.name : '-',
      note: monthDoc && monthDoc.note ? monthDoc.note : '这个月还没有留下总结。'
    };
  }

  Data.budgetForMonth = function (month) {
    var records = Data._records || [];
    var budgets = Data._budgets || [];
    var cats = Data._categories || [];
    var expense = 0;
    var usedByCat = {};
    records.forEach(function (r) {
      if (r.month !== month || r.type !== 'expense') return;
      var a = recordAmount(r);
      expense += a;
      usedByCat[r.cat] = (usedByCat[r.cat] || 0) + a;
    });
    var monthBudgets = budgets.filter(function (b) { return b.month === month; });
    var totalDoc = null;
    var totalBudget = 0;
    var hasTotal = false;
    monthBudgets.forEach(function (b) {
      if (b.isTotal) { totalDoc = b; totalBudget += b.total; hasTotal = true; }
    });
    if (!hasTotal) monthBudgets.forEach(function (b) { totalBudget += b.total; });

    var budgetByName = {};
    monthBudgets.forEach(function (b) { if (!b.isTotal) budgetByName[b.name] = b; });
    var categories = cats.map(function (c) {
      var b = budgetByName[c.name];
      return {
        name: c.name,
        color: c.color || '#a9b9b0',
        budgetId: b ? b.id : null,
        total: b ? b.total : 0,
        used: usedByCat[c.name] || 0
      };
    });
    monthBudgets.forEach(function (b) {
      if (b.isTotal) return;
      var found = false;
      categories.forEach(function (c) { if (c.name === b.name) found = true; });
      if (!found) {
        categories.push({
          name: b.name,
          color: b.color || '#a9b9b0',
          budgetId: b.id,
          total: b.total,
          used: usedByCat[b.name] || 0
        });
      }
    });

    return {
      month: month,
      expense: expense,
      totalBudget: totalBudget,
      hasTotal: hasTotal,
      totalDocId: totalDoc ? totalDoc.id : null,
      remaining: totalBudget - expense,
      pct: totalBudget ? Math.round(expense / totalBudget * 100) : 0,
      categories: categories
    };
  };

  Data.prevMonth = function (month) {
    var y = Number(month.slice(0, 4));
    var m = Number(month.slice(5));
    if (m === 1) return (y - 1) + '-12';
    return y + '-' + (m - 1 < 10 ? '0' + (m - 1) : String(m - 1));
  };

  Data.monthStats = function (month) {
    var records = Data._records || [];
    var cats = Data._categories || [];
    var colorByName = {};
    cats.forEach(function (c) { colorByName[c.name] = c.color || '#a9b9b0'; });
    var income = 0, expense = 0, entertainment = 0, aaAdvance = 0, aaPending = 0, aaCount = 0, count = 0;
    var awareness = { necessary: 0, impulse: 0, emotion: 0 };
    var byCatMap = {};
    records.forEach(function (r) {
      if (r.month !== month) return;
      if (r.type === 'income') {
        income += r.amount;
        count += 1;
        return;
      }
      if (r.type !== 'expense') return;
      var a = recordAmount(r);
      expense += a;
      count += 1;
      if (!byCatMap[r.cat]) byCatMap[r.cat] = 0;
      byCatMap[r.cat] += a;
      if (r.isEntertainment) entertainment += a;
      if (r.awareness && awareness[r.awareness] !== undefined) awareness[r.awareness] += a;
      if (typeof r.paybackAmount === 'number' && r.paybackAmount > 0) {
        aaAdvance += r.amount;
        aaPending += r.paybackAmount;
        aaCount += 1;
      }
    });
    var byCat = Object.keys(byCatMap).map(function (name) {
      var amount = byCatMap[name];
      return {
        name: name,
        amount: amount,
        ratio: expense ? Math.round(amount / expense * 100) : 0,
        color: colorByName[name] || '#a9b9b0'
      };
    }).sort(function (a, b) { return b.amount - a.amount; });
    var pauseList = (Data._pauses || []).filter(function (p) {
      if (!p.createdAt) return false;
      var d = new Date(p.createdAt);
      var pm = d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1);
      return pm === month;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    return {
      month: month,
      income: income,
      expense: expense,
      balance: income - expense,
      count: count,
      byCat: byCat,
      entertainment: entertainment,
      awareness: awareness,
      aaAdvance: aaAdvance,
      aaPending: aaPending,
      aaCount: aaCount,
      budget: Data.budgetForMonth(month),
      pauses: pauseList,
      reviewDocs: (Data._reviews || []).filter(function (r) { return r.month === month && !r.isExample; })
    };
  };

  Data.findReview = function (type, month, week) {
    var list = Data._reviews || [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.isExample || r.type !== type || r.month !== month) continue;
      if (type === 'week' && String(r.week) !== String(week)) continue;
      return r;
    }
    return null;
  };

  function load() {
    return Promise.all([
      Store.getAll('records'),
      Store.getAll('categories'),
      Store.getAll('budgets'),
      Store.getAll('goals'),
      Store.getAll('reviews'),
      Store.getAll('pauses'),
      Store.getSetting('currentMonth'),
      Store.getSetting('userName')
    ]).then(function (res) {
      build(res[0], res[1], res[2], res[3], res[4], res[6], res[7], res[5]);
      Data.error = null;
      return Data;
    });
  }

  Data.init = function () {
    if (!Store.isSupported()) {
      var err = new Error('当前浏览器不支持本地存储（IndexedDB）');
      Data.error = err;
      return Promise.reject(err);
    }
    return Store.init().then(load).catch(function (err) {
      Data.error = err;
      throw err;
    });
  };

  Data.reload = load;

  Data.recordsByMonth = function (month) {
    return Store.recordsByMonth(month);
  };
})();
