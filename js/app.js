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

  const BOOT_CACHE_KEY = 'ubn_award2569_boot_cache_v2';
  const VISIT_SESSION_KEY = 'ubn_award2569_visit_recorded_v1';
  const ENTRY_POPUP_SESSION_KEY = 'ubn_award2569_entry_closed_shown_v1';
  const ENTRY_POPUP_HIDE_DATE_KEY = 'ubn_award2569_entry_closed_hide_date_v1';
  const LINE_POPUP_SESSION_KEY = 'ubn_award2569_line_popup_shown_v1';
  const LINE_POPUP_HIDE_DATE_KEY = 'ubn_award2569_line_popup_hide_date_v1';
  const SURVEY_DONE_KEY = 'ubn_award2569_survey_done_v1';
  const SURVEY_SESSION_DISMISS_KEY = 'ubn_award2569_survey_dismissed_v1';
  let entryDialogBound = false;
  let surveyAutoTimer = null;

  function initEntryNoticeDialog() {
    const dialog = document.getElementById('entryNoticeDialog');
    if (!dialog || entryDialogBound) return;
    entryDialogBound = true;

    const persistDailyDismiss = () => {
      try {
        const chk = document.getElementById('chkHideEntryNoticeToday');
        if (chk && chk.checked) {
          localStorage.setItem(ENTRY_POPUP_HIDE_DATE_KEY, new Date().toISOString().slice(0, 10));
        }
      } catch (e) {}
    };

    dialog.addEventListener('close', () => {
      persistDailyDismiss();
      dialog.returnValue = '';
      // หลังปิดป็อปอัพประกาศหน้าแรกแล้ว รอ 3.5 วินาที จึงเด้งชวนประเมินความพึงพอใจอัตโนมัติ (เฉพาะผู้ที่ยังไม่เคยประเมิน)
      scheduleAutoSatisfactionPopup(3500);
    });

    document.getElementById('entryNoticeCloseBtn')?.addEventListener('click', () => {
      dialog.close('close-btn');
    });

    dialog.querySelectorAll('[data-entry-route]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetRoute = btn.getAttribute('data-entry-route');
        dialog.close('nav-' + targetRoute);
        if (targetRoute) navigate(targetRoute);
      });
    });

    document.getElementById('entryOpenLineBtn')?.addEventListener('click', () => {
      dialog.close('open-line');
      setTimeout(() => openLineOaPopup(false), 120);
    });

    // Fallback สำหรับ Safari และเบราว์เซอร์ที่ยังไม่รองรับ <dialog closedby="any">
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const shell = dialog.querySelector('.entry-dialog-shell') || dialog;
      const isOutside = (ev) => {
        const r = shell.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (ev) => {
        pressedOutside = isOutside(ev);
      });
      dialog.addEventListener('pointerup', (ev) => {
        if (pressedOutside && isOutside(ev)) dialog.close('backdrop');
        pressedOutside = false;
      });
    }
  }

  function syncEntryNoticeWithSettings(settings) {
    const dialog = document.getElementById('entryNoticeDialog');
    if (!dialog || !settings) return;
    const U = window.Utils;
    const appCloseIso = U.normalizeApplicationCloseIso(settings.applicationCloseIso);
    const appCloseText = settings.applicationCloseText || U.formatApplicationCloseThai(appCloseIso);
    const annDateText = U.formatAnnouncementDateLabel(settings.announcementDateText);
    const deadlinePassed = U.isApplicationDeadlinePassed(appCloseIso) || !settings.applicationOpen;
    const heroBannerMode = String(settings.heroBannerMode || 'auto').trim();
    const annFlipIso = U.getAnnouncementHeroFlipIso(settings.announcementUnlockIso);
    const isResultsReady = settings.announcementPublished && U.isAnnouncementDateReached(settings.announcementUnlockIso) && settings.announcementDateUnlocked !== false;
    const showAnnouncedNotice = heroBannerMode === 'announced_fireworks' || (heroBannerMode === 'auto' && (isResultsReady || Date.now() >= new Date(annFlipIso).getTime()));
    const showClosedNotice = !showAnnouncedNotice && (heroBannerMode === 'closed_thanks' || (heroBannerMode !== 'extension' && deadlinePassed));
    const isExtendedOpen = !showAnnouncedNotice && !showClosedNotice && (heroBannerMode === 'extension' || (!deadlinePassed && !!settings.applicationExtended));
    const statusLine = dialog.querySelector('.entry-status-line span:last-child');
    const titleEl = dialog.querySelector('#entryNoticeTitle');
    const closingPara = dialog.querySelector('.entry-dialog-prose-closing');
    const applyDateEl = dialog.querySelector('[data-entry-apply-date]');
    const annDateEl = dialog.querySelector('[data-entry-ann-date]');
    const primaryBtn = dialog.querySelector('.entry-btn-primary');
    const secButtons = dialog.querySelectorAll('.entry-dialog-secondary-row [data-entry-route]');

    if (annDateEl) {
      annDateEl.innerHTML = showAnnouncedNotice
        ? `ตรวจสอบชื่อ–สกุล ประเภท และ<strong>ตอบรับการเข้ารับรางวัล ภายในวันที่ 3 มกราคม 2570</strong> เพื่อจัดทำเกียรติบัตรและโล่รางวัล`
        : `<span class="tw">${U.escapeHtml(annDateText)}</span> <span class="tw">ทางเว็บไซต์นี้</span>`;
      const annLabel = annDateEl.closest('.entry-tl-copy')?.querySelector('strong');
      if (annLabel && showAnnouncedNotice) annLabel.textContent = 'ตรวจรายชื่อ & ตอบรับภายใน 3 ม.ค. 2570';
    }

    if (showAnnouncedNotice) {
      if (titleEl) {
        titleEl.innerHTML = `ประกาศรายชื่อผู้ผ่านการประเมิน`;
      }
      const spotLead = dialog.querySelector('.entry-spot-lead');
      const spotDisplay = dialog.querySelector('.entry-spot-display');
      const spotSub = dialog.querySelector('.entry-spot-sub');
      const firstProse = dialog.querySelector('.entry-dialog-prose:not(.entry-dialog-prose-closing)');
      if (spotLead) spotLead.textContent = 'ผลการประเมิน';
      if (spotDisplay) spotDisplay.textContent = '95 คะแนนขึ้นไป';
      if (spotSub) spotSub.textContent = 'เปิดตอบรับครบ 5 รางวัล ภายใน 3 ม.ค. 2570';
      if (firstProse) firstProse.textContent = 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี ขอแสดงความยินดีกับผู้ผ่านการประเมินทุกท่าน';
      if (statusLine) {
        statusLine.innerHTML = `ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป • ตอบรับภายในวันที่ 3 มกราคม 2570`;
      }
      if (closingPara) {
        closingPara.innerHTML = `รายชื่อเรียงลำดับตามตัวอักษร ขอให้ผู้ผ่านการคัดเลือกตรวจสอบความถูกต้องของคำนำหน้าชื่อ ชื่อ–นามสกุล ประเภทตามประกาศ และ<strong>ยืนยันการตอบรับการเข้ารับรางวัล ภายในวันที่ 3 มกราคม 2570</strong> เพื่อนำไปจัดทำเกียรติบัตรและโล่รางวัล`;
      }
      if (applyDateEl) {
        applyDateEl.innerHTML = `เปิดตอบรับครบ 5 รางวัล <strong>ภายในวันที่ 3 มกราคม 2570</strong> (เกียรติบัตร 100 บ. / โล่ 1,000 บ. / โล่+กล่อง 1,200 บ.)`;
        const applyLabel = applyDateEl.closest('.entry-tl-copy')?.querySelector('strong');
        if (applyLabel) applyLabel.textContent = 'การตอบรับการเข้ารับรางวัล';
      }
      if (primaryBtn) primaryBtn.textContent = 'เข้าสู่หน้าประกาศรายชื่อผู้ผ่านการประเมิน';
      if (secButtons[0]) {
        secButtons[0].setAttribute('data-entry-route', 'results');
        secButtons[0].textContent = 'ตรวจรายชื่อประกาศผล (95+)';
      }
      if (secButtons[1]) {
        secButtons[1].setAttribute('data-entry-route', 'confirm');
        secButtons[1].textContent = 'ตอบรับรางวัล (ภายใน 3 ม.ค. 70)';
      }
    } else if (isExtendedOpen) {
      if (statusLine) {
        statusLine.innerHTML = `<span class="tw">ประกาศขยายระยะเวลารับสมัครและส่งเอกสารเพิ่มเติม</span> • <span class="tw">ถึง ${U.escapeHtml(appCloseText)}</span>`;
      }
      if (closingPara) {
        closingPara.innerHTML = `<span class="tw">เพื่อเปิดโอกาส</span><wbr><span class="tw">แก่ผู้ที่มีผลงาน</span><wbr><span class="tw">เป็นที่ประจักษ์</span><wbr><span class="tw">อย่างทั่วถึงและสมเกียรติ</span> <span class="tw">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span> <span class="tw">จึงประกาศขยายระยะเวลา</span><wbr><span class="tw">การรับสมัคร</span> <span class="tw">เสนอชื่อ</span> <span class="tw">และยื่นเอกสารเพิ่มเติม</span><wbr><span class="tw">จนถึง</span> <strong>${U.escapeHtml(appCloseText)}</strong>`;
      }
      if (applyDateEl) {
        applyDateEl.innerHTML = `<span class="tw">ถึง ${U.escapeHtml(appCloseText)}</span>`;
      }
      if (primaryBtn) primaryBtn.textContent = 'เข้าสู่เว็บไซต์เพื่อยื่นใบสมัคร / ตรวจสถานะ';
      if (secButtons[0]) {
        secButtons[0].setAttribute('data-entry-route', 'apply');
        secButtons[0].textContent = 'ยื่นใบสมัคร (รอบขยายเวลา)';
      }
      if (secButtons[1]) {
        secButtons[1].setAttribute('data-entry-route', 'status');
        secButtons[1].textContent = 'ตรวจสถานะ / ส่งเอกสารเพิ่ม';
      }
    } else if (showClosedNotice) {
      if (statusLine) {
        statusLine.innerHTML = `<span class="tw">ปิดรับสมัครอย่างเป็นทางการแล้ว</span> • <span class="tw">สิ้นสุด ${U.escapeHtml(appCloseText)}</span>`;
      }
      if (closingPara) {
        closingPara.innerHTML = `<span class="tw">บัดนี้ได้สิ้นสุดระยะเวลา</span><wbr><span class="tw">การรับสมัครและยื่นเอกสารเพิ่มเติม</span><wbr><span class="tw">อย่างเป็นทางการแล้ว</span> <span class="tw">ขณะนี้เข้าสู่ขั้นตอนการพิจารณาคัดเลือก</span><wbr><span class="tw">โดยคณะกรรมการฯ</span> <span class="tw">ท่านสามารถติดตามสถานะใบสมัคร</span> <span class="tw">จองโล่รางวัลล่วงหน้า</span> <span class="tw">และรอประกาศรายชื่อผู้ได้รับรางวัล</span><wbr><span class="tw">ผ่านทางเว็บไซต์นี้ได้อย่างต่อเนื่อง</span>`;
      }
      if (applyDateEl) {
        applyDateEl.innerHTML = `<span class="tw">ปิดรับสมัครแล้ว</span> (${U.escapeHtml(appCloseText)})`;
      }
      if (primaryBtn) primaryBtn.textContent = 'รับทราบและเข้าสู่เว็บไซต์';
      if (secButtons[0]) {
        secButtons[0].setAttribute('data-entry-route', 'confirm');
        secButtons[0].textContent = 'ตอบรับ / จองโล่ล่วงหน้า';
      }
      if (secButtons[1]) {
        secButtons[1].setAttribute('data-entry-route', 'status');
        secButtons[1].textContent = 'ตรวจสอบสถานะใบสมัคร';
      }
    }
  }

  function openEntryNoticeDialog() {
    initEntryNoticeDialog();
    syncEntryNoticeWithSettings(state.bootstrap?.settings);
    const dialog = document.getElementById('entryNoticeDialog');
    if (!dialog || dialog.open) return;
    try {
      dialog.showModal();
      dialog.scrollTop = 0;
      requestAnimationFrame(() => { dialog.scrollTop = 0; });
    } catch (e) {}
  }

  function maybeShowAutoEntryPopup() {
    try {
      const { route } = parseHash();
      if (route === 'portal' || route === 'login') return; // ไม่ขัดจังหวะเจ้าหน้าที่/กรรมการที่เข้าหลังบ้าน
      const today = new Date().toISOString().slice(0, 10);
      const entryAlreadyHidden = !!sessionStorage.getItem(ENTRY_POPUP_SESSION_KEY) || localStorage.getItem(ENTRY_POPUP_HIDE_DATE_KEY) === today;
      if (entryAlreadyHidden) {
        // หากปิดป็อปอัพประกาศไปแล้วหรือเข้าลิงก์ตรงหน้าอื่น ให้เด้งชวนประเมินความพึงพอใจหลังโหลด 4.5 วินาที
        scheduleAutoSatisfactionPopup(4500);
        return;
      }
      sessionStorage.setItem(ENTRY_POPUP_SESSION_KEY, '1');
      setTimeout(() => {
        const bd = document.getElementById('modalBackdrop');
        const modalClosed = !bd || bd.classList.contains('hidden');
        if (modalClosed) {
          openEntryNoticeDialog();
        }
      }, 480);
    } catch (e) {}
  }

  function scheduleAutoSatisfactionPopup(delayMs = 4500) {
    try {
      if (localStorage.getItem(SURVEY_DONE_KEY) === '1') return;
      if (sessionStorage.getItem(SURVEY_SESSION_DISMISS_KEY) === '1') return;
      const { route } = parseHash();
      if (route === 'portal' || route === 'login' || route === 'survey') return;
      if (window.ApiClient?.getStoredUser?.()) return; // ไม่เด้งรบกวนเจ้าหน้าที่/แอดมินที่ล็อกอินทำงานอยู่
      if (surveyAutoTimer) clearTimeout(surveyAutoTimer);
      surveyAutoTimer = setTimeout(() => {
        surveyAutoTimer = null;
        try {
          if (localStorage.getItem(SURVEY_DONE_KEY) === '1') return;
          if (sessionStorage.getItem(SURVEY_SESSION_DISMISS_KEY) === '1') return;
          const cur = parseHash().route;
          if (cur === 'portal' || cur === 'login' || cur === 'survey') return;
          const dialog = document.getElementById('entryNoticeDialog');
          if (dialog && dialog.open) return;
          const bd = document.getElementById('modalBackdrop');
          if (bd && !bd.classList.contains('hidden')) return;
          openQuickSatisfactionPopup(true);
        } catch (e) {}
      }, delayMs);
    } catch (e) {}
  }

  function openQuickSatisfactionPopup(isAuto = false) {
    const U = window.Utils;
    const esc = U.escapeHtml;
    const questions = [
      { key: 'q1_ease', label: '1. ความสะดวกรวดเร็วและใช้งานง่ายของระบบ' },
      { key: 'q2_speed', label: '2. ความรวดเร็วในการโหลดข้อมูลและตรวจรายชื่อ' },
      { key: 'q3_clarity', label: '3. ความชัดเจนของข้อมูล ประกาศผล และขั้นตอน' },
      { key: 'q4_design', label: '4. ความสวยงามทันสมัยและการแสดงผลบนมือถือ' },
      { key: 'q5_overall', label: '5. ความพึงพอใจโดยรวมต่อระบบคัดเลือกรางวัล' }
    ];
    const scores = { q1_ease: 5, q2_speed: 5, q3_clarity: 5, q4_design: 5, q5_overall: 5 };

    const dismissThisSession = () => {
      try { sessionStorage.setItem(SURVEY_SESSION_DISMISS_KEY, '1'); } catch (e) {}
      closeModal();
    };

    const html = `
      <div class="modal-header" style="background:linear-gradient(135deg,#250C54 0%,#4C1D95 100%); color:#FFFFFF; border-bottom:3px solid #D4AF37;">
        <div>
          <h3 style="margin:0; color:#FFFFFF; font-size:1.05rem; display:flex; align-items:center; gap:7px;">${U.icon('star', 18)} ร่วมประเมินความพึงพอใจระบบ</h3>
          <div style="font-size:0.78rem; color:#FDE68A; margin-top:2px;">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • ใช้เวลาเพียง 5 วินาที</div>
        </div>
        <button type="button" class="modal-close" id="btnCloseQuickSurveyX" style="color:#FFFFFF;" aria-label="ปิดหน้าต่างประเมิน">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" id="quickSurveyBody" style="padding:14px 18px;">
        <form id="quickSurveyForm" novalidate>
          <div class="field" style="margin-bottom:10px;">
            <label for="qSrvRole" style="font-size:0.84rem;">สถานภาพผู้เข้าชมเว็บไซต์</label>
            <select id="qSrvRole" style="font-size:0.86rem; padding:7px 10px;">
              <option value="ผู้ผ่านการคัดเลือก">ผู้ผ่านการคัดเลือก / ผู้ได้รับรางวัล</option>
              <option value="ผู้สมัครรับรางวัล">ผู้สมัครเข้ารับการคัดเลือกรางวัล</option>
              <option value="ผู้เสนอชื่อ (รางวัลปูชนียกร)">ผู้เสนอชื่อ (รางวัลอุบลเสมาปูชนียกร)</option>
              <option value="เจ้าหน้าที่หน่วยงานทางการศึกษา">ผู้บริหาร / ครู / บุคลากรทางการศึกษา</option>
              <option value="บุคคลทั่วไป">บุคคลทั่วไป</option>
            </select>
          </div>

          <div style="font-size:0.79rem; color:var(--ink-muted); margin-bottom:6px;">
            แตะเลือกจำนวนดาวแต่ละข้อ (<strong>5 ดาว = พึงพอใจมากที่สุด</strong>)
          </div>

          <div class="quick-survey-list">
            ${questions.map(q => `
              <div class="quick-survey-row">
                <span class="quick-survey-label">${esc(q.label)}</span>
                <div class="quick-star-group" data-qs-group="${q.key}" role="radiogroup" aria-label="${esc(q.label)}">
                  ${[1, 2, 3, 4, 5].map(n => `
                    <button type="button" class="quick-star-btn is-on" data-qs-key="${q.key}" data-qs-val="${n}" aria-label="${n} ดาว">★</button>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>

          <div class="field" style="margin-bottom:14px;">
            <label for="qSrvSug" style="font-size:0.83rem;">ข้อเสนอแนะเพิ่มเติม (ไม่บังคับ)</label>
            <input type="text" id="qSrvSug" placeholder="แสดงความคิดเห็นหรือกำลังใจให้ทีมผู้จัดงาน..." style="font-size:0.86rem; padding:8px 10px;">
          </div>

          <div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btnDismissQuickSurvey">ไว้ประเมินภายหลัง</button>
            <button type="submit" class="btn btn-gold btn-sm" id="btnSubmitQuickSurvey" style="padding:10px 18px; font-size:0.9rem;">
              ${U.icon('checkCircle', 16)} ส่งผลประเมินความพึงพอใจ
            </button>
          </div>
        </form>
      </div>
    `;
    openModal(html);

    document.getElementById('btnCloseQuickSurveyX')?.addEventListener('click', dismissThisSession);
    document.getElementById('btnDismissQuickSurvey')?.addEventListener('click', dismissThisSession);

    document.querySelectorAll('[data-qs-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-qs-key');
        const v = Number(btn.getAttribute('data-qs-val'));
        scores[k] = v;
        document.querySelectorAll(`[data-qs-group="${k}"] .quick-star-btn`).forEach(b => {
          b.classList.toggle('is-on', Number(b.getAttribute('data-qs-val')) <= v);
        });
      });
    });

    document.getElementById('quickSurveyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btnSubmitQuickSurvey');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'กำลังบันทึกผลประเมิน...'; }
      const r = await window.ApiClient.call('submitSatisfaction', {
        respondentRole: document.getElementById('qSrvRole')?.value || 'ผู้ผ่านการคัดเลือก',
        awardCode: 'ALL',
        ...scores,
        suggestion: (document.getElementById('qSrvSug')?.value || '').trim()
      });
      if (!r || !r.ok) {
        toast(r?.error || 'บันทึกแบบประเมินไม่สำเร็จ กรุณาลองใหม่', 'err');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = `${U.icon('checkCircle', 16)} ส่งผลประเมินความพึงพอใจ`; }
        return;
      }
      try {
        localStorage.setItem(SURVEY_DONE_KEY, '1');
        sessionStorage.setItem(SURVEY_SESSION_DISMISS_KEY, '1');
      } catch (e) {}
      refreshBootstrap(true);
      const bodyEl = document.getElementById('quickSurveyBody');
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div style="text-align:center; padding:22px 12px;">
            <div style="color:#15803D; margin-bottom:10px;">${U.icon('checkCircle', 46)}</div>
            <h3 style="margin:0 0 6px; color:var(--purple-950);">ขอบพระคุณที่ร่วมประเมินความพึงพอใจ</h3>
            <p style="margin:0 0 18px; font-size:0.88rem; color:var(--ink-secondary);">บันทึกคะแนนเฉลี่ยของท่าน (<strong>${esc(String(r.avgRating || '5.00'))} / 5.00</strong>) เรียบร้อยแล้ว</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="window.App.closeModal()">เข้าใช้งานเว็บไซต์ต่อ</button>
          </div>
        `;
      }
      toast('บันทึกผลการประเมินความพึงพอใจเรียบร้อยแล้ว ขอบพระคุณมาก', 'ok');
    });
  }

  function openLineOaPopup(isAutoWelcome = false) {
    const env = window.APP_ENV || {};
    const lineUrl = env.LINE_OA_URL || 'https://lin.ee/91fhTkY';
    const lineId = env.LINE_OA_ID || '@695mmoke';
    const qrSrc = env.LINE_OA_QR || 'assets/line-oa-qr.png';
    const U = window.Utils;
    const esc = U.escapeHtml;

    const html = `
      <div class="modal-header" style="background:linear-gradient(135deg,#250C54 0%,#3E1782 100%); color:#FFFFFF; border-bottom:3px solid #D4AF37;">
        <div style="display:flex; align-items:center; gap:10px;">
          <img src="assets/logo-ubnpeo.png" alt="" style="height:34px; width:auto; background:#FFFFFF; border-radius:50%; padding:2px;">
          <div>
            <h3 style="margin:0; color:#FFFFFF; font-size:1.06rem;">เพิ่มเพื่อน LINE OA งานวันครู ครั้งที่ 71 จ.อุบลราชธานี</h3>
            <div style="font-size:0.78rem; color:#F5E6B3;">กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div>
          </div>
        </div>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="padding:14px 20px 12px;">
        <div class="line-popup-box">
          <div style="font-size:0.89rem; color:var(--ink-secondary); line-height:1.48;">
            สแกน QR Code หรือคลิกปุ่มสีเขียวด้านล่างเพื่อ<strong>ติดต่อสอบถามเจ้าหน้าที่ ส่งภาพหน้าจอแจ้งปัญหา</strong><br>
            ตรวจสถานะใบสมัคร และรับข่าวสารประกาศผลรางวัลบุคลากรดีเด่น ประจำปี 2569
          </div>
          <div class="line-popup-qr-wrap">
            <img src="${esc(qrSrc)}" alt="QR Code เพิ่มเพื่อน LINE OA งานวันครู ครั้งที่ 71">
          </div>
          <div style="margin-bottom:10px;">
            <span class="badge badge-green" style="font-size:0.88rem; padding:3px 14px;">LINE ID: <strong>${esc(lineId)}</strong></span>
            <div style="font-size:0.8rem; color:var(--ink-muted); margin-top:3px;">ชื่อบัญชี: วันครูอุบลฯ #71 • <a href="${esc(lineUrl)}" target="_blank" rel="noopener">${esc(lineUrl)}</a></div>
          </div>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <a href="${esc(lineUrl)}" target="_blank" rel="noopener" class="btn btn-line-green btn-sm" id="btnOpenLineLink" style="padding:10px 18px; font-size:0.9rem;">
              ${U.icon('send', 16)} เพิ่มเพื่อน / แชทสอบถามทาง LINE ทันที
            </a>
            <button type="button" class="btn btn-secondary btn-sm" style="padding:10px 16px; font-size:0.9rem;" onclick="window.App.closeModal()">เข้าสู่หน้าเว็บไซต์</button>
          </div>
          ${isAutoWelcome ? `
            <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border-hairline);">
              <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.8rem; color:var(--ink-muted); cursor:pointer;">
                <input type="checkbox" id="chkHideLineToday">
                <span>ไม่ต้องแสดงหน้าต่างนี้อีกในวันนี้ (กดดูใหม่ได้ที่ปุ่มสีเขียวมุมขวาล่างตลอดเวลา)</span>
              </label>
            </div>
          ` : ''}
        </div>
      </div>
    `;
    openModal(html, () => {
      try {
        const chk = document.getElementById('chkHideLineToday');
        if (chk && chk.checked) {
          localStorage.setItem(LINE_POPUP_HIDE_DATE_KEY, new Date().toISOString().slice(0, 10));
        }
      } catch (e) {}
    });
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '520px';
  }

  function maybeShowAutoLinePopup() {
    try {
      const { route } = parseHash();
      if (route === 'portal') return; // ไม่ขัดจังหวะเจ้าหน้าที่/กรรมการที่เปิดเข้าระบบหลังบ้าน
      if (sessionStorage.getItem(LINE_POPUP_SESSION_KEY)) return;
      const today = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(LINE_POPUP_HIDE_DATE_KEY) === today) return;
      sessionStorage.setItem(LINE_POPUP_SESSION_KEY, '1');
      setTimeout(() => {
        const bd = document.getElementById('modalBackdrop');
        if (bd && bd.classList.contains('hidden')) {
          openLineOaPopup(true);
        }
      }, 650);
    } catch (e) {}
  }

  function initLineFloatingWidget() {
    const wrap = document.getElementById('lineFloatingWrap');
    const mainBtn = document.getElementById('lineFloatingBtn');
    const closeBtn = document.getElementById('lineFloatCloseBtn');
    const footerLink = document.getElementById('footerLineOaLink');
    if (footerLink) {
      footerLink.addEventListener('click', (e) => {
        e.preventDefault();
        openLineOaPopup(false);
      });
    }
    if (!wrap || !mainBtn) return;

    const CLOSED_KEY = 'ubn_award2569_line_float_closed_v1';
    const POS_KEY = 'ubn_award2569_line_float_pos_v1';

    try {
      if (sessionStorage.getItem(CLOSED_KEY) === '1') {
        wrap.classList.add('hidden');
      }
    } catch (e) {}

    const clampAndApplyPos = (left, top) => {
      const rect = wrap.getBoundingClientRect();
      const w = rect.width || 210;
      const h = rect.height || 56;
      const pad = 10;
      const maxL = Math.max(pad, window.innerWidth - w - pad);
      const maxT = Math.max(pad, window.innerHeight - h - pad);
      const clL = Math.min(Math.max(pad, Math.round(left)), maxL);
      const clT = Math.min(Math.max(pad, Math.round(top)), maxT);
      wrap.style.left = `${clL}px`;
      wrap.style.top = `${clT}px`;
      wrap.style.right = 'auto';
      wrap.style.bottom = 'auto';
      return { left: clL, top: clT };
    };

    // คืนตำแหน่งเดิมที่ผู้ใช้ลากวางไว้ในรอบใช้งานนี้
    try {
      const savedRaw = sessionStorage.getItem(POS_KEY);
      if (savedRaw) {
        const p = JSON.parse(savedRaw);
        if (typeof p.left === 'number' && typeof p.top === 'number') {
          clampAndApplyPos(p.left, p.top);
        }
      }
    } catch (e) {}

    window.addEventListener('resize', () => {
      if (wrap.classList.contains('hidden')) return;
      if (wrap.style.left && wrap.style.top) {
        clampAndApplyPos(parseFloat(wrap.style.left), parseFloat(wrap.style.top));
      }
    });

    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      wrap.classList.add('hidden');
      try { sessionStorage.setItem(CLOSED_KEY, '1'); } catch (err) {}
      toast('ปิดปุ่มแชท LINE ลอยชั่วคราวแล้ว (เปิดดูใหม่ได้ที่ลิงก์ท้ายเว็บไซต์ตลอดเวลา)', 'info');
    });

    // รองรับลากย้ายตำแหน่งได้ทั้งเมาส์ (คอมพิวเตอร์) และนิ้วสัมผัส (มือถือ/แท็บเล็ต)
    let pointerActive = false;
    let dragged = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let activePointerId = null;

    const onDown = (e) => {
      if (e.target.closest('#lineFloatCloseBtn')) return;
      if (e.button !== undefined && e.button !== 0) return;
      const rect = wrap.getBoundingClientRect();
      pointerActive = true;
      dragged = false;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      try { mainBtn.setPointerCapture(e.pointerId); } catch (err) {}
    };

    const onMove = (e) => {
      if (!pointerActive || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragged && Math.hypot(dx, dy) > 6) {
        dragged = true;
        wrap.classList.add('dragging');
      }
      if (dragged) {
        clampAndApplyPos(origLeft + dx, origTop + dy);
      }
    };

    const onUp = (e) => {
      if (!pointerActive) return;
      pointerActive = false;
      try { if (activePointerId !== null) mainBtn.releasePointerCapture(activePointerId); } catch (err) {}
      activePointerId = null;
      wrap.classList.remove('dragging');
      if (dragged) {
        const rect = wrap.getBoundingClientRect();
        const saved = clampAndApplyPos(rect.left, rect.top);
        try { sessionStorage.setItem(POS_KEY, JSON.stringify(saved)); } catch (err) {}
        setTimeout(() => { dragged = false; }, 60);
      }
    };

    mainBtn.addEventListener('pointerdown', onDown);
    mainBtn.addEventListener('pointermove', onMove);
    mainBtn.addEventListener('pointerup', onUp);
    mainBtn.addEventListener('pointercancel', onUp);
    mainBtn.addEventListener('click', (e) => {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      openLineOaPopup(false);
    });
  }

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
    const appCloseIso = window.Utils.normalizeApplicationCloseIso();
    const annUnlockIso = window.Utils.normalizeAnnouncementUnlockIso();
    const deadlinePassed = window.Utils.isApplicationDeadlinePassed(appCloseIso);
    const dateUnlocked = window.Utils.isAnnouncementDateReached(annUnlockIso);
    return {
      ok: true,
      _isPlaceholder: true,
      settings: {
        applicationOpen: !deadlinePassed,
        deadlinePassed,
        applicationCloseIso: appCloseIso,
        applicationCloseText: window.Utils.formatApplicationCloseThai(appCloseIso),
        applicationExtended: appCloseIso > '2026-12-25T23:59:59+07:00',
        heroBannerMode: 'auto',
        applicationDeadline: window.APP_ENV.CUTOFF_DATE || '2026-12-25',
        supplementDeadlineIso: window.Utils.normalizeSupplementIso(),
        supplementDeadlineText: window.Utils.formatSupplementDeadlineThai(),
        announcementPublished: false,
        announcementDateUnlocked: dateUnlocked,
        announcementUnlockIso: annUnlockIso,
        announcementDateText: 'ภายในวันที่ 4 มกราคม 2570',
        ceremonyDateText: window.APP_ENV.EVENT_DATE,
        confirmationOpen: false,
        plaqueOrderOpen: false,
        contactPhone: 'กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี โทร. 045-959-660 ต่อ 105'
      },
      stats: { totalApplications: 0, byAward: { PS: 0, RT: 0, KN: 0, PC: 0, JR: 0 }, byStatus: {}, surveyCount: 0, avgSatisfaction: 0 }
    };
  }

  async function refreshBootstrap(updateLiveHome = false, countVisitIfNewSession = false) {
    let params = {};
    if (countVisitIfNewSession) {
      try {
        if (!sessionStorage.getItem(VISIT_SESSION_KEY)) {
          sessionStorage.setItem(VISIT_SESSION_KEY, '1');
          params = { countVisit: '1' };
        }
      } catch (e) {
        params = { countVisit: '1' };
      }
    }
    const prevSettings = state.bootstrap?.settings || {};
    const prevSig = `${prevSettings.applicationOpen}|${prevSettings.applicationCloseIso}|${prevSettings.heroBannerMode}|${prevSettings.announcementDateText}|${prevSettings.announcementPublished}|${prevSettings.earlyConfirmEnabled}`;
    const res = await window.ApiClient.call('getPublicBootstrap', params, 'GET');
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
      // หากการตั้งค่ากำหนดวันปิดรับสมัคร/โหมดแบนเนอร์/ประกาศผลเปลี่ยนไปจากแคชเดิม ให้วาดหน้าแรกใหม่ทันทีเพื่อให้ตัวนับเวลาและแบนเนอร์ตรง 100%
      if (updateLiveHome && state.route === 'home') {
        const root = document.getElementById('appRoot');
        const nextSettings = res.settings || {};
        const nextSig = `${nextSettings.applicationOpen}|${nextSettings.applicationCloseIso}|${nextSettings.heroBannerMode}|${nextSettings.announcementDateText}|${nextSettings.announcementPublished}|${nextSettings.earlyConfirmEnabled}`;
        if (root && prevSig !== nextSig && window.PublicViews.renderHome) {
          window.PublicViews.renderHome(root, state);
        } else if (root && window.PublicViews.patchHomeStats) {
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
    if (!user || !['admin', 'staff', 'staff_committee'].includes(user.role)) {
      stopNotificationPolling();
      return;
    }
    const wrap = document.getElementById('notifBellWrap');
    if (wrap) wrap.classList.remove('hidden');

    if (state.notifTimer) clearInterval(state.notifTimer);
    // หน่วงการเช็กกระดิ่งครั้งแรก 2.2 วินาที เพื่อไม่ให้แย่งแบนด์วิดท์กับการโหลดข้อมูลหลักตอนเปิดเว็บ!
    setTimeout(() => pollNotificationsNow(true), 2200);
    state.notifTimer = setInterval(() => pollNotificationsNow(false), 30000);
  }

  async function pollNotificationsNow(isInitial = false) {
    const user = window.ApiClient.getStoredUser();
    if (!user || !['admin', 'staff', 'staff_committee'].includes(user.role)) return;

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
      const roleShort = user.role === 'admin' ? 'แอดมิน' : (user.role === 'staff_committee' ? 'จนท./กรรมการ' : (user.role === 'staff' ? 'เจ้าหน้าที่' : 'กรรมการ'));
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
    panel.style.maxWidth = '';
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

    initEntryNoticeDialog();
    initLineFloatingWidget();
    window.Utils?.initGlobalTableHScroll?.();

    window.addEventListener('hashchange', renderRoute);

    updateNavAuth();
    // แสดงหน้าเว็บทันที (<50ms) ด้วยข้อมูลแคช แล้วรวมการอัปเดตสถิติ+นับผู้เข้าชมในคำขอเดียว (1 Request) ไม่ยิงซ้อน!
    state.bootstrap = loadCachedBootstrap();
    if (state.bootstrap?.visits) updateVisitDisplays(state.bootstrap.visits);
    await renderRoute();
    refreshBootstrap(true, true);
    maybeShowAutoEntryPopup();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    navigate,
    refreshBootstrap,
    updateNavAuth,
    pollNotificationsNow,
    toast,
    openModal,
    closeModal,
    openLineOaPopup,
    openEntryNoticeDialog,
    openQuickSatisfactionPopup,
    scheduleAutoSatisfactionPopup
  };
})();
