(function () {
  var Pages = window.Pages = window.Pages || {};

  var state = {
    month: null,
    form: null,
    saving: false,
    planForm: null,
    planSaving: false
  };

  var GOAL_COLORS = ['#9dbfb2', '#a9b9d2', '#dfc690', '#d9ae9a', '#c6b4d8', '#b9c4b0'];

  function D() { return window.Data; }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function monthLabel(value) {
    var p = value.split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

  function currentMonth() {
    return state.month || D().currentMonth;
  }

  function parseAmount(raw) {
    if (typeof raw === 'string') raw = raw.trim();
    if (raw === null || raw === undefined || raw === '') return { empty: true, ok: false };
    var num = Number(raw);
    return { empty: false, ok: isFinite(num) && num > 0, value: num };
  }

  function parseNonNegative(raw) {
    if (typeof raw === 'string') raw = raw.trim();
    if (raw === null || raw === undefined || raw === '') return { empty: true, ok: false };
    var num = Number(raw);
    return { empty: false, ok: isFinite(num) && num >= 0, value: num };
  }

  function findCategory(snapshot, name) {
    var list = snapshot.categories;
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  function findGoal(id) {
    var list = D().plans || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }

  // ---------- 预算管理 ----------

  function budgetFormHtml() {
    var f = state.form;
    if (!f) return '';
    return '<div class="fin-form">' +
      '<div class="form-field"><label for="fin-budget-input">' +
        (f.kind === 'total' ? '每月总预算（元）' : esc(f.name) + ' 分类预算（元）') +
      '</label>' +
      '<input id="fin-budget-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="例如 2400" data-fin-input value="' + esc(f.value) + '"></div>' +
      (f.error ? '<p class="form-error">' + esc(f.error) + '</p>' : '') +
      '<div class="form-actions">' +
        '<button class="btn btn-primary" data-fin-save' + (state.saving ? ' disabled' : '') + '>' + (state.saving ? '保存中…' : '保存') + '</button>' +
        '<button class="btn btn-ghost" data-fin-cancel>取消</button>' +
      '</div></div>';
  }

  function renderBudget() {
    var month = currentMonth();
    var s = D().budgetForMonth(month);
    var pct = s.pct;
    var barPct = Math.min(100, Math.max(0, pct));
    var over = s.hasTotal && s.expense > s.totalBudget;

    var totalCard;
    if (s.hasTotal) {
      totalCard = '<div class="big-num fin-big">' + UI.money(s.totalBudget) + '</div>' +
        '<div class="bar fin-bar"><i style="width:' + barPct + '%;background:' + (over ? '#c99a85' : '#2f5d46') + '"></i></div>' +
        '<p class="hint">已用 ' + UI.money(s.expense) + ' · ' +
          (over ? '本月预算已超出 ' + UI.money(s.expense - s.totalBudget) : '还剩 ' + UI.money(s.totalBudget - s.expense)) +
          ' · 预算使用 ' + pct + '%</p>' +
        (over ? '<p class="fin-gentle">本月预算已超出 ' + UI.money(s.expense - s.totalBudget) + '。花超了也没关系，这只是帮你看看钱的去向，不必因此责备自己。</p>' : '');
    } else {
      totalCard = '<p class="hint fin-empty">这个月还没有设置总预算，可以按自己的节奏设一个。</p>';
    }

    var catHtml = s.categories.map(function (c) {
      var isOver = c.total > 0 && c.used > c.total;
      var cpct = c.total > 0 ? Math.min(100, Math.round(c.used / c.total * 100)) : 0;
      var editing = state.form && state.form.kind === 'cat' && state.form.name === c.name;
      return '<div class="fin-cat">' +
        '<div class="fin-cat-head">' +
          '<span class="dot" style="background:' + esc(c.color) + '"></span>' +
          '<span class="fin-cat-name">' + esc(c.name) + '</span>' +
          '<span class="fin-cat-val">已用 ' + UI.money(c.used) +
            (c.total > 0 ? ' / ' + UI.money(c.total) : ' · 未设置') + '</span>' +
          '<button class="fin-edit-btn" data-fin-cat="' + esc(c.name) + '">调整</button>' +
        '</div>' +
        (c.total > 0
          ? '<div class="bar small"><i style="width:' + cpct + '%;background:' + (isOver ? '#c99a85' : esc(c.color)) + '"></i></div>' +
            (isOver ? '<p class="fin-cat-over">已超出 ' + UI.money(c.used - c.total) + '，看看是否需要调整分配。</p>' : '')
          : '') +
        (editing ? budgetFormHtml() : '') +
      '</div>';
    }).join('');

    return [
      '<div class="finance-page budget-page">',
      UI.subHead('预算管理', '预算只是选择工具，不是生活枷锁'),
      '<div class="fin-month-row">' +
        '<label class="fin-month-label" for="fin-month">查看月份</label>' +
        UI.monthPicker(month, 'data-fin-month', 'fin-month-select') +
      '</div>',
      '<section class="card">' +
        '<div class="card-head"><h2>' + esc(monthLabel(month)) + '总预算</h2></div>' +
        totalCard +
        '<button class="btn ' + (s.hasTotal ? 'btn-ghost' : 'btn-primary') + ' btn-block fin-btn" data-fin-total>' +
          (s.hasTotal ? '调整预算' : '设置本月总预算') + '</button>' +
        (state.form && state.form.kind === 'total' ? budgetFormHtml() : '') +
      '</section>',
      '<section class="card">' +
        '<div class="card-head"><h2>分类预算</h2></div>' +
        catHtml +
        '<p class="hint">分类预算仅作分配参考。</p>' +
      '</section>',
      '<section class="card">' +
        '<div class="card-head"><h2>小提醒</h2></div>' +
        '<p class="quote" style="margin-bottom:0">预算不是枷锁，只是提前想清楚这个月把钱放在哪里。</p>' +
      '</section>',
      '</div>'
    ].join('');
  }

  function openBudgetForm(kind, data) {
    var month = currentMonth();
    var s = D().budgetForMonth(month);
    if (kind === 'total') {
      state.form = {
        kind: 'total',
        id: s.totalDocId || 'budget-total-' + month,
        exists: !!s.hasTotal,
        value: s.hasTotal ? String(s.totalBudget) : '',
        error: ''
      };
    } else {
      var cat = findCategory(s, data.name);
      state.form = {
        kind: 'cat',
        name: data.name,
        color: (cat && cat.color) || '#a9b9b0',
        id: cat && cat.budgetId ? cat.budgetId : null,
        value: cat && cat.total > 0 ? String(cat.total) : '',
        error: ''
      };
    }
    UI.rerender();
  }

  function saveBudget() {
    var f = state.form;
    if (!f || state.saving) return;
    var parsed = parseAmount(f.value);
    if (parsed.empty) { f.error = '请填写预算金额'; UI.rerender(); UI.toast(f.error); return; }
    if (!parsed.ok) { f.error = '预算金额必须是大于 0 的数字'; UI.rerender(); UI.toast(f.error); return; }

    var month = currentMonth();
    var payload;
    if (f.kind === 'total') {
      payload = { id: f.id, month: month, name: '总预算', total: parsed.value, isTotal: true };
    } else {
      payload = { month: month, name: f.name, total: parsed.value, isTotal: false, color: f.color };
      if (f.id) payload.id = f.id;
    }

    state.saving = true;
    f.error = '';
    UI.rerender();

    var op = f.kind === 'total'
      ? (f.exists ? Store.update('budgets', payload) : Store.add('budgets', payload))
      : (f.id ? Store.update('budgets', payload) : Store.add('budgets', payload));

    op.then(function () {
      return D().reload().then(function () {
        state.saving = false;
        state.form = null;
        UI.rerender();
        UI.toast('预算已保存');
      }).catch(function (e) {
        state.saving = false;
        f.error = '预算已保存，但刷新数据失败：' + (e && e.message ? e.message : '未知错误');
        UI.rerender();
        UI.toast(f.error);
      });
    }).catch(function (e) {
      var msg = e && e.message ? e.message : '请重试';
      state.saving = false;
      f.error = '保存失败：' + msg;
      UI.rerender();
      UI.toast('保存失败：' + msg);
    });
  }

  // ---------- 资金规划 ----------

  function planFormHtml() {
    var f = state.planForm;
    if (!f) return '';
    return '<section class="card">' +
      '<div class="card-head"><h2>' + (f.mode === 'edit' ? '编辑储蓄目标' : '添加储蓄目标') + '</h2></div>' +
      '<div class="form-field"><label for="plan-name">目标名称</label>' +
        '<input id="plan-name" type="text" maxlength="30" placeholder="例如 寒假旅行基金" data-plan-name value="' + esc(f.name) + '"></div>' +
      '<div class="form-field"><label for="plan-target">目标金额（元）</label>' +
        '<input id="plan-target" type="number" inputmode="decimal" min="0" step="0.01" placeholder="例如 1000" data-plan-target value="' + esc(f.target) + '"></div>' +
      '<div class="form-field"><label for="plan-saved">已储蓄金额（元）</label>' +
        '<input id="plan-saved" type="number" inputmode="decimal" min="0" step="0.01" placeholder="例如 420" data-plan-saved value="' + esc(f.saved) + '"></div>' +
      (f.error ? '<p class="form-error">' + esc(f.error) + '</p>' : '') +
      '<div class="form-actions">' +
        '<button class="btn btn-primary" data-plan-save' + (state.planSaving ? ' disabled' : '') + '>' + (state.planSaving ? '保存中…' : '保存') + '</button>' +
        '<button class="btn btn-ghost" data-plan-cancel>取消</button>' +
      '</div></section>';
  }

  function renderPlan() {
    var goals = D().plans || [];
    var items;
    if (!goals.length) {
      items = '<p class="hint fin-empty">还没有储蓄目标，可以为想做的事留一点准备。</p>';
    } else {
      items = goals.map(function (p) {
        var pct = p.target > 0 ? Math.min(100, Math.round(p.saved / p.target * 100)) : 0;
        var done = p.target > 0 && p.saved >= p.target;
        return '<div class="goal-item fin-goal">' +
          '<div class="goal-head">' +
            '<strong>' + esc(p.name) + '</strong>' +
            '<span>已存 ' + UI.money(p.saved) + ' / 目标 ' + UI.money(p.target) + ' · ' + pct + '%</span>' +
          '</div>' +
          '<div class="bar small"><i style="width:' + pct + '%;background:' + esc(p.color) + '"></i></div>' +
          (done ? '<p class="fin-goal-done">已达成目标，真不错。</p>' : '') +
          '<div class="fin-goal-actions">' +
            '<button type="button" class="fin-edit-btn" data-plan-edit="' + esc(p.id) + '">编辑</button>' +
            '<button type="button" class="fin-edit-btn fin-del-btn" data-plan-del="' + esc(p.id) + '">删除</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    return [
      '<div class="finance-page plan-page">',
      UI.subHead('资金规划', '为想要的生活留一点准备'),
      '<section class="card">' +
        '<div class="card-head"><h2>储蓄目标</h2></div>' +
        items +
        '<button class="btn btn-ghost btn-block fin-btn" style="margin-top:14px" data-plan-add>添加目标</button>' +
      '</section>',
      planFormHtml(),
      '<section class="card">' +
        '<div class="card-head"><h2>规划说明</h2></div>' +
        '<p class="quote" style="margin-bottom:0">规划不是定死任务，只是提前想想为哪件事留一点。</p>' +
      '</section>',
      '</div>'
    ].join('');
  }

  function openPlanForm(mode, id) {
    if (mode === 'edit') {
      var g = findGoal(id);
      if (!g) { UI.toast('目标不存在'); return; }
      state.planForm = {
        mode: 'edit',
        id: g.id,
        color: g.color || GOAL_COLORS[0],
        name: g.name,
        target: String(g.target),
        saved: String(g.saved),
        error: ''
      };
    } else {
      state.planForm = {
        mode: 'add',
        id: null,
        color: GOAL_COLORS[(D().plans || []).length % GOAL_COLORS.length],
        name: '',
        target: '',
        saved: '0',
        error: ''
      };
    }
    UI.rerender();
    var nameInput = document.getElementById('plan-name');
    if (nameInput) {
      try { nameInput.focus({ preventScroll: true }); } catch (err) { nameInput.focus(); }
      if (nameInput.scrollIntoView) nameInput.scrollIntoView({ block: 'center' });
    }
  }

  function saveGoal() {
    var f = state.planForm;
    if (!f || state.planSaving) return;
    var name = String(f.name || '').trim();
    if (!name) { f.error = '请填写目标名称'; UI.rerender(); UI.toast(f.error); return; }
    var target = parseAmount(f.target);
    if (target.empty) { f.error = '请填写目标金额'; UI.rerender(); UI.toast(f.error); return; }
    if (!target.ok) { f.error = '目标金额必须是大于 0 的数字'; UI.rerender(); UI.toast(f.error); return; }
    var saved = parseNonNegative(f.saved);
    if (saved.empty) { f.error = '请填写已储蓄金额'; UI.rerender(); UI.toast(f.error); return; }
    if (!saved.ok) { f.error = '已储蓄金额不能为负，且必须是数字'; UI.rerender(); UI.toast(f.error); return; }

    var payload = { name: name, target: target.value, saved: saved.value, color: f.color };
    if (f.mode === 'edit') payload.id = f.id;

    state.planSaving = true;
    f.error = '';
    UI.rerender();

    var op = f.mode === 'edit' ? Store.update('goals', payload) : Store.add('goals', payload);
    op.then(function () {
      return D().reload().then(function () {
        state.planSaving = false;
        state.planForm = null;
        UI.rerender();
        UI.toast('目标已保存');
      }).catch(function (e) {
        state.planSaving = false;
        f.error = '目标已保存，但刷新数据失败：' + (e && e.message ? e.message : '未知错误');
        UI.rerender();
        UI.toast(f.error);
      });
    }).catch(function (e) {
      var msg = e && e.message ? e.message : '请重试';
      state.planSaving = false;
      f.error = '保存失败：' + msg;
      UI.rerender();
      UI.toast('保存失败：' + msg);
    });
  }

  function deleteGoal(id) {
    var g = findGoal(id);
    if (!g) { UI.toast('目标不存在'); return; }
    UI.confirm('确定删除这个储蓄目标吗？\n' + g.name + '（目标 ' + UI.money(g.target) + '，已存 ' + UI.money(g.saved) + '）\n删除后无法恢复。', function () {
      Store.remove('goals', id).then(function () {
        if (state.planForm && state.planForm.id === id) state.planForm = null;
        return D().reload().then(function () {
          UI.rerender();
          UI.toast('已删除目标');
        }).catch(function (e) {
          UI.rerender();
          UI.toast('已删除，但刷新数据失败：' + (e && e.message ? e.message : '未知错误'));
        });
      }).catch(function (e) {
        UI.toast('删除失败：' + (e && e.message ? e.message : '请重试'));
      });
    });
  }

  Pages.budget = renderBudget;
  Pages.plan = renderPlan;
  Pages.setBudgetMonth = function (value) {
    if (/^\d{4}-\d{2}$/.test(String(value || ''))) {
      state.month = value;
      state.form = null;
    }
  };

  // ---------- 事件 ----------

  document.addEventListener('click', function (e) {
    var t;
    if ((t = e.target.closest('[data-fin-total]'))) {
      if (state.form && state.form.kind === 'total') state.form = null;
      else openBudgetForm('total');
      UI.rerender();
      return;
    }
    if ((t = e.target.closest('[data-fin-cat]'))) {
      var catName = t.getAttribute('data-fin-cat');
      if (state.form && state.form.kind === 'cat' && state.form.name === catName) state.form = null;
      else openBudgetForm('cat', { name: catName });
      UI.rerender();
      return;
    }
    if (e.target.closest('[data-fin-save]')) { saveBudget(); return; }
    if (e.target.closest('[data-fin-cancel]')) { state.form = null; UI.rerender(); return; }

    if (e.target.closest('[data-plan-add]')) { openPlanForm('add'); return; }
    if ((t = e.target.closest('[data-plan-edit]'))) { openPlanForm('edit', t.getAttribute('data-plan-edit')); return; }
    if ((t = e.target.closest('[data-plan-del]'))) { deleteGoal(t.getAttribute('data-plan-del')); return; }
    if (e.target.closest('[data-plan-save]')) { saveGoal(); return; }
    if (e.target.closest('[data-plan-cancel]')) { state.planForm = null; UI.rerender(); return; }
  });

  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-fin-input]')) {
      if (state.form) state.form.value = e.target.value;
      return;
    }
    if (!state.planForm) return;
    if (e.target.matches('[data-plan-name]')) state.planForm.name = e.target.value;
    else if (e.target.matches('[data-plan-target]')) state.planForm.target = e.target.value;
    else if (e.target.matches('[data-plan-saved]')) state.planForm.saved = e.target.value;
  });

  document.addEventListener('change', function (e) {
    var month = UI.monthPickerChange(e, 'data-fin-month');
    if (month) {
      state.month = month;
      state.form = null;
      UI.rerender();
    }
  });
})();
