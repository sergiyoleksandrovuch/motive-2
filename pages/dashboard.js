// pages/dashboard.js — Dashboard з графіками (фіксовані розміри)

var dashCharts = {};

registerPage('dashboard', {
  render: function(user) {
    var name = user.full_name.split(' ')[0];
    var dept = user.departments ? user.departments.short_name : '';

    return '<div style="max-width:1000px;">' +

      '<div style="background:linear-gradient(135deg,#F0AA33,#E09418,#CC8410);border-radius:20px;padding:28px 32px;color:#fff;margin-bottom:24px;position:relative;overflow:hidden;">' +
        '<div style="position:absolute;top:-50%;right:-8%;width:260px;height:260px;background:rgba(255,255,255,0.07);border-radius:50%;"></div>' +
        '<h2 style="color:#fff;font-size:22px;font-weight:800;margin-bottom:4px;">Вітаємо, ' + name + '! 👋</h2>' +
        '<p style="opacity:0.88;font-size:14px;">Ви увійшли як ' + ROLE_LABELS[user.role] + (dept ? ' · ' + dept : '') + '</p>' +
      '</div>' +

      '<div id="dash-stats" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:24px;"></div>' +

      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;margin-bottom:24px;">' +
        quickAction('new-activity', '➕', 'Новий захід', true) +
        quickAction('activities', '📋', 'Мої заходи', false) +
        quickAction('smm', '📱', 'SMM', false) +
        quickAction('other-metrics', '📊', 'Інші показники', false) +
        quickAction('ranking', '🏆', 'Рейтинг', false) +
      '</div>' +

      // Графіки — фіксована висота
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px;">' +
        '<div class="card"><div class="card-body" style="padding:16px;">' +
          '<div style="font-weight:600;font-size:14px;margin-bottom:12px;">Активність по місяцях</div>' +
          '<div style="position:relative;height:220px;width:100%;">' +
            '<canvas id="chart-monthly"></canvas>' +
          '</div>' +
        '</div></div>' +
        '<div class="card"><div class="card-body" style="padding:16px;">' +
          '<div style="font-weight:600;font-size:14px;margin-bottom:12px;">Розподіл по типах</div>' +
          '<div style="position:relative;height:220px;width:100%;">' +
            '<canvas id="chart-types"></canvas>' +
          '</div>' +
        '</div></div>' +
      '</div>' +

      '<div class="card" style="margin-bottom:24px;"><div class="card-body" style="padding:16px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">' +
          '<div style="font-weight:600;font-size:14px;">Рейтинг факультетів</div>' +
          '<a style="font-size:13px;cursor:pointer;color:var(--accent);" onclick="navigateTo(\'ranking\')">Детальніше →</a>' +
        '</div>' +
        '<div style="position:relative;height:200px;width:100%;">' +
          '<canvas id="chart-ranking"></canvas>' +
        '</div>' +
      '</div></div>' +

      '<div id="dash-recent"></div>' +

    '</div>' +

    // Адаптивність для мобільних
    '<style>' +
      '@media(max-width:700px){' +
        '#dash-charts-row,.card:has(#chart-monthly){grid-template-columns:1fr !important;}' +
      '}' +
    '</style>';
  },

  init: async function(user) {
    Object.keys(dashCharts).forEach(function(k) {
      if (dashCharts[k]) { dashCharts[k].destroy(); dashCharts[k] = null; }
    });
    dashCharts = {};

    await loadDashStats(user);
    // Невелика затримка щоб canvas отримав розміри
    setTimeout(function() {
      loadDashCharts(user);
    }, 100);
    await loadDashRecent(user);
  }
});

function quickAction(page, icon, label, primary) {
  var cls = primary ? 'btn btn-primary btn-lg' : 'btn btn-secondary btn-lg';
  return '<button class="' + cls + '" onclick="navigateTo(\'' + page + '\')" style="padding:16px;flex-direction:column;gap:4px;">' +
    '<span style="font-size:22px;">' + icon + '</span>' +
    '<span style="font-size:13px;">' + label + '</span>' +
  '</button>';
}

async function loadDashStats(user) {
  var container = document.getElementById('dash-stats');
  if (!container) return;

  var actResult = await db.from('activities').select('status, preliminary_score, final_score').eq('department_id', user.department_id);
  var activities = actResult.data || [];
  var verified = activities.filter(function(a) { return a.status === 'verified'; });
  var totalScore = 0;
  verified.forEach(function(a) { totalScore += parseFloat(a.final_score || a.preliminary_score || 0); });
  totalScore = Math.round(totalScore * 10) / 10;
  var pending = activities.filter(function(a) { return a.status === 'submitted'; }).length;

  var smmScore = 0;
  try {
    var profResult = await db.from('smm_profiles').select('id').eq('department_id', user.department_id);
    if (profResult.data && profResult.data.length > 0) {
      var pIds = profResult.data.map(function(p) { return p.id; });
      var metrResult = await db.from('smm_metrics').select('profile_id, score').in('profile_id', pIds).order('report_date', { ascending: false });
      var seen = {};
      (metrResult.data || []).forEach(function(m) { if (!seen[m.profile_id]) { smmScore += parseFloat(m.score || 0); seen[m.profile_id] = true; } });
    }
  } catch(e) {}

  var omScore = 0;
  try {
    var omResult = await db.from('other_metrics').select('score').eq('department_id', user.department_id).eq('status', 'verified');
    (omResult.data || []).forEach(function(o) { omScore += parseFloat(o.score || 0); });
  } catch(e) {}

  var grandTotal = Math.round((totalScore + Math.round(smmScore * 10) / 10 + Math.round(omScore * 10) / 10) * 10) / 10;

  container.innerHTML =
    statCard('Загальний бал', grandTotal, 'var(--accent-deep)') +
    statCard('Заходи', verified.length + ' / ' + activities.length, 'var(--green)') +
    statCard('SMM бали', Math.round(smmScore * 10) / 10, '#E1306C') +
    statCard('Інші показники', Math.round(omScore * 10) / 10, 'var(--blue)') +
    (pending > 0 ? statCard('На перевірці', pending, 'var(--accent)') : '');
}

function statCard(label, value, color) {
  return '<div class="card"><div class="card-body" style="padding:16px;text-align:center;">' +
    '<div style="font-family:\'Plus Jakarta Sans\';font-weight:800;font-size:24px;color:' + color + ';">' + value + '</div>' +
    '<div style="font-size:12px;color:var(--text-muted);margin-top:4px;">' + label + '</div>' +
  '</div></div>';
}

async function loadDashCharts(user) {
  await renderMonthlyChart(user);
  await renderTypesChart(user);
  await renderRankingChart();
}

async function renderMonthlyChart(user) {
  var canvas = document.getElementById('chart-monthly');
  if (!canvas) return;

  var result = await db.from('activities')
    .select('event_date, preliminary_score, final_score, status')
    .eq('department_id', user.department_id)
    .not('event_date', 'is', null);

  var items = result.data || [];
  var monthData = {};
  var months = ['Вер', 'Жов', 'Лис', 'Гру', 'Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер'];
  var monthNums = ['09', '10', '11', '12', '01', '02', '03', '04', '05', '06'];
  monthNums.forEach(function(m) { monthData[m] = { count: 0, score: 0 }; });

  items.forEach(function(a) {
    var m = a.event_date.substring(5, 7);
    if (monthData[m]) {
      monthData[m].count++;
      monthData[m].score += parseFloat(a.status === 'verified' ? (a.final_score || a.preliminary_score || 0) : (a.preliminary_score || 0));
    }
  });

  dashCharts.monthly = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: months,
      datasets: [
        {
          label: 'Заходів',
          data: monthNums.map(function(m) { return monthData[m].count; }),
          backgroundColor: 'rgba(240,170,51,0.7)',
          borderRadius: 6,
          yAxisID: 'y'
        },
        {
          label: 'Балів',
          data: monthNums.map(function(m) { return Math.round(monthData[m].score * 10) / 10; }),
          type: 'line',
          borderColor: '#049249',
          backgroundColor: 'rgba(4,146,73,0.1)',
          fill: true, tension: 0.3, pointRadius: 3,
          yAxisID: 'y1'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, position: 'left', ticks: { font: { size: 10 }, stepSize: 1 }, grid: { display: false } },
        y1: { beginAtZero: true, position: 'right', ticks: { font: { size: 10 } }, grid: { drawOnChartArea: false } },
        x: { ticks: { font: { size: 10 } }, grid: { display: false } }
      }
    }
  });
}

async function renderTypesChart(user) {
  var canvas = document.getElementById('chart-types');
  if (!canvas) return;

  var result = await db.from('activities').select('activity_types(name)').eq('department_id', user.department_id);
  var items = result.data || [];
  var typeCounts = {};

  items.forEach(function(a) {
    var name = a.activity_types ? a.activity_types.name : 'Інше';
    if (name.length > 20) name = name.substring(0, 18) + '..';
    typeCounts[name] = (typeCounts[name] || 0) + 1;
  });

  var labels = Object.keys(typeCounts);
  var data = labels.map(function(l) { return typeCounts[l]; });
  if (labels.length === 0) { labels = ['Немає даних']; data = [1]; }

  var colors = ['#F0AA33', '#6B2FA4', '#1B8C4E', '#A0673C', '#2B62A0', '#B82025', '#1A9EBF', '#049249', '#E1306C', '#939A9D'];

  dashCharts.types = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{ data: data, backgroundColor: colors.slice(0, labels.length), borderWidth: 2, borderColor: '#fff' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '55%',
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 }, padding: 6 } } }
    }
  });
}

async function renderRankingChart() {
  var canvas = document.getElementById('chart-ranking');
  if (!canvas) return;

  var facResult = await db.from('departments').select('id, short_name').eq('type', 'faculty').eq('is_active', true);
  var faculties = facResult.data || [];

  var actResult = await db.from('activities').select('department_id, final_score, preliminary_score, departments!inner(parent_id)').eq('status', 'verified');
  var activities = actResult.data || [];

  var scores = {};
  faculties.forEach(function(f) { scores[f.id] = 0; });
  activities.forEach(function(a) {
    var s = parseFloat(a.final_score || a.preliminary_score || 0);
    var fId = (a.departments ? a.departments.parent_id : null) || a.department_id;
    if (scores[fId] !== undefined) scores[fId] += s;
  });

  faculties.sort(function(a, b) { return (scores[b.id] || 0) - (scores[a.id] || 0); });

  var FCOLORS = { 'ФОіФ': '#F0AA33', 'ФМіМ': '#6B2FA4', 'АФ': '#1B8C4E', 'ІТФ': '#A0673C', 'ФВМ': '#2B62A0', 'БФ': '#B82025', 'ФВІіЕ': '#1A9EBF' };

  dashCharts.ranking = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: faculties.map(function(f) { return f.short_name; }),
      datasets: [{
        data: faculties.map(function(f) { return Math.round((scores[f.id] || 0) * 10) / 10; }),
        backgroundColor: faculties.map(function(f) { return FCOLORS[f.short_name] || '#939A9D'; }),
        borderRadius: 8,
        barThickness: 28
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: function(ctx) { return ctx.parsed.x + ' балів'; } } }
      },
      scales: {
        x: { beginAtZero: true, grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11, weight: 'bold' } } }
      }
    }
  });
}

async function loadDashRecent(user) {
  var container = document.getElementById('dash-recent');
  if (!container) return;

  var result = await db.from('activities')
    .select('*, activity_types(name), institutions(name)')
    .eq('department_id', user.department_id)
    .order('created_at', { ascending: false }).limit(5);

  var items = result.data || [];
  var statusLabels = { draft: 'Чернетка', submitted: 'На перевірці', verified: 'Підтверджено', rejected: 'Відхилено' };

  if (items.length === 0) {
    container.innerHTML = '<div class="card"><div class="card-body" style="text-align:center;padding:32px;">' +
      '<p style="color:var(--text-muted);font-size:14px;">Почніть додавати заходи — тут з\'явиться ваша активність</p>' +
    '</div></div>';
    return;
  }

  var html = '<div style="font-weight:600;font-size:14px;margin-bottom:12px;">Останні заходи</div>';
  items.forEach(function(item) {
    var typeName = item.activity_types ? item.activity_types.name : (item.custom_activity_name || '—');
    var instName = item.institutions ? item.institutions.name : (item.custom_institution_name || '');
    var score = item.status === 'verified' ? (item.final_score || item.preliminary_score) : item.preliminary_score;

    html += '<div class="card" style="margin-bottom:8px;"><div class="card-body" style="padding:12px 16px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + typeName + '</div>' +
          '<div style="font-size:12px;color:var(--text-muted);">' + (instName ? instName + ' · ' : '') + (item.event_date || '') + '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
          '<span style="font-family:\'Plus Jakarta Sans\';font-weight:700;font-size:14px;color:var(--accent-deep);">' + (score || 0) + '</span>' +
          '<span class="badge badge-' + item.status + '" style="font-size:11px;">' + (statusLabels[item.status] || '') + '</span>' +
        '</div>' +
      '</div>' +
    '</div></div>';
  });

  container.innerHTML = html;
}
