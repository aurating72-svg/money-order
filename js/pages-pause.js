(function () {
  var Pages = window.Pages = window.Pages || {};

  var QUESTIONS = [
    { q: '我为什么突然想买它？', options: [
      { label: '真的喜欢它，或者真的想吃它', weight: 'buy', reason: '是真的喜欢，而不是被外界推着走。' },
      { label: '朋友买了，我也想拥有', weight: 'wait', reason: '更多是被身边的人影响，可以先放一放。' },
      { label: '刚好路过、刚好看到或者被推荐', weight: 'wait', reason: '更像是偶然遇到，而不是原本就想要。' },
      { label: '想奖励自己，让自己开心一点', weight: 'buy', reason: '奖励自己没有错，你清楚自己在为开心花钱。' },
      { label: '因为无聊、压力或情绪低落，想通过消费获得满足', weight: 'wait', reason: '此刻想买，可能是在照顾情绪，而不是真的需要它。' },
      { label: '其他原因', weight: 'neutral', reason: '原因还在半路上，可以再想一想。' }
    ] },
    { q: '如果没有外界影响，我还会想买吗？', options: [
      { label: '还是会想要', weight: 'buy', reason: '离开推荐和促销，你还是会想要它。' },
      { label: '不太确定', weight: 'neutral', reason: '还不太确定，那就让时间帮你确认。' },
      { label: '可能就不会了', weight: 'wait', reason: '如果没有外界影响，可能就不会买了。' }
    ] },
    { q: '我是真的需要，还是只是觉得自己应该拥有？', options: [
      { label: '真的需要', weight: 'buy', reason: '你很明确它是真的需要。' },
      { label: '两者都有一点', weight: 'neutral', reason: '需要和“应该拥有”各占一点，还没完全分清。' },
      { label: '只是觉得应该拥有', weight: 'wait', reason: '更多是觉得“应该拥有”，而不是真的需要。' }
    ] },
    { q: '我真正想获得的是什么？', options: [
      { label: '实用价值', weight: 'buy', reason: '你想要的偏向实用价值。' },
      { label: '心情的安慰', weight: 'neutral', reason: '你想要的是一份心情的安慰，不买它也可能有别的方式。' },
      { label: '别人的认同', weight: 'wait', reason: '如果主要为了别人的认同，先停一停可能更好。' },
      { label: '一时的新鲜感', weight: 'wait', reason: '新鲜感来得快，往往也去得快。' }
    ] },
    { q: '如果现在不买，我会怎么样？', options: [
      { label: '几乎没什么影响', weight: 'wait', reason: '现在不买几乎没什么影响，先放一放也不亏。' },
      { label: '有点遗憾，但能接受', weight: 'neutral', reason: '不买会有点遗憾，但你能接受。' },
      { label: '会一直惦记', weight: 'buy', reason: '不买会一直惦记，说明它在你这儿挺重要。' }
    ] },
    { q: '买完之后，我还会觉得值得吗？', options: [
      { label: '会，确实值得', weight: 'buy', reason: '你相信买完之后仍然值得。' },
      { label: '不确定', weight: 'neutral', reason: '还不确定买完之后会不会觉得值。' },
      { label: '大概不会', weight: 'wait', reason: '买完之后大概不会觉得值得，那可以再想想。' }
    ] }
  ];

  var WAIT_OPTIONS = [
    { value: '10m', label: '10 分钟', minutes: 10 },
    { value: '24h', label: '24 小时', minutes: 1440 },
    { value: '72h', label: '72 小时', minutes: 4320 }
  ];

  var STATUS_LIST = ['等待中', '已买', '不买', '再想想'];

  var state = {
    view: 'choose',
    currentId: null,
    error: '',
    saving: false,
    quiet: { name: '', price: '', reason: '', wait: '10m' },
    edit: { id: '', name: '', price: '', reason: '', waitMinutes: 10, error: '', saving: false },
    six: { step: 0, answers: [], notes: {} },
    resultForm: { name: '', price: '', waitMinutes: 10, error: '', saving: false, savedId: null }
  };
  var timerId = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatRemain(ms) {
    if (ms < 0) ms = 0;
    var totalMin = Math.ceil(ms / 60000);
    if (totalMin >= 60) {
      var h = Math.floor(totalMin / 60);
      var m = totalMin % 60;
      return '还有 ' + h + ' 小时' + (m ? ' ' + m + ' 分钟' : '');
    }
    var mins = Math.floor(ms / 60000);
    var secs = Math.floor((ms % 60000) / 1000);
    return '还有 ' + mins + ' 分 ' + secs + ' 秒';
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function formatTime(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function waitMinutesOf(p) {
    if (p && [10, 1440, 4320].indexOf(Number(p.waitMinutes)) !== -1) return Number(p.waitMinutes);
    if (p && p.wait === '24h') return 1440;
    if (p && p.wait === '72h') return 4320;
    return 10;
  }

  function waitLabelOf(p) {
    var wm = waitMinutesOf(p);
    for (var i = 0; i < WAIT_OPTIONS.length; i++) {
      if (WAIT_OPTIONS[i].minutes === wm) return WAIT_OPTIONS[i].label;
    }
    return WAIT_OPTIONS[0].label;
  }

  function statusOf(p) { return p && p.status ? p.status : '等待中'; }
  function deadlineOf(p) { return p.createdAt + waitMinutesOf(p) * 60000; }
  function displayName(p) { return (p.name && p.name.trim()) || '这个念头'; }

  function parsePrice(str) {
    var s = String(str == null ? '' : str).trim();
    if (s === '') return { ok: true, value: undefined };
    var n = Number(s);
    if (!isFinite(n)) return { ok: false, msg: '价格需要是数字' };
    if (n < 0) return { ok: false, msg: '价格不能为负' };
    return { ok: true, value: n };
  }

  function waitValueForMinutes(min) {
    for (var i = 0; i < WAIT_OPTIONS.length; i++) {
      if (WAIT_OPTIONS[i].minutes === min) return WAIT_OPTIONS[i].value;
    }
    return WAIT_OPTIONS[0].value;
  }

  function minutesForWaitValue(v) {
    for (var i = 0; i < WAIT_OPTIONS.length; i++) {
      if (WAIT_OPTIONS[i].value === v) return WAIT_OPTIONS[i].minutes;
    }
    return 10;
  }

  function allPauses() {
    var list = (window.Data && window.Data._pauses) || [];
    return list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  function findPause(id) {
    var list = (window.Data && window.Data._pauses) || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function pendingText(p) {
    if (statusOf(p) !== '等待中') return '';
    var remain = deadlineOf(p) - Date.now();
    if (remain <= 0) return '时间到了，可以回来做个决定';
    return formatRemain(remain);
  }

  function tick() {
    if (location.hash !== '#/pause') { clearInterval(timerId); timerId = null; return; }
    var nodes = document.querySelectorAll('[data-pause-deadline]');
    var expiredWait = false;
    for (var i = 0; i < nodes.length; i++) {
      var dl = Number(nodes[i].getAttribute('data-pause-deadline'));
      var remain = dl - Date.now();
      if (remain <= 0) {
        nodes[i].textContent = '时间到了，可以回来做个决定';
        var countRow = nodes[i].closest ? nodes[i].closest('.pause-count') : null;
        if (countRow) countRow.classList.add('is-due');
        if (state.view === 'quietWait') expiredWait = true;
      } else {
        nodes[i].textContent = formatRemain(remain);
      }
    }
    if (expiredWait) {
      clearInterval(timerId);
      timerId = null;
      UI.rerender();
    }
  }

  function startTimer() {
    clearInterval(timerId);
    timerId = setInterval(tick, 1000);
  }

  function reloadAndRender() {
    return window.Data.reload().then(function () { UI.rerender(); });
  }

  function chooseHtml() {
    var list = allPauses();
    var counts = { '等待中': 0, '已买': 0, '不买': 0, '再想想': 0 };
    list.forEach(function (p) {
      var s = statusOf(p);
      counts[STATUS_LIST.indexOf(s) >= 0 ? s : '等待中'] += 1;
    });
    var countsHtml = '<section class="card pause-counts-card">' +
      '<div class="card-head"><h2>欲望暂停分类</h2><span class="mock-tag">共 ' + list.length + ' 条</span></div>' +
      '<div class="pause-counts">' + STATUS_LIST.map(function (s) {
        var label = s === '等待中' ? '待决定' : s;
        return '<div class="pause-count-cell' + (s === '等待中' ? ' is-wait' : '') + '">' +
          '<span>' + label + '</span><strong>' + counts[s] + '</strong></div>';
      }).join('') + '</div>' +
    '</section>';

    var rows = list.length ? list.map(function (p) {
      var st = statusOf(p);
      var priceHtml = typeof p.price === 'number' ? '<span class="pause-price">¥' + esc(p.price) + '</span>' : '';
      var meta = '创建于 ' + formatTime(p.createdAt);
      if (st === '等待中') meta += ' · 等待 ' + waitLabelOf(p);
      if (p.decidedAt && st !== '等待中') meta += ' · 已决定 ' + formatTime(p.decidedAt);
      var due = st === '等待中' && deadlineOf(p) - Date.now() <= 0;
      var countdown = st === '等待中'
        ? '<div class="pause-count' + (due ? ' is-due' : '') + '">等待中 · <span data-pause-deadline="' + deadlineOf(p) + '">' + esc(pendingText(p)) + '</span></div>'
        : '<div class="pause-count pause-decided">状态：' + esc(st) + '</div>';
      var options = STATUS_LIST.map(function (s) {
        return '<option value="' + s + '"' + (s === st ? ' selected' : '') + '>' + s + '</option>';
      }).join('');
      return '<div class="pause-item">' +
        '<div class="pause-main">' +
          '<div class="pause-title">' + esc(displayName(p)) + priceHtml + '</div>' +
          (p.reason ? '<div class="pause-reason">' + esc(p.reason) + '</div>' : '') +
          countdown +
          '<div class="pause-meta">' + esc(meta) + '</div>' +
        '</div>' +
        '<div class="pause-ops">' +
          '<select class="pause-status" data-pause-status="' + esc(p.id) + '" aria-label="修改状态">' + options + '</select>' +
          '<div class="pause-btns">' +
            '<button type="button" class="pause-mini" data-pause-open="' + esc(p.id) + '">查看</button>' +
            '<button type="button" class="pause-mini" data-pause-edit="' + esc(p.id) + '">修改</button>' +
            '<button type="button" class="pause-mini danger" data-pause-del="' + esc(p.id) + '">删除</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('') : '<p class="pause-empty">还没有记录。想买的时候，可以先写下来，给冲动一点时间。</p>';

    return [
      '<div class="mode-grid">' +
        '<button class="mode-card" data-pause-mode="quiet"><strong>先等一等</strong><span>已经想清楚，只是再冷静一下</span></button>' +
        '<button class="mode-card" data-pause-mode="six"><strong>帮我问六个问题</strong><span>还有点纠结，让问题帮你理清</span></button>' +
      '</div>',
      '<p class="mode-hint">不确定怎么选？已经比较清楚、只是差一点时间，选「先等一等」；还有点模糊、纠结、想理清要不要买，选「帮我问六个问题」。</p>',
      '<section class="card core-card tone-sage">' +
        '<p class="core-line">不要为了抓住机会，而放弃思考的权利。</p>' +
        '<p class="core-sub">商家可以制造稀缺感，但你不必配合它的紧迫感。</p>' +
        '<p class="core-sub">真正适合你的消费，不应该建立在恐惧错过的基础上。</p>' +
        '<p class="core-sub">错过一次促销，损失的只是一点优惠；因为冲动买下不需要的东西，损失的是真金白银，还有你原本可以拥有的选择权。</p>' +
      '</section>',
      countsHtml,
      '<section class="card pause-list-card">' +
        '<div class="card-head"><h2>待决定清单与回顾</h2><span class="mock-tag">本地保存</span></div>' +
        rows +
      '</section>'
    ].join('');
  }

  function quietHtml() {
    var q = state.quiet;
    var waits = WAIT_OPTIONS.map(function (w) {
      return '<button class="wait-opt' + (q.wait === w.value ? ' active' : '') + '" data-pause-wait="' + w.value + '">' + w.label + '</button>';
    }).join('');

    return [
      '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
      '<section class="card">' +
        '<div class="card-head"><h2>我想自己静一静</h2></div>' +
        '<p class="quote">不用答题，也不用想好答案。写下想买的东西，选一个等待时长就好。</p>' +
        (state.error ? '<p class="form-error">' + esc(state.error) + '</p>' : '') +
        '<div class="form-field"><label>想买的东西（可不填）</label><input type="text" data-pause-field="name" value="' + esc(q.name) + '" placeholder="例如：一件外套"></div>' +
        '<div class="form-field"><label>大概多少钱（可不填）</label><input type="text" inputmode="decimal" data-pause-field="price" value="' + esc(q.price) + '" placeholder="例如：199"></div>' +
        '<div class="form-field"><label>为什么想买（选填，不想写也可以）</label><textarea data-pause-field="reason" placeholder="此刻的念头，写一句就好">' + esc(q.reason) + '</textarea></div>' +
        '<div class="form-field"><label>等待时长</label><div class="wait-opts">' + waits + '</div></div>' +
        '<button class="btn btn-primary btn-block" data-pause-quiet-start' + (state.saving ? ' disabled' : '') + '>' + (state.saving ? '保存中…' : '开始等待') + '</button>' +
        '<p class="hint">到时间只会轻轻提醒你，不会替你决定买或不买。</p>' +
      '</section>'
    ].join('');
  }

  function answersHtml(p) {
    if (!p.answers || !p.answers.length) return '';
    return '<div class="pause-answers"><div class="pause-answers-title">六问答案与补充</div>' +
      p.answers.map(function (a) {
        return '<div class="pause-answer">' +
          '<div class="trigger-q">第 ' + (Number(a.step) + 1) + ' 题 · ' + esc(a.label) + '</div>' +
          (a.note ? '<div class="trigger-note">你写下的：' + esc(a.note) + '</div>' : '') +
        '</div>';
      }).join('') + '</div>';
  }

  function decideButtonsHtml(id) {
    return '<div class="pause-decide-row">' +
      STATUS_LIST.filter(function (s) { return s !== '等待中'; }).map(function (s) {
        return '<button type="button" class="pause-decide-btn" data-pause-decide="' + s + '" data-pause-id="' + esc(id) + '">' + s + '</button>';
      }).join('') +
    '</div>';
  }

  function quietWaitHtml() {
    var p = findPause(state.currentId);
    if (!p) {
      state.view = 'choose';
      return chooseHtml();
    }
    var st = statusOf(p);
    var deadline = deadlineOf(p);
    var title = esc(displayName(p)) + (typeof p.price === 'number' ? ' · ¥' + esc(p.price) : '');

    if (st === '等待中' && deadline - Date.now() > 0) {
      return [
        '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
        '<section class="card wait-card">' +
          '<p class="wait-label">正在等待 · ' + title + '（' + waitLabelOf(p) + '）</p>' +
          '<div class="wait-remain" data-pause-deadline="' + deadline + '">' + formatRemain(deadline - Date.now()) + '</div>' +
          '<p class="hint" style="text-align:center">到时间会轻轻提醒你，不会替你决定。</p>' +
        '</section>',
        '<section class="card">' +
          (p.reason ? '<p class="quote">' + esc(p.reason) + '</p>' : '') +
          '<p class="quote" style="margin-bottom:0">等待不是惩罚，也不是禁止。只是把决定的时间往后挪一点点，看看那时的自己还想要吗。</p>' +
          '<p class="hint">记录已保存在本机。刷新页面后仍可在待决定清单中看到它。</p>' +
        '</section>'
      ].join('');
    }

    var isTimeUp = st === '等待中';
    var headCard = isTimeUp
      ? '<section class="card core-card is-timeup">' +
          '<p class="core-line">时间到了。</p>' +
          '<p class="core-sub">不用急着决定。想买就买，不想买也没关系——买或者不买，决定权都在你。</p>' +
        '</section>'
      : '<section class="card core-card">' +
          '<p class="core-line">你的决定：' + esc(st) + '</p>' +
          '<p class="core-sub">买或者不买，决定权都在你。随时可以回来改主意。</p>' +
        '</section>';

    return [
      '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
      headCard,
      '<section class="card">' +
        '<div class="card-head"><h2>' + title + '</h2><span class="mock-tag">' + esc(st === '等待中' ? '已到时间' : st) + '</span></div>' +
        (p.reason ? '<p class="quote">' + esc(p.reason) + '</p>' : '') +
        '<p class="hint">等待时长：' + esc(waitLabelOf(p)) + ' · 创建于 ' + esc(formatTime(p.createdAt)) +
          (p.decidedAt ? ' · 决定时间 ' + esc(formatTime(p.decidedAt)) : '') + '</p>' +
        answersHtml(p) +
        decideButtonsHtml(p.id) +
        '<p class="hint">买或者不买，都由你决定。</p>' +
      '</section>',
      '<button class="btn btn-ghost btn-block" data-pause-edit="' + esc(p.id) + '">修改这条记录</button>' +
      '<button class="btn btn-ghost btn-block" style="margin-top:10px" data-pause-home>回到入口</button>'
    ].join('');
  }

  function sixHtml() {
    var step = state.six.step;
    var item = QUESTIONS[step];
    var total = QUESTIONS.length;
    var num = ('0' + (step + 1)).slice(-2);
    var dots = QUESTIONS.map(function (_, i) {
      var cls = i < step ? 'done' : (i === step ? 'now' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    var opts = item.options.map(function (o, i) {
      return '<button class="option-btn" data-pause-option="' + i + '">' + o.label + '</button>';
    }).join('');
    var noteValue = esc((state.six.notes && state.six.notes[step]) || '');

    return [
      '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
      '<section class="card quiz-card">' +
        '<div class="quiz-top"><span class="quiz-step">' + num + ' / 0' + total + '</span><span class="quiz-dots">' + dots + '</span></div>' +
        '<h2 class="quiz-q">' + item.q + '</h2>' +
        '<div class="form-field quiz-note"><label>想再多写一句（可填）</label><input type="text" data-pause-note value="' + noteValue + '" placeholder="不想写可以直接选下面"></div>' +
        '<div class="quiz-options">' + opts + '</div>' +
        (step > 0 ? '<button class="link-btn" data-pause-prev>← 上一题</button>' : '') +
        '<p class="hint">没有标准答案，选最接近此刻感受的一项就好。</p>' +
      '</section>'
    ].join('');
  }

  function triggerList(list, title) {
    if (!list.length) return '';
    return '<div class="trigger-group"><div class="trigger-title">' + title + '</div>' +
      list.map(function (a) {
        return '<div class="trigger-item">' +
          '<div class="trigger-q">第 ' + (a.step + 1) + ' 题 · ' + esc(a.label) + '</div>' +
          '<div class="trigger-reason">' + a.reason + '</div>' +
          (a.note ? '<div class="trigger-note">你写下的：' + esc(a.note) + '</div>' : '') +
        '</div>';
      }).join('') +
      '</div>';
  }

  function resultData() {
    var answers = state.six.answers;
    var waits = answers.filter(function (a) { return a.weight === 'wait'; });
    var buys = answers.filter(function (a) { return a.weight === 'buy'; });

    if (waits.length > buys.length) {
      return { type: 'wait', title: '建议再等等', sub: '不是不让你买，只是现在先放一放，也许会更清楚。', waits: waits, buys: buys };
    }
    if (buys.length > waits.length) {
      return { type: 'buy', title: '可以考虑买', sub: '从你的回答看，这笔钱花得比较清楚，买下也安心。', waits: waits, buys: buys };
    }
    return { type: 'self', title: '你自己决定', sub: '没有哪一边明显占上风，这次把选择交回你手里。', waits: waits, buys: buys };
  }

  function resultHtml() {
    var r = resultData();
    var triggers;
    var rf = state.resultForm;

    if (r.type === 'wait') {
      triggers = triggerList(r.waits, '这些回答让我建议再等等');
    } else if (r.type === 'buy') {
      triggers = triggerList(r.buys, '这些回答支持你可以考虑买');
    } else {
      triggers = triggerList(r.waits, '让你想再等等的回答') + triggerList(r.buys, '支持可以考虑买的回答');
      if (!triggers) triggers = '<p class="hint">这次没有明显的倾向，把决定交给你自己。</p>';
    }

    var waits = WAIT_OPTIONS.map(function (w) {
      return '<button type="button" class="wait-opt' + (rf.waitMinutes === w.minutes ? ' active' : '') + '" data-pause-result-wait="' + w.minutes + '">' + w.label + '</button>';
    }).join('');

    var recordCard = '<section class="card">' +
      '<div class="card-head"><h2>记录这次思考</h2></div>' +
      (rf.error ? '<p class="form-error">' + esc(rf.error) + '</p>' : '') +
      '<div class="form-field"><label>想买的东西（可不填）</label><input type="text" data-pause-result-field="name" value="' + esc(rf.name) + '" placeholder="例如：一件外套"></div>' +
      '<div class="form-field"><label>大概多少钱（可不填）</label><input type="text" inputmode="decimal" data-pause-result-field="price" value="' + esc(rf.price) + '" placeholder="例如：199"></div>' +
      '<div class="form-field"><label>等待时长</label><div class="wait-opts">' + waits + '</div></div>' +
      (rf.savedId
        ? '<p class="hint">已记录，可在待决定清单中查看和修改。</p><button type="button" class="btn btn-ghost btn-block" data-pause-home>回到入口查看清单</button>'
        : '<button type="button" class="btn btn-primary btn-block" data-pause-record' + (rf.saving ? ' disabled' : '') + '>' + (rf.saving ? '保存中…' : '记录这次思考') + '</button>') +
    '</section>';

    return [
      '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
      '<section class="card result-card">' +
        '<p class="result-kicker">六问结果</p>' +
        '<h2 class="result-title">' + r.title + '</h2>' +
        '<p class="result-sub">' + r.sub + '</p>' +
      '</section>',
      '<section class="card">' + triggers + '</section>',
      '<section class="card core-card">' +
        '<p class="core-sub" style="margin:0">买或者不买，决定权都在你。我们只负责帮你把模糊的冲动，变成看得见的理由。</p>' +
      '</section>',
      recordCard,
      '<button class="btn btn-ghost btn-block" data-pause-restart>再回答一次</button>',
      '<button class="btn btn-ghost btn-block" style="margin-top:10px" data-pause-home>回到入口</button>'
    ].join('');
  }

  function editHtml() {
    var e = state.edit;
    var waitVal = waitValueForMinutes(e.waitMinutes);
    var waits = WAIT_OPTIONS.map(function (w) {
      return '<button type="button" class="wait-opt' + (waitVal === w.value ? ' active' : '') + '" data-pause-edit-wait="' + w.minutes + '">' + w.label + '</button>';
    }).join('');

    return [
      '<div class="sub-back"><button class="link-btn" data-pause-home>← 回到暂停入口</button></div>',
      '<section class="card">' +
        '<div class="card-head"><h2>修改欲望暂停记录</h2></div>' +
        (e.error ? '<p class="form-error">' + esc(e.error) + '</p>' : '') +
        '<div class="form-field"><label>想买的东西（可不填）</label><input type="text" data-pause-edit-field="name" value="' + esc(e.name) + '"></div>' +
        '<div class="form-field"><label>大概多少钱（可不填）</label><input type="text" inputmode="decimal" data-pause-edit-field="price" value="' + esc(e.price) + '"></div>' +
        '<div class="form-field"><label>为什么想买（选填）</label><textarea data-pause-edit-field="reason">' + esc(e.reason) + '</textarea></div>' +
        '<div class="form-field"><label>等待时长</label><div class="wait-opts">' + waits + '</div></div>' +
        '<div class="form-actions">' +
          '<button type="button" class="btn btn-ghost" data-pause-home>取消</button>' +
          '<button type="button" class="btn btn-primary" data-pause-save-edit' + (e.saving ? ' disabled' : '') + '>' + (e.saving ? '保存中…' : '保存修改') + '</button>' +
        '</div>' +
      '</section>'
    ].join('');
  }

  Pages.pause = function () {
    clearInterval(timerId);
    timerId = null;

    var body;
    if (state.view === 'quiet') body = quietHtml();
    else if (state.view === 'quietWait') body = quietWaitHtml();
    else if (state.view === 'six') body = sixHtml();
    else if (state.view === 'result') body = resultHtml();
    else if (state.view === 'edit') body = editHtml();
    else body = chooseHtml();

    return UI.subHead('欲望暂停', '不是禁止购买，而是给冲动一点时间') + body;
  };

  var _origPause = Pages.pause;
  Pages.pause = function () {
    var html = _origPause();
    if (html.indexOf('data-pause-deadline') !== -1) startTimer();
    return html;
  };

  function openEdit(id) {
    var p = findPause(id);
    if (!p) { UI.toast('记录不存在'); return; }
    state.edit = {
      id: String(p.id),
      name: p.name || '',
      price: typeof p.price === 'number' ? String(p.price) : '',
      reason: p.reason || '',
      waitMinutes: waitMinutesOf(p),
      error: '',
      saving: false
    };
    state.view = 'edit';
    UI.rerender();
  }

  function setStatus(id, status) {
    var p = findPause(id);
    if (!p) { UI.toast('记录不存在'); return; }
    if (STATUS_LIST.indexOf(status) === -1) { UI.toast('状态不正确'); return; }
    var payload = {};
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) payload[k] = p[k];
    payload.status = status;
    if (status === '等待中') delete payload.decidedAt;
    else payload.decidedAt = Date.now();
    window.Store.update('pauses', payload).then(function () {
      return reloadAndRender().then(function () { UI.toast(status === '等待中' ? '已恢复为等待中' : '已记录：' + status); },
        function () { UI.toast('已保存，但刷新列表失败，请刷新页面查看'); });
    }).catch(function (err) {
      UI.toast('保存失败：' + ((err && err.message) || '未知错误'));
    });
  }

  document.addEventListener('click', function (e) {
    if (location.hash !== '#/pause') return;

    var mode = e.target.closest('[data-pause-mode]');
    if (mode) {
      var m = mode.getAttribute('data-pause-mode');
      state.view = m;
      state.error = '';
      if (m === 'six') {
        state.six = { step: 0, answers: [], notes: {} };
        state.resultForm = { name: '', price: '', waitMinutes: 10, error: '', saving: false, savedId: null };
      }
      if (m === 'quiet') state.saving = false;
      UI.rerender();
      return;
    }

    if (e.target.closest('[data-pause-home]')) {
      state.view = 'choose';
      state.error = '';
      state.saving = false;
      UI.rerender();
      return;
    }

    var wopt = e.target.closest('[data-pause-wait]');
    if (wopt) {
      state.quiet.wait = wopt.getAttribute('data-pause-wait');
      UI.rerender();
      return;
    }

    var openBtn = e.target.closest('[data-pause-open]');
    if (openBtn) {
      state.currentId = openBtn.getAttribute('data-pause-open');
      state.view = 'quietWait';
      UI.rerender();
      return;
    }

    var editBtn = e.target.closest('[data-pause-edit]');
    if (editBtn) {
      openEdit(editBtn.getAttribute('data-pause-edit'));
      return;
    }

    var delBtn = e.target.closest('[data-pause-del]');
    if (delBtn) {
      var delId = delBtn.getAttribute('data-pause-del');
      var target = findPause(delId);
      if (!target) { UI.toast('记录不存在'); return; }
      var msg = '确定删除「' + displayName(target) + (typeof target.price === 'number' ? ' · ¥' + target.price : '') + '」这条暂停记录吗？删除后无法恢复。';
      UI.confirm(msg, function () {
        window.Store.remove('pauses', target.id).then(function () {
          return reloadAndRender().then(function () {
            if (state.view === 'quietWait' && String(state.currentId) === String(delId)) state.view = 'choose';
            UI.rerender();
            UI.toast('已删除');
          }, function () { UI.toast('已删除，但刷新列表失败，请刷新页面查看'); });
        }).catch(function (err) {
          UI.toast('删除失败：' + ((err && err.message) || '未知错误'));
        });
      });
      return;
    }

    var decBtn = e.target.closest('[data-pause-decide]');
    if (decBtn) {
      setStatus(decBtn.getAttribute('data-pause-id'), decBtn.getAttribute('data-pause-decide'));
      return;
    }

    if (e.target.closest('[data-pause-quiet-start]')) {
      if (state.saving) return;
      var q = state.quiet;
      var pr = parsePrice(q.price);
      if (!pr.ok) { state.error = pr.msg; UI.toast(pr.msg); UI.rerender(); return; }
      var payload = {
        name: q.name.trim(),
        reason: q.reason.trim(),
        waitMinutes: minutesForWaitValue(q.wait),
        createdAt: Date.now(),
        status: '等待中',
        source: 'quiet'
      };
      if (pr.value !== undefined) payload.price = pr.value;
      state.saving = true;
      state.error = '';
      UI.rerender();
      window.Store.add('pauses', payload).then(function (saved) {
        state.saving = false;
        state.currentId = saved.id;
        state.quiet = { name: '', price: '', reason: '', wait: '10m' };
        return window.Data.reload().then(function () {
          state.view = 'quietWait';
          UI.rerender();
          UI.toast('已保存，开始等待');
        }, function () {
          UI.toast('已保存，但刷新数据失败，请刷新页面查看');
        });
      }).catch(function (err) {
        state.saving = false;
        var m2 = (err && err.message) || '未知错误';
        state.error = '保存失败：' + m2;
        UI.toast('保存失败：' + m2);
        UI.rerender();
      });
      return;
    }

    if (e.target.closest('[data-pause-prev]')) {
      if (state.six.step > 0) {
        state.six.step -= 1;
        state.six.answers.pop();
        UI.rerender();
      }
      return;
    }

    var optBtn = e.target.closest('[data-pause-option]');
    if (optBtn) {
      var idx = parseInt(optBtn.getAttribute('data-pause-option'), 10);
      var step = state.six.step;
      var o = QUESTIONS[step].options[idx];
      state.six.answers[step] = { step: step, label: o.label, weight: o.weight, reason: o.reason, note: ((state.six.notes || {})[step] || '').trim() };
      state.six.answers = state.six.answers.slice(0, step + 1);
      if (step + 1 >= QUESTIONS.length) {
        state.resultForm = { name: '', price: '', waitMinutes: 10, error: '', saving: false, savedId: null };
        state.view = 'result';
      } else state.six.step = step + 1;
      UI.rerender();
      return;
    }

    var rw = e.target.closest('[data-pause-result-wait]');
    if (rw) {
      state.resultForm.waitMinutes = Number(rw.getAttribute('data-pause-result-wait'));
      UI.rerender();
      return;
    }

    if (e.target.closest('[data-pause-record]')) {
      var rf = state.resultForm;
      if (rf.saving || rf.savedId) return;
      var rp = parsePrice(rf.price);
      if (!rp.ok) { rf.error = rp.msg; UI.toast(rp.msg); UI.rerender(); return; }
      var rpayload = {
        name: rf.name.trim() || '六问思考',
        reason: '',
        waitMinutes: rf.waitMinutes,
        createdAt: Date.now(),
        status: '等待中',
        source: 'six',
        answers: state.six.answers.map(function (a) {
          return { step: a.step, label: a.label, weight: a.weight, reason: a.reason, note: a.note || '' };
        })
      };
      if (rp.value !== undefined) rpayload.price = rp.value;
      rf.saving = true;
      rf.error = '';
      UI.rerender();
      window.Store.add('pauses', rpayload).then(function (saved) {
        rf.saving = false;
        rf.savedId = saved.id;
        return window.Data.reload().then(function () {
          UI.rerender();
          UI.toast('已记录这次思考');
        }, function () {
          UI.rerender();
          UI.toast('已保存，但刷新数据失败，请刷新页面查看');
        });
      }).catch(function (err) {
        rf.saving = false;
        var m3 = (err && err.message) || '未知错误';
        rf.error = '保存失败：' + m3;
        UI.toast('保存失败：' + m3);
        UI.rerender();
      });
      return;
    }

    if (e.target.closest('[data-pause-restart]')) {
      state.six = { step: 0, answers: [], notes: {} };
      state.resultForm = { name: '', price: '', waitMinutes: 10, error: '', saving: false, savedId: null };
      state.view = 'six';
      UI.rerender();
      return;
    }

    var ew = e.target.closest('[data-pause-edit-wait]');
    if (ew) {
      state.edit.waitMinutes = Number(ew.getAttribute('data-pause-edit-wait'));
      UI.rerender();
      return;
    }

    if (e.target.closest('[data-pause-save-edit]')) {
      var ed = state.edit;
      if (ed.saving) return;
      var ep = parsePrice(ed.price);
      if (!ep.ok) { ed.error = ep.msg; UI.toast(ep.msg); UI.rerender(); return; }
      var existing = findPause(ed.id);
      if (!existing) { state.view = 'choose'; UI.toast('记录不存在'); UI.rerender(); return; }
      var upayload = {};
      for (var k2 in existing) if (Object.prototype.hasOwnProperty.call(existing, k2)) upayload[k2] = existing[k2];
      upayload.name = ed.name.trim();
      upayload.reason = ed.reason.trim();
      upayload.waitMinutes = ed.waitMinutes;
      if (ep.value === undefined) delete upayload.price;
      else upayload.price = ep.value;
      ed.saving = true;
      ed.error = '';
      UI.rerender();
      window.Store.update('pauses', upayload).then(function () {
        ed.saving = false;
        return reloadAndRender().then(function () {
          state.view = 'choose';
          UI.rerender();
          UI.toast('已修改');
        }, function () {
          state.view = 'choose';
          UI.rerender();
          UI.toast('已保存，但刷新列表失败，请刷新页面查看');
        });
      }).catch(function (err) {
        ed.saving = false;
        var m4 = (err && err.message) || '未知错误';
        ed.error = '保存失败：' + m4;
        UI.toast('保存失败：' + m4);
        UI.rerender();
      });
    }
  });

  document.addEventListener('input', function (e) {
    if (location.hash !== '#/pause') return;
    if (e.target.matches && e.target.matches('[data-pause-note]')) {
      state.six.notes[state.six.step] = e.target.value;
      return;
    }
    var f = e.target.getAttribute && e.target.getAttribute('data-pause-field');
    if (f) { state.quiet[f] = e.target.value; return; }
    var rff = e.target.getAttribute && e.target.getAttribute('data-pause-result-field');
    if (rff) { state.resultForm[rff] = e.target.value; return; }
    var eff = e.target.getAttribute && e.target.getAttribute('data-pause-edit-field');
    if (eff) { state.edit[eff] = e.target.value; }
  });

  document.addEventListener('change', function (e) {
    if (location.hash !== '#/pause') return;
    var sel = e.target.closest && e.target.closest('[data-pause-status]');
    if (sel) {
      setStatus(sel.getAttribute('data-pause-status'), sel.value);
    }
  });
})();
