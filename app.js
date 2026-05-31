/* ================================================
   CaloriQ — Application Logic
   ================================================ */

(function () {
  'use strict';

  // =============================================
  // LOCAL STORAGE KEYS
  // =============================================
  const KEYS = {
    ENTRIES: 'caloriq_entries',
    SETTINGS: 'caloriq_settings',
  };

  // =============================================
  // DEFAULT SETTINGS
  // =============================================
  const DEFAULT_SETTINGS = {
    calorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 250,
    fatGoal: 65,
  };

  // =============================================
  // UTILITY HELPERS
  // =============================================
  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function formatFullDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function isValidDateKey(key) {
    return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key);
  }

  // =============================================
  // DATA LAYER (localStorage)
  // =============================================
  const Store = {
    getSettings() {
      try {
        const raw = localStorage.getItem(KEYS.SETTINGS);
        return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
      } catch {
        return { ...DEFAULT_SETTINGS };
      }
    },

    saveSettings(settings) {
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
    },

    getAllEntries() {
      try {
        const raw = localStorage.getItem(KEYS.ENTRIES);
        const parsed = raw ? JSON.parse(raw) : null;
        const safe = Object.create(null);
        if (parsed && typeof parsed === 'object') {
          Object.keys(parsed).forEach((k) => {
            if (isValidDateKey(k)) {
              safe[k] = parsed[k];
            }
          });
        }
        return safe;
      } catch {
        return Object.create(null);
      }
    },

    getEntriesForDate(dateKey) {
      if (!isValidDateKey(dateKey)) return [];
      const all = this.getAllEntries();
      return all[dateKey] || [];
    },

    saveEntry(entry) {
      const dateKey = entry.date;
      if (!isValidDateKey(dateKey)) return;
      const all = this.getAllEntries();
      if (!all[dateKey]) all[dateKey] = [];
      all[dateKey].push(entry);
      localStorage.setItem(KEYS.ENTRIES, JSON.stringify(all));
    },

    deleteEntry(dateKey, entryId) {
      if (!isValidDateKey(dateKey)) return;
      const all = this.getAllEntries();
      if (all[dateKey]) {
        all[dateKey] = all[dateKey].filter((e) => e.id !== entryId);
        if (all[dateKey].length === 0) delete all[dateKey];
        localStorage.setItem(KEYS.ENTRIES, JSON.stringify(all));
      }
    },

    clearAll() {
      localStorage.removeItem(KEYS.ENTRIES);
    },

    exportData() {
      return {
        settings: this.getSettings(),
        entries: this.getAllEntries(),
        exportedAt: new Date().toISOString(),
      };
    },
  };

  // =============================================
  // DOM REFERENCES
  // =============================================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const DOM = {
    // Header
    headerDate: $('#header-date'),
    navBtns: $$('.nav-btn'),

    // Views
    views: $$('.view'),
    viewDashboard: $('#view-dashboard'),
    viewHistory: $('#view-history'),
    viewSettings: $('#view-settings'),

    // Ring
    ringProgress: $('#ring-progress'),
    ringConsumed: $('#ring-consumed'),
    ringGoal: $('#ring-goal'),
    ringRemaining: $('#ring-remaining'),
    ringBurned: $('#ring-burned'),

    // Macros
    macroProtein: $('#macro-protein'),
    macroCarbs: $('#macro-carbs'),
    macroFat: $('#macro-fat'),
    proteinBar: $('#protein-bar'),
    carbsBar: $('#carbs-bar'),
    fatBar: $('#fat-bar'),
    proteinGoalDisplay: $('#protein-goal-display'),
    carbsGoalDisplay: $('#carbs-goal-display'),
    fatGoalDisplay: $('#fat-goal-display'),

    // Food log
    btnAddFood: $('#btn-add-food'),
    emptyState: $('#empty-state'),
    mealSections: $$('.meal-section'),
    mealHeaders: $$('.meal-section-header'),

    // Modal
    modalOverlay: $('#modal-overlay'),
    addFoodForm: $('#add-food-form'),
    modalClose: $('#modal-close'),
    btnCancelFood: $('#btn-cancel-food'),
    foodName: $('#food-name'),
    foodCalories: $('#food-calories'),
    foodServing: $('#food-serving'),
    foodProtein: $('#food-protein'),
    foodCarbs: $('#food-carbs'),
    foodFat: $('#food-fat'),
    mealOptions: $$('.meal-option'),

    // Settings
    settingsForm: $('#settings-form'),
    settingCalories: $('#setting-calories'),
    settingProtein: $('#setting-protein'),
    settingCarbs: $('#setting-carbs'),
    settingFat: $('#setting-fat'),
    btnExport: $('#btn-export-data'),
    btnClear: $('#btn-clear-data'),

    // History
    rangeBtns: $$('.range-btn'),
    historyChart: $('#history-chart'),
    historyList: $('#history-list'),

    // Confirm
    confirmOverlay: $('#confirm-overlay'),
    confirmTitle: $('#confirm-title'),
    confirmMessage: $('#confirm-message'),
    confirmCancel: $('#confirm-cancel'),
    confirmOk: $('#confirm-ok'),

    // Toast
    toastContainer: $('#toast-container'),
  };

  // =============================================
  // STATE
  // =============================================
  let currentView = 'dashboard';
  let selectedMeal = 'breakfast';
  let historyRange = 7;
  let confirmCallback = null;

  // =============================================
  // TOAST NOTIFICATIONS
  // =============================================
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    DOM.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('out');
      toast.addEventListener('animationend', () => toast.remove());
    }, 2800);
  }

  // =============================================
  // CONFIRM DIALOG
  // =============================================
  function showConfirm(title, message, onConfirm) {
    DOM.confirmTitle.textContent = title;
    DOM.confirmMessage.textContent = message;
    DOM.confirmOverlay.classList.add('active');
    confirmCallback = onConfirm;
  }

  function hideConfirm() {
    DOM.confirmOverlay.classList.remove('active');
    confirmCallback = null;
  }

  // =============================================
  // NAVIGATION
  // =============================================
  function switchView(viewName) {
    currentView = viewName;
    DOM.navBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    DOM.views.forEach((v) => {
      v.classList.toggle('active', v.id === `view-${viewName}`);
    });

    if (viewName === 'history') renderHistory();
    if (viewName === 'settings') populateSettings();
  }

  // =============================================
  // DASHBOARD RENDERING
  // =============================================
  function renderDashboard() {
    const settings = Store.getSettings();
    const entries = Store.getEntriesForDate(todayKey());

    // Aggregate totals
    let totalCals = 0, totalProtein = 0, totalCarbs = 0, totalFat = 0;
    const mealTotals = { breakfast: 0, lunch: 0, dinner: 0, snacks: 0 };
    const mealEntries = { breakfast: [], lunch: [], dinner: [], snacks: [] };

    entries.forEach((e) => {
      const servings = e.servings || 1;
      const cals = e.calories * servings;
      const p = e.protein * servings;
      const c = e.carbs * servings;
      const f = e.fat * servings;
      totalCals += cals;
      totalProtein += p;
      totalCarbs += c;
      totalFat += f;
      if (['breakfast', 'lunch', 'dinner', 'snacks'].includes(e.meal)) {
        mealTotals[e.meal] = (mealTotals[e.meal] || 0) + cals;
        if (!mealEntries[e.meal]) mealEntries[e.meal] = [];
        mealEntries[e.meal].push(e);
      }
    });

    // Round
    totalCals = Math.round(totalCals);
    totalProtein = Math.round(totalProtein * 10) / 10;
    totalCarbs = Math.round(totalCarbs * 10) / 10;
    totalFat = Math.round(totalFat * 10) / 10;

    // Ring
    const circumference = 2 * Math.PI * 85; // ~534.07
    const progress = clamp(totalCals / settings.calorieGoal, 0, 1);
    const offset = circumference * (1 - progress);
    DOM.ringProgress.style.strokeDashoffset = offset;
    DOM.ringConsumed.textContent = totalCals;
    DOM.ringGoal.textContent = settings.calorieGoal;
    DOM.ringRemaining.textContent = Math.max(0, settings.calorieGoal - totalCals);

    // Animate the consumed number
    animateNumber(DOM.ringConsumed, totalCals);

    // Macros
    DOM.macroProtein.textContent = totalProtein;
    DOM.macroCarbs.textContent = totalCarbs;
    DOM.macroFat.textContent = totalFat;

    DOM.proteinGoalDisplay.textContent = settings.proteinGoal;
    DOM.carbsGoalDisplay.textContent = settings.carbsGoal;
    DOM.fatGoalDisplay.textContent = settings.fatGoal;

    DOM.proteinBar.style.width = clamp((totalProtein / settings.proteinGoal) * 100, 0, 100) + '%';
    DOM.carbsBar.style.width = clamp((totalCarbs / settings.carbsGoal) * 100, 0, 100) + '%';
    DOM.fatBar.style.width = clamp((totalFat / settings.fatGoal) * 100, 0, 100) + '%';

    // Meal sections
    ['breakfast', 'lunch', 'dinner', 'snacks'].forEach((meal) => {
      const calsEl = document.getElementById(`cals-${meal}`);
      const itemsEl = document.getElementById(`items-${meal}`);
      if (calsEl && itemsEl) {
        calsEl.textContent = Math.round(mealTotals[meal] || 0) + ' kcal';
        itemsEl.innerHTML = '';

        (mealEntries[meal] || []).forEach((entry) => {
          const servings = entry.servings || 1;
          const div = document.createElement('div');
          div.className = 'food-item';

          const infoDiv = document.createElement('div');
          infoDiv.className = 'food-item-info';

          const nameDiv = document.createElement('div');
          nameDiv.className = 'food-item-name';
          nameDiv.textContent = entry.name;
          if (servings > 1) {
            const servingsSpan = document.createElement('span');
            servingsSpan.style.color = 'var(--text-tertiary)';
            servingsSpan.style.fontSize = '0.7rem';
            servingsSpan.innerHTML = ` &times;${Number(servings)}`;
            nameDiv.appendChild(servingsSpan);
          }

          const macrosDiv = document.createElement('div');
          macrosDiv.className = 'food-item-macros';
          macrosDiv.textContent = `P: ${Math.round(entry.protein * servings)}g · C: ${Math.round(entry.carbs * servings)}g · F: ${Math.round(entry.fat * servings)}g`;

          infoDiv.appendChild(nameDiv);
          infoDiv.appendChild(macrosDiv);

          const calsSpan = document.createElement('span');
          calsSpan.className = 'food-item-cals';
          calsSpan.textContent = `${Math.round(entry.calories * servings)} kcal`;

          const deleteBtn = document.createElement('button');
          deleteBtn.className = 'food-item-delete';
          deleteBtn.setAttribute('data-id', entry.id);
          deleteBtn.setAttribute('title', 'Delete entry');
          deleteBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

          div.appendChild(infoDiv);
          div.appendChild(calsSpan);
          div.appendChild(deleteBtn);
          itemsEl.appendChild(div);
        });
      }
    });

    // Empty state
    const hasEntries = entries.length > 0;
    DOM.emptyState.classList.toggle('hidden', hasEntries);
    DOM.mealSections.forEach((s) => {
      s.style.display = hasEntries ? '' : 'none';
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function animateNumber(el, target) {
    const duration = 600;
    const start = parseInt(el.textContent) || 0;
    if (start === target) return;
    const startTime = performance.now();

    function step(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      const current = Math.round(start + (target - start) * eased);
      el.textContent = current;
      if (progress < 1) requestAnimationFrame(step);
    }

    requestAnimationFrame(step);
  }

  // =============================================
  // MODAL
  // =============================================
  function openModal() {
    DOM.modalOverlay.classList.add('active');
    DOM.addFoodForm.reset();
    DOM.foodServing.value = '1';
    DOM.foodProtein.value = '0';
    DOM.foodCarbs.value = '0';
    DOM.foodFat.value = '0';
    // Reset meal selection
    DOM.mealOptions.forEach((o) => o.classList.remove('active'));
    const defaultMeal = DOM.modalOverlay.querySelector(`.meal-option[data-meal="${selectedMeal}"]`);
    if (defaultMeal) defaultMeal.classList.add('active');
    setTimeout(() => DOM.foodName.focus(), 100);
  }

  function closeModal() {
    DOM.modalOverlay.classList.remove('active');
  }

  // =============================================
  // HISTORY
  // =============================================
  function renderHistory() {
    const settings = Store.getSettings();
    const allEntries = Store.getAllEntries();
    const days = [];
    const today = new Date();

    for (let i = 0; i < historyRange; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const entries = allEntries[key] || [];
      let totalCals = 0;
      entries.forEach((e) => {
        totalCals += e.calories * (e.servings || 1);
      });
      days.push({ date: key, calories: Math.round(totalCals), count: entries.length });
    }

    // Render chart
    renderChart(days, settings.calorieGoal);

    // Render list
    DOM.historyList.innerHTML = '';
    if (days.every((d) => d.count === 0)) {
      DOM.historyList.innerHTML = '<div class="history-empty">No data recorded yet. Start logging your meals!</div>';
      return;
    }

    days.forEach((day) => {
      const percent = clamp((day.calories / settings.calorieGoal) * 100, 0, 100);
      const isOver = day.calories > settings.calorieGoal;
      const div = document.createElement('div');
      div.className = 'history-day';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'history-day-date';
      dateSpan.textContent = formatDate(day.date);

      const infoDiv = document.createElement('div');
      infoDiv.className = 'history-day-info';

      const calsSpan = document.createElement('span');
      calsSpan.className = 'history-day-cals';
      calsSpan.textContent = `${day.calories} kcal`;

      const barTrack = document.createElement('div');
      barTrack.className = 'history-day-bar-track';

      const barFill = document.createElement('div');
      barFill.className = `history-day-bar-fill ${isOver ? 'over' : ''}`;
      barFill.style.width = `${percent}%`;

      barTrack.appendChild(barFill);
      infoDiv.appendChild(calsSpan);
      infoDiv.appendChild(barTrack);

      div.appendChild(dateSpan);
      div.appendChild(infoDiv);
      DOM.historyList.appendChild(div);
    });
  }

  // =============================================
  // SIMPLE CANVAS CHART
  // =============================================
  function renderChart(days, goal) {
    const canvas = DOM.historyChart;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    ctx.scale(dpr, dpr);

    const W = rect.width;
    const H = rect.height;
    const padTop = 20;
    const padBottom = 30;
    const padLeft = 45;
    const padRight = 20;
    const chartW = W - padLeft - padRight;
    const chartH = H - padTop - padBottom;

    ctx.clearRect(0, 0, W, H);

    // Reversed for left=oldest
    const reversed = [...days].reverse();
    const maxVal = Math.max(goal * 1.2, ...reversed.map((d) => d.calories)) || goal;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
      const y = padTop + (chartH / gridLines) * i;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(W - padRight, y);
      ctx.stroke();

      // Label
      const val = Math.round(maxVal - (maxVal / gridLines) * i);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.font = '10px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(val, padLeft - 8, y + 3);
    }

    // Goal line
    const goalY = padTop + chartH * (1 - goal / maxVal);
    ctx.strokeStyle = 'rgba(99,102,241,0.25)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padLeft, goalY);
    ctx.lineTo(W - padRight, goalY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(99,102,241,0.4)';
    ctx.font = '9px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Goal', W - padRight + 4, goalY + 3);

    if (reversed.length < 2) return;

    const stepX = chartW / (reversed.length - 1);

    // Points
    const points = reversed.map((d, i) => ({
      x: padLeft + i * stepX,
      y: padTop + chartH * (1 - d.calories / maxVal),
      cals: d.calories,
      date: d.date,
    }));

    // Area gradient
    const grad = ctx.createLinearGradient(0, padTop, 0, H - padBottom);
    grad.addColorStop(0, 'rgba(99,102,241,0.2)');
    grad.addColorStop(1, 'rgba(99,102,241,0)');

    ctx.beginPath();
    ctx.moveTo(points[0].x, H - padBottom);
    points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points.at(-1).x, H - padBottom);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    // Dots
    points.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#6366f1';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    });

    // X labels
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.font = '9px Inter, sans-serif';
    ctx.textAlign = 'center';
    const labelStep = Math.max(1, Math.floor(reversed.length / 7));
    reversed.forEach((d, i) => {
      if (i % labelStep === 0 || i === reversed.length - 1) {
        const x = padLeft + i * stepX;
        const label = new Date(d.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        ctx.fillText(label, x, H - padBottom + 18);
      }
    });
  }

  // =============================================
  // SETTINGS
  // =============================================
  function populateSettings() {
    const s = Store.getSettings();
    DOM.settingCalories.value = s.calorieGoal;
    DOM.settingProtein.value = s.proteinGoal;
    DOM.settingCarbs.value = s.carbsGoal;
    DOM.settingFat.value = s.fatGoal;
  }

  // =============================================
  // EVENT LISTENERS
  // =============================================
  function bindEvents() {
    // Navigation
    DOM.navBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Meal section toggles
    DOM.mealHeaders.forEach((header) => {
      header.addEventListener('click', () => {
        header.closest('.meal-section').classList.toggle('open');
      });
    });

    // Add Food button
    DOM.btnAddFood.addEventListener('click', openModal);

    // Modal close
    DOM.modalClose.addEventListener('click', closeModal);
    DOM.btnCancelFood.addEventListener('click', closeModal);
    DOM.modalOverlay.addEventListener('click', (e) => {
      if (e.target === DOM.modalOverlay) closeModal();
    });

    // Meal option select
    DOM.mealOptions.forEach((opt) => {
      opt.addEventListener('click', () => {
        DOM.mealOptions.forEach((o) => o.classList.remove('active'));
        opt.classList.add('active');
        selectedMeal = opt.dataset.meal;
      });
    });

    // Submit food entry
    DOM.addFoodForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = DOM.foodName.value.trim();
      const calories = parseFloat(DOM.foodCalories.value) || 0;
      const servings = parseFloat(DOM.foodServing.value) || 1;
      const protein = parseFloat(DOM.foodProtein.value) || 0;
      const carbs = parseFloat(DOM.foodCarbs.value) || 0;
      const fat = parseFloat(DOM.foodFat.value) || 0;

      if (!name) {
        showToast('Please enter a food name', 'error');
        return;
      }
      if (calories <= 0) {
        showToast('Please enter a valid calorie amount', 'error');
        return;
      }

      const entry = {
        id: generateId(),
        date: todayKey(),
        meal: selectedMeal,
        name,
        calories,
        servings,
        protein,
        carbs,
        fat,
      };

      Store.saveEntry(entry);
      closeModal();
      renderDashboard();
      showToast(`Added "${name}" to ${selectedMeal}`, 'success');

      // Open the meal section
      const mealSection = $(`#meal-${selectedMeal}`);
      if (mealSection) mealSection.classList.add('open');
    });

    // Delete food item (delegation)
    document.addEventListener('click', (e) => {
      const deleteBtn = e.target.closest('.food-item-delete');
      if (deleteBtn) {
        const entryId = deleteBtn.dataset.id;
        showConfirm('Delete Entry', 'Are you sure you want to remove this food entry?', () => {
          Store.deleteEntry(todayKey(), entryId);
          renderDashboard();
          showToast('Entry deleted', 'info');
        });
      }
    });

    // Settings form
    DOM.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const settings = {
        calorieGoal: parseInt(DOM.settingCalories.value) || DEFAULT_SETTINGS.calorieGoal,
        proteinGoal: parseInt(DOM.settingProtein.value) || DEFAULT_SETTINGS.proteinGoal,
        carbsGoal: parseInt(DOM.settingCarbs.value) || DEFAULT_SETTINGS.carbsGoal,
        fatGoal: parseInt(DOM.settingFat.value) || DEFAULT_SETTINGS.fatGoal,
      };
      Store.saveSettings(settings);
      renderDashboard();
      showToast('Settings saved!', 'success');
    });

    // Export
    DOM.btnExport.addEventListener('click', () => {
      const data = Store.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `caloriq-export-${todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Data exported successfully', 'success');
    });

    // Clear data
    DOM.btnClear.addEventListener('click', () => {
      showConfirm('Clear All Data', 'This will permanently delete all your food log history. This cannot be undone.', () => {
        Store.clearAll();
        renderDashboard();
        showToast('All data cleared', 'info');
      });
    });

    // Confirm dialog
    DOM.confirmCancel.addEventListener('click', hideConfirm);
    DOM.confirmOverlay.addEventListener('click', (e) => {
      if (e.target === DOM.confirmOverlay) hideConfirm();
    });
    DOM.confirmOk.addEventListener('click', () => {
      if (confirmCallback) confirmCallback();
      hideConfirm();
    });

    // History range
    DOM.rangeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        DOM.rangeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        historyRange = parseInt(btn.dataset.range);
        renderHistory();
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (DOM.confirmOverlay.classList.contains('active')) hideConfirm();
        else if (DOM.modalOverlay.classList.contains('active')) closeModal();
      }
    });

    // Resize chart
    let resizeTimeout;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        if (currentView === 'history') renderHistory();
      }, 200);
    });
  }

  // =============================================
  // INIT
  // =============================================
  function init() {
    // Set header date
    DOM.headerDate.textContent = formatFullDate(todayKey());

    // Open all meal sections by default
    DOM.mealSections.forEach((s) => s.classList.add('open'));

    bindEvents();
    renderDashboard();
  }

  // Run
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
