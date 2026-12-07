(() => {
  const API_BASE = (window.WESAL_API_BASE || 'https://wesal-backend-nn8q.onrender.com/').replace(/\/+$/, '');
  const $app = document.getElementById('app');
  const $main = $app;
  const $out = document.getElementById('logout');
  const $adminLink = document.getElementById('adminLink');
  const $footerAdmin = document.getElementById('footerAdmin');
  const $themeBtn = document.getElementById('themeBtn');

  let token = sessionStorage.getItem('wesal_token') || '';
  let adminToken = sessionStorage.getItem('wesal_admin') || '';
  let activeModalClose = null;

  // ---------- DOM Helpers ----------
  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on') && typeof v === 'function') {
        e.addEventListener(k.slice(2), v);
      } else if (v === true) {
        e.setAttribute(k, '');
      } else if (v !== false && v != null) {
        e.setAttribute(k, String(v));
      }
    }
    kids.flat(Infinity).forEach(c => {
      if (c != null && c !== false) {
        e.append(c.nodeType ? c : document.createTextNode(String(c)));
      }
    });
    return e;
  }

  function show(...nodes) {
    $app.replaceChildren(...nodes);
    window.scrollTo(0, 0);
  }

  function loadingNode(label = 'جارٍ التحميل…') {
    return h('div', { class: 'empty' }, h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', {}, label));
  }

  let toastTimer = null;
  function toast(msg) {
    document.querySelectorAll('.toast').forEach(el => el.remove());
    clearTimeout(toastTimer);
    const t = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }, msg);
    document.body.append(t);
    toastTimer = setTimeout(() => t.remove(), 2600);
  }

  async function copyText(text, label = 'تم النسخ') {
    try {
      await navigator.clipboard.writeText(text);
      toast(label);
    } catch {
      toast('تعذّر النسخ تلقائياً');
    }
  }

  // ---------- Theme Toggle ----------
  const THEME_MODES = ['auto', 'light', 'dark'];
  const THEME_LABELS = { auto: 'المظهر: تلقائي', light: 'المظهر: فاتح', dark: 'المظهر: داكن' };
  const THEME_ICONS = { auto: '◐', light: '☀', dark: '☾' };

  function applyTheme(mode) {
    const valid = THEME_MODES.includes(mode) ? mode : 'auto';
    if (valid === 'auto') {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = valid;
    }
    localStorage.setItem('wesal_theme', valid);
    $themeBtn.textContent = THEME_ICONS[valid];
    $themeBtn.title = THEME_LABELS[valid];
    $themeBtn.setAttribute('aria-label', THEME_LABELS[valid]);
  }

  applyTheme(localStorage.getItem('wesal_theme') || 'auto');
  $themeBtn.addEventListener('click', () => {
    const cur = localStorage.getItem('wesal_theme') || 'auto';
    const next = THEME_MODES[(THEME_MODES.indexOf(cur) + 1) % THEME_MODES.length];
    applyTheme(next);
    toast(THEME_LABELS[next]);
  });

  // ---------- Arabic Formatting & Normalization ----------
  function norm(s) {
    return String(s || '')
      .normalize('NFKD')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function formatStudentsCount(n) {
    const count = Number(n) || 0;
    if (count === 0) return 'لا يوجد طلاب';
    if (count === 1) return 'طالب واحد';
    if (count === 2) return 'طالبان';
    const mod100 = count % 100;
    if (mod100 >= 3 && mod100 <= 10) return `${count} طلاب`;
    if (mod100 >= 11) return `${count} طالباً`;
    return `${count} طالب`;
  }

  function formatBatchesCount(n) {
    const count = Number(n) || 0;
    if (count === 0) return 'لا توجد دفعات';
    if (count === 1) return 'دفعة واحدة';
    if (count === 2) return 'دفعتان';
    const mod100 = count % 100;
    if (mod100 >= 3 && mod100 <= 10) return `${count} دفعات`;
    return `${count} دفعة`;
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '؟';
    if (parts.length === 1) return parts[0].slice(0, 1);
    return parts[0].slice(0, 1) + parts[1].slice(0, 1);
  }

  function highlightText(text, query) {
    const str = String(text || '');
    const q = norm(query);
    if (!q) return [str];

    const map = [];
    let normStr = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (/[\u064B-\u065F\u0670\u0640]/.test(ch)) continue;
      let n = ch.normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g, '');
      n = n.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
      if (/\s/.test(n)) {
        if (normStr.endsWith(' ')) continue;
        n = ' ';
      }
      for (let j = 0; j < n.length; j++) {
        map.push(i);
        normStr += n[j];
      }
    }

    const idx = normStr.indexOf(q);
    if (idx === -1) return [str];
    const start = map[idx];
    const lastCharStart = map[idx + q.length - 1];
    let end = lastCharStart + 1;
    while (end < str.length && /[\u064B-\u065F\u0670\u0640]/.test(str[end])) end++;
    return [str.slice(0, start), h('mark', {}, str.slice(start, end)), str.slice(end)];
  }

  // ---------- Modal Helpers ----------
  function closeModal() {
    if (activeModalClose) {
      activeModalClose();
      activeModalClose = null;
    }
  }

  function openModal({ title, body, actions = [] }) {
    closeModal();
    const prevFocus = document.activeElement;
    const backdrop = h(
      'div',
      {
        class: 'modal-backdrop',
        onclick: e => {
          if (e.target === backdrop) closeModal();
        },
      },
      h(
        'div',
        { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h(
          'div',
          { class: 'modal-head' },
          h('h2', {}, title),
          h('button', { class: 'btn subtle sm', type: 'button', onclick: closeModal, 'aria-label': 'إغلاق' }, '✕')
        ),
        body,
        actions.length ? h('div', { class: 'modal-acts' }, actions) : null
      )
    );

    activeModalClose = () => {
      backdrop.remove();
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };

    document.body.append(backdrop);
    const firstInput = backdrop.querySelector('input, textarea, select, button.btn');
    if (firstInput) firstInput.focus();
    return backdrop;
  }

  function confirmModal(message, { title = 'تأكيد العملية', confirmText = 'تأكيد', danger = true } = {}) {
    return new Promise(resolve => {
      let settled = false;
      const finish = val => {
        if (settled) return;
        settled = true;
        closeModal();
        resolve(val);
      };

      const backdrop = openModal({
        title,
        body: h('p', { class: 'modal-msg' }, message),
        actions: [
          h('button', { class: 'btn subtle', type: 'button', onclick: () => finish(false) }, 'إلغاء'),
          h(
            'button',
            { class: `btn ${danger ? 'danger-solid' : ''}`, type: 'button', onclick: () => finish(true) },
            confirmText
          ),
        ],
      });

      const prevClose = activeModalClose;
      activeModalClose = () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
        prevClose();
      };
      backdrop.querySelector('.modal-head button').onclick = () => finish(false);
    });
  }

  // ---------- API ----------
  async function api(path, { method = 'GET', body, admin = false, timeoutMs = 12000 } = {}) {
    const usedAdmin = admin || (!token && Boolean(adminToken));
    const authToken = admin ? adminToken : token || adminToken;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(API_BASE + '/api' + path, {
        method,
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: 'Bearer ' + authToken } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('انتهت مهلة الاتصال بالخادم، حاول مجدداً');
      }
      throw new Error('تعذّر الاتصال بالخادم، تحقق من الشبكة وحاول مجدداً');
    } finally {
      clearTimeout(timer);
    }

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.includes('login')) {
      if (usedAdmin) {
        adminToken = '';
        sessionStorage.removeItem('wesal_admin');
      } else {
        token = '';
        sessionStorage.removeItem('wesal_token');
      }
      toast('انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
      route();
      throw new Error('انتهت الجلسة');
    }

    if (!res.ok) {
      const err = new Error(data.error || 'حدث خطأ غير متوقع');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ---------- Login View ----------
  function loginView({ title, subtitle, intro, path, onOk, back }) {
    document.title = `وصال – ${title}`;
    const err = h('p', { class: 'err', role: 'alert' });
    const pw = h('input', {
      type: 'password',
      id: 'pw',
      autocomplete: 'current-password',
      required: true,
      placeholder: 'أدخل كلمة المرور…',
    });
    const toggleBtn = h(
      'button',
      {
        type: 'button',
        class: 'pw-toggle',
        'aria-label': 'إظهار كلمة المرور',
        onclick: () => {
          const shown = pw.type === 'text';
          pw.type = shown ? 'password' : 'text';
          toggleBtn.textContent = shown ? 'إظهار' : 'إخفاء';
        },
      },
      'إظهار'
    );
    const submitBtn = h('button', { class: 'btn block', type: 'submit' }, 'دخول');

    const introBox = intro
      ? h(
          'section',
          { class: 'login-intro', dir: 'rtl', 'aria-label': 'نبذة عن وصال' },
          h('h2', { class: 'login-intro-title' }, intro.title),
          h('p', { class: 'login-intro-body' }, intro.body),
          h('p', { class: 'login-intro-tagline' }, intro.tagline)
        )
      : null;

    const form = h(
      'form',
      {
        class: 'card login login-card',
        onsubmit: async e => {
          e.preventDefault();
          err.textContent = '';
          submitBtn.disabled = true;
          submitBtn.textContent = 'جارٍ التحقق…';
          try {
            const { token: t } = await api(path, { method: 'POST', body: { password: pw.value } });
            onOk(t);
          } catch (x) {
            err.textContent = x.message;
            pw.select();
          } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'دخول';
          }
        },
      },
      h(
        'div',
        { class: 'login-head' },
        h('div', { class: 'logo-mark', 'aria-hidden': 'true' }, 'و'),
        h('h1', {}, title),
        subtitle ? h('p', { class: 'login-sub' }, subtitle) : null
      ),
      introBox,
      h('label', { for: 'pw' }, 'كلمة المرور'),
      h('div', { class: 'pw-wrap' }, pw, toggleBtn),
      err,
      submitBtn,
      back
        ? h('p', { class: 'login-back' }, h('a', { href: back[0] }, back[1]))
        : null
    );

    show(h('div', { class: 'center' }, form));
    pw.focus();
  }

  // ---------- Batches & Global Search View ----------
  async function batchesView() {
    document.title = 'وصال – دليل طلاب الجامعة';
    show(loadingNode());
    const batches = await api('/batches');
    const totalStudents = batches.reduce((sum, b) => sum + (Number(b.count) || 0), 0);

    const resultsArea = h('div');
    const searchInput = h('input', {
      type: 'search',
      id: 'globalSearch',
      placeholder: 'ابحث بالاسم أو القسم أو السكن في جميع الدفعات…',
      'aria-label': 'بحث شامل عن الطلاب',
    });

    function renderBatchesGrid() {
      if (!batches.length) {
        resultsArea.replaceChildren(
          h('div', { class: 'empty-box' }, h('p', {}, 'لا توجد دفعات مسجلة بعد.'), adminToken ? h('a', { class: 'btn', href: '#/admin' }, 'إضافة دفعة من لوحة المسؤول') : null)
        );
        return;
      }
      resultsArea.replaceChildren(
        h(
          'div',
          { class: 'batches' },
          batches.map(b =>
            h(
              'a',
              { class: 'batch', href: '#/batch/' + b.id },
              h('span', { class: 'batch-lbl' }, 'الدفعة'),
              h('b', {}, b.number),
              h('span', { class: 'batch-cnt' }, formatStudentsCount(b.count))
            )
          )
        )
      );
    }

    let searchTimer = null;
    let searchSeq = 0;

    async function runGlobalSearch(rawQuery) {
      const q = rawQuery.trim();
      if (!q) {
        renderBatchesGrid();
        return;
      }
      const seq = ++searchSeq;
      resultsArea.replaceChildren(loadingNode('جارٍ البحث…'));
      try {
        const list = await api('/students?q=' + encodeURIComponent(q));
        if (seq !== searchSeq) return;
        if (!list.length) {
          resultsArea.replaceChildren(
            h(
              'div',
              { class: 'empty-box' },
              h('p', {}, `لا توجد نتائج مطابقة لـ «${q}».`),
              h('button', { class: 'btn subtle sm', type: 'button', onclick: () => { searchInput.value = ''; renderBatchesGrid(); } }, 'عرض جميع الدفعات')
            )
          );
          return;
        }
        resultsArea.replaceChildren(
          h('p', { class: 'count', 'aria-live': 'polite' }, `نتائج البحث: ${formatStudentsCount(list.length)}`),
          h(
            'ul',
            { class: 'names' },
            list.map(s =>
              h(
                'li',
                {},
                h(
                  'a',
                  { class: 'student-link', href: '#/student/' + s.id },
                  h(
                    'div',
                    { class: 'student-main' },
                    h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(s.name)),
                    h(
                      'div',
                      { class: 'student-info' },
                      h('span', { class: 'student-name' }, highlightText(s.name, q)),
                      h(
                        'div',
                        { class: 'student-sub' },
                        s.department ? h('span', {}, highlightText(s.department, q)) : null,
                        s.residence ? h('span', {}, '· ' + s.residence) : null
                      )
                    )
                  ),
                  h(
                    'div',
                    { class: 'student-badges' },
                    h('span', { class: 'badge' }, 'الدفعة ' + s.batch),
                    h('span', { class: 'chev', 'aria-hidden': 'true' }, '‹')
                  )
                )
              )
            )
          )
        );
      } catch (e) {
        if (seq === searchSeq && e.message !== 'انتهت الجلسة') {
          resultsArea.replaceChildren(h('p', { class: 'empty' }, e.message));
        }
      }
    }

    searchInput.addEventListener('input', e => {
      clearTimeout(searchTimer);
      const val = e.target.value;
      if (!val.trim()) {
        searchSeq++;
        renderBatchesGrid();
        return;
      }
      searchTimer = setTimeout(() => runGlobalSearch(val), 180);
    });

    show(
      h(
        'div',
        { class: 'page-head' },
        h('h1', {}, 'اختر الدفعة'),
        batches.length ? h('span', { class: 'summary-pill' }, `${formatBatchesCount(batches.length)} · ${formatStudentsCount(totalStudents)}`) : null
      ),
      batches.length
        ? h(
            'div',
            { class: 'search-panel' },
            h('div', { class: 'search-box' }, searchInput, h('span', { class: 'search-kbd', 'aria-hidden': 'true' }, '/'))
          )
        : null,
      resultsArea
    );

    renderBatchesGrid();
  }

  // ---------- Batch Students View ----------
  async function studentsView(id) {
    show(loadingNode());
    const [batches, students] = await Promise.all([api('/batches'), api(`/batches/${id}/students`)]);
    const b = batches.find(x => String(x.id) === String(id));
    if (!b) {
      document.title = 'وصال – الدفعة غير موجودة';
      return show(h('a', { class: 'crumb', href: '#/' }, '→ رجوع إلى الدفعات'), h('p', { class: 'empty' }, 'الدفعة غير موجودة.'));
    }

    document.title = `وصال – الدفعة ${b.number}`;
    const departments = [...new Set(students.map(s => s.department).filter(Boolean))].sort((a, z) =>
      a.localeCompare(z, 'ar')
    );
    const maleCount = students.filter(s => s.gender === 'ذكر').length;
    const femaleCount = students.filter(s => s.gender === 'أنثى').length;

    let query = '';
    let genderFilter = '';
    let deptFilter = '';

    const ul = h('ul', { class: 'names' });
    const countEl = h('p', { class: 'count', 'aria-live': 'polite' });
    const searchInput = h('input', {
      type: 'search',
      placeholder: 'ابحث بالاسم أو القسم أو السكن…',
      'aria-label': 'بحث داخل الدفعة',
    });
    const deptSelect = departments.length
      ? h(
          'select',
          { class: 'dept-select', 'aria-label': 'تصفية حسب القسم' },
          h('option', { value: '' }, 'كل الأقسام'),
          departments.map(d => h('option', { value: d }, d))
        )
      : null;

    const chipButtons = [
      { label: `الكل (${students.length})`, value: '' },
      { label: `ذكر (${maleCount})`, value: 'ذكر' },
      { label: `أنثى (${femaleCount})`, value: 'أنثى' },
    ].map(cfg => {
      const btn = h('button', {
        type: 'button',
        class: `chip${cfg.value === '' ? ' active' : ''}`,
        onclick: () => {
          genderFilter = cfg.value;
          chipButtons.forEach(c => c.classList.toggle('active', c === btn));
          draw();
        },
      }, cfg.label);
      return btn;
    });

    function clearFilters() {
      query = '';
      genderFilter = '';
      deptFilter = '';
      searchInput.value = '';
      if (deptSelect) deptSelect.value = '';
      chipButtons.forEach((c, i) => c.classList.toggle('active', i === 0));
      draw();
    }

    function draw() {
      const k = norm(query);
      const filtered = students.filter(s => {
        if (genderFilter && s.gender !== genderFilter) return false;
        if (deptFilter && s.department !== deptFilter) return false;
        if (!k) return true;
        return (
          norm(s.name).includes(k) ||
          norm(s.department).includes(k) ||
          norm(s.residence).includes(k)
        );
      });

      if (!filtered.length) {
        countEl.textContent = '';
        ul.replaceChildren(
          h(
            'li',
            { class: 'empty-box' },
            h('p', {}, students.length ? 'لا يوجد طلاب مطابقون للبحث أو التصفية.' : 'لا يوجد طلاب مسجلون في هذه الدفعة بعد.'),
            students.length ? h('button', { class: 'btn subtle sm', type: 'button', onclick: clearFilters }, 'مسح الفلاتر') : null
          )
        );
        return;
      }

      countEl.textContent =
        filtered.length === students.length
          ? formatStudentsCount(students.length)
          : `عرض ${filtered.length} من ${students.length}`;

      ul.replaceChildren(
        ...filtered.map(s =>
          h(
            'li',
            {},
            h(
              'a',
              { class: 'student-link', href: '#/student/' + s.id },
              h(
                'div',
                { class: 'student-main' },
                h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(s.name)),
                h(
                  'div',
                  { class: 'student-info' },
                  h('span', { class: 'student-name' }, highlightText(s.name, query.trim())),
                  h(
                    'div',
                    { class: 'student-sub' },
                    s.department ? h('span', {}, highlightText(s.department, query.trim())) : null,
                    s.residence ? h('span', {}, (s.department ? '· ' : '') + s.residence) : null
                  )
                )
              ),
              h(
                'div',
                { class: 'student-badges' },
                h('span', { class: 'badge neutral' }, s.gender),
                h('span', { class: 'chev', 'aria-hidden': 'true' }, '‹')
              )
            )
          )
        )
      );
    }

    searchInput.addEventListener('input', e => {
      query = e.target.value;
      draw();
    });
    if (deptSelect) {
      deptSelect.addEventListener('change', e => {
        deptFilter = e.target.value;
        draw();
      });
    }

    show(
      h('a', { class: 'crumb', href: '#/' }, '→ رجوع إلى الدفعات'),
      h(
        'div',
        { class: 'page-head' },
        h('h1', {}, 'الدفعة ' + b.number),
        h('span', { class: 'summary-pill' }, formatStudentsCount(students.length))
      ),
      students.length
        ? h(
            'div',
            { class: 'search-panel' },
            h('div', { class: 'search-box' }, searchInput, h('span', { class: 'search-kbd', 'aria-hidden': 'true' }, '/')),
            h('div', { class: 'filters-bar' }, h('div', { class: 'chips' }, chipButtons), deptSelect)
          )
        : null,
      countEl,
      ul
    );

    draw();
    if (students.length) searchInput.focus({ preventScroll: true });
  }

  // ---------- Student Profile View ----------
  async function profileView(id) {
    show(loadingNode());
    const s = await api('/students/' + id);
    document.title = `وصال – ${s.name}`;

    const extLink = (href, text) =>
      h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

    const phoneDigits = (s.phone || '').replace(/[^\d+]/g, '');

    function formatContact(val) {
      if (!val) return { node: '—', copy: null };
      if (/^https?:\/\//i.test(val)) return { node: extLink(val, val), copy: val };
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) return { node: h('a', { href: 'mailto:' + val }, val), copy: val };
      if (/^\+?[\d\s\-()]{6,}$/.test(val)) {
        return { node: h('a', { href: 'tel:' + val.replace(/[^\d+]/g, ''), dir: 'ltr' }, val), copy: val };
      }
      return { node: val, copy: val };
    }

    const contactInfo = formatContact(s.contact);

    const rows = [
      { label: 'الاسم الكامل', node: s.name },
      { label: 'الجنس', node: s.gender },
      { label: 'الدفعة', node: h('a', { href: '#/batch/' + s.batch_id }, 'الدفعة ' + s.batch) },
      { label: 'القسم', node: s.department || '—' },
      { label: 'مكان السكن', node: s.residence || '—' },
      {
        label: 'رقم التلفون',
        node: s.phone ? h('a', { href: 'tel:' + phoneDigits, dir: 'ltr' }, s.phone) : '—',
        copy: s.phone || null,
      },
      {
        label: 'رابط المشروع',
        node: s.project_link ? extLink(s.project_link, s.project_link) : '—',
        copy: s.project_link || null,
      },
      {
        label: 'للتواصل',
        node: contactInfo.node,
        copy: contactInfo.copy,
      },
    ];

    const quickActions = [];
    if (s.phone) {
      quickActions.push(h('a', { class: 'btn sm', href: 'tel:' + phoneDigits }, 'اتصال مباشر'));
      quickActions.push(
        h('button', { class: 'btn subtle sm', type: 'button', onclick: () => copyText(s.phone, 'تم نسخ رقم التلفون') }, 'نسخ الرقم')
      );
    }
    if (s.project_link) {
      quickActions.push(
        h('a', { class: 'btn ghost sm', href: s.project_link, target: '_blank', rel: 'noopener noreferrer' }, 'فتح المشروع')
      );
    }
    if (adminToken) {
      quickActions.push(
        h('a', { class: 'btn subtle sm', href: '#/admin/edit/' + s.id }, 'تعديل البيانات')
      );
    }

    show(
      h('a', { class: 'crumb', href: '#/batch/' + s.batch_id }, '→ رجوع إلى الدفعة ' + s.batch),
      h(
        'div',
        { class: 'card profile' },
        h(
          'div',
          { class: 'profile-head' },
          h(
            'div',
            { class: 'profile-id' },
            h('div', { class: 'profile-avatar', 'aria-hidden': 'true' }, initials(s.name)),
            h(
              'div',
              {},
              h('h1', {}, s.name),
              h('p', {}, `الدفعة ${s.batch}${s.department ? ' · ' + s.department : ''}`)
            )
          ),
          h('span', { class: 'badge badge-head' }, s.gender)
        ),
        quickActions.length ? h('div', { class: 'profile-actions' }, quickActions) : null,
        h(
          'dl',
          {},
          rows.map(r =>
            h(
              'div',
              { class: 'row' },
              h('dt', {}, r.label),
              h(
                'dd',
                {},
                h('span', {}, r.node),
                r.copy
                  ? h('button', { class: 'copy-btn', type: 'button', onclick: () => copyText(r.copy) }, 'نسخ')
                  : null
              )
            )
          )
        )
      )
    );
  }

  // ---------- CSV Helpers ----------
  function escapeCsv(val) {
    const s = String(val ?? '');
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadCsv(filename, rows) {
    const csv = '\uFEFF' + rows.map(r => r.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function parseCsvText(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const clean = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter(r => r.some(cell => cell.trim() !== ''));
  }

  const CSV_HEADER_MAP = {
    name: 'name',
    الاسم: 'name',
    'الاسم الكامل': 'name',
    gender: 'gender',
    الجنس: 'gender',
    department: 'department',
    القسم: 'department',
    residence: 'residence',
    السكن: 'residence',
    'مكان السكن': 'residence',
    phone: 'phone',
    الهاتف: 'phone',
    التلفون: 'phone',
    'رقم التلفون': 'phone',
    project_link: 'project_link',
    المشروع: 'project_link',
    'رابط المشروع': 'project_link',
    contact: 'contact',
    التواصل: 'contact',
    للتواصل: 'contact',
  };

  function mapCsvToStudents(text) {
    const table = parseCsvText(text);
    if (table.length < 2) {
      return { error: 'يجب أن يحتوي الملف على صف العناوين وصف واحد على الأقل من البيانات', items: [] };
    }
    const headers = table[0].map(hCell => CSV_HEADER_MAP[hCell.trim().toLowerCase()] || CSV_HEADER_MAP[hCell.trim()] || null);
    if (!headers.includes('name') || !headers.includes('gender')) {
      return { error: 'يجب تضمين عمود الاسم وعمود الجنس في صف العناوين', items: [] };
    }

    const items = table.slice(1).map((cols, idx) => {
      const obj = { name: '', gender: '', department: '', residence: '', phone: '', project_link: '', contact: '' };
      headers.forEach((key, colIdx) => {
        if (key && cols[colIdx] !== undefined) obj[key] = cols[colIdx].trim();
      });

      let rowErr = '';
      if (!obj.name) rowErr = 'الاسم مطلوب';
      else if (!['ذكر', 'أنثى'].includes(obj.gender)) rowErr = 'الجنس يجب أن يكون ذكر أو أنثى';
      else if (obj.project_link && !/^https?:\/\//i.test(obj.project_link)) rowErr = 'رابط المشروع غير صالح';

      return { row: idx + 2, data: obj, error: rowErr };
    });

    return { error: null, items };
  }

  // ---------- Admin Panel ----------
  async function adminView(editStudentId = null) {
    if (!adminToken) {
      return loginView({
        title: 'دخول المسؤول',
        subtitle: 'إدارة الدفعات وبيانات الطلاب',
        path: '/admin/login',
        back: ['#/', 'العودة إلى الدليل'],
        onOk: t => {
          adminToken = t;
          sessionStorage.setItem('wesal_admin', t);
          route();
        },
      });
    }

    document.title = 'وصال – لوحة المسؤول';
    $main.classList.add('wide');
    show(loadingNode());

    let batches = await api('/batches', { admin: true });
    let cur = sessionStorage.getItem('wesal_adm_batch');
    if (!batches.some(b => String(b.id) === cur)) {
      cur = batches[0] ? String(batches[0].id) : '';
    }

    let adminSearch = '';
    let adminGender = '';
    let currentStudents = [];

    const statsBox = h('div', { class: 'stats-grid' });
    const batchSel = h('select', {
      id: 'bsel',
      onchange: e => {
        cur = e.target.value;
        sessionStorage.setItem('wesal_adm_batch', cur);
        renderStats();
        drawList();
      },
    });
    const newBatchInput = h('input', { type: 'number', min: 1, max: 999999, id: 'nb', placeholder: 'مثال: 12' });
    const box = h('div');

    function renderBatchSelect() {
      batchSel.replaceChildren(
        ...batches.map(b =>
          h('option', { value: b.id, selected: String(b.id) === cur }, `الدفعة ${b.number} (${b.count})`)
        )
      );
      batchSel.disabled = batches.length === 0;
    }

    function renderStats() {
      const totalStudents = batches.reduce((sum, b) => sum + (Number(b.count) || 0), 0);
      const activeBatch = batches.find(b => String(b.id) === cur);
      statsBox.replaceChildren(
        h('div', { class: 'stat-card' }, h('span', {}, 'عدد الدفعات'), h('b', {}, batches.length)),
        h('div', { class: 'stat-card' }, h('span', {}, 'إجمالي الطلاب'), h('b', {}, totalStudents)),
        h(
          'div',
          { class: 'stat-card' },
          h('span', {}, activeBatch ? `طلاب الدفعة ${activeBatch.number}` : 'الدفعة الحالية'),
          h('b', {}, activeBatch ? activeBatch.count : 0)
        )
      );
    }

    async function refreshBatches() {
      batches = await api('/batches', { admin: true });
      if (!batches.some(b => String(b.id) === cur)) {
        cur = batches[0] ? String(batches[0].id) : '';
      }
      if (cur) sessionStorage.setItem('wesal_adm_batch', cur);
      renderBatchSelect();
      renderStats();
    }

    async function addBatch() {
      const num = newBatchInput.value.trim();
      if (!num) return toast('أدخل رقم الدفعة الجديدة');
      try {
        const created = await api('/batches', { method: 'POST', admin: true, body: { number: num } });
        newBatchInput.value = '';
        cur = String(created.id);
        sessionStorage.setItem('wesal_adm_batch', cur);
        toast('تمت إضافة الدفعة');
        await refreshBatches();
        await drawList();
      } catch (x) {
        toast(x.message);
      }
    }

    function renameBatchModal() {
      const activeBatch = batches.find(b => String(b.id) === cur);
      if (!activeBatch) return;
      const numInput = h('input', { type: 'number', min: 1, max: 999999, value: activeBatch.number, required: true });
      const errEl = h('p', { class: 'err', role: 'alert' });

      const formEl = h(
        'form',
        {
          onsubmit: async e => {
            e.preventDefault();
            errEl.textContent = '';
            try {
              await api(`/batches/${activeBatch.id}`, {
                method: 'PUT',
                admin: true,
                body: { number: numInput.value },
              });
              closeModal();
              toast('تم تحديث رقم الدفعة');
              await refreshBatches();
              await drawList();
            } catch (x) {
              errEl.textContent = x.message;
            }
          },
        },
        h('label', { for: 'renameNum' }, 'رقم الدفعة الجديد'),
        Object.assign(numInput, { id: 'renameNum' }),
        errEl,
        h(
          'div',
          { class: 'modal-acts' },
          h('button', { class: 'btn subtle', type: 'button', onclick: closeModal }, 'إلغاء'),
          h('button', { class: 'btn', type: 'submit' }, 'حفظ')
        )
      );

      openModal({ title: `تعديل رقم الدفعة ${activeBatch.number}`, body: formEl });
    }

    async function deleteBatch() {
      const activeBatch = batches.find(b => String(b.id) === cur);
      if (!activeBatch) return;
      const msg =
        activeBatch.count > 0
          ? `تحتوي الدفعة ${activeBatch.number} على ${formatStudentsCount(activeBatch.count)}. هل أنت متأكد من حذف الدفعة وجميع طلابها نهائياً؟`
          : `هل تريد حذف الدفعة ${activeBatch.number}؟`;
      const ok = await confirmModal(msg, { title: 'حذف الدفعة', confirmText: 'حذف الدفعة' });
      if (!ok) return;
      try {
        await api(`/batches/${activeBatch.id}${activeBatch.count > 0 ? '?force=1' : ''}`, {
          method: 'DELETE',
          admin: true,
        });
        toast('تم حذف الدفعة');
        await refreshBatches();
        await drawList();
      } catch (x) {
        toast(x.message);
      }
    }

    function openImportModal() {
      if (!cur) return toast('أضف دفعة أولاً');
      const activeBatch = batches.find(b => String(b.id) === cur);
      let parsedItems = [];

      const textArea = h('textarea', {
        rows: 5,
        placeholder: 'الاسم,الجنس,القسم,مكان السكن,رقم التلفون,رابط المشروع,للتواصل\nأحمد محمد,ذكر,هندسة البرمجيات,الخرطوم,+249900000000,https://github.com/ahmed,@ahmed',
      });
      const fileInput = h('input', { type: 'file', accept: '.csv,text/csv' });
      const errEl = h('p', { class: 'err', role: 'alert' });
      const previewBox = h('div');
      const importBtn = h('button', { class: 'btn', type: 'button', disabled: true }, 'استيراد الآن');

      function updatePreview(raw) {
        errEl.textContent = '';
        previewBox.replaceChildren();
        parsedItems = [];
        importBtn.disabled = true;
        if (!raw.trim()) return;

        const res = mapCsvToStudents(raw);
        if (res.error) {
          errEl.textContent = res.error;
          return;
        }
        parsedItems = res.items;
        const badCount = parsedItems.filter(x => x.error).length;
        const goodCount = parsedItems.length - badCount;

        if (badCount > 0) {
          errEl.textContent = `يوجد ${badCount} صف به أخطاء؛ صحّحها قبل الاستيراد.`;
        } else {
          importBtn.disabled = false;
        }

        previewBox.replaceChildren(
          h('p', { class: 'count' }, `جاهز: ${goodCount} طالب · أخطاء: ${badCount}`),
          h(
            'div',
            { class: 'preview-table-wrap' },
            h(
              'table',
              { class: 'preview-table' },
              h(
                'thead',
                {},
                h('tr', {}, h('th', {}, 'الصف'), h('th', {}, 'الاسم'), h('th', {}, 'الجنس'), h('th', {}, 'القسم'), h('th', {}, 'الحالة'))
              ),
              h(
                'tbody',
                {},
                parsedItems.slice(0, 50).map(item =>
                  h(
                    'tr',
                    { class: item.error ? 'row-bad' : '' },
                    h('td', {}, item.row),
                    h('td', {}, item.data.name || '—'),
                    h('td', {}, item.data.gender || '—'),
                    h('td', {}, item.data.department || '—'),
                    h('td', {}, item.error || 'صالح')
                  )
                )
              )
            )
          )
        );
      }

      fileInput.addEventListener('change', async () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        textArea.value = await f.text();
        updatePreview(textArea.value);
      });
      textArea.addEventListener('input', () => updatePreview(textArea.value));

      importBtn.addEventListener('click', async () => {
        if (!parsedItems.length) return;
        importBtn.disabled = true;
        importBtn.textContent = 'جارٍ الاستيراد…';
        try {
          const res = await api('/students/bulk', {
            method: 'POST',
            admin: true,
            body: { batch_id: Number(cur), students: parsedItems.map(x => x.data) },
          });
          closeModal();
          toast(`تم استيراد ${formatStudentsCount(res.inserted)} بنجاح`);
          await refreshBatches();
          await drawList();
        } catch (x) {
          errEl.textContent = x.message;
          importBtn.disabled = false;
          importBtn.textContent = 'استيراد الآن';
        }
      });

      const body = h(
        'div',
        {},
        h('p', { class: 'import-note' }, `سيتم استيراد الطلاب إلى الدفعة ${activeBatch.number}.`),
        h(
          'div',
          { class: 'import-bar' },
          h(
            'button',
            {
              class: 'btn subtle sm',
              type: 'button',
              onclick: () =>
                downloadCsv('wesal-template.csv', [
                  ['الاسم', 'الجنس', 'القسم', 'مكان السكن', 'رقم التلفون', 'رابط المشروع', 'للتواصل'],
                  ['أحمد محمد', 'ذكر', 'علوم الحاسوب', 'الخرطوم', '+249912345678', 'https://example.com', '@ahmed'],
                ]),
            },
            'تحميل نموذج CSV'
          )
        ),
        h('label', { for: 'csvFile' }, 'رفع ملف CSV'),
        Object.assign(fileInput, { id: 'csvFile' }),
        h('label', { for: 'csvText' }, 'أو لصق بيانات CSV'),
        Object.assign(textArea, { id: 'csvText' }),
        errEl,
        previewBox
      );

      openModal({
        title: 'استيراد طلاب (CSV)',
        body,
        actions: [h('button', { class: 'btn subtle', type: 'button', onclick: closeModal }, 'إلغاء'), importBtn],
      });
    }

    function exportCurrentCsv() {
      const activeBatch = batches.find(b => String(b.id) === cur);
      if (!activeBatch || !currentStudents.length) return toast('لا توجد بيانات لتصديرها');
      const header = ['الاسم', 'الجنس', 'الدفعة', 'القسم', 'مكان السكن', 'رقم التلفون', 'رابط المشروع', 'للتواصل'];
      const rows = currentStudents.map(s => [
        s.name,
        s.gender,
        s.batch,
        s.department,
        s.residence,
        s.phone,
        s.project_link,
        s.contact,
      ]);
      downloadCsv(`wesal-batch-${activeBatch.number}.csv`, [header, ...rows]);
      toast('تم تصدير ملف CSV');
    }

    async function downloadBackup() {
      try {
        const data = await api('/admin/backup', { admin: true });
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wesal-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast('تم تنزيل النسخة الاحتياطية');
      } catch (x) {
        if (x.message !== 'انتهت الجلسة') toast(x.message);
      }
    }

    function studentForm(s) {
      const f = {};
      const v = k => (s && s[k]) || '';
      const field = (k, label, extra = {}, required = false) => {
        f[k] = h('input', { id: 'f_' + k, value: v(k), ...extra });
        return h(
          'div',
          {},
          h('label', { for: 'f_' + k }, label, required ? h('span', { class: 'req-star' }, '*') : null),
          f[k]
        );
      };

      f.gender = h(
        'select',
        { id: 'f_gender' },
        ['ذكر', 'أنثى'].map(g => h('option', { value: g, selected: (v('gender') || 'ذكر') === g }, g))
      );
      f.batch = h(
        'select',
        { id: 'f_batch' },
        batches.map(b =>
          h('option', { value: b.id, selected: String(s ? s.batch_id : cur) === String(b.id) }, 'الدفعة ' + b.number)
        )
      );

      const err = h('p', { class: 'err', role: 'alert' });
      const saveBtn = h('button', { class: 'btn', type: 'submit' }, s ? 'حفظ التعديلات' : 'إضافة الطالب');

      const cancelForm = () => {
        if (editStudentId) {
          location.hash = '#/admin';
        } else {
          drawList();
        }
      };

      const formEl = h(
        'form',
        {
          class: 'card',
          onsubmit: async e => {
            e.preventDefault();
            err.textContent = '';
            saveBtn.disabled = true;
            const body = { batch_id: Number(f.batch.value) };
            ['name', 'gender', 'department', 'residence', 'phone', 'project_link', 'contact'].forEach(
              k => (body[k] = f[k].value)
            );
            try {
              await api(s ? '/students/' + s.id : '/students', {
                method: s ? 'PUT' : 'POST',
                admin: true,
                body,
              });
              cur = String(f.batch.value);
              sessionStorage.setItem('wesal_adm_batch', cur);
              toast(s ? 'تم حفظ التعديلات' : 'تمت إضافة الطالب');
              await refreshBatches();
              if (editStudentId) {
                location.hash = '#/student/' + s.id;
              } else {
                await drawList();
              }
            } catch (x) {
              err.textContent = x.message;
              saveBtn.disabled = false;
            }
          },
        },
        h('h2', {}, s ? `تعديل بيانات: ${s.name}` : 'إضافة طالب جديد'),
        h(
          'div',
          { class: 'grid2' },
          field('name', 'الاسم الكامل', { required: true, maxlength: 150 }, true),
          h('div', {}, h('label', { for: 'f_gender' }, 'الجنس', h('span', { class: 'req-star' }, '*')), f.gender),
          h('div', {}, h('label', { for: 'f_batch' }, 'الدفعة', h('span', { class: 'req-star' }, '*')), f.batch),
          field('department', 'القسم', { maxlength: 120 }),
          field('residence', 'مكان السكن', { maxlength: 150 }),
          field('phone', 'رقم التلفون', { type: 'tel', dir: 'ltr', maxlength: 30, placeholder: '+249...' }),
          field('project_link', 'رابط المشروع', { type: 'url', dir: 'ltr', placeholder: 'https://...', maxlength: 500 }),
          field('contact', 'للتواصل', { maxlength: 255, placeholder: 'بريد إلكتروني أو رابط أو معرّف' })
        ),
        err,
        h(
          'div',
          { class: 'form-acts' },
          saveBtn,
          h('button', { class: 'btn subtle', type: 'button', onclick: cancelForm }, 'إلغاء')
        )
      );

      box.replaceChildren(formEl);
      f.name.focus();
    }

    async function drawList() {
      if (!cur) {
        currentStudents = [];
        return box.replaceChildren(h('div', { class: 'empty-box' }, h('p', {}, 'أضف دفعة أولاً لتبدأ في إضافة الطلاب.')));
      }
      box.replaceChildren(loadingNode());
      try {
        currentStudents = await api(`/batches/${cur}/students`, { admin: true });
      } catch (x) {
        if (x.message !== 'انتهت الجلسة') {
          box.replaceChildren(
            h(
              'div',
              { class: 'empty-box' },
              h('p', {}, x.message),
              h('button', { class: 'btn subtle sm', type: 'button', onclick: drawList }, 'إعادة المحاولة')
            )
          );
        }
        return;
      }

      const listEl = h('ul', { class: 'rows' });
      const countLine = h('p', { class: 'count', 'aria-live': 'polite' });
      const filterInput = h('input', {
        type: 'search',
        value: adminSearch,
        placeholder: 'تصفية الطلاب بالاسم أو القسم أو الهاتف…',
        'aria-label': 'تصفية طلاب الدفعة',
      });
      const genderSel = h(
        'select',
        { class: 'dept-select', 'aria-label': 'تصفية حسب الجنس' },
        h('option', { value: '', selected: adminGender === '' }, 'كل الأجناس'),
        h('option', { value: 'ذكر', selected: adminGender === 'ذكر' }, 'ذكر'),
        h('option', { value: 'أنثى', selected: adminGender === 'أنثى' }, 'أنثى')
      );

      function renderFilteredRows() {
        const k = norm(adminSearch);
        const filtered = currentStudents.filter(s => {
          if (adminGender && s.gender !== adminGender) return false;
          if (!k) return true;
          return (
            norm(s.name).includes(k) ||
            norm(s.department).includes(k) ||
            String(s.phone || '').includes(k)
          );
        });

        countLine.textContent = currentStudents.length
          ? filtered.length === currentStudents.length
            ? formatStudentsCount(currentStudents.length)
            : `عرض ${filtered.length} من ${currentStudents.length}`
          : '';

        if (!filtered.length) {
          listEl.replaceChildren(
            h('li', { class: 'empty empty-row' }, currentStudents.length ? 'لا توجد نتائج مطابقة.' : 'لا يوجد طلاب في هذه الدفعة.')
          );
          return;
        }

        listEl.replaceChildren(
          ...filtered.map(s =>
            h(
              'li',
              {},
              h(
                'div',
                { class: 'row-meta' },
                h('strong', {}, s.name),
                h(
                  'small',
                  {},
                  [s.gender, s.department, s.phone].filter(Boolean).join(' · ')
                )
              ),
              h(
                'span',
                { class: 'acts' },
                h('a', { class: 'btn subtle sm', href: '#/student/' + s.id }, 'عرض'),
                h('button', { class: 'btn ghost sm', type: 'button', onclick: () => studentForm(s) }, 'تعديل'),
                h(
                  'button',
                  {
                    class: 'btn danger sm',
                    type: 'button',
                    onclick: async () => {
                      const ok = await confirmModal(`هل تريد حذف الطالب «${s.name}» نهائياً؟`, {
                        title: 'حذف طالب',
                        confirmText: 'حذف',
                      });
                      if (!ok) return;
                      try {
                        await api('/students/' + s.id, { method: 'DELETE', admin: true });
                        toast('تم حذف الطالب');
                        await refreshBatches();
                        await drawList();
                      } catch (x) {
                        toast(x.message);
                      }
                    },
                  },
                  'حذف'
                )
              )
            )
          )
        );
      }

      filterInput.addEventListener('input', e => {
        adminSearch = e.target.value;
        renderFilteredRows();
      });
      genderSel.addEventListener('change', e => {
        adminGender = e.target.value;
        renderFilteredRows();
      });

      box.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h(
            'div',
            { class: 'admin-bar' },
            h('h2', {}, `طلاب الدفعة (${currentStudents.length})`),
            h(
              'div',
              { class: 'admin-actions' },
              h('button', { class: 'btn subtle sm', type: 'button', onclick: openImportModal }, 'استيراد CSV'),
              h('button', { class: 'btn subtle sm', type: 'button', onclick: exportCurrentCsv }, 'تصدير CSV'),
              h('button', { class: 'btn sm', type: 'button', onclick: () => studentForm(null) }, '+ إضافة طالب')
            )
          ),
          currentStudents.length
            ? h(
                'div',
                { class: 'tools tools-mb' },
                h('div', { class: 'field-grow' }, filterInput),
                genderSel
              )
            : null,
          countLine,
          listEl
        )
      );

      renderFilteredRows();
    }

    renderBatchSelect();
    renderStats();

    show(
      h('a', { class: 'crumb', href: '#/' }, '→ العودة إلى الدليل'),
      h('h1', {}, 'لوحة المسؤول'),
      statsBox,
      h(
        'div',
        { class: 'card card-mb' },
        h(
          'div',
          { class: 'tools' },
          h('div', { class: 'field-grow' }, h('label', { for: 'bsel' }, 'الدفعة المحددة'), batchSel),
          h('div', { class: 'field-grow' }, h('label', { for: 'nb' }, 'إضافة دفعة جديدة'), newBatchInput),
          h('button', { class: 'btn ghost', type: 'button', onclick: addBatch }, 'إضافة دفعة')
        ),
        h(
          'div',
          { class: 'batch-ops' },
          batches.length ? h('button', { class: 'btn subtle sm', type: 'button', onclick: renameBatchModal }, 'تعديل رقم الدفعة') : null,
          batches.length ? h('button', { class: 'btn danger sm', type: 'button', onclick: deleteBatch }, 'حذف الدفعة') : null,
          h('button', { class: 'btn subtle sm', type: 'button', onclick: downloadBackup }, 'نسخة احتياطية (JSON)')
        )
      ),
      box
    );

    if (editStudentId) {
      try {
        const student = await api('/students/' + editStudentId, { admin: true });
        cur = String(student.batch_id);
        sessionStorage.setItem('wesal_adm_batch', cur);
        renderBatchSelect();
        renderStats();
        studentForm(student);
        return;
      } catch (x) {
        toast(x.message);
      }
    }

    await drawList();
  }

  // ---------- Global Keyboard Shortcuts ----------
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activeModalClose) {
      e.preventDefault();
      closeModal();
      return;
    }
    if (
      e.key === '/' &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName || '')
    ) {
      const searchEl = document.querySelector('main input[type="search"]');
      if (searchEl) {
        e.preventDefault();
        searchEl.focus();
      }
    }
  });

  // ---------- Routing ----------
  async function route() {
    closeModal();
    $main.classList.remove('wide');
    const [, page, id, subId] = location.hash.split('/');
    const loggedIn = Boolean(token || adminToken);
    $out.hidden = !loggedIn;
    $adminLink.hidden = !adminToken || page === 'admin';
    $footerAdmin.hidden = page === 'admin';

    try {
      if (page === 'admin') {
        const editId = id === 'edit' && subId ? subId : null;
        return await adminView(editId);
      }
      if (!loggedIn) {
        return loginView({
          title: 'وصال',
          subtitle: 'دليل طلاب جامعة البطانة',
          intro: {
            title: 'مرحب بيك في وصال | دليل طلاب جامعة البطانة',
            body: 'وصال منصة بتجمع طلاب جامعة البطانة، وبتسهّل عليك البحث عن زملائك والتعرّف على طلاب الدفعات المختلفة ومشاركة المعلومات ووسائل التواصل.',
            tagline: 'وصال.. بنعرف بعض، وتواصل يدوم.',
          },
          path: '/login',
          onOk: t => {
            token = t;
            sessionStorage.setItem('wesal_token', t);
            route();
          },
        });
      }
      if (page === 'batch' && id) await studentsView(id);
      else if (page === 'student' && id) await profileView(id);
      else await batchesView();
    } catch (e) {
      if (e.message !== 'انتهت الجلسة') {
        show(
          h(
            'div',
            { class: 'empty-box' },
            h('p', {}, e.message),
            h('button', { class: 'btn subtle sm', type: 'button', onclick: route }, 'إعادة المحاولة')
          )
        );
      }
    }
  }

  $out.addEventListener('click', () => {
    token = '';
    adminToken = '';
    sessionStorage.clear();
    toast('تم تسجيل الخروج');
    location.hash = '#/';
    route();
  });

  window.addEventListener('hashchange', route);
  route();
})();
