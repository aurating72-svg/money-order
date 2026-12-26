(function () {
  var Pages = window.Pages = window.Pages || {};
  var state = {
    month: null,
    cat: 'all',
    type: 'all',
    week: 'all',
    sort: 'desc',
    search: '',
    openPanel: null,
    quickOpen: false,
    form: null,
    saving: false
  };

  var searchTimer = null;

  function catEmoji(name, isIncome) {
    if (isIncome) return '💰';
    var map = {
      '餐饮': '🍱', '美食': '🍱', '交通': '🚌', '出行': '🚌', '购物': '🛍️',
      '居住': '🏠', '住房': '🏠', '房租': '🏠', '饮品': '☕', '奶茶': '☕',
      '娱乐': '🎬', '学习': '📚', '其他': '✨', '生活费': '💰',
      '生活用品': '🧺', '日用品': '🧺', '服饰': '👗', '美妆': '💄', '社交': '👥'
    };
    if (map[name]) return map[name];
    for (var k in map) if (String(name).indexOf(k) !== -1) return map[k];
    return '✨';
  }

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  var INCOME_CATS = ['生活费', '工资', '兼职', '其他'];

  function D() { return window.Data; }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var p = value.split('-');
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    var dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function monthLabel(value) {
    var p = value.split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

  function todayStr() {
    var now = new Date();
    var m = String(now.getMonth() + 1);
    var d = String(now.getDate());
    return now.getFullYear() + '-' + (m.length < 2 ? '0' + m : m) + '-' + (d.length < 2 ? '0' + d : d);
  }

  function defaultDate(month) {
    var today = todayStr();
    return today.slice(0, 7) === month ? today : month + '-01';
  }

  function findRecord(id) {
    var list = D().records;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function categoryNames(type, extra) {
    var names = [];
    if (type === 'income') {
      INCOME_CATS.forEach(function (n) { names.push(n); });
    } else {
      D().categories.forEach(function (c) { if (names.indexOf(c.name) < 0) names.push(c.name); });
    }
    if (extra && names.indexOf(extra) < 0) names.push(extra);
    return names;
  }

  function allCatNames(month) {
    var names = ['生活费'];
    D().categories.forEach(function (c) { if (names.indexOf(c.name) < 0) names.push(c.name); });
    D().records.forEach(function (r) {
      if (r.month === month && names.indexOf(r.cat) < 0) names.push(r.cat);
    });
    return names;
  }

  function monthWeeks(month) {
    var y = Number(month.slice(0, 4));
    var m = Number(month.slice(5));
    var days = new Date(y, m, 0).getDate();
    var firstWd = new Date(y, m - 1, 1).getDay();
    if (firstWd === 0) firstWd = 7;
    var weeks = [];
    var cur = 1;
    var idx = 1;
    while (cur <= days) {
      var len = idx === 1 ? (8 - firstWd) : 7;
      var end = Math.min(days, cur + len - 1);
      weeks.push({
        value: String(idx),
        label: '第' + idx + '周 ' + m + '/' + cur + '-' + m + '/' + end,
        start: cur,
        end: end
      });
      cur = end + 1;
      idx += 1;
    }
    return weeks;
  }

  Pages.setRecordCat = function (value) { state.cat = value; state.openPanel = null; };
  Pages.setRecordMonth = function (value) { state.month = value; state.cat = 'all'; state.week = 'all'; state.openPanel = null; };

  function dateLabel(date) {
    var p = date.split('-');
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return Number(p[1]) + '月' + Number(p[2]) + '日 · ' + WEEKDAYS[dt.getDay()];
  }

  function recIcon(name) {
    var paths = {
      edit: '<path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
      del: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
      chev: '<path d="M6 9l6 6 6-6"/>'
    };
    return '<svg class="rec-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
  }

  function aaHint(f) {
    var a = Number(f.advance);
    var p = Number(f.payback);
    if (!isFinite(a) || a < 0) a = 0;
    if (!isFinite(p) || p < 0) p = 0;
    var own = a - p;
    if (own < 0) own = 0;
    return '待收回的部分不计入你的实际支出，这笔中你自己承担 ¥' + own.toLocaleString('zh-CN') + '。';
  }

  function renderForm() {
    var f = state.form;
    if (!f) return '';
    var title = f.mode === 'edit' ? '编辑记录' : (f.type === 'income' ? '记一笔收入' : '记一笔支出');
    var isExpense = f.type === 'expense';
    var cats = categoryNames(f.type, f.cat);
    var catGrid = cats.map(function (c) {
      return '<button type="button" class="cat-cell' + (c === f.cat ? ' selected' : '') + '" data-rec-pick-cat="' + esc(c) + '">' +
        '<span class="cat-emoji">' + catEmoji(c, !isExpense) + '</span>' +
        '<span class="cat-name">' + esc(c) + '</span></button>';
    }).join('');
    var amountField;
    if (isExpense && f.aa) {
      amountField =
        '<div class="amount-field"><label for="rec-advance">垫付金额</label>' +
          '<div class="amount-input-row"><span>¥</span>' +
          '<input id="rec-advance" type="number" inputmode="decimal" step="0.01" min="0" data-f-advance value="' + esc(f.advance) + '" placeholder="0.00"></div></div>' +
        '<div class="form-field"><label for="rec-payback">待收回金额</label>' +
          '<input id="rec-payback" type="number" inputmode="decimal" step="0.01" min="0" data-f-payback value="' + esc(f.payback) + '" placeholder="请输入待收回金额"></div>' +
        '<p class="hint aa-hint" id="rec-aa-hint">' + esc(aaHint(f)) + '</p>';
    } else {
      amountField =
        '<div class="amount-field"><label for="rec-amount">金额</label>' +
          '<div class="amount-input-row"><span>¥</span>' +
          '<input id="rec-amount" type="number" inputmode="decimal" step="0.01" min="0" data-f-amount value="' + esc(f.amount) + '" placeholder="0.00"></div></div>';
    }
    var customCatField = isExpense ?
      '<details class="sheet-fold"><summary>自定义分类</summary><div class="sheet-fold-body"><div class="inline-add">' +
        '<input id="rec-newcat" type="text" maxlength="12" data-f-newcat value="' + esc(f.newCat || '') + '" placeholder="输入新分类名称">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-rec-add-cat>添加</button>' +
      '</div></div></details>' : '';
    var awareOpts = [
      { value: '', label: '不标记' },
      { value: 'necessary', label: '必要消费' },
      { value: 'impulse', label: '冲动消费' },
      { value: 'emotion', label: '情绪消费' }
    ].map(function (o) {
      return '<label class="toggle-pill"><input type="radio" name="rec-awareness" data-f-awareness value="' + o.value + '"' +
        ((f.awareness || '') === o.value ? ' checked' : '') + '><span>' + o.label + '</span></label>';
    }).join('');
    var flags = isExpense ?
      '<p class="sheet-section-title">消费觉察（选填）</p>' +
      '<div class="toggle-row">' + awareOpts + '</div>' +
      '<div class="toggle-row">' +
        '<label class="toggle-pill"><input type="checkbox" data-f-ent' + (f.isEntertainment ? ' checked' : '') + '><span>娱乐消费</span></label>' +
        '<label class="toggle-pill"><input type="checkbox" data-f-aa' + (f.aa ? ' checked' : '') + '><span>AA 垫付</span></label>' +
      '</div>' : '';
    return '<div class="sheet-overlay" data-rec-overlay>' +
      '<section class="card card-form form-sheet" role="dialog" aria-label="' + title + '">' +
      '<div class="form-sheet-head"><h2>' + title + '</h2>' +
        '<button type="button" class="form-sheet-close" data-rec-cancel aria-label="关闭">×</button></div>' +
      amountField +
      '<p class="sheet-section-title">消费分类</p>' +
      '<div class="cat-grid">' + catGrid + '</div>' +
      flags +
      customCatField +
      '<div class="form-field"><label for="rec-date">日期</label>' +
        '<input id="rec-date" type="date" data-f-date value="' + esc(f.date) + '"></div>' +
      '<div class="form-field"><label for="rec-note">备注（选填）</label>' +
        '<textarea id="rec-note" rows="2" maxlength="120" data-f-note placeholder="写下一句真实感受，方便复盘时回看">' + esc(f.note) + '</textarea></div>' +
      (f.error ? '<p class="form-error">' + esc(f.error) + '</p>' : '') +
      '<button class="btn btn-primary btn-block" data-rec-save' + (state.saving ? ' disabled' : '') + '>' + (state.saving ? '保存中…' : '保存记录') + '</button>' +
      '</section></div>';
  }

  function shownAmount(r) {
    return r.type !== 'income' && typeof r.actualAmount === 'number' && isFinite(r.actualAmount) ? r.actualAmount : r.amount;
  }

  function renderRow(r) {
    var income = r.type === 'income';
    var sign = income ? '+' : '-';
    var label = r.note ? r.note : '无备注';
    var shown = shownAmount(r);
    return '<div class="record-row rec-item" data-rec-edit="' + esc(r.id) + '">' +
      '<div class="rec-item-icon' + (income ? ' income' : '') + '">' + catEmoji(r.cat, income) + '</div>' +
      '<div class="rec-item-main">' +
        '<strong class="rec-note' + (r.note ? '' : ' empty-note') + '">' + esc(label) + '</strong>' +
        '<span class="rec-cat-tag' + (income ? ' income' : '') + '">' + esc(r.cat) + '</span>' +
      '</div>' +
      '<div class="rec-item-right">' +
        '<div class="record-amount' + (income ? ' income' : '') + '">' + sign + '¥' + esc(shown.toLocaleString('zh-CN')) + '</div>' +
        '<button class="rec-icon-btn danger" data-rec-del="' + esc(r.id) + '" aria-label="删除" title="删除">' + recIcon('del') + '</button>' +
      '</div>' +
      '</div>';
  }

  Pages.records = function () {
    var M = D();
    var month = state.month || M.currentMonth;
    var weeks = monthWeeks(month);
    var weekDef = null;
    if (state.week !== 'all') {
      for (var wi = 0; wi < weeks.length; wi++) if (weeks[wi].value === state.week) weekDef = weeks[wi];
    }
    var monthAll = M.records.filter(function (r) { return r.month === month; });
    var q = String(state.search || '').trim().toLowerCase();
    var rows = monthAll.filter(function (r) {
      var day = Number(r.date.slice(8, 10));
      var kindOk = true;
      if (state.type === 'expense') kindOk = r.type === 'expense';
      else if (state.type === 'income') kindOk = r.type === 'income';
      else if (state.type === 'ent') kindOk = r.type === 'expense' && !!r.isEntertainment;
      else if (state.type === 'aa') kindOk = r.type === 'expense' && typeof r.paybackAmount === 'number' && r.paybackAmount > 0;
      else if (state.type === 'nec') kindOk = r.type === 'expense' && r.awareness === 'necessary';
      else if (state.type === 'imp') kindOk = r.type === 'expense' && r.awareness === 'impulse';
      else if (state.type === 'emo') kindOk = r.type === 'expense' && r.awareness === 'emotion';
      var qOk = !q || String(r.note || '').toLowerCase().indexOf(q) !== -1 ||
        String(r.cat || '').toLowerCase().indexOf(q) !== -1 ||
        String(shownAmount(r)).indexOf(q) !== -1;
      return kindOk && qOk &&
        (state.cat === 'all' || r.cat === state.cat) &&
        (!weekDef || (day >= weekDef.start && day <= weekDef.end));
    });
    rows = rows.slice().sort(function (a, b) {
      if (a.date !== b.date) {
        return state.sort === 'asc' ? (a.date < b.date ? -1 : 1) : (a.date < b.date ? 1 : -1);
      }
      if (a.id === b.id) return 0;
      return state.sort === 'asc' ? (a.id < b.id ? -1 : 1) : (a.id < b.id ? 1 : -1);
    });

    var typeChips = [
      { value: 'all', label: '全部' },
      { value: 'expense', label: '支出' },
      { value: 'income', label: '收入' },
      { value: 'nec', label: '必要' },
      { value: 'imp', label: '冲动' },
      { value: 'emo', label: '情绪' }
    ].map(function (t) {
      return '<button class="rec-type-btn' + (state.type === t.value ? ' active' : '') + '" data-rec-type-filter="' + t.value + '">' + t.label + '</button>';
    }).join('');

    var weekLabel = '全部周';
    weeks.forEach(function (w) { if (w.value === state.week) weekLabel = w.label; });
    var weekOpts = '<button class="rec-opt' + (state.week === 'all' ? ' active' : '') + '" data-rec-week-filter="all">全部周</button>' +
      weeks.map(function (w) {
        return '<button class="rec-opt' + (state.week === w.value ? ' active' : '') + '" data-rec-week-filter="' + w.value + '">' + esc(w.label) + '</button>';
      }).join('');
    var weekPanel = '<div class="rec-filter">' +
      '<button class="rec-filter-toggle' + (state.openPanel === 'week' ? ' open' : '') + '" data-rec-panel="week" aria-expanded="' + (state.openPanel === 'week') + '">' +
        '<span class="rec-filter-k">周筛选</span><span class="rec-filter-v">' + esc(weekLabel) + '</span>' + recIcon('chev') +
      '</button>' +
      (state.openPanel === 'week' ? '<div class="rec-filter-panel">' + weekOpts + '</div>' : '') +
      '</div>';

    var catLabel = state.cat === 'all' ? '全部分类' : state.cat;
    var catOpts = '<button class="rec-opt' + (state.cat === 'all' ? ' active' : '') + '" data-rec-cat-filter="all">全部分类</button>' +
      allCatNames(month).map(function (c) {
        return '<button class="rec-opt' + (state.cat === c ? ' active' : '') + '" data-rec-cat-filter="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('');
    var catPanel = '<div class="rec-filter">' +
      '<button class="rec-filter-toggle' + (state.openPanel === 'cat' ? ' open' : '') + '" data-rec-panel="cat" aria-expanded="' + (state.openPanel === 'cat') + '">' +
        '<span class="rec-filter-k">分类筛选</span><span class="rec-filter-v">' + esc(catLabel) + '</span>' + recIcon('chev') +
      '</button>' +
      (state.openPanel === 'cat' ? '<div class="rec-filter-panel">' + catOpts + '</div>' : '') +
      '</div>';

    var monthExpense = 0;
    monthAll.forEach(function (r) {
      if (r.type === 'expense') monthExpense += shownAmount(r);
    });
    var rowExpenseCount = 0, rowExpenseSum = 0;
    rows.forEach(function (r) {
      if (r.type === 'expense') { rowExpenseCount += 1; rowExpenseSum += shownAmount(r); }
    });

    var listHtml;
    if (rows.length) {
      var groups = [];
      var groupMap = {};
      rows.forEach(function (r) {
        if (!groupMap[r.date]) {
          groupMap[r.date] = { date: r.date, rows: [], expense: 0 };
          groups.push(groupMap[r.date]);
        }
        groupMap[r.date].rows.push(r);
        if (r.type === 'expense') groupMap[r.date].expense += shownAmount(r);
      });
      listHtml = groups.map(function (g, gi) {
        return '<section class="card rec-day-card' + (gi % 2 ? ' tone-beige' : ' tone-sage') + '">' +
          '<div class="rec-group-head">' +
            '<span class="rec-group-date">' + esc(dateLabel(g.date)) + '</span>' +
            '<span class="rec-group-total">当日 -¥' + esc(g.expense.toLocaleString('zh-CN')) + '</span>' +
          '</div>' +
          g.rows.map(renderRow).join('') +
          '</section>';
      }).join('');
    } else if (monthAll.length === 0) {
      listHtml = '<section class="card rec-list-card"><p class="empty">这个月还没有记录，点右下角按钮记下第一笔吧。</p></section>';
    } else {
      listHtml = '<section class="card rec-list-card"><p class="empty">没有符合筛选条件的记录。</p></section>';
    }

    var recMonthMap = {};
    (M.records || []).forEach(function (r) { if (r.month) recMonthMap[r.month] = true; });
    var recMonths = Object.keys(recMonthMap).sort().reverse();
    var quickMonths = '';
    if (recMonths.length) {
      quickMonths = '<div class="rec-quick-wrap">' +
        '<button type="button" class="rec-quick-toggle" data-rec-quick-toggle aria-expanded="' + (state.quickOpen ? 'true' : 'false') + '">' +
          '有记录月份 ' + (state.quickOpen ? '▴' : '▾') + '</button>' +
        (state.quickOpen ? '<div class="rec-quick-months" aria-label="有记录月份">' +
          recMonths.map(function (m) {
            return '<button type="button" class="rec-quick-btn' + (m === month ? ' active' : '') + '" data-rec-quick-month="' + m + '">' + monthLabel(m) + '</button>';
          }).join('') +
          '</div>' : '') +
        '</div>';
    }

    return [
      '<div class="records-page">',
      '<div class="head-row">' +
        '<div class="page-head"><h1>消费记录</h1><p>记录不是目的，理解消费才是目的</p></div>' +
        UI.monthPicker(month, 'data-month', 'month-select') +
      '</div>',
      (window.BudgetReminder && typeof window.BudgetReminder.overspendBannerHtml === 'function' ? window.BudgetReminder.overspendBannerHtml() : ''),
      quickMonths,
      '<div class="rec-search"><span class="rec-search-ico">🔍</span>' +
        '<input type="search" data-rec-search value="' + esc(state.search) + '" placeholder="搜索备注、分类或金额" aria-label="搜索记录"></div>',
      '<div class="chips" role="tablist" aria-label="筛选">' + typeChips + '</div>',
      '<div class="rec-filter-grid">' +
        '<div class="rec-panel-row">' + weekPanel + catPanel + '</div>' +
      '</div>',
      '<div class="rec-summary-bar">共 <strong>' + rowExpenseCount + '</strong> 笔消费 · 合计支出 <strong>¥' + rowExpenseSum.toLocaleString('zh-CN') + '</strong></div>',
      renderForm(),
      listHtml,
      '<div class="rec-fab-row">' +
        '<button type="button" class="rec-fab-mini" data-rec-add="income">＋ 收入</button>' +
        '<button type="button" class="rec-fab" data-rec-add="expense">＋ 记一笔</button>' +
      '</div>',
      '</div>'
    ].join('');
  };

  function openForm(mode, type, record) {
    var month = state.month || D().currentMonth;
    var cats = categoryNames(type, record ? record.cat : '');
    var payback = record && typeof record.paybackAmount === 'number' ? record.paybackAmount : 0;
    state.form = {
      mode: mode,
      id: record ? record.id : null,
      type: type,
      amount: record ? String(record.amount) : '',
      advance: record ? String(record.amount) : '',
      payback: payback > 0 ? String(payback) : '',
      aa: payback > 0,
      isEntertainment: !!(record && record.isEntertainment),
      awareness: record && record.awareness ? record.awareness : '',
      cat: record ? record.cat : (cats[0] || ''),
      newCat: '',
      date: record ? record.date : defaultDate(month),
      note: record ? (record.note || '') : '',
      error: ''
    };
    UI.rerender();
  }

  function validateForm(f) {
    if (f.type === 'expense' && f.aa) {
      if (f.advance === '' || f.advance === null || f.advance === undefined) return '请填写垫付金额';
      var adv = Number(f.advance);
      if (!isFinite(adv) || adv <= 0) return '垫付金额必须是大于 0 的数字';
      if (f.payback === '' || f.payback === null || f.payback === undefined) return '请填写待收回金额';
      var pay = Number(f.payback);
      if (!isFinite(pay) || pay < 0) return '待收回金额不能为负';
      if (pay > adv) return '待收回金额不能大于垫付金额';
    } else {
      var raw = f.amount;
      if (raw === '' || raw === null || raw === undefined) return '请填写金额';
      var amt = Number(raw);
      if (!isFinite(amt) || amt <= 0) return '金额必须是大于 0 的数字';
    }
    if (!validDate(f.date)) return '请填写有效的日期';
    if (!f.cat || !String(f.cat).trim()) return '请选择分类';
    return '';
  }

  function saveForm() {
    var f = state.form;
    if (!f || state.saving) return;
    var err = validateForm(f);
    if (err) {
      f.error = err;
      UI.rerender();
      UI.toast(err);
      return;
    }
    var amount;
    var payback = 0;
    if (f.type === 'expense' && f.aa) {
      amount = Number(f.advance);
      payback = Number(f.payback);
    } else {
      amount = Number(f.amount);
    }
    var payload = {
      date: f.date,
      type: f.type,
      cat: String(f.cat).trim(),
      note: String(f.note || '').trim(),
      amount: amount,
      isEntertainment: f.type === 'expense' ? !!f.isEntertainment : false,
      paybackAmount: f.type === 'expense' ? payback : 0,
      awareness: f.type === 'expense' ? (f.awareness || '') : ''
    };
    var isEdit = f.mode === 'edit';
    if (isEdit) payload.id = f.id;

    state.saving = true;
    var p;
    try {
      p = isEdit ? Store.update('records', payload) : Store.add('records', payload);
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(function (saved) {
      state.saving = false;
      state.form = null;
      state.month = saved.month;
      state.week = 'all';
      return D().reload().then(function () {
        if (window.BudgetReminder && typeof window.BudgetReminder.onRecordsChanged === 'function') {
          window.BudgetReminder.onRecordsChanged();
        }
        UI.rerender();
        UI.toast(isEdit ? '已保存修改' : '已记下这一笔');
      }).catch(function (e) {
        UI.rerender();
        UI.toast((isEdit ? '已保存修改' : '已保存') + '，但刷新列表失败：' + (e && e.message ? e.message : '未知错误'));
      });
    }).catch(function (e) {
      state.saving = false;
      var msg = e && e.message ? e.message : '保存失败，请重试';
      if (state.form) state.form.error = msg;
      UI.rerender();
      UI.toast('保存失败：' + msg);
    });
  }

  function addCategory() {
    var f = state.form;
    if (!f) return;
    var name = String(f.newCat || '').trim();
    if (!name) {
      f.error = '请输入自定义分类名称';
      UI.rerender();
      UI.toast(f.error);
      return;
    }
    var exists = false;
    D().categories.forEach(function (c) { if (c.name === name) exists = true; });
    if (exists) {
      f.cat = name;
      f.newCat = '';
      f.error = '';
      UI.rerender();
      UI.toast('已选择分类：' + name);
      return;
    }
    Store.add('categories', { name: name, order: D().categories.length }).then(function () {
      return D().reload().then(function () {
        if (state.form) {
          state.form.cat = name;
          state.form.newCat = '';
          state.form.error = '';
        }
        UI.rerender();
        UI.toast('已添加分类：' + name);
      }).catch(function (e) {
        if (state.form) state.form.error = '分类已写入，但刷新列表失败：' + (e && e.message ? e.message : '未知错误');
        UI.rerender();
      });
    }).catch(function (e) {
      var msg = e && e.message ? e.message : '请重试';
      if (state.form) state.form.error = '添加分类失败：' + msg;
      UI.rerender();
      UI.toast('添加分类失败：' + msg);
    });
  }

  function deleteRecord(id) {
    var r = findRecord(id);
    if (!r) { UI.toast('记录不存在'); return; }
    var desc = (r.note || r.cat) + ' ' + UI.money(r.amount);
    UI.confirm('确定删除这笔记录吗？\n' + desc + '\n删除后无法恢复。', function () {
      Store.remove('records', id).then(function () {
        if (state.form && state.form.id === id) state.form = null;
        return D().reload().then(function () {
          UI.rerender();
          UI.toast('已删除');
        }).catch(function (e) {
          UI.rerender();
          UI.toast('已删除，但刷新列表失败：' + (e && e.message ? e.message : '未知错误'));
        });
      }).catch(function (e) {
        UI.toast('删除失败：' + (e && e.message ? e.message : '请重试'));
      });
    });
  }

  document.addEventListener('click', function (e) {
    var t;
    if (e.target.matches('[data-rec-overlay]')) {
      state.form = null;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-pick-cat]'))) {
      if (state.form) { state.form.cat = t.getAttribute('data-rec-pick-cat'); UI.rerender(); }
      return;
    }
    if ((t = e.target.closest('[data-rec-quick-toggle]'))) {
      state.quickOpen = !state.quickOpen;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-quick-month]'))) {
      Pages.setRecordMonth(t.getAttribute('data-rec-quick-month'));
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-add]'))) {
      openForm('add', t.getAttribute('data-rec-add'), null);
      return;
    }
    if ((t = e.target.closest('[data-rec-add-cat]'))) {
      addCategory();
      return;
    }
    if ((t = e.target.closest('[data-rec-del]'))) {
      deleteRecord(t.getAttribute('data-rec-del'));
      return;
    }
    if ((t = e.target.closest('[data-rec-edit]'))) {
      var r = findRecord(t.getAttribute('data-rec-edit'));
      if (!r) { UI.toast('记录不存在'); return; }
      openForm('edit', r.type, r);
      return;
    }
    if ((t = e.target.closest('[data-rec-cancel]'))) {
      state.form = null;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-save]'))) {
      saveForm();
      return;
    }
    if ((t = e.target.closest('[data-rec-panel]'))) {
      var panel = t.getAttribute('data-rec-panel');
      state.openPanel = state.openPanel === panel ? null : panel;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-type-filter]'))) {
      state.type = t.getAttribute('data-rec-type-filter');
      state.cat = 'all';
      state.openPanel = null;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-week-filter]'))) {
      state.week = t.getAttribute('data-rec-week-filter');
      state.openPanel = null;
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-rec-cat-filter]'))) {
      state.cat = t.getAttribute('data-rec-cat-filter');
      state.openPanel = null;
      UI.rerender();
      return;
    }
    if (state.openPanel && !e.target.closest('.rec-filter')) {
      state.openPanel = null;
      UI.rerender();
    }
  });

  function updateAaHintDom() {
    var el = document.getElementById('rec-aa-hint');
    if (el && state.form) el.textContent = aaHint(state.form);
  }

  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-rec-search]')) {
      state.search = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        UI.rerender();
        var el = document.querySelector('[data-rec-search]');
        if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) {} }
      }, 240);
      return;
    }
    if (!state.form) return;
    if (e.target.matches('[data-f-amount]')) state.form.amount = e.target.value;
    else if (e.target.matches('[data-f-advance]')) { state.form.advance = e.target.value; updateAaHintDom(); }
    else if (e.target.matches('[data-f-payback]')) { state.form.payback = e.target.value; updateAaHintDom(); }
    else if (e.target.matches('[data-f-newcat]')) state.form.newCat = e.target.value;
    else if (e.target.matches('[data-f-note]')) state.form.note = e.target.value;
    else if (e.target.matches('[data-f-date]')) state.form.date = e.target.value;
  });

  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-rec-sort]')) {
      state.sort = e.target.value === 'asc' ? 'asc' : 'desc';
      UI.rerender();
      return;
    }
    if (!state.form) return;
    if (e.target.matches('[data-f-cat]')) state.form.cat = e.target.value;
    else if (e.target.matches('[data-f-date]')) state.form.date = e.target.value;
    else if (e.target.matches('[data-f-ent]')) state.form.isEntertainment = e.target.checked;
    else if (e.target.matches('[data-f-awareness]')) state.form.awareness = e.target.value;
    else if (e.target.matches('[data-f-aa]')) {
      state.form.aa = e.target.checked;
      if (state.form.aa && (state.form.advance === '' || state.form.advance === null || state.form.advance === undefined)) {
        state.form.advance = state.form.amount;
      }
      UI.rerender();
    }
  });
})();
