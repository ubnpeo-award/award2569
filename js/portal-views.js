/**
 * ระบบหลังบ้านครบวงจร รองรับผู้สมัคร 2,000+ ราย:
 * - เจ้าหน้าที่ (Staff): ตรวจเอกสาร (แบ่งหน้า), ดูการ์ดสรุปคะแนน, ติดตามยอดตอบรับ
 * - คณะกรรมการ (Committee):
 *     1) ดาวน์โหลด/อัปโหลด Excel (.xlsx) & CSV เฉพาะรายใหม่ที่ยังไม่ประเมิน (Batch 200 ราย/รอบ ไม่ทับคะแนนเดิม)
 *     2) โหมดคีย์คะแนนออนไลน์ (คีย์หลายคนต่อเนื่องในหน้าเดียว + ปุ่มประเมินละเอียด 20 ข้อ)
 *     3) แก้ไขคะแนนผ่านหน้าเว็บแบบบังคับระบุเหตุผล + เก็บประวัติเก่า->ใหม่ (EvaluationHistory) + ล็อกรอบโดย Admin
 * - ผู้ดูแลระบบ (Admin): มุมมองการ์ดดีเทล (พร้อมรูปผู้สมัครและชื่อกรรมการทุกคน) + มุมมองตาราง, อนุมัติประกาศผล,
 *     จัดการทำเนียบเพชรเสมา 2568 (48 ราย), จัดการผู้ใช้, ตั้งค่าสวิตช์ล็อกรอบ & Telegram Bot แจ้งเตือนเรียลไทม์
 */
window.PortalViews = (() => {
  const U = window.Utils;
  const D = window.AWARD_DATA;
  const esc = U.escapeHtml;

  const PORTAL_CACHE_PREFIX = 'ubn_award2569_portal_cache_v2_';
  const PORTAL_IDB_NAME = 'ubn_award2569_portal_idb_v1';
  const PORTAL_IDB_STORE = 'portal_cache';
  let _portalIdbPromise = null;

  function openPortalIdb() {
    if (_portalIdbPromise) return _portalIdbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    _portalIdbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(PORTAL_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(PORTAL_IDB_STORE)) {
            db.createObjectStore(PORTAL_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return _portalIdbPromise;
  }

  let portalState = {
    activeTab: 'overview',
    overviewViewMode: 'cards', // 'cards' | 'table'
    staffSubMode: 'list', // 'list' | 'stats'
    staffShowLockedAdmin: false, // เฉพาะ admin: เปิดดูรายชื่อที่ผ่านคุณสมบัติและถูกล็อกแล้วในตารางตรวจเอกสาร
    committeeSubMode: 'excel', // 'excel' | 'quick' | 'done'
    data: null,
    syncing: false,
    filters: { search: '', award: 'ALL', status: 'ALL', agency: 'ALL' },
    staffFilters: { search: '', award: 'ALL', status: 'ALL', reviewer: 'ALL', sort: 'newest' },
    confViewMode: 'standard', // 'standard' | 'treasurer'
    confFilter: { search: '', award: 'ALL', channel: 'ALL', sort: 'newest', reconcile: 'ALL' },
    pages: { overview: 1, staff: 1, cmQuick: 1, cmDone: 1, conf: 1, pastps: 1, surveys: 1 },
    surveyFilter: { search: '', onlySuggestions: false, sort: 'newest' },
    excelPreview: null
  };

  function getEffectiveThreshold(settings) {
    const raw = Number(settings?.evalPassThreshold);
    if (settings && settings.psFallbackThreshold === undefined && raw === 80) return 95;
    return raw > 0 ? raw : 95;
  }

  function isStaffQualifiedLocked(settings) {
    const raw = settings && settings.staffQualifiedLocked !== undefined && settings.staffQualifiedLocked !== ''
      ? String(settings.staffQualifiedLocked).trim().toUpperCase()
      : 'TRUE';
    return raw !== 'FALSE';
  }

  function isQualifiedLockedApp(a) {
    if (!a) return false;
    if (a.isQualifiedLocked === true) return true;
    const st = String(a.status || '').trim();
    return (
      st === 'ผ่านคุณสมบัติ-รอคัดเลือก' ||
      st === 'ผ่านการคัดเลือก' ||
      st === 'ไม่ผ่านการคัดเลือก' ||
      String(a.published || '').toUpperCase() === 'TRUE'
    );
  }

  function getEffectiveFee(val, fallback) {
    const n = Number(val);
    return n > 0 ? n : fallback;
  }

  function getLikertLevel(mean) {
    const m = Number(mean || 0);
    if (m >= 4.51) return 'มากที่สุด';
    if (m >= 3.51) return 'มาก';
    if (m >= 2.51) return 'ปานกลาง';
    if (m >= 1.51) return 'น้อย';
    return 'น้อยที่สุด';
  }

  const SURVEY_Q_META = [
    { key: 'q1_ease', short: '1. ความสะดวกและเข้าใจง่าย', full: '1. ความสะดวกและเข้าใจง่ายของขั้นตอนการคัดกรองและการกรอกใบสมัคร' },
    { key: 'q2_speed', short: '2. ความเร็ว เสถียร และการอัปโหลด', full: '2. ความรวดเร็วในการโหลดหน้าเว็บ ความเสถียร และการอัปโหลดไฟล์เอกสาร' },
    { key: 'q3_clarity', short: '3. ความชัดเจนหลักเกณฑ์ตามประกาศฯ', full: '3. ความชัดเจนของหลักเกณฑ์ เงื่อนไข หมายเหตุ และการคำนวณอายุงานตามประกาศฯ' },
    { key: 'q4_design', short: '4. การตรวจสอบสถานะและการแจ้งเตือน', full: '4. ความชัดเจนของระบบตรวจสอบสถานะ การแจ้งเตือน และการติดตามผลการพิจารณา' },
    { key: 'q5_overall', short: '5. ความพึงพอใจโดยรวมต่อระบบ', full: '5. ความพึงพอใจโดยรวมต่อระบบการคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569' }
  ];

  function inflateCompactPortalData(res) {
    if (!res || !Array.isArray(res.applications)) return res;
    if (res.payloadFormat !== 'compact_v1') return res;
    const dict = Array.isArray(res.committeeDict) ? res.committeeDict : [];
    res.applications = res.applications.map((a) => {
      const evTuples = Array.isArray(a._ev) ? a._ev : [];
      const evals = evTuples.map((t) => {
        const pair = dict[t[0]] || ['', ''];
        const dec = t[4] === 1 ? 'ผ่านเกณฑ์' : (t[4] === 0 ? 'ไม่ผ่านเกณฑ์' : (t[4] || ''));
        const mode = t[6] === 'pf' ? 'passfail' : (t[6] === 'dt' ? 'detailed' : 'domain');
        return {
          appCode: a.appCode,
          committeeUsername: pair[0] || '',
          committeeName: pair[1] || '',
          totalScore: t[1],
          maxScore: t[2] || 100,
          percentage: t[3],
          decision: dec,
          domainScoresJson: t[5] || '{}',
          evalMode: mode,
          comment: t[7] || '',
          evaluatedAt: t[8] || '',
          updatedAt: t[8] || ''
        };
      });
      const out = Object.assign({
        isQualifiedLocked: false,
        published: 'FALSE',
        avgScore: '',
        committeeResult: '',
        evalCount: 0,
        evalPassCount: 0,
        evalFailCount: 0,
        myEvaluation: null,
        evaluations: evals,
        evaluationHistory: [],
        confirmation: null,
        activeReviewLock: null
      }, a);
      if (out.avgScore === undefined || out.avgScore === null) out.avgScore = '';
      out.evaluations = evals;
      delete out._ev;
      return out;
    });
    delete res.payloadFormat;
    delete res.committeeDict;
    return res;
  }

  async function readPortalCache(username) {
    if (!username) return null;
    try {
      const db = await openPortalIdb();
      if (db) {
        const val = await new Promise((resolve) => {
          try {
            const tx = db.transaction(PORTAL_IDB_STORE, 'readonly');
            const req = tx.objectStore(PORTAL_IDB_STORE).get(PORTAL_CACHE_PREFIX + username);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          } catch (e) { resolve(null); }
        });
        if (val && val.ok && Array.isArray(val.applications)) return inflateCompactPortalData(val);
      }
    } catch (e) {}
    try {
      const raw = localStorage.getItem(PORTAL_CACHE_PREFIX + username);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && parsed.ok && Array.isArray(parsed.applications)) ? inflateCompactPortalData(parsed) : null;
    } catch (e) {
      return null;
    }
  }

  function savePortalCache(username, data) {
    if (!username || !data) return Promise.resolve();
    const idbTask = openPortalIdb().then((db) => {
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(PORTAL_IDB_STORE, 'readwrite');
          tx.objectStore(PORTAL_IDB_STORE).put(data, PORTAL_CACHE_PREFIX + username);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) { resolve(); }
      });
    }).catch(() => {});
    try {
      localStorage.setItem(PORTAL_CACHE_PREFIX + username, JSON.stringify(data));
    } catch (e) {
      // หากใหญ่เกินโควต้า 5MB ของ localStorage ข้อมูลถูกเก็บใน IndexedDB เรียบร้อยแล้ว
    }
    return idbTask;
  }

  function clearPortalCache(username) {
    if (username) {
      openPortalIdb().then((db) => {
        if (!db) return;
        try {
          const tx = db.transaction(PORTAL_IDB_STORE, 'readwrite');
          tx.objectStore(PORTAL_IDB_STORE).delete(PORTAL_CACHE_PREFIX + username);
        } catch (e) {}
      }).catch(() => {});
    }
    try {
      if (username) localStorage.removeItem(PORTAL_CACHE_PREFIX + username);
    } catch (e) {}
  }

  function isModalOpenNow() {
    const bd = document.getElementById('modalBackdrop');
    return !!(bd && !bd.classList.contains('hidden'));
  }

  function roleLabel(role) {
    if (role === 'admin') return 'ผู้ดูแลระบบ (Admin)';
    if (role === 'staff_committee') return 'เจ้าหน้าที่และคณะกรรมการคัดเลือก';
    if (role === 'staff') return 'เจ้าหน้าที่ตรวจสอบเอกสาร';
    if (role === 'committee') return 'คณะกรรมการคัดเลือก';
    return role;
  }

  function paginate(list, page, pageSize) {
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    const safePage = Math.min(Math.max(1, page || 1), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
      slice: list.slice(start, start + pageSize),
      page: safePage,
      totalPages,
      total: list.length,
      start: list.length ? start + 1 : 0,
      end: Math.min(start + pageSize, list.length)
    };
  }

  function renderPaginationBar(pg, keyPrefix) {
    if (pg.total <= 0) return '';
    return `
      <div class="pagination-bar">
        <span class="tabular">แสดงรายการที่ <strong>${pg.start}–${pg.end}</strong> จากทั้งหมด <strong>${pg.total.toLocaleString()}</strong> รายการ (หน้า ${pg.page} / ${pg.totalPages})</span>
        <div class="pagination-btns">
          <button type="button" class="btn btn-secondary btn-sm" data-pg="${keyPrefix}|1" ${pg.page <= 1 ? 'disabled' : ''}>หน้าแรก</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pg="${keyPrefix}|${pg.page - 1}" ${pg.page <= 1 ? 'disabled' : ''}>ก่อนหน้า</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pg="${keyPrefix}|${pg.page + 1}" ${pg.page >= pg.totalPages ? 'disabled' : ''}>ถัดไป</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pg="${keyPrefix}|${pg.totalPages}" ${pg.page >= pg.totalPages ? 'disabled' : ''}>หน้าสุดท้าย</button>
        </div>
      </div>
    `;
  }

  function getPhotoSrc(app) {
    return (app && app.photoUrl) ? app.photoUrl : U.avatarPlaceholder(app?.fullName);
  }

  function nomineeStatusLabel(app) {
    const raw = String(app?.nomineeStatus || '').trim();
    if (raw === 'เกษียณอายุราชการ') return 'เกษียณอายุราชการแล้ว';
    return 'ปฏิบัติหน้าที่อยู่ (ยังอยู่ในราชการ / ยังไม่เกษียณ)';
  }

  function nomineeStatusBadge(app) {
    const isRetired = String(app?.nomineeStatus || '').trim() === 'เกษียณอายุราชการ';
    return isRetired
      ? '<span class="badge badge-gold">เกษียณอายุราชการแล้ว</span>'
      : '<span class="badge badge-indigo">ยังอยู่ในราชการ</span>';
  }

  function boolThai(val) {
    return String(val).toUpperCase() === 'TRUE' || val === true ? 'รับรองแล้ว ✓' : '-';
  }

  function formatStaffChecklistBadges(app) {
    if (!app || !app.staffChecklistJson) return '';
    try {
      const saved = JSON.parse(app.staffChecklistJson);
      const def = D.getStaffChecklistByAwardCode(app.awardCode);
      const rows = (def.items || []).map(it => {
        const st = saved[it.id];
        if (!st || st === 'unchecked') return '';
        const cls = st === 'pass' ? 'badge-green' : (st === 'missing' ? 'badge-red' : 'badge-muted');
        const txt = st === 'pass' ? 'ครบ ✓' : (st === 'missing' ? 'ขาด ✗' : 'ข้าม');
        return `<span class="badge ${cls}" style="font-size:0.74rem;">${esc(it.clause)}: ${txt}</span>`;
      }).filter(Boolean);
      return rows.length ? `<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">${rows.join('')}</div>` : '';
    } catch (e) {
      return '';
    }
  }

  function formatDomainSummary(ev, awardCode = '') {
    try {
      const ds = typeof ev.domainScoresJson === 'string' ? JSON.parse(ev.domainScoresJson || '{}') : (ev.domainScoresJson || {});
      const keys = Object.keys(ds);
      if (!keys.length) return '';
      const code = awardCode || ev.awardCode || '';
      if (keys.includes('d3') || keys.includes('d4') || ['PS', 'RT', 'KN'].includes(code)) {
        return `5.1 ความรู้ความสามารถฯ: ${ds.d1 ?? '-'}/25 | 5.2 การครองตน: ${ds.d2 ?? '-'}/25 | 5.3 การครองคน: ${ds.d3 ?? '-'}/25 | 5.4 การครองงาน: ${ds.d4 ?? '-'}/25`;
      }
      if (code === 'PC') {
        return `4.1 สร้างการเปลี่ยนแปลงในชีวิตผู้เรียน: ${ds.d1 ?? '-'}/50 | 4.2 คุณูปการและความทุ่มเทเสียสละ: ${ds.d2 ?? '-'}/50`;
      }
      return `ด้านที่ 1: ${ds.d1 ?? '-'} | ด้านที่ 2: ${ds.d2 ?? '-'}`;
    } catch (e) {
      return '';
    }
  }

  // ==========================================================================
  // 1. หน้าเข้าสู่ระบบ (LOGIN)
  // ==========================================================================
  function renderLogin(root) {
    const isDemo = window.ApiClient.isDemoMode();
    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>เข้าสู่ระบบเจ้าหน้าที่ คณะกรรมการ และผู้ดูแลระบบ</h1>
          <p>สำหรับบุคลากรที่ได้รับการแต่งตั้งเพื่อตรวจสอบเอกสาร ประเมินคัดเลือกผลงาน ประกาศผล และบริหารจัดการระบบ</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <div class="panel" style="max-width:520px; margin:0 auto;">
            <div class="panel-head">
              <h2>${U.icon('lock', 20)} ลงชื่อเข้าใช้งานระบบหลังบ้าน</h2>
            </div>

            <form id="portalLoginForm" style="display:flex; flex-direction:column; gap:16px;">
              <div class="field">
                <label for="loginUser">ชื่อผู้ใช้ (Username) <span class="req">*</span></label>
                <input type="text" id="loginUser" autocomplete="username" placeholder="กรอกชื่อผู้ใช้" required>
              </div>
              <div class="field">
                <label for="loginPass">รหัสผ่าน (Password) <span class="req">*</span></label>
                <input type="password" id="loginPass" autocomplete="current-password" placeholder="กรอกรหัสผ่าน" required>
              </div>
              <button type="submit" class="btn btn-primary" id="btnLoginSubmit">${U.icon('shield', 18)} เข้าสู่ระบบ</button>
            </form>

            ${isDemo ? `
              <div style="margin-top:24px; padding-top:18px; border-top:1px solid var(--border-hairline);">
                <div style="font-size:0.86rem; font-weight:700; color:var(--purple-900); margin-bottom:10px;">
                  บัญชีทดลองใช้งานในเครื่อง (คลิกเพื่อกรอกและทดสอบสิทธิ์แต่ละบทบาททันที):
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-login="admin|Ubn@2569">แอดมิน (admin)</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-login="staff01|Staff@2569">เจ้าหน้าที่ (staff01)</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-login="judge01|Judge@2569">กรรมการ ทุกรางวัล (judge01)</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-login="judge_ps|Judge@2569">กรรมการ แนบท้าย 1 (judge_ps)</button>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll('[data-quick-login]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [u, p] = btn.getAttribute('data-quick-login').split('|');
        root.querySelector('#loginUser').value = u;
        root.querySelector('#loginPass').value = p;
        root.querySelector('#portalLoginForm').requestSubmit();
      });
    });

    root.querySelector('#portalLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = root.querySelector('#btnLoginSubmit');
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจสอบสิทธิ์...';

      const res = await window.ApiClient.call('login', {
        username: root.querySelector('#loginUser').value.trim(),
        password: root.querySelector('#loginPass').value
      });

      if (!res.ok) {
        window.App.toast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('shield', 18)} เข้าสู่ระบบ`;
        return;
      }

      window.ApiClient.setSession(res.token, res.user);
      window.App.updateNavAuth();
      window.App.toast(`ยินดีต้อนรับ ${res.user.fullName}`, 'ok');
      portalState.activeTab = res.user.role === 'committee' ? 'committee' : ((res.user.role === 'staff' || res.user.role === 'staff_committee') ? 'staff' : 'overview');
      renderPortal(root);
    });
  }

  // ==========================================================================
  // 2. หน้าพอร์ทัลหลักหลังล็อกอิน (PORTAL SHELL — แสดงผลทันทีจากแคช + ซิงค์เบื้องหลัง)
  // ==========================================================================
  async function renderPortal(root, opts = {}) {
    const storedUser = window.ApiClient.getStoredUser();
    const token = window.ApiClient.getToken();
    if (!storedUser || !token) {
      renderLogin(root);
      return;
    }

    // หากเปิดมาจากกระดิ่งแจ้งเตือน (#portal?tab=staff&code=UBN69-...) ให้สลับไปแท็บเจ้าหน้าที่และกรองรหัสนั้นทันที!
    const routeParams = (opts && opts.params) ? opts.params : {};
    if (routeParams.tab) {
      portalState.activeTab = routeParams.tab;
    }
    if (routeParams.code) {
      portalState.activeTab = 'staff';
      portalState.staffSubMode = 'list';
      portalState.staffFilters = { search: routeParams.code, award: 'ALL', status: 'ALL', reviewer: 'ALL' };
      portalState.pages.staff = 1;
    }

    const forceNetwork = !!(opts && opts.forceNetwork);
    const cached = !forceNetwork ? await readPortalCache(storedUser.username) : null;

    if (cached) {
      portalState.data = cached;
      portalState.syncing = true;
      const tabs = getTabsForRole(cached.user);
      if (!tabs.some(t => t.id === portalState.activeTab)) {
        portalState.activeTab = tabs[0].id;
      }
      renderPortalWorkspace(root, tabs);
    } else {
      root.innerHTML = `
        <div class="page-band"><div class="container"><h1>ระบบบริหารจัดการและคัดเลือกรางวัล ประจำปี 2569</h1><p>กำลังโหลดข้อมูลสิทธิ์ ${esc(roleLabel(storedUser.role))}...</p></div></div>
        <section class="page-section"><div class="container"><div class="loading-shell"><div class="spinner"></div><p>กำลังดึงข้อมูลจากฐานข้อมูล Google Sheet...</p></div></div></section>
      `;
    }

    const rawRes = await window.ApiClient.call('getPortalData', {});
    portalState.syncing = false;
    if (!rawRes.ok) {
      clearPortalCache(storedUser.username);
      window.ApiClient.setSession(null, null);
      window.App.updateNavAuth();
      window.App.toast(rawRes.error || 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'err');
      renderLogin(root);
      return;
    }

    const res = inflateCompactPortalData(rawRes);
    portalState.data = res;
    savePortalCache(res.user.username, res);
    const tabs = getTabsForRole(res.user);
    if (!tabs.some(t => t.id === portalState.activeTab)) {
      portalState.activeTab = tabs[0].id;
    }

    // ถ้าแสดงผลจากแคชไปแล้ว และผู้ใช้กำลังเปิด Modal ค้างอยู่หรือย้ายหน้าออกไปแล้ว อย่าขัดจังหวะ
    const currentHash = (location.hash || '').replace(/^#/, '').split('?')[0];
    if (cached && (isModalOpenNow() || currentHash !== 'portal')) {
      const refBtn = root.querySelector('#btnRefreshPortal');
      if (refBtn) refBtn.innerHTML = `${U.icon('refresh', 15)} รีเฟรชข้อมูล`;
      return;
    }

    renderPortalWorkspace(root, tabs);
  }

  function canViewConfirmations(userObj) {
    if (!userObj) return false;
    return userObj.role === 'admin' || userObj.canViewConfirmations === true || String(userObj.canViewConfirmations || '').trim().toUpperCase() === 'TRUE';
  }

  function getTabsForRole(roleOrUser) {
    const userObj = (roleOrUser && typeof roleOrUser === 'object') ? roleOrUser : (portalState.data?.user || null);
    const role = (roleOrUser && typeof roleOrUser === 'object') ? roleOrUser.role : roleOrUser;
    if (role === 'admin') {
      return [
        { id: 'overview', label: 'การ์ดสรุปคะแนน & ประกาศผล', icon: 'award' },
        { id: 'analytics', label: 'สรุปสถิติผู้สมัคร', icon: 'barChart' },
        { id: 'staff', label: 'ตรวจคุณสมบัติ (เจ้าหน้าที่)', icon: 'clipboard' },
        { id: 'committee', label: 'ประเมินคะแนน (กรรมการ)', icon: 'checkCircle' },
        { id: 'confirmations', label: 'ยอดตอบรับรับรางวัล', icon: 'calendar' },
        { id: 'confirmAudit', label: 'ตรวจตอบรับ vs ผลประเมิน', icon: 'shield' },
        { id: 'meetingDeck', label: 'สไลด์ประชุม 28 ธ.ค.', icon: 'fileText' },
        { id: 'pastps', label: 'ทำเนียบเพชรเสมา 2568 (48)', icon: 'shield' },
        { id: 'users', label: 'จัดการผู้ใช้งาน', icon: 'users' },
        { id: 'settings', label: 'ตั้งค่าระบบ & แจ้งเตือน', icon: 'settings' },
        { id: 'surveys', label: 'ผลความพึงพอใจ & ประวัติ', icon: 'star' }
      ];
    }
    let tabs;
    if (role === 'staff_committee') {
      tabs = [
        { id: 'analytics', label: 'สรุปสถิติผู้สมัคร', icon: 'barChart' },
        { id: 'staff', label: 'ตรวจคุณสมบัติและเอกสาร', icon: 'clipboard' },
        { id: 'committee', label: 'ประเมินคะแนน (กรรมการ)', icon: 'checkCircle' }
      ];
    } else if (role === 'staff') {
      tabs = [
        { id: 'analytics', label: 'สรุปสถิติผู้สมัคร', icon: 'barChart' },
        { id: 'staff', label: 'ตรวจคุณสมบัติและเอกสาร', icon: 'clipboard' }
      ];
    } else {
      tabs = [
        { id: 'committee', label: 'ประเมินคัดเลือกผลงาน (Excel / ออนไลน์)', icon: 'checkCircle' }
      ];
    }
    if (canViewConfirmations(userObj)) {
      tabs.push({ id: 'confirmations', label: 'ยอดตอบรับรับรางวัล', icon: 'calendar' });
    }
    return tabs;
  }

  function renderPortalWorkspace(root, tabs) {
    const { user, applications, settings, confirmations, visits } = portalState.data;
    const activeApps = applications.filter(a => a.status !== 'ยกเลิก');
    const pendingStaff = activeApps.filter(a => a.status === 'รอเจ้าหน้าที่ตรวจสอบ').length;
    const readyEval = activeApps.filter(a => a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก').length;
    const passedCount = activeApps.filter(a => a.status === 'ผ่านการคัดเลือก').length;
    const failedEvalCount = activeApps.filter(a => a.status === 'ไม่ผ่านการคัดเลือก').length;
    const otherExtraCount = activeApps.length - pendingStaff - readyEval - passedCount - failedEvalCount;
    const remainingTotal = failedEvalCount + otherExtraCount;
    const publishedCount = activeApps.filter(a => String(a.published).toUpperCase() === 'TRUE').length;
    const totalVisits = Number(visits?.total ?? visits?.totalVisits ?? 0);
    const todayVisits = Number(visits?.today ?? visits?.todayVisits ?? 0);

    root.innerHTML = `
      <div class="page-band">
        <div class="container" style="display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap;">
          <div>
            <h1>${esc(roleLabel(user.role))}</h1>
            <p>${esc(user.fullName)} (${esc(user.username)}) • ${esc(user.org || 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี')}
              ${(user.role === 'committee' || user.role === 'staff_committee') ? ` • ขอบเขตรางวัล: <strong>${esc(user.assignedAwards || 'ALL')}</strong>` : ''}
            </p>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <button type="button" class="btn btn-ghost-light btn-sm" id="btnChangeMyPassword">${U.icon('lock', 15)} เปลี่ยนรหัสผ่าน</button>
            <button type="button" class="btn btn-ghost-light btn-sm" id="btnRefreshPortal">${U.icon('refresh', 15)} ${portalState.syncing ? 'กำลังซิงค์ข้อมูลล่าสุด...' : 'รีเฟรชข้อมูล'}</button>
            <button type="button" class="btn btn-gold btn-sm" id="btnLogoutPortal">${U.icon('logout', 15)} ออกจากระบบ</button>
          </div>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          <div class="summary-strip summary-strip-6">
            <div class="summary-cell">
              <span class="s-label">${user.role === 'committee' ? 'ผลงานในความรับผิดชอบ' : 'ใบสมัครทั้งหมด'}</span>
              <span class="s-val tabular">${activeApps.length.toLocaleString()}</span>
              <span class="s-sub">รองรับไม่จำกัดจำนวน</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">รอเจ้าหน้าที่ตรวจ</span>
              <span class="s-val tabular">${pendingStaff.toLocaleString()}</span>
              <span class="s-sub">ตรวจคุณสมบัติเบื้องต้น</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">รอ/กำลังคัดเลือก</span>
              <span class="s-val tabular">${readyEval.toLocaleString()}</span>
              <span class="s-sub">ผ่านคุณสมบัติแล้ว</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">ผ่านการคัดเลือก</span>
              <span class="s-val tabular">${passedCount.toLocaleString()}</span>
              <span class="s-sub">ขึ้นประกาศแล้ว ${publishedCount.toLocaleString()} คน</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">${otherExtraCount > 0 ? 'ไม่ผ่าน / สถานะอื่น' : 'ไม่ผ่านการคัดเลือก'}</span>
              <span class="s-val tabular" style="${remainingTotal > 0 ? 'color:#B91C1C;' : ''}">${remainingTotal.toLocaleString()}</span>
              <span class="s-sub">${otherExtraCount > 0 ? `ไม่ผ่าน ${failedEvalCount.toLocaleString()} • อื่นๆ ${otherExtraCount.toLocaleString()}` : (failedEvalCount > 0 ? 'ไม่ผ่านเกณฑ์ประเมิน' : 'ครบทุกรายการ')}</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">สถานะรอบประเมิน</span>
              <span class="s-val" style="font-size:1.05rem; padding-top:4px;">${settings.evaluationLocked === 'TRUE' ? 'ล็อกคะแนนแล้ว' : 'เปิดให้คะแนน'}</span>
              <span class="s-sub">${canViewConfirmations(user) ? `ตอบรับแล้ว ${(confirmations || []).length} คน${totalVisits > 0 ? ' • ' : ''}` : ''}${totalVisits > 0 ? `เข้าชมเว็บ <span class="tabular" data-stat-visits>${totalVisits.toLocaleString()}</span> (วันนี้ <span class="tabular" data-stat-visits-today>${todayVisits.toLocaleString()}</span>)` : (!canViewConfirmations(user) ? 'ระบบคัดเลือกรางวัล 2569' : '')}</span>
            </div>
          </div>

          <div class="portal-tabs" role="tablist">
            ${tabs.map(t => `
              <button type="button" class="portal-tab ${portalState.activeTab === t.id ? 'active' : ''}" data-ptab="${t.id}">
                ${U.icon(t.icon, 16)} ${esc(t.label)}
              </button>
            `).join('')}
          </div>

          <div id="portalTabContent"></div>
        </div>
      </section>
    `;

    root.querySelector('#btnChangeMyPassword')?.addEventListener('click', () => openChangePasswordModal(user));
    root.querySelector('#btnRefreshPortal')?.addEventListener('click', () => renderPortal(root, { forceNetwork: true }));
    root.querySelector('#btnLogoutPortal')?.addEventListener('click', () => {
      clearPortalCache(user.username);
      portalState.staffSubMode = 'list';
      portalState.staffShowLockedAdmin = false;
      window.ApiClient.setSession(null, null);
      window.App.updateNavAuth();
      window.App.toast('ออกจากระบบแล้ว', 'info');
      renderLogin(root);
    });

    root.querySelectorAll('[data-ptab]').forEach(btn => {
      btn.addEventListener('click', () => {
        portalState.activeTab = btn.getAttribute('data-ptab');
        renderPortalWorkspace(root, tabs);
      });
    });

    const host = root.querySelector('#portalTabContent');
    if (portalState.activeTab === 'overview') renderAdminOverviewTab(host, root);
    else if (portalState.activeTab === 'analytics') window.ExecutiveModules.renderApplicantAnalyticsTab(host, portalState.data);
    else if (portalState.activeTab === 'staff') renderStaffReviewTab(host, root);
    else if (portalState.activeTab === 'committee') renderCommitteeTab(host, root);
    else if (portalState.activeTab === 'confirmations') {
      if (canViewConfirmations(user)) {
        renderConfirmationsTab(host, root);
      } else {
        host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) และผู้ที่ได้รับอนุญาตเท่านั้น</div></div>`;
      }
    }
    else if (portalState.activeTab === 'confirmAudit') {
      if (user.role === 'admin') {
        window.ExecutiveModules.renderAdminConfirmAuditTab(
          host,
          portalState.data,
          (appObj) => openScoreDetailCardModal(appObj, root, true),
          (confObj) => openAdminEditConfirmationModal(confObj, root)
        );
      } else {
        host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div></div>`;
      }
    }
    else if (portalState.activeTab === 'meetingDeck') {
      if (user.role === 'admin' && window.MeetingDeck) {
        window.MeetingDeck.renderAdminMeetingDeckTab(
          host,
          portalState.data,
          (appObj) => openScoreDetailCardModal(appObj, root, true),
          async () => {
            const fresh = await window.ApiClient.call('getPortalData', {});
            if (fresh && fresh.ok) {
              portalState.data = fresh;
              try {
                localStorage.setItem('ubn_award2569_portal_cache_v1', JSON.stringify({ ts: Date.now(), username: fresh.user?.username, data: fresh }));
              } catch (e) {}
              return fresh;
            }
            return null;
          }
        );
      } else {
        host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div></div>`;
      }
    }
    else if (portalState.activeTab === 'pastps') renderPastPhetSemaTab(host, root);
    else if (portalState.activeTab === 'users') renderUsersTab(host, root);
    else if (portalState.activeTab === 'settings') renderSettingsTab(host, root);
    else if (portalState.activeTab === 'surveys') renderSurveysAndLogsTab(host);
    U.enableAllTableDragPan(host);
  }

  function openChangePasswordModal(user) {
    window.App.openModal(`
      <div class="modal-header" style="background:linear-gradient(135deg,#250C54 0%,#3E1782 100%); color:#FFFFFF; border-bottom:3px solid #D4AF37;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:10px; background:rgba(212,175,55,0.22); color:#F5E6B3;">${U.icon('lock', 19)}</span>
          <div>
            <h3 style="margin:0; color:#FFFFFF; font-size:1.05rem;">เปลี่ยนรหัสผ่านส่วนตัว</h3>
            <div style="font-size:0.78rem; color:#F5E6B3;">${esc(user.fullName)} (${esc(user.username)}) • ${esc(roleLabel(user.role))}</div>
          </div>
        </div>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <form id="changeMyPasswordForm">
        <div class="modal-body" style="display:flex; flex-direction:column; gap:14px;">
          <div class="field-group">
            <label for="chgPassCurrent">รหัสผ่านเดิม <span class="req">*</span></label>
            <input type="password" id="chgPassCurrent" autocomplete="current-password" placeholder="กรอกรหัสผ่านปัจจุบันที่ใช้เข้าสู่ระบบ" required>
          </div>
          <div class="field-group">
            <label for="chgPassNew">รหัสผ่านใหม่ <span class="req">*</span></label>
            <input type="password" id="chgPassNew" autocomplete="new-password" minlength="6" maxlength="64" placeholder="ตั้งรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)" required>
            <span class="field-hint">แนะนำให้ใช้ตัวอักษรภาษาอังกฤษผสมตัวเลข อย่างน้อย 6–8 ตัวอักษร และไม่ซ้ำกับรหัสผ่านเดิม</span>
          </div>
          <div class="field-group">
            <label for="chgPassConfirm">ยืนยันรหัสผ่านใหม่ <span class="req">*</span></label>
            <input type="password" id="chgPassConfirm" autocomplete="new-password" minlength="6" maxlength="64" placeholder="พิมพ์รหัสผ่านใหม่อีกครั้งให้ตรงกัน" required>
            <div id="chgPassMatchHint" style="font-size:0.8rem; margin-top:4px;"></div>
          </div>
          <label style="display:inline-flex; align-items:center; gap:8px; font-size:0.86rem; color:var(--ink-secondary); cursor:pointer;">
            <input type="checkbox" id="chkShowChgPass">
            <span>แสดงรหัสผ่านที่พิมพ์</span>
          </label>
          <div class="notice notice-info" style="font-size:0.82rem; margin:0;">
            ${U.icon('shield', 16)}
            <div>รหัสผ่านใหม่จะถูกเข้ารหัสความปลอดภัย (SHA-256) ทันที หากลืมรหัสผ่านในภายหลัง สามารถติดต่อกลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี โทร. 045-959-660 ต่อ 105 เพื่อให้ผู้ดูแลระบบรีเซ็ตรหัสผ่านใหม่ได้</div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.App.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary btn-sm" id="btnSubmitChgPass">${U.icon('check', 15)} บันทึกรหัสผ่านใหม่</button>
        </div>
      </form>
    `);

    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '500px';

    const curInput = document.getElementById('chgPassCurrent');
    const newInput = document.getElementById('chgPassNew');
    const cfmInput = document.getElementById('chgPassConfirm');
    const matchHint = document.getElementById('chgPassMatchHint');
    const showChk = document.getElementById('chkShowChgPass');
    const form = document.getElementById('changeMyPasswordForm');

    const updateMatchHint = () => {
      const a = newInput.value.trim();
      const b = cfmInput.value.trim();
      if (!b) { matchHint.innerHTML = ''; return; }
      if (a === b && a.length >= 6) {
        matchHint.innerHTML = '<span style="color:#15803D; font-weight:600;">✓ รหัสผ่านใหม่ตรงกันพร้อมบันทึก</span>';
      } else if (a !== b) {
        matchHint.innerHTML = '<span style="color:#B91C1C; font-weight:600;">✗ รหัสผ่านใหม่ทั้งสองช่องยังไม่ตรงกัน</span>';
      } else {
        matchHint.innerHTML = '<span style="color:#B45309;">รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร</span>';
      }
    };
    newInput?.addEventListener('input', updateMatchHint);
    cfmInput?.addEventListener('input', updateMatchHint);

    showChk?.addEventListener('change', () => {
      const t = showChk.checked ? 'text' : 'password';
      [curInput, newInput, cfmInput].forEach(el => { if (el) el.type = t; });
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = curInput.value.trim();
      const newPassword = newInput.value.trim();
      const confirmPassword = cfmInput.value.trim();

      if (!currentPassword || !newPassword) {
        window.App.toast('กรุณากรอกรหัสผ่านเดิมและรหัสผ่านใหม่ให้ครบถ้วน', 'err');
        return;
      }
      if (newPassword.length < 6) {
        window.App.toast('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร', 'err');
        return;
      }
      if (newPassword !== confirmPassword) {
        window.App.toast('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง', 'err');
        cfmInput.focus();
        return;
      }
      if (newPassword === currentPassword) {
        window.App.toast('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม', 'err');
        newInput.focus();
        return;
      }

      const btn = document.getElementById('btnSubmitChgPass');
      btn.disabled = true;
      btn.innerHTML = 'กำลังบันทึกรหัสผ่านใหม่...';

      const res = await window.ApiClient.call('changeMyPassword', { currentPassword, newPassword });
      if (!res.ok) {
        window.App.toast(res.error || 'ไม่สามารถเปลี่ยนรหัสผ่านได้', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('check', 15)} บันทึกรหัสผ่านใหม่`;
        return;
      }

      window.App.closeModal();
      window.App.toast(res.message || 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งถัดไป', 'ok');
    });
  }

  function formatAppScoreDisplay(a, evsList) {
    const evs = Array.isArray(evsList) ? evsList : (a?.evaluations || []);
    const cnt = Number(a?.evalCount || evs.length || 0);
    if (cnt <= 0) {
      return { main: '-', tableText: 'ยังไม่ประเมิน', sub: 'รอประเมิน', isFail: false, isPassFail: false, hasNum: false };
    }
    const isPassFail = String(a?.awardCode || '').toUpperCase() === 'JR' || (evs.length > 0 && evs.every(e => e.evalMode === 'passfail'));
    const rawAvg = a?.avgScore;
    const hasNum = !isPassFail && rawAvg !== '' && rawAvg !== null && rawAvg !== undefined && !isNaN(Number(rawAvg));
    if (hasNum) {
      const isFail = a?.status === 'ไม่ผ่านการคัดเลือก';
      return { main: String(rawAvg), tableText: `${rawAvg}%`, sub: `เฉลี่ย (${cnt} ท่าน)`, isFail, isPassFail: false, hasNum: true };
    }
    const passEvs = evs.length ? evs.filter(e => e.decision === 'ผ่านเกณฑ์').length : Number(a?.evalPassCount || 0);
    const failEvs = evs.length ? (evs.length - passEvs) : Number(a?.evalFailCount || 0);
    const isFail = a?.status === 'ไม่ผ่านการคัดเลือก' || a?.committeeResult === 'ไม่ผ่านเกณฑ์' || (failEvs > passEvs);
    const label = isFail ? 'ไม่ผ่าน' : 'ผ่าน';
    return { main: label, tableText: label, sub: `มติ (${cnt} ท่าน)`, isFail, isPassFail: true, hasNum: false };
  }

  function sortAppsBySeniority(list) {
    const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
    return list.slice().sort((a, b) => {
      const oa = awardOrder[a.awardCode] || 99, ob = awardOrder[b.awardCode] || 99;
      if (oa !== ob) return oa - ob;
      const da = Number(a.serviceYears || 0) * 365 + Number(a.serviceMonths || 0) * 30 + Number(a.serviceDays || 0);
      const db = Number(b.serviceYears || 0) * 365 + Number(b.serviceMonths || 0) * 30 + Number(b.serviceDays || 0);
      if (db !== da) return db - da;
      return (Number(b.avgScore || -1) - Number(a.avgScore || -1));
    });
  }

  // ==========================================================================
  // 3. ADMIN TAB: การ์ดดีเทลสรุปคะแนนรายบุคคล & ประกาศผล (รองรับ 2,000 ราย)
  // ==========================================================================
  function renderAdminOverviewTab(host, root) {
    const { applications, settings } = portalState.data;
    const isPub = settings.announcementPublished === 'TRUE';
    const passTh = getEffectiveThreshold(settings);
    const fbTh = Number(settings.psFallbackThreshold || 85);
    const sorted = sortAppsBySeniority(applications);
    const judgeSet = new Set();
    applications.forEach(a => (a.evaluations || []).forEach(ev => {
      if (ev && ev.committeeName) judgeSet.add(String(ev.committeeName).trim());
    }));
    const allJudgeNames = Array.from(judgeSet).sort((a, b) => a.localeCompare(b, 'th'));
    const objectionsList = portalState.data.objections || [];
    const pendingObjCount = objectionsList.filter(o => o.status === 'รอตรวจสอบ' || o.status === 'อยู่ระหว่างเสนอคณะกรรมการ').length;

    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('award', 20)} สรุปผลคะแนนรายบุคคล (พร้อมรูปและชื่อกรรมการ) และประกาศผลรางวัล</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${portalState.overviewViewMode === 'cards' ? 'btn-primary' : 'btn-secondary'}" id="btnViewCards">${U.icon('grid', 15)} มุมมองการ์ดดีเทล</button>
            <button type="button" class="btn btn-sm ${portalState.overviewViewMode === 'table' ? 'btn-primary' : 'btn-secondary'}" id="btnViewTable">${U.icon('table', 15)} มุมมองตาราง</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAddSpecialBackoffice">${U.icon('filePlus', 15)} เพิ่มรายชื่อกรณีพิเศษ</button>
            <button type="button" class="btn ${pendingObjCount > 0 ? 'btn-danger' : 'btn-secondary'} btn-sm" id="btnOpenObjectionQueue">${U.icon('shield', 15)} คิวเรื่องคัดค้าน (${objectionsList.length}${pendingObjCount > 0 ? ` • รอตรวจ ${pendingObjCount}` : ''})</button>
            <button type="button" class="btn btn-gold btn-sm" id="btnBulkPublish">${U.icon('checkCircle', 15)} อนุมัติผู้ผ่านคัดเลือกทั้งหมด</button>
            <button type="button" class="btn ${isPub ? 'btn-danger' : 'btn-success'} btn-sm" id="btnTogglePublicAnn">
              ${isPub ? 'ปิดหน้าประกาศผล' : 'เปิดเผยแพร่ประกาศผล'}
            </button>
            <button type="button" class="btn btn-line-green btn-sm" id="btnExportAnnExcel">${U.icon('download', 15)} ดาวน์โหลดประกาศผล Excel (.xlsx)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportAllApps">${U.icon('download', 15)} Export CSV</button>
          </div>
        </div>

        <div class="notice ${isPub ? 'ok' : 'warn'}">
          ${U.icon(isPub ? 'checkCircle' : 'alertCircle', 18)}
          <div>
            <strong>สถานะหน้าประกาศผลสาธารณะ:</strong> ${isPub ? (U.isAnnouncementDateReached(settings.announcementUnlockIso) ? 'กำลังเปิดเผยแพร่รายชื่อที่อนุมัติแล้วบนหน้าเว็บไซต์ (เปิดระบบตอบรับรางวัลครบ 5 รางวัลพร้อมกันแล้ว)' : `เปิดสวิตช์เตรียมไว้แล้ว (หน้าประกาศผลและแบบตอบรับจะปลดล็อกอัตโนมัติ ${esc(U.formatAnnouncementDateLabel(settings.announcementDateText))})`) : `ยังไม่เปิดเผยแพร่สาธารณะ (กำหนดประกาศผล ${esc(U.formatAnnouncementDateLabel(settings.announcementDateText))})`}<br>
            <strong>เกณฑ์ผ่าน (แนวทางที่ 1):</strong> แนบท้าย 1–2 คะแนนเฉลี่ย <strong>≥ ${passTh}%</strong> • รางวัลอุบลเสมาจริยากร <strong>ผ่าน/ไม่ผ่าน</strong> • ${fbTh < passTh ? `ผู้ยื่นรางวัลอุบลคุรุคุณากรเพชรเสมาที่ได้ <strong>${fbTh}–${(passTh - 0.01).toFixed(2)}%</strong> ได้สิทธิ์กดโอนรับรางวัลอุบลคุรุคุณากรราชธานีแทน` : `ตั้งเกณฑ์สิทธิ์โอนรับรางวัลอุบลคุรุคุณากรราชธานีไว้ที่ ≥ ${fbTh}% (กรุณาอัปเดตเกณฑ์ผ่านเป็น 95% ในหน้าตั้งค่าหรือรัน setupDatabase)`} • <strong>เรียงลำดับตามอายุราชการ/อายุงาน (มาก → น้อย)</strong>
          </div>
        </div>

        <!-- ระบบคิวส่งอีเมลแจ้งผลการคัดเลือก (ป้องกันโควตา Gmail เต็ม 100%) -->
        <div id="adminEmailQueuePanel" style="margin-bottom:18px; padding:16px 18px; background:var(--purple-50); border:1.5px solid #D9C6FA; border-radius:var(--radius-md);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
            <strong style="color:var(--purple-950); display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} ระบบส่งอีเมลแจ้งผลการคัดเลือก (ระบบคิวอัตโนมัติป้องกันโควตาเต็ม)</strong>
            <span id="eqQuotaBadge" class="badge badge-purple">กำลังโหลดสถานะโควตา...</span>
          </div>
          <div id="eqStatsLine" style="font-size:0.86rem; color:var(--ink-secondary); margin-bottom:12px;">กำลังตรวจสอบคิวอีเมลรอส่ง...</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <select id="eqScopeSel" style="font-family:var(--font-main); font-size:0.88rem; padding:7px 10px; border:1px solid var(--border-strong); border-radius:var(--radius-sm); background:#FFFFFF;">
              <option value="priority">กลุ่มเร่งด่วน: เฉพาะผู้ผ่านการคัดเลือก และผู้ได้สิทธิ์โอนรับรางวัลอุบลคุรุคุณากรราชธานี (แนะนำ)</option>
              <option value="passed_only">เฉพาะผู้ผ่านการคัดเลือก</option>
              <option value="fallback_only">เฉพาะผู้ยื่นรางวัลอุบลคุรุคุณากรเพชรเสมาที่ได้สิทธิ์โอนรับรางวัลอุบลคุรุคุณากรราชธานี</option>
              <option value="all_evaluated">ผู้ผ่านการประเมินทุกราย (รวมไม่ผ่านเกณฑ์)</option>
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="btnSendEmailBatch">${U.icon('send', 14)} ส่งอีเมลแจ้งผลชุดถัดไป (สูงสุด 50 ราย/ครั้ง • Brevo+Gmail)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnToggleAutoEmailQueue">คิวทยอยส่งอัตโนมัติ 08.30 น.: กำลังตรวจ...</button>
          </div>
          <div style="font-size:0.78rem; color:var(--ink-muted); margin-top:8px;">
            * ระบบใช้ท่อส่ง <strong>Brevo (300 ฉบับ/วัน) → Gmail สำรอง (+100/บัญชี) → Gmail หลัก (~95 ฉบับ/วัน)</strong> อัตโนมัติ ไม่ส่งซ้ำรายที่ส่งแล้ว และไม่แสดงคะแนนดิบในอีเมล (แสดงเฉพาะ “ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป”)
          </div>
        </div>

        <div class="filter-bar">
          <input type="search" id="ovSearch" value="${esc(portalState.filters.search)}" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุลผู้สมัคร, เลขบัตร, สถานศึกษา...">
          <select id="ovAward">
            <option value="ALL">ทุกประเภทรางวัล (5 ประเภท)</option>
            ${D.AWARDS.map(a => `<option value="${a.code}" ${portalState.filters.award === a.code ? 'selected' : ''}>${esc(a.shortName)}</option>`).join('')}
          </select>
          <select id="ovStatus">
            <option value="ALL">ทุกสถานะ</option>
            <option value="ผ่านการคัดเลือก" ${portalState.filters.status === 'ผ่านการคัดเลือก' ? 'selected' : ''}>ผ่านการคัดเลือก</option>
            <option value="PS_FALLBACK" ${portalState.filters.status === 'PS_FALLBACK' ? 'selected' : ''}>รางวัลอุบลคุรุคุณากรเพชรเสมาที่ได้สิทธิ์โอนรับรางวัลอุบลคุรุคุณากรราชธานี (≥ ${fbTh}%)</option>
            <option value="ไม่ผ่านการคัดเลือก" ${portalState.filters.status === 'ไม่ผ่านการคัดเลือก' ? 'selected' : ''}>ไม่ผ่านการคัดเลือก</option>
            <option value="ผ่านคุณสมบัติ-รอคัดเลือก" ${portalState.filters.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' ? 'selected' : ''}>ผ่านคุณสมบัติ-รอคัดเลือก</option>
            <option value="รอเจ้าหน้าที่ตรวจสอบ" ${portalState.filters.status === 'รอเจ้าหน้าที่ตรวจสอบ' ? 'selected' : ''}>รอเจ้าหน้าที่ตรวจ</option>
          </select>
          <select id="ovJudge" aria-label="กรองตามกรรมการผู้ประเมิน">
            <option value="ALL">กรรมการทุกท่าน</option>
            ${allJudgeNames.map(jn => `<option value="${esc(jn)}" ${portalState.filters.judge === jn ? 'selected' : ''}>กรรมการ: ${esc(jn)}</option>`).join('')}
          </select>
        </div>

        <div id="ovContentArea"></div>
      </div>
    `;

    // แสดงสถานะคิวอีเมลทันทีจากข้อมูลที่รวมมากับ getPortalData (ไม่ต้องยิง API รอบที่ 2!)
    let autoQueueOn = false;
    const applyEmailQueueData = (r) => {
      const qBadge = host.querySelector('#eqQuotaBadge');
      const stLine = host.querySelector('#eqStatsLine');
      const autoBtn = host.querySelector('#btnToggleAutoEmailQueue');
      if (!r || !r.ok) {
        if (qBadge) qBadge.textContent = 'ตรวจสอบโควตาไม่สำเร็จ';
        return;
      }
      autoQueueOn = !!r.autoQueueActive;
      const st = r.stats || {};
      if (qBadge) {
        qBadge.className = (r.remainingDailyQuota >= 10) ? 'badge badge-green' : 'badge badge-red';
        qBadge.textContent = r.remainingDailyQuota >= 0 ? `โควตาอีเมลคงเหลือวันนี้: ${r.remainingDailyQuota.toLocaleString()} ฉบับ` : 'ยังไม่อนุญาตสิทธิ์ MailApp';
      }
      if (stLine) {
        stLine.innerHTML = `
          กลุ่มเร่งด่วน (ผ่านคัดเลือก + สิทธิ์โอนราชธานี): <strong>รอส่ง ${st.priorityPending || 0} ราย</strong> (ผ่านฯ ${st.passedPending || 0} • โอนฯ ${st.fallbackPending || 0}) • ส่งแล้ว <strong>${st.prioritySent || 0} ราย</strong> |
          กลุ่มไม่ผ่านเกณฑ์: รอส่ง ${st.otherPending || 0} ราย • ส่งแล้ว ${st.otherSent || 0} ราย
        `;
      }
      if (autoBtn) {
        autoBtn.className = `btn btn-sm ${autoQueueOn ? 'btn-success' : 'btn-secondary'}`;
        autoBtn.textContent = autoQueueOn ? 'คิวทยอยส่งอัตโนมัติ 08.30 น.: เปิดอยู่ ✓' : 'เปิดคิวทยอยส่งอัตโนมัติทุกเช้า 08.30 น.';
      }
    };
    const refreshEmailQueueUi = async () => {
      const r = await window.ApiClient.call('adminGetEmailQueueStatus', {});
      applyEmailQueueData(r);
    };
    if (portalState.data.emailQueueStatus) {
      applyEmailQueueData(portalState.data.emailQueueStatus);
    } else {
      refreshEmailQueueUi();
    }

    host.querySelector('#btnSendEmailBatch')?.addEventListener('click', async () => {
      const scope = host.querySelector('#eqScopeSel')?.value || 'priority';
      if (!confirm('ยืนยันส่งอีเมลแจ้งผลการคัดเลือกชุดถัดไป (ระบบจะข้ามรายที่ส่งไปแล้วและหยุดอัตโนมัติก่อนโควตาเต็ม)?')) return;
      const btn = host.querySelector('#btnSendEmailBatch');
      btn.disabled = true;
      btn.textContent = 'กำลังทยอยส่งอีเมลแจ้งผล...';
      const r = await window.ApiClient.call('adminSendResultEmailBatch', { scope, batchLimit: 50 });
      btn.disabled = false;
      btn.innerHTML = `${U.icon('send', 14)} ส่งอีเมลแจ้งผลชุดถัดไป (สูงสุด 50 ราย/ครั้ง • Brevo+Gmail)`;
      if (r.ok) {
        const viaTxt = r.sentViaSummary ? ` [${r.sentViaSummary}]` : '';
        window.App.toast(`ส่งอีเมลแจ้งผลสำเร็จ ${r.sentCount} ราย${viaTxt} (คงเหลือในคิว ${r.remainingInQueue} ราย • โควตา Gmail เหลือ ${r.remainingDailyQuota} ฉบับ)`, 'ok');
        refreshEmailQueueUi();
      } else {
        window.App.toast(r.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
      }
    });

    host.querySelector('#btnToggleAutoEmailQueue')?.addEventListener('click', async () => {
      const nextEnable = !autoQueueOn;
      const r = await window.ApiClient.call('adminToggleAutoEmailQueue', { enable: nextEnable });
      if (r.ok) {
        window.App.toast(nextEnable ? 'เปิดคิวทยอยส่งอีเมลแจ้งผลอัตโนมัติทุกเช้าเวลา 08.30 น. แล้ว (จะปิดตัวเองเมื่อส่งครบ)' : 'ปิดคิวส่งอีเมลอัตโนมัติแล้ว', 'ok');
        refreshEmailQueueUi();
      } else {
        window.App.toast(r.error || 'ตั้งค่าคิวอัตโนมัติไม่สำเร็จ', 'err');
      }
    });

    const paint = () => {
      const q = host.querySelector('#ovSearch').value.trim().toLowerCase();
      const aw = host.querySelector('#ovAward').value;
      const st = host.querySelector('#ovStatus').value;
      const jg = host.querySelector('#ovJudge')?.value || 'ALL';
      portalState.filters = { ...portalState.filters, search: q, award: aw, status: st, judge: jg };

      const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
      const filtered = sorted.filter(a => {
        if (aw !== 'ALL' && a.awardCode !== aw) return false;
        if (st === 'PS_FALLBACK') {
          if (String(a.psFallbackEligible).toUpperCase() !== 'TRUE') return false;
        } else if (st !== 'ALL' && a.status !== st) {
          return false;
        }
        if (jg !== 'ALL') {
          const hasJudge = (a.evaluations || []).some(e => String(e.committeeName || '').trim() === jg);
          if (!hasJudge) return false;
        }
        if (qTokens.length) {
          const hay = `${a.appCode || ''} ${a.fullName || ''} ${a.firstName || ''} ${a.lastName || ''} ${a.citizenId || ''} ${a.phone || ''} ${a.schoolOrOrg || ''} ${a.agency || ''} ${a.position || ''}`.toLowerCase();
          if (!qTokens.every(tok => hay.includes(tok))) return false;
        }
        return true;
      });

      const pageSize = portalState.overviewViewMode === 'cards' ? 12 : 50;
      const pg = paginate(filtered, portalState.pages.overview, pageSize);
      portalState.pages.overview = pg.page;
      const area = host.querySelector('#ovContentArea');

      if (!pg.slice.length) {
        area.innerHTML = '<div style="text-align:center; padding:36px; color:var(--ink-muted);">ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา</div>';
        return;
      }

      if (portalState.overviewViewMode === 'cards') {
        area.innerHTML = `
          <div class="sdc-grid-toolbar">
            <span class="sdc-grid-count tabular">แสดง ${pg.slice.length.toLocaleString()} ราย จากทั้งหมด ${filtered.length.toLocaleString()} ราย</span>
            <button type="button" class="btn btn-secondary btn-sm sdc-toggle-all-btn" id="btnToggleAllScoreDetails" aria-expanded="false">
              <span class="lbl-expand">ขยายรายละเอียดคะแนนทั้งหมด</span>
              <span class="lbl-collapse">ยุบรายละเอียดคะแนนทั้งหมด</span>
            </button>
          </div>
          <div class="detail-card-grid" id="ovScoreCardsGrid">
            ${pg.slice.map(a => {
              const meta = D.STATUS_META[a.status] || { cls: 'badge-muted', label: a.status };
              const pub = String(a.published).toUpperCase() === 'TRUE';
              const evs = a.evaluations || [];
              const passEvs = evs.filter(e => e.decision === 'ผ่านเกณฑ์').length;
              const failEvs = evs.length - passEvs;
              const posSchool = [a.position, a.schoolOrOrg].filter(Boolean).join(' • ');
              const agencyTenure = `${a.agency || '-'} • อายุงาน ${a.serviceText || '-'}`;
              const reviewerText = a.staffReviewer || 'ยังไม่ได้ตรวจสอบ';
              return `
                <article class="score-detail-card">
                  <div class="sdc-top">
                    <img src="${esc(getPhotoSrc(a))}" alt="รูปผู้สมัคร ${esc(a.fullName)}" class="sdc-avatar" onerror="this.src='${U.avatarPlaceholder(a.fullName)}'">
                    <div class="sdc-info">
                      <div class="sdc-badges">
                        <span class="code-chip">${esc(a.appCode)}</span>
                        <span class="badge ${meta.cls}">${esc(meta.label)}</span>
                        ${nomineeStatusBadge(a)}
                        ${String(a.psFallbackEligible).toUpperCase() === 'TRUE' ? '<span class="badge badge-amber" title="สิทธิ์โอนรับรางวัลอุบลคุรุคุณากรราชธานี (≥85%)">สิทธิ์โอนราชธานี (≥85%)</span>' : ''}
                        ${a.originalAwardCode === 'PS' ? '<span class="badge badge-indigo">โอนสิทธิ์จากเพชรเสมา</span>' : ''}
                        ${pub ? '<span class="badge badge-gold">ขึ้นประกาศแล้ว</span>' : ''}
                      </div>
                      <h3 class="sdc-name" title="${esc(a.fullName)}">${esc(a.fullName)}</h3>
                      <div class="sdc-award" title="${esc(a.awardName)}">${esc(a.awardName)}</div>
                      <div class="sdc-meta" title="${esc(posSchool)} | ${esc(agencyTenure)}">
                        <div>${esc(posSchool)}</div>
                        <div>${esc(agencyTenure)}</div>
                      </div>
                      <div class="sdc-reviewer" title="ผู้ตรวจเอกสาร: ${esc(reviewerText)}">
                        <strong>ผู้ตรวจเอกสาร:</strong> ${a.staffReviewer ? esc(a.staffReviewer) : '<span style="color:var(--ink-muted); font-weight:400;">ยังไม่ได้ตรวจสอบ</span>'}
                      </div>
                    </div>
                    ${(() => {
                      const scInfo = formatAppScoreDisplay(a, evs);
                      return `
                        <div class="sdc-score-pill" ${scInfo.isFail && scInfo.isPassFail ? 'style="background:#7F1D1D;"' : ''}>
                          <span class="sc-num" ${scInfo.isFail && scInfo.isPassFail ? 'style="color:#FECACA;"' : ''}>${esc(scInfo.main)}</span>
                          <span class="sc-lbl">${esc(scInfo.sub)}</span>
                        </div>
                      `;
                    })()}
                  </div>

                  <details class="sdc-scores-details">
                    <summary class="sdc-scores-summary">
                      <span class="sdc-sum-text">
                        <span class="lbl-open">ดูรายละเอียดคะแนน (${evs.length} ท่าน)</span>
                        <span class="lbl-close">ซ่อนรายละเอียดคะแนน (${evs.length} ท่าน)</span>
                      </span>
                      <span class="sdc-sum-pills tabular">
                        ${evs.length
                          ? `${passEvs ? `<span class="badge badge-green">ผ่าน ${passEvs}</span>` : ''}${failEvs ? `<span class="badge badge-red">ไม่ผ่าน ${failEvs}</span>` : ''}`
                          : '<span class="badge badge-muted">รอประเมิน</span>'}
                      </span>
                    </summary>
                    <div class="judge-score-list">
                      ${evs.length ? evs.map(ev => `
                        <div class="judge-score-row">
                          <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                            <strong>${esc(ev.committeeName)}</strong>
                            <span>
                              <strong class="tabular">${ev.evalMode === 'passfail' ? 'ผ่าน/ไม่ผ่าน' : `${ev.totalScore}/${ev.maxScore}`}</strong>
                              <span class="badge ${ev.decision === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}" style="margin-left:4px;">${esc(ev.decision)}</span>
                              ${Number(ev.revisionCount || 0) > 0 ? `<span class="badge badge-amber" style="margin-left:4px;">แก้ไข ${ev.revisionCount} ครั้ง</span>` : ''}
                            </span>
                          </div>
                          ${window.ExecutiveModules ? window.ExecutiveModules.renderDomainLinesCompactHtml(ev, a.awardCode) : (formatDomainSummary(ev) ? `<div class="tabular" style="font-size:0.78rem; color:var(--ink-muted); margin-top:2px;">${esc(formatDomainSummary(ev))}</div>` : '')}
                        </div>
                      `).join('') : '<div style="font-size:0.83rem; color:var(--ink-muted);">ยังไม่มีกรรมการบันทึกคะแนน</div>'}
                    </div>
                  </details>

                  <div class="sdc-card-actions">
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm" data-open-card="${a.appCode}">${U.icon('eye', 14)} การ์ดดีเทล</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-app="${a.appCode}">${U.icon('edit', 14)} แก้ไขข้อมูล</button>
                    </div>
                    <div>
                      ${pub
                        ? `<button type="button" class="btn btn-success btn-sm" data-pub="${a.appCode}|false">ขึ้นประกาศแล้ว ✓</button>`
                        : (a.status === 'ผ่านการคัดเลือก'
                            ? `<button type="button" class="btn btn-gold btn-sm" data-pub="${a.appCode}|true">อนุมัติขึ้นประกาศ</button>`
                            : '')}
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
          ${renderPaginationBar(pg, 'overview')}
        `;

        // ปุ่มขยายทั้งหมด / ยุบทั้งหมด (ซิงค์สถานะ aria-expanded ตาม Modern Web Guidance)
        const cardsGrid = area.querySelector('#ovScoreCardsGrid');
        const toggleAllBtn = area.querySelector('#btnToggleAllScoreDetails');
        if (cardsGrid && toggleAllBtn) {
          const syncToggleAllState = () => {
            const items = Array.from(cardsGrid.querySelectorAll('details.sdc-scores-details'));
            const allOpen = items.length > 0 && items.every(d => d.open);
            toggleAllBtn.setAttribute('aria-expanded', String(allOpen));
          };
          toggleAllBtn.addEventListener('click', () => {
            const shouldOpen = toggleAllBtn.getAttribute('aria-expanded') !== 'true';
            cardsGrid.querySelectorAll('details.sdc-scores-details').forEach(d => { d.open = shouldOpen; });
            syncToggleAllState();
          });
          cardsGrid.addEventListener('toggle', (ev) => {
            if (ev.target && ev.target.matches('details.sdc-scores-details')) {
              syncToggleAllState();
            }
          }, { capture: true });
        }
      } else {
        area.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>รหัสใบสมัคร</th>
                  <th>ผู้สมัคร / หน่วยงาน</th>
                  <th>รางวัล / ประเภท</th>
                  <th>คะแนนเฉลี่ย &amp; กรรมการผู้ประเมิน</th>
                  <th>สถานะ</th>
                  <th>ประกาศผล</th>
                  <th>การ์ดดีเทล</th>
                </tr>
              </thead>
              <tbody>
                ${pg.slice.map(a => {
                  const meta = D.STATUS_META[a.status] || { cls: 'badge-muted', label: a.status };
                  const pub = String(a.published).toUpperCase() === 'TRUE';
                  const evs = a.evaluations || [];
                  return `
                    <tr>
                      <td><span class="code-chip">${esc(a.appCode)}</span></td>
                      <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                          <img src="${esc(getPhotoSrc(a))}" alt="" style="width:36px; height:44px; object-fit:cover; border-radius:6px; border:1px solid var(--gold-400);" onerror="this.src='${U.avatarPlaceholder(a.fullName)}'">
                          <div>
                            <strong>${esc(a.fullName)}</strong>
                            <div style="font-size:0.8rem; color:var(--ink-muted);">${esc(a.schoolOrOrg)}</div>
                          </div>
                        </div>
                      </td>
                      <td><strong>${esc(D.getAwardByCode(a.awardCode).shortName)}</strong><div style="font-size:0.79rem; color:var(--ink-muted);">${esc(a.personnelType || '')}</div></td>
                      <td class="tabular">
                        ${evs.length
                          ? (() => {
                              const scInfo = formatAppScoreDisplay(a, evs);
                              return `<strong style="${scInfo.isFail && scInfo.isPassFail ? 'color:var(--err-ink);' : ''}">${esc(scInfo.tableText)}</strong> (${evs.length} ท่าน)
                                <div style="font-size:0.78rem; color:var(--ink-muted);">${evs.map(e => esc(e.committeeName)).join(', ')}</div>`;
                            })()
                          : '<span style="color:var(--ink-muted);">ยังไม่ประเมิน</span>'}
                      </td>
                      <td><span class="badge ${meta.cls}">${esc(meta.label)}</span></td>
                      <td>
                        ${pub
                          ? `<button type="button" class="btn btn-success btn-sm" data-pub="${a.appCode}|false">ขึ้นประกาศแล้ว ✓</button>`
                          : (a.status === 'ผ่านการคัดเลือก'
                              ? `<button type="button" class="btn btn-secondary btn-sm" data-pub="${a.appCode}|true">อนุมัติขึ้นประกาศ</button>`
                              : '-')}
                      </td>
                      <td>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                          <button type="button" class="btn btn-primary btn-sm" data-open-card="${a.appCode}">เปิดการ์ด</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-edit-app="${a.appCode}">${U.icon('edit', 13)} แก้ไข</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${renderPaginationBar(pg, 'overview')}
        `;
      }

      area.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.overview = Number(b.getAttribute('data-pg').split('|')[1]);
          paint();
        });
      });

      area.querySelectorAll('[data-pub]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const [code, flag] = btn.getAttribute('data-pub').split('|');
          btn.disabled = true;
          const r = await window.ApiClient.call('adminTogglePublish', { appCode: code, publish: flag === 'true' });
          if (r.ok) {
            const targetApp = portalState.data.applications.find(x => x.appCode === code);
            if (targetApp) targetApp.published = flag === 'true' ? 'TRUE' : 'FALSE';
            savePortalCache(portalState.data.user.username, portalState.data);
            window.App.toast(flag === 'true' ? `อนุมัติ ${code} ขึ้นประกาศผลแล้ว` : `นำ ${code} ออกจากประกาศผลแล้ว`, 'ok');
            window.App.refreshBootstrap(true);
            renderPortalWorkspace(root, getTabsForRole(portalState.data.user.role));
          } else {
            window.App.toast(r.error, 'err');
            btn.disabled = false;
          }
        });
      });

      area.querySelectorAll('[data-open-card]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = applications.find(x => x.appCode === btn.getAttribute('data-open-card'));
          if (app) openScoreDetailCardModal(app, root, portalState.data.user.role === 'admin');
        });
      });

      area.querySelectorAll('[data-edit-app]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = applications.find(x => x.appCode === btn.getAttribute('data-edit-app'));
          if (app) openEditApplicantModal(app, root);
        });
      });
    };

    paint();
    host.querySelector('#ovSearch').addEventListener('input', () => { portalState.pages.overview = 1; paint(); });
    host.querySelector('#ovAward').addEventListener('change', () => { portalState.pages.overview = 1; paint(); });
    host.querySelector('#ovStatus').addEventListener('change', () => { portalState.pages.overview = 1; paint(); });
    host.querySelector('#ovJudge')?.addEventListener('change', () => { portalState.pages.overview = 1; paint(); });

    host.querySelector('#btnViewCards')?.addEventListener('click', () => {
      portalState.overviewViewMode = 'cards';
      portalState.pages.overview = 1;
      renderAdminOverviewTab(host, root);
    });
    host.querySelector('#btnViewTable')?.addEventListener('click', () => {
      portalState.overviewViewMode = 'table';
      portalState.pages.overview = 1;
      renderAdminOverviewTab(host, root);
    });

    host.querySelector('#btnBulkPublish')?.addEventListener('click', () => {
      const activeList = (applications || []).filter(a => a.status !== 'ยกเลิก');
      const alreadyPassed = activeList.filter(a => a.status === 'ผ่านการคัดเลือก');
      const unscoredOrPending = activeList.filter(a =>
        a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' ||
        a.status === 'รอเจ้าหน้าที่ตรวจสอบ' ||
        a.status === 'ขอเอกสารเพิ่มเติม'
      );
      const otherActive = activeList.filter(a =>
        a.status !== 'ผ่านการคัดเลือก' &&
        a.status !== 'ผ่านคุณสมบัติ-รอคัดเลือก' &&
        a.status !== 'รอเจ้าหน้าที่ตรวจสอบ' &&
        a.status !== 'ขอเอกสารเพิ่มเติม'
      );
      const alreadyPub = activeList.filter(a => String(a.published).toUpperCase() === 'TRUE');

      const modalHtml = `
        <div class="modal-header">
          <h3>อนุมัติรายชื่อผู้ผ่านการประเมินขึ้นประกาศผลรางวัล</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          <div class="summary-strip" style="grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); margin-bottom:16px;">
            <div class="summary-cell" style="background:var(--gold-50);"><span class="s-label">ยื่นสมัครทั้งหมด (ไม่ยกเลิก)</span><strong class="tabular" style="color:var(--purple-950);">${activeList.length.toLocaleString()} ราย</strong></div>
            <div class="summary-cell"><span class="s-label">ผ่านคัดเลือกแล้ว</span><strong class="tabular" style="color:#15803D;">${alreadyPassed.length.toLocaleString()} ราย</strong></div>
            <div class="summary-cell"><span class="s-label">ยังไม่ตรวจคะแนน / รอตรวจ</span><strong class="tabular" style="color:#B45309;">${unscoredOrPending.length.toLocaleString()} ราย</strong></div>
            <div class="summary-cell"><span class="s-label">ไม่ผ่านเดิม (ปรับผ่านหมด)</span><strong class="tabular">${otherActive.length.toLocaleString()} ราย</strong></div>
          </div>

          <div class="notice info" style="margin-bottom:14px;">
            ${U.icon('checkCircle', 18)}
            <div>
              <strong>ขึ้นประกาศแล้วปัจจุบัน ${alreadyPub.length.toLocaleString()} ราย</strong><br>
              ปุ่มสีทองด้านล่างจะอนุมัติ <strong>ครบทุกคนที่ยื่นสมัคร (${activeList.length.toLocaleString()} ราย — รวมทั้งรายชื่อที่ยังไม่ตรวจคะแนน รอคัดเลือก รอตรวจเอกสาร และสถานะอื่น ยกเว้นเฉพาะรายการที่ยกเลิก)</strong> ให้มีชื่อในหน้าประกาศผลทั้งหมด โดยแสดงผลว่า <strong>“ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป”</strong> ใช้เวลาเพียง ~2–3 วินาทีค่ะ
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px;">
            <button type="button" class="btn btn-gold" id="btnConfirmApproveAllActive" style="justify-content:center; padding:13px 16px;">
              ${U.icon('checkCircle', 17)} อนุมัติผ่านและขึ้นประกาศผลทั้งหมดรวดเดียว — รวมที่ยังไม่ตรวจคะแนน (${activeList.length.toLocaleString()} ราย)
            </button>
            <button type="button" class="btn btn-secondary" id="btnConfirmApprovePassedOnly" style="justify-content:center;">
              อนุมัติขึ้นประกาศเฉพาะผู้ที่มีสถานะ “ผ่านการคัดเลือก” แล้ว (${alreadyPassed.length.toLocaleString()} ราย)
            </button>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
        </div>
      `;
      window.App.openModal(modalHtml);

      const runBulk = async (mode, btnEl) => {
        const confirmMsg = mode === 'all_active'
          ? `ยืนยันอนุมัติผ่านการคัดเลือกและขึ้นประกาศผลทั้งหมดรวดเดียว ${activeList.length.toLocaleString()} ราย (รวมทั้งผู้ที่ยังไม่ตรวจคะแนนครบทุกคนที่ยื่นสมัคร ยกเว้นรายการที่ยกเลิก) ใช่หรือไม่?`
          : `ยืนยันอนุมัติเฉพาะผู้ที่มีสถานะ "ผ่านการคัดเลือก" จำนวน ${alreadyPassed.length.toLocaleString()} รายขึ้นประกาศผลใช่หรือไม่?`;
        if (!confirm(confirmMsg)) return;
        const b1 = document.getElementById('btnConfirmApproveAllActive');
        const b2 = document.getElementById('btnConfirmApprovePassedOnly');
        if (b1) b1.disabled = true;
        if (b2) b2.disabled = true;
        if (btnEl) btnEl.textContent = 'กำลังบันทึกอนุมัติและขึ้นประกาศผลทั้งหมด...';
        const r = await window.ApiClient.call('adminBulkPublishPassed', { awardCode: 'ALL', mode });
        if (r.ok) {
          window.App.closeModal();
          const msg = mode === 'all_active'
            ? `อนุมัติผ่านและขึ้นประกาศผลทั้งหมดเรียบร้อยแล้ว รวม ${Number(r.totalApproved || r.publishedCount || 0).toLocaleString()} ราย (ขึ้นประกาศเพิ่ม ${Number(r.publishedCount || 0).toLocaleString()} ราย)`
            : `อนุมัติขึ้นประกาศผลเพิ่มเติมจำนวน ${Number(r.publishedCount || 0).toLocaleString()} รายการ`;
          window.App.toast(msg, 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        } else {
          if (b1) b1.disabled = false;
          if (b2) b2.disabled = false;
          window.App.toast(r.error || 'อนุมัติไม่สำเร็จ', 'err');
        }
      };

      document.getElementById('btnConfirmApproveAllActive')?.addEventListener('click', (e) => runBulk('all_active', e.currentTarget));
      document.getElementById('btnConfirmApprovePassedOnly')?.addEventListener('click', (e) => runBulk('passed_only', e.currentTarget));
    });

    host.querySelector('#btnTogglePublicAnn')?.addEventListener('click', async () => {
      if (isPub) {
        if (!confirm('ยืนยันปิดการเผยแพร่หน้าประกาศผลสาธารณะชั่วคราวใช่หรือไม่?')) return;
        const r = await window.ApiClient.call('adminUpdateSettings', { settings: { announcementPublished: 'FALSE' } });
        if (r.ok) {
          window.App.toast('ปิดการเผยแพร่ประกาศผลแล้ว', 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        }
        return;
      }

      const dateReached = U.isAnnouncementDateReached(settings.announcementUnlockIso);
      if (dateReached) {
        const r = await window.ApiClient.call('adminUpdateSettings', { settings: { announcementPublished: 'TRUE' } });
        if (r.ok) {
          window.App.toast('เปิดเผยแพร่ประกาศผลหน้าเว็บไซต์แล้ว!', 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        }
        return;
      }

      const unlockModalHtml = `
        <div class="modal-header">
          <h3>เลือกเวลาเปิดเผยแพร่หน้าประกาศผลรางวัล</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          <div class="notice info" style="margin-bottom:14px;">
            ${U.icon('calendar', 18)}
            <div>
              <strong>การเปิดเผยแพร่ประกาศรายชื่อผู้ผ่านการประเมิน (95 คะแนนขึ้นไป):</strong><br>
              เมื่อเปิดเผยแพร่ ระบบจะเปิดให้ตอบรับรางวัล <strong>ครบทั้ง 5 ประเภทรางวัล (รวมตัวเลือกเกียรติบัตร 100 บาท + โล่ 1,000 / 1,200 บาท)</strong> และ <strong>ไม่ส่งอีเมลแจ้งผลอัตโนมัติ</strong> (ตามนโยบาย)<br>
              เลือกช่วงเวลาที่ต้องการปลดล็อกหน้าประกาศผลและแบนเนอร์พลุฉลองด้านล่าง:
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:10px;">
            <button type="button" class="btn btn-gold" id="btnPublishAtMidnightJan1" style="justify-content:center; padding:12px 16px;">
              ${U.icon('calendar', 17)} ตั้งเปิดประกาศผลอัตโนมัติ วันที่ 1 มกราคม 2570 เวลา 00.00 น. (แนะนำ)
            </button>
            <button type="button" class="btn btn-success" id="btnPublishImmediateNow" style="justify-content:center; padding:12px 16px;">
              ${U.icon('checkCircle', 17)} เปิดเผยแพร่ประกาศผลทันทีตอนนี้เลย (ปลดล็อกเวลาทันที)
            </button>
            <button type="button" class="btn btn-secondary" id="btnPublishScheduleWait" style="justify-content:center;">
              เปิดสวิตช์เตรียมไว้ (ใช้เวลาเดิมที่ตั้งไว้ในหน้าตั้งค่า)
            </button>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
        </div>
      `;
      window.App.openModal(unlockModalHtml);

      document.getElementById('btnPublishAtMidnightJan1')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'กำลังตั้งเวลาเปิดประกาศผล 1 ม.ค. 2570 เวลา 00.00 น....';
        const r = await window.ApiClient.call('adminUpdateSettings', {
          settings: {
            announcementPublished: 'TRUE',
            announcementUnlockIso: '2027-01-01T00:00:00+07:00',
            confirmationOpen: 'TRUE',
            certOptionEnabled: 'TRUE',
            heroBannerMode: 'auto',
            resultEmailAutoQueue: 'FALSE'
          }
        });
        if (r.ok) {
          window.App.closeModal();
          window.App.toast('ตั้งเปิดประกาศผลอัตโนมัติ 1 ม.ค. 2570 เวลา 00.00 น. (+ เกียรติบัตรครบ 5 รางวัล) เรียบร้อยแล้ว!', 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        } else {
          window.App.toast(r.error || 'บันทึกไม่สำเร็จ', 'err');
        }
      });

      document.getElementById('btnPublishImmediateNow')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'กำลังเปิดเผยแพร่ประกาศผล...';
        const bkk = new Date(Date.now() + 7 * 3600 * 1000);
        const p = n => String(n).padStart(2, '0');
        const nowBkkIso = `${bkk.getUTCFullYear()}-${p(bkk.getUTCMonth() + 1)}-${p(bkk.getUTCDate())}T${p(bkk.getUTCHours())}:${p(bkk.getUTCMinutes())}:00+07:00`;
        const r = await window.ApiClient.call('adminUpdateSettings', {
          settings: {
            announcementPublished: 'TRUE',
            announcementUnlockIso: nowBkkIso,
            confirmationOpen: 'TRUE',
            certOptionEnabled: 'TRUE',
            resultEmailAutoQueue: 'FALSE'
          }
        });
        if (r.ok) {
          window.App.closeModal();
          window.App.toast('เปิดเผยแพร่ประกาศผลหน้าเว็บไซต์ทันทีเรียบร้อยแล้ว (+ เปิดตอบรับเกียรติบัตร/โล่ครบ 5 รางวัล)!', 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        } else {
          window.App.toast(r.error || 'บันทึกไม่สำเร็จ', 'err');
        }
      });

      document.getElementById('btnPublishScheduleWait')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        const r = await window.ApiClient.call('adminUpdateSettings', {
          settings: { announcementPublished: 'TRUE', confirmationOpen: 'TRUE', certOptionEnabled: 'TRUE', resultEmailAutoQueue: 'FALSE' }
        });
        if (r.ok) {
          window.App.closeModal();
          window.App.toast('เปิดสวิตช์เตรียมประกาศผลไว้แล้ว (ปลดล็อกอัตโนมัติตามกำหนดเวลา)', 'ok');
          window.App.refreshBootstrap(true);
          renderPortal(root, { forceNetwork: true });
        }
      });
    });

    host.querySelector('#btnExportAnnExcel')?.addEventListener('click', () => {
      window.ExcelHelper.exportAnnouncementExcel(applications);
    });

    host.querySelector('#btnAddSpecialBackoffice')?.addEventListener('click', () => {
      openAdminBackofficeApplicantModal(root);
    });

    host.querySelector('#btnOpenObjectionQueue')?.addEventListener('click', () => {
      openAdminObjectionQueueModal(root);
    });

    host.querySelector('#btnExportAllApps')?.addEventListener('click', () => {
      const headers = ['รหัสใบสมัคร', 'รางวัล', 'ประเภทบุคลากร', 'กลุ่มสาระ/ตำแหน่งย่อย', 'ชื่อ-สกุล', 'ตำแหน่ง', 'สถานศึกษา', 'หน่วยงานต้นสังกัด', 'วันบรรจุ', 'อายุงานถึง 25 ธ.ค.69', 'คะแนนเฉลี่ย', 'จำนวนกรรมการ', 'รายชื่อกรรมการผู้ประเมิน', 'สถานะ', 'ประกาศผล'];
      const rows = sorted.map(a => [
        a.appCode, a.awardName, a.personnelType, a.subCategory, a.fullName, a.position, a.schoolOrOrg, a.agency,
        a.startDate, a.serviceText, a.avgScore, a.evalCount,
        (a.evaluations || []).map(e => `${e.committeeName}(${e.totalScore})`).join('; '),
        a.status, a.published
      ]);
      U.exportToCsv('สรุปผลคะแนนรางวัลบุคลากรดีเด่น_2569.csv', headers, rows);
    });
  }

  // Modal เพิ่มรายชื่อผู้สมัครกรณีพิเศษจากหลังบ้าน (ไม่ต้องอัปโหลดไฟล์ + มีปุ่มกรอกด่วนสำหรับ 2 รายชื่อพิเศษ)
  function openAdminBackofficeApplicantModal(root) {
    const html = `
      <div class="modal-header">
        <h3>${U.icon('filePlus', 18)} เพิ่มรายชื่อผู้สมัครกรณีพิเศษจากหลังบ้าน (ไม่ต้องอัปโหลดไฟล์)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="notice gold" style="margin-bottom:14px;">
          ${U.icon('award', 18)}
          <div>
            <strong>ปุ่มกรอกข้อมูลอัตโนมัติด่วน (คลิก 1 ครั้งไม่ต้องพิมพ์เอง):</strong>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
              <button type="button" class="btn btn-gold btn-sm" id="btnPresetVip1">1. กรอก นางสาววรวีร์ สอนทอง (ผู้บริหาร SmartRobotKids)</button>
              <button type="button" class="btn btn-primary btn-sm" id="btnPresetVip2">2. กรอก นายดำรงเกียรติ วันทา (ปูชนียกร • รร.บ้านไทรงาม)</button>
            </div>
          </div>
        </div>
        <form id="boAddForm" class="form-grid">
          <div class="field full">
            <label for="boAwardCode">ประเภทรางวัล <span class="req">*</span></label>
            <select id="boAwardCode" required>
              ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.name)} (${a.code})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="boPrefix">คำนำหน้า <span class="req">*</span></label>
            <select id="boPrefix" required>
              ${D.PREFIXES.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="boFirstName">ชื่อจริง <span class="req">*</span></label>
            <input type="text" id="boFirstName" required placeholder="ไม่ต้องใส่คำนำหน้า">
          </div>
          <div class="field">
            <label for="boLastName">นามสกุล <span class="req">*</span></label>
            <input type="text" id="boLastName" required>
          </div>
          <div class="field">
            <label for="boCitizenId">เลข ปชช. 13 หลัก (เว้นว่างได้ ระบบออกรหัสให้)</label>
            <input type="text" id="boCitizenId" maxlength="20" placeholder="กรอกถ้ามี หรือเว้นว่างไว้">
          </div>
          <div class="field">
            <label for="boPersonnelType">ประเภทตามประกาศ <span class="req">*</span></label>
            <select id="boPersonnelType">
              ${D.PERSONNEL_TYPES.map(pt => `<option value="${esc(pt.value)}">${esc(pt.value)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="boSubCategory">กลุ่มสาระ / ตำแหน่งย่อย</label>
            <select id="boSubCategory"></select>
          </div>
          <div class="field">
            <label for="boPosition">ตำแหน่ง</label>
            <input type="text" id="boPosition" placeholder="เช่น ผู้บริหารสถานศึกษา / ครู / บุคลากรทางการศึกษา">
          </div>
          <div class="field">
            <label for="boSchool">สถานศึกษา / หน่วยงาน</label>
            <input type="text" id="boSchool" placeholder="ชื่อโรงเรียน / หน่วยงาน">
          </div>
          <div class="field full">
            <label for="boAgency">สังกัดหน่วยงานทางการศึกษา</label>
            <select id="boAgency">
              ${D.AGENCIES.map(ag => `<option value="${esc(ag)}">${esc(ag)}</option>`).join('')}
            </select>
          </div>
          <div class="field full">
            <label class="check-box-row">
              <input type="checkbox" id="boPublishNow" checked>
              <span><strong>อนุมัติผ่านเกณฑ์ 95 คะแนนขึ้นไป และขึ้นประกาศผลทันที</strong></span>
            </label>
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
        <button type="button" class="btn btn-gold" id="btnSubmitBoAdd">${U.icon('checkCircle', 15)} บันทึกรายชื่อลงระบบทันที</button>
      </div>
    `;
    window.App.openModal(html);
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '780px';

    const ptEl = document.getElementById('boPersonnelType');
    const scEl = document.getElementById('boSubCategory');
    const syncBoSub = (pick = '') => {
      const def = D.PERSONNEL_TYPES.find(x => x.value === ptEl.value);
      const list = def ? def.subCategories : [];
      scEl.innerHTML = `<option value="">-- ไม่ระบุ --</option>` + list.map(s => `<option value="${esc(s)}" ${s === pick ? 'selected' : ''}>${esc(s)}</option>`).join('');
    };
    syncBoSub('');
    ptEl?.addEventListener('change', () => syncBoSub(''));

    document.getElementById('btnPresetVip1')?.addEventListener('click', () => {
      document.getElementById('boAwardCode').value = 'KN';
      document.getElementById('boPrefix').value = 'นางสาว';
      document.getElementById('boFirstName').value = 'วรวีร์';
      document.getElementById('boLastName').value = 'สอนทอง';
      ptEl.value = 'ประเภทผู้บริหาร';
      syncBoSub('ผู้บริหารสถานศึกษา');
      document.getElementById('boPosition').value = 'ผู้บริหาร SmartRobotKids';
      document.getElementById('boSchool').value = 'โรงเรียนสอนเทคโนโลยีและนวัตกรรม SmartRobotKids';
      document.getElementById('boAgency').value = 'สำนักงานคณะกรรมการส่งเสริมการศึกษาเอกชน (โรงเรียนเอกชนในจังหวัดอุบลราชธานี)';
      window.App.toast('กรอกข้อมูล นางสาววรวีร์ สอนทอง เรียบร้อยแล้ว ตรวจประเภทรางวัลแล้วกดบันทึกได้เลยค่ะ', 'info');
    });

    document.getElementById('btnPresetVip2')?.addEventListener('click', () => {
      document.getElementById('boAwardCode').value = 'PC';
      document.getElementById('boPrefix').value = 'นาย';
      document.getElementById('boFirstName').value = 'ดำรงเกียรติ';
      document.getElementById('boLastName').value = 'วันทา';
      ptEl.value = 'ประเภทผู้บริหาร';
      syncBoSub('ผู้บริหารสถานศึกษา');
      document.getElementById('boPosition').value = 'ผู้อำนวยการโรงเรียนบ้านไทรงาม';
      document.getElementById('boSchool').value = 'โรงเรียนบ้านไทรงาม';
      document.getElementById('boAgency').value = 'สพป.อุบลราชธานี เขต 2';
      window.App.toast('กรอกข้อมูล นายดำรงเกียรติ วันทา (รางวัลอุบลเสมาปูชนียกร • รร.บ้านไทรงาม) ครบแล้ว กดบันทึกได้เลยค่ะ', 'info');
    });

    document.getElementById('btnSubmitBoAdd')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึกลงระบบ...';
      const r = await window.ApiClient.call('adminAddBackofficeApplicant', {
        awardCode: document.getElementById('boAwardCode').value,
        prefix: document.getElementById('boPrefix').value,
        firstName: document.getElementById('boFirstName').value.trim(),
        lastName: document.getElementById('boLastName').value.trim(),
        citizenId: document.getElementById('boCitizenId').value.trim(),
        personnelType: ptEl.value,
        subCategory: scEl.value,
        position: document.getElementById('boPosition').value.trim(),
        schoolOrOrg: document.getElementById('boSchool').value.trim(),
        agency: document.getElementById('boAgency').value,
        publishNow: document.getElementById('boPublishNow').checked
      });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'บันทึกไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('checkCircle', 15)} บันทึกรายชื่อลงระบบทันที`;
        return;
      }
      window.App.toast(`เพิ่มรายชื่อ “${r.fullName}” สำเร็จแล้ว! รหัสใบสมัคร: ${r.appCode}`, 'ok');
      window.App.closeModal();
      window.App.refreshBootstrap(true);
      renderPortal(root, { forceNetwork: true });
    });
  }

  // ==========================================================================
  // การ์ดดีเทลสรุปข้อมูลและคะแนนรายบุคคลฉบับเต็ม (Glassmorphism Profile Card Detail + คะแนนเรียงข้อคนละบรรทัด + พิมพ์ A4)
  // ==========================================================================
  function openScoreDetailCardModal(app, root, allowAdminOverride = false, onBackCallback = null) {
    const award = D.getAwardByCode(app.awardCode);
    const checklistBadges = formatStaffChecklistBadges(app);
    const conf = app.confirmation || null;
    const glassCardHtml = window.ExecutiveModules.buildGlassProfileCardInnerHtml(app, {
      anonymizeJudges: false,
      photoSrc: getPhotoSrc(app)
    });

    const html = `
      <div class="modal-header">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          ${typeof onBackCallback === 'function' ? `<button type="button" class="btn btn-secondary btn-sm" id="btnCardBackToQueue">← กลับหน้าคิวคำขอแก้ไข</button>` : ''}
          <h3 style="margin:0;">การ์ดสรุปผลการพิจารณาฯ: ${esc(app.appCode)} — ${esc(app.fullName)}</h3>
        </div>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body gp-modal-body">
        ${glassCardHtml}

        <!-- เอกสารแนบ Google Drive + เช็คลิสต์ตรวจเอกสาร + ข้อมูลตอบรับรางวัล -->
        <div class="gp-modal-extras">
          <div class="gp-extra-box">
            <strong class="gp-extra-title">${U.icon('externalLink', 15)} เอกสารหลักฐานประกอบการพิจารณาใน Google Drive</strong>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
              ${app.photoUrl ? `<a href="${esc(app.photoUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดรูปถ่ายขนาดเต็ม</a>` : ''}
              ${app.infographicUrl ? `<a href="${esc(app.infographicUrl)}" target="_blank" rel="noopener" class="btn btn-gold btn-sm">${U.icon('externalLink', 14)} เปิด Infographic 1 หน้า</a>` : '<span class="badge badge-red">ยังไม่พบ Infographic</span>'}
              ${award.annex === 1 ? (app.kp7Url ? `<a href="${esc(app.kp7Url)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">${U.icon('externalLink', 14)} เปิด ก.พ.7 / รับรองงาน</a>` : '<span class="badge badge-amber">ไม่มีไฟล์ ก.พ.7 แยกช่อง</span>') : ''}
              ${app.evidenceUrl ? `<a href="${esc(app.evidenceUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิด PDF หลักฐาน</a>` : ''}
              ${app.certFormUrl ? `<a href="${esc(app.certFormUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดแบบรับรองต้นฉบับ</a>` : ''}
              ${app.extraUrl ? `<a href="${esc(app.extraUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดไฟล์เพิ่มเติม</a>` : ''}
              ${app.driveFolderUrl ? `<a href="${esc(app.driveFolderUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดโฟลเดอร์ Drive ทั้งหมด</a>` : ''}
            </div>
            ${checklistBadges}
            ${app.lastApplicantNotifAt ? `<div style="margin-top:8px; font-size:0.84rem; color:var(--ok-ink);"><strong>แจ้งเตือนอีเมลผู้สมัครล่าสุด:</strong> <span class="tabular">${esc(app.lastApplicantNotifAt)}</span></div>` : ''}
          </div>

          ${conf ? `
            <div class="gp-extra-box" style="background:var(--ok-bg); border-color:var(--ok-border);">
              <strong style="color:var(--ok-ink);">ข้อมูลการตอบรับการเข้ารับรางวัล:</strong>
              <span style="font-size:0.88rem; color:var(--ink-primary);">
                ${esc(conf.attendanceType || '-')} • ชื่อบนเกียรติบัตร: <strong>${esc(conf.certificateName || app.fullName)}</strong>
                ${conf.representativeName ? ` • ผู้มารับแทน: ${esc(conf.representativeName)} (${esc(conf.representativeRelation || '')})` : ''}
              </span>
            </div>
          ` : ''}

          ${allowAdminOverride ? `
            <div class="gp-extra-box" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <label style="font-weight:700; font-size:0.88rem; color:var(--purple-950);">ปรับสถานะโดยแอดมิน:</label>
              <select id="adminOverrideStatus" style="font-family:var(--font-main); padding:7px 12px; border-radius:8px; border:1px solid var(--border-strong); background:#FFF;">
                ${['รอเจ้าหน้าที่ตรวจสอบ', 'ผ่านคุณสมบัติ-รอคัดเลือก', 'ขอเอกสารเพิ่มเติม', 'ไม่ผ่านคุณสมบัติ', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก', 'ยกเลิก'].map(st => `
                  <option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>
                `).join('')}
              </select>
              <button type="button" class="btn btn-primary btn-sm" id="btnAdminOverride">บันทึกสถานะ</button>
            </div>
          ` : ''}
        </div>
      </div>
      <div class="modal-footer">
        ${typeof onBackCallback === 'function' ? `<button type="button" class="btn btn-primary" id="btnCardBackToQueueFooter">← กลับหน้าคิวคำขอแก้ไข</button>` : ''}
        ${(['admin', 'staff', 'staff_committee'].includes(portalState.data?.user?.role) && (portalState.data?.user?.role === 'admin' || !isStaffQualifiedLocked(portalState.data?.settings) || !isQualifiedLockedApp(app))) ? `<button type="button" class="btn btn-secondary" id="btnEditApplicantFromCard">${U.icon('edit', 16)} แก้ไขข้อมูลผู้สมัคร</button>` : ''}
        <button type="button" class="btn btn-gold" id="btnPrintScoreCard">${U.icon('printer', 16)} พิมพ์การ์ดฉบับแอดมิน (แสดงชื่อกรรมการ)</button>
        <button type="button" class="btn btn-primary" id="btnPrintScoreCardAnon">${U.icon('printer', 16)} พิมพ์การ์ดฉบับผู้สมัคร (กรรมการคนที่ 1, 2...)</button>
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิด</button>
      </div>
    `;

    window.App.openModal(html);

    if (typeof onBackCallback === 'function') {
      document.querySelector('#btnCardBackToQueue')?.addEventListener('click', () => onBackCallback());
      document.querySelector('#btnCardBackToQueueFooter')?.addEventListener('click', () => onBackCallback());
    }
    document.querySelector('#btnEditApplicantFromCard')?.addEventListener('click', () => openEditApplicantModal(app, root));
    document.querySelector('#btnPrintScoreCard')?.addEventListener('click', () => printScoreDetailCard(app, false));
    document.querySelector('#btnPrintScoreCardAnon')?.addEventListener('click', () => printScoreDetailCard(app, true));
    document.querySelector('#btnAdminOverride')?.addEventListener('click', async () => {
      const nextStatus = document.querySelector('#adminOverrideStatus').value;
      const r = await window.ApiClient.call('adminUpdateApplicationStatus', {
        appCode: app.appCode,
        status: nextStatus
      });
      if (r.ok) {
        app.status = nextStatus;
        savePortalCache(portalState.data.user.username, portalState.data);
        window.App.closeModal();
        window.App.toast('ปรับสถานะใบสมัครเรียบร้อยแล้ว', 'ok');
        window.App.refreshBootstrap(true);
        renderPortalWorkspace(root, getTabsForRole(portalState.data.user.role));
      } else {
        window.App.toast(r.error, 'err');
      }
    });
  }

  function printScoreDetailCard(app, anonymizeJudges = false) {
    window.ExecutiveModules.openPrintableGlassEvalCard(app, {
      anonymizeJudges,
      photoSrc: getPhotoSrc(app)
    });
  }

  // ==========================================================================
  // 4. STAFF TAB: ตรวจสอบคุณสมบัติและเอกสารเบื้องต้น + สถิติการตรวจรายเจ้าหน้าที่
  // ==========================================================================
  function computeStaffStats(applications) {
    const activeApps = applications.filter(a => a.status !== 'ยกเลิก');
    const byReviewer = {};
    const unreviewedApps = [];

    activeApps.forEach(a => {
      const rev = String(a.staffReviewer || '').trim();
      if (!rev) {
        unreviewedApps.push(a);
        return;
      }
      if (!byReviewer[rev]) {
        byReviewer[rev] = {
          reviewer: rev,
          total: 0,
          passed: 0,
          needMore: 0,
          failed: 0,
          other: 0,
          lastReviewedAt: '',
          apps: []
        };
      }
      const bucket = byReviewer[rev];
      bucket.total++;
      if (a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || a.status === 'ผ่านการคัดเลือก' || a.status === 'ไม่ผ่านการคัดเลือก') {
        bucket.passed++;
      } else if (a.status === 'ขอเอกสารเพิ่มเติม') {
        bucket.needMore++;
      } else if (a.status === 'ไม่ผ่านคุณสมบัติ') {
        bucket.failed++;
      } else {
        bucket.other++;
      }
      const ts = String(a.staffReviewedAt || a.updatedAt || '');
      if (ts && (!bucket.lastReviewedAt || ts > bucket.lastReviewedAt)) {
        bucket.lastReviewedAt = ts;
      }
      bucket.apps.push(a);
    });

    const rows = Object.values(byReviewer).sort((a, b) => b.total - a.total || a.reviewer.localeCompare(b.reviewer, 'th'));
    rows.forEach(r => {
      r.apps.sort((a, b) => String(b.staffReviewedAt || '').localeCompare(String(a.staffReviewedAt || '')));
    });

    const reviewedCount = activeApps.length - unreviewedApps.length;
    const pendingCount = activeApps.filter(a => a.status === 'รอเจ้าหน้าที่ตรวจสอบ' || a.status === 'กำลังอัปโหลดเอกสาร').length;
    const needMoreCount = activeApps.filter(a => a.status === 'ขอเอกสารเพิ่มเติม').length;
    const passedCount = activeApps.filter(a => a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || a.status === 'ผ่านการคัดเลือก' || a.status === 'ไม่ผ่านการคัดเลือก').length;

    return { activeApps, rows, unreviewedApps, reviewedCount, pendingCount, needMoreCount, passedCount };
  }

  function toTimeMs(dtStr) {
    if (!dtStr) return 0;
    const m = String(dtStr).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (!m) return 0;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
  }

  function getLatestSupplementInfo(a) {
    if (!a || a.status !== 'รอเจ้าหน้าที่ตรวจสอบ') return null;
    const text = String(a.staffNote || '');
    const re = /\[ผู้สมัครส่งเพิ่มเติมเมื่อ\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}):\s*([^\]]+)\]/g;
    let m, last = null;
    while ((m = re.exec(text)) !== null) {
      last = { time: m[1].trim(), detail: m[2].trim() };
    }
    if (!last) return null;
    const revAt = String(a.staffReviewedAt || '').trim();
    if (revAt && last.time < revAt) return null;
    return last;
  }

  function parsePortalNameCorrection(app) {
    if (!app) return null;
    if (app.nameCorrection && typeof app.nameCorrection === 'object') return app.nameCorrection;
    if (!app.nameCorrectionJson) return null;
    try {
      return typeof app.nameCorrectionJson === 'string' ? JSON.parse(app.nameCorrectionJson) : app.nameCorrectionJson;
    } catch (e) {
      return null;
    }
  }

  function parsePortalSlips(c) {
    if (!c) return [];
    if (Array.isArray(c.slips) && c.slips.length) return c.slips;
    if (c.slipsJson) {
      try {
        const parsed = typeof c.slipsJson === 'string' ? JSON.parse(c.slipsJson) : c.slipsJson;
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch (e) {}
    }
    if (c.slipUrl) {
      return [{
        slipNo: 1,
        url: c.slipUrl,
        fileName: 'สลิปเดิมในระบบ',
        payerName: 'สลิปเดิมในระบบ (ก่อนเพิ่มช่องชื่อบัญชี)',
        bankName: '-',
        transferDate: '',
        transferTime: '',
        amount: Number(c.totalAmount || c.plaqueAmount || 0),
        uploadedAt: c.confirmedAt || c.updatedAt || '',
        legacy: true
      }];
    }
    return [];
  }

  function computeConfirmationReconciliation(c) {
    const booked = Number(c.totalAmount || c.plaqueAmount || 0);
    const slips = parsePortalSlips(c);
    const slipCount = slips.length;
    const isAllLegacy = slipCount > 0 && slips.every(s => !!s.legacy);
    const slipSum = Math.round(slips.reduce((s, x) => s + Number(x.amount || 0), 0) * 100) / 100;
    const diff = Math.round((slipSum - booked) * 100) / 100;
    let status = 'missing'; // 'missing' | 'legacy' | 'match' | 'short' | 'over'
    if (slipCount === 0) status = 'missing';
    else if (isAllLegacy) status = 'legacy';
    else if (diff === 0) status = 'match';
    else if (diff < 0) status = 'short';
    else status = 'over';
    return { booked, slips, slipCount, isAllLegacy, slipSum, diff, status };
  }

  function scanAllApplicationNames(applications, confirmations) {
    const t0 = performance.now();
    const confByCode = new Map();
    (confirmations || []).forEach(c => confByCode.set(String(c.appCode || '').trim().toUpperCase(), c));
    const knownPrefixes = ['ว่าที่ร้อยตรีหญิง', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยโทหญิง', 'ว่าที่ร้อยโท', 'ว่าที่ร้อยเอกหญิง', 'ว่าที่ร้อยเอก', 'นางสาว', 'นาย', 'นาง', 'ดร.', 'ผศ.', 'รศ.', 'ศ.'];
    const findings = [];
    const activeApps = (applications || []).filter(a => a.status !== 'ยกเลิก' && !String(a.appCode || '').startsWith('LOCKED-'));

    activeApps.forEach(a => {
      const issues = [];
      const p = String(a.prefix || '').trim();
      const f = String(a.firstName || '').trim();
      const l = String(a.lastName || '').trim();
      const full = String(a.fullName || '').trim();

      if (p === 'อื่นๆ' || full.startsWith('อื่นๆ')) {
        issues.push({ code: 'other_prefix', label: 'คำนำหน้ายังเป็นคำว่า “อื่นๆ”' });
      }
      if (p && f && f.startsWith(p) && f.length > p.length) {
        issues.push({ code: 'dup_prefix', label: `คำนำหน้าซ้ำ (“${p}” ซ้ำในช่องชื่อจริง)` });
      } else if (/^(นายนาย|นางนาง|นางสาวนางสาว|ว่าที่ร้อยตรีว่าที่ร้อยตรี)/.test(full.replace(/\s+/g, ''))) {
        issues.push({ code: 'dup_prefix', label: 'ตรวจพบคำนำหน้าซ้อนกันในชื่อเต็ม' });
      } else if (f) {
        for (let i = 0; i < knownPrefixes.length; i++) {
          const k = knownPrefixes[i];
          if (f.startsWith(k) && f.length > k.length && (k === 'นางสาว' || k === 'นาย' || k.startsWith('ว่าที่') || k.includes('.'))) {
            issues.push({ code: 'dup_prefix', label: `มีคำนำหน้า “${k}” ปนอยู่ในช่องชื่อจริง` });
            break;
          }
        }
      }
      if (/\s{2,}/.test(full) || /^\s|\s$/.test(String(a.fullName || ''))) {
        issues.push({ code: 'spacing', label: 'เว้นวรรคซ้อนกันหรือมีช่องว่างนำหน้า/ต่อท้าย' });
      }
      if (full && !full.includes(' ')) {
        issues.push({ code: 'spacing', label: 'ไม่มีเว้นวรรคระหว่างชื่อกับนามสกุล' });
      }
      if (/[0-9]/.test(full)) {
        issues.push({ code: 'chars', label: 'มีตัวเลขปนในชื่อ–สกุล' });
      }
      const conf = confByCode.get(String(a.appCode || '').trim().toUpperCase());
      if (conf && conf.confirmedFullName) {
        const nApp = full.replace(/\s+/g, ' ').trim();
        const nConf = String(conf.confirmedFullName).replace(/\s+/g, ' ').trim();
        if (nApp && nConf && nApp !== nConf) {
          issues.push({ code: 'mismatch_conf', label: `ชื่อไม่ตรงกับตารางตอบรับ (“${nConf}”)` });
        }
      }
      const nc = parsePortalNameCorrection(a);
      if (nc && nc.status === 'pending') {
        issues.push({ code: 'pending_fix', label: `ผู้สมัครส่งคำขอแก้ชื่อเป็น “${nc.requestedFullName}”` });
      }

      if (issues.length) {
        findings.push({ app: a, conf, nc, issues });
      }
    });

    const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
    return { totalScanned: activeApps.length, elapsedMs, findings };
  }

  function openNameAutoAuditModal(applications, confirmations, root) {
    const res = scanAllApplicationNames(applications, confirmations);
    const byCode = {
      dup_prefix: res.findings.filter(x => x.issues.some(i => i.code === 'dup_prefix' || i.code === 'other_prefix')).length,
      spacing: res.findings.filter(x => x.issues.some(i => i.code === 'spacing' || i.code === 'chars')).length,
      mismatch_conf: res.findings.filter(x => x.issues.some(i => i.code === 'mismatch_conf')).length,
      pending_fix: res.findings.filter(x => x.issues.some(i => i.code === 'pending_fix')).length
    };

    const html = `
      <div class="modal-header">
        <h3>${U.icon('shield', 18)} ด่านที่ 3: สแกนตรวจสอบชื่อ–สกุลผิดปกติทั้งระบบ (Auto-Audit)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="notice ${res.findings.length ? 'warn' : 'ok'}" style="margin-bottom:14px;">
          ${U.icon(res.findings.length ? 'alertCircle' : 'checkCircle', 19)}
          <div>
            <strong>สแกนผู้สมัครทั้งหมด ${res.totalScanned.toLocaleString()} ราย เสร็จสิ้นใน ${res.elapsedMs} มิลลิวินาที</strong><br>
            ${res.findings.length
              ? `ตรวจพบรายการที่ควรตรวจสอบก่อนส่งร้านผลิตโล่รางวัลทั้งหมด <strong>${res.findings.length.toLocaleString()} ราย</strong> (คำนำหน้าซ้ำ/อื่นๆ: ${byCode.dup_prefix} • เว้นวรรค/ตัวเลข: ${byCode.spacing} • ชื่อไม่ตรงกับตอบรับ: ${byCode.mismatch_conf} • รอคิวอนุมัติแก้ชื่อ: ${byCode.pending_fix})`
              : 'ไม่พบความผิดปกติของคำนำหน้าซ้ำ เว้นวรรค หรือชื่อไม่ตรงกันทั้งระบบ พร้อมส่งร้านผลิตโล่รางวัลได้อย่างมั่นใจ'}
          </div>
        </div>

        <div class="filter-bar" style="margin-bottom:12px;">
          <input type="search" id="naSearch" placeholder="ค้นหารหัสใบสมัคร หรือชื่อ–สกุล...">
          <select id="naTypeFilter">
            <option value="ALL">ทุกความผิดปกติ (${res.findings.length})</option>
            <option value="dup_prefix">คำนำหน้าซ้ำ / อื่นๆ (${byCode.dup_prefix})</option>
            <option value="spacing">เว้นวรรคผิด / ตัวเลขปน (${byCode.spacing})</option>
            <option value="mismatch_conf">ชื่อไม่ตรงกับตารางตอบรับ (${byCode.mismatch_conf})</option>
            <option value="pending_fix">ผู้สมัครแจ้งขอแก้ไขตัวสะกด (${byCode.pending_fix})</option>
          </select>
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportNameAuditCsv">${U.icon('download', 14)} Export CSV รายชื่อต้องตรวจ</button>
        </div>

        <div id="nameAuditTableHost" style="max-height:52vh; overflow:auto;"></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
      </div>
    `;
    window.App.openModal(html);
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '980px';

    const paintAudit = () => {
      const q = (document.getElementById('naSearch')?.value || '').trim().toLowerCase();
      const tf = document.getElementById('naTypeFilter')?.value || 'ALL';
      const filtered = res.findings.filter(item => {
        if (tf === 'dup_prefix' && !item.issues.some(i => i.code === 'dup_prefix' || i.code === 'other_prefix')) return false;
        if (tf === 'spacing' && !item.issues.some(i => i.code === 'spacing' || i.code === 'chars')) return false;
        if (tf === 'mismatch_conf' && !item.issues.some(i => i.code === 'mismatch_conf')) return false;
        if (tf === 'pending_fix' && !item.issues.some(i => i.code === 'pending_fix')) return false;
        if (q && !`${item.app.appCode} ${item.app.fullName} ${item.app.schoolOrOrg}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const tblHost = document.getElementById('nameAuditTableHost');
      if (!tblHost) return;
      if (!filtered.length) {
        tblHost.innerHTML = '<div style="text-align:center; padding:26px; color:var(--ink-muted);">ไม่พบรายการตามเงื่อนไขที่เลือก</div>';
        return;
      }
      tblHost.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>รหัสใบสมัคร</th><th>ชื่อ–สกุลในระบบ</th><th>รางวัล / สังกัด</th><th>รายการที่ตรวจพบ</th><th>จัดการ</th></tr>
            </thead>
            <tbody>
              ${filtered.map(item => `
                <tr>
                  <td><span class="code-chip">${esc(item.app.appCode)}</span></td>
                  <td>
                    <strong style="color:var(--purple-950);">${esc(item.app.fullName)}</strong>
                    <div style="font-size:0.78rem; color:var(--ink-muted);">คำนำหน้า: ${esc(item.app.prefix || '-')} | ชื่อ: ${esc(item.app.firstName || '-')} | สกุล: ${esc(item.app.lastName || '-')}</div>
                  </td>
                  <td style="font-size:0.82rem;"><strong>${esc(item.app.awardName)}</strong><div style="color:var(--ink-muted);">${esc(item.app.schoolOrOrg)}</div></td>
                  <td>
                    ${item.issues.map(iss => `<div style="margin-bottom:4px;"><span class="badge ${iss.code === 'pending_fix' ? 'badge-gold' : 'badge-red'}">${esc(iss.label)}</span></div>`).join('')}
                  </td>
                  <td>
                    <button type="button" class="btn btn-primary btn-sm" data-na-edit="${esc(item.app.appCode)}">${U.icon('edit', 13)} แก้ไขทันที</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      tblHost.querySelectorAll('[data-na-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const code = btn.getAttribute('data-na-edit');
          const appObj = (applications || []).find(a => a.appCode === code);
          if (appObj) {
            window.App.closeModal();
            openEditApplicantModal(appObj, root);
          }
        });
      });
    };

    paintAudit();
    document.getElementById('naSearch')?.addEventListener('input', paintAudit);
    document.getElementById('naTypeFilter')?.addEventListener('change', paintAudit);
    document.getElementById('btnExportNameAuditCsv')?.addEventListener('click', () => {
      const headers = ['รหัสใบสมัคร', 'ประเภทรางวัล', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ชื่อเต็มในใบสมัคร', 'ชื่อในตารางตอบรับ', 'ความผิดปกติที่ตรวจพบ', 'สถานศึกษา', 'เบอร์โทร'];
      const rows = res.findings.map(x => [
        x.app.appCode, x.app.awardName, x.app.prefix || '', x.app.firstName || '', x.app.lastName || '',
        x.app.fullName || '', x.conf?.confirmedFullName || '',
        x.issues.map(i => i.label).join(' | '), x.app.schoolOrOrg || '', U.normalizeThaiPhoneDigits(x.app.phone || '')
      ]);
      U.exportToCsv('รายงานAutoAudit_ตรวจชื่อสกุลก่อนผลิตโล่_2569.csv', headers, rows);
    });
  }

  function openNameFixQueueModal(applications, root) {
    const queue = (applications || [])
      .filter(a => a.status !== 'ยกเลิก')
      .map(a => ({ app: a, nc: parsePortalNameCorrection(a) }))
      .filter(x => x.nc && x.nc.requestedFullName)
      .sort((a, b) => {
        const pa = a.nc.status === 'pending' ? 0 : 1;
        const pb = b.nc.status === 'pending' ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ta = Date.parse(String(a.nc.resolvedAt || a.nc.requestedAt || '').replace(' ', 'T')) || 0;
        const tb = Date.parse(String(b.nc.resolvedAt || b.nc.requestedAt || '').replace(' ', 'T')) || 0;
        return tb - ta;
      });
    const pendingCnt = queue.filter(x => x.nc.status === 'pending').length;

    const html = `
      <div class="modal-header">
        <h3>${U.icon('edit', 18)} คิวคำขอแก้ไขตัวสะกดชื่อ–สกุลจากผู้สมัคร (รออนุมัติ ${pendingCnt} ราย)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="notice info" style="margin-bottom:14px;">
          ${U.icon('shield', 18)}
          <div>เมื่อผู้ดูแลระบบกด <strong>“อนุมัติและอัปเดตทันที”</strong> ระบบจะเปลี่ยนคำนำหน้า ชื่อ นามสกุล และประเภท/กลุ่มสาระในตาราง <strong>Applications</strong> พร้อมซิงก์ชื่อสลักในตาราง <strong>Confirmations</strong> อัตโนมัติ • หากอนุมัติไปแล้วแต่ตรวจสอบหลักฐานภายหลังพบว่าไม่ตรง สามารถกดปุ่ม <strong>“เปลี่ยนเป็นไม่อนุมัติ (คืนค่าเดิม)”</strong> เพื่อย้อนคืนค่าเดิมและแจ้งเหตุผลผู้สมัครได้ทันที</div>
        </div>
        ${queue.length ? `
          <div class="table-wrap" style="max-height:55vh; overflow:auto;">
            <table class="data-table">
              <thead>
                <tr><th>รหัสใบสมัคร</th><th>ชื่อเดิม → ชื่อที่ขอแก้ไข</th><th>เหตุผล / เวลาแจ้ง</th><th>สถานะ / ดำเนินการ</th></tr>
              </thead>
              <tbody>
                ${queue.map(item => {
                  const isPend = item.nc.status === 'pending';
                  const isApp = item.nc.status === 'approved';
                  return `
                    <tr>
                      <td>
                        <span class="code-chip">${esc(item.app.appCode)}</span>
                        <div style="font-size:0.78rem; color:var(--ink-muted); margin-top:3px;">${esc(item.app.awardName)}</div>
                        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">
                          <button type="button" class="btn btn-secondary btn-sm" style="font-size:0.73rem; padding:3px 8px;" data-nc-open-card="${esc(item.app.appCode)}">${U.icon('eye', 12)} ดูการ์ดข้อมูลเดิม</button>
                          ${item.app.infographicUrl ? `<a href="${esc(item.app.infographicUrl)}" target="_blank" rel="noopener" class="badge badge-purple" style="text-decoration:none; font-size:0.72rem;">Infographic ↗</a>` : ''}
                          ${item.app.evidenceUrl ? `<a href="${esc(item.app.evidenceUrl)}" target="_blank" rel="noopener" class="badge badge-gold" style="text-decoration:none; font-size:0.72rem;">PDF หลักฐาน ↗</a>` : ''}
                        </div>
                      </td>
                      <td>
                        <div style="font-size:0.84rem; color:var(--ink-muted); text-decoration:line-through;">${esc(item.nc.oldFullName || item.app.fullName)}</div>
                        <div style="font-size:0.96rem; font-weight:800; color:var(--purple-950); margin-top:2px;">→ ${esc(item.nc.requestedFullName)}</div>
                        ${item.nc.requestedPersonnelType && (item.nc.requestedPersonnelType !== item.nc.oldPersonnelType || item.nc.requestedSubCategory !== item.nc.oldSubCategory) ? `
                          <div style="font-size:0.8rem; color:#1D4ED8; margin-top:4px;">
                            ประเภท: <span style="text-decoration:line-through; color:var(--ink-muted);">${esc(item.nc.oldPersonnelType || '-')} ${item.nc.oldSubCategory ? '(' + esc(item.nc.oldSubCategory) + ')' : ''}</span>
                            → <strong>${esc(item.nc.requestedPersonnelType)} ${item.nc.requestedSubCategory ? '(' + esc(item.nc.requestedSubCategory) + ')' : ''}</strong>
                          </div>
                        ` : ''}
                      </td>
                      <td style="font-size:0.82rem;">
                        <div>${esc(item.nc.reason || '-')}</div>
                        <div style="color:var(--ink-muted); margin-top:3px;">แจ้งเมื่อ: ${U.formatThaiDateTime(item.nc.requestedAt)}</div>
                        ${item.nc.adminNote ? `<div style="margin-top:4px; color:#991B1B; font-weight:600; background:#FEF2F2; border:1px solid #FECACA; border-radius:6px; padding:4px 8px;">เหตุผลแอดมิน: ${esc(item.nc.adminNote)}</div>` : ''}
                        ${item.nc.emailNotifiedAt ? `<div style="margin-top:4px; color:#15803D; font-size:0.75rem; font-weight:600;">✓ ส่งอีเมลแจ้งผู้สมัครแล้ว (${U.formatThaiDateTime(item.nc.emailNotifiedAt)})</div>` : ''}
                      </td>
                      <td>
                        ${isPend ? `
                          <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-gold btn-sm" data-resolve-fix="approve|${esc(item.app.appCode)}">${U.icon('checkCircle', 14)} อนุมัติและอัปเดตทันที</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-resolve-fix="reject|${esc(item.app.appCode)}">ไม่อนุมัติ</button>
                          </div>
                        ` : `
                          <span class="badge ${isApp ? 'badge-green' : 'badge-red'}">${isApp ? 'อนุมัติและอัปเดตแล้ว' : 'ไม่อนุมัติ'}</span>
                          <div style="font-size:0.76rem; color:var(--ink-muted); margin-top:3px;">${esc(item.nc.resolvedBy || '')} • ${U.formatThaiDateTime(item.nc.resolvedAt)}</div>
                          <div style="display:flex; flex-direction:column; gap:5px; margin-top:6px;">
                            ${isApp
                              ? `
                                <button type="button" class="btn btn-danger btn-sm" style="font-size:0.73rem; padding:4px 8px;" data-resolve-fix="reject|${esc(item.app.appCode)}|revert">↩ เปลี่ยนเป็นไม่อนุมัติ (คืนค่าเดิม)</button>
                                <button type="button" class="btn btn-secondary btn-sm" style="font-size:0.73rem; padding:4px 8px;" data-nc-send-email="${esc(item.app.appCode)}">${U.icon('send', 12)} ส่งอีเมลแจ้งผลอนุมัติ</button>
                              `
                              : `
                                <button type="button" class="btn btn-danger btn-sm" style="font-size:0.73rem; padding:4px 8px;" data-nc-edit-reject="${esc(item.app.appCode)}">${U.icon('send', 12)} ใส่/แก้เหตุผล &amp; ส่งอีเมลแจ้ง</button>
                                <button type="button" class="btn btn-secondary btn-sm" style="font-size:0.73rem; padding:4px 8px;" data-resolve-fix="approve|${esc(item.app.appCode)}">เปลี่ยนเป็นอนุมัติ</button>
                              `}
                          </div>
                        `}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div style="text-align:center; padding:32px; color:var(--ink-muted);">ยังไม่มีคำขอแก้ไขตัวสะกดชื่อ–สกุลจากผู้สมัคร</div>'}
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
      </div>
    `;
    window.App.openModal(html);
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '980px';

    const openRejectReasonModal = (appObj, ncObj, isRevertMode = false) => {
      const appCode = appObj.appCode;
      const defaultReason = ncObj.adminNote || 'เนื่องจากเอกสารที่แนบสมัครเป็นกลุ่มสาระการเรียนรู้เดิม ไม่ตรงกับรายการที่ขอแก้ไข';
      const emailInfo = appObj.email ? `อีเมลปลายทาง: <strong>${esc(appObj.email)}</strong>` : '<span style="color:#B91C1C;">ไม่พบอีเมลของผู้สมัครในระบบ</span>';
      window.App.openModal(`
        <div class="modal-header" style="background:linear-gradient(135deg,#991B1B,#B91C1C); color:#FFFFFF;">
          <h3 style="color:#FFFFFF; margin:0;">${U.icon('alertCircle', 18)} ${isRevertMode ? 'เปลี่ยนเป็นไม่อนุมัติ (คืนค่าเดิม)' : 'ระบุเหตุผลที่ไม่อนุมัติ &amp; ส่งอีเมลแจ้งผู้สมัคร'} — ${esc(appCode)}</h3>
          <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body" style="display:flex; flex-direction:column; gap:12px;">
          <div style="font-size:0.9rem; line-height:1.6; background:#FAF8FE; border:1px solid #DDD2F0; border-radius:10px; padding:10px 14px;">
            <div><strong>ผู้สมัคร:</strong> ${esc(ncObj.oldFullName || appObj.fullName)} (${esc(appObj.awardName)})</div>
            <div><strong>รายการที่ขอแก้:</strong> ${esc(ncObj.oldPersonnelType || '-')} ${ncObj.oldSubCategory ? `(${esc(ncObj.oldSubCategory)})` : ''} → <strong style="color:#1D4ED8;">${esc(ncObj.requestedPersonnelType || '-')} ${ncObj.requestedSubCategory ? `(${esc(ncObj.requestedSubCategory)})` : ''}</strong></div>
            <div style="margin-top:4px; font-size:0.84rem; color:var(--ink-secondary);">${emailInfo}</div>
          </div>
          <div class="field" style="margin:0;">
            <label for="ncRejectReasonInput">เหตุผลที่ไม่อนุมัติ (จะแสดงให้ผู้สมัครเห็นบนหน้าเว็บและส่งในอีเมล) <span class="req">*</span></label>
            <textarea id="ncRejectReasonInput" rows="3" placeholder="เช่น เนื่องจากเอกสารที่แนบสมัครเป็นกลุ่มสาระการเรียนรู้ศิลปะ">${esc(defaultReason)}</textarea>
          </div>
        </div>
        <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btnNcRejectBack">← กลับหน้าคิว</button>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnNcRejectSaveOnly">บันทึกเฉพาะเหตุผล (ไม่ส่งอีเมล)</button>
            <button type="button" class="btn btn-danger" id="btnNcRejectSaveAndEmail">${U.icon('send', 15)} บันทึกเหตุผล &amp; ส่งอีเมลแจ้งผู้สมัครทันที</button>
          </div>
        </div>
      `);
      const inp = document.getElementById('ncRejectReasonInput');
      inp?.focus();
      inp?.select?.();
      document.getElementById('btnNcRejectBack')?.addEventListener('click', () => openNameCorrectionQueueModal(root));

      const submitRejectAction = async (sendEmail, triggerBtn) => {
        const reasonText = String(inp?.value || '').trim();
        if (!reasonText) {
          window.App.toast('กรุณาระบุเหตุผลที่ไม่อนุมัติก่อนบันทึก', 'err');
          inp?.focus();
          return;
        }
        const oldHtml = triggerBtn.innerHTML;
        triggerBtn.disabled = true;
        triggerBtn.textContent = sendEmail ? 'กำลังบันทึกและส่งอีเมล...' : 'กำลังบันทึก...';
        const r = await window.ApiClient.call('adminResolveNameCorrection', {
          appCode,
          decision: 'reject',
          adminNote: reasonText,
          sendEmail
        });
        if (!r || !r.ok) {
          window.App.toast(r?.error || 'ดำเนินการไม่สำเร็จ', 'err');
          triggerBtn.disabled = false;
          triggerBtn.innerHTML = oldHtml;
          return;
        }
        const mailMsg = sendEmail
          ? (r.emailSent ? ` และส่งอีเมลแจ้ง ${r.emailTo} เรียบร้อยแล้ว` : ` (บันทึกแล้ว แต่ส่งอีเมลไม่สำเร็จ: ${r.emailError || 'ไม่ทราบสาเหตุ'})`)
          : '';
        window.App.toast(`${r.revertedToOld ? 'เปลี่ยนเป็นไม่อนุมัติพร้อมคืนค่าเดิม' : 'บันทึกเหตุผลไม่อนุมัติ'}ของ ${appCode} แล้ว${mailMsg}`, r.emailError ? 'warn' : 'ok');
        window.App.closeModal();
        renderPortal(root, { forceNetwork: true });
      };

      document.getElementById('btnNcRejectSaveOnly')?.addEventListener('click', (e) => submitRejectAction(false, e.currentTarget));
      document.getElementById('btnNcRejectSaveAndEmail')?.addEventListener('click', (e) => submitRejectAction(true, e.currentTarget));
    };

    document.querySelectorAll('[data-nc-open-card]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-nc-open-card');
        const foundApp = (portalState.data?.applications || []).find(a => String(a.appCode || '').toUpperCase() === String(code || '').toUpperCase());
        if (foundApp) {
          openScoreDetailCardModal(foundApp, root, true, () => openNameCorrectionQueueModal(root));
        }
      });
    });

    document.querySelectorAll('[data-nc-edit-reject]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-nc-edit-reject');
        const hit = queue.find(x => String(x.app.appCode || '').toUpperCase() === String(code || '').toUpperCase());
        if (hit) openRejectReasonModal(hit.app, hit.nc, false);
      });
    });

    document.querySelectorAll('[data-nc-send-email]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const code = btn.getAttribute('data-nc-send-email');
        const hit = queue.find(x => String(x.app.appCode || '').toUpperCase() === String(code || '').toUpperCase());
        if (!hit) return;
        const emailShow = hit.app.email ? `\nอีเมลปลายทาง: ${hit.app.email}` : '';
        if (!confirm(`ยืนยันส่งอีเมลแจ้งผลอนุมัติการแก้ไขข้อมูลให้ ${hit.app.fullName} (${code}) ใช่หรือไม่?${emailShow}`)) return;
        const oldHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = 'กำลังส่งอีเมล...';
        const r = await window.ApiClient.call('adminResolveNameCorrection', { appCode: code, decision: 'notify', sendEmail: true });
        if (!r || !r.ok || !r.emailSent) {
          window.App.toast(r?.emailError || r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
          btn.disabled = false;
          btn.innerHTML = oldHtml;
          return;
        }
        window.App.toast(`ส่งอีเมลแจ้งผลให้ ${r.emailTo} เรียบร้อยแล้ว`, 'ok');
        window.App.closeModal();
        renderPortal(root, { forceNetwork: true });
      });
    });

    document.querySelectorAll('[data-resolve-fix]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const parts = btn.getAttribute('data-resolve-fix').split('|');
        const decision = parts[0];
        const appCode = parts[1];
        const isRevert = parts[2] === 'revert';
        if (decision === 'reject') {
          const hit = queue.find(x => String(x.app.appCode || '').toUpperCase() === String(appCode || '').toUpperCase());
          if (hit) {
            openRejectReasonModal(hit.app, hit.nc, isRevert);
            return;
          }
        }
        const oldHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = 'กำลังบันทึก...';
        const r = await window.ApiClient.call('adminResolveNameCorrection', { appCode, decision, adminNote: '' });
        if (!r || !r.ok) {
          window.App.toast(r?.error || 'ดำเนินการไม่สำเร็จ', 'err');
          btn.disabled = false;
          btn.innerHTML = oldHtml;
          return;
        }
        window.App.toast(`อนุมัติและอัปเดตข้อมูลเป็น “${r.fullName}” เรียบร้อยแล้ว${r.confirmationSynced ? ' (ซิงก์ตารางตอบรับแล้ว)' : ''}`, 'ok');
        window.App.closeModal();
        renderPortal(root, { forceNetwork: true });
      });
    });
  }

  function renderStaffReviewTab(host, root) {
    const { applications, confirmations, settings, user } = portalState.data;
    const stats = computeStaffStats(applications);
    const lockActive = isStaffQualifiedLocked(settings);
    const isAdmin = user?.role === 'admin';
    const showLockedNow = isAdmin && !!portalState.staffShowLockedAdmin;
    const lockedQualifiedApps = stats.activeApps.filter(a => isQualifiedLockedApp(a));
    const queueApps = stats.activeApps.filter(a => !isQualifiedLockedApp(a));
    const visibleApps = (lockActive && !showLockedNow) ? queueApps : stats.activeApps;

    // สถิติส่งอีเมลแจ้งขยายเวลา (ถึง 30 ธ.ค. 12.00 น.) ให้กลุ่มขอเอกสารเพิ่มเติม (91 ราย) + คิวแก้ตัวสะกดชื่อ
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const allSuppStatusApps = stats.activeApps.filter(a => a.status === 'ขอเอกสารเพิ่มเติม');
    const suppExtPendingApps = allSuppStatusApps.filter(a => !String(a.extSuppNotifSentAt || '').trim() && emailRe.test(String(a.email || '').trim()));
    const suppExtSentCount = allSuppStatusApps.filter(a => !!String(a.extSuppNotifSentAt || '').trim()).length;
    const suppExtNoEmailCount = allSuppStatusApps.filter(a => !emailRe.test(String(a.email || '').trim())).length;
    const pendingNameFixCount = stats.activeApps.filter(a => parsePortalNameCorrection(a)?.status === 'pending').length;

    const suppResubmitCount = visibleApps.filter(a => !!getLatestSupplementInfo(a)).length;
    const newOnlyCount = queueApps.filter(a => (a.status === 'รอเจ้าหน้าที่ตรวจสอบ' || a.status === 'กำลังอัปโหลดเอกสาร') && !getLatestSupplementInfo(a)).length;
    const pendingAllCount = queueApps.filter(a => a.status === 'รอเจ้าหน้าที่ตรวจสอบ' || a.status === 'กำลังอัปโหลดเอกสาร').length;
    const awaitingSuppCount = queueApps.filter(a => a.status === 'ขอเอกสารเพิ่มเติม').length;
    const disqCount = queueApps.filter(a => a.status === 'ไม่ผ่านคุณสมบัติ').length;

    const visibleReviewerSet = new Set();
    visibleApps.forEach(a => {
      const rv = String(a.staffReviewer || '').trim();
      if (rv) visibleReviewerSet.add(rv);
    });
    const reviewers = Array.from(visibleReviewerSet).sort((a, b) => a.localeCompare(b, 'th'));
    const unreviewedVisibleCount = visibleApps.filter(a => !String(a.staffReviewer || '').trim()).length;

    const sf = portalState.staffFilters;
    if (lockActive && !showLockedNow && sf.status === 'ผ่านคุณสมบัติ-รอคัดเลือก') {
      sf.status = 'ALL';
    }
    if (sf.reviewer !== 'ALL' && sf.reviewer !== '__UNREVIEWED__' && !visibleReviewerSet.has(sf.reviewer)) {
      sf.reviewer = 'ALL';
    }

    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('clipboard', 20)} ตรวจสอบคุณสมบัติและเอกสารเบื้องต้น (เจ้าหน้าที่)</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${isAdmin ? `
              <button type="button" class="btn btn-primary btn-sm" id="btnOpenNameAutoAudit">${U.icon('shield', 15)} ด่าน 3: สแกนชื่อ–สกุลผิดปกติทั้งระบบ (Auto-Audit)</button>
              <button type="button" class="btn ${pendingNameFixCount > 0 ? 'btn-gold' : 'btn-secondary'} btn-sm" id="btnOpenNameFixQueue">${U.icon('edit', 15)} คิวขอแก้ตัวสะกด (${pendingNameFixCount})</button>
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportStaffCsv">${U.icon('download', 15)} ${lockActive && !showLockedNow ? `Export CSV คิวตรวจเอกสาร (${visibleApps.length.toLocaleString()} ราย)` : `Export CSV ใบสมัครทั้งหมด (${visibleApps.length.toLocaleString()} ราย)`}</button>
          </div>
        </div>

        ${isAdmin && allSuppStatusApps.length > 0 ? `
          <div class="notice gold" style="margin-bottom:14px; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
            <div style="display:flex; gap:10px; align-items:flex-start; flex:1; min-width:260px;">
              ${U.icon('send', 19)}
              <div>
                <strong>แจ้งขยายเวลาทางอีเมลให้กลุ่ม “ขอเอกสารเพิ่มเติม” (${allSuppStatusApps.length.toLocaleString()} ราย) — ส่งเอกสารเพิ่มได้ถึง 30 ธ.ค. 2569 เวลา 12.00 น.</strong>
                <div style="font-size:0.84rem; margin-top:2px;">
                  ส่งแจ้งขยายเวลาแล้ว <strong>${suppExtSentCount} ราย</strong> •
                  รอส่งอีเมลแจ้งขยายเวลา <strong style="color:#B45309;">${suppExtPendingApps.length} ราย</strong>
                  ${suppExtNoEmailCount > 0 ? ` • ไม่มีอีเมล ${suppExtNoEmailCount} ราย` : ''}
                  (สลับท่อ Gmail หลัก → สำรอง → Brevo อัตโนมัติ ไม่ส่งซ้ำคนเดิม)
                </div>
              </div>
            </div>
            <button type="button" class="btn btn-gold btn-sm" id="btnSendExtSuppEmailBatch" ${suppExtPendingApps.length === 0 ? 'disabled' : ''}>
              ${U.icon('send', 15)} ${suppExtPendingApps.length > 0 ? `ส่งอีเมลแจ้งขยายเวลา (${Math.min(60, suppExtPendingApps.length)} รายในรอบนี้)` : 'ส่งอีเมลแจ้งขยายเวลาครบทุกรายแล้ว ✓'}
            </button>
          </div>
        ` : ''}

        <div class="staff-submode-bar" role="tablist">
          <button type="button" class="staff-submode-btn ${portalState.staffSubMode === 'list' ? 'active' : ''}" data-staff-sub="list">
            ${U.icon('clipboard', 15)} ${lockActive && !showLockedNow ? `คิวตรวจเอกสาร — รายใหม่ & เอกสารเพิ่มเติม (${visibleApps.length.toLocaleString()})` : `รายการตรวจเอกสาร (${visibleApps.length.toLocaleString()})`}
          </button>
          <button type="button" class="staff-submode-btn ${portalState.staffSubMode === 'stats' ? 'active' : ''}" data-staff-sub="stats">
            ${U.icon('users', 15)} สถิติการตรวจรายเจ้าหน้าที่ (${stats.rows.length} คน)
          </button>
        </div>

        <div id="staffSubBody"></div>
      </div>
    `;

    host.querySelectorAll('[data-staff-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        portalState.staffSubMode = btn.getAttribute('data-staff-sub');
        renderStaffReviewTab(host, root);
      });
    });

    host.querySelector('#btnOpenNameAutoAudit')?.addEventListener('click', () => {
      openNameAutoAuditModal(applications, confirmations || [], root);
    });

    host.querySelector('#btnOpenNameFixQueue')?.addEventListener('click', () => {
      openNameFixQueueModal(applications, root);
    });

    host.querySelector('#btnSendExtSuppEmailBatch')?.addEventListener('click', async () => {
      const btn = host.querySelector('#btnSendExtSuppEmailBatch');
      const countBatch = Math.min(60, suppExtPendingApps.length);
      if (!confirm(`ยืนยันส่งอีเมลแจ้งขยายเวลาส่งเอกสารเพิ่มเติม (ถึงวันพุธที่ 30 ธันวาคม 2569 เวลา 12.00 น.) ให้ผู้สมัครสถานะ “ขอเอกสารเพิ่มเติม” จำนวน ${countBatch} รายในรอบนี้ (ไม่ส่งซ้ำคนเดิม) ใช่หรือไม่?`)) return;
      btn.disabled = true;
      btn.textContent = `กำลังทยอยส่งอีเมล (${countBatch} ราย)...`;
      const r = await window.ApiClient.call('adminSendSupplementExtensionEmailBatch', { batchLimit: 60 });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'ส่งอีเมลแจ้งขยายเวลาไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('send', 15)} ส่งอีเมลแจ้งขยายเวลา`;
        return;
      }
      window.App.toast(
        `ส่งอีเมลแจ้งขยายเวลาสำเร็จ ${r.sentCount} ราย` +
        (r.failedCount ? ` (ไม่สำเร็จ ${r.failedCount} ราย)` : '') +
        (r.remainingPending > 0 ? ` • คงเหลือรอส่งอีก ${r.remainingPending} ราย (กดปุ่มอีกครั้งเพื่อส่งต่อให้ครบ)` : ' • ส่งครบทุกรายแล้ว!'),
        r.sentCount > 0 ? 'ok' : 'info'
      );
      renderPortal(root, { forceNetwork: true });
    });

    host.querySelector('#btnExportStaffCsv')?.addEventListener('click', () => {
      const headers = ['รหัสใบสมัคร', 'รางวัล', 'ชื่อ-สกุล', 'เบอร์โทร', 'สถานศึกษา', 'สังกัด', 'อายุงาน', 'สถานะ', 'เจ้าหน้าที่ผู้ตรวจ', 'เวลาตรวจ', 'หมายเหตุ'];
      const rows = visibleApps.map(a => [a.appCode, a.awardName, a.fullName, U.normalizeThaiPhoneDigits(a.phone), a.schoolOrOrg, a.agency, a.serviceText, a.status, a.staffReviewer || '', a.staffReviewedAt || '', a.staffNote || '']);
      const fname = (lockActive && !showLockedNow)
        ? 'คิวตรวจเอกสาร_รายใหม่และเอกสารเพิ่มเติม_2569.csv'
        : 'รายงานตรวจคุณสมบัติเจ้าหน้าที่_2569.csv';
      U.exportToCsv(fname, headers, rows);
    });

    const subBody = host.querySelector('#staffSubBody');
    if (portalState.staffSubMode === 'stats') {
      renderStaffStatsPanel(subBody, host, root, stats, { lockActive, isAdmin });
      return;
    }

    const lockBannerHtml = lockActive ? `
      <div class="notice info" style="margin-bottom:14px; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; background:var(--purple-50); border:1.5px solid var(--purple-200); color:var(--purple-950);">
        <div style="display:flex; gap:10px; align-items:flex-start; flex:1; min-width:260px;">
          <span style="display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; border-radius:9px; background:var(--purple-900); color:#FDE047; flex-shrink:0; margin-top:2px;">${U.icon('lock', 17)}</span>
          <div>
            <strong style="color:var(--purple-950);">ล็อกรายชื่อผู้ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้ว (${lockedQualifiedApps.length.toLocaleString()} ราย)</strong>
            <div style="font-size:0.84rem; color:var(--ink-secondary); margin-top:2px;">
              ระบบซ่อนและล็อกรายชื่อที่ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้วไม่ให้เจ้าหน้าที่มองเห็นหรือแก้ไขย้อนหลัง — ตารางด้านล่างแสดงเฉพาะ
              <strong>ผู้สมัครยื่นรายใหม่ (${newOnlyCount.toLocaleString()} ราย)</strong>,
              <strong>ส่งเอกสารเพิ่มเติมรอตรวจซ้ำ (${suppResubmitCount.toLocaleString()} ราย)</strong>
              และ<strong>รอส่งเอกสารเพิ่มเติม (${awaitingSuppCount.toLocaleString()} ราย)</strong>${disqCount > 0 ? ` • ไม่ผ่านคุณสมบัติ (${disqCount.toLocaleString()} ราย)` : ''} รวม <strong>${queueApps.length.toLocaleString()} ราย</strong>
            </div>
          </div>
        </div>
        ${isAdmin ? `
          <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.83rem; font-weight:600; color:var(--purple-950); cursor:pointer; background:#FFFFFF; border:1px solid var(--purple-200); padding:7px 12px; border-radius:8px; white-space:nowrap;">
            <input type="checkbox" id="chkAdminShowLockedStaff" ${showLockedNow ? 'checked' : ''} style="width:15px; height:15px; accent-color:var(--purple-800);">
            <span>แสดงรายชื่อที่ผ่านคุณสมบัติแล้ว (${lockedQualifiedApps.length.toLocaleString()} ราย) — เฉพาะแอดมิน</span>
          </label>
        ` : ''}
      </div>
    ` : '';

    subBody.innerHTML = `
      ${lockBannerHtml}
      <div class="filter-bar">
        <input type="search" id="stSearch" value="${esc(sf.search)}" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุล, สถานศึกษา, ชื่อผู้ตรวจ...">
        <select id="stAward">
          <option value="ALL">ทุกประเภทรางวัล</option>
          ${D.AWARDS.map(a => `<option value="${a.code}" ${sf.award === a.code ? 'selected' : ''}>${esc(a.shortName)}</option>`).join('')}
        </select>
        <select id="stStatus">
          <option value="ALL" ${sf.status === 'ALL' ? 'selected' : ''}>${lockActive && !showLockedNow ? `ทุกสถานะในคิวตรวจ (${visibleApps.length.toLocaleString()})` : 'ทุกสถานะ'}</option>
          <option value="__SUPP_RESUBMIT__" ${sf.status === '__SUPP_RESUBMIT__' ? 'selected' : ''}>ส่งเอกสารเพิ่มเติมแล้ว — รอตรวจซ้ำ (${suppResubmitCount.toLocaleString()})</option>
          <option value="รอเจ้าหน้าที่ตรวจสอบ" ${sf.status === 'รอเจ้าหน้าที่ตรวจสอบ' ? 'selected' : ''}>รอเจ้าหน้าที่ตรวจสอบ / ยื่นรายใหม่ (${pendingAllCount.toLocaleString()})</option>
          <option value="ขอเอกสารเพิ่มเติม" ${sf.status === 'ขอเอกสารเพิ่มเติม' ? 'selected' : ''}>ขอเอกสารเพิ่มเติม (${awaitingSuppCount.toLocaleString()})</option>
          ${(!lockActive || showLockedNow) ? `<option value="ผ่านคุณสมบัติ-รอคัดเลือก" ${sf.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' ? 'selected' : ''}>ผ่านคุณสมบัติ-รอคัดเลือก (${lockedQualifiedApps.length.toLocaleString()})</option>` : ''}
          ${(disqCount > 0 || !lockActive || showLockedNow) ? `<option value="ไม่ผ่านคุณสมบัติ" ${sf.status === 'ไม่ผ่านคุณสมบัติ' ? 'selected' : ''}>ไม่ผ่านคุณสมบัติ${disqCount > 0 ? ` (${disqCount.toLocaleString()})` : ''}</option>` : ''}
        </select>
        <select id="stReviewer">
          <option value="ALL" ${sf.reviewer === 'ALL' ? 'selected' : ''}>เจ้าหน้าที่ผู้ตรวจ: ทั้งหมด</option>
          <option value="__UNREVIEWED__" ${sf.reviewer === '__UNREVIEWED__' ? 'selected' : ''}>ยังไม่มีเจ้าหน้าที่ตรวจ (${unreviewedVisibleCount.toLocaleString()})</option>
          ${reviewers.map(rev => `<option value="${esc(rev)}" ${sf.reviewer === rev ? 'selected' : ''}>ผู้ตรวจ: ${esc(rev)}</option>`).join('')}
        </select>
        <select id="stSort" aria-label="เรียงลำดับใบสมัคร">
          <option value="newest" ${(sf.sort || 'newest') === 'newest' ? 'selected' : ''}>เรียง: ใหม่ → เก่า (ยื่นล่าสุดขึ้นก่อน)</option>
          <option value="oldest" ${sf.sort === 'oldest' ? 'selected' : ''}>เรียง: เก่า → ใหม่ (ยื่นก่อนขึ้นก่อน)</option>
          <option value="updated_desc" ${sf.sort === 'updated_desc' ? 'selected' : ''}>เรียง: อัปเดตล่าสุดก่อน</option>
        </select>
      </div>
      <div id="staffTableHost"></div>
    `;

    subBody.querySelector('#chkAdminShowLockedStaff')?.addEventListener('change', (ev) => {
      portalState.staffShowLockedAdmin = !!ev.target.checked;
      portalState.pages.staff = 1;
      renderStaffReviewTab(host, root);
    });

    const paint = () => {
      const q = subBody.querySelector('#stSearch').value.trim().toLowerCase();
      const aw = subBody.querySelector('#stAward').value;
      const st = subBody.querySelector('#stStatus').value;
      const rv = subBody.querySelector('#stReviewer').value;
      const so = subBody.querySelector('#stSort').value || 'newest';
      portalState.staffFilters = { search: q, award: aw, status: st, reviewer: rv, sort: so };

      const list = visibleApps.filter(a => {
        if (aw !== 'ALL' && a.awardCode !== aw) return false;
        if (st === '__SUPP_RESUBMIT__' && !getLatestSupplementInfo(a)) return false;
        if (st === 'รอเจ้าหน้าที่ตรวจสอบ' && a.status !== 'รอเจ้าหน้าที่ตรวจสอบ' && a.status !== 'กำลังอัปโหลดเอกสาร') return false;
        if (st === 'ผ่านคุณสมบัติ-รอคัดเลือก' && !isQualifiedLockedApp(a)) return false;
        if (st !== 'ALL' && st !== '__SUPP_RESUBMIT__' && st !== 'รอเจ้าหน้าที่ตรวจสอบ' && st !== 'ผ่านคุณสมบัติ-รอคัดเลือก' && a.status !== st) return false;
        const revName = String(a.staffReviewer || '').trim();
        if (rv === '__UNREVIEWED__' && revName !== '') return false;
        if (rv !== 'ALL' && rv !== '__UNREVIEWED__' && revName !== rv) return false;
        if (q && !`${a.appCode} ${a.fullName} ${a.schoolOrOrg} ${a.agency} ${revName}`.toLowerCase().includes(q)) return false;
        return true;
      }).slice();

      list.sort((a, b) => {
        if (so === 'oldest') {
          return toTimeMs(a.createdAt) - toTimeMs(b.createdAt);
        }
        if (so === 'updated_desc') {
          return toTimeMs(b.updatedAt || b.createdAt) - toTimeMs(a.updatedAt || a.createdAt);
        }
        return toTimeMs(b.createdAt) - toTimeMs(a.createdAt);
      });

      const pg = paginate(list, portalState.pages.staff, 50);
      portalState.pages.staff = pg.page;
      const wrap = subBody.querySelector('#staffTableHost');

      if (!pg.slice.length) {
        wrap.innerHTML = `<div style="text-align:center; padding:28px; color:var(--ink-muted);">${lockActive && !showLockedNow && !q && aw === 'ALL' && st === 'ALL' && rv === 'ALL' ? 'ไม่มีรายการผู้สมัครใหม่หรือผู้ขอเอกสารเพิ่มเติมค้างตรวจในขณะนี้ (รายชื่อที่ผ่านคุณสมบัติแล้วถูกล็อกและซ่อนจากหน้านี้)' : 'ไม่พบใบสมัครตามเงื่อนไข'}</div>`;
        return;
      }

      wrap.innerHTML = `
        <div class="table-wrap staff-table-wrap">
          <table class="data-table staff-review-table">
            <thead>
              <tr>
                <th>รหัสใบสมัคร</th>
                <th>ผู้สมัคร / สังกัด</th>
                <th>ประเภทรางวัล</th>
                <th>อายุงาน (ถึง 25 ธ.ค.69)</th>
                <th>ไฟล์เอกสารใน Drive</th>
                <th>สถานะ / ผู้ตรวจ</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${pg.slice.map(a => {
                const meta = D.STATUS_META[a.status] || { cls: 'badge-muted', label: a.status };
                const awardFullName = a.awardName || D.getAwardByCode(a.awardCode).name;
                const annex = D.getAwardByCode(a.awardCode).annex;
                const suppInfo = getLatestSupplementInfo(a);
                const rowLocked = lockActive && isQualifiedLockedApp(a);
                const otherLock = (a.activeReviewLock && a.activeReviewLock.username && a.activeReviewLock.username !== portalState.data.user.username)
                  ? a.activeReviewLock
                  : null;
                return `
                  <tr>
                    <td class="stf-col-code">
                      <span class="code-chip">${esc(a.appCode)}</span>
                      <div class="tabular" style="font-size:0.74rem; color:var(--ink-muted); margin-top:4px;">${U.formatThaiDateTime(a.createdAt)}</div>
                    </td>
                    <td class="stf-col-person">
                      <div style="display:flex; align-items:center; gap:10px;">
                        <img src="${esc(getPhotoSrc(a))}" alt="" style="width:42px; height:52px; object-fit:cover; border-radius:6px; border:1.5px solid var(--gold-400); flex-shrink:0;" onerror="this.src='${U.avatarPlaceholder(a.fullName)}'">
                        <div style="min-width:0; flex:1;">
                          <strong style="font-size:0.96rem; color:var(--purple-950);">${esc(a.fullName)}</strong>
                          <div style="font-size:0.81rem; color:var(--ink-secondary);">${esc(a.position)} • ${esc(a.schoolOrOrg)}</div>
                          <div style="font-size:0.78rem; color:var(--ink-muted);">${esc(a.agency)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="stf-col-award"><strong style="color:var(--purple-900);">${esc(awardFullName)}</strong></td>
                    <td class="stf-col-tenure tabular" style="font-size:0.84rem;">
                      <div>${esc(a.serviceText || '-')}</div>
                      <div style="margin-top:4px;">${nomineeStatusBadge(a)}</div>
                    </td>
                    <td class="stf-col-docs">
                      <div style="display:flex; flex-direction:column; gap:3px; font-size:0.81rem;">
                        ${a.infographicUrl ? `<a href="${esc(a.infographicUrl)}" target="_blank" rel="noopener">Infographic 1 หน้า ↗</a>` : '<span style="color:var(--err-ink);">ขาด Infographic</span>'}
                        ${annex === 1 ? (a.kp7Url ? `<a href="${esc(a.kp7Url)}" target="_blank" rel="noopener" style="color:var(--ok-ink); font-weight:600;">สำเนา ก.พ.7 / รับรองงาน ↗</a>` : '<span style="color:var(--err-ink); font-weight:600;">ยังไม่มีไฟล์ ก.พ.7 แยก</span>') : ''}
                        ${a.evidenceUrl ? `<a href="${esc(a.evidenceUrl)}" target="_blank" rel="noopener">PDF หลักฐาน ↗</a>` : ''}
                        ${a.certFormUrl ? `<a href="${esc(a.certFormUrl)}" target="_blank" rel="noopener">แบบรับรอง ↗</a>` : ''}
                        ${a.extraUrl ? `<a href="${esc(a.extraUrl)}" target="_blank" rel="noopener">เอกสารเพิ่มเติม ↗</a>` : ''}
                      </div>
                    </td>
                    <td class="stf-col-status">
                      <span class="badge ${meta.cls}">${esc(meta.label)}</span>
                      ${rowLocked ? `<div style="margin-top:4px;"><span class="badge badge-purple">${U.icon('lock', 11)} ล็อกแล้ว (เจ้าหน้าที่ไม่เห็น)</span></div>` : ''}
                      ${otherLock ? `<div style="margin-top:4px;"><span class="badge badge-purple">กำลังตรวจโดย: ${esc(otherLock.fullName)}</span></div>` : ''}
                      ${suppInfo ? `<div style="margin-top:4px;"><span class="badge badge-indigo">ส่งเอกสารเพิ่มเติมแล้ว • รอตรวจซ้ำ</span></div>` : ''}
                      ${a.staffReviewer ? `<div style="font-size:0.76rem; color:var(--purple-900); margin-top:4px; font-weight:600;">ผู้ตรวจ: ${esc(a.staffReviewer)}</div>` : ''}
                      ${a.lastApplicantNotifAt ? `<div style="font-size:0.75rem; color:var(--ok-ink); margin-top:2px;">ส่งอีเมลแจ้งเตือนแล้ว</div>` : ''}
                      ${a.staffNote ? `<div style="font-size:0.78rem; color:var(--ink-muted); margin-top:4px; max-width:200px;">${esc(a.staffNote)}</div>` : ''}
                    </td>
                    <td class="stf-col-actions">
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-staff-open="${a.appCode}">ตรวจสอบ</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-staff-edit="${a.appCode}">${U.icon('edit', 13)} แก้ไขข้อมูล</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-staff-card="${a.appCode}">การ์ด</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${renderPaginationBar(pg, 'staff')}
      `;

      wrap.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.staff = Number(b.getAttribute('data-pg').split('|')[1]);
          paint();
        });
      });
      wrap.querySelectorAll('[data-staff-open]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = visibleApps.find(x => x.appCode === btn.getAttribute('data-staff-open'));
          if (app) openStaffReviewModal(app, root);
        });
      });
      wrap.querySelectorAll('[data-staff-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = visibleApps.find(x => x.appCode === btn.getAttribute('data-staff-edit'));
          if (app) openEditApplicantModal(app, root);
        });
      });
      wrap.querySelectorAll('[data-staff-card]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = visibleApps.find(x => x.appCode === btn.getAttribute('data-staff-card'));
          if (app) openScoreDetailCardModal(app, root, isAdmin);
        });
      });
    };

    paint();
    subBody.querySelector('#stSearch').addEventListener('input', () => { portalState.pages.staff = 1; paint(); });
    subBody.querySelector('#stAward').addEventListener('change', () => { portalState.pages.staff = 1; paint(); });
    subBody.querySelector('#stStatus').addEventListener('change', () => { portalState.pages.staff = 1; paint(); });
    subBody.querySelector('#stReviewer').addEventListener('change', () => { portalState.pages.staff = 1; paint(); });
    subBody.querySelector('#stSort').addEventListener('change', () => { portalState.pages.staff = 1; paint(); });
  }

  function openEditApplicantModal(app, root) {
    if (portalState.data?.user?.role !== 'admin' && isStaffQualifiedLocked(portalState.data?.settings) && isQualifiedLockedApp(app)) {
      window.App.toast(`ใบสมัคร ${app.appCode} ผ่านการตรวจสอบคุณสมบัติเบื้องต้นและถูกล็อกแล้ว เจ้าหน้าที่ไม่สามารถแก้ไขข้อมูลได้`, 'warn');
      return;
    }
    const award = D.getAwardByCode(app.awardCode);
    const agencyOptions = D.AGENCIES.slice();
    if (app.agency && !agencyOptions.includes(app.agency)) agencyOptions.unshift(app.agency);

    const currentPt = String(app.personnelType || '').trim();
    const ptList = D.PERSONNEL_TYPES || [];

    const buildSubCategoryOptions = (ptVal, selectedSub) => {
      const foundPt = ptList.find(p => p.value === ptVal);
      const list = foundPt ? foundPt.subCategories.slice() : [];
      if (selectedSub && !list.includes(selectedSub)) list.unshift(selectedSub);
      if (!list.length) return '<option value="">- ไม่ระบุ -</option>';
      return `<option value="">- เลือกสาขา/กลุ่มสาระฯ/ตำแหน่งย่อย -</option>` +
        list.map(s => `<option value="${esc(s)}" ${s === selectedSub ? 'selected' : ''}>${esc(s)}</option>`).join('');
    };

    const parseIsoToThaiParts = (isoStr) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoStr || '').trim());
      if (!m) return { d: '', m: '', yBe: '' };
      return { d: String(Number(m[3])), m: String(Number(m[2])), yBe: String(Number(m[1]) + 543) };
    };
    const buildBeDateControls = (prefixId, isoVal) => {
      const parts = parseIsoToThaiParts(isoVal);
      const dayOpts = ['<option value="">วัน</option>'];
      for (let d = 1; d <= 31; d++) {
        dayOpts.push(`<option value="${d}" ${String(d) === parts.d ? 'selected' : ''}>${d}</option>`);
      }
      const monthOpts = ['<option value="">เดือน</option>'];
      (U.THAI_MONTHS || []).forEach((mn, idx) => {
        const mv = String(idx + 1);
        monthOpts.push(`<option value="${mv}" ${mv === parts.m ? 'selected' : ''}>${esc(mn)}</option>`);
      });
      return `
        <div class="be-date-row">
          <select id="${prefixId}_d" aria-label="วัน">${dayOpts.join('')}</select>
          <select id="${prefixId}_m" aria-label="เดือน">${monthOpts.join('')}</select>
          <input type="number" id="${prefixId}_y" list="eaBeYearDatalist" min="2480" max="2569" inputmode="numeric" value="${esc(parts.yBe)}" placeholder="พ.ศ. เช่น 2562" aria-label="ปี พ.ศ.">
        </div>
      `;
    };
    const beYearsList = [];
    for (let y = 2569; y >= 2500; y--) beYearsList.push(`<option value="${y}"></option>`);

    const html = `
      <div class="modal-header" style="background:linear-gradient(135deg,#250C54 0%,#3E1782 100%); color:#FFFFFF; border-bottom:3px solid #D4AF37;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:10px; background:rgba(212,175,55,0.22); color:#F5E6B3;">${U.icon('edit', 19)}</span>
          <div>
            <h3 style="margin:0; color:#FFFFFF; font-size:1.05rem;">แก้ไขข้อมูลผู้สมัคร (${esc(app.appCode)})</h3>
            <div style="font-size:0.78rem; color:#F5E6B3;">${esc(app.awardName)} • บันทึกแล้วอัปเดตหน้าเว็บทันทีพร้อมเก็บประวัติ Audit Log</div>
          </div>
        </div>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <form id="staffEditAppForm">
        <div class="modal-body" style="max-height:72vh; overflow-y:auto;">
          <div class="notice info" style="margin-bottom:14px; font-size:0.84rem;">
            ${U.icon('shield', 16)}
            <div>การแก้ไขข้อมูลนี้จะบันทึกเข้า Google Sheet, คำนวณอายุงานใหม่ถึง 25 ธ.ค. 2569 อัตโนมัติ, ล้างแคชให้เห็นผลทันที และบันทึกประวัติผู้แก้ไขลง <code>AuditLogs</code> ทุกครั้ง (หากผู้สมัครต้องการเปลี่ยนประเภทรางวัล ให้ปรับสถานะใบเดิมเป็น “ยกเลิก” ในการ์ดดีเทลแล้วให้ผู้สมัครยื่นใหม่)</div>
          </div>

          <div class="form-grid" style="margin-bottom:14px;">
            <div class="field">
              <label for="ea_prefix">คำนำหน้า <span class="req">*</span></label>
              <input type="text" id="ea_prefix" value="${esc(app.prefix || '')}" placeholder="เช่น นาย / นาง / นางสาว / ดร. / ว่าที่ร้อยตรี" required>
            </div>
            <div class="field">
              <label for="ea_firstName">ชื่อ <span class="req">*</span></label>
              <input type="text" id="ea_firstName" value="${esc(app.firstName || '')}" required>
            </div>
            <div class="field">
              <label for="ea_lastName">นามสกุล <span class="req">*</span></label>
              <input type="text" id="ea_lastName" value="${esc(app.lastName || '')}" required>
            </div>
            <div class="field">
              <label for="ea_citizenId">เลข ปชช. 13 หลัก หรือเลข Work Permit <span class="req">*</span></label>
              <input type="text" id="ea_citizenId" class="tabular" maxlength="24" value="${esc(U.formatCitizenId(app.citizenId || ''))}" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
              <label style="display:inline-flex; align-items:center; gap:6px; margin-top:5px; font-size:0.79rem; font-weight:600; color:var(--purple-900); cursor:pointer;">
                <input type="checkbox" id="ea_isForeignWp" ${app.citizenId && !U.isValidThaiId(app.citizenId) ? 'checked' : ''} style="width:15px; height:15px; accent-color:var(--purple-800);">
                <span>ครูต่างชาติ (ใช้เลข Work Permit / Passport)</span>
              </label>
            </div>
            <div class="field">
              <label for="ea_phone">หมายเลขโทรศัพท์</label>
              <input type="text" id="ea_phone" class="tabular" value="${esc(U.normalizeThaiPhoneDigits(app.phone || ''))}" placeholder="08XXXXXXXX">
            </div>
            <div class="field">
              <label for="ea_email">อีเมลติดต่อ</label>
              <input type="email" id="ea_email" value="${esc(app.email || '')}" placeholder="name@example.com">
            </div>
            <div class="field span-2">
              <label for="ea_agency">สังกัดหน่วยงานทางการศึกษา (16 หน่วยงาน) <span class="req">*</span></label>
              <select id="ea_agency" required>
                ${agencyOptions.map(ag => `<option value="${esc(ag)}" ${ag === app.agency ? 'selected' : ''}>${esc(ag)}</option>`).join('')}
              </select>
            </div>
            <div class="field span-2">
              <label for="ea_schoolOrOrg">ชื่อสถานศึกษา / หน่วยงานที่ปฏิบัติงาน <span class="req">*</span></label>
              <input type="text" id="ea_schoolOrOrg" value="${esc(app.schoolOrOrg || '')}" required>
            </div>
            <div class="field">
              <label for="ea_personnelType">ประเภทบุคลากร</label>
              <select id="ea_personnelType">
                <option value="">- ไม่ระบุ -</option>
                ${ptList.map(pt => `<option value="${esc(pt.value)}" ${pt.value === currentPt ? 'selected' : ''}>${esc(pt.label)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="ea_subCategory">สาขา / กลุ่มสาระฯ / ตำแหน่งย่อย</label>
              <select id="ea_subCategory">${buildSubCategoryOptions(currentPt, String(app.subCategory || '').trim())}</select>
            </div>
            <div class="field">
              <label for="ea_position">ตำแหน่งปัจจุบัน <span class="req">*</span></label>
              <input type="text" id="ea_position" value="${esc(app.position || '')}" required>
            </div>
            <div class="field">
              <label for="ea_academicRank">วิทยฐานะ / ระดับ (ถ้ามี)</label>
              <input type="text" id="ea_academicRank" value="${esc(app.academicRank || '')}" placeholder="เช่น ชำนาญการพิเศษ / เชี่ยวชาญ">
            </div>
            <div class="field">
              <label for="ea_nomineeStatus">สถานภาพการปฏิบัติงาน</label>
              <select id="ea_nomineeStatus">
                <option value="ปฏิบัติหน้าที่อยู่" ${String(app.nomineeStatus || '') !== 'เกษียณอายุราชการ' ? 'selected' : ''}>ปฏิบัติหน้าที่อยู่ (ยังอยู่ในราชการ / ยังไม่เกษียณ)</option>
                <option value="เกษียณอายุราชการ" ${String(app.nomineeStatus || '') === 'เกษียณอายุราชการ' ? 'selected' : ''}>เกษียณอายุราชการแล้ว</option>
              </select>
            </div>
            <div class="field span-2">
              <label>วันที่บรรจุ (วัน / เดือน / ปี พ.ศ. — พิมพ์ปี พ.ศ. เองได้)</label>
              ${buildBeDateControls('ea_start', app.startDate)}
              <div id="ea_tenurePreview" style="font-size:0.81rem; color:var(--purple-900); font-weight:600; margin-top:4px;">อายุงานปัจจุบัน: ${esc(app.serviceText || '-')}</div>
            </div>
            <div class="field span-2">
              <label>วันที่ดำรงตำแหน่งปัจจุบัน (วัน / เดือน / ปี พ.ศ. — พิมพ์ปี พ.ศ. เองได้)</label>
              ${buildBeDateControls('ea_pos', app.positionStartDate)}
              <datalist id="eaBeYearDatalist">${beYearsList.join('')}</datalist>
            </div>
            <div class="field span-2">
              <label for="ea_summaryHighlight">สรุปผลงานเด่น / จุดเด่น</label>
              <textarea id="ea_summaryHighlight" rows="3">${esc(app.summaryHighlight || '')}</textarea>
            </div>

            ${award.code === 'PC' ? `
              <div class="field">
                <label for="ea_nominatorName">ชื่อ–สกุล ผู้เสนอชื่อ (ปูชนียกร)</label>
                <input type="text" id="ea_nominatorName" value="${esc(app.nominatorName || '')}">
              </div>
              <div class="field">
                <label for="ea_nominatorOrg">หน่วยงานผู้เสนอชื่อ</label>
                <input type="text" id="ea_nominatorOrg" value="${esc(app.nominatorOrg || '')}">
              </div>
              <div class="field">
                <label for="ea_nominatorPosition">ตำแหน่งผู้เสนอชื่อ</label>
                <input type="text" id="ea_nominatorPosition" value="${esc(app.nominatorPosition || '')}">
              </div>
              <div class="field">
                <label for="ea_nominatorPhone">เบอร์โทรผู้เสนอชื่อ</label>
                <input type="text" id="ea_nominatorPhone" class="tabular" value="${esc(app.nominatorPhone || '')}">
              </div>
            ` : ''}

            ${award.code === 'JR' ? `
              <div class="field">
                <label for="ea_supervisorName">ชื่อผู้บังคับบัญชาผู้รับรอง (จริยากร)</label>
                <input type="text" id="ea_supervisorName" value="${esc(app.supervisorName || '')}">
              </div>
              <div class="field">
                <label for="ea_supervisorPosition">ตำแหน่งผู้บังคับบัญชา</label>
                <input type="text" id="ea_supervisorPosition" value="${esc(app.supervisorPosition || '')}">
              </div>
              <div class="field">
                <label for="ea_supervisorPhone">เบอร์โทรผู้บังคับบัญชา</label>
                <input type="text" id="ea_supervisorPhone" class="tabular" value="${esc(app.supervisorPhone || '')}">
              </div>
            ` : ''}

            <div class="field span-2" style="padding:12px 14px; background:var(--warn-bg); border:1px solid var(--warn-border); border-radius:var(--radius-sm);">
              <label for="ea_editReason" style="color:var(--warn-ink);">เหตุผลการแก้ไขข้อมูล (บังคับกรอกเพื่อบันทึก Audit Log) <span class="req">*</span></label>
              <input type="text" id="ea_editReason" placeholder="เช่น ผู้สมัครแจ้งผ่าน LINE OA พิมพ์นามสกุลผิด / แก้ไขวันบรรจุให้ตรงตาม ก.พ.7" required>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.App.closeModal()">ยกเลิก</button>
          <button type="submit" class="btn btn-primary btn-sm" id="btnSaveEditApp">${U.icon('checkCircle', 15)} บันทึกการแก้ไขข้อมูล</button>
        </div>
      </form>
    `;

    window.App.openModal(html);
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '780px';

    const ptSel = document.getElementById('ea_personnelType');
    const subSel = document.getElementById('ea_subCategory');
    ptSel?.addEventListener('change', () => {
      if (subSel) subSel.innerHTML = buildSubCategoryOptions(ptSel.value, '');
    });

    const cidEl = document.getElementById('ea_citizenId');
    const eaWpChk = document.getElementById('ea_isForeignWp');
    cidEl?.addEventListener('input', () => {
      if (eaWpChk?.checked || /[a-zA-Z]/.test(cidEl.value)) {
        if (eaWpChk && /[a-zA-Z]/.test(cidEl.value)) eaWpChk.checked = true;
        return;
      }
      cidEl.value = U.formatCitizenId(cidEl.value);
    });

    const readBeDateToIso = (prefixId, label) => {
      const d = Number(document.getElementById(`${prefixId}_d`)?.value || 0);
      const m = Number(document.getElementById(`${prefixId}_m`)?.value || 0);
      const yBe = Number(document.getElementById(`${prefixId}_y`)?.value || 0);
      if (!d && !m && !yBe) return { iso: '', empty: true };
      if (!d || !m || !yBe) return { error: `กรุณาระบุวัน เดือน และปี พ.ศ. ของ${label}ให้ครบทั้ง 3 ช่อง (หรือเว้นว่างทั้งหมด)` };
      if (yBe < 2480 || yBe > 2569) return { error: `ปี พ.ศ. ของ${label} ต้องอยู่ระหว่าง พ.ศ. 2480–2569` };
      const ce = yBe - 543;
      const dt = new Date(ce, m - 1, d);
      if (dt.getFullYear() !== ce || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
        return { error: `วันที่ของ${label}ไม่ถูกต้องตามปฏิทิน (เช่น เดือนกุมภาพันธ์ไม่มีวันที่ 30/31)` };
      }
      return { iso: `${ce}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, beYear: yBe };
    };

    const tenureEl = document.getElementById('ea_tenurePreview');
    const refreshTenure = () => {
      const parsed = readBeDateToIso('ea_start', 'วันที่บรรจุ');
      if (parsed.empty) {
        if (tenureEl) tenureEl.textContent = 'ไม่ได้ระบุวันที่บรรจุ';
        return;
      }
      if (parsed.error) {
        if (tenureEl) tenureEl.innerHTML = `<span style="color:var(--err-ink);">${esc(parsed.error)}</span>`;
        return;
      }
      const dur = U.calcServiceDuration(parsed.iso, window.APP_ENV.CUTOFF_DATE || '2026-12-25');
      if (!dur || dur.invalid) {
        if (tenureEl) tenureEl.innerHTML = `<span style="color:var(--err-ink);">${esc(dur ? dur.message : 'วันที่ไม่ถูกต้อง')}</span>`;
      } else {
        const warn = (award.minYears > 0 && dur.years < award.minYears)
          ? ` <span style="color:var(--err-ink);">(ต่ำกว่าเกณฑ์ ${award.minYears} ปี!)</span>`
          : '';
        if (tenureEl) tenureEl.innerHTML = `วันบรรจุ: ${U.formatThaiDate(parsed.iso)} • อายุงานใหม่ถึง 25 ธ.ค. 2569: <strong>${esc(dur.text)}</strong>${warn}`;
      }
    };
    ['ea_start_d', 'ea_start_m', 'ea_start_y'].forEach(id => {
      const el = document.getElementById(id);
      el?.addEventListener('change', refreshTenure);
      el?.addEventListener('input', refreshTenure);
    });
    refreshTenure();

    document.getElementById('staffEditAppForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const isForeignWorkPermit = !!eaWpChk?.checked;
      const citizenId = U.normalizeIdentityId(cidEl?.value || '');
      if (!U.isValidApplicantId(citizenId, isForeignWorkPermit)) {
        window.App.toast(isForeignWorkPermit ? 'เลข Work Permit / Passport ต้องมี 5–20 ตัวอักษรหรือตัวเลข' : 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้อง (หากเป็นครูต่างชาติ กรุณาติ๊ก “ครูต่างชาติ” ใต้ช่องกรอก)', 'err');
        cidEl?.focus();
        return;
      }
      const startParsed = readBeDateToIso('ea_start', 'วันที่บรรจุ');
      if (startParsed.error) {
        window.App.toast(startParsed.error, 'err');
        return;
      }
      const posParsed = readBeDateToIso('ea_pos', 'วันที่ดำรงตำแหน่งปัจจุบัน');
      if (posParsed.error) {
        window.App.toast(posParsed.error, 'err');
        return;
      }
      const editReason = (document.getElementById('ea_editReason')?.value || '').trim();
      if (!editReason) {
        window.App.toast('กรุณาระบุเหตุผลการแก้ไขข้อมูล', 'err');
        document.getElementById('ea_editReason')?.focus();
        return;
      }

      const payload = {
        appCode: app.appCode,
        prefix: (document.getElementById('ea_prefix')?.value || '').trim(),
        firstName: (document.getElementById('ea_firstName')?.value || '').trim(),
        lastName: (document.getElementById('ea_lastName')?.value || '').trim(),
        citizenId,
        isForeignWorkPermit,
        phone: (document.getElementById('ea_phone')?.value || '').trim(),
        email: (document.getElementById('ea_email')?.value || '').trim(),
        agency: (document.getElementById('ea_agency')?.value || '').trim(),
        schoolOrOrg: (document.getElementById('ea_schoolOrOrg')?.value || '').trim(),
        personnelType: (ptSel?.value || '').trim(),
        subCategory: (subSel?.value || '').trim(),
        position: (document.getElementById('ea_position')?.value || '').trim(),
        academicRank: (document.getElementById('ea_academicRank')?.value || '').trim(),
        nomineeStatus: (document.getElementById('ea_nomineeStatus')?.value || 'ปฏิบัติหน้าที่อยู่').trim(),
        startDate: startParsed.iso || '',
        positionStartDate: posParsed.iso || '',
        summaryHighlight: (document.getElementById('ea_summaryHighlight')?.value || '').trim(),
        editReason
      };

      if (award.code === 'PC') {
        payload.nominatorName = (document.getElementById('ea_nominatorName')?.value || '').trim();
        payload.nominatorOrg = (document.getElementById('ea_nominatorOrg')?.value || '').trim();
        payload.nominatorPosition = (document.getElementById('ea_nominatorPosition')?.value || '').trim();
        payload.nominatorPhone = (document.getElementById('ea_nominatorPhone')?.value || '').trim();
      }
      if (award.code === 'JR') {
        payload.supervisorName = (document.getElementById('ea_supervisorName')?.value || '').trim();
        payload.supervisorPosition = (document.getElementById('ea_supervisorPosition')?.value || '').trim();
        payload.supervisorPhone = (document.getElementById('ea_supervisorPhone')?.value || '').trim();
      }

      const btn = document.getElementById('btnSaveEditApp');
      btn.disabled = true;
      btn.innerHTML = 'กำลังบันทึกข้อมูล...';

      const res = await window.ApiClient.call('staffEditApplication', payload);
      if (!res.ok) {
        window.App.toast(res.error || 'ไม่สามารถบันทึกการแก้ไขข้อมูลได้', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('checkCircle', 15)} บันทึกการแก้ไขข้อมูล`;
        return;
      }

      // อัปเดตข้อมูลในแคชหน้าเว็บทันทีโดยไม่ต้องรอรีเฟรชทั้งระบบ
      const target = (portalState.data?.applications || []).find(x => x.appCode === app.appCode);
      if (target && res.application) {
        Object.assign(target, res.application);
      }
      savePortalCache(portalState.data.user.username, portalState.data);
      window.App.closeModal();
      window.App.toast(`บันทึกการแก้ไขข้อมูลรหัส ${app.appCode} เรียบร้อยแล้ว`, 'ok');
      window.App.refreshBootstrap(true);
      renderPortalWorkspace(root, getTabsForRole(portalState.data.user.role));
    });
  }

  function renderStaffStatsPanel(subBody, tabHost, root, stats, opts = {}) {
    const pctReviewed = stats.activeApps.length ? Math.round((stats.reviewedCount / stats.activeApps.length) * 100) : 0;
    const hideLockedNames = !!(opts.lockActive && !opts.isAdmin);
    const unreviewedForAction = hideLockedNames
      ? stats.unreviewedApps.filter(a => !isQualifiedLockedApp(a))
      : stats.unreviewedApps;

    subBody.innerHTML = `
      <div class="summary-strip" style="margin-bottom:18px; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr));">
        <div class="summary-cell">
          <span class="s-label">ใบสมัครทั้งหมด</span>
          <span class="s-val tabular">${stats.activeApps.length.toLocaleString()}</span>
          <span class="s-sub">ไม่รวมรายการยกเลิก</span>
        </div>
        <div class="summary-cell">
          <span class="s-label">ตรวจสอบแล้ว</span>
          <span class="s-val tabular" style="color:var(--ok-ink);">${stats.reviewedCount.toLocaleString()}</span>
          <span class="s-sub">คิดเป็น ${pctReviewed}% • เจ้าหน้าที่ ${stats.rows.length} คน</span>
        </div>
        <div class="summary-cell">
          <span class="s-label">รอตรวจคงเหลือ</span>
          <span class="s-val tabular" style="color:var(--warn-ink);">${stats.pendingCount.toLocaleString()}</span>
          <span class="s-sub">ยังไม่มีผู้ตรวจ ${unreviewedForAction.length.toLocaleString()} ราย</span>
        </div>
        <div class="summary-cell">
          <span class="s-label">ขอเอกสารเพิ่มเติม</span>
          <span class="s-val tabular" style="color:var(--purple-900);">${stats.needMoreCount.toLocaleString()}</span>
          <span class="s-sub">ผ่านคุณสมบัติแล้ว ${stats.passedCount.toLocaleString()} ราย</span>
        </div>
      </div>

      ${hideLockedNames ? `
        <div class="notice info" style="margin-bottom:14px; background:var(--purple-50); border:1px solid var(--purple-200); color:var(--purple-950); font-size:0.85rem;">
          ${U.icon('lock', 16)}
          <div><strong>ระบบล็อกรายชื่อผู้ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้ว (${stats.passedCount.toLocaleString()} ราย)</strong> — หน้านี้แสดงยอดสถิติรวมของเจ้าหน้าที่แต่ละท่าน แต่ซ่อนรายชื่อผู้ผ่านคุณสมบัติแล้วไม่ให้เปิดดูหรือส่งออก CSV (เปิดดูได้เฉพาะรายการขอเอกสารเพิ่มเติม/ค้างตรวจ)</div>
        </div>
      ` : ''}

      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
        <div style="font-size:0.9rem; color:var(--ink-secondary);">
          ${hideLockedNames
            ? 'สรุปยอดการตรวจรายเจ้าหน้าที่ (เปิดดูรายชื่อได้เฉพาะผู้ที่อยู่ระหว่างขอเอกสารเพิ่มเติม/ยังไม่ล็อก)'
            : 'สรุปจำนวนใบสมัครที่เจ้าหน้าที่แต่ละท่านตรวจสอบ พร้อมปุ่ม <strong>ดูรายชื่อผู้สมัครที่ตรวจ</strong> และส่งออก CSV แยกรายคนได้ทันที'}
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold btn-sm" id="btnExportStaffSummaryCsv">${U.icon('download', 15)} Export CSV สรุปสถิติรายเจ้าหน้าที่</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnExportStaffDetailAllCsv">${U.icon('download', 15)} ${hideLockedNames ? 'Export CSV รายชื่อค้างตรวจแยกรายเจ้าหน้าที่' : 'Export CSV รายชื่อผู้สมัครแยกรายเจ้าหน้าที่'}</button>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom:16px;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:58px;">ลำดับ</th>
              <th>ชื่อเจ้าหน้าที่ผู้ตรวจสอบ</th>
              <th>ตรวจแล้วทั้งหมด</th>
              <th>ผ่านคุณสมบัติ</th>
              <th>ขอเอกสารเพิ่มเติม</th>
              <th>ไม่ผ่านคุณสมบัติ</th>
              <th>ตรวจล่าสุดเมื่อ</th>
              <th>ดูรายชื่อ / ส่งออก</th>
            </tr>
          </thead>
          <tbody>
            ${stats.rows.length ? stats.rows.map((r, idx) => {
              const share = stats.reviewedCount ? Math.round((r.total / stats.reviewedCount) * 100) : 0;
              const unlockedApps = hideLockedNames ? r.apps.filter(a => !isQualifiedLockedApp(a)) : r.apps;
              return `
                <tr>
                  <td class="tabular"><strong>${idx + 1}</strong></td>
                  <td>
                    <strong style="color:var(--purple-950);">${esc(r.reviewer)}</strong>
                    ${r.other > 0 ? `<div style="font-size:0.76rem; color:var(--ink-muted);">สถานะอื่น/คงรอตรวจ ${r.other} ราย</div>` : ''}
                  </td>
                  <td class="tabular">
                    <strong style="font-size:1rem; color:var(--purple-900);">${r.total.toLocaleString()} คน</strong>
                    <span style="font-size:0.78rem; color:var(--ink-muted);">(${share}%)</span>
                    <span class="staff-share-track"><span class="staff-share-fill" style="width:${Math.max(share, 4)}%;"></span></span>
                  </td>
                  <td class="tabular"><span class="badge badge-green">${r.passed.toLocaleString()} คน</span></td>
                  <td class="tabular"><span class="badge badge-amber">${r.needMore.toLocaleString()} คน</span></td>
                  <td class="tabular"><span class="badge badge-red">${r.failed.toLocaleString()} คน</span></td>
                  <td class="tabular" style="font-size:0.82rem; color:var(--ink-secondary);">${r.lastReviewedAt ? U.formatThaiDateTime(r.lastReviewedAt) : '-'}</td>
                  <td>
                    ${unlockedApps.length > 0 ? `
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-view-staff-idx="${idx}">${U.icon('eye', 14)} ${hideLockedNames ? `ดูค้างตรวจ (${unlockedApps.length})` : `ดูรายชื่อ (${r.total} คน)`}</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-csv-staff-idx="${idx}">${U.icon('download', 14)} CSV</button>
                      </div>
                    ` : `
                      <span class="badge badge-purple">${U.icon('lock', 12)} ผ่านคุณสมบัติ/ล็อกครบแล้ว</span>
                    `}
                  </td>
                </tr>
              `;
            }).join('') : `
              <tr>
                <td colspan="8" style="text-align:center; padding:32px; color:var(--ink-muted);">
                  ยังไม่มีประวัติการบันทึกผลตรวจเอกสารจากเจ้าหน้าที่ เมื่อเจ้าหน้าที่กดบันทึกผลตรวจ ระบบจะสรุปสถิติและรายชื่อให้ที่นี่ทันที
                </td>
              </tr>
            `}
          </tbody>
        </table>
      </div>

      ${unreviewedForAction.length > 0 ? `
        <div class="notice warn" style="margin-bottom:0; justify-content:space-between; align-items:center; flex-wrap:wrap;">
          <div style="display:flex; gap:10px; align-items:center;">
            ${U.icon('alertCircle', 18)}
            <div>ยังมีใบสมัครที่ยังไม่มีเจ้าหน้าที่ตรวจสอบอีก <strong>${unreviewedForAction.length.toLocaleString()} คน</strong></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnJumpUnreviewed">ไปตรวจรายการที่ยังรออยู่</button>
        </div>
      ` : `
        <div class="notice ok" style="margin-bottom:0;">
          ${U.icon('checkCircle', 18)}
          <div>ตรวจสอบใบสมัครครบทุกรายการแล้ว!</div>
        </div>
      `}
    `;

    subBody.querySelectorAll('[data-view-staff-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = stats.rows[Number(btn.getAttribute('data-view-staff-idx'))];
        if (row) openStaffReviewerDetailModal(row, root, { hideLockedNames });
      });
    });

    subBody.querySelectorAll('[data-csv-staff-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = stats.rows[Number(btn.getAttribute('data-csv-staff-idx'))];
        if (!row) return;
        exportSingleStaffCsv(row, hideLockedNames);
      });
    });

    subBody.querySelector('#btnExportStaffSummaryCsv')?.addEventListener('click', () => {
      const headers = ['ลำดับ', 'เจ้าหน้าที่ผู้ตรวจสอบ', 'ตรวจแล้วทั้งหมด (คน)', 'ผ่านคุณสมบัติ (คน)', 'ขอเอกสารเพิ่มเติม (คน)', 'ไม่ผ่านคุณสมบัติ (คน)', 'ตรวจล่าสุดเมื่อ'];
      const rows = stats.rows.map((r, i) => [i + 1, r.reviewer, r.total, r.passed, r.needMore, r.failed, r.lastReviewedAt || '-']);
      U.exportToCsv('สรุปสถิติการตรวจเอกสารรายเจ้าหน้าที่_2569.csv', headers, rows);
    });

    subBody.querySelector('#btnExportStaffDetailAllCsv')?.addEventListener('click', () => {
      const headers = ['เจ้าหน้าที่ผู้ตรวจสอบ', 'ลำดับที่', 'รหัสใบสมัคร', 'ชื่อ-สกุล ผู้สมัคร', 'ประเภทรางวัล', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'สังกัด', 'ผลการตรวจสอบ', 'หมายเหตุ', 'เวลาตรวจ'];
      const rows = [];
      stats.rows.forEach(r => {
        const listForCsv = hideLockedNames ? r.apps.filter(a => !isQualifiedLockedApp(a)) : r.apps;
        listForCsv.forEach((a, idx) => {
          rows.push([r.reviewer, idx + 1, a.appCode, a.fullName, a.awardName, a.position, a.schoolOrOrg, a.agency, a.status, a.staffNote || '', a.staffReviewedAt || '']);
        });
      });
      U.exportToCsv(hideLockedNames ? 'รายชื่อค้างตรวจแยกรายเจ้าหน้าที่_2569.csv' : 'รายชื่อผู้สมัครที่ตรวจแยกรายเจ้าหน้าที่_2569.csv', headers, rows);
    });

    subBody.querySelector('#btnJumpUnreviewed')?.addEventListener('click', () => {
      portalState.staffSubMode = 'list';
      portalState.staffFilters = { search: '', award: 'ALL', status: 'ALL', reviewer: '__UNREVIEWED__', sort: 'newest' };
      portalState.pages.staff = 1;
      renderStaffReviewTab(tabHost, root);
    });
  }

  function exportSingleStaffCsv(row, hideLockedNames = false) {
    const safeName = row.reviewer.replace(/[^a-zA-Z0-9\u0E00-\u0E4F_-]+/g, '_').slice(0, 40);
    const sourceApps = hideLockedNames ? row.apps.filter(a => !isQualifiedLockedApp(a)) : row.apps;
    const headers = ['ลำดับ', 'เจ้าหน้าที่ผู้ตรวจสอบ', 'รหัสใบสมัคร', 'ชื่อ-สกุล ผู้สมัคร', 'ประเภทรางวัล', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'สังกัด', 'ผลการตรวจสอบ', 'หมายเหตุ', 'เวลาตรวจ'];
    const rows = sourceApps.map((a, i) => [
      i + 1, row.reviewer, a.appCode, a.fullName, a.awardName, a.position, a.schoolOrOrg, a.agency, a.status, a.staffNote || '', a.staffReviewedAt || ''
    ]);
    U.exportToCsv(`รายชื่อที่ตรวจ_${safeName}_2569.csv`, headers, rows);
  }

  function openStaffReviewerDetailModal(row, root, opts = {}) {
    const hideLockedNames = opts.hideLockedNames !== undefined
      ? !!opts.hideLockedNames
      : (portalState.data?.user?.role !== 'admin' && isStaffQualifiedLocked(portalState.data?.settings));
    const visibleRowApps = hideLockedNames ? row.apps.filter(a => !isQualifiedLockedApp(a)) : row.apps;

    const html = `
      <div class="modal-header">
        <h3>${hideLockedNames ? `รายการค้างตรวจโดย: ${esc(row.reviewer)} (${visibleRowApps.length} คน)` : `รายชื่อผู้สมัครที่ตรวจโดย: ${esc(row.reviewer)} (${row.total} คน)`}</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        ${hideLockedNames ? `
          <div class="notice info" style="margin-bottom:12px; background:var(--purple-50); border:1px solid var(--purple-200); color:var(--purple-950); font-size:0.84rem;">
            ${U.icon('lock', 16)}
            <div>รายชื่อที่ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้วจำนวน <strong>${row.passed.toLocaleString()} ราย</strong> ถูกล็อกและซ่อนจากหน้านี้ตามสิทธิ์เจ้าหน้าที่</div>
          </div>
        ` : ''}
        <div class="summary-strip" style="margin-bottom:14px; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));">
          <div class="summary-cell"><span class="s-label">ตรวจแล้วทั้งหมด</span><span class="s-val tabular">${row.total.toLocaleString()}</span><span class="s-sub">คน</span></div>
          <div class="summary-cell"><span class="s-label">ผ่านคุณสมบัติ (ล็อกแล้ว)</span><span class="s-val tabular" style="color:var(--ok-ink);">${row.passed.toLocaleString()}</span><span class="s-sub">คน</span></div>
          <div class="summary-cell"><span class="s-label">ขอเอกสารเพิ่มเติม</span><span class="s-val tabular" style="color:var(--warn-ink);">${row.needMore.toLocaleString()}</span><span class="s-sub">คน</span></div>
          <div class="summary-cell"><span class="s-label">ไม่ผ่านคุณสมบัติ</span><span class="s-val tabular" style="color:var(--err-ink);">${row.failed.toLocaleString()}</span><span class="s-sub">คน</span></div>
        </div>

        <div class="filter-bar" style="margin-bottom:12px;">
          <input type="search" id="stRevModalSearch" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุล, สถานศึกษา...">
          <select id="stRevModalStatus">
            <option value="ALL">${hideLockedNames ? `ทุกรายการค้างตรวจ (${visibleRowApps.length})` : 'ทุกผลการตรวจ'}</option>
            ${!hideLockedNames ? `<option value="PASSED">ผ่านคุณสมบัติแล้ว (${row.passed})</option>` : ''}
            <option value="ขอเอกสารเพิ่มเติม">ขอเอกสารเพิ่มเติม (${row.needMore})</option>
            <option value="ไม่ผ่านคุณสมบัติ">ไม่ผ่านคุณสมบัติ (${row.failed})</option>
          </select>
        </div>

        <div id="stRevModalTable"></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-gold" id="btnExportThisStaffCsv">${U.icon('download', 15)} Export CSV รายชื่อนี้ (${visibleRowApps.length} คน)</button>
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิด</button>
      </div>
    `;

    window.App.openModal(html);

    const paintModal = () => {
      const q = (document.querySelector('#stRevModalSearch')?.value || '').trim().toLowerCase();
      const st = document.querySelector('#stRevModalStatus')?.value || 'ALL';
      const filtered = visibleRowApps.filter(a => {
        if (st === 'PASSED' && !['ผ่านคุณสมบัติ-รอคัดเลือก', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก'].includes(a.status)) return false;
        if (st !== 'ALL' && st !== 'PASSED' && a.status !== st) return false;
        if (q && !`${a.appCode} ${a.fullName} ${a.schoolOrOrg} ${a.agency} ${a.awardName}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const box = document.querySelector('#stRevModalTable');
      if (!filtered.length) {
        box.innerHTML = '<div style="text-align:center; padding:24px; color:var(--ink-muted);">ไม่พบรายชื่อตามเงื่อนไข</div>';
        return;
      }

      box.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:48px;">#</th>
                <th>รหัสใบสมัคร</th>
                <th>ชื่อ-สกุล / สถานศึกษา</th>
                <th>รางวัล</th>
                <th>ผลการตรวจสอบ</th>
                <th>เวลาตรวจ</th>
                <th>เปิดดู</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((a, i) => {
                const meta = D.STATUS_META[a.status] || { cls: 'badge-muted', label: a.status };
                return `
                  <tr>
                    <td class="tabular">${i + 1}</td>
                    <td><span class="code-chip">${esc(a.appCode)}</span></td>
                    <td>
                      <strong>${esc(a.fullName)}</strong>
                      <div style="font-size:0.79rem; color:var(--ink-muted);">${esc(a.schoolOrOrg)} • ${esc(a.agency)}</div>
                      ${a.staffNote ? `<div style="font-size:0.77rem; color:var(--ink-secondary); margin-top:2px;">หมายเหตุ: ${esc(a.staffNote)}</div>` : ''}
                    </td>
                    <td style="font-size:0.84rem;">${esc(D.getAwardByCode(a.awardCode).shortName)}</td>
                    <td><span class="badge ${meta.cls}">${esc(meta.label)}</span></td>
                    <td class="tabular" style="font-size:0.79rem;">${a.staffReviewedAt ? U.formatThaiDateTime(a.staffReviewedAt) : '-'}</td>
                    <td>
                      <div style="display:flex; gap:4px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-modal-review="${a.appCode}">ตรวจ</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-modal-card="${a.appCode}">การ์ด</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      box.querySelectorAll('[data-modal-review]').forEach(b => {
        b.addEventListener('click', () => {
          const target = visibleRowApps.find(x => x.appCode === b.getAttribute('data-modal-review'));
          if (target) openStaffReviewModal(target, root);
        });
      });
      box.querySelectorAll('[data-modal-card]').forEach(b => {
        b.addEventListener('click', () => {
          const target = visibleRowApps.find(x => x.appCode === b.getAttribute('data-modal-card'));
          if (target) openScoreDetailCardModal(target, root, portalState.data.user.role === 'admin');
        });
      });
    };

    paintModal();
    document.querySelector('#stRevModalSearch')?.addEventListener('input', paintModal);
    document.querySelector('#stRevModalStatus')?.addEventListener('change', paintModal);
    document.querySelector('#btnExportThisStaffCsv')?.addEventListener('click', () => exportSingleStaffCsv(row, hideLockedNames));
  }

  function openStaffReviewModal(app, root) {
    if (portalState.data?.user?.role !== 'admin' && isStaffQualifiedLocked(portalState.data?.settings) && isQualifiedLockedApp(app)) {
      window.App.toast(`ใบสมัคร ${app.appCode} ผ่านการตรวจสอบคุณสมบัติเบื้องต้นและถูกล็อกแล้ว เจ้าหน้าที่ไม่สามารถเข้าตรวจสอบหรือแก้ไขได้`, 'warn');
      return;
    }
    const award = D.getAwardByCode(app.awardCode);
    const checklistDef = D.getStaffChecklistByAwardCode(app.awardCode);
    const quota = portalState.data.emailQuotaRemaining;
    const hasEmail = !!(app.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(app.email).trim()));
    const publicBase = (portalState.data.settings?.publicSiteUrl || 'https://ubnpeo-award.github.io/award2569/').replace(/\/+$/, '');
    const statusDirectUrl = `${publicBase}/#status?code=${encodeURIComponent(app.appCode)}`;
    const openedUpdatedAt = String(app.updatedAt || '').trim();
    let lockAcquired = false;
    let savedOk = false;

    // โหลดสถานะเช็กลิสต์เดิม (ถ้าเคยตรวจไว้แล้ว)
    let savedChecklist = {};
    try {
      if (app.staffChecklistJson) savedChecklist = JSON.parse(app.staffChecklistJson);
    } catch (e) {}

    const checkState = {};
    checklistDef.items.forEach(item => {
      checkState[item.id] = savedChecklist[item.id] || 'unchecked';
    });

    const html = `
      <div class="modal-header">
        <h3>ตรวจสอบคุณสมบัติและเอกสาร: ${esc(app.appCode)} — ${esc(app.fullName)}</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" id="staffModalBody">
        <div id="staffLockBanner" style="margin-bottom:12px;"></div>
        <div style="display:flex; gap:16px; align-items:flex-start; margin-bottom:16px; flex-wrap:wrap;">
          <img src="${esc(getPhotoSrc(app))}" alt="" class="sdc-avatar" onerror="this.src='${U.avatarPlaceholder(app.fullName)}'">
          <div style="flex:1; min-width:240px;">
            <strong style="color:var(--purple-950); font-size:1.1rem;">${esc(app.fullName)}</strong> ${nomineeStatusBadge(app)}<br>
            <span style="color:var(--purple-800); font-weight:600;">${esc(app.awardName)}</span> • ${esc(app.personnelType || '')} ${app.subCategory ? `(${esc(app.subCategory)})` : ''}<br>
            <span style="font-size:0.88rem; color:var(--ink-secondary);">${esc(app.position)} ${esc(app.academicRank || '')} • ${esc(app.schoolOrOrg)} (${esc(app.agency)})</span><br>
            <span style="font-size:0.86rem;">
              อายุงานถึง 25 ธ.ค.69: <strong class="tabular">${esc(app.serviceText || '-')}</strong> ${app.startDate ? `(บรรจุ ${U.formatThaiDate(app.startDate)})` : ''} •
              โทร. ${app.phone ? `<a href="tel:${esc(U.normalizeThaiPhoneDigits(app.phone))}" style="font-weight:600;">${esc(U.formatThaiPhone(app.phone))}</a>` : '-'} •
              อีเมล: ${hasEmail ? `<strong>${esc(app.email)}</strong>` : '<span class="badge badge-red">ไม่ได้กรอกอีเมล</span>'}
            </span>
          </div>
        </div>

        <div class="table-wrap" style="margin-bottom:16px;">
          <table class="data-table">
            <tbody>
              <tr><th style="width:28%;">เลขบัตร ปชช. / สถานภาพ</th><td class="tabular">${U.formatCitizenId(app.citizenId)} &nbsp;•&nbsp; <strong>${esc(nomineeStatusLabel(app))}</strong></td></tr>
              <tr><th>วันบรรจุ / วันดำรงตำแหน่งปัจจุบัน</th><td class="tabular">บรรจุ: ${app.startDate ? U.formatThaiDate(app.startDate) : '-'} &nbsp;•&nbsp; ตำแหน่งปัจจุบัน: ${app.positionStartDate ? U.formatThaiDate(app.positionStartDate) : '-'}</td></tr>
              ${app.awardCode === 'PC' ? `<tr><th>ข้อมูลผู้เสนอชื่อ (ปูชนียกร)</th><td>${esc(app.nominatorType)}: <strong>${esc(app.nominatorName)}</strong> (${esc(app.nominatorPosition || '')} • ${esc(app.nominatorOrg)}) โทร. ${esc(U.formatThaiPhone(app.nominatorPhone))} • บัตร ปชช. ${app.nominatorCitizenId ? U.formatCitizenId(app.nominatorCitizenId) : '-'}</td></tr>` : ''}
              ${app.awardCode === 'JR' ? `<tr><th>ผู้บังคับบัญชาผู้รับรอง (จริยากร)</th><td><strong>${esc(app.supervisorName)}</strong> (${esc(app.supervisorPosition)}) โทร. ${esc(U.formatThaiPhone(app.supervisorPhone))}</td></tr>` : ''}
              <tr><th>สรุปความโดดเด่น</th><td style="white-space:pre-line;">${esc(app.summaryHighlight || '-')}</td></tr>
              <tr><th>เอกสารใน Google Drive</th><td>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  ${app.infographicUrl ? `<a href="${esc(app.infographicUrl)}" target="_blank" rel="noopener" class="btn btn-gold btn-sm">${U.icon('externalLink', 14)} Infographic 1 หน้า</a>` : '<span class="badge badge-red">ขาด Infographic</span>'}
                  ${award.annex === 1 ? (app.kp7Url ? `<a href="${esc(app.kp7Url)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">${U.icon('externalLink', 14)} สำเนา ก.พ.7 / รับรองงาน</a>` : '<span class="badge badge-red">ไม่พบไฟล์ ก.พ.7 แยกช่อง (เช็กใน PDF หลักฐาน)</span>') : ''}
                  ${app.evidenceUrl ? `<a href="${esc(app.evidenceUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} PDF หลักฐาน</a>` : ''}
                  ${app.certFormUrl ? `<a href="${esc(app.certFormUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} แบบรับรอง</a>` : ''}
                  ${app.extraUrl ? `<a href="${esc(app.extraUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} ไฟล์เพิ่มเติม</a>` : ''}
                  ${app.driveFolderUrl ? `<a href="${esc(app.driveFolderUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} โฟลเดอร์ Drive</a>` : ''}
                </div>
              </td></tr>
            </tbody>
          </table>
        </div>

        <!-- เช็กลิสต์ตรวจสอบเอกสารตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี (แนบท้าย 1/2/3) -->
        <div class="staff-checklist-box">
          <div class="staff-checklist-head">
            <div>
              <strong>${esc(checklistDef.title)}</strong>
              <div id="stfChecklistSummary" style="font-size:0.8rem; color:var(--ink-muted); margin-top:2px;">คลิก "ครบ ✓" หรือ "ขาด ✗" แต่ละข้อ ระบบจะช่วยสรุปหมายเหตุตามประกาศให้อัตโนมัติ</div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-success btn-sm" id="btnTickAllPass">${U.icon('checkCircle', 14)} ติ๊กครบทุกข้อ</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btnBuildNoteFromMissing">สรุปข้อที่ขาดลงหมายเหตุ</button>
            </div>
          </div>
          <div class="staff-checklist-list">
            ${checklistDef.items.map(item => `
              <div class="stf-chk-row" data-chk-row="${item.id}">
                <div class="stf-chk-info">
                  <span class="stf-clause-pill">${esc(item.clause)}</span>
                  <span class="stf-chk-label">${esc(item.label)} ${item.required ? '<span class="req">*</span>' : '<span class="badge badge-muted" style="font-size:0.72rem;">ถ้ามี</span>'}</span>
                </div>
                <div class="stf-chk-actions">
                  <button type="button" class="chk-pill pass ${checkState[item.id] === 'pass' ? 'active' : ''}" data-chk-id="${item.id}" data-chk-val="pass">ครบ ✓</button>
                  <button type="button" class="chk-pill missing ${checkState[item.id] === 'missing' ? 'active' : ''}" data-chk-id="${item.id}" data-chk-val="missing">ขาด ✗</button>
                  ${!item.required ? `<button type="button" class="chk-pill na ${checkState[item.id] === 'na' ? 'active' : ''}" data-chk-id="${item.id}" data-chk-val="na">ข้าม</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <form id="staffDecisionForm" style="display:flex; flex-direction:column; gap:14px;">
          <div class="field">
            <label for="stDecision">ผลการตรวจสอบคุณสมบัติและเอกสาร <span class="req">*</span></label>
            <select id="stDecision" required>
              <option value="ผ่านคุณสมบัติ-รอคัดเลือก" ${app.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' ? 'selected' : ''}>ผ่านคุณสมบัติและเอกสารครบถ้วน — ส่งต่อคณะกรรมการคัดเลือก</option>
              <option value="ขอเอกสารเพิ่มเติม" ${app.status === 'ขอเอกสารเพิ่มเติม' ? 'selected' : ''}>ขอเอกสารเพิ่มเติม / แจ้งผู้สมัครแก้ไข (ส่งอีเมลแจ้งเตือนอัตโนมัติ)</option>
              <option value="ไม่ผ่านคุณสมบัติ" ${app.status === 'ไม่ผ่านคุณสมบัติ' ? 'selected' : ''}>ไม่ผ่านคุณสมบัติตามประกาศ (ส่งอีเมลแจ้งเตือนอัตโนมัติ)</option>
              <option value="รอเจ้าหน้าที่ตรวจสอบ" ${app.status === 'รอเจ้าหน้าที่ตรวจสอบ' ? 'selected' : ''}>คงสถานะรอตรวจสอบ</option>
            </select>
          </div>
          <div class="field">
            <label for="stNote">หมายเหตุเจ้าหน้าที่ (จะแสดงในหน้าตรวจสถานะและในอีเมลแจ้งเตือนผู้สมัคร)</label>
            <textarea id="stNote" rows="3" placeholder="ระบบจะสรุปจากเช็กลิสต์ที่ติ๊ก 'ขาด' ให้อัตโนมัติ หรือพิมพ์เพิ่มเติมได้...">${esc(app.staffNote || '')}</textarea>
          </div>
          <div id="staffConflictBox"></div>
          <div id="stfEmailPreviewBox"></div>
        </form>
      </div>
      <div class="modal-footer" id="staffModalFooter">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
        <button type="button" class="btn btn-primary" id="btnSaveStaffDecision">${U.icon('checkCircle', 16)} บันทึกผลการตรวจสอบ</button>
      </div>
    `;

    window.App.openModal(html, () => {
      if (lockAcquired && !savedOk) {
        app.activeReviewLock = null;
        window.ApiClient.call('releaseStaffReviewLock', { appCode: app.appCode });
      }
    });

    // ตรวจสอบและจองคิวตรวจชั่วคราว (Soft Lock 5 นาที) แบบไม่หน่วงหน้าต่าง
    const claimLock = async (forceTakeover = false) => {
      const bannerEl = document.querySelector('#staffLockBanner');
      const saveBtn = document.querySelector('#btnSaveStaffDecision');
      const lk = await window.ApiClient.call('claimStaffReviewLock', { appCode: app.appCode, forceTakeover });
      if (!document.querySelector('#staffLockBanner')) return; // ผู้ใช้ปิดหน้าต่างไปแล้ว
      if (lk && lk.ok && lk.lockedByOther && lk.lockInfo) {
        lockAcquired = false;
        app.activeReviewLock = lk.lockInfo;
        if (saveBtn) saveBtn.disabled = true;
        bannerEl.innerHTML = `
          <div class="notice err" style="margin-bottom:0; flex-direction:column; gap:10px;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('alertCircle', 20)}
              <div>
                <strong>มีเจ้าหน้าที่ท่านอื่นกำลังเปิดตรวจสอบรายนี้อยู่!</strong><br>
                กำลังตรวจโดย: <strong>${esc(lk.lockInfo.fullName)} (${esc(lk.lockInfo.username)})</strong> เมื่อ <span class="tabular">${U.formatThaiDateTime(lk.lockInfo.lockedAt)}</span><br>
                เพื่อป้องกันการตรวจซ้ำซ้อนและส่งอีเมลซ้ำ แนะนำให้ปิดหน้าต่างนี้ไปตรวจรายอื่นก่อนครับ
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; padding-left:30px;">
              <button type="button" class="btn btn-primary btn-sm" id="btnCloseLockAvoid">ปิดและไปตรวจรายอื่น (แนะนำ)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="btnForceTakeLock">ยืนยันเข้าตรวจแทน</button>
            </div>
          </div>
        `;
        document.querySelector('#btnCloseLockAvoid')?.addEventListener('click', () => window.App.closeModal());
        document.querySelector('#btnForceTakeLock')?.addEventListener('click', () => claimLock(true));
      } else if (lk && lk.ok) {
        lockAcquired = true;
        app.activeReviewLock = lk.lockInfo || null;
        if (saveBtn) saveBtn.disabled = false;
        bannerEl.innerHTML = `
          <div class="notice ok" style="margin-bottom:0; padding:9px 14px; font-size:0.84rem;">
            ${U.icon('shield', 16)}
            <div><strong>จองคิวตรวจสอบสำหรับคุณแล้ว (5 นาที)</strong> — ระบบจะแจ้งเตือนทันทีหากมีเจ้าหน้าที่ท่านอื่นเปิดรายนี้ซ้อน และป้องกันการบันทึกทับโดยไม่รู้ตัว</div>
          </div>
        `;
      }
    };
    claimLock(false);

    const decisionEl = document.querySelector('#stDecision');
    const noteEl = document.querySelector('#stNote');
    const summaryEl = document.querySelector('#stfChecklistSummary');
    const emailPreviewEl = document.querySelector('#stfEmailPreviewBox');

    const getMissingItems = () => checklistDef.items.filter(it => checkState[it.id] === 'missing');

    const updateEmailPreview = () => {
      const dec = decisionEl.value;
      if (dec === 'ขอเอกสารเพิ่มเติม' || dec === 'ไม่ผ่านคุณสมบัติ') {
        if (hasEmail) {
          emailPreviewEl.innerHTML = `
            <div class="notice info" style="margin-bottom:0;">
              ${U.icon('send', 17)}
              <div>
                <strong>แจ้งเตือนผู้สมัครอัตโนมัติ (ฟรี):</strong> เมื่อกดบันทึก ระบบจะส่งอีเมลแจ้งรายละเอียดและลิงก์ส่งเอกสารเพิ่มไปยัง <strong>${esc(app.email)}</strong> ทันที
                ${quota >= 0 ? `<span class="badge badge-purple" style="margin-left:6px;">โควต้าส่งอีเมลฟรีวันนี้เหลือ ${quota} ฉบับ</span>` : ''}
              </div>
            </div>
          `;
        } else {
          emailPreviewEl.innerHTML = `
            <div class="notice warn" style="margin-bottom:0;">
              ${U.icon('alertCircle', 17)}
              <div>
                <strong>ผู้สมัครรายนี้ไม่ได้กรอกอีเมลไว้:</strong> หลังกดบันทึก ระบบจะสร้างข้อความพร้อมลิงก์อัปโหลดเอกสารเพิ่มเติมให้เจ้าหน้าที่กดคัดลอกส่งทาง LINE หรือโทรแจ้งได้ที่ <strong>${esc(app.phone || '-')}</strong>
              </div>
            </div>
          `;
        }
      } else if (dec === 'ผ่านคุณสมบัติ-รอคัดเลือก') {
        const alreadyBooked = !!app.confirmation;
        if (alreadyBooked) {
          emailPreviewEl.innerHTML = `
            <div class="notice ok" style="margin-bottom:0;">
              ${U.icon('checkCircle', 17)}
              <div><strong>ผู้สมัครสั่งจองโล่รางวัลล่วงหน้าไว้แล้ว:</strong> ระบบจะไม่ส่งอีเมลเชิญจองซ้ำ</div>
            </div>
          `;
        } else if (hasEmail && !app.earlyConfirmEmailSentAt) {
          emailPreviewEl.innerHTML = `
            <div class="notice info" style="margin-bottom:0;">
              ${U.icon('send', 17)}
              <div><strong>อีเมลเชิญจองโล่รางวัลล่วงหน้าอัตโนมัติ:</strong> เมื่อกดบันทึกผ่านคุณสมบัติ ระบบจะส่งอีเมลแจ้งผ่านการตรวจเอกสารพร้อมลิงก์สั่งจองโล่รางวัลเกียรติยศล่วงหน้า (1,000 / 1,200 บาท) ไปยัง <strong>${esc(app.email)}</strong> อัตโนมัติ เผื่อผู้สมัครที่ยังไม่สะดวกจองตอนแรกเปลี่ยนใจ</div>
            </div>
          `;
        } else {
          emailPreviewEl.innerHTML = '';
        }
      } else {
        emailPreviewEl.innerHTML = '';
      }
    };

    const syncChecklistUi = (autoUpdateNote = false) => {
      const missing = getMissingItems();
      const passed = checklistDef.items.filter(it => checkState[it.id] === 'pass').length;
      const done = checklistDef.items.filter(it => checkState[it.id] !== 'unchecked').length;
      if (summaryEl) {
        summaryEl.innerHTML = `ตรวจแล้ว <strong>${done}/${checklistDef.items.length}</strong> รายการ • ครบ <strong style="color:var(--ok-ink);">${passed}</strong> • ขาด <strong style="color:${missing.length ? 'var(--err-ink)' : 'var(--ink-muted)'};">${missing.length}</strong>`;
      }
      if (autoUpdateNote) {
        if (missing.length > 0) {
          if (decisionEl.value !== 'ไม่ผ่านคุณสมบัติ') {
            decisionEl.value = 'ขอเอกสารเพิ่มเติม';
          }
          const lines = missing.map((it, idx) => `(${idx + 1}) ${it.missingText}`).join(' | ');
          noteEl.value = `กรุณาแนบเอกสารเพิ่มเติมตามประกาศแนบท้าย ${award.annex}: ${lines}`;
        } else if (done === checklistDef.items.length) {
          decisionEl.value = 'ผ่านคุณสมบัติ-รอคัดเลือก';
          if (!noteEl.value.trim() || noteEl.value.startsWith('กรุณาแนบเอกสารเพิ่มเติม')) {
            noteEl.value = `ตรวจสอบเอกสารและคุณสมบัติครบถ้วนตามประกาศแนบท้าย ${award.annex}`;
          }
        }
      }
      updateEmailPreview();
    };

    document.querySelectorAll('[data-chk-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-chk-id');
        const val = btn.getAttribute('data-chk-val');
        checkState[id] = checkState[id] === val ? 'unchecked' : val;
        document.querySelectorAll(`[data-chk-id="${id}"]`).forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-chk-val') === checkState[id]);
        });
        syncChecklistUi(true);
      });
    });

    document.querySelector('#btnTickAllPass')?.addEventListener('click', () => {
      checklistDef.items.forEach(it => {
        checkState[it.id] = 'pass';
        document.querySelectorAll(`[data-chk-id="${it.id}"]`).forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-chk-val') === 'pass');
        });
      });
      syncChecklistUi(true);
    });

    document.querySelector('#btnBuildNoteFromMissing')?.addEventListener('click', () => {
      const missing = getMissingItems();
      if (!missing.length) {
        window.App.toast('ยังไม่ได้ติ๊ก "ขาด ✗" ในเช็กลิสต์รายการใดค่ะ', 'info');
        return;
      }
      syncChecklistUi(true);
      window.App.toast(`สร้างข้อความหมายเหตุจากรายการที่ขาด ${missing.length} ข้อแล้ว`, 'ok');
    });

    decisionEl.addEventListener('change', updateEmailPreview);
    syncChecklistUi(false);

    const submitStaffDecision = async (forceOverwrite = false) => {
      const btn = document.querySelector('#btnSaveStaffDecision');
      const conflictEl = document.querySelector('#staffConflictBox');
      const dec = decisionEl.value;
      const noteText = noteEl.value.trim();
      const missingLabels = getMissingItems().map(it => `${it.clause}: ${it.missingText}`);

      if ((dec === 'ขอเอกสารเพิ่มเติม' || dec === 'ไม่ผ่านคุณสมบัติ') && !noteText) {
        window.App.toast('กรุณาระบุหมายเหตุหรือเอกสารที่ขาดให้ผู้สมัครทราบอย่างชัดเจนก่อนบันทึกค่ะ', 'err');
        noteEl.focus();
        return;
      }

      btn.disabled = true;
      btn.textContent = forceOverwrite ? 'กำลังบันทึกทับผลเดิม...' : 'กำลังบันทึกผลและส่งแจ้งเตือน...';
      if (conflictEl) conflictEl.innerHTML = '';

      const r = await window.ApiClient.call('staffReviewApplication', {
        appCode: app.appCode,
        decision: dec,
        note: noteText,
        checklist: checkState,
        missingItems: missingLabels,
        expectedUpdatedAt: openedUpdatedAt,
        forceOverwrite
      });

      if (!r.ok) {
        if (r.conflict && r.latestState) {
          // อัปเดตข้อมูลล่าสุดจากเจ้าหน้าที่คนที่บันทึกไปก่อนแล้วลงหน่วยความจำทันที
          const ls = r.latestState;
          app.status = ls.status || app.status;
          app.staffReviewer = ls.staffReviewer || app.staffReviewer;
          app.staffReviewedAt = ls.staffReviewedAt || app.staffReviewedAt;
          app.staffNote = ls.staffNote !== undefined ? ls.staffNote : app.staffNote;
          if (ls.staffChecklistJson) app.staffChecklistJson = ls.staffChecklistJson;
          if (ls.updatedAt) app.updatedAt = ls.updatedAt;
          if (ls.lastApplicantNotifAt) app.lastApplicantNotifAt = ls.lastApplicantNotifAt;
          app.activeReviewLock = null;
          savePortalCache(portalState.data.user.username, portalState.data);

          if (conflictEl) {
            conflictEl.innerHTML = `
              <div class="notice err" style="margin-bottom:0; flex-direction:column; gap:10px;">
                <div style="display:flex; gap:10px; align-items:flex-start;">
                  ${U.icon('alertCircle', 20)}
                  <div>
                    <strong>ระบบระงับการบันทึกทับเพื่อป้องกันข้อมูลและอีเมลซ้ำซ้อน!</strong><br>
                    ใบสมัครนี้เพิ่งถูกบันทึกผลโดย <strong>${esc(ls.staffReviewer || 'เจ้าหน้าที่ท่านอื่น')}</strong> เมื่อ <span class="tabular">${U.formatThaiDateTime(ls.staffReviewedAt || ls.updatedAt)}</span><br>
                    สถานะล่าสุด: <strong>${esc(ls.status)}</strong>${ls.staffNote ? ` • หมายเหตุ: ${esc(ls.staffNote)}` : ''}
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; padding-left:30px;">
                  <button type="button" class="btn btn-primary btn-sm" id="btnAcceptLatestAndClose">ปิดหน้าต่างและรับข้อมูลล่าสุด (แนะนำ)</button>
                  <button type="button" class="btn btn-danger btn-sm" id="btnForceOverwriteSave">ยืนยันบันทึกทับผลเดิม</button>
                </div>
              </div>
            `;
            conflictEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            document.querySelector('#btnAcceptLatestAndClose')?.addEventListener('click', () => {
              savedOk = true;
              window.App.closeModal();
              renderPortalWorkspace(root, getTabsForRole(portalState.data.user.role));
            });
            document.querySelector('#btnForceOverwriteSave')?.addEventListener('click', () => submitStaffDecision(true));
          }
          window.App.toast('ตรวจพบการบันทึกซ้อน ระบบระงับการบันทึกทับไว้ให้แล้วครับ', 'err');
          btn.disabled = false;
          btn.innerHTML = `${U.icon('checkCircle', 16)} บันทึกผลการตรวจสอบ`;
          return;
        }
        window.App.toast(r.error, 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('checkCircle', 16)} บันทึกผลการตรวจสอบ`;
        return;
      }

      // อัปเดตข้อมูลใบสมัครในหน่วยความจำทันที (ไม่ต้องรอโหลด Google Sheet ใหม่ทั้งก้อน 4-5 วินาที!)
      savedOk = true;
      const currentUser = portalState.data.user;
      app.status = dec;
      app.staffNote = noteText;
      app.staffReviewer = r.staffReviewer || `${currentUser.fullName} (${currentUser.username})`;
      app.staffReviewedAt = r.staffReviewedAt || new Date().toISOString().slice(0, 19).replace('T', ' ');
      app.updatedAt = r.updatedAt || app.staffReviewedAt;
      app.activeReviewLock = null;
      app.staffChecklistJson = JSON.stringify(checkState);
      if (r.lastApplicantNotifAt) {
        app.lastApplicantNotifAt = r.lastApplicantNotifAt;
      } else if (r.emailNotification?.sent) {
        app.lastApplicantNotifAt = `${app.staffReviewedAt} (Email: ${r.emailNotification.email})`;
      }
      if (r.earlyConfirmEmailSentAt) {
        app.earlyConfirmEmailSentAt = r.earlyConfirmEmailSentAt;
      }
      if (r.emailNotification && r.emailNotification.remainingQuota >= 0) {
        portalState.data.emailQuotaRemaining = r.emailNotification.remainingQuota;
      }
      savePortalCache(currentUser.username, portalState.data);
      window.App.refreshBootstrap(true);
      window.App.pollNotificationsNow(true);
      if (r.earlyConfirmEmailNotification?.sent) {
        window.App.toast(`ส่งอีเมลแจ้งผ่านคุณสมบัติและเชิญสั่งจองโล่ล่วงหน้าให้ ${app.appCode} ผ่าน ${r.earlyConfirmEmailNotification.sentVia || 'ระบบส่งอีเมล'} เรียบร้อยแล้ว`, 'ok');
      } else if (dec === 'ผ่านคุณสมบัติ-รอคัดเลือก' && r.earlyConfirmEmailNotification?.alreadyConfirmed) {
        window.App.toast(`บันทึกผ่านคุณสมบัติ ${app.appCode} แล้ว (ผู้สมัครจองโล่ล่วงหน้าไว้แล้ว จึงไม่ส่งอีเมลซ้ำ)`, 'info');
      }

      // กรณี "ขอเอกสารเพิ่มเติม" หรือ "ไม่ผ่านคุณสมบัติ" -> แสดงผลส่งอีเมล + ปุ่มคัดลอกข้อความส่ง LINE สำรอง
      if (dec === 'ขอเอกสารเพิ่มเติม' || dec === 'ไม่ผ่านคุณสมบัติ') {
        const em = r.emailNotification || {};
        const suppIsoStaff = portalState.data.settings?.supplementDeadlineIso;
        const suppTextStaff = U.formatSupplementDeadlineThai(suppIsoStaff);
        const suppClosedStaff = U.isSupplementDeadlinePassed(suppIsoStaff);
        const lineDeadlineStaff = String(portalState.data.settings?.lineSupplementDeadlineText || '').trim() || 'วันจันทร์ที่ 28 ธันวาคม 2569 เวลา 09.00 น.';
        const lineText = (dec === 'ขอเอกสารเพิ่มเติม' && suppClosedStaff)
          ? `เรียน ${app.fullName}\n` +
            `รหัสใบสมัคร: ${app.appCode}\n` +
            `ประเภทรางวัล: ${app.awardName || ''}\n\n` +
            `สำนักงานศึกษาธิการจังหวัดอุบลราชธานีได้ตรวจสอบเอกสารเพิ่มเติมที่ท่านอัปโหลดแล้ว พบว่าเอกสารหลักฐานยังไม่ถูกต้องหรือยังไม่ครบถ้วนตามหลักเกณฑ์ในประกาศฯ:\n` +
            `รายละเอียด: ${noteText}\n\n` +
            `เนื่องจากระบบรับเอกสารหน้าเว็บไซต์ปิดแล้ว โปรดติดต่อเจ้าหน้าที่ทาง LINE OA วันครูอุบลฯ #71 (ID: @695mmoke หรือ https://lin.ee/91fhTkY) โดยพิมพ์แจ้งในแชทว่า:\n` +
            `ติดต่อขอเพิ่มเติมเอกสาร\n` +
            `รหัสใบสมัคร : ${app.appCode}\n` +
            `ชื่อ - นามสกุล : ${app.fullName}\n\n` +
            `โปรดติดต่อส่งเอกสารเพิ่มเติมให้แล้วเสร็จภายใน${lineDeadlineStaff} หากพ้นกำหนด คณะกรรมการคัดเลือกจะพิจารณาประเมินตามเอกสารหลักฐานเท่าที่ปรากฏอยู่ในระบบเท่านั้น โดยการตัดสินของคณะกรรมการถือเป็นที่สุด ตามประกาศ ศธจ.อุบลราชธานี\n` +
            `โทร. 045-959-660 ต่อ 105`
          : `แจ้งผลการตรวจสอบเอกสาร รางวัลบุคลากรดีเด่น ประจำปี 2569 (ศธจ.อุบลราชธานี)\n` +
            `รหัสใบสมัคร: ${app.appCode}\n` +
            `ชื่อ-สกุล: ${app.fullName}\n` +
            `สถานะ: ${dec}\n` +
            `รายละเอียด: ${noteText}\n` +
            (dec === 'ขอเอกสารเพิ่มเติม'
              ? `กรุณาอัปโหลดเอกสารเพิ่มเติมภายใน ${suppTextStaff} ได้ที่ลิงก์:\n${statusDirectUrl}`
              : `ตรวจสอบรายละเอียดได้ที่: ${statusDirectUrl}`);

        const bodyEl = document.querySelector('#staffModalBody');
        const footerEl = document.querySelector('#staffModalFooter');
        bodyEl.innerHTML = `
          <div class="notice ok">
            ${U.icon('checkCircle', 20)}
            <div><strong>บันทึกผลการตรวจสอบ ${esc(app.appCode)} เรียบร้อยแล้ว</strong> (สถานะ: ${esc(dec)})</div>
          </div>
          ${em.sent ? `
            <div class="notice ok">
              ${U.icon('send', 18)}
              <div>
                <strong>ส่งอีเมลแจ้งเตือนผู้สมัครอัตโนมัติสำเร็จแล้ว!</strong><br>
                ส่งไปยัง: <strong>${esc(em.email)}</strong>
                ${em.sentVia ? ` • ช่องทาง: <strong>${esc(em.sentVia)}</strong>` : ''}
                ${em.remainingQuota >= 0 ? ` • คงเหลือในบัญชีนี้: <strong>${em.remainingQuota}</strong> ฉบับ` : ''}
              </div>
            </div>
          ` : `
            <div class="notice warn">
              ${U.icon('alertCircle', 18)}
              <div>
                <strong>ยังไม่ได้ส่งอีเมลอัตโนมัติ:</strong> ${esc(em.reason || 'กรุณาใช้ปุ่มด้านล่างส่งแจ้งผู้สมัครทาง LINE หรือโทรศัพท์แทนค่ะ')}
              </div>
            </div>
          `}
          <div class="field" style="margin-top:12px;">
            <label for="stfLineCopyBox">ข้อความแจ้งเตือนสำเร็จรูปพร้อมลิงก์ส่งเอกสารเพิ่ม (สำหรับส่งต่อทาง LINE / SMS)</label>
            <textarea id="stfLineCopyBox" rows="7" readonly style="background:var(--bg-subtle); font-size:0.88rem;">${esc(lineText)}</textarea>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">
            <button type="button" class="btn btn-gold" id="btnCopyLineNotif">${U.icon('clipboard', 16)} คัดลอกข้อความแจ้งเตือน (ส่ง LINE / SMS)</button>
            ${app.phone ? `<a href="tel:${esc(U.normalizeThaiPhoneDigits(app.phone))}" class="btn btn-secondary">${U.icon('send', 15)} โทรแจ้งผู้สมัคร (${esc(U.formatThaiPhone(app.phone))})</a>` : ''}
          </div>
        `;
        footerEl.innerHTML = `
          <button type="button" class="btn btn-primary" id="btnCloseAfterStaffNotif">ปิดหน้าต่างและอัปเดตตาราง</button>
        `;
        document.querySelector('#btnCopyLineNotif')?.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(lineText);
            window.App.toast('คัดลอกข้อความแจ้งเตือนพร้อมลิงก์ส่งเอกสารเพิ่มแล้ว นำไปวางส่งใน LINE ได้เลยค่ะ', 'ok');
          } catch (e) {
            document.querySelector('#stfLineCopyBox')?.select();
            window.App.toast('กรุณากด Ctrl+C เพื่อคัดลอกข้อความในกล่อง', 'info');
          }
        });
        document.querySelector('#btnCloseAfterStaffNotif')?.addEventListener('click', () => {
          window.App.closeModal();
          renderPortalWorkspace(root, getTabsForRole(currentUser.role));
        });
        window.App.toast(em.sent ? `บันทึกผลและส่งอีเมลแจ้ง ${app.fullName} เรียบร้อยแล้ว` : `บันทึกผลตรวจ ${app.appCode} แล้ว`, 'ok');
      } else {
        window.App.closeModal();
        const lockNote = (dec === 'ผ่านคุณสมบัติ-รอคัดเลือก' && isStaffQualifiedLocked(portalState.data?.settings))
          ? `บันทึกผลตรวจ ${app.appCode} ผ่านคุณสมบัติและล็อกรายชื่อส่งต่อคณะกรรมการคัดเลือกเรียบร้อยแล้ว`
          : `บันทึกผลตรวจ ${app.appCode} เรียบร้อยแล้ว`;
        window.App.toast(lockNote, 'ok');
        renderPortalWorkspace(root, getTabsForRole(currentUser.role));
      }
    };

    document.querySelector('#btnSaveStaffDecision')?.addEventListener('click', () => submitStaffDecision(false));
  }

  // ==========================================================================
  // 5. COMMITTEE TAB: ประเมินผล 3 ช่องทาง (Excel/CSV เฉพาะรายใหม่ + ตารางคีย์คะแนนออนไลน์ + แก้ไขคะแนนพร้อมเหตุผล)
  // ==========================================================================
  function renderCommitteeTab(host, root) {
    const { applications, settings, user } = portalState.data;
    const isLocked = settings.evaluationLocked === 'TRUE' && user.role !== 'admin';
    const threshold = getEffectiveThreshold(settings);

    let evaluable = applications.filter(a =>
      ['ผ่านคุณสมบัติ-รอคัดเลือก', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก'].includes(a.status)
    );
    if (user.role === 'staff_committee') {
      const awScope = String(user.assignedAwards || 'ALL').split(',').map(s => s.trim()).filter(Boolean);
      const ptScope = String(user.assignedPersonnelTypes || 'ALL').split(',').map(s => s.trim()).filter(Boolean);
      evaluable = evaluable.filter(a => {
        if (!awScope.includes('ALL') && !awScope.includes(a.awardCode)) return false;
        if (!ptScope.includes('ALL') && a.personnelType && !ptScope.includes(a.personnelType)) return false;
        return true;
      });
    }
    const pendingMine = evaluable.filter(a => !a.myEvaluation);
    const doneMine = evaluable.filter(a => !!a.myEvaluation);
    const scoredByAnyCount = evaluable.filter(a => Number(a.evalCount || 0) > 0).length;

    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('checkCircle', 20)} ศูนย์ประเมินคัดเลือกผลงานของคณะกรรมการ (บัญชีคุณ: รอประเมิน ${pendingMine.length} ราย • ประเมินแล้ว ${doneMine.length} ราย)</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span class="badge badge-green tabular">ทั้งระบบมีกรรมการให้คะแนนแล้ว ${scoredByAnyCount.toLocaleString()} / ${evaluable.length.toLocaleString()} ราย</span>
            <span class="badge badge-purple">เกณฑ์ผ่านขั้นต่ำ: ${threshold}%</span>
          </div>
        </div>

        ${user.role === 'admin' ? `
          <div class="notice warn" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <div style="display:flex; gap:10px; align-items:flex-start; flex:1; min-width:260px;">
              ${U.icon('alertCircle', 20)}
              <div>
                <strong>คุณกำลังเข้าใช้งานในชื่อผู้ดูแลระบบ (${esc(user.username)}):</strong>
                หน้านี้แสดงเฉพาะคะแนนที่บัญชี <strong>${esc(user.username)}</strong> บันทึกเองเท่านั้น (กรรมการแต่ละท่านจะมีบัญชีแยกและให้คะแนนอิสระต่อกัน) —
                หากต้องการดูคะแนนรวมที่กรรมการท่านอื่น (เช่น วัฒนธรรมจังหวัด ฯลฯ) บันทึกไว้แล้ว กรุณาดูที่แท็บ <strong>“การ์ดสรุปคะแนน &amp; ประกาศผล”</strong>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btnJumpToOverviewScores">${U.icon('award', 15)} ไปดูคะแนนกรรมการทุกท่าน</button>
          </div>
        ` : ''}

        ${isLocked ? `
          <div class="notice err">
            ${U.icon('lock', 20)}
            <div><strong>แอดมินได้ปิดและล็อกรอบการให้คะแนนแล้ว</strong> — ท่านสามารถตรวจสอบรายละเอียดคะแนนและประวัติได้เท่านั้น ไม่สามารถนำเข้าหรือแก้ไขคะแนนย้อนหลังได้</div>
          </div>
        ` : ''}

        <div class="submode-bar" role="tablist">
          <button type="button" class="btn btn-sm ${portalState.committeeSubMode === 'excel' ? 'btn-primary' : 'btn-secondary'}" data-cm-sub="excel">
            ${U.icon('download', 15)} 1. ดาวน์โหลด/อัปโหลด Excel &amp; CSV (เฉพาะรายใหม่ ${pendingMine.length} ราย)
          </button>
          <button type="button" class="btn btn-sm ${portalState.committeeSubMode === 'quick' ? 'btn-primary' : 'btn-secondary'}" data-cm-sub="quick">
            ${U.icon('table', 15)} 2. คีย์คะแนนออนไลน์ (ตารางคีย์หลายคน • ${pendingMine.length} ราย)
          </button>
          <button type="button" class="btn btn-sm ${portalState.committeeSubMode === 'done' ? 'btn-primary' : 'btn-secondary'}" data-cm-sub="done">
            ${U.icon('edit', 15)} 3. รายชื่อที่ประเมินแล้ว &amp; แก้ไขคะแนน (${doneMine.length} ราย)
          </button>
        </div>

        <div id="cmSubContent"></div>
      </div>
    `;

    host.querySelector('#btnJumpToOverviewScores')?.addEventListener('click', () => {
      portalState.activeTab = 'overview';
      renderPortalWorkspace(root, getTabsForRole(user.role));
    });

    host.querySelectorAll('[data-cm-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        portalState.committeeSubMode = btn.getAttribute('data-cm-sub');
        renderCommitteeTab(host, root);
      });
    });

    const subHost = host.querySelector('#cmSubContent');
    if (portalState.committeeSubMode === 'excel') {
      renderCommitteeExcelSubMode(subHost, root, evaluable, pendingMine, doneMine, settings, user, isLocked);
    } else if (portalState.committeeSubMode === 'quick') {
      renderCommitteeQuickGridSubMode(subHost, root, pendingMine, settings, isLocked);
    } else {
      renderCommitteeDoneSubMode(subHost, root, doneMine, settings, isLocked);
    }
  }

  // --- Sub-mode 1: ดาวน์โหลด Excel/CSV เฉพาะรายใหม่ & อัปโหลดนำเข้าแบบ Batch ---
  function renderCommitteeExcelSubMode(subHost, root, evaluable, pendingMine, doneMine, settings, user, isLocked) {
    const threshold = getEffectiveThreshold(settings);
    const myDoneCodes = new Set(doneMine.map(a => String(a.appCode).toUpperCase()));

    subHost.innerHTML = `
      <div class="form-grid" style="margin-bottom:20px;">
        <div style="padding:20px; border:1px solid var(--border-hairline); border-radius:var(--radius-md); background:var(--purple-50);">
          <h3 style="margin:0 0 8px; color:var(--purple-950); display:flex; align-items:center; gap:8px;">
            ${U.icon('download', 18)} ขั้นที่ 1: ดาวน์โหลดรายชื่อผู้สมัครรายใหม่ไปคีย์คะแนน
          </h3>
          <p style="margin:0 0 14px; font-size:0.89rem; color:var(--ink-secondary);">
            ระบบจะดึงออกให้ <strong>เฉพาะผู้สมัครรายใหม่ที่ท่านยังไม่เคยบันทึกคะแนน</strong> จำนวน <strong class="tabular" style="color:var(--purple-900);">${pendingMine.length.toLocaleString()} ราย</strong>
            (มีสูตรรวมคะแนนอัตโนมัติในไฟล์ Excel และลิงก์เปิดดู Infographic/PDF ครบทุกราย)
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-gold" id="btnDlExcelNew" ${!pendingMine.length ? 'disabled' : ''}>
              ${U.icon('download', 17)} ดาวน์โหลด Excel (.xlsx) เฉพาะรายใหม่ (${pendingMine.length})
            </button>
            <button type="button" class="btn btn-secondary" id="btnDlCsvNew" ${!pendingMine.length ? 'disabled' : ''}>
              ${U.icon('download', 16)} ดาวน์โหลด CSV
            </button>
          </div>
        </div>

        <div style="padding:20px; border:1.5px dashed var(--border-strong); border-radius:var(--radius-md); background:var(--bg-ground);">
          <h3 style="margin:0 0 8px; color:var(--purple-950); display:flex; align-items:center; gap:8px;">
            ${U.icon('upload', 18)} ขั้นที่ 2: อัปโหลดไฟล์ Excel (.xlsx) หรือ CSV ที่คีย์คะแนนแล้ว
          </h3>
          <p style="margin:0 0 14px; font-size:0.89rem; color:var(--ink-secondary);">
            รองรับการนำเข้าทีละหลายร้อยถึง 2,000 รายการ ระบบจะแสดงตารางตรวจสอบความถูกต้องก่อนบันทึก และ<strong>ไม่เขียนทับคะแนนเดิมที่ท่านเคยบันทึกไว้แล้ว</strong>
          </p>
          <input type="file" id="excelScoreFileInput" accept=".xlsx,.xls,.csv" ${isLocked ? 'disabled' : ''} style="font-family:var(--font-main);">
        </div>
      </div>

      <div id="excelPreviewHost"></div>
    `;

    subHost.querySelector('#btnDlExcelNew')?.addEventListener('click', () => {
      window.ExcelHelper.downloadPendingTemplate(pendingMine, user, 'xlsx', threshold);
    });
    subHost.querySelector('#btnDlCsvNew')?.addEventListener('click', () => {
      window.ExcelHelper.downloadPendingTemplate(pendingMine, user, 'csv', threshold);
    });

    const previewHost = subHost.querySelector('#excelPreviewHost');
    subHost.querySelector('#excelScoreFileInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      previewHost.innerHTML = '<div class="loading-shell" style="padding:24px 0;"><div class="spinner"></div><p>กำลังอ่านและตรวจสอบความถูกต้องของไฟล์คะแนน...</p></div>';
      try {
        const parsed = await window.ExcelHelper.parseUploadedScoreFile(file, evaluable, myDoneCodes, threshold);
        portalState.excelPreview = parsed;
        renderExcelPreview(previewHost, parsed, root);
      } catch (err) {
        previewHost.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(err.message)}</div></div>`;
      }
    });
  }

  function renderExcelPreview(host, parsed, root) {
    host.innerHTML = `
      <div class="panel" style="background:#FFFFFF; border-color:var(--purple-600);">
        <div class="panel-head">
          <h3>ผลการตรวจสอบไฟล์คะแนนก่อนนำเข้าฐานข้อมูล</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <span class="badge badge-green">พร้อมนำเข้าใหม่: ${parsed.ready.length} ราย</span>
            ${parsed.skippedExisting.length ? `<span class="badge badge-amber">ข้าม (เคยประเมินแล้ว ไม่ทับคะแนนเดิม): ${parsed.skippedExisting.length} ราย</span>` : ''}
            ${parsed.blankCount ? `<span class="badge badge-muted">เว้นว่าง (ยังไม่กรอก): ${parsed.blankCount} ราย</span>` : ''}
            ${parsed.errors.length ? `<span class="badge badge-red">พบข้อผิดพลาด: ${parsed.errors.length} ราย</span>` : ''}
          </div>
        </div>

        ${parsed.errors.length ? `
          <div class="notice err" style="flex-direction:column; gap:6px;">
            <strong>รายการที่พบข้อผิดพลาด (จะไม่ถูกนำเข้า — กรุณาแก้ไขในไฟล์หากต้องการนำเข้า):</strong>
            <ul style="margin:0; padding-left:18px; font-size:0.84rem;">
              ${parsed.errors.slice(0, 15).map(er => `<li>แถว ${er.rowNo} (${esc(er.appCode)}): ${esc(er.reason)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${parsed.ready.length ? `
          <div class="table-wrap" style="max-height:300px; overflow-y:auto; margin-bottom:16px;">
            <table class="data-table">
              <thead><tr><th>รหัสใบสมัคร</th><th>ชื่อ–สกุล</th><th>รางวัล</th><th>คะแนนรวม</th><th>มติ</th><th>ความเห็น</th></tr></thead>
              <tbody>
                ${parsed.ready.slice(0, 100).map(r => `
                  <tr>
                    <td><span class="code-chip">${esc(r.appCode)}</span></td>
                    <td>${esc(r.fullName)}</td>
                    <td style="font-size:0.82rem;">${esc(r.awardName)}</td>
                    <td class="tabular"><strong>${r.totalScore} / ${r.maxScore}</strong></td>
                    <td><span class="badge ${r.decision === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}">${esc(r.decision)}</span></td>
                    <td style="font-size:0.82rem;">${esc(r.comment || '-')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${parsed.ready.length > 100 ? `<p style="font-size:0.82rem; color:var(--ink-muted); margin-top:-8px;">แสดงตัวอย่าง 100 รายแรกจากทั้งหมด ${parsed.ready.length} รายที่พร้อมนำเข้า</p>` : ''}

          <div id="batchUploadProg" class="upload-progress hidden" style="margin-bottom:14px;">
            <strong id="batchProgText">กำลังนำเข้าคะแนน...</strong>
            <div class="progress-track"><div class="progress-fill" id="batchProgBar"></div></div>
          </div>

          <div style="display:flex; justify-content:flex-end; gap:10px;">
            <button type="button" class="btn btn-secondary" id="btnCancelExcel">ยกเลิก</button>
            <button type="button" class="btn btn-primary" id="btnConfirmExcelImport">${U.icon('upload', 16)} ยืนยันนำเข้าคะแนนทั้งหมด (${parsed.ready.length} ราย)</button>
          </div>
        ` : `
          <div class="notice warn">${U.icon('alertCircle', 18)}<div>ไม่พบรายการใหม่ที่พร้อมนำเข้า (อาจเว้นว่างไว้ หรือเคยประเมินครบทุกรายแล้ว หากต้องการแก้ไขคะแนนเดิมให้ไปที่แท็บ "3. รายชื่อที่ประเมินแล้ว &amp; แก้ไขคะแนน")</div></div>
        `}
      </div>
    `;

    host.querySelector('#btnCancelExcel')?.addEventListener('click', () => { host.innerHTML = ''; });
    host.querySelector('#btnConfirmExcelImport')?.addEventListener('click', async () => {
      const btn = host.querySelector('#btnConfirmExcelImport');
      btn.disabled = true;
      const prog = host.querySelector('#batchUploadProg');
      const progBar = host.querySelector('#batchProgBar');
      const progTxt = host.querySelector('#batchProgText');
      prog.classList.remove('hidden');

      // แบ่งส่งรอบละ 200 รายการเพื่อความเสถียร 100% แม้มี 2,000 ราย!
      const chunkSize = 200;
      let totalImported = 0;
      let totalSkipped = 0;
      const all = parsed.ready;

      for (let i = 0; i < all.length; i += chunkSize) {
        const chunk = all.slice(i, i + chunkSize);
        const pct = Math.min(95, Math.round(((i + chunk.length) / all.length) * 100));
        progBar.style.width = `${pct}%`;
        progTxt.textContent = `กำลังบันทึกชุดที่ ${Math.floor(i / chunkSize) + 1} (${i + 1}–${Math.min(i + chunk.length, all.length)} จาก ${all.length} ราย)...`;
        const r = await window.ApiClient.call('bulkSaveEvaluations', { evaluations: chunk });
        if (!r.ok) {
          window.App.toast(r.error || 'นำเข้าคะแนนไม่สำเร็จ', 'err');
          btn.disabled = false;
          return;
        }
        totalImported += Number(r.importedCount || 0);
        totalSkipped += Number(r.skippedCount || 0);
      }

      progBar.style.width = '100%';
      window.App.toast(`นำเข้าคะแนนสำเร็จ ${totalImported} ราย${totalSkipped ? ` (ข้ามที่เคยประเมินแล้ว ${totalSkipped} ราย)` : ''}`, 'ok');
      renderPortal(root, { forceNetwork: true });
    });
  }

  // --- Sub-mode 2: คีย์คะแนนออนไลน์ (ตารางคีย์หลายคนต่อเนื่องบนหน้าเว็บ เห็นครบทุกคอลัมน์ในหน้าเดียว + ลากเมาส์เลื่อนได้) ---
  function renderCommitteeQuickGridSubMode(subHost, root, pendingMine, settings, isLocked) {
    const threshold = getEffectiveThreshold(settings);
    const sortedPending = sortAppsBySeniority(pendingMine);

    subHost.innerHTML = `
      <div class="notice info">
        ${U.icon('table', 18)}
        <div><strong>โหมดคีย์คะแนนออนไลน์ (เกณฑ์ผ่าน ≥ ${threshold}% • เรียงตามอายุราชการมาก→น้อย):</strong> แนบท้าย 1–2 กรอกคะแนนรายด้านลงในตารางได้ต่อเนื่อง ส่วน <strong>รางวัลอุบลเสมาจริยากร</strong> เลือกมติ ผ่านเกณฑ์/ไม่ผ่านเกณฑ์ จากนั้นกดบันทึกครั้งเดียว • <span style="color:var(--purple-900); font-weight:600;">คลิกค้างบนพื้นที่ว่างในตารางแล้วลากเมาส์เลื่อน ซ้าย–ขวา / ขึ้น–ลง ได้ทันทีโดยไม่ต้องใช้สกอร์ลบาร์</span></div>
      </div>
      <div class="filter-bar">
        <input type="search" id="qkSearch" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุล, สถานศึกษา...">
        <select id="qkAward">
          <option value="ALL">ทุกประเภทรางวัลที่รอประเมิน</option>
          ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.shortName)}</option>`).join('')}
        </select>
      </div>
      <div id="qkTableHost"></div>
    `;

    const paint = () => {
      const q = subHost.querySelector('#qkSearch').value.trim().toLowerCase();
      const aw = subHost.querySelector('#qkAward').value;
      const list = sortedPending.filter(a => {
        if (aw !== 'ALL' && a.awardCode !== aw) return false;
        if (q && !`${a.appCode} ${a.fullName} ${a.schoolOrOrg} ${a.agency}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const pg = paginate(list, portalState.pages.cmQuick, 25);
      portalState.pages.cmQuick = pg.page;
      const wrap = subHost.querySelector('#qkTableHost');

      if (!pg.slice.length) {
        wrap.innerHTML = '<div style="text-align:center; padding:32px; color:var(--ink-muted);">ไม่มีรายการรอประเมินใหม่ตามเงื่อนไขที่เลือก</div>';
        return;
      }

      const th1 = aw === 'PC'
        ? 'ด้านที่ 1: ข้อ 4.1<br>สร้างการเปลี่ยนแปลง<br>ในชีวิตผู้เรียน<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(เต็ม 50 คะแนน)</span>'
        : 'ด้านที่ 1: ข้อ 5.1<br>ความรู้ความสามารถ<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(แนบท้าย 1: 25<br>ปูชนียกร 4.1: 50)</span>';
      const th2 = aw === 'PC'
        ? 'ด้านที่ 2: ข้อ 4.2<br>คุณูปการและ<br>ความทุ่มเทเสียสละ<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(เต็ม 50 คะแนน)</span>'
        : 'ด้านที่ 2: ข้อ 5.2<br>การครองตน<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(แนบท้าย 1: 25<br>ปูชนียกร 4.2: 50)</span>';
      const th3 = 'ด้านที่ 3: ข้อ 5.3<br>การครองคน<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(แนบท้าย 1:<br>เต็ม 25 คะแนน)</span>';
      const th4 = 'ด้านที่ 4: ข้อ 5.4<br>การครองงาน<br><span style="font-weight:400; font-size:0.7rem; color:var(--ink-muted);">(แนบท้าย 1:<br>เต็ม 25 คะแนน)</span>';

      wrap.innerHTML = `
        <div class="table-wrap score-grid-wrap">
          <table class="data-table score-grid-table">
            <thead>
              <tr>
                <th class="col-applicant">รหัส / ผู้สมัคร</th>
                <th class="col-docs">เอกสาร</th>
                ${aw === 'JR' ? `
                  <th colspan="4">เกณฑ์พิจารณารางวัลอุบลเสมาจริยากร (แนบท้ายประกาศ 3 หน้า 13)<br><span style="font-weight:400; font-size:0.73rem;">ตรวจสอบหนังสือรับรองความประพฤติปลอดอบายมุขจากผู้บังคับบัญชา</span></th>
                ` : (aw === 'PC' ? `
                  <th class="col-dom" title="ด้านที่ 1: ข้อ 4.1 การสร้างการเปลี่ยนแปลงในชีวิตผู้เรียน (เต็ม 50)">${th1}</th>
                  <th class="col-dom" title="ด้านที่ 2: ข้อ 4.2 การมีคุณูปการต่อการศึกษาและความทุ่มเทเสียสละ (เต็ม 50)">${th2}</th>
                  <th colspan="2" style="color:var(--ink-muted); font-weight:500; text-align:center;">(รางวัลอุบลเสมาปูชนียกรประเมิน 2 ด้านหลัก)</th>
                ` : `
                  <th class="col-dom" title="ด้านที่ 1: ข้อ 5.1 ความรู้ความสามารถและประสบการณ์ (แนบท้าย 1 เต็ม 25 | ปูชนียกร ข้อ 4.1 เต็ม 50)">${th1}</th>
                  <th class="col-dom" title="ด้านที่ 2: ข้อ 5.2 ด้านการครองตน (คุณธรรม จรรยาบรรณ) (แนบท้าย 1 เต็ม 25 | ปูชนียกร ข้อ 4.2 เต็ม 50)">${th2}</th>
                  <th class="col-dom" title="ด้านที่ 3: ข้อ 5.3 ด้านการครองคน (ต่อผู้อื่นและสังคม) (เฉพาะแนบท้าย 1 เต็ม 25)">${th3}</th>
                  <th class="col-dom" title="ด้านที่ 4: ข้อ 5.4 ด้านการครองงาน (การปฏิบัติงาน) (เฉพาะแนบท้าย 1 เต็ม 25)">${th4}</th>
                `)}
                <th class="col-sum">รวม / มติ<br><span style="font-weight:500; font-size:0.72rem;">(≥ ${threshold}%)</span></th>
                <th class="col-comment">ความเห็นสั้น</th>
                <th class="col-act">ละเอียด</th>
              </tr>
            </thead>
            <tbody>
              ${pg.slice.map(a => {
                const annex = D.getAwardByCode(a.awardCode).annex;
                const isJR = a.awardCode === 'JR' || annex === 3;
                const dMax = annex === 1 ? 25 : 50;
                return `
                  <tr data-qk-row="${a.appCode}" data-annex="${annex}" data-award="${a.awardCode}">
                    <td>
                      <div class="cm-app-cell">
                        <button type="button" class="cm-app-avatar-btn" data-qk-card="${a.appCode}" title="คลิกดูการ์ดข้อมูลเต็มของ ${esc(a.fullName)}">
                          <img src="${esc(getPhotoSrc(a))}" alt="รูปผู้สมัคร ${esc(a.fullName)}" class="cm-app-avatar" loading="lazy" onerror="this.src='${U.avatarPlaceholder(a.fullName)}'">
                        </button>
                        <div class="cm-app-info">
                          <span class="code-chip" style="font-size:0.75rem;">${esc(a.appCode)}</span>
                          <div style="font-weight:700; margin-top:3px; line-height:1.3;">${esc(a.fullName)}</div>
                          <div style="font-size:0.74rem; color:var(--ink-muted); line-height:1.35;">${esc(D.getAwardByCode(a.awardCode).shortName)} • ${esc(a.schoolOrOrg)}</div>
                          <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center; margin-top:3px;">
                            ${nomineeStatusBadge(a)}
                            <span class="tabular" style="font-size:0.72rem; color:var(--ink-secondary);">${esc(a.serviceText || '-')}</span>
                            ${Number(a.evalCount || 0) > 0 ? (() => {
                              const scInfo = formatAppScoreDisplay(a, a.evaluations || []);
                              return `<span class="badge ${scInfo.isFail && scInfo.isPassFail ? 'badge-red' : 'badge-green'}" style="font-size:0.7rem;">${portalState.data?.user?.role === 'admin' ? `กรรมการอื่นประเมินแล้ว ${a.evalCount} ท่าน (${scInfo.hasNum ? 'เฉลี่ย ' + scInfo.main : scInfo.main})` : `มีกรรมการประเมินแล้ว ${a.evalCount} ท่าน`}</span>`;
                            })() : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style="font-size:0.76rem; line-height:1.5;">
                      ${a.infographicUrl ? `<div><a href="${esc(a.infographicUrl)}" target="_blank" rel="noopener">Infographic ↗</a></div>` : ''}
                      ${a.kp7Url ? `<div><a href="${esc(a.kp7Url)}" target="_blank" rel="noopener" style="color:var(--ok-ink); font-weight:600;">ก.พ.7/รับรอง ↗</a></div>` : ''}
                      ${a.evidenceUrl ? `<div><a href="${esc(a.evidenceUrl)}" target="_blank" rel="noopener">PDF หลักฐาน ↗</a></div>` : ''}
                      ${a.certFormUrl ? `<div><a href="${esc(a.certFormUrl)}" target="_blank" rel="noopener">แบบรับรอง ↗</a></div>` : ''}
                      ${a.extraUrl ? `<div><a href="${esc(a.extraUrl)}" target="_blank" rel="noopener">ไฟล์เพิ่มเติม ↗</a></div>` : ''}
                    </td>
                    ${isJR ? `
                      <td colspan="4">
                        <select class="inline-jr-select" data-qk-jr-dec ${isLocked ? 'disabled' : ''} style="width:100%; font-family:var(--font-main); padding:7px 10px; border:1px solid var(--border-strong); border-radius:6px;">
                          <option value="">-- จริยากร: เลือกมติตามหนังสือรับรอง (หน้า 13) --</option>
                          <option value="ผ่านเกณฑ์">ผ่านเกณฑ์ (หนังสือรับรองสมบูรณ์และปลอดอบายมุข)</option>
                          <option value="ไม่ผ่านเกณฑ์">ไม่ผ่านเกณฑ์</option>
                        </select>
                      </td>
                    ` : `
                      <td style="text-align:center;"><input type="number" class="inline-score-input" min="0" max="${dMax}" step="0.5" placeholder="0-${dMax}" data-qk-d="d1" ${isLocked ? 'disabled' : ''}></td>
                      <td style="text-align:center;"><input type="number" class="inline-score-input" min="0" max="${dMax}" step="0.5" placeholder="0-${dMax}" data-qk-d="d2" ${isLocked ? 'disabled' : ''}></td>
                      <td style="text-align:center;">${annex === 1 ? `<input type="number" class="inline-score-input" min="0" max="25" step="0.5" placeholder="0-25" data-qk-d="d3" ${isLocked ? 'disabled' : ''}>` : '<span style="color:var(--ink-muted);">-</span>'}</td>
                      <td style="text-align:center;">${annex === 1 ? `<input type="number" class="inline-score-input" min="0" max="25" step="0.5" placeholder="0-25" data-qk-d="d4" ${isLocked ? 'disabled' : ''}>` : '<span style="color:var(--ink-muted);">-</span>'}</td>
                    `}
                    <td class="tabular" style="text-align:center;" data-qk-sum><span style="color:var(--ink-muted);">รอกรอก</span></td>
                    <td><input type="text" class="inline-comment-input" placeholder="ความเห็น..." data-qk-comment ${isLocked ? 'disabled' : ''}></td>
                    <td>
                      <div style="display:flex; flex-direction:column; gap:4px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-qk-card="${a.appCode}">การ์ดเต็ม</button>
                        <button type="button" class="btn btn-primary btn-sm" data-eval-detail="${a.appCode}" ${isLocked ? 'disabled' : ''}>${isJR ? 'ลงมติ' : '20 ข้อ'}</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-top:14px; flex-wrap:wrap;">
          <span id="qkReadyCount" style="font-size:0.9rem; font-weight:700; color:var(--purple-900);">กรอกผลประเมินสมบูรณ์แล้ว 0 รายการในหน้านี้</span>
          <button type="button" class="btn btn-gold" id="btnSaveQuickBatch" ${isLocked ? 'disabled' : ''}>${U.icon('checkCircle', 17)} บันทึกผลประเมินที่กรอกทั้งหมดในหน้านี้</button>
        </div>

        ${renderPaginationBar(pg, 'cmQuick')}
      `;

      U.enableAllTableDragPan(wrap);

      const collectRows = () => {
        const ready = [];
        wrap.querySelectorAll('tr[data-qk-row]').forEach(tr => {
          const code = tr.getAttribute('data-qk-row');
          const annex = Number(tr.getAttribute('data-annex'));
          const awardCodeRow = tr.getAttribute('data-award');
          const sumCell = tr.querySelector('[data-qk-sum]');

          if (awardCodeRow === 'JR' || annex === 3) {
            const jrDec = tr.querySelector('[data-qk-jr-dec]')?.value || '';
            if (!jrDec) {
              sumCell.innerHTML = '<span style="color:var(--ink-muted);">รอเลือกมติ</span>';
              return;
            }
            sumCell.innerHTML = `<span class="badge ${jrDec === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}">${jrDec}</span>`;
            ready.push({
              appCode: code,
              evalMode: 'passfail',
              domainScores: {},
              scores: {},
              totalScore: 0,
              maxScore: 0,
              decision: jrDec,
              comment: (tr.querySelector('[data-qk-comment]')?.value || '').trim()
            });
            return;
          }

          const dMax = annex === 1 ? 25 : 50;
          const getNum = (k) => {
            const el = tr.querySelector(`[data-qk-d="${k}"]`);
            if (!el || el.value === '') return null;
            let v = Number(el.value);
            if (v > dMax) { v = dMax; el.value = v; }
            if (v < 0) { v = 0; el.value = 0; }
            return v;
          };
          const d1 = getNum('d1'), d2 = getNum('d2');
          const d3 = annex === 1 ? getNum('d3') : 0;
          const d4 = annex === 1 ? getNum('d4') : 0;
          const complete = annex === 1 ? (d1 !== null && d2 !== null && d3 !== null && d4 !== null) : (d1 !== null && d2 !== null);

          if (!complete) {
            sumCell.innerHTML = '<span style="color:var(--ink-muted);">รอกรอก</span>';
            return;
          }
          const total = Number(((d1 + d2 + (annex === 1 ? (d3 + d4) : 0))).toFixed(2));
          const dec = total >= threshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
          sumCell.innerHTML = `<strong>${total}</strong> <span class="badge ${dec === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}">${dec}</span>`;
          ready.push({
            appCode: code,
            evalMode: 'domain',
            domainScores: annex === 1 ? { d1, d2, d3, d4 } : { d1, d2 },
            scores: {},
            totalScore: total,
            maxScore: 100,
            decision: dec,
            comment: (tr.querySelector('[data-qk-comment]')?.value || '').trim()
          });
        });
        const cntEl = wrap.querySelector('#qkReadyCount');
        if (cntEl) cntEl.textContent = `กรอกผลประเมินสมบูรณ์แล้ว ${ready.length} รายการในหน้านี้`;
        return ready;
      };

      wrap.querySelectorAll('.inline-score-input').forEach(inp => inp.addEventListener('input', collectRows));
      wrap.querySelectorAll('.inline-jr-select').forEach(sel => sel.addEventListener('change', collectRows));

      wrap.querySelector('#btnSaveQuickBatch')?.addEventListener('click', async () => {
        const ready = collectRows();
        if (!ready.length) {
          window.App.toast('กรุณากรอกคะแนนให้ครบทุกด้านอย่างน้อย 1 รายการก่อนกดบันทึก', 'err');
          return;
        }
        const btn = wrap.querySelector('#btnSaveQuickBatch');
        btn.disabled = true;
        btn.textContent = `กำลังบันทึก ${ready.length} รายการ...`;
        const r = await window.ApiClient.call('bulkSaveEvaluations', { evaluations: ready });
        if (r.ok) {
          window.App.toast(`บันทึกคะแนนออนไลน์สำเร็จ ${r.importedCount} รายการ`, 'ok');
          renderPortal(root, { forceNetwork: true });
        } else {
          window.App.toast(r.error, 'err');
          btn.disabled = false;
          btn.innerHTML = `${U.icon('checkCircle', 17)} บันทึกคะแนนที่กรอกทั้งหมดในหน้านี้`;
        }
      });

      wrap.querySelectorAll('[data-qk-card]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = pendingMine.find(x => x.appCode === btn.getAttribute('data-qk-card'));
          if (app) openScoreDetailCardModal(app, root, false);
        });
      });
      wrap.querySelectorAll('[data-eval-detail]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = pendingMine.find(x => x.appCode === btn.getAttribute('data-eval-detail'));
          if (app) openEvaluationModal(app, settings, root, false);
        });
      });

      wrap.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.cmQuick = Number(b.getAttribute('data-pg').split('|')[1]);
          paint();
        });
      });
    };

    paint();
    subHost.querySelector('#qkSearch').addEventListener('input', () => { portalState.pages.cmQuick = 1; paint(); });
    subHost.querySelector('#qkAward').addEventListener('change', () => { portalState.pages.cmQuick = 1; paint(); });
  }

  // --- Sub-mode 3: รายชื่อที่ประเมินแล้ว & ขอแก้ไขคะแนน (บังคับเหตุผล + เก็บประวัติเก่า->ใหม่) ---
  function renderCommitteeDoneSubMode(subHost, root, doneMine, settings, isLocked) {
    subHost.innerHTML = `
      <div class="notice gold">
        ${U.icon('history', 18)}
        <div><strong>มาตรฐานการแก้ไขคะแนนที่ตรวจสอบได้:</strong> หากท่านต้องการแก้ไขคะแนนเดิม สามารถกดปุ่ม "แก้ไขคะแนน" ได้เฉพาะช่วงที่แอดมินยังไม่ล็อกรอบ โดยระบบจะบังคับระบุ <strong>เหตุผลการแก้ไขคะแนน</strong> และเก็บประวัติคะแนนเก่า→ใหม่ไว้ตรวจสอบย้อนหลังทุกครั้ง</div>
      </div>
      <div class="filter-bar">
        <input type="search" id="dnSearch" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุล, สถานศึกษา...">
        <select id="dnAward">
          <option value="ALL">ทุกประเภทรางวัล</option>
          ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.shortName)}</option>`).join('')}
        </select>
      </div>
      <div id="dnTableHost"></div>
    `;

    const paint = () => {
      const q = subHost.querySelector('#dnSearch').value.trim().toLowerCase();
      const aw = subHost.querySelector('#dnAward').value;
      const list = doneMine.filter(a => {
        if (aw !== 'ALL' && a.awardCode !== aw) return false;
        if (q && !`${a.appCode} ${a.fullName} ${a.schoolOrOrg}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const pg = paginate(list, portalState.pages.cmDone, 50);
      portalState.pages.cmDone = pg.page;
      const wrap = subHost.querySelector('#dnTableHost');

      if (!pg.slice.length) {
        wrap.innerHTML = '<div style="text-align:center; padding:32px; color:var(--ink-muted);">ยังไม่มีรายการที่ท่านประเมินแล้ว</div>';
        return;
      }

      wrap.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>รหัสใบสมัคร</th><th>ผู้สมัคร / รางวัล</th><th>คะแนนของท่าน</th><th>มติ</th><th>ประวัติแก้ไข</th><th>จัดการ</th></tr></thead>
            <tbody>
              ${pg.slice.map(a => {
                const my = a.myEvaluation;
                return `
                  <tr>
                    <td>
                      <span class="code-chip">${esc(a.appCode)}</span>
                      <div class="tabular" style="font-size:0.74rem; color:var(--ink-muted); margin-top:4px;">${U.formatThaiDateTime(a.createdAt)}</div>
                    </td>
                    <td>
                      <div class="cm-app-cell">
                        <button type="button" class="cm-app-avatar-btn" data-dn-card="${a.appCode}" title="คลิกดูการ์ดสรุปของ ${esc(a.fullName)}">
                          <img src="${esc(getPhotoSrc(a))}" alt="รูปผู้สมัคร ${esc(a.fullName)}" class="cm-app-avatar cm-app-avatar-sm" loading="lazy" onerror="this.src='${U.avatarPlaceholder(a.fullName)}'">
                        </button>
                        <div class="cm-app-info">
                          <strong>${esc(a.fullName)}</strong>
                          <div style="font-size:0.8rem; color:var(--ink-muted);">${esc(D.getAwardByCode(a.awardCode).shortName)} • ${esc(a.schoolOrOrg)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="tabular">
                      <strong>${my.evalMode === 'passfail' ? 'ผ่าน/ไม่ผ่าน' : `${my.totalScore} / ${my.maxScore}`}</strong>
                      <div style="font-size:0.78rem; color:var(--ink-muted);">${esc(formatDomainSummary(my))}</div>
                    </td>
                    <td><span class="badge ${my.decision === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}">${esc(my.decision)}</span></td>
                    <td>
                      ${Number(my.revisionCount || 0) > 0
                        ? `<span class="badge badge-amber">แก้ไขแล้ว ${my.revisionCount} ครั้ง</span><div style="font-size:0.78rem; color:var(--ink-muted); margin-top:2px;">${esc(my.lastEditReason || '')}</div>`
                        : '<span class="badge badge-muted">ต้นฉบับ</span>'}
                    </td>
                    <td>
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-secondary btn-sm" data-dn-card="${a.appCode}">การ์ดสรุป</button>
                        <button type="button" class="btn btn-primary btn-sm" data-dn-edit="${a.appCode}" ${isLocked ? 'disabled' : ''}>${U.icon('edit', 14)} แก้ไขคะแนน</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${renderPaginationBar(pg, 'cmDone')}
      `;

      wrap.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.cmDone = Number(b.getAttribute('data-pg').split('|')[1]);
          paint();
        });
      });
      wrap.querySelectorAll('[data-dn-card]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = doneMine.find(x => x.appCode === btn.getAttribute('data-dn-card'));
          if (app) openScoreDetailCardModal(app, root, false);
        });
      });
      wrap.querySelectorAll('[data-dn-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const app = doneMine.find(x => x.appCode === btn.getAttribute('data-dn-edit'));
          if (app) openEvaluationModal(app, settings, root, true);
        });
      });
    };

    paint();
    subHost.querySelector('#dnSearch').addEventListener('input', () => { portalState.pages.cmDone = 1; paint(); });
    subHost.querySelector('#dnAward').addEventListener('change', () => { portalState.pages.cmDone = 1; paint(); });
  }

  // Modal ประเมินละเอียด / แก้ไขคะแนนพร้อมเหตุผลบังคับ
  function openEvaluationModal(app, settings, root, isEditMode = false) {
    const rubric = D.getRubricByAwardCode(app.awardCode);
    const threshold = getEffectiveThreshold(settings);
    const isJR = app.awardCode === 'JR';
    const adminMode = isJR ? 'passfail' : (settings.evalMode || 'all');
    const my = app.myEvaluation;
    const isRevision = !!my;

    let currentMode = isJR ? 'passfail' : ((adminMode === 'all') ? (my?.evalMode === 'passfail' ? 'detailed' : (my?.evalMode || 'detailed')) : adminMode);
    let savedScores = {};
    let savedDomains = {};
    try { savedScores = my?.scoresJson ? JSON.parse(my.scoresJson) : {}; } catch (e) {}
    try { savedDomains = my?.domainScoresJson ? JSON.parse(my.domainScoresJson) : {}; } catch (e) {}

    const renderModalBody = () => {
      const modeSwitcher = (!isJR && adminMode === 'all') ? `
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px;">
          <button type="button" class="btn btn-sm ${currentMode === 'detailed' ? 'btn-primary' : 'btn-secondary'}" data-emode="detailed">1. ให้คะแนนละเอียดตามตัวชี้วัด (${rubric.domains.reduce((s, d) => s + d.items.length, 0)} ข้อ)</button>
          <button type="button" class="btn btn-sm ${currentMode === 'domain' ? 'btn-primary' : 'btn-secondary'}" data-emode="domain">2. ให้คะแนนรวมเป็นรายด้าน (${rubric.domains.length} ด้าน)</button>
        </div>
      ` : '';

      let rubricHtml = '';
      if (currentMode === 'detailed') {
        rubricHtml = rubric.domains.map(dom => `
          <div class="rubric-domain">
            <div class="rubric-domain-head">
              <span>${esc(dom.code)} ${esc(dom.name)}</span>
              <span class="tabular" id="domSum_${dom.id}">0 / ${dom.maxScore} คะแนน</span>
            </div>
            ${dom.items.map(it => {
              const val = savedScores[it.id] !== undefined ? savedScores[it.id] : it.max;
              return `
                <div class="rubric-item">
                  <span>${esc(it.label)} <span style="color:var(--ink-muted); font-size:0.82rem;">(เต็ม ${it.max})</span></span>
                  <input type="number" min="0" max="${it.max}" step="0.5" value="${val}" data-item-id="${it.id}" data-dom-id="${dom.id}" data-max="${it.max}">
                </div>
              `;
            }).join('')}
          </div>
        `).join('');
      } else if (currentMode === 'domain') {
        rubricHtml = rubric.domains.map(dom => {
          const val = savedDomains[dom.id] !== undefined ? savedDomains[dom.id] : dom.maxScore;
          return `
            <div class="rubric-domain">
              <div class="rubric-item" style="background:var(--purple-50);">
                <div>
                  <strong>${esc(dom.code)} ${esc(dom.name)}</strong>
                  <div style="font-size:0.81rem; color:var(--ink-muted);">${dom.items.map(i => i.label).join(' • ')}</div>
                </div>
                <div>
                  <input type="number" min="0" max="${dom.maxScore}" step="0.5" value="${val}" data-domain-input="${dom.id}" data-max="${dom.maxScore}">
                  <div style="text-align:center; font-size:0.78rem; color:var(--ink-muted); margin-top:2px;">เต็ม ${dom.maxScore}</div>
                </div>
              </div>
            </div>
          `;
        }).join('');
      } else {
        rubricHtml = `
          <div class="notice info">
            ${U.icon('checkCircle', 18)}
            <div><strong>โหมดพิจารณาผ่านเกณฑ์ / ไม่ผ่านเกณฑ์:</strong> พิจารณาจากเอกสาร Infographic และหลักฐานเชิงประจักษ์ แล้วเลือกสรุปมติพร้อมกรอกเหตุผลประกอบ</div>
          </div>
        `;
      }

      const html = `
        <div class="modal-header">
          <h3>${isRevision ? 'แก้ไขคะแนนการประเมิน' : 'ประเมินคัดเลือก'}: ${esc(app.appCode)} — ${esc(app.fullName)}</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          ${isRevision ? `
            <div class="notice warn">
              ${U.icon('history', 20)}
              <div>
                <strong>โหมดแก้ไขคะแนนเดิม (ครั้งที่ ${Number(my.revisionCount || 0) + 1}):</strong>
                คะแนนเดิมของท่านคือ <strong class="tabular">${my.totalScore}/${my.maxScore} (${esc(my.decision)})</strong> •
                ระบบจะบันทึกประวัติคะแนนเดิม→คะแนนใหม่ไว้ใน EvaluationHistory เพื่อความโปร่งใส กรุณาระบุ <strong>เหตุผลการแก้ไขคะแนน</strong> ด้านล่างด้วยค่ะ
              </div>
            </div>
          ` : ''}

          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:14px; flex-wrap:wrap; padding:14px 16px; background:var(--bg-subtle); border:1px solid var(--border-hairline); border-radius:var(--radius-sm); margin-bottom:16px;">
            <div style="display:flex; gap:14px; align-items:flex-start; flex:1; min-width:260px;">
              <img src="${esc(getPhotoSrc(app))}" alt="" style="width:72px; height:90px; object-fit:cover; border-radius:8px; border:1.5px solid var(--gold-500);" onerror="this.src='${U.avatarPlaceholder(app.fullName)}'">
              <div style="flex:1;">
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:4px;">
                  <strong style="color:var(--purple-950);">${esc(app.awardName)}</strong>
                  ${nomineeStatusBadge(app)}
                </div>
                <div style="font-size:0.86rem; color:var(--ink-secondary); line-height:1.55;">
                  <strong>ตำแหน่ง/วิทยฐานะ:</strong> ${esc(app.position || '-')} ${esc(app.academicRank || '')} • ${esc(app.personnelType || '')} ${app.subCategory ? `(${esc(U.formatSubCategoryLabel(app.subCategory))})` : ''}<br>
                  <strong>สถานศึกษา/สังกัด:</strong> ${esc(app.schoolOrOrg || '-')} (${esc(app.agency || '-')})<br>
                  <strong>อายุงานถึง 25 ธ.ค. 2569:</strong> <strong class="tabular">${esc(app.serviceText || '-')}</strong> ${app.startDate ? `(บรรจุ ${U.formatThaiDate(app.startDate)})` : ''}
                  ${app.positionStartDate ? ` • ดำรงตำแหน่งปัจจุบัน ${U.formatThaiDate(app.positionStartDate)}` : ''}<br>
                  <strong>ติดต่อ:</strong> โทร. ${esc(U.formatThaiPhone(app.phone))} • อีเมล: ${esc(app.email || '-')}<br>
                  ${app.awardCode === 'PC' ? `<strong>ผู้เสนอชื่อ:</strong> ${esc(app.nominatorType || '')} ${esc(app.nominatorName || '-')} (${esc(app.nominatorOrg || '')}) โทร. ${esc(U.formatThaiPhone(app.nominatorPhone))}<br>` : ''}
                  ${app.awardCode === 'JR' ? `<strong>ผู้บังคับบัญชาผู้รับรอง:</strong> ${esc(app.supervisorName || '-')} (${esc(app.supervisorPosition || '')}) โทร. ${esc(U.formatThaiPhone(app.supervisorPhone))}<br>` : ''}
                  ${app.staffReviewer ? `<strong>ผู้ตรวจสอบเอกสาร:</strong> ${esc(app.staffReviewer)}${app.staffNote ? ` • หมายเหตุ: ${esc(app.staffNote)}` : ''}` : ''}
                </div>
                <p style="margin:6px 0 0; font-size:0.85rem; white-space:pre-line;"><strong>สรุปความโดดเด่น:</strong> ${esc(app.summaryHighlight || '-')}</p>
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px; flex-shrink:0;">
              <button type="button" class="btn btn-primary btn-sm" id="btnEvalOpenFullCard">${U.icon('eye', 14)} เปิดการ์ดข้อมูลเต็ม</button>
              ${app.infographicUrl ? `<a href="${esc(app.infographicUrl)}" target="_blank" rel="noopener" class="btn btn-gold btn-sm">${U.icon('externalLink', 14)} เปิด Infographic 1 หน้า</a>` : ''}
              ${app.kp7Url ? `<a href="${esc(app.kp7Url)}" target="_blank" rel="noopener" class="btn btn-success btn-sm">${U.icon('externalLink', 14)} เปิด ก.พ.7 / รับรองงาน</a>` : ''}
              ${app.evidenceUrl ? `<a href="${esc(app.evidenceUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิด PDF หลักฐาน</a>` : ''}
              ${app.certFormUrl ? `<a href="${esc(app.certFormUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดแบบรับรอง</a>` : ''}
              ${app.extraUrl ? `<a href="${esc(app.extraUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} เปิดไฟล์เพิ่มเติม</a>` : ''}
              ${app.driveFolderUrl ? `<a href="${esc(app.driveFolderUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${U.icon('externalLink', 14)} โฟลเดอร์ Drive</a>` : ''}
            </div>
          </div>

          <p style="margin:0 0 10px; font-weight:700; color:var(--purple-900); font-size:0.93rem;">${esc(rubric.title)}</p>
          ${modeSwitcher}
          ${rubricHtml}

          <div class="tenure-result" id="evalLiveTotalBox" style="margin:16px 0;">
            <div>
              <strong>สรุปคะแนนที่ประเมินได้:</strong>
              <div id="evalTotalDisplay" class="tabular" style="font-size:1.2rem; font-weight:700;">-</div>
            </div>
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <label style="font-weight:700; font-size:0.9rem;">สรุปมติกรรมการ:</label>
              <select id="evalDecisionSelect" style="font-family:var(--font-main); padding:8px 12px; border-radius:8px; border:1.5px solid var(--border-strong); font-weight:700;">
                <option value="ผ่านเกณฑ์" ${(my?.decision || 'ผ่านเกณฑ์') === 'ผ่านเกณฑ์' ? 'selected' : ''}>ผ่านเกณฑ์การคัดเลือก</option>
                <option value="ไม่ผ่านเกณฑ์" ${my?.decision === 'ไม่ผ่านเกณฑ์' ? 'selected' : ''}>ไม่ผ่านเกณฑ์การคัดเลือก</option>
              </select>
            </div>
          </div>

          <div class="field" style="margin-bottom:${isRevision ? '14px' : '0'};">
            <label for="evalComment">ความเห็น / เหตุผลประกอบการพิจารณาของกรรมการ</label>
            <textarea id="evalComment" rows="2" placeholder="ระบุจุดเด่นหรือเหตุผลประกอบมติการคัดเลือก...">${esc(my?.comment || '')}</textarea>
          </div>

          ${isRevision ? `
            <div class="field">
              <label for="evalEditReason" style="color:var(--warn-ink);">เหตุผลการแก้ไขคะแนน (บังคับระบุเพื่อบันทึกประวัติตรวจสอบย้อนหลัง) <span class="req">*</span></label>
              <textarea id="evalEditReason" rows="2" placeholder="เช่น ตรวจสอบหลักฐานเกียรติบัตรเพิ่มเติมพบว่าครบถ้วนตามเกณฑ์ข้อ 5.1..." required></textarea>
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
          <button type="button" class="btn btn-primary" id="btnSaveEvaluation">${U.icon('checkCircle', 16)} ${isRevision ? 'ยืนยันบันทึกการแก้ไขคะแนน' : 'บันทึกผลการประเมิน'}</button>
        </div>
      `;

      window.App.openModal(html);

      document.querySelector('#btnEvalOpenFullCard')?.addEventListener('click', () => {
        openScoreDetailCardModal(app, root, false);
      });

      const recalc = () => {
        const totalEl = document.querySelector('#evalTotalDisplay');
        const boxEl = document.querySelector('#evalLiveTotalBox');
        const decEl = document.querySelector('#evalDecisionSelect');

        if (currentMode === 'passfail') {
          totalEl.textContent = isJR ? 'รางวัลอุบลเสมาจริยากร: พิจารณา ผ่านเกณฑ์ / ไม่ผ่านเกณฑ์ (ตามหนังสือรับรองหน้า 13)' : 'ประเมินแบบผ่านเกณฑ์ / ไม่ผ่านเกณฑ์';
          boxEl.className = 'tenure-result';
          return { total: 0, max: 0, scores: {}, domainScores: {} };
        }

        let total = 0;
        const scores = {};
        const domainScores = {};
        if (currentMode === 'detailed') {
          rubric.domains.forEach(dom => {
            let dSum = 0;
            dom.items.forEach(it => {
              const inp = document.querySelector(`[data-item-id="${it.id}"]`);
              let v = Number(inp?.value || 0);
              if (v > it.max) { v = it.max; if (inp) inp.value = v; }
              if (v < 0) { v = 0; if (inp) inp.value = 0; }
              scores[it.id] = v;
              dSum += v;
            });
            domainScores[dom.id] = dSum;
            total += dSum;
            const dEl = document.querySelector(`#domSum_${dom.id}`);
            if (dEl) dEl.textContent = `${dSum} / ${dom.maxScore} คะแนน`;
          });
        } else {
          rubric.domains.forEach(dom => {
            const inp = document.querySelector(`[data-domain-input="${dom.id}"]`);
            let v = Number(inp?.value || 0);
            if (v > dom.maxScore) { v = dom.maxScore; if (inp) inp.value = v; }
            if (v < 0) { v = 0; if (inp) inp.value = 0; }
            domainScores[dom.id] = v;
            total += v;
          });
        }

        const pct = Number(((total / rubric.maxTotal) * 100).toFixed(2));
        const pass = pct >= threshold;
        totalEl.textContent = `${total} / ${rubric.maxTotal} คะแนน (ร้อยละ ${pct}% — เกณฑ์ผ่าน ${threshold}%)`;
        boxEl.className = `tenure-result ${pass ? 'ok' : 'error'}`;
        decEl.value = pass ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
        return { total, max: rubric.maxTotal, scores, domainScores };
      };

      recalc();
      document.querySelectorAll('[data-item-id], [data-domain-input]').forEach(inp => inp.addEventListener('input', recalc));
      document.querySelectorAll('[data-emode]').forEach(btn => {
        btn.addEventListener('click', () => {
          currentMode = btn.getAttribute('data-emode');
          renderModalBody();
        });
      });

      document.querySelector('#btnSaveEvaluation')?.addEventListener('click', async () => {
        const calc = recalc();
        const decision = document.querySelector('#evalDecisionSelect').value;
        const comment = document.querySelector('#evalComment').value.trim();
        const editReason = isRevision ? (document.querySelector('#evalEditReason')?.value || '').trim() : '';

        if (isRevision && !editReason) {
          window.App.toast('กรุณาระบุ "เหตุผลการแก้ไขคะแนน" ทุกครั้งเพื่อบันทึกประวัติตรวจสอบย้อนหลัง', 'err');
          document.querySelector('#evalEditReason')?.focus();
          return;
        }
        if (currentMode === 'passfail' && decision === 'ไม่ผ่านเกณฑ์' && !comment) {
          window.App.toast('กรุณากรอกความเห็น/เหตุผลประกอบกรณีลงมติไม่ผ่านเกณฑ์', 'err');
          document.querySelector('#evalComment')?.focus();
          return;
        }

        const btn = document.querySelector('#btnSaveEvaluation');
        btn.disabled = true;
        btn.textContent = 'กำลังบันทึกคะแนน...';

        const r = await window.ApiClient.call('saveEvaluation', {
          appCode: app.appCode,
          evalMode: currentMode,
          scores: calc.scores,
          domainScores: calc.domainScores,
          totalScore: calc.total,
          maxScore: calc.max,
          decision,
          comment,
          editReason
        });
        if (r.ok) {
          window.App.closeModal();
          window.App.toast(isRevision ? `แก้ไขคะแนน ${app.appCode} และบันทึกประวัติย้อนหลังเรียบร้อยแล้ว` : `บันทึกผลประเมิน ${app.appCode} สำเร็จ`, 'ok');
          renderPortal(root, { forceNetwork: true });
        } else {
          window.App.toast(r.error, 'err');
          btn.disabled = false;
        }
      });
    };

    renderModalBody();
  }

  // ==========================================================================
  // 6. CONFIRMATIONS TAB (ตารางผู้ตอบรับ + ใบปะหน้าพัสดุแบบร้านค้าออนไลน์ + Excel ร้านค้า)
  // ==========================================================================
  function printPostalShippingLabels(confirmations) {
    const allPostal = (confirmations || []).filter(c =>
      String(c.attendanceType || '').includes('ไปรษณีย์') || String(c.shippingAddress || '').trim() !== ''
    );
    const isSample = allPostal.length === 0;
    const labels = isSample ? [
      {
        appCode: 'UBN69-RT-0001',
        awardName: 'รางวัลอุบลคุรุคุณากรราชธานี',
        confirmedFullName: 'นายตัวอย่าง ทดสอบระบบ',
        confirmedPosition: 'ครูชำนาญการพิเศษ',
        confirmedOrg: 'โรงเรียนตัวอย่างอุบลราชธานี',
        shippingAddress: 'โรงเรียนตัวอย่างอุบลราชธานี เลขที่ 123 หมู่ 4 ต.ในเมือง อ.เมืองอุบลราชธานี จ.อุบลราชธานี 34000',
        shippingPhone: '081-234-5678',
        phone: '081-234-5678',
        wantCertificate: 'ประสงค์รับเกียรติบัตร (100 บาท)',
        wantPlaque: 'ไม่รับโล่รางวัล',
        wantPlaqueBox: 'ประสงค์รับโล่รางวัลพร้อมกล่อง (1,200 บาท)'
      },
      {
        appCode: 'UBN69-KN-0002',
        awardName: 'รางวัลอุบลเสมาคุณูปการ',
        confirmedFullName: 'นางสาวใจดี มีคุณธรรม',
        confirmedPosition: 'ครู',
        confirmedOrg: 'โรงเรียนบ้านดอนกลาง',
        shippingAddress: '88/9 หมู่ 2 ถ.ชยางกูร ต.ขามใหญ่ อ.เมืองอุบลราชธานี จ.อุบลราชธานี 34000',
        shippingPhone: '089-876-5432',
        phone: '089-876-5432',
        wantCertificate: 'ประสงค์รับเกียรติบัตร (100 บาท)',
        wantPlaque: 'ประสงค์รับโล่รางวัล (1,000 บาท)',
        wantPlaqueBox: 'ไม่รับโล่รางวัลพร้อมกล่อง'
      }
    ] : allPostal;

    const logoUbnUrl = new URL('assets/logo-ubnpeo.png', window.location.href).href;
    const extractPostal5 = (addr) => {
      const m = String(addr || '').match(/(\d{5})\s*$/);
      if (m) return m[1].split('');
      const any5 = String(addr || '').match(/\b(\d{5})\b/);
      return any5 ? any5[1].split('') : ['', '', '', '', ''];
    };

    const pages = [];
    const cardArray = labels.map((c, idx) => {
      const hasCert = String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0;
      const hasPlaque = String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
      const hasBox = String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;
      const isFragile = hasPlaque || hasBox;
      const zipDigits = extractPostal5(c.shippingAddress);
      const phone = U.formatThaiPhone(c.shippingPhone || c.phone || '');
      return `
        <div class="label-card">
          <div class="lbl-top">
            <div class="lbl-brand">
              <img src="${logoUbnUrl}" alt="" onerror="this.style.display='none'">
              <div>
                <div class="lbl-org">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div>
                <div class="lbl-sub">รางวัลบุคลากรดีเด่น ประจำปี 2569 • งานวันครู ครั้งที่ 71</div>
              </div>
            </div>
            <div class="lbl-seq">
              <span class="seq-badge">ชิ้นที่ ${idx + 1}/${labels.length}</span>
              <span class="code-mini">${esc(c.appCode)}</span>
            </div>
          </div>
          <div class="lbl-from">
            <strong>ผู้ส่ง (FROM):</strong> กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี<br>
            เลขที่ 2 ถ.นครบาล ต.ในเมือง อ.เมืองอุบลราชธานี จ.อุบลราชธานี 34000 โทร. 045 959 660 ต่อ 105
          </div>
          <div class="lbl-to">
            <div class="to-tag">ผู้รับ (TO) ${isSample ? '<span class="sample-pill">ตัวอย่างรูปแบบ</span>' : ''}</div>
            <div class="to-name">${esc(c.confirmedFullName)}</div>
            <div class="to-addr">${esc(c.shippingAddress || `${c.confirmedOrg || ''}`)}</div>
            <div class="to-phone-row">
              <span class="to-phone">โทร. ${esc(phone)}</span>
              <div class="zip-boxes">${zipDigits.map(d => `<span class="zip-cell">${esc(d)}</span>`).join('')}</div>
            </div>
          </div>
          <div class="lbl-pack">
            <div class="pack-head">
              <span>รายการบรรจุ: <strong>${esc(c.awardName)}</strong></span>
              ${isFragile ? '<span class="fragile-pill">ระวังแตก! ห้ามโยน</span>' : ''}
            </div>
            <div class="pack-items">
              <span class="${hasCert ? 'pk-on' : 'pk-off'}">${hasCert ? '☑' : '☐'} เกียรติบัตร (1)</span>
              <span class="${hasPlaque ? 'pk-on' : 'pk-off'}">${hasPlaque ? '☑' : '☐'} โล่รางวัล (1)</span>
              <span class="${hasBox ? 'pk-on' : 'pk-off'}">${hasBox ? '☑' : '☐'} โล่รางวัลพร้อมกล่อง (1)</span>
            </div>
          </div>
        </div>
      `;
    });
    for (let i = 0; i < cardArray.length; i += 4) {
      pages.push(`<div class="a4-sheet">${cardArray.slice(i, i + 4).join('')}</div>`);
    }

    const win = window.open('', '_blank');
    if (!win) {
      window.App.toast('กรุณาอนุญาต Pop-up ของเบราว์เซอร์เพื่อเปิดหน้าพิมพ์ใบปะหน้าพัสดุ', 'err');
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>ใบปะหน้าพัสดุไปรษณีย์ — รางวัลบุคลากรดีเด่น ประจำปี 2569</title>
<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&family=Noto+Sans+Thai:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Google Sans','Noto Sans Thai',sans-serif; background: #F1EEF6; color: #1A1228; }
  .toolbar { position: sticky; top: 0; z-index: 10; background: #2D1063; color: #FFFFFF; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .toolbar button { background: #D4AF37; color: #1F0B47; border: none; padding: 9px 18px; border-radius: 8px; font-weight: 700; font-family: inherit; cursor: pointer; font-size: 0.92rem; }
  .a4-sheet { width: 196mm; min-height: 280mm; margin: 14px auto; background: #FFFFFF; padding: 3mm; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 136mm 136mm; gap: 4mm; page-break-after: always; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
  .a4-sheet:last-child { page-break-after: auto; }
  .label-card { border: 1.8px dashed #4C1D95; border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; background: #FFFFFF; overflow: hidden; }
  .lbl-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding-bottom: 6px; border-bottom: 2px solid #2D1063; }
  .lbl-brand { display: flex; align-items: center; gap: 7px; }
  .lbl-brand img { width: 30px; height: 30px; object-fit: contain; }
  .lbl-org { font-size: 11.5px; font-weight: 700; color: #2D1063; line-height: 1.2; }
  .lbl-sub { font-size: 9.5px; color: #5B5070; }
  .lbl-seq { text-align: right; flex-shrink: 0; }
  .seq-badge { display: inline-block; background: #2D1063; color: #FFFFFF; font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 4px; }
  .code-mini { display: block; font-size: 9.5px; font-weight: 700; color: #4C1D95; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .lbl-from { font-size: 10px; line-height: 1.42; color: #3A304D; background: #F7F4FC; border: 1px solid #E2D9F3; border-radius: 4px; padding: 5px 7px; margin: 6px 0; }
  .lbl-to { flex: 1; border: 1.8px solid #1A1228; border-radius: 5px; padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; }
  .to-tag { font-size: 10.5px; font-weight: 700; color: #2D1063; letter-spacing: 0.4px; margin-bottom: 4px; }
  .sample-pill { background: #FEF3C7; color: #92400E; padding: 1px 6px; border-radius: 4px; font-size: 9.5px; margin-left: 5px; }
  .to-name { font-size: 15.5px; font-weight: 700; color: #000000; line-height: 1.3; margin-bottom: 4px; }
  .to-addr { font-size: 12.5px; line-height: 1.48; color: #111111; flex: 1; }
  .to-phone-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 8px; padding-top: 6px; border-top: 1px dashed #B8AEC9; }
  .to-phone { font-size: 13.5px; font-weight: 700; color: #000000; font-variant-numeric: tabular-nums; }
  .zip-boxes { display: flex; gap: 3px; }
  .zip-cell { width: 20px; height: 24px; border: 1.6px solid #1A1228; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13.5px; font-variant-numeric: tabular-nums; background: #FAF7FF; }
  .lbl-pack { margin-top: 6px; padding-top: 5px; border-top: 1.5px solid #D5CBE6; font-size: 10px; }
  .pack-head { display: flex; justify-content: space-between; align-items: center; gap: 4px; margin-bottom: 4px; }
  .fragile-pill { border: 1.4px solid #B91C1C; color: #B91C1C; font-weight: 700; font-size: 9.5px; padding: 1px 5px; border-radius: 3px; }
  .pack-items { display: flex; gap: 8px; flex-wrap: wrap; }
  .pk-on { font-weight: 700; color: #1F0B47; }
  .pk-off { color: #9CA3AF; }
  @media print {
    body { background: #FFFFFF; }
    .toolbar { display: none !important; }
    .a4-sheet { margin: 0; box-shadow: none; width: auto; min-height: auto; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>ใบปะหน้าพัสดุไปรษณีย์ (4 ใบต่อหน้า A4 — ตัดตามเส้นประติดซอง/กล่องพัสดุได้ทันที)</strong>
      <div style="font-size:0.82rem; color:#E8DCFA;">${isSample ? 'ยังไม่มีผู้ตอบรับขอจัดส่งไปรษณีย์จริง — แสดงตัวอย่าง 2 ใบให้ตรวจสอบรูปแบบก่อนใช้งานจริงวันที่ 29 ธ.ค. 2569' : `จำนวนผู้ขอจัดส่งทางไปรษณีย์ทั้งหมด ${labels.length} ราย (${pages.length} หน้า A4)`}</div>
    </div>
    <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึก PDF (A4)</button>
  </div>
  ${pages.join('')}
</body>
</html>`);
    win.document.close();
  }

  /**
   * สร้างรูปภาพสรุปยอดตอบรับและค่าจัดทำรางวัล (รูปแบบสรุปยอดบัญชี) ณ เวลาที่กดบันทึก
   * สำหรับดาวน์โหลดเป็น PNG หรือคัดลอกวางส่งให้ผู้บริหารใน LINE ได้ทันที
   */
  async function generateConfirmAccountingCanvas(list, settings, nowDate) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }

    const loadImg = (src) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

    const [logoKsp, logoUbn, logoProv] = await Promise.all([
      loadImg('assets/logo-ksp.png'),
      loadImg('assets/logo-ubnpeo.png'),
      loadImg('assets/logo-ubon.png')
    ]);

    const certFeeShow = getEffectiveFee(settings.certFeeAmount, 100);
    const plaqueFeeShow = getEffectiveFee(settings.plaqueFeeAmount, 1000);
    const plaqueBoxFeeShow = getEffectiveFee(settings.plaqueBoxFeeAmount, 1200);
    const shipFeeShow = getEffectiveFee(settings.shippingFeeAmount, 100);

    let selfCount = 0, officeCount = 0, postalCount = 0;
    let certCount = 0, plaqueCount = 0, plaqueBoxCount = 0, slipCount = 0;
    let certSum = 0, plaqueSum = 0, plaqueBoxSum = 0, shipSum = 0, grandTotal = 0;

    const byAward = {};
    D.AWARDS.forEach(a => {
      byAward[a.code] = { code: a.code, name: a.name, count: 0, cert: 0, plaque: 0, plaqueBox: 0, total: 0 };
    });

    (list || []).forEach(c => {
      const att = String(c.attendanceType || '');
      const isPostal = att.includes('ไปรษณีย์') || Number(c.shippingFee || 0) > 0;
      const isOffice = att.includes('สำนักงานศึกษาธิการจังหวัด');
      if (isPostal) postalCount++;
      else if (isOffice) officeCount++;
      else selfCount++;

      const wantCert = String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0;
      const wantPlaque = String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
      const wantPlaqueBox = String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;

      const cf = Number(c.certFee || 0) > 0 ? Number(c.certFee) : (wantCert ? certFeeShow : 0);
      const pf = Number(c.plaqueFee || 0) > 0 ? Number(c.plaqueFee) : (wantPlaque ? plaqueFeeShow : 0);
      const pbf = Number(c.plaqueBoxFee || 0) > 0 ? Number(c.plaqueBoxFee) : (wantPlaqueBox ? plaqueBoxFeeShow : 0);
      const sf = Number(c.shippingFee || 0) > 0 ? Number(c.shippingFee) : (isPostal ? shipFeeShow : 0);
      const rowTotal = Number(c.totalAmount || c.plaqueAmount || 0) > 0
        ? Number(c.totalAmount || c.plaqueAmount)
        : (cf + pf + pbf + sf);

      if (wantCert) { certCount++; certSum += cf; }
      if (wantPlaque) { plaqueCount++; plaqueSum += pf; }
      if (wantPlaqueBox) { plaqueBoxCount++; plaqueBoxSum += pbf; }
      if (isPostal) { shipSum += sf; }
      if (String(c.slipUrl || '').trim()) slipCount++;
      grandTotal += rowTotal;

      const code = String(c.awardCode || '').trim().toUpperCase();
      if (byAward[code]) {
        byAward[code].count++;
        if (wantCert) byAward[code].cert++;
        if (wantPlaque) byAward[code].plaque++;
        if (wantPlaqueBox) byAward[code].plaqueBox++;
        byAward[code].total += rowTotal;
      }
    });

    const p2 = n => String(n).padStart(2, '0');
    const beYear = nowDate.getFullYear() + 543;
    const thaiMonth = U.THAI_MONTHS[nowDate.getMonth()] || '';
    const timeText = `${p2(nowDate.getHours())}:${p2(nowDate.getMinutes())}`;
    const fullTimestamp = `ข้อมูล ณ วันที่ ${nowDate.getDate()} ${thaiMonth} ${beYear} เวลา ${timeText} น.`;
    const shortTimestamp = `${p2(nowDate.getDate())}/${p2(nowDate.getMonth() + 1)}/${beYear} ${timeText} น.`;
    const fileStamp = `${beYear}-${p2(nowDate.getMonth() + 1)}-${p2(nowDate.getDate())}_${p2(nowDate.getHours())}${p2(nowDate.getMinutes())}`;

    const W = 1080;
    const H = 1480;
    const SCALE = 2; // ใช้สเกลจำนวนเต็ม 2x คมชัดระดับ Retina และไม่เพี้ยนบน iOS Safari
    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    // วาง "Noto Sans Thai" เป็นฟอนต์แรกเพื่อให้ iOS WebKit วัดความกว้างอักษรไทย+ตัวเลขตรงกัน 100%
    const FONT = '"Noto Sans Thai", "Google Sans", "Thonburi", "Tahoma", sans-serif';
    const fmtBaht = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtInt = (n) => Number(n || 0).toLocaleString('en-US');

    // บังคับ textAlign = 'left' เสมอ แล้วคำนวณพิกัดจัดกึ่งกลาง/ชิดขวาเองด้วย measureText
    // แก้บั๊ก iOS Safari ที่ textAlign='center'/'right' ทำข้อความภาษาไทยเคลื่อนออกขวา!
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const drawTextLeft = (text, x, y, maxW) => {
      const str = String(text == null ? '' : text);
      ctx.textAlign = 'left';
      if (maxW) ctx.fillText(str, x, y, maxW);
      else ctx.fillText(str, x, y);
    };
    const drawTextCenter = (text, cx, y, maxW) => {
      const str = String(text == null ? '' : text);
      ctx.textAlign = 'left';
      const measured = ctx.measureText(str).width;
      const w = maxW ? Math.min(measured, maxW) : measured;
      if (maxW && measured > maxW) ctx.fillText(str, cx - w / 2, y, maxW);
      else ctx.fillText(str, cx - w / 2, y);
      return w;
    };
    const drawTextRight = (text, rx, y, maxW) => {
      const str = String(text == null ? '' : text);
      ctx.textAlign = 'left';
      const measured = ctx.measureText(str).width;
      const w = maxW ? Math.min(measured, maxW) : measured;
      if (maxW && measured > maxW) ctx.fillText(str, rx - w, y, maxW);
      else ctx.fillText(str, rx - w, y);
      return w;
    };

    const roundRectPath = (x, y, w, h, r) => {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    };

    const fillRoundRect = (x, y, w, h, r, fill, stroke, lineWidth = 1.5) => {
      roundRectPath(x, y, w, h, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
    };

    // 1. พื้นหลังสีงาช้างสะอาดแบบเอกสารสรุปยอดบัญชีทางการ
    ctx.fillStyle = '#F9F7FC';
    ctx.fillRect(0, 0, W, H);

    // 2. แถบหัวรายงานสีม่วงวันครู + เส้นขอบทอง
    const headGrad = ctx.createLinearGradient(0, 0, W, 248);
    headGrad.addColorStop(0, '#1D0844');
    headGrad.addColorStop(0.55, '#331270');
    headGrad.addColorStop(1, '#4C1D95');
    ctx.fillStyle = headGrad;
    ctx.fillRect(0, 0, W, 248);

    // ลายแสงสีทองอ่อนมุมขวาบน
    const glow1 = ctx.createRadialGradient(W - 80, 40, 10, W - 80, 40, 260);
    glow1.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
    glow1.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, 248);

    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(0, 248, W, 6);

    // วาดโลโก้ 3 หน่วยงานด้านบน (คุรุสภา + ศธจ.อุบลราชธานี + จังหวัดอุบลราชธานี)
    const logos = [logoKsp, logoUbn, logoProv].filter(Boolean);
    if (logos.length) {
      const r = 27;
      const gap = 16;
      const totalW = logos.length * (r * 2) + (logos.length - 1) * gap;
      let startX = (W - totalW) / 2 + r;
      const cy = 48;
      logos.forEach(img => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(startX, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#F5E6B3';
        ctx.stroke();
        ctx.clip();
        const pad = 4;
        const maxD = (r - pad) * 2;
        const ratio = Math.min(maxD / img.width, maxD / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, startX - dw / 2, cy - dh / 2, dw, dh);
        ctx.restore();
        startX += r * 2 + gap;
      });
    }

    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = '#F5E6B3';
    drawTextCenter('สำนักงานเลขาธิการคุรุสภา ร่วมกับ สำนักงานศึกษาธิการจังหวัดอุบลราชธานี และจังหวัดอุบลราชธานี', W / 2, 102, W - 64);

    ctx.font = `700 32px ${FONT}`;
    ctx.fillStyle = '#FFFFFF';
    drawTextCenter('รายงานสรุปยอดตอบรับและค่าจัดทำรางวัล', W / 2, 144, W - 64);

    ctx.font = `500 18px ${FONT}`;
    ctx.fillStyle = '#E8DEF9';
    drawTextCenter('รางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา ประจำปี 2569  •  งานวันครู ครั้งที่ 71 พ.ศ. 2570', W / 2, 178, W - 64);

    // แถบวัน-เวลาที่บันทึก (Timestamp Pill สีทองเด่นชัดเจน)
    ctx.font = `700 18px ${FONT}`;
    const tsW = Math.min(640, Math.max(410, ctx.measureText(fullTimestamp).width + 56));
    fillRoundRect((W - tsW) / 2, 200, tsW, 34, 17, '#FDE68A', '#D4AF37', 1.5);
    ctx.fillStyle = '#1E0945';
    drawTextCenter(fullTimestamp, W / 2, 217, tsW - 24);

    // 3. กล่อง KPI สรุปยอดบัญชีหลัก (Hero Grand Total + 2 กล่องย่อย)
    const heroGrad = ctx.createLinearGradient(44, 276, 544, 444);
    heroGrad.addColorStop(0, '#260C58');
    heroGrad.addColorStop(1, '#441B91');
    fillRoundRect(44, 276, 500, 168, 16, heroGrad, '#D4AF37', 2.5);

    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = '#F5E6B3';
    drawTextLeft('ยอดบัญชีรับโอนค่าจัดทำรวมทั้งสิ้น', 72, 310, 444);

    ctx.font = `700 46px ${FONT}`;
    ctx.fillStyle = '#FDE047';
    drawTextLeft(`${fmtBaht(grandTotal)} บาท`, 72, 366, 444);

    fillRoundRect(72, 400, 444, 30, 8, 'rgba(255,255,255,0.12)', null);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = '#DCFCE7';
    drawTextLeft(`ผู้ตอบรับทั้งหมด ${fmtInt(list.length)} ราย   •   แนบสลิปชำระเงินแล้ว ${fmtInt(slipCount)} ราย`, 86, 415, 420);

    // กล่องขวาบน: ช่องทางการรับรางวัล
    fillRoundRect(564, 276, 472, 78, 14, '#FFFFFF', '#DDD3EF', 1.5);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = '#5D5173';
    drawTextLeft('แยกตามช่องทางการรับรางวัล', 588, 301, 430);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft(`งานวันครูฯ ${fmtInt(selfCount + officeCount)} ราย  •  จัดส่งไปรษณีย์ ${fmtInt(postalCount)} ราย`, 588, 333, 430);

    // กล่องขวาล่าง: ยอดจำนวนจัดทำส่งร้าน
    fillRoundRect(564, 366, 472, 78, 14, '#FFFFFF', '#DDD3EF', 1.5);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = '#5D5173';
    drawTextLeft('จำนวนรายการจัดทำรางวัลรวม (สำหรับสั่งร้าน)', 588, 391, 430);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = '#065F46';
    drawTextLeft(`เกียรติบัตร ${fmtInt(certCount)} ใบ  •  โล่ ${fmtInt(plaqueCount)} ชิ้น  •  โล่+กล่อง ${fmtInt(plaqueBoxCount)} ชิ้น`, 588, 423, 430);

    // 4. ส่วนที่ 1: ตารางสรุปยอดบัญชีแยกรายการ (Accounting Statement)
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(44, 474, 6, 26);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('1. ตารางสรุปยอดบัญชีแยกตามรายการจัดทำและค่าจัดส่ง', 60, 488, 960);

    const t1Y = 514;
    fillRoundRect(44, t1Y, 992, 302, 14, '#FFFFFF', '#D9CEF0', 1.5);

    // หัวตาราง 1
    ctx.save();
    roundRectPath(44, t1Y, 992, 302, 14);
    ctx.clip();

    ctx.fillStyle = '#F2ECFC';
    ctx.fillRect(44, t1Y, 992, 46);
    ctx.strokeStyle = '#DDD3EF';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(44, t1Y + 46); ctx.lineTo(1036, t1Y + 46); ctx.stroke();

    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('รายการ', 68, t1Y + 23);
    drawTextRight('อัตรา (บาท)', 575, t1Y + 23);
    drawTextRight('จำนวน', 770, t1Y + 23);
    drawTextRight('จำนวนเงิน (บาท)', 1012, t1Y + 23);

    const accRows = [
      { label: 'ค่าจัดทำเกียรติบัตร', rate: certFeeShow, qty: `${fmtInt(certCount)} ใบ`, amt: certSum },
      { label: 'ค่าจัดทำโล่รางวัล', rate: plaqueFeeShow, qty: `${fmtInt(plaqueCount)} ชิ้น`, amt: plaqueSum },
      { label: 'ค่าจัดทำโล่รางวัลพร้อมกล่อง', rate: plaqueBoxFeeShow, qty: `${fmtInt(plaqueBoxCount)} ชิ้น`, amt: plaqueBoxSum },
      { label: 'ค่าจัดส่งรางวัลทางไปรษณีย์', rate: shipFeeShow, qty: `${fmtInt(postalCount)} ราย`, amt: shipSum }
    ];

    accRows.forEach((row, idx) => {
      const ry = t1Y + 46 + idx * 48;
      ctx.fillStyle = idx % 2 === 1 ? '#FAF8FE' : '#FFFFFF';
      ctx.fillRect(44, ry, 992, 48);
      ctx.strokeStyle = '#EDE7F6';
      ctx.beginPath(); ctx.moveTo(44, ry + 48); ctx.lineTo(1036, ry + 48); ctx.stroke();

      const cyRow = ry + 24;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillStyle = '#1F1435';
      drawTextLeft(row.label, 68, cyRow, 410);

      ctx.font = `500 18px ${FONT}`;
      ctx.fillStyle = '#5D5173';
      drawTextRight(fmtInt(row.rate), 575, cyRow);

      ctx.font = `600 18px ${FONT}`;
      ctx.fillStyle = row.amt > 0 ? '#250C54' : '#8C81A0';
      drawTextRight(row.qty, 770, cyRow);

      ctx.font = `700 19px ${FONT}`;
      ctx.fillStyle = row.amt > 0 ? '#1F1435' : '#8C81A0';
      drawTextRight(fmtBaht(row.amt), 1012, cyRow);
    });

    // แถวรวมยอดบัญชี (Double-underline แบบงบบัญชี!)
    const t1TotY = t1Y + 46 + 4 * 48;
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(44, t1TotY, 992, 64);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(44, t1TotY); ctx.lineTo(1036, t1TotY); ctx.stroke();

    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('รวมยอดบัญชีรับโอนทั้งสิ้น', 68, t1TotY + 32);

    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = '#5D5173';
    drawTextRight(`${fmtInt(list.length)} ราย`, 770, t1TotY + 32);

    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = '#250C54';
    const totStr = `${fmtBaht(grandTotal)} บาท`;
    const totW = drawTextRight(totStr, 1012, t1TotY + 29, 230);

    // เส้นขีดคู่ใต้ยอดรวม (มาตรฐานทางบัญชี)
    ctx.strokeStyle = '#250C54';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1012 - totW, t1TotY + 48);
    ctx.lineTo(1012, t1TotY + 48);
    ctx.moveTo(1012 - totW, t1TotY + 53);
    ctx.lineTo(1012, t1TotY + 53);
    ctx.stroke();

    ctx.restore();
    // วาดขอบตาราง 1 ทับให้คม
    fillRoundRect(44, t1Y, 992, 302, 14, null, '#D4C7EC', 1.5);

    // 5. ส่วนที่ 2: ตารางสรุปแยกตามประเภทรางวัลทั้ง 5 ประเภท (ชื่อเต็มตามประกาศฯ)
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(44, 846, 6, 26);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('2. สรุปยอดตอบรับและยอดเงินแยกตามประเภทรางวัล (ครบทั้ง 5 รางวัล)', 60, 860, 960);

    const t2Y = 886;
    const t2H = 382;
    fillRoundRect(44, t2Y, 992, t2H, 14, '#FFFFFF', '#D9CEF0', 1.5);

    ctx.save();
    roundRectPath(44, t2Y, 992, t2H, 14);
    ctx.clip();

    ctx.fillStyle = '#F2ECFC';
    ctx.fillRect(44, t2Y, 992, 46);
    ctx.strokeStyle = '#DDD3EF';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(44, t2Y + 46); ctx.lineTo(1036, t2Y + 46); ctx.stroke();

    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('ประเภทรางวัล', 68, t2Y + 23);
    drawTextRight('ตอบรับ', 560, t2Y + 23);
    drawTextRight('เกียรติบัตร', 690, t2Y + 23);
    drawTextRight('โล่ / โล่+กล่อง', 845, t2Y + 23);
    drawTextRight('ยอดเงิน (บาท)', 1012, t2Y + 23);

    D.AWARDS.forEach((aw, idx) => {
      const row = byAward[aw.code];
      const ry = t2Y + 46 + idx * 54;
      ctx.fillStyle = idx % 2 === 1 ? '#FAF8FE' : '#FFFFFF';
      ctx.fillRect(44, ry, 992, 54);
      ctx.strokeStyle = '#EDE7F6';
      ctx.beginPath(); ctx.moveTo(44, ry + 54); ctx.lineTo(1036, ry + 54); ctx.stroke();

      const cyRow = ry + 27;
      const active = row.count > 0;
      ctx.font = `${active ? '700' : '500'} 18px ${FONT}`;
      ctx.fillStyle = active ? '#250C54' : '#7C7290';
      drawTextLeft(row.name, 68, cyRow, 410);

      ctx.font = `${active ? '700' : '500'} 18px ${FONT}`;
      ctx.fillStyle = active ? '#065F46' : '#958BA8';
      drawTextRight(`${fmtInt(row.count)} ราย`, 560, cyRow);

      ctx.fillStyle = active ? '#1F1435' : '#958BA8';
      drawTextRight(`${fmtInt(row.cert)} ใบ`, 690, cyRow);
      drawTextRight(`${fmtInt(row.plaque)} / ${fmtInt(row.plaqueBox)}`, 845, cyRow);

      ctx.font = `${active ? '700' : '500'} 19px ${FONT}`;
      ctx.fillStyle = active ? '#250C54' : '#958BA8';
      drawTextRight(fmtBaht(row.total), 1012, cyRow);
    });

    // แถวรวมท้ายตาราง 2
    const t2TotY = t2Y + 46 + 5 * 54;
    ctx.fillStyle = '#F3EEFC';
    ctx.fillRect(44, t2TotY, 992, 66);
    ctx.strokeStyle = '#4C1D95';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(44, t2TotY); ctx.lineTo(1036, t2TotY); ctx.stroke();

    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('รวมทั้งสิ้น 5 ประเภทรางวัล', 68, t2TotY + 33);

    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextRight(`${fmtInt(list.length)} ราย`, 560, t2TotY + 33);
    drawTextRight(`${fmtInt(certCount)} ใบ`, 690, t2TotY + 33);
    drawTextRight(`${fmtInt(plaqueCount)} / ${fmtInt(plaqueBoxCount)}`, 845, t2TotY + 33);
    ctx.font = `700 22px ${FONT}`;
    drawTextRight(fmtBaht(grandTotal), 1012, t2TotY + 33);

    ctx.restore();
    fillRoundRect(44, t2Y, 992, t2H, 14, null, '#D4C7EC', 1.5);

    // 6. กล่องข้อมูลบัญชีรับโอนและหน่วยงานผู้จัดทำด้านล่าง
    fillRoundRect(44, 1296, 992, 136, 14, '#FFFFFF', '#DDD3EF', 1.5);

    ctx.font = `700 17px ${FONT}`;
    ctx.fillStyle = '#250C54';
    drawTextLeft('บัญชีรับโอนค่าจัดทำรางวัล: นางสาว ตรงกมล บุตรโท  (พร้อมเพย์ xxx-xxx-6354  •  บัญชี 0200xxxx9757)', 68, 1330, 940);

    ctx.font = `500 16px ${FONT}`;
    ctx.fillStyle = '#4A3E63';
    drawTextLeft('จัดทำโดย: กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี  •  โทร. 045-959-660 ต่อ 105', 68, 1366, 720);

    ctx.fillStyle = '#6B5E82';
    drawTextLeft('กำหนดพิธีมอบรางวัล: วันเสาร์ที่ 16 มกราคม 2570 ณ โรงแรมสุนีย์แกรนด์ จังหวัดอุบลราชธานี', 68, 1400, 720);

    // ป้ายประทับเวลาด้านขวาล่าง
    fillRoundRect(806, 1356, 206, 56, 10, '#ECFDF3', '#86EFAC', 1.2);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = '#065F46';
    drawTextCenter('สรุปยอดอัตโนมัติจากระบบฯ', 909, 1375, 190);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = '#047857';
    drawTextCenter(shortTimestamp, 909, 1396, 190);

    // แถบม่วงปิดท้ายล่างสุด
    ctx.fillStyle = '#250C54';
    ctx.fillRect(0, H - 14, W, 14);

    return {
      canvas,
      dataUrl: canvas.toDataURL('image/png'),
      fileName: `สรุปยอดตอบรับรางวัลวันครู71_${fileStamp}.png`,
      fullTimestamp,
      summaryCaption: [
        `📊 รายงานสรุปยอดตอบรับการเข้ารับรางวัล งานวันครู ครั้งที่ 71`,
        `🕒 ${fullTimestamp}`,
        `✅ ผู้ตอบรับทั้งหมด: ${fmtInt(list.length)} ราย (งานวันครูฯ ${fmtInt(selfCount + officeCount)} / จัดส่งไปรษณีย์ ${fmtInt(postalCount)})`,
        `🏅 รายการจัดทำ: เกียรติบัตร ${fmtInt(certCount)} ใบ • โล่รางวัล ${fmtInt(plaqueCount)} ชิ้น • โล่พร้อมกล่อง ${fmtInt(plaqueBoxCount)} ชิ้น`,
        `💰 ยอดบัญชีรับโอนรวมทั้งสิ้น: ${fmtBaht(grandTotal)} บาท`
      ].join('\n')
    };
  }

  async function openConfirmationAccountingImageModal(list, settings) {
    const nowDate = new Date();
    const res = await generateConfirmAccountingCanvas(list, settings, nowDate);
    const html = `
      <div class="modal-header">
        <h3>${U.icon('image', 18)} ภาพสรุปยอดตอบรับและบัญชีรับโอน (พร้อมส่งให้ผู้บริหาร)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="background:#F3F0F8; text-align:center;">
        <div style="font-size:0.84rem; color:var(--ink-secondary); margin-bottom:10px; line-height:1.55;">
          <strong>${esc(res.fullTimestamp)}</strong><br>
          บนคอมพิวเตอร์กด <strong>บันทึกเป็นรูปภาพ</strong> หรือ <strong>คัดลอกรูปภาพ (Ctrl+V ส่ง LINE)</strong> • บนมือถือแตะค้างที่รูปภาพเพื่อ <strong>“บันทึกลงรูปภาพ”</strong> ได้ทันที
        </div>
        <div style="max-height:62vh; overflow:auto; border-radius:12px; border:1px solid var(--border-strong); background:#FFFFFF; padding:8px;">
          <img id="accountingSummaryImgPreview" src="${res.dataUrl}" alt="ภาพสรุปยอดตอบรับและบัญชีรับโอน" style="width:100%; max-width:560px; height:auto; display:block; margin:0 auto; border-radius:8px; box-shadow:0 4px 18px rgba(37,12,84,0.12);">
        </div>
      </div>
      <div class="modal-footer" style="flex-wrap:wrap; gap:8px;">
        <button type="button" class="btn btn-gold" id="btnDownloadAccPng">${U.icon('download', 16)} บันทึกเป็นรูปภาพ (.png)</button>
        <button type="button" class="btn btn-line-green" id="btnCopyAccPng">${U.icon('clipboard', 16)} คัดลอกรูปภาพ (วางส่ง LINE ได้เลย)</button>
        <button type="button" class="btn btn-secondary" id="btnCopyAccCaption">${U.icon('fileText', 15)} คัดลอกข้อความสรุป</button>
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิด</button>
      </div>
    `;
    window.App.openModal(html);

    document.querySelector('#btnDownloadAccPng')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = res.dataUrl;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.App.toast(`บันทึกรูปภาพ ${res.fileName} เรียบร้อยแล้ว!`, 'ok');
    });

    document.querySelector('#btnCopyAccPng')?.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
          throw new Error('เบราว์เซอร์ไม่รองรับการคัดลอกภาพโดยตรง');
        }
        const blob = await new Promise(resolve => res.canvas.toBlob(resolve, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        window.App.toast('คัดลอกรูปภาพแล้ว! เปิดแชท LINE แล้วกด Ctrl+V วางส่งให้ท่านศึกษาฯ ได้ทันทีครับ', 'ok');
      } catch (err) {
        window.App.toast('กรุณากดปุ่ม "บันทึกเป็นรูปภาพ (.png)" แล้วส่งไฟล์ภาพใน LINE แทนครับ', 'info');
      }
    });

    document.querySelector('#btnCopyAccCaption')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(res.summaryCaption);
        window.App.toast('คัดลอกข้อความสรุปยอดเรียบร้อยแล้ว!', 'ok');
      } catch (err) {
        window.prompt('คัดลอกข้อความสรุป:', res.summaryCaption);
      }
    });
  }

  function renderConfirmationsTab(host, root) {
    if (!canViewConfirmations(portalState.data?.user)) {
      host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) และผู้ที่ได้รับอนุญาตเท่านั้น</div></div>`;
      return;
    }
    const { confirmations, settings, applications } = portalState.data;
    const list = confirmations || [];
    const pg = paginate(list, portalState.pages.conf, 50);

    const isAdminUser = portalState.data.user?.role === 'admin';
    const confirmedSet = new Set(list.map(c => String(c.appCode || '').trim().toUpperCase()));
    const earlyAwards = String(settings.earlyConfirmAwardsV2 !== undefined && settings.earlyConfirmAwardsV2 !== '' ? settings.earlyConfirmAwardsV2 : 'RT,KN,PC,JR')
      .split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS');
    const isGlobalAnnouncedOpen = settings.announcementPublished === 'TRUE' && U.isAnnouncementDateReached(settings.announcementUnlockIso) && settings.confirmationOpen !== 'FALSE';
    const earlyEnabled = String(settings.earlyConfirmEnabled !== undefined && settings.earlyConfirmEnabled !== '' ? settings.earlyConfirmEnabled : 'TRUE').toUpperCase() !== 'FALSE';
    const earlyEmailAuto = String(settings.earlyConfirmEmailAutoSend || '').toUpperCase() === 'TRUE';
    const certEnabled = isGlobalAnnouncedOpen || String(settings.certOptionEnabled || '').toUpperCase() === 'TRUE';
    const earlyEligibleApps = (applications || []).filter(a =>
      earlyAwards.includes(String(a.awardCode || '').toUpperCase()) &&
      (a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || a.status === 'ผ่านการคัดเลือก')
    );
    const earlyConfirmedCount = earlyEligibleApps.filter(a => confirmedSet.has(String(a.appCode || '').toUpperCase())).length;
    const earlyUnconfirmedApps = earlyEligibleApps.filter(a => !confirmedSet.has(String(a.appCode || '').toUpperCase()));
    const earlyPendingEmailApps = earlyUnconfirmedApps.filter(a => !String(a.earlyConfirmEmailSentAt || '').trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(a.email || '').trim()));
    const brevoActive = String(settings.brevoEnabled || '').toUpperCase() === 'TRUE';
    const backupRelayCount = [1, 2, 3, 4].filter(i => /^https:\/\/script\.google\.com\//i.test(String(settings['emailRelayUrl' + i] || '').trim())).length;
    const altPipeReady = brevoActive || backupRelayCount > 0;
    const altPipeLabel = brevoActive && backupRelayCount > 0
      ? `Brevo + Gmail สำรอง ${backupRelayCount} บัญชี (พร้อมส่งสูงสุด ${300 + backupRelayCount * 100} ฉบับ/วัน)`
      : (backupRelayCount > 0
          ? `Gmail สำรอง ${backupRelayCount} บัญชี (พร้อมส่งฟรี +${backupRelayCount * 100} ฉบับ/วัน)`
          : (brevoActive ? 'Brevo API: พร้อมส่ง (ฟรี 300 ฉบับ/วัน)' : 'ยังไม่ได้ตั้งค่าท่อส่งสำรอง/Brevo (ตั้งค่าในแท็บตั้งค่าระบบ)'));
    const postalCount = list.filter(c => String(c.attendanceType || '').includes('ไปรษณีย์')).length;
    const selfCount = list.length - postalCount;
    const certCount = list.filter(c => String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0).length;
    const plaqueCount = list.filter(c => String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0).length;
    const plaqueBoxCount = list.filter(c => String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0).length;
    const psIncompleteList = list.filter(c => {
      const isPsRow = String(c.awardCode || '').trim().toUpperCase() === 'PS';
      const hasP = String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
      const hasPB = String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;
      return isPsRow && !hasP && !hasPB;
    });
    const totalRevenue = list.reduce((s, c) => s + Number(c.totalAmount || c.plaqueAmount || 0), 0);

    const certFeeShow = getEffectiveFee(settings.certFeeAmount, 100);
    const plaqueFeeShow = getEffectiveFee(settings.plaqueFeeAmount, 1000);
    const plaqueBoxFeeShow = getEffectiveFee(settings.plaqueBoxFeeAmount, 1200);
    const shipFeeShow = getEffectiveFee(settings.shippingFeeAmount, 100);

    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('calendar', 20)} รายชื่อผู้ตอบรับการเข้ารับรางวัล งานวันครู ครั้งที่ 71 (${list.length} รายการ)${!isAdminUser ? ' <span class="badge badge-gold" style="font-size:0.76rem;">สิทธิ์ดูข้อมูลและส่งออกรายงาน</span>' : ''}</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-line-green btn-sm" id="btnExportConfirmSummaryImg">${U.icon('image', 15)} บันทึกภาพสรุปยอดบัญชี (.png)</button>
            ${isAdminUser ? `<button type="button" class="btn btn-primary btn-sm" id="btnPreviewConfirmAsAdmin">${U.icon('eye', 15)} ทดลองใช้งานแบบตอบรับ (5 รางวัล)</button>` : ''}
            <button type="button" class="btn btn-gold btn-sm" id="btnPrintShippingLabels">${U.icon('printer', 15)} พิมพ์ใบปะหน้าพัสดุ (${postalCount} ราย)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportConfExcel">${U.icon('download', 15)} พิมพ์ Excel แยกชีตร้านค้า (.xlsx)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportConf">${U.icon('download', 15)} Export CSV รวม</button>
          </div>
        </div>

        <div class="summary-strip" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin-bottom:16px;">
          <div class="summary-cell"><span class="s-label">ตอบรับทั้งหมด</span><strong class="tabular">${list.length.toLocaleString()} ราย</strong></div>
          <div class="summary-cell"><span class="s-label">งานวันครูฯ / ไปรษณีย์</span><strong class="tabular">${selfCount} / ${postalCount}</strong></div>
          <div class="summary-cell"><span class="s-label">เกียรติบัตร (${certFeeShow} บ.)</span><strong class="tabular">${certCount} ใบ</strong></div>
          <div class="summary-cell"><span class="s-label">โล่ ${plaqueFeeShow.toLocaleString()} / โล่+กล่อง ${plaqueBoxFeeShow.toLocaleString()}</span><strong class="tabular">${plaqueCount} / ${plaqueBoxCount}</strong></div>
          <div class="summary-cell" style="background:var(--gold-50);"><span class="s-label">ยอดชำระรวมทั้งหมด</span><strong class="tabular" style="color:var(--purple-900);">${totalRevenue.toLocaleString()} บาท</strong></div>
        </div>

        <div class="notice ${settings.confirmationOpen !== 'FALSE' ? 'ok' : 'warn'}">
          ${U.icon('alertCircle', 18)}
          <div>
            สถานะเปิดรับตอบรับ: <strong>${isGlobalAnnouncedOpen ? 'เปิดรับตอบรับครบทั้ง 5 ประเภทรางวัลแล้ว (รวมรางวัลอุบลคุรุคุณากรเพชรเสมา) พร้อมตัวเลือกเกียรติบัตร โล่รางวัล และโล่รางวัลพร้อมกล่อง' : (earlyEnabled ? 'เปิดรอบตอบรับล่วงหน้าแล้ว 4 ประเภทรางวัล (รางวัลอุบลคุรุคุณากรราชธานี, รางวัลอุบลเสมาคุณูปการ, รางวัลอุบลเสมาปูชนียกร และรางวัลอุบลเสมาจริยากร) • รางวัลอุบลคุรุคุณากรเพชรเสมาเปิดตอบรับภายหลังประกาศผลภายในวันที่ 4 มกราคม 2570' : (settings.confirmationOpen !== 'FALSE' ? 'เปิดอัตโนมัติพร้อมประกาศผลภายในวันที่ 4 มกราคม 2570' : 'ปิดไว้ชั่วคราว'))}</strong> •
            อัตราค่าจัดทำที่เปิดสั่งจอง: ${certEnabled ? `เกียรติบัตร <strong>${certFeeShow.toLocaleString()} บาท</strong> | ` : '<strong>เฉพาะโล่รางวัลเกียรติยศ</strong> (ยอดเกียรติบัตรเดิมยังเก็บในบัญชีครบ) | '}โล่รางวัล <strong>${plaqueFeeShow.toLocaleString()} บาท</strong> | โล่รางวัลพร้อมกล่อง <strong>${plaqueBoxFeeShow.toLocaleString()} บาท</strong> | ค่าจัดส่งไปรษณีย์ <strong>${shipFeeShow.toLocaleString()} บาท</strong>
          </div>
        </div>

        ${earlyEnabled ? `
          <div style="margin-bottom:18px; padding:16px 18px; background:#ECFDF3; border:1.5px solid #86EFAC; border-radius:var(--radius-md);">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
              <div>
                <strong style="color:#065F46; font-size:0.98rem;">📣 ศูนย์ตอบรับล่วงหน้า 4 รางวัล (ยกเว้นรางวัลอุบลคุรุคุณากรเพชรเสมา) &amp; ลิงก์ส่งไลน์ส่วนตัวสำหรับท่านศึกษาฯ</strong>
                <div style="font-size:0.84rem; color:#047857; margin-top:3px;">
                  4 รางวัลที่ผ่านตรวจเอกสารแล้ว <strong>${earlyEligibleApps.length} ราย</strong> •
                  ตอบรับแล้ว <strong>${earlyConfirmedCount} ราย</strong> •
                  ยังไม่ตอบรับ <strong style="color:#B45309;">${earlyUnconfirmedApps.length} ราย</strong>
                  ${earlyEmailAuto ? ` (รอส่งอีเมลแจ้งผ่านท่อแยก <strong>${earlyPendingEmailApps.length} ราย</strong>)` : ' • <strong>ระงับส่งอีเมลแจ้งตอบรับชั่วคราว</strong> (ให้เช็คสถานะเองบนเว็บ หรือส่งลิงก์ตรง — เมลขอเอกสารเพิ่มเติมยังส่งปกติ 100%)'}
                </div>
              </div>
              <span class="badge ${earlyEmailAuto ? (altPipeReady ? 'badge-green' : 'badge-amber') : 'badge-amber'}">${esc(earlyEmailAuto ? altPipeLabel : 'ระงับส่งอีเมลเชิญตอบรับชั่วคราว (เช็คเว็บ / ส่งลิงก์ตรง)')}</span>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-gold btn-sm" id="btnCopyDirectorLineLink">
                ${U.icon('send', 15)} คัดลอกลิงก์ + ข้อความให้ท่านศึกษาฯ ส่งใน LINE ส่วนตัว
              </button>
              <button type="button" class="btn btn-primary btn-sm" id="btnCopyConfirmDirectUrl">
                ${U.icon('clipboard', 15)} คัดลอกเฉพาะลิงก์ตอบรับ (#confirm)
              </button>
              <button type="button" class="btn btn-line-green btn-sm" id="btnCopyEarlyBroadcast">
                ${U.icon('send', 15)} คัดลอกข้อความประชาสัมพันธ์ (LINE OA / กลุ่มไลน์)
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btnExportPendingEarlyCsv">
                ${U.icon('download', 15)} Export รายชื่อ 4 รางวัลที่ยังไม่ตอบรับ (${earlyUnconfirmedApps.length} ราย)
              </button>
              ${isAdminUser ? `
                <button type="button" class="btn btn-secondary btn-sm" id="btnSendEarlyConfirmBatch" ${(!earlyEmailAuto || earlyPendingEmailApps.length === 0) ? 'disabled' : ''}>
                  ${U.icon('send', 15)} ${earlyEmailAuto ? `ส่งอีเมลเชิญตอบรับย้อนหลัง (รอส่ง ${earlyPendingEmailApps.length} ราย / สูงสุด 50 รายต่อรอบ)` : 'ระงับส่งอีเมลเชิญตอบรับชั่วคราว (เปิดได้ที่ตั้งค่าระบบ)'}
                </button>
              ` : ''}
            </div>
          </div>
        ` : ''}
        ${isAdminUser && psIncompleteList.length > 0 ? `
          <div class="notice err" style="margin-bottom:14px; flex-direction:column; align-items:stretch; gap:10px; border-width:1.5px;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('alertCircle', 20)}
              <div>
                <strong>⚠️ พบผู้ได้รับรางวัลอุบลคุรุคุณากรเพชรเสมาจองเฉพาะเกียรติบัตร (ตอบรับไม่สมบูรณ์): ${psIncompleteList.length} ราย</strong><br>
                <span style="font-size:0.85rem;">กลุ่มนี้ตอบรับเข้ามาช่วงก่อนเปิดระบบล็อกโล่เพชรเสมา (${psIncompleteList.map(x => `${x.appCode} ${x.confirmedFullName}`).slice(0, 5).join(', ')}${psIncompleteList.length > 5 ? ` และอีก ${psIncompleteList.length - 5} ราย` : ''}) — แอดมินสามารถส่งอีเมลแจ้งว่า <strong>“ตอบรับไม่สำเร็จ กรุณาตอบรับใหม่”</strong> หรือกด <strong>“จัดการ”</strong> เพื่อแก้รายการและแนบสลิปเพิ่มแทนผู้สมัครได้ทันที</span>
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnFilterPsCertOnly">${U.icon('search', 14)} กรองดูเฉพาะกลุ่มนี้ (${psIncompleteList.length} ราย)</button>
              <button type="button" class="btn btn-danger btn-sm" id="btnEmailAllPsIncomplete">${U.icon('send', 14)} ส่งอีเมลแจ้ง “ตอบรับไม่สำเร็จ — ให้ตอบรับใหม่” ทั้งหมด (${psIncompleteList.length} ราย)</button>
            </div>
          </div>
        ` : ''}
        <!-- สลับมุมมอง: ตารางสรุปตอบรับ vs มุมมองเจ้าของบัญชี (ตรวจ Statement & สลิปหลายใบ) -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
          <div class="conf-view-switcher" role="tablist" aria-label="สลับมุมมองตารางตอบรับ">
            <button type="button" class="conf-view-btn ${portalState.confViewMode !== 'treasurer' ? 'active' : ''}" data-conf-view="standard">
              ${U.icon('table', 15)} ตารางสรุปการตอบรับ
            </button>
            <button type="button" class="conf-view-btn ${portalState.confViewMode === 'treasurer' ? 'active' : ''}" data-conf-view="treasurer">
              ${U.icon('shield', 15)} มุมมองเจ้าของบัญชี (ตรวจ Statement &amp; สลิปหลายใบ)
            </button>
          </div>
          <button type="button" class="btn btn-gold btn-sm" id="btnExportTreasurerCsv">${U.icon('download', 14)} Export CSV สำหรับเจ้าของบัญชี (แยก 1 แถวต่อ 1 สลิป)</button>
        </div>

        <!-- ฟิลเตอร์ค้นหาชื่อและกรองประเภทรางวัล (ยอดตอบรับรับรางวัล) -->
        <div class="filter-bar" style="margin-bottom:10px;">
          <input type="search" id="confSearchInput" value="${esc(portalState.confFilter.search)}" placeholder="ค้นหาชื่อ–สกุล, ชื่อเจ้าของบัญชีที่โอน, รหัสใบสมัคร, สถานศึกษา หรือเบอร์โทรศัพท์...">
          <select id="confAwardFilter">
            <option value="ALL" ${portalState.confFilter.award === 'ALL' ? 'selected' : ''}>ทุกประเภทรางวัล (5 ประเภท)</option>
            ${D.AWARDS.map(a => `<option value="${a.code}" ${portalState.confFilter.award === a.code ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
          </select>
          <select id="confItemFilter">
            <option value="ALL" ${(portalState.confFilter.itemType || 'ALL') === 'ALL' ? 'selected' : ''}>ทุกรายการที่จอง (เกียรติบัตร / โล่)</option>
            <option value="CERT" ${portalState.confFilter.itemType === 'CERT' ? 'selected' : ''}>เกียรติบัตร (100 บาท)</option>
            <option value="CERT_ONLY" ${portalState.confFilter.itemType === 'CERT_ONLY' ? 'selected' : ''}>เฉพาะเกียรติบัตรอย่างเดียว (ไม่รับโล่)</option>
            <option value="PLAQUE" ${portalState.confFilter.itemType === 'PLAQUE' ? 'selected' : ''}>โล่รางวัล (1,000 บาท)</option>
            <option value="PLAQUE_BOX" ${portalState.confFilter.itemType === 'PLAQUE_BOX' ? 'selected' : ''}>โล่รางวัลพร้อมกล่อง (1,200 บาท)</option>
            <option value="ANY_PLAQUE" ${portalState.confFilter.itemType === 'ANY_PLAQUE' ? 'selected' : ''}>รับโล่ทั้งหมด (เฉพาะโล่ + โล่พร้อมกล่อง)</option>
          </select>
          <select id="confChannelFilter">
            <option value="ALL" ${portalState.confFilter.channel === 'ALL' ? 'selected' : ''}>ทุกช่องทางการรับรางวัล</option>
            <option value="SELF" ${portalState.confFilter.channel === 'SELF' ? 'selected' : ''}>งานวันครู ครั้งที่ 71</option>
            <option value="POSTAL" ${portalState.confFilter.channel === 'POSTAL' ? 'selected' : ''}>จัดส่งทางไปรษณีย์</option>
          </select>
          <select id="confReconcileFilter">
            <option value="ALL" ${(portalState.confFilter.reconcile || 'ALL') === 'ALL' ? 'selected' : ''}>ทุกสถานะเทียบยอดสลิป</option>
            <option value="match" ${portalState.confFilter.reconcile === 'match' ? 'selected' : ''}>ตรงยอดครบถ้วน (กรอกชื่อบัญชีแล้ว)</option>
            <option value="short" ${portalState.confFilter.reconcile === 'short' ? 'selected' : ''}>โอนขาด (ต้องติดตาม)</option>
            <option value="over" ${portalState.confFilter.reconcile === 'over' ? 'selected' : ''}>โอนเกิน</option>
            <option value="multi" ${portalState.confFilter.reconcile === 'multi' ? 'selected' : ''}>โอนแยกหลายสลิป (2–5 ใบ)</option>
            <option value="missing" ${portalState.confFilter.reconcile === 'missing' ? 'selected' : ''}>ยังไม่พบสลิป</option>
          </select>
          <select id="confSortOrder">
            <option value="newest" ${portalState.confFilter.sort !== 'oldest' ? 'selected' : ''}>เรียง: ใหม่ที่สุด → เก่าที่สุด</option>
            <option value="oldest" ${portalState.confFilter.sort === 'oldest' ? 'selected' : ''}>เรียง: เก่าที่สุด → ใหม่ที่สุด</option>
          </select>
        </div>
        <div id="confFilterStatsBar" style="font-size:0.84rem; color:var(--ink-secondary); margin-bottom:10px;"></div>
        <div id="confTableHost"></div>
      </div>
    `;

    const paintConfirmationsTable = () => {
      const q = (host.querySelector('#confSearchInput')?.value || '').trim().toLowerCase();
      const aw = host.querySelector('#confAwardFilter')?.value || 'ALL';
      const itemF = host.querySelector('#confItemFilter')?.value || 'ALL';
      const ch = host.querySelector('#confChannelFilter')?.value || 'ALL';
      const recF = host.querySelector('#confReconcileFilter')?.value || 'ALL';
      const sort = host.querySelector('#confSortOrder')?.value || 'newest';
      portalState.confFilter = { search: q, award: aw, itemType: itemF, channel: ch, sort, reconcile: recF };

      const indexed = list.map((item, idx) => ({ item, idx, recon: computeConfirmationReconciliation(item) }));
      const filteredWrap = indexed.filter(({ item: c, recon }) => {
        if (aw !== 'ALL' && String(c.awardCode || '').toUpperCase() !== aw) return false;
        const hasCert = String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0;
        const hasPlaque = String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
        const hasPlaqueBox = String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;
        if (itemF === 'CERT' && !hasCert) return false;
        if (itemF === 'CERT_ONLY' && (!hasCert || hasPlaque || hasPlaqueBox)) return false;
        if (itemF === 'PLAQUE' && !hasPlaque) return false;
        if (itemF === 'PLAQUE_BOX' && !hasPlaqueBox) return false;
        if (itemF === 'ANY_PLAQUE' && (!hasPlaque && !hasPlaqueBox)) return false;
        const att = String(c.attendanceType || '');
        const isPost = att.includes('ไปรษณีย์');
        if (ch === 'POSTAL' && !isPost) return false;
        if (ch === 'SELF' && isPost) return false;
        if (recF === 'match' && recon.status !== 'match') return false;
        if (recF === 'short' && recon.status !== 'short') return false;
        if (recF === 'over' && recon.status !== 'over') return false;
        if (recF === 'missing' && recon.status !== 'missing') return false;
        if (recF === 'multi' && recon.slipCount < 2) return false;
        if (q) {
          const payerText = recon.slips.map(s => `${s.payerName || ''} ${s.bankName || ''} ${s.transferDate || ''} ${s.transferTime || ''}`).join(' ');
          const hay = `${c.appCode || ''} ${c.confirmedFullName || ''} ${c.confirmedPosition || ''} ${c.confirmedOrg || ''} ${c.phone || ''} ${c.shippingPhone || ''} ${c.awardName || ''} ${payerText}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const parseTs = (s) => {
        const str = String(s || '').trim().replace(' ', 'T');
        const t = Date.parse(str);
        return isNaN(t) ? 0 : t;
      };
      filteredWrap.sort((a, b) => {
        const ta = parseTs(a.item.confirmedAt || a.item.updatedAt);
        const tb = parseTs(b.item.confirmedAt || b.item.updatedAt);
        if (ta !== tb) return sort === 'oldest' ? (ta - tb) : (tb - ta);
        return sort === 'oldest' ? (a.idx - b.idx) : (b.idx - a.idx);
      });

      const filteredTotal = filteredWrap.reduce((s, w) => s + w.recon.booked, 0);
      const filteredSlipTotal = filteredWrap.reduce((s, w) => s + w.recon.slipSum, 0);
      const matchCnt = filteredWrap.filter(w => w.recon.status === 'match').length;
      const shortCnt = filteredWrap.filter(w => w.recon.status === 'short').length;
      const overCnt = filteredWrap.filter(w => w.recon.status === 'over').length;
      const multiCnt = filteredWrap.filter(w => w.recon.slipCount >= 2).length;

      const statsBar = host.querySelector('#confFilterStatsBar');
      const shortFilteredCodes = filteredWrap.filter(w => w.recon.status === 'short').map(w => w.item.appCode);
      const overFilteredCodes = filteredWrap.filter(w => w.recon.status === 'over').map(w => w.item.appCode);
      if (statsBar) {
        statsBar.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>แสดง <strong>${filteredWrap.length.toLocaleString()}</strong> จาก <strong>${list.length.toLocaleString()}</strong> รายการ • ยอดจองรวม: <strong class="tabular" style="color:var(--purple-900);">${filteredTotal.toLocaleString()} บาท</strong> • ยอดสลิปรวม: <strong class="tabular" style="color:#15803D;">${filteredSlipTotal.toLocaleString()} บาท</strong> • ตรงยอด <strong>${matchCnt}</strong> | โอนขาด <strong style="color:#B91C1C;">${shortCnt}</strong> | โอนเกิน <strong style="color:#92400E;">${overCnt}</strong> | แยกหลายสลิป <strong>${multiCnt}</strong></div>
            ${isAdminUser && (shortCnt > 0 || overCnt > 0) ? `
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                ${shortCnt > 0 ? `<button type="button" class="btn btn-danger btn-sm" id="btnBatchEmailShortfall" style="font-size:0.78rem; padding:5px 11px;">${U.icon('send', 13)} ส่งอีเมลแจ้ง “โอนขาด” ทั้งหมด (${shortCnt} ราย)</button>` : ''}
                ${overCnt > 0 ? `<button type="button" class="btn btn-gold btn-sm" id="btnBatchEmailOverpay" style="font-size:0.78rem; padding:5px 11px;">${U.icon('send', 13)} ส่งอีเมลแจ้ง “โอนเกิน” ทั้งหมด (${overCnt} ราย)</button>` : ''}
              </div>
            ` : ''}
          </div>
        `;
        statsBar.querySelector('#btnBatchEmailShortfall')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          if (!confirm(`ยืนยันส่งอีเมลแจ้งเตือน “ยอดโอนเงินไม่ครบ (โอนขาด)” ให้ผู้สมัครทั้ง ${shortFilteredCodes.length} รายที่แสดงอยู่ใช่หรือไม่?\n\nระบบจะระบุยอดจอง ยอดสลิป ยอดส่วนต่าง และวิธีแนบสลิปเพิ่มให้แต่ละคนอัตโนมัติ`)) return;
          btn.disabled = true;
          btn.textContent = 'กำลังส่งอีเมลแจ้งโอนขาด...';
          const r = await window.ApiClient.call('adminSendSlipMismatchEmail', { appCodes: shortFilteredCodes, mode: 'short' });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
            btn.disabled = false;
            btn.innerHTML = `${U.icon('send', 13)} ส่งอีเมลแจ้ง “โอนขาด” ทั้งหมด (${shortCnt} ราย)`;
            return;
          }
          const failNote = (r.failedList && r.failedList.length) ? ` (ไม่สำเร็จ ${r.failedList.length} ราย: ${r.failedList.slice(0, 3).join(', ')})` : '';
          window.App.toast(`ส่งอีเมลแจ้งโอนขาดสำเร็จ ${r.sentCount}/${r.totalTargets} ราย${failNote}`, 'ok');
          renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
        });
        statsBar.querySelector('#btnBatchEmailOverpay')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          if (!confirm(`ยืนยันส่งอีเมลแจ้งเตือน “ยอดโอนเงินเกิน (โอนเกิน)” ให้ผู้สมัครทั้ง ${overFilteredCodes.length} รายที่แสดงอยู่ใช่หรือไม่?\n\nระบบจะระบุยอดจอง ยอดสลิป และแนวทางแจ้งปรับยอดหรือขอรับเงินส่วนต่างคืนให้แต่ละคนอัตโนมัติ`)) return;
          btn.disabled = true;
          btn.textContent = 'กำลังส่งอีเมลแจ้งโอนเกิน...';
          const r = await window.ApiClient.call('adminSendSlipMismatchEmail', { appCodes: overFilteredCodes, mode: 'over' });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
            btn.disabled = false;
            btn.innerHTML = `${U.icon('send', 13)} ส่งอีเมลแจ้ง “โอนเกิน” ทั้งหมด (${overCnt} ราย)`;
            return;
          }
          const failNote = (r.failedList && r.failedList.length) ? ` (ไม่สำเร็จ ${r.failedList.length} ราย: ${r.failedList.slice(0, 3).join(', ')})` : '';
          window.App.toast(`ส่งอีเมลแจ้งโอนเกินสำเร็จ ${r.sentCount}/${r.totalTargets} ราย${failNote}`, 'ok');
          renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
        });
      }

      const pgConf = paginate(filteredWrap, portalState.pages.conf, 50);
      portalState.pages.conf = pgConf.page;
      const tblHost = host.querySelector('#confTableHost');
      if (!tblHost) return;

      const renderReconBadge = (recon) => {
        if (recon.status === 'missing') return '<span class="badge badge-red">ยังไม่พบสลิป</span>';
        if (recon.status === 'legacy') return `<span class="badge badge-purple">สลิปเดิม (${recon.booked.toLocaleString()} บ.)</span>`;
        if (recon.status === 'match') return '<span class="badge badge-green">✓ ตรงยอดครบถ้วน</span>';
        if (recon.status === 'short') return `<span class="badge badge-red">โอนขาด -${Math.abs(recon.diff).toLocaleString()} บาท</span>`;
        return `<span class="badge badge-amber">โอนเกิน +${recon.diff.toLocaleString()} บาท</span>`;
      };

      if (portalState.confViewMode === 'treasurer') {
        tblHost.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>รหัส / ผู้รับรางวัล</th>
                  <th style="text-align:right;">ยอดจอง (บาท)</th>
                  <th>รายการสลิปทั้งหมด (ชื่อเจ้าของบัญชีผู้โอน • ธนาคาร • วันที่–เวลา • ยอดเงิน)</th>
                  <th style="text-align:right;">รวมสลิป (บาท)</th>
                  <th>สถานะตรวจยอด Statement</th>
                  ${isAdminUser ? '<th style="text-align:center; white-space:nowrap; width:1%;">จัดการ</th>' : ''}
                </tr>
              </thead>
              <tbody>
                ${pgConf.slice.length ? pgConf.slice.map(({ item: c, recon }) => `
                  <tr>
                    <td>
                      <span class="code-chip">${esc(c.appCode)}</span>
                      <div style="font-weight:700; color:var(--purple-950); margin-top:4px;">${esc(c.confirmedFullName)}</div>
                      <div style="font-size:0.78rem; color:var(--ink-muted);">${esc(c.awardName)} • โทร. ${esc(U.formatThaiPhone(c.phone))}</div>
                    </td>
                    <td class="tabular" style="text-align:right; font-weight:700; color:var(--purple-900); white-space:nowrap;">${recon.booked.toLocaleString()}</td>
                    <td style="min-width:300px;">
                      ${recon.slips.length ? recon.slips.map((s, idx) => `
                        <div class="treasurer-slip-chip">
                          <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                            <strong>ใบที่ ${s.slipNo || (idx + 1)}: ${esc(s.payerName || '-')}</strong>
                            <strong class="tabular" style="color:var(--purple-900);">${Number(s.amount || 0).toLocaleString()} บาท</strong>
                          </div>
                          <div style="color:var(--ink-muted); display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:2px;">
                            <span>${esc(s.bankName || '-')} ${s.transferDate || s.transferTime ? `• ${esc(s.transferDate || '')} ${s.transferTime ? esc(s.transferTime) + ' น.' : ''}` : ''}</span>
                            ${s.url && !String(s.url).startsWith('#demo') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener" style="color:var(--purple-800); font-weight:700;">ดูสลิป ↗</a>` : ''}
                          </div>
                        </div>
                      `).join('') : '<span class="badge badge-red">ยังไม่พบไฟล์สลิป</span>'}
                    </td>
                    <td class="tabular" style="text-align:right; font-weight:800; color:${recon.status === 'match' ? '#15803D' : (recon.status === 'short' ? '#B91C1C' : 'var(--purple-950)')}; white-space:nowrap;">
                      ${recon.slipSum.toLocaleString()}
                      <div style="font-size:0.76rem; font-weight:500; color:var(--ink-muted);">(${recon.slipCount}/5 ใบ)</div>
                    </td>
                    <td>
                      ${renderReconBadge(recon)}
                      <div style="font-size:0.76rem; color:var(--ink-muted); margin-top:4px;">${U.formatThaiDateTime(c.updatedAt || c.confirmedAt)}</div>
                    </td>
                    ${isAdminUser ? `
                      <td style="text-align:center; white-space:nowrap;">
                        <div style="display:flex; flex-direction:column; gap:5px; align-items:stretch;">
                          <button type="button" class="btn btn-secondary btn-sm btn-table-action" data-adm-edit-conf="${esc(c.appCode)}">${U.icon('edit', 14)}<span>จัดการ</span></button>
                          ${(recon.status === 'short' || recon.status === 'over') ? `<button type="button" class="btn ${recon.status === 'short' ? 'btn-danger' : 'btn-gold'} btn-sm" data-adm-email-mismatch="${esc(c.appCode)}" data-mismatch-type="${recon.status}" data-mismatch-diff="${Math.abs(recon.diff)}" style="font-size:0.74rem; padding:4px 8px;">${U.icon('send', 12)} ${recon.status === 'short' ? 'แจ้งอีเมลโอนขาด' : 'แจ้งอีเมลโอนเกิน'}</button>` : ''}
                          ${(recon.status === 'short' && recon.slipCount === 1 && recon.booked > 0) ? `<button type="button" class="btn btn-line-green btn-sm" data-adm-quick-fix-amt="${esc(c.appCode)}" data-adm-quick-amt="${recon.booked}" style="font-size:0.74rem; padding:4px 8px;">✓ แก้ยอดสลิปเป็น ${recon.booked.toLocaleString()}</button>` : ''}
                          ${(String(c.awardCode || '').toUpperCase() === 'PS' && !String(c.wantPlaque || '').includes('ประสงค์รับ') && !String(c.wantPlaqueBox || '').includes('ประสงค์รับ') && !(Number(c.plaqueFee || 0) > 0) && !(Number(c.plaqueBoxFee || 0) > 0)) ? `<button type="button" class="btn btn-danger btn-sm" data-adm-email-ps-inc="${esc(c.appCode)}" style="font-size:0.75rem; padding:4px 8px;">${U.icon('send', 12)} แจ้งตอบรับใหม่</button>` : ''}
                        </div>
                      </td>
                    ` : ''}
                  </tr>
                `).join('') : `<tr><td colspan="${isAdminUser ? 6 : 5}" style="text-align:center; padding:28px; color:var(--ink-muted);">${list.length ? 'ไม่พบรายการตามเงื่อนไขที่กรอง' : 'ยังไม่มีผู้ตอบรับการเข้ารับรางวัล'}</td></tr>`}
              </tbody>
            </table>
          </div>
          ${renderPaginationBar(pgConf, 'conf')}
        `;
      } else {
        const appLookupMap = new Map((applications || []).map(a => [String(a.appCode || '').trim().toUpperCase(), a]));
        tblHost.innerHTML = `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>รหัสใบสมัคร</th><th>ประเภทรางวัล</th><th>ชื่อ–สกุล บนเกียรติบัตร/โล่</th><th>ข้อความสลักตำแหน่งดีเด่นบนโล่</th><th>สถานศึกษา / โทรศัพท์</th><th>รูปแบบรับรางวัล / ที่อยู่จัดส่ง</th><th>รายการที่เลือก &amp; ยอดโอน</th><th>สลิป &amp; เทียบยอด</th>${isAdminUser ? '<th style="text-align:center; white-space:nowrap; width:1%;">จัดการ</th>' : ''}</tr>
              </thead>
              <tbody>
                ${pgConf.slice.length ? pgConf.slice.map(({ item: c, recon }) => {
                  const amt = recon.booked;
                  const isPost = String(c.attendanceType || '').includes('ไปรษณีย์');
                  const isOff = String(c.attendanceType || '').includes('สำนักงานศึกษาธิการจังหวัด');
                  const linkedApp = appLookupMap.get(String(c.appCode || '').trim().toUpperCase()) || {};
                  const plaqueTitle = U.buildPlaqueTitleText(Object.assign({}, linkedApp, c));
                  return `
                    <tr>
                      <td><span class="code-chip">${esc(c.appCode)}</span></td>
                      <td><strong>${esc(c.awardName)}</strong></td>
                      <td><strong>${esc(c.confirmedFullName)}</strong><div style="font-size:0.8rem; color:var(--ink-muted);">${esc(c.confirmedPosition)}</div></td>
                      <td style="font-size:0.83rem;">
                        <strong style="color:var(--purple-900);">${esc(plaqueTitle)}</strong>
                        ${linkedApp.personnelType ? `<div style="font-size:0.78rem; color:var(--ink-muted); margin-top:2px;">${esc(linkedApp.personnelType)}${linkedApp.subCategory ? ' • ' + esc(U.formatSubCategoryLabel(linkedApp.subCategory)) : ''}</div>` : ''}
                      </td>
                      <td>${esc(c.confirmedOrg)}<div style="font-size:0.8rem; color:var(--ink-muted);">${esc(U.formatThaiPhone(c.phone))}</div></td>
                      <td>
                        <span class="badge ${isPost ? 'badge-indigo' : (isOff ? 'badge-purple' : 'badge-green')}">${esc(c.attendanceType)}</span>
                        ${c.proxyName ? `<div style="font-size:0.8rem; margin-top:3px;">ผู้เสนอชื่อมารับแทน: ${esc(c.proxyName)} (${esc(c.proxyPhone || '-')})</div>` : ''}
                        ${c.shippingAddress ? `<div style="font-size:0.8rem; margin-top:4px; color:var(--ink-secondary);"><strong>ที่อยู่จัดส่ง:</strong> ${esc(c.shippingAddress)}${c.shippingPhone ? ` • โทร. ${esc(c.shippingPhone)}` : ''}</div>` : ''}
                      </td>
                      <td style="font-size:0.83rem;">
                        <div>${esc(c.wantCertificate)}</div>
                        <div>${esc(c.wantPlaque)}</div>
                        ${c.wantPlaqueBox ? `<div>${esc(c.wantPlaqueBox)}</div>` : ''}
                        ${(String(c.awardCode || '').toUpperCase() === 'PS' && !String(c.wantPlaque || '').includes('ประสงค์รับ') && !String(c.wantPlaqueBox || '').includes('ประสงค์รับ') && !(Number(c.plaqueFee || 0) > 0) && !(Number(c.plaqueBoxFee || 0) > 0)) ? '<div style="margin-top:4px;"><span class="badge badge-red">⚠️ เพชรเสมาจองเฉพาะเกียรติบัตร (ไม่สมบูรณ์)</span></div>' : ''}
                        <div class="tabular" style="font-weight:700; color:var(--purple-900); margin-top:3px;">รวม ${amt.toLocaleString()} บาท <span style="font-weight:400; color:var(--ink-muted);">(${esc(c.payerType || 'ผู้ได้รับรางวัล')})</span></div>
                      </td>
                      <td class="tabular" style="font-size:0.82rem;">
                        <div style="margin-bottom:4px;">${renderReconBadge(recon)}</div>
                        ${recon.slips.length ? recon.slips.map((s, idx) => `
                          <div style="margin-top:2px;">
                            <a href="${esc(s.url || '#')}" target="_blank" rel="noopener" class="badge badge-gold" style="text-decoration:none;">สลิป #${s.slipNo || (idx + 1)} (${Number(s.amount || 0).toLocaleString()} บ.) ↗</a>
                          </div>
                        `).join('') : ''}
                        <div style="margin-top:4px; color:var(--ink-muted);">${U.formatThaiDateTime(c.confirmedAt)}</div>
                      </td>
                      ${isAdminUser ? `
                        <td style="text-align:center; white-space:nowrap;">
                          <div style="display:flex; flex-direction:column; gap:5px; align-items:stretch;">
                            <button type="button" class="btn btn-secondary btn-sm btn-table-action" data-adm-edit-conf="${esc(c.appCode)}">${U.icon('edit', 14)}<span>จัดการ</span></button>
                            ${(recon.status === 'short' || recon.status === 'over') ? `<button type="button" class="btn ${recon.status === 'short' ? 'btn-danger' : 'btn-gold'} btn-sm" data-adm-email-mismatch="${esc(c.appCode)}" data-mismatch-type="${recon.status}" data-mismatch-diff="${Math.abs(recon.diff)}" style="font-size:0.74rem; padding:4px 8px;">${U.icon('send', 12)} ${recon.status === 'short' ? 'แจ้งอีเมลโอนขาด' : 'แจ้งอีเมลโอนเกิน'}</button>` : ''}
                            ${(String(c.awardCode || '').toUpperCase() === 'PS' && !String(c.wantPlaque || '').includes('ประสงค์รับ') && !String(c.wantPlaqueBox || '').includes('ประสงค์รับ') && !(Number(c.plaqueFee || 0) > 0) && !(Number(c.plaqueBoxFee || 0) > 0)) ? `<button type="button" class="btn btn-danger btn-sm" data-adm-email-ps-inc="${esc(c.appCode)}" style="font-size:0.75rem; padding:4px 8px;">${U.icon('send', 12)} แจ้งตอบรับใหม่</button>` : ''}
                          </div>
                        </td>
                      ` : ''}
                    </tr>
                  `;
                }).join('') : `<tr><td colspan="${isAdminUser ? 9 : 8}" style="text-align:center; padding:28px; color:var(--ink-muted);">${list.length ? 'ไม่พบรายชื่อผู้ตอบรับตามเงื่อนไขที่ค้นหา/กรอง' : 'ยังไม่มีผู้ตอบรับการเข้ารับรางวัล'}</td></tr>`}
              </tbody>
            </table>
          </div>
          ${renderPaginationBar(pgConf, 'conf')}
        `;
      }
      U.enableAllTableDragPan(tblHost);
      tblHost.querySelectorAll('[data-adm-edit-conf]').forEach(b => {
        b.addEventListener('click', () => {
          const code = b.getAttribute('data-adm-edit-conf');
          const found = list.find(x => String(x.appCode || '').toUpperCase() === String(code || '').toUpperCase());
          if (found) openAdminEditConfirmationModal(found, root || host.closest('main') || document.getElementById('appRoot'));
        });
      });
      tblHost.querySelectorAll('[data-adm-quick-fix-amt]').forEach(b => {
        b.addEventListener('click', async () => {
          const code = b.getAttribute('data-adm-quick-fix-amt');
          const targetAmt = Number(b.getAttribute('data-adm-quick-amt') || 0);
          const found = list.find(x => String(x.appCode || '').toUpperCase() === String(code || '').toUpperCase());
          if (!targetAmt || !confirm(`ยืนยันว่าตรวจภาพสลิปของ ${found?.confirmedFullName || code} (${code}) แล้วว่าโอนจริง ${targetAmt.toLocaleString()} บาท และต้องการปรับยอดสลิป #1 เป็น ${targetAmt.toLocaleString()} บาท ใช่หรือไม่?`)) return;
          b.disabled = true;
          b.textContent = 'กำลังปรับยอด...';
          const r = await window.ApiClient.call('adminUpdateConfirmationSlipAmount', {
            appCode: code,
            slipIndex: 0,
            amount: targetAmt,
            reason: 'แอดมินตรวจภาพสลิปจริงแล้วตรงตามยอดจอง (ผู้สมัครลืมแก้ตัวเลขในช่องยอดเงิน)'
          });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ปรับยอดสลิปไม่สำเร็จ', 'err');
            b.disabled = false;
            b.textContent = `✓ แก้ยอดสลิปเป็น ${targetAmt.toLocaleString()}`;
            return;
          }
          window.App.toast(`ปรับยอดสลิป #1 ของ ${code} เป็น ${targetAmt.toLocaleString()} บาท (ตรงยอดครบถ้วน) เรียบร้อยแล้ว`, 'ok');
          renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
        });
      });
      tblHost.querySelectorAll('[data-adm-email-mismatch]').forEach(b => {
        b.addEventListener('click', async () => {
          const code = b.getAttribute('data-adm-email-mismatch');
          const mType = b.getAttribute('data-mismatch-type');
          const mDiff = Number(b.getAttribute('data-mismatch-diff') || 0);
          const found = list.find(x => String(x.appCode || '').toUpperCase() === String(code || '').toUpperCase());
          const linked = (applications || []).find(a => String(a.appCode || '').toUpperCase() === String(code || '').toUpperCase());
          const emailShow = linked?.email ? `\nอีเมลปลายทาง: ${linked.email}` : '\n(ระบบจะดึงอีเมลจากใบสมัครให้อัตโนมัติ)';
          const typeLabel = mType === 'short' ? `โอนขาด -${mDiff.toLocaleString()} บาท` : `โอนเกิน +${mDiff.toLocaleString()} บาท`;
          if (!confirm(`ยืนยันส่งอีเมลแจ้ง “${typeLabel}” ถึง ${found?.confirmedFullName || code} (${code}) ใช่หรือไม่?${emailShow}`)) return;
          const oldHtml = b.innerHTML;
          b.disabled = true;
          b.textContent = 'กำลังส่ง...';
          const r = await window.ApiClient.call('adminSendSlipMismatchEmail', { appCode: code, mode: mType });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
            b.disabled = false;
            b.innerHTML = oldHtml;
            return;
          }
          window.App.toast(`ส่งอีเมลแจ้ง (${typeLabel}) เรียบร้อยแล้ว (${(r.sentDetails || []).join(', ')})`, 'ok');
          renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
        });
      });
      tblHost.querySelectorAll('[data-adm-email-ps-inc]').forEach(b => {
        b.addEventListener('click', async () => {
          const code = b.getAttribute('data-adm-email-ps-inc');
          const found = list.find(x => String(x.appCode || '').toUpperCase() === String(code || '').toUpperCase());
          if (!confirm(`ยืนยันส่งอีเมลแจ้ง ${found?.confirmedFullName || code} (${code}) ว่า “ตอบรับรางวัลเพชรเสมาไม่สำเร็จ กรุณาดำเนินการตอบรับใหม่โดยเลือกโล่รางวัล” ใช่หรือไม่?`)) return;
          b.disabled = true;
          b.textContent = 'กำลังส่ง...';
          const r = await window.ApiClient.call('adminSendPsIncompleteConfirmEmail', { appCode: code });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
            b.disabled = false;
            b.innerHTML = `${U.icon('send', 12)} แจ้งตอบรับใหม่`;
            return;
          }
          window.App.toast(`ส่งอีเมลแจ้งให้ตอบรับใหม่เรียบร้อยแล้ว (${(r.sentDetails || []).join(', ')})`, 'ok');
          renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
        });
      });
      tblHost.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.conf = Number(b.getAttribute('data-pg').split('|')[1]);
          paintConfirmationsTable();
        });
      });
    };

    paintConfirmationsTable();
    host.querySelectorAll('[data-conf-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        portalState.confViewMode = btn.getAttribute('data-conf-view');
        host.querySelectorAll('[data-conf-view]').forEach(b => b.classList.toggle('active', b === btn));
        paintConfirmationsTable();
      });
    });
    host.querySelector('#confSearchInput')?.addEventListener('input', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });
    host.querySelector('#confAwardFilter')?.addEventListener('change', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });
    host.querySelector('#confItemFilter')?.addEventListener('change', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });
    host.querySelector('#confChannelFilter')?.addEventListener('change', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });
    host.querySelector('#confReconcileFilter')?.addEventListener('change', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });
    host.querySelector('#confSortOrder')?.addEventListener('change', () => { portalState.pages.conf = 1; paintConfirmationsTable(); });

    host.querySelector('#btnFilterPsCertOnly')?.addEventListener('click', () => {
      const awEl = host.querySelector('#confAwardFilter');
      const itEl = host.querySelector('#confItemFilter');
      if (awEl) awEl.value = 'PS';
      if (itEl) itEl.value = 'CERT_ONLY';
      portalState.pages.conf = 1;
      paintConfirmationsTable();
    });

    host.querySelector('#btnEmailAllPsIncomplete')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (!confirm(`ยืนยันส่งอีเมลแจ้งผู้ได้รับรางวัลเพชรเสมาที่จองเฉพาะเกียรติบัตรทั้งหมด ${psIncompleteList.length} ราย ว่า “ตอบรับไม่สำเร็จ กรุณาดำเนินการตอบรับใหม่โดยเลือกโล่รางวัล” ใช่หรือไม่?`)) return;
      btn.disabled = true;
      btn.textContent = 'กำลังส่งอีเมลแจ้ง...';
      const r = await window.ApiClient.call('adminSendPsIncompleteConfirmEmail', { appCode: 'ALL_PS_CERT_ONLY' });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('send', 14)} ส่งอีเมลแจ้ง “ตอบรับไม่สำเร็จ — ให้ตอบรับใหม่” ทั้งหมด (${psIncompleteList.length} ราย)`;
        return;
      }
      const failNote = (r.failedList && r.failedList.length) ? ` (ไม่สำเร็จ ${r.failedList.length} ราย: ${r.failedList.join(', ')})` : '';
      window.App.toast(`ส่งอีเมลแจ้งให้ตอบรับใหม่สำเร็จ ${r.sentCount}/${r.totalTargets} ราย${failNote}`, 'ok');
      renderPortal(root || host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
    });

    host.querySelector('#btnExportTreasurerCsv')?.addEventListener('click', () => {
      const headers = ['รหัสใบสมัคร', 'ชื่อผู้รับรางวัล', 'ประเภทรางวัล', 'ยอดจองรวม (บาท)', 'จำนวนสลิป', 'ใบที่', 'ชื่อเจ้าของบัญชีผู้โอน', 'ธนาคาร', 'วันที่โอน', 'เวลาโอน', 'ยอดในสลิป (บาท)', 'รวมยอดสลิปทั้งหมด (บาท)', 'ผลต่าง (บาท)', 'สถานะเทียบยอด', 'ลิงก์สลิป'];
      const rows = [];
      list.forEach(c => {
        const recon = computeConfirmationReconciliation(c);
        const stText = recon.status === 'match' ? 'ตรงยอดครบถ้วน' : (recon.status === 'short' ? 'โอนขาด' : (recon.status === 'over' ? 'โอนเกิน' : (recon.status === 'legacy' ? 'สลิปเดิมในระบบ' : 'ยังไม่พบสลิป')));
        if (!recon.slips.length) {
          rows.push([c.appCode, c.confirmedFullName, c.awardName, recon.booked, 0, '-', '-', '-', '-', '-', 0, 0, -recon.booked, stText, '']);
        } else {
          recon.slips.forEach((s, idx) => {
            rows.push([
              c.appCode, c.confirmedFullName, c.awardName, recon.booked, recon.slipCount,
              s.slipNo || (idx + 1), s.payerName || '-', s.bankName || '-', s.transferDate || '', s.transferTime || '',
              Number(s.amount || 0), recon.slipSum, recon.diff, stText, s.url || ''
            ]);
          });
        }
      });
      U.exportToCsv('บัญชีตรวจStatement_สลิปหลายใบ_วันครู71.csv', headers, rows);
    });

    host.querySelector('#btnExportConfirmSummaryImg')?.addEventListener('click', () => {
      openConfirmationAccountingImageModal(list, settings);
    });

    host.querySelector('#btnPreviewConfirmAsAdmin')?.addEventListener('click', () => {
      window.App.navigate('confirm', { preview: '1' });
    });

    host.querySelector('#btnPrintShippingLabels')?.addEventListener('click', () => {
      printPostalShippingLabels(list);
    });

    host.querySelector('#btnExportConfExcel')?.addEventListener('click', () => {
      window.ExcelHelper.exportConfirmationsExcel(list, applications);
    });

    host.querySelector('#btnSendEarlyConfirmBatch')?.addEventListener('click', async () => {
      if (!earlyEmailAuto) {
        window.App.toast('ขณะนี้ระงับการส่งอีเมลเชิญตอบรับล่วงหน้าไว้ชั่วคราว (เปิดได้ที่แท็บตั้งค่าระบบ)', 'info');
        return;
      }
      const btn = host.querySelector('#btnSendEarlyConfirmBatch');
      if (!confirm(`ยืนยันส่งอีเมลเชิญตอบรับล่วงหน้าให้ผู้ผ่านคุณสมบัติ 4 รางวัลที่ยังไม่ตอบรับ (สูงสุด 50 รายในรอบนี้) ใช่หรือไม่?`)) return;
      btn.disabled = true;
      btn.innerHTML = 'กำลังทยอยส่งอีเมล...';
      const r = await window.ApiClient.call('adminSendEarlyConfirmBatch', { batchLimit: 50 });
      if (!r.ok) {
        window.App.toast(r.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('send', 15)} ส่งอีเมลเชิญตอบรับย้อนหลัง`;
        return;
      }
      window.App.toast(`ส่งอีเมลสำเร็จ ${r.sentCount} ราย${r.failedCount ? ` (ไม่สำเร็จ ${r.failedCount} ราย)` : ''}${r.remainingCount ? ` • คงเหลืออีก ${r.remainingCount} ราย` : ' • ส่งครบทุกรายแล้ว!'}`, r.sentCount > 0 ? 'ok' : 'info');
      renderPortal(host.closest('main') || document.getElementById('appRoot'), { forceNetwork: true });
    });

    host.querySelector('#btnCopyDirectorLineLink')?.addEventListener('click', async () => {
      const directorMsg =
        `🏅✨ เชิญกรอกแบบตอบรับการเข้ารับรางวัล งานวันครู ครั้งที่ 71 พ.ศ. 2570 (จังหวัดอุบลราชธานี) ✨🏅\n\n` +
        `สำหรับผู้สมัครที่ผ่านการตรวจสอบเอกสารแล้วทั้ง 4 รางวัล:\n` +
        `• รางวัลอุบลคุรุคุณากรราชธานี\n` +
        `• รางวัลอุบลเสมาคุณูปการ\n` +
        `• รางวัลอุบลเสมาปูชนียกร\n` +
        `• รางวัลอุบลเสมาจริยากร\n\n` +
        `👉 กดลิงก์ทำแบบตอบรับได้ที่นี่เลยครับ:\n` +
        `https://ubnpeo-award.github.io/award2569/#confirm\n\n` +
        `✅ วิธีเข้าใช้งานง่ายมาก: กรอกเพียง “เลขประจำตัวประชาชน 13 หลัก” ก็เข้าทำแบบตอบรับได้ทันที (ไม่ต้องจำรหัสใบสมัครครับ)\n` +
        `🏆 รายการที่เปิดสั่งจอง: โล่รางวัล (1,000 บาท) หรือ โล่รางวัลพร้อมกล่อง (1,200 บาท)\n` +
        `🛡️ กรณีไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ ศธจ.อุบลราชธานีคืนค่าใช้จ่ายเต็มจำนวน 100%\n` +
        `🔒 หมายเหตุ: รางวัลอุบลคุรุคุณากรเพชรเสมา เปิดให้ตอบรับภายหลังประกาศผลอย่างเป็นทางการภายในวันที่ 4 มกราคม 2570\n` +
        `☎️ สอบถามเพิ่มเติม: กลุ่มบริหารงานบุคคล ศธจ.อุบลราชธานี โทร. 045-959-660 ต่อ 105 หรือ LINE OA @695mmoke`;
      try {
        await navigator.clipboard.writeText(directorMsg);
        window.App.toast('คัดลอกลิงก์ + ข้อความสำหรับท่านศึกษาฯ ส่งใน LINE ส่วนตัวเรียบร้อยแล้ว!', 'ok');
      } catch (err) {
        window.prompt('คัดลอกข้อความสำหรับท่านศึกษาฯ ส่งใน LINE:', directorMsg);
      }
    });

    host.querySelector('#btnCopyConfirmDirectUrl')?.addEventListener('click', async () => {
      const directUrl = 'https://ubnpeo-award.github.io/award2569/#confirm';
      try {
        await navigator.clipboard.writeText(directUrl);
        window.App.toast('คัดลอกลิงก์ https://ubnpeo-award.github.io/award2569/#confirm แล้ว!', 'ok');
      } catch (err) {
        window.prompt('คัดลอกลิงก์แบบตอบรับ:', directUrl);
      }
    });

    host.querySelector('#btnCopyEarlyBroadcast')?.addEventListener('click', async () => {
      const msg =
        `📣✨ แจ้งด่วน! เปิดตอบรับการเข้ารับรางวัลล่วงหน้าแล้ววันนี้ ✨📣\n` +
        `สำหรับผู้สมัคร 4 รางวัล ที่เจ้าหน้าที่ตรวจสอบคุณสมบัติและเอกสารผ่านแล้ว:\n` +
        `🏅 รางวัลอุบลคุรุคุณากรราชธานี\n` +
        `🏅 รางวัลอุบลเสมาคุณูปการ\n` +
        `🏅 รางวัลอุบลเสมาปูชนียกร\n` +
        `🏅 รางวัลอุบลเสมาจริยากร\n\n` +
        `✅ เช็คสถานะผ่านหน้าเว็บหรือ LINE OA @695mmoke (พิมพ์รหัสใบสมัคร / เลข 13 หลัก / ชื่อ–นามสกุล)\n` +
        `✅ หรือกดเข้าทำแบบตอบรับได้ทันที (กรอกแค่เลข 13 หลักก็ได้):\n` +
        `👉 https://ubnpeo-award.github.io/award2569/#confirm\n\n` +
        `📌 รายการโล่รางวัล: โล่รางวัล 1,000 บาท | โล่รางวัลพร้อมกล่อง 1,200 บาท\n` +
        `(กรณีไม่ผ่านการพิจารณาจากคณะกรรมการ คืนค่าใช้จ่ายเต็มจำนวน 100%)\n` +
        `🔒 ส่วนรางวัลอุบลคุรุคุณากรเพชรเสมา เปิดให้ตอบรับภายหลังประกาศผลอย่างเป็นทางการภายในวันที่ 4 มกราคม 2570\n` +
        `☎️ กลุ่มบริหารงานบุคคล ศธจ.อุบลราชธานี โทร. 045-959-660 ต่อ 105 💜💛`;
      try {
        await navigator.clipboard.writeText(msg);
        window.App.toast('คัดลอกข้อความประชาสัมพันธ์ (LINE OA / กลุ่มไลน์) เรียบร้อยแล้ว!', 'ok');
      } catch (err) {
        window.prompt('คัดลอกข้อความนี้ไปวางใน LINE OA / กลุ่มไลน์:', msg);
      }
    });

    host.querySelector('#btnExportPendingEarlyCsv')?.addEventListener('click', () => {
      const headers = ['ลำดับ', 'รหัสใบสมัคร', 'ประเภทรางวัล', 'ชื่อ-สกุล', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'สังกัด', 'เบอร์โทรศัพท์', 'อีเมล', 'สถานะปัจจุบัน', 'แจ้งอีเมลล่าสุด'];
      const rows = earlyUnconfirmedApps.map((a, idx) => [
        idx + 1, a.appCode, a.awardName, a.fullName, a.position, a.schoolOrOrg, a.agency, a.phone || '', a.email || '', a.status, a.earlyConfirmEmailSentAt || 'ยังไม่เคยส่ง'
      ]);
      U.exportToCsv('รายชื่อ4รางวัลผ่านคุณสมบัติ_ยังไม่ตอบรับล่วงหน้า_2569.csv', headers, rows);
    });

    host.querySelector('#btnExportConf')?.addEventListener('click', () => {
      const appMapCsv = new Map((applications || []).map(a => [String(a.appCode || '').trim().toUpperCase(), a]));
      const headers = ['รหัสใบสมัคร', 'รางวัล', 'ชื่อ-สกุลบนเกียรติบัตร', 'ข้อความสลักตำแหน่งดีเด่นบนโล่', 'ประเภทตามประกาศ', 'กลุ่มสาระ/ตำแหน่งย่อย', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'โทรศัพท์', 'รูปแบบรับรางวัล', 'ผู้เสนอชื่อมารับแทน', 'ที่อยู่จัดส่งไปรษณีย์', 'เบอร์โทรจัดส่งไปรษณีย์', 'เกียรติบัตร', 'โล่รางวัล', 'โล่รางวัลพร้อมกล่อง', 'ค่าเกียรติบัตร', 'ค่าโล่รางวัล', 'ค่าโล่พร้อมกล่อง', 'ค่าจัดส่งไปรษณีย์', 'ยอดรวมทั้งสิ้น (บาท)', 'ผู้รับผิดชอบค่าใช้จ่าย', 'ลิงก์สลิป', 'หมายเหตุ', 'เวลาตอบรับ'];
      const rows = list.map(c => {
        const a = appMapCsv.get(String(c.appCode || '').trim().toUpperCase()) || {};
        return [
          c.appCode, c.awardName, c.confirmedFullName, U.buildPlaqueTitleText(Object.assign({}, a, c)), a.personnelType || '', U.formatSubCategoryLabel(a.subCategory || ''),
          c.confirmedPosition, c.confirmedOrg, c.phone,
          c.attendanceType, c.proxyName || '', c.shippingAddress || '', c.shippingPhone || '',
          c.wantCertificate, c.wantPlaque, c.wantPlaqueBox || 'ไม่รับโล่รางวัลพร้อมกล่อง',
          Number(c.certFee || 0), Number(c.plaqueFee || 0), Number(c.plaqueBoxFee || 0), Number(c.shippingFee || 0), Number(c.totalAmount || c.plaqueAmount || 0),
          c.payerType || '', c.slipUrl || '', c.note || '', c.confirmedAt || ''
        ];
      });
      U.exportToCsv('รายชื่อตอบรับและยอดชำระรางวัลวันครู71.csv', headers, rows);
    });
  }

  // ==========================================================================
  // 6.45 ADMIN MODAL: จัดการรายการจองตอบรับ (แก้ไข / โอนย้ายรหัสใบสมัคร / ลบสลิปซ้ำ / ลบรายการจอง)
  // ==========================================================================
  function openAdminEditConfirmationModal(confObj, root) {
    if (portalState.data?.user?.role !== 'admin') {
      window.App.toast('สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น', 'err');
      return;
    }
    if (!confObj) return;
    const settings = portalState.data.settings || {};
    const allApps = portalState.data.applications || [];
    const allConfs = portalState.data.confirmations || [];
    const curCode = String(confObj.appCode || '').trim().toUpperCase();
    const curApp = allApps.find(a => String(a.appCode || '').trim().toUpperCase() === curCode) || null;
    const curCid = U.normalizeIdentityId(confObj.citizenId || curApp?.citizenId || '');
    const normName = s => String(s || '').replace(/^(นาย|นางสาว|นาง|ว่าที่ร้อยตรี|ดร\.|ผศ\.|รศ\.|ศ\.|ว่าที่\s*ร\.ต\.)/g, '').replace(/\s+/g, '').trim().toLowerCase();
    const baseName = normName(confObj.confirmedFullName || curApp?.fullName || '');

    // ค้นหาใบสมัครอื่นของบุคคลเดียวกันที่ยังใช้งานอยู่ (เช่น ยกเลิก RT แล้วสมัคร PS ใหม่!)
    const confirmedCodeSet = new Set(allConfs.map(c => String(c.appCode || '').trim().toUpperCase()));
    const relatedApps = allApps.filter((a) => {
      const code = String(a.appCode || '').trim().toUpperCase();
      if (!code || code === curCode) return false;
      if (String(a.status || '').trim() === 'ยกเลิก') return false;
      const sameCid = curCid && U.normalizeIdentityId(a.citizenId) === curCid;
      const sameName = baseName && baseName.length >= 5 && normName(a.fullName) === baseName;
      return sameCid || sameName;
    });

    const certUnit = Number(settings.certFeeAmount) > 0 ? Number(settings.certFeeAmount) : 100;
    const plaqueUnit = Number(settings.plaqueFeeAmount) > 0 ? Number(settings.plaqueFeeAmount) : 1000;
    const plaqueBoxUnit = Number(settings.plaqueBoxFeeAmount) > 0 ? Number(settings.plaqueBoxFeeAmount) : 1200;
    const shipUnit = Number(settings.shippingFeeAmount) > 0 ? Number(settings.shippingFeeAmount) : 100;

    const wantCertInit = String(confObj.wantCertificate || '').includes('ประสงค์รับ');
    const wantPlaqueInit = String(confObj.wantPlaque || '').includes('ประสงค์รับ');
    const wantPlaqueBoxInit = String(confObj.wantPlaqueBox || '').includes('ประสงค์รับ');
    const isPsCertOnlyRow = String(confObj.awardCode || '').trim().toUpperCase() === 'PS' && !wantPlaqueInit && !wantPlaqueBoxInit;
    let currentSlips = parsePortalSlips(confObj);
    const THAI_BANKS_ADM = [
      'ธนาคารกรุงไทย (KTB)', 'ธนาคารกสิกรไทย (KBANK)', 'ธนาคารไทยพาณิชย์ (SCB)',
      'ธนาคารกรุงเทพ (BBL)', 'ธนาคารกรุงศรีอยุธยา (BAY)', 'ธนาคารออมสิน (GSB)',
      'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)', 'ธนาคารทหารไทยธนชาต (ttb)',
      'ธนาคารอาคารสงเคราะห์ (ธอส.)', 'ธนาคารอิสลามแห่งประเทศไทย', 'พร้อมเพย์ / แอปธนาคารอื่น'
    ];
    const todayIsoAdm = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const initBookedTotal = Number(confObj.totalAmount || confObj.plaqueAmount || 0);
    const initSlipSum = currentSlips.reduce((s, x) => s + Number(x.amount || 0), 0);
    const initShortfall = Math.max(0, initBookedTotal - initSlipSum);

    const attOptions = [
      'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)',
      'ผู้ที่เสนอชื่อเข้ารับรางวัลแทนด้วยตนเอง (งานวันครู ครั้งที่ 71)',
      'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์'
    ];
    const curAtt = String(confObj.attendanceType || attOptions[0]).trim();
    const attHasCur = attOptions.includes(curAtt);

    const renderSlipsListHtml = (slipsArr) => {
      const sum = slipsArr.reduce((s, x) => s + Number(x.amount || 0), 0);
      const bookedNow = Number(confObj.totalAmount || confObj.plaqueAmount || 0);
      if (!slipsArr.length) {
        return '<div class="notice warn" style="margin:0;"><div>ไม่พบไฟล์สลิปในรายการจองนี้ (0 ใบ • 0 บาท)</div></div>';
      }
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px; font-size:0.84rem;">
          <span>พบสลิปทั้งหมด <strong>${slipsArr.length} ใบ</strong></span>
          <span class="badge badge-purple tabular">รวมยอดสลิป ${sum.toLocaleString()} บาท</span>
        </div>
        ${slipsArr.map((sl, idx) => `
          <div class="slip-ledger-item" style="background:#FFFFFF; border:1px solid var(--border-subtle); border-radius:var(--radius-sm); padding:10px 12px; margin-bottom:8px; flex-direction:column; align-items:stretch; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
              <div style="font-size:0.84rem; line-height:1.5;">
                <strong>สลิปใบที่ ${sl.slipNo || (idx + 1)}</strong> ${sl.legacy ? '<span class="badge badge-muted" style="font-size:0.7rem;">สลิปเดิม</span>' : ''}<br>
                บัญชี: <strong>${esc(sl.payerName || '-')}</strong> • ${esc(sl.bankName || '-')}<br>
                ${sl.transferDate || sl.transferTime ? `เวลาโอน: <span class="tabular">${esc(sl.transferDate || '')} ${sl.transferTime ? esc(sl.transferTime) + ' น.' : ''}</span> • ` : ''}ยอดที่กรอกไว้: <strong class="tabular" style="color:var(--purple-900);">${Number(sl.amount || 0).toLocaleString()} บาท</strong>
              </div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                ${sl.url && !String(sl.url).startsWith('#demo') ? `<a href="${esc(sl.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">ดูสลิป ↗</a>` : ''}
                <button type="button" class="btn btn-danger btn-sm" data-adm-del-slip="${idx}">${U.icon('x', 13)} ลบสลิปใบนี้</button>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding-top:8px; border-top:1px dashed #E5DDF5;">
              <span style="font-size:0.78rem; color:var(--ink-secondary); font-weight:600;">แก้ยอดสลิปจริง (บาท):</span>
              <input type="text" inputmode="decimal" data-adm-slip-amt-inp="${idx}" value="${Number(sl.amount || 0)}" style="width:110px; padding:5px 8px; border:1px solid var(--border-strong); border-radius:7px; font-family:inherit; font-size:0.84rem; font-weight:700;">
              <button type="button" class="btn btn-primary btn-sm" data-adm-save-slip-amt="${idx}">บันทึกยอดใหม่</button>
              ${(slipsArr.length === 1 && bookedNow > 0 && Math.abs(Number(sl.amount || 0) - bookedNow) > 0.01) ? `<button type="button" class="btn btn-line-green btn-sm" data-adm-match-slip-amt="${idx}" data-match-val="${bookedNow}">✓ ปรับตรงยอดจอง (${bookedNow.toLocaleString()} บ.)</button>` : ''}
            </div>
          </div>
        `).join('')}
      `;
    };

    const html = `
      <div class="modal-header">
        <h3>${U.icon('edit', 19)} จัดการรายการจองตอบรับ (แอดมิน): ${esc(curCode)} — ${esc(confObj.confirmedFullName)}</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">
        <div class="notice ${curApp && curApp.status === 'ยกเลิก' ? 'err' : (isPsCertOnlyRow ? 'warn' : 'info')}" style="margin:0; flex-direction:column; align-items:stretch; gap:8px;">
          <div style="display:flex; gap:10px; align-items:flex-start;">
            ${U.icon('shield', 18)}
            <div style="font-size:0.86rem; line-height:1.6;">
              <strong>รหัสปัจจุบัน:</strong> <span class="code-chip">${esc(curCode)}</span> • <strong>${esc(confObj.awardName)}</strong> • สถานะใบสมัคร: <strong>${esc(curApp ? curApp.status : 'ไม่พบใน Applications')}</strong>
              ${curApp && curApp.status === 'ยกเลิก' ? '<br><strong style="color:#991B1B;">ใบสมัครรหัสนี้ถูกยกเลิกแล้ว — หากผู้สมัครยื่นสมัครรหัสใหม่ (เช่น เพชรเสมา) สามารถใช้ส่วน "โอนย้ายรหัสใบสมัคร" ด้านล่างเพื่อย้ายรายการจองและสลิปทั้งหมดได้ทันที</strong>' : ''}
              ${isPsCertOnlyRow ? '<br><strong style="color:#991B1B;">⚠️ รายการเพชรเสมานี้จองเฉพาะเกียรติบัตรอย่างเดียว (ตอบรับไม่สมบูรณ์): แอดมินสามารถส่งอีเมลแจ้งให้ตอบรับใหม่ หรือติ๊กเพิ่มโล่รางวัลในข้อ 2 แล้วแนบสลิปส่วนต่างแทนผู้สมัครในข้อ 3 ได้ทันที</strong>' : ''}
            </div>
          </div>
          ${isPsCertOnlyRow ? `
            <div>
              <button type="button" class="btn btn-danger btn-sm" id="btnAdmModalEmailPsInc">${U.icon('send', 14)} ส่งอีเมลแจ้งผู้สมัครว่า “ตอบรับไม่สำเร็จ กรุณาตอบรับใหม่”</button>
            </div>
          ` : ''}
        </div>

        <form id="admEditConfForm" style="display:flex; flex-direction:column; gap:16px;">
          <!-- ส่วนที่ 1: โอนย้ายรหัสใบสมัคร (กรณีเปลี่ยนประเภทรางวัล / ยกเลิกรหัสเก่าแล้วสมัครใหม่) -->
          <div style="background:#FAF7FF; border:1.5px solid #D8C4F8; border-radius:var(--radius-md); padding:14px 16px;">
            <strong style="color:var(--purple-950); display:block; margin-bottom:6px;">1. โอนย้ายรายการจองและสลิปไปรหัสใบสมัครใหม่ (กรณีเปลี่ยนรางวัล / สมัครใหม่)</strong>
            <div style="font-size:0.82rem; color:var(--ink-secondary); margin-bottom:10px;">
              หากไม่ต้องการโอนย้าย ให้ปล่อยรหัสเดิมไว้ (${esc(curCode)}) • เมื่อโอนย้าย ระบบจะย้ายยอดจองและสลิปทั้งหมด (${currentSlips.length} ใบ) ไปยังรหัสใหม่พร้อมอัปเดตประเภทรางวัลให้อัตโนมัติ
            </div>
            ${relatedApps.length ? `
              <div style="margin-bottom:10px; display:flex; flex-direction:column; gap:6px;">
                <span style="font-size:0.8rem; font-weight:700; color:var(--purple-900);">พบใบสมัครอื่นของบุคคลเดียวกันที่ยังใช้งานอยู่ (คลิกเพื่อเลือกโอนย้าย):</span>
                ${relatedApps.map((ra) => {
                  const alreadyBooked = confirmedCodeSet.has(String(ra.appCode || '').trim().toUpperCase());
                  return `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:#FFF; border:1px solid var(--border-subtle); border-radius:8px; padding:8px 12px; font-size:0.83rem;">
                      <div>
                        <span class="code-chip">${esc(ra.appCode)}</span>
                        <strong style="margin-left:6px; color:var(--purple-950);">${esc(ra.awardName)}</strong>
                        <span class="badge badge-green" style="margin-left:4px;">${esc(ra.status)}</span>
                        ${alreadyBooked ? '<span class="badge badge-amber" style="margin-left:4px;">มีรายการจองอยู่แล้ว</span>' : ''}
                      </div>
                      <button type="button" class="btn btn-gold btn-sm" data-pick-transfer="${esc(ra.appCode)}" ${alreadyBooked ? 'disabled' : ''}>เลือกโอนย้ายไปรหัสนี้</button>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
            <div class="field" style="margin:0;">
              <label for="admConfNewAppCode">รหัสใบสมัครปลายทาง (แก้ไขเป็นรหัสใหม่เพื่อโอนย้าย หรือคงรหัสเดิมไว้)</label>
              <input type="text" id="admConfNewAppCode" value="${esc(curCode)}" placeholder="เช่น UBN69-PS-0123" style="font-weight:700; text-transform:uppercase;">
            </div>
          </div>

          <!-- ส่วนที่ 2: แก้ไขข้อมูลผู้จอง ช่องทาง และรายการรางวัล -->
          <div style="background:#FFFFFF; border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:14px 16px;">
            <strong style="color:var(--purple-950); display:block; margin-bottom:10px;">2. แก้ไขข้อมูลผู้จอง ช่องทางรับรางวัล และรายการที่เลือก</strong>
            <div class="form-grid">
              <div class="field"><label for="admConfName">ชื่อ–สกุล บนโล่/เกียรติบัตร</label><input type="text" id="admConfName" value="${esc(confObj.confirmedFullName || '')}" required></div>
              <div class="field"><label for="admConfPos">ตำแหน่ง</label><input type="text" id="admConfPos" value="${esc(confObj.confirmedPosition || '')}" required></div>
              <div class="field"><label for="admConfOrg">สถานศึกษา / หน่วยงาน</label><input type="text" id="admConfOrg" value="${esc(confObj.confirmedOrg || '')}" required></div>
              <div class="field"><label for="admConfPhone">เบอร์โทรศัพท์</label><input type="text" id="admConfPhone" value="${esc(U.formatThaiPhone(confObj.phone || ''))}" required></div>
              <div class="field full">
                <label for="admConfAtt">รูปแบบการเข้ารับรางวัล</label>
                <select id="admConfAtt">
                  ${!attHasCur ? `<option value="${esc(curAtt)}" selected>${esc(curAtt)}</option>` : ''}
                  ${attOptions.map(op => `<option value="${esc(op)}" ${curAtt === op ? 'selected' : ''}>${esc(op)}</option>`).join('')}
                </select>
              </div>
              <div class="field"><label for="admConfProxyName">ผู้เสนอชื่อรับแทน (ถ้ามี)</label><input type="text" id="admConfProxyName" value="${esc(confObj.proxyName || '')}"></div>
              <div class="field"><label for="admConfProxyPhone">เบอร์โทรผู้รับแทน</label><input type="text" id="admConfProxyPhone" value="${esc(U.formatThaiPhone(confObj.proxyPhone || ''))}"></div>
              <div class="field full"><label for="admConfShipAddr">ที่อยู่จัดส่งไปรษณีย์ (กรณีเลือกจัดส่งไปรษณีย์)</label><input type="text" id="admConfShipAddr" value="${esc(confObj.shippingAddress || '')}"></div>
              <div class="field"><label for="admConfShipPhone">เบอร์โทรจัดส่งไปรษณีย์</label><input type="text" id="admConfShipPhone" value="${esc(U.formatThaiPhone(confObj.shippingPhone || ''))}"></div>
              <div class="field">
                <label for="admConfPayerType">ผู้รับผิดชอบค่าใช้จ่าย</label>
                <select id="admConfPayerType">
                  <option value="ผู้ได้รับรางวัล" ${(confObj.payerType || 'ผู้ได้รับรางวัล') === 'ผู้ได้รับรางวัล' ? 'selected' : ''}>ผู้ได้รับรางวัล</option>
                  <option value="หน่วยงานต้นสังกัด" ${confObj.payerType === 'หน่วยงานต้นสังกัด' ? 'selected' : ''}>หน่วยงานต้นสังกัด / สถานศึกษา</option>
                </select>
              </div>
              <div class="field full">
                <label>รายการที่สั่งจอง (ระบบคำนวณยอดรวมใหม่ให้อัตโนมัติ)</label>
                <div style="display:flex; gap:12px; flex-wrap:wrap; padding:10px 12px; background:var(--surface-muted); border-radius:var(--radius-sm);">
                  <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
                    <input type="checkbox" id="admConfWantCert" ${wantCertInit ? 'checked' : ''}> เกียรติบัตร (${certUnit.toLocaleString()} บ.)
                  </label>
                  <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
                    <input type="checkbox" id="admConfWantPlaque" ${wantPlaqueInit ? 'checked' : ''}> โล่รางวัล (${plaqueUnit.toLocaleString()} บ.)
                  </label>
                  <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
                    <input type="checkbox" id="admConfWantPlaqueBox" ${wantPlaqueBoxInit ? 'checked' : ''}> โล่รางวัลพร้อมกล่อง (${plaqueBoxUnit.toLocaleString()} บ.)
                  </label>
                </div>
                <div id="admConfFeePreview" class="tabular" style="margin-top:8px; font-size:0.9rem; font-weight:700; color:var(--purple-900);"></div>
              </div>
              <div class="field full"><label for="admConfNote">หมายเหตุแอดมิน / ผู้จอง</label><input type="text" id="admConfNote" value="${esc(confObj.note || '')}"></div>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px;">
              <button type="submit" class="btn btn-gold" id="btnAdmSaveConf">${U.icon('checkCircle', 16)} บันทึกการแก้ไข / โอนย้ายรายการจอง</button>
            </div>
          </div>
        </form>

        <!-- ส่วนที่ 3: จัดการสลิปทีละใบ (ดู / ลบสลิปซ้ำ / แอดมินแนบสลิปเพิ่มแทนผู้สมัครเข้า Google Drive!) -->
        <div style="background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:var(--radius-md); padding:14px 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
            <strong style="color:#92400E;">3. จัดการหลักฐานสลิปทีละใบ (ลบสลิปซ้ำ / แอดมินแนบสลิปโอนเงินเพิ่มแทนผู้สมัคร)</strong>
            ${(initBookedTotal > 0 && Math.abs(initSlipSum - initBookedTotal) >= 0.01) ? `
              <button type="button" class="btn ${initSlipSum < initBookedTotal ? 'btn-danger' : 'btn-gold'} btn-sm" id="btnAdmModalEmailMismatch">
                ${U.icon('send', 13)} ${initSlipSum < initBookedTotal ? `ส่งอีเมลแจ้งโอนขาด (-${(initBookedTotal - initSlipSum).toLocaleString()} บ.)` : `ส่งอีเมลแจ้งโอนเกิน (+${(initSlipSum - initBookedTotal).toLocaleString()} บ.)`}
              </button>
            ` : ''}
          </div>
          <div id="admConfSlipsHost">${renderSlipsListHtml(currentSlips)}</div>

          <div style="margin-top:12px; padding:13px 14px; background:#FFFFFF; border:1.5px dashed #A855F7; border-radius:12px;">
            <strong style="color:var(--purple-950); display:block; margin-bottom:4px; font-size:0.9rem;">📎 แนบสลิปการโอนเงินเพิ่มแทนผู้สมัคร (อัปโหลดตรงเข้า Google Drive สูงสุด 8 ใบ)</strong>
            <div style="font-size:0.8rem; color:var(--ink-secondary); margin-bottom:10px;">ใช้กรณีผู้สมัครส่งสลิปโอนเพิ่มมาทาง LINE หรือแก้ไขรายการไม่เป็น — แอดมินอัปโหลดแทนให้ยอดสลิปตรงยอดจองได้ทันที</div>
            <div class="form-grid" style="gap:10px 12px;">
              <div class="field full">
                <label for="admSlipPayer">ชื่อ–สกุล เจ้าของบัญชีที่โอน <span class="req">*</span></label>
                <input type="text" id="admSlipPayer" value="${esc(confObj.confirmedFullName || '')}" placeholder="ระบุชื่อเจ้าของบัญชีผู้โอนตามสลิป">
              </div>
              <div class="field">
                <label for="admSlipBank">ธนาคารที่โอนเงิน <span class="req">*</span></label>
                <select id="admSlipBank">
                  <option value="">-- เลือกธนาคาร --</option>
                  ${THAI_BANKS_ADM.map(bk => `<option value="${esc(bk)}">${esc(bk)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="admSlipAmount">ยอดเงินในสลิป (บาท) <span class="req">*</span></label>
                <input type="text" id="admSlipAmount" inputmode="decimal" value="${initShortfall > 0 ? initShortfall : ''}" placeholder="เช่น 1000 หรือ 1200">
              </div>
              <div class="field">
                <label for="admSlipDate">วันที่โอนเงิน <span class="req">*</span></label>
                <input type="date" id="admSlipDate" value="${todayIsoAdm}">
              </div>
              <div class="field">
                <label for="admSlipTime">เวลาที่โอนเงิน (เช่น 13:45) <span class="req">*</span></label>
                <input type="time" id="admSlipTime" value="12:00">
              </div>
              <div class="field full">
                <label for="admSlipFile">เลือกไฟล์ภาพสลิป / PDF <span class="req">*</span></label>
                <input type="file" id="admSlipFile" accept=".jpg,.jpeg,.png,.pdf">
              </div>
            </div>
            <div style="display:flex; justify-content:flex-end; margin-top:10px;">
              <button type="button" class="btn btn-primary btn-sm" id="btnAdmUploadSlip">${U.icon('upload', 15)} อัปโหลดสลิปแทนผู้สมัครเข้าสู่ระบบ</button>
            </div>
          </div>
        </div>

        <!-- ส่วนที่ 4: ลบรายการจองทั้งหมด -->
        <div style="background:#FEF2F2; border:1.5px solid #FCA5A5; border-radius:var(--radius-md); padding:14px 16px;">
          <strong style="color:#991B1B; display:block; margin-bottom:6px;">4. ลบรายการจองตอบรับนี้ทั้งหมด (บันทึกสำรองข้อมูลเดิมใน AuditLog อัตโนมัติ)</strong>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <input type="text" id="admConfDeleteReason" placeholder="ระบุเหตุผล เช่น คืนเงินเรียบร้อยแล้ว / ผู้สมัครยกเลิกใบสมัคร" style="flex:1; min-width:220px;">
            <button type="button" class="btn btn-danger btn-sm" id="btnAdmDeleteConf">${U.icon('x', 15)} ลบรายการจองนี้ถาวร</button>
          </div>
        </div>
      </div>
    `;

    window.App.openModal(html);
    const modal = document.getElementById('modalPanel');
    if (!modal) return;
    modal.style.maxWidth = '860px';

    const recalcPreview = () => {
      const att = modal.querySelector('#admConfAtt')?.value || '';
      const isPost = att.includes('ไปรษณีย์');
      const total =
        (modal.querySelector('#admConfWantCert')?.checked ? certUnit : 0) +
        (modal.querySelector('#admConfWantPlaque')?.checked ? plaqueUnit : 0) +
        (modal.querySelector('#admConfWantPlaqueBox')?.checked ? plaqueBoxUnit : 0) +
        (isPost ? shipUnit : 0);
      const pv = modal.querySelector('#admConfFeePreview');
      if (pv) pv.textContent = `ยอดจองรวมที่คำนวณได้: ${total.toLocaleString()} บาท${isPost ? ` (รวมค่าส่งไปรษณีย์ ${shipUnit} บ.)` : ''}`;
    };
    recalcPreview();
    ['#admConfAtt', '#admConfWantCert', '#admConfWantPlaque', '#admConfWantPlaqueBox'].forEach((sel) => {
      modal.querySelector(sel)?.addEventListener('change', recalcPreview);
    });

    modal.querySelectorAll('[data-pick-transfer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetCode = btn.getAttribute('data-pick-transfer');
        const inp = modal.querySelector('#admConfNewAppCode');
        if (inp) inp.value = targetCode;
        const targetObj = relatedApps.find(a => String(a.appCode || '').toUpperCase() === String(targetCode || '').toUpperCase());
        if (targetObj) {
          if (targetObj.awardCode === 'PS' || targetObj.awardCode === 'JR') {
            const attSel = modal.querySelector('#admConfAtt');
            if (attSel) attSel.value = 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)';
            recalcPreview();
          }
          window.App.toast(`เลือกรหัสปลายทาง ${targetCode} (${targetObj.awardName}) แล้ว — กด "บันทึกการแก้ไข / โอนย้ายรายการจอง" เพื่อยืนยัน`, 'info');
        }
      });
    });

    modal.querySelector('#admEditConfForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetCode = String(modal.querySelector('#admConfNewAppCode')?.value || curCode).trim().toUpperCase();
      const isTransfer = targetCode !== curCode;
      if (isTransfer && !confirm(`ยืนยันโอนย้ายรายการจองและสลิปทั้งหมด (${currentSlips.length} ใบ) จากรหัส ${curCode} ไปยังรหัสใหม่ ${targetCode} ใช่หรือไม่?`)) {
        return;
      }
      const btn = modal.querySelector('#btnAdmSaveConf');
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึกข้อมูล...';
      const r = await window.ApiClient.call('adminUpdateConfirmation', {
        appCode: curCode,
        newAppCode: targetCode,
        confirmedFullName: modal.querySelector('#admConfName').value.trim(),
        confirmedPosition: modal.querySelector('#admConfPos').value.trim(),
        confirmedOrg: modal.querySelector('#admConfOrg').value.trim(),
        phone: modal.querySelector('#admConfPhone').value.trim(),
        attendanceType: modal.querySelector('#admConfAtt').value,
        proxyName: modal.querySelector('#admConfProxyName').value.trim(),
        proxyPhone: modal.querySelector('#admConfProxyPhone').value.trim(),
        shippingAddress: modal.querySelector('#admConfShipAddr').value.trim(),
        shippingPhone: modal.querySelector('#admConfShipPhone').value.trim(),
        wantCert: modal.querySelector('#admConfWantCert').checked,
        wantPlaque: modal.querySelector('#admConfWantPlaque').checked,
        wantPlaqueBox: modal.querySelector('#admConfWantPlaqueBox').checked,
        payerType: modal.querySelector('#admConfPayerType').value,
        note: modal.querySelector('#admConfNote').value.trim()
      });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'บันทึกการแก้ไขไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('checkCircle', 16)} บันทึกการแก้ไข / โอนย้ายรายการจอง`;
        return;
      }
      window.App.toast(isTransfer ? `โอนย้ายการจองและสลิปจาก ${curCode} → ${targetCode} เรียบร้อยแล้ว!` : `อัปเดตรายการจอง ${curCode} เรียบร้อยแล้ว!`, 'ok');
      window.App.closeModal();
      renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
    });

    const bindSlipDeleteButtons = () => {
      modal.querySelectorAll('[data-adm-del-slip]').forEach((delBtn) => {
        delBtn.addEventListener('click', async () => {
          const sIdx = Number(delBtn.getAttribute('data-adm-del-slip'));
          const sl = currentSlips[sIdx];
          if (!sl) return;
          if (!confirm(`ยืนยันลบสลิปใบที่ ${sl.slipNo || (sIdx + 1)} (${sl.payerName || '-'} ยอด ${Number(sl.amount || 0).toLocaleString()} บาท) ออกจากการจองรหัส ${curCode} ใช่หรือไม่?`)) return;
          delBtn.disabled = true;
          delBtn.textContent = 'กำลังลบ...';
          const r = await window.ApiClient.call('adminRemoveConfirmationSlip', {
            appCode: curCode,
            slipIndex: sIdx,
            reason: 'แอดมินลบสลิปซ้ำออกจากระบบ'
          });
          if (!r || !r.ok) {
            window.App.toast(r?.error || 'ลบสลิปไม่สำเร็จ', 'err');
            delBtn.disabled = false;
            delBtn.innerHTML = `${U.icon('x', 13)} ลบสลิปใบนี้`;
            return;
          }
          currentSlips = Array.isArray(r.slips) ? r.slips : [];
          const slipsHost = modal.querySelector('#admConfSlipsHost');
          if (slipsHost) {
            slipsHost.innerHTML = renderSlipsListHtml(currentSlips);
            bindSlipDeleteButtons();
          }
          window.App.toast(`ลบสลิปซ้ำเรียบร้อยแล้ว (คงเหลือ ${currentSlips.length} ใบ • รวม ${Number(r.slipTotalAmount || 0).toLocaleString()} บาท)`, 'ok');
          // อัปเดตข้อมูลใน portalState ทันที
          const targetInState = (portalState.data.confirmations || []).find(x => String(x.appCode || '').toUpperCase() === curCode);
          if (targetInState) {
            targetInState.slipsJson = currentSlips.length ? JSON.stringify(currentSlips) : '';
            targetInState.slipCount = currentSlips.length;
            targetInState.slipTotalAmount = Number(r.slipTotalAmount || 0);
            targetInState.slipUrl = currentSlips.length ? (currentSlips[currentSlips.length - 1].url || '') : '';
            targetInState.payerAccountSummary = r.payerAccountSummary || '';
          }
          renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
        });
      });

      const handleUpdateSlipAmt = async (sIdx, targetAmt, triggerBtn) => {
        if (!(targetAmt > 0)) { window.App.toast('กรุณาระบุยอดเงินในสลิปที่ถูกต้อง', 'err'); return; }
        triggerBtn.disabled = true;
        const oldTxt = triggerBtn.textContent;
        triggerBtn.textContent = 'กำลังบันทึก...';
        const r = await window.ApiClient.call('adminUpdateConfirmationSlipAmount', {
          appCode: curCode,
          slipIndex: sIdx,
          amount: targetAmt,
          reason: 'แอดมินปรับยอดสลิปให้ตรงตามหลักฐานสลิปจริง'
        });
        if (!r || !r.ok) {
          window.App.toast(r?.error || 'ปรับยอดสลิปไม่สำเร็จ', 'err');
          triggerBtn.disabled = false;
          triggerBtn.textContent = oldTxt;
          return;
        }
        currentSlips = Array.isArray(r.slips) ? r.slips : currentSlips;
        const slipsHost = modal.querySelector('#admConfSlipsHost');
        if (slipsHost) {
          slipsHost.innerHTML = renderSlipsListHtml(currentSlips);
          bindSlipDeleteButtons();
        }
        const targetInState = (portalState.data.confirmations || []).find(x => String(x.appCode || '').toUpperCase() === curCode);
        if (targetInState) {
          targetInState.slipsJson = currentSlips.length ? JSON.stringify(currentSlips) : '';
          targetInState.slipTotalAmount = Number(r.slipTotalAmount || 0);
          targetInState.payerAccountSummary = r.payerAccountSummary || '';
        }
        window.App.toast(`ปรับยอดสลิปใบที่ ${sIdx + 1} เป็น ${targetAmt.toLocaleString()} บาทเรียบร้อยแล้ว (รวม ${Number(r.slipTotalAmount || 0).toLocaleString()} บาท)`, 'ok');
        renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
      };

      modal.querySelectorAll('[data-adm-save-slip-amt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sIdx = Number(btn.getAttribute('data-adm-save-slip-amt'));
          const inp = modal.querySelector(`[data-adm-slip-amt-inp="${sIdx}"]`);
          const val = Number(String(inp?.value || '').replace(/,/g, '').trim());
          handleUpdateSlipAmt(sIdx, val, btn);
        });
      });
      modal.querySelectorAll('[data-adm-match-slip-amt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sIdx = Number(btn.getAttribute('data-adm-match-slip-amt'));
          const val = Number(btn.getAttribute('data-match-val') || 0);
          handleUpdateSlipAmt(sIdx, val, btn);
        });
      });
    };
    bindSlipDeleteButtons();

    modal.querySelector('#btnAdmModalEmailMismatch')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const isShort = initSlipSum < initBookedTotal;
      const diffAbs = Math.abs(initBookedTotal - initSlipSum);
      const label = isShort ? `โอนขาด -${diffAbs.toLocaleString()} บาท` : `โอนเกิน +${diffAbs.toLocaleString()} บาท`;
      const emailShow = curApp?.email ? `\nอีเมลปลายทาง: ${curApp.email}` : '';
      if (!confirm(`ยืนยันส่งอีเมลแจ้ง “${label}” ถึง ${confObj.confirmedFullName} (${curCode}) ใช่หรือไม่?${emailShow}`)) return;
      const oldHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'กำลังส่งอีเมล...';
      const r = await window.ApiClient.call('adminSendSlipMismatchEmail', { appCode: curCode, mode: isShort ? 'short' : 'over' });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        return;
      }
      window.App.toast(`ส่งอีเมลแจ้ง (${label}) เรียบร้อยแล้ว (${(r.sentDetails || []).join(', ')})`, 'ok');
      btn.textContent = '✓ ส่งอีเมลแจ้งแล้ว';
      renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
    });

    modal.querySelector('#btnAdmUploadSlip')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const payerName = modal.querySelector('#admSlipPayer')?.value.trim() || '';
      const bankName = modal.querySelector('#admSlipBank')?.value.trim() || '';
      const transferDate = modal.querySelector('#admSlipDate')?.value.trim() || '';
      const transferTime = modal.querySelector('#admSlipTime')?.value.trim() || '';
      const amtRaw = String(modal.querySelector('#admSlipAmount')?.value || '').replace(/,/g, '').trim();
      const slipAmount = Number(amtRaw);
      const fileEl = modal.querySelector('#admSlipFile');
      const file = fileEl?.files?.[0] || null;

      if (!payerName) { window.App.toast('กรุณากรอกชื่อ–สกุลเจ้าของบัญชีที่โอนเงิน', 'err'); modal.querySelector('#admSlipPayer')?.focus(); return; }
      if (!bankName) { window.App.toast('กรุณาเลือกธนาคารที่โอนเงิน', 'err'); modal.querySelector('#admSlipBank')?.focus(); return; }
      if (!transferDate || !transferTime) { window.App.toast('กรุณาระบุวันที่และเวลาที่โอนเงินให้ครบถ้วน', 'err'); return; }
      if (!(slipAmount > 0)) { window.App.toast('กรุณาระบุยอดเงินในสลิปให้ถูกต้อง', 'err'); modal.querySelector('#admSlipAmount')?.focus(); return; }
      if (!file) { window.App.toast('กรุณาเลือกไฟล์ภาพหรือ PDF ของสลิปการโอนเงิน', 'err'); fileEl?.focus(); return; }

      btn.disabled = true;
      btn.textContent = 'กำลังอัปโหลดสลิปเข้า Google Drive...';
      try {
        const prep = await U.prepareFileForUpload(file, 'slip');
        const r = await window.ApiClient.call('adminUploadConfirmationSlip', {
          appCode: curCode,
          payerName,
          bankName,
          transferDate,
          transferTime,
          slipAmount,
          slipNote: 'แอดมินแนบสลิปแทนผู้สมัคร',
          fileName: prep.fileName || file.name,
          mimeType: prep.mimeType,
          base64Data: prep.base64Data
        });
        if (!r || !r.ok) throw new Error(r?.error || 'อัปโหลดสลิปไม่สำเร็จ');

        currentSlips = Array.isArray(r.slips) ? r.slips : currentSlips;
        const slipsHost = modal.querySelector('#admConfSlipsHost');
        if (slipsHost) {
          slipsHost.innerHTML = renderSlipsListHtml(currentSlips);
          bindSlipDeleteButtons();
        }
        if (fileEl) fileEl.value = '';
        if (modal.querySelector('#admSlipAmount')) modal.querySelector('#admSlipAmount').value = '';

        const targetInState = (portalState.data.confirmations || []).find(x => String(x.appCode || '').toUpperCase() === curCode);
        if (targetInState) {
          targetInState.slipsJson = currentSlips.length ? JSON.stringify(currentSlips) : '';
          targetInState.slipCount = currentSlips.length;
          targetInState.slipTotalAmount = Number(r.slipTotalAmount || 0);
          targetInState.slipUrl = currentSlips.length ? (currentSlips[currentSlips.length - 1].url || '') : '';
          targetInState.payerAccountSummary = r.payerAccountSummary || '';
        }
        window.App.toast(`แอดมินแนบสลิปใบที่ ${currentSlips.length} เรียบร้อยแล้ว (ยอดสลิปรวม ${Number(r.slipTotalAmount || 0).toLocaleString()} บาท)`, 'ok');
        renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
      } catch (err) {
        window.App.toast(err.message || 'อัปโหลดสลิปไม่สำเร็จ', 'err');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${U.icon('upload', 15)} อัปโหลดสลิปแทนผู้สมัครเข้าสู่ระบบ`;
      }
    });

    modal.querySelector('#btnAdmModalEmailPsInc')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (!confirm(`ยืนยันส่งอีเมลแจ้ง ${confObj.confirmedFullName} (${curCode}) ว่า “ตอบรับรางวัลเพชรเสมาไม่สำเร็จ กรุณาดำเนินการตอบรับใหม่โดยเลือกโล่รางวัล” ใช่หรือไม่?`)) return;
      btn.disabled = true;
      btn.textContent = 'กำลังส่งอีเมล...';
      const r = await window.ApiClient.call('adminSendPsIncompleteConfirmEmail', { appCode: curCode });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'ส่งอีเมลไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('send', 14)} ส่งอีเมลแจ้งผู้สมัครว่า “ตอบรับไม่สำเร็จ กรุณาตอบรับใหม่”`;
        return;
      }
      window.App.toast(`ส่งอีเมลแจ้งให้ตอบรับใหม่เรียบร้อยแล้ว (${(r.sentDetails || []).join(', ')})`, 'ok');
      btn.textContent = '✓ ส่งอีเมลแจ้งแล้ว';
      renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
    });

    modal.querySelector('#btnAdmUploadSlip')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      const payerName = modal.querySelector('#admSlipPayer')?.value.trim() || '';
      const bankName = modal.querySelector('#admSlipBank')?.value.trim() || '';
      const transferDate = modal.querySelector('#admSlipDate')?.value.trim() || '';
      const transferTime = modal.querySelector('#admSlipTime')?.value.trim() || '';
      const amtRaw = String(modal.querySelector('#admSlipAmount')?.value || '').replace(/,/g, '').trim();
      const slipAmount = Number(amtRaw);
      const fileEl = modal.querySelector('#admSlipFile');
      const file = fileEl?.files?.[0] || null;

      if (!payerName) { window.App.toast('กรุณากรอกชื่อ–สกุลเจ้าของบัญชีที่โอนเงิน', 'err'); modal.querySelector('#admSlipPayer')?.focus(); return; }
      if (!bankName) { window.App.toast('กรุณาเลือกธนาคารที่โอนเงิน', 'err'); modal.querySelector('#admSlipBank')?.focus(); return; }
      if (!transferDate || !transferTime) { window.App.toast('กรุณาระบุวันที่และเวลาที่โอนเงินให้ครบถ้วน', 'err'); return; }
      if (!(slipAmount > 0)) { window.App.toast('กรุณาระบุยอดเงินในสลิปให้ถูกต้อง', 'err'); modal.querySelector('#admSlipAmount')?.focus(); return; }
      if (!file) { window.App.toast('กรุณาเลือกไฟล์ภาพหรือ PDF ของสลิปการโอนเงิน', 'err'); fileEl?.focus(); return; }

      btn.disabled = true;
      btn.textContent = 'กำลังอัปโหลดสลิปเข้า Google Drive...';
      try {
        const prep = await U.prepareFileForUpload(file, 'slip');
        const r = await window.ApiClient.call('adminUploadConfirmationSlip', {
          appCode: curCode,
          payerName,
          bankName,
          transferDate,
          transferTime,
          slipAmount,
          slipNote: 'แอดมินแนบสลิปแทนผู้สมัคร',
          fileName: prep.fileName || file.name,
          mimeType: prep.mimeType,
          base64Data: prep.base64Data
        });
        if (!r || !r.ok) throw new Error(r?.error || 'อัปโหลดสลิปไม่สำเร็จ');

        currentSlips = Array.isArray(r.slips) ? r.slips : currentSlips;
        const slipsHost = modal.querySelector('#admConfSlipsHost');
        if (slipsHost) {
          slipsHost.innerHTML = renderSlipsListHtml(currentSlips);
          bindSlipDeleteButtons();
        }
        if (fileEl) fileEl.value = '';
        if (modal.querySelector('#admSlipAmount')) modal.querySelector('#admSlipAmount').value = '';

        const targetInState = (portalState.data.confirmations || []).find(x => String(x.appCode || '').toUpperCase() === curCode);
        if (targetInState) {
          targetInState.slipsJson = currentSlips.length ? JSON.stringify(currentSlips) : '';
          targetInState.slipCount = currentSlips.length;
          targetInState.slipTotalAmount = Number(r.slipTotalAmount || 0);
          targetInState.slipUrl = currentSlips.length ? (currentSlips[currentSlips.length - 1].url || '') : '';
          targetInState.payerAccountSummary = r.payerAccountSummary || '';
        }
        window.App.toast(`แอดมินแนบสลิปใบที่ ${currentSlips.length} เรียบร้อยแล้ว (ยอดสลิปรวม ${Number(r.slipTotalAmount || 0).toLocaleString()} บาท)`, 'ok');
        renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
      } catch (err) {
        window.App.toast(err.message || 'อัปโหลดสลิปไม่สำเร็จ', 'err');
      } finally {
        btn.disabled = false;
        btn.innerHTML = `${U.icon('upload', 15)} อัปโหลดสลิปแทนผู้สมัครเข้าสู่ระบบ`;
      }
    });

    modal.querySelector('#btnAdmDeleteConf')?.addEventListener('click', async () => {
      const reason = modal.querySelector('#admConfDeleteReason')?.value.trim() || '';
      if (!reason) {
        window.App.toast('กรุณาระบุเหตุผลในการลบรายการจองก่อนดำเนินการ', 'err');
        modal.querySelector('#admConfDeleteReason')?.focus();
        return;
      }
      if (!confirm(`ยืนยันลบรายการจองตอบรับของ ${curCode} (${confObj.confirmedFullName}) ออกจากฐานข้อมูลอย่างถาวรใช่หรือไม่? (ระบบจะสำรองประวัติเดิมไว้ใน AuditLog)`)) return;
      const btn = modal.querySelector('#btnAdmDeleteConf');
      btn.disabled = true;
      btn.textContent = 'กำลังลบ...';
      const r = await window.ApiClient.call('adminDeleteConfirmation', { appCode: curCode, reason });
      if (!r || !r.ok) {
        window.App.toast(r?.error || 'ลบรายการจองไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('x', 15)} ลบรายการจองนี้ถาวร`;
        return;
      }
      window.App.toast(`ลบรายการจอง ${curCode} เรียบร้อยแล้ว`, 'ok');
      window.App.closeModal();
      renderPortal(root || document.getElementById('appRoot'), { forceNetwork: true });
    });
  }

  // ==========================================================================
  // 6.5 ADMIN TAB: ฐานข้อมูลผู้เคยได้รับรางวัลเพชรเสมา 2568 (48 ราย)
  // ==========================================================================
  function renderPastPhetSemaTab(host, root) {
    const list = portalState.data.pastPhetSema || D.PAST_PHET_SEMA_2568 || [];
    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('shield', 20)} ฐานข้อมูลผู้เคยได้รับรางวัลอุบลคุรุคุณากรเพชรเสมา (${list.length} ราย)</h2>
          <button type="button" class="btn btn-primary btn-sm" id="btnAddPastPS">${U.icon('filePlus', 15)} เพิ่มรายชื่อผู้เคยรับรางวัล</button>
        </div>
        <div class="notice info">
          ${U.icon('alertCircle', 18)}
          <div>ระบบคัดกรองหน้าเว็บไซต์จะตรวจสอบชื่อ–นามสกุลของบุคลากรทั้ง ${list.length} ท่านนี้โดยอัตโนมัติ เพื่อป้องกันการยื่นขอรางวัลอุบลคุรุคุณากรเพชรเสมาซ้ำ (ตามแนบท้ายประกาศ 1 ข้อ 3.3)</div>
        </div>
        <div class="filter-bar"><input type="search" id="admPastSearch" placeholder="ค้นหาด้วยชื่อ นามสกุล โรงเรียน หรือสังกัด..."></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th style="width:65px;">ลำดับ</th><th>ชื่อ–สกุล</th><th>ตำแหน่ง</th><th>โรงเรียน / หน่วยงาน</th><th>สังกัด</th><th>ปี พ.ศ.</th></tr></thead>
            <tbody id="admPastTbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const paint = () => {
      const q = host.querySelector('#admPastSearch').value.trim().toLowerCase();
      const filtered = list.filter(p => !q || `${p.prefix}${p.firstName} ${p.lastName} ${p.position} ${p.org} ${p.agency}`.toLowerCase().includes(q));
      host.querySelector('#admPastTbody').innerHTML = filtered.length
        ? filtered.map(p => `
            <tr>
              <td class="tabular">${esc(p.no)}</td>
              <td><strong>${esc(p.prefix)}${esc(p.firstName)} ${esc(p.lastName)}</strong></td>
              <td>${esc(p.position)}</td>
              <td>${esc(p.org)}</td>
              <td style="font-size:0.83rem; color:var(--ink-muted);">${esc(p.agency)}</td>
              <td class="tabular"><span class="badge badge-gold">${esc(p.year || '2568')}</span></td>
            </tr>
          `).join('')
        : '<tr><td colspan="6" style="text-align:center; padding:22px; color:var(--ink-muted);">ไม่พบรายชื่อที่ค้นหา</td></tr>';
    };
    paint();
    host.querySelector('#admPastSearch').addEventListener('input', paint);

    host.querySelector('#btnAddPastPS')?.addEventListener('click', () => {
      const html = `
        <div class="modal-header">
          <h3>เพิ่มรายชื่อเข้าฐานข้อมูลผู้เคยได้รับรางวัลเพชรเสมา</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          <form id="addPastPsForm" class="form-grid">
            <div class="field"><label>คำนำหน้า</label><input type="text" id="ppPrefix" placeholder="นาย/นาง/นางสาว"></div>
            <div class="field"><label>ปีที่ได้รับ (พ.ศ.)</label><input type="text" id="ppYear" value="2568"></div>
            <div class="field"><label>ชื่อ <span class="req">*</span></label><input type="text" id="ppFirst" required></div>
            <div class="field"><label>นามสกุล <span class="req">*</span></label><input type="text" id="ppLast" required></div>
            <div class="field"><label>ตำแหน่ง</label><input type="text" id="ppPos"></div>
            <div class="field"><label>หน่วยงาน / โรงเรียน</label><input type="text" id="ppOrg"></div>
            <div class="field full"><label>สังกัด</label><input type="text" id="ppAgency"></div>
          </form>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
          <button type="button" class="btn btn-primary" id="btnSavePastPS">บันทึกรายชื่อ</button>
        </div>
      `;
      window.App.openModal(html);

      document.querySelector('#btnSavePastPS')?.addEventListener('click', async () => {
        const r = await window.ApiClient.call('adminAddPastPhetSema', {
          prefix: document.querySelector('#ppPrefix').value.trim(),
          firstName: document.querySelector('#ppFirst').value.trim(),
          lastName: document.querySelector('#ppLast').value.trim(),
          position: document.querySelector('#ppPos').value.trim(),
          org: document.querySelector('#ppOrg').value.trim(),
          agency: document.querySelector('#ppAgency').value.trim(),
          year: document.querySelector('#ppYear').value.trim() || '2568'
        });
        if (r.ok) { window.App.closeModal(); window.App.toast('เพิ่มรายชื่อลงฐานข้อมูลเพชรเสมาแล้ว', 'ok'); renderPortal(root, { forceNetwork: true }); }
        else window.App.toast(r.error, 'err');
      });
    });
  }

  // ==========================================================================
  // 7. ADMIN TAB: จัดการผู้ใช้งาน
  // ==========================================================================
  function renderUsersTab(host, root) {
    const users = portalState.data.users || [];
    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('users', 20)} จัดการบัญชีผู้ใช้งาน (แอดมิน / เจ้าหน้าที่ / คณะกรรมการ)</h2>
          <button type="button" class="btn btn-primary btn-sm" id="btnAddUser">${U.icon('filePlus', 15)} เพิ่มผู้ใช้งานใหม่</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Username</th><th>บทบาท</th><th>ชื่อ–สกุล / ตำแหน่ง</th><th>ขอบเขตการประเมิน (เฉพาะกรรมการ)</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td><strong>${esc(u.username)}</strong></td>
                  <td><span class="badge ${u.role === 'admin' ? 'badge-gold' : (u.role === 'staff_committee' ? 'badge-green' : (u.role === 'staff' ? 'badge-indigo' : 'badge-purple'))}">${esc(roleLabel(u.role))}</span></td>
                  <td><strong>${esc(u.fullName)}</strong><div style="font-size:0.8rem; color:var(--ink-muted);">${esc(u.position)} • ${esc(u.org)}</div></td>
                  <td style="font-size:0.83rem;">
                    ${(u.role === 'committee' || u.role === 'staff_committee') ? `รางวัล: <strong>${esc(u.assignedAwards)}</strong><br>ประเภท: ${esc(u.assignedPersonnelTypes)}` : 'ทั้งหมดตามบทบาท'}
                    ${(u.role !== 'admin' && canViewConfirmations(u)) ? '<div style="margin-top:5px;"><span class="badge badge-green">✓ ดูแท็บยอดตอบรับรางวัล</span></div>' : ''}
                  </td>
                  <td><span class="badge ${u.active ? 'badge-green' : 'badge-red'}">${u.active ? 'เปิดใช้งาน' : 'ระงับ'}</span></td>
                  <td><div style="display:flex; gap:6px;"><button type="button" class="btn btn-secondary btn-sm" data-edit-user="${esc(u.username)}">แก้ไข</button>${u.username !== 'admin' ? `<button type="button" class="btn btn-danger btn-sm" data-del-user="${esc(u.username)}">ลบ</button>` : ''}</div></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    host.querySelector('#btnAddUser')?.addEventListener('click', () => openUserModal(null, root));
    host.querySelectorAll('[data-edit-user]').forEach(btn => {
      btn.addEventListener('click', () => openUserModal(users.find(x => x.username === btn.getAttribute('data-edit-user')), root));
    });
    host.querySelectorAll('[data-del-user]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uname = btn.getAttribute('data-del-user');
        if (!confirm(`ยืนยันลบบัญชีผู้ใช้ "${uname}" ใช่หรือไม่?`)) return;
        const r = await window.ApiClient.call('adminDeleteUser', { username: uname });
        if (r.ok) { window.App.toast(`ลบบัญชี ${uname} แล้ว`, 'ok'); renderPortal(root, { forceNetwork: true }); }
        else window.App.toast(r.error, 'err');
      });
    });
  }

  function openUserModal(userObj, root) {
    const isEdit = !!userObj;
    const assignedAw = (userObj?.assignedAwards || 'ALL').split(',').map(s => s.trim());
    const assignedPt = (userObj?.assignedPersonnelTypes || 'ALL').split(',').map(s => s.trim());

    const html = `
      <div class="modal-header">
        <h3>${isEdit ? `แก้ไขผู้ใช้: ${esc(userObj.username)}` : 'เพิ่มบัญชีผู้ใช้ใหม่ (แอดมิน / เจ้าหน้าที่ / กรรมการ)'}</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <form id="userEditForm" class="form-grid">
          <div class="field"><label>ชื่อผู้ใช้ (Username) <span class="req">*</span></label><input type="text" id="uUsername" value="${esc(userObj?.username || '')}" ${isEdit ? 'readonly style="background:var(--bg-subtle);"' : ''} required></div>
          <div class="field"><label>${isEdit ? 'เปลี่ยนรหัสผ่าน (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) *'}</label><input type="password" id="uPassword"></div>
          <div class="field"><label>บทบาท <span class="req">*</span></label><select id="uRole"><option value="committee" ${userObj?.role === 'committee' ? 'selected' : ''}>คณะกรรมการคัดเลือก</option><option value="staff_committee" ${userObj?.role === 'staff_committee' ? 'selected' : ''}>เจ้าหน้าที่และคณะกรรมการคัดเลือก (ถือ 1 ยูสเซอร์ทำได้ทั้ง 2 บทบาท)</option><option value="staff" ${userObj?.role === 'staff' ? 'selected' : ''}>เจ้าหน้าที่ตรวจสอบเอกสาร</option><option value="admin" ${userObj?.role === 'admin' ? 'selected' : ''}>ผู้ดูแลระบบ (Admin)</option></select></div>
          <div class="field"><label>ชื่อ–สกุล <span class="req">*</span></label><input type="text" id="uFullName" value="${esc(userObj?.fullName || '')}" required></div>
          <div class="field"><label>ตำแหน่ง</label><input type="text" id="uPosition" value="${esc(userObj?.position || '')}"></div>
          <div class="field"><label>หน่วยงาน</label><input type="text" id="uOrg" value="${esc(userObj?.org || 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี')}"></div>
          <div class="field full" id="committeeScopeBox">
            <label>ขอบเขตรางวัลที่กรรมการท่านนี้สามารถมองเห็นและประเมินได้</label>
            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
              <label class="check-box-row" style="padding:8px 12px;"><input type="checkbox" name="uAward" value="ALL" ${assignedAw.includes('ALL') ? 'checked' : ''}> <span>ทุกรางวัล (ALL)</span></label>
              ${D.AWARDS.map(a => `<label class="check-box-row" style="padding:8px 12px;"><input type="checkbox" name="uAward" value="${a.code}" ${assignedAw.includes(a.code) ? 'checked' : ''}> <span>${a.code}: ${esc(a.shortName)}</span></label>`).join('')}
            </div>
            <label>ขอบเขตประเภทบุคลากร</label>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <label class="check-box-row" style="padding:8px 12px;"><input type="checkbox" name="uPType" value="ALL" ${assignedPt.includes('ALL') ? 'checked' : ''}> <span>ทุกประเภท (ALL)</span></label>
              ${D.PERSONNEL_TYPES.map(pt => `<label class="check-box-row" style="padding:8px 12px;"><input type="checkbox" name="uPType" value="${esc(pt.value)}" ${assignedPt.includes(pt.value) ? 'checked' : ''}> <span>${esc(pt.value)}</span></label>`).join('')}
            </div>
          </div>
          <div class="field full" id="extraPermBox">
            <label>สิทธิ์เพิ่มเติมเฉพาะบุคคล (สำหรับผู้บริหาร / ผู้ที่ได้รับอนุญาต)</label>
            <label class="check-box-row" style="padding:10px 14px; background:var(--gold-50); border:1px solid var(--gold-400); border-radius:var(--radius-sm);">
              <input type="checkbox" id="uCanViewConfirmations" ${userObj?.canViewConfirmations ? 'checked' : ''}>
              <span>
                <strong>เปิดสิทธิ์ดูเมนูแท็บ “ยอดตอบรับรับรางวัล”</strong>
                <small style="display:block; color:var(--ink-secondary); margin-top:2px;">สามารถติดตามยอดตอบรับ รายชื่อผู้จองโล่ ตรวจสลิป มุมมองเจ้าของบัญชี และบันทึกภาพสรุปยอด/ส่งออก Excel ได้ (ดูข้อมูลอย่างเดียว — ไม่สามารถแก้ไขหรือลบรายการ)</small>
              </span>
            </label>
          </div>
          ${isEdit ? `<div class="field full"><label class="check-box-row"><input type="checkbox" id="uActive" ${userObj.active ? 'checked' : ''}><span>เปิดใช้งานบัญชีนี้</span></label></div>` : ''}
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
        <button type="button" class="btn btn-primary" id="btnSaveUserModal">บันทึกข้อมูลผู้ใช้</button>
      </div>
    `;
    window.App.openModal(html);

    const toggleScope = () => {
      const rVal = document.querySelector('#uRole').value;
      document.querySelector('#committeeScopeBox')?.classList.toggle('hidden', rVal !== 'committee' && rVal !== 'staff_committee');
      document.querySelector('#extraPermBox')?.classList.toggle('hidden', rVal === 'admin');
    };
    toggleScope();
    document.querySelector('#uRole').addEventListener('change', toggleScope);

    document.querySelector('#btnSaveUserModal')?.addEventListener('click', async () => {
      const awC = Array.from(document.querySelectorAll('input[name="uAward"]:checked')).map(c => c.value);
      const ptC = Array.from(document.querySelectorAll('input[name="uPType"]:checked')).map(c => c.value);
      const roleVal = document.querySelector('#uRole').value;
      const r = await window.ApiClient.call('adminSaveUser', {
        username: document.querySelector('#uUsername').value.trim(),
        password: document.querySelector('#uPassword').value,
        role: roleVal,
        fullName: document.querySelector('#uFullName').value.trim(),
        position: document.querySelector('#uPosition').value.trim(),
        org: document.querySelector('#uOrg').value.trim(),
        assignedAwards: (!awC.length || awC.includes('ALL')) ? 'ALL' : awC.join(','),
        assignedPersonnelTypes: (!ptC.length || ptC.includes('ALL')) ? 'ALL' : ptC.join(','),
        assignedSubjects: 'ALL',
        canViewConfirmations: roleVal === 'admin' ? true : !!document.querySelector('#uCanViewConfirmations')?.checked,
        active: isEdit ? document.querySelector('#uActive').checked : true
      });
      if (r.ok) { window.App.closeModal(); window.App.toast('บันทึกข้อมูลผู้ใช้งานแล้ว', 'ok'); renderPortal(root, { forceNetwork: true }); }
      else window.App.toast(r.error, 'err');
    });
  }

  // ==========================================================================
  // 8. ADMIN TAB: ตั้งค่าระบบ, สวิตช์ล็อกรอบการให้คะแนน & Telegram Bot แจ้งเตือนเรียลไทม์
  // ==========================================================================
  function renderSettingsTab(host, root) {
    const s = portalState.data.settings || {};
    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('settings', 20)} ตั้งค่าการทำงานของระบบ (เปิด-ปิดขั้นตอน &amp; แจ้งเตือนเรียลไทม์)</h2>
          <button type="button" class="btn btn-secondary btn-sm" id="btnTestConn">${U.icon('refresh', 15)} ทดสอบการเชื่อมต่อ Google Sheet &amp; Drive</button>
        </div>

        <form id="settingsForm">
          <div class="setting-row">
            <div><strong>1. เปิดรับการยื่นใบสมัคร / เสนอชื่อออนไลน์</strong><div style="font-size:0.84rem; color:var(--ink-muted);">เปิด/ปิดการรับสมัครรายใหม่ทันที (ทำงานร่วมกับ <strong>วัน–เวลาปิดรับสมัครรายใหม่</strong> ด้านล่าง — หากมีมติขยายเวลา ให้เปิดสวิตช์นี้และขยับวันปิดรับด้านล่าง แบนเนอร์และปุ่มสมัครทั้งเว็บจะเปิดอัตโนมัติ)</div></div>
            <label class="switch"><input type="checkbox" id="setAppOpen" ${s.applicationOpen === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
          </div>

          <div class="setting-row">
            <div><strong>2. ล็อกรายชื่อผู้ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้ว (ซ่อนและห้ามเจ้าหน้าที่ตรวจเอกสารเห็น/แก้ไข)</strong><div style="font-size:0.84rem; color:var(--ink-muted);">เมื่อเปิดใช้งาน (ค่าเริ่มต้น: เปิด) เจ้าหน้าที่ตรวจสอบเอกสารจะไม่สามารถมองเห็นหรือแก้ไขรายชื่อที่ผ่านตรวจสอบคุณสมบัติเบื้องต้นแล้วได้ ตารางตรวจเอกสารจะแสดงเฉพาะผู้สมัครยื่นรายใหม่และผู้ส่งเอกสารเพิ่มเติมเท่านั้น (คณะกรรมการยังคงประเมินคะแนนและแอดมินยังคงดูข้อมูลได้ตามปกติ)</div></div>
            <label class="switch"><input type="checkbox" id="setStaffQualifiedLocked" ${isStaffQualifiedLocked(s) ? 'checked' : ''}><span class="slider"></span></label>
          </div>

          <div class="setting-row">
            <div><strong>3. ล็อกรอบการให้คะแนนของคณะกรรมการ (ห้ามเพิ่ม/แก้ไขคะแนนย้อนหลัง)</strong><div style="font-size:0.84rem; color:var(--ink-muted);">เปิดสวิตช์นี้เมื่อสิ้นสุดรอบคัดเลือกหรือก่อนประกาศผล เพื่อความโปร่งใสและป้องกันการแก้ไขคะแนนย้อนหลัง</div></div>
            <label class="switch"><input type="checkbox" id="setEvalLocked" ${s.evaluationLocked === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
          </div>

          <div class="setting-row">
            <div><strong>4. เปิดเผยแพร่หน้า "ประกาศผลผู้ได้รับรางวัล" และผลการพิจารณา</strong><div style="font-size:0.84rem; color:var(--ink-muted);">กำหนดประกาศผล: <strong>${esc(U.formatAnnouncementDateLabel(s.announcementDateText))}</strong></div></div>
            <label class="switch"><input type="checkbox" id="setAnnPub" ${s.announcementPublished === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
          </div>

          <div class="setting-row">
            <div><strong>5. เปิดระบบ "ตอบรับการเข้ารับรางวัล &amp; ชำระเงิน/แนบสลิป" พร้อมประกาศผล</strong><div style="font-size:0.84rem; color:var(--ink-muted);">เปิดใช้งานอัตโนมัติพร้อมหน้าประกาศผล (แอดมินสามารถสั่งปิดชั่วคราวได้ที่สวิตช์นี้)</div></div>
            <label class="switch"><input type="checkbox" id="setConfOpen" ${s.confirmationOpen !== 'FALSE' ? 'checked' : ''}><span class="slider"></span></label>
          </div>

          <div class="form-grid" style="margin-top:20px; padding-top:18px; border-top:1px solid var(--border-hairline);">
            <div class="field">
              <label for="setEvalMode">รูปแบบการให้คะแนนของคณะกรรมการ (แนบท้าย 1–2)</label>
              <select id="setEvalMode">
                <option value="all" ${s.evalMode === 'all' ? 'selected' : ''}>รองรับทั้ง 2 แบบ (ละเอียด 20 ข้อ / รวมเป็นรายด้าน — จริยากรเป็น ผ่าน/ไม่ผ่าน อัตโนมัติ)</option>
                <option value="detailed" ${s.evalMode === 'detailed' ? 'selected' : ''}>บังคับให้คะแนนละเอียดตามตัวชี้วัดในประกาศ</option>
                <option value="domain" ${s.evalMode === 'domain' ? 'selected' : ''}>บังคับให้คะแนนรวมเป็นรายด้าน</option>
              </select>
            </div>
            <div class="field">
              <label for="setThreshold">เกณฑ์คะแนนผ่านการคัดเลือก (แนบท้าย 1–2 ร้อยละ %)</label>
              <input type="number" id="setThreshold" min="0" max="100" value="${esc(getEffectiveThreshold(s))}">
            </div>
            <div class="field">
              <label for="setPsFallbackThreshold">เกณฑ์สิทธิ์โอนเพชรเสมา → ราชธานี (ร้อยละ %)</label>
              <input type="number" id="setPsFallbackThreshold" min="0" max="100" value="${esc(s.psFallbackThreshold || '85')}">
            </div>
            <div class="field">
              <label for="setCertFee">ค่าจัดทำเกียรติบัตร (บาท)</label>
              <input type="number" id="setCertFee" min="0" value="${esc(getEffectiveFee(s.certFeeAmount, 100))}">
            </div>
            <div class="field">
              <label for="setPlaqueFee">ค่าจัดทำโล่รางวัล (บาท)</label>
              <input type="number" id="setPlaqueFee" min="0" value="${esc(getEffectiveFee(s.plaqueFeeAmount, 1000))}">
            </div>
            <div class="field">
              <label for="setPlaqueBoxFee">ค่าจัดทำโล่รางวัลพร้อมกล่อง (บาท)</label>
              <input type="number" id="setPlaqueBoxFee" min="0" value="${esc(getEffectiveFee(s.plaqueBoxFeeAmount, 1200))}">
            </div>
            <div class="field">
              <label for="setShipFee">ค่าจัดส่งไปรษณีย์ เฉพาะรางวัลอุบลคุรุคุณากรราชธานีและรางวัลอุบลเสมาคุณูปการ (บาท)</label>
              <input type="number" id="setShipFee" min="0" value="${esc(getEffectiveFee(s.shippingFeeAmount, 100))}">
            </div>
            <div class="field full" style="background:var(--gold-50); border:1px solid var(--gold-400); border-radius:var(--radius-md); padding:16px 18px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                <strong style="color:var(--purple-950);">กำหนดวัน–เวลาเปิด/ปิดระบบ (รองรับมติขยายเวลาทันทีโดยไม่ต้องแก้โค้ด — แบนเนอร์และปุ่มหน้าเว็บเปลี่ยนอัตโนมัติ)</strong>
                <button type="button" class="btn btn-gold btn-sm" id="btnPresetOfficialExtension">${U.icon('calendar', 14)} กรอกค่าตามประกาศขยายเวลา (30 ธ.ค. 69 เวลา 12.00 น. / ประกาศผล 4 ม.ค. 70)</button>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label for="setAppCloseIso">วัน–เวลาปิดรับสมัครรายใหม่ (ใช้คู่กับสวิตช์ข้อ 1)</label>
                  <input type="datetime-local" id="setAppCloseIso" value="${esc(U.normalizeApplicationCloseIso(s.applicationCloseIso).slice(0, 16))}">
                  <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:3px;">ประกาศขยายเวลา: 30 ธ.ค. 2569 เวลา 12.00 น. (เดิม 25 ธ.ค. 2569 เวลา 23.59 น.)</div>
                </div>
                <div class="field">
                  <label for="setSupplementDeadline">วัน–เวลาปิดรับ “เอกสารเพิ่มเติม” (ผู้ที่มีรหัสใบสมัครแล้ว)</label>
                  <input type="datetime-local" id="setSupplementDeadline" value="${esc(U.normalizeSupplementIso(s.supplementDeadlineIso).slice(0, 16))}">
                  <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:3px;">ประกาศขยายเวลา: 30 ธ.ค. 2569 เวลา 12.00 น.</div>
                </div>
                <div class="field">
                  <label for="setServiceCutoffDate">วันตัดยอดนับอายุราชการ / อายุงาน</label>
                  <input type="date" id="setServiceCutoffDate" value="${esc(String(s.applicationDeadline || '2026-12-25').slice(0, 10))}">
                  <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:3px;">คงยึด 25 ธ.ค. 2569 ตามประกาศเดิมทุกประการ</div>
                </div>
                <div class="field">
                  <label for="setAnnUnlockIso">วัน–เวลาปลดล็อกหน้าประกาศผลรางวัล</label>
                  <input type="datetime-local" id="setAnnUnlockIso" value="${esc(U.normalizeAnnouncementUnlockIso(s.announcementUnlockIso).slice(0, 16))}">
                  <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:3px;">ประกาศขยายเวลา: 4 ม.ค. 2570 เวลา 00.00 น.</div>
                </div>
                <div class="field full">
                  <label for="setAnnDateText">ข้อความกำหนดวันประกาศผล (แสดงบนหน้าแรก / ป็อปอัพ / หน้าประกาศผล)</label>
                  <input type="text" id="setAnnDateText" value="${esc(U.formatAnnouncementDateLabel(s.announcementDateText))}" placeholder="เช่น ภายในวันที่ 4 มกราคม 2570">
                </div>
                <div class="field full">
                  <label for="setHeroBannerMode">รูปแบบแบนเนอร์หน้าแรก (สไลด์ที่ 1 — ปรับสลับได้ทันทีไม่ต้องแก้โค้ด)</label>
                  <select id="setHeroBannerMode">
                    <option value="auto" ${(s.heroBannerMode || 'auto') === 'auto' ? 'selected' : ''}>อัตโนมัติตามเวลา (แนะนำ: ถึง 1 ม.ค. 2570 เวลา 00.00 น. เปลี่ยนเป็นแบนเนอร์ประกาศผลพร้อมพลุฉลองทันที)</option>
                    <option value="announced_fireworks" ${s.heroBannerMode === 'announced_fireworks' ? 'selected' : ''}>ประกาศรายชื่อผู้ผ่านการประเมิน (95 คะแนนขึ้นไป) พร้อมพลุฉลอง (แสดงทันที)</option>
                    <option value="closed_thanks" ${s.heroBannerMode === 'closed_thanks' ? 'selected' : ''}>ปิดรับสมัครอย่างเป็นทางการ • ขอขอบพระคุณ</option>
                    <option value="extension" ${s.heroBannerMode === 'extension' ? 'selected' : ''}>ขยายเวลารับสมัครออนไลน์</option>
                  </select>
                  <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:4px;">เมื่อเลือกแบบอัตโนมัติ พอถึงวันที่ 1 ม.ค. 2570 เวลา 00.00 น. แบนเนอร์หน้าแรกจะเปลี่ยนเป็นแบนเนอร์ประกาศผลพร้อมพลุฉลอง และเปิดตัวนับเวลาสู่วันพิธีมอบรางวัล 16 ม.ค. 2570 ทันที</div>
                </div>
              </div>
            </div>
            <div class="field full">
              <label for="setContact">เบอร์โทร / ช่องทางติดต่อสอบถาม</label>
              <input type="text" id="setContact" value="${esc(s.contactPhone || '')}">
            </div>
            <div class="field full">
              <label for="setPlaqueInfo">คำชี้แจงอัตราและช่องทางชำระเงิน</label>
              <textarea id="setPlaqueInfo" rows="2">${esc(s.plaquePaymentInfo || '')}</textarea>
            </div>
          </div>

          <div style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnRecalcAllEvals">${U.icon('refresh', 14)} คำนวณผลผ่าน/ไม่ผ่าน และสิทธิ์โอนราชธานีใหม่ทั้งระบบ</button>
          </div>

          <!-- ส่วนตั้งค่าแจ้งเตือนเรียลไทม์ผ่าน Telegram Bot (ฟรี 100% ไม่จำกัดข้อความ) -->
          <div style="margin-top:22px; padding:18px; background:var(--purple-50); border:1px solid var(--purple-100); border-radius:var(--radius-md);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap;">
              <div>
                <strong style="color:var(--purple-950); display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} การแจ้งเตือนเรียลไทม์เข้ามือถือผ่าน Telegram Bot (ฟรี 100% ไม่จำกัดจำนวน)</strong>
                <div style="font-size:0.83rem; color:var(--ink-muted);">เด้งแจ้งเตือนเข้ากลุ่ม Telegram เจ้าหน้าที่/แอดมินทันทีที่มีผู้ยื่นใบสมัครใหม่ (ดูวิธีขอ Token &amp; Chat ID ในคู่มือจับมือทำ ใช้เวลา 2 นาที)</div>
              </div>
              <label class="switch"><input type="checkbox" id="setTgEnabled" ${s.telegramEnabled === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="setTgToken">Telegram Bot Token (จาก @BotFather)</label>
                <input type="text" id="setTgToken" value="${esc(s.telegramBotToken || '')}" placeholder="เช่น 7123456789:AAHxxxxxxxxxxxxxxxx">
              </div>
              <div class="field">
                <label for="setTgChatId">Telegram Group / Chat ID</label>
                <input type="text" id="setTgChatId" value="${esc(s.telegramChatId || '')}" placeholder="เช่น -1001234567890">
              </div>
            </div>
            <div style="margin-top:12px;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnTestTelegram">${U.icon('send', 14)} ทดสอบส่งข้อความแจ้งเตือนเข้า Telegram</button>
            </div>
          </div>

          <!-- ส่วนตั้งค่าบอทตอบสถานะใบสมัครอัตโนมัติใน LINE OA (ฟรี 100% — ใช้ Reply API ไม่เสียโควตา) -->
          <div style="margin-top:18px; padding:18px; background:#ECFDF3; border:1px solid #86EFAC; border-radius:var(--radius-md);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap;">
              <div>
                <strong style="color:#065F46; display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} บอทตอบสถานะใบสมัครอัตโนมัติใน LINE OA (ฟรี 100% ไม่เสียโควตาข้อความ)</strong>
                <div style="font-size:0.83rem; color:#047857;">เมื่อผู้สมัครพิมพ์ <strong>รหัสใบสมัคร / เลข 13 หลัก / ชื่อ–นามสกุล</strong> ในแชท LINE OA บอทจะตอบการ์ดสถานะทันทีโดยไม่รบกวนแชทสอบถามทั่วไปของเจ้าหน้าที่</div>
              </div>
              <label class="switch"><input type="checkbox" id="setLineOaEnabled" ${s.lineOaEnabled === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>
            <div class="form-grid">
              <div class="field span-2">
                <label for="setLineToken">LINE Channel Access Token (Long-lived จาก LINE Developers Console)</label>
                <input type="password" id="setLineToken" value="${esc(s.lineChannelAccessToken || '')}" placeholder="วาง Channel access token ที่นี่...">
              </div>
              <div class="field span-2">
                <label for="setLineWebhookUrl">Webhook URL (คัดลอกลิงก์นี้ไปวางใน LINE Developers → Messaging API → Webhook URL)</label>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  <input type="text" id="setLineWebhookUrl" value="${esc(window.APP_ENV.GAS_URL || '')}" readonly style="flex:1; min-width:220px; background:#FFFFFF;">
                  <button type="button" class="btn btn-secondary btn-sm" id="btnCopyLineWebhook">คัดลอก Webhook URL</button>
                </div>
              </div>
            </div>
            <div style="margin-top:12px;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnTestLineOa">${U.icon('checkCircle', 14)} ทดสอบเชื่อมต่อ LINE OA Bot</button>
            </div>
          </div>

          <!-- ส่วนตั้งค่าตอบรับล่วงหน้า 4 รางวัล (ยกเว้นเพชรเสมา) + ควบคุมตัวเลือกเกียรติบัตรและอีเมลแจ้งตอบรับ -->
          <div style="margin-top:18px; padding:18px; background:#FFFBEB; border:1.5px solid #FCD34D; border-radius:var(--radius-md);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap; padding-bottom:12px; border-bottom:1px solid #FDE68A;">
              <div>
                <strong style="color:#92400E; display:flex; align-items:center; gap:7px;">${U.icon('award', 16)} เปิดตอบรับล่วงหน้า 4 รางวัลที่ผ่านตรวจเอกสารแล้ว (ล็อกเฉพาะรางวัลอุบลคุรุคุณากรเพชรเสมา)</strong>
                <div style="font-size:0.83rem; color:#78350F;">เปิดให้ผู้ผ่านตรวจเอกสารในรางวัลอุบลคุรุคุณากรราชธานี, รางวัลอุบลเสมาคุณูปการ, รางวัลอุบลเสมาปูชนียกร และรางวัลอุบลเสมาจริยากร เข้ากรอกแบบตอบรับได้ทันที (ส่วนรางวัลอุบลคุรุคุณากรเพชรเสมาล็อกไว้จนถึง 29 ธ.ค. 2569 เสมอ)</div>
              </div>
              <label class="switch"><input type="checkbox" id="setEarlyConfirmEnabled" ${String(s.earlyConfirmEnabled !== undefined && s.earlyConfirmEnabled !== '' ? s.earlyConfirmEnabled : 'TRUE').toUpperCase() !== 'FALSE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap; padding-bottom:12px; border-bottom:1px solid #FDE68A;">
              <div>
                <strong style="color:#9A3412; display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} ส่งอีเมลเชิญตอบรับล่วงหน้าอัตโนมัติ (แนะนำ: ปิดไว้ชั่วคราวตามนโยบาย)</strong>
                <div style="font-size:0.83rem; color:#7C2D12;">ปิด = <strong>ระงับการส่งอีเมลเชิญตอบรับล่วงหน้าทั้งหมด</strong> ให้ผู้สมัครเข้ามาเช็คสถานะหน้าเว็บเองหรือเข้าผ่านลิงก์ตรง (หมายเหตุ: อีเมลแจ้งขอเอกสารเพิ่มเติมยังคงทำงานปกติ 100%)</div>
              </div>
              <label class="switch"><input type="checkbox" id="setEarlyConfirmEmailAutoSend" ${String(s.earlyConfirmEmailAutoSend || '').toUpperCase() === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:14px; flex-wrap:wrap; padding-bottom:12px; border-bottom:1px solid #FDE68A;">
              <div>
                <strong style="color:#4C1D95; display:flex; align-items:center; gap:7px;">${U.icon('award', 16)} เปิดตัวเลือก “เกียรติบัตร (100 บาท)” ในหน้าแบบตอบรับ</strong>
                <div style="font-size:0.83rem; color:#5B21B6;">ปิด = <strong>ตัดตัวเลือกเกียรติบัตรออก</strong> เหลือเฉพาะ <strong>โล่รางวัล (1,000 บาท)</strong> และ <strong>โล่รางวัลพร้อมกล่อง (1,200 บาท)</strong> (ข้อมูลผู้ที่เคยชำระเกียรติบัตรไปแล้วก่อนหน้านี้ยังคงอยู่ในบัญชีครบถ้วน)</div>
              </div>
              <label class="switch"><input type="checkbox" id="setCertOptionEnabled" ${String(s.certOptionEnabled || '').toUpperCase() === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; flex-wrap:wrap;">
              <div>
                <strong style="color:#1E3A8A; display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} Brevo Email API (ฟรี 300 ฉบับ/วัน — ท่อส่งอีเมลเสริม)</strong>
                <div style="font-size:0.83rem; color:#1E40AF;">ใช้เป็นท่อสำรองเมื่อท่อ Gmail เต็ม หรือส่งอีเมลเชิญตอบรับเมื่อเปิดสวิตช์ด้านบน</div>
              </div>
              <label class="switch"><input type="checkbox" id="setBrevoEnabled" ${s.brevoEnabled === 'TRUE' ? 'checked' : ''}><span class="slider"></span></label>
            </div>
            <div class="form-grid">
              <div class="field span-2">
                <label for="setBrevoApiKey">Brevo API Key (ขึ้นต้นด้วย xkeysib-... จาก app.brevo.com → SMTP &amp; API → API Keys)</label>
                <input type="password" id="setBrevoApiKey" value="${esc(s.brevoApiKey || '')}" placeholder="xkeysib-xxxxxxxxxxxxxxxxxxxxxxxx">
              </div>
              <div class="field">
                <label for="setBrevoSenderEmail">อีเมลผู้ส่งที่ยืนยันใน Brevo แล้ว (Sender Email)</label>
                <input type="email" id="setBrevoSenderEmail" value="${esc(s.brevoSenderEmail || '')}" placeholder="เช่น yourname@gmail.com">
              </div>
              <div class="field">
                <label for="setBrevoSenderName">ชื่อผู้ส่งที่แสดงในอีเมล</label>
                <input type="text" id="setBrevoSenderName" value="${esc(s.brevoSenderName || 'ระบบคัดเลือกรางวัลบุคลากรดีเด่น ศธจ.อุบลราชธานี')}">
              </div>
            </div>
            <div style="margin-top:12px;">
              <button type="button" class="btn btn-secondary btn-sm" id="btnTestBrevo">${U.icon('send', 14)} ทดสอบส่งอีเมลผ่าน Brevo (ส่งเข้าอีเมลผู้ส่ง)</button>
            </div>
          </div>

          <!-- ส่วนตั้งค่าท่อส่งอีเมล Gmail สำรอง 4 บัญชี (Auto-Failover +400 ฉบับ/วัน ฟรี 100% ไม่ติดรีวิวสแปม!) -->
          <div style="margin-top:18px; padding:18px; background:#EEF2FF; border:1.5px solid #A5B4FC; border-radius:var(--radius-md);">
            <div style="margin-bottom:12px;">
              <strong style="color:#1E1B4B; display:flex; align-items:center; gap:7px;">${U.icon('send', 16)} ท่อส่งอีเมล Gmail สำรอง 4 บัญชี (สลับท่ออัตโนมัติ Auto-Failover ฟรี +400 ฉบับ/วัน!)</strong>
              <div style="font-size:0.83rem; color:#3730A3; margin-top:3px;">
                เมื่อโควตา Gmail หลัก (100/วัน) เต็ม ระบบจะสลับไปส่งแจ้งขอเอกสารเพิ่มเติมผ่าน <strong>Gmail สำรอง #1 → #2 → #3 → #4 → Brevo</strong> ให้อัตโนมัติ (วางโค้ด <code>gas/EmailRelay.gs</code> ในบัญชีสำรองแล้วนำ Web App URL มาวางด้านล่าง)
              </div>
            </div>
            <div class="form-grid">
              <div class="field span-2">
                <label for="setEmailRelay1">ท่อสำรอง #1 — ubonpeo.moe@gmail.com (Web App URL ลงท้าย /exec)</label>
                <input type="url" id="setEmailRelay1" value="${esc(s.emailRelayUrl1 || '')}" placeholder="https://script.google.com/macros/s/xxxxx/exec">
              </div>
              <div class="field span-2">
                <label for="setEmailRelay2">ท่อสำรอง #2 — khanittha.harasan@gmail.com (Web App URL ลงท้าย /exec)</label>
                <input type="url" id="setEmailRelay2" value="${esc(s.emailRelayUrl2 || '')}" placeholder="https://script.google.com/macros/s/xxxxx/exec">
              </div>
              <div class="field span-2">
                <label for="setEmailRelay3">ท่อสำรอง #3 — kumwahn.khanittha@gmail.com (Web App URL ลงท้าย /exec)</label>
                <input type="url" id="setEmailRelay3" value="${esc(s.emailRelayUrl3 || '')}" placeholder="https://script.google.com/macros/s/xxxxx/exec">
              </div>
              <div class="field span-2">
                <label for="setEmailRelay4">ท่อสำรอง #4 — kumwahnharasan3@gmail.com (Web App URL ลงท้าย /exec)</label>
                <input type="url" id="setEmailRelay4" value="${esc(s.emailRelayUrl4 || '')}" placeholder="https://script.google.com/macros/s/xxxxx/exec">
              </div>
              <div class="field">
                <label for="setEmailRelaySecret">รหัสลับเชื่อมต่อท่อสำรอง (ต้องตรงกับ RELAY_SECRET ใน EmailRelay.gs)</label>
                <input type="text" id="setEmailRelaySecret" value="${esc(s.emailRelaySecret || 'UBN69-PEO-RELAY-2569')}">
              </div>
            </div>
            <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-primary btn-sm" id="btnTestEmailRelays">${U.icon('checkCircle', 14)} ตรวจโควตาคงเหลือ &amp; ทดสอบเชื่อมต่อทั้ง 4 ท่อสำรอง</button>
            </div>
            <div id="emailRelayStatusBox" style="margin-top:10px;"></div>
          </div>

          <div style="display:flex; justify-content:flex-end; margin-top:20px;">
            <button type="submit" class="btn btn-primary" id="btnSaveSettings">${U.icon('checkCircle', 17)} บันทึกการตั้งค่าระบบทั้งหมด</button>
          </div>
        </form>
      </div>
    `;

    host.querySelector('#btnTestConn')?.addEventListener('click', async () => {
      const r = await window.ApiClient.call('health', {}, 'GET');
      window.App.toast(r.ok ? `เชื่อมต่อสำเร็จ! โหมด: ${r.mode || 'Google Apps Script จริง'} • Drive เชื่อมต่อแล้ว` : (r.error || 'เชื่อมต่อไม่สำเร็จ'), r.ok ? 'ok' : 'err');
    });

    host.querySelector('#btnPresetOfficialExtension')?.addEventListener('click', () => {
      const swOpen = host.querySelector('#setAppOpen');
      const swLock = host.querySelector('#setStaffQualifiedLocked');
      const elApp = host.querySelector('#setAppCloseIso');
      const elSupp = host.querySelector('#setSupplementDeadline');
      const elCut = host.querySelector('#setServiceCutoffDate');
      const elAnn = host.querySelector('#setAnnUnlockIso');
      const elAnnTxt = host.querySelector('#setAnnDateText');
      if (swOpen) swOpen.checked = true;
      if (swLock) swLock.checked = true;
      if (elApp) elApp.value = '2026-12-30T12:00';
      if (elSupp) elSupp.value = '2026-12-30T12:00';
      if (elCut) elCut.value = '2026-12-25';
      if (elAnn) elAnn.value = '2027-01-04T00:00';
      if (elAnnTxt) elAnnTxt.value = 'ภายในวันที่ 4 มกราคม 2570';
      window.App.toast('กรอกกำหนดการตามประกาศขยายเวลา (30 ธ.ค. 69 เวลา 12.00 น. / ประกาศผล 4 ม.ค. 70) แล้ว — กดปุ่ม “บันทึกการตั้งค่าระบบทั้งหมด” ด้านล่างเพื่อเปิดใช้งานทันที', 'ok');
    });

    host.querySelector('#btnTestTelegram')?.addEventListener('click', async () => {
      const r = await window.ApiClient.call('adminTestTelegram', {
        telegramBotToken: host.querySelector('#setTgToken').value.trim(),
        telegramChatId: host.querySelector('#setTgChatId').value.trim()
      });
      window.App.toast(r.ok ? r.message : r.error, r.ok ? 'ok' : 'err');
    });

    host.querySelector('#btnCopyLineWebhook')?.addEventListener('click', async () => {
      const val = host.querySelector('#setLineWebhookUrl')?.value || '';
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        window.App.toast('คัดลอก Webhook URL เรียบร้อยแล้ว นำไปวางใน LINE Developers ได้เลยครับ', 'ok');
      } catch (err) {
        host.querySelector('#setLineWebhookUrl')?.select();
        document.execCommand('copy');
        window.App.toast('คัดลอก Webhook URL เรียบร้อยแล้ว', 'ok');
      }
    });

    host.querySelector('#btnTestLineOa')?.addEventListener('click', async () => {
      const r = await window.ApiClient.call('adminTestLineOaBot', {
        lineChannelAccessToken: host.querySelector('#setLineToken').value.trim()
      });
      window.App.toast(r.ok ? r.message : r.error, r.ok ? 'ok' : 'err');
    });

    host.querySelector('#btnTestBrevo')?.addEventListener('click', async () => {
      const btn = host.querySelector('#btnTestBrevo');
      btn.disabled = true;
      btn.textContent = 'กำลังทดสอบส่งอีเมลผ่าน Brevo...';
      const r = await window.ApiClient.call('adminTestBrevoEmail', {
        brevoApiKey: host.querySelector('#setBrevoApiKey').value.trim(),
        brevoSenderEmail: host.querySelector('#setBrevoSenderEmail').value.trim(),
        brevoSenderName: host.querySelector('#setBrevoSenderName').value.trim()
      });
      btn.disabled = false;
      btn.innerHTML = `${U.icon('send', 14)} ทดสอบส่งอีเมลผ่าน Brevo (ส่งเข้าอีเมลผู้ส่ง)`;
      window.App.toast(r.ok ? r.message : r.error, r.ok ? 'ok' : 'err');
    });

    host.querySelector('#btnTestEmailRelays')?.addEventListener('click', async () => {
      const btn = host.querySelector('#btnTestEmailRelays');
      const box = host.querySelector('#emailRelayStatusBox');
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจโควตาทั้ง 4 บัญชีสำรอง...';
      const relayUrls = [
        host.querySelector('#setEmailRelay1')?.value.trim() || '',
        host.querySelector('#setEmailRelay2')?.value.trim() || '',
        host.querySelector('#setEmailRelay3')?.value.trim() || '',
        host.querySelector('#setEmailRelay4')?.value.trim() || ''
      ];
      const r = await window.ApiClient.call('adminTestEmailRelays', {
        relayUrls,
        emailRelaySecret: host.querySelector('#setEmailRelaySecret')?.value.trim() || 'UBN69-PEO-RELAY-2569'
      });
      btn.disabled = false;
      btn.innerHTML = `${U.icon('checkCircle', 14)} ตรวจโควตาคงเหลือ &amp; ทดสอบเชื่อมต่อทั้ง 4 ท่อสำรอง`;
      if (!r.ok) {
        window.App.toast(r.error || 'ตรวจสอบไม่สำเร็จ', 'err');
        return;
      }
      if (box) {
        box.innerHTML = `
          <div style="background:#FFFFFF; border:1px solid #C7D2FE; border-radius:10px; padding:12px 14px; font-size:0.84rem;">
            <div style="font-weight:700; color:#1E1B4B; margin-bottom:8px;">
              โควตารวมทั้งหมดวันนี้: <span style="color:#059669; font-size:1rem;">${Number(r.totalCombinedQuota || 0).toLocaleString()} ฉบับ</span>
              (Gmail หลัก ${Number(r.primaryRemainingQuota || 0)} + สำรอง ${Number(r.totalBackupQuota || 0)} ฉบับ)
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${(r.relays || []).map(x => `
                <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:5px 8px; border-radius:6px; background:${x.ok ? '#ECFDF3' : (x.configured ? '#FEF2F2' : '#F8FAFC')};">
                  <span><strong>ท่อ #${x.slot}:</strong> ${esc(x.senderEmail || x.hintEmail)}</span>
                  <span style="font-weight:600; color:${x.ok ? '#065F46' : (x.configured ? '#B91C1C' : '#64748B')};">${esc(x.status)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }
      window.App.toast(`ตรวจสอบครบแล้ว! โควตาส่งอีเมลรวมวันนี้ ${Number(r.totalCombinedQuota || 0).toLocaleString()} ฉบับ`, 'ok');
    });

    host.querySelector('#btnRecalcAllEvals')?.addEventListener('click', async () => {
      if (!confirm('คำนวณผลผ่าน/ไม่ผ่านและสิทธิ์โอนราชธานีใหม่ทุกรายการตามเกณฑ์คะแนนที่บันทึกไว้ใช่หรือไม่?')) return;
      const r = await window.ApiClient.call('adminRecalculateAllEvaluations', {});
      if (r.ok) {
        window.App.toast(`คำนวณผลประเมินใหม่เรียบร้อยแล้ว ${r.updatedCount} รายการ`, 'ok');
        renderPortal(root, { forceNetwork: true });
      } else {
        window.App.toast(r.error || 'คำนวณใหม่ไม่สำเร็จ', 'err');
      }
    });

    host.querySelector('#settingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = host.querySelector('#btnSaveSettings');
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'กำลังบันทึกการตั้งค่าระบบ...';
      }
      const r = await window.ApiClient.call('adminUpdateSettings', {
        settings: {
          applicationOpen: host.querySelector('#setAppOpen').checked ? 'TRUE' : 'FALSE',
          staffQualifiedLocked: host.querySelector('#setStaffQualifiedLocked')?.checked ? 'TRUE' : 'FALSE',
          evaluationLocked: host.querySelector('#setEvalLocked').checked ? 'TRUE' : 'FALSE',
          announcementPublished: host.querySelector('#setAnnPub').checked ? 'TRUE' : 'FALSE',
          confirmationOpen: host.querySelector('#setConfOpen').checked ? 'TRUE' : 'FALSE',
          plaqueOrderOpen: 'TRUE',
          evalMode: host.querySelector('#setEvalMode').value,
          evalPassThreshold: host.querySelector('#setThreshold').value,
          psFallbackThreshold: host.querySelector('#setPsFallbackThreshold').value,
          certFeeAmount: host.querySelector('#setCertFee').value,
          plaqueFeeAmount: host.querySelector('#setPlaqueFee').value,
          plaqueBoxFeeAmount: host.querySelector('#setPlaqueBoxFee').value,
          shippingFeeAmount: host.querySelector('#setShipFee').value,
          contactPhone: host.querySelector('#setContact').value.trim(),
          plaquePaymentInfo: host.querySelector('#setPlaqueInfo').value.trim(),
          telegramEnabled: host.querySelector('#setTgEnabled').checked ? 'TRUE' : 'FALSE',
          telegramBotToken: host.querySelector('#setTgToken').value.trim(),
          telegramChatId: host.querySelector('#setTgChatId').value.trim(),
          lineOaEnabled: host.querySelector('#setLineOaEnabled').checked ? 'TRUE' : 'FALSE',
          lineChannelAccessToken: host.querySelector('#setLineToken').value.trim(),
          earlyConfirmEnabled: host.querySelector('#setEarlyConfirmEnabled').checked ? 'TRUE' : 'FALSE',
          earlyConfirmAwardsV2: 'RT,KN,PC,JR',
          earlyConfirmEmailAutoSend: host.querySelector('#setEarlyConfirmEmailAutoSend')?.checked ? 'TRUE' : 'FALSE',
          certOptionEnabled: host.querySelector('#setCertOptionEnabled')?.checked ? 'TRUE' : 'FALSE',
          brevoEnabled: host.querySelector('#setBrevoEnabled').checked ? 'TRUE' : 'FALSE',
          brevoApiKey: host.querySelector('#setBrevoApiKey').value.trim(),
          brevoSenderEmail: host.querySelector('#setBrevoSenderEmail').value.trim(),
          brevoSenderName: host.querySelector('#setBrevoSenderName').value.trim(),
          applicationCloseIso: (host.querySelector('#setAppCloseIso')?.value || '2026-12-30T12:00') + ':00+07:00',
          heroBannerMode: host.querySelector('#setHeroBannerMode')?.value || 'auto',
          applicationDeadline: host.querySelector('#setServiceCutoffDate')?.value || '2026-12-25',
          announcementUnlockIso: (host.querySelector('#setAnnUnlockIso')?.value || '2027-01-04T00:00') + ':00+07:00',
          announcementDateText: host.querySelector('#setAnnDateText')?.value.trim() || 'ภายในวันที่ 4 มกราคม 2570',
          supplementDeadlineIso: (host.querySelector('#setSupplementDeadline')?.value || '2026-12-30T12:00') + ':00+07:00',
          emailRelayUrl1: host.querySelector('#setEmailRelay1')?.value.trim() || '',
          emailRelayUrl2: host.querySelector('#setEmailRelay2')?.value.trim() || '',
          emailRelayUrl3: host.querySelector('#setEmailRelay3')?.value.trim() || '',
          emailRelayUrl4: host.querySelector('#setEmailRelay4')?.value.trim() || '',
          emailRelaySecret: host.querySelector('#setEmailRelaySecret')?.value.trim() || 'UBN69-PEO-RELAY-2569'
        }
      });
      if (r.ok) {
        window.App.toast('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว', 'ok');
        window.App.refreshBootstrap(true);
        renderPortal(root, { forceNetwork: true });
      } else {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `${U.icon('checkCircle', 17)} บันทึกการตั้งค่าระบบทั้งหมด`;
        }
        window.App.toast(r.error, 'err');
      }
    });
  }

  // ==========================================================================
  // 9. ADMIN TAB: แดชบอร์ดสรุปผลประเมินความพึงพอใจ (+ ปริ้นรายงาน PDF ทางการ) & Audit Logs
  // ==========================================================================
  function computeSurveyAnalytics(surveys) {
    const n = surveys.length;
    const calcMeanSd = (vals) => {
      if (!vals.length) return { mean: 0, sd: 0, pct: 0 };
      const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
      const variance = vals.length > 1
        ? vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (vals.length - 1)
        : 0;
      return { mean, sd: Math.sqrt(variance), pct: (mean / 5) * 100 };
    };

    const items = SURVEY_Q_META.map(q => {
      const vals = surveys.map(x => Number(x[q.key] || 0)).filter(v => v >= 1 && v <= 5);
      const st = calcMeanSd(vals);
      return {
        key: q.key,
        short: q.short,
        full: q.full,
        n: vals.length,
        mean: st.mean,
        sd: st.sd,
        pct: st.pct,
        level: vals.length ? getLikertLevel(st.mean) : '-'
      };
    });

    const overallVals = surveys.map(x => Number(x.avgRating || 0)).filter(v => v > 0);
    const overall = calcMeanSd(overallVals);
    const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let totalAnswers = 0;
    surveys.forEach(s => {
      SURVEY_Q_META.forEach(q => {
        const v = Math.round(Number(s[q.key] || 0));
        if (v >= 1 && v <= 5) { dist[v]++; totalAnswers++; }
      });
    });

    const roleMap = {};
    const awardMap = {};
    const suggestions = [];
    surveys.forEach(s => {
      const role = String(s.respondentRole || 'ผู้ใช้งานระบบ').trim() || 'ผู้ใช้งานระบบ';
      roleMap[role] = (roleMap[role] || 0) + 1;
      const awCode = String(s.awardCode || 'ALL').trim().toUpperCase();
      const awLabel = awCode === 'ALL'
        ? 'ภาพรวมทั้งระบบ'
        : (D.AWARDS.find(a => a.code === awCode)?.name || awCode);
      awardMap[awLabel] = (awardMap[awLabel] || 0) + 1;
      const sug = String(s.suggestion || '').trim();
      if (sug && sug !== '-' && sug !== 'ไม่มี' && sug !== 'ไม่มีค่ะ' && sug !== 'ไม่มีครับ') {
        suggestions.push(s);
      }
    });

    const byRole = Object.keys(roleMap).map(k => ({ label: k, count: roleMap[k], pct: n ? (roleMap[k] / n) * 100 : 0 })).sort((a, b) => b.count - a.count);
    const byAward = Object.keys(awardMap).map(k => ({ label: k, count: awardMap[k], pct: n ? (awardMap[k] / n) * 100 : 0 })).sort((a, b) => b.count - a.count);

    return {
      n,
      items,
      overallMean: overall.mean,
      overallSd: overall.sd,
      overallPct: overall.pct,
      overallLevel: n ? getLikertLevel(overall.mean) : '-',
      dist,
      totalAnswers,
      byRole,
      byAward,
      suggestions
    };
  }

  function printSatisfactionReportPdf(surveys) {
    const an = computeSurveyAnalytics(surveys || []);
    const logoKsp = new URL('assets/logo-ksp.png', window.location.href).href;
    const logoUbn = new URL('assets/logo-ubnpeo.png', window.location.href).href;
    const logoProv = new URL('assets/logo-ubon.png', window.location.href).href;
    const nowStr = U.formatThaiDateTime(new Date().toISOString());

    const win = window.open('', '_blank');
    if (!win) {
      window.App.toast('กรุณาอนุญาต Pop-up ของเบราว์เซอร์เพื่อเปิดหน้ารายงาน PDF', 'err');
      return;
    }

    const distLabels = { 5: 'ระดับ 5 (มากที่สุด)', 4: 'ระดับ 4 (มาก)', 3: 'ระดับ 3 (ปานกลาง)', 2: 'ระดับ 2 (น้อย)', 1: 'ระดับ 1 (น้อยที่สุด)' };

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>รายงานสรุปผลประเมินความพึงพอใจในการใช้งานระบบ — ประจำปี 2569</title>
<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&family=Noto+Sans+Thai:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 13mm 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Google Sans','Noto Sans Thai',sans-serif; color: #1C132C; background: #EFEBF5; font-size: 12.5px; line-height: 1.55; }
  .toolbar { position: sticky; top: 0; z-index: 10; background: #2D1063; color: #FFFFFF; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .toolbar button { background: #D4AF37; color: #1F0B47; border: none; padding: 9px 18px; border-radius: 8px; font-weight: 700; font-family: inherit; cursor: pointer; font-size: 0.92rem; }
  .report-sheet { max-width: 210mm; margin: 16px auto; background: #FFFFFF; padding: 16mm 16mm 18mm; box-shadow: 0 6px 28px rgba(0,0,0,0.1); }
  .rep-header { text-align: center; border-bottom: 2.5px solid #2D1063; padding-bottom: 12px; margin-bottom: 16px; }
  .rep-logos { display: flex; justify-content: center; align-items: center; gap: 14px; margin-bottom: 8px; }
  .rep-logos img { height: 48px; width: auto; object-fit: contain; }
  .rep-title { font-size: 17px; font-weight: 700; color: #2D1063; margin: 0 0 3px; }
  .rep-sub { font-size: 13px; font-weight: 600; color: #3E1782; margin: 0 0 3px; }
  .rep-meta { font-size: 11px; color: #5D5173; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .kpi-box { border: 1.2px solid #D9CEF0; border-radius: 8px; padding: 9px 10px; text-align: center; background: #FAF8FE; }
  .kpi-box.main { background: #2D1063; color: #FFFFFF; border-color: #2D1063; }
  .kpi-box.main .k-lbl { color: #DDD0F7; }
  .kpi-box.main .k-val { color: #FDE047; }
  .k-lbl { font-size: 10.5px; color: #5D5173; }
  .k-val { font-size: 18px; font-weight: 700; color: #2D1063; font-variant-numeric: tabular-nums; margin-top: 2px; }
  h2 { font-size: 13.5px; color: #2D1063; border-left: 4px solid #D4AF37; padding-left: 8px; margin: 16px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11.8px; }
  th, td { border: 1px solid #D8CEE8; padding: 6px 8px; vertical-align: top; }
  th { background: #F3EEFC; color: #1F0B47; font-weight: 700; text-align: left; }
  .num { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar-bg { height: 8px; background: #EDE7F6; border-radius: 99px; overflow: hidden; margin-top: 4px; }
  .bar-fg { height: 100%; background: #4C1D95; border-radius: 99px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .sug-list { margin: 0; padding-left: 18px; font-size: 11.5px; }
  .sug-list li { margin-bottom: 4px; }
  .note-box { font-size: 10.5px; color: #5D5173; background: #FAF7F2; border: 1px solid #E5DDD2; border-radius: 6px; padding: 7px 10px; margin-top: 6px; }
  .sign-row { margin-top: 26px; display: flex; justify-content: flex-end; }
  .sign-box { text-align: center; width: 280px; font-size: 12px; line-height: 1.8; }
  @media print {
    body { background: #FFFFFF; }
    .toolbar { display: none !important; }
    .report-sheet { margin: 0; padding: 0; box-shadow: none; max-width: none; }
    tr, .kpi-row, .sign-row { break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>รายงานสรุปผลการประเมินความพึงพอใจในการใช้งานระบบ (รูปแบบ A4 ทางการ)</strong>
      <div style="font-size:0.82rem; color:#E8DCFA;">เลือกปลายทางเครื่องพิมพ์เป็น “บันทึกเป็น PDF (Save as PDF)” และเปิด “กราฟิกพื้นหลัง (Background graphics)” เพื่อความสวยงามสมบูรณ์</div>
    </div>
    <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึกเป็นไฟล์ PDF</button>
  </div>

  <div class="report-sheet">
    <div class="rep-header">
      <div class="rep-logos">
        <img src="${logoKsp}" alt="" onerror="this.style.display='none'">
        <img src="${logoUbn}" alt="" onerror="this.style.display='none'">
        <img src="${logoProv}" alt="" onerror="this.style.display='none'">
      </div>
      <h1 class="rep-title">รายงานสรุปผลการประเมินความพึงพอใจในการใช้งานระบบ</h1>
      <div class="rep-sub">ระบบการคัดเลือกรางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา ประจำปี 2569 จังหวัดอุบลราชธานี</div>
      <div class="rep-meta">งานวันครู ครั้งที่ 71 พ.ศ. 2570 • จัดทำโดย กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • ข้อมูล ณ วันที่ ${esc(nowStr)}</div>
    </div>

    <div class="kpi-row">
      <div class="kpi-box main"><div class="k-lbl">คะแนนความพึงพอใจเฉลี่ยรวม</div><div class="k-val">${an.n ? an.overallMean.toFixed(2) : '-'} / 5.00</div></div>
      <div class="kpi-box"><div class="k-lbl">คิดเป็นร้อยละความพึงพอใจ</div><div class="k-val">${an.n ? an.overallPct.toFixed(2) + '%' : '-'}</div></div>
      <div class="kpi-box"><div class="k-lbl">ระดับความพึงพอใจ</div><div class="k-val" style="font-size:16px;">${esc(an.overallLevel)}</div></div>
      <div class="kpi-box"><div class="k-lbl">จำนวนผู้ตอบแบบประเมิน</div><div class="k-val">${an.n.toLocaleString()} คน</div></div>
    </div>

    <h2>1. ตารางสรุปผลการประเมินความพึงพอใจจำแนกรายด้าน (จำนวนผู้ตอบ ${an.n.toLocaleString()} คน)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:52%;">รายการประเมินความพึงพอใจ</th>
          <th class="num" style="width:12%;">ค่าเฉลี่ย (x̄)</th>
          <th class="num" style="width:11%;">S.D.</th>
          <th class="num" style="width:12%;">ร้อยละ (%)</th>
          <th class="num" style="width:13%;">ระดับความพึงพอใจ</th>
        </tr>
      </thead>
      <tbody>
        ${an.items.map(it => `
          <tr>
            <td>
              ${esc(it.full)}
              <div class="bar-bg"><div class="bar-fg" style="width:${Math.min(100, it.pct).toFixed(1)}%;"></div></div>
            </td>
            <td class="num"><strong>${it.n ? it.mean.toFixed(2) : '-'}</strong></td>
            <td class="num">${it.n ? it.sd.toFixed(2) : '-'}</td>
            <td class="num">${it.n ? it.pct.toFixed(2) + '%' : '-'}</td>
            <td class="num"><strong>${esc(it.level)}</strong></td>
          </tr>
        `).join('')}
        <tr style="background:#F3EEFC; font-weight:700;">
          <td>รวมความพึงพอใจเฉลี่ยทุกด้าน</td>
          <td class="num">${an.n ? an.overallMean.toFixed(2) : '-'}</td>
          <td class="num">${an.n ? an.overallSd.toFixed(2) : '-'}</td>
          <td class="num">${an.n ? an.overallPct.toFixed(2) + '%' : '-'}</td>
          <td class="num">${esc(an.overallLevel)}</td>
        </tr>
      </tbody>
    </table>
    <div class="note-box">เกณฑ์การแปลความหมายค่าเฉลี่ย (Likert Scale 5 ระดับ): 4.51–5.00 = มากที่สุด | 3.51–4.50 = มาก | 2.51–3.50 = ปานกลาง | 1.51–2.50 = น้อย | 1.00–1.50 = น้อยที่สุด</div>

    <h2>2. การจำแนกผู้ตอบแบบประเมินและสัดส่วนการให้คะแนน</h2>
    <div class="two-col">
      <div>
        <table>
          <thead><tr><th>จำแนกตามสถานภาพผู้ประเมิน</th><th class="num">จำนวน (คน)</th><th class="num">ร้อยละ</th></tr></thead>
          <tbody>
            ${an.byRole.map(r => `<tr><td>${esc(r.label)}</td><td class="num">${r.count.toLocaleString()}</td><td class="num">${r.pct.toFixed(1)}%</td></tr>`).join('') || '<tr><td colspan="3" class="num">-</td></tr>'}
          </tbody>
        </table>
        <table>
          <thead><tr><th>สัดส่วนการให้คะแนนรายข้อ (รวม ${an.totalAnswers.toLocaleString()} คำตอบ)</th><th class="num">จำนวน</th><th class="num">ร้อยละ</th></tr></thead>
          <tbody>
            ${[5, 4, 3, 2, 1].map(lv => {
              const cnt = an.dist[lv] || 0;
              const p = an.totalAnswers ? (cnt / an.totalAnswers) * 100 : 0;
              return `<tr><td>${distLabels[lv]}</td><td class="num">${cnt.toLocaleString()}</td><td class="num">${p.toFixed(1)}%</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div>
        <table>
          <thead><tr><th>จำแนกตามประเภทรางวัลที่เกี่ยวข้อง</th><th class="num">จำนวน (คน)</th><th class="num">ร้อยละ</th></tr></thead>
          <tbody>
            ${an.byAward.map(r => `<tr><td>${esc(r.label)}</td><td class="num">${r.count.toLocaleString()}</td><td class="num">${r.pct.toFixed(1)}%</td></tr>`).join('') || '<tr><td colspan="3" class="num">-</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <h2>3. ข้อเสนอแนะเพิ่มเติมจากผู้ใช้งานระบบ (${an.suggestions.length.toLocaleString()} รายการ)</h2>
    ${an.suggestions.length ? `
      <ol class="sug-list">
        ${an.suggestions.slice(0, 80).map(s => `<li>${esc(s.suggestion)} <span style="color:#6C6082;">(${esc(s.respondentRole)} • ${s.avgRating}/5)</span></li>`).join('')}
      </ol>
      ${an.suggestions.length > 80 ? `<div class="note-box">แสดง 80 ข้อเสนอแนะแรกจากทั้งหมด ${an.suggestions.length} รายการ (สามารถ Export CSV เพื่อดูรายละเอียดทั้งหมดได้)</div>` : ''}
    ` : '<p style="color:#6C6082;">ยังไม่มีข้อเสนอแนะเพิ่มเติมจากผู้ใช้งาน</p>'}

    <div class="sign-row">
      <div class="sign-box">
        <div>รายงานโดย</div>
        <div style="margin-top:24px;">(....................................................................)</div>
        <div>กลุ่มบริหารงานบุคคล</div>
        <div>สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div>
      </div>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  }

  async function renderSurveysAndLogsTab(host) {
    const surveys = portalState.data.surveys || [];
    const an = computeSurveyAnalytics(surveys);
    const distLabels = { 5: '5 มากที่สุด', 4: '4 มาก', 3: '3 ปานกลาง', 2: '2 น้อย', 1: '1 น้อยที่สุด' };

    host.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('star', 20)} แดชบอร์ดสรุปผลประเมินความพึงพอใจในการใช้งานระบบ (${an.n.toLocaleString()} รายการ)</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-gold btn-sm" id="btnPrintSurveyPdf">${U.icon('printer', 15)} พิมพ์รายงานสรุปผล (PDF / A4)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportSurveyCsv">${U.icon('download', 15)} Export CSV ผลประเมินทั้งหมด</button>
          </div>
        </div>

        <!-- Executive KPI Cards -->
        <div class="sat-kpi-grid">
          <div class="sat-kpi-card accent">
            <span class="sat-kpi-label">คะแนนความพึงพอใจเฉลี่ยรวม</span>
            <span class="sat-kpi-val">${an.n ? an.overallMean.toFixed(2) : '-'} <small style="font-size:0.85rem; font-weight:500;">/ 5.00</small></span>
            <span class="sat-kpi-sub">ส่วนเบี่ยงเบนมาตรฐาน S.D. = ${an.n ? an.overallSd.toFixed(2) : '-'}</span>
          </div>
          <div class="sat-kpi-card">
            <span class="sat-kpi-label">คิดเป็นร้อยละความพึงพอใจ</span>
            <span class="sat-kpi-val" style="color:var(--ok-ink);">${an.n ? an.overallPct.toFixed(2) + '%' : '-'}</span>
            <span class="sat-kpi-sub">เทียบคะแนนเต็ม 5.00</span>
          </div>
          <div class="sat-kpi-card">
            <span class="sat-kpi-label">ระดับความพึงพอใจ</span>
            <span class="sat-kpi-val" style="font-size:1.35rem; color:var(--purple-900);">${esc(an.overallLevel)}</span>
            <span class="sat-kpi-sub">เกณฑ์ Likert 5 ระดับ</span>
          </div>
          <div class="sat-kpi-card">
            <span class="sat-kpi-label">ผู้ตอบแบบประเมินทั้งหมด</span>
            <span class="sat-kpi-val">${an.n.toLocaleString()} <small style="font-size:0.85rem; font-weight:500;">คน</small></span>
            <span class="sat-kpi-sub">รวม ${an.totalAnswers.toLocaleString()} คำตอบย่อย</span>
          </div>
          <div class="sat-kpi-card">
            <span class="sat-kpi-label">ข้อเสนอแนะที่เป็นประโยชน์</span>
            <span class="sat-kpi-val">${an.suggestions.length.toLocaleString()} <small style="font-size:0.85rem; font-weight:500;">รายการ</small></span>
            <span class="sat-kpi-sub">จากผู้ใช้งานระบบจริง</span>
          </div>
        </div>

        <!-- Visual Charts: 5-Question Mean/SD Bars + Distribution & Breakdowns -->
        <div class="sat-analytics-grid">
          <div class="sat-box">
            <h3>${U.icon('award', 17)} สรุปคะแนนรายด้านทั้ง 5 ข้อ (ค่าเฉลี่ย x̄, S.D., ร้อยละ และระดับ)</h3>
            ${an.items.map(it => `
              <div class="sat-bar-item">
                <div class="sat-bar-head">
                  <span style="font-weight:600; color:var(--ink-primary);">${esc(it.full)}</span>
                  <span class="tabular" style="white-space:nowrap; font-weight:700; color:var(--purple-900);">
                    ${it.n ? `${it.mean.toFixed(2)} (${it.pct.toFixed(1)}%)` : '-'}
                  </span>
                </div>
                <div class="sat-bar-track"><div class="sat-bar-fill" style="width:${Math.min(100, it.pct).toFixed(1)}%;"></div></div>
                <div style="display:flex; justify-content:space-between; font-size:0.76rem; color:var(--ink-muted); margin-top:3px;">
                  <span>S.D. = <strong class="tabular">${it.n ? it.sd.toFixed(2) : '-'}</strong></span>
                  <span class="badge ${it.mean >= 4.51 ? 'badge-green' : (it.mean >= 3.51 ? 'badge-purple' : 'badge-amber')}" style="font-size:0.72rem; padding:1px 7px;">ระดับ: ${esc(it.level)}</span>
                </div>
              </div>
            `).join('')}
          </div>

          <div style="display:flex; flex-direction:column; gap:14px;">
            <div class="sat-box">
              <h3>${U.icon('star', 17)} สัดส่วนการให้คะแนน (1–5 คะแนน)</h3>
              ${[5, 4, 3, 2, 1].map(lv => {
                const cnt = an.dist[lv] || 0;
                const p = an.totalAnswers ? (cnt / an.totalAnswers) * 100 : 0;
                return `
                  <div class="sat-dist-row">
                    <span style="font-weight:600; color:var(--ink-secondary);">${distLabels[lv]}</span>
                    <div class="sat-bar-track"><div class="sat-bar-fill ${lv >= 4 ? 'green' : 'gold'}" style="width:${p.toFixed(1)}%;"></div></div>
                    <span class="tabular" style="text-align:right; color:var(--ink-muted);"><strong>${cnt.toLocaleString()}</strong> (${p.toFixed(1)}%)</span>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="sat-box">
              <h3>${U.icon('users', 17)} จำแนกตามประเภทรางวัลและสถานภาพผู้ประเมิน</h3>
              <div style="font-size:0.78rem; font-weight:700; color:var(--purple-900); margin-bottom:6px;">ตามประเภทรางวัล:</div>
              ${an.byAward.map(r => `
                <div class="sat-bar-item" style="margin-bottom:7px;">
                  <div class="sat-bar-head" style="font-size:0.8rem; margin-bottom:3px;">
                    <span>${esc(r.label)}</span>
                    <span class="tabular"><strong>${r.count.toLocaleString()}</strong> คน (${r.pct.toFixed(1)}%)</span>
                  </div>
                  <div class="sat-bar-track" style="height:7px;"><div class="sat-bar-fill gold" style="width:${r.pct.toFixed(1)}%;"></div></div>
                </div>
              `).join('') || '<div style="font-size:0.82rem; color:var(--ink-muted);">-</div>'}
              <div style="font-size:0.78rem; font-weight:700; color:var(--purple-900); margin:12px 0 6px;">ตามสถานภาพผู้ประเมิน:</div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                ${an.byRole.map(r => `<span class="badge badge-purple">${esc(r.label)}: <strong class="tabular">${r.count.toLocaleString()}</strong> (${r.pct.toFixed(1)}%)</span>`).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- ตารางรายการประเมิน & ข้อเสนอแนะแบบกรองและเรียงลำดับเก่า-ใหม่ได้ -->
        <div class="filter-bar" style="margin-top:8px;">
          <input type="search" id="srvFilterSearch" value="${esc(portalState.surveyFilter.search)}" placeholder="ค้นหารหัส, สถานภาพ หรือข้อความข้อเสนอแนะ...">
          <select id="srvSortOrder">
            <option value="newest" ${portalState.surveyFilter.sort !== 'oldest' ? 'selected' : ''}>เรียงจาก: ใหม่ที่สุด → เก่าที่สุด</option>
            <option value="oldest" ${portalState.surveyFilter.sort === 'oldest' ? 'selected' : ''}>เรียงจาก: เก่าที่สุด → ใหม่ที่สุด</option>
          </select>
          <label class="check-box-row" style="padding:7px 12px; margin:0; background:#FFFFFF;">
            <input type="checkbox" id="srvOnlySug" ${portalState.surveyFilter.onlySuggestions ? 'checked' : ''}>
            <span style="font-size:0.86rem;">แสดงเฉพาะรายการที่มีข้อเสนอแนะ (${an.suggestions.length})</span>
          </label>
        </div>
        <div id="srvTableHost"></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2>${U.icon('shield', 20)} บันทึกประวัติการดำเนินการ (Audit Logs — โปร่งใสตรวจสอบย้อนหลังได้)</h2></div>
        <div id="auditLogsHost"><div class="loading-shell" style="padding:24px 0;"><div class="spinner"></div><p>กำลังโหลดประวัติ...</p></div></div>
      </div>
    `;

    host.querySelector('#btnPrintSurveyPdf')?.addEventListener('click', () => {
      printSatisfactionReportPdf(surveys);
    });

    host.querySelector('#btnExportSurveyCsv')?.addEventListener('click', () => {
      const headers = ['รหัสประเมิน', 'สถานภาพผู้ประเมิน', 'ประเภทรางวัล', 'ข้อ 1 ความสะดวก', 'ข้อ 2 ความเร็ว/เสถียร', 'ข้อ 3 ความชัดเจนเกณฑ์', 'ข้อ 4 ตรวจสถานะ/แจ้งเตือน', 'ข้อ 5 ความพึงพอใจรวม', 'คะแนนเฉลี่ย', 'ข้อเสนอแนะ', 'เวลาประเมิน'];
      const rows = surveys.map(s => {
        const awCode = String(s.awardCode || 'ALL').trim().toUpperCase();
        const awName = awCode === 'ALL' ? 'ภาพรวมทั้งระบบ' : (D.AWARDS.find(a => a.code === awCode)?.name || awCode);
        return [s.surveyId, s.respondentRole, awName, s.q1_ease, s.q2_speed, s.q3_clarity, s.q4_design, s.q5_overall, s.avgRating, s.suggestion || '', s.submittedAt || ''];
      });
      U.exportToCsv('ผลประเมินความพึงพอใจระบบ_ศธจอุบล2569.csv', headers, rows);
    });

    const paintSurveysTable = () => {
      const q = (host.querySelector('#srvFilterSearch')?.value || '').trim().toLowerCase();
      const onlySug = !!host.querySelector('#srvOnlySug')?.checked;
      const sort = host.querySelector('#srvSortOrder')?.value || 'newest';
      portalState.surveyFilter = { search: q, onlySuggestions: onlySug, sort };

      const indexed = surveys.map((item, idx) => ({ item, idx }));
      const filteredWrap = indexed.filter(({ item: s }) => {
        const sug = String(s.suggestion || '').trim();
        if (onlySug && (!sug || sug === '-' || sug === 'ไม่มี' || sug === 'ไม่มีค่ะ' || sug === 'ไม่มีครับ')) return false;
        if (q && !`${s.surveyId} ${s.respondentRole} ${s.awardCode} ${sug}`.toLowerCase().includes(q)) return false;
        return true;
      });
      const parseTs = (dt) => {
        const str = String(dt || '').trim().replace(' ', 'T');
        const t = Date.parse(str);
        return isNaN(t) ? 0 : t;
      };
      filteredWrap.sort((a, b) => {
        const ta = parseTs(a.item.submittedAt);
        const tb = parseTs(b.item.submittedAt);
        if (ta !== tb) return sort === 'oldest' ? (ta - tb) : (tb - ta);
        return sort === 'oldest' ? (a.idx - b.idx) : (b.idx - a.idx);
      });
      const filtered = filteredWrap.map(w => w.item);
      const pg = paginate(filtered, portalState.pages.surveys, 25);
      portalState.pages.surveys = pg.page;
      const tblHost = host.querySelector('#srvTableHost');

      tblHost.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>รหัส</th><th>สถานภาพ / รางวัล</th><th>รายข้อ (1–5)</th><th>เฉลี่ย</th><th>ข้อเสนอแนะ</th><th>เวลา</th></tr></thead>
            <tbody>
              ${pg.slice.length ? pg.slice.map(s => {
                const awCode = String(s.awardCode || 'ALL').trim().toUpperCase();
                const awName = awCode === 'ALL' ? 'ภาพรวมทั้งระบบ' : (D.AWARDS.find(a => a.code === awCode)?.name || awCode);
                return `
                  <tr>
                    <td><span class="code-chip">${esc(s.surveyId)}</span></td>
                    <td><strong>${esc(s.respondentRole)}</strong><div style="font-size:0.78rem; color:var(--ink-muted);">${esc(awName)}</div></td>
                    <td class="tabular" style="font-size:0.8rem; color:var(--ink-secondary);">${s.q1_ease} / ${s.q2_speed} / ${s.q3_clarity} / ${s.q4_design} / ${s.q5_overall}</td>
                    <td class="tabular"><strong>${s.avgRating} / 5</strong></td>
                    <td>${esc(s.suggestion || '-')}</td>
                    <td class="tabular" style="font-size:0.8rem;">${U.formatThaiDateTime(s.submittedAt)}</td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="6" style="text-align:center; padding:22px; color:var(--ink-muted);">ไม่พบรายการตามเงื่อนไขที่กรอง</td></tr>'}
            </tbody>
          </table>
        </div>
        ${renderPaginationBar(pg, 'surveys')}
      `;
      U.enableAllTableDragPan(tblHost);
      tblHost.querySelectorAll('[data-pg]').forEach(b => {
        b.addEventListener('click', () => {
          portalState.pages.surveys = Number(b.getAttribute('data-pg').split('|')[1]);
          paintSurveysTable();
        });
      });
    };

    paintSurveysTable();
    host.querySelector('#srvFilterSearch')?.addEventListener('input', () => { portalState.pages.surveys = 1; paintSurveysTable(); });
    host.querySelector('#srvSortOrder')?.addEventListener('change', () => { portalState.pages.surveys = 1; paintSurveysTable(); });
    host.querySelector('#srvOnlySug')?.addEventListener('change', () => { portalState.pages.surveys = 1; paintSurveysTable(); });

    const r = await window.ApiClient.call('adminGetAuditLogs', {});
    const logHost = host.querySelector('#auditLogsHost');
    const logs = (r.ok && r.logs) ? r.logs : [];
    logHost.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>วัน-เวลา</th><th>ผู้ดำเนินการ</th><th>บทบาท</th><th>รายการ</th><th>รหัสอ้างอิง</th><th>รายละเอียด</th></tr></thead>
          <tbody>
            ${logs.length ? logs.map(l => `
              <tr>
                <td class="tabular" style="font-size:0.81rem;">${U.formatThaiDateTime(l.timestamp)}</td>
                <td><strong>${esc(l.actorUsername)}</strong></td>
                <td><span class="badge badge-muted">${esc(l.actorRole)}</span></td>
                <td>${esc(l.action)}</td>
                <td><span class="code-chip">${esc(l.targetCode)}</span></td>
                <td style="font-size:0.84rem;">${esc(l.detail)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center; padding:20px;">ไม่พบประวัติ</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    U.enableAllTableDragPan(logHost);
  }

  function openAdminObjectionQueueModal(root) {
    const list = portalState.data.objections || [];
    const statuses = ['รอตรวจสอบ', 'อยู่ระหว่างเสนอคณะกรรมการ', 'รับฟังคำคัดค้าน', 'ยกคำคัดค้าน'];
    window.App.openModal(`
      <div class="modal-header" style="background:linear-gradient(135deg,#7F1D1D 0%,#9F1239 100%); color:#FFFFFF;">
        <h3 style="color:#FFFFFF; display:flex; align-items:center; gap:8px;">${U.icon('shield', 18)} คิวคำร้องคัดค้านรายชื่อผู้ผ่านการประเมิน (${list.length} เรื่อง)</h3>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        ${!list.length ? `
          <div class="notice ok">${U.icon('checkCircle', 18)}<div>ยังไม่มีคำร้องคัดค้านรายชื่อในระบบขณะนี้</div></div>
        ` : list.map(o => {
          const evLinks = [
            o.evidence1Url ? `<a href="${esc(o.evidence1Url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">📎 ${esc(o.evidence1Name || 'หลักฐาน 1')}</a>` : '',
            o.evidence2Url ? `<a href="${esc(o.evidence2Url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">📎 ${esc(o.evidence2Name || 'หลักฐาน 2')}</a>` : '',
            o.evidence3Url ? `<a href="${esc(o.evidence3Url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">📎 ${esc(o.evidence3Name || 'หลักฐาน 3')}</a>` : ''
          ].filter(Boolean).join(' ');
          return `
            <div style="border:1.5px solid #E5DDF2; border-radius:12px; padding:14px; margin-bottom:12px; background:#FFFFFF;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                <div>
                  <span class="code-chip" style="background:#FFF1F2; color:#9F1239; border-color:#FDA4AF;">${esc(o.objectionId)}</span>
                  <strong style="margin-left:6px; color:var(--purple-950);">${esc(o.targetFullName)} (${esc(o.targetAppCode)})</strong>
                  <span style="font-size:0.8rem; color:var(--ink-muted); margin-left:6px;">${esc(o.targetAwardName)}</span>
                </div>
                <span class="badge ${o.status === 'ยกคำคัดค้าน' ? 'badge-green' : (o.status === 'รับฟังคำคัดค้าน' ? 'badge-red' : 'badge-amber')}">${esc(o.status || 'รอตรวจสอบ')}</span>
              </div>
              <div style="font-size:0.85rem; margin-bottom:8px; line-height:1.55;">
                <strong>ประเด็น:</strong> ${esc(o.category)}<br>
                <strong>รายละเอียด:</strong> ${esc(o.reason)}
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">${evLinks || '<span style="font-size:0.8rem; color:var(--ink-muted);">ไม่มีลิงก์ไฟล์</span>'}</div>
              <div style="padding:8px 10px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px; font-size:0.81rem; margin-bottom:10px;">
                🔒 <strong>ผู้ยื่นคัดค้าน (ความลับราชการ):</strong> ${esc(o.objectorName)} ${o.objectorPosition ? `(${esc(o.objectorPosition)})` : ''} • ${esc(o.objectorOrg || '-')} • โทร <a href="tel:${esc(U.normalizeThaiPhoneDigits(o.objectorPhone))}" style="font-weight:700;">${esc(U.normalizeThaiPhoneDigits(o.objectorPhone))}</a> • ยื่นเมื่อ ${esc(o.submittedAt || '')}
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <select data-obj-status="${esc(o.objectionId)}" style="padding:6px 10px; border-radius:8px; border:1px solid #CBD5E1; font-family:inherit; font-size:0.84rem;">
                  ${statuses.map(st => `<option value="${esc(st)}" ${o.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
                </select>
                <input type="text" data-obj-note="${esc(o.objectionId)}" value="${esc(o.adminNote || '')}" placeholder="บันทึกผลการตรวจสอบ/มติกรรมการ..." style="flex:1; min-width:200px; padding:6px 10px; border-radius:8px; border:1px solid #CBD5E1; font-family:inherit; font-size:0.84rem;">
                <button type="button" class="btn btn-primary btn-sm" data-obj-save="${esc(o.objectionId)}">บันทึกผล</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="modal-footer"><button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button></div>
    `);

    document.querySelectorAll('[data-obj-save]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-obj-save');
      const status = document.querySelector(`[data-obj-status="${id}"]`)?.value || 'รอตรวจสอบ';
      const adminNote = (document.querySelector(`[data-obj-note="${id}"]`)?.value || '').trim();
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึก...';
      const r = await window.ApiClient.call('adminResolveObjection', { objectionId: id, status, adminNote });
      if (r && r.ok) {
        window.App.toast(`บันทึกผลการพิจารณา ${id} (${status}) เรียบร้อยแล้ว`, 'ok');
        window.App.closeModal();
        renderPortal(root, { forceNetwork: true });
      } else {
        window.App.toast(r?.error || 'บันทึกไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.textContent = 'บันทึกผล';
      }
    }));
  }

  return { renderPortal, renderLogin };
})();
