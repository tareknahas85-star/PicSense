(() => {
  'use strict';

  const VALID_CATS = ['nature', 'people', 'animals', 'screenshot', 'documents', 'other'];
  const QUALITY_RANK = { high: 3, medium: 2, low: 1 };

  function createSvg(
    paths,
    viewBox = '0 0 24 24',
    fill = 'none',
    stroke = 'currentColor',
    strokeWidth = '2.2'
  ) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', fill);
    svg.setAttribute('stroke', stroke);
    svg.setAttribute('stroke-width', strokeWidth);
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

  function formatDate(iso, lang = 'ar') {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  // Fallback category resolver with both Arabic & English keywords
  function resolveCategory(item) {
    if (item && item.category && VALID_CATS.includes(item.category)) {
      return item.category;
    }
    const text = ((item?.fileName || '') + ' ' + (item?.reason || '')).toLowerCase();
    if (
      /screenshot|screen_shot|snip|screen capture|لقطة شاشة|سكرين|شاشة الهاتف|واجهة|لقطة شاشه|شاشة تطبيق/.test(
        text
      )
    ) {
      return 'screenshot';
    }
    if (
      /person|people|portrait|selfie|family|face|child|kids|man|woman|friends|شخص|أشخاص|وجه|وجوه|عائلة|أصدقاء|طفل|أطفال|رجل|امرأة|بنت|ولد|بورتريه|صورة شخصية/.test(
        text
      )
    ) {
      return 'people';
    }
    if (
      /animal|pet|cat|dog|bird|wildlife|horse|fish|حيوان|حيوانات|قط|قطة|كلب|طائر|طيور|عصفور|حصان|سمك/.test(
        text
      )
    ) {
      return 'animals';
    }
    if (
      /nature|landscape|mountain|beach|sea|ocean|sky|sunset|sunrise|garden|flower|plant|forest|river|tree|snow|outdoor|طبيعة|شجرة|أشجار|بحر|شاطئ|جبل|سماء|غروب|شروق|حديقة|زهور|ورد|نبات|غابة|نهر|منظر طبيعي|ثلج/.test(
        text
      )
    ) {
      return 'nature';
    }
    if (
      /document|receipt|invoice|paper|book|page|text|id card|table|note|مستند|وثيقة|فاتورة|إيصال|هوية|بطاقة|ورقة|كتاب|صفحة|جدول/.test(
        text
      )
    ) {
      return 'documents';
    }
    return 'other';
  }

  function sortPhotoItems(list, sortOrder) {
    const out = list.slice();
    out.sort((a, b) => {
      if (sortOrder === 'oldest') {
        return (
          new Date(a.analyzedAt || a.addedAt || 0).getTime() -
          new Date(b.analyzedAt || b.addedAt || 0).getTime()
        );
      }
      if (sortOrder === 'size') {
        return (b.fileSize || 0) - (a.fileSize || 0);
      }
      if (sortOrder === 'quality') {
        const qa = QUALITY_RANK[a.quality] || 0;
        const qb = QUALITY_RANK[b.quality] || 0;
        if (qb !== qa) return qb - qa;
        return (b.fileSize || 0) - (a.fileSize || 0);
      }
      if (sortOrder === 'name') {
        return String(a.fileName || '').localeCompare(String(b.fileName || ''));
      }
      return (
        new Date(b.analyzedAt || b.addedAt || 0).getTime() -
        new Date(a.analyzedAt || a.addedAt || 0).getTime()
      );
    });
    return out;
  }

  function normalizePathKey(p) {
    return String(p || '')
      .replace(/\\/g, '/')
      .toLowerCase();
  }

  window.PicSenseUtils = {
    VALID_CATS,
    QUALITY_RANK,
    createSvg,
    formatBytes,
    formatDate,
    resolveCategory,
    sortPhotoItems,
    normalizePathKey,
  };
})();
