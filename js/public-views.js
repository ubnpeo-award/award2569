/**
 * มุมมองหน้าบริการสาธารณะครบทั้ง 6 เมนู (ยึดระเบียบ ประกาศ และหมายเหตุแนบท้าย 1-3 อย่างเคร่งครัด):
 * 1. หน้าหลักและหลักเกณฑ์ตามประกาศ + หมายเหตุครบทั้ง 3 แนบท้าย + ค้นหารายชื่อเพชรเสมา 2568 (Home)
 * 2. ยื่นใบสมัคร / เสนอชื่อออนไลน์แบบ 2 ด่าน:
 *    - ด่านที่ 1: คัดกรองคุณสมบัติ ตรวจฐานข้อมูลเพชรเสมา 2568 (48 ราย), ตรวจอายุงานถึง 25 ธ.ค. 2569,
 *                ตรวจ 1 คน 1 รางวัล และอ่านยินยอมหมายเหตุตามประกาศ (ไม่เสียเวลากรอกหากไม่ผ่านเกณฑ์)
 *    - ด่านที่ 2: กรอกข้อมูลละเอียดและอัปโหลดไฟล์แยกทีละไฟล์ลง Google Drive
 * 3. ตรวจสอบสถานะด้วยรหัสใบสมัคร / เลขบัตร ปชช. (Status)
 * 4. ประกาศผลผู้ได้รับรางวัล (Results)
 * 5. ตอบรับการเข้ารับรางวัล (ล็อกเฉพาะผู้ผ่านคัดเลือกและมีชื่อในประกาศ + เงื่อนไขมารับด้วยตนเอง PS/JR/PC) (Confirm)
 * 6. แบบประเมินความพึงพอใจในการใช้งานระบบ (Survey)
 */
window.PublicViews = (() => {
  const U = window.Utils;
  const D = window.AWARD_DATA;
  const esc = U.escapeHtml;

  // ตัวช่วยสร้างช่องวัน/เดือนไทย และช่องพิมพ์ปี พ.ศ. (รองรับ พ.ศ. ก่อน 2515 เช่น 2500, 2505, 2510 หรือเลือกจากรายการ)
  function renderThaiDateInputs(prefixId, defaultIso = '', label = 'วันที่บรรจุ/เริ่มปฏิบัติงาน', required = true, disabled = false) {
    let defY = '', defM = '', defD = '';
    if (defaultIso && /^\d{4}-\d{2}-\d{2}$/.test(defaultIso)) {
      const [y, m, d] = defaultIso.split('-').map(Number);
      defY = String(y + 543);
      defM = String(m);
      defD = String(d);
    }
    const dayOpts = ['<option value="">วัน</option>'];
    for (let i = 1; i <= 31; i++) dayOpts.push(`<option value="${i}" ${String(i) === defD ? 'selected' : ''}>${i}</option>`);

    const monthOpts = ['<option value="">เดือน</option>'];
    U.THAI_MONTHS.forEach((mName, idx) => {
      const mv = String(idx + 1);
      monthOpts.push(`<option value="${mv}" ${mv === defM ? 'selected' : ''}>${mName}</option>`);
    });

    const yearOpts = [];
    for (let be = 2569; be >= 2490; be--) {
      yearOpts.push(`<option value="${be}"></option>`);
    }

    const disAttr = disabled ? 'disabled style="background:var(--bg-subtle);"' : '';
    return `
      <div class="field">
        <label for="${prefixId}_d">${label} ${required ? '<span class="req">*</span>' : ''}</label>
        <div style="display:grid; grid-template-columns: 0.72fr 1.25fr 1.05fr; gap:8px;">
          <select id="${prefixId}_d" data-thai-date="${prefixId}" ${required ? 'required' : ''} ${disAttr}>${dayOpts.join('')}</select>
          <select id="${prefixId}_m" data-thai-date="${prefixId}" ${required ? 'required' : ''} ${disAttr}>${monthOpts.join('')}</select>
          <input type="number" id="${prefixId}_y" data-thai-date="${prefixId}" list="${prefixId}_ylist" min="2480" max="2569" inputmode="numeric" placeholder="พิมพ์ พ.ศ. เช่น 2512" value="${esc(defY)}" ${required ? 'required' : ''} ${disAttr}>
          <datalist id="${prefixId}_ylist">${yearOpts.join('')}</datalist>
        </div>
        <span class="field-hint">เลือกหรือพิมพ์ปี พ.ศ. 4 หลักเองได้ (รองรับก่อน พ.ศ. 2515 เช่น 2505, 2510) คำนวณอายุงานถึง 25 ธันวาคม 2569 อัตโนมัติ</span>
      </div>
    `;
  }

  function readThaiDateIso(prefixId) {
    const d = document.getElementById(`${prefixId}_d`)?.value;
    const m = document.getElementById(`${prefixId}_m`)?.value;
    const yRaw = String(document.getElementById(`${prefixId}_y`)?.value || '').trim();
    if (!d || !m || !yRaw) return '';
    if (!/^\d{4}$/.test(yRaw)) return 'INVALID';
    const yBe = Number(yRaw);
    if (yBe < 2480 || yBe > 2569) return 'INVALID';
    const yCe = yBe - 543;
    const mm = String(m).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dt = new Date(yCe, Number(m) - 1, Number(d));
    if (dt.getFullYear() !== yCe || dt.getMonth() !== Number(m) - 1 || dt.getDate() !== Number(d)) {
      return 'INVALID';
    }
    return `${yCe}-${mm}-${dd}`;
  }

  // เปิดหน้าต่างค้นหารายชื่อผู้เคยได้รับรางวัลอุบลคุรุคุณากรเพชรเสมา 2568 (48 ราย)
  function openPastPhetSemaModal() {
    const list = D.PAST_PHET_SEMA_2568 || [];
    const html = `
      <div class="modal-header">
        <h3>ทำเนียบผู้เคยได้รับรางวัล “อุบลคุรุคุณากรเพชรเสมา” ประจำปี 2568 (${list.length} ราย)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="notice warn">
          ${U.icon('alertCircle', 18)}
          <div>
            <strong>อ้างอิงประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี ลงวันที่ 7 มกราคม 2569:</strong>
            ตามแนบท้ายประกาศ 1 ข้อ 3.3 ผู้ที่เคยได้รับรางวัล “อุบลคุรุคุณากรเพชรเสมา” แล้วจะได้รับเพียงครั้งเดียว ไม่สามารถยื่นขอรางวัลเพชรเสมาซ้ำได้ แต่สามารถยื่นขอรางวัลประเภทอื่นที่มีคุณสมบัติครบถ้วนได้ค่ะ
          </div>
        </div>
        <div class="filter-bar">
          <input type="search" id="pastPsSearch" placeholder="ค้นหาด้วยชื่อ นามสกุล โรงเรียน หรือเขตพื้นที่...">
        </div>
        <div class="table-wrap" style="max-height:420px; overflow-y:auto;">
          <table class="data-table">
            <thead><tr><th style="width:60px;">ลำดับ</th><th>ชื่อ–สกุล</th><th>ตำแหน่ง</th><th>หน่วยงาน/โรงเรียน</th><th>สังกัด</th></tr></thead>
            <tbody id="pastPsTbody"></tbody>
          </table>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
      </div>
    `;
    window.App.openModal(html);

    const paint = () => {
      const q = (document.querySelector('#pastPsSearch')?.value || '').trim().toLowerCase();
      const filtered = list.filter(p => !q || `${p.prefix}${p.firstName} ${p.lastName} ${p.position} ${p.org} ${p.agency}`.toLowerCase().includes(q));
      const tbody = document.querySelector('#pastPsTbody');
      tbody.innerHTML = filtered.length
        ? filtered.map(p => `
            <tr>
              <td class="tabular">${p.no}</td>
              <td><strong>${esc(p.prefix)}${esc(p.firstName)} ${esc(p.lastName)}</strong></td>
              <td>${esc(p.position)}</td>
              <td>${esc(p.org)}</td>
              <td style="font-size:0.82rem; color:var(--ink-muted);">${esc(p.agency)}</td>
            </tr>
          `).join('')
        : '<tr><td colspan="5" style="text-align:center; padding:20px; color:var(--ink-muted);">ไม่พบรายชื่อในทำเนียบผู้เคยรับรางวัลเพชรเสมา 2568</td></tr>';
    };
    paint();
    document.querySelector('#pastPsSearch')?.addEventListener('input', paint);
  }

  // ตัวจับเวลา Countdown & Hero Carousel (เคลียร์อัตโนมัติเมื่อเปลี่ยนหน้า)
  let activeCountdownTimer = null;
  let activeHeroCarouselCleanup = null;
  function clearCountdown() {
    if (activeCountdownTimer) {
      clearInterval(activeCountdownTimer);
      activeCountdownTimer = null;
    }
    if (activeHeroCarouselCleanup) {
      activeHeroCarouselCleanup();
      activeHeroCarouselCleanup = null;
    }
  }

  /**
   * ควบคุมแบนเนอร์แบบสลับอัตโนมัติ / กดสลับเอง (Native Scroll Snap + Pause/Play + A11y)
   */
  function initHeroCarousel(carouselEl) {
    if (!carouselEl) return;
    const track = carouselEl.querySelector('.hero-carousel-track');
    const slides = Array.from(carouselEl.querySelectorAll('.hero-slide'));
    const markers = Array.from(carouselEl.querySelectorAll('.hero-marker-btn'));
    const prevBtn = carouselEl.querySelector('[data-direction="previous"]');
    const nextBtn = carouselEl.querySelector('[data-direction="next"]');
    const pauseBtn = carouselEl.querySelector('[data-hero-pause]');
    const statusEl = carouselEl.querySelector('.hero-carousel-status');
    if (!track || slides.length < 2) return;

    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let settledIndex = 0;
    let pendingTarget = null;
    let userPaused = prefersReduced;
    let pointerPaused = false;
    let focusPaused = false;
    let autoTimer = null;
    let rafId = null;
    let fallbackSettleTimer = null;
    const AUTO_MS = 5000;

    const updateMarkers = (idx) => {
      markers.forEach((btn, i) => {
        if (i === idx) btn.setAttribute('aria-current', 'true');
        else btn.removeAttribute('aria-current');
      });
    };

    const getNearestSlideIndex = () => {
      const center = track.scrollLeft + (track.clientWidth / 2);
      let bestIdx = 0;
      let bestDist = Infinity;
      slides.forEach((s, i) => {
        const sCenter = s.offsetLeft + (s.offsetWidth / 2);
        const dist = Math.abs(sCenter - center);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      });
      return bestIdx;
    };

    const scrollToSlide = (targetIdx) => {
      const n = slides.length;
      const wrapped = ((targetIdx % n) + n) % n;
      pendingTarget = wrapped;
      updateMarkers(wrapped);
      const slide = slides[wrapped];
      const left = slide.offsetLeft - ((track.clientWidth - slide.offsetWidth) / 2);
      const behavior = prefersReduced ? 'auto' : 'smooth';
      track.scrollTo({ left: Math.max(0, left), behavior });
      if (prefersReduced) {
        handleScrollSettled();
      }
    };

    const handleScrollSettled = () => {
      const idx = getNearestSlideIndex();
      pendingTarget = null;
      updateMarkers(idx);
      if (idx !== settledIndex) {
        settledIndex = idx;
        if (statusEl) {
          const title = slides[idx].getAttribute('data-slide-title') || `สไลด์ที่ ${idx + 1}`;
          statusEl.textContent = `กำลังแสดง ${title} (${idx + 1} จาก ${slides.length})`;
        }
      }
    };

    const stopAuto = () => {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    };

    const syncPauseButton = () => {
      if (!pauseBtn) return;
      if (userPaused) {
        pauseBtn.innerHTML = `${U.icon('play', 14)}<span>เล่นอัตโนมัติ</span>`;
        pauseBtn.setAttribute('aria-label', 'เล่นการสลับแบนเนอร์อัตโนมัติ');
      } else {
        pauseBtn.innerHTML = `${U.icon('pause', 14)}<span>พักการเลื่อน</span>`;
        pauseBtn.setAttribute('aria-label', 'พักการสลับแบนเนอร์อัตโนมัติ');
      }
    };

    const startAuto = () => {
      stopAuto();
      if (userPaused || pointerPaused || focusPaused || document.hidden) return;
      autoTimer = setInterval(() => {
        const base = pendingTarget !== null ? pendingTarget : getNearestSlideIndex();
        scrollToSlide(base + 1);
      }, AUTO_MS);
    };

    const onPrev = () => {
      const base = pendingTarget !== null ? pendingTarget : getNearestSlideIndex();
      scrollToSlide(base - 1);
      startAuto();
    };
    const onNext = () => {
      const base = pendingTarget !== null ? pendingTarget : getNearestSlideIndex();
      scrollToSlide(base + 1);
      startAuto();
    };
    const onPauseToggle = () => {
      userPaused = !userPaused;
      syncPauseButton();
      if (userPaused) stopAuto();
      else startAuto();
    };

    const hasScrollEnd = 'onscrollend' in window;
    const onScroll = () => {
      if (pendingTarget === null && !rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          updateMarkers(getNearestSlideIndex());
        });
      }
      if (!hasScrollEnd) {
        if (fallbackSettleTimer) clearTimeout(fallbackSettleTimer);
        fallbackSettleTimer = setTimeout(handleScrollSettled, 140);
      }
    };

    const onPointerEnter = () => { pointerPaused = true; stopAuto(); };
    const onPointerLeave = () => { pointerPaused = false; startAuto(); };
    const onFocusIn = () => { focusPaused = true; stopAuto(); };
    const onFocusOut = (e) => {
      if (!carouselEl.contains(e.relatedTarget)) {
        focusPaused = false;
        startAuto();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) stopAuto();
      else startAuto();
    };

    prevBtn?.addEventListener('click', onPrev);
    nextBtn?.addEventListener('click', onNext);
    pauseBtn?.addEventListener('click', onPauseToggle);
    markers.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        scrollToSlide(idx);
        startAuto();
      });
    });
    track.addEventListener('scroll', onScroll, { passive: true });
    if (hasScrollEnd) track.addEventListener('scrollend', handleScrollSettled);
    carouselEl.addEventListener('pointerenter', onPointerEnter);
    carouselEl.addEventListener('pointerleave', onPointerLeave);
    carouselEl.addEventListener('focusin', onFocusIn);
    carouselEl.addEventListener('focusout', onFocusOut);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // ซิงค์สถานะเริ่มต้นเงียบ ๆ (ไม่ประกาศเสียงซ้ำตอนโหลดหน้า)
    updateMarkers(0);
    syncPauseButton();
    startAuto();

    activeHeroCarouselCleanup = () => {
      stopAuto();
      if (rafId) cancelAnimationFrame(rafId);
      if (fallbackSettleTimer) clearTimeout(fallbackSettleTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  function startCountdownLoop(targetIso, containerId, mode = 'boxes') {
    clearCountdown();
    const tick = () => {
      const el = document.getElementById(containerId);
      if (!el) { clearCountdown(); return; }
      const cd = U.getCountdownParts(targetIso);
      const p = n => String(n).padStart(2, '0');
      if (cd.expired) {
        clearCountdown();
        el.innerHTML = mode === 'inline' ? 'ครบกำหนดเวลาแล้ว' : '<span class="badge badge-green">ถึงกำหนดเวลาแล้ว</span>';
        return;
      }
      if (mode === 'inline') {
        el.textContent = `เหลือเวลาอีก ${cd.days} วัน ${p(cd.hours)}:${p(cd.minutes)}:${p(cd.seconds)} ชม.`;
      } else {
        el.innerHTML = `
          <div class="cd-unit"><strong>${cd.days}</strong><span>วัน</span></div>
          <div class="cd-unit"><strong>${p(cd.hours)}</strong><span>ชั่วโมง</span></div>
          <div class="cd-unit"><strong>${p(cd.minutes)}</strong><span>นาที</span></div>
          <div class="cd-unit"><strong>${p(cd.seconds)}</strong><span>วินาที</span></div>
        `;
      }
    };
    tick();
    activeCountdownTimer = setInterval(tick, 1000);
  }

  // ==========================================================================
  // 1. หน้าหลักและรายละเอียดประกาศ (HOME)
  // ==========================================================================
  function renderHome(root, appState) {
    clearCountdown();
    const settings = appState.bootstrap?.settings || {};
    const stats = appState.bootstrap?.stats || { totalApplications: 0, byAward: {}, byStatus: {}, surveyCount: 0, avgSatisfaction: 0 };
    const visits = appState.bootstrap?.visits || { total: 0, today: 0 };
    const visitTotal = Number(visits.total ?? visits.totalVisits ?? 0);
    const visitToday = Number(visits.today ?? visits.todayVisits ?? 0);
    const appCloseIso = U.normalizeApplicationCloseIso(settings.applicationCloseIso);
    const appCloseText = settings.applicationCloseText || U.formatApplicationCloseThai(appCloseIso);
    const suppIso = U.normalizeSupplementIso(settings.supplementDeadlineIso);
    const suppText = settings.supplementDeadlineText || U.formatSupplementDeadlineThai(suppIso);
    const suppPassed = U.isSupplementDeadlinePassed(suppIso);
    const deadlinePassed = U.isApplicationDeadlinePassed(appCloseIso) || !settings.applicationOpen;
    const isExtendedOpen = !deadlinePassed && (!!settings.applicationExtended || appCloseIso > '2026-12-25T23:59:59+07:00');
    const annDateText = settings.announcementDateText || 'ภายในวันจันทร์ที่ 4 มกราคม 2570';
    const annShortText = annDateText.replace(/^ภายใน\s*/, '');
    const isResultsReady = settings.announcementPublished && U.isAnnouncementDateReached(settings.announcementUnlockIso) && settings.announcementDateUnlocked !== false;
    const earlyAwards = (Array.isArray(settings.earlyConfirmAwards) ? settings.earlyConfirmAwards : ['RT', 'KN', 'PC', 'JR']).filter(x => x !== 'PS');
    const isEarlyConfirmActive = !isResultsReady && settings.earlyConfirmEnabled !== false && earlyAwards.length > 0;
    const pdfAnn = U.getOfficialFormPdf('ANNOUNCEMENT');
    const pdfExt = U.getOfficialFormPdf('EXTENSION');
    const pdfJR = U.getOfficialFormPdf('JR');
    const pdfPC = U.getOfficialFormPdf('PC');

    root.innerHTML = `
      <section class="hero-carousel" id="homeHeroCarousel" aria-roledescription="carousel" aria-label="แบนเนอร์ประชาสัมพันธ์งานวันครู ครั้งที่ 71">
        <div class="hero-carousel-stage">
          <div class="hero-carousel-arrows">
            <button type="button" class="hero-arrow-btn" data-direction="previous" aria-label="สไลด์ก่อนหน้า">
              ${U.icon('chevronLeft', 22)}
            </button>
            <button type="button" class="hero-arrow-btn" data-direction="next" aria-label="สไลด์ถัดไป">
              ${U.icon('chevronRight', 22)}
            </button>
          </div>

          <div class="hero-carousel-track" tabindex="0" role="group" aria-label="สไลด์แบนเนอร์หลัก">
          <!-- สไลด์ที่ 1: แบนเนอร์หลักงานวันครู ครั้งที่ 71 -->
          <div class="hero-slide hero-banner" role="group" aria-roledescription="slide" aria-label="สไลด์ที่ 1 จาก 2" data-slide-title="ประกาศการคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569">
            <div class="container">
              <div class="hero-inner">
                <div class="hero-logos-bar" aria-label="ตราสัญลักษณ์หน่วยงานผู้จัดงาน">
                  <div class="hero-logo-item">
                    <img src="assets/logo-ksp.png" alt="โลโก้สำนักงานเลขาธิการคุรุสภา">
                    <img src="assets/logo-ubnpeo.png" alt="โลโก้สำนักงานศึกษาธิการจังหวัดอุบลราชธานี">
                    <img src="assets/logo-ubon.png" alt="โลโก้จังหวัดอุบลราชธานี">
                  </div>
                  <span class="hero-logo-divider" aria-hidden="true"></span>
                  <div class="hero-logo-caption">
                    สำนักงานเลขาธิการคุรุสภา ร่วมกับ<br>
                    <span class="nowrap">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span> และ<span class="nowrap">จังหวัดอุบลราชธานี</span>
                  </div>
                </div>

                <h1>การคัดเลือกรางวัล<span class="nowrap">บุคลากรดีเด่น</span>ของ<span class="nowrap">หน่วยงานทางการศึกษา</span> <span class="hero-highlight nowrap">ประจำปี 2569</span></h1>
                <p class="hero-lead">
                  ${isExtendedOpen
                    ? 'เนื่องด้วยมีผู้สนใจสมัครและเสนอชื่อเข้ารับการคัดเลือก<strong style="color:#FDE047;">เป็นจำนวนมาก</strong> สำนักงานศึกษาธิการจังหวัดอุบลราชธานี จึงประกาศขยายระยะเวลาเพื่อเปิดโอกาสแก่ผู้มีผลงานเป็นที่ประจักษ์อย่างทั่วถึงและสมเกียรติใน<span class="nowrap">งานวันครู ครั้งที่ 71 พ.ศ. 2570</span>'
                    : 'เชิดชูเกียรติผู้ประกอบวิชาชีพทางการศึกษา บุคลากรทางการศึกษา และผู้ทำคุณประโยชน์ต่อการศึกษาทุกสังกัดใน<span class="nowrap">จังหวัดอุบลราชธานี</span> เพื่อเข้ารับรางวัลใน<span class="nowrap">งานวันครู ครั้งที่ 71 พ.ศ. 2570</span>'}
                </p>

                <div class="hero-event-strip">
                  <span class="hero-event-item">${U.icon('calendar', 17)}<span>กำหนดมอบรางวัล: <strong><span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></strong></span></span>
                  <span class="hero-event-item">${U.icon('shield', 17)}<span>${
                    isExtendedOpen
                      ? `<strong style="color:#FDE047;">ประกาศขยายเวลารับสมัครและส่งเอกสารเพิ่มเติม!</strong> เปิดรับออนไลน์ถึง <strong class="nowrap">${esc(appCloseText)}</strong> • ประกาศผล <strong class="nowrap">${esc(annDateText)}</strong>`
                      : (!deadlinePassed
                          ? `ปิดรับยื่นใบสมัครอัตโนมัติ <strong class="nowrap">${esc(appCloseText)}</strong> • ไม่ต้องส่งรูปเล่มฉบับจริง`
                          : (suppPassed
                              ? `ปิดรับการยื่นใบสมัคร (${esc(appCloseText)}) และปิดรับเอกสารเพิ่มเติมแล้ว (${esc(suppText)})`
                              : `ปิดรับสมัครรายใหม่แล้ว (${esc(appCloseText)}) • <strong style="color:#FDE047;">เปิดรับเอกสารเพิ่มเติมถึง ${esc(suppText)}</strong>`))
                  }</span></span>
                </div>

                <div class="hero-actions">
                  <a href="#apply" class="btn btn-gold" data-route="apply">
                    ${U.icon('filePlus', 18)} ${deadlinePassed ? 'ดูสถานะการรับสมัคร' : (isExtendedOpen ? 'ยื่นใบสมัคร (รอบขยายเวลา)' : 'คัดกรองคุณสมบัติ / ยื่นใบสมัคร')}
                  </a>
                  ${isEarlyConfirmActive ? `
                    <a href="#confirm" class="btn btn-line-green" data-route="confirm">
                      ${U.icon('checkCircle', 18)} ตอบรับล่วงหน้า (4 รางวัลที่ผ่านตรวจเอกสารแล้ว)
                    </a>
                  ` : ''}
                  <a href="#status" class="btn btn-ghost-light" data-route="status">
                    ${U.icon('search', 18)} ตรวจสถานะ / ส่งเอกสารเพิ่ม
                  </a>
                  ${isExtendedOpen ? `
                    <a href="${pdfExt.url}" target="_blank" rel="noopener" class="btn btn-ghost-light">
                      ${U.icon('fileText', 18)} ประกาศขยายเวลา (PDF)
                    </a>
                  ` : ''}
                  <a href="${pdfAnn.url}" target="_blank" rel="noopener" class="btn btn-ghost-light">
                    ${U.icon('fileText', 18)} อ่านประกาศหลักเกณฑ์ (PDF)
                  </a>
                  ${isResultsReady ? `
                    <a href="#results" class="btn btn-ghost-light" data-route="results">
                      ${U.icon('award', 18)} ดูประกาศผลรางวัล
                    </a>
                  ` : ''}
                </div>
              </div>
            </div>
          </div>

          <!-- สไลด์ที่ 2: แบนเนอร์ท่านศึกษาธิการจังหวัดอุบลราชธานี ขอขอบพระคุณ -->
          <div class="hero-slide hero-banner hero-slide-director" role="group" aria-roledescription="slide" aria-label="สไลด์ที่ 2 จาก 2" data-slide-title="สารจากศึกษาธิการจังหวัดอุบลราชธานี">
            <div class="container">
              <div class="hero-director-grid">
                <div class="hero-director-copy">
                  <div class="hero-logos-bar" aria-label="ตราสัญลักษณ์หน่วยงานผู้จัดงาน">
                    <div class="hero-logo-item">
                      <img src="assets/logo-ksp.png" alt="โลโก้สำนักงานเลขาธิการคุรุสภา">
                      <img src="assets/logo-ubnpeo.png" alt="โลโก้สำนักงานศึกษาธิการจังหวัดอุบลราชธานี">
                      <img src="assets/logo-ubon.png" alt="โลโก้จังหวัดอุบลราชธานี">
                    </div>
                    <span class="hero-logo-divider" aria-hidden="true"></span>
                    <div class="hero-logo-caption">
                      สำนักงานศึกษาธิการจังหวัดอุบลราชธานี<br>
                      <span class="nowrap">งานวันครู ครั้งที่ 71 พ.ศ. 2570</span>
                    </div>
                  </div>

                  <h2 class="hero-dir-title">
                    <span class="nowrap">ขอขอบพระคุณทุกท่าน</span><br>
                    <span class="hero-dir-subline"><span class="nowrap">ที่ร่วมส่งผลงาน</span><span class="nowrap">เข้ารับการคัดเลือก</span> <strong class="hero-dir-emphasis nowrap">เป็นจำนวนมาก</strong></span>
                  </h2>

                  <p class="hero-dir-desc">
                    ขอขอบพระคุณผู้บริหารสถานศึกษา ข้าราชการครู และบุคลากรทางการศึกษาทุกสังกัด<span class="nowrap">ในจังหวัดอุบลราชธานี</span>
                    ทุกผลงานคือเกียรติภูมิและแบบอย่างอันงดงามในการเชิดชูคุณค่า<span class="nowrap">แห่งวิชาชีพครู</span>
                  </p>

                  <div class="hero-awards-tier" aria-label="ประเภทรางวัลทั้ง 5 ประเภท">
                    <div class="hero-award-flagship">รางวัลอุบลคุรุคุณากรเพชรเสมา</div>
                    <div class="hero-award-others">
                      <span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span>
                      <span class="hero-dot-sep" aria-hidden="true">•</span>
                      <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>
                      <span class="hero-dot-sep" aria-hidden="true">•</span>
                      <span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span>
                      <span class="hero-dot-sep" aria-hidden="true">•</span>
                      <span class="nowrap">รางวัลอุบลเสมาจริยากร</span>
                    </div>
                  </div>

                  <div class="hero-actions">
                    ${isExtendedOpen ? `
                      <a href="#apply" class="btn btn-gold" data-route="apply">
                        ${U.icon('filePlus', 18)} ยื่นใบสมัคร (ถึง ${esc(appCloseText)})
                      </a>
                    ` : `
                      <a href="#status" class="btn btn-gold" data-route="status">
                        ${U.icon('search', 18)} ตรวจสอบสถานะใบสมัคร
                      </a>
                    `}
                    ${isEarlyConfirmActive ? `
                      <a href="#confirm" class="btn btn-line-green" data-route="confirm">
                        ${U.icon('checkCircle', 18)} ตอบรับล่วงหน้า (เฉพาะโล่รางวัล)
                      </a>
                    ` : ''}
                    ${isResultsReady ? `
                      <a href="#results" class="btn btn-ghost-light" data-route="results">
                        ${U.icon('award', 18)} ดูประกาศผลรางวัล
                      </a>
                    ` : `
                      <a href="#results" class="btn btn-ghost-light" data-route="results">
                        ${U.icon('calendar', 18)} กำหนดประกาศผล ${esc(annShortText)}
                      </a>
                    `}
                  </div>
                </div>

                <div class="hero-director-visual">
                  <div class="hero-director-halo" aria-hidden="true"></div>
                  <img src="assets/director-sakhon.png" alt="ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์ ศึกษาธิการจังหวัดอุบลราชธานี" class="hero-director-portrait" width="490" height="488">
                  <div class="hero-director-blend" aria-hidden="true"></div>
                  <div class="hero-director-plaque">
                    <strong class="nowrap">ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์</strong>
                    <span>ศึกษาธิการจังหวัดอุบลราชธานี</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>

        <p class="visually-hidden hero-carousel-status" role="status" aria-live="polite"></p>

        <div class="hero-carousel-bar">
          <div class="container hero-carousel-bar-inner">
            <nav class="hero-carousel-markers" aria-label="เลือกแบนเนอร์ที่ต้องการแสดง">
              <button type="button" class="hero-marker-btn" aria-current="true" aria-label="ไปที่สไลด์ที่ 1: ประกาศคัดเลือกรางวัล">
                <span class="hero-marker-dot" aria-hidden="true"></span>
                <span class="hero-marker-label-full">ประกาศคัดเลือกรางวัลฯ 2569</span>
                <span class="hero-marker-label-short">ประกาศฯ 2569</span>
              </button>
              <button type="button" class="hero-marker-btn" aria-label="ไปที่สไลด์ที่ 2: สารจากศึกษาธิการจังหวัดอุบลราชธานี">
                <span class="hero-marker-dot" aria-hidden="true"></span>
                <span class="hero-marker-label-full">สารจากศึกษาธิการจังหวัดอุบลราชธานี</span>
                <span class="hero-marker-label-short">สารจากศึกษาธิการฯ</span>
              </button>
            </nav>
            <button type="button" class="hero-pause-btn" data-hero-pause aria-label="พักการสลับแบนเนอร์อัตโนมัติ">
              ${U.icon('pause', 14)}<span>พักการเลื่อน</span>
            </button>
          </div>
        </div>
      </section>

      <section class="schedule-ribbon" aria-label="กำหนดการดำเนินการ">
        <div class="container">
          <div class="schedule-grid">
            <div class="schedule-step">
              <span class="schedule-badge tabular">1</span>
              <div class="schedule-body">
                <strong>${isExtendedOpen ? 'ขยายเวลารับสมัคร &amp; เอกสารเพิ่ม' : 'คัดกรองและยื่นใบสมัคร'}</strong>
                <span class="schedule-desc">${isExtendedOpen ? 'ขยายเวลาถึง' : 'ภายใน'} <span class="nowrap">${esc(appCloseText)}</span><br>(<span class="nowrap">รับรหัสใบสมัครทันที</span>)</span>
              </div>
            </div>
            <div class="schedule-step">
              <span class="schedule-badge tabular">2</span>
              <div class="schedule-body">
                <strong>ตรวจคุณสมบัติ &amp; คัดเลือก</strong>
                <span class="schedule-desc">ตรวจสอบโดยเจ้าหน้าที่<br>และพิจารณา<span class="nowrap">คัดเลือก</span>โดย<span class="nowrap">คณะกรรมการ</span></span>
              </div>
            </div>
            <div class="schedule-step">
              <span class="schedule-badge tabular">3</span>
              <div class="schedule-body">
                <strong>ประกาศรายชื่อผู้ได้รับรางวัล</strong>
                <span class="schedule-desc"><span class="nowrap">${esc(annDateText)}</span><br>(ล็อกหน้าประกาศผลจนถึงวันดังกล่าว)</span>
              </div>
            </div>
            <div class="schedule-step gold">
              <span class="schedule-badge tabular">4</span>
              <div class="schedule-body">
                <strong>ตอบรับและเข้ารับรางวัล</strong>
                <span class="schedule-desc"><span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span><br>ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จ.อุบลราชธานี</span></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="page-section">
        <div class="container">
          <!-- Bento Dashboard อ่านง่าย แยกชัดเจนทั้งภาพรวม 3 กล่อง และยอดแยกครบทั้ง 5 ประเภทรางวัล -->
          <div class="bento-dashboard" aria-label="สรุปจำนวนผู้สมัครและสถานะระบบ">
            <div class="bento-top-row">
              <div class="bento-box primary-accent">
                <span class="b-label">จำนวนผู้ยื่นใบสมัคร / เสนอชื่อทั้งหมด</span>
                <span class="b-val tabular"><span data-stat-total>${(stats.totalApplications || 0).toLocaleString()}</span> <small style="font-size:0.95rem; font-weight:500;">ราย</small></span>
                <span class="b-sub">${deadlinePassed ? `ปิดรับสมัครแล้วเมื่อ <span class="nowrap">${esc(appCloseText)}</span>` : `${isExtendedOpen ? '<strong style="color:var(--purple-900);">ขยายเวลารับสมัคร</strong> • ' : 'ไม่จำกัดจำนวนผู้ได้รับรางวัล • '}<span id="homeDeadlineCountdown" class="tabular">กำลังคำนวณเวลา...</span>`}</span>
              </div>
              <div class="bento-box">
                <span class="b-label">สถานะการประกาศผลรางวัล</span>
                <span class="b-val" style="font-size:1.3rem;">${isResultsReady ? 'เปิดประกาศผลรางวัลแล้ว' : `กำหนดประกาศผล <span class="nowrap">${esc(annDateText.replace(/^วัน[^\s]+ที่\s*/, ''))}</span>`}</span>
                <span class="b-sub">${isResultsReady ? 'ตรวจสอบรายชื่อได้ที่เมนูประกาศผล' : `กำหนดประกาศรายชื่อภายใน <span class="nowrap">${esc(annDateText)}</span>`}</span>
              </div>
              <div class="bento-box">
                <span class="b-label">ความพึงพอใจ &amp; สถิติผู้เข้าชมเว็บไซต์</span>
                <span class="b-val tabular" data-stat-sat>${stats.avgSatisfaction ? stats.avgSatisfaction + ' / 5' : '-'}</span>
                <span class="b-sub">
                  ผู้ร่วมประเมิน <strong class="tabular" data-stat-satcount>${(stats.surveyCount || 0).toLocaleString()}</strong> คน
                  <span style="display:block; margin-top:4px; color:var(--purple-900); font-weight:600;">
                    ผู้เข้าชมเว็บไซต์ <strong class="tabular" data-stat-visits>${visitTotal.toLocaleString()}</strong> ครั้ง (วันนี้ <span class="tabular" data-stat-visits-today>${visitToday.toLocaleString()}</span>)
                  </span>
                </span>
              </div>
            </div>

            <div class="bento-awards-row">
              <div class="bento-award-tile gold-tile">
                <span class="bat-name"><span class="nowrap">อุบลคุรุคุณากรเพชรเสมา</span></span>
                <span class="bat-count tabular"><span data-stat-award="PS">${(stats.byAward?.PS || 0).toLocaleString()}</span> <small>ราย</small></span>
                <span class="bat-rule">อายุงาน ≥ 20 ปี • รับได้ครั้งเดียว</span>
              </div>
              <div class="bento-award-tile">
                <span class="bat-name"><span class="nowrap">อุบลคุรุคุณากรราชธานี</span></span>
                <span class="bat-count tabular"><span data-stat-award="RT">${(stats.byAward?.RT || 0).toLocaleString()}</span> <small>ราย</small></span>
                <span class="bat-rule">อายุงาน ≥ 10 ปี</span>
              </div>
              <div class="bento-award-tile">
                <span class="bat-name"><span class="nowrap">อุบลเสมาคุณูปการ</span></span>
                <span class="bat-count tabular"><span data-stat-award="KN">${(stats.byAward?.KN || 0).toLocaleString()}</span> <small>ราย</small></span>
                <span class="bat-rule">ไม่จำกัดอายุงาน ทุกสังกัด</span>
              </div>
              <div class="bento-award-tile">
                <span class="bat-name"><span class="nowrap">อุบลเสมาปูชนียกร</span></span>
                <span class="bat-count tabular"><span data-stat-award="PC">${(stats.byAward?.PC || 0).toLocaleString()}</span> <small>ราย</small></span>
                <span class="bat-rule">จากการเสนอชื่อ (ห้ามเสนอเอง)</span>
              </div>
              <div class="bento-award-tile">
                <span class="bat-name"><span class="nowrap">อุบลเสมาจริยากร</span></span>
                <span class="bat-count tabular"><span data-stat-award="JR">${(stats.byAward?.JR || 0).toLocaleString()}</span> <small>ราย</small></span>
                <span class="bat-rule">แบบอย่างคุณธรรม ปลอดอบายมุข</span>
              </div>
            </div>
          </div>

          <div class="section-header">
            <div>
              <h2>ประเภทรางวัลทั้ง 5 ประเภท ตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี</h2>
              <p>กติกาเคร่งครัด: ผู้สมัคร/ผู้ได้รับการเสนอชื่อ 1 ท่าน ยื่นได้ 1 รางวัลเท่านั้น โดยนับอายุการทำงานจากวันบรรจุถึงวันที่ <span class="nowrap">25 ธันวาคม 2569</span></p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="btnViewPastPS">
              ${U.icon('search', 15)} ตรวจสอบรายชื่อเพชรเสมา 2568 (48 ราย)
            </button>
          </div>

          <div class="award-list">
            ${D.AWARDS.map(a => `
              <article class="award-row ${a.code === 'PS' ? 'featured' : ''}">
                <div>
                  <div class="award-title-line">
                    <span class="award-code-pill">รหัส ${a.code} • แนบท้าย ${a.annex}</span>
                    <h3><span class="nowrap">${esc(a.name)}</span></h3>
                    <span class="badge ${a.code === 'PS' ? 'badge-gold' : 'badge-purple'}">${esc(a.tierLabel)}</span>
                  </div>
                  <p class="award-desc">${U.formatThaiSafe(a.summary)}</p>
                  <ul class="award-rules">
                    ${a.keyRules.map(r => `<li>${U.formatThaiSafe(r)}</li>`).join('')}
                  </ul>
                </div>
                <div class="award-meta-actions">
                  <span class="award-count-note tabular">ยื่นแล้วในระบบ: <strong data-stat-award="${a.code}">${(stats.byAward?.[a.code] || 0).toLocaleString()}</strong> ราย</span>
                  <a href="#apply?award=${a.code}" class="btn ${a.code === 'PS' ? 'btn-gold' : 'btn-primary'} btn-sm" data-apply-award="${a.code}">
                    ${U.icon('filePlus', 16)} ${a.submissionType === 'nomination' ? 'คัดกรองและเสนอชื่อ' : 'คัดกรองและยื่นสมัคร'}
                  </a>
                </div>
              </article>
            `).join('')}
          </div>

          <!-- หมายเหตุตามประกาศแนบท้าย 1-3 (ตรงตามเอกสารประกาศทุกถ้อยคำ) -->
          <div class="panel" style="margin-top:28px; background:var(--gold-50); border-color:var(--gold-400);">
            <div class="panel-head" style="border-bottom-color:var(--gold-400);">
              <h2>${U.icon('alertCircle', 20)} หมายเหตุสำคัญตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี (กรุณาอ่านทำความเข้าใจก่อนยื่นใบสมัคร)</h2>
            </div>
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap:18px; font-size:0.9rem; color:var(--ink-primary);">
              <div style="background:#FFFFFF; border:1px solid var(--border-hairline); border-radius:var(--radius-sm); padding:16px;">
                <strong style="color:var(--purple-900); display:block; margin-bottom:8px;">หมายเหตุ แนบท้ายประกาศ 1 (<span class="nowrap">รางวัลอุบลคุรุคุณากรเพชรเสมา</span> / <span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span> / <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>)</strong>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:6px; color:var(--ink-secondary);">
                  <li>ผู้ได้รับรางวัล “<span class="nowrap">อุบลคุรุคุณากรเพชรเสมา</span>” จะได้รับเกียรติบัตรซึ่งลงนามโดยผู้ว่าราชการจังหวัดอุบลราชธานี และเข้ารับรางวัลจากผู้ว่าราชการจังหวัดอุบลราชธานี <strong>โดยจะต้องมารับรางวัลด้วยตนเอง</strong></li>
                  <li>ผู้ได้รับรางวัล <span class="nowrap">อุบลคุรุคุณากรราชธานี</span>และ<span class="nowrap">อุบลเสมาคุณูปการ</span> จะได้รับเกียรติบัตรซึ่งลงนามศึกษาธิการจังหวัดอุบลราชธานี</li>
                  <li>ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำเกียรติบัตร และหากประสงค์รับโล่รางวัลเพิ่มเติม ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำโล่รางวัลตามอัตราและวิธีการที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด</li>
                </ol>
                <p style="margin:8px 0 0; font-size:0.84rem; color:var(--ink-muted);">ทั้งนี้ การรับรางวัลในงานวันครู ครั้งที่ 71 พ.ศ. 2570 ใน<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> ขอให้แจ้งความประสงค์ตามช่องทางที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด</p>
              </div>

              <div style="background:#FFFFFF; border:1px solid var(--border-hairline); border-radius:var(--radius-sm); padding:16px;">
                <strong style="color:var(--purple-900); display:block; margin-bottom:8px;">หมายเหตุ แนบท้ายประกาศ 2 (<span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span>)</strong>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:6px; color:var(--ink-secondary);">
                  <li>ผู้ได้รับรางวัล “<span class="nowrap">อุบลเสมาปูชนียกร</span>” จะได้รับเกียรติบัตรตามที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด <strong>(ผู้จัดงานประสงค์ให้ผู้ได้รับรางวัลมารับด้วยตนเอง หรือผู้ที่เสนอชื่อมารับแทนในงานวันครู ครั้งที่ 71)</strong></li>
                  <li>ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำเกียรติบัตร และหากประสงค์รับโล่รางวัลเพิ่มเติม ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำโล่รางวัลตามอัตราและวิธีการที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด</li>
                </ol>
              </div>

              <div style="background:#FFFFFF; border:1px solid var(--border-hairline); border-radius:var(--radius-sm); padding:16px;">
                <strong style="color:var(--purple-900); display:block; margin-bottom:8px;">หมายเหตุ แนบท้ายประกาศ 3 (<span class="nowrap">รางวัลอุบลเสมาจริยากร</span>)</strong>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:6px; color:var(--ink-secondary);">
                  <li>ผู้ได้รับรางวัล “<span class="nowrap">อุบลเสมาจริยากร</span>” จะได้รับเกียรติบัตรตามที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด <strong>(ผู้จัดงานประสงค์ให้ผู้ได้รับรางวัลมารับรางวัลด้วยตนเองในงานวันครู ครั้งที่ 71)</strong></li>
                  <li>ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำเกียรติบัตร และหากประสงค์รับโล่รางวัลเพิ่มเติม ผู้ได้รับรางวัล (หรือหน่วยงานต้นสังกัด) เป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำโล่รางวัลตามอัตราและวิธีการที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด</li>
                </ol>
              </div>
            </div>
          </div>

          <div class="two-col-info">
            <div class="panel">
              <div class="panel-head">
                <h3>${U.icon('shield', 18)} หน่วยงานทางการศึกษา 16 หน่วยงานในจังหวัดอุบลราชธานี (ตามประกาศข้อ 2)</h3>
              </div>
              <ol class="agency-grid">
                ${D.AGENCIES.map((ag, i) => `<li><span class="agency-num tabular">${i + 1}.</span><span>${esc(ag)}</span></li>`).join('')}
              </ol>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3>${U.icon('fileText', 18)} ดาวน์โหลดประกาศหลักเกณฑ์และแบบฟอร์มรับรองทางการ (PDF ต้นฉบับ)</h3>
              </div>
              <p style="margin-top:0; color:var(--ink-secondary); font-size:0.92rem;">
                สามารถเปิดอ่านหรือดาวน์โหลด <strong>ประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี (ฉบับลงนาม 14 หน้า)</strong>
                และแบบฟอร์มรับรองทางการสำหรับรางวัล <strong><span class="nowrap">อุบลเสมาจริยากร</span></strong> และ <strong><span class="nowrap">อุบลเสมาปูชนียกร</span></strong> ได้โดยตรงด้านล่างค่ะ
              </p>
              <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:18px;">
                <a href="${pdfAnn.url}" target="_blank" rel="noopener" class="btn btn-primary">
                  ${U.icon('download', 16)} เปิด/ดาวน์โหลด ประกาศสำนักงานฯ หลักเกณฑ์คัดเลือก ฉบับเต็ม (PDF 14 หน้า)
                </a>
                <a href="${pdfJR.url}" target="_blank" rel="noopener" class="btn btn-secondary">
                  ${U.icon('download', 16)} เปิด/ดาวน์โหลด หนังสือรับรองความประพฤติและการปลอดอบายมุข (PDF ทางการ)
                </a>
                <a href="${pdfPC.url}" target="_blank" rel="noopener" class="btn btn-secondary">
                  ${U.icon('download', 16)} เปิด/ดาวน์โหลด แบบรับรองการเสนอชื่อรางวัล “อุบลเสมาปูชนียกร” (PDF ทางการ)
                </a>
              </div>
              <div class="notice info" style="margin-bottom:0;">
                ${U.icon('checkCircle', 18)}
                <div>
                  <strong>กำหนดการสำคัญ:</strong> ปิดรับใบสมัครอัตโนมัติ <span class="nowrap">${esc(appCloseText)}</span> • ประกาศผลภายใน <span class="nowrap">${esc(annDateText)}</span> (การตัดสินของคณะกรรมการถือเป็นที่สุด)
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    if (!deadlinePassed) {
      startCountdownLoop(appCloseIso, 'homeDeadlineCountdown', 'inline');
    }

    root.querySelectorAll('[data-apply-award]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.App.navigate('apply', { award: btn.getAttribute('data-apply-award') });
      });
    });

    root.querySelector('#btnViewPastPS')?.addEventListener('click', openPastPhetSemaModal);
    initHeroCarousel(root.querySelector('#homeHeroCarousel'));
  }

  function patchHomeStats(root, appState) {
    const stats = appState.bootstrap?.stats;
    if (!stats || !root) return;
    const tot = root.querySelector('[data-stat-total]');
    if (tot) tot.textContent = (stats.totalApplications || 0).toLocaleString();
    const sat = root.querySelector('[data-stat-sat]');
    if (sat) sat.textContent = stats.avgSatisfaction ? `${stats.avgSatisfaction} / 5` : '-';
    const satCnt = root.querySelector('[data-stat-satcount]');
    if (satCnt) satCnt.textContent = (stats.surveyCount || 0).toLocaleString();
    const visits = appState.bootstrap?.visits;
    if (visits) {
      const vTot = Number(visits.total ?? visits.totalVisits ?? 0);
      const vTod = Number(visits.today ?? visits.todayVisits ?? 0);
      root.querySelectorAll('[data-stat-visits]').forEach(el => {
        el.textContent = vTot.toLocaleString();
      });
      root.querySelectorAll('[data-stat-visits-today]').forEach(el => {
        el.textContent = vTod.toLocaleString();
      });
    }
    ['PS', 'RT', 'KN', 'PC', 'JR'].forEach(code => {
      root.querySelectorAll(`[data-stat-award="${code}"]`).forEach(el => {
        el.textContent = (stats.byAward?.[code] || 0).toLocaleString();
      });
    });
  }

  // ==========================================================================
  // 2. หน้ายื่นใบสมัคร / เสนอชื่อออนไลน์ (2-STAGE: ด่านคัดกรองก่อน -> ฟอร์มกรอกเต็ม)
  // ==========================================================================
  let applyState = {
    selectedAward: 'PS',
    stage: 'screen', // 'screen' | 'form' | 'receipt'
    screenedData: null,
    files: {},
    pendingRetry: null,
    receipt: null,
    surveyScores: { q1_ease: 0, q2_speed: 0, q3_clarity: 0, q4_design: 0, q5_overall: 0 },
    surveySuggestion: ''
  };

  function renderApply(root, appState, params = {}) {
    clearCountdown();
    if (params.award && D.AWARDS.some(a => a.code === params.award)) {
      if (applyState.selectedAward !== params.award || applyState.stage === 'receipt') {
        applyState.selectedAward = params.award;
        applyState.stage = 'screen';
        applyState.screenedData = null;
        applyState.receipt = null;
        applyState.files = {};
        applyState.pendingRetry = null;
        applyState.surveyScores = { q1_ease: 0, q2_speed: 0, q3_clarity: 0, q4_design: 0, q5_overall: 0 };
        applyState.surveySuggestion = '';
      }
    }

    const settings = appState.bootstrap?.settings || { applicationOpen: true };
    const award = D.getAwardByCode(applyState.selectedAward);
    const appCloseIsoApply = U.normalizeApplicationCloseIso(settings.applicationCloseIso);
    const appCloseTextApply = settings.applicationCloseText || U.formatApplicationCloseThai(appCloseIsoApply);
    const deadlinePassed = U.isApplicationDeadlinePassed(appCloseIsoApply) || settings.deadlinePassed;

    if (deadlinePassed || !settings.applicationOpen) {
      const suppTextApply = settings.supplementDeadlineText || U.formatSupplementDeadlineThai(settings.supplementDeadlineIso);
      const suppStillOpen = !U.isSupplementDeadlinePassed(settings.supplementDeadlineIso);
      root.innerHTML = `
        <div class="page-band"><div class="container"><h1>ยื่นใบสมัคร / เสนอชื่อเข้ารับการคัดเลือกรางวัล ประจำปี 2569</h1></div></div>
        <section class="page-section"><div class="container">
          <div class="panel" style="max-width:740px; margin:0 auto; text-align:center; padding:38px 26px;">
            <div style="color:var(--err-ink); margin-bottom:10px;">${U.icon('lock', 42)}</div>
            <h2 style="margin:0 0 8px; color:var(--purple-950);">ปิดรับการยื่นใบสมัคร / เสนอชื่อรายใหม่แล้ว</h2>
            <p style="color:var(--ink-secondary); margin:0 0 18px; line-height:1.7;">
              ${deadlinePassed
                ? `ระบบได้ปิดรับการยื่นใบสมัครรายใหม่โดยอัตโนมัติตามกำหนด <strong>${esc(appCloseTextApply)}</strong>`
                : 'ขณะนี้ระบบปิดรับการยื่นใบสมัคร/เสนอชื่อชั่วคราวตามการตั้งค่าของสำนักงานฯ'}
            </p>
            ${suppStillOpen ? `
              <div class="notice gold" style="text-align:left; margin-bottom:20px;">
                ${U.icon('upload', 18)}
                <div>
                  <strong>สำหรับผู้ที่ยื่นใบสมัครและได้รับรหัส (UBN69-...) แล้ว:</strong><br>
                  หากได้รับแจ้งสถานะ <strong>“ขอเอกสารเพิ่มเติม”</strong> หรือ <strong>“กำลังอัปโหลดเอกสาร”</strong> ท่านยังไม่เสียสิทธิ์ สามารถเข้าหน้า <strong>ตรวจสถานะ</strong> เพื่ออัปโหลดเอกสารเพิ่มเติมได้จนถึง <strong>${esc(suppTextApply)}</strong>
                </div>
              </div>
            ` : ''}
            <a href="#status" class="btn btn-primary" data-route="status">${U.icon('search', 16)} ตรวจสอบสถานะ / ส่งเอกสารเพิ่มเติม</a>
          </div>
        </div></section>
      `;
      return;
    }

    if (applyState.stage === 'receipt' && applyState.receipt) {
      renderApplicationReceipt(root, applyState.receipt, appState);
      return;
    }

    if (applyState.stage === 'form' && applyState.screenedData) {
      renderFullApplicationForm(root, award, appState);
      return;
    }

    renderPreScreeningGate(root, award, appState);
  }

  // --------------------------------------------------------------------------
  // ด่านที่ 1: คัดกรองคุณสมบัติ ตรวจเพชรเสมา 2568 (48 ราย) และยินยอมหมายเหตุ
  // --------------------------------------------------------------------------
  function renderPreScreeningGate(root, award, appState) {
    const isNom = award.code === 'PC';
    const isJR = award.code === 'JR';
    const isPS = award.code === 'PS';
    const prev = applyState.screenedData || {};
    const isCustomPrevPrefix = !!(prev.prefix && (prev.prefix === 'อื่นๆ' || !D.PREFIXES.includes(prev.prefix)));
    const prevPrefixSelect = isCustomPrevPrefix ? 'อื่นๆ' : (prev.prefix || '');
    const prevPrefixOther = (prev.prefix && prev.prefix !== 'อื่นๆ' && !D.PREFIXES.includes(prev.prefix)) ? prev.prefix : '';
    const gateSettings = appState.bootstrap?.settings || {};
    const gateCloseText = gateSettings.applicationCloseText || U.formatApplicationCloseThai(gateSettings.applicationCloseIso);

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>คัดกรองคุณสมบัติและตรวจสอบสิทธิ์ก่อนยื่นใบสมัคร ประจำปี 2569</h1>
          <p>ระบบจะตรวจสอบคุณสมบัติเบื้องต้น รายชื่อผู้เคยได้รับรางวัลเพชรเสมา 2568 (48 ราย) และอายุการทำงานก่อน • ปิดรับสมัครอัตโนมัติ <strong class="nowrap">${esc(gateCloseText)}</strong> (<span id="applyDeadlineInline" class="tabular"></span>)</p>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          <!-- Step Indicator -->
          <div class="summary-strip" style="grid-template-columns: repeat(3, 1fr); margin-bottom:22px;">
            <div class="summary-cell" style="background:var(--purple-50);">
              <span class="s-label">ด่านที่ 1 (ขั้นตอนปัจจุบัน)</span>
              <strong style="color:var(--purple-900);">คัดกรองคุณสมบัติและยินยอมหมายเหตุ</strong>
            </div>
            <div class="summary-cell">
              <span class="s-label">ด่านที่ 2 (เปิดเมื่อผ่านคัดกรอง)</span>
              <span style="color:var(--ink-muted);">กรอกประวัติและอัปโหลดไฟล์เอกสาร</span>
            </div>
            <div class="summary-cell">
              <span class="s-label">ด่านที่ 3</span>
              <span style="color:var(--ink-muted);">รับรหัสใบสมัครประจำตัว (UBN69-...)</span>
            </div>
          </div>

          <div class="panel">
            <div class="panel-head">
              <h2>${U.icon('award', 20)} 1. เลือกประเภทรางวัลที่ต้องการตรวจสอบสิทธิ์ (1 ท่านยื่นได้ 1 รางวัล)</h2>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <a href="${U.getOfficialFormPdf('ANNOUNCEMENT').url}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                  ${U.icon('fileText', 15)} อ่านประกาศหลักเกณฑ์ (PDF)
                </a>
                <button type="button" class="btn btn-secondary btn-sm" id="btnOpenPastPSFromScreen">
                  ${U.icon('search', 15)} ดูรายชื่อเพชรเสมา 2568 (48 ราย)
                </button>
              </div>
            </div>

            <div class="award-picker" role="tablist" aria-label="เลือกประเภทรางวัล">
              ${D.AWARDS.map(a => `
                <button type="button" class="award-pick-btn ${a.code === award.code ? 'active' : ''}" data-pick-award="${a.code}">
                  <span class="ap-code">รหัส ${a.code} • แนบท้าย ${a.annex}</span>
                  <span class="ap-name">${esc(a.shortName)}</span>
                  <span class="ap-sub">${a.minYears > 0 ? 'อายุงาน ≥ ' + a.minYears + ' ปี' : (a.code === 'PC' ? 'เสนอชื่อ (ห้ามเสนอตนเอง)' : (a.code === 'JR' ? 'ปลอดอบายมุข' : 'ไม่จำกัดอายุงาน'))}</span>
                </button>
              `).join('')}
            </div>

            <div class="notice ${isPS ? 'gold' : 'info'}" style="margin-bottom:0;">
              ${U.icon('shield', 18)}
              <div>
                <strong>${U.formatThaiSafe(award.name)}</strong> (${esc(award.tierLabel)})<br>
                ${U.formatThaiSafe(award.summary)}<br>
                <span style="font-size:0.86rem;"><strong>เงื่อนไขการเข้ารับรางวัล:</strong> ${U.formatThaiSafe(award.attendanceRuleText)}</span>
              </div>
            </div>
          </div>

          <form id="preScreenForm" class="panel" novalidate>
            <div class="panel-head">
              <h2>${U.icon('shield', 20)} 2. กรอกข้อมูลเบื้องต้นเพื่อคัดกรองคุณสมบัติ (${isNom ? 'ข้อมูลผู้ได้รับการเสนอชื่อ' : 'ข้อมูลผู้สมัคร'})</h2>
            </div>

            <div class="form-grid-3" style="margin-bottom:16px;">
              <div class="field">
                <label for="sc_prefix">คำนำหน้า <span class="req">*</span></label>
                <select id="sc_prefix" required>
                  <option value="">-- เลือกคำนำหน้า --</option>
                  ${D.PREFIXES.map(p => `<option value="${esc(p)}" ${prevPrefixSelect === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
                <div id="sc_prefixOtherWrap" class="${isCustomPrevPrefix ? '' : 'hidden'}" style="margin-top:8px;">
                  <input type="text" id="sc_prefixOther" value="${esc(prevPrefixOther)}" placeholder="โปรดระบุคำนำหน้า เช่น พ.ต.ท., จ.ส.อ., ม.ล." ${isCustomPrevPrefix ? 'required' : ''}>
                  <span class="field-hint">พิมพ์คำนำหน้าที่ถูกต้อง (ระบบจะใช้แทนคำว่า “อื่นๆ”)</span>
                </div>
              </div>
              <div class="field">
                <label for="sc_firstName">ชื่อ (ภาษาไทย) <span class="req">*</span></label>
                <input type="text" id="sc_firstName" value="${esc(prev.firstName || '')}" placeholder="กรอกชื่อจริง (ไม่ต้องใส่คำนำหน้า)" required>
              </div>
              <div class="field">
                <label for="sc_lastName">นามสกุล (ภาษาไทย) <span class="req">*</span></label>
                <input type="text" id="sc_lastName" value="${esc(prev.lastName || '')}" placeholder="กรอกนามสกุล" required>
              </div>
            </div>

            <!-- กล่องแจ้งเตือนอัตโนมัติทันทีเมื่อพิมพ์ชื่อตรงกับผู้เคยได้รับเพชรเสมา 2568 (48 ราย) -->
            <div id="livePastPsWarning" class="hidden" style="margin-bottom:16px;"></div>

            <div class="form-grid" style="margin-bottom:16px;">
              <div class="field">
                <label for="sc_citizenId">เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ${isNom ? '(ผู้ได้รับการเสนอชื่อ)' : ''} <span class="req">*</span></label>
                <input type="text" id="sc_citizenId" value="${esc(prev.citizenId ? U.formatCitizenId(prev.citizenId) : '')}" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                <label style="display:inline-flex; align-items:center; gap:7px; margin-top:6px; font-size:0.83rem; font-weight:600; color:var(--purple-900); cursor:pointer;">
                  <input type="checkbox" id="sc_isForeignWp" ${prev.isForeignWorkPermit ? 'checked' : ''} style="width:16px; height:16px; accent-color:var(--purple-800);">
                  <span>ครูต่างชาติ (ใช้เลข Work Permit / หนังสือเดินทาง แทนเลข ปชช. 13 หลัก)</span>
                </label>
                <span class="field-hint" id="sc_cidHint">ใช้ตรวจสอบสิทธิ์ 1 ท่านต่อ 1 รางวัล และป้องกันการกรอกซ้ำ</span>
              </div>
              ${renderThaiDateInputs('sc_startDate', prev.startDate || '', 'วันที่บรรจุ / เริ่มปฏิบัติงาน (พ.ศ.)', award.annex === 1 || isJR)}
            </div>

            ${(isNom || isJR) ? `
              <div class="field" style="margin-bottom:16px; background:var(--purple-50); border:1.5px solid var(--purple-100); border-radius:var(--radius-sm); padding:14px 16px;">
                <label style="margin-bottom:8px; color:var(--purple-950);">
                  สถานภาพการปฏิบัติงานปัจจุบัน ${isNom ? '(ของผู้ได้รับการเสนอชื่อ)' : '(ของผู้สมัคร)'} <span class="req">*</span>
                  <span style="font-weight:400; font-size:0.84rem; color:var(--ink-muted);">— กรุณาติ๊กเลือกให้ชัดเจน (รางวัลนี้ไม่ได้บังคับแนบ ก.พ.7)</span>
                </label>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:10px;">
                  <label class="check-box-row" style="background:#FFFFFF; margin:0;">
                    <input type="radio" name="sc_nomineeStatus" id="sc_statusActive" value="ปฏิบัติหน้าที่อยู่" ${prev.nomineeStatus === 'ปฏิบัติหน้าที่อยู่' ? 'checked' : ''}>
                    <span><strong>ยังอยู่ในราชการ / ปฏิบัติหน้าที่อยู่</strong> (ยังไม่เกษียณอายุราชการ)</span>
                  </label>
                  <label class="check-box-row" style="background:#FFFFFF; margin:0;">
                    <input type="radio" name="sc_nomineeStatus" id="sc_statusRetired" value="เกษียณอายุราชการ" ${prev.nomineeStatus === 'เกษียณอายุราชการ' ? 'checked' : ''}>
                    <span><strong>เกษียณอายุราชการแล้ว</strong> (เคยปฏิบัติงานด้านการศึกษาใน จ.อุบลฯ)</span>
                  </label>
                </div>
              </div>
            ` : ''}

            <div id="sc_tenureBox" class="tenure-result" style="margin-bottom:20px;">
              <div>
                <strong>อายุการทำงาน (นับจากวันบรรจุ ถึงวันที่ 25 ธันวาคม 2569):</strong>
                <div id="sc_tenureText" class="tabular" style="font-size:1.05rem; font-weight:700; margin-top:2px;">กรุณาระบุวันที่บรรจุเพื่อคำนวณอายุงาน</div>
              </div>
              <div id="sc_tenureBadge"></div>
            </div>

            <div class="panel-head" style="margin-top:24px;">
              <h3>${U.icon('checkCircle', 18)} 3. ตรวจสอบคุณสมบัติตามประกาศฯ และยินยอมเงื่อนไขใน "หมายเหตุ"</h3>
            </div>

            <!-- กล่องข้อความหมายเหตุตามประกาศฉบับจริงครบทุกข้อ -->
            <div style="background:var(--gold-50); border:1.5px solid var(--gold-400); border-radius:var(--radius-sm); padding:16px 18px; margin-bottom:16px;">
              <strong style="color:var(--purple-950); display:block; margin-bottom:8px;">หมายเหตุตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี (แนบท้ายประกาศ ${award.annex} — ${esc(award.name)})</strong>
              <div style="display:flex; flex-direction:column; gap:6px; font-size:0.9rem; color:var(--ink-primary);">
                ${(award.officialRemarks || []).map(line => `<div>${U.formatThaiSafe(line)}</div>`).join('')}
              </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:22px;">
              <label class="check-box-row">
                <input type="checkbox" id="sc_chkAgency" required>
                <span><strong>คุณสมบัติสังกัด:</strong> ${isNom ? 'ผู้ได้รับการเสนอชื่อปฏิบัติงานหรือเคยปฏิบัติงาน (เกษียณอายุราชการ) ในหน่วยงานทางการศึกษา/สถานศึกษาในจังหวัดอุบลราชธานี (16 สังกัด)' : 'ข้าพเจ้าปฏิบัติงานในหน่วยงานทางการศึกษาหรือสถานศึกษาในจังหวัดอุบลราชธานี (16 หน่วยงานตามประกาศข้อ 2)'}</span>
              </label>

              <label class="check-box-row">
                <input type="checkbox" id="sc_chkDiscipline" required>
                <span><strong>คุณสมบัติทางวินัยและจรรยาบรรณ:</strong> ไม่เคยประพฤติผิดจรรยาบรรณวิชาชีพ ไม่เคยถูกลงโทษทางวินัย และไม่อยู่ระหว่างการดำเนินการทางวินัย การสอบสวน หรือดำเนินคดีใดๆ</span>
              </label>

              ${isPS ? `
                <label class="check-box-row" style="background:var(--gold-50); border-color:var(--gold-400);">
                  <input type="checkbox" id="sc_chkPhetSema" required>
                  <span><strong>เงื่อนไขเฉพาะรางวัลเพชรเสมา:</strong> ข้าพเจ้าไม่เคยได้รับรางวัล “อุบลคุรุคุณากรเพชรเสมา” มาก่อน และรับทราบว่าหากได้รับรางวัล <strong>จะต้องเข้ารับรางวัลจากผู้ว่าราชการจังหวัดอุบลราชธานีด้วยตนเอง</strong> ในวันเสาร์ที่ 16 มกราคม 2570</span>
                </label>
              ` : ''}

              ${isNom ? `
                <label class="check-box-row" style="background:var(--info-bg); border-color:var(--info-border);">
                  <input type="checkbox" id="sc_chkNomRule" required>
                  <span><strong>เงื่อนไขเฉพาะรางวัลอุบลเสมาปูชนียกร:</strong> รับรองว่า<strong>มิใช่การเสนอชื่อตนเอง</strong> (เสนอไม่เกิน 1 คนต่อหน่วยงาน/ต่อผู้เสนอชื่อ) และรับทราบว่าหากได้รับรางวัล <strong>ผู้ได้รับรางวัลมารับด้วยตนเอง หรือผู้ที่เสนอชื่อมารับแทน</strong> ในงานวันครู ครั้งที่ 71</span>
                </label>
              ` : ''}

              ${isJR ? `
                <label class="check-box-row" style="background:var(--ok-bg); border-color:var(--ok-border);">
                  <input type="checkbox" id="sc_chkViceRule" required>
                  <span><strong>เงื่อนไขเฉพาะรางวัลอุบลเสมาจริยากร:</strong> ข้าพเจ้าปลอดจากอบายมุขทุกประเภท (บุหรี่ บุหรี่ไฟฟ้า เครื่องดื่มแอลกอฮอล์ ยาเสพติด การพนัน) มีหนังสือรับรองจากผู้บังคับบัญชา และรับทราบว่าหากได้รับรางวัล <strong>จะต้องเข้ารับรางวัลด้วยตนเอง</strong> ในงานวันครู ครั้งที่ 71</span>
                </label>
              ` : ''}

              <label class="check-box-row" style="background:var(--purple-50); border-color:var(--purple-600);">
                <input type="checkbox" id="sc_chkRemarksConsent" required>
                <span><strong>การรับทราบและยินยอมตามหมายเหตุของประกาศฯ:</strong> ข้าพเจ้าได้อ่าน เข้าใจ และยินยอมปฏิบัติตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี หลักเกณฑ์ วิธีการ และ <strong>หมายเหตุ</strong> ข้างต้นทุกประการ รวมถึงยอมรับว่าการพิจารณาตัดสินของคณะกรรมการให้ถือเป็นที่สุด</span>
              </label>
            </div>

            <!-- ผลการคัดกรอง (กรณีไม่ผ่านจะเด้งแจ้งเตือนพร้อมปุ่มสลับรางวัลอื่นทันที!) -->
            <div id="preScreenResultHost" style="margin-bottom:18px;"></div>

            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
              <a href="#home" class="btn btn-secondary" data-route="home">ย้อนกลับหน้าหลัก</a>
              <button type="submit" class="btn btn-gold" id="btnRunPreScreen">
                ${U.icon('checkCircle', 18)} ตรวจสอบคุณสมบัติและดำเนินการกรอกใบสมัคร
              </button>
            </div>
          </form>
        </div>
      </section>
    `;

    bindPreScreenEvents(root, award, appState);
    startCountdownLoop(U.normalizeApplicationCloseIso(appState.bootstrap?.settings?.applicationCloseIso), 'applyDeadlineInline', 'inline');
  }

  function bindPreScreenEvents(root, award, appState) {
    root.querySelector('#btnOpenPastPSFromScreen')?.addEventListener('click', openPastPhetSemaModal);

    root.querySelectorAll('[data-pick-award]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyState.selectedAward = btn.getAttribute('data-pick-award');
        applyState.stage = 'screen';
        renderPreScreeningGate(root, D.getAwardByCode(applyState.selectedAward), appState);
      });
    });

    // ช่องพิมพ์ระบุคำนำหน้าเพิ่มเติมเมื่อเลือก "อื่นๆ"
    const prefixSelEl = root.querySelector('#sc_prefix');
    const prefixOtherWrap = root.querySelector('#sc_prefixOtherWrap');
    const prefixOtherEl = root.querySelector('#sc_prefixOther');
    const syncPrefixOther = (focusInput = false) => {
      const isOther = prefixSelEl?.value === 'อื่นๆ';
      if (prefixOtherWrap) prefixOtherWrap.classList.toggle('hidden', !isOther);
      if (prefixOtherEl) {
        prefixOtherEl.required = isOther;
        if (!isOther) prefixOtherEl.value = '';
        else if (focusInput) prefixOtherEl.focus();
      }
    };
    prefixSelEl?.addEventListener('change', () => syncPrefixOther(true));
    const readScPrefix = () => {
      const sel = (prefixSelEl?.value || '').trim();
      if (sel !== 'อื่นๆ') return sel;
      return (prefixOtherEl?.value || '').trim();
    };

    // Live check 48-person 2568 Phet Sema list ทันทีขณะที่กรอกชื่อ-นามสกุล!
    const fnEl = root.querySelector('#sc_firstName');
    const lnEl = root.querySelector('#sc_lastName');
    const pastWarnEl = root.querySelector('#livePastPsWarning');

    const checkLivePastPS = () => {
      if (award.code !== 'PS') {
        pastWarnEl.classList.add('hidden');
        pastWarnEl.innerHTML = '';
        return null;
      }
      const hit = D.findPastPhetSemaWinner(fnEl.value, lnEl.value);
      if (hit) {
        pastWarnEl.classList.remove('hidden');
        pastWarnEl.innerHTML = `
          <div class="notice err" style="margin-bottom:0; flex-direction:column; gap:10px;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('alertCircle', 22)}
              <div>
                <strong>ตรวจพบรายชื่อผู้เคยได้รับรางวัล “อุบลคุรุคุณากรเพชรเสมา ประจำปี 2568” แล้ว!</strong><br>
                ลำดับที่ ${hit.no}: <strong>${esc(hit.prefix)}${esc(hit.firstName)} ${esc(hit.lastName)}</strong> (${esc(hit.position)} • ${esc(hit.org)})<br>
                ตามแนบท้ายประกาศ 1 ข้อ 3.3 ผู้ได้รับรางวัลเพชรเสมาจะได้รับรางวัลเพียงครั้งเดียว <strong>ไม่สามารถยื่นขอรางวัลเพชรเสมาซ้ำได้</strong> เพื่อไม่ให้ท่านเสียเวลา กรุณาเลือกยื่นขอรางวัลอื่นที่มีคุณสมบัติแทนค่ะ:
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; padding-left:32px;">
              <button type="button" class="btn btn-primary btn-sm" data-alt-award="RT">สลับไปยื่น "รางวัลอุบลคุรุคุณากรราชธานี"</button>
              <button type="button" class="btn btn-secondary btn-sm" data-alt-award="KN">สลับไปยื่น "รางวัลอุบลเสมาคุณูปการ"</button>
              <button type="button" class="btn btn-secondary btn-sm" data-alt-award="JR">สลับไปยื่น "รางวัลอุบลเสมาจริยากร"</button>
            </div>
          </div>
        `;
        pastWarnEl.querySelectorAll('[data-alt-award]').forEach(b => {
          b.addEventListener('click', () => {
            applyState.screenedData = {
              prefix: readScPrefix() || (prefixSelEl?.value || '').trim(),
              firstName: fnEl.value.trim(),
              lastName: lnEl.value.trim(),
              citizenId: root.querySelector('#sc_citizenId').value.replace(/\D/g, ''),
              startDate: readThaiDateIso('sc_startDate') !== 'INVALID' ? readThaiDateIso('sc_startDate') : ''
            };
            applyState.selectedAward = b.getAttribute('data-alt-award');
            renderPreScreeningGate(root, D.getAwardByCode(applyState.selectedAward), appState);
          });
        });
      } else {
        pastWarnEl.classList.add('hidden');
        pastWarnEl.innerHTML = '';
      }
      return hit;
    };

    fnEl?.addEventListener('input', checkLivePastPS);
    lnEl?.addEventListener('input', checkLivePastPS);
    checkLivePastPS();

    // Live Thai ID / Foreign Work Permit Checksum
    const cidEl = root.querySelector('#sc_citizenId');
    const cidHint = root.querySelector('#sc_cidHint');
    const wpChkEl = root.querySelector('#sc_isForeignWp');
    const syncCidValidation = () => {
      if (!cidEl || !cidHint) return;
      const isWp = !!wpChkEl?.checked;
      if (isWp) {
        cidEl.placeholder = 'เช่น WP340012345 หรือเลข Work Permit / Passport';
        const norm = U.normalizeIdentityId(cidEl.value);
        if (!norm.length) {
          cidHint.textContent = 'กรอกเลขใบอนุญาตทำงาน (Work Permit) หรือเลขหนังสือเดินทาง 5–20 หลัก';
          cidHint.style.color = '';
        } else if (U.isValidWorkPermitOrPassport(norm)) {
          cidHint.textContent = `รูปแบบเลข Work Permit / Passport ถูกต้อง (${norm})`;
          cidHint.style.color = 'var(--ok-ink)';
        } else {
          cidHint.textContent = 'กรุณากรอกตัวอักษรภาษาอังกฤษหรือตัวเลข 5–20 หลัก';
          cidHint.style.color = 'var(--warn-ink)';
        }
        return;
      }
      cidEl.placeholder = 'X-XXXX-XXXXX-XX-X หรือติ๊กครูต่างชาติเพื่อกรอก Work Permit';
      if (/[a-zA-Z]/.test(cidEl.value)) {
        if (wpChkEl) wpChkEl.checked = true;
        syncCidValidation();
        return;
      }
      const digits = cidEl.value.replace(/\D/g, '').slice(0, 13);
      cidEl.value = U.formatCitizenId(digits);
      if (!digits.length) {
        cidHint.textContent = 'ใช้ตรวจสอบสิทธิ์ 1 ท่านต่อ 1 รางวัล และป้องกันการกรอกซ้ำ';
        cidHint.style.color = '';
      } else if (digits.length < 13) {
        cidHint.textContent = `กรอกแล้ว ${digits.length} / 13 หลัก`;
        cidHint.style.color = 'var(--warn-ink)';
      } else if (U.isValidThaiId(digits)) {
        cidHint.textContent = 'เลขประจำตัวประชาชน 13 หลักถูกต้องตามโครงสร้าง';
        cidHint.style.color = 'var(--ok-ink)';
      } else {
        cidHint.textContent = 'เลขประจำตัวประชาชนไม่ถูกต้อง (หากเป็นครูต่างชาติ กรุณาติ๊ก “ครูต่างชาติ” ด้านบน)';
        cidHint.style.color = 'var(--err-ink)';
      }
    };
    cidEl?.addEventListener('input', syncCidValidation);
    wpChkEl?.addEventListener('change', syncCidValidation);

    // Live Service Tenure Calculation (วันบรรจุ ถึง 25 ธ.ค. 2569)
    const updateScTenure = () => {
      const box = root.querySelector('#sc_tenureBox');
      const txt = root.querySelector('#sc_tenureText');
      const bdg = root.querySelector('#sc_tenureBadge');
      const iso = readThaiDateIso('sc_startDate');
      if (!iso) {
        box.className = 'tenure-result';
        txt.textContent = 'กรุณาระบุวันที่บรรจุเพื่อคำนวณอายุงานถึง 25 ธันวาคม 2569';
        bdg.innerHTML = '';
        return null;
      }
      if (iso === 'INVALID') {
        box.className = 'tenure-result error';
        txt.textContent = 'วันที่ที่เลือกไม่มีอยู่ในปฏิทิน กรุณาตรวจสอบวันและเดือน';
        bdg.innerHTML = '';
        return null;
      }
      const res = U.calcServiceDuration(iso, appState.bootstrap?.settings?.applicationDeadline || window.APP_ENV.CUTOFF_DATE);
      if (!res || res.invalid) {
        box.className = 'tenure-result error';
        txt.textContent = res ? res.message : 'วันที่ไม่ถูกต้อง';
        bdg.innerHTML = '';
        return null;
      }
      txt.textContent = res.text;
      if (award.minYears > 0 && res.years < award.minYears) {
        box.className = 'tenure-result error';
        const alt = res.years >= 10 ? 'RT' : 'KN';
        const altName = D.getAwardByCode(alt).shortName;
        bdg.innerHTML = `
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px;">
            <span class="badge badge-red">อายุงานไม่ครบ ${award.minYears} ปี</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btnScSwitchAlt">สลับไปยื่น "${esc(altName)}"</button>
          </div>
        `;
        root.querySelector('#btnScSwitchAlt')?.addEventListener('click', () => {
          applyState.screenedData = {
            prefix: readScPrefix() || (prefixSelEl?.value || '').trim(),
            firstName: fnEl.value.trim(),
            lastName: lnEl.value.trim(),
            citizenId: U.normalizeIdentityId(cidEl.value),
            isForeignWorkPermit: !!wpChkEl?.checked,
            startDate: iso
          };
          applyState.selectedAward = alt;
          renderPreScreeningGate(root, D.getAwardByCode(alt), appState);
        });
      } else if (res.years >= 40) {
        box.className = 'tenure-result';
        box.style.borderColor = 'var(--warn-border)';
        box.style.background = 'var(--warn-bg)';
        bdg.innerHTML = `<span class="badge badge-amber">อายุงาน ${res.years} ปี — โปรดตรวจว่ากรอก “พ.ศ. บรรจุ” ไม่ใช่ “พ.ศ. เกิด”</span>`;
      } else {
        box.style.borderColor = '';
        box.style.background = '';
        box.className = 'tenure-result ok';
        bdg.innerHTML = `<span class="badge badge-green">อายุงานผ่านเกณฑ์ ${award.minYears > 0 ? `(≥ ${award.minYears} ปี)` : '(ไม่จำกัดอายุงาน)'}</span>`;
      }
      return res;
    };
    root.querySelectorAll('[data-thai-date="sc_startDate"]').forEach(s => {
      s.addEventListener('change', updateScTenure);
      s.addEventListener('input', updateScTenure);
    });
    updateScTenure();

    const readScNomineeStatus = () => {
      if (award.code === 'PC' || award.code === 'JR') {
        const checked = root.querySelector('input[name="sc_nomineeStatus"]:checked');
        return checked ? checked.value : '';
      }
      return 'ปฏิบัติหน้าที่อยู่';
    };

    // Submit Pre-Screening Gate
    root.querySelector('#preScreenForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const host = root.querySelector('#preScreenResultHost');
      const rawPrefixSel = (prefixSelEl?.value || '').trim();
      const prefix = readScPrefix();
      const firstName = fnEl.value.trim();
      const lastName = lnEl.value.trim();
      const isForeignWorkPermit = !!wpChkEl?.checked;
      const citizenId = U.normalizeIdentityId(cidEl.value);
      const startDate = readThaiDateIso('sc_startDate');
      const nomineeStatus = readScNomineeStatus();

      if (rawPrefixSel === 'อื่นๆ' && (!prefix || /^อื่น\s*ๆ$/.test(prefix))) {
        window.App.toast('กรุณาพิมพ์ระบุคำนำหน้าของท่านในช่องที่ปรากฏ (ห้ามเว้นว่างหรือพิมพ์คำว่า "อื่นๆ")', 'err');
        prefixOtherEl?.focus();
        return;
      }
      if (!prefix || !firstName || !lastName) {
        window.App.toast('กรุณากรอกคำนำหน้า ชื่อ และนามสกุลให้ครบถ้วน', 'err');
        return;
      }
      if (!U.isValidApplicantId(citizenId, isForeignWorkPermit)) {
        window.App.toast(isForeignWorkPermit ? 'กรุณากรอกเลข Work Permit / หนังสือเดินทาง 5–20 หลักให้ถูกต้อง' : 'กรุณากรอกเลขประจำตัวประชาชน 13 หลักให้ถูกต้อง (หรือติ๊กครูต่างชาติเพื่อใช้เลข Work Permit)', 'err');
        cidEl.focus();
        return;
      }
      if (startDate === 'INVALID' || ((award.annex === 1 || award.code === 'JR') && !startDate)) {
        window.App.toast('กรุณาระบุวันที่บรรจุ/เริ่มปฏิบัติงานให้ถูกต้อง', 'err');
        return;
      }
      if ((award.code === 'PC' || award.code === 'JR') && !nomineeStatus) {
        window.App.toast('กรุณาติ๊กเลือกสถานภาพการปฏิบัติงาน (ยังอยู่ในราชการ หรือ เกษียณอายุราชการแล้ว) ก่อนดำเนินการต่อครับ', 'err');
        root.querySelector('#sc_statusActive')?.focus();
        return;
      }

      // ตรวจสอบช่องรับรองคุณสมบัติและยินยอมหมายเหตุตามประกาศ
      const checks = ['sc_chkAgency', 'sc_chkDiscipline', 'sc_chkRemarksConsent'];
      if (award.code === 'PS') checks.push('sc_chkPhetSema');
      if (award.code === 'PC') checks.push('sc_chkNomRule');
      if (award.code === 'JR') checks.push('sc_chkViceRule');

      for (const cid of checks) {
        if (!root.querySelector(`#${cid}`)?.checked) {
          window.App.toast('กรุณาตรวจสอบคุณสมบัติและติ๊กยินยอมตามหมายเหตุของประกาศฯ ให้ครบทุกข้อก่อนดำเนินการต่อ', 'err');
          root.querySelector(`#${cid}`)?.focus();
          return;
        }
      }

      const btn = root.querySelector('#btnRunPreScreen');
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจสอบกับฐานข้อมูล...';

      const res = await window.ApiClient.call('precheckEligibility', {
        awardCode: award.code,
        firstName,
        lastName,
        citizenId,
        startDate: startDate || ''
      });

      btn.disabled = false;
      btn.innerHTML = `${U.icon('checkCircle', 18)} ตรวจสอบคุณสมบัติและดำเนินการกรอกใบสมัคร`;

      if (!res.ok) {
        window.App.toast(res.error || 'ไม่สามารถตรวจสอบสิทธิ์ได้', 'err');
        return;
      }

      if (!res.eligible) {
        const altBtns = (res.eligibleAlternatives || []).map(code => {
          const a = D.getAwardByCode(code);
          return `<button type="button" class="btn btn-secondary btn-sm" data-switch-alt="${code}">สลับไปยื่น "${esc(a.shortName)}"</button>`;
        }).join('');

        const ex = res.existingApp;
        const isNeedsSupp = ex && ex.status === 'ขอเอกสารเพิ่มเติม';
        const isStuckUpload = ex && ex.status === 'กำลังอัปโหลดเอกสาร';
        const canContinueUpload = isNeedsSupp || isStuckUpload;
        const existingActionHtml = ex ? `
          <div style="padding-left:32px; margin-top:4px;">
            ${isStuckUpload ? `
              <div style="font-size:0.9rem; font-weight:700; color:var(--purple-950); margin-bottom:6px;">
                ข้อมูลใบสมัครเดิมของท่าน (${esc(ex.appCode)}) บันทึกไว้แล้ว แต่การอัปโหลดเอกสารก่อนหน้าสะดุดค้างอยู่ — ท่านไม่ต้องกรอกใหม่ กดปุ่มสีทองด้านล่างเพื่ออัปโหลดเอกสารต่อให้ครบถ้วนได้ทันที:
              </div>
            ` : (isNeedsSupp ? `
              <div style="font-size:0.9rem; font-weight:700; color:var(--purple-950); margin-bottom:6px;">
                ใบสมัครเดิมของท่าน (${esc(ex.appCode)}) อยู่ในสถานะ “เจ้าหน้าที่ขอเอกสารเพิ่มเติม” — ท่านสามารถอัปโหลดเอกสารที่ขาดเพิ่มได้ทันทีโดยไม่ต้องยื่นใบสมัครใหม่:
              </div>
              ${ex.staffNote ? `<div style="font-size:0.85rem; color:var(--ink-secondary); margin-bottom:8px;">หมายเหตุเจ้าหน้าที่: ${esc(ex.staffNote)}</div>` : ''}
            ` : `
              <div style="font-size:0.86rem; font-weight:700; margin-bottom:6px;">หากเจ้าหน้าที่แจ้งขอเอกสารเพิ่มเติม หรือต้องการติดตามสถานะใบสมัครเดิม (${esc(ex.appCode)}):</div>
            `)}
            <button type="button" class="btn ${canContinueUpload ? 'btn-gold' : 'btn-primary'} btn-sm" id="btnGoSupplementFromScreen">
              ${U.icon('upload', 15)} ${isStuckUpload ? `คลิกที่นี่เพื่ออัปโหลดเอกสารต่อให้ครบ (${esc(ex.appCode)})` : (isNeedsSupp ? `คลิกที่นี่เพื่ออัปโหลดเอกสารเพิ่มเติม (${esc(ex.appCode)})` : `ตรวจสอบสถานะ / ส่งเอกสารเพิ่มเติม (${esc(ex.appCode)})`)}
            </button>
          </div>
        ` : '';

        host.innerHTML = `
          <div class="notice ${canContinueUpload ? 'gold' : 'err'}" style="flex-direction:column; gap:10px;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('alertCircle', 22)}
              <div>
                <strong>${isStuckUpload ? `พบใบสมัครเดิมรหัส ${esc(ex.appCode)} (สถานะ: กำลังอัปโหลดเอกสารค้างอยู่)` : (isNeedsSupp ? `พบใบสมัครเดิมรหัส ${esc(ex.appCode)} (สถานะ: ขอเอกสารเพิ่มเติม)` : `ไม่ผ่านการคัดกรองคุณสมบัติสำหรับ ${esc(award.name)}`)}</strong>
                <ul style="margin:6px 0 0; padding-left:18px;">
                  ${(res.reasons || []).map(r => `<li>${esc(r)}</li>`).join('')}
                </ul>
              </div>
            </div>
            ${existingActionHtml}
            ${altBtns ? `
              <div style="padding-left:32px;">
                <div style="font-size:0.86rem; font-weight:700; margin-bottom:6px;">รางวัลประเภทอื่นที่ท่านมีคุณสมบัติและสามารถเลือกยื่นแทนได้:</div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">${altBtns}</div>
              </div>
            ` : ''}
          </div>
        `;

        host.querySelector('#btnGoSupplementFromScreen')?.addEventListener('click', () => {
          window.App.navigate('status', { code: ex.appCode });
        });
        host.querySelectorAll('[data-switch-alt]').forEach(b => {
          b.addEventListener('click', () => {
            applyState.screenedData = { prefix, firstName, lastName, citizenId, isForeignWorkPermit, startDate, nomineeStatus };
            applyState.selectedAward = b.getAttribute('data-switch-alt');
            renderPreScreeningGate(root, D.getAwardByCode(applyState.selectedAward), appState);
          });
        });
        window.App.toast(isNeedsSupp ? 'กรุณากดปุ่มสีทองเพื่ออัปโหลดเอกสารเพิ่มเติมสำหรับรหัสเดิมได้เลยค่ะ' : 'คุณสมบัติไม่ตรงตามเงื่อนไขของรางวัลนี้ กรุณาตรวจสอบรายละเอียดแจ้งเตือน', isNeedsSupp ? 'info' : 'err');
        return;
      }

      const proceedToStage2 = () => {
        applyState.screenedData = {
          prefix,
          firstName,
          lastName,
          citizenId,
          startDate: startDate || '',
          nomineeStatus: nomineeStatus || 'ปฏิบัติหน้าที่อยู่',
          tenureText: res.tenure ? res.tenure.text : '-',
          tenureYears: res.tenure ? res.tenure.years : 0,
          tenureMonths: res.tenure ? res.tenure.months : 0
        };
        applyState.stage = 'form';
        window.App.toast(`ผ่านการคัดกรองคุณสมบัติเบื้องต้นสำหรับ${award.shortName}แล้ว`, 'ok');
        renderFullApplicationForm(root, award, appState);
      };

      // ป๊อปอัปแจ้งเตือนให้ตรวจสอบความถูกต้องของปี พ.ศ. ที่กรอก (สำหรับรางวัลที่ไม่ได้บังคับ ก.พ.7 หรืออายุงานสูงผิดปกติ ≥ 40 ปี)
      const isNoKp7Award = award.code === 'PC' || award.code === 'JR';
      const tenureYears = res.tenure ? Number(res.tenure.years || 0) : 0;
      const shouldConfirmYearPopup = (isNoKp7Award && !!startDate) || tenureYears >= 42;

      if (shouldConfirmYearPopup) {
        const beYear = Number(startDate.split('-')[0]) + 543;
        const isHighTenure = tenureYears >= 40;
        const statusLabel = nomineeStatus === 'เกษียณอายุราชการ'
          ? 'เกษียณอายุราชการแล้ว'
          : 'ปฏิบัติหน้าที่อยู่ (ยังอยู่ในราชการ / ยังไม่เกษียณ)';

        const popupHtml = `
          <div class="modal-header">
            <h3>${U.icon('alertCircle', 19)} กรุณาตรวจสอบความถูกต้องของปี พ.ศ. บรรจุก่อนดำเนินการต่อ</h3>
            <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
          </div>
          <div class="modal-body">
            <div class="notice ${isHighTenure ? 'err' : 'warn'}" style="margin-bottom:14px;">
              ${U.icon('alertCircle', 20)}
              <div>
                <strong>${isHighTenure ? `คำเตือนสำคัญ: อายุงานที่คำนวณได้สูงถึง ${tenureYears} ปี!` : `ตรวจสอบปี พ.ศ. บรรจุสำหรับ${esc(award.name)} (ไม่ได้บังคับแนบ ก.พ.7)`}</strong><br>
                กรุณาตรวจสอบให้แน่ใจว่าปี <strong>พ.ศ. ${beYear}</strong> ที่ท่านกรอกคือ <strong>“ปี พ.ศ. บรรจุ/เริ่มปฏิบัติงานจริง”</strong> <span style="text-decoration:underline; font-weight:700;">ไม่ใช่ปี พ.ศ. เกิด</span> เพื่อไม่ให้เจ้าหน้าที่และคณะกรรมการเข้าใจคลาดเคลื่อนครับ
              </div>
            </div>
            <div class="table-wrap" style="margin-bottom:14px;">
              <table class="data-table">
                <tbody>
                  <tr><th style="width:42%;">วัน/เดือน/ปี พ.ศ. บรรจุที่ท่านกรอก</th><td><strong class="tabular" style="font-size:1.05rem; color:var(--purple-950);">${U.formatThaiDate(startDate)}</strong></td></tr>
                  <tr><th>อายุงานที่ระบบคำนวณได้ (ถึง 25 ธ.ค. 2569)</th><td class="tabular"><strong style="color:${isHighTenure ? 'var(--err-ink)' : 'var(--purple-900)'};">${esc(res.tenure ? res.tenure.text : '-')}</strong></td></tr>
                  <tr><th>สถานภาพการปฏิบัติงานที่ท่านเลือก</th><td><span class="badge ${nomineeStatus === 'เกษียณอายุราชการ' ? 'badge-gold' : 'badge-indigo'}">${esc(statusLabel)}</span></td></tr>
                </tbody>
              </table>
            </div>
            <div style="font-size:0.86rem; color:var(--ink-secondary);">
              หากท่านเผลอพิมพ์ <strong>พ.ศ. เกิด</strong> หรือเลือกสถานภาพผิด กรุณากดปุ่ม <strong>“กลับไปแก้ไข พ.ศ.”</strong> ด้านล่างเพื่อแก้ไขให้ถูกต้องก่อนครับ
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" id="btnFixBirthYear">${U.icon('edit', 15)} กลับไปแก้ไข พ.ศ. / สถานภาพ</button>
            <button type="button" class="btn btn-gold" id="btnConfirmYearProceed">${U.icon('checkCircle', 16)} ยืนยันว่ากรอก พ.ศ. บรรจุ และสถานภาพถูกต้องแล้ว</button>
          </div>
        `;
        window.App.openModal(popupHtml);
        document.querySelector('#btnFixBirthYear')?.addEventListener('click', () => {
          window.App.closeModal();
          const yEl = root.querySelector('#sc_startDate_y');
          yEl?.focus();
          yEl?.select();
        });
        document.querySelector('#btnConfirmYearProceed')?.addEventListener('click', () => {
          window.App.closeModal();
          proceedToStage2();
        });
        return;
      }

      proceedToStage2();
    });
  }

  // --------------------------------------------------------------------------
  // ด่านที่ 2: ฟอร์มกรอกข้อมูลละเอียดและอัปโหลดไฟล์แยกทีละไฟล์ (เปิดหลังผ่านคัดกรอง!)
  // --------------------------------------------------------------------------
  function renderFullApplicationForm(root, award, appState) {
    clearCountdown();
    const sc = applyState.screenedData;
    const isNom = award.code === 'PC';
    const isJR = award.code === 'JR';
    const pdfPC = U.getOfficialFormPdf('PC');
    const pdfJR = U.getOfficialFormPdf('JR');
    const surveyQuestions = [
      { key: 'q1_ease', label: '1. ความสะดวกและเข้าใจง่ายของขั้นตอนการคัดกรองและการกรอกใบสมัคร' },
      { key: 'q2_speed', label: '2. ความรวดเร็วในการโหลดหน้าเว็บ ความเสถียร และการอัปโหลดไฟล์เอกสาร' },
      { key: 'q3_clarity', label: '3. ความชัดเจนของหลักเกณฑ์ เงื่อนไข หมายเหตุ และการคำนวณอายุงานตามประกาศฯ' },
      { key: 'q4_design', label: '4. ความชัดเจนของระบบตรวจสอบสถานะ การแจ้งเตือน และการติดตามผลการพิจารณา' },
      { key: 'q5_overall', label: '5. ความพึงพอใจโดยรวมต่อระบบการคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569' }
    ];

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>กรอกใบสมัครและอัปโหลดเอกสาร: ${esc(award.name)}</h1>
          <p>ท่านผ่านการคัดกรองคุณสมบัติเบื้องต้นแล้ว กรุณากรอกข้อมูลการปฏิบัติงานและแนบเอกสารประกอบการพิจารณาให้ครบถ้วนตามประกาศฯ</p>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          <div class="notice ok" style="justify-content:space-between; align-items:center; flex-wrap:wrap;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('checkCircle', 20)}
              <div>
                <strong>ผ่านการคัดกรองคุณสมบัติเบื้องต้นเรียบร้อยแล้ว:</strong> ${esc(sc.prefix)}${esc(sc.firstName)} ${esc(sc.lastName)} •
                เลข ปชช. <span class="tabular">${U.formatCitizenId(sc.citizenId)}</span> •
                อายุงานถึง 25 ธ.ค. 2569: <strong class="tabular">${esc(sc.tenureText)}</strong>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="btnBackToScreen">แก้ไขข้อมูลคัดกรอง / เปลี่ยนรางวัล</button>
          </div>

          <form id="applicationForm" class="panel" novalidate>
            ${isNom ? `
              <div class="panel-head">
                <h2>${U.icon('users', 20)} ส่วนที่ 1: ข้อมูลผู้เสนอชื่อ (ห้ามเสนอชื่อตนเอง ตามแนบท้ายประกาศ 2 ข้อ 3.3)</h2>
                <a href="${pdfPC.url}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                  ${U.icon('download', 15)} เปิด/ดาวน์โหลดแบบรับรองการเสนอชื่อ (PDF ทางการ)
                </a>
              </div>
              <div class="notice warn">
                ${U.icon('alertCircle', 18)}
                <div>
                  <strong>เกณฑ์จำกัดสิทธิ์การเสนอชื่อ:</strong> สถานศึกษา/หน่วยงานเสนอได้แห่งละไม่เกิน 1 คน (แนบสำเนารายงานการประชุม) | ศิษย์เก่า/ผู้เกี่ยวข้องเสนอได้คนละไม่เกิน 1 คน (แนบสำเนาบัตร ปชช. ผู้เสนอชื่อ) การเสนอชื่อตนเองหรือเกินจำนวนถือเป็นโมฆะ
                </div>
              </div>
              <div class="form-grid" style="margin-bottom:26px;">
                <div class="field">
                  <label for="nominatorType">ประเภทผู้เสนอชื่อ <span class="req">*</span></label>
                  <select id="nominatorType" required>
                    <option value="">-- เลือกประเภทผู้เสนอชื่อ --</option>
                    <option value="สถานศึกษา/หน่วยงาน">สถานศึกษา/หน่วยงาน (แนบสำเนารายงานการประชุม)</option>
                    <option value="ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง">ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง (แนบสำเนาบัตรประชาชน)</option>
                    <option value="อื่นๆ">อื่นๆ (โปรดระบุ)</option>
                  </select>
                  <div id="nominatorTypeOtherWrap" class="hidden" style="margin-top:8px;">
                    <input type="text" id="nominatorTypeOther" placeholder="โปรดระบุประเภทผู้เสนอชื่อ เช่น คณะกรรมการสถานศึกษา, สมาคมผู้ปกครอง">
                    <span class="field-hint">กรุณาระบุประเภทผู้เสนอชื่อให้ชัดเจน</span>
                  </div>
                </div>
                <div class="field">
                  <label for="nominatorName">ชื่อ–สกุล ผู้เสนอชื่อ <span class="req">*</span></label>
                  <input type="text" id="nominatorName" placeholder="เช่น นายสมชาย ใจดี" required>
                </div>
                <div class="field">
                  <label for="nominatorCitizenId">เลขประจำตัวประชาชนผู้เสนอชื่อ (13 หลัก) <span class="req">*</span></label>
                  <input type="text" id="nominatorCitizenId" maxlength="17" inputmode="numeric" placeholder="X-XXXX-XXXXX-XX-X" required>
                  <span class="field-hint" id="nomIdHint">ใช้ตรวจสอบป้องกันการเสนอชื่อตนเองและโควตาไม่เกิน 1 คน</span>
                </div>
                <div class="field">
                  <label for="nominatorPosition">ตำแหน่ง / สถานะของผู้เสนอชื่อ <span class="req">*</span></label>
                  <input type="text" id="nominatorPosition" placeholder="เช่น ผู้อำนวยการโรงเรียน / ประธานศิษย์เก่า" required>
                </div>
                <div class="field">
                  <label for="nominatorOrg">ชื่อสถานศึกษา / หน่วยงาน / ที่อยู่ของผู้เสนอชื่อ <span class="req">*</span></label>
                  <input type="text" id="nominatorOrg" placeholder="ระบุชื่อสถานศึกษาหรือหน่วยงานที่เสนอชื่อ" required>
                </div>
                <div class="field">
                  <label for="nominatorPhone">เบอร์โทรศัพท์ผู้เสนอชื่อ <span class="req">*</span></label>
                  <input type="tel" id="nominatorPhone" maxlength="15" placeholder="08X-XXX-XXXX" required>
                </div>
              </div>
            ` : ''}

            <div class="panel-head">
              <h2>${U.icon('user', 20)} ${isNom ? 'ส่วนที่ 2: ข้อมูลผู้ได้รับการเสนอชื่อและหน่วยงาน' : 'ส่วนที่ 1: ข้อมูลติดต่อ สังกัด และประวัติการปฏิบัติงาน'}</h2>
              ${isJR ? `
                <a href="${pdfJR.url}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                  ${U.icon('download', 15)} เปิด/ดาวน์โหลดหนังสือรับรองปลอดอบายมุข (PDF ทางการ)
                </a>
              ` : ''}
            </div>

            <div class="form-grid" style="margin-bottom:16px;">
              <div class="field">
                <label for="phone">หมายเลขโทรศัพท์ที่ติดต่อได้ <span class="req">*</span></label>
                <input type="tel" id="phone" maxlength="15" placeholder="08X-XXX-XXXX" required>
              </div>
              <div class="field">
                <label for="email">อีเมลที่ติดต่อได้ (สำหรับรับแจ้งเตือนอัตโนมัติ) <span class="req">*</span></label>
                <input type="email" id="email" placeholder="example@gmail.com หรืออีเมลหน่วยงาน" required>
                <span class="field-hint">ระบบจะส่งอีเมลแจ้งเตือนทันทีกรณีเจ้าหน้าที่ตรวจพบเอกสารไม่ครบหรือขอเอกสารเพิ่มเติม</span>
              </div>
              <div class="field">
                <label for="agency">สังกัดหน่วยงานทางการศึกษาในจังหวัดอุบลราชธานี (16 หน่วยงาน) <span class="req">*</span></label>
                <select id="agency" required>
                  <option value="">-- เลือกหน่วยงานต้นสังกัดตามประกาศ --</option>
                  ${D.AGENCIES.map(ag => `<option value="${esc(ag)}">${esc(ag)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="schoolOrOrg">ชื่อสถานศึกษา / หน่วยงานที่ปฏิบัติงาน <span class="req">*</span></label>
                <input type="text" id="schoolOrOrg" placeholder="เช่น โรงเรียนอนุบาลอุบลราชธานี" required>
              </div>
              <div class="field">
                <label for="personnelType">${isNom ? 'กลุ่มเป้าหมายผู้ได้รับการเสนอชื่อ' : 'ประเภทบุคลากร (ตามประกาศข้อ 4)'} <span class="req">*</span></label>
                <select id="personnelType" required>
                  <option value="">-- เลือกประเภทบุคลากร --</option>
                  ${D.PERSONNEL_TYPES.map(pt => `<option value="${esc(pt.value)}">${esc(pt.label)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="subCategory" id="subCategoryLabel">กลุ่มสาระฯ / ตำแหน่งย่อย <span class="req">*</span></label>
                <select id="subCategory" required>
                  <option value="">-- กรุณาเลือกประเภทบุคลากรก่อน --</option>
                </select>
              </div>
              <div class="field">
                <label for="position">ตำแหน่งปัจจุบัน ${isNom ? '(หรือตำแหน่งก่อนเกษียณ)' : ''} <span class="req">*</span></label>
                <input type="text" id="position" placeholder="เช่น ครู / ผู้อำนวยการโรงเรียน / ศึกษานิเทศก์" required>
              </div>
              <div class="field">
                <label for="academicRank">วิทยฐานะ / ระดับ (ถ้ามี)</label>
                <input type="text" id="academicRank" placeholder="เช่น ครูชำนาญการพิเศษ / เชี่ยวชาญ / ปฏิบัติการ">
              </div>
              ${(isNom || isJR) ? `
                <div class="field">
                  <label for="nomineeStatus">สถานภาพการปฏิบัติงาน <span class="req">*</span></label>
                  <select id="nomineeStatus" required>
                    <option value="ปฏิบัติหน้าที่อยู่" ${sc.nomineeStatus !== 'เกษียณอายุราชการ' ? 'selected' : ''}>ปฏิบัติหน้าที่อยู่ (ยังอยู่ในราชการ / ยังไม่เกษียณ)</option>
                    <option value="เกษียณอายุราชการ" ${sc.nomineeStatus === 'เกษียณอายุราชการ' ? 'selected' : ''}>เกษียณอายุราชการแล้ว (เคยปฏิบัติงานด้านการศึกษาใน จ.อุบลฯ)</option>
                  </select>
                </div>
              ` : ''}
              ${renderThaiDateInputs('posDate', '', 'วันที่ดำรงตำแหน่งปัจจุบัน (ประกอบเกณฑ์ข้อ 5.1)', false)}
            </div>

            ${isJR ? `
              <div class="panel-head" style="margin-top:24px;">
                <h3>${U.icon('shield', 18)} ข้อมูลผู้บังคับบัญชา (ผู้ลงนามหนังสือรับรองความประพฤติและการปลอดอบายมุข หน้า 13)</h3>
              </div>
              <div class="form-grid-3" style="margin-bottom:18px;">
                <div class="field">
                  <label for="supervisorName">ชื่อ–สกุล ผู้บังคับบัญชา <span class="req">*</span></label>
                  <input type="text" id="supervisorName" placeholder="ผู้อำนวยการสถานศึกษา / หัวหน้าหน่วยงาน" required>
                </div>
                <div class="field">
                  <label for="supervisorPosition">ตำแหน่งผู้บังคับบัญชา <span class="req">*</span></label>
                  <input type="text" id="supervisorPosition" placeholder="เช่น ผู้อำนวยการโรงเรียน..." required>
                </div>
                <div class="field">
                  <label for="supervisorPhone">เบอร์โทรศัพท์ผู้บังคับบัญชา</label>
                  <input type="tel" id="supervisorPhone" placeholder="045-XXX-XXX">
                </div>
              </div>
            ` : ''}

            <div class="field full" style="margin-bottom:22px;">
              <label for="summaryHighlight">สรุปความโดดเด่นและผลงานเชิงประจักษ์โดยย่อ <span class="req">*</span></label>
              <textarea id="summaryHighlight" rows="3" placeholder="ระบุผลงานสำคัญ ความเสียสละ รางวัล หรือคุณูปการเด่นต่อผู้เรียนและวงการศึกษาจังหวัดอุบลราชธานี (3–5 บรรทัด)" required></textarea>
            </div>

            <div class="panel-head" style="margin-top:24px;">
              <h2>${U.icon('upload', 20)} ${isNom ? 'ส่วนที่ 3' : 'ส่วนที่ 2'}: แนบเอกสารประกอบการพิจารณา (อัปโหลดตรงสู่ Google Drive)</h2>
            </div>

            <div class="notice info">
              ${U.icon('checkCircle', 18)}
              <div>
                <strong>ระบบอัปโหลดแบบป้องกัน Error:</strong> ระบบจะแยกอัปโหลดไฟล์ทีละไฟล์เข้าโฟลเดอร์ Google Drive ประจำรหัสใบสมัครของท่านโดยอัตโนมัติ
                ไฟล์ภาพ JPG/PNG ขนาดใหญ่จะถูกปรับขนาดให้คมชัดอัตโนมัติ (ไฟล์ PDF แนะนำขนาดไม่เกิน ${window.APP_ENV.MAX_PDF_MB} MB ต่อไฟล์)
              </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:24px;">
              ${award.requiredDocs.map(doc => `
                <div class="upload-box" id="box_${doc.key}">
                  <div class="upload-box-header">
                    <label for="file_${doc.key}" style="font-weight:700; color:var(--purple-950); cursor:pointer;">
                      ${esc(doc.label)} ${doc.required ? '<span class="req">*</span>' : '<span class="badge badge-muted">ถ้ามี</span>'}
                    </label>
                    <span id="status_${doc.key}" class="badge badge-muted">ยังไม่ได้เลือกไฟล์</span>
                  </div>
                  <p class="field-hint" style="margin:0 0 10px;">${esc(doc.hint)}</p>
                  <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
                    ${doc.key === 'photo' ? '<div id="photoPreviewWrap"></div>' : ''}
                    <input type="file" id="file_${doc.key}" data-doc-key="${doc.key}" accept="${doc.accept}" style="font-family:var(--font-main);">
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- ส่วนบังคับทำแบบประเมินความพึงพอใจก่อนกดยืนยันการสมัคร (ตามข้อ 7) -->
            <div id="preSubmitSurveySection" style="margin:26px 0 22px; padding:20px 22px; background:var(--purple-50); border:1.5px solid var(--purple-600); border-radius:var(--radius-md);">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding-bottom:12px; margin-bottom:10px; border-bottom:1px solid var(--purple-100);">
                <h2 style="margin:0; font-size:1.1rem; color:var(--purple-950); display:flex; align-items:center; gap:8px;">
                  ${U.icon('star', 19)} ${isNom ? 'ส่วนที่ 4' : 'ส่วนที่ 3'}: แบบประเมินความพึงพอใจในการใช้งานระบบ (กรุณาประเมินให้ครบ 5 ข้อก่อนยืนยันสมัคร) <span class="req">*</span>
                </h2>
                <span id="appSurveyProgressBadge" class="badge badge-amber">ประเมินแล้ว 0 / 5 ข้อ</span>
              </div>
              <p style="margin:0 0 10px; font-size:0.86rem; color:var(--ink-secondary);">
                ระดับคะแนน: <strong>5 = มากที่สุด</strong> | <strong>4 = มาก</strong> | <strong>3 = ปานกลาง</strong> | <strong>2 = น้อย</strong> | <strong>1 = น้อยที่สุด</strong>
              </p>
              ${surveyQuestions.map(q => `
                <div class="rating-row" style="border-bottom-color:rgba(107,51,201,0.14);">
                  <span style="font-weight:500; font-size:0.9rem; max-width:52ch;">${esc(q.label)}</span>
                  <div class="rating-options" data-app-rate-group="${q.key}">
                    ${[1, 2, 3, 4, 5].map(n => `
                      <button type="button" class="rate-btn ${applyState.surveyScores[q.key] === n ? 'active' : ''}" data-app-rate-key="${q.key}" data-app-rate-val="${n}" aria-label="${n} คะแนน">${n}</button>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
              <div class="field full" style="margin-top:14px;">
                <label for="appSurveySuggestion">ข้อเสนอแนะเพิ่มเติมเพื่อการพัฒนาระบบ (ถ้ามี)</label>
                <input type="text" id="appSurveySuggestion" value="${esc(applyState.surveySuggestion || '')}" placeholder="แสดงความคิดเห็นหรือข้อเสนอแนะเพิ่มเติม...">
              </div>
            </div>

            <label class="check-box-row" style="margin-bottom:20px; background:var(--gold-50); border-color:var(--gold-400);">
              <input type="checkbox" id="chkFinalConfirm" required>
              <span>ข้าพเจ้ายืนยันว่าข้อมูลและเอกสารแนบทั้งหมดเป็นความจริงทุกประการ และยินยอมปฏิบัติตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี หลักเกณฑ์ และหมายเหตุท้ายประกาศทุกข้อ</span>
            </label>

            <div id="uploadProgressArea" class="upload-progress hidden">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
                <strong id="uploadProgressLabel">กำลังเตรียมส่งข้อมูล...</strong>
                <span id="uploadProgressPct" class="tabular" style="font-weight:700; color:var(--purple-900);">0%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" id="uploadProgressBar"></div></div>
              <div id="uploadRetryWrap" class="hidden" style="margin-top:12px;">
                <button type="button" class="btn btn-gold btn-sm" id="btnRetryUpload">${U.icon('refresh', 15)} อัปโหลดซ้ำเฉพาะไฟล์ที่ค้าง (ไม่ต้องกรอกใหม่)</button>
              </div>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:20px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary" id="btnBackToScreen2">ย้อนกลับขั้นตอนคัดกรอง</button>
              <button type="submit" class="btn btn-primary" id="btnSubmitApp">
                ${U.icon('upload', 18)} ยืนยันส่งใบสมัครและอัปโหลดเอกสาร
              </button>
            </div>
          </form>
        </div>
      </section>
    `;

    bindFullFormEvents(root, award, appState);
  }

  function bindFullFormEvents(root, award, appState) {
    const goBack = () => {
      applyState.stage = 'screen';
      renderPreScreeningGate(root, award, appState);
    };
    root.querySelector('#btnBackToScreen')?.addEventListener('click', goBack);
    root.querySelector('#btnBackToScreen2')?.addEventListener('click', goBack);

    const ptEl = root.querySelector('#personnelType');
    const subEl = root.querySelector('#subCategory');
    const subLabel = root.querySelector('#subCategoryLabel');
    ptEl?.addEventListener('change', () => {
      const found = D.PERSONNEL_TYPES.find(x => x.value === ptEl.value);
      if (!found) {
        subEl.innerHTML = '<option value="">-- กรุณาเลือกประเภทบุคลากรก่อน --</option>';
        return;
      }
      if (subLabel) subLabel.innerHTML = `${esc(found.subLabel)} <span class="req">*</span>`;
      subEl.innerHTML = '<option value="">-- เลือกรายการ --</option>' +
        found.subCategories.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    });

    const nomTypeSel = root.querySelector('#nominatorType');
    const nomTypeOtherWrap = root.querySelector('#nominatorTypeOtherWrap');
    const nomTypeOtherEl = root.querySelector('#nominatorTypeOther');
    nomTypeSel?.addEventListener('change', () => {
      const isOther = nomTypeSel.value === 'อื่นๆ';
      if (nomTypeOtherWrap) nomTypeOtherWrap.classList.toggle('hidden', !isOther);
      if (nomTypeOtherEl) {
        nomTypeOtherEl.required = isOther;
        if (!isOther) nomTypeOtherEl.value = '';
        else nomTypeOtherEl.focus();
      }
    });

    const nomIdEl = root.querySelector('#nominatorCitizenId');
    const nomIdHint = root.querySelector('#nomIdHint');
    nomIdEl?.addEventListener('input', () => {
      const digits = nomIdEl.value.replace(/\D/g, '').slice(0, 13);
      nomIdEl.value = U.formatCitizenId(digits);
      if (!nomIdHint) return;
      if (digits.length === 13) {
        if (digits === applyState.screenedData.citizenId) {
          nomIdHint.textContent = 'เลขบัตรประชาชนตรงกับผู้ได้รับการเสนอชื่อ (ห้ามเสนอชื่อตนเองตามประกาศฯ)';
          nomIdHint.style.color = 'var(--err-ink)';
        } else if (U.isValidThaiId(digits)) {
          nomIdHint.textContent = 'เลขประจำตัวประชาชนผู้เสนอชื่อถูกต้อง';
          nomIdHint.style.color = 'var(--ok-ink)';
        } else {
          nomIdHint.textContent = 'เลขประจำตัวประชาชนไม่ถูกต้อง';
          nomIdHint.style.color = 'var(--err-ink)';
        }
      }
    });

    // จัดการปุ่มให้คะแนนแบบประเมินความพึงพอใจบังคับก่อนกดยืนยันสมัคร
    const updateSurveyBadge = () => {
      const done = Object.values(applyState.surveyScores).filter(v => v >= 1 && v <= 5).length;
      const b = root.querySelector('#appSurveyProgressBadge');
      if (b) {
        b.className = done === 5 ? 'badge badge-green' : 'badge badge-amber';
        b.textContent = done === 5 ? 'ประเมินครบ 5 / 5 ข้อแล้ว ✓' : `ประเมินแล้ว ${done} / 5 ข้อ`;
      }
    };
    updateSurveyBadge();
    root.querySelectorAll('[data-app-rate-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-app-rate-key');
        const v = Number(btn.getAttribute('data-app-rate-val'));
        applyState.surveyScores[k] = v;
        root.querySelectorAll(`[data-app-rate-group="${k}"] .rate-btn`).forEach(b => {
          b.classList.toggle('active', Number(b.getAttribute('data-app-rate-val')) === v);
        });
        updateSurveyBadge();
      });
    });

    // จัดการเลือกไฟล์เอกสาร
    award.requiredDocs.forEach(doc => {
      const input = root.querySelector(`#file_${doc.key}`);
      const box = root.querySelector(`#box_${doc.key}`);
      const badge = root.querySelector(`#status_${doc.key}`);
      input?.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (!file) {
          delete applyState.files[doc.key];
          box.classList.remove('has-file');
          badge.className = 'badge badge-muted';
          badge.textContent = 'ยังไม่ได้เลือกไฟล์';
          return;
        }
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isImg = file.type.startsWith('image/');
        if (doc.key === 'photo' && !isImg) {
          window.App.toast('รูปถ่ายผู้สมัครต้องเป็นไฟล์ JPG หรือ PNG เท่านั้น', 'err');
          input.value = '';
          return;
        }
        if (doc.key === 'evidence' && !isPdf) {
          window.App.toast('เอกสารหลักฐานต้องจัดรวมเป็นไฟล์ PDF 1 ไฟล์ตามประกาศฯ', 'err');
          input.value = '';
          return;
        }
        if (!isPdf && !isImg) {
          window.App.toast('รองรับเฉพาะไฟล์ JPG, PNG หรือ PDF เท่านั้น', 'err');
          input.value = '';
          return;
        }
        const maxMb = isPdf ? window.APP_ENV.MAX_PDF_MB : window.APP_ENV.MAX_IMAGE_MB;
        if (isPdf && file.size > maxMb * 1024 * 1024) {
          window.App.toast(`ไฟล์ PDF ใหญ่เกิน ${maxMb} MB กรุณาย่อขนาดไฟล์ก่อนอัปโหลด`, 'err');
          input.value = '';
          return;
        }
        applyState.files[doc.key] = file;
        box.classList.add('has-file');
        badge.className = 'badge badge-green';
        badge.textContent = `พร้อมส่ง (${(file.size / 1048576).toFixed(2)} MB)`;
        if (doc.key === 'photo') {
          const wrap = root.querySelector('#photoPreviewWrap');
          if (wrap) {
            wrap.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="ตัวอย่างรูปถ่าย" style="width:68px; height:84px; object-fit:cover; border-radius:8px; border:1.5px solid var(--gold-500);">`;
          }
        }
      });
    });

    root.querySelector('#applicationForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await runApplicationSubmission(root, award, appState);
    });

    root.querySelector('#btnRetryUpload')?.addEventListener('click', async () => {
      if (!applyState.pendingRetry) return;
      await runFileUploadPhase(root, award, appState, applyState.pendingRetry);
    });
  }

  async function runApplicationSubmission(root, award, appState) {
    const sc = applyState.screenedData;
    const getVal = id => (root.querySelector(`#${id}`)?.value || '').trim();

    const requiredIds = ['phone', 'email', 'agency', 'schoolOrOrg', 'personnelType', 'subCategory', 'position', 'summaryHighlight'];
    if (award.code === 'PC') requiredIds.push('nominatorType', 'nominatorName', 'nominatorCitizenId', 'nominatorPosition', 'nominatorOrg', 'nominatorPhone');
    if (award.code === 'JR') requiredIds.push('supervisorName', 'supervisorPosition');

    for (const id of requiredIds) {
      if (!getVal(id)) {
        window.App.toast('กรุณากรอกข้อมูลในช่องที่มีเครื่องหมาย * ให้ครบถ้วน', 'err');
        root.querySelector(`#${id}`)?.focus();
        return;
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(getVal('email'))) {
      window.App.toast('รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลที่ใช้งานได้จริงเพื่อรับการแจ้งเตือน', 'err');
      root.querySelector('#email')?.focus();
      return;
    }

    let resolvedNominatorType = getVal('nominatorType');
    if (award.code === 'PC') {
      if (resolvedNominatorType === 'อื่นๆ') {
        const otherNomType = getVal('nominatorTypeOther');
        if (!otherNomType || /^อื่น\s*ๆ$/.test(otherNomType)) {
          window.App.toast('กรุณาพิมพ์ระบุประเภทผู้เสนอชื่อในช่อง "อื่นๆ" ให้ชัดเจน', 'err');
          root.querySelector('#nominatorTypeOther')?.focus();
          return;
        }
        resolvedNominatorType = `อื่นๆ (${otherNomType})`;
      }
      const nomCid = getVal('nominatorCitizenId').replace(/\D/g, '');
      if (!U.isValidThaiId(nomCid)) {
        window.App.toast('เลขประจำตัวประชาชนของผู้เสนอชื่อไม่ถูกต้อง', 'err');
        return;
      }
      if (nomCid === sc.citizenId) {
        window.App.toast('ตามแนบท้ายประกาศ 2 ข้อ 3.3 ห้ามเสนอชื่อตนเอง', 'err');
        return;
      }
    }

    for (const doc of award.requiredDocs) {
      if (doc.required && !applyState.files[doc.key]) {
        window.App.toast(`กรุณาแนบไฟล์: ${doc.label}`, 'err');
        root.querySelector(`#file_${doc.key}`)?.focus();
        return;
      }
    }

    // บังคับทำแบบประเมินความพึงพอใจครบทั้ง 5 ข้อก่อนกดยืนยันการสมัคร!
    const allRated = Object.values(applyState.surveyScores).every(v => v >= 1 && v <= 5);
    if (!allRated) {
      window.App.toast('กรุณาทำแบบประเมินความพึงพอใจในการใช้งานระบบให้ครบทั้ง 5 ข้อก่อนกดยืนยันการสมัครค่ะ', 'err');
      root.querySelector('#preSubmitSurveySection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    applyState.surveySuggestion = getVal('appSurveySuggestion');

    if (!root.querySelector('#chkFinalConfirm')?.checked) {
      window.App.toast('กรุณาติ๊กยืนยันความถูกต้องของข้อมูลและยินยอมตามหมายเหตุประกาศฯ', 'err');
      return;
    }

    const posDate = readThaiDateIso('posDate');
    const payload = {
      awardCode: award.code,
      prefix: sc.prefix,
      firstName: sc.firstName,
      lastName: sc.lastName,
      citizenId: sc.citizenId,
      isForeignWorkPermit: !!sc.isForeignWorkPermit,
      phone: getVal('phone'),
      email: getVal('email'),
      agency: getVal('agency'),
      schoolOrOrg: getVal('schoolOrOrg'),
      personnelType: getVal('personnelType'),
      subCategory: getVal('subCategory'),
      position: getVal('position'),
      academicRank: getVal('academicRank'),
      startDate: sc.startDate || '',
      positionStartDate: (posDate && posDate !== 'INVALID') ? posDate : '',
      summaryHighlight: getVal('summaryHighlight'),
      disciplineClean: true,
      neverReceivedPhetSema: award.code === 'PS',
      viceFreeCertified: award.code === 'JR',
      supervisorName: getVal('supervisorName'),
      supervisorPosition: getVal('supervisorPosition'),
      supervisorPhone: getVal('supervisorPhone'),
      nomineeStatus: getVal('nomineeStatus') || sc.nomineeStatus || 'ปฏิบัติหน้าที่อยู่',
      nominatorType: resolvedNominatorType,
      nominatorName: getVal('nominatorName'),
      nominatorCitizenId: getVal('nominatorCitizenId').replace(/\D/g, ''),
      nominatorOrg: getVal('nominatorOrg'),
      nominatorPosition: getVal('nominatorPosition'),
      nominatorPhone: getVal('nominatorPhone')
    };

    const submitBtn = root.querySelector('#btnSubmitApp');
    const progArea = root.querySelector('#uploadProgressArea');
    const progLabel = root.querySelector('#uploadProgressLabel');
    const progPct = root.querySelector('#uploadProgressPct');
    const progBar = root.querySelector('#uploadProgressBar');

    submitBtn.disabled = true;
    progArea.classList.remove('hidden');
    root.querySelector('#uploadRetryWrap').classList.add('hidden');

    const setProgress = (pct, msg) => {
      progBar.style.width = `${pct}%`;
      progPct.textContent = `${pct}%`;
      progLabel.textContent = msg;
    };

    try {
      setProgress(15, 'ขั้นตอนที่ 1/3: กำลังตรวจสอบกติกาตามประกาศและออกรหัสใบสมัคร...');
      const created = await window.ApiClient.call('createApplication', payload);
      if (!created.ok) throw new Error(created.error || 'ไม่สามารถบันทึกใบสมัครได้');

      const fileKeysToUpload = award.requiredDocs
        .map(d => d.key)
        .filter(k => !!applyState.files[k]);

      applyState.pendingRetry = {
        appCode: created.appCode,
        uploadToken: created.uploadToken,
        remainingKeys: fileKeysToUpload.slice(),
        uploadedDocs: []
      };

      await runFileUploadPhase(root, award, appState, applyState.pendingRetry);
    } catch (err) {
      window.App.toast(err.message, 'err');
      submitBtn.disabled = false;
      setProgress(0, 'เกิดข้อผิดพลาด: ' + err.message);
    }
  }

  async function runFileUploadPhase(root, award, appState, ctx) {
    const submitBtn = root.querySelector('#btnSubmitApp');
    const progLabel = root.querySelector('#uploadProgressLabel');
    const progPct = root.querySelector('#uploadProgressPct');
    const progBar = root.querySelector('#uploadProgressBar');
    const retryWrap = root.querySelector('#uploadRetryWrap');

    submitBtn.disabled = true;
    retryWrap.classList.add('hidden');

    const total = ctx.remainingKeys.length + ctx.uploadedDocs.length;
    try {
      while (ctx.remainingKeys.length > 0) {
        const key = ctx.remainingKeys[0];
        const file = applyState.files[key];
        const doneCount = ctx.uploadedDocs.length;
        const pct = Math.min(85, 25 + Math.round((doneCount / Math.max(total, 1)) * 60));

        progBar.style.width = `${pct}%`;
        progPct.textContent = `${pct}%`;
        progLabel.textContent = `ขั้นตอนที่ 2/3: กำลังเตรียมและอัปโหลดไฟล์ที่ ${doneCount + 1}/${total} (${file.name}) สู่ Google Drive...`;

        const prepared = await U.prepareFileForUpload(file, key);
        const upRes = await window.ApiClient.call('uploadDocument', {
          appCode: ctx.appCode,
          uploadToken: ctx.uploadToken,
          docType: key,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          base64Data: prepared.base64Data
        });
        if (!upRes.ok) throw new Error(upRes.error || `อัปโหลดไฟล์ ${file.name} ไม่สำเร็จ`);
        ctx.uploadedDocs.push(key);
        ctx.remainingKeys.shift();
      }

      progBar.style.width = '95%';
      progPct.textContent = '95%';
      progLabel.textContent = 'ขั้นตอนที่ 3/3: กำลังยืนยันความสมบูรณ์ของใบสมัคร...';

      const fin = await window.ApiClient.call('finalizeApplication', {
        appCode: ctx.appCode,
        uploadToken: ctx.uploadToken
      });
      if (!fin.ok) throw new Error(fin.error || 'ไม่สามารถยืนยันใบสมัครได้');

      // บันทึกแบบประเมินความพึงพอใจที่ผู้สมัครประเมินไว้ก่อนกดยืนยันโดยอัตโนมัติ
      try {
        await window.ApiClient.call('submitSatisfaction', {
          respondentRole: award.code === 'PC' ? 'ผู้เสนอชื่อ (รางวัลปูชนียกร)' : 'ผู้สมัครรับรางวัล',
          awardCode: award.code,
          ...applyState.surveyScores,
          suggestion: applyState.surveySuggestion || ''
        });
      } catch (e) {}

      progBar.style.width = '100%';
      progPct.textContent = '100%';

      applyState.receipt = fin;
      applyState.stage = 'receipt';
      applyState.pendingRetry = null;
      applyState.files = {};
      applyState.surveyScores = { q1_ease: 0, q2_speed: 0, q3_clarity: 0, q4_design: 0, q5_overall: 0 };
      applyState.surveySuggestion = '';
      await window.App.refreshBootstrap();
      window.App.toast(`ส่งใบสมัครและบันทึกแบบประเมินเรียบร้อย รหัสของท่านคือ ${fin.appCode}`, 'ok');
      renderApplicationReceipt(root, fin, appState);
    } catch (err) {
      progLabel.textContent = `อัปโหลดสะดุดที่รหัส ${ctx.appCode}: ${err.message}`;
      retryWrap.classList.remove('hidden');
      submitBtn.disabled = false;
      window.App.toast('การอัปโหลดสะดุด กดปุ่ม "อัปโหลดซ้ำเฉพาะไฟล์ที่ค้าง" ได้ทันทีโดยไม่ต้องกรอกใหม่', 'err');
    }
  }

  function renderApplicationReceipt(root, rec, appState) {
    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>บันทึกใบสมัครและอัปโหลดเอกสารเรียบร้อยแล้ว</h1>
          <p>กรุณาบันทึกหรือพิมพ์รหัสใบสมัครด้านล่างนี้ไว้ใช้ตรวจสอบสถานะและตอบรับการเข้ารับรางวัลตลอดกระบวนการ</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <div class="receipt-box">
            <div style="display:flex; align-items:center; justify-content:center; gap:12px; margin-bottom:10px;">
              <img src="assets/logo-ksp.png" alt="สำนักงานเลขาธิการคุรุสภา" style="width:42px; height:42px; object-fit:contain;">
              <img src="assets/logo-ubnpeo.png" alt="สำนักงานศึกษาธิการจังหวัดอุบลราชธานี" style="width:42px; height:42px; object-fit:contain;">
              <img src="assets/logo-ubon.png" alt="จังหวัดอุบลราชธานี" style="width:42px; height:42px; object-fit:contain;">
            </div>
            <h2 style="text-align:center; margin:0 0 4px; color:var(--purple-950);">ใบยืนยันการยื่นใบสมัคร / เสนอชื่อ</h2>
            <p style="text-align:center; margin:0; color:var(--ink-muted); font-size:0.88rem;">สำนักงานเลขาธิการคุรุสภา ร่วมกับ สำนักงานศึกษาธิการจังหวัดอุบลราชธานี และจังหวัดอุบลราชธานี • งานวันครู ครั้งที่ 71 พ.ศ. 2570</p>

            <div class="receipt-code-banner">
              <div class="rc-label">รหัสใบสมัครประจำตัว (ใช้แทนชื่อบุคคลตลอดกระบวนการ)</div>
              <div class="rc-value tabular">${esc(rec.appCode)}</div>
            </div>

            <div class="table-wrap" style="margin-bottom:22px;">
              <table class="data-table">
                <tbody>
                  <tr><th style="width:36%;">ประเภทรางวัล</th><td><strong>${esc(rec.awardName)}</strong></td></tr>
                  <tr><th>ชื่อ–สกุล ผู้สมัคร/ผู้ถูกเสนอชื่อ</th><td>${esc(rec.fullName)}</td></tr>
                  <tr><th>อายุงาน (ถึง 25 ธ.ค. 2569)</th><td class="tabular">${esc(rec.serviceText || '-')}</td></tr>
                  <tr><th>สถานะปัจจุบัน</th><td><span class="badge badge-amber">${esc(rec.status)}</span></td></tr>
                  <tr><th>วัน-เวลาที่ยื่นใบสมัคร</th><td class="tabular">${U.formatThaiDateTime(rec.createdAt)}</td></tr>
                </tbody>
              </table>
            </div>

            <div class="notice ok">
              ${U.icon('checkCircle', 18)}
              <div>
                เอกสารของท่านถูกจัดเก็บลง Google Drive และบันทึกแบบประเมินความพึงพอใจเรียบร้อยแล้ว ขั้นตอนถัดไปเจ้าหน้าที่จะตรวจสอบความครบถ้วนของเอกสารและส่งต่อคณะกรรมการคัดเลือก
                ท่านสามารถติดตามความคืบหน้าได้ตลอดเวลาด้วยรหัส <strong>${esc(rec.appCode)}</strong>
              </div>
            </div>

            <div class="no-print" style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-top:20px;">
              <button type="button" class="btn btn-primary" id="btnCopyCode">${U.icon('clipboard', 16)} คัดลอกรหัสใบสมัคร</button>
              <button type="button" class="btn btn-gold" onclick="window.print()">${U.icon('printer', 16)} พิมพ์ใบยืนยันการสมัคร</button>
              <a href="#status" class="btn btn-secondary" data-route="status">${U.icon('search', 16)} ตรวจสอบสถานะใบสมัคร</a>
              <button type="button" class="btn btn-secondary" id="btnNewApp">คัดกรองและยื่นรายการใหม่</button>
            </div>
          </div>
        </div>
      </section>
    `;

    root.querySelector('#btnCopyCode')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(rec.appCode);
        window.App.toast(`คัดลอกรหัส ${rec.appCode} แล้ว`, 'ok');
      } catch (e) {
        window.App.toast('รหัสใบสมัคร: ' + rec.appCode, 'info');
      }
    });

    root.querySelector('#btnNewApp')?.addEventListener('click', () => {
      applyState.receipt = null;
      applyState.screenedData = null;
      applyState.stage = 'screen';
      renderApply(root, appState);
    });
  }

  function formatPublicDomainScores(dObj, awardCode) {
    const ds = dObj || {};
    const keys = Object.keys(ds);
    if (!keys.length) return '-';
    if (keys.includes('d3') || keys.includes('d4') || ['PS', 'RT', 'KN'].includes(awardCode)) {
      return `5.1 ความรู้ความสามารถฯ: ${ds.d1 ?? '-'}/25 | 5.2 การครองตน: ${ds.d2 ?? '-'}/25 | 5.3 การครองคน: ${ds.d3 ?? '-'}/25 | 5.4 การครองงาน: ${ds.d4 ?? '-'}/25`;
    }
    if (awardCode === 'PC') {
      return `4.1 สร้างการเปลี่ยนแปลงชีวิตผู้เรียน: ${ds.d1 ?? '-'}/50 | 4.2 คุณูปการและความทุ่มเทเสียสละ: ${ds.d2 ?? '-'}/50`;
    }
    return `ด้านที่ 1: ${ds.d1 ?? '-'} | ด้านที่ 2: ${ds.d2 ?? '-'}`;
  }

  function printApplicantEvaluationCardA4(app) {
    const card = app.evaluationCard;
    if (!card) return;
    const anonEvals = Array.isArray(card.anonymousEvaluations) ? card.anonymousEvaluations : [];
    const evalAwardCode = card.evaluatedAwardCode || app.awardCode;
    const photoSrc = app.photoUrl || U.avatarPlaceholder(app.fullName);
    if (window.ExecutiveModules && window.ExecutiveModules.openPrintableGlassEvalCard) {
      window.ExecutiveModules.openPrintableGlassEvalCard(app, {
        anonymizeJudges: true,
        evaluations: anonEvals,
        awardCode: evalAwardCode,
        isPassFailOnly: !!card.isPassFailOnly,
        avgScore: card.avgScore,
        evalCount: card.evalCount,
        photoSrc
      });
      return;
    }
    window.App.toast('ไม่พบโมดูลพิมพ์การ์ดสรุปผลการพิจารณา กรุณารีเฟรชหน้าเว็บ', 'err');
  }

  function renderPublicEvaluationCardHtml(app) {
    const card = app.evaluationCard;
    if (!card) return '';
    const evalAwardCode = card.evaluatedAwardCode || app.awardCode;
    const rubric = D.getRubricByAwardCode(evalAwardCode);
    const isPass = app.status === 'ผ่านการคัดเลือก';
    const isFallback = !!app.psFallbackEligible;
    const photoSrc = U.getSafeImageUrl ? U.getSafeImageUrl(app.photoUrl) : (app.photoUrl || '');
    const anonEvals = Array.isArray(card.anonymousEvaluations) ? card.anonymousEvaluations : [];

    const domainsHtml = card.isPassFailOnly
      ? `
        <div class="notice ${isPass ? 'ok' : 'err'}" style="margin:0;">
          ${U.icon(isPass ? 'checkCircle' : 'alertCircle', 20)}
          <div>
            <strong>ผลการพิจารณาตามแนบท้ายประกาศ 3 (รางวัลอุบลเสมาจริยากร):</strong>
            ${isPass ? 'ผ่านเกณฑ์การพิจารณาตามหนังสือรับรองความประพฤติปลอดอบายมุขจากผู้บังคับบัญชา (หน้า 13) และหลักฐานเชิงประจักษ์' : 'ไม่ผ่านเกณฑ์การพิจารณาตามประกาศแนบท้าย 3'}
            <div style="font-size:0.84rem; margin-top:4px; opacity:0.9;">
              มติคณะกรรมการคัดเลือก: ผ่านเกณฑ์ ${card.passCount} เสียง • ไม่ผ่านเกณฑ์ ${card.failCount} เสียง (สงวนนามคณะกรรมการผู้ประเมิน)
            </div>
          </div>
        </div>
      `
      : `
        <div class="eval-domain-list">
          ${(rubric.domains || []).map(dom => {
            const avgDom = card.domainAverages && card.domainAverages[dom.id] !== undefined ? Number(card.domainAverages[dom.id]) : null;
            const pctDom = (avgDom !== null && dom.maxScore > 0) ? Math.min(100, Math.round((avgDom / dom.maxScore) * 100)) : 0;
            const subItemsHtml = card.hasDetailedItems
              ? `
                <div class="eval-subitems">
                  ${(dom.items || []).map(it => {
                    const itVal = card.itemAverages && card.itemAverages[it.id] !== undefined ? Number(card.itemAverages[it.id]) : null;
                    return `
                      <div class="eval-subitem-row">
                        <span>${esc(it.label)}</span>
                        <strong class="tabular">${itVal !== null ? `${itVal.toFixed(2)} / ${it.max}` : '-'}</strong>
                      </div>
                    `;
                  }).join('')}
                </div>
              `
              : '';
            return `
              <div class="eval-domain-item">
                <div class="eval-domain-head">
                  <div>
                    <span class="badge badge-purple" style="margin-right:6px;">ข้อ ${esc(dom.code)}</span>
                    <strong>${esc(dom.name)}</strong>
                  </div>
                  <div class="tabular" style="font-weight:700; color:var(--purple-950); font-size:0.98rem;">
                    ${avgDom !== null ? `${avgDom.toFixed(2)} / ${dom.maxScore} คะแนน` : `- / ${dom.maxScore}`}
                  </div>
                </div>
                <div class="eval-bar-track"><div class="eval-bar-fill" style="width:${pctDom}%;"></div></div>
                ${subItemsHtml}
              </div>
            `;
          }).join('')}
        </div>
      `;

    const anonTableHtml = anonEvals.length
      ? `
        <div style="margin-top:18px;">
          <div style="font-weight:700; color:var(--purple-950); margin-bottom:8px; font-size:0.93rem;">
            รายละเอียดคะแนนแยกตามคณะกรรมการผู้ประเมิน (${anonEvals.length} ท่าน — สงวนนามคณะกรรมการ)
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:18%;">คณะกรรมการผู้ประเมิน</th>
                  <th>คะแนนรายด้าน</th>
                  <th style="width:14%;">รวม</th>
                  <th style="width:15%;">มติ</th>
                  <th style="width:20%;">ความเห็น</th>
                </tr>
              </thead>
              <tbody>
                ${anonEvals.map((ev, idx) => `
                  <tr>
                    <td><strong>${esc(ev.judgeLabel || `กรรมการคนที่ ${idx + 1}`)}</strong></td>
                    <td>${window.ExecutiveModules ? window.ExecutiveModules.renderDomainLinesCompactHtml(ev, evalAwardCode) : (ev.evalMode === 'passfail' ? 'พิจารณาตามหนังสือรับรองผู้บังคับบัญชา (หน้า 13)' : esc(formatPublicDomainScores(ev.domainScores, evalAwardCode)))}</td>
                    <td class="tabular"><strong>${ev.evalMode === 'passfail' ? 'ผ่าน/ไม่ผ่าน' : `${ev.totalScore}/${ev.maxScore}`}</strong></td>
                    <td><span class="badge ${ev.decision === 'ผ่านเกณฑ์' ? 'badge-green' : 'badge-red'}">${esc(ev.decision || '-')}</span></td>
                    <td style="font-size:0.83rem;">${esc(ev.comment || '-')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `
      : '';

    return `
      <div class="eval-public-card" id="publicEvalCardBox">
        <div class="eval-public-head">
          <div style="display:flex; gap:14px; align-items:center; flex-wrap:wrap;">
            ${photoSrc ? `<img src="${esc(photoSrc)}" alt="รูปผู้สมัคร" class="eval-public-photo" onerror="this.style.display='none'">` : ''}
            <div>
              <div style="font-size:0.8rem; color:#FDE047; font-weight:700; margin-bottom:2px;">แบบสรุปผลการพิจารณาคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569</div>
              <h3 style="margin:0; color:#FFFFFF; font-size:1.22rem;">${esc(app.fullName)}</h3>
              <div style="font-size:0.88rem; color:#E9E2F8; margin-top:2px;">
                รหัส <strong class="tabular">${esc(app.appCode)}</strong> • ${esc(app.awardName)}
              </div>
              ${app.originalAwardName ? `<div style="margin-top:4px;"><span class="badge badge-gold">โอนสิทธิ์จาก ${esc(app.originalAwardName)}</span></div>` : ''}
            </div>
          </div>
          <div style="text-align:right;">
            ${!card.isPassFailOnly ? `
              <div style="font-size:0.78rem; color:#E9E2F8;">คะแนนเฉลี่ยรวม (เกณฑ์ผ่าน ≥ ${card.passThreshold}%)</div>
              <div class="tabular" style="font-size:1.85rem; font-weight:800; color:#FDE047; line-height:1.15;">
                ${card.avgScore !== null ? `${Number(card.avgScore).toFixed(2)}%` : '-'}
              </div>
            ` : ''}
            <span class="badge ${isPass ? 'badge-green' : (isFallback ? 'badge-amber' : 'badge-red')}" style="margin-top:4px; font-size:0.84rem;">
              ${isPass ? 'ผ่านการคัดเลือก ✓' : (isFallback ? 'ไม่ถึงเกณฑ์ 95% — มีสิทธิ์รับรางวัลอุบลคุรุคุณากรราชธานีแทน' : 'ไม่ผ่านเกณฑ์การคัดเลือก')}
            </span>
          </div>
        </div>
        <div class="eval-public-body">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:14px; font-size:0.88rem; color:var(--ink-secondary);">
            <span><strong>หัวข้อเกณฑ์การประเมิน:</strong> ${esc(rubric.title)}</span>
            <span class="badge badge-muted">เฉลี่ยจากคณะกรรมการ ${card.evalCount} ท่าน (สงวนนามกรรมการ)</span>
          </div>
          ${domainsHtml}
          ${anonTableHtml}
          <div class="no-print" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:16px; padding-top:12px; border-top:1px solid var(--border-hairline);">
            <span style="font-size:0.8rem; color:var(--ink-muted);">* แสดงผลในนาม กรรมการคนที่ 1, กรรมการคนที่ 2, ... (สงวนนามคณะกรรมการผู้ประเมินตามระเบียบฯ และถือมติคณะกรรมการเป็นที่สิ้นสุด)</span>
            <button type="button" class="btn btn-gold btn-sm" id="btnPrintPublicEvalA4">${U.icon('printer', 15)} พิมพ์การ์ดแบบสรุปผลการพิจารณา (A4)</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 3. หน้าตรวจสอบสถานะใบสมัคร การ์ดผลประเมิน & ส่งเอกสารเพิ่มเติม (STATUS)
  // ==========================================================================
  function renderStatus(root, appState, params = {}) {
    clearCountdown();
    const prefillCode = String(params.code || '').trim().toUpperCase();

    const settingsStatus = appState.bootstrap?.settings || {};
    const suppHintText = settingsStatus.supplementDeadlineText || U.formatSupplementDeadlineThai(settingsStatus.supplementDeadlineIso);
    const statusAnnDateText = settingsStatus.announcementDateText || 'ภายในวันจันทร์ที่ 4 มกราคม 2570';

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตรวจสอบสถานะใบสมัคร การ์ดผลประเมิน และส่งเอกสารเพิ่มเติม</h1>
          <p>กรอกรหัสใบสมัคร (เช่น UBN69-PS-0001), เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit (ครูต่างชาติ) เพื่อติดตามสถานะ อัปโหลดเอกสารเพิ่มเติม และดูการ์ดรายละเอียดผลคะแนนรายหัวข้อหลังประกาศผล (${esc(statusAnnDateText)})</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <div class="panel" style="max-width:880px; margin:0 auto;">
            <form id="statusSearchForm" class="filter-bar" style="margin-bottom:0;">
              <input type="text" id="statusQueryInput" value="${esc(prefillCode)}" placeholder="กรอกรหัสใบสมัคร, เลข ปชช. 13 หลัก หรือเลข Work Permit (ครูต่างชาติ)" required>
              <button type="submit" class="btn btn-primary">${U.icon('search', 17)} ตรวจสอบสถานะ / ผลคะแนน</button>
            </form>
            <div style="margin-top:10px; font-size:0.83rem; color:var(--ink-muted);">
              ${window.ApiClient.isDemoMode() ? 'รหัสตัวอย่างสำหรับทดลองค้นหา: <strong>UBN69-PS-0001</strong>, <strong>UBN69-RT-0001</strong>, <strong>UBN69-KN-0001</strong>, <strong>UBN69-PC-0001</strong>, <strong>UBN69-JR-0001</strong>' : `ตรวจสอบสถานะและส่งเอกสารเพิ่มเติมได้ตลอด 24 ชั่วโมง (ส่งเอกสารเพิ่มเติมได้ถึง <strong>${esc(suppHintText)}</strong> • การ์ดผลคะแนนเปิดดูหลังประกาศผล ${esc(statusAnnDateText)})`}
            </div>
            <div id="statusResultArea" style="margin-top:24px;"></div>
          </div>
        </div>
      </section>
    `;

    const form = root.querySelector('#statusSearchForm');
    const resArea = root.querySelector('#statusResultArea');

    const runLookup = async (q) => {
      if (!q) return;
      resArea.innerHTML = '<div class="loading-shell" style="padding:32px 0;"><div class="spinner"></div><p>กำลังค้นหาข้อมูล...</p></div>';
      const res = await window.ApiClient.call('checkStatus', { query: q }, 'GET');
      if (!res.ok) {
        resArea.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(res.error)}</div></div>`;
        return;
      }

      const app = res.application;
      const meta = D.STATUS_META[app.status] || { cls: 'badge-muted', label: app.status };
      const annex = Number(app.awardAnnex || D.getAwardByCode(app.awardCode).annex || 1);

      // ช่องอัปโหลดเพิ่มเติม/อัปโหลดต่อกรณีค้างตามแนบท้ายประกาศ (รองรับทั้ง "ขอเอกสารเพิ่มเติม" และ "กำลังอัปโหลดเอกสาร" — แยกเวลาผ่อนผันออกจากปิดรับสมัคร!)
      const isIncompleteUpload = app.status === 'กำลังอัปโหลดเอกสาร';
      const isUploadableStatus = app.status === 'ขอเอกสารเพิ่มเติม' || isIncompleteUpload;
      const appSuppIso = app.supplementDeadlineIso || settingsStatus.supplementDeadlineIso;
      const appSuppText = app.supplementDeadlineText || U.formatSupplementDeadlineThai(appSuppIso);
      const canSupp = isUploadableStatus && !U.isSupplementDeadlinePassed(appSuppIso) && app.canUploadSupplement !== false;
      const suppSlots = annex === 1
        ? [
            { key: 'photo', label: 'รูปถ่ายหน้าตรงผู้สมัคร (JPG/PNG)', accept: '.jpg,.jpeg,.png', highlight: isIncompleteUpload && !app.hasPhoto },
            { key: 'infographic', label: 'อินโฟกราฟิก (Infographic) 1 หน้า', accept: '.jpg,.jpeg,.png,.pdf', highlight: isIncompleteUpload && !app.hasInfographic },
            { key: 'kp7', label: 'สำเนา ก.พ.7 / ทะเบียนประวัติ / สมุดประจำตัวครู / สัญญาจ้าง หรือหนังสือรับรองการทำงาน (ข้อ 6.1 (1))', accept: '.pdf,.jpg,.jpeg,.png', highlight: !app.hasKp7 },
            { key: 'evidence', label: 'เอกสารหลักฐานผลงานเพิ่มเติม/ฉบับรวมใหม่ (PDF 1 ไฟล์ — ข้อ 6.1 (2)–(4))', accept: '.pdf', highlight: isIncompleteUpload && !app.hasEvidence },
            { key: 'extra', label: 'เอกสารแนบเพิ่มเติมอื่นๆ (PDF / JPG / PNG — ถ้ามี)', accept: '.pdf,.jpg,.jpeg,.png' }
          ]
        : [
            { key: 'photo', label: 'รูปถ่ายหน้าตรงผู้สมัคร (JPG/PNG)', accept: '.jpg,.jpeg,.png', highlight: isIncompleteUpload && !app.hasPhoto },
            { key: 'infographic', label: 'อินโฟกราฟิก (Infographic) 1 หน้า', accept: '.jpg,.jpeg,.png,.pdf', highlight: isIncompleteUpload && !app.hasInfographic },
            { key: 'certForm', label: annex === 3 ? 'หนังสือรับรองความประพฤติและการปลอดอบายมุข ลงนามผู้บังคับบัญชา (หน้า 13)' : 'แบบรับรองการเสนอชื่อ พร้อมสำเนาบัตร ปชช. ผู้เสนอชื่อ / สำเนารายงานการประชุม (หน้า 14)', accept: '.pdf,.jpg,.jpeg,.png', highlight: !app.hasCertForm },
            { key: 'evidence', label: 'เอกสารหลักฐานหรือร่องรอยการปฏิบัติงานเพิ่มเติม (PDF 1 ไฟล์)', accept: '.pdf', highlight: isIncompleteUpload && !app.hasEvidence },
            { key: 'extra', label: 'เอกสารแนบเพิ่มเติมอื่นๆ (PDF / JPG / PNG — ถ้ามี)', accept: '.pdf,.jpg,.jpeg,.png' }
          ];

      resArea.innerHTML = `
        <div style="border-top:1.5px solid var(--border-hairline); padding-top:20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
            <div>
              <span class="code-chip">${esc(app.appCode)}</span>
              <h3 style="margin:6px 0 2px; color:var(--purple-950);">${esc(app.fullName)}</h3>
              <span style="font-size:0.9rem; color:var(--ink-secondary);">${esc(app.awardName)}</span>
            </div>
            <span class="badge ${meta.cls}" style="font-size:0.88rem; padding:6px 14px;">${esc(meta.label)}</span>
          </div>

          <div class="table-wrap" style="margin-bottom:16px;">
            <table class="data-table">
              <tbody>
                <tr><th style="width:34%;">ประเภทบุคลากร / กลุ่มสาระฯ</th><td>${esc(app.personnelType)} ${app.subCategory ? '— ' + esc(app.subCategory) : ''}</td></tr>
                <tr><th>ตำแหน่ง / สถานศึกษา</th><td>${esc(app.position)} • ${esc(app.schoolOrOrg)}</td></tr>
                <tr><th>หน่วยงานต้นสังกัด</th><td>${esc(app.agency)}</td></tr>
                <tr><th>อายุงาน (ถึง 25 ธ.ค. 2569)</th><td class="tabular">${esc(app.serviceText || '-')}</td></tr>
                <tr><th>เอกสารแนบใน Google Drive</th><td style="display:flex; gap:6px; flex-wrap:wrap;">
                  ${app.hasPhoto ? '<span class="badge badge-green">รูปถ่ายหน้าตรง ✓</span>' : (isIncompleteUpload ? '<span class="badge badge-red">ยังไม่พบรูปถ่าย</span>' : '')}
                  ${app.hasInfographic ? '<span class="badge badge-green">Infographic 1 หน้า ✓</span>' : '<span class="badge badge-red">ยังไม่พบ Infographic</span>'}
                  ${annex === 1 ? (app.hasKp7 ? '<span class="badge badge-green">สำเนา ก.พ.7 / รับรองการทำงาน ✓</span>' : '<span class="badge badge-red">ยังไม่พบ ก.พ.7 แยกช่อง</span>') : ''}
                  ${app.hasEvidence ? '<span class="badge badge-green">ไฟล์หลักฐาน PDF ✓</span>' : (isIncompleteUpload ? '<span class="badge badge-red">ยังไม่พบไฟล์หลักฐาน PDF</span>' : '')}
                  ${annex !== 1 ? (app.hasCertForm ? '<span class="badge badge-green">แบบฟอร์มรับรอง ✓</span>' : '<span class="badge badge-red">ยังไม่พบแบบฟอร์มรับรอง</span>') : (app.hasCertForm ? '<span class="badge badge-green">แบบฟอร์มรับรอง ✓</span>' : '')}
                  ${app.hasExtra ? '<span class="badge badge-green">เอกสารเพิ่มเติม ✓</span>' : ''}
                </td></tr>
                <tr><th>วันที่ยื่นใบสมัคร</th><td class="tabular">${U.formatThaiDateTime(app.createdAt)}</td></tr>
              </tbody>
            </table>
          </div>

          ${app.staffNote ? `
            <div class="notice warn">
              ${U.icon('alertCircle', 18)}
              <div><strong>หมายเหตุจากเจ้าหน้าที่ตรวจสอบเอกสาร:</strong> ${esc(app.staffNote)}</div>
            </div>
          ` : ''}

          ${isUploadableStatus ? (
            canSupp ? `
              <div class="supplement-upload-card">
                <div class="panel-head" style="margin-bottom:12px;">
                  <h3 style="margin:0; color:var(--purple-950); display:flex; align-items:center; gap:8px;">
                    ${U.icon('upload', 18)} ${isIncompleteUpload ? 'อัปโหลดเอกสารให้ครบถ้วนเพื่อส่งใบสมัคร (ไม่ต้องกรอกใหม่)' : 'อัปโหลดเอกสารเพิ่มเติมส่งเจ้าหน้าที่ตรวจสอบอีกครั้ง'}
                  </h3>
                  <span class="badge badge-amber">ส่งได้ถึง ${esc(appSuppText)}</span>
                </div>
                <p style="margin:0 0 14px; font-size:0.88rem; color:var(--ink-secondary);">
                  ${isIncompleteUpload
                    ? `ข้อมูลใบสมัครของท่านบันทึกไว้เรียบร้อยแล้วที่รหัส <strong>${esc(app.appCode)}</strong> แต่การอัปโหลดเอกสารก่อนหน้าสะดุดไม่ครบถ้วน กรุณายืนยัน <strong>เลขประจำตัวประชาชน 13 หลัก</strong> แล้วเลือกแนบไฟล์ที่ยังขาดด้านล่างให้ครบ เมื่อกดยืนยันระบบจะเปลี่ยนสถานะเป็น <strong>“รอเจ้าหน้าที่ตรวจสอบ”</strong> ทันที`
                    : `กรุณายืนยัน <strong>เลขประจำตัวประชาชน 13 หลัก</strong> ของผู้สมัคร แล้วเลือกไฟล์เอกสารที่ขาดอย่างน้อย 1 รายการ (ระบบจะบันทึกเข้าโฟลเดอร์ Google Drive เดิมของรหัส <strong>${esc(app.appCode)}</strong> และแจ้งเตือนเจ้าหน้าที่ทาง Telegram ทันที)`}
                </p>
                <form id="supplementUploadForm">
                  <div class="form-grid" style="margin-bottom:14px;">
                    <div class="field">
                      <label for="suppCitizenId">ยืนยันเลข ปชช. 13 หลัก หรือเลข Work Permit <span class="req">*</span></label>
                      <input type="text" id="suppCitizenId" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                    </div>
                    <div class="field">
                      <label for="suppNote">ข้อความถึงเจ้าหน้าที่ (ถ้ามี)</label>
                      <input type="text" id="suppNote" placeholder="เช่น แนบสำเนา ก.พ.7 รับรองสำเนาถูกต้องเพิ่มแล้วครับ">
                    </div>
                  </div>
                  <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
                    ${suppSlots.map(sl => `
                      <div class="upload-box ${sl.highlight ? 'highlight-missing' : ''}" style="padding:12px 14px;">
                        <div class="upload-box-header" style="margin-bottom:6px;">
                          <label for="suppFile_${sl.key}" style="font-weight:700; font-size:0.88rem; color:var(--purple-950); cursor:pointer;">${esc(sl.label)}</label>
                          <span id="suppSt_${sl.key}" class="badge ${sl.highlight ? 'badge-red' : 'badge-muted'}">${sl.highlight ? 'แนะนำแนบช่องนี้' : 'เลือกเฉพาะรายการที่จะส่งเพิ่ม'}</span>
                        </div>
                        <input type="file" id="suppFile_${sl.key}" data-supp-key="${sl.key}" data-supp-label="${esc(sl.label)}" accept="${sl.accept}" style="font-family:var(--font-main); font-size:0.86rem;">
                      </div>
                    `).join('')}
                  </div>
                  <div id="suppProgressWrap" class="upload-progress hidden" style="margin-bottom:12px;">
                    <strong id="suppProgText">กำลังอัปโหลดเอกสารเพิ่มเติม...</strong>
                    <div class="progress-track"><div class="progress-fill" id="suppProgBar"></div></div>
                  </div>
                  <div style="display:flex; justify-content:flex-end;">
                    <button type="submit" class="btn btn-gold" id="btnSubmitSupplement">
                      ${U.icon('upload', 16)} อัปโหลดเอกสารเพิ่มเติมส่งเจ้าหน้าที่ตรวจสอบ
                    </button>
                  </div>
                </form>
              </div>
            ` : `
              <div class="notice err">
                ${U.icon('lock', 18)}
                <div>เลยกำหนดเวลาส่งเอกสารเพิ่มเติมแล้ว (สิ้นสุด ${esc(appSuppText)}) ระบบปิดรับเอกสารและเข้าสู่ขั้นตอนการพิจารณาแล้ว ไม่สามารถแนบเอกสารเพิ่มเติมย้อนหลังได้ กรุณาติดต่อสอบถามสำนักงานศึกษาธิการจังหวัดอุบลราชธานี โทร. 045-959-660 ต่อ 105</div>
              </div>
            `
          ) : ''}

          ${app.evaluationCard ? renderPublicEvaluationCardHtml(app) : (!app.announcementPublished && (app.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || app.status === 'อยู่ระหว่างการพิจารณาของคณะกรรมการ') ? `
            <div class="notice info" style="margin-top:14px;">
              ${U.icon('lock', 18)}
              <div><strong>การ์ดรายละเอียดผลคะแนนรายหัวข้อ (ไม่ระบุชื่อกรรมการ):</strong> ระบบจะเปิดแสดงรายละเอียดผลคะแนนประเมินให้ผู้สมัครตรวจสอบได้ภายหลังประกาศผลอย่างเป็นทางการ (${esc(statusAnnDateText)})</div>
            </div>
          ` : '')}

          ${app.psFallbackEligible ? `
            <div class="fallback-offer-card" style="margin-top:18px;">
              <div style="display:flex; align-items:flex-start; gap:12px; margin-bottom:14px;">
                <div style="color:var(--gold-700); flex-shrink:0;">${U.icon('award', 28)}</div>
                <div>
                  <span class="badge badge-gold" style="margin-bottom:6px;">สิทธิ์พิเศษตามมติคณะกรรมการคัดเลือก</span>
                  <h3 style="margin:0 0 6px; color:var(--purple-950);">ขอเสนอสิทธิ์รับ “รางวัลอุบลคุรุคุณากรราชธานี” แทนโดยไม่ต้องยื่นเอกสารใหม่</h3>
                  <p style="margin:0; font-size:0.92rem; color:var(--ink-secondary); line-height:1.6;">
                    คะแนนเฉลี่ยของท่านสำหรับรางวัลอุบลคุรุคุณากรเพชรเสมาคือ <strong class="tabular">${app.evaluationCard?.avgScore !== null ? Number(app.evaluationCard.avgScore).toFixed(2) + '%' : '-'}</strong>
                    (เกณฑ์ผ่านรางวัลเพชรเสมา ≥ ${app.passThreshold || 95}%) แต่ผ่านเกณฑ์สิทธิ์โอนรับรางวัล (≥ ${app.psFallbackThreshold || 85}%)
                    ท่านสามารถกดยืนยันเพื่อรับ <strong>“รางวัลอุบลคุรุคุณากรราชธานี”</strong> แทนได้ทันที <strong>โดยไม่ต้องยื่นเอกสารหรือเข้ารับการประเมินใหม่</strong> และใช้รหัสใบสมัครเดิม <strong>${esc(app.appCode)}</strong> ในการตอบรับรางวัลได้เลยครับ
                  </p>
                </div>
              </div>
              <form id="psFallbackForm" style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
                <div class="field" style="flex:1; min-width:240px;">
                  <label for="fbCitizenId">ยืนยันเลข ปชช. 13 หลัก หรือเลข Work Permit <span class="req">*</span></label>
                  <input type="text" id="fbCitizenId" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                </div>
                <button type="submit" class="btn btn-gold" id="btnAcceptPsFallback">
                  ${U.icon('checkCircle', 17)} ยืนยันขอรับ “รางวัลอุบลคุรุคุณากรราชธานี” แทนทันที
                </button>
              </form>
            </div>
          ` : ''}

          ${app.isWinnerPublished ? `
            <div class="notice ok" style="margin-top:18px;">
              ${U.icon('award', 20)}
              <div>
                <strong>ขอแสดงความยินดี! ท่านมีรายชื่อในประกาศผลผู้ได้รับ${esc(app.awardName)}</strong><br>
                ${app.confirmed
                  ? `ท่านได้ตอบรับการเข้ารับรางวัลเรียบร้อยแล้ว (${esc([
                      app.confirmationSummary?.attendanceType,
                      String(app.confirmationSummary?.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') ? app.confirmationSummary.wantCertificate : '',
                      String(app.confirmationSummary?.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') ? app.confirmationSummary.wantPlaque : '',
                      String(app.confirmationSummary?.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') ? app.confirmationSummary.wantPlaqueBox : '',
                      app.confirmationSummary?.totalAmount ? `ยอดชำระ ${Number(app.confirmationSummary.totalAmount).toLocaleString()} บาท` : ''
                    ].filter(Boolean).join(' • '))})`
                  : (app.confirmationOpen
                      ? (settingsStatus.certOptionEnabled === true
                          ? 'ระบบเปิดให้ตอบรับการเข้ารับรางวัล พร้อมคำนวณค่าจัดทำเกียรติบัตร/โล่รางวัลและแนบสลิปแล้ว กรุณาดำเนินการยืนยันการตอบรับ'
                          : 'ระบบเปิดให้ตอบรับการเข้ารับรางวัล พร้อมคำนวณค่าจัดทำโล่รางวัล (1,000 บาท) / โล่รางวัลพร้อมกล่อง (1,200 บาท) และแนบสลิปแล้ว กรุณาดำเนินการยืนยันการตอบรับ')
                      : `ระบบตอบรับการเข้ารับรางวัลจะเปิดใช้งานพร้อมประกาศผล (${statusAnnDateText})`)}
              </div>
            </div>
            ${app.confirmationOpen ? `<a href="#confirm?code=${encodeURIComponent(app.appCode)}" class="btn btn-gold" data-route="confirm">${U.icon('checkCircle', 17)} ${app.confirmed ? 'ดู/แก้ไขแบบตอบรับการเข้ารับรางวัล' : 'ไปหน้าตอบรับการเข้ารับรางวัล (พร้อมชำระเงิน/แนบสลิป)'}</a>` : ''}
          ` : (app.canEarlyConfirm ? `
            <div class="notice ${app.confirmed ? 'ok' : 'gold'}" style="margin-top:18px;">
              ${U.icon('award', 20)}
              <div>
                <strong>${app.confirmed ? 'บันทึกแบบตอบรับการเข้ารับรางวัลล่วงหน้าเรียบร้อยแล้ว!' : `เปิดให้ตอบรับการเข้ารับรางวัลล่วงหน้าสำหรับ “${esc(app.awardName)}”`}</strong><br>
                ${app.confirmed
                  ? `ข้อมูลตอบรับล่าสุด: ${esc([
                      app.confirmationSummary?.attendanceType,
                      String(app.confirmationSummary?.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') ? app.confirmationSummary.wantCertificate : '',
                      String(app.confirmationSummary?.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') ? app.confirmationSummary.wantPlaque : '',
                      String(app.confirmationSummary?.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') ? app.confirmationSummary.wantPlaqueBox : '',
                      app.confirmationSummary?.totalAmount ? `ยอดชำระ ${Number(app.confirmationSummary.totalAmount).toLocaleString()} บาท` : ''
                    ].filter(Boolean).join(' • '))}`
                  : (settingsStatus.certOptionEnabled === true
                      ? 'ใบสมัครของท่านผ่านการตรวจสอบคุณสมบัติเบื้องต้นจากเจ้าหน้าที่แล้ว ท่านสามารถกรอกแบบตอบรับ เลือกรายการเกียรติบัตร/โล่รางวัล และชำระค่าจัดทำล่วงหน้าได้ทันที (กรณีไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ คืนค่าใช้จ่ายเต็มจำนวน 100%)'
                      : 'ใบสมัครของท่านผ่านการตรวจสอบคุณสมบัติและเอกสารเบื้องต้นจากเจ้าหน้าที่แล้ว ท่านสามารถกรอกแบบตอบรับ เลือกรายการโล่รางวัล (1,000 บาท) หรือโล่รางวัลพร้อมกล่อง (1,200 บาท) และชำระค่าจัดทำล่วงหน้าได้ทันที (กรณีไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ คืนค่าใช้จ่ายเต็มจำนวน 100%)')}
              </div>
            </div>
            <a href="#confirm?code=${encodeURIComponent(app.appCode)}" class="btn btn-gold" data-route="confirm">${U.icon('checkCircle', 17)} ${app.confirmed ? 'ดู / แก้ไขแบบตอบรับการเข้ารับรางวัล' : 'กรอกแบบตอบรับการเข้ารับรางวัลล่วงหน้าทันที'}</a>
          ` : '')}
        </div>
      `;

      // Bind A4 Print button for Applicant Evaluation Card (กรรมการคนที่ 1, 2, ...)
      resArea.querySelector('#btnPrintPublicEvalA4')?.addEventListener('click', () => {
        printApplicantEvaluationCardA4(app);
      });

      // Bind PS -> RT Fallback Accept Form
      const fbCidEl = resArea.querySelector('#fbCitizenId');
      fbCidEl?.addEventListener('input', () => {
        if (!/[a-zA-Z]/.test(fbCidEl.value)) fbCidEl.value = U.formatCitizenId(fbCidEl.value);
      });
      resArea.querySelector('#psFallbackForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const cid = U.normalizeIdentityId(fbCidEl?.value || '');
        if (!U.isValidApplicantId(cid, true)) {
          window.App.toast('กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ให้ถูกต้อง', 'err');
          fbCidEl?.focus();
          return;
        }
        const btn = resArea.querySelector('#btnAcceptPsFallback');
        btn.disabled = true;
        btn.textContent = 'กำลังยืนยันโอนสิทธิ์เป็นรางวัลอุบลคุรุคุณากรราชธานี...';
        const fbRes = await window.ApiClient.call('acceptPhetSemaFallback', { appCode: app.appCode, citizenId: cid });
        if (!fbRes.ok) {
          window.App.toast(fbRes.error || 'ไม่สามารถยืนยันสิทธิ์ได้', 'err');
          btn.disabled = false;
          btn.innerHTML = `${U.icon('checkCircle', 17)} ยืนยันขอรับ “รางวัลอุบลคุรุคุณากรราชธานี” แทนทันที`;
          return;
        }
        window.App.toast('ยืนยันขอรับรางวัลอุบลคุรุคุณากรราชธานีเรียบร้อยแล้ว! ท่านสามารถเข้าหน้าตอบรับรางวัลได้ทันที', 'ok');
        await runLookup(app.appCode);
      });

      // Bind Supplement Upload Form events
      const suppCidEl = resArea.querySelector('#suppCitizenId');
      suppCidEl?.addEventListener('input', () => {
        if (!/[a-zA-Z]/.test(suppCidEl.value)) suppCidEl.value = U.formatCitizenId(suppCidEl.value);
      });

      resArea.querySelectorAll('[data-supp-key]').forEach(inp => {
        inp.addEventListener('change', () => {
          const k = inp.getAttribute('data-supp-key');
          const st = resArea.querySelector(`#suppSt_${k}`);
          const f = inp.files?.[0];
          if (!f) {
            if (st) { st.className = 'badge badge-muted'; st.textContent = 'ยังไม่ได้เลือกไฟล์'; }
            return;
          }
          const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
          const isImg = f.type.startsWith('image/') || /\.(jpg|jpeg|png)$/i.test(f.name);
          if (k === 'photo' && !isImg) {
            window.App.toast('รูปถ่ายหน้าตรงต้องเป็นไฟล์ภาพ JPG หรือ PNG เท่านั้น', 'err');
            inp.value = '';
            return;
          }
          if (k === 'evidence' && !isPdf) {
            window.App.toast('ไฟล์หลักฐานผลงานต้องเป็นไฟล์ PDF เท่านั้น', 'err');
            inp.value = '';
            return;
          }
          if (isPdf && f.size > window.APP_ENV.MAX_PDF_MB * 1024 * 1024) {
            window.App.toast(`ไฟล์ PDF ใหญ่เกิน ${window.APP_ENV.MAX_PDF_MB} MB กรุณาย่อขนาดก่อนส่ง`, 'err');
            inp.value = '';
            return;
          }
          if (isImg && f.size > 15 * 1024 * 1024) {
            window.App.toast('ไฟล์รูปภาพใหญ่เกิน 15 MB กรุณาเลือกไฟล์ที่ขนาดเล็กลง', 'err');
            inp.value = '';
            return;
          }
          if (st) { st.className = 'badge badge-green'; st.textContent = `พร้อมส่ง (${(f.size / 1048576).toFixed(2)} MB)`; }
        });
      });

      resArea.querySelector('#supplementUploadForm')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const cid = U.normalizeIdentityId(resArea.querySelector('#suppCitizenId')?.value || '');
        if (!U.isValidApplicantId(cid, true)) {
          window.App.toast('กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ให้ถูกต้อง', 'err');
          resArea.querySelector('#suppCitizenId')?.focus();
          return;
        }
        const selected = [];
        resArea.querySelectorAll('[data-supp-key]').forEach(inp => {
          if (inp.files?.[0]) {
            selected.push({
              key: inp.getAttribute('data-supp-key'),
              label: inp.getAttribute('data-supp-label'),
              file: inp.files[0]
            });
          }
        });
        if (!selected.length) {
          window.App.toast('กรุณาเลือกไฟล์เอกสารที่ต้องการส่งเพิ่มเติมอย่างน้อย 1 ไฟล์', 'err');
          return;
        }

        const btn = resArea.querySelector('#btnSubmitSupplement');
        const progWrap = resArea.querySelector('#suppProgressWrap');
        const progBar = resArea.querySelector('#suppProgBar');
        const progText = resArea.querySelector('#suppProgText');
        btn.disabled = true;
        progWrap.classList.remove('hidden');

        try {
          const uploadedLabels = [];
          for (let i = 0; i < selected.length; i++) {
            const item = selected[i];
            const pct = Math.min(85, Math.round(((i + 0.5) / selected.length) * 85));
            progBar.style.width = `${pct}%`;
            progText.textContent = `กำลังอัปโหลดไฟล์ที่ ${i + 1}/${selected.length} (${item.file.name}) สู่ Google Drive...`;

            const prep = await U.prepareFileForUpload(item.file, item.key);
            const upRes = await window.ApiClient.call('uploadSupplementDocument', {
              appCode: app.appCode,
              citizenId: cid,
              docType: item.key,
              fileName: prep.fileName,
              mimeType: prep.mimeType,
              base64Data: prep.base64Data
            });
            if (!upRes.ok) throw new Error(upRes.error || 'อัปโหลดเอกสารไม่สำเร็จ');
            uploadedLabels.push(item.label.split('(')[0].trim());
          }

          progBar.style.width = '95%';
          progText.textContent = 'กำลังยืนยันการส่งเอกสารเพิ่มเติมและแจ้งเตือนเจ้าหน้าที่...';
          const fin = await window.ApiClient.call('finalizeSupplementUpload', {
            appCode: app.appCode,
            citizenId: cid,
            uploadedLabels,
            applicantNote: (resArea.querySelector('#suppNote')?.value || '').trim()
          });
          if (!fin.ok) throw new Error(fin.error || 'บันทึกสถานะไม่สำเร็จ');

          progBar.style.width = '100%';
          window.App.toast('อัปโหลดเอกสารเพิ่มเติมเรียบร้อยแล้ว ระบบแจ้งเตือนเจ้าหน้าที่ให้ตรวจสอบอีกครั้งแล้วค่ะ', 'ok');
          await runLookup(app.appCode);
        } catch (err) {
          window.App.toast(err.message, 'err');
          btn.disabled = false;
          progText.textContent = 'เกิดข้อผิดพลาด: ' + err.message;
        }
      });

      if (canSupp && prefillCode) {
        setTimeout(() => {
          resArea.querySelector('.supplement-upload-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
    };

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await runLookup(root.querySelector('#statusQueryInput').value.trim());
    });

    // หากเปิดมาจากลิงก์ตรงในอีเมลแจ้งเตือน (#status?code=UBN69-...) ให้ค้นหาอัตโนมัติทันที!
    if (prefillCode) {
      runLookup(prefillCode);
    }
  }

  // ==========================================================================
  // 4. หน้าประกาศผลผู้ได้รับรางวัล (RESULTS)
  // ==========================================================================
  async function renderResults(root) {
    clearCountdown();
    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ประกาศรายชื่อผู้ได้รับรางวัลบุคลากรดีเด่น ประจำปี 2569</h1>
          <p>รายชื่อผู้ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ เพื่อเข้ารับรางวัลในงานวันครู ครั้งที่ 71 พ.ศ. 2570 <span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></p>
        </div>
      </div>
      <section class="page-section">
        <div class="container" id="resultsBody">
          <div class="loading-shell"><div class="spinner"></div><p>กำลังโหลดข้อมูลประกาศผล...</p></div>
        </div>
      </section>
    `;

    const body = root.querySelector('#resultsBody');
    const res = await window.ApiClient.call('getAnnouncements', {}, 'GET');
    if (!res.ok) {
      body.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(res.error)}</div></div>`;
      return;
    }

    const resAnnUnlockIso = U.normalizeAnnouncementUnlockIso(res.announcementUnlockIso || appState.bootstrap?.settings?.announcementUnlockIso);
    const resAnnDateText = res.announcementDateText || appState.bootstrap?.settings?.announcementDateText || 'ภายในวันจันทร์ที่ 4 มกราคม 2570';
    const dateUnlocked = U.isAnnouncementDateReached(resAnnUnlockIso) && res.announcementDateUnlocked !== false;
    if (!dateUnlocked || !res.announcementPublished) {
      body.innerHTML = `
        <div class="panel" style="max-width:760px; margin:0 auto; text-align:center; padding:42px 28px;">
          <div style="color:var(--purple-800); margin-bottom:12px;">${U.icon('lock', 46)}</div>
          <h2 style="margin:0 0 8px; color:var(--purple-950);">หน้าประกาศผลรางวัลเปิดเผยแพร่<span class="nowrap">${esc(resAnnDateText)}</span></h2>
          <p style="color:var(--ink-secondary); margin:0 0 6px; max-width:60ch; margin-left:auto; margin-right:auto;">
            ตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี จะประกาศรายชื่อผู้ผ่านการพิจารณาคัดเลือกอย่างเป็นทางการ
            <strong><span class="nowrap">${esc(resAnnDateText)}</span></strong>
          </p>
          ${!dateUnlocked ? `
            <div style="margin-top:16px; font-size:0.86rem; font-weight:600; color:var(--purple-900);">นับถอยหลังสู่กำหนดวันประกาศผลรางวัล:</div>
            <div id="resultsCountdownBoxes" class="countdown-strip"></div>
          ` : '<p style="color:var(--warn-ink); font-weight:600; margin:14px 0 20px;">ขณะนี้อยู่ระหว่างรอผู้ดูแลระบบกดเผยแพร่ประกาศผลอย่างเป็นทางการ</p>'}
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <a href="#status" class="btn btn-primary" data-route="status">${U.icon('search', 16)} ตรวจสอบสถานะใบสมัครของท่าน</a>
            <a href="#home" class="btn btn-secondary" data-route="home">กลับหน้าหลัก</a>
          </div>
        </div>
      `;
      if (!dateUnlocked) {
        startCountdownLoop(resAnnUnlockIso, 'resultsCountdownBoxes', 'boxes');
      }
      return;
    }

    const winners = res.winners || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('award', 20)} รายชื่อผู้ผ่านการคัดเลือกและมีชื่อในประกาศผล (${winners.length} รายการ)</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <a href="#status" class="btn btn-secondary btn-sm" data-route="status">${U.icon('search', 15)} ค้นหาการ์ดผลคะแนนรายหัวข้อ</a>
            ${res.confirmationOpen
              ? `<a href="#confirm" class="btn btn-gold btn-sm" data-route="confirm">${U.icon('checkCircle', 16)} ตอบรับการเข้ารับรางวัล</a>`
              : `<span class="badge badge-amber">ระบบตอบรับเปิดพร้อมประกาศผล (${esc(resAnnDateText)})</span>`}
          </div>
        </div>
        <div style="font-size:0.84rem; color:var(--ink-muted); margin-bottom:14px;">
          * จัดเรียงลำดับรายชื่อในแต่ละประเภทรางวัลตามเกณฑ์ <strong>อายุราชการ / อายุการทำงาน (นับถึงวันที่ 25 ธันวาคม 2569) จากมากไปน้อย</strong>
        </div>

        <div class="filter-bar">
          <input type="search" id="resSearch" placeholder="ค้นหาด้วยรหัสใบสมัคร, ชื่อ-สกุล หรือสถานศึกษา...">
          <select id="resAwardFilter">
            <option value="ALL">ทุกประเภทรางวัล (5 ประเภท)</option>
            ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.name)}</option>`).join('')}
          </select>
          <select id="resAgencyFilter">
            <option value="ALL">ทุกหน่วยงาน (16 หน่วยงาน)</option>
            ${D.AGENCIES.map(ag => `<option value="${esc(ag)}">${esc(ag)}</option>`).join('')}
          </select>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:62px;">ลำดับ</th>
                <th>รหัสใบสมัคร</th>
                <th>ประเภทรางวัล</th>
                <th>ชื่อ–สกุล / ตำแหน่ง</th>
                <th>สถานศึกษา / หน่วยงานต้นสังกัด</th>
                <th>อายุงาน (ถึง 25 ธ.ค. 69)</th>
                <th>ผู้ลงนามเกียรติบัตร</th>
                <th>สถานะตอบรับ</th>
              </tr>
            </thead>
            <tbody id="resTableBody"></tbody>
          </table>
        </div>
        ${res.announcementNote ? `<p style="margin:14px 0 0; font-size:0.86rem; color:var(--ink-muted);">หมายเหตุ: ${esc(res.announcementNote)}</p>` : ''}
      </div>
    `;

    const renderTable = () => {
      const q = (body.querySelector('#resSearch').value || '').trim().toLowerCase();
      const aw = body.querySelector('#resAwardFilter').value;
      const ag = body.querySelector('#resAgencyFilter').value;
      const filtered = winners.filter(w => {
        if (aw !== 'ALL' && w.awardCode !== aw) return false;
        if (ag !== 'ALL' && w.agency !== ag) return false;
        if (q) {
          const hay = `${w.appCode} ${w.fullName} ${w.schoolOrOrg} ${w.position} ${w.agency}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const tbody = body.querySelector('#resTableBody');
      if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:28px; color:var(--ink-muted);">ไม่พบรายชื่อตามเงื่อนไขที่ค้นหา</td></tr>';
        return;
      }

      const rankCounters = {};
      tbody.innerHTML = filtered.map(w => {
        rankCounters[w.awardCode] = (rankCounters[w.awardCode] || 0) + 1;
        const seqNo = rankCounters[w.awardCode];
        const awInfo = D.getAwardByCode(w.awardCode);
        const attendBadge = awInfo.attendanceRule === 'self_only'
          ? '<div style="margin-top:4px;"><span class="badge badge-gold">มารับด้วยตนเองเท่านั้น</span></div>'
          : (awInfo.attendanceRule === 'self_or_nominator'
              ? '<div style="margin-top:4px;"><span class="badge badge-purple">ผู้รับรางวัลหรือผู้เสนอชื่อมารับ</span></div>'
              : '<div style="margin-top:4px;"><span class="badge badge-indigo">รับเอง / รับที่ ศธจ. / จัดส่งไปรษณีย์</span></div>');
        return `
          <tr>
            <td class="tabular" style="font-weight:700; text-align:center; color:var(--purple-900);">${seqNo}</td>
            <td><span class="code-chip">${esc(w.appCode)}</span></td>
            <td>
              <strong><span class="nowrap">${esc(w.awardName)}</span></strong>
              ${w.originalAwardCode === 'PS' ? '<div style="margin-top:3px;"><span class="badge badge-amber">โอนสิทธิ์จากรางวัลอุบลคุรุคุณากรเพชรเสมา</span></div>' : ''}
              ${attendBadge}
            </td>
            <td>
              <strong>${esc(w.fullName)}</strong>
              <div style="font-size:0.83rem; color:var(--ink-muted);">${esc(w.position)} ${w.academicRank ? esc(w.academicRank) : ''}</div>
              <div style="font-size:0.79rem; color:var(--ink-muted);">${esc(w.personnelType || '')} ${w.subCategory ? '• ' + esc(w.subCategory) : ''}</div>
            </td>
            <td>
              <div>${esc(w.schoolOrOrg)}</div>
              <div style="font-size:0.81rem; color:var(--ink-muted);">${esc(w.agency)}</div>
            </td>
            <td class="tabular" style="font-size:0.86rem; white-space:nowrap;">${esc(w.serviceText || '-')}</td>
            <td style="font-size:0.84rem;">${esc(w.signer)}</td>
            <td>
              ${w.confirmed
                ? '<span class="badge badge-green">ตอบรับแล้ว</span>'
                : '<span class="badge badge-muted">รอตอบรับ</span>'}
            </td>
          </tr>
        `;
      }).join('');
    };

    renderTable();
    body.querySelector('#resSearch').addEventListener('input', renderTable);
    body.querySelector('#resAwardFilter').addEventListener('change', renderTable);
    body.querySelector('#resAgencyFilter').addEventListener('change', renderTable);
  }

  // ==========================================================================
  // 5. หน้าตอบรับการเข้ารับรางวัล (CONFIRM — ครบ 5 รางวัล + โล่พร้อมกล่อง 1,200 + รับที่ ศธจ. + โหมดแอดมินทดลองใช้)
  // ==========================================================================
  function renderConfirm(root, appState, params = {}) {
    clearCountdown();
    const settings = appState.bootstrap?.settings || {};
    const dateUnlocked = U.isAnnouncementDateReached(settings.announcementUnlockIso) && settings.announcementDateUnlocked !== false;
    const isGlobalConfirmReady = dateUnlocked && !!settings.announcementPublished && !!settings.confirmationOpen;
    const earlyAwards = (Array.isArray(settings.earlyConfirmAwards) ? settings.earlyConfirmAwards : ['RT', 'KN', 'PC', 'JR']).filter(x => x !== 'PS');
    const isEarlyOpen = !isGlobalConfirmReady && settings.earlyConfirmEnabled !== false && earlyAwards.length > 0;
    const isConfirmFormOpen = isGlobalConfirmReady || isEarlyOpen;
    const certEnabled = settings.certOptionEnabled === true;
    const feeItemsShort = certEnabled
      ? '<span class="nowrap">เกียรติบัตร 100 บาท</span> / <span class="nowrap">โล่รางวัล 1,000 บาท</span> / <span class="nowrap">โล่รางวัลพร้อมกล่อง 1,200 บาท</span>'
      : '<span class="nowrap">โล่รางวัล 1,000 บาท</span> / <span class="nowrap">โล่รางวัลพร้อมกล่อง 1,200 บาท</span>';
    const storedUser = window.ApiClient.getStoredUser ? window.ApiClient.getStoredUser() : null;
    const isAdminLoggedIn = !!(storedUser && storedUser.role === 'admin');
    const startPreview = isAdminLoggedIn && String(params.preview || '') === '1';
    const prefillCode = String(params.code || '').trim().toUpperCase();
    const confirmAnnDateText = settings.announcementDateText || 'ภายในวันจันทร์ที่ 4 มกราคม 2570';

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตอบรับการเข้ารับรางวัล (งานวันครู ครั้งที่ 71 พ.ศ. 2570)</h1>
          <p>${isEarlyOpen ? `เปิดรอบตอบรับล่วงหน้า 4 รางวัลที่ผ่านตรวจสอบเอกสารแล้ว (ยกเว้นรางวัลอุบลคุรุคุณากรเพชรเสมา ล็อกไว้จนถึงกำหนดประกาศผล ${esc(confirmAnnDateText)})` : 'สงวนสิทธิ์เฉพาะผู้ที่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการและมีรายชื่อในประกาศผลเท่านั้น'} • พิธีมอบรางวัล<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></p>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          ${!isConfirmFormOpen ? `
            <div class="panel" style="max-width:900px; margin:0 auto;">
              <div class="notice gold">
                ${U.icon('lock', 20)}
                <div>
                  <strong>ระบบตอบรับการเข้ารับรางวัลจะเปิดใช้งานพร้อมการประกาศผล (${esc(confirmAnnDateText)})</strong><br>
                  สงวนสิทธิ์เฉพาะผู้ที่ผ่านการคัดเลือกและมีรายชื่อในประกาศผลอย่างเป็นทางการเท่านั้น
                </div>
              </div>
              <div class="notice info" style="margin-bottom:20px;">
                ${U.icon('award', 18)}
                <div style="line-height:1.78;">
                  <strong>เงื่อนไขการรับรางวัลและอัตราค่าจัดทำ (<span class="nowrap">งานวันครู ครั้งที่ 71</span> • <span class="nowrap">16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span>):</strong>
                  <ul style="margin:6px 0 0; padding-left:18px; display:flex; flex-direction:column; gap:5px;">
                    <li><strong><span class="nowrap">รางวัลอุบลคุรุคุณากรเพชรเสมา</span></strong> และ <strong><span class="nowrap">รางวัลอุบลเสมาจริยากร</span>:</strong> ต้อง<span class="nowrap">เข้ารับรางวัลด้วยตนเองเท่านั้น</span> (เลือกได้: ${feeItemsShort})</li>
                    <li><strong><span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span>:</strong> ผู้ได้รับรางวัลหรือผู้ที่เสนอชื่อต้อง<span class="nowrap">เข้ารับรางวัลด้วยตนเอง</span> (${feeItemsShort})</li>
                    <li><strong><span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span></strong> และ <strong><span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>:</strong> เลือกได้ 3 ช่องทาง คือ <span class="nowrap">(1) เข้ารับด้วยตนเองในงานวันครู ครั้งที่ 71</span> <span class="nowrap">(2) รับรางวัลที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span> หรือ <span class="nowrap">(3) จัดส่งทางไปรษณีย์</span> (<span class="nowrap">+ ค่าจัดส่ง 100 บาท</span>) พร้อมเลือก ${feeItemsShort}</li>
                    <li><strong>การชำระเงิน:</strong> ระบบคำนวณยอดอัตโนมัติ พร้อมแสดง <span class="nowrap">QR Code พร้อมเพย์</span> และช่อง<span class="nowrap">อัปโหลดสลิป</span>ในหน้านี้ทันทีเมื่อเปิดระบบ</li>
                  </ul>
                </div>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                <a href="#results" class="btn btn-primary" data-route="results">ตรวจสอบประกาศผลรางวัล</a>
                <a href="#status" class="btn btn-secondary" data-route="status">ตรวจสอบสถานะ / การ์ดผลประเมิน</a>
                ${isAdminLoggedIn ? `<button type="button" class="btn btn-gold" id="btnOpenAdminConfirmPreview">${U.icon('eye', 16)} ทดลองใช้งานแบบตอบรับ (สำหรับแอดมิน — ครบ 5 รางวัล)</button>` : ''}
              </div>
              <div id="adminConfirmPreviewHost" style="margin-top:24px;"></div>
            </div>
          ` : `
            <div class="panel" style="max-width:900px; margin:0 auto;">
              ${isEarlyOpen ? `
                <div class="notice ok" style="margin-bottom:14px;">
                  ${U.icon('checkCircle', 20)}
                  <div style="line-height:1.7;">
                    <strong>เปิดตอบรับการเข้ารับรางวัลล่วงหน้าแล้ววันนี้! (4 รางวัลที่เจ้าหน้าที่ตรวจสอบเอกสารผ่านแล้ว)</strong><br>
                    • <strong>รางวัลที่เปิดตอบรับล่วงหน้า:</strong> <span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span>, <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>, <span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span> และ <span class="nowrap">รางวัลอุบลเสมาจริยากร</span><br>
                    • <strong>รายการที่เปิดสั่งจอง:</strong> ${certEnabled ? 'เกียรติบัตร (100 บาท) / โล่รางวัล (1,000 บาท) / โล่รางวัลพร้อมกล่อง (1,200 บาท)' : '<strong>โล่รางวัล (1,000 บาท)</strong> และ <strong>โล่รางวัลพร้อมกล่อง (1,200 บาท)</strong> เท่านั้น'}<br>
                    • <em>หมายเหตุ:</em> <strong>รางวัลอุบลคุรุคุณากรเพชรเสมา</strong> ล็อกไว้จนถึงวันประกาศผลอย่างเป็นทางการ (<strong>${esc(confirmAnnDateText)}</strong> — กรณีไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ สำนักงานศึกษาธิการจังหวัดอุบลราชธานีคืนค่าใช้จ่ายเต็มจำนวน 100%)
                  </div>
                </div>
              ` : ''}
              <div class="panel-head">
                <h2>${U.icon('shield', 20)} ${isEarlyOpen ? 'ยืนยันตัวตนเพื่อทำแบบตอบรับล่วงหน้า (กรอกแค่เลข 13 หลักก็เข้าได้ทันที)' : 'ยืนยันตัวตนผู้มีรายชื่อในประกาศผล'}</h2>
                ${isAdminLoggedIn ? `<button type="button" class="btn btn-secondary btn-sm" id="btnOpenAdminConfirmPreview">${U.icon('eye', 15)} ทดลองใช้งาน (โหมดแอดมิน)</button>` : ''}
              </div>
              <form id="verifyWinnerForm" class="form-grid" style="align-items:end;">
                <div class="field">
                  <label for="cnfCitizenId">เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit <span class="req">*</span></label>
                  <input type="text" id="cnfCitizenId" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                  <span class="field-hint">กรอกเลข ปชช. 13 หลัก หรือเลข Work Permit (ครูต่างชาติ) เพื่อดึงข้อมูลใบสมัครอัตโนมัติ</span>
                </div>
                <div class="field">
                  <label for="cnfAppCode">รหัสใบสมัคร <span style="font-weight:400; color:var(--ink-muted);">(ถ้าจำไม่ได้เว้นว่างได้)</span></label>
                  <input type="text" id="cnfAppCode" value="${esc(prefillCode)}" placeholder="เว้นว่างได้ หรือกรอกเช่น UBN69-RT-0001">
                  <span class="field-hint">หากจำรหัสใบสมัครไม่ได้ ไม่ต้องกรอกช่องนี้ ระบบค้นหาจากเลข 13 หลักให้ทันที</span>
                </div>
                <div class="field full">
                  <button type="submit" class="btn btn-primary">${U.icon('checkCircle', 17)} ตรวจสอบสิทธิ์และเปิดแบบตอบรับการเข้ารับรางวัล</button>
                  ${window.ApiClient.isDemoMode() ? '<span class="field-hint">ข้อมูลทดสอบใน Demo: เลข ปชช. <strong>1349900234567</strong> (ราชธานี), <strong>1340100345676</strong> (คุณูปการ), <strong>3340500456781</strong> (ปูชนียกร) • เพชรเสมา <strong>1100800123457</strong> จะถูกล็อก</span>' : ''}
                </div>
              </form>
              <div id="confirmFormHost" style="margin-top:24px;"></div>
              <div id="adminConfirmPreviewHost" style="margin-top:24px;"></div>
            </div>
          `}
        </div>
      </section>
    `;

    const launchAdminPreview = () => {
      const pHost = root.querySelector('#adminConfirmPreviewHost');
      if (!pHost) return;
      renderAdminConfirmPreviewMode(pHost, settings);
      pHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    root.querySelector('#btnOpenAdminConfirmPreview')?.addEventListener('click', launchAdminPreview);
    if (startPreview) launchAdminPreview();

    const cnfIdInput = root.querySelector('#cnfCitizenId');
    cnfIdInput?.addEventListener('input', () => {
      if (!/[a-zA-Z]/.test(cnfIdInput.value)) cnfIdInput.value = U.formatCitizenId(cnfIdInput.value);
    });

    const verifyForm = root.querySelector('#verifyWinnerForm');
    const host = root.querySelector('#confirmFormHost');
    verifyForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const appCode = (root.querySelector('#cnfAppCode')?.value || '').trim().toUpperCase();
      const citizenId = U.normalizeIdentityId(root.querySelector('#cnfCitizenId')?.value || '');
      if (!U.isValidApplicantId(citizenId, true)) {
        host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit (ครูต่างชาติ) ให้ครบถ้วนครับ</div></div>`;
        return;
      }
      host.innerHTML = '<div class="loading-shell" style="padding:28px 0;"><div class="spinner"></div><p>กำลังตรวจสอบสิทธิ์กับฐานข้อมูล...</p></div>';

      const res = await window.ApiClient.call('verifyWinnerForConfirmation', { appCode, citizenId });
      if (!res.ok) {
        host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(res.error)}</div></div>`;
        return;
      }

      const defaultFeeCfg = {
        certOptionEnabled: settings.certOptionEnabled === true,
        certFee: Number(settings.certFeeAmount) > 0 ? Number(settings.certFeeAmount) : 100,
        plaqueFee: Number(settings.plaqueFeeAmount) > 0 ? Number(settings.plaqueFeeAmount) : 1000,
        plaqueBoxFee: Number(settings.plaqueBoxFeeAmount) > 0 ? Number(settings.plaqueBoxFeeAmount) : 1200,
        shippingFee: Number(settings.shippingFeeAmount) > 0 ? Number(settings.shippingFeeAmount) : 100,
        allowShipping: (res.winner.awardCode === 'RT' || res.winner.awardCode === 'KN')
      };
      renderWinnerConfirmationForm(host, res.winner, Object.assign(defaultFeeCfg, res.feeConfig || {}), res.existingConfirmation, citizenId, false);
    });
  }

  function renderAdminConfirmPreviewMode(container, settings) {
    container.innerHTML = `
      <div style="border:2px dashed var(--purple-800); border-radius:var(--radius-md); padding:18px 20px; background:#FAF8FE;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
          <div>
            <span class="badge badge-purple">โหมดแอดมินทดลองใช้งาน (Preview Mode — ไม่บันทึกลง Google Sheet จริง)</span>
            <h3 style="margin:6px 0 2px; color:var(--purple-950);">ทดลองใช้งานแบบตอบรับการเข้ารับรางวัล (จำลองครบทั้ง 5 รางวัล)</h3>
            <div style="font-size:0.84rem; color:var(--ink-muted);">เลือกเปลี่ยนประเภทรางวัลด้านล่าง เพื่อตรวจสอบเงื่อนไขแต่ละรางวัล ระบบคำนวณค่าใช้จ่าย QR พร้อมเพย์ และหน้าใบยืนยันได้ทันที</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnCloseAdminPreview">ปิดโหมดทดลอง</button>
        </div>
        <div class="field" style="max-width:460px; margin-bottom:16px;">
          <label for="previewAwardSelect" style="font-weight:700; color:var(--purple-950);">เลือกประเภทรางวัลที่ต้องการจำลองทดสอบ:</label>
          <select id="previewAwardSelect" style="font-family:var(--font-main); padding:9px 12px; border:1.5px solid var(--purple-800); border-radius:8px; background:#FFFFFF; font-weight:600;">
            ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.name)}</option>`).join('')}
          </select>
        </div>
        <div id="previewConfirmInnerHost" style="background:#FFFFFF; border-radius:var(--radius-md); padding:16px 20px; border:1px solid var(--border-hairline);"></div>
      </div>
    `;

    const paintAward = (awardCode) => {
      const aw = D.getAwardByCode(awardCode);
      const inner = container.querySelector('#previewConfirmInnerHost');
      const mockWinner = {
        appCode: `UBN69-${aw.code}-TEST`,
        awardCode: aw.code,
        awardName: aw.name,
        fullName: 'นายตัวอย่าง ทดสอบระบบ',
        position: 'ครูชำนาญการพิเศษ',
        schoolOrOrg: 'โรงเรียนตัวอย่างอุบลราชธานี',
        agency: 'สพป.อุบลราชธานี เขต 1',
        phone: '081-234-5678',
        nominatorName: aw.code === 'PC' ? 'นางสมหญิง ผู้เสนอชื่อ' : '',
        nominatorPhone: aw.code === 'PC' ? '089-876-5432' : '',
        signer: aw.signer,
        attendanceRule: aw.attendanceRule,
        allowShipping: aw.code === 'RT' || aw.code === 'KN'
      };
      const feeCfg = {
        certOptionEnabled: settings.certOptionEnabled === true,
        certFee: Number(settings.certFeeAmount) > 0 ? Number(settings.certFeeAmount) : 100,
        plaqueFee: Number(settings.plaqueFeeAmount) > 0 ? Number(settings.plaqueFeeAmount) : 1000,
        plaqueBoxFee: Number(settings.plaqueBoxFeeAmount) > 0 ? Number(settings.plaqueBoxFeeAmount) : 1200,
        shippingFee: Number(settings.shippingFeeAmount) > 0 ? Number(settings.shippingFeeAmount) : 100,
        allowShipping: aw.code === 'RT' || aw.code === 'KN'
      };
      renderWinnerConfirmationForm(inner, mockWinner, feeCfg, null, '1100800123457', true);
    };

    container.querySelector('#btnCloseAdminPreview')?.addEventListener('click', () => { container.innerHTML = ''; });
    const sel = container.querySelector('#previewAwardSelect');
    sel?.addEventListener('change', () => paintAward(sel.value));
    paintAward('RT');
    if (sel) sel.value = 'RT';
  }

  function renderWinnerConfirmationForm(host, winner, feeCfg, existing, citizenId, isPreview = false) {
    const code = winner.awardCode;
    const allowMultiChannel = code === 'RT' || code === 'KN';
    const isPC = code === 'PC';
    const isSelfOnly = code === 'PS' || code === 'JR';

    const certEnabled = !!feeCfg.certOptionEnabled;
    const certFeeVal = Number(feeCfg.certFee) > 0 ? Number(feeCfg.certFee) : 100;
    const plaqueFeeVal = Number(feeCfg.plaqueFee) > 0 ? Number(feeCfg.plaqueFee) : 1000;
    const plaqueBoxFeeVal = Number(feeCfg.plaqueBoxFee) > 0 ? Number(feeCfg.plaqueBoxFee) : 1200;
    const shippingFeeVal = Number(feeCfg.shippingFee) > 0 ? Number(feeCfg.shippingFee) : 100;

    const prevAtt = existing?.attendanceType || 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)';
    const normAtt = (prevAtt === 'มารับด้วยตนเอง' || prevAtt === 'ประสงค์เข้ารับรางวัลด้วยตนเอง')
      ? 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)'
      : prevAtt;
    const prevWantCert = certEnabled && (existing ? String(existing.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') : true);
    const prevWantPlaque = existing ? String(existing.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') : false;
    const prevWantPlaqueBox = existing ? String(existing.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') : false;

    let attendanceOptionsHtml = '';
    if (isSelfOnly) {
      attendanceOptionsHtml = `
        <div class="notice gold" style="margin-bottom:10px;">
          ${U.icon('alertCircle', 18)}
          <div><strong>ข้อกำหนดตามประกาศและผู้จัดงาน:</strong> ผู้ได้รับ<strong>${esc(winner.awardName)}</strong> <strong>ต้องเข้ารับรางวัลด้วยตนเองเท่านั้น</strong> ในงานวันครู ครั้งที่ 71 (ไม่สามารถรับที่ ศธจ. จัดส่งทางไปรษณีย์ หรือมอบผู้อื่นรับแทนได้)</div>
        </div>
        <label class="check-box-row" style="background:var(--purple-50); border-color:var(--purple-600);">
          <input type="radio" name="attendanceType" value="ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)" checked>
          <span><strong>ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span>)</span>
        </label>
      `;
    } else if (isPC) {
      const isNomChecked = normAtt.includes('ผู้ที่เสนอชื่อ');
      attendanceOptionsHtml = `
        <div class="notice info" style="margin-bottom:10px;">
          ${U.icon('alertCircle', 18)}
          <div><strong>ข้อกำหนดรางวัลอุบลเสมาปูชนียกร:</strong> ผู้ได้รับรางวัลหรือผู้ที่เสนอชื่อจะต้องเข้ารับรางวัลด้วยตนเองในงานวันครู ครั้งที่ 71</div>
        </div>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)" ${!isNomChecked ? 'checked' : ''}>
          <span><strong>ผู้ได้รับรางวัลเข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ผู้ที่เสนอชื่อเข้ารับรางวัลแทนด้วยตนเอง (งานวันครู ครั้งที่ 71)" ${isNomChecked ? 'checked' : ''}>
          <span><strong>ผู้ที่เสนอชื่อเข้ารับรางวัลแทนด้วยตนเอง (งานวันครู ครั้งที่ 71)</strong></span>
        </label>
      `;
    } else {
      const isOfficeChecked = normAtt === 'ประสงค์รับรางวัลที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี';
      const isPostalChecked = normAtt === 'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์';
      attendanceOptionsHtml = `
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)" ${!isOfficeChecked && !isPostalChecked ? 'checked' : ''}>
          <span><strong>ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span>) — <em>ไม่มีค่าจัดส่ง</em></span>
        </label>
        <label class="check-box-row" style="background:var(--purple-50); border-color:var(--purple-100);">
          <input type="radio" name="attendanceType" value="ประสงค์รับรางวัลที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี" ${isOfficeChecked ? 'checked' : ''}>
          <span><strong>ประสงค์รับรางวัลที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</strong> — <em>ไม่มีค่าจัดส่ง (ติดต่อรับตามกำหนดการที่สำนักงานฯ)</em></span>
        </label>
        <label class="check-box-row" style="background:var(--info-bg); border-color:var(--info-border);">
          <input type="radio" name="attendanceType" value="ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์" ${isPostalChecked ? 'checked' : ''}>
          <span><strong>ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์</strong> — <em>ค่าจัดส่ง ${shippingFeeVal.toLocaleString()} บาท (กรุณากรอกที่อยู่และเบอร์โทรศัพท์ด้านล่าง)</em></span>
        </label>
      `;
    }

    const showProxyInit = isPC && normAtt.includes('ผู้ที่เสนอชื่อ');
    const showShipInit = allowMultiChannel && normAtt === 'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์';

    host.innerHTML = `
      <div style="border-top:2px solid var(--gold-500); padding-top:20px;">
        <div class="notice ${isPreview ? 'info' : 'ok'}">
          ${U.icon('award', 20)}
          <div>
            <strong>${isPreview ? '[จำลองทดสอบแอดมิน]' : (winner.isEarlyConfirm ? 'ตรวจสอบสิทธิ์รอบตอบรับล่วงหน้าผ่านเรียบร้อย!' : 'ตรวจสอบสิทธิ์ผ่านเรียบร้อย!')}</strong> ${esc(winner.awardName)}<br>
            รหัสใบสมัคร: <span class="code-chip">${esc(winner.appCode)}</span> • เกียรติบัตรลงนามโดย: ${esc(winner.signer)}
            ${winner.originalAwardName ? `<br><span class="badge badge-gold" style="margin-top:4px;">โอนสิทธิ์จาก ${esc(winner.originalAwardName)}</span>` : ''}
          </div>
        </div>

        ${winner.isEarlyConfirm ? `
          <div class="notice gold" style="margin-bottom:14px;">
            ${U.icon('shield', 18)}
            <div>
              <strong>หมายเหตุสำคัญ (รอบตอบรับล่วงหน้าก่อนประกาศผลอย่างเป็นทางการ ${esc(confirmAnnDateText)}):</strong>
              การตอบรับและชำระค่าจัดทำรางวัลนี้เปิดสำหรับ 4 รางวัลที่ผ่านตรวจสอบเอกสารแล้ว (<span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span>, <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>, <span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span> และ <span class="nowrap">รางวัลอุบลเสมาจริยากร</span>) เพื่อจัดเตรียมโล่รางวัลให้ทันพิธีมอบรางวัลในงานวันครู ครั้งที่ 71 ทั้งนี้ การตัดสินผลการคัดเลือกขึ้นอยู่กับคณะกรรมการเป็นที่สุด <strong>หากผู้สมัครไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ สำนักงานศึกษาธิการจังหวัดอุบลราชธานีจะดำเนินการคืนค่าใช้จ่ายเต็มจำนวน 100%</strong>
            </div>
          </div>
        ` : ''}

        ${existing ? `<div class="notice info">${U.icon('checkCircle', 18)}<div>ท่านได้บันทึกการตอบรับไว้แล้วเมื่อ ${U.formatThaiDateTime(existing.updatedAt)} (ยอดชำระ ${Number(existing.totalAmount || existing.plaqueAmount || 0).toLocaleString()} บาท) — สามารถตรวจสอบหรือแก้ไขข้อมูลแล้วกดบันทึกใหม่ได้</div></div>` : ''}

        <form id="winnerConfirmSubmitForm" novalidate>
          <h3 style="margin:12px 0 14px; color:var(--purple-950);">1. ตรวจสอบข้อมูลสำหรับพิมพ์บน${certEnabled ? 'เกียรติบัตร / โล่รางวัล' : 'โล่รางวัล'}</h3>
          <div class="form-grid" style="margin-bottom:20px;">
            <div class="field">
              <label for="wFullName">ชื่อ–สกุล (สำหรับพิมพ์ลง${certEnabled ? 'เกียรติบัตร/โล่รางวัล' : 'โล่รางวัล'}) <span class="req">*</span></label>
              <input type="text" id="wFullName" value="${esc(existing?.confirmedFullName || winner.fullName)}" required>
            </div>
            <div class="field">
              <label for="wPosition">ตำแหน่ง <span class="req">*</span></label>
              <input type="text" id="wPosition" value="${esc(existing?.confirmedPosition || winner.position)}" required>
            </div>
            <div class="field">
              <label for="wOrg">สถานศึกษา / หน่วยงาน <span class="req">*</span></label>
              <input type="text" id="wOrg" value="${esc(existing?.confirmedOrg || winner.schoolOrOrg)}" required>
            </div>
            <div class="field">
              <label for="wPhone">เบอร์โทรศัพท์ที่ติดต่อได้ <span class="req">*</span></label>
              <input type="tel" id="wPhone" value="${esc(existing?.phone || winner.phone)}" required>
            </div>
          </div>

          <h3 style="margin:18px 0 12px; color:var(--purple-950);">2. รูปแบบการรับรางวัล</h3>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:16px;">
            ${attendanceOptionsHtml}
          </div>

          <div id="proxyFields" class="form-grid ${showProxyInit ? '' : 'hidden'}" style="margin-bottom:18px;">
            <div class="field">
              <label for="proxyName">ชื่อ–สกุล ผู้ที่เสนอชื่อที่จะมารับแทน <span class="req">*</span></label>
              <input type="text" id="proxyName" value="${esc(existing?.proxyName || winner.nominatorName || '')}" placeholder="ระบุชื่อ–สกุลผู้เสนอชื่อ">
            </div>
            <div class="field">
              <label for="proxyPhone">เบอร์โทรศัพท์ผู้ที่เสนอชื่อ <span class="req">*</span></label>
              <input type="tel" id="proxyPhone" value="${esc(existing?.proxyPhone || winner.nominatorPhone || '')}" placeholder="08X-XXX-XXXX">
            </div>
          </div>

          <div id="shippingFields" class="${showShipInit ? '' : 'hidden'}" style="margin-bottom:18px; padding:16px; background:var(--info-bg); border:1.5px solid var(--info-border); border-radius:var(--radius-sm);">
            <div class="form-grid">
              <div class="field full">
                <label for="shippingAddress">ที่อยู่ในการจัดส่งทางไปรษณีย์ (ระบุชื่อผู้รับ บ้านเลขที่ หมู่ ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์) <span class="req">*</span></label>
                <textarea id="shippingAddress" rows="3" placeholder="เช่น นายสมชาย ใจดี โรงเรียน... เลขที่ ... หมู่ ... ต. ... อ. ... จ.อุบลราชธานี 34000">${esc(existing?.shippingAddress || '')}</textarea>
              </div>
              <div class="field">
                <label for="shippingPhone">เบอร์โทรศัพท์ที่ติดต่อได้สำหรับจัดส่งไปรษณีย์ <span class="req">*</span></label>
                <input type="tel" id="shippingPhone" value="${esc(existing?.shippingPhone || existing?.phone || winner.phone || '')}" placeholder="08X-XXX-XXXX">
                <span class="field-hint">สำหรับเจ้าหน้าที่ไปรษณีย์ติดต่อวันนำส่งพัสดุ</span>
              </div>
            </div>
          </div>

          <h3 style="margin:18px 0 8px; color:var(--purple-950);">3. ${certEnabled ? 'ตัวเลือกย่อยรายการรางวัลที่ประสงค์รับ (สามารถเลือกได้มากกว่า 1 ตัวเลือก)' : 'เลือกรายการโล่รางวัลที่ประสงค์รับ (เปิดรับเฉพาะประเภทโล่รางวัล / โล่รางวัลพร้อมกล่อง)'}</h3>
          <p style="margin:0 0 12px; font-size:0.86rem; color:var(--ink-muted);">${certEnabled ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ ระบบจะคำนวณยอดชำระทั้งหมดให้อัตโนมัติ' : 'กรุณาติ๊กเลือก โล่รางวัล (1,000 บาท) หรือ โล่รางวัลพร้อมกล่อง (1,200 บาท) อย่างน้อย 1 รายการ ระบบจะคำนวณยอดชำระทั้งหมดให้อัตโนมัติ'}</p>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:20px;">
            ${certEnabled ? `
              <label class="check-box-row" style="background:#FFFFFF;">
                <input type="checkbox" id="chkWantCert" ${prevWantCert ? 'checked' : ''}>
                <span><strong>ประสงค์รับเกียรติบัตร</strong> — ค่าใช้จ่าย <strong class="tabular" style="color:var(--purple-900);">${certFeeVal.toLocaleString()} บาท</strong></span>
              </label>
            ` : ''}
            <label class="check-box-row" style="background:var(--gold-50); border-color:var(--gold-400);">
              <input type="checkbox" id="chkWantPlaque" ${prevWantPlaque ? 'checked' : ''}>
              <span><strong>ประสงค์รับโล่รางวัล</strong> — ค่าใช้จ่าย <strong class="tabular" style="color:var(--purple-900);">${plaqueFeeVal.toLocaleString()} บาท</strong></span>
            </label>
            <label class="check-box-row" style="background:#FFF8E7; border-color:var(--gold-500);">
              <input type="checkbox" id="chkWantPlaqueBox" ${prevWantPlaqueBox ? 'checked' : ''}>
              <span><strong>ประสงค์รับโล่รางวัลพร้อมกล่อง</strong> — ค่าใช้จ่าย <strong class="tabular" style="color:var(--purple-900);">${plaqueBoxFeeVal.toLocaleString()} บาท</strong></span>
            </label>
          </div>

          <!-- ส่วนสรุปยอดเงินอัตโนมัติ + QR Code พร้อมเพย์ + อัปโหลดสลิป -->
          <h3 style="margin:18px 0 12px; color:var(--purple-950);">4. สรุปค่าใช้จ่าย ชำระเงินผ่าน QR Code พร้อมเพย์ และอัปโหลดสลิป</h3>
          <div class="payment-calc-grid">
            <div class="payment-qr-card">
              <div style="font-size:0.84rem; font-weight:700; color:var(--purple-950); margin-bottom:8px;">สแกน QR Code พร้อมเพย์เพื่อชำระเงิน</div>
              <a href="assets/payment-qr.jpg" target="_blank" rel="noopener" title="คลิกเพื่อเปิดภาพ QR ขนาดเต็ม">
                <img src="assets/payment-qr.jpg" alt="QR Code พร้อมเพย์ นางสาว ตรงกมล บุตรโท" class="payment-qr-img">
              </a>
              <div style="margin-top:8px; font-size:0.85rem; color:var(--ink-secondary); line-height:1.5;">
                <strong>ชื่อบัญชี: นางสาว ตรงกมล บุตรโท</strong><br>
                พร้อมเพย์: xxx-xxx-6354 • บัญชี 0200xxxx9757
              </div>
              <a href="assets/payment-qr.jpg" download="QR_PromptPay_Award2569.jpg" class="btn btn-secondary btn-sm" style="margin-top:8px;">
                ${U.icon('download', 14)} บันทึกภาพ QR Code
              </a>
            </div>

            <div class="payment-summary-card">
              <div style="font-weight:700; color:var(--purple-950); margin-bottom:10px; font-size:0.96rem;">สรุปรายการค่าใช้จ่ายอัตโนมัติ</div>
              <div id="feeBreakdownList" class="fee-breakdown"></div>
              <div class="fee-total-bar">
                <span>รวมยอดที่ต้องชำระทั้งสิ้น</span>
                <strong id="feeTotalDisplay" class="tabular">0 บาท</strong>
              </div>

              <div class="field" style="margin-top:14px;">
                <label for="payerType">ผู้รับผิดชอบค่าใช้จ่าย</label>
                <select id="payerType">
                  <option value="ผู้ได้รับรางวัล" ${existing?.payerType === 'ผู้ได้รับรางวัล' ? 'selected' : ''}>ผู้ได้รับรางวัล</option>
                  <option value="หน่วยงานต้นสังกัด" ${existing?.payerType === 'หน่วยงานต้นสังกัด' ? 'selected' : ''}>หน่วยงานต้นสังกัด / สถานศึกษา</option>
                </select>
              </div>

              <div class="field" style="margin-top:12px;">
                <label for="slipFile">อัปโหลดสลิปหลักฐานการชำระเงิน (JPG / PNG / PDF) <span class="req">${isPreview ? '(โหมดทดลอง — ไม่บังคับแนบ)' : (existing?.slipUrl ? '(แนบเดิมไว้แล้ว — เลือกใหม่หากต้องการเปลี่ยน)' : '*')}</span></label>
                <input type="file" id="slipFile" accept=".jpg,.jpeg,.png,.pdf" style="font-family:var(--font-main);">
                ${existing?.slipUrl ? `<span class="field-hint"><a href="${esc(existing.slipUrl)}" target="_blank" rel="noopener" style="color:var(--purple-800); font-weight:700;">ดูสลิปเดิมที่อัปโหลดไว้แล้ว ↗</a></span>` : '<span class="field-hint">กรุณาโอนเงินตามยอดรวมด้านบน แล้วแนบภาพสลิปให้เห็นยอดเงินและวันเวลาชัดเจน</span>'}
                <div id="slipPreviewWrap" style="margin-top:8px;"></div>
              </div>
            </div>
          </div>

          <div class="field full" style="margin:18px 0 20px;">
            <label for="wNote">หมายเหตุเพิ่มเติม (ถ้ามี)</label>
            <input type="text" id="wNote" value="${esc(existing?.note || '')}" placeholder="เช่น ข้อมูลเพิ่มเติมสำหรับวันงานหรือการจัดส่ง">
          </div>

          <div id="confirmUploadProgress" class="upload-progress hidden" style="margin-bottom:16px;">
            <strong id="confirmProgLabel">กำลังบันทึกแบบตอบรับและอัปโหลดสลิป...</strong>
            <div class="progress-track"><div class="progress-fill" id="confirmProgBar"></div></div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-gold" id="btnSaveConfirm">${U.icon('checkCircle', 18)} ${isPreview ? 'ทดสอบจำลองการกดยืนยันแบบตอบรับ (ไม่บันทึกจริง)' : 'ยืนยันการตอบรับและส่งสลิปการชำระเงิน'}</button>
          </div>
        </form>
      </div>
    `;

    const calcAndRenderFees = () => {
      const att = host.querySelector('input[name="attendanceType"]:checked')?.value || 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)';
      const isPostal = allowMultiChannel && att === 'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์';
      const isNom = isPC && att.includes('ผู้ที่เสนอชื่อ');
      host.querySelector('#proxyFields')?.classList.toggle('hidden', !isNom);
      host.querySelector('#shippingFields')?.classList.toggle('hidden', !isPostal);

      const wantCert = certEnabled && !!host.querySelector('#chkWantCert')?.checked;
      const wantPlaque = !!host.querySelector('#chkWantPlaque')?.checked;
      const wantPlaqueBox = !!host.querySelector('#chkWantPlaqueBox')?.checked;
      const cFee = wantCert ? certFeeVal : 0;
      const pFee = wantPlaque ? plaqueFeeVal : 0;
      const pbFee = wantPlaqueBox ? plaqueBoxFeeVal : 0;
      const sFee = isPostal ? shippingFeeVal : 0;
      const total = cFee + pFee + pbFee + sFee;

      const listEl = host.querySelector('#feeBreakdownList');
      const totalEl = host.querySelector('#feeTotalDisplay');
      const lines = [];
      if (wantCert) lines.push(`<div class="fee-line"><span>เกียรติบัตร</span><strong class="tabular">${cFee.toLocaleString()} บาท</strong></div>`);
      if (wantPlaque) lines.push(`<div class="fee-line"><span>โล่รางวัล</span><strong class="tabular">${pFee.toLocaleString()} บาท</strong></div>`);
      if (wantPlaqueBox) lines.push(`<div class="fee-line"><span>โล่รางวัลพร้อมกล่อง</span><strong class="tabular">${pbFee.toLocaleString()} บาท</strong></div>`);
      if (isPostal) lines.push(`<div class="fee-line"><span>ค่าจัดส่งทางไปรษณีย์</span><strong class="tabular">${sFee.toLocaleString()} บาท</strong></div>`);
      if (!lines.length) lines.push(`<div class="fee-line" style="color:var(--err-ink);"><span>${certEnabled ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง)' : 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (โล่รางวัล 1,000 บาท หรือ โล่รางวัลพร้อมกล่อง 1,200 บาท)'}</span><strong>-</strong></div>`);
      if (listEl) listEl.innerHTML = lines.join('');
      if (totalEl) totalEl.textContent = `${total.toLocaleString()} บาท`;
      return { att, isPostal, isNom, wantCert, wantPlaque, wantPlaqueBox, cFee, pFee, pbFee, sFee, total };
    };

    host.querySelectorAll('input[name="attendanceType"]').forEach(r => r.addEventListener('change', calcAndRenderFees));
    host.querySelector('#chkWantCert')?.addEventListener('change', calcAndRenderFees);
    host.querySelector('#chkWantPlaque')?.addEventListener('change', calcAndRenderFees);
    host.querySelector('#chkWantPlaqueBox')?.addEventListener('change', calcAndRenderFees);
    calcAndRenderFees();

    host.querySelector('#slipFile')?.addEventListener('change', (ev) => {
      const f = ev.target.files?.[0];
      const wrap = host.querySelector('#slipPreviewWrap');
      if (!wrap) return;
      if (!f) { wrap.innerHTML = ''; return; }
      if (f.type.startsWith('image/')) {
        wrap.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="ตัวอย่างสลิป" style="max-height:130px; border-radius:8px; border:1px solid var(--border-strong);">`;
      } else {
        wrap.innerHTML = `<span class="badge badge-green">เลือกไฟล์ PDF แล้ว: ${esc(f.name)}</span>`;
      }
    });

    host.querySelector('#winnerConfirmSubmitForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const state = calcAndRenderFees();
      const fullName = host.querySelector('#wFullName').value.trim();
      const pos = host.querySelector('#wPosition').value.trim();
      const org = host.querySelector('#wOrg').value.trim();
      const phone = host.querySelector('#wPhone').value.trim();
      const shipAddr = host.querySelector('#shippingAddress')?.value.trim() || '';
      const shipPhone = host.querySelector('#shippingPhone')?.value.trim() || '';
      const proxyName = host.querySelector('#proxyName')?.value.trim() || '';
      const proxyPhone = host.querySelector('#proxyPhone')?.value.trim() || '';
      const slipFile = host.querySelector('#slipFile')?.files?.[0];

      if (!fullName || !pos || !org || !phone) {
        window.App.toast('กรุณากรอกข้อมูลชื่อ-สกุล ตำแหน่ง สถานศึกษา และเบอร์โทรศัพท์ให้ครบถ้วน', 'err');
        return;
      }
      if (!state.wantCert && !state.wantPlaque && !state.wantPlaqueBox) {
        window.App.toast(certEnabled
          ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง)'
          : 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (โล่รางวัล 1,000 บาท หรือ โล่รางวัลพร้อมกล่อง 1,200 บาท)', 'err');
        return;
      }
      if (state.isNom && !proxyName) {
        window.App.toast('กรุณาระบุชื่อ–สกุล ของผู้ที่เสนอชื่อที่จะมารับรางวัลแทน', 'err');
        host.querySelector('#proxyName')?.focus();
        return;
      }
      if (state.isPostal && !shipAddr) {
        window.App.toast('กรุณากรอกที่อยู่สำหรับจัดส่งรางวัลทางไปรษณีย์พร้อมรหัสไปรษณีย์ให้ครบถ้วน', 'err');
        host.querySelector('#shippingAddress')?.focus();
        return;
      }
      if (state.isPostal && !shipPhone) {
        window.App.toast('กรุณากรอกเบอร์โทรศัพท์ที่ติดต่อได้สำหรับจัดส่งรางวัลทางไปรษณีย์', 'err');
        host.querySelector('#shippingPhone')?.focus();
        return;
      }
      if (!isPreview && !slipFile && !existing?.slipUrl) {
        window.App.toast('กรุณาแนบไฟล์สลิปหลักฐานการชำระเงินก่อนกดยืนยันการตอบรับครับ', 'err');
        host.querySelector('#slipFile')?.focus();
        return;
      }

      const renderReceipt = (c, finalSlipUrl) => {
        const itemsList = [
          state.wantCert ? `เกียรติบัตร (${state.cFee.toLocaleString()} บาท)` : '',
          state.wantPlaque ? `โล่รางวัล (${state.pFee.toLocaleString()} บาท)` : '',
          state.wantPlaqueBox ? `โล่รางวัลพร้อมกล่อง (${state.pbFee.toLocaleString()} บาท)` : '',
          state.isPostal ? `ค่าจัดส่งไปรษณีย์ (${state.sFee.toLocaleString()} บาท)` : ''
        ].filter(Boolean).join(' • ');

        host.innerHTML = `
          <div class="receipt-box" style="margin-top:10px;">
            <div class="notice ${isPreview ? 'info' : 'ok'}" style="margin-bottom:16px;">
              ${U.icon('checkCircle', 22)}
              <div>
                <strong>${isPreview ? '[ตัวอย่างใบยืนยันจากโหมดทดลอง — ไม่ได้บันทึกลง Google Sheet จริง]' : 'บันทึกแบบตอบรับการเข้ารับรางวัลและสลิปชำระเงินเรียบร้อยแล้ว'}</strong><br>
                ท่านสามารถพิมพ์หรือบันทึกหน้านี้ไว้เป็นหลักฐานได้ทันที
              </div>
            </div>
            <div class="table-wrap" style="margin-bottom:16px;">
              <table class="data-table">
                <tbody>
                  <tr><th style="width:36%;">รหัสใบสมัคร</th><td><span class="code-chip">${esc(winner.appCode)}</span></td></tr>
                  <tr><th>ประเภทรางวัล</th><td><strong>${esc(winner.awardName)}</strong></td></tr>
                  <tr><th>ชื่อ–สกุล บน${certEnabled ? 'เกียรติบัตร/โล่' : 'โล่รางวัล'}</th><td><strong>${esc(c.confirmedFullName)}</strong> (${esc(c.confirmedPosition)} • ${esc(c.confirmedOrg)})</td></tr>
                  <tr><th>รูปแบบการรับรางวัล</th><td><strong>${esc(c.attendanceType)}</strong>${c.proxyName ? ` (ผู้เสนอชื่อมารับแทน: ${esc(c.proxyName)})` : ''}</td></tr>
                  ${c.shippingAddress ? `<tr><th>ที่อยู่และเบอร์โทรจัดส่งไปรษณีย์</th><td>${esc(c.shippingAddress)}<br><strong>โทร. ${esc(U.formatThaiPhone(c.shippingPhone || c.phone))}</strong></td></tr>` : ''}
                  <tr><th>รายการที่เลือก</th><td>${esc(itemsList)}</td></tr>
                  <tr><th>ยอดชำระรวมทั้งสิ้น</th><td class="tabular"><strong style="font-size:1.15rem; color:var(--purple-900);">${Number(c.totalAmount || 0).toLocaleString()} บาท</strong></td></tr>
                  <tr><th>สลิปหลักฐานการโอนเงิน</th><td>${finalSlipUrl ? `<a href="${esc(finalSlipUrl)}" target="_blank" rel="noopener" style="color:var(--purple-800); font-weight:700;">แนบสลิปเรียบร้อยแล้ว (เปิดดู ↗)</a>` : (isPreview ? 'โหมดทดลอง (ไม่ได้อัปโหลดเข้า Drive)' : 'บันทึกในระบบแล้ว')}</td></tr>
                </tbody>
              </table>
            </div>
            <div class="no-print" style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
              ${isPreview ? `<button type="button" class="btn btn-primary" id="btnRetryPreviewForm">กลับไปลองเลือกตัวเลือกอื่นอีกครั้ง</button>` : `
                <button type="button" class="btn btn-gold" onclick="window.print()">${U.icon('printer', 16)} พิมพ์ใบยืนยันการตอบรับ</button>
                <a href="#survey" class="btn btn-primary" data-route="survey">${U.icon('star', 16)} ร่วมประเมินความพึงพอใจระบบ</a>
                <a href="#results" class="btn btn-secondary" data-route="results">กลับไปหน้าประกาศผล</a>
              `}
            </div>
          </div>
        `;
        host.querySelector('#btnRetryPreviewForm')?.addEventListener('click', () => {
          renderWinnerConfirmationForm(host, winner, feeCfg, existing, citizenId, true);
        });
      };

      // หากเป็นโหมดแอดมินทดลองใช้ ให้แสดงผลลัพธ์จำลองทันทีโดยไม่เขียนลง Google Sheet จริง!
      if (isPreview) {
        window.App.toast('จำลองการบันทึกแบบตอบรับสำเร็จ (ไม่ได้เขียนลงฐานข้อมูลจริง)', 'ok');
        renderReceipt({
          confirmedFullName: fullName, confirmedPosition: pos, confirmedOrg: org, phone,
          attendanceType: state.att, proxyName, proxyPhone,
          shippingAddress: state.isPostal ? shipAddr : '',
          shippingPhone: state.isPostal ? shipPhone : '',
          totalAmount: state.total
        }, '');
        return;
      }

      const btn = host.querySelector('#btnSaveConfirm');
      const progWrap = host.querySelector('#confirmUploadProgress');
      const progBar = host.querySelector('#confirmProgBar');
      const progLabel = host.querySelector('#confirmProgLabel');
      btn.disabled = true;
      progWrap.classList.remove('hidden');
      progBar.style.width = '30%';
      progLabel.textContent = 'ขั้นตอนที่ 1/2: กำลังบันทึกแบบตอบรับและยอดค่าใช้จ่าย...';

      const res = await window.ApiClient.call('submitConfirmation', {
        appCode: winner.appCode,
        citizenId,
        confirmedFullName: fullName,
        confirmedPosition: pos,
        confirmedOrg: org,
        phone,
        attendanceType: state.att,
        proxyName,
        proxyPhone,
        shippingAddress: shipAddr,
        shippingPhone: shipPhone,
        wantCert: state.wantCert,
        wantPlaque: state.wantPlaque,
        wantPlaqueBox: state.wantPlaqueBox,
        payerType: host.querySelector('#payerType')?.value || 'ผู้ได้รับรางวัล',
        note: host.querySelector('#wNote').value.trim()
      });

      if (!res.ok) {
        window.App.toast(res.error || 'บันทึกการตอบรับไม่สำเร็จ', 'err');
        btn.disabled = false;
        progWrap.classList.add('hidden');
        return;
      }

      let finalSlipUrl = existing?.slipUrl || '';
      if (slipFile) {
        try {
          progBar.style.width = '68%';
          progLabel.textContent = 'ขั้นตอนที่ 2/2: กำลังอัปโหลดสลิปหลักฐานการชำระเงินเข้าสู่ Google Drive...';
          const prep = await U.prepareFileForUpload(slipFile, 'slip');
          const upRes = await window.ApiClient.call('uploadConfirmationSlip', {
            appCode: winner.appCode,
            citizenId,
            mimeType: prep.mimeType,
            base64Data: prep.base64Data
          });
          if (!upRes.ok) throw new Error(upRes.error || 'อัปโหลดสลิปไม่สำเร็จ');
          finalSlipUrl = upRes.slipUrl || '';
        } catch (err) {
          window.App.toast('บันทึกตอบรับแล้ว แต่อัปโหลดสลิปไม่สำเร็จ: ' + err.message + ' (กรุณากดแนบสลิปและส่งใหม่อีกครั้ง)', 'err');
          btn.disabled = false;
          progWrap.classList.add('hidden');
          return;
        }
      }

      progBar.style.width = '100%';
      window.App.toast('บันทึกการตอบรับและหลักฐานการชำระเงินเรียบร้อยแล้วครับ', 'ok');
      renderReceipt(res.confirmation, finalSlipUrl);
    });
  }

  // ==========================================================================
  // 6. หน้าประเมินความพึงพอใจในการใช้งานระบบ (SURVEY)
  // ==========================================================================
  function renderSurvey(root) {
    clearCountdown();
    const questions = [
      { key: 'q1_ease', label: '1. ความสะดวกและเข้าใจง่ายของขั้นตอนการคัดกรองและการกรอกใบสมัคร' },
      { key: 'q2_speed', label: '2. ความรวดเร็วในการโหลดหน้าเว็บ ความเสถียร และการอัปโหลดไฟล์เอกสาร' },
      { key: 'q3_clarity', label: '3. ความชัดเจนของหลักเกณฑ์ เงื่อนไข หมายเหตุ และการคำนวณอายุงานตามประกาศฯ' },
      { key: 'q4_design', label: '4. ความชัดเจนของระบบตรวจสอบสถานะ การแจ้งเตือน และการติดตามผลการพิจารณา' },
      { key: 'q5_overall', label: '5. ความพึงพอใจโดยรวมต่อระบบการคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569' }
    ];
    const scores = { q1_ease: 5, q2_speed: 5, q3_clarity: 5, q4_design: 5, q5_overall: 5 };

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>แบบประเมินความพึงพอใจในการใช้งานระบบ</h1>
          <p>ความคิดเห็นของท่านจะถูกนำไปปรับปรุงและพัฒนาคุณภาพการให้บริการดิจิทัลของสำนักงานศึกษาธิการจังหวัดอุบลราชธานี</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <form id="surveyForm" class="panel" style="max-width:820px; margin:0 auto;">
            <div class="form-grid" style="margin-bottom:20px;">
              <div class="field">
                <label for="srvRole">สถานภาพผู้ตอบแบบประเมิน <span class="req">*</span></label>
                <select id="srvRole" required>
                  <option value="ผู้สมัครรับรางวัล">ผู้สมัครเข้ารับการคัดเลือกรางวัล</option>
                  <option value="ผู้เสนอชื่อ (รางวัลปูชนียกร)">ผู้เสนอชื่อ (รางวัลอุบลเสมาปูชนียกร)</option>
                  <option value="ผู้ผ่านการคัดเลือก">ผู้ผ่านการคัดเลือกและตอบรับรางวัล</option>
                  <option value="กรรมการคัดเลือก">คณะกรรมการคัดเลือก</option>
                  <option value="เจ้าหน้าที่หน่วยงานทางการศึกษา">เจ้าหน้าที่หน่วยงานทางการศึกษา / สถานศึกษา</option>
                  <option value="บุคคลทั่วไป">บุคคลทั่วไป</option>
                </select>
              </div>
              <div class="field">
                <label for="srvAward">ประเภทรางวัลที่เกี่ยวข้อง</label>
                <select id="srvAward">
                  <option value="ALL">ภาพรวมทั้งระบบ</option>
                  ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.name)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="notice info" style="margin-bottom:10px;">
              ${U.icon('star', 18)}
              <div>ระดับความพึงพอใจ: <strong>5 = มากที่สุด</strong> | <strong>4 = มาก</strong> | <strong>3 = ปานกลาง</strong> | <strong>2 = น้อย</strong> | <strong>1 = น้อยที่สุด</strong></div>
            </div>

            ${questions.map(q => `
              <div class="rating-row">
                <span style="font-weight:500; max-width:52ch;">${esc(q.label)}</span>
                <div class="rating-options" data-rate-group="${q.key}">
                  ${[1, 2, 3, 4, 5].map(n => `
                    <button type="button" class="rate-btn ${n === 5 ? 'active' : ''}" data-key="${q.key}" data-val="${n}" aria-label="${n} คะแนน">${n}</button>
                  `).join('')}
                </div>
              </div>
            `).join('')}

            <div class="field full" style="margin-top:20px; margin-bottom:22px;">
              <label for="srvSuggestion">ข้อเสนอแนะเพิ่มเติมเพื่อการพัฒนาระบบ (ถ้ามี)</label>
              <textarea id="srvSuggestion" rows="3" placeholder="แสดงความคิดเห็นหรือข้อเสนอแนะเพิ่มเติม..."></textarea>
            </div>

            <div style="display:flex; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary" id="btnSubmitSurvey">${U.icon('checkCircle', 18)} ส่งแบบประเมินความพึงพอใจ</button>
            </div>
          </form>
        </div>
      </section>
    `;

    root.querySelectorAll('.rate-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-key');
        const v = Number(btn.getAttribute('data-val'));
        scores[k] = v;
        root.querySelectorAll(`[data-rate-group="${k}"] .rate-btn`).forEach(b => {
          b.classList.toggle('active', Number(b.getAttribute('data-val')) === v);
        });
      });
    });

    root.querySelector('#surveyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = root.querySelector('#btnSubmitSurvey');
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึก...';
      const res = await window.ApiClient.call('submitSatisfaction', {
        respondentRole: root.querySelector('#srvRole').value,
        awardCode: root.querySelector('#srvAward').value,
        ...scores,
        suggestion: root.querySelector('#srvSuggestion').value.trim()
      });
      if (!res.ok) {
        window.App.toast(res.error || 'บันทึกแบบประเมินไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.textContent = 'ส่งแบบประเมินความพึงพอใจ';
        return;
      }
      await window.App.refreshBootstrap();
      window.App.toast('ขอบพระคุณที่ร่วมประเมินความพึงพอใจค่ะ', 'ok');
      root.querySelector('#surveyForm').innerHTML = `
        <div style="text-align:center; padding:32px 16px;">
          <div style="color:var(--ok-ink); margin-bottom:10px;">${U.icon('checkCircle', 46)}</div>
          <h2 style="margin:0 0 8px; color:var(--purple-950);">บันทึกผลการประเมินเรียบร้อยแล้ว</h2>
          <p style="color:var(--ink-secondary); margin:0 0 22px;">คะแนนความพึงพอใจเฉลี่ยที่ท่านให้คือ <strong>${res.avgRating} / 5.00</strong> ขอขอบพระคุณสำหรับความคิดเห็นอันเป็นประโยชน์ค่ะ</p>
          <a href="#home" class="btn btn-primary" data-route="home">กลับสู่หน้าหลัก</a>
        </div>
      `;
    });
  }

  return {
    renderHome,
    patchHomeStats,
    renderApply,
    renderStatus,
    renderResults,
    renderConfirm,
    renderSurvey
  };
})();
