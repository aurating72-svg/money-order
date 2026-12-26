(function () {
  var Pages = window.Pages = window.Pages || {};

  var state = {
    tab: 'week',
    month: null,
    week: null,
    weekKey: null,
    monthKey: null,
    weekSummary: '',
    weekNext: '',
    monthSummary: '',
    monthNext: '',
    q1: '',
    q2: '',
    q3: '',
    weekSavedAt: null,
    monthSavedAt: null,
    reportMsg: '',
    savingWeek: false,
    savingMonth: false,
    generating: false,
    checks: [false, false, false, false, false, false, false],
    savingChecks: false,
    shareAmount: false,
    shareCats: true,
    shareTextOnly: false,
    shareImg: ''
  };

  var CHECK_ITEMS = [
    '基本了解本月资金去向',
    '大致按照预算安排支出',
    '没有为了省钱压缩必要生活需求',
    '减少了冲动消费、凑单和迎合性消费',
    '对自己的消费动机有更多觉察',
    '能够分辨哪些消费真正值得',
    '比上个月更清楚自己的消费习惯'
  ];

  var CHECK_SHORT = [
    '了解本月资金去向',
    '按预算安排支出',
    '没有压缩必要需求',
    '减少冲动消费',
    '觉察消费动机',
    '分辨值得的消费',
    '更清楚消费习惯'
  ];

  var SHARE_PALETTE = ['#1F5C45', '#3E7A5E', '#6B9E80', '#9ABBA4', '#C3D6C4', '#C8B99A'];

  function normChecks(arr) {
    var out = [false, false, false, false, false, false, false];
    if (Array.isArray(arr)) {
      for (var i = 0; i < 7; i++) out[i] = !!arr[i];
    }
    return out;
  }

  function checkedCount(checks) {
    var n = 0;
    for (var i = 0; i < 7; i++) if (checks && checks[i]) n += 1;
    return n;
  }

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

  function fmt(n) {
    return UI.money(Math.round(n * 100) / 100);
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
        first: m + '/' + cur,
        last: m + '/' + end,
        start: cur,
        end: end
      });
      cur = end + 1;
      idx += 1;
    }
    return weeks;
  }

  function findWeek(weeks, value) {
    for (var i = 0; i < weeks.length; i++) if (weeks[i].value === value) return weeks[i];
    return weeks[0];
  }

  function defaultWeek(month, weeks) {
    var now = new Date();
    var tm = now.getFullYear() + '-' + (now.getMonth() + 1 < 10 ? '0' : '') + (now.getMonth() + 1);
    if (tm === month) {
      var day = now.getDate();
      for (var i = 0; i < weeks.length; i++) {
        if (day >= weeks[i].start && day <= weeks[i].end) return weeks[i].value;
      }
    }
    return weeks[0].value;
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function rangeStats(month, startDay, endDay) {
    var from = month + '-' + pad2(startDay);
    var to = month + '-' + pad2(endDay);
    var expense = 0, income = 0, count = 0;
    var byCatMap = {};
    var cats = D()._categories || [];
    var colorByName = {};
    cats.forEach(function (c) { colorByName[c.name] = c.color || '#a9b9b0'; });
    (D()._records || []).forEach(function (r) {
      if (r.date < from || r.date > to) return;
      if (r.type === 'income') { income += r.amount; count += 1; return; }
      if (r.type !== 'expense') return;
      var a = (typeof r.actualAmount === 'number' && isFinite(r.actualAmount)) ? r.actualAmount : r.amount;
      expense += a;
      count += 1;
      byCatMap[r.cat] = (byCatMap[r.cat] || 0) + a;
    });
    var byCat = Object.keys(byCatMap).map(function (name) {
      return {
        name: name,
        amount: byCatMap[name],
        ratio: expense ? Math.round(byCatMap[name] / expense * 100) : 0,
        color: colorByName[name] || '#a9b9b0'
      };
    }).sort(function (a, b) { return b.amount - a.amount; });
    return { expense: expense, income: income, count: count, byCat: byCat };
  }

  function syncDrafts(month, week) {
    var wk = month + '|' + week;
    if (state.weekKey !== wk) {
      state.weekKey = wk;
      var wd = D().findReview('week', month, week);
      state.weekSummary = wd && wd.summary ? wd.summary : '';
      state.weekNext = wd && wd.next ? wd.next : '';
      state.weekSavedAt = wd ? (wd.updatedAt || wd.createdAt || null) : null;
    }
    if (state.monthKey !== month) {
      state.monthKey = month;
      var md = D().findReview('month', month);
      state.monthSummary = md && md.summary ? md.summary : '';
      state.monthNext = md && md.next ? md.next : '';
      state.q1 = md ? (md.q1 != null ? md.q1 : (md.summary || '')) : '';
      state.q2 = md && md.q2 != null ? md.q2 : '';
      state.q3 = md ? (md.q3 != null ? md.q3 : (md.next || '')) : '';
      state.monthSavedAt = md ? (md.updatedAt || md.createdAt || null) : null;
      state.checks = normChecks(md && md.checks);
    }
  }

  function fmtSaved(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function awComment(exp, aw) {
    if (exp <= 0) return '';
    var necessary = aw.necessary || 0, impulse = aw.impulse || 0, emotion = aw.emotion || 0;
    var marked = necessary + impulse + emotion;
    if (marked <= 0) return '这个月还没有标记消费觉察类型，标记后这里会多一句属于你的观察。';
    var unmarked = exp - marked;
    if (unmarked < 0) unmarked = 0;
    var restless = impulse + emotion;
    if (restless > 0 && restless / exp >= 0.4) {
      return '冲动和情绪消费占了 ' + Math.round(restless / exp * 100) + '%，看见它已经很好，下个月遇到想买的可以先停一停。';
    }
    if (necessary / exp >= 0.7) {
      return '这个月大部分支出是必要消费，节奏挺稳的，继续保持这份清楚。';
    }
    return '你已经为自己的消费做了标记，数字只是帮你看清自己，不是评判。';
  }

  function awarenessCard(stats) {
    var exp = stats.expense;
    var aw = stats.awareness || { necessary: 0, impulse: 0, emotion: 0 };
    if (exp <= 0) {
      return '<section class="card tone-beige aware-card"><div class="card-head"><h2>消费觉察结构</h2></div>' +
        '<p class="rev-empty">这个月还没有支出记录。</p></section>';
    }
    function row(label, amount, ratio, color) {
      var pct = Math.min(100, Math.round(ratio));
      return '<div class="aware-row">' +
        '<div class="aware-head"><span>' + label + '</span><strong>' + fmt(amount) + ' · ' + pct + '%</strong></div>' +
        '<div class="aware-bar"><i style="width:' + pct + '%;background:' + color + '"></i></div></div>';
    }
    return '<section class="card tone-beige aware-card">' +
      '<div class="card-head"><h2>消费觉察结构</h2></div>' +
      row('必要消费', aw.necessary || 0, exp ? (aw.necessary || 0) / exp * 100 : 0, '#1F5C45') +
      row('冲动消费', aw.impulse || 0, exp ? (aw.impulse || 0) / exp * 100 : 0, '#d9a86c') +
      row('情绪消费', aw.emotion || 0, exp ? (aw.emotion || 0) / exp * 100 : 0, '#9bb5c9') +
      (awComment(exp, aw) ? '<p class="aware-comment">' + awComment(exp, aw) + '</p>' : '') +
      '<p class="aware-note">按记录里标记的类型统计，未标记不计入。</p>' +
    '</section>';
  }

  function barChart(cells) {
    var max = 0;
    cells.forEach(function (c) { if (c.value > max) max = c.value; });
    return '<div class="chart-bars">' + cells.map(function (c) {
      var h = max > 0 ? Math.round(c.value / max * 100) : 0;
      var cls = 'chart-col' + (c.value === 0 ? ' is-zero' : (c.value === max && max > 0 ? ' is-peak' : ''));
      return '<div class="' + cls + '">' +
        '<span class="chart-val">' + (c.value > 0 ? (c.value >= 1000 ? (Math.round(c.value / 100) / 10) + 'k' : Math.round(c.value)) : '') + '</span>' +
        '<div class="chart-bar-wrap"><div class="chart-bar" style="height:' + Math.max(3, h) + '%"></div></div>' +
        '<span class="chart-label">' + esc(c.label) + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  // ---------- 月度新增：分类占比 / 自我检查 / 分享卡片 ----------

  function topShares(byCat) {
    var list = (byCat || []).filter(function (c) { return c.amount > 0; });
    var total = 0;
    list.forEach(function (c) { total += c.amount; });
    var picked;
    if (list.length <= 6) {
      picked = list.map(function (c) { return { name: c.name, amount: c.amount }; });
    } else {
      picked = list.slice(0, 5).map(function (c) { return { name: c.name, amount: c.amount }; });
      var rest = 0;
      list.slice(5).forEach(function (c) { rest += c.amount; });
      if (rest > 0) picked.push({ name: '其他', amount: rest });
    }
    return picked.map(function (c, i) {
      return {
        name: c.name,
        amount: c.amount,
        ratio: total > 0 ? Math.round(c.amount / total * 100) : 0,
        color: SHARE_PALETTE[i % SHARE_PALETTE.length]
      };
    });
  }

  function donutCard(stats) {
    if (!stats.byCat || !stats.byCat.length || stats.expense <= 0) {
      return '<section class="card rev-donut-card">' +
        '<div class="card-head"><h2>各类消费占比</h2></div>' +
        '<p class="rev-empty">这个月还没有支出记录，记下之后这里会显示真实的消费占比。</p>' +
      '</section>';
    }
    var shares = topShares(stats.byCat);
    var total = stats.expense;
    var C = 2 * Math.PI * 38;
    var offset = 0;
    var segs = shares.map(function (s) {
      var len = total > 0 ? s.amount / total * C : 0;
      var el = '<circle cx="50" cy="50" r="38" fill="none" stroke="' + s.color + '" stroke-width="16" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 50 50)"/>';
      offset += len;
      return el;
    }).join('');
    var legend = shares.map(function (s) {
      return '<div class="donut-legend-row">' +
        '<span class="donut-dot" style="background:' + s.color + '"></span>' +
        '<span class="donut-name">' + esc(s.name) + '</span>' +
        '<span class="donut-amt">' + fmt(s.amount) + '</span>' +
        '<span class="donut-pct">' + s.ratio + '%</span>' +
      '</div>';
    }).join('');
    return '<section class="card rev-donut-card">' +
      '<div class="card-head"><h2>各类消费占比</h2></div>' +
      '<div class="donut-wrap">' +
        '<div class="donut-svg-wrap">' +
          '<svg viewBox="0 0 100 100" class="donut-svg" aria-hidden="true">' + segs + '</svg>' +
          '<div class="donut-center"><span>本月支出</span><strong>' + fmt(total) + '</strong></div>' +
        '</div>' +
        '<div class="donut-legend">' + legend + '</div>' +
      '</div>' +
    '</section>';
  }

  function checkCard() {
    var done = checkedCount(state.checks);
    var rows = CHECK_ITEMS.map(function (text, i) {
      var on = !!state.checks[i];
      return '<label class="check-row' + (on ? ' is-on' : '') + '">' +
        '<input type="checkbox" data-rev-check="' + i + '"' + (on ? ' checked' : '') + (state.savingChecks ? ' disabled' : '') + '>' +
        '<span class="check-box" aria-hidden="true"></span>' +
        '<span class="check-text">' + esc(text) + '</span>' +
      '</label>';
    }).join('');
    return '<section class="card rev-check-card">' +
      '<div class="card-head"><h2>七项自我检查</h2><span class="check-count">已完成 ' + done + '/7</span></div>' +
      '<div class="check-list">' + rows + '</div>' +
      '<p class="check-note">这些不是考核，只是帮你看见这个月的变化。</p>' +
    '</section>';
  }

  function firstSentence(text) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var m = s.match(/^.*?[。！？!?]/);
    if (m) s = m[0];
    if (s.length > 60) s = s.slice(0, 60) + '…';
    return s;
  }

  function shareSentence() {
    var candidates = [state.q1, state.q3, state.monthSummary];
    for (var i = 0; i < candidates.length; i++) {
      var s = firstSentence(candidates[i]);
      if (s) return s;
    }
    return '这个月开始，更清楚地看见自己的每一笔花费。';
  }

  function shareModel(stats, month) {
    var hasDocText = !!(state.q1 || state.q2 || state.q3 || state.monthSummary || state.monthNext);
    var hasData = stats.count > 0 || hasDocText;
    var b = stats.budget;
    var textOnly = !!state.shareTextOnly;
    var showAmount = !!state.shareAmount && !textOnly;
    var showCats = !!state.shareCats && !textOnly;
    var pct = b.hasTotal ? b.pct : 0;
    var amountLines = [];
    if (showAmount) {
      amountLines.push('本月支出 ' + fmt(stats.expense));
      if (b.hasTotal) {
        amountLines.push('总预算 ' + fmt(b.totalBudget));
        amountLines.push(b.expense > b.totalBudget ? ('已超出 ' + fmt(b.expense - b.totalBudget)) : ('剩余 ' + fmt(b.remaining)));
      }
    }
    return {
      hasData: hasData,
      monthText: monthLabel(month),
      hasBudget: !!b.hasTotal,
      pct: pct,
      pctText: b.hasTotal ? (pct + '%') : '未设置预算',
      progressWidth: b.hasTotal ? Math.min(100, Math.max(0, pct)) : 0,
      textOnly: textOnly,
      showAmount: showAmount,
      showCats: showCats,
      amountLines: amountLines,
      sentence: shareSentence(),
      cats: showCats ? topShares(stats.byCat) : [],
      philosophy: '先想清楚，再花钱。存下的不只是钱，也是未来的选择权。',
      footer: '本地生成、不上传'
    };
  }

  function shareCopyText(m) {
    var L = [];
    L.push('我的金钱秩序 · ' + m.monthText);
    L.push('预算使用：' + m.pctText);
    if (m.showAmount) {
      m.amountLines.forEach(function (line) { L.push(line); });
    }
    if (!m.textOnly) {
      L.push('本月最满意的改变：' + m.sentence);
      if (m.showCats && m.cats.length) {
        L.push('分类占比：' + m.cats.map(function (c) {
          return c.name + ' ' + c.ratio + '%' + (m.showAmount ? '（' + fmt(c.amount) + '）' : '');
        }).join('、'));
      }
    }
    L.push(m.philosophy);
    L.push(m.footer);
    return L.join('\n');
  }

  function shareCard(stats, month) {
    var m = shareModel(stats, month);
    var head = '<div class="card-head"><h2>月度复盘分享卡片</h2></div>';
    if (!m.hasData) {
      return '<section class="card rev-share-card">' + head +
        '<p class="rev-empty">这个月还没有可分享的复盘内容，先记几笔或写下月度总结，再来生成分享卡片。</p>' +
      '</section>';
    }
    var amountHtml = '';
    if (m.showAmount) {
      amountHtml = '<div class="share-amounts">' + m.amountLines.map(function (line) {
        return '<span>' + esc(line) + '</span>';
      }).join('') + '</div>';
    }
    var catsHtml = '';
    if (m.showCats && m.cats.length) {
      catsHtml = '<div class="share-cats">' + m.cats.map(function (c) {
        return '<div class="share-cat-row">' +
          '<span class="donut-dot" style="background:' + c.color + '"></span>' +
          '<span class="share-cat-name">' + esc(c.name) + '</span>' +
          (m.showAmount ? '<span class="share-cat-amt">' + fmt(c.amount) + '</span>' : '') +
          '<span class="share-cat-pct">' + c.ratio + '%</span>' +
        '</div>';
      }).join('') + '</div>';
    }
    var preview = '<div class="share-preview"><div class="share-mini">' +
      '<div class="share-brand">我的金钱秩序</div>' +
      '<div class="share-month">' + esc(m.monthText) + '</div>' +
      '<div class="share-progress">' +
        '<div class="share-progress-head"><span>预算使用</span><strong>' + esc(m.pctText) + '</strong></div>' +
        '<div class="share-progress-bar"><i style="width:' + m.progressWidth + '%"></i></div>' +
      '</div>' +
      amountHtml +
      (m.textOnly ? '' : '<div class="share-sentence-label">本月最满意的改变</div><p class="share-sentence">' + esc(m.sentence) + '</p>') +
      (m.textOnly ? '' : catsHtml) +
      '<p class="share-philosophy">' + esc(m.philosophy) + '</p>' +
      '<div class="share-footer">' + esc(m.footer) + '</div>' +
    '</div></div>';
    var switches = '<div class="share-switches">' +
      '<label class="share-switch"><input type="checkbox" data-rev-share-opt="amount"' + (state.shareAmount ? ' checked' : '') + '><span>显示具体金额</span></label>' +
      '<label class="share-switch"><input type="checkbox" data-rev-share-opt="cats"' + (state.shareCats ? ' checked' : '') + '><span>显示消费分类占比</span></label>' +
      '<label class="share-switch"><input type="checkbox" data-rev-share-opt="textonly"' + (state.shareTextOnly ? ' checked' : '') + '><span>仅分享文字总结</span></label>' +
    '</div>' +
    '<p class="share-switch-note">默认不包含任何消费明细；打开「仅分享文字总结」时卡片只保留月份、进度和理念。</p>' +
    '<div class="share-actions">' +
      '<button type="button" class="btn btn-primary" data-rev-save-share-img>保存为图片</button>' +
      '<button type="button" class="btn btn-ghost" data-rev-copy-share>复制文字总结</button>' +
    '</div>' +
    (state.shareImg ? '<div class="share-img-wrap"><img class="share-img" src="' + esc(state.shareImg) + '" alt="月度复盘分享卡片" data-rev-open-share-img role="button" tabindex="0">' +
      '<p class="share-img-note">点击图片可全屏放大，支持双指缩放查看；也可点「复制文字总结」。</p></div>' : '');
    return '<section class="card rev-share-card">' + head + preview + switches + '</section>';
  }

  function drawShareCanvas(stats, month) {
    var m = shareModel(stats, month);
    var W = 1080, H = 1920;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) return null;
    function rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
    function wrap(text, maxW, font) {
      ctx.font = font;
      var lines = [], cur = '';
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; }
        else cur += ch;
      }
      if (cur) lines.push(cur);
      return lines;
    }
    ctx.fillStyle = '#F6F2EA'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff'; rr(72, 110, W - 144, H - 220, 56); ctx.fill();
    var padX = 150, contentW = W - padX * 2, y = 220;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#66746c'; ctx.font = '600 36px sans-serif';
    ctx.fillText('我的金钱秩序', padX, y); y += 76;
    ctx.fillStyle = '#174634'; ctx.font = '700 74px sans-serif';
    ctx.fillText(m.monthText, padX, y); y += 110;
    ctx.strokeStyle = '#EAE3D5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(padX + contentW, y); ctx.stroke(); y += 50;
    ctx.fillStyle = '#66746c'; ctx.font = '500 34px sans-serif';
    ctx.fillText('预算使用', padX, y); y += 52;
    ctx.fillStyle = '#1F5C45'; ctx.font = '700 104px sans-serif';
    ctx.fillText(m.pctText, padX, y); y += 132;
    ctx.fillStyle = '#e8f0e9'; rr(padX, y, contentW, 20, 10); ctx.fill();
    ctx.fillStyle = '#1F5C45'; rr(padX, y, Math.max(8, contentW * m.progressWidth / 100), 20, 10); ctx.fill();
    y += 66;
    if (m.showAmount) {
      ctx.fillStyle = '#46564d'; ctx.font = '500 34px sans-serif';
      m.amountLines.forEach(function (line) { ctx.fillText(line, padX, y); y += 52; });
      y += 16;
    }
    if (!m.textOnly) {
      ctx.fillStyle = '#66746c'; ctx.font = '500 30px sans-serif';
      ctx.fillText('本月最满意的改变', padX, y); y += 48;
      ctx.fillStyle = '#26362e'; var sFont = '500 40px sans-serif';
      var sLines = wrap(m.sentence, contentW, sFont).slice(0, 3);
      ctx.font = sFont;
      sLines.forEach(function (line) { ctx.fillText(line, padX, y); y += 58; });
      y += 30;
    }
    if (m.showCats && m.cats.length) {
      ctx.fillStyle = '#66746c'; ctx.font = '500 30px sans-serif';
      ctx.fillText('分类占比', padX, y); y += 52;
      m.cats.forEach(function (c) {
        ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(padX + 12, y + 22, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#26362e'; ctx.font = '500 34px sans-serif';
        ctx.fillText(c.name, padX + 44, y + 2);
        var right = c.ratio + '%' + (m.showAmount ? '  ' + fmt(c.amount) : '');
        ctx.textAlign = 'right'; ctx.fillStyle = '#46564d';
        ctx.fillText(right, padX + contentW, y + 2); ctx.textAlign = 'left';
        y += 54;
      });
      y += 20;
    }
    var philFont = '600 38px sans-serif';
    var philLines = wrap(m.philosophy, contentW, philFont);
    var philH = philLines.length * 54;
    var philY = Math.max(y + 20, H - 360 - philH);
    ctx.fillStyle = '#1F5C45'; ctx.font = philFont;
    philLines.forEach(function (line, i) { ctx.fillText(line, padX, philY + i * 54); });
    ctx.textAlign = 'center'; ctx.fillStyle = '#8A928C'; ctx.font = '500 28px sans-serif';
    ctx.fillText(m.footer, W / 2, H - 230); ctx.textAlign = 'left';
    return c;
  }

  function saveShareImage() {
    var month = currentMonth();
    var stats = D().monthStats(month);
    var m = shareModel(stats, month);
    if (!m.hasData) { UI.toast('这个月还没有可分享的内容'); return; }
    var fallbackMsg = '已生成预览，可点开全屏放大后截图保存，或使用复制文字总结';
    var canvas;
    try { canvas = drawShareCanvas(stats, month); } catch (e) { canvas = null; }
    if (!canvas) { UI.toast(fallbackMsg); return; }
    var dataUrl = '';
    try { dataUrl = canvas.toDataURL('image/png'); } catch (e) { dataUrl = ''; }
    if (!dataUrl) { UI.toast('当前环境不支持生成图片预览，请使用「复制文字总结」'); return; }
    state.shareImg = dataUrl;
    UI.rerender();
    if (typeof canvas.toBlob !== 'function') { UI.toast(fallbackMsg); return; }
    canvas.toBlob(function (blob) {
      if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') { UI.toast(fallbackMsg); return; }
      var filename = 'money-order-review-' + month + '.png';
      var url = URL.createObjectURL(blob);
      if (navigator.canShare && typeof File === 'function') {
        try {
          var file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: '我的金钱秩序 · 月度复盘分享卡片' }).then(function () {
              UI.toast('已生成分享卡片，可选择分享或保存');
            }).catch(function (err) {
              if (err && err.name === 'AbortError') { UI.toast('已取消分享，可点开全屏放大后截图保存，或使用复制文字总结'); return; }
              downloadBlob(url, filename);
              UI.toast(fallbackMsg);
            });
            return;
          }
        } catch (e) {}
      }
      if (downloadBlob(url, filename)) {
        UI.toast('已生成图片并尝试下载，也可点开全屏放大后截图保存，或使用复制文字总结');
      } else {
        UI.toast(fallbackMsg);
      }
    }, 'image/png');
  }

  function closeShareOverlay() {
    var el = document.querySelector('[data-rev-share-overlay]');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function openShareOverlay() {
    if (!state.shareImg) return;
    closeShareOverlay();
    var el = document.createElement('div');
    el.className = 'share-img-overlay';
    el.setAttribute('data-rev-share-overlay', '');
    el.innerHTML = '<div class="share-img-overlay-panel">' +
      '<button type="button" class="share-img-overlay-close" data-rev-share-close aria-label="关闭">×</button>' +
      '<img class="share-img-overlay-img" src="' + esc(state.shareImg) + '" alt="月度复盘分享卡片">' +
      '<p class="share-img-overlay-hint">可双指放大 / 缩小查看，或直接手机截图保存</p>' +
      '<div class="share-img-overlay-actions">' +
        '<button type="button" class="btn btn-primary" data-rev-share-overlay-copy>复制文字总结</button>' +
        '<button type="button" class="btn btn-ghost" data-rev-share-close>关闭</button>' +
      '</div></div>';
    document.body.appendChild(el);
    var img = el.querySelector('.share-img-overlay-img');
    if (!img) return;
    var scale = 1, tx = 0, ty = 0, pinch = null, pan = null, dragging = false;
    function apply() {
      img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    }
    function clamp(s) { return Math.min(5, Math.max(1, s)); }
    function dist(t) {
      var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
      return Math.sqrt(dx * dx + dy * dy) || 1;
    }
    img.addEventListener('touchstart', function (ev) {
      if (ev.touches.length === 2) {
        pinch = { d: dist(ev.touches), s: scale };
        pan = null;
      } else if (ev.touches.length === 1 && scale > 1) {
        pan = { x: ev.touches[0].clientX - tx, y: ev.touches[0].clientY - ty };
      }
    }, { passive: true });
    img.addEventListener('touchmove', function (ev) {
      if (ev.touches.length === 2 && pinch) {
        ev.preventDefault();
        scale = clamp(pinch.s * dist(ev.touches) / pinch.d);
        if (scale === 1) { tx = 0; ty = 0; }
        apply();
      } else if (ev.touches.length === 1 && pan) {
        ev.preventDefault();
        tx = ev.touches[0].clientX - pan.x;
        ty = ev.touches[0].clientY - pan.y;
        apply();
      }
    }, { passive: false });
    img.addEventListener('touchend', function (ev) {
      if (ev.touches.length < 2) pinch = null;
      if (ev.touches.length === 0) {
        pan = null;
        if (scale <= 1.02) { scale = 1; tx = 0; ty = 0; apply(); }
      }
    });
    img.addEventListener('mousedown', function (ev) {
      if (scale <= 1) return;
      ev.preventDefault();
      dragging = true;
      pan = { x: ev.clientX - tx, y: ev.clientY - ty };
    });
    el.addEventListener('mousemove', function (ev) {
      if (!dragging || !pan) return;
      tx = ev.clientX - pan.x;
      ty = ev.clientY - pan.y;
      apply();
    });
    el.addEventListener('mouseup', function () { dragging = false; pan = null; });
    img.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      scale = clamp(scale * (ev.deltaY < 0 ? 1.15 : 0.87));
      if (scale === 1) { tx = 0; ty = 0; }
      apply();
    }, { passive: false });
  }

  function downloadBlob(url, filename) {
    try {
      if (typeof document === 'undefined') return false;
      var a = document.createElement('a');
      if (typeof a.download === 'undefined') return false;
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      return true;
    } catch (e) { return false; }
  }

  function copyShareText() {
    var month = currentMonth();
    var stats = D().monthStats(month);
    var m = shareModel(stats, month);
    if (!m.hasData) { UI.toast('这个月还没有可分享的内容'); return; }
    copyText(shareCopyText(m), '已复制分享文字总结');
  }

  function monthTrend(month) {
    var cells = [];
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5));
    for (var i = 5; i >= 0; i--) {
      var dt = new Date(y, m - 1 - i, 1);
      var mm = dt.getFullYear() + '-' + pad2(dt.getMonth() + 1);
      cells.push({ label: (dt.getMonth() + 1) + '月', value: D().monthStats(mm).expense });
    }
    return cells;
  }

  function compareText(cur, prev, label) {
    if (!prev && !cur) return label + '没有记录，暂无对比。';
    if (!prev) return label + '没有记录，这个月有了新的开始。';
    var diff = cur - prev;
    if (diff === 0) return '与' + label + '持平（' + fmt(cur) + '）。';
    var more = diff > 0;
    if (prev < 500) {
      return label + '记录较少（' + fmt(prev) + '），这个月' + (more ? '多一些' : '少一些') + '，做比例对比意义不大。';
    }
    if (Math.abs(diff) / prev > 1.5) {
      return '比' + label + (more ? '多' : '少') + '了 ' + fmt(Math.abs(diff)) + '，变化比较大，更值得看看这个月本身的节奏。';
    }
    return '比' + label + (more ? '多' : '少') + ' ' + fmt(Math.abs(diff)) + '，' + label + '为 ' + fmt(prev) + '。';
  }

  function pauseName(p) {
    var n = p && typeof p.name === 'string' ? p.name.trim() : '';
    return n || '未命名想买项';
  }

  function pauseInsight(pauses) {
    var total = 0, priced = 0;
    var reasons = [];
    var counts = { waiting: 0, bought: 0, notbuy: 0, think: 0 };
    pauses.forEach(function (p) {
      if (typeof p.price === 'number' && isFinite(p.price) && p.price > 0) { total += p.price; priced += 1; }
      var st = p.status || '等待中';
      if (st === '已买') counts.bought += 1;
      else if (st === '不买') counts.notbuy += 1;
      else if (st === '再想想') counts.think += 1;
      else counts.waiting += 1;
      if (reasons.length < 3) {
        var r = typeof p.reason === 'string' ? p.reason.trim() : '';
        if (!r && Array.isArray(p.answers)) {
          for (var i = 0; i < p.answers.length; i++) {
            var a = p.answers[i];
            if (a && typeof a.note === 'string' && a.note.trim()) { r = a.note.trim(); break; }
          }
          if (!r) {
            for (var j = 0; j < p.answers.length; j++) {
              var b = p.answers[j];
              if (b && typeof b.label === 'string' && b.label.trim()) { r = b.label.trim(); break; }
            }
          }
        }
        if (r && reasons.indexOf(r) === -1) reasons.push(r.length > 24 ? r.slice(0, 24) + '…' : r);
      }
    });
    var statusParts = [];
    if (counts.bought) statusParts.push('买下了 ' + counts.bought + ' 件');
    if (counts.notbuy) statusParts.push('决定不买的有 ' + counts.notbuy + ' 件');
    if (counts.think) statusParts.push(counts.think + ' 件还在「再想想」');
    if (counts.waiting) statusParts.push('还有 ' + counts.waiting + ' 件在等你想清楚');
    return { count: pauses.length, total: total, priced: priced, reasons: reasons, counts: counts, statusText: statusParts.join('，') };
  }

  function pauseReportText(pauses) {
    var info = pauseInsight(pauses);
    var s = '这个月你暂停了 ' + info.count + ' 件想买的东西' +
      (info.total > 0 ? '，大概 ' + fmt(info.total) : '') + '。';
    if (info.reasons.length) s += '想买的原因提到：' + info.reasons.join('、') + '。';
    if (info.statusText) s += info.statusText + '。';
    return s;
  }

  function reportStatsBlock(stats, month) {
    var lines = [];
    lines.push('月份：' + monthLabel(month));
    lines.push('收入：' + fmt(stats.income) + '，支出：' + fmt(stats.expense) + '，结余：' + fmt(stats.balance));
    var b = stats.budget;
    if (b.hasTotal) {
      lines.push('预算：' + fmt(b.totalBudget) + '，已使用 ' + b.pct + '%' +
        (b.expense > b.totalBudget ? '，超出 ' + fmt(b.expense - b.totalBudget) : '，剩余 ' + fmt(b.remaining)));
    }
    var cats = stats.byCat.filter(function (c) { return c.amount > 0; }).slice(0, 5);
    if (cats.length) {
      lines.push('主要分类：' + cats.map(function (c) {
        return c.name + ' ' + fmt(c.amount) + '（' + c.ratio + '%）';
      }).join('；'));
    }
    if (stats.entertainment > 0) {
      lines.push('娱乐消费：' + fmt(stats.entertainment));
    }
    if (stats.awareness) {
      var awLines = [];
      if (stats.awareness.necessary > 0) awLines.push('必要 ' + fmt(stats.awareness.necessary));
      if (stats.awareness.impulse > 0) awLines.push('冲动 ' + fmt(stats.awareness.impulse));
      if (stats.awareness.emotion > 0) awLines.push('情绪 ' + fmt(stats.awareness.emotion));
      if (awLines.length) lines.push('消费觉察：' + awLines.join('、'));
    }
    if (stats.aaPending > 0) {
      lines.push('AA 待收回：' + fmt(stats.aaPending));
    }
    if (stats.pauses.length) {
      lines.push('欲望暂停：' + pauseReportText(stats.pauses));
    }
    var checkDoc = D().findReview('month', month);
    if (checkDoc && Array.isArray(checkDoc.checks)) {
      var doneChecks = 0;
      for (var ci = 0; ci < 7; ci++) if (checkDoc.checks[ci]) doneChecks += 1;
      lines.push('自我检查：完成 ' + doneChecks + '/7 项');
    }
    return lines.join('\n');
  }

  function buildReport(stats, month, prevStats) {
    var now = new Date();
    var time = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) +
      ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    var b = stats.budget;
    var cats = stats.byCat.filter(function (c) { return c.amount > 0 && c.ratio > 0; });
    var topCats = cats.slice(0, 5);
    var top = cats.length ? cats[0] : null;
    var L = [];
    L.push('《' + monthLabel(month) + '消费复盘报告》');
    L.push('生成时间：' + time);
    L.push('说明：本报告基于保存在本机的记录，由本地规则生成，不自动上传，也不调用任何外部 AI。');
    L.push('');
    L.push('一、这个月钱花在哪');
    L.push('收入 ' + fmt(stats.income) + ' · 支出 ' + fmt(stats.expense) + ' · 结余 ' + fmt(stats.balance) + '。');
    if (b.hasTotal) {
      L.push('预算 ' + fmt(b.totalBudget) + '，已用 ' + b.pct + '%' +
        (b.expense > b.totalBudget ? '，超出 ' + fmt(b.expense - b.totalBudget) + '。' : '，还剩 ' + fmt(b.remaining) + '。'));
    }
    if (topCats.length) {
      L.push('主要花在：' + topCats.map(function (c) {
        return c.name + ' ' + fmt(c.amount) + '（' + c.ratio + '%）';
      }).join('、') + '。');
    } else {
      L.push('这个月没有支出记录。');
    }
    if (stats.entertainment > 0) {
      L.push('其中标记为娱乐消费的 ' + fmt(stats.entertainment) + '，占支出 ' +
        (stats.expense ? Math.round(stats.entertainment / stats.expense * 100) : 0) + '%。');
    }
    if (stats.awareness) {
      var awLines = [];
      if (stats.awareness.necessary > 0) awLines.push('必要消费 ' + fmt(stats.awareness.necessary));
      if (stats.awareness.impulse > 0) awLines.push('冲动消费 ' + fmt(stats.awareness.impulse));
      if (stats.awareness.emotion > 0) awLines.push('情绪消费 ' + fmt(stats.awareness.emotion));
      if (awLines.length) L.push('消费觉察：' + awLines.join('、') + '。');
    }
    if (stats.aaPending > 0) {
      L.push('AA 垫付 ' + fmt(stats.aaAdvance) + '，还有 ' + fmt(stats.aaPending) + ' 待收回。');
    }
    if (prevStats && prevStats.count > 0) {
      if (prevStats.expense > 0) {
        L.push('和上月比：' + compareText(stats.expense, prevStats.expense, '上月') + '收入' + compareText(stats.income, prevStats.income, '上月'));
      } else {
        L.push('和上月比：上月没有支出记录，这个月是新的开始。');
      }
    }
    if (stats.pauses.length) {
      L.push('欲望暂停：' + pauseReportText(stats.pauses));
    }
    var summary;
    if (stats.expense === 0) summary = '这个月还没有支出，记下几笔后能看得更清楚。';
    else if (stats.income > 0 && stats.balance >= 0) summary = '整体支出约占收入的 ' + Math.round(stats.expense / stats.income * 100) + '%，节奏还在自己手里。';
    else if (stats.balance < 0) summary = '这个月支出比收入多 ' + fmt(-stats.balance) + '，看看里面有没有一次性的较大支出就好。';
    else summary = '这个月的花费集中在上面几类，知道钱去了哪里就是好的开始。';
    L.push('一句话总结：' + summary);

    L.push('');
    L.push('二、温和的观察');
    var obs = [];
    if (top) {
      obs.push('「' + top.name + '」是本月花得最多的地方，' + fmt(top.amount) + '，占 ' + top.ratio + '%。' +
        (top.ratio >= 40 ? '占比略高，可以想想它是否和你在意的事一致。' : '整体分布还算分散。'));
    }
    if (b.hasTotal) {
      if (b.expense > b.totalBudget) {
        obs.push('本月预算超出 ' + fmt(b.expense - b.totalBudget) + '。已经发生了就不用责备自己，下个月按实际节奏调整就好。');
      } else {
        obs.push('预算用了 ' + b.pct + '%，整体在计划之内。');
      }
    }
    if (stats.aaPending > 0) {
      obs.push('还有 ' + fmt(stats.aaPending) + ' 是替别人垫付、还没收回的，这部分其实不算你的消费。');
    }
    if (stats.pauses.length && (pauseInsight(stats.pauses).counts.waiting > 0)) {
      obs.push('欲望暂停里还有想买的东西在等你想清楚，愿意停下来本身就是一种选择权。');
    }
    if (obs.length < 3 && stats.balance < 0) {
      obs.push('本月支出比收入多 ' + fmt(-stats.balance) + '，可以看看是否有一次性的较大支出。');
    }
    if (!obs.length) obs.push('这个月记录还不多，保持记录就能慢慢看到自己的节奏。');
    obs.slice(0, 3).forEach(function (o) { L.push('- ' + o); });
    var checkDoc = D().findReview('month', month);
    if (checkDoc && Array.isArray(checkDoc.checks)) {
      var doneChecks = 0, checkNames = [];
      for (var ci = 0; ci < 7; ci++) {
        if (checkDoc.checks[ci]) { doneChecks += 1; checkNames.push(CHECK_SHORT[ci]); }
      }
      if (doneChecks > 0) {
        L.push('- 本月自我检查完成 ' + doneChecks + '/7 项，你已经看见：' + checkNames.slice(0, 3).join('、') + (doneChecks > 3 ? ' 等' : '') + '。');
      } else {
        L.push('- 本月自我检查还没有勾选。没关系，它只是帮你看见变化的小工具，不勾选也不代表做得不好。');
      }
    }

    L.push('');
    L.push('三、下个月可以试试');
    var tips = [];
    if (top) tips.push('给「' + top.name + '」设一个贴合实际的每周小上限，花之前多看一眼就好。');
    if (stats.aaPending > 0) tips.push('找个合适的时机把待收回的 ' + fmt(stats.aaPending) + ' 收回，账目会更清楚。');
    if (stats.pauses.length && pauseInsight(stats.pauses).counts.waiting > 0) tips.push('还在等你想清楚的那几件，到点后再决定，不用急着现在买。');
    if (b.hasTotal && b.expense > b.totalBudget) tips.push('下个月的预算可以按这个月的实际花费来定，不用一下子收紧。');
    if (!b.hasTotal && tips.length < 3) tips.push('可以给下个月设一个总预算，不用太紧，按自己的节奏来。');
    if (tips.length < 3) tips.push('每周花两分钟看看主要花在哪里，不评判，只是知道。');
    if (tips.length < 3) tips.push('挑一件最容易做到的小事试试，调整不是考试。');
    tips.slice(0, 3).forEach(function (t) { L.push('- ' + t); });

    L.push('');
    L.push('四、可复制给外部 AI 的提示词模板');
    L.push('可以复制下面这段发给外部 AI（发送前确认不含你不想分享的信息）：');
    L.push('---');
    L.push('我想更深入地聊聊我的消费习惯。以下是我 ' + monthLabel(month) + ' 的本地复盘数据：');
    L.push(reportStatsBlock(stats, month));
    L.push('');
    L.push('请用不评判、不制造焦虑的语气帮我：');
    L.push('1. 找出最值得关注的 1-2 个消费模式；');
    L.push('2. 结合这些数字，温和地分析可能的原因；');
    L.push('3. 给我下个月可以尝试的具体、可执行的小调整。');
    L.push('---');
    L.push('（本报告基于本地数据生成，未自动上传任何内容。）');
    return L.join('\n');
  }

  function copyText(text, okMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        UI.toast(okMsg);
      }).catch(function () {
        if (fallback()) UI.toast(okMsg);
        else UI.toast('复制失败，请手动选择文本复制');
      });
      return;
    }
    if (fallback()) UI.toast(okMsg);
    else UI.toast('复制失败，请手动选择文本复制');
  }

  function tabBar() {
    var tabs = [
      { id: 'week', label: '周度复盘' },
      { id: 'month', label: '月度总结' },
      { id: 'report', label: '智能报告' }
    ];
    return '<div class="rev-tabs" role="tablist">' + tabs.map(function (t) {
      var on = state.tab === t.id;
      return '<button type="button" role="tab" class="rev-tab' + (on ? ' is-active' : '') + '" data-rev-tab="' + t.id + '" aria-selected="' + (on ? 'true' : 'false') + '">' + t.label + '</button>';
    }).join('') + '</div>';
  }

  function weekCard(month, weeks, week) {
    var curWeek = findWeek(weeks, week);
    var cur = rangeStats(month, curWeek.start, curWeek.end);
    var prev;
    var wi = weeks.indexOf(curWeek);
    if (wi > 0) {
      var pw = weeks[wi - 1];
      prev = rangeStats(month, pw.start, pw.end);
    } else {
      var pm = D().prevMonth(month);
      var pmWeeks = monthWeeks(pm);
      var last = pmWeeks[pmWeeks.length - 1];
      prev = rangeStats(pm, last.start, last.end);
    }
    var weekOptions = weeks.map(function (w) {
      return '<option value="' + esc(w.value) + '"' + (w.value === curWeek.value ? ' selected' : '') + '>' + esc(w.label) + '</option>';
    }).join('');

    var compare = compareText(cur.expense, prev.expense, '上周');
    var catsHtml;
    if (!cur.byCat.length) {
      catsHtml = '<p class="rev-empty">这一周还没有消费记录，记下之后这里会自动帮你复盘，不会编造数据。</p>';
    } else {
      catsHtml = '<p class="rev-sub">主要消费分类</p>' + cur.byCat.slice(0, 5).map(function (c) {
        return '<div class="rev-cat">' +
          '<div class="rev-cat-head">' +
            '<span class="dot" style="background:' + esc(c.color) + '"></span>' +
            '<span class="rev-cat-name">' + esc(c.name) + '</span>' +
            '<span class="rev-cat-amt">' + fmt(c.amount) + '</span>' +
            '<span class="rev-cat-pct">' + c.ratio + '%</span>' +
          '</div>' +
          '<div class="bar small"><i style="width:' + Math.min(100, c.ratio) + '%;background:' + esc(c.color) + '"></i></div>' +
        '</div>';
      }).join('');
    }

    var dayCells = [];
    for (var dd = curWeek.start; dd <= curWeek.end; dd++) {
      var dateStr = month + '-' + pad2(dd);
      var dayExp = 0;
      (D()._records || []).forEach(function (r) {
        if (r.date === dateStr && r.type === 'expense') {
          dayExp += (typeof r.actualAmount === 'number' && isFinite(r.actualAmount)) ? r.actualAmount : r.amount;
        }
      });
      var wd = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, dd).getDay();
      dayCells.push({ label: ['日', '一', '二', '三', '四', '五', '六'][wd], value: dayExp });
    }
    var chartCard = '<section class="card tone-sage chart-card">' +
      '<div class="card-head"><h2>本周消费节奏</h2><span class="rev-seg-month">' + curWeek.start + '–' + curWeek.end + ' 日</span></div>' +
      barChart(dayCells) +
    '</section>';

    return '<section class="card tone-sage rev-week-summary">' +
      '<div class="card-head"><h2>周度复盘</h2></div>' +
      '<div class="rev-week-row">' +
        '<select class="rev-select" data-rev-week aria-label="选择周">' + weekOptions + '</select>' +
      '</div>' +
      '<div class="rev-big">' + fmt(cur.expense) + '</div>' +
      '<p class="rev-hint">本周总支出 · 共 ' + cur.count + ' 笔记录（含收入）</p>' +
      '<p class="rev-compare">' + esc(compare) + '</p>' +
      catsHtml +
    '</section>' +
    chartCard +
    '<section class="card">' +
      '<div class="rev-form rev-form-flat">' +
        (state.weekSavedAt ? '<p class="rev-saved-time">上次保存：' + esc(fmtSaved(state.weekSavedAt)) + '</p>' : '') +
        '<div class="form-field"><label for="rev-week-summary">本周总结</label>' +
          '<textarea id="rev-week-summary" class="rev-textarea" rows="3" data-rev-week-summary placeholder="这周有什么值得记下来的？花得开心的地方、有点犹豫的地方都可以。">' + esc(state.weekSummary) + '</textarea></div>' +
        '<div class="form-field"><label for="rev-week-next">下周调整方向</label>' +
          '<textarea id="rev-week-next" class="rev-textarea" rows="3" data-rev-week-next placeholder="下周想试试的一件小事，不用很大。">' + esc(state.weekNext) + '</textarea></div>' +
        '<button class="btn btn-primary btn-block rev-btn" data-rev-save-week' + (state.savingWeek ? ' disabled' : '') + '>' + (state.savingWeek ? '保存中…' : '保存本周复盘') + '</button>' +
      '</div>' +
    '</section>';
  }

  function monthConclusionCard(month, stats) {
    var b = stats.budget;
    var budgetText = b.hasTotal
      ? '总预算 ' + fmt(b.totalBudget) + ' · 已用 ' + b.pct + '% · ' +
        (b.expense > b.totalBudget ? '已超出 ' + fmt(b.expense - b.totalBudget) : '还剩 ' + fmt(b.remaining))
      : '本月还没有设置总预算。';
    return '<section class="card tone-sage rev-seg">' +
      '<div class="rev-seg-head"><h2>本月结论</h2><span class="rev-seg-month">' + esc(monthLabel(month)) + '</span></div>' +
      '<div class="rev-big">-' + fmt(stats.expense) + '</div>' +
      '<p class="rev-hint">本月支出 · 共 ' + stats.count + ' 笔记录</p>' +
      '<div class="stat-row">' +
        '<div class="stat"><span>本月收入</span><strong class="income rev-num">+' + fmt(stats.income) + '</strong></div>' +
        '<div class="stat"><span>本月结余</span><strong class="rev-num">' + fmt(stats.balance) + '</strong></div>' +
        '<div class="stat"><span>预算已用</span><strong class="rev-num">' + (b.hasTotal ? b.pct + '%' : '—') + '</strong></div>' +
      '</div>' +
      '<p class="rev-line rev-line-gap">' + esc(budgetText) + '</p>' +
    '</section>';
  }

  function monthCard(month, stats, prev) {
    var b = stats.budget;
    var catsHtml;
    if (!stats.byCat.length) {
      catsHtml = '<p class="rev-empty">这个月还没有消费记录。记下第一笔后，这里会展示真实的分类占比。</p>';
    } else {
      catsHtml = '<p class="rev-sub">分类占比</p>' + stats.byCat.map(function (c) {
        return '<div class="rev-cat">' +
          '<div class="rev-cat-head">' +
            '<span class="dot" style="background:' + esc(c.color) + '"></span>' +
            '<span class="rev-cat-name">' + esc(c.name) + '</span>' +
            '<span class="rev-cat-amt">' + fmt(c.amount) + '</span>' +
            '<span class="rev-cat-pct">' + c.ratio + '%</span>' +
          '</div>' +
          '<div class="bar small"><i style="width:' + Math.min(100, c.ratio) + '%;background:' + esc(c.color) + '"></i></div>' +
        '</div>';
      }).join('');
    }
    var pauseHtml = stats.pauses.length
      ? pauseReportHtml(stats.pauses)
      : '<p class="rev-empty">这个月没有记录欲望暂停。</p>';
    var entHtml = stats.entertainment > 0
      ? '娱乐消费 ' + fmt(stats.entertainment) + '，占本月支出的 ' + (stats.expense ? Math.round(stats.entertainment / stats.expense * 100) : 0) + '%。'
      : '';
    var aaHtml = stats.aaCount > 0
      ? '垫付 ' + fmt(stats.aaAdvance) + '，待收回 ' + fmt(stats.aaPending) + '（' + stats.aaCount + ' 笔）。待收回部分不计入你的实际支出。'
      : '';
    var reminderCard = (entHtml || aaHtml)
      ? '<section class="card rev-seg">' +
          '<p class="rev-sub">娱乐与 AA 提醒</p>' +
          (entHtml ? '<p class="rev-line">' + esc(entHtml) + '</p>' : '') +
          (aaHtml ? '<p class="rev-line' + (entHtml ? ' rev-line-gap' : '') + '">' + esc(aaHtml) + '</p>' : '') +
        '</section>'
      : '';
    function pauseReportHtml(pauses) {
      var rows = pauses.map(function (p) {
        var st = p.status || '等待中';
        return '<div class="rev-row"><span>' + esc(pauseName(p)) +
          ' <span class="rev-pause-status">' + esc(st) + '</span></span><strong>' +
          (typeof p.price === 'number' ? fmt(p.price) : '未填价格') + '</strong></div>';
      }).join('');
      return '<p class="rev-line">' + esc(pauseReportText(pauses)) + '</p>' + rows;
    }

    return '<section class="card rev-seg">' +
        catsHtml +
      '</section>' +
      '<section class="card rev-seg">' +
        '<p class="rev-sub">与上月对比</p>' +
        '<p class="rev-compare">' + esc('支出' + compareText(stats.expense, prev.expense, '上月')) + '</p>' +
        '<p class="rev-compare">' + esc('收入' + compareText(stats.income, prev.income, '上月')) + '</p>' +
      '</section>' +
      reminderCard +
      '<section class="card rev-seg">' +
        '<p class="rev-sub">欲望暂停</p>' + pauseHtml +
      '</section>' +
      '<section class="card tone-sage chart-card">' +
        '<div class="card-head"><h2>近 6 个月消费趋势</h2></div>' +
        barChart(monthTrend(month)) +
      '</section>' +
      '<section class="card">' +
        '<div class="card-head"><h2>消费习惯反思</h2></div>' +
        (state.monthSavedAt ? '<p class="rev-saved-time">上次保存：' + esc(fmtSaved(state.monthSavedAt)) + '</p>' : '') +
        '<p class="reflect-intro">不评判自己，安静回看。</p>' +
        '<div class="rev-form rev-form-flat">' +
          '<div class="reflect-field"><label for="rev-q1"><i>1</i>这个月的必要支出，哪些是真的值得？</label>' +
            '<textarea id="rev-q1" class="rev-textarea" rows="3" data-rev-q1 placeholder="比如房租、吃饭、学习……写下让你觉得安心的那几笔。">' + esc(state.q1) + '</textarea></div>' +
          '<div class="reflect-field"><label for="rev-q2"><i>2</i>有哪些是可以避免的，或带着情绪花的？</label>' +
            '<textarea id="rev-q2" class="rev-textarea" rows="3" data-rev-q2 placeholder="不用责怪自己，看见就好。">' + esc(state.q2) + '</textarea></div>' +
          '<div class="reflect-field"><label for="rev-q3"><i>3</i>下一个周期想微调的一件小事</label>' +
            '<textarea id="rev-q3" class="rev-textarea" rows="3" data-rev-q3 placeholder="只挑一件最容易做到的。">' + esc(state.q3) + '</textarea></div>' +
          '<div class="rev-form-actions">' +
            '<button class="btn btn-primary" data-rev-save-month' + (state.savingMonth ? ' disabled' : '') + '>' + (state.savingMonth ? '保存中…' : '保存月度总结') + '</button>' +
            '<button class="btn btn-ghost" data-rev-copy-month>复制总结内容</button>' +
          '</div>' +
        '</div>' +
      '</section>';
  }

  function reportBodyHtml(content) {
    var lines = String(content || '').split('\n');
    return lines.map(function (line) {
      if (/^[一二三四]、/.test(line)) return '<h4 class="rev-sec">' + esc(line) + '</h4>';
      if (/^-{3,}$/.test(line.trim())) return '<div class="rev-sep"></div>';
      if (!line.trim()) return '<div class="rev-report-gap"></div>';
      return '<p class="rev-report-p">' + esc(line) + '</p>';
    }).join('');
  }

  function reportCard(month, stats, prev) {
    var reports = (D()._reviews || []).filter(function (r) {
      return !r.isExample && r.type === 'report' && r.month === month;
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

    var historyHtml;
    if (!reports.length) {
      historyHtml = '<p class="rev-empty">这个月还没有生成过报告。随时可以点上面的按钮生成，不需要等月底。</p>';
    } else {
      historyHtml = '<p class="rev-sub">已保存的报告（' + reports.length + ' 份，最新的在最上面）</p>' + reports.map(function (r, idx) {
        var dt = r.createdAt ? new Date(r.createdAt) : null;
        var time = dt ? (dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) + ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())) : '';
        return '<details class="rev-report"' + (idx === 0 ? ' open' : '') + '>' +
          '<summary class="rev-report-head">' +
            '<span class="rev-report-title">' + esc(r.title || (monthLabel(month) + '分析报告')) + '</span>' +
            '<span class="rev-report-time">' + esc(time) + '</span>' +
          '</summary>' +
          '<div class="rev-report-body">' + reportBodyHtml(r.content) + '</div>' +
          '<div class="rev-report-actions">' +
            '<button class="rev-small-btn" data-rev-copy-report="' + esc(r.id) + '">复制报告</button>' +
            '<button class="rev-small-btn" data-rev-copy-prompt="' + esc(r.id) + '">复制提示词模板</button>' +
          '</div>' +
        '</details>';
      }).join('');
    }

    return '<section class="card rev-report-card">' +
      '<div class="card-head"><h2>月度智能分析报告</h2></div>' +
      '<p class="rev-hint">完全本地生成，不联网、不上传。</p>' +
      '<button class="btn btn-primary btn-block rev-btn" data-rev-gen-report' + (state.generating ? ' disabled' : '') + '>' + (state.generating ? '生成中…' : '生成 ' + esc(monthLabel(month)) + ' 分析报告') + '</button>' +
      (state.reportMsg ? '<p class="form-error rev-report-msg">' + esc(state.reportMsg) + '</p>' : '') +
      historyHtml +
    '</section>';
  }

  Pages.review = function () {
    var month = state.month || D().currentMonth;
    var weeks = monthWeeks(month);
    if (!state.week) state.week = defaultWeek(month, weeks);
    var week = findWeek(weeks, state.week).value;
    state.week = week;
    syncDrafts(month, week);

    var stats = D().monthStats(month);
    var prev = D().monthStats(D().prevMonth(month));

    var body;
    if (state.tab === 'month') body = monthConclusionCard(month, stats) + donutCard(stats) + awarenessCard(stats) + monthCard(month, stats, prev) + checkCard() + shareCard(stats, month);
    else if (state.tab === 'report') body = reportCard(month, stats, prev);
    else body = weekCard(month, weeks, week) + awarenessCard(stats);

    return '<div class="review-page">' +
      '<div class="head-row">' +
        '<div class="page-head"><h1>消费复盘</h1><p>温柔回看，找到真正值得的花费</p></div>' +
        UI.monthPicker(month, 'data-rev-month', 'rev-select') +
      '</div>' +
      tabBar() +
      '<div class="rev-tab-body">' + body + '</div>' +
    '</div>';
  };

  // ---------- 保存与生成 ----------

  function currentMonth() {
    return state.month || D().currentMonth;
  }

  function saveWeek() {
    if (state.savingWeek) return;
    var month = currentMonth();
    var weeks = monthWeeks(month);
    var week = findWeek(weeks, state.week).value;
    var summary = (state.weekSummary || '').trim();
    var next = (state.weekNext || '').trim();
    if (!summary && !next) {
      UI.toast('先写一点本周总结或下周方向再保存吧');
      return;
    }
    var existing = D().findReview('week', month, week);
    var payload = {
      type: 'week',
      month: month,
      week: week,
      range: findWeek(weeks, week).label,
      summary: summary,
      next: next,
      updatedAt: Date.now()
    };
    state.savingWeek = true;
    UI.rerender();
    var op;
    if (existing) {
      payload.id = existing.id;
      op = Store.update('reviews', payload);
    } else {
      payload.createdAt = Date.now();
      op = Store.add('reviews', payload);
    }
    op.then(function () {
      state.savingWeek = false;
      state.weekSummary = summary;
      state.weekNext = next;
      state.weekSavedAt = Date.now();
      return D().reload().then(function () {
        UI.rerender();
        UI.toast('已保存本周复盘');
      }).catch(function (e) {
        UI.rerender();
        UI.toast('已保存，但刷新数据失败：' + (e && e.message ? e.message : '未知错误'));
      });
    }).catch(function (e) {
      state.savingWeek = false;
      UI.rerender();
      UI.toast('保存失败：' + (e && e.message ? e.message : '请重试'));
    });
  }

  function saveMonth() {
    if (state.savingMonth) return;
    var month = currentMonth();
    var q1 = (state.q1 || '').trim();
    var q2 = (state.q2 || '').trim();
    var q3 = (state.q3 || '').trim();
    if (!q1 && !q2 && !q3) {
      UI.toast('先写一点反思再保存吧');
      return;
    }
    var summary = q1 + (q2 ? '\n' + q2 : '');
    var next = q3;
    var existing = D().findReview('month', month);
    var payload = {
      type: 'month',
      month: month,
      summary: summary,
      next: next,
      q1: q1,
      q2: q2,
      q3: q3,
      checks: state.checks.slice(),
      updatedAt: Date.now()
    };
    state.savingMonth = true;
    UI.rerender();
    var op;
    if (existing) {
      payload.id = existing.id;
      op = Store.update('reviews', payload);
    } else {
      payload.createdAt = Date.now();
      op = Store.add('reviews', payload);
    }
    op.then(function () {
      state.savingMonth = false;
      state.monthSummary = summary;
      state.monthNext = next;
      state.q1 = q1;
      state.q2 = q2;
      state.q3 = q3;
      state.monthSavedAt = Date.now();
      return D().reload().then(function () {
        UI.rerender();
        UI.toast('已保存月度总结');
      }).catch(function (e) {
        UI.rerender();
        UI.toast('已保存，但刷新数据失败：' + (e && e.message ? e.message : '未知错误'));
      });
    }).catch(function (e) {
      state.savingMonth = false;
      UI.rerender();
      UI.toast('保存失败：' + (e && e.message ? e.message : '请重试'));
    });
  }

  function persistChecks(prev) {
    var month = currentMonth();
    var existing = D().findReview('month', month);
    var q1 = (state.q1 || '').trim();
    var q2 = (state.q2 || '').trim();
    var q3 = (state.q3 || '').trim();
    var payload = {
      type: 'month',
      month: month,
      summary: q1 + (q2 ? '\n' + q2 : ''),
      next: q3,
      q1: q1,
      q2: q2,
      q3: q3,
      checks: state.checks.slice(),
      updatedAt: Date.now()
    };
    state.savingChecks = true;
    var op;
    if (existing) {
      payload.id = existing.id;
      op = Store.update('reviews', payload);
    } else {
      payload.createdAt = Date.now();
      op = Store.add('reviews', payload);
    }
    op.then(function () {
      state.savingChecks = false;
      state.monthSavedAt = Date.now();
      return D().reload().then(function () {
        UI.rerender();
        UI.toast('已保存自我检查（' + checkedCount(state.checks) + '/7）');
      }).catch(function (e) {
        UI.rerender();
        UI.toast('已保存，但刷新数据失败：' + (e && e.message ? e.message : '未知错误'));
      });
    }).catch(function (e) {
      state.savingChecks = false;
      state.checks = prev;
      UI.rerender();
      UI.toast('保存失败：' + (e && e.message ? e.message : '请重试'));
    });
  }

  function generateReport() {
    if (state.generating) return;
    var month = currentMonth();
    var stats = D().monthStats(month);
    if (stats.count === 0) {
      state.reportMsg = '这个月还没有收支记录，先记几笔再生成报告吧。';
      UI.rerender();
      UI.toast('这个月还没有记录，暂时无法生成报告');
      return;
    }
    var prev = D().monthStats(D().prevMonth(month));
    var text;
    try {
      text = buildReport(stats, month, prev);
    } catch (e) {
      state.reportMsg = '生成失败：' + (e && e.message ? e.message : '未知错误');
      UI.rerender();
      UI.toast('生成报告失败');
      return;
    }
    state.generating = true;
    state.reportMsg = '';
    UI.rerender();
    Store.add('reviews', {
      type: 'report',
      month: month,
      title: monthLabel(month) + '分析报告',
      content: text,
      createdAt: Date.now()
    }).then(function () {
      state.generating = false;
      return D().reload().then(function () {
        UI.rerender();
        UI.toast('报告已生成并保存到本地');
      }).catch(function (e) {
        UI.rerender();
        UI.toast('报告已生成，但刷新列表失败：' + (e && e.message ? e.message : '未知错误'));
      });
    }).catch(function (e) {
      state.generating = false;
      state.reportMsg = '报告生成失败：' + (e && e.message ? e.message : '请重试') + '。本次没有保存任何内容。';
      UI.rerender();
      UI.toast('报告生成失败：' + (e && e.message ? e.message : '请重试'));
    });
  }

  function copyMonthSummary() {
    var month = currentMonth();
    var stats = D().monthStats(month);
    if (stats.count === 0 && !state.monthSummary && !state.monthNext) {
      UI.toast('这个月还没有内容可以复制');
      return;
    }
    var L = [];
    L.push('《' + monthLabel(month) + '月度总结》');
    L.push('收入：' + fmt(stats.income) + ' · 支出：' + fmt(stats.expense) + ' · 结余：' + fmt(stats.balance));
    var b = stats.budget;
    if (b.hasTotal) {
      L.push('预算：' + fmt(b.totalBudget) + '，已使用 ' + b.pct + '%' + (b.expense > b.totalBudget ? '，超出 ' + fmt(b.expense - b.totalBudget) : '，还剩 ' + fmt(b.remaining)));
    }
    if (stats.byCat.length) {
      L.push('分类占比：' + stats.byCat.map(function (c) { return c.name + ' ' + c.ratio + '%（' + fmt(c.amount) + '）'; }).join('；'));
    }
    if (stats.awareness) {
      var awLines = [];
      if (stats.awareness.necessary > 0) awLines.push('必要消费 ' + fmt(stats.awareness.necessary));
      if (stats.awareness.impulse > 0) awLines.push('冲动消费 ' + fmt(stats.awareness.impulse));
      if (stats.awareness.emotion > 0) awLines.push('情绪消费 ' + fmt(stats.awareness.emotion));
      if (awLines.length) L.push('消费觉察：' + awLines.join('、'));
    }
    L.push('本月总结：' + ((state.monthSummary || '').trim() || '（还没有填写）'));
    L.push('下月改进方向：' + ((state.monthNext || '').trim() || '（还没有填写）'));
    copyText(L.join('\n'), '已复制月度总结内容');
  }

  // ---------- 事件 ----------

  document.addEventListener('click', function (e) {
    var t;
    var tabBtn;
    if ((tabBtn = e.target.closest('[data-rev-tab]'))) {
      var tab = tabBtn.getAttribute('data-rev-tab');
      if (tab && tab !== state.tab) {
        state.tab = tab;
        state.reportMsg = '';
        UI.rerender();
      }
      return;
    }
    if (e.target.closest('[data-rev-save-week]')) { saveWeek(); return; }
    if (e.target.closest('[data-rev-save-month]')) { saveMonth(); return; }
    if (e.target.closest('[data-rev-gen-report]')) { generateReport(); return; }
    if (e.target.closest('[data-rev-copy-month]')) { copyMonthSummary(); return; }
    if (e.target.closest('[data-rev-save-share-img]')) { saveShareImage(); return; }
    if (e.target.closest('[data-rev-copy-share]')) { copyShareText(); return; }
    if (e.target.closest('[data-rev-open-share-img]')) { openShareOverlay(); return; }
    if (e.target.closest('[data-rev-share-overlay]')) {
      if (e.target.closest('[data-rev-share-overlay-copy]')) { copyShareText(); return; }
      if (e.target.closest('[data-rev-share-close]') || !e.target.closest('.share-img-overlay-panel')) {
        closeShareOverlay();
      }
      return;
    }
    if ((t = e.target.closest('[data-rev-copy-report]'))) {
      var id = t.getAttribute('data-rev-copy-report');
      var list = D()._reviews || [];
      for (var i = 0; i < list.length; i++) {
        if (String(list[i].id) === String(id)) {
          copyText(list[i].content || '', '已复制报告内容');
          return;
        }
      }
      UI.toast('复制失败：找不到这份报告');
      return;
    }
    if ((t = e.target.closest('[data-rev-copy-prompt]'))) {
      var pid = t.getAttribute('data-rev-copy-prompt');
      var plist = D()._reviews || [];
      for (var j = 0; j < plist.length; j++) {
        if (String(plist[j].id) === String(pid)) {
          var content = plist[j].content || '';
          var parts = content.split('---');
          if (parts.length >= 3) copyText(parts[1].trim(), '已复制提示词模板');
          else UI.toast('这份报告里没有找到提示词模板');
          return;
        }
      }
      UI.toast('复制失败：找不到这份报告');
      return;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-rev-week-summary]')) state.weekSummary = e.target.value;
    else if (e.target.matches('[data-rev-week-next]')) state.weekNext = e.target.value;
    else if (e.target.matches('[data-rev-q1]')) { state.q1 = e.target.value; state.monthSummary = state.q1 + (state.q2 ? '\n' + state.q2 : ''); }
    else if (e.target.matches('[data-rev-q2]')) { state.q2 = e.target.value; state.monthSummary = state.q1 + (state.q2 ? '\n' + state.q2 : ''); }
    else if (e.target.matches('[data-rev-q3]')) { state.q3 = e.target.value; state.monthNext = state.q3; }
    else if (e.target.matches('[data-rev-month-summary]')) state.monthSummary = e.target.value;
    else if (e.target.matches('[data-rev-month-next]')) state.monthNext = e.target.value;
  });

  document.addEventListener('change', function (e) {
    var pickedMonth = UI.monthPickerChange(e, 'data-rev-month');
    if (pickedMonth) {
      state.month = pickedMonth;
      state.week = null;
      state.weekKey = null;
      state.monthKey = null;
      state.reportMsg = '';
      UI.rerender();
      return;
    }
    if (e.target.matches('[data-rev-week]')) {
      state.week = e.target.value;
      state.weekKey = null;
      UI.rerender();
      return;
    }
    if (e.target.matches('[data-rev-check]')) {
      if (state.savingChecks) return;
      var idx = Number(e.target.getAttribute('data-rev-check'));
      if (isNaN(idx) || idx < 0 || idx > 6) return;
      var prev = state.checks.slice();
      state.checks[idx] = !!e.target.checked;
      UI.rerender();
      persistChecks(prev);
      return;
    }
    var opt = e.target.getAttribute && e.target.getAttribute('data-rev-share-opt');
    if (opt) {
      if (opt === 'amount') state.shareAmount = !!e.target.checked;
      else if (opt === 'cats') state.shareCats = !!e.target.checked;
      else if (opt === 'textonly') state.shareTextOnly = !!e.target.checked;
      UI.rerender();
    }
  });
})();
