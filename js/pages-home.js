(function () {
  var M = window.Data;
  var Pages = window.Pages = window.Pages || {};
  var homeState = { month: null };

  Pages.getHomeMonth = function () {
    return homeState.month || M.currentMonth;
  };
  Pages.setHomeMonth = function (value) {
    if (/^\d{4}-\d{2}$/.test(String(value || ''))) homeState.month = value;
  };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmt2(n) {
    var v = Math.abs(Math.round(n * 100) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '-¥' : '¥') + v;
  }

  function monthLabel(value) {
    var p = String(value).split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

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

  function remainDays(month) {
    var now = new Date();
    var cur = now.getFullYear() + '-' + (now.getMonth() + 1 < 10 ? '0' : '') + (now.getMonth() + 1);
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5));
    var total = new Date(y, m, 0).getDate();
    if (month === cur) return total - now.getDate() + 1;
    return total;
  }

  function waitMinutesOf(p) {
    if (p && [10, 1440, 4320].indexOf(Number(p.waitMinutes)) !== -1) return Number(p.waitMinutes);
    if (p && p.wait === '24h') return 1440;
    if (p && p.wait === '72h') return 4320;
    return 10;
  }

  function durationText(ms) {
    if (ms < 0) ms = 0;
    var mins = Math.floor(ms / 60000);
    if (mins < 60) return mins + ' 分钟';
    var h = Math.floor(mins / 60);
    if (h < 24) return h + ' 小时';
    return Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时';
  }

  Pages.home = function () {
    var month = Pages.getHomeMonth();
    var st = M.monthStats(month);
    var b = st.budget;
    var s = { budgetTotal: b.totalBudget, expense: st.expense };
    var isCur = month === M.currentMonth;
    var mPrefix = isCur ? '本月' : (Number(month.slice(5)) + '月');
    var hasBudget = s.budgetTotal > 0;
    var remaining = hasBudget ? b.remaining : 0;
    var pct = hasBudget ? b.pct : 0;
    var barPct = Math.min(100, Math.max(0, pct));
    var over = hasBudget && s.expense > s.budgetTotal;
    var statusText = !hasBudget ? '还没设预算' : (over ? mPrefix + '越界了，先记下来，不怪你' : (pct >= 80 ? '稍微收一收' : '节奏从容'));
    var statusCls = !hasBudget ? '' : (over ? ' over' : (pct >= 80 ? ' warn' : ''));
    var days = remainDays(month);
    var daily = hasBudget && days > 0 ? remaining / days : 0;

    var recent = (M.records || []).filter(function (r) { return r.month === month; }).slice(0, 3);
    var recentHtml = recent.length ? recent.map(function (r) {
      var income = r.type === 'income';
      var shown = !income && typeof r.actualAmount === 'number' && isFinite(r.actualAmount) ? r.actualAmount : r.amount;
      return '<div class="record-row" data-nav="#/records">' +
        '<div class="rec-item-icon' + (income ? ' income' : '') + '">' + catEmoji(r.cat, income) + '</div>' +
        '<div class="record-main"><strong>' + esc(r.note || r.cat) + '</strong><span>' + esc(r.cat) + ' · ' + esc(r.date.slice(5)) + '</span></div>' +
        '<div class="record-amount' + (income ? ' income' : '') + '">' + (income ? '+' : '-') + '¥' + shown.toLocaleString('zh-CN') + '</div>' +
      '</div>';
    }).join('') : '<p class="empty">' + (isCur ? '这个月' : mPrefix) + '还没有记录，从第一笔开始吧。</p>';

    var pauses = (M._pauses || []).filter(function (p) {
      if (p.status && p.status !== '等待中') return false;
      if (!p.createdAt) return false;
      var d = new Date(p.createdAt);
      var pm = d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1);
      return pm === month;
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    var pauseHtml;
    if (!pauses.length) {
      pauseHtml = '<p class="empty">' + (isCur ? '没有正在等待的想买项。想买的时候，先让它在这里停一停。' : mPrefix + '没有正在等待的想买项。') + '</p>';
    } else {
      pauseHtml = pauses.slice(0, 1).map(function (p) {
        var name = (p.name && String(p.name).trim()) || '未命名想买项';
        var price = typeof p.price === 'number' && isFinite(p.price) ? fmt2(p.price) : '';
        var elapsed = p.createdAt ? Date.now() - p.createdAt : 0;
        var target = waitMinutesOf(p) * 60000;
        var ratio = hasBudget && typeof p.price === 'number' && isFinite(p.price)
          ? Math.round(p.price / s.budgetTotal * 100) + '%' : '—';
        return '<div class="pause-alert-item">' +
          '<div class="pause-alert-top"><span class="pause-alert-name">' + esc(name) + '</span>' +
          (price ? '<span class="pause-alert-price">' + price + '</span>' : '') + '</div>' +
          '<div class="pause-alert-meta"><span>已冷静 ' + durationText(elapsed) + ' / 目标 ' + durationText(target) +
          ' · 占' + mPrefix + '预算 ' + ratio + '</span>' +
          '<button type="button" class="pause-alert-go" data-nav="#/pause">去决断</button></div>' +
        '</div>';
      }).join('');
    }

    return [
      '<div class="brand-row">' +
        '<div class="brand"><span class="brand-logo" aria-hidden="true">' +
          UI.brandLogo() + '</span>' +
          '<div><h1>我的金钱秩序</h1><p>先想清楚，再花钱。</p></div></div>' +
        UI.monthPicker(month, 'data-home-month', 'head-month') +
      '</div>',

      '<section class="hero-card">' +
        '<div class="hero-top"><span class="hero-label">' + mPrefix + '剩余预算</span>' +
          '<span class="hero-pill' + statusCls + '">' + statusText + '</span></div>' +
        '<div class="hero-amount">' + (hasBudget ? fmt2(remaining) : '—') + '</div>' +
        '<div class="hero-bar"><i class="' + (over ? 'over' : '') + '" style="width:' + barPct + '%"></i></div>' +
        '<div class="hero-cols">' +
          '<div class="hero-col"><span>' + mPrefix + '总预算' +
            '<button type="button" class="hero-edit" data-home-budget>调整</button></span>' +
            '<strong>' + (hasBudget ? fmt2(s.budgetTotal) : '未设置') + '</strong></div>' +
          '<div class="hero-col"><span>' + mPrefix + '已花</span><strong>' + fmt2(s.expense) + '</strong></div>' +
          '<div class="hero-col"><span>日均可用</span><strong>' + (hasBudget ? fmt2(Math.max(0, daily)) : '—') + '</strong>' +
            '<em>余 ' + days + ' 天</em></div>' +
        '</div>' +
      '</section>',

      '<div class="entry-grid">' +
        '<button type="button" class="entry-card" data-nav="#/records">' +
          '<span class="entry-ico">✏️</span><strong>快捷记一笔</strong><span>记录金额与消费感受</span></button>' +
        '<button type="button" class="entry-card" data-nav="#/pause">' +
          '<span class="entry-ico" style="background:#f3ebdd">⏸️</span><strong>欲望暂停</strong><span>先冷静，再做决定</span></button>' +
      '</div>',

      '<section class="card tone-beige pause-alert">' +
        '<div class="card-head"><h2>待决断提醒</h2><button class="link-btn" data-nav="#/pause">全部 ' + UI.icon('arrow') + '</button></div>' +
        pauseHtml +
      '</section>',

      '<section class="card tone-sage">' +
        '<div class="card-head"><h2>最近消费</h2><button class="link-btn" data-nav="#/records">全部流水 ' + UI.icon('arrow') + '</button></div>' +
        recentHtml +
      '</section>',

      '<p class="foot-note home-about-entry"><button class="link-btn" data-nav="#/about-me">我在做的事 ' + UI.icon('arrow') + '</button></p>'
    ].join('');
  };
})();
