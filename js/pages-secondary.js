(function () {
  var M = window.Data;
  var Pages = window.Pages = window.Pages || {};

  Pages.aboutMe = function () {
    return [
      UI.subHead('我在做的事', '我的金钱观，由我自己慢慢整理'),
      '<section class="card prose">' +
        '<p class="lead">十年后，我想拥有稳定幸福的生活，有爱的人，有自己的节奏。</p>' +
        '<p>金钱管理是这个目标里非常基础的一环。我存下的不只是钱，也是未来的选择权。</p>' +
        '<p>我不是要变成一个什么都舍不得买的人，而是要成为一个清楚自己为什么花钱的人。</p>' +
        '<p class="lead">先想清楚，再花钱。</p>' +
      '</section>',
      '<div class="brand-note">' +
        '<span class="brand-note-ico" aria-hidden="true">' + UI.brandLogo() + '</span>' +
        '<p>左边是当下花的钱，右边是慢慢长出来的未来。<strong>天平，就是先想清楚，再花钱。</strong></p>' +
      '</div>',
      '<section class="card about-change">' +
        '<h2>关于改变</h2>' +
        '<p class="about-change-sub">先看见，就已经走了一半</p>' +
        '<div class="about-change-body">' +
          '<p>改变不会一下子发生。</p>' +
          '<p>人会有惯性，也会有很累、想麻痹自己的时候。有时不是不知道，只是那一刻顾不上。所以这里不要求你立刻做到，也不因为一次反复就否定你。</p>' +
          '<p><strong class="about-change-em">前期最重要的，不是马上变自律，而是先看清自己</strong>：钱花在了哪里，为什么花，什么状态下最容易失去控制。</p>' +
          '<p class="about-change-key">意识到问题，就已经解决了 50%。</p>' +
          '<p>剩下的，是刻意练习，是一次次回来，是允许自己慢慢坚持。</p>' +
          '<p>这个软件前期不负责把你变成另一个人，只陪你认识自己、了解自己。<strong class="about-change-end">看清了，改变才有方向。</strong></p>' +
        '</div>' +
      '</section>'
    ].join('');
  };

  function reminderSettingsHtml() {
    var r = window.BudgetReminder ? window.BudgetReminder.getSettings() : { enabled: false, thresholds: [80, 100] };
    return '<section class="card" id="reminder-settings">' +
      '<div class="card-head"><h2>预算提醒</h2></div>' +
      '<label class="reminder-switch">' +
        '<input type="checkbox" id="reminder-enabled" data-reminder-enabled' + (r.enabled ? ' checked' : '') + '>' +
        '<span>开启预算提醒</span>' +
      '</label>' +
      '<p class="hint">仅在本机提醒，不联网、不发短信、不发微信。</p>' +
      '<div class="reminder-thresholds">' +
        '<label for="reminder-t1">第一次提醒（达到预算的 %）</label>' +
        '<input id="reminder-t1" type="number" inputmode="numeric" min="1" max="999" step="1" value="' + r.thresholds[0] + '" data-reminder-t1>' +
        '<label for="reminder-t2">第二次提醒（达到预算的 %）</label>' +
        '<input id="reminder-t2" type="number" inputmode="numeric" min="1" max="999" step="1" value="' + r.thresholds[1] + '" data-reminder-t2>' +
      '</div>' +
      '<p class="hint">默认 80% 和 100% 各提醒一次，可自行调整。</p>' +
      '<button type="button" class="btn btn-primary btn-block reminder-save" data-reminder-save>保存提醒设置</button>' +
    '</section>';
  }

  Pages.settings = function () {
    return [
      UI.subHead('设置与关于', '版本与说明'),
      reminderSettingsHtml(),
      '<section class="card">' +
        '<div class="card-head"><h2>关于应用</h2></div>' +
        '<div class="list-row"><span>应用名称</span><strong>我的金钱秩序</strong></div>' +
        '<div class="list-row"><span>当前版本</span><strong>1.2.2 · 纯本地版</strong></div>' +
        '<div class="list-row"><span>运行方式</span><strong>无需联网即可使用</strong></div>' +
        '<div class="list-row"><span>数据存储</span><strong>仅保存在本机</strong></div>' +
      '</section>',
      '<section class="card">' +
        '<div class="card-head"><h2>隐私说明</h2></div>' +
        '<p class="quote" style="margin-bottom:0">无需注册、不收集信息、不上传账目。清理应用数据或换设备可能丢失本地记录。</p>' +
      '</section>',
      '<p class="foot-note">所有数据仅保存在本机，可通过「数据管理」导出备份。</p>'
    ].join('');
  };

  document.addEventListener('click', function (e) {
    if (location.hash !== '#/settings') return;
    if (!e.target.closest('[data-reminder-save]')) return;
    var enabledEl = document.getElementById('reminder-enabled');
    var t1El = document.getElementById('reminder-t1');
    var t2El = document.getElementById('reminder-t2');
    var t1 = Number(t1El && t1El.value);
    var t2 = Number(t2El && t2El.value);
    if (!isFinite(t1) || !isFinite(t2) || Math.floor(t1) !== t1 || Math.floor(t2) !== t2) {
      UI.toast('提醒阈值请填写整数百分比');
      return;
    }
    if (t1 < 1 || t2 > 999 || t2 <= t1) {
      UI.toast('阈值需在 1% 到 999% 之间，且第二次提醒大于第一次');
      return;
    }
    if (!window.BudgetReminder) return;
    window.BudgetReminder.saveSettings(!!(enabledEl && enabledEl.checked), [t1, t2]).then(function () {
      UI.rerender();
      UI.toast('提醒设置已保存');
    }).catch(function (err) {
      UI.toast('保存失败：' + (err && err.message ? err.message : '请重试'));
    });
  });
})();
