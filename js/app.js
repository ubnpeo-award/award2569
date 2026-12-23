/**
 * ตัวควบคุมหลักของแอปพลิเคชัน (Router, Navigation, Modal, Toast, Bootstrap และกระดิ่งแจ้งเตือนเรียลไทม์)
 */
window.App = (() => {
  const state = {
    route: 'home',
    params: {},
    bootstrap: null,
    notifTimer: null,
    notifSoundOn: true,
    notifLastCount: null,
    notifLastCode: '',
    notifLastAlertKey: '',
    notifData: null
  };

  function parseHash() {
    const raw = (window.location.hash || '#home').replace(/^#/, '');
    const [path, qs] = raw.split('?');
    const params = {};
    if (qs) {
      new URLSearchParams(qs).forEach((v, k) => { params[k] = v; });
    }
    const valid = ['home', 'apply', 'status', 'results', 'confirm', 'survey', 'portal'];
    return {
      route: valid.includes(path) ? path : 'home',
      params
    };
  }

  function navigate(route, params = {}) {
    const qs = new URLSearchParams(params).toString();
    const nextHash = qs ? `#${route}?${qs}` : `#${route}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      renderRoute();
    }
  }

  const BOOT_CACHE_KEY = 'ubn_award2569_boot_cache_v1';
  const VISIT_SESSION_KEY = 'ubn_award2569_visit_recorded_v1';

  function updateVisitDisplays(visits) {
    if (!visits) return;
    const vObj = visits.visits || visits;
    if (state.bootstrap) state.bootstrap.visits = vObj;
    const tot = Number(vObj.total ?? vObj.totalVisits ?? 0);
    const tod = Number(vObj.today ?? vObj.todayVisits ?? 0);
    const footEl = document.getElementById('siteVisitFooterStat');
    if (footEl && tot > 0) {
      footEl.textContent = `ผู้เข้าชมเว็บไซต์ ${tot.toLocaleString()} ครั้ง (วันนี้ ${tod.toLocaleString()} ครั้ง)`;
    }
    document.querySelectorAll('[data-stat-visits]').forEach(el => {
      el.textContent = tot.toLocaleString();
    });
    document.querySelectorAll('[data-stat-visits-today]').forEach(el => {
      el.textContent = tod.toLocaleString();
    });
  }

  async function recordSiteVisitOnce() {
    try {
      if (sessionStorage.getItem(VISIT_SESSION_KEY)) return;
      sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    } catch (e) {}
    try {
      const r = await window.ApiClient.call('recordVisit', {}, 'GET');
      if (r && r.ok) {
        updateVisitDisplays(r.visits || r);
        if (state.bootstrap) {
          try { localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(state.bootstrap)); } catch (e) {}
        }
      }
    } catch (e) {}
  }

  function loadCachedBootstrap() {
    try {
      const raw = localStorage.getItem(BOOT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.ok && parsed.settings && parsed.stats) return parsed;
      }
    } catch (e) {}
    const deadlinePassed = window.Utils.isApplicationDeadlinePassed();
    const dateUnlocked = window.Utils.isAnnouncementDateReached();
    return {
      ok: true,
      _isPlaceholder: true,
      settings: {
        applicationOpen: !deadlinePassed,
        deadlinePassed,
        applicationDeadline: window.APP_ENV.CUTOFF_DATE || '2026-12-25',
        announcementPublished: false,
        announcementDateUnlocked: dateUnlocked,
        announcementDateText: 'วันอังคารที่ 29 ธันวาคม 2569',
        ceremonyDateText: window.APP_ENV.EVENT_DATE,
        confirmationOpen: false,
        plaqueOrderOpen: false,
        contactPhone: 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี โทร. 045-244-590'
      },
      stats: { totalApplications: 0, byAward: { PS: 0, RT: 0, KN: 0, PC: 0, JR: 0 }, byStatus: {}, surveyCount: 0, avgSatisfaction: 0 }
    };
  }

  async function refreshBootstrap(updateLiveHome = false) {
    const res = await window.ApiClient.call('getPublicBootstrap', {}, 'GET');
    if (res && res.ok) {
      state.bootstrap = res;
      try { localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(res)); } catch (e) {}
      const phoneEl = document.getElementById('footerContactPhone');
      if (phoneEl && res.settings?.contactPhone) {
        phoneEl.textContent = res.settings.contactPhone;
      }
      if (res.visits) {
        updateVisitDisplays(res.visits);
      }
      // อัปเดตตัวเลขสถิติหน้าหลักแบบนุ่มนวลโดยไม่ทำให้หน้ากระตุกหรือล้างข้อมูลที่กำลังกรอก
      if (updateLiveHome && state.route === 'home') {
        const root = document.getElementById('appRoot');
        if (root && window.PublicViews.patchHomeStats) {
          window.PublicViews.patchHomeStats(root, state);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // ระบบกระดิ่งแจ้งเตือนเรียลไทม์พร้อมเสียงเตือน (สำหรับเจ้าหน้าที่และแอดมิน)
  // --------------------------------------------------------------------------
  function stopNotificationPolling() {
    if (state.notifTimer) {
      clearInterval(state.notifTimer);
      state.notifTimer = null;
    }
    const wrap = document.getElementById('notifBellWrap');
    const drawer = document.getElementById('notifDrawer');
    if (wrap) wrap.classList.add('hidden');
    if (drawer) drawer.classList.add('hidden');
  }

  function startNotificationPolling() {
    const user = window.ApiClient.getStoredUser();
    if (!user || !['admin', 'staff'].includes(user.role)) {
      stopNotificationPolling();
      return;
    }
    const wrap = document.getElementById('notifBellWrap');
    if (wrap) wrap.classList.remove('hidden');

    if (state.notifTimer) clearInterval(state.notifTimer);
    pollNotificationsNow(true);
    state.notifTimer = setInterval(() => pollNotificationsNow(false), 25000);
  }

  async function pollNotificationsNow(isInitial = false) {
    const user = window.ApiClient.getStoredUser();
    if (!user || !['admin', 'staff'].includes(user.role)) return;

    const r = await window.ApiClient.call('pollNotifications', {});
    if (!r || !r.ok) return;

    const prevCount = state.notifLastCount;
    const prevCode = state.notifLastCode;
    const prevAlertKey = state.notifLastAlertKey;
    state.notifData = r;
    state.notifLastCount = r.totalCount;
    state.notifLastCode = r.latestAppCode;
    state.notifLastAlertKey = r.latestAlertKey || '';

    const badge = document.getElementById('notifBadge');
    if (badge) {
      if (r.pendingCount > 0) {
        badge.textContent = r.pendingCount > 99 ? '99+' : String(r.pendingCount);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    // แจ้งเตือนเรียลไทม์ทั้งกรณี "ยื่นใบสมัครใหม่" และ "ผู้สมัครส่งเอกสารเพิ่มเติมเข้ามาตรวจสอบซ้ำ"!
    const hasNewAlert = !isInitial && prevCount !== null && (
      r.totalCount > prevCount ||
      (r.latestAlertKey && r.latestAlertKey !== prevAlertKey) ||
      (!r.latestAlertKey && r.latestAppCode && r.latestAppCode !== prevCode)
    );
    if (hasNewAlert) {
      const latest = (r.recent || []).find(x => x.eventType === 'supplement_uploaded' || x.eventType === 'new_application') || (r.recent && r.recent[0]);
      if (state.notifSoundOn) window.Utils.playNotificationChime();
      if (latest) {
        if (latest.eventType === 'supplement_uploaded') {
          toast(`ผู้สมัครส่งเอกสารเพิ่มเติมแล้ว! ${latest.appCode} — ${latest.fullName} (${latest.eventDetail || 'กรุณาตรวจสอบซ้ำ'})`, 'ok');
        } else {
          toast(`มีใบสมัครใหม่เข้าสู่ระบบ! ${latest.appCode} — ${latest.fullName} (${latest.awardName})`, 'ok');
        }
      }
    }

    const drawer = document.getElementById('notifDrawer');
    if (drawer && !drawer.classList.contains('hidden')) {
      renderNotifDrawer();
    }
  }

  function renderNotifDrawer() {
    const drawer = document.getElementById('notifDrawer');
    if (!drawer) return;
    const data = state.notifData || { pendingCount: 0, supplementPendingCount: 0, recent: [] };
    const U = window.Utils;
    const esc = U.escapeHtml;
    const suppCount = Number(data.supplementPendingCount || 0);

    drawer.innerHTML = `
      <div class="notif-drawer-head">
        <span>แจ้งเตือนล่าสุด (รอตรวจ ${data.pendingCount || 0}${suppCount > 0 ? ` • ส่งเพิ่ม ${suppCount}` : ''})</span>
        <button type="button" class="btn-link-light" id="btnToggleNotifSound" style="font-size:0.74rem; padding:2px 8px;">
          ${state.notifSoundOn ? 'เสียงเตือน: เปิด' : 'เสียงเตือน: ปิด'}
        </button>
      </div>
      <div class="notif-drawer-list">
        ${(data.recent && data.recent.length) ? data.recent.map(item => {
          const isSupp = item.eventType === 'supplement_uploaded' || item.isSupplementResubmitted;
          const isNew = item.eventType === 'new_application' || (!isSupp && item.status === 'รอเจ้าหน้าที่ตรวจสอบ');
          const badgeHtml = isSupp
            ? '<span class="badge badge-indigo">ส่งเอกสารเพิ่มเติมแล้ว • รอตรวจซ้ำ</span>'
            : (isNew
                ? '<span class="badge badge-amber">ยื่นใหม่ • รอตรวจ</span>'
                : `<span class="badge ${item.status === 'ขอเอกสารเพิ่มเติม' ? 'badge-orange' : 'badge-muted'}">${esc(item.status)}</span>`);
          const timePrefix = isSupp ? 'ส่งเพิ่มเติมเมื่อ ' : (isNew ? 'ยื่นเมื่อ ' : 'อัปเดตเมื่อ ');
          return `
            <div class="notif-item ${isSupp ? 'notif-item-supp' : ''}" data-notif-code="${esc(item.appCode)}">
              <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; flex-wrap:wrap;">
                <span class="code-chip">${esc(item.appCode)}</span>
                ${badgeHtml}
              </div>
              <div style="font-weight:700; font-size:0.88rem; color:var(--purple-950); margin-top:4px;">${esc(item.fullName)}</div>
              <div style="font-size:0.79rem; color:var(--ink-muted);">${esc(item.awardName)} • ${esc(item.schoolOrOrg)}</div>
              ${isSupp && item.eventDetail ? `<div style="font-size:0.77rem; color:var(--info-ink); margin-top:3px; font-weight:600;">เอกสารที่ส่งเพิ่ม: ${esc(item.eventDetail)}</div>` : ''}
              <div class="tabular" style="font-size:0.75rem; color:var(--ink-muted); margin-top:2px;">${timePrefix}${U.formatThaiDateTime(item.eventTime || item.createdAt)}</div>
            </div>
          `;
        }).join('') : '<div style="padding:24px; text-align:center; color:var(--ink-muted); font-size:0.86rem;">ยังไม่มีรายการแจ้งเตือน</div>'}
      </div>
      <div style="padding:10px 14px; background:var(--bg-ground); border-top:1px solid var(--border-hairline); text-align:center;">
        <button type="button" class="btn btn-primary btn-sm" id="btnGoPortalFromNotif" style="width:100%;">เปิดหน้าตรวจสอบใบสมัครทั้งหมด</button>
      </div>
    `;

    drawer.querySelector('#btnToggleNotifSound')?.addEventListener('click', (e) => {
      e.stopPropagation();
      state.notifSoundOn = !state.notifSoundOn;
      if (state.notifSoundOn) window.Utils.playNotificationChime();
      renderNotifDrawer();
    });

    drawer.querySelector('#btnGoPortalFromNotif')?.addEventListener('click', () => {
      drawer.classList.add('hidden');
      navigate('portal', { tab: 'staff' });
    });
    drawer.querySelectorAll('[data-notif-code]').forEach(el => {
      el.addEventListener('click', () => {
        const code = el.getAttribute('data-notif-code');
        drawer.classList.add('hidden');
        navigate('portal', { tab: 'staff', code });
      });
    });
  }

  function updateNavAuth() {
    const btn = document.getElementById('navPortalBtn');
    const user = window.ApiClient.getStoredUser();
    if (!btn) return;
    if (user) {
      const roleShort = user.role === 'admin' ? 'แอดมิน' : (user.role === 'staff' ? 'เจ้าหน้าที่' : 'กรรมการ');
      btn.textContent = `ระบบ${roleShort} (${user.username})`;
      startNotificationPolling();
    } else {
      btn.textContent = 'เข้าสู่ระบบเจ้าหน้าที่/กรรมการ';
      stopNotificationPolling();
    }
  }

  function highlightActiveNav(route) {
    document.querySelectorAll('.main-nav .nav-item').forEach(a => {
      a.classList.toggle('active', a.getAttribute('data-route') === route);
    });
    const nav = document.getElementById('mainNav');
    const toggle = document.getElementById('navToggle');
    if (nav) nav.classList.remove('open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  async function renderRoute() {
    const { route, params } = parseHash();
    state.route = route;
    state.params = params;
    highlightActiveNav(route);

    const root = document.getElementById('appRoot');
    if (!root) return;

    if (!state.bootstrap) {
      state.bootstrap = loadCachedBootstrap();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });

    switch (route) {
      case 'home':
        window.PublicViews.renderHome(root, state);
        break;
      case 'apply':
        window.PublicViews.renderApply(root, state, params);
        break;
      case 'status':
        window.PublicViews.renderStatus(root, state, params);
        break;
      case 'results':
        await window.PublicViews.renderResults(root, state);
        break;
      case 'confirm':
        window.PublicViews.renderConfirm(root, state, params);
        break;
      case 'survey':
        window.PublicViews.renderSurvey(root, state);
        break;
      case 'portal':
        await window.PortalViews.renderPortal(root, state);
        break;
    }
  }

  function toast(message, type = 'info') {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${window.Utils.icon(type === 'ok' ? 'checkCircle' : 'alertCircle', 18)}<span>${window.Utils.escapeHtml(message)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 4500);
  }

  let modalOnClose = null;

  function openModal(html, onClose = null) {
    if (typeof modalOnClose === 'function') {
      const prev = modalOnClose;
      modalOnClose = null;
      try { prev(); } catch (e) {}
    }
    const backdrop = document.getElementById('modalBackdrop');
    const panel = document.getElementById('modalPanel');
    if (!backdrop || !panel) return;
    panel.innerHTML = html;
    modalOnClose = typeof onClose === 'function' ? onClose : null;
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    if (!backdrop) return;
    backdrop.classList.add('hidden');
    document.body.style.overflow = '';
    if (typeof modalOnClose === 'function') {
      const cb = modalOnClose;
      modalOnClose = null;
      try { cb(); } catch (e) {}
    }
  }

  async function init() {
    const demoBanner = document.getElementById('demoBanner');
    if (demoBanner && window.ApiClient.isDemoMode()) {
      demoBanner.classList.remove('hidden');
    }

    document.getElementById('btnResetDemo')?.addEventListener('click', async () => {
      if (!confirm('รีเซ็ตข้อมูลตัวอย่างกลับเป็นค่าเริ่มต้นใช่หรือไม่?')) return;
      window.ApiClient.resetDemoDb();
      window.ApiClient.setSession(null, null);
      updateNavAuth();
      await refreshBootstrap();
      toast('รีเซ็ตข้อมูลตัวอย่างเรียบร้อยแล้ว', 'ok');
      renderRoute();
    });

    // กระดิ่งแจ้งเตือน
    const bellBtn = document.getElementById('notifBellBtn');
    const drawer = document.getElementById('notifDrawer');
    bellBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!drawer) return;
      const willOpen = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !willOpen);
      if (willOpen) {
        renderNotifDrawer();
        pollNotificationsNow(false);
      }
    });
    document.addEventListener('click', (e) => {
      if (drawer && !drawer.classList.contains('hidden') && !e.target.closest('#notifBellWrap')) {
        drawer.classList.add('hidden');
      }
    });

    const navToggle = document.getElementById('navToggle');
    const mainNav = document.getElementById('mainNav');
    navToggle?.addEventListener('click', () => {
      const open = mainNav.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(open));
    });

    document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    window.addEventListener('hashchange', renderRoute);

    updateNavAuth();
    // แสดงหน้าเว็บทันที (<50ms) ด้วยข้อมูลแคช แล้วค่อยอัปเดตตัวเลขล่าสุดจาก Google Sheet เบื้องหลังแบบไม่ค้างหน้าจอ!
    state.bootstrap = loadCachedBootstrap();
    if (state.bootstrap?.visits) updateVisitDisplays(state.bootstrap.visits);
    await renderRoute();
    refreshBootstrap(true);
    recordSiteVisitOnce();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate,
    refreshBootstrap,
    updateNavAuth,
    pollNotificationsNow,
    toast,
    openModal,
    closeModal
  };
})();
