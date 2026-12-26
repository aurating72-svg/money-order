(function () {
  var M = window.Data;
  var Pages = window.Pages = window.Pages || {};

  var GROUPS = [
    {
      title: '资金规划与愿望',
      primary: true,
      items: [
        { icon: '📒', bg: '#e6efe8', title: '预算管理', desc: '每月预算与分类额度', nav: '#/budget' },
        { icon: '🌱', bg: '#e7eef4', title: '资金规划', desc: '存钱目标与规划', nav: '#/plan' },
        { icon: '⏸️', bg: '#f1eaf5', title: '欲望暂停', desc: '想买之前，先停一停', nav: '#/pause' }
      ]
    },
    {
      title: '数据备份与恢复',
      items: [
        { icon: '🔒', bg: '#f3ecdd', title: '数据管理', desc: '导出、恢复与数据说明', nav: '#/data' }
      ]
    },
    {
      title: '意见反馈与产品介绍',
      items: [
        { icon: '💬', bg: '#f3ebe1', title: '意见与反馈', desc: '告诉我们你的想法', nav: '#/feedback' },
        { icon: '📖', bg: '#e8f0e8', title: '我在做的事', desc: '完整的产品初心与金钱观', nav: '#/about-me' },
        { icon: '⚙️', bg: '#edf1ed', title: '设置与关于', desc: '版本与说明', nav: '#/settings' }
      ]
    }
  ];

  var panel = null;

  function recordStats() {
    var recs = M._records || [];
    var dates = {};
    var earliest = '';
    recs.forEach(function (r) {
      if (!r.date) return;
      dates[r.date] = true;
      if (!earliest || r.date < earliest) earliest = r.date;
    });
    var month = M.currentMonth;
    var monthCount = recs.filter(function (r) {
      return r.month === month || String(r.date || '').slice(0, 7) === month;
    }).length;
    return { days: Object.keys(dates).length, earliest: earliest, total: recs.length, monthCount: monthCount };
  }

  Pages.profile = function () {
    var groupsHtml = GROUPS.map(function (g) {
      var items = g.items.map(function (item) {
        return '<button type="button" class="menu-item" data-nav="' + item.nav + '">' +
          '<span class="menu-ico" style="background:' + item.bg + '">' + item.icon + '</span>' +
          '<span class="menu-text"><strong>' + item.title + '</strong><span>' + item.desc + '</span></span>' +
          '<span class="menu-arrow">' + UI.icon('arrow') + '</span>' +
          '</button>';
      }).join('');
      return '<div class="profile-group">' +
        '<p class="profile-group-title">' + g.title + '</p>' +
        '<section class="card menu-card ' + (g.primary ? 'is-primary tone-sage' : 'is-quiet tone-beige') + '">' + items + '</section>' +
      '</div>';
    }).join('');

    var pauseCount = (M._pauses || []).length;
    var rs = recordStats();
    var detailHtml = panel === 'records'
      ? '<section class="profile-detail">' +
          '<div class="card-head"><h2>记录统计</h2><span class="hint" style="margin:0">来自本机真实记录</span></div>' +
          '<div class="profile-detail-row"><span>总记录天数</span><strong>' + rs.days + ' 天</strong></div>' +
          '<div class="profile-detail-row"><span>最早记录日期</span><strong>' + (rs.earliest || '暂无') + '</strong></div>' +
          '<div class="profile-detail-row"><span>总记录笔数</span><strong>' + rs.total + ' 笔</strong></div>' +
          '<div class="profile-detail-row"><span>本月记录笔数</span><strong>' + rs.monthCount + ' 笔</strong></div>' +
          '<div class="profile-detail-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav="#/records">去记录页</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-nav="#/review">去复盘页</button>' +
          '</div>' +
        '</section>'
      : '';

    return [
      '<div class="page-head"><h1>我的秩序</h1><p>清醒、从容、有选择权的金钱生活</p></div>',
      '<section class="profile-hero">' +
        '<h2><span>✅</span> 本地账本运行中</h2>' +
        '<p>只保存在这台设备，清理前记得先导出备份。</p>' +
      '</section>',
      '<div class="profile-stats">' +
        '<button type="button" class="profile-stat" data-profile-panel="records" aria-expanded="' + (panel === 'records' ? 'true' : 'false') + '">' +
          '<span>已坚持理性记录</span><strong>' + rs.days + '</strong><em>天</em>' +
          '<i class="profile-stat-go">' + (panel === 'records' ? '收起统计 ▲' : '查看统计 ▾') + '</i></button>' +
        '<button type="button" class="profile-stat" data-nav="#/pause">' +
          '<span>累计使用欲望暂停</span><strong>' + pauseCount + '</strong><em>次</em>' +
          '<i class="profile-stat-go">分类查看 ›</i></button>' +
      '</div>',
      detailHtml,
      groupsHtml,
      '<p class="foot-note">我的金钱秩序 · 数据仅保存在本机</p>'
    ].join('');
  };

  document.addEventListener('click', function (e) {
    if (location.hash !== '#/profile') return;
    if (!e.target.closest('[data-profile-panel]')) return;
    panel = panel === 'records' ? null : 'records';
    UI.rerender();
  });
})();
