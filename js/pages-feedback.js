(function () {
  var Pages = window.Pages = window.Pages || {};
  var DRAFT_KEY = 'mjo_feedback_draft';
  var VERSION = '0.1 · 第一阶段 UI';
  var TYPES = ['建议', '问题', '使用体验', '其他'];

  var state = { type: '建议', content: '', contact: '', generated: '' };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        state.type = TYPES.indexOf(d.type) >= 0 ? d.type : '建议';
        state.content = typeof d.content === 'string' ? d.content : '';
        state.contact = typeof d.contact === 'string' ? d.contact : '';
      }
    } catch (err) {}
  }

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ type: state.type, content: state.content, contact: state.contact }));
    } catch (err) {}
  }

  function buildText() {
    var lines = [
      '【我的金钱秩序 · 意见与反馈】',
      '类型：' + state.type,
      '版本：' + VERSION,
      '内容：' + state.content.trim()
    ];
    if (state.contact.trim()) lines.push('联系方式：' + state.contact.trim());
    return lines.join('\n');
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('copy failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }

  Pages.feedback = function () {
    var typeOpts = TYPES.map(function (t) {
      return '<option value="' + t + '"' + (t === state.type ? ' selected' : '') + '>' + t + '</option>';
    }).join('');

    return [
      UI.subHead('意见与反馈', '你的想法会让它变得更好'),
      '<section class="card">' +
        '<div class="feedback-contact"><strong>反馈发送方式</strong><span>当前为纯本地版本，不会自动上传反馈。填好内容后点下方生成并复制，然后把复制的内容发到邮箱：3807081431@qq.com</span></div>' +
        '<div class="form-field"><label>反馈类型</label><select class="field-select" data-feedback-field="type">' + typeOpts + '</select></div>' +
        '<div class="form-field"><label>反馈内容</label><textarea data-feedback-field="content" placeholder="遇到了什么，或者希望它变成什么样？">' + esc(state.content) + '</textarea></div>' +
        '<div class="form-field"><label>联系方式（选填）</label><input type="text" data-feedback-field="contact" value="' + esc(state.contact) + '" placeholder="邮箱 / 微信等，选填"></div>' +
        '<div class="list-row"><span>自动附带版本号</span><strong>' + VERSION + '</strong></div>' +
        '<button class="btn btn-primary btn-block" style="margin-top:14px" data-feedback-generate>生成反馈文本并复制</button>' +
        (state.generated
          ? '<div class="generated-box">' +
              '<div class="generated-title">已生成的反馈文本（也可以手动复制）</div>' +
              '<textarea class="generated-text" readonly rows="6">' + esc(state.generated) + '</textarea>' +
            '</div>'
          : '') +
      '</section>',
      '<p class="hint" style="text-align:center">草稿会自动保存在当前浏览器本地；刷新后可以继续填写。</p>'
    ].join('');
  };

  document.addEventListener('click', function (e) {
    if (location.hash !== '#/feedback') return;
    if (!e.target.closest('[data-feedback-generate]')) return;

    if (!state.content.trim()) {
      UI.toast('先写一点反馈内容');
      return;
    }

    saveDraft();
    var text = buildText();
    state.generated = text;
    copyText(text).then(function () {
      UI.toast('反馈文本已复制，草稿已保存在本地');
    }).catch(function () {
      UI.toast('复制失败，请在下方手动复制');
    });
    UI.rerender();
  });

  document.addEventListener('input', function (e) {
    if (location.hash !== '#/feedback') return;
    var f = e.target.getAttribute && e.target.getAttribute('data-feedback-field');
    if (!f) return;
    state[f] = e.target.value;
    saveDraft();
  });

  document.addEventListener('change', function (e) {
    if (location.hash !== '#/feedback') return;
    var f = e.target.getAttribute && e.target.getAttribute('data-feedback-field');
    if (f === 'type') {
      state.type = e.target.value;
      saveDraft();
    }
  });

  loadDraft();
})();
