(function () {
  var Pages = window.Pages;
  var UI = window.UI;
  var appEl = document.getElementById('app');
  var tabbar = document.getElementById('tabbar');
  var toastEl = document.getElementById('toast');
  var toastTimer;
  var lastRoute = null;
  var ready = false;

  var routes = {
    '/home': { render: Pages.home, tab: 'home' },
    '/records': { render: Pages.records, tab: 'records' },
    '/review': { render: Pages.review, tab: 'review' },
    '/profile': { render: Pages.profile, tab: 'profile' },
    '/budget': { render: Pages.budget, tab: 'profile' },
    '/plan': { render: Pages.plan, tab: 'profile' },
    '/pause': { render: Pages.pause, tab: 'profile' },
    '/data': { render: Pages.data, tab: 'profile' },
    '/about-me': { render: Pages.aboutMe, tab: 'profile' },
    '/feedback': { render: Pages.feedback, tab: 'profile' },
    '/settings': { render: Pages.settings, tab: 'profile' }
  };

  function currentRoute() {
    var hash = location.hash.replace(/^#/, '') || '/home';
    return routes[hash] ? hash : '/home';
  }

  function renderTabbar(activeTab) {
    tabbar.innerHTML = UI.tabs.map(function (t) {
      return '<button class="tab' + (t.id === activeTab ? ' active' : '') + '" data-nav="' + t.hash + '" aria-label="' + t.label + '">' +
        UI.icon(t.icon) + '<span>' + t.label + '</span></button>';
    }).join('');
  }

  function render() {
    if (!ready) return;
    var route = currentRoute();
    var page = routes[route];
    var banner = window.BudgetReminder && window.BudgetReminder.bannerHtml ? window.BudgetReminder.bannerHtml() : '';
    appEl.innerHTML = banner + page.render();
    renderTabbar(page.tab);
    if (route !== lastRoute) {
      window.scrollTo(0, 0);
      lastRoute = route;
    }
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  UI.rerender = render;
  UI.toast = showToast;

  function showLoadError(err) {
    var msg = err && err.message ? err.message : '读取本地数据失败';
    appEl.innerHTML = '<section class="card" style="margin-top:24px">' +
      '<div class="card-head"><h2>数据加载失败</h2></div>' +
      '<p class="quote">' + msg.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>' +
      '<p class="hint">为保护已有数据，本次没有写入任何内容。请检查浏览器是否允许本地存储，或稍后重试。</p>' +
      '<button class="btn btn-primary btn-block" data-retry>重新加载</button>' +
      '</section>';
    tabbar.innerHTML = '';
  }

  function boot() {
    ready = false;
    appEl.innerHTML = '<section class="card" style="margin-top:24px"><p class="hint">正在读取本地数据…</p></section>';
    try {
      if (!window.Data || typeof window.Data.init !== 'function') {
        throw new Error('数据模块加载失败');
      }
      window.Data.init().then(function () {
        var reminderLoad = window.BudgetReminder && typeof window.BudgetReminder.load === 'function'
          ? window.BudgetReminder.load() : Promise.resolve();
        return reminderLoad.then(function () {
          ready = true;
          render();
        });
      }).catch(function (err) {
        showLoadError(err);
      });
    } catch (err) {
      showLoadError(err);
    }
  }

  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      var target = nav.getAttribute('data-nav');
      if (location.hash === target) render(); else location.hash = target;
      return;
    }

    var retry = e.target.closest('[data-retry]');
    if (retry) {
      boot();
      return;
    }

    var toast = e.target.closest('[data-toast]');
    if (toast) {
      showToast(toast.getAttribute('data-toast'));
      return;
    }

    var back = e.target.closest('[data-back]');
    if (back) {
      if (history.length > 1) history.back(); else location.hash = '#/profile';
      return;
    }

    var homeBudget = e.target.closest('[data-home-budget]');
    if (homeBudget) {
      Pages.setBudgetMonth(Pages.getHomeMonth());
      if (location.hash === '#/budget') render(); else location.hash = '#/budget';
      return;
    }

    var cat = e.target.closest('[data-filter-cat]');
    if (cat) {
      Pages.setRecordCat(cat.getAttribute('data-filter-cat'));
      render();
    }
  });

  document.addEventListener('change', function (e) {
    var month = UI.monthPickerChange(e, 'data-month');
    if (month) {
      Pages.setRecordMonth(month);
      render();
      return;
    }
    var homeMonth = UI.monthPickerChange(e, 'data-home-month');
    if (homeMonth) {
      Pages.setHomeMonth(homeMonth);
      render();
    }
  });

  window.addEventListener('hashchange', render);

  boot();
})();
