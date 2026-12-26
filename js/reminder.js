(function () {
  var Store = window.Store;
  var DEFAULT_THRESHOLDS = [80, 100];
  var settings = { enabled: false, thresholds: DEFAULT_THRESHOLDS.slice() };
  var notified = { month: '', thresholds: [] };
  var pending = null;

  function normalizeThresholds(value) {
    if (!Array.isArray(value) || value.length !== 2) return DEFAULT_THRESHOLDS.slice();
    var a = Number(value[0]);
    var b = Number(value[1]);
    if (!isFinite(a) || !isFinite(b)) return DEFAULT_THRESHOLDS.slice();
    if (Math.floor(a) !== a || Math.floor(b) !== b || a < 1 || b <= a || b > 999) return DEFAULT_THRESHOLDS.slice();
    return [a, b];
  }

  function normalizeNotified(value) {
    if (!value || typeof value !== 'object' || typeof value.month !== 'string' || !Array.isArray(value.thresholds)) {
      return { month: '', thresholds: [] };
    }
    return {
      month: value.month,
      thresholds: value.thresholds.map(Number).filter(function (n) { return isFinite(n); })
    };
  }

  function load() {
    if (!Store || typeof Store.getSetting !== 'function') return Promise.resolve(settings);
    return Promise.all([
      Store.getSetting('budgetReminderEnabled'),
      Store.getSetting('budgetReminderThresholds'),
      Store.getSetting('budgetReminderState')
    ]).then(function (res) {
      settings.enabled = res[0] === true;
      settings.thresholds = normalizeThresholds(res[1]);
      notified = normalizeNotified(res[2]);
      return settings;
    }).catch(function () { return settings; });
  }

  function saveSettings(enabled, thresholds) {
    var clean = normalizeThresholds(thresholds);
    return Promise.all([
      Store.setSetting('budgetReminderEnabled', !!enabled),
      Store.setSetting('budgetReminderThresholds', clean)
    ]).then(function () {
      settings.enabled = !!enabled;
      settings.thresholds = clean;
      if (!settings.enabled) pending = null;
      return settings;
    });
  }

  function onRecordsChanged() {
    if (!settings.enabled || !window.Data) return;
    var D = window.Data;
    var month = D.currentMonth;
    var b = D.budgetForMonth(month);
    if (!b || !b.hasTotal || !(b.totalBudget > 0)) return;
    var rawPct = b.expense / b.totalBudget * 100;
    if (notified.month !== month) notified = { month: month, thresholds: [] };
    var newly = [];
    settings.thresholds.forEach(function (t) {
      if (rawPct >= t && notified.thresholds.indexOf(t) === -1) newly.push(t);
    });
    if (!newly.length) return;
    newly.forEach(function (t) { notified.thresholds.push(t); });
    pending = {
      month: month,
      pct: Math.round(rawPct),
      remaining: b.totalBudget - b.expense
    };
    if (typeof Store.setSetting === 'function') {
      Store.setSetting('budgetReminderState', { month: notified.month, thresholds: notified.thresholds }).catch(function () {});
    }
  }

  function bannerHtml() {
    if (!settings.enabled || !pending || !window.Data) return '';
    if (pending.month !== window.Data.currentMonth) return '';
    var msg;
    if (pending.remaining >= 0) {
      msg = '本月预算已用 ' + pending.pct + '%，还有 ' + UI.money(pending.remaining) + '。按自己的节奏安排就好。';
    } else {
      msg = '本月预算已用 ' + pending.pct + '%，已超出 ' + UI.money(-pending.remaining) + '。花超了也没关系，这只是帮你看看钱的去向，不必责备自己。';
    }
    return '<section class="card reminder-banner" role="status">' +
      '<p>' + msg + '</p>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-reminder-dismiss>知道了</button>' +
      '</section>';
  }

  function overspendBannerHtml() {
    if (!settings.enabled || !window.Data) return '';
    var D = window.Data;
    var b = D.budgetForMonth(D.currentMonth);
    if (!b || !b.hasTotal || !(b.totalBudget > 0)) return '';
    var over = b.expense - b.totalBudget;
    if (!(over > 0)) return '';
    return '<section class="card reminder-banner reminder-over" role="status">' +
      '<p>本月已超出 ' + UI.money(over) + '，接下来先放慢节奏，不必自责</p>' +
      '</section>';
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-reminder-dismiss]')) return;
    pending = null;
    if (window.UI && typeof UI.rerender === 'function') UI.rerender();
  });

  window.BudgetReminder = {
    load: load,
    saveSettings: saveSettings,
    onRecordsChanged: onRecordsChanged,
    bannerHtml: bannerHtml,
    overspendBannerHtml: overspendBannerHtml,
    getSettings: function () {
      return { enabled: settings.enabled, thresholds: settings.thresholds.slice() };
    }
  };
})();
