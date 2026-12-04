(() => {
  'use strict';

  const api = window.picsenseAPI;
  if (!api) return;

  const i18n = window.PicSenseI18n;
  const VALID_CATS = ['nature', 'people', 'animals', 'screenshot', 'documents', 'other'];
  const t = (key, vars) => (i18n ? i18n.t(state.lang, key, vars) : key);

  const state = {
    view: 'workspace',
    items: [],
    filter: 'all',
    categoryFilter: 'all',
    sortOrder: 'newest',
    viewMode: 'grid',
    selectedIds: new Set(),
    historyItems: [],
    historyFilter: 'all',
    historyCategoryFilter: 'all',
    historySelectedIds: new Set(),
    pendingDeleteRequest: null,
    settings: { hasKey: false, maskedKey: '', encryptionMethod: '' },
    activeDetailItem: null,
    clearHistoryArmed: false,
    theme: localStorage.getItem('picsense-theme') === 'dark' ? 'dark' : 'light',
    lang: localStorage.getItem('picsense-lang') === 'en' ? 'en' : 'ar',
    settingsTab: 'api'
  };

  const els = {
    navLinks: Array.from(document.querySelectorAll('.nav-link')),
    logoBtn: document.getElementById('logoBtn'),
    keyStatusPill: document.getElementById('keyStatusPill'),
    keyStatusText: document.getElementById('keyStatusText'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeToggleIcon: document.getElementById('themeToggleIcon'),
    themeToggleText: document.getElementById('themeToggleText'),
    langToggleBtn: document.getElementById('langToggleBtn'),
    langToggleText: document.getElementById('langToggleText'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    noticeBanner: document.getElementById('noticeBanner'),
    noticeText: document.getElementById('noticeText'),
    noticeSettingsBtn: document.getElementById('noticeSettingsBtn'),
    noticeCloseBtn: document.getElementById('noticeCloseBtn'),
    workspaceView: document.getElementById('workspaceView'),
    historyView: document.getElementById('historyView'),
    howItWorksView: document.getElementById('howItWorksView'),
    summaryTotal: document.getElementById('summaryTotal'),
    summaryBarKeep: document.getElementById('summaryBarKeep'),
    summaryBarRev: document.getElementById('summaryBarRev'),
    summaryKeepText: document.getElementById('summaryKeepText'),
    summaryRevText: document.getElementById('summaryRevText'),
    summaryMetaText: document.getElementById('summaryMetaText'),
    uploadZone: document.getElementById('uploadZone'),
    addPhotosBtn: document.getElementById('addPhotosBtn'),
    gallerySection: document.getElementById('gallerySection'),
    workspaceFilters: Array.from(document.querySelectorAll('#workspaceFilters .filter')),
    workspaceCatChips: Array.from(document.querySelectorAll('#workspaceCategoryFilters .cat-chip')),
    countAll: document.getElementById('countAll'),
    countKeep: document.getElementById('countKeep'),
    countReview: document.getElementById('countReview'),
    countDuplicates: document.getElementById('countDuplicates'),
    errorFilterBtn: document.getElementById('errorFilterBtn'),
    countError: document.getElementById('countError'),
    retryFailedBtn: document.getElementById('retryFailedBtn'),
    retryFailedCount: document.getElementById('retryFailedCount'),
    catCountAll: document.getElementById('catCountAll'),
    catCountNature: document.getElementById('catCountNature'),
    catCountPeople: document.getElementById('catCountPeople'),
    catCountAnimals: document.getElementById('catCountAnimals'),
    catCountScreenshot: document.getElementById('catCountScreenshot'),
    catCountDocuments: document.getElementById('catCountDocuments'),
    catCountOther: document.getElementById('catCountOther'),
    workspaceSelectionBar: document.getElementById('workspaceSelectionBar'),
    selectAllWorkspaceBtn: document.getElementById('selectAllWorkspaceBtn'),
    selectExtraDuplicatesBtn: document.getElementById('selectExtraDuplicatesBtn'),
    clearSelectionWorkspaceBtn: document.getElementById('clearSelectionWorkspaceBtn'),
    workspaceSelectionCount: document.getElementById('workspaceSelectionCount'),
    deleteSelectedWorkspaceBtn: document.getElementById('deleteSelectedWorkspaceBtn'),
    deleteSelectedWorkspaceCount: document.getElementById('deleteSelectedWorkspaceCount'),
    gridViewBtn: document.getElementById('gridViewBtn'),
    listViewBtn: document.getElementById('listViewBtn'),
    sortToggleBtn: document.getElementById('sortToggleBtn'),
    emptyGalleryState: document.getElementById('emptyGalleryState'),
    emptyStateDesc: document.getElementById('emptyStateDesc'),
    emptyAddBtn: document.getElementById('emptyAddBtn'),
    emptySettingsBtn: document.getElementById('emptySettingsBtn'),
    cardsGrid: document.getElementById('cardsGrid'),
    reviewCountBtn: document.getElementById('reviewCountBtn'),
    historyFilters: Array.from(document.querySelectorAll('#historyFilters .filter')),
    historyCatChips: Array.from(document.querySelectorAll('#historyCategoryFilters .cat-chip')),
    hCountAll: document.getElementById('hCountAll'),
    hCountKeep: document.getElementById('hCountKeep'),
    hCountReview: document.getElementById('hCountReview'),
    hCountDuplicates: document.getElementById('hCountDuplicates'),
    hCatCountAll: document.getElementById('hCatCountAll'),
    hCatCountNature: document.getElementById('hCatCountNature'),
    hCatCountPeople: document.getElementById('hCatCountPeople'),
    hCatCountAnimals: document.getElementById('hCatCountAnimals'),
    hCatCountScreenshot: document.getElementById('hCatCountScreenshot'),
    hCatCountDocuments: document.getElementById('hCatCountDocuments'),
    hCatCountOther: document.getElementById('hCatCountOther'),
    historySelectionBar: document.getElementById('historySelectionBar'),
    selectAllHistoryBtn: document.getElementById('selectAllHistoryBtn'),
    selectExtraHistoryDupBtn: document.getElementById('selectExtraHistoryDupBtn'),
    clearSelectionHistoryBtn: document.getElementById('clearSelectionHistoryBtn'),
    historySelectionCount: document.getElementById('historySelectionCount'),
    deleteSelectedHistoryBtn: document.getElementById('deleteSelectedHistoryBtn'),
    deleteSelectedHistoryCount: document.getElementById('deleteSelectedHistoryCount'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    historyEmptyState: document.getElementById('historyEmptyState'),
    historyCardsGrid: document.getElementById('historyCardsGrid'),
    goWorkspaceFromHistoryBtn: document.getElementById('goWorkspaceFromHistoryBtn'),
    goWorkspaceFromHowBtn: document.getElementById('goWorkspaceFromHowBtn'),
    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    openAiStudioBtn: document.getElementById('openAiStudioBtn'),
    updateStatus: document.getElementById('updateStatus'),
    updateCheckBtn: document.getElementById('updateCheckBtn'),
    updateOpenBtn: document.getElementById('updateOpenBtn'),
    githubBtn: document.getElementById('githubBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    toggleKeyVisibilityBtn: document.getElementById('toggleKeyVisibilityBtn'),
    settingsCurrentStatus: document.getElementById('settingsCurrentStatus'),
    settingsFeedback: document.getElementById('settingsFeedback'),
    saveKeyBtn: document.getElementById('saveKeyBtn'),
    testKeyBtn: document.getElementById('testKeyBtn'),
    clearKeyBtn: document.getElementById('clearKeyBtn'),
    settingsTabBtnApi: document.getElementById('settingsTabBtnApi'),
    settingsTabBtnAbout: document.getElementById('settingsTabBtnAbout'),
    settingsApiPanel: document.getElementById('settingsApiPanel'),
    settingsAboutPanel: document.getElementById('settingsAboutPanel'),
    aboutVersionBadge: document.getElementById('aboutVersionBadge'),
    detailModal: document.getElementById('detailModal'),
    closeDetailBtn: document.getElementById('closeDetailBtn'),
    closeDetailFooterBtn: document.getElementById('closeDetailFooterBtn'),
    detailTitle: document.getElementById('detailTitle'),
    detailPreviewImg: document.getElementById('detailPreviewImg'),
    detailReasonBox: document.getElementById('detailReasonBox'),
    detailMetaGrid: document.getElementById('detailMetaGrid'),
    revealFileBtn: document.getElementById('revealFileBtn'),
    deleteDetailFileBtn: document.getElementById('deleteDetailFileBtn'),
    deleteConfirmModal: document.getElementById('deleteConfirmModal'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    deleteConfirmDesc: document.getElementById('deleteConfirmDesc'),
    deleteConfirmFilesList: document.getElementById('deleteConfirmFilesList'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn')
  };
  function createSvg(paths, viewBox = '0 0 24 24', fill = 'none', stroke = 'currentColor') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', fill);
    svg.setAttribute('stroke', stroke);
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const d of paths) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat(state.lang === 'en' ? 'en-US' : 'ar', {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function qualityMeta(quality) {
    if (quality === 'high') return { label: t('q.high'), dotClass: 'quality-dot' };
    if (quality === 'medium') return { label: t('q.medium'), dotClass: 'quality-dot medium' };
    if (quality === 'low') return { label: t('q.low'), dotClass: 'quality-dot warn' };
    return { label: t('q.pending'), dotClass: 'quality-dot muted' };
  }

  function resolveCategory(item) {
    if (item && item.category && VALID_CATS.includes(item.category)) {
      return item.category;
    }
    const text = ((item?.fileName || '') + ' ' + (item?.reason || '')).toLowerCase();
    if (/screenshot|screen_shot|snip|لقطة شاشة|سكرين|شاشة الهاتف|واجهة|لقطة شاشه|شاشة تطبيق/.test(text)) return 'screenshot';
    if (/شخص|أشخاص|وجه|وجوه|عائلة|أصدقاء|طفل|أطفال|رجل|امرأة|بنت|ولد|بورتريه|صورة شخصية/.test(text)) return 'people';
    if (/حيوان|حيوانات|قط|قطة|كلب|طائر|طيور|عصفور|حصان|سمك/.test(text)) return 'animals';
    if (/طبيعة|شجرة|أشجار|بحر|شاطئ|جبل|سماء|غروب|شروق|حديقة|زهور|ورد|نبات|غابة|نهر|منظر طبيعي|ثلج/.test(text)) return 'nature';
    if (/مستند|وثيقة|فاتورة|إيصال|هوية|بطاقة|ورقة|كتاب|صفحة|جدول/.test(text)) return 'documents';
    return 'other';
  }

  function categoryLabel(category) {
    const key = VALID_CATS.includes(category) ? category : 'other';
    return t('cat.' + key);
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('picsense-theme', state.theme);
    if (els.themeToggleBtn) {
      els.themeToggleBtn.classList.toggle('is-dark-active', state.theme === 'dark');
      els.themeToggleBtn.title = t('theme.btnTitle');
    }
    if (els.themeToggleText) {
      els.themeToggleText.textContent = state.theme === 'dark' ? t('theme.toLight') : t('theme.toDark');
    }
    if (els.themeToggleIcon) {
      els.themeToggleIcon.innerHTML = state.theme === 'dark'
        ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
        : '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>';
    }
    if (typeof api.setTheme === 'function') api.setTheme(state.theme);
  }

  function applyLanguage(lang) {
    state.lang = lang === 'en' ? 'en' : 'ar';
    const isEn = state.lang === 'en';
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isEn ? 'ltr' : 'rtl';
    document.title = t('app.title');
    localStorage.setItem('picsense-lang', state.lang);
    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = t(el.dataset.i18n);
    }
    if (els.langToggleText) els.langToggleText.textContent = t('lang.switchTo');
    if (els.langToggleBtn) els.langToggleBtn.title = t('lang.btnTitle');
    if (els.gridViewBtn) els.gridViewBtn.title = t('gallery.gridTitle');
    if (els.listViewBtn) els.listViewBtn.title = t('gallery.listTitle');
    if (els.sortToggleBtn) {
      els.sortToggleBtn.textContent = state.sortOrder === 'newest' ? t('gallery.sortNewest') : t('gallery.sortOldest');
    }
    const dupBtn = document.getElementById('duplicatesFilterBtn');
    if (dupBtn) dupBtn.title = t('filter.duplicatesTitle');
    if (els.toggleKeyVisibilityBtn && els.apiKeyInput) {
      els.toggleKeyVisibilityBtn.textContent = els.apiKeyInput.type === 'text' ? t('settings.hide') : t('settings.show');
    }
    applyTheme(state.theme);
    renderKeyStatus();
    renderGallery();
    if (state.view === 'history') renderHistory();
    if (typeof api.setLang === 'function') api.setLang(state.lang);
  }

  function switchSettingsTab(tab) {
    state.settingsTab = tab === 'about' ? 'about' : 'api';
    const isAbout = state.settingsTab === 'about';
    els.settingsTabBtnApi?.classList.toggle('active', !isAbout);
    els.settingsTabBtnAbout?.classList.toggle('active', isAbout);
    els.settingsApiPanel?.classList.toggle('hidden', isAbout);
    els.settingsAboutPanel?.classList.toggle('hidden', !isAbout);
  }

  function matchesPrimaryFilter(item, filterValue) {
    if (filterValue === 'keep') return item.status === 'done' && item.decision === 'keep';
    if (filterValue === 'review') return item.status === 'done' && item.decision === 'review';
    if (filterValue === 'duplicates') return Boolean(item.isDuplicate);
    if (filterValue === 'error') return item.status === 'error';
    return true;
  }

  function showNotice(text, { type = 'warn', showSettings = false } = {}) {
    els.noticeText.textContent = text;
    els.noticeBanner.className = `notice-banner ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`.trim();
    els.noticeSettingsBtn.classList.toggle('hidden', !showSettings);
  }

  function hideNotice() {
    els.noticeBanner.classList.add('hidden');
  }

  function switchView(nextView) {
    state.view = nextView;
    els.workspaceView.classList.toggle('hidden', nextView !== 'workspace');
    els.historyView.classList.toggle('hidden', nextView !== 'history');
    els.howItWorksView.classList.toggle('hidden', nextView !== 'how');

    for (const btn of els.navLinks) {
      btn.classList.toggle('active', btn.dataset.view === nextView);
    }

    if (nextView === 'history') {
      loadHistory();
    }
  }

  function renderKeyStatus() {
    if (state.settings.hasKey) {
      els.keyStatusPill.className = 'key-pill ready';
      els.keyStatusText.textContent = t('key.ready');
      els.emptySettingsBtn.classList.add('hidden');
      els.emptyStateDesc.textContent = t('empty.descReady');
      els.settingsCurrentStatus.className = 'status-box ok';
      els.settingsCurrentStatus.textContent =
        t('key.savedStatus', { method: state.settings.encryptionMethod || 'safeStorage', masked: state.settings.maskedKey });
    } else {
      els.keyStatusPill.className = 'key-pill missing';
      els.keyStatusText.textContent = t('key.missing');
      els.emptySettingsBtn.classList.remove('hidden');
      els.emptyStateDesc.textContent = t('empty.descNoKey');
      els.settingsCurrentStatus.className = 'status-box';
      els.settingsCurrentStatus.textContent = t('key.missingStatus');
    }
  }

  async function refreshSettings() {
    state.settings = await api.getSettings();
    renderKeyStatus();
  }

  function renderSummary() {
    const doneItems = state.items.filter((i) => i.status === 'done');
    const keepItems = doneItems.filter((i) => i.decision === 'keep');
    const reviewItems = doneItems.filter((i) => i.decision === 'review');
    const activeItems = state.items.filter((i) => i.status === 'queued' || i.status === 'analyzing');
    const errorItems = state.items.filter((i) => i.status === 'error');
    const dupItems = state.items.filter((i) => Boolean(i.isDuplicate));

    const totalDone = doneItems.length;
    const keepCount = keepItems.length;
    const reviewCount = reviewItems.length;
    const errorCount = errorItems.length;

    els.summaryTotal.textContent = String(totalDone);
    els.summaryKeepText.textContent = t('summary.keepFmt', { n: keepCount });
    els.summaryRevText.textContent = t('summary.revFmt', { n: reviewCount });

    const keepPct = totalDone > 0 ? Math.round((keepCount / totalDone) * 100) : 0;
    const revPct = totalDone > 0 ? 100 - keepPct : 0;
    els.summaryBarKeep.style.width = `${keepPct}%`;
    els.summaryBarRev.style.width = `${revPct}%`;

    if (activeItems.length > 0) {
      els.summaryMetaText.textContent = t('summary.metaActive', { n: activeItems.length });
    } else if (errorCount > 0 && totalDone === 0) {
      els.summaryMetaText.textContent = t('summary.metaAllErr', { n: errorCount });
    } else if (totalDone > 0) {
      els.summaryMetaText.textContent =
        errorCount > 0
          ? t('summary.metaDoneErr', { done: totalDone, err: errorCount })
          : t('summary.metaDone');
    } else {
      els.summaryMetaText.textContent = t('summary.metaEmpty');
    }

    els.countAll.textContent = String(state.items.length);
    els.countKeep.textContent = String(keepCount);
    els.countReview.textContent = String(reviewCount);
    els.countDuplicates.textContent = String(dupItems.length);
    els.countError.textContent = String(errorCount);
    els.errorFilterBtn.classList.toggle('hidden', errorCount === 0 && state.filter !== 'error');

    els.retryFailedCount.textContent = String(errorCount);
    els.retryFailedBtn.classList.toggle('hidden', errorCount === 0);
    els.reviewCountBtn.textContent = t('reassure.reviewBtn', { n: reviewCount });
  }
  function toggleSelection(itemId, checked, isHistory) {
    const targetSet = isHistory ? state.historySelectedIds : state.selectedIds;
    if (checked) {
      targetSet.add(itemId);
    } else {
      targetSet.delete(itemId);
    }
    if (isHistory) {
      renderHistory();
    } else {
      renderGallery();
    }
  }

  function buildPhotoCard(item, { isHistory = false } = {}) {
    const targetSet = isHistory ? state.historySelectedIds : state.selectedIds;
    const isSelected = targetSet.has(item.id);

    const card = document.createElement('article');
    card.className = `card${isSelected ? ' selected' : ''}`;
    card.dataset.itemId = item.id;

    const imgWrap = document.createElement('div');
    imgWrap.className = 'card-img-wrap';

    // Checkbox in top-left for direct selection in EVERY tab
    const checkWrap = document.createElement('label');
    checkWrap.className = 'card-check-wrap';
    checkWrap.title = t('card.selectTitle');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'card-checkbox';
    checkbox.checked = isSelected;
    checkbox.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleSelection(item.id, checkbox.checked, isHistory);
    });
    checkWrap.addEventListener('click', (e) => e.stopPropagation());
    checkWrap.appendChild(checkbox);
    imgWrap.appendChild(checkWrap);

    if (item.thumbnailDataUrl) {
      const img = document.createElement('img');
      img.src = item.thumbnailDataUrl;
      img.alt = item.fileName || t('card.defaultName');
      imgWrap.appendChild(img);
    }

    const badge = document.createElement('span');
    if (item.status === 'queued' || item.status === 'analyzing') {
      badge.className = 'badge loading';
      badge.textContent = item.status === 'analyzing' ? t('card.badgeAnalyzing') : t('card.badgeQueued');
    } else if (item.status === 'error') {
      badge.className = 'badge error';
      badge.appendChild(createSvg(['M12 9v4', 'M12 17h.01']));
      badge.appendChild(document.createTextNode(t('card.badgeError')));
    } else if (item.decision === 'review') {
      badge.className = 'badge rev';
      badge.appendChild(createSvg(['M12 9v4', 'M12 17h.01']));
      badge.appendChild(document.createTextNode(t('card.badgeReview')));
    } else {
      badge.className = 'badge keep';
      badge.appendChild(createSvg(['M20 6L9 17l-5-5']));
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

    card.appendChild(imgWrap);

    const body = document.createElement('div');
    body.className = 'card-body';

    const nameEl = document.createElement('div');
    nameEl.className = 'card-name num';
    nameEl.textContent = item.fileName || t('card.defaultName');
    body.appendChild(nameEl);

    if (item.status === 'queued' || item.status === 'analyzing') {
      const sk1 = document.createElement('div');
      sk1.className = 'skeleton-line';
      const sk2 = document.createElement('div');
      sk2.className = 'skeleton-line short';
      body.appendChild(sk1);
      body.appendChild(sk2);
    } else if (item.status === 'error') {
      const desc = document.createElement('p');
      desc.className = 'card-desc error-text';
      desc.textContent = item.errorMessage || t('card.errFallback');
      body.appendChild(desc);
    } else {
      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = item.reason || t('card.doneFallback');
      body.appendChild(desc);
    }

    if (item.status === 'done' || item.isDuplicate) {
      const tags = document.createElement('div');
      tags.className = 'card-tags';
      if (item.status === 'done') {
        const catTag = document.createElement('span');
        catTag.className = 'cat-tag';
        catTag.textContent = categoryLabel(resolveCategory(item));
        tags.appendChild(catTag);
      }
      if (item.isDuplicate) {
        const dupTag = document.createElement('span');
        dupTag.className = 'dup-tag';
        dupTag.textContent = item.dupType === 'exact' ? t('card.dupExact') : t('card.dupSimilar');
        tags.appendChild(dupTag);
      }
      body.appendChild(tags);
    }

    const footer = document.createElement('div');
    footer.className = 'card-footer';

    const q = qualityMeta(item.status === 'done' ? item.quality : null);
    const qualityEl = document.createElement('div');
    qualityEl.className = 'quality';
    const dot = document.createElement('span');
    dot.className = q.dotClass;
    qualityEl.appendChild(dot);
    qualityEl.appendChild(
      document.createTextNode(item.status === 'error' ? t('card.failQuality') : q.label)
    );
    footer.appendChild(qualityEl);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    if (!isHistory && item.status === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn-retry';
      retryBtn.textContent = t('card.retry');
      retryBtn.addEventListener('click', () => handleRetryItem(item.id));
      actions.appendChild(retryBtn);

      if (item.errorCode === 'MISSING_KEY' || item.errorCode === 'INVALID_KEY') {
        const cfgBtn = document.createElement('button');
        cfgBtn.type = 'button';
        cfgBtn.className = 'btn-inline-settings';
        cfgBtn.textContent = t('nav.settings');
        cfgBtn.addEventListener('click', openSettingsModal);
        actions.appendChild(cfgBtn);
      }
    } else if (item.status === 'done') {
      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'details';
      detailBtn.textContent = t('card.details') + ' ';
      detailBtn.appendChild(createSvg(['M15 18l-6-6 6-6']));
      detailBtn.addEventListener('click', () => openDetailModal(item));
      actions.appendChild(detailBtn);
    }

    if (item.filePath) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-card-delete';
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

  function updateCategoryCounters(baseItems, countEls) {
    const counts = { all: baseItems.length, nature: 0, people: 0, animals: 0, screenshot: 0, documents: 0, other: 0 };
    for (const item of baseItems) {
      if (item.status !== 'done' && !item.decision) continue;
      const cat = resolveCategory(item);
      counts[cat] += 1;
    }
    countEls.all.textContent = String(counts.all);
    countEls.nature.textContent = String(counts.nature);
    countEls.people.textContent = String(counts.people);
    countEls.animals.textContent = String(counts.animals);
    countEls.screenshot.textContent = String(counts.screenshot);
    countEls.documents.textContent = String(counts.documents);
    countEls.other.textContent = String(counts.other);
  }
  function getFilteredWorkspaceItems() {
    let list = state.items.filter((i) => matchesPrimaryFilter(i, state.filter));

    if (state.categoryFilter !== 'all') {
      list = list.filter((i) => {
        if (i.status !== 'done') return false;
        const cat = resolveCategory(i);
        return cat === state.categoryFilter;
      });
    }

    if (state.filter === 'duplicates') {
      list.sort((a, b) => {
        const ga = a.dupGroupId || 999999;
        const gb = b.dupGroupId || 999999;
        if (ga !== gb) return ga - gb;
        return (b.dupRecommendedKeep ? 1 : 0) - (a.dupRecommendedKeep ? 1 : 0);
      });
      return list;
    }

    list.sort((a, b) => {
      const ta = new Date(a.addedAt || 0).getTime();
      const tb = new Date(b.addedAt || 0).getTime();
      return state.sortOrder === 'newest' ? tb - ta : ta - tb;
    });
    return list;
  }

  function renderSelectionBar({
    barEl,
    visibleItems,
    selectedSet,
    isDuplicatesView,
    selectAllBtn,
    selectExtraDupBtn,
    clearBtn,
    countLabelEl,
    deleteBtn,
    deleteCountEl
  }) {
    barEl.classList.toggle('hidden', visibleItems.length === 0);
    if (visibleItems.length === 0) return;

    const visibleIds = visibleItems.map((i) => i.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));
    selectAllBtn.textContent = allVisibleSelected ? t('sel.unall') : t('sel.all');

    const extraDupCount = visibleItems.filter((i) => i.isDuplicate && !i.dupRecommendedKeep).length;
    selectExtraDupBtn.classList.toggle('hidden', !isDuplicatesView || extraDupCount === 0);

    const selectedInScope = visibleItems.filter((i) => selectedSet.has(i.id)).length;
    clearBtn.classList.toggle('hidden', selectedInScope === 0);
    countLabelEl.textContent = selectedInScope > 0
      ? t('sel.count', { n: selectedInScope })
      : t('sel.prompt');
    deleteCountEl.textContent = String(selectedInScope);
    deleteBtn.disabled = selectedInScope === 0;
  }

  function renderGallery() {
    renderSummary();
    for (const btn of els.workspaceFilters) {
      btn.classList.toggle('active', btn.dataset.filter === state.filter);
    }
    for (const chip of els.workspaceCatChips) {
      chip.classList.toggle('active', chip.dataset.cat === state.categoryFilter);
    }

    const primaryMatched = state.items.filter((i) => matchesPrimaryFilter(i, state.filter));
    updateCategoryCounters(primaryMatched, {
      all: els.catCountAll,
      nature: els.catCountNature,
      people: els.catCountPeople,
      animals: els.catCountAnimals,
      screenshot: els.catCountScreenshot,
      documents: els.catCountDocuments,
      other: els.catCountOther
    });

    els.cardsGrid.classList.toggle('list-view', state.viewMode === 'list');
    els.gridViewBtn.classList.toggle('active', state.viewMode === 'grid');
    els.listViewBtn.classList.toggle('active', state.viewMode === 'list');
    els.sortToggleBtn.textContent = state.sortOrder === 'newest' ? t('gallery.sortNewest') : t('gallery.sortOldest');

    const visible = getFilteredWorkspaceItems();
    renderSelectionBar({
      barEl: els.workspaceSelectionBar,
      visibleItems: visible,
      selectedSet: state.selectedIds,
      isDuplicatesView: state.filter === 'duplicates',
      selectAllBtn: els.selectAllWorkspaceBtn,
      selectExtraDupBtn: els.selectExtraDuplicatesBtn,
      clearBtn: els.clearSelectionWorkspaceBtn,
      countLabelEl: els.workspaceSelectionCount,
      deleteBtn: els.deleteSelectedWorkspaceBtn,
      deleteCountEl: els.deleteSelectedWorkspaceCount
    });

    els.cardsGrid.innerHTML = '';

    if (state.items.length === 0) {
      els.emptyGalleryState.classList.remove('hidden');
      els.cardsGrid.classList.add('hidden');
      return;
    }

    els.emptyGalleryState.classList.add('hidden');
    els.cardsGrid.classList.remove('hidden');

    if (visible.length === 0) {
      const noMatch = document.createElement('div');
      noMatch.className = 'empty-state';
      const title = document.createElement('h3');
      title.className = 'empty-title';
      title.textContent = state.filter === 'duplicates'
        ? t('gallery.noDupTitle')
        : t('gallery.noMatchTitle');
      const sub = document.createElement('p');
      sub.className = 'empty-desc';
      sub.textContent = state.filter === 'duplicates'
        ? t('gallery.noDupDesc')
        : t('gallery.noMatchDesc');
      noMatch.appendChild(title);
      noMatch.appendChild(sub);
      els.cardsGrid.appendChild(noMatch);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of visible) {
      frag.appendChild(buildPhotoCard(item, { isHistory: false }));
    }
    els.cardsGrid.appendChild(frag);
  }

  function getFilteredHistoryItems() {
    let list = state.historyItems.filter((i) => {
      if (state.historyFilter === 'keep') return i.decision === 'keep';
      if (state.historyFilter === 'review') return i.decision === 'review';
      if (state.historyFilter === 'duplicates') return Boolean(i.isDuplicate);
      return true;
    });

    if (state.historyCategoryFilter !== 'all') {
      list = list.filter((i) => {
        const cat = resolveCategory(i);
        return cat === state.historyCategoryFilter;
      });
    }

    if (state.historyFilter === 'duplicates') {
      list.sort((a, b) => {
        const ga = a.dupGroupId || 999999;
        const gb = b.dupGroupId || 999999;
        if (ga !== gb) return ga - gb;
        return (b.dupRecommendedKeep ? 1 : 0) - (a.dupRecommendedKeep ? 1 : 0);
      });
    }
    return list;
  }

  function renderHistory() {
    const all = state.historyItems;
    const keepCount = all.filter((i) => i.decision === 'keep').length;
    const reviewCount = all.filter((i) => i.decision === 'review').length;
    const dupCount = all.filter((i) => Boolean(i.isDuplicate)).length;

    els.hCountAll.textContent = String(all.length);
    els.hCountKeep.textContent = String(keepCount);
    els.hCountReview.textContent = String(reviewCount);
    els.hCountDuplicates.textContent = String(dupCount);

    for (const btn of els.historyFilters) {
      btn.classList.toggle('active', btn.dataset.hfilter === state.historyFilter);
    }
    for (const chip of els.historyCatChips) {
      chip.classList.toggle('active', chip.dataset.hcat === state.historyCategoryFilter);
    }

    const primaryMatched = all.filter((i) => {
      if (state.historyFilter === 'keep') return i.decision === 'keep';
      if (state.historyFilter === 'review') return i.decision === 'review';
      if (state.historyFilter === 'duplicates') return Boolean(i.isDuplicate);
      return true;
    });
    updateCategoryCounters(primaryMatched, {
      all: els.hCatCountAll,
      nature: els.hCatCountNature,
      people: els.hCatCountPeople,
      animals: els.hCatCountAnimals,
      screenshot: els.hCatCountScreenshot,
      documents: els.hCatCountDocuments,
      other: els.hCatCountOther
    });

    const filtered = getFilteredHistoryItems();
    renderSelectionBar({
      barEl: els.historySelectionBar,
      visibleItems: filtered,
      selectedSet: state.historySelectedIds,
      isDuplicatesView: state.historyFilter === 'duplicates',
      selectAllBtn: els.selectAllHistoryBtn,
      selectExtraDupBtn: els.selectExtraHistoryDupBtn,
      clearBtn: els.clearSelectionHistoryBtn,
      countLabelEl: els.historySelectionCount,
      deleteBtn: els.deleteSelectedHistoryBtn,
      deleteCountEl: els.deleteSelectedHistoryCount
    });

    els.historyCardsGrid.innerHTML = '';
    if (filtered.length === 0) {
      els.historyEmptyState.classList.remove('hidden');
      els.historyCardsGrid.classList.add('hidden');
      return;
    }

    els.historyEmptyState.classList.add('hidden');
    els.historyCardsGrid.classList.remove('hidden');

    const frag = document.createDocumentFragment();
    for (const item of filtered) {
      frag.appendChild(buildPhotoCard({ ...item, status: 'done' }, { isHistory: true }));
    }
    els.historyCardsGrid.appendChild(frag);
  }
  async function scanDuplicatesForScope(scope, { silent = false } = {}) {
    const res = await api.scanDuplicates({ scope });
    if (!res?.ok) return res;

    const metaMap = res.itemsMeta || {};
    const targetList = scope === 'history' ? state.historyItems : state.items;
    for (const item of targetList) {
      const m = metaMap[item.id];
      if (m) {
        item.isDuplicate = Boolean(m.isDuplicate);
        item.dupGroupId = m.dupGroupId || null;
        item.dupType = m.dupType || null;
        item.dupRecommendedKeep = Boolean(m.dupRecommendedKeep);
      } else {
        item.isDuplicate = false;
        item.dupGroupId = null;
        item.dupType = null;
        item.dupRecommendedKeep = false;
      }
    }

    if (scope === 'history') {
      renderHistory();
    } else {
      renderGallery();
    }

    if (!silent) {
      if (res.groupCount > 0) {
        showNotice(t('notice.dupFound', { count: res.duplicateCount, groups: res.groupCount }), { type: 'warn' });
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
      await scanDuplicatesForScope('history', { silent: true });
      renderHistory();
    } catch {
      showNotice(t('history.readErr'), { type: 'error' });
    }
  }

  async function ingestPaths(paths) {
    if (!Array.isArray(paths) || paths.length === 0) return;

    const result = await api.ingestFiles(paths);
    if (Array.isArray(result.accepted) && result.accepted.length > 0) {
      state.items = result.accepted.concat(state.items);
      await scanDuplicatesForScope('workspace', { silent: true });
      renderGallery();
    }

    if (result.missingKey) {
      showNotice(
        t('notice.missingKey'),
        { type: 'warn', showSettings: true }
      );
    } else if (Array.isArray(result.rejected) && result.rejected.length > 0) {
      const first = result.rejected[0];
      showNotice(
        t('notice.rejected', { n: result.rejected.length, name: first.fileName, reason: first.reason }),
        { type: 'error' }
      );
    }
  }

  async function handlePickFiles() {
    const picked = await api.pickFiles();
    if (!picked || picked.canceled || !picked.filePaths?.length) return;
    await ingestPaths(picked.filePaths);
  }

  async function handleRetryItem(itemId) {
    const item = state.items.find((i) => i.id === itemId);
    if (item) {
      item.status = 'queued';
      item.errorCode = null;
      item.errorMessage = null;
      renderGallery();
    }
    const res = await api.retryItem(itemId);
    if (!res?.ok) {
      showNotice(res?.message || t('notice.retryErr'), { type: 'error' });
    }
  }

  async function handleRetryFailed() {
    const errorItems = state.items.filter((i) => i.status === 'error');
    if (errorItems.length === 0) return;

    els.retryFailedBtn.disabled = true;
    try {
      const res = await api.retryFailed();
      if (!res?.ok) {
        showNotice(
          res?.message || t('notice.retryErr'),
          { type: 'error', showSettings: res?.errorCode === 'MISSING_KEY' }
        );
        return;
      }

      for (const item of errorItems) {
        item.status = 'queued';
        item.errorCode = null;
        item.errorMessage = null;
      }
      if (state.filter === 'error') {
        state.filter = 'all';
      }
      renderGallery();
      showNotice(t('notice.retryOk', { n: res.count || errorItems.length }), { type: 'success' });
    } finally {
      els.retryFailedBtn.disabled = false;
    }
  }

  function openDeleteConfirm(itemsToDelete, scope) {
    const cleanItems = (Array.isArray(itemsToDelete) ? itemsToDelete : []).filter(
      (i) => i && i.filePath
    );
    if (cleanItems.length === 0) return;

    state.pendingDeleteRequest = { items: cleanItems, scope };
    const count = cleanItems.length;
    els.deleteConfirmDesc.textContent = count === 1
      ? t('del.single', { name: cleanItems[0].fileName || t('card.defaultName') })
      : t('del.multi', { n: count });

    const previewNames = cleanItems.slice(0, 6).map((i) => `• ${i.fileName || i.filePath}`);
    if (cleanItems.length > 6) {
      previewNames.push(t('del.more', { n: cleanItems.length - 6 }));
    }
    els.deleteConfirmFilesList.textContent = previewNames.join('\n');
    els.deleteConfirmFilesList.style.whiteSpace = 'pre-line';
    els.deleteConfirmModal.classList.remove('hidden');
  }

  function closeDeleteConfirm() {
    state.pendingDeleteRequest = null;
    els.deleteConfirmModal.classList.add('hidden');
  }

  async function executePendingDelete() {
    const req = state.pendingDeleteRequest;
    if (!req || !req.items?.length) {
      closeDeleteConfirm();
      return;
    }

    els.confirmDeleteBtn.disabled = true;
    try {
      const res = await api.deleteFiles({
        items: req.items.map((i) => ({ id: i.id, filePath: i.filePath }))
      });

      const deletedIdSet = new Set(res?.deletedIds || []);
      const deletedPathSet = new Set((res?.deletedPaths || []).map((p) => p.toLowerCase()));

      const isDeleted = (item) =>
        deletedIdSet.has(item.id) ||
        (item.filePath && deletedPathSet.has(item.filePath.toLowerCase()));

      state.items = state.items.filter((item) => !isDeleted(item));
      state.historyItems = state.historyItems.filter((item) => !isDeleted(item));

      for (const id of deletedIdSet) {
        state.selectedIds.delete(id);
        state.historySelectedIds.delete(id);
      }

      if (state.activeDetailItem && isDeleted(state.activeDetailItem)) {
        closeDetailModal();
      }


      if (state.items.length > 0) {
        await scanDuplicatesForScope('workspace', { silent: true });
      }
      if (state.view === 'history' && state.historyItems.length > 0) {
        await scanDuplicatesForScope('history', { silent: true });
      }

      renderGallery();
      if (state.view === 'history') {
        renderHistory();
      }

      closeDeleteConfirm();

      const deletedCount = (res?.deletedPaths || []).length;
      const failedCount = (res?.failed || []).length;
      if (deletedCount > 0 && failedCount === 0) {
        showNotice(t('notice.delOk', { n: deletedCount }), { type: 'success' });
      } else if (deletedCount > 0 && failedCount > 0) {
        showNotice(
          t('notice.delPartial', { ok: deletedCount, fail: failedCount, msg: res.failed[0].message }),
          { type: 'warn' }
        );
      } else {
        showNotice(
          res?.failed?.[0]?.message || t('notice.delErr'),
          { type: 'error' }
        );
      }
    } finally {
      els.confirmDeleteBtn.disabled = false;
    }
  }

  function setSettingsFeedback(message, type = 'info') {
    if (!message) {
      els.settingsFeedback.classList.add('hidden');
      els.settingsFeedback.textContent = '';
      return;
    }
    els.settingsFeedback.textContent = message;
    els.settingsFeedback.className = 'status-box' + (type === 'ok' ? ' ok' : type === 'err' ? ' err' : '');
  }

  function openSettingsModal() {
    els.apiKeyInput.value = '';
    els.apiKeyInput.type = 'password';
    els.toggleKeyVisibilityBtn.textContent = t('settings.show');
    setSettingsFeedback('');
    renderKeyStatus();
    els.settingsModal.classList.remove('hidden');
    els.apiKeyInput.focus();
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  async function handleSaveApiKey() {
    const raw = els.apiKeyInput.value.trim();
    if (!raw) {
      setSettingsFeedback(t('settings.enterFirst'), 'err');
      return;
    }
    els.saveKeyBtn.disabled = true;
    try {
      const res = await api.saveApiKey(raw);
      if (!res?.ok) {
        setSettingsFeedback(res?.message || t('settings.saveErr'), 'err');
        return;
      }
      els.apiKeyInput.value = '';
      await refreshSettings();
      setSettingsFeedback(t('settings.saveOk'), 'ok');
      hideNotice();
    } finally {
      els.saveKeyBtn.disabled = false;
    }
  }

  async function handleTestApiKey() {
    const candidate = els.apiKeyInput.value.trim();
    els.testKeyBtn.disabled = true;
    setSettingsFeedback(t('settings.testing'), 'info');
    try {
      const res = await api.testApiKey(candidate || undefined);
      if (res?.ok) {
        setSettingsFeedback(res.message || t('settings.testOk'), 'ok');
      } else {
        setSettingsFeedback(res?.message || t('settings.testErr'), 'err');
      }
    } finally {
      els.testKeyBtn.disabled = false;
    }
  }

  async function handleClearApiKey() {
    els.clearKeyBtn.disabled = true;
    try {
      await api.clearApiKey();
      els.apiKeyInput.value = '';
      await refreshSettings();
      setSettingsFeedback(t('settings.cleared'), 'info');
    } finally {
      els.clearKeyBtn.disabled = false;
    }
  }

  async function openDetailModal(item) {
    if (!item) return;
    state.activeDetailItem = item;
    els.detailTitle.textContent = item.fileName || t('detail.title');
    els.detailPreviewImg.src = item.thumbnailDataUrl || '';
    els.detailPreviewImg.alt = item.fileName || t('card.defaultName');

    const decisionLabel = item.decision === 'review' ? t('card.badgeReview') : t('card.badgeKeep');
    const q = qualityMeta(item.quality);
    els.detailReasonBox.className = 'status-box' + (item.decision === 'keep' ? ' ok' : '');
    els.detailReasonBox.textContent = t('detail.suggest', { dec: decisionLabel, reason: item.reason || t('card.doneFallback') });

    const metaRows = [
      { label: t('detail.cat'), value: categoryLabel(resolveCategory(item)) },
      { label: t('detail.quality'), value: q.label },
      { label: t('detail.size'), value: formatBytes(item.fileSize) },
      {
        label: t('detail.dims'),
        value: item.originalWidth && item.originalHeight ? `${item.originalWidth} × ${item.originalHeight} px` : '—'
      },
      { label: t('detail.model'), value: item.model || 'Gemini' },
      { label: t('detail.date'), value: formatDate(item.analyzedAt || item.addedAt) },
      {
        label: t('detail.dup'),
        value: item.isDuplicate
          ? t('detail.dupYes', { id: item.dupGroupId, type: item.dupType === 'exact' ? t('card.dupExact') : t('card.dupSimilar'), keep: item.dupRecommendedKeep ? t('detail.dupBest') : '' })
          : t('detail.dupUnique')
      },
      { label: t('detail.path'), value: item.filePath || '—' }
    ];

    els.detailMetaGrid.innerHTML = '';
    for (const row of metaRows) {
      const box = document.createElement('div');
      box.className = 'detail-meta-item';
      const lbl = document.createElement('div');
      lbl.className = 'detail-meta-label';
      lbl.textContent = row.label;
      const val = document.createElement('div');
      val.className = 'detail-meta-value';
      val.textContent = row.value;
      box.appendChild(lbl);
      box.appendChild(val);
      els.detailMetaGrid.appendChild(box);
    }

    els.detailModal.classList.remove('hidden');

    if (item.filePath) {
      const highRes = await api.getDetailPreview(item.filePath);
      if (highRes && state.activeDetailItem?.id === item.id) {
        els.detailPreviewImg.src = highRes;
      }
    }
  }

  function closeDetailModal() {
    state.activeDetailItem = null;
    els.detailModal.classList.add('hidden');
  }

  function bindEvents() {
    els.logoBtn.addEventListener('click', () => switchView('workspace'));
    for (const btn of els.navLinks) {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    }

    els.themeToggleBtn?.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
    els.langToggleBtn?.addEventListener('click', () => applyLanguage(state.lang === 'ar' ? 'en' : 'ar'));
    els.settingsTabBtnApi?.addEventListener('click', () => switchSettingsTab('api'));
    els.settingsTabBtnAbout?.addEventListener('click', () => switchSettingsTab('about'));
    els.openSettingsBtn.addEventListener('click', () => { switchSettingsTab('api'); openSettingsModal(); });
    els.emptySettingsBtn.addEventListener('click', openSettingsModal);
    els.noticeSettingsBtn.addEventListener('click', openSettingsModal);
    els.noticeCloseBtn.addEventListener('click', hideNotice);

    els.addPhotosBtn.addEventListener('click', handlePickFiles);
    els.emptyAddBtn.addEventListener('click', handlePickFiles);
    els.retryFailedBtn.addEventListener('click', handleRetryFailed);

    els.goWorkspaceFromHistoryBtn.addEventListener('click', () => switchView('workspace'));
    els.goWorkspaceFromHowBtn.addEventListener('click', () => switchView('workspace'));

    for (const btn of els.workspaceFilters) {
      btn.addEventListener('click', async () => {
        const nextFilter = btn.dataset.filter || 'all';
        state.filter = nextFilter;
        if (nextFilter === 'duplicates') {
          await scanDuplicatesForScope('workspace', { silent: false });
        } else {
          renderGallery();
        }
      });
    }

    for (const chip of els.workspaceCatChips) {
      chip.addEventListener('click', () => {
        state.categoryFilter = chip.dataset.cat || 'all';
        renderGallery();
      });
    }

    els.selectAllWorkspaceBtn.addEventListener('click', () => {
      const visible = getFilteredWorkspaceItems();
      const allSelected = visible.length > 0 && visible.every((i) => state.selectedIds.has(i.id));
      for (const item of visible) {
        if (allSelected) {
          state.selectedIds.delete(item.id);
        } else {
          state.selectedIds.add(item.id);
        }
      }
      renderGallery();
    });

    els.selectExtraDuplicatesBtn.addEventListener('click', () => {
      const visible = getFilteredWorkspaceItems();
      for (const item of visible) {
        if (item.isDuplicate && !item.dupRecommendedKeep) {
          state.selectedIds.add(item.id);
        } else if (item.dupRecommendedKeep) {
          state.selectedIds.delete(item.id);
        }
      }
      renderGallery();
    });

    els.clearSelectionWorkspaceBtn.addEventListener('click', () => {
      state.selectedIds.clear();
      renderGallery();
    });

    els.deleteSelectedWorkspaceBtn.addEventListener('click', () => {
      const visible = getFilteredWorkspaceItems();
      const selected = visible.filter((i) => state.selectedIds.has(i.id));
      const fallbackSelected = selected.length > 0
        ? selected
        : state.items.filter((i) => state.selectedIds.has(i.id));
      openDeleteConfirm(fallbackSelected, 'workspace');
    });

    els.gridViewBtn.addEventListener('click', () => {
      state.viewMode = 'grid';
      renderGallery();
    });
    els.listViewBtn.addEventListener('click', () => {
      state.viewMode = 'list';
      renderGallery();
    });
    els.sortToggleBtn.addEventListener('click', () => {
      state.sortOrder = state.sortOrder === 'newest' ? 'oldest' : 'newest';
      renderGallery();
    });

    els.reviewCountBtn.addEventListener('click', () => {
      state.filter = 'review';
      renderGallery();
      els.gallerySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    for (const btn of els.historyFilters) {
      btn.addEventListener('click', async () => {
        const nextFilter = btn.dataset.hfilter || 'all';
        state.historyFilter = nextFilter;
        if (nextFilter === 'duplicates') {
          await scanDuplicatesForScope('history', { silent: false });
        } else {
          renderHistory();
        }
      });
    }

    for (const chip of els.historyCatChips) {
      chip.addEventListener('click', () => {
        state.historyCategoryFilter = chip.dataset.hcat || 'all';
        renderHistory();
      });
    }

    els.selectAllHistoryBtn.addEventListener('click', () => {
      const visible = getFilteredHistoryItems();
      const allSelected = visible.length > 0 && visible.every((i) => state.historySelectedIds.has(i.id));
      for (const item of visible) {
        if (allSelected) {
          state.historySelectedIds.delete(item.id);
        } else {
          state.historySelectedIds.add(item.id);
        }
      }
      renderHistory();
    });

    els.selectExtraHistoryDupBtn.addEventListener('click', () => {
      const visible = getFilteredHistoryItems();
      for (const item of visible) {
        if (item.isDuplicate && !item.dupRecommendedKeep) {
          state.historySelectedIds.add(item.id);
        } else if (item.dupRecommendedKeep) {
          state.historySelectedIds.delete(item.id);
        }
      }
      renderHistory();
    });

    els.clearSelectionHistoryBtn.addEventListener('click', () => {
      state.historySelectedIds.clear();
      renderHistory();
    });

    els.deleteSelectedHistoryBtn.addEventListener('click', () => {
      const visible = getFilteredHistoryItems();
      const selected = visible.filter((i) => state.historySelectedIds.has(i.id));
      const fallbackSelected = selected.length > 0
        ? selected
        : state.historyItems.filter((i) => state.historySelectedIds.has(i.id));
      openDeleteConfirm(fallbackSelected, 'history');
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
      renderHistory();
      showNotice(t('history.clearedNotice'), { type: 'success' });
    });

    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', (e) => e.preventDefault());

    els.uploadZone.addEventListener('dragenter', (e) => {
      e.preventDefault();
      els.uploadZone.classList.add('drag-active');
    });
    els.uploadZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.uploadZone.classList.add('drag-active');
    });
    els.uploadZone.addEventListener('dragleave', (e) => {
      if (!els.uploadZone.contains(e.relatedTarget)) {
        els.uploadZone.classList.remove('drag-active');
      }
    });
    els.uploadZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      els.uploadZone.classList.remove('drag-active');
      const files = Array.from(e.dataTransfer?.files || []);
      const paths = files.map((f) => api.getPathForFile(f)).filter(Boolean);
      if (paths.length > 0) {
        await ingestPaths(paths);
      } else {
        showNotice(t('notice.dragErr'), { type: 'error' });
      }
    });

    els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettingsModal();
    });
    els.openAiStudioBtn.addEventListener('click', () => api.openAiStudio());
    els.githubBtn?.addEventListener('click', () => api.openGithub());
    els.updateOpenBtn?.addEventListener('click', () => api.openRelease());
    els.updateCheckBtn?.addEventListener('click', async () => {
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
          els.updateStatus.textContent = t('update.available', { latest: r.latest, current: r.current });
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
    els.saveKeyBtn.addEventListener('click', handleSaveApiKey);
    els.testKeyBtn.addEventListener('click', handleTestApiKey);
    els.clearKeyBtn.addEventListener('click', handleClearApiKey);

    els.closeDetailBtn.addEventListener('click', closeDetailModal);
    els.closeDetailFooterBtn.addEventListener('click', closeDetailModal);
    els.detailModal.addEventListener('click', (e) => {
      if (e.target === els.detailModal) closeDetailModal();
    });
    els.revealFileBtn.addEventListener('click', async () => {
      if (!state.activeDetailItem?.filePath) return;
      const res = await api.revealInFolder(state.activeDetailItem.filePath);
      if (!res?.ok) {
        showNotice(res?.message || t('notice.revealErr'), { type: 'error' });
      }
    });
    els.deleteDetailFileBtn.addEventListener('click', () => {
      if (!state.activeDetailItem?.filePath) return;
      openDeleteConfirm(
        [state.activeDetailItem],
        state.view === 'history' ? 'history' : 'workspace'
      );
    });

    els.confirmDeleteBtn.addEventListener('click', executePendingDelete);
    els.cancelDeleteBtn.addEventListener('click', closeDeleteConfirm);
    els.closeDeleteModalBtn.addEventListener('click', closeDeleteConfirm);
    els.deleteConfirmModal.addEventListener('click', (e) => {
      if (e.target === els.deleteConfirmModal) closeDeleteConfirm();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.deleteConfirmModal.classList.contains('hidden')) closeDeleteConfirm();
        else if (!els.settingsModal.classList.contains('hidden')) closeSettingsModal();
        else if (!els.detailModal.classList.contains('hidden')) closeDetailModal();
      }
    });

    api.onAnalysisUpdate(async (update) => {
      if (!update || !update.id) return;
      const idx = state.items.findIndex((i) => i.id === update.id);
      if (idx === -1) return;
      state.items[idx] = { ...state.items[idx], ...update };
      if (update.status === 'done') {
        await scanDuplicatesForScope('workspace', { silent: true });
      }
      renderGallery();
    });
  }

  async function init() {
    bindEvents();
    applyTheme(state.theme);
    applyLanguage(state.lang);
    try {
      const info = await api.getAppInfo();
      if (info?.version && els.aboutVersionBadge) {
        els.aboutVersionBadge.textContent = 'v' + info.version;
      }
    } catch {
      // ignore
    }
    if (els.updateStatus) els.updateStatus.textContent = t('update.idle');
    await refreshSettings();
    renderGallery();
  }

  init();
})();
