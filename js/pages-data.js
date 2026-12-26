(function () {
  var Pages = window.Pages = window.Pages || {};
  var POINTS_KEY = 'money-order-restore-points-v1';
  var POINTS_LIMIT = 5;

  var state = {
    preview: null,
    error: '',
    busy: false,
    lastBackupAt: undefined,
    metaLoading: false,
    exportJsonText: '',
    exportCsvText: '',
    pasteText: '',
    pickMonth: ''
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function errMsg(err, fallback) {
    return (err && err.message) || fallback || '未知错误';
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function fmtTime(ts) {
    if (typeof ts !== 'number' || !isFinite(ts)) return '';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtFullTime(ts) {
    if (typeof ts !== 'number' || !isFinite(ts)) return '';
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function monthLabel(value) {
    var p = String(value || '').split('-');
    if (p.length < 2) return value || '';
    return p[0] + '年' + Number(p[1]) + '月';
  }

  function countsOf(data) {
    var c = {};
    ['records', 'categories', 'budgets', 'goals', 'pauses', 'reviews'].forEach(function (k) {
      c[k] = Array.isArray(data && data[k]) ? data[k].length : 0;
    });
    return c;
  }

  function countsText(c) {
    return '记录 ' + c.records + ' 条、分类 ' + c.categories + ' 个、预算 ' + c.budgets +
      ' 项、资金规划 ' + c.goals + ' 项、欲望暂停 ' + c.pauses + ' 条、复盘 ' + c.reviews + ' 条';
  }

  function readPoints() {
    try {
      var raw = window.localStorage.getItem(POINTS_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      return list.filter(function (p) {
        return p && typeof p.id === 'string' && typeof p.at === 'number' && p.backup && p.backup.data;
      });
    } catch (e) {
      return [];
    }
  }

  function writePoints(list) {
    try {
      window.localStorage.setItem(POINTS_KEY, JSON.stringify(list));
    } catch (e) {
      throw new Error('本地恢复点保存失败（可能是浏览器存储空间不足）');
    }
  }

  function createRestorePoint(reason) {
    return window.Store.snapshotAll().then(function (snap) {
      var list = readPoints();
      var point = {
        id: 'rp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        at: Date.now(),
        reason: reason || '自动保存',
        backup: snap
      };
      list.unshift(point);
      if (list.length > POINTS_LIMIT) list = list.slice(0, POINTS_LIMIT);
      writePoints(list);
      return point;
    });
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
        else UI.toast('复制失败，请手动长按/选择文本复制');
      });
      return;
    }
    if (fallback()) UI.toast(okMsg);
    else UI.toast('复制失败，请手动长按/选择文本复制');
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCsv(records) {
    var header = ['日期', '类型', '分类', '备注', '原始金额', '待收回', '实际支出', '娱乐标记', '消费觉察', '创建时间'];
    var awareLabel = { necessary: '必要消费', impulse: '冲动消费', emotion: '情绪消费' };
    var rows = [header.map(csvCell).join(',')];
    records.forEach(function (r) {
      var isExpense = r.type === 'expense';
      var actual = '';
      if (isExpense) {
        actual = (typeof r.actualAmount === 'number' && isFinite(r.actualAmount)) ? r.actualAmount : r.amount;
      }
      rows.push([
        r.date,
        isExpense ? '支出' : '收入',
        r.cat,
        r.note || '',
        r.amount,
        r.paybackAmount || 0,
        actual,
        isExpense ? (r.isEntertainment ? '是' : '否') : '否',
        isExpense ? (awareLabel[r.awareness] || '未标记') : '',
        r.createdAt ? fmtFullTime(r.createdAt) : ''
      ].map(csvCell).join(','));
    });
    return '\ufeff' + rows.join('\r\n') + '\r\n';
  }

  function loadMeta() {
    if (state.metaLoading) return;
    state.metaLoading = true;
    window.Store.get('meta', 'lastBackupAt').then(function (doc) {
      state.lastBackupAt = doc && typeof doc.value === 'number' ? doc.value : null;
    }, function () {
      state.lastBackupAt = null;
    }).then(function () {
      state.metaLoading = false;
      if (location.hash === '#/data') UI.rerender();
    });
  }

  function renderPoints() {
    var list = readPoints();
    if (!list.length) {
      return '<p class="quote data-empty">还没有本地恢复点。清空当月/全部数据或恢复备份前会自动创建一个。</p>';
    }
    return list.map(function (p) {
      var c = countsOf(p.backup.data);
      return '<div class="data-point">' +
        '<div class="data-point-main">' +
          '<strong>' + esc(p.reason) + '</strong>' +
          '<span>' + esc(fmtTime(p.at)) + ' · 记录 ' + c.records + ' 条 · 预算 ' + c.budgets + ' 项 · 复盘 ' + c.reviews + ' 条</span>' +
        '</div>' +
        '<div class="data-point-ops">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-data-restore-point="' + esc(p.id) + '"' + (state.busy ? ' disabled' : '') + '>恢复</button>' +
          '<button type="button" class="btn btn-ghost btn-sm data-danger" data-data-del-point="' + esc(p.id) + '"' + (state.busy ? ' disabled' : '') + '>删除</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderExportBlocks() {
    var html = '';
    if (state.exportJsonText) {
      html += '<div class="data-copy-block">' +
        '<div class="data-copy-title">完整 JSON 备份内容（请完整复制保存）</div>' +
        '<p class="hint">共 ' + state.exportJsonText.length + ' 字符，请完整复制。</p>' +
        '<textarea class="data-textarea" readonly rows="10" data-data-json-textarea>' + esc(state.exportJsonText) + '</textarea>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:8px" data-data-copy-json>复制备份内容</button>' +
        '<p class="hint">建议粘贴到备忘录或聊天窗口保存，不要依赖浏览器下载目录。</p>' +
      '</div>';
    }
    if (state.exportCsvText) {
      html += '<div class="data-copy-block">' +
        '<div class="data-copy-title">CSV 记录内容（请完整复制保存）</div>' +
        '<p class="hint">共 ' + state.exportCsvText.length + ' 字符，请完整复制。</p>' +
        '<textarea class="data-textarea" readonly rows="10" data-data-csv-textarea>' + esc(state.exportCsvText) + '</textarea>' +
        '<button type="button" class="btn btn-ghost btn-block" style="margin-top:8px" data-data-copy-csv>复制 CSV 内容</button>' +
      '</div>';
    }
    return html;
  }

  function renderPreview() {
    if (!state.preview) return '';
    var p = state.preview;
    var c = p.counts;
    return '<div class="data-preview">' +
      '<div class="data-preview-title">已读取备份：' + esc(p.fileName) + '</div>' +
      '<p class="hint">导出时间：' + esc(p.exportedAtText || '未记录') + ' · 版本 ' + esc(p.version) + '</p>' +
      '<p class="hint">包含：' + esc(countsText(c)) + '</p>' +
      '<p class="hint data-warn">恢复会覆盖当前全部数据。确认前会先为当前数据创建本地恢复点。</p>' +
      '<div class="data-preview-ops">' +
        '<button type="button" class="btn btn-ghost" data-data-cancel-import' + (state.busy ? ' disabled' : '') + '>取消</button>' +
        '<button type="button" class="btn btn-primary" data-data-confirm-import' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? '恢复中…' : '确认恢复') + '</button>' +
      '</div>' +
    '</div>';
  }

  Pages.data = function () {
    if (state.lastBackupAt === undefined) loadMeta();
    var currentMonth = window.Data.currentMonth;
    return [
      UI.subHead('数据管理', '你的数据，只在你的设备上'),
      '<section class="card">' +
        '<div class="card-head"><h2>数据怎么保存</h2></div>' +
        '<p class="quote">所有账目只保存在你当前浏览器的本机存储（IndexedDB）中，不上传到任何服务器，也不会有网络请求。</p>' +
        '<div class="list-row"><span>账号与登录</span><strong>不需要</strong></div>' +
        '<div class="list-row"><span>云端同步</span><strong>不提供</strong></div>' +
        '<div class="list-row"><span>本地恢复点</span><strong>仅保存在本机浏览器</strong></div>' +
        '<div class="list-row"><span>清理浏览器数据</span><strong>记录与恢复点都会丢失</strong></div>' +
        '<p class="hint">本页的备份与恢复点都是本地副本，不是云端备份。备份靠复制文本保存（如粘贴到备忘录），恢复靠完整粘贴文本，不依赖下载目录和文件选择器。</p>' +
      '</section>',

      state.error ? '<section class="card data-error"><p>' + esc(state.error) + '</p></section>' : '',

      '<section class="card">' +
        '<div class="card-head"><h2>导出备份</h2></div>' +
        '<div class="list-row"><span>最近一次备份时间</span><strong>' +
          (state.lastBackupAt === undefined ? '读取中…' : (state.lastBackupAt ? esc(fmtTime(state.lastBackupAt)) : '还没有导出过')) +
        '</strong></div>' +
        '<button type="button" class="btn btn-primary btn-block" data-data-export' + (state.busy ? ' disabled' : '') + '>生成 JSON 备份内容</button>' +
        '<p class="hint">包含记录、分类、预算、资金规划、欲望暂停、复盘、设置与版本信息，并带有导出时间与 schemaVersion。生成后请点「复制备份内容」完整复制保存到备忘录等位置。</p>' +
        '<button type="button" class="btn btn-ghost btn-block" style="margin-top:10px" data-data-csv' + (state.busy ? ' disabled' : '') + '>生成 CSV 内容</button>' +
        '<p class="hint">CSV 列出全部记录：日期、类型、分类、备注、原始金额、待收回、实际支出、娱乐标记、消费觉察、创建时间。同样通过复制文本保存，不依赖下载目录。</p>' +
        renderExportBlocks() +
      '</section>',

      '<section class="card">' +
        '<div class="card-head"><h2>从 JSON 恢复</h2></div>' +
        '<div class="data-paste-block">' +
          '<div class="data-copy-title">粘贴 JSON 备份内容恢复</div>' +
          '<p class="hint">把之前完整复制的 JSON 备份内容整段粘贴到下面，不依赖下载目录和文件选择器。</p>' +
          '<textarea class="data-textarea data-paste-input" rows="14" id="data-paste-input" placeholder="在这里粘贴完整 JSON 备份内容…"' + (state.busy ? ' disabled' : '') + '>' + esc(state.pasteText) + '</textarea>' +
          '<button type="button" class="btn btn-primary btn-block" style="margin-top:8px" data-data-validate-paste' + (state.busy ? ' disabled' : '') + '>校验并恢复</button>' +
          '<p class="hint">会先检查格式、版本与数据结构，展示数量预览并二次确认；恢复前照旧自动创建本地恢复点。内容不完整时会提示重新完整复制粘贴，不会改动现有数据。</p>' +
        '</div>' +
        renderPreview() +
      '</section>',

      '<section class="card">' +
        '<div class="card-head"><h2>清空数据</h2></div>' +
        '<button type="button" class="btn btn-ghost btn-block data-danger" data-data-clear-month' + (state.busy ? ' disabled' : '') + '>清空当月数据（' + esc(monthLabel(currentMonth)) + '）</button>' +
        '<p class="hint">清空当月的记录、预算、复盘与当月创建的欲望暂停，其他月份不受影响。</p>' +
        '<button type="button" class="btn btn-ghost btn-block data-danger" style="margin-top:10px" data-data-pick-clear' + (state.busy ? ' disabled' : '') + '>选择月份清空…</button>' +
        (state.pickMonth ?
          '<p class="data-pick-info" data-pick-info>将清空 <strong>' + esc(monthLabel(state.pickMonth)) + '</strong> 的数据</p>' +
          '<button type="button" class="btn btn-primary btn-block data-danger" data-data-clear-picked' + (state.busy ? ' disabled' : '') + '>确认清空 ' + esc(monthLabel(state.pickMonth)) + ' 的数据</button>' +
          '<button type="button" class="btn btn-ghost btn-block" data-data-pick-cancel' + (state.busy ? ' disabled' : '') + '>取消选择</button>' :
          '<p class="hint">可选择任意年月的月份，只清空该月的记录、预算、复盘与该月创建的欲望暂停，不影响当前月和其他月份。</p>') +
        '<button type="button" class="btn btn-ghost btn-block data-danger" style="margin-top:10px" data-data-clear-all' + (state.busy ? ' disabled' : '') + '>清空全部数据</button>' +
        '<p class="hint">清空所有记录、分类、预算、资金规划、欲望暂停、复盘与设置。</p>' +
        '<p class="hint">每次清空前都会自动创建本地恢复点，误删可在下方找回。</p>' +
      '</section>',

      '<section class="card">' +
        '<div class="card-head"><h2>本地恢复点</h2><span class="mock-tag">仅本机</span></div>' +
        renderPoints() +
        '<p class="hint">最多保留最近 ' + POINTS_LIMIT + ' 个，只保存在当前浏览器；清理浏览器数据会一并丢失。</p>' +
      '</section>'
    ].join('');
  };

  function setError(msg, toast) {
    state.error = msg;
    if (toast) UI.toast(msg);
    UI.rerender();
  }

  function exportJson() {
    if (state.busy) return;
    state.busy = true;
    state.error = '';
    window.Store.snapshotAll().then(function (snap) {
      var jsonText = JSON.stringify(snap, null, 2);
      state.exportJsonText = jsonText;
      var now = Date.now();
      return window.Store.setMeta('lastBackupAt', now).then(function () {
        state.lastBackupAt = now;
        state.busy = false;
        UI.rerender();
        UI.toast('已生成 JSON 备份内容，请点「复制备份内容」保存（共 ' + jsonText.length + ' 字符）');
      }, function (err) {
        state.busy = false;
        UI.rerender();
        UI.toast('已生成 JSON 备份内容，但记录备份时间失败：' + errMsg(err));
      });
    }).catch(function (err) {
      state.busy = false;
      setError('导出失败：' + errMsg(err), true);
    });
  }

  function exportCsv() {
    if (state.busy) return;
    state.busy = true;
    state.error = '';
    window.Store.getAll('records').then(function (records) {
      state.busy = false;
      if (!records || !records.length) {
        UI.rerender();
        UI.toast('还没有记录可导出');
        return;
      }
      records.sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return a.id < b.id ? 1 : -1;
      });
      var csvText = buildCsv(records);
      state.exportCsvText = csvText;
      UI.rerender();
      UI.toast('已生成 CSV 内容（' + records.length + ' 条记录），请点「复制 CSV 内容」保存');
    }).catch(function (err) {
      state.busy = false;
      setError('导出 CSV 失败：' + errMsg(err), true);
    });
  }

  function applyCandidateBackup(rawText, sourceLabel) {
    var obj;
    try {
      obj = JSON.parse(String(rawText));
    } catch (e) {
      state.preview = null;
      setError('内容不是完整有效的 JSON，可能是粘贴时被截断。请重新完整复制备份内容再粘贴，未做任何改动', true);
      return;
    }
    var res = window.Store.validateBackup(obj);
    if (!res.ok) {
      state.preview = null;
      setError('备份检查未通过：' + res.error + '（未做任何改动）', true);
      return;
    }
    state.preview = {
      fileName: sourceLabel,
      version: obj.schemaVersion,
      exportedAtText: obj.exportedAt ? String(obj.exportedAt).replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : '',
      counts: countsOf(res.data),
      backup: obj
    };
    state.error = '';
    UI.rerender();
    UI.toast('备份检查通过，请确认后恢复');
  }

  function validatePaste() {
    if (state.busy) return;
    var input = document.getElementById('data-paste-input');
    var text = input ? input.value : state.pasteText;
    text = String(text || '').trim();
    state.pasteText = text;
    state.error = '';
    if (!text) {
      setError('请先粘贴 JSON 备份内容', true);
      return;
    }
    applyCandidateBackup(text, '粘贴的 JSON 内容');
  }

  function afterMutation(promise, okMsg) {
    state.busy = true;
    state.error = '';
    return promise.then(function (info) {
      return window.Data.reload().then(function () {
        state.busy = false;
        UI.rerender();
        UI.toast(typeof okMsg === 'function' ? okMsg(info) : okMsg);
      }, function () {
        state.busy = false;
        UI.rerender();
        UI.toast(typeof okMsg === 'function' ? okMsg(info) + '，但刷新页面数据失败，请手动刷新' : '操作已完成，但刷新页面数据失败，请手动刷新');
      });
    }).catch(function (err) {
      state.busy = false;
      setError('操作未完成：' + errMsg(err), true);
    });
  }

  function confirmImport() {
    if (state.busy || !state.preview) return;
    var p = state.preview;
    var msg = '确认用「' + p.fileName + '」恢复数据吗？\n\n将覆盖当前全部数据（' +
      countsText(countsOf(window.Data._records ? {
        records: window.Data._records,
        categories: window.Data._categories,
        budgets: window.Data._budgets,
        goals: window.Data._goals,
        pauses: window.Data._pauses,
        reviews: window.Data._reviews
      } : {})) + '）。\n\n恢复前会自动为当前数据创建本地恢复点。';
    UI.confirm(msg, function () {
      state.busy = true;
      state.error = '';
      UI.rerender();
      createRestorePoint('恢复备份前自动保存').then(function () {
        return window.Store.replaceAll(p.backup);
      }).then(function (data) {
        state.preview = null;
        state.busy = false;
        return window.Data.reload().then(function () {
          UI.rerender();
          UI.toast('已恢复：' + countsText(countsOf(data)));
        }, function () {
          UI.rerender();
          UI.toast('已恢复并写入，但刷新页面数据失败，请手动刷新');
        });
      }).catch(function (err) {
        state.busy = false;
        setError('恢复失败：' + errMsg(err) + '（原有数据未被覆盖）', true);
      });
    });
  }

  function clearMonth(targetMonth) {
    if (state.busy) return;
    var month = targetMonth || window.Data.currentMonth;
    var isCurrent = month === window.Data.currentMonth;
    var msg = isCurrent
      ? '确定清空 ' + monthLabel(month) + ' 的当月数据吗？\n将删除当月记录、预算、复盘与当月创建的欲望暂停。\n清空前会自动创建一个本地恢复点。'
      : '确定清空 ' + monthLabel(month) + ' 的数据吗？\n将删除该月记录、预算、复盘与该月创建的欲望暂停，其他月份不受影响。\n清空前会自动创建一个本地恢复点。';
    UI.confirm(msg, function () {
      state.busy = true;
      state.error = '';
      UI.rerender();
      createRestorePoint(isCurrent ? '清空当月数据前自动保存' : '清空' + monthLabel(month) + '数据前自动保存').then(function () {
        return window.Store.clearMonth(month);
      }).then(function (res) {
        if (!isCurrent) state.pickMonth = '';
        return afterMutation(Promise.resolve(res), function () {
          return '已清空 ' + monthLabel(month) + '：记录 ' + res.records + ' 条、预算 ' + res.budgets + ' 项、复盘 ' + res.reviews + ' 条';
        });
      }).catch(function (err) {
        state.busy = false;
        setError('清空失败：' + errMsg(err) + '（数据未被清除）', true);
      });
    });
  }

  function clearAll() {
    if (state.busy) return;
    UI.confirm('确定清空全部数据吗？\n所有记录、分类、预算、资金规划、欲望暂停、复盘与设置都会被清空。\n清空前会自动创建一个本地恢复点。', function () {
      UI.confirm('再次确认：清空全部数据后将回到空白状态，只能通过本地恢复点或之前复制保存的 JSON 备份内容找回。继续吗？', function () {
        state.busy = true;
        state.error = '';
        UI.rerender();
        createRestorePoint('清空全部数据前自动保存').then(function () {
          return window.Store.clearAll();
        }).then(function () {
          return afterMutation(Promise.resolve(), '已清空全部数据，可在本地恢复点中找回');
        }).catch(function (err) {
          state.busy = false;
          setError('清空失败：' + errMsg(err) + '（数据未被清除）', true);
        });
      });
    });
  }

  function restorePoint(id) {
    if (state.busy) return;
    var point = null;
    readPoints().forEach(function (p) { if (p.id === id) point = p; });
    if (!point) { setError('恢复点不存在或已失效', true); return; }
    UI.confirm('确定用恢复点「' + point.reason + ' · ' + fmtTime(point.at) + '」恢复吗？\n这会覆盖当前全部数据；恢复前会自动先为当前数据再创建一个恢复点。', function () {
      state.busy = true;
      state.error = '';
      UI.rerender();
      createRestorePoint('恢复恢复点前自动保存').then(function () {
        return window.Store.replaceAll(point.backup);
      }).then(function (data) {
        return afterMutation(Promise.resolve(data), '已恢复到该恢复点：' + countsText(countsOf(data)));
      }).catch(function (err) {
        state.busy = false;
        setError('恢复失败：' + errMsg(err) + '（当前数据未被覆盖）', true);
      });
    });
  }

  function deletePoint(id) {
    if (state.busy) return;
    UI.confirm('确定删除这个本地恢复点吗？删除后无法找回。', function () {
      var list = readPoints().filter(function (p) { return p.id !== id; });
      try {
        writePoints(list);
        UI.rerender();
        UI.toast('已删除该恢复点');
      } catch (err) {
        setError('删除失败：' + errMsg(err), true);
      }
    });
  }

  document.addEventListener('click', function (e) {
    if (location.hash !== '#/data') return;
    if (e.target.closest('[data-data-export]')) { exportJson(); return; }
    if (e.target.closest('[data-data-csv]')) { exportCsv(); return; }
    if (e.target.closest('[data-data-copy-json]')) {
      if (!state.exportJsonText) { UI.toast('请先导出 JSON 备份'); return; }
      copyText(state.exportJsonText, '已复制 JSON 备份内容');
      return;
    }
    if (e.target.closest('[data-data-copy-csv]')) {
      if (!state.exportCsvText) { UI.toast('请先导出 CSV 记录'); return; }
      copyText(state.exportCsvText, '已复制 CSV 内容');
      return;
    }
    if (e.target.closest('[data-data-validate-paste]')) { validatePaste(); return; }
    if (e.target.closest('[data-data-cancel-import]')) {
      state.preview = null;
      state.error = '';
      UI.rerender();
      return;
    }
    if (e.target.closest('[data-data-confirm-import]')) { confirmImport(); return; }
    if (e.target.closest('[data-data-clear-month]')) { clearMonth(); return; }
    if (e.target.closest('[data-data-pick-clear]')) {
      if (state.busy) return;
      UI.pickMonthSheet(state.pickMonth || window.Data.currentMonth, function (m) {
        state.pickMonth = m;
        UI.rerender();
      });
      return;
    }
    if (e.target.closest('[data-data-pick-cancel]')) {
      state.pickMonth = '';
      UI.rerender();
      return;
    }
    if (e.target.closest('[data-data-clear-picked]')) {
      if (state.pickMonth) clearMonth(state.pickMonth);
      return;
    }
    if (e.target.closest('[data-data-clear-all]')) { clearAll(); return; }
    var rp = e.target.closest('[data-data-restore-point]');
    if (rp) { restorePoint(rp.getAttribute('data-data-restore-point')); return; }
    var dp = e.target.closest('[data-data-del-point]');
    if (dp) { deletePoint(dp.getAttribute('data-data-del-point')); return; }
  });

  document.addEventListener('input', function (e) {
    if (location.hash !== '#/data') return;
    if (e.target && e.target.id === 'data-paste-input') {
      state.pasteText = e.target.value;
    }
  });
})();
