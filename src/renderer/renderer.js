(() => {
  'use strict';

  const api = window.picsenseAPI;
  const i18n = window.PicSenseI18n;
  const U = window.PicSenseUtils;
  if (!api || !i18n || !U) return;

  const systemDarkMq = window.matchMedia('(prefers-color-scheme: dark)');

  const state = {
    view: 'workspace',
    items: [],
    historyItems: [],
    filter: 'all',
    categoryFilter: 'all',
    historyFilter: 'all',
    historyCategoryFilter: 'all',
    searchQuery: '',
    qualityFilter: 'all',
    sortOrder: 'newest',
    viewMode: localStorage.getItem('picsense-view') === 'list' ? 'list' : 'grid',
    selectedIds: new Set(),
    historySelectedIds: new Set(),
    pendingDeleteRequest: null,
    pendingOrganizeItems: [],
    organizeMode: 'copy',
    settings: { hasKey: false, maskedKey: '', encryptionMethod: '', isFallback: false },
    prefs: {
      themeMode: localStorage.getItem('picsense-theme-mode') || 'light',
      lang: localStorage.getItem('picsense-lang') === 'en' ? 'en' : 'ar',
      concurrency: 2,
      dupSensitivity: 'balanced',
      preferredModel: '',
      autoAnalyze: true,
      maxHistoryItems: 1000,
    },
    queueState: { paused: false, pauseReason: null, queuedCount: 0, activeCount: 0 },
    models: [],
    defaultModel: '',
    activeDetailItem: null,
    activeDetailList: [],
    clearHistoryArmed: false,
    settingsTab: 'api',
    dupScanTimer: null,
    dragDepth: 0,
  };

  const t = (key, vars) => i18n.t(state.prefs.lang, key, vars);

  const $ = id => document.getElementById(id);
  const els = {
    logoBtn: $('logoBtn'),
    sidebarVersion: $('sidebarVersion'),
    aboutVersionBadge: $('aboutVersionBadge'),
    addPhotosBtn: $('addPhotosBtn'),
    addFolderBtn: $('addFolderBtn'),
    addDupOnlyBtn: $('addDupOnlyBtn'),
    navButtons: Array.from(document.querySelectorAll('[data-view]')),
    sidebarFiltersSection: $('sidebarFiltersSection'),
    sidebarCategoriesSection: $('sidebarCategoriesSection'),
    sidebarSummary: $('sidebarSummary'),
    filterBtns: Array.from(document.querySelectorAll('[data-filter]')),
    catBtns: Array.from(document.querySelectorAll('[data-cat]')),
    duplicatesFilterBtn: $('duplicatesFilterBtn'),
    localFilterBtn: $('localFilterBtn'),
    errorFilterBtn: $('errorFilterBtn'),
    countAll: $('countAll'),
    countKeep: $('countKeep'),
    countReview: $('countReview'),
    countDuplicates: $('countDuplicates'),
    countLocal: $('countLocal'),
    countError: $('countError'),
    catCountAll: $('catCountAll'),
    catCountNature: $('catCountNature'),
    catCountPeople: $('catCountPeople'),
    catCountAnimals: $('catCountAnimals'),
    catCountScreenshot: $('catCountScreenshot'),
    catCountDocuments: $('catCountDocuments'),
    catCountOther: $('catCountOther'),
    summaryTotal: $('summaryTotal'),
    summaryBarKeep: $('summaryBarKeep'),
    summaryBarRev: $('summaryBarRev'),
    summaryKeepText: $('summaryKeepText'),
    summaryRevText: $('summaryRevText'),
    summaryMetaText: $('summaryMetaText'),
    queueControls: $('queueControls'),
    pauseResumeQueueBtn: $('pauseResumeQueueBtn'),
    cancelQueueBtn: $('cancelQueueBtn'),
    keyStatusBtn: $('keyStatusBtn'),
    keyStatusText: $('keyStatusText'),
    openSettingsBtn: $('openSettingsBtn'),
    openAboutBtn: $('openAboutBtn'),
    topbarTitle: $('topbarTitle'),
    searchBox: $('searchBox'),
    searchInput: $('searchInput'),
    qualityFilterSelect: $('qualityFilterSelect'),
    sortSelect: $('sortSelect'),
    analyzeLocalBtn: $('analyzeLocalBtn'),
    retryFailedBtn: $('retryFailedBtn'),
    retryFailedCount: $('retryFailedCount'),
    clearHistoryBtn: $('clearHistoryBtn'),
    exportBtn: $('exportBtn'),
    gridViewBtn: $('gridViewBtn'),
    listViewBtn: $('listViewBtn'),
    themeToggleBtn: $('themeToggleBtn'),
    themeToggleIcon: $('themeToggleIcon'),
    themeToggleText: $('themeToggleText'),
    langToggleBtn: $('langToggleBtn'),
    noticeBanner: $('noticeBanner'),
    noticeText: $('noticeText'),
    noticeSettingsBtn: $('noticeSettingsBtn'),
    noticeCloseBtn: $('noticeCloseBtn'),
    workspaceView: $('workspaceView'),
    workspacePaneBar: $('workspacePaneBar'),
    workspaceResultHint: $('workspaceResultHint'),
    selectAllWorkspaceBtn: $('selectAllWorkspaceBtn'),
    selectExtraDuplicatesBtn: $('selectExtraDuplicatesBtn'),
    scanDuplicatesNowBtn: $('scanDuplicatesNowBtn'),
    organizeKeepBtn: $('organizeKeepBtn'),
    workspaceEmptyState: $('workspaceEmptyState'),
    emptyStateDesc: $('emptyStateDesc'),
    emptyAddBtn: $('emptyAddBtn'),
    emptyFolderBtn: $('emptyFolderBtn'),
    emptyDupOnlyBtn: $('emptyDupOnlyBtn'),
    emptySettingsBtn: $('emptySettingsBtn'),
    workspaceNoMatch: $('workspaceNoMatch'),
    workspaceNoMatchTitle: $('workspaceNoMatchTitle'),
    workspaceNoMatchDesc: $('workspaceNoMatchDesc'),
    resetWorkspaceFiltersBtn: $('resetWorkspaceFiltersBtn'),
    cardsGrid: $('cardsGrid'),
    historyView: $('historyView'),
    historyPaneBar: $('historyPaneBar'),
    historyResultHint: $('historyResultHint'),
    selectAllHistoryBtn: $('selectAllHistoryBtn'),
    selectExtraHistoryDupBtn: $('selectExtraHistoryDupBtn'),
    historyEmptyState: $('historyEmptyState'),
    goWorkspaceFromHistoryBtn: $('goWorkspaceFromHistoryBtn'),
    historyNoMatch: $('historyNoMatch'),
    historyNoMatchTitle: $('historyNoMatchTitle'),
    historyNoMatchDesc: $('historyNoMatchDesc'),
    resetHistoryFiltersBtn: $('resetHistoryFiltersBtn'),
    historyCardsGrid: $('historyCardsGrid'),
    howItWorksView: $('howItWorksView'),
    goWorkspaceFromHowBtn: $('goWorkspaceFromHowBtn'),
    bulkBar: $('bulkBar'),
    bulkCount: $('bulkCount'),
    bulkCompareBtn: $('bulkCompareBtn'),
    bulkOrganizeBtn: $('bulkOrganizeBtn'),
    bulkClearBtn: $('bulkClearBtn'),
    bulkDeleteBtn: $('bulkDeleteBtn'),
    dropOverlay: $('dropOverlay'),
    settingsModal: $('settingsModal'),
    closeSettingsBtn: $('closeSettingsBtn'),
    settingsTabBtns: Array.from(document.querySelectorAll('[data-settings-tab]')),
    settingsApiPanel: $('settingsApiPanel'),
    settingsPrefsPanel: $('settingsPrefsPanel'),
    settingsAboutPanel: $('settingsAboutPanel'),
    openAiStudioBtn: $('openAiStudioBtn'),
    apiKeyInput: $('apiKeyInput'),
    toggleKeyVisibilityBtn: $('toggleKeyVisibilityBtn'),
    settingsCurrentStatus: $('settingsCurrentStatus'),
    settingsFallbackWarn: $('settingsFallbackWarn'),
    settingsFeedback: $('settingsFeedback'),
    saveKeyBtn: $('saveKeyBtn'),
    testKeyBtn: $('testKeyBtn'),
    clearKeyBtn: $('clearKeyBtn'),
    themeSegBtns: Array.from(document.querySelectorAll('[data-theme-choice]')),
    prefModelSelect: $('prefModelSelect'),
    prefConcurrencySelect: $('prefConcurrencySelect'),
    prefSensitivitySelect: $('prefSensitivitySelect'),
    prefMaxHistoryInput: $('prefMaxHistoryInput'),
    prefAutoAnalyzeCheck: $('prefAutoAnalyzeCheck'),
    savePrefsBtn: $('savePrefsBtn'),
    openDataFolderBtn: $('openDataFolderBtn'),
    resetPrefsBtn: $('resetPrefsBtn'),
    updateStatus: $('updateStatus'),
    updateCheckBtn: $('updateCheckBtn'),
    updateOpenBtn: $('updateOpenBtn'),
    githubBtn: $('githubBtn'),
    detailModal: $('detailModal'),
    closeDetailBtn: $('closeDetailBtn'),
    closeDetailFooterBtn: $('closeDetailFooterBtn'),
    detailTitle: $('detailTitle'),
    detailPreviewImg: $('detailPreviewImg'),
    detailPrevBtn: $('detailPrevBtn'),
    detailNextBtn: $('detailNextBtn'),
    detailReasonBox: $('detailReasonBox'),
    detailOverrideBar: $('detailOverrideBar'),
    overrideKeepBtn: $('overrideKeepBtn'),
    overrideReviewBtn: $('overrideReviewBtn'),
    overrideCategorySelect: $('overrideCategorySelect'),
    detailMetaGrid: $('detailMetaGrid'),
    revealFileBtn: $('revealFileBtn'),
    compareGroupBtn: $('compareGroupBtn'),
    deleteDetailFileBtn: $('deleteDetailFileBtn'),
    compareModal: $('compareModal'),
    closeCompareBtn: $('closeCompareBtn'),
    closeCompareFooterBtn: $('closeCompareFooterBtn'),
    compareGrid: $('compareGrid'),
    organizeModal: $('organizeModal'),
    closeOrganizeBtn: $('closeOrganizeBtn'),
    organizeDesc: $('organizeDesc'),
    orgModeBtns: Array.from(document.querySelectorAll('[data-org-mode]')),
    orgGroupByCatCheck: $('orgGroupByCatCheck'),
    confirmOrganizeBtn: $('confirmOrganizeBtn'),
    cancelOrganizeBtn: $('cancelOrganizeBtn'),
    deleteConfirmModal: $('deleteConfirmModal'),
    closeDeleteModalBtn: $('closeDeleteModalBtn'),
    deleteConfirmDesc: $('deleteConfirmDesc'),
    deleteConfirmFilesList: $('deleteConfirmFilesList'),
    confirmDeleteBtn: $('confirmDeleteBtn'),
    cancelDeleteBtn: $('cancelDeleteBtn'),
  };

  /* ==================== THEME & LANGUAGE ==================== */
  function resolveEffectiveTheme(mode) {
    if (mode === 'system') {
      return systemDarkMq.matches ? 'dark' : 'light';
    }
    return mode === 'dark' ? 'dark' : 'light';
  }

  function themeIconSvg(mode) {
    if (mode === 'dark') {
      return U.createSvg(['M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z']);
    }
    if (mode === 'system') {
      return U.createSvg([
        'M4 6a2 2 0 012-2h12a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2V6z',
        'M8 20h8',
        'M12 16v4',
      ]);
    }
    return U.createSvg([
      'M12 3v1',
      'M12 20v1',
      'M4.22 4.22l.7.7',
      'M18.36 18.36l.7.7',
      'M3 12h1',
      'M20 12h1',
      'M4.22 19.78l.7-.7',
      'M18.36 5.64l.7-.7',
      'M12 8a4 4 0 100 8 4 4 0 000-8z',
    ]);
  }

  function applyTheme(mode, { persist = true } = {}) {
    const validMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'light';
    state.prefs.themeMode = validMode;
    const effective = resolveEffectiveTheme(validMode);
    document.documentElement.setAttribute('data-theme', effective);
    localStorage.setItem('picsense-theme-mode', validMode);

    if (els.themeToggleBtn) {
      els.themeToggleBtn.title = t('theme.btnTitle');
    }
    if (els.themeToggleText) {
      els.themeToggleText.textContent = t('theme.' + validMode);
    }
    if (els.themeToggleIcon) {
      els.themeToggleIcon.innerHTML = '';
      els.themeToggleIcon.appendChild(themeIconSvg(validMode));
    }
    for (const btn of els.themeSegBtns) {
      btn.classList.toggle('active', btn.dataset.themeChoice === validMode);
    }
    if (persist && typeof api.setTheme === 'function') {
      api.setTheme(validMode);
    }
  }

  function cycleTheme() {
    const order = ['light', 'dark', 'system'];
    const idx = order.indexOf(state.prefs.themeMode);
    applyTheme(order[(idx + 1) % order.length]);
  }

  function applyLanguage(lang, { persist = true } = {}) {
    const valid = lang === 'en' ? 'en' : 'ar';
    state.prefs.lang = valid;
    const isEn = valid === 'en';
    document.documentElement.lang = valid;
    document.documentElement.dir = isEn ? 'ltr' : 'rtl';
    document.title = t('app.title');
    localStorage.setItem('picsense-lang', valid);

    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = t(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    }
    for (const el of document.querySelectorAll('[data-i18n-title]')) {
      el.title = t(el.dataset.i18nTitle);
    }
    for (const el of document.querySelectorAll('[data-i18n-aria]')) {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    }

    els.langToggleBtn.textContent = t('lang.switchTo');
    els.langToggleBtn.title = t('lang.btnTitle');
    els.gridViewBtn.title = t('gallery.gridTitle');
    els.listViewBtn.title = t('gallery.listTitle');
    els.duplicatesFilterBtn.title = t('filter.duplicatesTitle');
    els.toggleKeyVisibilityBtn.textContent =
      els.apiKeyInput.type === 'text' ? t('settings.hide') : t('settings.show');
    if (els.detailPrevBtn) els.detailPrevBtn.textContent = isEn ? '‹' : '›';
    if (els.detailNextBtn) els.detailNextBtn.textContent = isEn ? '›' : '‹';

    populateModelsSelect();
    applyTheme(state.prefs.themeMode, { persist: false });
    renderKeyStatus();
    renderAll();

    if (persist && typeof api.setLang === 'function') {
      api.setLang(valid);
    }
  }

  /* ==================== NOTICES & NAVIGATION ==================== */
  function showNotice(text, { type = 'warn', showSettings = false } = {}) {
    els.noticeText.textContent = text;
    els.noticeBanner.className =
      'notice-banner' +
      (type === 'error'
        ? ' error'
        : type === 'success'
          ? ' success'
          : type === 'info'
            ? ' info'
            : '');
    els.noticeSettingsBtn.classList.toggle('hidden', !showSettings);
  }

  function hideNotice() {
    els.noticeBanner.classList.add('hidden');
  }

  function switchView(nextView) {
    state.view = nextView;
    const isWs = nextView === 'workspace';
    const isHist = nextView === 'history';
    const isHow = nextView === 'how';

    els.workspaceView.classList.toggle('hidden', !isWs);
    els.historyView.classList.toggle('hidden', !isHist);
    els.howItWorksView.classList.toggle('hidden', !isHow);
    els.sidebarFiltersSection.classList.toggle('hidden', isHow);
    els.sidebarCategoriesSection.classList.toggle('hidden', isHow);
    els.sidebarSummary.classList.toggle('hidden', !isWs);
    els.searchBox.classList.toggle('hidden', isHow);
    els.qualityFilterSelect.classList.toggle('hidden', isHow);
    els.sortSelect.classList.toggle('hidden', isHow);
    els.exportBtn.classList.toggle('hidden', isHow);
    els.clearHistoryBtn.classList.toggle('hidden', !isHist);

    els.topbarTitle.textContent = isWs
      ? t('nav.workspace')
      : isHist
        ? t('nav.history')
        : t('nav.how');

    for (const btn of els.navButtons) {
      btn.classList.toggle('active', btn.dataset.view === nextView);
    }

    if (isHist) {
      loadHistory();
    } else {
      renderAll();
    }
  }

  /* ==================== SETTINGS & PREFS ==================== */
  function populateModelsSelect() {
    const sel = els.prefModelSelect;
    if (!sel) return;
    const currentVal = state.prefs.preferredModel || '';
    sel.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = t('prefs.modelAuto');
    sel.appendChild(autoOpt);
    for (const m of state.models) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      sel.appendChild(opt);
    }
    sel.value = currentVal;
  }

  function renderPrefsForm() {
    els.prefConcurrencySelect.value = String(state.prefs.concurrency || 2);
    els.prefSensitivitySelect.value = state.prefs.dupSensitivity || 'balanced';
    els.prefMaxHistoryInput.value = String(state.prefs.maxHistoryItems || 1000);
    els.prefAutoAnalyzeCheck.checked = Boolean(state.prefs.autoAnalyze);
    populateModelsSelect();
    for (const btn of els.themeSegBtns) {
      btn.classList.toggle('active', btn.dataset.themeChoice === state.prefs.themeMode);
    }
  }

  function renderKeyStatus() {
    if (state.settings.hasKey) {
      els.keyStatusBtn.className = 'key-status-btn ready';
      els.keyStatusText.textContent = t('key.ready');
      els.emptySettingsBtn.classList.add('hidden');
      els.emptyStateDesc.textContent = t('empty.descReady');
      els.settingsCurrentStatus.className = 'status-box ok';
      els.settingsCurrentStatus.textContent = t('key.savedStatus', {
        method: state.settings.encryptionMethod || 'safeStorage',
        masked: state.settings.maskedKey,
      });
      els.settingsFallbackWarn.classList.toggle('hidden', !state.settings.isFallback);
    } else {
      els.keyStatusBtn.className = 'key-status-btn missing';
      els.keyStatusText.textContent = t('key.missing');
      els.emptySettingsBtn.classList.remove('hidden');
      els.emptyStateDesc.textContent = t('empty.descNoKey');
      els.settingsCurrentStatus.className = 'status-box';
      els.settingsCurrentStatus.textContent = t('key.missingStatus');
      els.settingsFallbackWarn.classList.add('hidden');
    }
  }

  async function refreshSettings() {
    state.settings = await api.getSettings();
    renderKeyStatus();
  }

  function switchSettingsTab(tab) {
    state.settingsTab = tab;
    for (const btn of els.settingsTabBtns) {
      btn.classList.toggle('active', btn.dataset.settingsTab === tab);
    }
    els.settingsApiPanel.classList.toggle('hidden', tab !== 'api');
    els.settingsPrefsPanel.classList.toggle('hidden', tab !== 'prefs');
    els.settingsAboutPanel.classList.toggle('hidden', tab !== 'about');
    if (tab === 'prefs') renderPrefsForm();
  }

  function openSettingsModal(tab = 'api') {
    els.apiKeyInput.value = '';
    els.apiKeyInput.type = 'password';
    els.toggleKeyVisibilityBtn.textContent = t('settings.show');
    setSettingsFeedback('');
    renderKeyStatus();
    switchSettingsTab(tab);
    els.settingsModal.classList.remove('hidden');
    if (tab === 'api') els.apiKeyInput.focus();
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  function setSettingsFeedback(message, type = 'info') {
    if (!message) {
      els.settingsFeedback.classList.add('hidden');
      els.settingsFeedback.textContent = '';
      return;
    }
    els.settingsFeedback.textContent = message;
    els.settingsFeedback.className =
      'status-box' + (type === 'ok' ? ' ok' : type === 'err' ? ' err' : '');
  }

  /* ==================== FILTERING & COUNTERS ==================== */
  // eslint-disable-next-line no-unused-vars
  function currentList() {
    return state.view === 'history' ? state.historyItems : state.items;
  }

  // eslint-disable-next-line no-unused-vars
  function currentFilter() {
    return state.view === 'history' ? state.historyFilter : state.filter;
  }

  // eslint-disable-next-line no-unused-vars
  function currentCategory() {
    return state.view === 'history' ? state.historyCategoryFilter : state.categoryFilter;
  }

  function currentSelectedSet() {
    return state.view === 'history' ? state.historySelectedIds : state.selectedIds;
  }

  function matchesPrimaryFilter(item, filterValue, isHistory) {
    if (filterValue === 'keep')
      return (isHistory || item.status === 'done') && item.decision === 'keep';
    if (filterValue === 'review')
      return (isHistory || item.status === 'done') && item.decision === 'review';
    if (filterValue === 'duplicates') return Boolean(item.isDuplicate);
    if (filterValue === 'local') return !isHistory && item.status === 'local';
    if (filterValue === 'error') return !isHistory && item.status === 'error';
    return true;
  }

  function getFilteredItems(scope = state.view) {
    const isHistory = scope === 'history';
    const base = isHistory ? state.historyItems : state.items;
    const f = isHistory ? state.historyFilter : state.filter;
    const cat = isHistory ? state.historyCategoryFilter : state.categoryFilter;
    const q = state.searchQuery.trim().toLowerCase();

    let list = base.filter(item => matchesPrimaryFilter(item, f, isHistory));

    if (cat !== 'all') {
      list = list.filter(i => (isHistory || i.status === 'done') && U.resolveCategory(i) === cat);
    }

    if (state.qualityFilter !== 'all') {
      list = list.filter(
        i => (isHistory || i.status === 'done') && i.quality === state.qualityFilter
      );
    }

    if (q) {
      list = list.filter(
        i =>
          String(i.fileName || '')
            .toLowerCase()
            .includes(q) ||
          String(i.reason || '')
            .toLowerCase()
            .includes(q) ||
          String(i.filePath || '')
            .toLowerCase()
            .includes(q)
      );
    }

    if (f === 'duplicates') {
      list = list.slice().sort((a, b) => {
        const ga = a.dupGroupId || 999999;
        const gb = b.dupGroupId || 999999;
        if (ga !== gb) return ga - gb;
        return (b.dupRecommendedKeep ? 1 : 0) - (a.dupRecommendedKeep ? 1 : 0);
      });
      return list;
    }

    return U.sortPhotoItems(list, state.sortOrder);
  }

  function updateSidebarCounts() {
    const isHistory = state.view === 'history';
    const all = isHistory ? state.historyItems : state.items;
    const f = isHistory ? state.historyFilter : state.filter;
    const c = isHistory ? state.historyCategoryFilter : state.categoryFilter;

    const keepItems = all.filter(i => (isHistory || i.status === 'done') && i.decision === 'keep');
    const revItems = all.filter(i => (isHistory || i.status === 'done') && i.decision === 'review');
    const dupItems = all.filter(i => Boolean(i.isDuplicate));
    const localItems = isHistory ? [] : all.filter(i => i.status === 'local');
    const errItems = isHistory ? [] : all.filter(i => i.status === 'error');

    els.countAll.textContent = String(all.length);
    els.countKeep.textContent = String(keepItems.length);
    els.countReview.textContent = String(revItems.length);
    els.countDuplicates.textContent = String(dupItems.length);
    els.countLocal.textContent = String(localItems.length);
    els.countError.textContent = String(errItems.length);

    els.localFilterBtn.classList.toggle(
      'hidden',
      isHistory || (localItems.length === 0 && f !== 'local')
    );
    els.errorFilterBtn.classList.toggle(
      'hidden',
      isHistory || (errItems.length === 0 && f !== 'error')
    );

    els.analyzeLocalBtn.classList.toggle('hidden', isHistory || localItems.length === 0);
    els.retryFailedCount.textContent = String(errItems.length);
    els.retryFailedBtn.classList.toggle('hidden', isHistory || errItems.length === 0);

    for (const btn of els.filterBtns) {
      btn.classList.toggle('active', btn.dataset.filter === f);
    }
    for (const btn of els.catBtns) {
      btn.classList.toggle('active', btn.dataset.cat === c);
    }

    const primaryMatched = all.filter(i => matchesPrimaryFilter(i, f, isHistory));
    const catCounts = {
      all: primaryMatched.length,
      nature: 0,
      people: 0,
      animals: 0,
      screenshot: 0,
      documents: 0,
      other: 0,
    };
    for (const item of primaryMatched) {
      if (!isHistory && item.status !== 'done' && !item.decision) continue;
      const resolved = U.resolveCategory(item);
      catCounts[resolved] += 1;
    }
    els.catCountAll.textContent = String(catCounts.all);
    els.catCountNature.textContent = String(catCounts.nature);
    els.catCountPeople.textContent = String(catCounts.people);
    els.catCountAnimals.textContent = String(catCounts.animals);
    els.catCountScreenshot.textContent = String(catCounts.screenshot);
    els.catCountDocuments.textContent = String(catCounts.documents);
    els.catCountOther.textContent = String(catCounts.other);
  }

  function renderSummary() {
    const doneItems = state.items.filter(i => i.status === 'done');
    const keepCount = doneItems.filter(i => i.decision === 'keep').length;
    const revCount = doneItems.filter(i => i.decision === 'review').length;
    const activeCount = state.items.filter(
      i => i.status === 'queued' || i.status === 'analyzing'
    ).length;
    const errCount = state.items.filter(i => i.status === 'error').length;
    const localCount = state.items.filter(i => i.status === 'local').length;
    const totalDone = doneItems.length;

    els.summaryTotal.textContent = String(totalDone);
    els.summaryKeepText.textContent = t('summary.keepFmt', { n: keepCount });
    els.summaryRevText.textContent = t('summary.revFmt', { n: revCount });
    const keepPct = totalDone > 0 ? Math.round((keepCount / totalDone) * 100) : 0;
    els.summaryBarKeep.style.width = `${keepPct}%`;
    els.summaryBarRev.style.width = `${totalDone > 0 ? 100 - keepPct : 0}%`;

    const hasQueueActivity = activeCount > 0 || state.queueState.paused;
    els.queueControls.classList.toggle('hidden', !hasQueueActivity);
    els.pauseResumeQueueBtn.textContent = state.queueState.paused
      ? t('queue.resume')
      : t('queue.pause');

    if (state.queueState.paused) {
      els.summaryMetaText.textContent = t('summary.metaPaused', { n: activeCount });
    } else if (activeCount > 0) {
      els.summaryMetaText.textContent = t('summary.metaActive', { n: activeCount });
    } else if (errCount > 0 && totalDone === 0) {
      els.summaryMetaText.textContent = t('summary.metaAllErr', { n: errCount });
    } else if (totalDone > 0) {
      els.summaryMetaText.textContent =
        errCount > 0
          ? t('summary.metaDoneErr', { done: totalDone, err: errCount })
          : t('summary.metaDone');
    } else if (localCount > 0) {
      els.summaryMetaText.textContent = t('summary.metaLocal', { n: localCount });
    } else {
      els.summaryMetaText.textContent = t('summary.metaEmpty');
    }
  }

  /* ==================== CARD BUILDING ==================== */
  function qualityLabelAndDot(quality) {
    if (quality === 'high') return { label: t('q.high'), dotClass: 'quality-dot' };
    if (quality === 'medium') return { label: t('q.medium'), dotClass: 'quality-dot medium' };
    if (quality === 'low') return { label: t('q.low'), dotClass: 'quality-dot warn' };
    return { label: t('q.pending'), dotClass: 'quality-dot muted' };
  }

  function buildPhotoCard(item, { isHistory = false, visibleList = [] } = {}) {
    const targetSet = isHistory ? state.historySelectedIds : state.selectedIds;
    const isSelected = targetSet.has(item.id);
    const effectiveStatus = isHistory ? 'done' : item.status;

    const card = document.createElement('article');
    card.className = `card${isSelected ? ' selected' : ''}`;
    card.dataset.itemId = item.id;

    const imgWrap = document.createElement('div');
    imgWrap.className = 'card-img-wrap';
    imgWrap.addEventListener('click', () => {
      if (effectiveStatus === 'done' || effectiveStatus === 'local') {
        openDetailModal(item, visibleList, isHistory);
      }
    });

    const checkWrap = document.createElement('label');
    checkWrap.className = 'card-check-wrap';
    checkWrap.title = t('card.selectTitle');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'card-checkbox';
    checkbox.checked = isSelected;
    checkbox.addEventListener('change', e => {
      e.stopPropagation();
      if (checkbox.checked) targetSet.add(item.id);
      else targetSet.delete(item.id);
      renderAll();
    });
    checkWrap.addEventListener('click', e => e.stopPropagation());
    checkWrap.appendChild(checkbox);
    imgWrap.appendChild(checkWrap);

    if (item.thumbnailDataUrl) {
      const img = document.createElement('img');
      img.src = item.thumbnailDataUrl;
      img.alt = item.fileName || t('card.defaultName');
      img.loading = 'lazy';
      imgWrap.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'card-img-placeholder';
      ph.textContent = item.fileMissing ? t('card.missingFile') : '—';
      imgWrap.appendChild(ph);
    }

    const badge = document.createElement('span');
    if (effectiveStatus === 'queued' || effectiveStatus === 'analyzing') {
      badge.className = 'badge loading';
      badge.textContent =
        effectiveStatus === 'analyzing' ? t('card.badgeAnalyzing') : t('card.badgeQueued');
    } else if (effectiveStatus === 'local') {
      badge.className = 'badge local';
      badge.textContent = t('card.badgeLocal');
    } else if (effectiveStatus === 'error') {
      badge.className = 'badge error';
      badge.appendChild(U.createSvg(['M12 9v4', 'M12 17h.01']));
      badge.appendChild(document.createTextNode(t('card.badgeError')));
    } else if (item.decision === 'review') {
      badge.className = 'badge rev';
      badge.appendChild(U.createSvg(['M12 9v4', 'M12 17h.01']));
      badge.appendChild(document.createTextNode(t('card.badgeReview')));
    } else {
      badge.className = 'badge keep';
      badge.appendChild(U.createSvg(['M20 6L9 17l-5-5']));
      badge.appendChild(document.createTextNode(t('card.badgeKeep')));
    }
    imgWrap.appendChild(badge);

    if (item.isDuplicate) {
      const dupPill = document.createElement('span');
      dupPill.className = `dup-pill${item.dupRecommendedKeep ? ' keep-copy' : ''}`;
      dupPill.textContent = item.dupRecommendedKeep
        ? t('card.dupKeep', { id: item.dupGroupId })
        : t('card.dupCopy', { id: item.dupGroupId });
      imgWrap.appendChild(dupPill);
    }
    if (item.fileMissing) {
      const missPill = document.createElement('span');
      missPill.className = 'missing-pill';
      missPill.textContent = t('card.missingFile');
      imgWrap.appendChild(missPill);
    }

    card.appendChild(imgWrap);

    const body = document.createElement('div');
    body.className = 'card-body';

    const nameEl = document.createElement('div');
    nameEl.className = 'card-name num';
    nameEl.title = item.filePath || item.fileName || '';
    nameEl.textContent = item.fileName || t('card.defaultName');
    body.appendChild(nameEl);

    if (effectiveStatus === 'queued' || effectiveStatus === 'analyzing') {
      const s1 = document.createElement('div');
      s1.className = 'skeleton-line';
      const s2 = document.createElement('div');
      s2.className = 'skeleton-line short';
      body.appendChild(s1);
      body.appendChild(s2);
    } else if (effectiveStatus === 'error') {
      const desc = document.createElement('p');
      desc.className = 'card-desc error-text';
      desc.textContent = item.errorMessage || t('card.errFallback');
      body.appendChild(desc);
    } else if (effectiveStatus === 'local') {
      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = t('card.localHint');
      body.appendChild(desc);
    } else {
      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = item.reason || t('card.doneFallback');
      body.appendChild(desc);
    }

    if (effectiveStatus === 'done' || item.isDuplicate || item.userOverridden) {
      const tags = document.createElement('div');
      tags.className = 'card-tags';
      if (effectiveStatus === 'done') {
        const catTag = document.createElement('span');
        catTag.className = 'tag-chip';
        catTag.textContent = t('cat.' + U.resolveCategory(item));
        tags.appendChild(catTag);
      }
      if (item.isDuplicate) {
        const dupTag = document.createElement('span');
        dupTag.className = 'tag-chip dup';
        dupTag.textContent = item.dupIsExactCopy
          ? t('card.dupExact')
          : item.dupType === 'exact'
            ? t('card.dupExact')
            : item.dupType === 'mixed'
              ? t('card.dupMixed')
              : t('card.dupSimilar');
        tags.appendChild(dupTag);
      }
      if (item.userOverridden) {
        const edTag = document.createElement('span');
        edTag.className = 'tag-chip override';
        edTag.textContent = t('card.userEdited');
        tags.appendChild(edTag);
      }
      body.appendChild(tags);
    }

    const footer = document.createElement('div');
    footer.className = 'card-footer';

    const qualityEl = document.createElement('div');
    qualityEl.className = 'quality';
    const dot = document.createElement('span');
    if (effectiveStatus === 'error') {
      dot.className = 'quality-dot warn';
      qualityEl.appendChild(dot);
      qualityEl.appendChild(document.createTextNode(t('card.failQuality')));
    } else if (effectiveStatus === 'local') {
      dot.className = 'quality-dot muted';
      qualityEl.appendChild(dot);
      qualityEl.appendChild(document.createTextNode(`${U.formatBytes(item.fileSize)}`));
    } else {
      const q = qualityLabelAndDot(effectiveStatus === 'done' ? item.quality : null);
      dot.className = q.dotClass;
      qualityEl.appendChild(dot);
      qualityEl.appendChild(document.createTextNode(q.label));
    }
    footer.appendChild(qualityEl);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    if (!isHistory && effectiveStatus === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'card-btn accent';
      retryBtn.textContent = t('card.retry');
      retryBtn.addEventListener('click', () => handleRetryItem(item.id));
      actions.appendChild(retryBtn);
    } else if (item.isDuplicate) {
      const cmpBtn = document.createElement('button');
      cmpBtn.type = 'button';
      cmpBtn.className = 'card-btn';
      cmpBtn.textContent = t('card.compare');
      cmpBtn.addEventListener('click', () => openCompareForGroup(item.dupGroupId, isHistory));
      actions.appendChild(cmpBtn);
    }

    if (effectiveStatus === 'done' || effectiveStatus === 'local') {
      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'card-btn details';
      detailBtn.textContent = t('card.details');
      detailBtn.addEventListener('click', () => openDetailModal(item, visibleList, isHistory));
      actions.appendChild(detailBtn);
    }

    if (item.filePath) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'card-btn danger';
      delBtn.textContent = t('card.delete');
      delBtn.title = t('card.deleteTitle');
      delBtn.addEventListener('click', () => {
        openDeleteConfirm(
          [{ id: item.id, filePath: item.filePath, fileName: item.fileName }],
          isHistory ? 'history' : 'workspace'
        );
      });
      actions.appendChild(delBtn);
    }

    footer.appendChild(actions);
    body.appendChild(footer);
    card.appendChild(body);
    return card;
  }

  /* ==================== RENDERING ==================== */
  function renderBulkBar(visibleItems) {
    if (state.view === 'how') {
      els.bulkBar.classList.add('hidden');
      return;
    }
    const selSet = currentSelectedSet();
    const visibleSelected = visibleItems.filter(i => selSet.has(i.id));
    els.bulkBar.classList.toggle('hidden', visibleSelected.length === 0);
    if (visibleSelected.length === 0) return;

    els.bulkCount.textContent = t('sel.count', { n: visibleSelected.length });
    els.bulkCompareBtn.classList.toggle(
      'hidden',
      visibleSelected.length < 2 || visibleSelected.length > 4
    );
  }

  function renderWorkspace() {
    const visible = getFilteredItems('workspace');
    els.cardsGrid.classList.toggle('list-view', state.viewMode === 'list');
    els.gridViewBtn.classList.toggle('active', state.viewMode === 'grid');
    els.listViewBtn.classList.toggle('active', state.viewMode === 'list');

    if (state.items.length === 0) {
      els.workspaceEmptyState.classList.remove('hidden');
      els.workspacePaneBar.classList.add('hidden');
      els.workspaceNoMatch.classList.add('hidden');
      els.cardsGrid.classList.add('hidden');
      renderBulkBar([]);
      return;
    }

    els.workspaceEmptyState.classList.add('hidden');
    els.workspacePaneBar.classList.remove('hidden');
    els.workspaceResultHint.textContent = t('toolbar.showingCount', {
      shown: visible.length,
      total: state.items.length,
    });

    const allVisSelected = visible.length > 0 && visible.every(i => state.selectedIds.has(i.id));
    els.selectAllWorkspaceBtn.textContent = allVisSelected ? t('sel.unall') : t('sel.all');

    const extraDupCount = visible.filter(i => i.isDuplicate && !i.dupRecommendedKeep).length;
    els.selectExtraDuplicatesBtn.classList.toggle(
      'hidden',
      state.filter !== 'duplicates' || extraDupCount === 0
    );
    els.scanDuplicatesNowBtn.classList.toggle('hidden', state.items.length < 2);
    els.organizeKeepBtn.classList.toggle(
      'hidden',
      state.items.filter(i => i.status === 'done' && i.decision === 'keep').length === 0
    );

    els.cardsGrid.innerHTML = '';
    if (visible.length === 0) {
      els.workspaceNoMatch.classList.remove('hidden');
      els.cardsGrid.classList.add('hidden');
      els.workspaceNoMatchTitle.textContent =
        state.filter === 'duplicates' ? t('gallery.noDupTitle') : t('gallery.noMatchTitle');
      els.workspaceNoMatchDesc.textContent =
        state.filter === 'duplicates' ? t('gallery.noDupDesc') : t('gallery.noMatchDesc');
      renderBulkBar([]);
      return;
    }

    els.workspaceNoMatch.classList.add('hidden');
    els.cardsGrid.classList.remove('hidden');
    const frag = document.createDocumentFragment();
    for (const item of visible) {
      frag.appendChild(buildPhotoCard(item, { isHistory: false, visibleList: visible }));
    }
    els.cardsGrid.appendChild(frag);
    renderBulkBar(visible);
  }

  function renderHistory() {
    const visible = getFilteredItems('history');
    els.historyCardsGrid.classList.toggle('list-view', state.viewMode === 'list');
    els.gridViewBtn.classList.toggle('active', state.viewMode === 'grid');
    els.listViewBtn.classList.toggle('active', state.viewMode === 'list');

    if (state.historyItems.length === 0) {
      els.historyEmptyState.classList.remove('hidden');
      els.historyNoMatch.classList.add('hidden');
      els.historyPaneBar.classList.add('hidden');
      els.historyCardsGrid.classList.add('hidden');
      renderBulkBar([]);
      return;
    }

    els.historyEmptyState.classList.add('hidden');
    els.historyPaneBar.classList.remove('hidden');
    els.historyResultHint.textContent = t('toolbar.showingCount', {
      shown: visible.length,
      total: state.historyItems.length,
    });

    const allVisSelected =
      visible.length > 0 && visible.every(i => state.historySelectedIds.has(i.id));
    els.selectAllHistoryBtn.textContent = allVisSelected ? t('sel.unall') : t('sel.all');

    const extraDupCount = visible.filter(i => i.isDuplicate && !i.dupRecommendedKeep).length;
    els.selectExtraHistoryDupBtn.classList.toggle(
      'hidden',
      state.historyFilter !== 'duplicates' || extraDupCount === 0
    );

    els.historyCardsGrid.innerHTML = '';
    if (visible.length === 0) {
      els.historyNoMatch.classList.remove('hidden');
      els.historyCardsGrid.classList.add('hidden');
      els.historyNoMatchTitle.textContent =
        state.historyFilter === 'duplicates' ? t('gallery.noDupTitle') : t('gallery.noMatchTitle');
      els.historyNoMatchDesc.textContent =
        state.historyFilter === 'duplicates' ? t('gallery.noDupDesc') : t('gallery.noMatchDesc');
      renderBulkBar([]);
      return;
    }

    els.historyNoMatch.classList.add('hidden');
    els.historyCardsGrid.classList.remove('hidden');
    const frag = document.createDocumentFragment();
    for (const item of visible) {
      frag.appendChild(
        buildPhotoCard({ ...item, status: 'done' }, { isHistory: true, visibleList: visible })
      );
    }
    els.historyCardsGrid.appendChild(frag);
    renderBulkBar(visible);
  }

  function renderAll() {
    renderSummary();
    updateSidebarCounts();
    if (state.view === 'workspace') renderWorkspace();
    else if (state.view === 'history') renderHistory();
    else els.bulkBar.classList.add('hidden');
  }

  /* ==================== DATA ACTIONS ==================== */
  function scheduleWorkspaceDupScan() {
    if (state.dupScanTimer) clearTimeout(state.dupScanTimer);
    state.dupScanTimer = setTimeout(() => {
      state.dupScanTimer = null;
      if (state.items.length >= 2) {
        scanDuplicatesForScope('workspace', { silent: true });
      }
    }, 450);
  }

  async function scanDuplicatesForScope(scope, { silent = false } = {}) {
    const res = await api.scanDuplicates({ scope, sensitivity: state.prefs.dupSensitivity });
    if (!res?.ok) return res;

    const metaMap = res.itemsMeta || {};
    const targetList = scope === 'history' ? state.historyItems : state.items;
    for (const item of targetList) {
      const m = metaMap[item.id];
      if (m) {
        item.isDuplicate = Boolean(m.isDuplicate);
        item.dupGroupId = m.dupGroupId || null;
        item.dupType = m.dupType || null;
        item.dupIsExactCopy = Boolean(m.dupIsExactCopy);
        item.dupRecommendedKeep = Boolean(m.dupRecommendedKeep);
        item.dupDistance = m.dupDistance ?? null;
      } else {
        item.isDuplicate = false;
        item.dupGroupId = null;
        item.dupType = null;
        item.dupIsExactCopy = false;
        item.dupRecommendedKeep = false;
        item.dupDistance = null;
      }
    }

    renderAll();

    if (!silent) {
      if (res.groupCount > 0) {
        showNotice(t('notice.dupFound', { count: res.duplicateCount, groups: res.groupCount }), {
          type: 'warn',
        });
      } else {
        showNotice(t('notice.dupNone'), { type: 'success' });
      }
    }
    return res;
  }

  async function loadHistory() {
    try {
      const items = await api.getHistory();
      state.historyItems = Array.isArray(items) ? items : [];
      state.historySelectedIds.clear();
      renderAll();
      if (state.historyItems.length >= 2) {
        await scanDuplicatesForScope('history', { silent: true });
      }
    } catch {
      showNotice(t('history.readErr'), { type: 'error' });
    }
  }

  async function ingestPaths(paths, mode = 'analyze') {
    if (!Array.isArray(paths) || paths.length === 0) return;
    if (state.view !== 'workspace') switchView('workspace');

    const result = await api.ingestFiles({ paths, mode });
    if (Array.isArray(result.accepted) && result.accepted.length > 0) {
      state.items = result.accepted.concat(state.items);
      if (state.items.length >= 2) {
        await scanDuplicatesForScope('workspace', { silent: mode !== 'duplicates' });
      } else {
        renderAll();
      }
    }

    if (mode === 'analyze' && result.missingKey) {
      showNotice(t('notice.missingKey'), { type: 'warn', showSettings: true });
    } else if (Array.isArray(result.rejected) && result.rejected.length > 0) {
      const first = result.rejected[0];
      showNotice(
        t('notice.rejected', {
          n: result.rejected.length,
          name: first.fileName,
          reason: first.reason,
        }),
        { type: 'error' }
      );
    } else if (result.skippedDuplicates > 0) {
      showNotice(t('notice.skippedDup', { n: result.skippedDuplicates }), { type: 'info' });
    }
  }

  async function handlePickFiles(mode = 'analyze') {
    const picked = await api.pickFiles();
    if (!picked || picked.canceled || !picked.filePaths?.length) return;
    await ingestPaths(picked.filePaths, mode);
  }

  async function handlePickFolder(mode = 'analyze') {
    const picked = await api.pickFolder();
    if (!picked || picked.canceled || !picked.filePaths?.length) return;
    await ingestPaths(picked.filePaths, mode);
  }

  async function handleRetryItem(itemId) {
    const item = state.items.find(i => i.id === itemId);
    if (item) {
      item.status = 'queued';
      item.errorCode = null;
      item.errorMessage = null;
      renderAll();
    }
    const res = await api.retryItem(itemId);
    if (!res?.ok) {
      showNotice(res?.message || t('notice.retryErr'), { type: 'error' });
    }
  }

  async function handleRetryFailed() {
    const errorItems = state.items.filter(i => i.status === 'error');
    if (errorItems.length === 0) {
      showNotice(t('notice.retryNone'), { type: 'info' });
      return;
    }
    els.retryFailedBtn.disabled = true;
    try {
      const res = await api.retryFailed();
      if (!res?.ok) {
        showNotice(res?.message || t('notice.retryErr'), {
          type: 'error',
          showSettings: res?.errorCode === 'MISSING_KEY',
        });
        return;
      }
      for (const item of errorItems) {
        item.status = 'queued';
        item.errorCode = null;
        item.errorMessage = null;
      }
      if (state.filter === 'error') state.filter = 'all';
      renderAll();
      showNotice(t('notice.retryOk', { n: res.count || errorItems.length }), { type: 'success' });
    } finally {
      els.retryFailedBtn.disabled = false;
    }
  }

  async function handleAnalyzeLocal() {
    const res = await api.analyzeLocal();
    if (!res?.ok) {
      showNotice(res?.message || t('notice.missingKey'), {
        type: 'warn',
        showSettings: res?.errorCode === 'MISSING_KEY',
      });
      return;
    }
    if (res.count > 0) {
      showNotice(t('notice.retryOk', { n: res.count }), { type: 'success' });
    }
  }

  /* ==================== DELETE CONFIRM ==================== */
  function openDeleteConfirm(itemsToDelete, scope) {
    const cleanItems = (Array.isArray(itemsToDelete) ? itemsToDelete : []).filter(
      i => i && i.filePath
    );
    if (cleanItems.length === 0) return;
    state.pendingDeleteRequest = { items: cleanItems, scope };
    const count = cleanItems.length;
    els.deleteConfirmDesc.textContent =
      count === 1
        ? t('del.single', { name: cleanItems[0].fileName || t('card.defaultName') })
        : t('del.multi', { n: count });

    const preview = cleanItems.slice(0, 8).map(i => `• ${i.fileName || i.filePath}`);
    if (cleanItems.length > 8) preview.push(t('del.more', { n: cleanItems.length - 8 }));
    els.deleteConfirmFilesList.textContent = preview.join('\n');
    els.deleteConfirmModal.classList.remove('hidden');
  }

  function closeDeleteConfirm() {
    state.pendingDeleteRequest = null;
    els.deleteConfirmModal.classList.add('hidden');
  }

  async function executePendingDelete() {
    const req = state.pendingDeleteRequest;
    if (!req?.items?.length) {
      closeDeleteConfirm();
      return;
    }
    els.confirmDeleteBtn.disabled = true;
    try {
      const res = await api.deleteFiles({
        items: req.items.map(i => ({ id: i.id, filePath: i.filePath })),
      });

      const deletedIdSet = new Set(res?.deletedIds || []);
      const deletedPathSet = new Set((res?.deletedPaths || []).map(U.normalizePathKey));
      const isDeleted = item =>
        deletedIdSet.has(item.id) ||
        (item.filePath && deletedPathSet.has(U.normalizePathKey(item.filePath)));

      state.items = state.items.filter(i => !isDeleted(i));
      state.historyItems = state.historyItems.filter(i => !isDeleted(i));
      for (const id of deletedIdSet) {
        state.selectedIds.delete(id);
        state.historySelectedIds.delete(id);
      }

      if (state.activeDetailItem && isDeleted(state.activeDetailItem)) closeDetailModal();
      if (!els.compareModal.classList.contains('hidden')) closeCompareModal();

      closeDeleteConfirm();
      renderAll();
      if (state.items.length >= 2) scheduleWorkspaceDupScan();
      if (state.view === 'history' && state.historyItems.length >= 2) {
        await scanDuplicatesForScope('history', { silent: true });
      }

      const deletedCount = (res?.deletedPaths || []).length;
      const failedCount = (res?.failed || []).length;
      if (deletedCount > 0 && failedCount === 0) {
        showNotice(t('notice.delOk', { n: deletedCount }), { type: 'success' });
      } else if (deletedCount > 0 && failedCount > 0) {
        showNotice(
          t('notice.delPartial', {
            ok: deletedCount,
            fail: failedCount,
            msg: res.failed[0].message,
          }),
          { type: 'warn' }
        );
      } else {
        showNotice(res?.failed?.[0]?.message || t('notice.delErr'), { type: 'error' });
      }
    } finally {
      els.confirmDeleteBtn.disabled = false;
    }
  }

  /* ==================== DETAIL MODAL & OVERRIDE ==================== */
  async function openDetailModal(item, visibleList = [], isHistory = false) {
    if (!item) return;
    state.activeDetailItem = item;
    state.activeDetailList = visibleList.length
      ? visibleList
      : isHistory
        ? state.historyItems
        : state.items;

    const idx = state.activeDetailList.findIndex(i => i.id === item.id);
    els.detailPrevBtn.disabled = idx <= 0;
    els.detailNextBtn.disabled = idx === -1 || idx >= state.activeDetailList.length - 1;

    els.detailTitle.textContent = item.fileName || t('detail.title');
    els.detailPreviewImg.src = item.thumbnailDataUrl || '';
    els.detailPreviewImg.alt = item.fileName || t('card.defaultName');

    const isDone = isHistory || item.status === 'done';
    const decisionLabel = item.decision === 'review' ? t('card.badgeReview') : t('card.badgeKeep');
    els.detailReasonBox.className =
      'status-box' + (item.decision === 'keep' ? ' ok' : item.decision === 'review' ? ' warn' : '');
    els.detailReasonBox.textContent = isDone
      ? t('detail.suggest', { dec: decisionLabel, reason: item.reason || t('card.doneFallback') })
      : t('card.localHint');

    els.detailOverrideBar.classList.toggle('hidden', !isDone);
    els.overrideKeepBtn.classList.toggle('active', item.decision === 'keep');
    els.overrideReviewBtn.classList.toggle('active', item.decision === 'review');
    els.overrideCategorySelect.value = U.resolveCategory(item);

    els.compareGroupBtn.classList.toggle('hidden', !item.isDuplicate);

    const q = qualityLabelAndDot(isDone ? item.quality : null);
    const metaRows = [
      { label: t('detail.cat'), value: isDone ? t('cat.' + U.resolveCategory(item)) : '—' },
      { label: t('detail.quality'), value: isDone ? q.label : t('card.localQuality') },
      { label: t('detail.size'), value: U.formatBytes(item.fileSize) },
      {
        label: t('detail.dims'),
        value:
          item.originalWidth && item.originalHeight
            ? `${item.originalWidth} × ${item.originalHeight} px`
            : '—',
      },
      { label: t('detail.model'), value: item.model || 'Gemini' },
      {
        label: t('detail.date'),
        value: U.formatDate(item.analyzedAt || item.addedAt, state.prefs.lang),
      },
      {
        label: t('detail.dup'),
        value: item.isDuplicate
          ? t('detail.dupYes', {
              id: item.dupGroupId,
              type:
                item.dupType === 'exact'
                  ? t('card.dupExact')
                  : item.dupType === 'mixed'
                    ? t('card.dupMixed')
                    : t('card.dupSimilar'),
              keep: item.dupRecommendedKeep ? t('detail.dupBest') : '',
            })
          : t('detail.dupUnique'),
      },
      { label: t('detail.path'), value: item.filePath || '—' },
    ];

    els.detailMetaGrid.innerHTML = '';
    for (const row of metaRows) {
      const box = document.createElement('div');
      box.className = 'detail-meta-item';
      const lbl = document.createElement('div');
      lbl.className = 'detail-meta-label';
      lbl.textContent = row.label;
      const val = document.createElement('div');
      val.className = 'detail-meta-value num';
      val.textContent = row.value;
      box.appendChild(lbl);
      box.appendChild(val);
      els.detailMetaGrid.appendChild(box);
    }

    els.detailModal.classList.remove('hidden');

    if (item.filePath && !item.fileMissing) {
      const highRes = await api.getDetailPreview(item.filePath);
      if (highRes && state.activeDetailItem?.id === item.id) {
        els.detailPreviewImg.src = highRes;
      }
    }
  }

  function stepDetail(delta) {
    if (!state.activeDetailItem || !state.activeDetailList.length) return;
    const idx = state.activeDetailList.findIndex(i => i.id === state.activeDetailItem.id);
    const nextIdx = idx + delta;
    if (nextIdx >= 0 && nextIdx < state.activeDetailList.length) {
      openDetailModal(
        state.activeDetailList[nextIdx],
        state.activeDetailList,
        state.view === 'history'
      );
    }
  }

  function closeDetailModal() {
    state.activeDetailItem = null;
    els.detailModal.classList.add('hidden');
  }

  async function applyManualOverride(patch) {
    const item = state.activeDetailItem;
    if (!item) return;
    const res = await api.updateItemMeta({ id: item.id, ...patch });
    if (!res?.ok) return;

    Object.assign(item, patch, { userOverridden: true });
    for (const arr of [state.items, state.historyItems]) {
      const target = arr.find(i => i.id === item.id);
      if (target) Object.assign(target, patch, { userOverridden: true });
    }
    els.overrideKeepBtn.classList.toggle('active', item.decision === 'keep');
    els.overrideReviewBtn.classList.toggle('active', item.decision === 'review');
    els.overrideCategorySelect.value = U.resolveCategory(item);
    renderAll();
    showNotice(t('notice.overrideSaved'), { type: 'success' });
  }

  /* ==================== SIDE-BY-SIDE COMPARE ==================== */
  function openCompareItems(itemsToCompare, scope) {
    if (!itemsToCompare || itemsToCompare.length < 2) return;
    els.compareGrid.innerHTML = '';

    for (const item of itemsToCompare) {
      const card = document.createElement('div');
      card.className = `compare-card${item.dupRecommendedKeep ? ' best' : ''}`;

      const imgWrap = document.createElement('div');
      imgWrap.className = 'compare-img-wrap';
      if (item.thumbnailDataUrl) {
        const img = document.createElement('img');
        img.src = item.thumbnailDataUrl;
        img.alt = item.fileName || '';
        imgWrap.appendChild(img);
        if (item.filePath) {
          api.getDetailPreview(item.filePath).then(hi => {
            if (hi) img.src = hi;
          });
        }
      }
      card.appendChild(imgWrap);

      const title = document.createElement('div');
      title.className = 'card-name num';
      title.textContent = item.fileName || t('card.defaultName');
      card.appendChild(title);

      const tags = document.createElement('div');
      tags.className = 'card-tags';
      if (item.dupRecommendedKeep) {
        const bestTag = document.createElement('span');
        bestTag.className = 'tag-chip';
        bestTag.style.borderColor = 'var(--ok)';
        bestTag.style.color = 'var(--ok)';
        bestTag.textContent = t('compare.best');
        tags.appendChild(bestTag);
      }
      if (item.dupIsExactCopy) {
        const ex = document.createElement('span');
        ex.className = 'tag-chip dup';
        ex.textContent = t('compare.exact');
        tags.appendChild(ex);
      } else if (typeof item.dupDistance === 'number') {
        const d = document.createElement('span');
        d.className = 'tag-chip dup';
        d.textContent = t('compare.dist', { d: item.dupDistance });
        tags.appendChild(d);
      }
      card.appendChild(tags);

      const meta = document.createElement('div');
      meta.className = 'compare-meta';
      const dimsSpan = document.createElement('span');
      dimsSpan.className = 'num';
      dimsSpan.dir = 'ltr';
      dimsSpan.textContent = `${item.originalWidth || '?'} × ${item.originalHeight || '?'} px`;
      const sizeSpan = document.createElement('span');
      sizeSpan.className = 'num';
      sizeSpan.dir = 'ltr';
      sizeSpan.textContent = U.formatBytes(item.fileSize);
      meta.appendChild(dimsSpan);
      meta.appendChild(document.createTextNode('·'));
      meta.appendChild(sizeSpan);
      if (item.quality) {
        meta.appendChild(document.createTextNode('·'));
        const qSpan = document.createElement('span');
        qSpan.textContent = t('q.' + item.quality);
        meta.appendChild(qSpan);
      }
      card.appendChild(meta);

      const btns = document.createElement('div');
      btns.className = 'modal-actions';
      const others = itemsToCompare.filter(x => x.id !== item.id);
      const keepBtn = document.createElement('button');
      keepBtn.type = 'button';
      keepBtn.className = 'btn-primary';
      keepBtn.textContent = t('compare.keepOnly');
      keepBtn.addEventListener('click', () => {
        openDeleteConfirm(
          others.map(o => ({ id: o.id, filePath: o.filePath, fileName: o.fileName })),
          scope
        );
      });
      btns.appendChild(keepBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger-soft';
      delBtn.textContent = t('compare.deleteThis');
      delBtn.addEventListener('click', () => {
        openDeleteConfirm(
          [{ id: item.id, filePath: item.filePath, fileName: item.fileName }],
          scope
        );
      });
      btns.appendChild(delBtn);
      card.appendChild(btns);

      els.compareGrid.appendChild(card);
    }
    els.compareModal.classList.remove('hidden');
  }

  function openCompareForGroup(groupId, isHistory = false) {
    const source = isHistory ? state.historyItems : state.items;
    const members = source
      .filter(i => i.dupGroupId === groupId)
      .sort((a, b) => (b.dupRecommendedKeep ? 1 : 0) - (a.dupRecommendedKeep ? 1 : 0));
    if (members.length >= 2) {
      openCompareItems(members, isHistory ? 'history' : 'workspace');
    }
  }

  function closeCompareModal() {
    els.compareModal.classList.add('hidden');
  }

  /* ==================== ORGANIZE & EXPORT ==================== */
  function openOrganizeModal(items) {
    if (!items || !items.length) return;
    state.pendingOrganizeItems = items;
    state.organizeMode = 'copy';
    for (const btn of els.orgModeBtns) {
      btn.classList.toggle('active', btn.dataset.orgMode === 'copy');
    }
    els.organizeDesc.textContent = t('org.desc', { n: items.length });
    els.organizeModal.classList.remove('hidden');
  }

  function closeOrganizeModal() {
    state.pendingOrganizeItems = [];
    els.organizeModal.classList.add('hidden');
  }

  async function executeOrganize() {
    const items = state.pendingOrganizeItems;
    if (!items.length) return closeOrganizeModal();
    els.confirmOrganizeBtn.disabled = true;
    try {
      const res = await api.organizeFiles({
        mode: state.organizeMode,
        groupByCategory: els.orgGroupByCatCheck.checked,
        items: items.map(i => ({ id: i.id, filePath: i.filePath, category: U.resolveCategory(i) })),
      });
      if (res?.canceled) return;
      if (Array.isArray(res.movedUpdates) && res.movedUpdates.length > 0) {
        const byId = new Map(res.movedUpdates.map(u => [u.id, u]));
        for (const arr of [state.items, state.historyItems]) {
          for (const item of arr) {
            const u = byId.get(item.id);
            if (u) {
              item.filePath = u.filePath;
              item.fileName = u.fileName;
            }
          }
        }
        renderAll();
      }
      closeOrganizeModal();
      const actionLabel = res.mode === 'move' ? t('org.moved') : t('org.copied');
      if (res.failed?.length) {
        showNotice(
          t('org.partial', {
            ok: res.processed,
            fail: res.failed.length,
            msg: res.failed[0].message,
          }),
          { type: 'warn' }
        );
      } else {
        showNotice(t('org.done', { action: actionLabel, n: res.processed, dest: res.destRoot }), {
          type: 'success',
        });
      }
    } finally {
      els.confirmOrganizeBtn.disabled = false;
    }
  }

  async function handleExport() {
    const scope = state.view === 'history' ? 'history' : 'workspace';
    const res = await api.exportResults({ scope, format: 'csv' });
    if (res?.ok && !res.canceled) {
      showNotice(
        t('notice.exportOk', { n: res.count, fmt: res.format.toUpperCase(), path: res.filePath }),
        { type: 'success' }
      );
    }
  }

  /* ==================== EVENTS ==================== */
  function bindEvents() {
    els.logoBtn.addEventListener('click', () => switchView('workspace'));
    for (const btn of els.navButtons) {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    }

    els.addPhotosBtn.addEventListener('click', () => handlePickFiles('analyze'));
    els.emptyAddBtn.addEventListener('click', () => handlePickFiles('analyze'));
    els.addFolderBtn.addEventListener('click', () => handlePickFolder('analyze'));
    els.emptyFolderBtn.addEventListener('click', () => handlePickFolder('analyze'));
    els.addDupOnlyBtn.addEventListener('click', () => handlePickFolder('duplicates'));
    els.emptyDupOnlyBtn.addEventListener('click', () => handlePickFolder('duplicates'));

    els.goWorkspaceFromHistoryBtn.addEventListener('click', () => switchView('workspace'));
    els.goWorkspaceFromHowBtn.addEventListener('click', () => switchView('workspace'));

    els.themeToggleBtn.addEventListener('click', cycleTheme);
    els.langToggleBtn.addEventListener('click', () =>
      applyLanguage(state.prefs.lang === 'ar' ? 'en' : 'ar')
    );
    systemDarkMq.addEventListener('change', () => {
      if (state.prefs.themeMode === 'system') applyTheme('system', { persist: false });
    });

    els.keyStatusBtn.addEventListener('click', () => openSettingsModal('api'));
    els.openSettingsBtn.addEventListener('click', () => openSettingsModal('api'));
    els.openAboutBtn.addEventListener('click', () => openSettingsModal('about'));
    els.emptySettingsBtn.addEventListener('click', () => openSettingsModal('api'));
    els.noticeSettingsBtn.addEventListener('click', () => openSettingsModal('api'));
    els.noticeCloseBtn.addEventListener('click', hideNotice);

    for (const btn of els.filterBtns) {
      btn.addEventListener('click', async () => {
        const nextFilter = btn.dataset.filter || 'all';
        if (state.view === 'history') {
          state.historyFilter = nextFilter;
          if (nextFilter === 'duplicates')
            await scanDuplicatesForScope('history', { silent: false });
          else renderAll();
        } else {
          state.filter = nextFilter;
          if (nextFilter === 'duplicates')
            await scanDuplicatesForScope('workspace', { silent: false });
          else renderAll();
        }
      });
    }

    for (const btn of els.catBtns) {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.cat || 'all';
        if (state.view === 'history') state.historyCategoryFilter = nextCat;
        else state.categoryFilter = nextCat;
        renderAll();
      });
    }

    els.searchInput.addEventListener('input', () => {
      state.searchQuery = els.searchInput.value;
      renderAll();
    });
    els.qualityFilterSelect.addEventListener('change', () => {
      state.qualityFilter = els.qualityFilterSelect.value;
      renderAll();
    });
    els.sortSelect.addEventListener('change', () => {
      state.sortOrder = els.sortSelect.value;
      renderAll();
    });

    els.gridViewBtn.addEventListener('click', () => {
      state.viewMode = 'grid';
      localStorage.setItem('picsense-view', 'grid');
      renderAll();
    });
    els.listViewBtn.addEventListener('click', () => {
      state.viewMode = 'list';
      localStorage.setItem('picsense-view', 'list');
      renderAll();
    });

    els.analyzeLocalBtn.addEventListener('click', handleAnalyzeLocal);
    els.retryFailedBtn.addEventListener('click', handleRetryFailed);
    els.exportBtn.addEventListener('click', handleExport);

    els.pauseResumeQueueBtn.addEventListener('click', async () => {
      if (state.queueState.paused) {
        state.queueState = await api.resumeQueue();
      } else {
        state.queueState = await api.pauseQueue();
      }
      renderSummary();
    });
    els.cancelQueueBtn.addEventListener('click', async () => {
      state.queueState = await api.cancelQueue();
      showNotice(t('notice.queueCancelled'), { type: 'info' });
      renderAll();
    });

    els.resetWorkspaceFiltersBtn.addEventListener('click', () => {
      state.filter = 'all';
      state.categoryFilter = 'all';
      state.qualityFilter = 'all';
      state.searchQuery = '';
      els.searchInput.value = '';
      els.qualityFilterSelect.value = 'all';
      renderAll();
    });
    els.resetHistoryFiltersBtn.addEventListener('click', () => {
      state.historyFilter = 'all';
      state.historyCategoryFilter = 'all';
      state.qualityFilter = 'all';
      state.searchQuery = '';
      els.searchInput.value = '';
      els.qualityFilterSelect.value = 'all';
      renderAll();
    });

    const toggleSelectAll = scope => {
      const visible = getFilteredItems(scope);
      const selSet = scope === 'history' ? state.historySelectedIds : state.selectedIds;
      const allSelected = visible.length > 0 && visible.every(i => selSet.has(i.id));
      for (const item of visible) {
        if (allSelected) selSet.delete(item.id);
        else selSet.add(item.id);
      }
      renderAll();
    };
    const selectExtraDup = scope => {
      const visible = getFilteredItems(scope);
      const selSet = scope === 'history' ? state.historySelectedIds : state.selectedIds;
      for (const item of visible) {
        if (item.isDuplicate && !item.dupRecommendedKeep) selSet.add(item.id);
        else if (item.dupRecommendedKeep) selSet.delete(item.id);
      }
      renderAll();
    };

    els.selectAllWorkspaceBtn.addEventListener('click', () => toggleSelectAll('workspace'));
    els.selectExtraDuplicatesBtn.addEventListener('click', () => selectExtraDup('workspace'));
    els.scanDuplicatesNowBtn.addEventListener('click', () =>
      scanDuplicatesForScope('workspace', { silent: false })
    );
    els.organizeKeepBtn.addEventListener('click', () => {
      const keeps = state.items.filter(i => i.status === 'done' && i.decision === 'keep');
      openOrganizeModal(keeps);
    });
    els.selectAllHistoryBtn.addEventListener('click', () => toggleSelectAll('history'));
    els.selectExtraHistoryDupBtn.addEventListener('click', () => selectExtraDup('history'));

    els.bulkClearBtn.addEventListener('click', () => {
      currentSelectedSet().clear();
      renderAll();
    });
    els.bulkCompareBtn.addEventListener('click', () => {
      const visible = getFilteredItems(state.view);
      const sel = visible.filter(i => currentSelectedSet().has(i.id));
      openCompareItems(sel, state.view);
    });
    els.bulkOrganizeBtn.addEventListener('click', () => {
      const visible = getFilteredItems(state.view);
      const sel = visible.filter(i => currentSelectedSet().has(i.id));
      openOrganizeModal(sel);
    });
    els.bulkDeleteBtn.addEventListener('click', () => {
      // Only delete currently visible selected items to prevent accidental deletion of hidden items
      const visible = getFilteredItems(state.view);
      const sel = visible.filter(i => currentSelectedSet().has(i.id));
      openDeleteConfirm(sel, state.view);
    });

    els.clearHistoryBtn.addEventListener('click', async () => {
      if (!state.clearHistoryArmed) {
        state.clearHistoryArmed = true;
        els.clearHistoryBtn.textContent = t('history.clearArm');
        setTimeout(() => {
          state.clearHistoryArmed = false;
          els.clearHistoryBtn.textContent = t('history.clear');
        }, 4000);
        return;
      }
      state.clearHistoryArmed = false;
      els.clearHistoryBtn.textContent = t('history.clear');
      await api.clearHistory();
      state.historyItems = [];
      state.historySelectedIds.clear();
      renderAll();
      showNotice(t('history.clearedNotice'), { type: 'success' });
    });

    // Full-window drag and drop (files AND folders!)
    document.addEventListener('dragenter', e => {
      e.preventDefault();
      state.dragDepth += 1;
      els.dropOverlay.classList.remove('hidden');
    });
    document.addEventListener('dragover', e => e.preventDefault());
    document.addEventListener('dragleave', e => {
      e.preventDefault();
      state.dragDepth = Math.max(0, state.dragDepth - 1);
      if (state.dragDepth === 0) els.dropOverlay.classList.add('hidden');
    });
    document.addEventListener('drop', async e => {
      e.preventDefault();
      state.dragDepth = 0;
      els.dropOverlay.classList.add('hidden');
      const files = Array.from(e.dataTransfer?.files || []);
      const paths = files.map(f => api.getPathForFile(f)).filter(Boolean);
      if (paths.length > 0) {
        await ingestPaths(paths, state.settings.hasKey ? 'analyze' : 'duplicates');
      } else {
        showNotice(t('notice.dragErr'), { type: 'error' });
      }
    });

    // Settings modal
    els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    els.settingsModal.addEventListener('click', e => {
      if (e.target === els.settingsModal) closeSettingsModal();
    });
    for (const btn of els.settingsTabBtns) {
      btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
    }
    els.openAiStudioBtn.addEventListener('click', () => api.openAiStudio());
    els.githubBtn.addEventListener('click', () => api.openGithub());
    els.updateOpenBtn.addEventListener('click', () => api.openRelease());
    els.updateCheckBtn.addEventListener('click', async () => {
      els.updateCheckBtn.disabled = true;
      els.updateStatus.className = 'status-box';
      els.updateStatus.textContent = t('update.checking');
      els.updateOpenBtn.classList.add('hidden');
      try {
        const r = await api.checkUpdate();
        if (!r || !r.ok) {
          els.updateStatus.className = 'status-box err';
          els.updateStatus.textContent = t('update.fail');
        } else if (r.noRelease) {
          els.updateStatus.textContent = t('update.noRelease');
        } else if (r.isNewer) {
          els.updateStatus.className = 'status-box ok';
          els.updateStatus.textContent = t('update.available', {
            latest: r.latest,
            current: r.current,
          });
          els.updateOpenBtn.classList.remove('hidden');
        } else {
          els.updateStatus.className = 'status-box ok';
          els.updateStatus.textContent = t('update.upToDate', { v: r.current });
        }
      } catch {
        els.updateStatus.className = 'status-box err';
        els.updateStatus.textContent = t('update.fail');
      } finally {
        els.updateCheckBtn.disabled = false;
      }
    });

    els.toggleKeyVisibilityBtn.addEventListener('click', () => {
      const hidden = els.apiKeyInput.type === 'password';
      els.apiKeyInput.type = hidden ? 'text' : 'password';
      els.toggleKeyVisibilityBtn.textContent = hidden ? t('settings.hide') : t('settings.show');
    });
    els.saveKeyBtn.addEventListener('click', async () => {
      const raw = els.apiKeyInput.value.trim();
      if (!raw) return setSettingsFeedback(t('settings.enterFirst'), 'err');
      els.saveKeyBtn.disabled = true;
      try {
        const res = await api.saveApiKey(raw);
        if (!res?.ok) return setSettingsFeedback(res?.message || t('settings.saveErr'), 'err');
        els.apiKeyInput.value = '';
        await refreshSettings();
        setSettingsFeedback(t('settings.saveOk'), 'ok');
        hideNotice();
      } finally {
        els.saveKeyBtn.disabled = false;
      }
    });
    els.testKeyBtn.addEventListener('click', async () => {
      const candidate = els.apiKeyInput.value.trim();
      els.testKeyBtn.disabled = true;
      setSettingsFeedback(t('settings.testing'), 'info');
      try {
        const res = await api.testApiKey(candidate || undefined);
        setSettingsFeedback(
          res?.message || (res?.ok ? t('settings.testOk') : t('settings.testErr')),
          res?.ok ? 'ok' : 'err'
        );
      } finally {
        els.testKeyBtn.disabled = false;
      }
    });
    els.clearKeyBtn.addEventListener('click', async () => {
      els.clearKeyBtn.disabled = true;
      try {
        await api.clearApiKey();
        els.apiKeyInput.value = '';
        await refreshSettings();
        setSettingsFeedback(t('settings.cleared'), 'info');
      } finally {
        els.clearKeyBtn.disabled = false;
      }
    });

    for (const btn of els.themeSegBtns) {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
    }
    els.savePrefsBtn.addEventListener('click', async () => {
      const updated = await api.savePrefs({
        themeMode: state.prefs.themeMode,
        concurrency: Number(els.prefConcurrencySelect.value) || 2,
        dupSensitivity: els.prefSensitivitySelect.value,
        preferredModel: els.prefModelSelect.value,
        autoAnalyze: els.prefAutoAnalyzeCheck.checked,
        maxHistoryItems: Number(els.prefMaxHistoryInput.value) || 1000,
      });
      state.prefs = { ...state.prefs, ...updated };
      showNotice(t('prefs.savedNotice'), { type: 'success' });
      closeSettingsModal();
    });
    els.openDataFolderBtn.addEventListener('click', () => api.openDataFolder());
    els.resetPrefsBtn.addEventListener('click', async () => {
      const updated = await api.resetPrefs();
      state.prefs = { ...state.prefs, ...updated };
      applyLanguage(state.prefs.lang, { persist: false });
      applyTheme(state.prefs.themeMode, { persist: false });
      renderPrefsForm();
      showNotice(t('prefs.resetNotice'), { type: 'info' });
    });

    // Detail modal
    els.closeDetailBtn.addEventListener('click', closeDetailModal);
    els.closeDetailFooterBtn.addEventListener('click', closeDetailModal);
    els.detailModal.addEventListener('click', e => {
      if (e.target === els.detailModal) closeDetailModal();
    });
    els.detailPrevBtn.addEventListener('click', () => stepDetail(-1));
    els.detailNextBtn.addEventListener('click', () => stepDetail(1));
    els.overrideKeepBtn.addEventListener('click', () => applyManualOverride({ decision: 'keep' }));
    els.overrideReviewBtn.addEventListener('click', () =>
      applyManualOverride({ decision: 'review' })
    );
    els.overrideCategorySelect.addEventListener('change', () =>
      applyManualOverride({ category: els.overrideCategorySelect.value })
    );
    els.revealFileBtn.addEventListener('click', async () => {
      if (!state.activeDetailItem?.filePath) return;
      const res = await api.revealInFolder(state.activeDetailItem.filePath);
      if (!res?.ok) showNotice(res?.message || t('notice.revealErr'), { type: 'error' });
    });
    els.compareGroupBtn.addEventListener('click', () => {
      if (!state.activeDetailItem?.dupGroupId) return;
      openCompareForGroup(state.activeDetailItem.dupGroupId, state.view === 'history');
    });
    els.deleteDetailFileBtn.addEventListener('click', () => {
      if (!state.activeDetailItem?.filePath) return;
      openDeleteConfirm([state.activeDetailItem], state.view);
    });

    // Compare modal
    els.closeCompareBtn.addEventListener('click', closeCompareModal);
    els.closeCompareFooterBtn.addEventListener('click', closeCompareModal);
    els.compareModal.addEventListener('click', e => {
      if (e.target === els.compareModal) closeCompareModal();
    });

    // Organize modal
    els.closeOrganizeBtn.addEventListener('click', closeOrganizeModal);
    els.cancelOrganizeBtn.addEventListener('click', closeOrganizeModal);
    els.organizeModal.addEventListener('click', e => {
      if (e.target === els.organizeModal) closeOrganizeModal();
    });
    for (const btn of els.orgModeBtns) {
      btn.addEventListener('click', () => {
        state.organizeMode = btn.dataset.orgMode === 'move' ? 'move' : 'copy';
        for (const b of els.orgModeBtns) b.classList.toggle('active', b === btn);
      });
    }
    els.confirmOrganizeBtn.addEventListener('click', executeOrganize);

    // Delete confirm modal
    els.confirmDeleteBtn.addEventListener('click', executePendingDelete);
    els.cancelDeleteBtn.addEventListener('click', closeDeleteConfirm);
    els.closeDeleteModalBtn.addEventListener('click', closeDeleteConfirm);
    els.deleteConfirmModal.addEventListener('click', e => {
      if (e.target === els.deleteConfirmModal) closeDeleteConfirm();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (!els.deleteConfirmModal.classList.contains('hidden')) closeDeleteConfirm();
        else if (!els.organizeModal.classList.contains('hidden')) closeOrganizeModal();
        else if (!els.compareModal.classList.contains('hidden')) closeCompareModal();
        else if (!els.settingsModal.classList.contains('hidden')) closeSettingsModal();
        else if (!els.detailModal.classList.contains('hidden')) closeDetailModal();
        return;
      }

      if (!els.detailModal.classList.contains('hidden') && !typing) {
        const isRtl = state.prefs.lang !== 'en';
        if (e.key === 'ArrowRight') stepDetail(isRtl ? -1 : 1);
        else if (e.key === 'ArrowLeft') stepDetail(isRtl ? 1 : -1);
        return;
      }

      if (typing || state.view === 'how') return;
      if (
        !els.settingsModal.classList.contains('hidden') ||
        !els.deleteConfirmModal.classList.contains('hidden')
      )
        return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        toggleSelectAll(state.view);
      } else if (e.key === 'Delete') {
        const visible = getFilteredItems(state.view);
        const sel = visible.filter(i => currentSelectedSet().has(i.id));
        if (sel.length > 0) openDeleteConfirm(sel, state.view);
      }
    });

    api.onAnalysisUpdate(update => {
      if (!update?.id) return;
      const idx = state.items.findIndex(i => i.id === update.id);
      if (idx === -1) return;
      state.items[idx] = { ...state.items[idx], ...update };
      if (update.status === 'done') {
        scheduleWorkspaceDupScan();
      }
      renderAll();
    });

    if (typeof api.onQueueState === 'function') {
      api.onQueueState(qState => {
        state.queueState = qState || state.queueState;
        if (qState?.paused && qState.pauseReason === 'INVALID_KEY') {
          showNotice(t('queue.pausedInvalidKey'), { type: 'error', showSettings: true });
        } else if (qState?.paused && qState.pauseReason === 'RATE_LIMIT') {
          showNotice(t('queue.pausedRateLimit'), { type: 'warn' });
        }
        renderSummary();
      });
    }
  }

  async function init() {
    bindEvents();
    try {
      const [info, prefs, modelData] = await Promise.all([
        api.getAppInfo(),
        api.getPrefs ? api.getPrefs() : null,
        api.getModels ? api.getModels() : null,
      ]);
      if (info?.version) {
        if (els.sidebarVersion) els.sidebarVersion.textContent = 'v' + info.version;
        if (els.aboutVersionBadge) els.aboutVersionBadge.textContent = 'v' + info.version;
      }
      if (prefs) {
        state.prefs = { ...state.prefs, ...prefs };
      }
      if (modelData?.models) {
        state.models = modelData.models;
        state.defaultModel = modelData.defaultModel || '';
      }
    } catch {
      // ignore
    }

    applyLanguage(state.prefs.lang, { persist: false });
    applyTheme(state.prefs.themeMode, { persist: false });
    if (els.updateStatus) els.updateStatus.textContent = t('update.idle');
    await refreshSettings();
    renderAll();
  }

  init();
})();
