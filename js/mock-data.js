(function () {
  var now = new Date();
  var month = now.getFullYear() + '-' + (now.getMonth() + 1 < 10 ? '0' : '') + (now.getMonth() + 1);
  var monthLabel = now.getFullYear() + '年' + (now.getMonth() + 1) + '月';

  window.MockData = {
    userName: '生活主理人',
    currentMonth: month,
    monthLabel: monthLabel,
    months: [
      { value: month, label: monthLabel }
    ],
    summary: { income: 0, expense: 0, balance: 0, budgetTotal: 0 },

    categories: [
      { name: '餐饮', amount: 0, ratio: 0, color: '#d9ae9a' },
      { name: '交通', amount: 0, ratio: 0, color: '#9dbfb2' },
      { name: '学习', amount: 0, ratio: 0, color: '#dfc690' },
      { name: '生活用品', amount: 0, ratio: 0, color: '#b9c4b0' },
      { name: '娱乐', amount: 0, ratio: 0, color: '#c6b4d8' },
      { name: '服饰美妆', amount: 0, ratio: 0, color: '#d8b7c4' },
      { name: '社交', amount: 0, ratio: 0, color: '#b4c6dc' },
      { name: '其他', amount: 0, ratio: 0, color: '#c9c9c9' }
    ],

    records: [],
    budgets: [],
    plans: [],

    weekReview: {
      range: '',
      spent: 0,
      observation: '',
      pause: '',
      tryNext: ''
    },

    monthReview: {
      spent: 0,
      saved: 0,
      budgetUse: 0,
      topCategory: '-',
      note: ''
    }
  };
})();
