(function () {
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    records: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    review: '<path d="M4 19V11M10 19V5M16 19v-8M22 19H2"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    arrow: '<path d="M9 5l7 7-7 7"/>'
  };

  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  function money(n) {
    return (n < 0 ? '-¥' : '¥') + Math.abs(n).toLocaleString('zh-CN');
  }

  function mockBanner() {
    return '<div class="mock-banner">演示模式 · 页面中的金额与记录均为模拟数据</div>';
  }

  function subHead(title, sub) {
    return '<div class="sub-head"><button class="back-btn" data-back aria-label="返回">' + icon('back') + '</button>' +
      '<div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></div>';
  }

  function recordRow(r, nav) {
    var income = r.type === 'income';
    var sign = income ? '+' : '-';
    var action = nav ? 'data-nav="' + nav + '"' : 'data-toast="记录的编辑与删除将在第三阶段实现"';
    return '<div class="record-row" ' + action + '>' +
      '<div class="record-date">' + r.date.slice(5) + '</div>' +
      '<div class="record-main"><strong>' + r.note + '</strong><span>' + r.cat + '</span></div>' +
      '<div class="record-amount' + (income ? ' income' : '') + '">' + sign + '¥' + (income ? r.amount : (typeof r.actualAmount === 'number' && isFinite(r.actualAmount) ? r.actualAmount : r.amount)).toLocaleString('zh-CN') + '</div>' +
      '</div>';
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function nowMonth() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }

  function monthLabel(value) {
    return value.slice(0, 4) + '年' + Number(value.slice(5, 7)) + '月';
  }

  function monthPicker(current, attr, className) {
    current = String(current || '');
    if (!/^\d{4}-\d{2}$/.test(current)) current = nowMonth();
    var cls = 'month-trigger' + (className ? ' ' + className : '');
    return '<span class="month-picker-wrap">' +
      '<button type="button" class="' + cls + '" data-month-trigger data-month-attr="' + attr + '" data-month-current="' + current + '" aria-label="选择月份">' +
      '<span>' + monthLabel(current) + '</span>' +
      '<span class="month-trigger-caret" aria-hidden="true">▾</span>' +
      '</button>' +
      '<input type="hidden" ' + attr + ' value="' + current + '">' +
      '</span>';
  }

  var sheet = null;
  var overlayEl = null;

  function recordMonths() {
    var data = window.Data || {};
    var list = data._records || data.records || [];
    var map = {};
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].month) map[list[i].month] = true;
    }
    return map;
  }

  function gridHtml() {
    var recs = recordMonths();
    var realNow = nowMonth();
    var cells = '';
    for (var m = 1; m <= 12; m++) {
      var key = sheet.year + '-' + pad2(m);
      var has = !!recs[key];
      var isNow = key === realNow;
      var state = isNow ? (has ? '本月 · 有记录' : '本月') : (has ? '有记录' : '未建账');
      cells += '<button type="button" class="month-cell' + (key === sheet.current ? ' selected' : '') + (has ? ' has-rec' : ' is-empty') + (isNow ? ' is-now' : '') + '" data-month-cell="' + key + '">' +
        '<strong>' + m + '月</strong>' +
        '<span class="month-cell-state">' + state + '</span>' +
        '</button>';
    }
    return cells;
  }

  function sheetHtml() {
    return '<div class="month-sheet" role="dialog" aria-label="选择月份">' +
      '<div class="month-sheet-head">' +
        '<button type="button" class="month-nav" data-month-nav="-1" aria-label="上一年">‹</button>' +
        '<label class="month-year-field"><input type="text" class="month-year-input" data-month-year-input inputmode="numeric" maxlength="4" value="' + sheet.year + '" aria-label="输入年份"><span>年</span></label>' +
        '<button type="button" class="month-nav" data-month-nav="1" aria-label="下一年">›</button>' +
        '<button type="button" class="month-close" data-month-close aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="month-grid">' + gridHtml() + '</div>' +
      '<div class="month-sheet-foot"><button type="button" class="month-now-btn" data-month-now>回到本月</button></div>' +
      '</div>';
  }

  function renderSheet() {
    if (!overlayEl) return;
    overlayEl.innerHTML = sheetHtml();
  }

  function refreshGrid() {
    if (!overlayEl) return;
    var grid = overlayEl.querySelector('.month-grid');
    if (grid) grid.innerHTML = gridHtml();
  }

  function closeMonthSheet() {
    if (overlayEl && overlayEl.parentNode) overlayEl.parentNode.removeChild(overlayEl);
    overlayEl = null;
    sheet = null;
  }

  function openSheet(current, attr, input, onPick) {
    if (!/^\d{4}-\d{2}$/.test(String(current || ''))) current = nowMonth();
    sheet = {
      year: Number(current.slice(0, 4)),
      current: current,
      attr: attr,
      input: input,
      onPick: onPick || null
    };
    overlayEl = document.createElement('div');
    overlayEl.className = 'month-overlay';
    overlayEl.setAttribute('data-month-overlay', '');
    overlayEl.addEventListener('click', function (e) {
      if (e.target === overlayEl) closeMonthSheet();
    });
    document.body.appendChild(overlayEl);
    renderSheet();
  }

  function openMonthSheet(trigger) {
    var attr = trigger.getAttribute('data-month-attr');
    var current = trigger.getAttribute('data-month-current') || nowMonth();
    var wrap = trigger.parentNode;
    var input = wrap ? wrap.querySelector('input[' + attr + ']') : null;
    openSheet(current, attr, input, null);
  }

  function pickMonthSheet(current, onPick) {
    if (overlayEl) closeMonthSheet();
    openSheet(current, '', null, onPick);
  }

  function applyYearInput(raw) {
    var s = String(raw || '').trim();
    if (!/^\d{4}$/.test(s)) return;
    var y = Number(s);
    if (y < 1900 || y > 2200) return;
    if (y === sheet.year) return;
    sheet.year = y;
    refreshGrid();
  }

  function pickMonth(value) {
    var target = sheet;
    if (!target) return;
    closeMonthSheet();
    if (target.input) {
      target.input.value = value;
      target.input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (target.onPick) {
      target.onPick(value);
    }
  }

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-month-trigger]');
    if (trigger) {
      openMonthSheet(trigger);
      return;
    }
    if (!sheet) return;
    if (e.target.closest('[data-month-close]')) { closeMonthSheet(); return; }
    var nav = e.target.closest('[data-month-nav]');
    if (nav) {
      sheet.year += Number(nav.getAttribute('data-month-nav'));
      renderSheet();
      return;
    }
    var cell = e.target.closest('[data-month-cell]');
    if (cell) {
      pickMonth(cell.getAttribute('data-month-cell'));
      return;
    }
    if (e.target.closest('[data-month-now]')) pickMonth(nowMonth());
  });

  document.addEventListener('input', function (e) {
    if (!sheet || !e.target || !e.target.matches || !e.target.matches('[data-month-year-input]')) return;
    applyYearInput(e.target.value);
  });

  document.addEventListener('change', function (e) {
    if (!sheet || !e.target || !e.target.matches || !e.target.matches('[data-month-year-input]')) return;
    if (!/^\d{4}$/.test(String(e.target.value || '').trim())) e.target.value = sheet.year;
  });

  function monthPickerChange(e, attr) {
    var t = e.target;
    if (!t || !t.matches) return null;
    if (t.matches('input[' + attr + ']')) {
      return /^\d{4}-\d{2}$/.test(t.value) ? t.value : null;
    }
    if (!t.matches('[data-month-part]')) return null;
    var wrap = t.closest('[' + attr + ']');
    if (!wrap) return null;
    var ySel = wrap.querySelector('[data-month-part="year"]');
    var mSel = wrap.querySelector('[data-month-part="month"]');
    if (!ySel || !mSel) return null;
    if (!/^\d{4}$/.test(ySel.value) || !/^\d{2}$/.test(mSel.value)) return null;
    return ySel.value + '-' + mSel.value;
  }

  var confirmMask = null;

  function closeConfirm() {
    if (confirmMask && confirmMask.parentNode) confirmMask.parentNode.removeChild(confirmMask);
    confirmMask = null;
  }

  function confirmDialog(message, onOk, opts) {
    closeConfirm();
    opts = opts || {};
    var mask = document.createElement('div');
    mask.className = 'ui-confirm-overlay';
    var box = document.createElement('div');
    box.className = 'ui-confirm-box';
    var text = document.createElement('div');
    text.className = 'ui-confirm-msg';
    text.textContent = message;
    var actions = document.createElement('div');
    actions.className = 'ui-confirm-actions';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-ghost ui-confirm-cancel';
    cancel.textContent = opts.cancelText || '取消';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary ui-confirm-ok';
    ok.textContent = opts.okText || '确认';
    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(text);
    box.appendChild(actions);
    mask.appendChild(box);
    document.body.appendChild(mask);
    confirmMask = mask;
    cancel.addEventListener('click', closeConfirm);
    mask.addEventListener('click', function (e) { if (e.target === mask) closeConfirm(); });
    ok.addEventListener('click', function () {
      closeConfirm();
      if (typeof onOk === 'function') onOk();
    });
  }

  function brandLogo() {
    return '<img class="brand-logo-img" src="assets/logo.png" alt="" aria-hidden="true">';
  }

  window.UI = {
    brandLogo: brandLogo,
    confirm: confirmDialog,
    icon: icon,
    money: money,
    mockBanner: mockBanner,
    subHead: subHead,
    recordRow: recordRow,
    monthPicker: monthPicker,
    monthPickerChange: monthPickerChange,
    pickMonthSheet: pickMonthSheet,
    tabs: [
      { id: 'home', label: '首页', hash: '#/home', icon: 'home' },
      { id: 'records', label: '记录', hash: '#/records', icon: 'records' },
      { id: 'review', label: '复盘', hash: '#/review', icon: 'review' },
      { id: 'profile', label: '我的', hash: '#/profile', icon: 'profile' }
    ]
  };
})();
