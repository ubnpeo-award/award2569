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
    const AUTO_MS = 6500;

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

  // เส้นขอบทรงเสมาของโล่รางวัลจริง (viewBox 0 0 693 919) สำหรับเอฟเฟกต์แสงสีทองวิ่งตามขอบโล่
  const PLAQUE_CONTOUR_SVG_D = 'M341.3,28.3 L350.5,44.3 L360.4,60.3 L373.5,74.1 L388.6,85.4 L405.0,94.7 L422.4,102.2 L439.6,109.7 L456.5,118.4 L472.5,128.4 L487.0,140.5 L498.8,155.2 L506.7,172.3 L516.6,186.6 L534.3,192.9 L550.4,202.7 L564.0,215.9 L575.1,231.1 L582.7,248.4 L586.5,266.9 L601.3,278.1 L616.1,289.8 L628.7,303.8 L638.7,319.9 L646.2,337.3 L651.7,355.3 L655.4,373.8 L657.0,392.7 L657.0,411.6 L656.1,430.5 L653.5,449.2 L649.5,467.6 L644.4,485.9 L638.0,503.6 L637.9,519.1 L655.3,525.9 L643.0,538.7 L630.8,553.1 L623.0,570.2 L617.0,588.1 L614.8,606.9 L614.0,625.7 L614.0,644.7 L613.2,663.5 L610.9,682.3 L606.9,700.7 L601.3,718.8 L594.5,736.5 L587.0,753.8 L578.8,770.9 L570.5,787.8 L563.3,805.2 L558.0,823.4 L554.4,841.9 L553.1,860.7 L569.1,866.0 L588.0,866.0 L585.6,866.0 L566.7,866.0 L547.7,866.0 L528.8,866.0 L510.0,866.0 L491.1,866.0 L472.1,866.0 L453.2,866.0 L434.3,866.0 L415.4,866.0 L396.5,866.0 L377.5,866.0 L358.6,866.0 L339.7,866.0 L320.8,866.0 L301.9,866.0 L283.0,866.0 L264.1,866.0 L245.2,866.0 L226.3,866.0 L207.3,866.0 L188.4,866.0 L169.5,866.0 L150.6,866.0 L131.7,866.0 L112.8,866.0 L93.8,866.0 L94.5,866.0 L113.4,866.0 L129.9,861.2 L128.6,842.4 L125.0,823.8 L119.5,805.8 L112.6,788.1 L104.4,771.1 L96.0,754.2 L88.5,736.9 L81.7,719.2 L76.2,701.1 L72.1,682.7 L69.6,664.0 L69.0,645.0 L69.0,626.2 L68.1,607.3 L65.9,588.5 L60.0,570.6 L52.3,553.4 L40.3,539.0 L27.5,526.1 L44.8,519.1 L45.0,503.9 L38.6,486.2 L33.4,468.0 L29.5,449.4 L26.8,430.7 L25.9,411.9 L26.0,393.0 L27.5,374.1 L31.1,355.6 L36.7,337.5 L44.1,320.2 L54.0,304.1 L66.5,289.9 L81.4,278.4 L96.3,267.2 L100.1,248.7 L107.6,231.4 L118.6,216.1 L132.2,202.9 L148.3,193.1 L166.0,186.6 L176.1,172.6 L183.9,155.4 L195.6,140.6 L210.0,128.5 L226.1,118.5 L242.9,109.8 L260.2,102.2 L277.5,94.6 L294.0,85.5 L309.3,74.3 L322.2,60.7 L332.4,44.7 Z';

  function startCountdownLoop(targetIso, containerId, mode = 'boxes', onExpire = null) {
    clearCountdown();
    let hadActiveTick = false;
    const tick = () => {
      const el = document.getElementById(containerId);
      if (!el) { clearCountdown(); return; }
      const cd = U.getCountdownParts(targetIso);
      const p = n => String(n).padStart(2, '0');
      if (cd.expired) {
        clearCountdown();
        if (hadActiveTick && typeof onExpire === 'function') {
          onExpire();
          return;
        }
        if (mode === 'hero-boxes') {
          el.innerHTML = `
            <div class="hero-cd-box"><strong>00</strong><span>วัน</span></div>
            <div class="hero-cd-box"><strong>00</strong><span>ชั่วโมง</span></div>
            <div class="hero-cd-box"><strong>00</strong><span>นาที</span></div>
            <div class="hero-cd-box"><strong>00</strong><span>วินาที</span></div>
          `;
        } else {
          el.innerHTML = mode === 'inline' ? 'ครบกำหนดเวลาแล้ว' : '<span class="badge badge-green">ถึงกำหนดเวลาแล้ว</span>';
        }
        return;
      }
      hadActiveTick = true;
      if (mode === 'inline') {
        el.textContent = `เหลือเวลาอีก ${cd.days} วัน ${p(cd.hours)}:${p(cd.minutes)}:${p(cd.seconds)} ชม.`;
      } else if (mode === 'hero-boxes') {
        el.innerHTML = `
          <div class="hero-cd-box"><strong class="tabular">${p(cd.days)}</strong><span>วัน</span></div>
          <div class="hero-cd-box"><strong class="tabular">${p(cd.hours)}</strong><span>ชั่วโมง</span></div>
          <div class="hero-cd-box"><strong class="tabular">${p(cd.minutes)}</strong><span>นาที</span></div>
          <div class="hero-cd-box"><strong class="tabular">${p(cd.seconds)}</strong><span>วินาที</span></div>
        `;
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
    const heroBannerMode = String(settings.heroBannerMode || 'auto').trim();
    const annUnlockIso = U.normalizeAnnouncementUnlockIso(settings.announcementUnlockIso);
    const annFlipIso = U.getAnnouncementHeroFlipIso(settings.announcementUnlockIso);
    const ceremonyIso = '2027-01-16T08:00:00+07:00';
    const annDateText = U.formatAnnouncementDateLabel(settings.announcementDateText);
    const annShortText = annDateText;
    const isResultsReady = settings.announcementPublished && U.isAnnouncementDateReached(annUnlockIso) && settings.announcementDateUnlocked !== false;
    const isAnnouncedHero = heroBannerMode === 'announced_fireworks' || (heroBannerMode === 'auto' && (isResultsReady || Date.now() >= new Date(annFlipIso).getTime()));
    const showClosedThankYou = !isAnnouncedHero && (heroBannerMode === 'closed_thanks' || (heroBannerMode !== 'extension' && deadlinePassed));
    const isExtendedOpen = !isAnnouncedHero && !showClosedThankYou && (heroBannerMode === 'extension' || (!deadlinePassed && (!!settings.applicationExtended || appCloseIso > '2026-12-25T23:59:59+07:00')));
    const earlyAwards = (Array.isArray(settings.earlyConfirmAwards) ? settings.earlyConfirmAwards : ['RT', 'KN', 'PC', 'JR']).filter(x => x !== 'PS');
    const isEarlyConfirmActive = !isResultsReady && !isAnnouncedHero && settings.earlyConfirmEnabled !== false && earlyAwards.length > 0;
    const pdfAnn = U.getOfficialFormPdf('ANNOUNCEMENT');
    const pdfExt = U.getOfficialFormPdf('EXTENSION');
    const pdfJR = U.getOfficialFormPdf('JR');
    const pdfPC = U.getOfficialFormPdf('PC');

    root.innerHTML = `
      <section class="hero-carousel hero-royal-showcase" id="homeHeroCarousel" role="region" aria-roledescription="carousel" aria-label="${isAnnouncedHero ? 'แบนเนอร์ประกาศรายชื่อผู้ผ่านการประเมินที่ได้รับคะแนน 95 คะแนนขึ้นไป และตัวอย่างโล่รางวัลเกียรติยศ ประจำปี 2569' : (showClosedThankYou ? 'แบนเนอร์ปิดรับสมัครอย่างเป็นทางการ ขอขอบพระคุณผู้สมัคร และตัวอย่างโล่รางวัลเกียรติยศ ประจำปี 2569' : 'แบนเนอร์ประกาศขยายระยะเวลารับสมัครและตัวอย่างโล่รางวัลเกียรติยศ ประจำปี 2569')}">
        <div class="hero-carousel-stage">
          <div class="hero-carousel-arrows">
            <button type="button" class="hero-arrow-btn" data-direction="previous" aria-label="ดูสไลด์ก่อนหน้า">${U.icon('chevronLeft', 20)}</button>
            <button type="button" class="hero-arrow-btn" data-direction="next" aria-label="ดูสไลด์ถัดไป">${U.icon('chevronRight', 20)}</button>
          </div>

          <div class="hero-carousel-track" tabindex="0" role="group" aria-label="สไลด์ประชาสัมพันธ์หลัก">
            <!-- สไลด์ที่ 1: แบนเนอร์เอกลักษณ์ ศธจ.อุบลราชธานี × วันครู ครั้งที่ 71 (สลับอัตโนมัติเวลา 00.00 น. วันที่ 1 ม.ค. 2570 เป็นแบนเนอร์ประกาศผลพร้อมพลุฉลอง) -->
            <div class="hero-slide hero-slide-ubon-ext ${isAnnouncedHero ? 'is-announced-fireworks' : (showClosedThankYou ? 'is-closed-thanks' : '')}" role="group" aria-roledescription="slide" aria-label="สไลด์ 1 จาก 2" data-slide-title="${isAnnouncedHero ? 'ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป' : (showClosedThankYou ? 'ปิดรับสมัครอย่างเป็นทางการ ขอขอบพระคุณผู้สมัครทุกท่าน' : 'ประกาศขยายเวลารับสมัครถึง 30 ธันวาคม 2569')}">
              <div class="hero-ubon-bg" aria-hidden="true"></div>
              <div class="hero-fx-layer" aria-hidden="true">
                <div class="hero-ubon-glow"></div>
                ${isAnnouncedHero ? `
                  <div class="hero-fireworks-layer">
                    <span class="fw-burst fw-b1"></span>
                    <span class="fw-burst fw-b2"></span>
                    <span class="fw-burst fw-b3"></span>
                    <span class="fw-burst fw-b4"></span>
                    <span class="fw-burst fw-b5"></span>
                    <span class="fw-burst fw-b6"></span>
                  </div>
                ` : ''}
                <span class="hero-pollen p1"></span>
                <span class="hero-pollen p2"></span>
                <span class="hero-pollen p3"></span>
                <span class="hero-pollen p4"></span>
                <span class="hero-pollen p5"></span>
                <span class="hero-pollen p6"></span>
                <span class="hero-pollen p7"></span>
              </div>

              <div class="container hero-ubon-grid">
                <div class="hero-ubon-copy">
                  <div class="hero-seals-pill">
                    <div class="hero-seals-group" aria-hidden="true">
                      <img src="assets/logo-ksp.png" alt="" width="34" height="34" fetchpriority="high">
                      <img src="assets/logo-ubnpeo.png" alt="" width="34" height="34" fetchpriority="high">
                      <img src="assets/logo-ubon.png" alt="" width="34" height="34" fetchpriority="high">
                    </div>
                    <div class="hero-seals-text">
                      <strong><span class="tw">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span></strong>
                      <span><span class="tw">รางวัลบุคลากรดีเด่น ประจำปี 2569</span> • <span class="tw">งานวันครู ครั้งที่ 71</span></span>
                    </div>
                  </div>

                  <h1 class="hero-ubon-title">
                    ${isAnnouncedHero
                      ? `<span class="tw">ประกาศรายชื่อผู้ผ่านการประเมิน</span><strong class="hero-ubon-deadline"><span class="tw">ที่ได้รับคะแนน 95 คะแนนขึ้นไป</span></strong>`
                      : (showClosedThankYou
                        ? `<span class="tw">ปิดรับสมัครอย่างเป็นทางการ</span><strong class="hero-ubon-deadline"><span class="tw">ขอขอบพระคุณทุกท่าน</span><span class="tw">เป็นอย่างสูง</span></strong>`
                        : (isExtendedOpen
                          ? `<span class="tw">ขยายเวลารับสมัครออนไลน์</span><strong class="hero-ubon-deadline tabular"><span class="tw">ถึง ${esc(appCloseText)}</span></strong>`
                          : `<span class="tw">การคัดเลือกรางวัลบุคลากรดีเด่น</span><strong class="hero-ubon-deadline tabular"><span class="tw">ประจำปี 2569 • งานวันครู ครั้งที่ 71</span></strong>`))}
                  </h1>

                  <p class="hero-ubon-reason">
                    ${isAnnouncedHero
                      ? `<span class="tw">ขอแสดงความยินดีกับผู้บริหาร ครู</span> <span class="tw">และบุคลากรทางการศึกษาทุกสังกัด</span> <strong class="hero-em-underline tw">เปิดตอบรับครบ 5 รางวัล ภายในวันที่ 3 มกราคม 2570</strong>`
                      : (showClosedThankYou
                        ? `<span class="tw">ขอขอบพระคุณผู้บริหาร ครู</span> <span class="tw">และบุคลากรทางการศึกษาทุกสังกัด</span> <span class="tw">ที่ให้ความสนใจสมัคร</span><span class="tw">และเสนอชื่อเข้ารับการคัดเลือก</span> <strong class="hero-em-underline tw">เป็นจำนวนมาก</strong>`
                        : (isExtendedOpen
                          ? `<span class="tw">เนื่องด้วยมีผู้สนใจสมัคร</span><span class="tw">และเสนอชื่อเข้ารับการคัดเลือก</span> <strong class="hero-em-underline tw">เป็นจำนวนมาก</strong>`
                          : `<span class="tw">ระบบคัดกรอง ยื่นใบสมัคร</span> <span class="tw">ประกาศผล และตอบรับการเข้ารับรางวัล</span> <span class="tw">จังหวัดอุบลราชธานี</span>`))}
                  </p>

                  ${isAnnouncedHero ? `
                    <p class="hero-announced-notice">
                      <strong class="tw">หมายเหตุ:</strong> <span class="tw">รายชื่อเรียงลำดับตามตัวอักษร</span> • <span class="tw">ขอให้ผู้ผ่านการคัดเลือก</span><span class="tw">ตรวจสอบความถูกต้องของ</span><strong class="tw">คำนำหน้าชื่อ ชื่อ–นามสกุล ประเภทตามประกาศ</strong> <span class="tw">และ</span><strong class="tw">ตอบรับการเข้ารับรางวัล ภายในวันที่ 3 มกราคม 2570</strong> <span class="tw">เพื่อนำไปจัดทำเกียรติบัตรและโล่รางวัล</span>
                    </p>
                  ` : (showClosedThankYou ? `
                    <p class="hero-ubon-subnote">
                      <span class="tw">ขณะนี้เข้าสู่ขั้นตอนการพิจารณาคัดเลือก</span><span class="tw">โดยคณะกรรมการฯ</span> <span class="tw">อย่างโปร่งใส</span><span class="tw">และเป็นธรรม</span>
                      <span class="hero-cap-sep" aria-hidden="true">•</span>
                      <span class="tw">ผู้ผ่านการตรวจเอกสาร 4 รางวัล</span> <span class="tw">ลงทะเบียนจองโล่ล่วงหน้าได้ต่อเนื่อง</span>
                    </p>
                  ` : '')}

                  <p class="hero-ubon-awards">
                    <strong class="hero-award-phet tw">รางวัลอุบลคุรุคุณากรเพชรเสมา</strong>
                    <span class="hero-award-dot" aria-hidden="true">•</span>
                    <span class="tw">รางวัลอุบลคุรุคุณากรราชธานี</span>
                    <span class="hero-award-dot" aria-hidden="true">•</span>
                    <span class="tw">รางวัลอุบลเสมาคุณูปการ</span>
                    <span class="hero-award-dot" aria-hidden="true">•</span>
                    <span class="tw">รางวัลอุบลเสมาปูชนียกร</span>
                    <span class="hero-award-dot" aria-hidden="true">•</span>
                    <span class="tw">รางวัลอุบลเสมาจริยากร</span>
                  </p>

                  <div class="hero-countdown-panel" aria-label="${isAnnouncedHero ? 'ตัวนับเวลาถอยหลังสู่วันพิธีมอบรางวัลงานวันครู ครั้งที่ 71' : (showClosedThankYou ? 'ตัวนับเวลาถอยหลังสู่การประกาศรายชื่อผู้ผ่านการประเมิน' : 'ตัวนับเวลาถอยหลังปิดรับสมัคร')}">
                    <div id="homeHeroCountdown" class="hero-countdown-grid">
                      <div class="hero-cd-box"><strong class="tabular">--</strong><span>วัน</span></div>
                      <div class="hero-cd-box"><strong class="tabular">--</strong><span>ชั่วโมง</span></div>
                      <div class="hero-cd-box"><strong class="tabular">--</strong><span>นาที</span></div>
                      <div class="hero-cd-box"><strong class="tabular">--</strong><span>วินาที</span></div>
                    </div>
                    <p class="hero-countdown-caption">
                      ${isAnnouncedHero
                        ? `<span class="tw">นับถอยหลังสู่พิธีมอบรางวัล งานวันครู ครั้งที่ 71</span> <strong class="tw">เสาร์ที่ 16 มกราคม 2570</strong> <span class="hero-cap-sep" aria-hidden="true">•</span> <span class="tw">ณ โรงแรมสุนีย์แกรนด์ จ.อุบลฯ</span>`
                        : (showClosedThankYou
                          ? `<span class="tw">นับถอยหลังสู่การประกาศรายชื่อผู้ผ่านการประเมิน</span> <strong class="tw">1 มกราคม 2570 เวลา 00.00 น.</strong> <span class="hero-cap-sep" aria-hidden="true">•</span> <span class="tw">พิธีมอบรางวัล</span> <strong class="tw">เสาร์ที่ 16 มกราคม 2570</strong>`
                          : `<span class="tw">ปิดรับสมัคร &amp; เอกสารเพิ่ม</span> <strong class="tw">${esc(appCloseText)}</strong> <span class="hero-cap-sep" aria-hidden="true">•</span> <span class="tw">ประกาศผล</span> <strong class="tw">${esc(annDateText)}</strong>`)}
                    </p>
                  </div>
                </div>

                <div class="hero-ubon-director">
                  <div class="hero-dir-halo-wrap">
                    <div class="hero-dir-ring r-outer" aria-hidden="true"></div>
                    <div class="hero-dir-ring r-dash" aria-hidden="true"></div>
                    <img
                      src="assets/director-sakhon.png?v=25691229d"
                      alt="ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์ ศึกษาธิการจังหวัดอุบลราชธานี"
                      class="hero-dir-portrait-img"
                      width="360"
                      height="360"
                      fetchpriority="high"
                    >
                    <div class="hero-dir-nameplate">
                      <strong><span class="tw">ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์</span></strong>
                      <span><span class="tw">ศึกษาธิการจังหวัดอุบลราชธานี</span></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- สไลด์ที่ 2: แบนเนอร์ตัวอย่างโล่รางวัล 3 มิติ + แสงสีทองวิ่งตามขอบโล่ + ข้อความเปิดจองโล่ล่วงหน้า -->
            <div class="hero-slide hero-slide-plaque" role="group" aria-roledescription="slide" aria-label="สไลด์ 2 จาก 2" data-slide-title="ตัวอย่างโล่รางวัลเกียรติยศ 3 มิติ และเปิดลงทะเบียนจองโล่ล่วงหน้า">
              <div class="hero-ubon-bg is-plaque-bg" aria-hidden="true"></div>
              <div class="hero-fx-layer" aria-hidden="true">
                <div class="hero-ubon-glow is-left"></div>
                <span class="hero-pollen p1"></span>
                <span class="hero-pollen p3"></span>
                <span class="hero-pollen p5"></span>
                <span class="hero-pollen p7"></span>
              </div>

              <div class="container hero-plaque-grid">
                <div class="hero-plaque-visual" aria-label="ภาพจำลองโล่รางวัลเกียรติยศ 3 มิติ วางคู่กล่องบรรจุโล่รางวัล">
                  <div class="hero-plaque-stage-floor" aria-hidden="true"></div>
                  <img
                    src="assets/velvet-box-studio.png?v=25691229d"
                    alt="กล่องบรรจุโล่รางวัล"
                    class="hero-velvet-box-img"
                    width="420"
                    height="448"
                    decoding="async"
                  >
                  <div class="hero-plaque-3d-wrap">
                    <img
                      src="assets/plaque-3d-cutout.png?v=25700101p"
                      alt="ภาพจำลองโล่รางวัลเกียรติยศทรงเสมา (ตัวอย่างชื่อสมมติ นางสาวสมหญิง รักเรียน)"
                      class="hero-plaque-cutout-img"
                      width="346"
                      height="460"
                      decoding="async"
                    >
                    <svg class="hero-plaque-edge-svg" viewBox="0 0 693 919" aria-hidden="true">
                      <defs>
                        <filter id="plaqueEdgeGlow" x="-45%" y="-45%" width="190%" height="190%">
                          <feGaussianBlur stdDeviation="5.2" result="blur"/>
                          <feMerge>
                            <feMergeNode in="blur"/>
                            <feMergeNode in="SourceGraphic"/>
                          </feMerge>
                        </filter>
                        <clipPath id="plaqueContourClip">
                          <path d="${PLAQUE_CONTOUR_SVG_D}"/>
                        </clipPath>
                        <linearGradient id="plaqueSheenGrad" x1="0%" y1="0%" x2="100%" y2="25%">
                          <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
                          <stop offset="44%" stop-color="#fffce8" stop-opacity="0.06"/>
                          <stop offset="50%" stop-color="#ffffff" stop-opacity="0.34"/>
                          <stop offset="56%" stop-color="#fef08a" stop-opacity="0.06"/>
                          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
                        </linearGradient>
                      </defs>
                      <g clip-path="url(#plaqueContourClip)">
                        <rect class="plaque-svg-sheen" x="-420" y="0" width="420" height="920" fill="url(#plaqueSheenGrad)"/>
                      </g>
                      <path class="plaque-rim-base" d="${PLAQUE_CONTOUR_SVG_D}"/>
                      <path class="plaque-rim-comet c1" d="${PLAQUE_CONTOUR_SVG_D}" filter="url(#plaqueEdgeGlow)"/>
                      <path class="plaque-rim-comet c2" d="${PLAQUE_CONTOUR_SVG_D}" filter="url(#plaqueEdgeGlow)"/>
                    </svg>
                  </div>
                </div>

                <div class="hero-plaque-copy">
                  <h2 class="hero-plaque-title">
                    <span class="tw">ตัวอย่างโล่รางวัลเกียรติยศ</span>
                    <strong class="hero-plaque-sub tabular">${isAnnouncedHero ? '<span class="tw">เปิดตอบรับครบ 5 รางวัล ภายใน 3 ม.ค. 2570</span> • <span class="tw">งานวันครู ครั้งที่ 71</span>' : '<span class="tw">เปิดลงทะเบียนจองโล่ล่วงหน้า</span> • <span class="tw">งานวันครู ครั้งที่ 71</span>'}</strong>
                  </h2>

                  <div class="hero-preorder-brief">
                    ${isAnnouncedHero ? `
                      <p class="hero-preorder-main">
                        <span class="tw">ผู้ผ่านการประเมิน (95 คะแนนขึ้นไป)</span>
                        <strong class="hero-key-gold tw">ครบทั้ง 5 ประเภทรางวัล</strong>
                        <span class="tw">โปรดตอบรับการเข้ารับรางวัล</span>
                        <strong class="hero-key-gold tw">ภายในวันที่ 3 มกราคม 2570</strong>
                        <span class="tw">พร้อมเลือกสั่งทำ</span>
                        <strong class="hero-key-white tw">เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง</strong>
                        <span class="tw">และกดดูตัวอย่างโล่ชื่อของท่านเองได้ทันที</span>
                      </p>
                      <p class="hero-preorder-except">
                        <span class="tw">สำหรับ</span>
                        <strong class="hero-key-gold tw">รางวัลอุบลคุรุคุณากรเพชรเสมา</strong>
                        <span class="tw">เลือกสั่งทำโล่รางวัล (1,000 บาท) หรือโล่พร้อมกล่อง (1,200 บาท)</span>
                        <span class="tw">และสามารถเลือกเกียรติบัตร (100 บาท) เพิ่มเติมคู่กันได้</span>
                      </p>
                    ` : `
                      <p class="hero-preorder-main">
                        <span class="tw">เปิดให้ผู้ผ่านการตรวจเอกสารเบื้องต้น</span>
                        <strong class="hero-key-gold tw">ลงทะเบียนตอบรับล่วงหน้า</strong>
                        <span class="tw">เฉพาะผู้ประสงค์สั่งทำ</span>
                        <strong class="hero-key-white tw">“โล่รางวัล”</strong>
                        <span class="tw">และ</span>
                        <strong class="hero-key-white tw">“โล่รางวัลพร้อมกล่อง”</strong>
                        <span class="tw">เพื่อความรวดเร็ว</span><span class="tw">ในการจัดเตรียม</span><span class="tw">และผลิตให้ทันพิธีมอบรางวัล</span>
                        <strong class="hero-key-gold tw">งานวันครู ครั้งที่ 71</strong>
                      </p>
                      <p class="hero-preorder-except">
                        <span class="tw">ยกเว้น</span>
                        <strong class="hero-key-gold tw">รางวัลอุบลคุรุคุณากรเพชรเสมา</strong>
                        <span class="tw">เปิดลงทะเบียนในระบบได้ทันที</span>
                        <span class="tw">หลังประกาศรายชื่ออย่างเป็นทางการ</span>
                        <strong class="hero-key-white tw">${esc(annDateText)}</strong>
                      </p>
                    `}
                  </div>

                  <div class="hero-plaque-price-grid">
                    <div class="hero-price-tile">
                      <span class="hero-price-name"><span class="tw">โล่รางวัลเกียรติยศ</span> <span class="tw">(เฉพาะโล่)</span></span>
                      <strong class="hero-price-val tabular">1,000 บาท</strong>
                    </div>
                    <div class="hero-price-tile is-featured">
                      <span class="hero-price-name"><span class="tw">โล่พร้อมกล่อง</span></span>
                      <strong class="hero-price-val tabular">1,200 บาท</strong>
                    </div>
                  </div>

                  <p class="hero-plaque-disclaimer">
                    <strong><span class="tw">*หมายเหตุ: เป็นเพียงภาพจำลองเพื่อประกอบการพิจารณา</span> <span class="tw">ลักษณะ สี และรายละเอียดอาจแตกต่างจากโล่รางวัลจริง</span></strong>
                    <span class="tw">(ตัวอย่างชื่อสมมติ “นางสาวสมหญิง รักเรียน” •</span>
                    <span class="tw">รูปแบบจริงจัดพิมพ์ตามประเภทรางวัลและชื่อผู้ได้รับรางวัล)</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p class="visually-hidden hero-carousel-status" role="status" aria-live="polite"></p>
        </div>

        <div class="hero-carousel-bar">
          <div class="container hero-carousel-bar-inner">
            <nav class="hero-carousel-markers" aria-label="เลือกแบนเนอร์ที่ต้องการดู">
              <button type="button" class="hero-marker-btn" aria-current="true">
                <span class="hero-marker-dot" aria-hidden="true"></span>
                <span class="hero-marker-label-full">${isAnnouncedHero ? '1. ประกาศรายชื่อผู้ผ่านการประเมิน (95 คะแนนขึ้นไป)' : (showClosedThankYou ? '1. ปิดรับสมัครแล้ว • ขอขอบพระคุณ' : '1. ขยายเวลารับสมัครถึง 30 ธ.ค. 69')}</span>
                <span class="hero-marker-label-short">${isAnnouncedHero ? 'ประกาศรายชื่อแล้ว' : (showClosedThankYou ? 'ปิดรับสมัครแล้ว' : 'ขยายเวลา 30 ธ.ค.')}</span>
              </button>
              <button type="button" class="hero-marker-btn">
                <span class="hero-marker-dot" aria-hidden="true"></span>
                <span class="hero-marker-label-full">2. ตัวอย่างโล่รางวัล 3 มิติ • โล่พร้อมกล่อง</span>
                <span class="hero-marker-label-short">ตัวอย่างโล่ 3 มิติ</span>
              </button>
            </nav>
            <button type="button" class="hero-pause-btn" data-hero-pause aria-label="พักการสลับแบนเนอร์อัตโนมัติ">
              ${U.icon('pause', 14)}<span>พักการเลื่อน</span>
            </button>
          </div>
        </div>

        <div class="hero-action-dock">
          <div class="container">
            <div class="hero-actions-grid">
              ${isAnnouncedHero ? `
                <a href="#results" class="btn btn-gold hero-eq-btn" data-route="results">
                  ${U.icon('award', 17)}<span>ตรวจรายชื่อประกาศผล (95+)</span>
                </a>
                <a href="#confirm" class="btn btn-line-green hero-eq-btn" data-route="confirm">
                  ${U.icon('checkCircle', 17)}<span>ตอบรับรางวัล (ภายใน 3 ม.ค. 70)</span>
                </a>
                <a href="#status" class="btn btn-ghost-light hero-eq-btn" data-route="status">
                  ${U.icon('search', 17)}<span>ตรวจสถานะ / แจ้งแก้ไขชื่อ</span>
                </a>
                <a href="${pdfAnn.url}" target="_blank" rel="noopener" class="btn btn-ghost-light hero-eq-btn">
                  ${U.icon('fileText', 17)}<span>อ่านประกาศหลักเกณฑ์ (PDF)</span>
                </a>
              ` : (showClosedThankYou ? `
                <a href="#status" class="btn btn-gold hero-eq-btn" data-route="status">
                  ${U.icon('search', 17)}<span>ตรวจสอบสถานะใบสมัคร</span>
                </a>
                ${isEarlyConfirmActive ? `
                  <a href="#confirm" class="btn btn-line-green hero-eq-btn" data-route="confirm">
                    ${U.icon('checkCircle', 17)}<span>ตอบรับ / จองโล่ล่วงหน้า (4 รางวัล)</span>
                  </a>
                ` : (isResultsReady ? `
                  <a href="#results" class="btn btn-line-green hero-eq-btn" data-route="results">
                    ${U.icon('award', 17)}<span>ดูประกาศผลรางวัล</span>
                  </a>
                ` : '')}
                <a href="#results" class="btn btn-ghost-light hero-eq-btn" data-route="results">
                  ${U.icon('award', 17)}<span>ติดตามประกาศผลรางวัล</span>
                </a>
                <a href="${pdfAnn.url}" target="_blank" rel="noopener" class="btn btn-ghost-light hero-eq-btn">
                  ${U.icon('fileText', 17)}<span>อ่านประกาศหลักเกณฑ์ (PDF)</span>
                </a>
              ` : `
                <a href="#apply" class="btn btn-gold hero-eq-btn" data-route="apply">
                  ${U.icon('filePlus', 17)}<span>${deadlinePassed ? 'ดูสถานะการรับสมัคร' : (isExtendedOpen ? 'ยื่นใบสมัคร (รอบขยายเวลา)' : 'คัดกรอง / ยื่นใบสมัคร')}</span>
                </a>
                ${isEarlyConfirmActive ? `
                  <a href="#confirm" class="btn btn-line-green hero-eq-btn" data-route="confirm">
                    ${U.icon('checkCircle', 17)}<span>ตอบรับล่วงหน้า (4 รางวัล)</span>
                  </a>
                ` : (isResultsReady ? `
                  <a href="#results" class="btn btn-line-green hero-eq-btn" data-route="results">
                    ${U.icon('award', 17)}<span>ดูประกาศผลรางวัล</span>
                  </a>
                ` : '')}
                <a href="#status" class="btn btn-ghost-light hero-eq-btn" data-route="status">
                  ${U.icon('search', 17)}<span>ตรวจสถานะ / ส่งเอกสารเพิ่ม</span>
                </a>
                <a href="${pdfExt.url}" target="_blank" rel="noopener" class="btn btn-ghost-light hero-eq-btn">
                  ${U.icon('fileText', 17)}<span>ประกาศขยายเวลา (PDF)</span>
                </a>
              `)}
            </div>
            <div class="hero-sub-links">
              <a href="${pdfAnn.url}" target="_blank" rel="noopener">${U.icon('fileText', 14)}<span>อ่านประกาศหลักเกณฑ์ฉบับเต็ม (PDF 14 หน้า)</span></a>
              <span class="hero-sub-sep" aria-hidden="true">•</span>
              <a href="#results" data-route="results">${U.icon('calendar', 14)}<span>${isAnnouncedHero ? 'ประกาศรายชื่อแล้ว • ตรวจชื่อ–สกุล และตอบรับการเข้ารับรางวัล ภายในวันที่ 3 ม.ค. 2570' : `กำหนดประกาศผล ${esc(annShortText)}`}</span></a>
            </div>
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
                <span class="schedule-desc"><span class="nowrap">${esc(annDateText)}</span><br>(เปิดเผยแพร่รายชื่อตามกำหนดวันดังกล่าว)</span>
              </div>
            </div>
            <div class="schedule-step gold">
              <span class="schedule-badge tabular">4</span>
              <div class="schedule-body">
                <strong>ตอบรับและเข้ารับรางวัล</strong>
                <span class="schedule-desc"><span class="nowrap">ตอบรับภายใน 3 ม.ค. 2570</span> • <span class="nowrap">พิธีรับรางวัล 16 ม.ค. 2570</span><br>ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จ.อุบลราชธานี</span></span>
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
                <span class="b-sub">${deadlinePassed ? `ปิดรับสมัครแล้วเมื่อ <span class="nowrap">${esc(appCloseText)}</span>` : (isExtendedOpen ? `<strong style="color:#FEF08A;">ขยายเวลารับสมัคร</strong>ถึง <span class="nowrap">${esc(appCloseText)}</span>` : 'ไม่จำกัดจำนวนผู้ได้รับรางวัล • เปิดรับสมัครออนไลน์')}</span>
              </div>
              <div class="bento-box">
                <span class="b-label">สถานะการประกาศผลรางวัล</span>
                <span class="b-val" style="font-size:1.3rem;">${isResultsReady ? 'เปิดประกาศผลรางวัลแล้ว' : `ประกาศผล <span class="nowrap">${esc(annDateText)}</span>`}</span>
                <span class="b-sub">${isResultsReady ? 'ตรวจสอบรายชื่อได้ที่เมนูประกาศผล' : `กำหนดประกาศรายชื่อ <span class="nowrap">${esc(annDateText)}</span>`}</span>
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
                  <li>ผู้ได้รับรางวัล “<span class="nowrap">อุบลคุรุคุณากรเพชรเสมา</span>” จะได้รับโล่เชิดชูเกียรติ และเข้ารับรางวัลจากผู้ว่าราชการจังหวัดอุบลราชธานี <strong>โดยจะต้องมารับรางวัลด้วยตนเอง</strong></li>
                  <li>ผู้ได้รับรางวัล <span class="nowrap">อุบลคุรุคุณากรราชธานี</span>และ<span class="nowrap">อุบลเสมาคุณูปการ</span> จะได้รับเกียรติบัตรตามที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานีกำหนด</li>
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
                  <strong>กำหนดการสำคัญ:</strong> ปิดรับใบสมัครอัตโนมัติ <span class="nowrap">${esc(appCloseText)}</span> • ประกาศผล <span class="nowrap">${esc(annDateText)}</span> (การตัดสินของคณะกรรมการถือเป็นที่สุด)
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    if (isAnnouncedHero) {
      startCountdownLoop(ceremonyIso, 'homeHeroCountdown', 'hero-boxes');
    } else if (!showClosedThankYou && !deadlinePassed) {
      startCountdownLoop(appCloseIso, 'homeHeroCountdown', 'hero-boxes', () => {
        if (window.App && document.getElementById('homeHeroCarousel')) {
          renderHome(root, appState);
        }
      });
    } else if (showClosedThankYou && Date.now() < new Date(annFlipIso).getTime()) {
      startCountdownLoop(annFlipIso, 'homeHeroCountdown', 'hero-boxes', () => {
        if (window.App && document.getElementById('homeHeroCarousel')) {
          window.App.refreshBootstrap(true);
          renderHome(root, appState);
        }
      });
    } else {
      startCountdownLoop(ceremonyIso, 'homeHeroCountdown', 'hero-boxes');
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
  const THAI_BANKS = [
    'ธนาคารกรุงไทย (KTB)',
    'ธนาคารกสิกรไทย (KBANK)',
    'ธนาคารไทยพาณิชย์ (SCB)',
    'ธนาคารกรุงเทพ (BBL)',
    'ธนาคารออมสิน (GSB)',
    'ธนาคารกรุงศรีอยุธยา (BAY)',
    'ธนาคารทหารไทยธนชาต (ttb)',
    'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (ธ.ก.ส.)',
    'พร้อมเพย์ / ธนาคารอื่นๆ'
  ];

  function detectDuplicatePrefixIssue(prefix, firstName) {
    const p = String(prefix || '').trim();
    const f = String(firstName || '').trim();
    if (!f) return { hasIssue: false, message: '' };
    const known = ['ว่าที่ร้อยตรีหญิง', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยโทหญิง', 'ว่าที่ร้อยโท', 'ว่าที่ร้อยเอกหญิง', 'ว่าที่ร้อยเอก', 'นางสาว', 'นาย', 'นาง', 'ดร.', 'ผศ.', 'รศ.', 'ศ.'];
    if (p && f.startsWith(p) && f.length > p.length) {
      return {
        hasIssue: true,
        duplicateToken: p,
        suggestedFirstName: f.slice(p.length).trim(),
        message: `ตรวจพบคำนำหน้า “${p}” ซ้ำในช่องชื่อจริง (จะทำให้พิมพ์เป็น “${p}${f}” บนโล่รางวัล)`
      };
    }
    for (let i = 0; i < known.length; i++) {
      const k = known[i];
      if (f.startsWith(k) && f.length > k.length && (k === 'นางสาว' || k === 'นาย' || k.startsWith('ว่าที่') || k.includes('.'))) {
        return {
          hasIssue: true,
          duplicateToken: k,
          suggestedFirstName: f.slice(k.length).trim(),
          message: `ตรวจพบคำนำหน้า “${k}” ปนอยู่ในช่องชื่อจริง กรุณาลบออกเพื่อไม่ให้คำนำหน้าซ้ำบนโล่รางวัล`
        };
      }
    }
    if (/[0-9]/.test(f)) {
      return { hasIssue: true, duplicateToken: '', suggestedFirstName: f.replace(/[0-9]/g, '').trim(), message: 'ตรวจพบตัวเลขปนอยู่ในช่องชื่อจริง กรุณาตรวจสอบตัวสะกดอีกครั้ง' };
    }
    if (/\s{2,}/.test(f)) {
      return { hasIssue: true, duplicateToken: '', suggestedFirstName: f.replace(/\s+/g, ' ').trim(), message: 'ตรวจพบการเว้นวรรคซ้อนกันในช่องชื่อจริง' };
    }
    return { hasIssue: false, message: '' };
  }

  function buildEngravedFullName(prefix, firstName, lastName) {
    const p = String(prefix || '').trim();
    const f = String(firstName || '').trim().replace(/\s+/g, ' ');
    const l = String(lastName || '').trim().replace(/\s+/g, ' ');
    if (!p && !f && !l) return '';
    const needSpaceAfterPrefix = p && f && (/[A-Za-z]$/.test(p) || /\.$/.test(p) || /^[A-Za-z]/.test(f));
    return `${p}${needSpaceAfterPrefix ? ' ' : ''}${f}${l ? ' ' + l : ''}`.trim();
  }

  function parseClientSlips(conf) {
    if (!conf) return [];
    if (Array.isArray(conf.slips) && conf.slips.length) return conf.slips;
    if (conf.slipsJson) {
      try {
        const parsed = JSON.parse(conf.slipsJson);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch (e) {}
    }
    if (conf.slipUrl) {
      return [{
        slipNo: 1,
        url: conf.slipUrl,
        fileName: 'สลิปเดิมในระบบ',
        payerName: 'สลิปเดิมในระบบ (ก่อนปรับปรุงช่องชื่อบัญชี)',
        bankName: '-',
        transferDate: '',
        transferTime: '',
        amount: Number(conf.totalAmount || conf.plaqueAmount || 0),
        uploadedAt: conf.confirmedAt || conf.updatedAt || '',
        legacy: true
      }];
    }
    return [];
  }

  function renderNameEngravingVerificationCardHtml(info, idPrefix, prefillCitizenId = '') {
    const nc = info.nameCorrection || null;
    const isPending = nc && nc.status === 'pending';
    const isApproved = nc && nc.status === 'approved';
    const isRejected = nc && nc.status === 'rejected';
    const curPrefix = info.prefix || '';
    const isKnownPrefix = !curPrefix || D.PREFIXES.includes(curPrefix);
    const curPrefixSel = isKnownPrefix ? curPrefix : 'อื่นๆ';
    const curPrefixOther = isKnownPrefix ? '' : curPrefix;
    const curPType = info.personnelType || '';
    const curSubCat = U.formatSubCategoryLabel(info.subCategory || '');
    const pTypeDef = D.PERSONNEL_TYPES.find(x => x.value === curPType) || D.PERSONNEL_TYPES[0];
    const hasPrefillCid = !!(prefillCitizenId && U.isValidApplicantId(U.normalizeIdentityId(prefillCitizenId), true));
    const plaqueTitleNow = U.buildPlaqueTitleText(info);

    return `
      <div class="plaque-guard-box" id="${idPrefix}_wrap" style="margin-top:16px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
          <div>
            <div class="plaque-guard-title">${U.icon('shield', 18)} ตรวจสอบความถูกต้องของคำนำหน้า ชื่อ–สกุล และประเภทตามประกาศ</div>
            <div style="font-size:0.84rem; color:var(--ink-secondary);">กรุณาตรวจทานคำนำหน้า ชื่อ–นามสกุล และประเภทบุคลากร/กลุ่มสาระที่จะสลักบนโล่และเกียรติบัตร หากไม่ถูกต้องสามารถแจ้งขอแก้ไขได้ (ต้องยืนยันตัวตนด้วยเลขประจำตัวประชาชน 13 หลัก หรือ Work Permit เพื่อปลดล็อกป้องกันบุคคลอื่นแก้ไขแทน)</div>
          </div>
          <button type="button" class="btn btn-gold btn-sm" id="${idPrefix}_btnToggleFix" aria-expanded="false" aria-controls="${idPrefix}_fixForm">
            ${U.icon('edit', 14)} แจ้งขอแก้ไขคำนำหน้า / ชื่อ–สกุล / ประเภท
          </button>
        </div>

        <div class="plaque-specimen" style="margin-bottom:10px;">
          <div class="plaque-specimen-inner">
            <div class="plaque-specimen-caption">ตัวอย่างข้อความที่จะสลักบนโล่รางวัลและเกียรติบัตร</div>
            <div class="plaque-specimen-name" id="${idPrefix}_displayName">${esc(info.fullName || '-')}</div>
            <div style="font-size:0.9rem; color:#FEF08A; font-weight:600; margin-top:4px;" id="${idPrefix}_displayPlaqueTitle">${esc(plaqueTitleNow)}</div>
            <div class="plaque-specimen-award">${esc(info.awardName || '')}${curPType ? ` • ${esc(curPType)}${curSubCat ? ` (${esc(curSubCat)})` : ''}` : ''}</div>
          </div>
        </div>
        ${(curPType === 'ประเภทครู' && curSubCat.includes('ภาษาต่างประเทศ') && !/ภาษา(จีน|ญี่ปุ่น|ฝรั่งเศส|เกาหลี|เยอรมัน|เวียดนาม|เขมร|กัมพูชา|ลาว|พม่า|เมียนมา|มลายู|สเปน|อาหรับ|รัสเซีย)/.test(curSubCat)) ? `
          <div class="notice gold" style="margin:0 0 10px; font-size:0.84rem;">
            ${U.icon('alertCircle', 17)}
            <div>
              <strong>หมายเหตุสำหรับครูกลุ่มสาระภาษาต่างประเทศ:</strong> ระบบตั้งค่าข้อความบนโล่เริ่มต้นเป็น <strong>“เป็นครูภาษาอังกฤษดีเด่น ประจำปี 2569”</strong> — หากท่านสอนภาษาอื่น (เช่น ภาษาจีน, ภาษาญี่ปุ่น, ภาษาฝรั่งเศส, ภาษาเกาหลี ฯลฯ) กรุณากดปุ่ม <strong>“แจ้งขอแก้ไขคำนำหน้า / ชื่อ–สกุล / ประเภท”</strong> ด้านบนแล้วเลือกภาษาที่ถูกต้องได้เลย
            </div>
          </div>
        ` : ''}

        ${isPending ? `
          <div class="notice warn" style="margin:8px 0 0;">
            ${U.icon('clock', 17)}
            <div>
              <strong>ส่งคำขอแก้ไขข้อมูลเรียบร้อยแล้ว (แจ้งเจ้าหน้าที่ทาง Telegram แล้ว — รออนุมัติ):</strong>
              ขอแก้ไขเป็น <strong>“${esc(nc.requestedFullName)}”</strong>${nc.requestedPersonnelType ? ` • ประเภท: <strong>${esc(nc.requestedPersonnelType)}${nc.requestedSubCategory ? ` (${esc(U.formatSubCategoryLabel(nc.requestedSubCategory))})` : ''}</strong>` : ''} (แจ้งเมื่อ ${U.formatThaiDateTime(nc.requestedAt)})
            </div>
          </div>
        ` : (isApproved ? `
          <div class="notice ok" style="margin:8px 0 0;">
            ${U.icon('checkCircle', 17)}
            <div><strong>ผู้ดูแลระบบอนุมัติปรับแก้ข้อมูลเรียบร้อยแล้ว</strong> เมื่อ ${U.formatThaiDateTime(nc.resolvedAt)}</div>
          </div>
        ` : (isRejected ? `
          <div class="notice err" style="margin:8px 0 0;">
            ${U.icon('alertCircle', 17)}
            <div>
              <strong>คำขอแก้ไขข้อมูลไม่ได้รับการอนุมัติ</strong> (เมื่อ ${U.formatThaiDateTime(nc.resolvedAt)})
              ${nc.adminNote ? `<br><strong>เหตุผล:</strong> ${esc(nc.adminNote)}` : ''}
              <div style="font-size:0.82rem; margin-top:2px;">ข้อมูลยังคงเดิมตามเอกสารหลักฐานที่ยื่นสมัคร</div>
            </div>
          </div>
        ` : ''))}

        <form id="${idPrefix}_fixForm" class="name-fix-inline-form hidden" novalidate>
          <div style="font-weight:700; color:var(--purple-950); margin-bottom:10px;">${U.icon('lock', 15)} แจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล และประเภทตามประกาศ (ระบบล็อก — ต้องยืนยันตัวตนก่อนแก้ไข)</div>

          <div class="notice info" style="margin-bottom:12px;">
            ${U.icon('shield', 17)}
            <div style="width:100%;">
              <strong>ขั้นตอนที่ 1: ยืนยันตัวตนเจ้าของสิทธิ์เพื่อปลดล็อกช่องแก้ไข</strong>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end; margin-top:8px;">
                <div class="field" style="flex:1; min-width:220px; margin:0;">
                  <label for="${idPrefix}_fxCid">พิมพ์เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ของท่าน <span class="req">*</span></label>
                  <input type="text" id="${idPrefix}_fxCid" value="${esc(prefillCitizenId ? U.formatCitizenId(prefillCitizenId) : '')}" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="${idPrefix}_btnUnlockFix">${U.icon('lock', 14)} ${hasPrefillCid ? 'ยืนยันและปลดล็อกแล้ว ✓' : 'ตรวจสอบและปลดล็อกแก้ไข'}</button>
              </div>
              <div id="${idPrefix}_unlockStatus" style="font-size:0.8rem; margin-top:6px; color:${hasPrefillCid ? '#15803D' : 'var(--ink-secondary)'};">
                ${hasPrefillCid ? '✓ ยืนยันตัวตนแล้ว สามารถแก้ไขรายละเอียดด้านล่างได้' : '🔒 ช่องแก้ไขด้านล่างถูกล็อกไว้เพื่อป้องกันบุคคลอื่นแก้ไขแทน กรุณากรอกเลข 13 หลัก แล้วกดปุ่มปลดล็อก'}
              </div>
            </div>
          </div>

          <div id="${idPrefix}_editZone" class="locked-edit-zone ${hasPrefillCid ? 'is-unlocked' : 'is-locked'}">
            <div class="form-grid-3" style="margin-bottom:10px;">
              <div class="field">
                <label for="${idPrefix}_fxPrefix">คำนำหน้าที่ถูกต้อง <span class="req">*</span></label>
                <select id="${idPrefix}_fxPrefix" required ${hasPrefillCid ? '' : 'disabled'}>
                  <option value="">-- เลือกคำนำหน้า --</option>
                  ${D.PREFIXES.map(p => `<option value="${esc(p)}" ${curPrefixSel === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
                <div id="${idPrefix}_fxPrefixOtherWrap" class="${curPrefixSel === 'อื่นๆ' ? '' : 'hidden'}" style="margin-top:6px;">
                  <input type="text" id="${idPrefix}_fxPrefixOther" value="${esc(curPrefixOther)}" placeholder="ระบุคำนำหน้า" ${hasPrefillCid ? '' : 'disabled'}>
                </div>
              </div>
              <div class="field">
                <label for="${idPrefix}_fxFirst">ชื่อจริง (ไม่ต้องใส่คำนำหน้า) <span class="req">*</span></label>
                <input type="text" id="${idPrefix}_fxFirst" value="${esc(info.firstName || '')}" placeholder="กรอกชื่อจริงที่ถูกต้อง" required ${hasPrefillCid ? '' : 'disabled'}>
              </div>
              <div class="field">
                <label for="${idPrefix}_fxLast">นามสกุลที่ถูกต้อง <span class="req">*</span></label>
                <input type="text" id="${idPrefix}_fxLast" value="${esc(info.lastName || '')}" placeholder="กรอกนามสกุลที่ถูกต้อง" required ${hasPrefillCid ? '' : 'disabled'}>
              </div>
            </div>

            <div class="form-grid" style="margin-bottom:10px;">
              <div class="field">
                <label for="${idPrefix}_fxPType">ประเภทตามประกาศ (ข้อ 4)</label>
                <select id="${idPrefix}_fxPType" ${hasPrefillCid ? '' : 'disabled'}>
                  <option value="">-- คงเดิม (${esc(curPType || 'ไม่ระบุ')}) --</option>
                  ${D.PERSONNEL_TYPES.map(pt => `<option value="${esc(pt.value)}" ${curPType === pt.value ? 'selected' : ''}>${esc(pt.value)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="${idPrefix}_fxSubCat">กลุ่มสาระ / ตำแหน่งย่อยตามประกาศ</label>
                <select id="${idPrefix}_fxSubCat" ${hasPrefillCid ? '' : 'disabled'}>
                  <option value="">-- คงเดิม (${esc(curSubCat || 'ไม่ระบุ')}) --</option>
                  ${(pTypeDef?.subCategories || []).map(sc => `<option value="${esc(sc)}" ${curSubCat === sc ? 'selected' : ''}>${esc(sc)}</option>`).join('')}
                </select>
                <div id="${idPrefix}_fxSubCatOtherWrap" class="hidden" style="margin-top:8px;">
                  <input type="text" id="${idPrefix}_fxSubCatOther" placeholder="ระบุภาษาที่สอน เช่น ภาษาสเปน, ภาษาพม่า, ภาษามลายู, ภาษาอาหรับ" ${hasPrefillCid ? '' : 'disabled'}>
                </div>
              </div>
            </div>

            <div id="${idPrefix}_fxDupWarn" class="hidden" style="margin-bottom:10px;"></div>
            <div class="field" style="margin-bottom:12px;">
              <label for="${idPrefix}_fxReason">เหตุผล / รายละเอียดที่ต้องการแก้ไข</label>
              <input type="text" id="${idPrefix}_fxReason" placeholder="เช่น คำนำหน้าซ้ำ / สะกดสระผิดตามบัตรประชาชน / ประเภทกลุ่มสาระคลาดเคลื่อน" ${hasPrefillCid ? '' : 'disabled'}>
            </div>
            <div style="font-size:0.86rem; color:var(--purple-900); margin-bottom:12px;">
              ตัวอย่างชื่อหลังแก้ไข: <strong id="${idPrefix}_fxPreview">${esc(info.fullName || '-')}</strong><br>
              ข้อความบนโล่หลังแก้ไข: <strong id="${idPrefix}_fxPlaquePreview">${esc(plaqueTitleNow)}</strong>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="${idPrefix}_btnCancelFix">ยกเลิก</button>
              <button type="submit" class="btn btn-primary btn-sm" id="${idPrefix}_btnSubmitFix" ${hasPrefillCid ? '' : 'disabled'}>${U.icon('send', 14)} ส่งคำขอแก้ไขถึงเจ้าหน้าที่ (แจ้ง Telegram ทันที)</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  function bindNameEngravingVerificationCard(container, info, idPrefix, onUpdated) {
    const toggleBtn = container.querySelector(`#${idPrefix}_btnToggleFix`);
    const form = container.querySelector(`#${idPrefix}_fixForm`);
    if (!toggleBtn || !form) return;

    const pSel = form.querySelector(`#${idPrefix}_fxPrefix`);
    const pOtherWrap = form.querySelector(`#${idPrefix}_fxPrefixOtherWrap`);
    const pOther = form.querySelector(`#${idPrefix}_fxPrefixOther`);
    const fInp = form.querySelector(`#${idPrefix}_fxFirst`);
    const lInp = form.querySelector(`#${idPrefix}_fxLast`);
    const ptSel = form.querySelector(`#${idPrefix}_fxPType`);
    const scSel = form.querySelector(`#${idPrefix}_fxSubCat`);
    const scOtherWrap = form.querySelector(`#${idPrefix}_fxSubCatOtherWrap`);
    const scOther = form.querySelector(`#${idPrefix}_fxSubCatOther`);
    const reasonInp = form.querySelector(`#${idPrefix}_fxReason`);
    const cidInp = form.querySelector(`#${idPrefix}_fxCid`);
    const unlockBtn = form.querySelector(`#${idPrefix}_btnUnlockFix`);
    const unlockSt = form.querySelector(`#${idPrefix}_unlockStatus`);
    const editZone = form.querySelector(`#${idPrefix}_editZone`);
    const submitBtn = form.querySelector(`#${idPrefix}_btnSubmitFix`);
    const dupEl = form.querySelector(`#${idPrefix}_fxDupWarn`);
    const prevEl = form.querySelector(`#${idPrefix}_fxPreview`);
    const plaquePrevEl = form.querySelector(`#${idPrefix}_fxPlaquePreview`);

    let unlocked = !!(editZone && editZone.classList.contains('is-unlocked'));

    const setZoneUnlocked = (state, statusMsg) => {
      unlocked = !!state;
      if (editZone) {
        editZone.classList.toggle('is-unlocked', unlocked);
        editZone.classList.toggle('is-locked', !unlocked);
      }
      [pSel, pOther, fInp, lInp, ptSel, scSel, scOther, reasonInp, submitBtn].forEach(el => {
        if (el) el.disabled = !unlocked;
      });
      if (unlockSt && statusMsg) {
        unlockSt.style.color = unlocked ? '#15803D' : '#B91C1C';
        unlockSt.textContent = statusMsg;
      }
    };

    const refillSubCats = (keepVal = '') => {
      if (!ptSel || !scSel) return;
      const chosen = ptSel.value || info.personnelType || '';
      const def = D.PERSONNEL_TYPES.find(x => x.value === chosen);
      const list = def ? def.subCategories : [];
      scSel.innerHTML = `<option value="">-- ไม่ระบุ / คงเดิม --</option>` +
        list.map(sc => `<option value="${esc(sc)}" ${sc === keepVal ? 'selected' : ''}>${esc(sc)}</option>`).join('');
    };

    const readP = () => (pSel.value === 'อื่นๆ' ? (pOther.value || '').trim() : (pSel.value || '').trim());
    const isCustomForeignSelected = () => String(scSel?.value || '').includes('อื่นๆ โปรดระบุ');
    const resolveSubCatValue = () => {
      if (isCustomForeignSelected()) {
        const rawCustom = String(scOther?.value || '').trim().replace(/^ภาษา/, '').trim();
        return rawCustom ? `(9) ภาษาต่างประเทศ (ภาษา${rawCustom})` : '(9) ภาษาต่างประเทศ (อื่นๆ โปรดระบุ)';
      }
      return scSel?.value || info.subCategory || '';
    };
    const syncFixPreview = () => {
      pOtherWrap.classList.toggle('hidden', pSel.value !== 'อื่นๆ');
      scOtherWrap?.classList.toggle('hidden', !isCustomForeignSelected());
      const p = readP();
      const f = fInp.value.trim();
      const l = lInp.value.trim();
      const dup = detectDuplicatePrefixIssue(p, f);
      if (dup.hasIssue) {
        dupEl.classList.remove('hidden');
        dupEl.innerHTML = `<div class="notice err" style="margin:0;">${U.icon('alertCircle', 16)}<div>${esc(dup.message)} ${dup.suggestedFirstName ? `<button type="button" class="btn btn-secondary btn-sm" id="${idPrefix}_btnAutoFixDup" style="margin-left:8px;">แก้ไขอัตโนมัติ</button>` : ''}</div></div>`;
        dupEl.querySelector(`#${idPrefix}_btnAutoFixDup`)?.addEventListener('click', () => {
          fInp.value = dup.suggestedFirstName;
          syncFixPreview();
        });
      } else {
        dupEl.classList.add('hidden');
        dupEl.innerHTML = '';
      }
      prevEl.textContent = buildEngravedFullName(p, f, l) || '-';
      if (plaquePrevEl) {
        plaquePrevEl.textContent = U.buildPlaqueTitleText({
          personnelType: ptSel?.value || info.personnelType || '',
          subCategory: resolveSubCatValue(),
          position: info.position || ''
        });
      }
    };

    unlockBtn?.addEventListener('click', async () => {
      const cid = U.normalizeIdentityId(cidInp.value);
      if (!U.isValidApplicantId(cid, true)) {
        setZoneUnlocked(false, 'กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ให้ครบถ้วนก่อนปลดล็อก');
        cidInp.focus();
        return;
      }
      unlockBtn.disabled = true;
      unlockBtn.textContent = 'กำลังตรวจสอบสิทธิ์...';
      const vr = await window.ApiClient.call('checkStatus', { query: cid }, 'GET');
      unlockBtn.disabled = false;
      if (vr && vr.ok && vr.application && String(vr.application.appCode || '').toUpperCase() === String(info.appCode || '').toUpperCase()) {
        unlockBtn.innerHTML = `${U.icon('checkCircle', 14)} ยืนยันและปลดล็อกแล้ว ✓`;
        setZoneUnlocked(true, '✓ ยืนยันตัวตนตรงกับเจ้าของใบสมัครเรียบร้อยแล้ว สามารถแก้ไขข้อมูลด้านล่างได้');
        fInp.focus();
      } else {
        unlockBtn.innerHTML = `${U.icon('lock', 14)} ตรวจสอบและปลดล็อกแก้ไข`;
        setZoneUnlocked(false, 'เลขประจำตัวประชาชน / Work Permit ไม่ตรงกับใบสมัครรหัส ' + info.appCode + ' — ระบบยังคงล็อกการแก้ไขไว้');
        cidInp.focus();
      }
    });

    toggleBtn.addEventListener('click', () => {
      const opening = form.classList.contains('hidden');
      form.classList.toggle('hidden', !opening);
      toggleBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
      if (opening) {
        syncFixPreview();
        (unlocked ? fInp : cidInp)?.focus();
      }
    });
    form.querySelector(`#${idPrefix}_btnCancelFix`)?.addEventListener('click', () => {
      form.classList.add('hidden');
      toggleBtn.setAttribute('aria-expanded', 'false');
    });
    cidInp?.addEventListener('input', () => {
      if (!/[a-zA-Z]/.test(cidInp.value)) cidInp.value = U.formatCitizenId(cidInp.value);
    });
    ptSel?.addEventListener('change', () => {
      refillSubCats('');
      syncFixPreview();
    });
    [pSel, pOther, fInp, lInp, scSel, scOther].forEach(el => el?.addEventListener('input', syncFixPreview));
    [pSel, scSel].forEach(el => el?.addEventListener('change', syncFixPreview));

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!unlocked) {
        window.App.toast('กรุณายืนยันตัวตนด้วยเลข 13 หลักและกดปลดล็อกก่อนแก้ไข', 'err');
        cidInp?.focus();
        return;
      }
      const p = readP();
      const f = fInp.value.trim();
      const l = lInp.value.trim();
      const cid = U.normalizeIdentityId(cidInp.value);
      const reqPType = ptSel?.value || info.personnelType || '';
      if (isCustomForeignSelected() && !String(scOther?.value || '').trim()) {
        window.App.toast('กรุณาระบุชื่อภาษาต่างประเทศที่ท่านสอน (เช่น ภาษาสเปน, ภาษาพม่า, ภาษามลายู)', 'err');
        scOther?.focus();
        return;
      }
      const reqSubCat = resolveSubCatValue();
      const reason = reasonInp?.value.trim() || '';

      if (!p || !f || !l) {
        window.App.toast('กรุณากรอกคำนำหน้า ชื่อ และนามสกุลที่ถูกต้องให้ครบถ้วน', 'err');
        return;
      }
      const dup = detectDuplicatePrefixIssue(p, f);
      if (dup.hasIssue) {
        window.App.toast(dup.message, 'err');
        fInp.focus();
        return;
      }
      if (!U.isValidApplicantId(cid, true)) {
        window.App.toast('กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ให้ถูกต้อง', 'err');
        cidInp.focus();
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'กำลังส่งคำขอแก้ไข...';
      const res = await window.ApiClient.call('submitNameCorrectionRequest', {
        appCode: info.appCode,
        citizenId: cid,
        prefix: p,
        firstName: f,
        lastName: l,
        personnelType: reqPType,
        subCategory: reqSubCat,
        reason
      });
      if (!res.ok) {
        window.App.toast(res.error || 'ไม่สามารถส่งคำขอแก้ไขได้', 'err');
        submitBtn.disabled = false;
        submitBtn.innerHTML = `${U.icon('send', 14)} ส่งคำขอแก้ไขถึงเจ้าหน้าที่ (แจ้ง Telegram ทันที)`;
        return;
      }
      window.App.toast('ส่งคำขอแก้ไขข้อมูลและแจ้งเตือนเจ้าหน้าที่ทาง Telegram เรียบร้อยแล้ว', 'ok');
      form.classList.add('hidden');
      toggleBtn.setAttribute('aria-expanded', 'false');
      if (typeof onUpdated === 'function') onUpdated(res.nameCorrection);
    });
  }

  /**
   * ป็อปอัพแจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล และประเภทตามประกาศ จากหน้าประกาศผล (#results)
   * ล็อกช่องแก้ไขทั้งหมดจนกว่าเจ้าของใบสมัครจะยืนยันตัวตนด้วยรหัสใบสมัคร + เลข 13 หลัก
   */
  function openPublicIdentityLockedCorrectionModal(prefillCode = '') {
    const html = `
      <div class="modal-header">
        <h3>${U.icon('shield', 18)} แจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล หรือประเภทตามประกาศ</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body">
        <div class="notice info" style="margin-bottom:14px;">
          ${U.icon('lock', 18)}
          <div>
            <strong>ระบบล็อกความปลอดภัยเพื่อป้องกันบุคคลอื่นแก้ไขข้อมูลแทนท่าน:</strong><br>
            กรุณากรอก <strong>รหัสใบสมัคร</strong> หรือ <strong>เลขประจำตัวประชาชน 13 หลัก (หรือ Work Permit)</strong> เพื่อค้นหาข้อมูล และยืนยัน <strong>เลข 13 หลัก</strong> เพื่อปลดล็อกช่องแก้ไข (เมื่อส่งแล้วระบบจะแจ้งเตือนเจ้าหน้าที่ทาง Telegram ทันที)
          </div>
        </div>
        <form id="pubCorrLookupForm" style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end; margin-bottom:14px;">
          <div class="field" style="flex:1; min-width:220px; margin:0;">
            <label for="pubCorrQuery">รหัสใบสมัคร หรือ เลขประจำตัวประชาชน 13 หลัก <span class="req">*</span></label>
            <input type="text" id="pubCorrQuery" value="${esc(prefillCode)}" placeholder="เช่น UBN69-PS-0001 หรือ 1-3499-XXXXX-XX-X" required>
          </div>
          <button type="submit" class="btn btn-primary">${U.icon('search', 16)} ค้นหาข้อมูลของฉัน</button>
        </form>
        <div id="pubCorrBody">
          <div style="text-align:center; padding:24px; color:var(--ink-muted); font-size:0.9rem;">
            🔒 กรุณากรอกรหัสใบสมัครหรือเลข 13 หลักด้านบนเพื่อเริ่มตรวจสอบและปลดล็อกการแก้ไข
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
      </div>
    `;
    window.App.openModal(html);
    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '780px';

    const lookupForm = document.getElementById('pubCorrLookupForm');
    const qInp = document.getElementById('pubCorrQuery');
    const bodyEl = document.getElementById('pubCorrBody');

    const doLookup = async (rawQ) => {
      const q = String(rawQ || '').trim();
      if (!q) return;
      bodyEl.innerHTML = '<div class="loading-shell" style="padding:24px 0;"><div class="spinner"></div><p>กำลังค้นหาใบสมัคร...</p></div>';
      const r = await window.ApiClient.call('checkStatus', { query: q }, 'GET');
      if (!r || !r.ok || !r.application) {
        bodyEl.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(r?.error || 'ไม่พบข้อมูลใบสมัครจากรหัสหรือเลข 13 หลักที่ระบุ')}</div></div>`;
        return;
      }
      const app = r.application;
      const normQ = U.normalizeIdentityId(q);
      const isSearchedByCode = /^UBN69-/i.test(q);
      const autoVerifiedCid = (!isSearchedByCode && U.isValidApplicantId(normQ, true)) ? normQ : '';
      bodyEl.innerHTML = renderNameEngravingVerificationCardHtml(app, 'resModalFix', autoVerifiedCid);
      bindNameEngravingVerificationCard(bodyEl, app, 'resModalFix', () => {
        doLookup(q);
      });
      const toggleBtn = bodyEl.querySelector('#resModalFix_btnToggleFix');
      const formEl = bodyEl.querySelector('#resModalFix_fixForm');
      if (formEl && formEl.classList.contains('hidden') && toggleBtn) {
        toggleBtn.click();
      }
    };

    lookupForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      doLookup(qInp?.value);
    });
    if (prefillCode) doLookup(prefillCode);
  }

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

            <!-- ด่านที่ 1: ระบบป้องกันชื่อ–สกุลผิด (จับคำนำหน้าซ้ำ + ภาพจำลองป้ายสลักจริง + พิมพ์ยืนยันซ้ำ 2 ครั้ง + ติ๊กรับรองตัวสะกด) -->
            <div class="plaque-guard-box" aria-label="ตรวจสอบตัวสะกดชื่อ–สกุลที่จะสลักบนโล่รางวัล">
              <div class="plaque-guard-title">
                ${U.icon('award', 18)} ตรวจสอบตัวสะกดชื่อ–สกุลก่อนสลักลงโล่รางวัลเกียรติยศ (ป้องกันพิมพ์ชื่อผิด)
              </div>
              <div id="sc_nameDupWarn" class="hidden" style="margin-bottom:10px;" aria-live="polite"></div>

              <div class="plaque-specimen">
                <div class="plaque-specimen-inner">
                  <div class="plaque-specimen-caption">ภาพจำลองชื่อ–สกุลที่จะสลักจริงบนโล่รางวัลเกียรติยศ (อัปเดตทันทีขณะพิมพ์)</div>
                  <div class="plaque-specimen-name" id="sc_plaquePreviewName">กรุณากรอกคำนำหน้า ชื่อ และนามสกุลด้านบน</div>
                  <div class="plaque-specimen-award">${esc(award.name)} • งานวันครู ครั้งที่ 71 พ.ศ. 2570</div>
                </div>
              </div>

              <div class="field" style="margin-bottom:12px;">
                <label for="sc_confirmFullName">พิมพ์ยืนยัน “ชื่อ นามสกุล” อีกครั้งเพื่อป้องกันตัวสะกดผิด (ไม่ต้องใส่คำนำหน้า) <span class="req">*</span></label>
                <input type="text" id="sc_confirmFullName" value="${esc(prev.firstName && prev.lastName ? `${prev.firstName} ${prev.lastName}` : '')}" placeholder="เช่น สมชาย ใจดี (พิมพ์ซ้ำให้ตรงกับช่องชื่อและนามสกุลด้านบน)" autocomplete="off" required aria-invalid="false">
                <div id="sc_confirmNameState" aria-live="polite">
                  <span class="name-match-pill is-idle">กรุณาพิมพ์ยืนยันชื่อและนามสกุลซ้ำอีกครั้งเพื่อตรวจสอบตัวสะกด</span>
                </div>
              </div>

              <label class="check-box-row" style="background:#FFFFFF; border-color:#CFC2E8; margin:0;">
                <input type="checkbox" id="sc_chkNameSpelling" required>
                <span><strong>รับรองความถูกต้องของตัวสะกดชื่อ–สกุล:</strong> ข้าพเจ้าได้ตรวจสอบคำนำหน้า ชื่อ และนามสกุลบนภาพจำลองป้ายโล่รางวัลด้านบนแล้ว ยืนยันว่าสะกดถูกต้องครบถ้วนทุกตัวอักษรและไม่มีคำนำหน้าซ้ำ</span>
              </label>
            </div>

            <!-- กล่องแจ้งเตือนอัตโนมัติทันทีเมื่อพิมพ์ชื่อตรงกับผู้เคยได้รับเพชรเสมา 2568 (48 ราย) -->
            <div id="livePastPsWarning" class="hidden" style="margin-bottom:16px;"></div>

            <div class="form-grid" style="margin-bottom:16px;">
              <div class="field">
                <label for="sc_citizenId">เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ${isNom ? '(ผู้ได้รับการเสนอชื่อ)' : ''} <span class="req">*</span></label>
                <input type="text" id="sc_citizenId" value="${esc(prev.citizenId ? (prev.isForeignWorkPermit ? U.normalizeIdentityId(prev.citizenId) : U.formatCitizenId(prev.citizenId)) : '')}" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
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
              citizenId: U.normalizeIdentityId(root.querySelector('#sc_citizenId').value),
              isForeignWorkPermit: !!root.querySelector('#sc_isForeignWp')?.checked,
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

    // ด่านที่ 1: Live Duplicate Prefix Detector + Plaque Preview + Double-Entry Match
    const nameDupWarnEl = root.querySelector('#sc_nameDupWarn');
    const plaquePrevNameEl = root.querySelector('#sc_plaquePreviewName');
    const confirmFullNameEl = root.querySelector('#sc_confirmFullName');
    const confirmNameStateEl = root.querySelector('#sc_confirmNameState');

    const normalizeNameCmp = (s) => String(s || '').trim().replace(/\s+/g, ' ');
    const isConfirmNameMatching = () => {
      const p = readScPrefix();
      const f = fnEl.value.trim().replace(/\s+/g, ' ');
      const l = lnEl.value.trim().replace(/\s+/g, ' ');
      const typed = normalizeNameCmp(confirmFullNameEl?.value || '');
      if (!f || !l || !typed) return false;
      const expectedShort = normalizeNameCmp(`${f} ${l}`);
      const expectedFull = normalizeNameCmp(buildEngravedFullName(p, f, l));
      return typed === expectedShort || typed === expectedFull;
    };

    const syncNameProtectionGate = (showMismatchError = false) => {
      const p = readScPrefix();
      const f = fnEl.value.trim();
      const l = lnEl.value.trim();
      const dup = detectDuplicatePrefixIssue(p, f);

      if (nameDupWarnEl) {
        if (dup.hasIssue) {
          nameDupWarnEl.classList.remove('hidden');
          nameDupWarnEl.innerHTML = `
            <div class="notice err" style="margin:0; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="display:flex; gap:8px; align-items:flex-start;">
                ${U.icon('alertCircle', 18)}
                <div><strong>ตรวจพบความผิดปกติของชื่อ–สกุล:</strong> ${esc(dup.message)}</div>
              </div>
              ${dup.suggestedFirstName ? `<button type="button" class="btn btn-secondary btn-sm" id="btnAutoFixPrefixDup">แก้ไขคำนำหน้าซ้ำอัตโนมัติ</button>` : ''}
            </div>
          `;
          nameDupWarnEl.querySelector('#btnAutoFixPrefixDup')?.addEventListener('click', () => {
            fnEl.value = dup.suggestedFirstName;
            syncNameProtectionGate(false);
            checkLivePastPS();
          });
        } else {
          nameDupWarnEl.classList.add('hidden');
          nameDupWarnEl.innerHTML = '';
        }
      }

      if (plaquePrevNameEl) {
        const preview = buildEngravedFullName(p, f, l);
        plaquePrevNameEl.textContent = preview || 'กรุณากรอกคำนำหน้า ชื่อ และนามสกุลด้านบน';
      }

      if (confirmFullNameEl && confirmNameStateEl) {
        const typed = normalizeNameCmp(confirmFullNameEl.value);
        if (!typed) {
          confirmFullNameEl.setAttribute('aria-invalid', showMismatchError ? 'true' : 'false');
          confirmNameStateEl.innerHTML = showMismatchError
            ? '<span class="name-match-pill is-err">กรุณาพิมพ์ยืนยันชื่อและนามสกุลซ้ำอีกครั้ง</span>'
            : '<span class="name-match-pill is-idle">กรุณาพิมพ์ยืนยันชื่อและนามสกุลซ้ำอีกครั้งเพื่อตรวจสอบตัวสะกด</span>';
        } else if (isConfirmNameMatching()) {
          confirmFullNameEl.setAttribute('aria-invalid', 'false');
          confirmNameStateEl.innerHTML = '<span class="name-match-pill is-ok">✓ ตัวสะกดชื่อ–นามสกุลตรงกัน 100% พร้อมจัดทำโล่รางวัล</span>';
        } else if (showMismatchError) {
          confirmFullNameEl.setAttribute('aria-invalid', 'true');
          confirmNameStateEl.innerHTML = `<span class="name-match-pill is-err">✗ ชื่อ–นามสกุลยังไม่ตรงกัน กรุณาตรวจสอบตัวสะกดให้ตรงกับ “${esc(normalizeNameCmp(`${f} ${l}`))}”</span>`;
        } else {
          confirmFullNameEl.setAttribute('aria-invalid', 'false');
          confirmNameStateEl.innerHTML = '<span class="name-match-pill is-idle">กำลังพิมพ์ยืนยันชื่อ–นามสกุล... (ตรวจสอบเมื่อพิมพ์เสร็จ)</span>';
        }
      }
    };

    [prefixSelEl, prefixOtherEl, fnEl, lnEl].forEach(el => {
      el?.addEventListener('input', () => syncNameProtectionGate(false));
      el?.addEventListener('change', () => syncNameProtectionGate(false));
    });
    confirmFullNameEl?.addEventListener('input', () => {
      if (isConfirmNameMatching()) syncNameProtectionGate(false);
      else if (confirmFullNameEl.getAttribute('aria-invalid') === 'true') syncNameProtectionGate(false);
    });
    confirmFullNameEl?.addEventListener('blur', () => {
      if (confirmFullNameEl.value.trim()) syncNameProtectionGate(true);
    });
    syncNameProtectionGate(false);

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
        cidEl.placeholder = 'เช่น 0169340000081 หรือเลข Work Permit / Passport';
        const norm = U.normalizeIdentityId(cidEl.value);
        // ลบขีดรูปแบบบัตร ปชช. ออกอัตโนมัติเมื่อติ๊กครูต่างชาติ เพื่อแสดงเลข Work Permit จริงตรงตามบัตร
        if (cidEl.value.includes('-') && /^[0-9\-]+$/.test(cidEl.value.trim())) {
          cidEl.value = norm;
        }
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
      // เลขใบอนุญาตทำงานของกรมการจัดหางาน (Work Permit 13 หลัก) มักขึ้นต้นด้วยเลข 0 (บัตร ปชช. ไทยไม่ขึ้นต้นด้วย 0)
      if (/^0\d{12}$/.test(digits)) {
        if (wpChkEl) wpChkEl.checked = true;
        cidEl.value = digits;
        syncCidValidation();
        return;
      }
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
      const dupCheck = detectDuplicatePrefixIssue(prefix, firstName);
      if (dupCheck.hasIssue) {
        syncNameProtectionGate(true);
        window.App.toast(dupCheck.message, 'err');
        fnEl.focus();
        return;
      }
      if (!isConfirmNameMatching()) {
        syncNameProtectionGate(true);
        window.App.toast('กรุณาพิมพ์ยืนยัน “ชื่อ นามสกุล” ในช่องยืนยันให้ตรงกับด้านบนทุกตัวอักษร', 'err');
        confirmFullNameEl?.focus();
        return;
      }
      if (!root.querySelector('#sc_chkNameSpelling')?.checked) {
        window.App.toast('กรุณาติ๊กยืนยันรับรองความถูกต้องของตัวสะกดชื่อ–สกุลบนภาพจำลองป้ายโล่รางวัล', 'err');
        root.querySelector('#sc_chkNameSpelling')?.focus();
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
          isForeignWorkPermit: isForeignWorkPermit || /^0\d{12}$/.test(citizenId) || /[A-Z]/.test(citizenId),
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
                <strong>ผ่านการคัดกรองคุณสมบัติเบื้องต้นเรียบร้อยแล้ว:</strong> ${esc(buildEngravedFullName(sc.prefix, sc.firstName, sc.lastName))} •
                ${sc.isForeignWorkPermit ? `เลข Work Permit / Passport <span class="tabular">${esc(sc.citizenId)}</span>` : `เลข ปชช. <span class="tabular">${U.formatCitizenId(sc.citizenId)}</span>`} •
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

      const sc = applyState.screenedData || {};
      const receiptData = Object.assign({}, fin, {
        awardCode: fin.awardCode || award.code,
        citizenId: sc.citizenId || '',
        prefix: sc.prefix || '',
        firstName: sc.firstName || '',
        lastName: sc.lastName || '',
        position: fin.position || (ctx.formSnapshot?.position || ''),
        schoolOrOrg: fin.schoolOrOrg || (ctx.formSnapshot?.schoolOrOrg || ''),
        phone: fin.phone || (ctx.formSnapshot?.phone || '')
      });
      applyState.receipt = receiptData;
      applyState.stage = 'receipt';
      applyState.pendingRetry = null;
      applyState.files = {};
      applyState.surveyScores = { q1_ease: 0, q2_speed: 0, q3_clarity: 0, q4_design: 0, q5_overall: 0 };
      applyState.surveySuggestion = '';
      await window.App.refreshBootstrap();
      window.App.toast(`ส่งใบสมัครและบันทึกแบบประเมินเรียบร้อย รหัสของท่านคือ ${fin.appCode}`, 'ok');
      renderApplicationReceipt(root, receiptData, appState);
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

          <!-- บริการอำนวยความสะดวกสั่งจองจัดทำโล่รางวัลเกียรติยศล่วงหน้า (เฉพาะ 2 รูปแบบโล่รางวัล — ไม่เอ่ยถึงเกียรติบัตร) -->
          <div class="preorder-service-card no-print" id="receiptPreOrderCard">
            <div class="preorder-service-head">
              <h3>${U.icon('award', 20)} บริการอำนวยความสะดวกสั่งจองจัดทำโล่รางวัลเกียรติยศล่วงหน้า</h3>
              <p>
                เพื่อให้การจัดทำโล่รางวัลเกียรติยศเสร็จทันพิธีมอบรางวัลใน<span class="nowrap">งานวันครู ครั้งที่ 71</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span>)
                ซึ่งภายหลังประกาศผลการคัดเลือก (<span class="nowrap">ภายในวันที่ 4 มกราคม 2570</span>) จะมีระยะเวลาดำเนินการผลิตเพียง <span class="nowrap">10 วันทำการ</span> —
                ทั้งนี้ หากท่านไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ <span class="nowrap">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span>จะดำเนินการ<strong>คืนค่าใช้จ่ายเต็มจำนวน 100%</strong>
              </p>
            </div>
            <div class="preorder-service-body" id="receiptPreOrderBody">
              <div class="preorder-options-grid">
                <div class="preorder-option-tile">
                  <div>
                    <div style="font-size:1.05rem; font-weight:800; color:var(--purple-950); margin-bottom:6px;">โล่รางวัลเกียรติยศ</div>
                    <div class="preorder-option-price">1,000 บาท</div>
                    <p style="margin:8px 0 0; font-size:0.86rem; color:var(--ink-secondary); line-height:1.58;">โล่รางวัลเกียรติยศสลักชื่อ–นามสกุลและประเภทรางวัลอย่างประณีตสมเกียรติ สำหรับเข้ารับในงานวันครู ครั้งที่ 71</p>
                  </div>
                  <button type="button" class="btn btn-primary" data-preorder-pick="plaque">${U.icon('checkCircle', 16)} สั่งจองโล่รางวัลเกียรติยศ (1,000 บาท)</button>
                </div>
                <div class="preorder-option-tile is-featured">
                  <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                      <span style="font-size:1.05rem; font-weight:800; color:var(--purple-950);">โล่พร้อมกล่อง</span>
                      <span class="badge badge-gold">ยอดนิยม</span>
                    </div>
                    <div class="preorder-option-price">1,200 บาท</div>
                    <p style="margin:8px 0 0; font-size:0.86rem; color:var(--ink-secondary); line-height:1.58;">โล่รางวัลเกียรติยศบรรจุในกล่องอย่างดี แข็งแรง สง่างาม และสะดวกในการเก็บรักษา</p>
                  </div>
                  <button type="button" class="btn btn-gold" data-preorder-pick="plaqueBox">${U.icon('checkCircle', 16)} สั่งจองโล่พร้อมกล่อง (1,200 บาท)</button>
                </div>
              </div>
              <div style="text-align:center;">
                <button type="button" class="btn btn-secondary" id="btnDeclinePreOrder">
                  ยังไม่สะดวกจองตอนนี้ (ค่อยแจ้งความประสงค์หลังประกาศผล 4 มกราคม 2570 — มี 2 รูปแบบโล่รางวัลเช่นเดิม)
                </button>
              </div>
              <div id="receiptPreOrderHost" style="margin-top:18px;"></div>
            </div>
          </div>
        </div>
      </section>
    `;

    root.querySelector('#btnDeclinePreOrder')?.addEventListener('click', () => {
      // บันทึกสถานะไว้ในระบบเพื่อแจ้งเตือนทางอีเมลอีกครั้งเมื่อเจ้าหน้าที่ตรวจเอกสารเบื้องต้นผ่านแล้ว
      if (rec.appCode && rec.citizenId) {
        window.ApiClient.call('recordPreOrderDeferred', { appCode: rec.appCode, citizenId: rec.citizenId }).catch(() => {});
      }
      const body = root.querySelector('#receiptPreOrderBody');
      if (body) {
        body.innerHTML = `
          <div class="notice info" style="margin:0;">
            ${U.icon('checkCircle', 18)}
            <div>
              <strong>รับทราบความประสงค์เรียบร้อยแล้ว</strong><br>
              เมื่อเจ้าหน้าที่ตรวจสอบคุณสมบัติและเอกสารเบื้องต้นของท่านผ่านแล้ว ระบบจะจัดส่งอีเมลแจ้งลิงก์บริการสั่งจองโล่รางวัลเกียรติยศล่วงหน้าให้ท่านอีกครั้งเผื่อเปลี่ยนใจ
              หรือหากยังไม่สะดวก สามารถรอแจ้งความประสงค์ภายหลังประกาศผลการคัดเลือก <span class="nowrap">ภายในวันที่ 4 มกราคม 2570</span> ได้เช่นเดิม (มี 2 รูปแบบโล่รางวัลเกียรติยศ: <strong>โล่รางวัล 1,000 บาท</strong> และ <strong>โล่พร้อมกล่อง 1,200 บาท</strong>) โดยใช้เลขประจำตัวประชาชน 13 หลัก หรือรหัสใบสมัคร <strong>${esc(rec.appCode)}</strong>
            </div>
          </div>
        `;
      }
    });

    root.querySelectorAll('[data-preorder-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pick = btn.getAttribute('data-preorder-pick');
        const pHost = root.querySelector('#receiptPreOrderHost');
        if (!pHost) return;
        const aw = D.getAwardByCode(rec.awardCode || 'RT');
        const settingsNow = appState?.bootstrap?.settings || {};
        const preWinner = {
          appCode: rec.appCode,
          awardCode: aw.code,
          awardName: rec.awardName || aw.name,
          prefix: rec.prefix || '',
          firstName: rec.firstName || '',
          lastName: rec.lastName || '',
          fullName: rec.fullName || '',
          position: rec.position || '',
          schoolOrOrg: rec.schoolOrOrg || '',
          phone: rec.phone || '',
          nominatorName: rec.nominatorName || '',
          nominatorPhone: rec.nominatorPhone || '',
          signer: aw.signer || '',
          attendanceRule: aw.attendanceRule || 'flexible',
          allowShipping: aw.code === 'RT' || aw.code === 'KN',
          isEarlyConfirm: true,
          isPreOrder: true
        };
        const preFeeCfg = {
          certOptionEnabled: false,
          certFee: 0,
          plaqueFee: Number(settingsNow.plaqueFeeAmount) > 0 ? Number(settingsNow.plaqueFeeAmount) : 1000,
          plaqueBoxFee: Number(settingsNow.plaqueBoxFeeAmount) > 0 ? Number(settingsNow.plaqueBoxFeeAmount) : 1200,
          shippingFee: Number(settingsNow.shippingFeeAmount) > 0 ? Number(settingsNow.shippingFeeAmount) : 100,
          allowShipping: aw.code === 'RT' || aw.code === 'KN',
          announcementDateText: U.formatAnnouncementDateLabel(settingsNow.announcementDateText),
          isPreOrder: true,
          preselectPlaque: pick
        };
        renderWinnerConfirmationForm(pHost, preWinner, preFeeCfg, null, rec.citizenId || '', false);
        pHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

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
    const photoSrc = U.getSafeImageUrl ? U.getSafeImageUrl(app.photoUrl) : (app.photoUrl || '');

    // โหมดแสดงผลมาตรฐานสำหรับผู้สมัครทุกราย: ไม่เปิดเผยรายละเอียดคะแนนดิบ แสดงเฉพาะสถานะ "ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป"
    if (card.displayMode === 'pass_95_plus' || app.isWinnerPublished || app.status === 'ผ่านการคัดเลือก') {
      const resultBadgeText = card.resultSummaryText || 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป';
      return `
        <div class="eval-public-card" id="publicEvalCardBox">
          <div class="eval-public-head">
            <div style="display:flex; gap:14px; align-items:center; flex-wrap:wrap;">
              ${photoSrc ? `<img src="${esc(photoSrc)}" alt="รูปผู้สมัคร" class="eval-public-photo" onerror="this.style.display='none'">` : ''}
              <div>
                <div style="font-size:0.8rem; color:#FDE047; font-weight:700; margin-bottom:2px;">ผลการประเมินรางวัลบุคลากรดีเด่น ประจำปี 2569</div>
                <h3 style="margin:0; color:#FFFFFF; font-size:1.22rem;">${esc(app.fullName)}</h3>
                <div style="font-size:0.88rem; color:#E9E2F8; margin-top:2px;">
                  รหัส <strong class="tabular">${esc(app.appCode)}</strong> • ${esc(app.awardName)}
                </div>
                ${app.originalAwardName ? `<div style="margin-top:4px;"><span class="badge badge-gold">โอนสิทธิ์จาก ${esc(app.originalAwardName)}</span></div>` : ''}
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.78rem; color:#E9E2F8;">สถานะผลการประเมิน</div>
              <div style="font-size:1.28rem; font-weight:800; color:#FDE047; line-height:1.25; margin:2px 0 6px;">${esc(resultBadgeText)}</div>
              <span class="badge badge-green" style="font-size:0.84rem;">ผ่านการประเมิน ✓</span>
            </div>
          </div>
          <div class="eval-public-body">
            <div class="notice ok" style="margin:0;">
              ${U.icon('checkCircle', 20)}
              <div>
                <strong>สถานะ: ${esc(resultBadgeText)}</strong><br>
                ท่านมีรายชื่อในประกาศรายชื่อผู้ผ่านการประเมิน (เรียงลำดับตามตัวอักษร) หากไม่มีผู้ใดคัดค้าน<strong>ภายในวันที่ 3 มกราคม 2570</strong> ท่านจะถือเป็นผู้ได้รับรางวัลอย่างเป็นทางการ เพื่อเข้ารับรางวัลใน<span class="nowrap">งานวันครู ครั้งที่ 71 พ.ศ. 2570</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span>)
              </div>
            </div>
          </div>
        </div>
      `;
    }
    return '';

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
    const statusAnnDateText = U.formatAnnouncementDateLabel(settingsStatus.announcementDateText);

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตรวจสอบสถานะใบสมัคร ผลการประเมิน และแจ้งแก้ไขข้อมูล</h1>
          <p>กรอกรหัสใบสมัคร (เช่น UBN69-PS-0001), เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit (ครูต่างชาติ) เพื่อตรวจสอบรายละเอียดเบื้องต้น สถานะผลการประเมิน และแจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล หรือประเภทตามประกาศ</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <div class="panel" style="max-width:880px; margin:0 auto;">
            <form id="statusSearchForm" class="filter-bar" style="margin-bottom:0;">
              <input type="text" id="statusQueryInput" value="${esc(prefillCode)}" placeholder="กรอกรหัสใบสมัคร, เลข ปชช. 13 หลัก หรือเลข Work Permit (ครูต่างชาติ)" required>
              <button type="submit" class="btn btn-primary">${U.icon('search', 17)} ตรวจสอบสถานะ</button>
            </form>
            <div class="status-search-hints">
              ${window.ApiClient.isDemoMode()
                ? '<div>รหัสตัวอย่างสำหรับทดลองค้นหา: <strong>UBN69-PS-0001</strong>, <strong>UBN69-RT-0001</strong>, <strong>UBN69-KN-0001</strong>, <strong>UBN69-PC-0001</strong>, <strong>UBN69-JR-0001</strong></div>'
                : `<div>ตรวจสอบสถานะรายละเอียดเบื้องต้น และแจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล หรือประเภทตามประกาศได้ตลอด 24 ชั่วโมง</div>
                   <div>• ผู้ผ่านการประเมินจะแสดงสถานะ <strong>“ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป”</strong> (สงวนรายละเอียดคะแนนรายบุคคล)</div>`}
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
            <span class="badge ${app.isWinnerPublished || app.status === 'ผ่านการคัดเลือก' ? 'badge-green' : meta.cls}" style="font-size:0.88rem; padding:6px 14px;">${esc(app.isWinnerPublished || app.status === 'ผ่านการคัดเลือก' ? '✓ ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป' : meta.label)}</span>
          </div>

          <div class="table-wrap" style="margin-bottom:16px;">
            <table class="data-table">
              <tbody>
                <tr><th style="width:34%;">ประเภทบุคลากร / กลุ่มสาระฯ</th><td>${esc(app.personnelType)} ${app.subCategory ? '— ' + esc(U.formatSubCategoryLabel(app.subCategory)) : ''}</td></tr>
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

          ${renderNameEngravingVerificationCardHtml(app, 'stNameFix')}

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

      // Bind ด่านที่ 2: แจ้งขอแก้ไขตัวสะกดชื่อ–สกุลจากหน้าตรวจสอบสถานะ
      bindNameEngravingVerificationCard(resArea, app, 'stNameFix', async () => {
        await runLookup(app.appCode);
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
  // 4. หน้าประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป (RESULTS)
  // ==========================================================================
  async function renderResults(root, appState = {}) {
    clearCountdown();
    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป</h1>
          <p>การคัดเลือกรางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา ประจำปี 2569 • งานวันครู ครั้งที่ 71 พ.ศ. 2570 (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span>)</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container" id="resultsBody">
          <div class="loading-shell"><div class="spinner"></div><p>กำลังโหลดรายชื่อประกาศผล...</p></div>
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
    const resAnnDateText = U.formatAnnouncementDateLabel(res.announcementDateText || appState.bootstrap?.settings?.announcementDateText);
    const dateUnlocked = U.isAnnouncementDateReached(resAnnUnlockIso) && res.announcementDateUnlocked !== false;
    if (!dateUnlocked || !res.announcementPublished) {
      body.innerHTML = `
        <div class="panel" style="max-width:760px; margin:0 auto; text-align:center; padding:42px 28px;">
          <div style="color:var(--purple-800); margin-bottom:12px;">${U.icon('lock', 46)}</div>
          <h2 style="margin:0 0 8px; color:var(--purple-950);">ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป</h2>
          <p style="color:var(--ink-secondary); margin:0 0 6px; max-width:60ch; margin-left:auto; margin-right:auto;">
            สำนักงานศึกษาธิการจังหวัดอุบลราชธานี จะเปิดเผยแพร่รายชื่อผู้ผ่านการประเมินอย่างเป็นทางการ
            <strong><span class="nowrap">1 มกราคม 2570 เวลา 00.00 น.</span></strong> (<span class="nowrap">${esc(resAnnDateText)}</span>)
          </p>
          ${!dateUnlocked ? `
            <div style="margin-top:16px; font-size:0.86rem; font-weight:600; color:var(--purple-900);">นับถอยหลังสู่เวลาเปิดเผยแพร่ประกาศรายชื่อ:</div>
            <div id="resultsCountdownBoxes" class="countdown-strip"></div>
          ` : '<p style="color:var(--warn-ink); font-weight:600; margin:14px 0 20px;">ขณะนี้อยู่ระหว่างรอผู้ดูแลระบบกดเผยแพร่ประกาศผลอย่างเป็นทางการ</p>'}
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <a href="#status" class="btn btn-primary" data-route="status">${U.icon('search', 16)} ตรวจสอบสถานะใบสมัครของท่าน</a>
            <a href="#home" class="btn btn-secondary" data-route="home">กลับหน้าหลัก</a>
          </div>
        </div>
      `;
      if (!dateUnlocked) {
        startCountdownLoop(resAnnUnlockIso, 'resultsCountdownBoxes', 'boxes', () => {
          renderResults(root, appState);
        });
      }
      return;
    }

    const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
    const winners = (res.winners || []).slice().sort((a, b) => {
      const oa = awardOrder[a.awardCode] || 99;
      const ob = awardOrder[b.awardCode] || 99;
      if (oa !== ob) return oa - ob;
      return U.sortThaiAlphabetical(a, b);
    });

    const awardCounts = { PS: 0, RT: 0, KN: 0, PC: 0, JR: 0 };
    const ptCounts = { 'ประเภทผู้บริหาร': 0, 'ประเภทครู': 0, 'ประเภทบุคลากร': 0, 'ประเภทศึกษานิเทศก์': 0 };
    let confirmedWinnersCount = 0;
    let pendingWinnersCount = 0;
    winners.forEach(w => {
      if (awardCounts[w.awardCode] !== undefined) awardCounts[w.awardCode]++;
      const ptKey = String(w.personnelType || '').trim();
      if (ptCounts[ptKey] !== undefined) ptCounts[ptKey]++;
      if (w.confirmed) confirmedWinnersCount++;
      else pendingWinnersCount++;
    });
    const bentoMeta = {
      PS: { accent: '#B45309', soft: '#FEF3C7', cls: 'is-ps', shortTag: 'รางวัลเกียรติยศสูงสุด' },
      RT: { accent: '#5B21B6', soft: '#EDE9FE', cls: '', shortTag: 'ระดับจังหวัด' },
      KN: { accent: '#047857', soft: '#D1FAE5', cls: '', shortTag: 'ผู้ทำคุณประโยชน์' },
      PC: { accent: '#1D4ED8', soft: '#DBEAFE', cls: '', shortTag: 'ครูอาวุโส/เกษียณ' },
      JR: { accent: '#9D174D', soft: '#FCE7F3', cls: 'is-jr-span is-last-odd', shortTag: 'ผู้มีจริยธรรมดีเด่น' }
    };
    const totalWinners = winners.length;

    body.innerHTML = `
      <div class="results-official-banner">
        <h3>${U.icon('award', 20)} ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป (จำนวน ${totalWinners.toLocaleString()} ราย)</h3>
        <ul>
          <li><strong>หมายเหตุการจัดเรียงรายชื่อ:</strong> รายชื่อที่ประกาศนี้<strong>จัดเรียงลำดับตามตัวอักษร (ก–ฮ)</strong> แยกตามประเภทรางวัล</li>
          <li><strong>ขอให้ผู้ผ่านการคัดเลือกตรวจสอบความถูกต้อง:</strong> โปรดตรวจสอบ <strong>คำนำหน้าชื่อ ชื่อ–นามสกุล และประเภทตามประกาศ</strong> <strong>ภายในวันที่ 3 มกราคม 2570 เพื่อนำไปจัดทำเกียรติบัตรและโล่รางวัล</strong> หากพบไม่ถูกต้อง กรุณากดปุ่ม <strong>“แจ้งขอแก้ไขคำนำหน้า / ชื่อ–สกุล / ประเภท”</strong> ด้านล่าง (ต้องยืนยันตัวตนด้วยรหัสใบสมัครหรือเลขประจำตัวประชาชน 13 หลักเพื่อปลดล็อก)</li>
          <li><strong>เปิดตอบรับการเข้ารับรางวัลครบทั้ง 5 ประเภทรางวัล (ภายในวันที่ 3 มกราคม 2570):</strong> สามารถกดยืนยันการเข้ารับรางวัล พร้อมเลือกรับ <strong>เกียรติบัตร (100 บาท)</strong> / <strong>โล่รางวัล (1,000 บาท)</strong> / <strong>โล่รางวัลพร้อมกล่อง (1,200 บาท)</strong> ได้ทันที</li>
        </ul>
      </div>

      <section class="results-bento-grid" aria-label="สรุปจำนวนผู้ผ่านการประเมินแยกตามประเภทรางวัล">
        <button type="button" class="bento-total-card is-active" data-bento-award="ALL">
          <div>
            <span class="bento-total-kicker">${U.icon('award', 15)} สรุปยอดผู้ผ่านการประเมินทั้งหมด</span>
            <div style="margin-top:8px;">
              <span class="bento-total-num">${totalWinners.toLocaleString()}</span><span class="bento-total-unit">ราย</span>
            </div>
            <div style="font-size:0.79rem; color:#DDD0F8; margin-top:4px;"><span class="tw">ครบทั้ง 5 ประเภทรางวัล</span> • <span class="tw">แตะการ์ดเพื่อกรองรายชื่อ</span></div>
          </div>
          <div class="bento-pt-pills">
            <span class="bento-pt-pill"><span>ผู้บริหาร</span><strong>${ptCounts['ประเภทผู้บริหาร'].toLocaleString()}</strong></span>
            <span class="bento-pt-pill"><span>ครู</span><strong>${ptCounts['ประเภทครู'].toLocaleString()}</strong></span>
            <span class="bento-pt-pill"><span>บุคลากร</span><strong>${ptCounts['ประเภทบุคลากร'].toLocaleString()}</strong></span>
            <span class="bento-pt-pill"><span>ศึกษานิเทศก์</span><strong>${ptCounts['ประเภทศึกษานิเทศก์'].toLocaleString()}</strong></span>
          </div>
        </button>
        ${D.AWARDS.map(a => {
          const cnt = awardCounts[a.code] || 0;
          const pct = totalWinners > 0 ? ((cnt / totalWinners) * 100).toFixed(1) : '0.0';
          const bm = bentoMeta[a.code] || { accent: '#5B21B6', soft: '#EDE9FE', cls: '', shortTag: '' };
          return `
            <button type="button" class="bento-award-card ${bm.cls}" data-bento-award="${a.code}" style="--bento-accent:${bm.accent}; --bento-soft:${bm.soft};">
              <div class="bento-award-top">
                <span class="bento-award-code">${a.code} • ${esc(bm.shortTag)}</span>
                <span class="bento-award-pct">${pct}%</span>
              </div>
              <div class="bento-award-name">${esc(a.name)}</div>
              <div class="bento-award-bottom">
                <span class="bento-award-count">${cnt.toLocaleString()}<small>ราย</small></span>
                <span class="bento-award-cta">แตะดูรายชื่อ →</span>
              </div>
            </button>
          `;
        }).join('')}
      </section>

      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('award', 20)} รายชื่อผู้ผ่านการประเมิน (เรียงลำดับตามตัวอักษร ก–ฮ • ${totalWinners.toLocaleString()} ราย)</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btnOpenPublicCorrectionModal">${U.icon('edit', 15)} แจ้งขอแก้ไขคำนำหน้า / ชื่อ–สกุล / ประเภท</button>
            ${res.confirmationOpen
              ? `<a href="#confirm" class="btn btn-gold btn-sm" data-route="confirm">${U.icon('checkCircle', 16)} ตอบรับรางวัล (ครบ 5 รางวัล + เกียรติบัตร/โล่)</a>`
              : `<span class="badge badge-amber">ระบบตอบรับเปิดพร้อมประกาศผล</span>`}
            <a href="#status" class="btn btn-secondary btn-sm" data-route="status">${U.icon('search', 15)} ตรวจสอบสถานะรายบุคคล</a>
          </div>
        </div>

        <div class="filter-bar">
          <input type="search" id="resSearch" placeholder="ค้นหาด้วยชื่อ–สกุล, รหัสใบสมัคร หรือสถานศึกษา...">
          <select id="resAwardFilter">
            <option value="ALL">ทุกประเภทรางวัล (5 ประเภท • ${totalWinners.toLocaleString()} ราย)</option>
            ${D.AWARDS.map(a => `<option value="${a.code}">${esc(a.name)} (${(awardCounts[a.code] || 0).toLocaleString()} ราย)</option>`).join('')}
          </select>
          <select id="resPTypeFilter">
            <option value="ALL">ทุกประเภทตามประกาศ (4 ประเภท)</option>
            ${D.PERSONNEL_TYPES.map(pt => `<option value="${esc(pt.value)}">${esc(pt.value)} (${(ptCounts[pt.value] || 0).toLocaleString()} ราย)</option>`).join('')}
          </select>
          <select id="resAgencyFilter">
            <option value="ALL">ทุกหน่วยงาน (16 หน่วยงาน)</option>
            ${D.AGENCIES.map(ag => `<option value="${esc(ag)}">${esc(ag)}</option>`).join('')}
          </select>
          <select id="resConfirmFilter" aria-label="กรองตามสถานะการตอบรับรางวัล">
            <option value="ALL">ทุกสถานะการตอบรับ (${totalWinners.toLocaleString()} ราย)</option>
            <option value="CONFIRMED">ตอบรับแล้ว (${confirmedWinnersCount.toLocaleString()} ราย)</option>
            <option value="PENDING">รอการตอบรับ (${pendingWinnersCount.toLocaleString()} ราย)</option>
          </select>
        </div>

        <div id="resCountBar" style="font-size:0.85rem; color:var(--ink-secondary); margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;"></div>

        <div class="table-wrap">
          <table class="data-table results-table">
            <thead>
              <tr>
                <th style="width:58px;">ลำดับ</th>
                <th>รหัสใบสมัคร</th>
                <th>ประเภทรางวัล</th>
                <th>คำนำหน้า ชื่อ–สกุล / ตำแหน่ง</th>
                <th>ประเภทตามประกาศ / กลุ่มสาระ</th>
                <th>สถานศึกษา / หน่วยงานต้นสังกัด</th>
                <th>ผลการประเมิน</th>
                <th>สถานะตอบรับ</th>
              </tr>
            </thead>
            <tbody id="resTableBody"></tbody>
          </table>
        </div>
        <div id="resPagerBar" style="margin-top:12px;"></div>
        ${res.announcementNote ? `<p style="margin:14px 0 0; font-size:0.86rem; color:var(--ink-muted);">หมายเหตุเพิ่มเติม: ${esc(res.announcementNote)}</p>` : ''}
      </div>
    `;

    let resPage = 1;
    const RES_PAGE_SIZE = 100;
    let showAllRows = false;

    const renderTable = () => {
      const q = (body.querySelector('#resSearch').value || '').trim().toLowerCase();
      const aw = body.querySelector('#resAwardFilter').value;
      const pt = body.querySelector('#resPTypeFilter').value;
      const ag = body.querySelector('#resAgencyFilter').value;
      const cf = body.querySelector('#resConfirmFilter')?.value || 'ALL';
      const filtered = winners.filter(w => {
        if (aw !== 'ALL' && w.awardCode !== aw) return false;
        if (pt !== 'ALL' && w.personnelType !== pt) return false;
        if (ag !== 'ALL' && w.agency !== ag) return false;
        if (cf === 'CONFIRMED' && !w.confirmed) return false;
        if (cf === 'PENDING' && w.confirmed) return false;
        if (q) {
          const hay = `${w.appCode} ${w.fullName} ${w.schoolOrOrg} ${w.position} ${w.agency} ${w.personnelType || ''} ${w.subCategory || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const rankCounters = {};
      const indexed = filtered.map(w => {
        rankCounters[w.awardCode] = (rankCounters[w.awardCode] || 0) + 1;
        return { w, seqNo: rankCounters[w.awardCode] };
      });

      const totalPages = Math.max(1, Math.ceil(indexed.length / RES_PAGE_SIZE));
      if (resPage > totalPages) resPage = totalPages;
      const slice = showAllRows ? indexed : indexed.slice((resPage - 1) * RES_PAGE_SIZE, resPage * RES_PAGE_SIZE);

      const countBar = body.querySelector('#resCountBar');
      if (countBar) {
        const filtConfirmed = indexed.filter(x => x.w.confirmed).length;
        const filtPending = indexed.length - filtConfirmed;
        countBar.innerHTML = `
          <span>พบรายชื่อ <strong>${indexed.length.toLocaleString()}</strong> รายการ (<span style="color:var(--ok-ink); font-weight:700;">ตอบรับแล้ว ${filtConfirmed.toLocaleString()}</span> • <span style="color:#92400E; font-weight:700;">รอการตอบรับ ${filtPending.toLocaleString()}</span>)${!showAllRows && indexed.length > RES_PAGE_SIZE ? ` • หน้าที่ ${resPage}/${totalPages}` : ''} • เรียงตามตัวอักษร (ก–ฮ)</span>
          ${indexed.length > RES_PAGE_SIZE ? `<button type="button" class="btn btn-secondary btn-sm" id="btnToggleResShowAll">${showAllRows ? 'แสดงทีละ 100 รายการ' : `แสดงทั้งหมด ${indexed.length.toLocaleString()} รายการ`}</button>` : ''}
        `;
        countBar.querySelector('#btnToggleResShowAll')?.addEventListener('click', () => {
          showAllRows = !showAllRows;
          renderTable();
        });
      }

      const tbody = body.querySelector('#resTableBody');
      if (!slice.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:28px; color:var(--ink-muted);">ไม่พบรายชื่อตามเงื่อนไขที่ค้นหา</td></tr>';
      } else {
        tbody.innerHTML = slice.map(({ w, seqNo }) => {
          const awInfo = D.getAwardByCode(w.awardCode);
          const attendBadge = awInfo.attendanceRule === 'self_only'
            ? '<div style="margin-top:4px;"><span class="badge badge-gold">มารับด้วยตนเองเท่านั้น</span></div>'
            : (awInfo.attendanceRule === 'self_or_nominator'
                ? '<div style="margin-top:4px;"><span class="badge badge-purple">ผู้รับรางวัลหรือผู้เสนอชื่อมารับ</span></div>'
                : '<div style="margin-top:4px;"><span class="badge badge-indigo">รับเองในงานวันครู / จัดส่งไปรษณีย์</span></div>');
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
                <div style="font-size:0.82rem; color:var(--ink-muted);">${esc(w.position)} ${w.academicRank ? esc(w.academicRank) : ''}</div>
              </td>
              <td style="font-size:0.84rem;">
                <strong>${esc(w.personnelType || '-')}</strong>
                ${w.subCategory ? `<div style="font-size:0.8rem; color:var(--ink-muted);">${esc(U.formatSubCategoryLabel(w.subCategory))}</div>` : ''}
              </td>
              <td>
                <div>${esc(w.schoolOrOrg)}</div>
                <div style="font-size:0.81rem; color:var(--ink-muted);">${esc(w.agency)}</div>
              </td>
              <td style="white-space:nowrap;"><span class="badge badge-green">✓ ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป</span></td>
              <td style="white-space:nowrap;">
                ${w.confirmed
                  ? '<span class="badge badge-green">✓ ตอบรับแล้ว</span>'
                  : '<span class="badge badge-amber">รอการตอบรับ</span>'}
              </td>
            </tr>
          `;
        }).join('');
      }

      const pager = body.querySelector('#resPagerBar');
      if (pager) {
        if (!showAllRows && totalPages > 1) {
          pager.innerHTML = `
            <div class="pagination-bar">
              <span class="tabular">หน้า <strong>${resPage}</strong> / ${totalPages} (รวม ${indexed.length.toLocaleString()} รายการ)</span>
              <div class="pagination-btns">
                <button type="button" class="btn btn-secondary btn-sm" data-rp="1" ${resPage <= 1 ? 'disabled' : ''}>หน้าแรก</button>
                <button type="button" class="btn btn-secondary btn-sm" data-rp="${resPage - 1}" ${resPage <= 1 ? 'disabled' : ''}>ก่อนหน้า</button>
                <button type="button" class="btn btn-secondary btn-sm" data-rp="${resPage + 1}" ${resPage >= totalPages ? 'disabled' : ''}>ถัดไป</button>
                <button type="button" class="btn btn-secondary btn-sm" data-rp="${totalPages}" ${resPage >= totalPages ? 'disabled' : ''}>หน้าสุดท้าย</button>
              </div>
            </div>
          `;
          pager.querySelectorAll('[data-rp]').forEach(b => b.addEventListener('click', () => {
            resPage = Number(b.getAttribute('data-rp'));
            renderTable();
            body.querySelector('.table-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }));
        } else {
          pager.innerHTML = '';
        }
      }
      // ซิงก์สถานะ active ของการ์ดเบนโตะกับตัวกรองรางวัล + อัปเดตแถบเลื่อนซ้าย-ขวาด้านบนตาราง
      body.querySelectorAll('[data-bento-award]').forEach(card => {
        const isMatch = card.getAttribute('data-bento-award') === aw;
        card.classList.toggle('is-active', isMatch);
        const cta = card.querySelector('.bento-award-cta');
        if (cta) cta.textContent = isMatch ? 'กำลังแสดง ✓' : 'แตะดูรายชื่อ →';
      });
      U.refreshTableHScrolls?.(body);
    };

    renderTable();
    body.querySelectorAll('[data-bento-award]').forEach(card => {
      card.addEventListener('click', () => {
        const targetAw = card.getAttribute('data-bento-award') || 'ALL';
        const sel = body.querySelector('#resAwardFilter');
        if (sel) {
          sel.value = (sel.value === targetAw && targetAw !== 'ALL') ? 'ALL' : targetAw;
        }
        resPage = 1;
        renderTable();
        if (targetAw !== 'ALL') {
          body.querySelector('.panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
    body.querySelector('#resSearch').addEventListener('input', () => { resPage = 1; renderTable(); });
    body.querySelector('#resAwardFilter').addEventListener('change', () => { resPage = 1; renderTable(); });
    body.querySelector('#resPTypeFilter').addEventListener('change', () => { resPage = 1; renderTable(); });
    body.querySelector('#resAgencyFilter').addEventListener('change', () => { resPage = 1; renderTable(); });
    body.querySelector('#resConfirmFilter')?.addEventListener('change', () => { resPage = 1; renderTable(); });
    body.querySelector('#btnOpenPublicCorrectionModal')?.addEventListener('click', () => openPublicIdentityLockedCorrectionModal(''));
    body.querySelector('#btnOpenObjectionModal')?.addEventListener('click', () => openPublicObjectionModal(winners));
  }

  // Modal ยื่นคำร้องคัดค้านรายชื่อผู้ผ่านการประเมิน (แนบหลักฐานรูปภาพ/PDF บังคับ + เก็บข้อมูลผู้คัดค้านเป็นความลับ + แจ้ง Telegram เจ้าหน้าที่)
  function openPublicObjectionModal(winners) {
    const closeMs = new Date('2027-01-03T23:59:59+07:00').getTime();
    if (Date.now() > closeMs) {
      window.App.openModal(`
        <div class="modal-header">
          <h3>หมดระยะเวลายื่นคัดค้านรายชื่อ</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body">
          <div class="notice warn">${U.icon('alertCircle', 18)}<div>สิ้นสุดระยะเวลายื่นคำร้องคัดค้านรายชื่อแล้ว (ปิดรับวันที่ 3 มกราคม 2570 เวลา 23.59 น.)</div></div>
        </div>
        <div class="modal-footer"><button type="button" class="btn btn-primary" onclick="window.App.closeModal()">รับทราบ</button></div>
      `);
      return;
    }

    const categories = [
      'ขาดคุณสมบัติตามหลักเกณฑ์ประกาศ (เช่น อายุราชการ/อายุงานไม่ครบ)',
      'เคยได้รับรางวัลอุบลคุรุคุณากรเพชรเสมา ประจำปี 2568 (ติดเงื่อนไขเว้นวรรค)',
      'ข้อมูลหรือเอกสารประกอบการสมัครไม่ตรงตามความเป็นจริง',
      'ขาดคุณสมบัติเรื่องวินัย จรรยาบรรณวิชาชีพ หรือคดีความ',
      'ประเด็นอื่นตามหลักเกณฑ์การคัดเลือก'
    ];
    let selectedTarget = null;
    const attachedFiles = [];

    window.App.openModal(`
      <div class="modal-header" style="background:linear-gradient(135deg,#7F1D1D 0%,#9F1239 100%); color:#FFFFFF;">
        <h3 style="color:#FFFFFF; display:flex; align-items:center; gap:8px;">${U.icon('shield', 19)} ยื่นคำร้องคัดค้านรายชื่อผู้ผ่านการประเมิน (ภายใน 3 มกราคม 2570)</h3>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" id="objModalBody">
        <div class="notice warn" style="margin-bottom:14px; background:#FFF7ED; border-color:#FDBA74; color:#7C2D12;">
          ${U.icon('alertCircle', 18)}
          <div style="font-size:0.86rem; line-height:1.55;">
            <strong>หลักเกณฑ์การยื่นคำร้องคัดค้าน (ปิดรับวันที่ 3 มกราคม 2570 เวลา 23.59 น.):</strong><br>
            1) <strong>ไม่รับบัตรสนเท่ห์</strong> ผู้ยื่นต้องระบุชื่อ–สกุล และเบอร์โทรติดต่อได้จริง (<strong>เก็บเป็นความลับทางราชการ</strong> ไม่เปิดเผยต่อสาธารณะ)<br>
            2) <strong>ต้องแนบพยานหลักฐานประกอบอย่างน้อย 1 ไฟล์</strong> (ภาพถ่าย หรือเอกสาร PDF สูงสุด 3 ไฟล์)<br>
            3) ระบบจะบันทึกคำร้องพร้อมแจ้งเตือนถึงฝ่ายเลขานุการคณะกรรมการฯ ทันทีเพื่อนำเข้าพิจารณา
          </div>
        </div>

        <form id="publicObjectionForm" novalidate>
          <div style="padding:14px; background:#FAF8FE; border:1px solid #DDD2F0; border-radius:12px; margin-bottom:14px;">
            <div style="font-weight:700; color:var(--purple-950); margin-bottom:8px;">ส่วนที่ 1: เลือกรายชื่อผู้ถูกคัดค้านจากประกาศผล *</div>
            <input type="search" id="objTargetSearch" placeholder="พิมพ์ชื่อ–สกุล หรือรหัสใบสมัครเพื่อค้นหาและคลิกเลือก..." style="width:100%; padding:10px 12px; border:1.5px solid #CFC0EA; border-radius:9px; font-family:inherit; font-size:0.9rem;">
            <div id="objTargetSuggest" style="margin-top:6px; max-height:160px; overflow-y:auto; display:none; border:1px solid #DDD2F0; border-radius:9px; background:#FFFFFF;"></div>
            <div id="objTargetSelectedBox" style="margin-top:8px;"></div>
          </div>

          <div style="padding:14px; background:#FFFFFF; border:1px solid #E5DDF2; border-radius:12px; margin-bottom:14px;">
            <div style="font-weight:700; color:var(--purple-950); margin-bottom:8px;">ส่วนที่ 2: ประเด็นเหตุผล และแนบพยานหลักฐาน (บังคับ) *</div>
            <div class="field" style="margin-bottom:10px;">
              <label for="objCategory">ประเด็นการคัดค้าน *</label>
              <select id="objCategory" required>
                <option value="">-- เลือกประเด็นที่คัดค้าน --</option>
                ${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="margin-bottom:10px;">
              <label for="objReason">รายละเอียดข้อเท็จจริงและเหตุผลการคัดค้าน (อย่างน้อย 15 ตัวอักษร) *</label>
              <textarea id="objReason" rows="3" placeholder="ระบุข้อเท็จจริงที่พบ พร้อมอธิบายความเชื่อมโยงกับหลักฐานที่แนบ..." required></textarea>
            </div>
            <div class="field">
              <label for="objEvidenceInput">แนบไฟล์พยานหลักฐาน (บังคับอย่างน้อย 1 ไฟล์, สูงสุด 3 ไฟล์ — JPG / PNG / PDF) *</label>
              <input type="file" id="objEvidenceInput" accept="image/jpeg,image/png,image/webp,application/pdf" multiple style="padding:8px; border:1.5px dashed #C084FC; border-radius:9px; background:#FAF5FF; width:100%;">
              <div id="objEvidenceList" style="margin-top:8px; display:flex; flex-direction:column; gap:6px;"></div>
            </div>
          </div>

          <div style="padding:14px; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:12px; margin-bottom:14px;">
            <div style="font-weight:700; color:#0F172A; margin-bottom:8px;">ส่วนที่ 3: ข้อมูลผู้ยื่นคัดค้าน (เก็บรักษาเป็นความลับราชการ) *</div>
            <div class="form-grid">
              <div class="field">
                <label for="objName">ชื่อ–นามสกุลผู้ยื่นคัดค้าน *</label>
                <input type="text" id="objName" placeholder="เช่น นายสมศักดิ์ ใจตรง" required>
              </div>
              <div class="field">
                <label for="objPhone">เบอร์โทรศัพท์ติดต่อกลับ (10 หลัก) *</label>
                <input type="tel" id="objPhone" placeholder="เช่น 0812345678" maxlength="12" required>
              </div>
              <div class="field">
                <label for="objPos">ตำแหน่ง (ถ้ามี)</label>
                <input type="text" id="objPos" placeholder="เช่น ครู / ผู้อำนวยการ / ประชาชน">
              </div>
              <div class="field">
                <label for="objOrg">หน่วยงาน / สถานศึกษา (ถ้ามี)</label>
                <input type="text" id="objOrg" placeholder="ระบุสถานศึกษาหรือหน่วยงาน">
              </div>
              <div class="field full">
                <label for="objEmail">อีเมลติดต่อกลับ (ถ้ามี)</label>
                <input type="email" id="objEmail" placeholder="example@email.com">
              </div>
            </div>
            <label style="display:flex; align-items:flex-start; gap:8px; margin-top:10px; font-size:0.84rem; color:#1E293B; cursor:pointer; background:#FFFFFF; padding:10px 12px; border-radius:9px; border:1px solid #CBD5E1;">
              <input type="checkbox" id="objCertifyTruth" style="margin-top:3px; width:16px; height:16px; accent-color:#9F1239;">
              <span>ข้าพเจ้าขอรับรองว่าข้อความและพยานหลักฐานที่ยื่นคัดค้านเป็นความจริงทุกประการ ยินยอมให้คณะกรรมการฯ ติดต่อขอข้อมูลเพิ่มเติม และขอรับผิดชอบตามกฎหมายหากเป็นการแจ้งข้อความอันเป็นเท็จ</span>
            </label>
          </div>

          <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ยกเลิก</button>
            <button type="submit" class="btn btn-danger" id="btnSubmitObjection">${U.icon('send', 16)} ส่งคำร้องคัดค้านพร้อมพยานหลักฐาน</button>
          </div>
        </form>
      </div>
    `);

    const searchInp = document.getElementById('objTargetSearch');
    const suggestBox = document.getElementById('objTargetSuggest');
    const selectedBox = document.getElementById('objTargetSelectedBox');
    const evInput = document.getElementById('objEvidenceInput');
    const evList = document.getElementById('objEvidenceList');

    const paintSelected = () => {
      if (!selectedTarget) {
        selectedBox.innerHTML = '<div style="font-size:0.82rem; color:var(--ink-muted);">ยังไม่ได้เลือกรายชื่อผู้ถูกคัดค้าน — พิมพ์ค้นหาด้านบนแล้วคลิกเลือก</div>';
        return;
      }
      selectedBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; background:#FFF1F2; border:1.5px solid #FDA4AF; border-radius:9px;">
          <div style="font-size:0.85rem;">
            <span class="code-chip">${esc(selectedTarget.appCode)}</span>
            <strong style="margin-left:6px; color:#881337;">${esc(selectedTarget.fullName)}</strong>
            <div style="font-size:0.8rem; color:#475569; margin-top:2px;">${esc(selectedTarget.awardName)} • ${esc(selectedTarget.schoolOrOrg || '-')}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btnClearObjTarget">เปลี่ยน</button>
        </div>
      `;
      document.getElementById('btnClearObjTarget')?.addEventListener('click', () => {
        selectedTarget = null;
        paintSelected();
        searchInp?.focus();
      });
    };
    paintSelected();

    searchInp?.addEventListener('input', () => {
      const q = (searchInp.value || '').trim().toLowerCase();
      if (!q) { suggestBox.style.display = 'none'; suggestBox.innerHTML = ''; return; }
      const matches = (winners || []).filter(w =>
        `${w.appCode} ${w.fullName} ${w.schoolOrOrg || ''}`.toLowerCase().includes(q)
      ).slice(0, 8);
      if (!matches.length) {
        suggestBox.innerHTML = '<div style="padding:10px 12px; font-size:0.83rem; color:var(--ink-muted);">ไม่พบรายชื่อในประกาศผล</div>';
        suggestBox.style.display = 'block';
        return;
      }
      suggestBox.innerHTML = matches.map(w => `
        <button type="button" data-pick-obj="${esc(w.appCode)}" style="display:block; width:100%; text-align:left; padding:9px 12px; border:none; border-bottom:1px solid #F1F5F9; background:#FFFFFF; cursor:pointer; font-family:inherit; font-size:0.85rem;">
          <strong>${esc(w.fullName)}</strong> <span style="color:var(--purple-800); font-weight:700;">(${esc(w.appCode)})</span>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${esc(w.awardName)} • ${esc(w.schoolOrOrg || '-')}</div>
        </button>
      `).join('');
      suggestBox.style.display = 'block';
      suggestBox.querySelectorAll('[data-pick-obj]').forEach(b => b.addEventListener('click', () => {
        const code = b.getAttribute('data-pick-obj');
        selectedTarget = (winners || []).find(x => x.appCode === code) || null;
        searchInp.value = '';
        suggestBox.style.display = 'none';
        paintSelected();
      }));
    });

    const paintEvList = () => {
      if (!attachedFiles.length) {
        evList.innerHTML = '<div style="font-size:0.8rem; color:#9F1239;">ยังไม่ได้แนบไฟล์หลักฐาน (ต้องแนบอย่างน้อย 1 ไฟล์ สูงสุด 3 ไฟล์)</div>';
        return;
      }
      evList.innerHTML = attachedFiles.map((f, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; background:#F3EEFC; border:1px solid #DDD2F0; border-radius:8px; font-size:0.82rem;">
          <span>📎 <strong>${idx + 1}.</strong> ${esc(f.fileName)} <span style="color:var(--ink-muted);">(${esc(f.sizeLabel || '')})</span></span>
          <button type="button" class="btn btn-secondary btn-sm" data-rm-ev="${idx}" style="padding:2px 8px; font-size:0.76rem;">ลบ</button>
        </div>
      `).join('');
      evList.querySelectorAll('[data-rm-ev]').forEach(b => b.addEventListener('click', () => {
        attachedFiles.splice(Number(b.getAttribute('data-rm-ev')), 1);
        paintEvList();
      }));
    };
    paintEvList();

    evInput?.addEventListener('change', async () => {
      const files = Array.from(evInput.files || []);
      for (const f of files) {
        if (attachedFiles.length >= 3) {
          window.App.toast('แนบไฟล์หลักฐานได้สูงสุด 3 ไฟล์ครับ', 'warn');
          break;
        }
        try {
          const prepared = await U.prepareFileForUpload(f, 'evidence');
          attachedFiles.push(prepared);
        } catch (err) {
          window.App.toast(err.message || 'ไฟล์ไม่ถูกต้อง', 'err');
        }
      }
      evInput.value = '';
      paintEvList();
    });

    document.getElementById('publicObjectionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedTarget) { window.App.toast('กรุณาค้นหาและคลิกเลือกรายชื่อผู้ถูกคัดค้านก่อนครับ', 'err'); return; }
      const category = document.getElementById('objCategory')?.value || '';
      const reason = (document.getElementById('objReason')?.value || '').trim();
      const objectorName = (document.getElementById('objName')?.value || '').trim();
      const objectorPhone = U.normalizeIdentityId(document.getElementById('objPhone')?.value || '');
      const certifyTruth = !!document.getElementById('objCertifyTruth')?.checked;
      if (!category) { window.App.toast('กรุณาเลือกประเด็นการคัดค้าน', 'err'); return; }
      if (reason.length < 15) { window.App.toast('กรุณาระบุเหตุผลการคัดค้านอย่างน้อย 15 ตัวอักษร', 'err'); return; }
      if (!attachedFiles.length) { window.App.toast('กรุณาแนบไฟล์พยานหลักฐานอย่างน้อย 1 ไฟล์', 'err'); return; }
      if (!objectorName) { window.App.toast('กรุณาระบุชื่อ–นามสกุลผู้ยื่นคัดค้าน (ไม่รับบัตรสนเท่ห์)', 'err'); return; }
      if (objectorPhone.length < 9 || objectorPhone.length > 10) { window.App.toast('กรุณาระบุเบอร์โทรศัพท์ติดต่อกลับ 9–10 หลัก', 'err'); return; }
      if (!certifyTruth) { window.App.toast('กรุณาติ๊กยืนยันคำรับรองความจริงก่อนส่ง', 'err'); return; }

      const btn = document.getElementById('btnSubmitObjection');
      btn.disabled = true;
      btn.textContent = 'กำลังอัปโหลดหลักฐานและส่งคำร้อง...';

      const res = await window.ApiClient.call('submitObjection', {
        targetAppCode: selectedTarget.appCode,
        category,
        reason,
        objectorName,
        objectorPosition: (document.getElementById('objPos')?.value || '').trim(),
        objectorOrg: (document.getElementById('objOrg')?.value || '').trim(),
        objectorPhone,
        objectorEmail: (document.getElementById('objEmail')?.value || '').trim(),
        certifyTruth: true,
        evidenceFiles: attachedFiles.map(f => ({ fileName: f.fileName, mimeType: f.mimeType, base64Data: f.base64Data }))
      });

      if (!res || !res.ok) {
        window.App.toast(res?.error || 'ส่งคำร้องไม่สำเร็จ กรุณาลองใหม่', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('send', 16)} ส่งคำร้องคัดค้านพร้อมพยานหลักฐาน`;
        return;
      }

      document.getElementById('objModalBody').innerHTML = `
        <div style="text-align:center; padding:24px 12px;">
          <div style="color:#15803D; margin-bottom:10px;">${U.icon('checkCircle', 48)}</div>
          <h3 style="margin:0 0 8px; color:var(--purple-950);">ได้รับคำร้องคัดค้านและพยานหลักฐานเรียบร้อยแล้ว</h3>
          <div style="display:inline-block; padding:8px 18px; border-radius:999px; background:#F3EEFC; border:1.5px solid var(--purple-700); color:var(--purple-950); font-weight:800; font-size:1.05rem; margin-bottom:12px;">
            เลขที่คำร้อง: ${esc(res.objectionId)}
          </div>
          <p style="font-size:0.9rem; color:var(--ink-secondary); max-width:52ch; margin:0 auto 18px; line-height:1.6;">
            ระบบบันทึกคำร้องพร้อมไฟล์หลักฐานจำนวน <strong>${Number(res.evidenceCount || 1)} ไฟล์</strong> เมื่อเวลา <strong>${esc(res.submittedAt || '')}</strong> และส่งแจ้งเตือนถึงฝ่ายเลขานุการคณะกรรมการฯ เรียบร้อยแล้ว ข้อมูลส่วนตัวของท่านจะถูกเก็บรักษาเป็นความลับทางราชการ
          </p>
          <button type="button" class="btn btn-primary" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
        </div>
      `;
      window.App.toast(`บันทึกคำร้องคัดค้าน ${res.objectionId} และแจ้งเจ้าหน้าที่เรียบร้อยแล้ว`, 'ok');
    });
  }

  // ==========================================================================
  // 5. หน้าตอบรับการเข้ารับรางวัล (CONFIRM — ครบ 5 รางวัล + โล่พร้อมกล่อง 1,200 + ระบบป็อปอัพแนะนำขั้นตอนทุกช่อง)
  // ==========================================================================
  const ConfirmStepCoach = (() => {
    let muted = false;
    let hideTimer = null;
    let lastKey = '';
    let hashBound = false;

    const ensureEl = () => {
      let el = document.getElementById('confirmStepCoachPopup');
      if (!el) {
        el = document.createElement('div');
        el.id = 'confirmStepCoachPopup';
        el.className = 'confirm-coach-popup';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        document.body.appendChild(el);
      }
      if (!hashBound) {
        hashBound = true;
        window.addEventListener('hashchange', () => {
          if (!String(location.hash || '').startsWith('#confirm')) hide();
        });
      }
      return el;
    };

    const syncToggleButtons = () => {
      document.querySelectorAll('[data-coach-toggle]').forEach(btn => {
        btn.classList.toggle('is-muted', muted);
        btn.innerHTML = muted ? '💡 เปิดคำแนะนำทีละขั้นตอน' : '💡 คำแนะนำทีละขั้นตอน: เปิดอยู่';
      });
    };

    const hide = () => {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      const el = document.getElementById('confirmStepCoachPopup');
      if (el) el.classList.remove('is-open');
    };

    const show = (stepBadge, title, text, tone = 'info', autoHideMs = 12000, force = false) => {
      if (muted && !force) return;
      const key = `${stepBadge}|${title}|${text}`;
      const el = ensureEl();
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      el.className = `confirm-coach-popup is-open${tone === 'ok' ? ' tone-ok' : (tone === 'warn' ? ' tone-warn' : '')}`;
      el.innerHTML = `
        <span class="confirm-coach-badge">${esc(stepBadge)}</span>
        <div class="confirm-coach-body">
          <div class="confirm-coach-title">${esc(title)}</div>
          <div class="confirm-coach-text">${esc(text)}</div>
        </div>
        <div class="confirm-coach-actions">
          <button type="button" class="confirm-coach-close" aria-label="ปิดคำแนะนำ" data-coach-close>✕</button>
          <button type="button" class="confirm-coach-mute" data-coach-mute>ปิดแจ้งเตือน</button>
        </div>
      `;
      el.querySelector('[data-coach-close]')?.addEventListener('click', hide);
      el.querySelector('[data-coach-mute]')?.addEventListener('click', () => {
        muted = true;
        hide();
        syncToggleButtons();
        window.App.toast('ปิดป็อปอัพแนะนำขั้นตอนแล้ว (กดปุ่ม “เปิดคำแนะนำทีละขั้นตอน” ด้านบนเพื่อเปิดใหม่ได้ตลอด)', 'info');
      });
      if (lastKey !== key) lastKey = key;
      if (autoHideMs > 0) {
        hideTimer = setTimeout(() => hide(), autoHideMs);
      }
    };

    const toggleMute = () => {
      muted = !muted;
      syncToggleButtons();
      if (muted) {
        hide();
      } else {
        show('ผู้ช่วยตอบรับ', 'เปิดระบบป็อปอัพแนะนำขั้นตอนแล้ว', 'เมื่อแตะช่องกรอกข้อมูลหรือติ๊กตัวเลือกใดๆ ระบบจะแสดงคำแนะนำขั้นตอนให้อัตโนมัติ', 'ok', 7000, true);
      }
    };

    return { show, hide, toggleMute, syncToggleButtons, isMuted: () => muted };
  })();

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
    const isPreOrderLink = String(params.preorder || '') === '1' && !!prefillCode;
    const confirmAnnDateText = U.formatAnnouncementDateLabel(settings.announcementDateText);

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตอบรับการเข้ารับรางวัล (งานวันครู ครั้งที่ 71 พ.ศ. 2570)</h1>
          <p class="confirm-band-lead">
            ${isEarlyOpen
              ? `เปิดรอบตอบรับล่วงหน้า 4 ประเภทรางวัลที่ผ่านการตรวจสอบเอกสารแล้ว (สำหรับ<span class="nowrap">รางวัลอุบลคุรุคุณากรเพชรเสมา</span> <span class="nowrap">จะเปิดให้ตอบรับภายหลังประกาศผลอย่างเป็นทางการ</span> <span class="nowrap">${esc(confirmAnnDateText)}</span>)`
              : 'สงวนสิทธิ์เฉพาะผู้ที่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการและมีรายชื่อในประกาศผลเท่านั้น'}<br>
            พิธีมอบรางวัล <span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span>
          </p>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          ${(!isConfirmFormOpen && !isPreOrderLink) ? `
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
                    <li><strong><span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span></strong> และ <strong><span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>:</strong> เลือกได้ 2 ช่องทาง คือ <span class="nowrap">(1) เข้ารับด้วยตนเองในงานวันครู ครั้งที่ 71</span> หรือ <span class="nowrap">(2) จัดส่งทางไปรษณีย์</span> (<span class="nowrap">+ ค่าจัดส่ง 100 บาท</span>) พร้อมเลือก ${feeItemsShort}</li>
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
              ${isPreOrderLink ? `
                <div class="notice ok confirm-formal-notice" style="margin-bottom:16px;">
                  ${U.icon('award', 20)}
                  <div class="confirm-formal-body">
                    <strong class="confirm-formal-title">บริการอำนวยความสะดวกสั่งจองจัดทำโล่รางวัลเกียรติยศล่วงหน้า (รหัส ${esc(prefillCode)})</strong>
                    <ul class="confirm-formal-list">
                      <li><strong>รูปแบบโล่รางวัลเกียรติยศที่เปิดสั่งจอง (2 รูปแบบ):</strong> <strong><span class="nowrap">โล่รางวัลเกียรติยศ (1,000 บาท)</span></strong> และ <strong><span class="nowrap">โล่พร้อมกล่อง (1,200 บาท)</span></strong></li>
                      <li><strong>การรับประกันคืนเงิน 100%:</strong> เพื่อให้ผลิตทัน<span class="nowrap">งานวันครู ครั้งที่ 71</span> (<span class="nowrap">16 มกราคม 2570</span>) ทั้งนี้ หากไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ <span class="nowrap">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span>จะดำเนินการคืนค่าใช้จ่ายเต็มจำนวน 100%</li>
                      <li><strong>กรณีที่ยังไม่สะดวกสั่งจองตอนนี้:</strong> สามารถรอแจ้งความประสงค์ภายหลังประกาศผลอย่างเป็นทางการ (<span class="nowrap">${esc(confirmAnnDateText)}</span>) ได้เช่นเดิม</li>
                    </ul>
                  </div>
                </div>
              ` : (isEarlyOpen ? `
                <div class="notice ok confirm-formal-notice" style="margin-bottom:16px;">
                  ${U.icon('checkCircle', 20)}
                  <div class="confirm-formal-body">
                    <strong class="confirm-formal-title">เปิดตอบรับการเข้ารับรางวัลล่วงหน้าแล้ววันนี้ (สำหรับ 4 ประเภทรางวัลที่ผ่านการตรวจสอบเอกสารแล้ว)</strong>
                    <ul class="confirm-formal-list">
                      <li><strong>ประเภทรางวัลที่เปิดตอบรับล่วงหน้า:</strong> <span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span>, <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>, <span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span> และ<span class="nowrap">รางวัลอุบลเสมาจริยากร</span></li>
                      <li><strong>รายการที่เปิดสั่งจอง:</strong> ${certEnabled ? '<span class="nowrap">เกียรติบัตร (100 บาท)</span> / <span class="nowrap">โล่รางวัล (1,000 บาท)</span> / <span class="nowrap">โล่รางวัลพร้อมกล่อง (1,200 บาท)</span>' : '<strong><span class="nowrap">โล่รางวัล (1,000 บาท)</span></strong> และ <strong><span class="nowrap">โล่รางวัลพร้อมกล่อง (1,200 บาท)</span></strong> เท่านั้น'}</li>
                      <li><strong>หมายเหตุสำคัญ:</strong> สำหรับ<strong><span class="nowrap">รางวัลอุบลคุรุคุณากรเพชรเสมา</span></strong> <span class="nowrap">จะเปิดให้ตอบรับภายหลังประกาศผลอย่างเป็นทางการ</span> (<strong><span class="nowrap">${esc(confirmAnnDateText)}</span></strong>) ทั้งนี้ หากผู้สมัครไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ <span class="nowrap">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span>จะดำเนินการคืนค่าใช้จ่ายเต็มจำนวน <span class="nowrap">100%</span></li>
                    </ul>
                  </div>
                </div>
              ` : '')}
              <div class="panel-head">
                <h2>${U.icon('shield', 20)} ${isEarlyOpen ? 'ยืนยันตัวตนเพื่อทำแบบตอบรับล่วงหน้า (กรอกแค่เลข 13 หลักก็เข้าได้ทันที)' : 'ยืนยันตัวตนผู้มีรายชื่อในประกาศผล'}</h2>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <button type="button" class="confirm-coach-toggle-bar" data-coach-toggle>💡 คำแนะนำทีละขั้นตอน: เปิดอยู่</button>
                  ${isAdminLoggedIn ? `<button type="button" class="btn btn-secondary btn-sm" id="btnOpenAdminConfirmPreview">${U.icon('eye', 15)} ทดลองใช้งาน (โหมดแอดมิน)</button>` : ''}
                </div>
              </div>
              <form id="verifyWinnerForm" class="form-grid" style="align-items:start;">
                <div class="field">
                  <label for="cnfCitizenId">เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit <span class="req">*</span></label>
                  <input type="text" id="cnfCitizenId" maxlength="24" placeholder="X-XXXX-XXXXX-XX-X หรือเลข Work Permit" required>
                  <span class="field-hint">กรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit เพื่อดึงข้อมูลใบสมัครโดยอัตโนมัติ</span>
                </div>
                <div class="field">
                  <label for="cnfAppCode">รหัสใบสมัคร <span style="font-weight:400; color:var(--ink-muted);">(ถ้าจำไม่ได้เว้นว่างได้)</span></label>
                  <input type="text" id="cnfAppCode" value="${esc(prefillCode)}" placeholder="เว้นว่างได้ หรือกรอกเช่น UBN69-RT-0001">
                  <span class="field-hint">หากจำรหัสใบสมัครไม่ได้สามารถเว้นว่างไว้ ระบบจะค้นหาจากเลข 13 หลักให้ทันที</span>
                </div>
                <div class="field full">
                  <button type="submit" class="btn btn-primary">${U.icon('checkCircle', 17)} ตรวจสอบสิทธิ์และเปิดแบบตอบรับการเข้ารับรางวัล</button>
                  ${window.ApiClient.isDemoMode() ? '<span class="field-hint">ข้อมูลทดสอบใน Demo: เลข ปชช. <strong>1349900234567</strong> (ราชธานี), <strong>1340100345676</strong> (คุณูปการ), <strong>3340500456781</strong> (ปูชนียกร) • เพชรเสมา <strong>1100800123457</strong> เปิดหลังประกาศผล</span>' : ''}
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
    ConfirmStepCoach.syncToggleButtons();
    root.querySelector('[data-coach-toggle]')?.addEventListener('click', () => ConfirmStepCoach.toggleMute());
    cnfIdInput?.addEventListener('focus', () => {
      ConfirmStepCoach.show(
        'ยืนยันตัวตน',
        'กรอกเลขประจำตัวประชาชน 13 หลัก หรือ Work Permit',
        'ระบบจะค้นหาชื่อและประเภทรางวัลให้อัตโนมัติ ไม่จำเป็นต้องกรอกรหัสใบสมัคร จากนั้นกดปุ่ม “ตรวจสอบสิทธิ์” สีม่วงด้านล่าง',
        'info', 10000
      );
    });
    root.querySelector('#cnfAppCode')?.addEventListener('focus', () => {
      ConfirmStepCoach.show(
        'ช่องเสริม',
        'รหัสใบสมัครสามารถเว้นว่างไว้ได้',
        'หากจำรหัสใบสมัครไม่ได้ไม่ต้องกรอก ระบบใช้เลข 13 หลักหรือ Work Permit ค้นหาข้อมูลให้ทันที',
        'info', 8000
      );
    });

    const verifyForm = root.querySelector('#verifyWinnerForm');
    const host = root.querySelector('#confirmFormHost');
    verifyForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const appCode = (root.querySelector('#cnfAppCode')?.value || '').trim().toUpperCase();
        const citizenId = U.normalizeIdentityId(root.querySelector('#cnfCitizenId')?.value || '');
        if (!U.isValidApplicantId(citizenId, true)) {
          host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit (ครูต่างชาติ) ให้ครบถ้วน</div></div>`;
          return;
        }
        host.innerHTML = '<div class="loading-shell" style="padding:28px 0;"><div class="spinner"></div><p>กำลังตรวจสอบสิทธิ์กับฐานข้อมูล...</p></div>';

        const res = await window.ApiClient.call('verifyWinnerForConfirmation', { appCode, citizenId, allowPreOrder: isPreOrderLink });
        if (!res || !res.ok) {
          host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(res?.error || 'ไม่สามารถตรวจสอบสิทธิ์ได้ กรุณาลองใหม่อีกครั้ง')}</div></div>`;
          return;
        }

        const defaultFeeCfg = {
          certOptionEnabled: isPreOrderLink ? false : (settings.certOptionEnabled === true),
          certFee: Number(settings.certFeeAmount) > 0 ? Number(settings.certFeeAmount) : 100,
          plaqueFee: Number(settings.plaqueFeeAmount) > 0 ? Number(settings.plaqueFeeAmount) : 1000,
          plaqueBoxFee: Number(settings.plaqueBoxFeeAmount) > 0 ? Number(settings.plaqueBoxFeeAmount) : 1200,
          shippingFee: Number(settings.shippingFeeAmount) > 0 ? Number(settings.shippingFeeAmount) : 100,
          allowShipping: (res.winner.awardCode === 'RT' || res.winner.awardCode === 'KN'),
          announcementDateText: confirmAnnDateText,
          isPreOrder: isPreOrderLink || !!res.isPreOrder
        };
        renderWinnerConfirmationForm(host, res.winner, Object.assign(defaultFeeCfg, res.feeConfig || {}), res.existingConfirmation, citizenId, false);
      } catch (err) {
        console.error('[confirm verify error]', err);
        host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>เกิดข้อผิดพลาดในการแสดงแบบตอบรับ: ${esc(err?.message || 'กรุณารีเฟรชหน้าเว็บและลองใหม่อีกครั้ง')}</div></div>`;
      }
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
        personnelType: 'ประเภทครู',
        subCategory: '(9) ภาษาต่างประเทศ',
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
    const isPreOrder = !!(winner.isPreOrder || feeCfg.isPreOrder);
    const confirmAnnDateText = U.formatAnnouncementDateLabel(feeCfg.announcementDateText);

    const certEnabled = isPreOrder ? false : !!feeCfg.certOptionEnabled;
    const certFeeVal = Number(feeCfg.certFee) > 0 ? Number(feeCfg.certFee) : 100;
    const plaqueFeeVal = Number(feeCfg.plaqueFee) > 0 ? Number(feeCfg.plaqueFee) : 1000;
    const plaqueBoxFeeVal = Number(feeCfg.plaqueBoxFee) > 0 ? Number(feeCfg.plaqueBoxFee) : 1200;
    const shippingFeeVal = Number(feeCfg.shippingFee) > 0 ? Number(feeCfg.shippingFee) : 100;

    const existingSlips = parseClientSlips(existing);
    const existingSlipsSum = existingSlips.reduce((s, x) => s + Number(x.amount || 0), 0);
    const todayIso = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

    const prevAtt = existing?.attendanceType || 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)';
    const normAtt = (prevAtt === 'มารับด้วยตนเอง' || prevAtt === 'ประสงค์เข้ารับรางวัลด้วยตนเอง')
      ? 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)'
      : prevAtt;
    const isPS = code === 'PS';
    const prevWantCert = certEnabled && (existing ? String(existing.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') : !isPS);
    const prevWantPlaque = existing
      ? String(existing.wantPlaque || '').includes('ประสงค์รับโล่รางวัล')
      : (feeCfg.preselectPlaque === 'plaque');
    const prevWantPlaqueBox = existing
      ? String(existing.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง')
      : (feeCfg.preselectPlaque === 'plaqueBox' || (!existing && isPS));

    let attendanceOptionsHtml = '';
    if (isSelfOnly) {
      attendanceOptionsHtml = `
        <div class="notice gold" style="margin-bottom:10px;">
          ${U.icon('alertCircle', 18)}
          <div><strong>ข้อกำหนดตามประกาศและผู้จัดงาน:</strong> ผู้ได้รับ<strong>${esc(winner.awardName)}</strong> <strong>ต้องเข้ารับรางวัลด้วยตนเองเท่านั้น</strong> ในงานวันครู ครั้งที่ 71 (ไม่สามารถจัดส่งทางไปรษณีย์หรือมอบผู้อื่นรับแทนได้)</div>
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
      const isPostalChecked = normAtt === 'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์';
      attendanceOptionsHtml = `
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)" ${!isPostalChecked ? 'checked' : ''}>
          <span><strong>ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span>) — <em>ไม่มีค่าจัดส่ง</em></span>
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
            <strong>${isPreview ? '[จำลองทดสอบแอดมิน]' : (isPreOrder ? 'แบบสั่งจองจัดทำโล่รางวัลเกียรติยศล่วงหน้า' : (winner.isEarlyConfirm ? 'ตรวจสอบสิทธิ์รอบตอบรับล่วงหน้าผ่านเรียบร้อย' : 'ตรวจสอบสิทธิ์ผ่านเรียบร้อย'))}</strong> — ${esc(winner.awardName)}<br>
            รหัสใบสมัคร: <span class="code-chip">${esc(winner.appCode)}</span>
            ${winner.originalAwardName ? `<br><span class="badge badge-gold" style="margin-top:4px;">โอนสิทธิ์จาก ${esc(winner.originalAwardName)}</span>` : ''}
          </div>
        </div>

        ${(winner.isEarlyConfirm && !isPreOrder) ? `
          <div class="notice gold" style="margin-bottom:14px;">
            ${U.icon('shield', 18)}
            <div>
              <strong>หมายเหตุสำคัญ (รอบตอบรับล่วงหน้าก่อนประกาศผลอย่างเป็นทางการ <span class="nowrap">${esc(confirmAnnDateText)}</span>):</strong>
              เปิดสำหรับ 4 ประเภทรางวัลที่ผ่านการตรวจสอบเอกสารแล้ว (<span class="nowrap">รางวัลอุบลคุรุคุณากรราชธานี</span>, <span class="nowrap">รางวัลอุบลเสมาคุณูปการ</span>, <span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span> และ<span class="nowrap">รางวัลอุบลเสมาจริยากร</span>) เพื่อจัดเตรียมโล่รางวัลให้ทันพิธีมอบรางวัลในงานวันครู ครั้งที่ 71 ทั้งนี้ การตัดสินผลการคัดเลือกขึ้นอยู่กับคณะกรรมการเป็นที่สุด <strong>หากผู้สมัครไม่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการ สำนักงานศึกษาธิการจังหวัดอุบลราชธานีจะดำเนินการคืนค่าใช้จ่ายเต็มจำนวน 100%</strong>
            </div>
          </div>
        ` : ''}

        ${existing ? ((isPS && !prevWantPlaque && !prevWantPlaqueBox) ? `
          <div class="notice err" style="margin-bottom:12px;">
            ${U.icon('alertCircle', 20)}
            <div>
              <strong>⚠️ การตอบรับรางวัลอุบลคุรุคุณากรเพชรเสมาของท่านยังไม่สมบูรณ์ (ตอบรับไม่สำเร็จ):</strong><br>
              ข้อมูลเดิมในระบบเลือกไว้เฉพาะ <strong>เกียรติบัตร (${Number(existing.totalAmount || existing.plaqueAmount || 100).toLocaleString()} บาท)</strong> เพียงอย่างเดียว ตามข้อกำหนดผู้ได้รับรางวัลอุบลคุรุคุณากรเพชรเสมาจะต้องเลือก <strong>“โล่รางวัลเกียรติยศ (${plaqueFeeVal.toLocaleString()} บาท)”</strong> หรือ <strong>“โล่รางวัลพร้อมกล่อง (${plaqueBoxFeeVal.toLocaleString()} บาท)”</strong> ด้วยเสมอ<br>
              <strong>ไม่ต้องกังวลเรื่องยอดเงินเดิม:</strong> สลิปเดิมของท่าน (${existingSlips.length} ใบ รวม ${existingSlipsSum.toLocaleString()} บาท) ยังอยู่ในระบบครบถ้วน กรุณาติ๊กเลือกโล่รางวัลด้านล่าง โอนชำระส่วนต่างเพิ่ม และแนบสลิปใบถัดไป แล้วกดปุ่มยืนยันใหม่ได้เลย
            </div>
          </div>
        ` : `
          <div class="notice ok" style="margin-bottom:10px;">
            ${U.icon('checkCircle', 18)}
            <div>ท่านได้บันทึกการตอบรับไว้แล้วเมื่อ ${U.formatThaiDateTime(existing.updatedAt)} (ยอดจอง ${Number(existing.totalAmount || existing.plaqueAmount || 0).toLocaleString()} บาท • แนบสลิปแล้ว ${existingSlips.length} ใบ) — ตรวจสอบการ์ดใบจองด้านล่างได้เลย หากต้องการเพิ่มรายการหรือแนบสลิปเพิ่มสามารถแก้ไขในแบบฟอร์มถัดลงไปโดยสลิปเดิมจะไม่ถูกลบ</div>
          </div>
          <div id="existingVipTicketHost"></div>
        `) : ''}

        ${(!isPreview && !isPreOrder) ? renderNameEngravingVerificationCardHtml(winner, 'cnfNameFix', citizenId) : ''}

        <form id="winnerConfirmSubmitForm" novalidate>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin:12px 0 14px;">
            <h3 style="margin:0; color:var(--purple-950);">1. ตรวจสอบข้อมูลสำหรับสลักบน${certEnabled ? 'เกียรติบัตร / โล่รางวัล' : 'โล่รางวัลเกียรติยศ'}</h3>
            <button type="button" class="btn btn-primary btn-sm" id="btnPreviewMyPlaqueTop" style="background:linear-gradient(135deg,#4C1D95,#7C3AED); border:1.5px solid #FACC15; color:#FFFFFF;">
              ${U.icon('eye', 15)} ดูตัวอย่างโล่รางวัล (ชื่อของท่านเอง)
            </button>
          </div>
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

          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin:18px 0 8px;">
            <h3 style="margin:0; color:var(--purple-950);">3. ${certEnabled ? 'ตัวเลือกย่อยรายการรางวัลที่ประสงค์รับ (สามารถเลือกได้มากกว่า 1 ตัวเลือก)' : 'เลือกรูปแบบโล่รางวัลเกียรติยศที่ประสงค์สั่งจอง'}</h3>
            <button type="button" class="btn btn-gold btn-sm" id="btnPreviewMyPlaque">${U.icon('award', 15)} กดดูตัวอย่างโล่ชื่อของท่านเอง</button>
          </div>
          ${isPS && certEnabled ? `
            <div class="notice gold" style="margin-bottom:12px;">
              ${U.icon('lock', 17)}
              <div><strong>ข้อกำหนดเฉพาะรางวัลอุบลคุรุคุณากรเพชรเสมา:</strong> กรุณาเลือก <strong>“โล่รางวัลเกียรติยศ (${plaqueFeeVal.toLocaleString()} บาท)”</strong> หรือ <strong>“โล่รางวัลพร้อมกล่อง (${plaqueBoxFeeVal.toLocaleString()} บาท)”</strong> ด้วยเสมอ <em>(หากประสงค์รับเกียรติบัตร ต้องเลือกคู่กับโล่รางวัลหรือโล่พร้อมกล่องด้วย ไม่สามารถเลือกเฉพาะเกียรติบัตรเพียงอย่างเดียวได้)</em></div>
            </div>
          ` : ''}
          <p style="margin:0 0 12px; font-size:0.86rem; color:var(--ink-muted);">${isPS && certEnabled ? 'สำหรับรางวัลอุบลคุรุคุณากรเพชรเสมา กรุณาเลือกโล่รางวัล (1,000 บาท) หรือโล่พร้อมกล่อง (1,200 บาท) และสามารถติ๊กเลือกเกียรติบัตร (100 บาท) เพิ่มเติมคู่กันได้' : (certEnabled ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ ระบบจะคำนวณยอดชำระทั้งหมดให้อัตโนมัติ' : 'กรุณาเลือกรูปแบบโล่รางวัลเกียรติยศ (1,000 บาท) หรือ โล่พร้อมกล่อง (1,200 บาท) ระบบจะคำนวณยอดชำระทั้งหมดให้อัตโนมัติ')}</p>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:20px;">
            ${certEnabled ? `
              <label class="check-box-row" style="background:#FFFFFF;">
                <input type="checkbox" id="chkWantCert" ${prevWantCert ? 'checked' : ''}>
                <span><strong>ประสงค์รับเกียรติบัตร</strong> — ค่าใช้จ่าย <strong class="tabular" style="color:var(--purple-900);">${certFeeVal.toLocaleString()} บาท</strong>${isPS ? ' <em style="color:#92400E; font-size:0.82rem;">(เลือกเพิ่มคู่กับโล่รางวัลหรือโล่พร้อมกล่อง)</em>' : ''}</span>
              </label>
            ` : ''}
            <label class="check-box-row" style="background:var(--gold-50); border-color:var(--gold-400);">
              <input type="checkbox" id="chkWantPlaque" ${prevWantPlaque ? 'checked' : ''}>
              <span><strong>โล่รางวัลเกียรติยศ</strong> — ค่าจัดทำ <strong class="tabular" style="color:var(--purple-900);">${plaqueFeeVal.toLocaleString()} บาท</strong></span>
            </label>
            <label class="check-box-row" style="background:#FFF8E7; border-color:var(--gold-500);">
              <input type="checkbox" id="chkWantPlaqueBox" ${prevWantPlaqueBox ? 'checked' : ''}>
              <span><strong>โล่พร้อมกล่อง</strong> — ค่าจัดทำ <strong class="tabular" style="color:var(--purple-900);">${plaqueBoxFeeVal.toLocaleString()} บาท</strong></span>
            </label>
          </div>

          <!-- ส่วนสรุปยอดเงินอัตโนมัติ + QR Code พร้อมเพย์ + อัปโหลดสลิปหลายใบ (สูงสุด 5 ใบ) -->
          <h3 style="margin:18px 0 10px; color:var(--purple-950);">4. สรุปค่าใช้จ่าย ชำระเงินผ่าน QR Code พร้อมเพย์ และแนบสลิปการโอนเงิน</h3>
          <div class="notice ok" style="margin-bottom:14px;">
            ${U.icon('checkCircle', 19)}
            <div>
              <strong>โอนรวมยอดเดียวครั้งเดียวได้เลย — ไม่ต้องโอนแยก 2 รอบ!</strong><br>
              ดูตัวเลขในช่อง <strong>“รวมยอดที่ต้องชำระทั้งสิ้น”</strong> ด้านล่าง แล้วสแกน QR พร้อมเพย์โอนยอดนั้นครั้งเดียว แนบสลิปแค่ 1 ใบจบ <em>(เช่น เกียรติบัตร 100 + โล่พร้อมกล่อง 1,200 = โอนครั้งเดียว 1,300 บาท • ปุ่มเพิ่มสลิปใช้เฉพาะกรณีโอนแยกหลายรอบหรือโอนเพิ่มภายหลังเท่านั้น)</em>
            </div>
          </div>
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

              <div id="slipBalanceIndicator" class="slip-balance-banner is-short" aria-live="polite"></div>

              <div class="field" style="margin-top:12px;">
                <label for="payerType">ผู้รับผิดชอบค่าใช้จ่าย</label>
                <select id="payerType">
                  <option value="ผู้ได้รับรางวัล" ${existing?.payerType === 'ผู้ได้รับรางวัล' ? 'selected' : ''}>ผู้ได้รับรางวัล</option>
                  <option value="หน่วยงานต้นสังกัด" ${existing?.payerType === 'หน่วยงานต้นสังกัด' ? 'selected' : ''}>หน่วยงานต้นสังกัด / สถานศึกษา</option>
                </select>
              </div>
            </div>
          </div>

          <!-- รายการสลิปเดิมที่บันทึกไว้ในระบบแล้ว (ไม่ลบเมื่อแนบเพิ่ม) -->
          ${existingSlips.length ? `
            <div class="slip-ledger-card" style="margin-top:16px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong style="color:var(--purple-950);">สลิปที่แนบไว้ในระบบแล้ว (${existingSlips.length}/5 ใบ — เก็บรักษาครบทุกใบไม่ลบ)</strong>
                <span class="badge badge-purple tabular">รวมยอดสลิปเดิม ${existingSlipsSum.toLocaleString()} บาท</span>
              </div>
              ${existingSlips.map((sl, idx) => `
                <div class="slip-ledger-item">
                  <div style="font-size:0.85rem; line-height:1.55;">
                    <strong>สลิปใบที่ ${sl.slipNo || (idx + 1)}:</strong>
                    บัญชีผู้โอน <strong>${esc(sl.payerName || '-')}</strong>
                    ${sl.bankName && sl.bankName !== '-' ? ` • ${esc(sl.bankName)}` : ''}
                    ${sl.transferDate || sl.transferTime ? `<br>โอนเมื่อ: <span class="tabular">${esc(sl.transferDate || '-')} ${sl.transferTime ? esc(sl.transferTime) + ' น.' : ''}</span>` : ''}
                  </div>
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <strong class="tabular" style="color:var(--purple-900);">${Number(sl.amount || 0).toLocaleString()} บาท</strong>
                    ${sl.url ? `<a href="${esc(sl.url)}" target="_blank" rel="noopener" class="badge badge-gold" style="text-decoration:none;">ดูสลิป ↗</a>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <!-- ส่วนเพิ่มสลิปการโอนเงิน (รองรับสูงสุด 5 ใบ พร้อมชื่อบัญชีผู้โอน/ธนาคาร/วัน/เวลา/ยอดเงิน) -->
          <div id="alreadyPaidReassureBox" class="notice ok hidden" style="margin-top:14px;">
            ${U.icon('checkCircle', 18)}
            <div>
              <strong>ระบบได้รับหลักฐานการโอนเงินของท่านครบตามยอดจองแล้ว — ไม่ต้องแนบสลิปเดิมซ้ำ</strong><br>
              <span id="alreadyPaidReassureText">หากต้องการแก้ไขเฉพาะชื่อ–สกุล หรือช่องทางรับรางวัล สามารถกดปุ่มยืนยันด้านล่างได้ทันที (กดปุ่มเพิ่มสลิปเฉพาะกรณีท่านโอนเงินเพิ่มจากยอดเดิมเท่านั้น)</span>
            </div>
          </div>

          <div style="margin-top:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
              <div>
                <strong style="color:var(--purple-950); font-size:0.95rem;">แนบหลักฐานการโอนเงิน${existingSlips.length ? 'เพิ่มเติม (เฉพาะกรณีโอนเพิ่มจากยอดเดิม)' : ''}</strong>
                <div style="font-size:0.82rem; color:var(--ink-muted);">กรุณาระบุชื่อ–สกุลเจ้าของบัญชีที่โอน ธนาคาร วันที่ เวลา และยอดเงินให้ตรงกับสลิป (กรณีให้ผู้อื่นโอนแทน ให้กรอกชื่อเจ้าของบัญชีที่โอนจริง • ห้ามแนบสลิปใบเดิมซ้ำ)</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btnAddNewSlipRow">${U.icon('plus', 14)} ${existingSlips.length ? 'แนบสลิปโอนเงินเพิ่มเติม (กรณีโอนเพิ่ม)' : 'เพิ่มสลิปการโอนเงิน'}</button>
            </div>
            <div id="newSlipsContainer"></div>
          </div>

          <div class="field full" style="margin:18px 0 14px;">
            <label for="wNote">หมายเหตุเพิ่มเติม (ถ้ามี)</label>
            <input type="text" id="wNote" value="${esc(existing?.note || '')}" placeholder="เช่น ข้อมูลเพิ่มเติมสำหรับวันงานหรือการจัดส่ง">
          </div>

          <div style="margin:0 0 18px; padding:14px 16px; background:#FFFBEB; border:1.5px solid #F59E0B; border-radius:12px;">
            <div style="font-size:0.85rem; color:#78350F; line-height:1.58; margin-bottom:10px;">
              <strong style="color:#9A3412;">⚠️ ข้อตกลงและหมายเหตุสำคัญ (โปรดตรวจสอบข้อมูลทุกครั้งก่อนยืนยัน):</strong><br>
              ขอให้ผู้ได้รับรางวัลทุกท่านตรวจสอบความถูกต้องของ <strong>คำนำหน้าชื่อ ชื่อ–นามสกุล ตำแหน่ง และประเภทรางวัล</strong> อย่างละเอียด หากพบข้อผิดพลาดกรุณาแก้ไขหรือแจ้งขอแก้ไขภายในวันที่ <strong>3 มกราคม 2570</strong>
              <strong style="color:#991B1B;"> ทั้งนี้ หากข้อมูลบนโล่รางวัลหรือเกียรติบัตรฉบับจริงผิดพลาดอันเกิดจากข้อมูลที่ท่านยืนยันไว้ไม่ถูกต้อง ผู้ได้รับรางวัลจะต้องเป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำใหม่ด้วยตนเอง</strong>
            </div>
            <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer; font-size:0.88rem; font-weight:700; color:var(--purple-950); background:#FFFFFF; padding:10px 12px; border-radius:9px; border:1px solid #FCD34D;">
              <input type="checkbox" id="chkConfirmNameLiability" style="width:19px; height:19px; margin-top:2px; accent-color:#15803D; flex-shrink:0;">
              <span>ข้าพเจ้าได้ตรวจสอบ คำนำหน้าชื่อ ชื่อ–นามสกุล ตำแหน่ง และรายการที่สั่งจองถูกต้องครบถ้วนทุกประการแล้ว และรับทราบเงื่อนไขความรับผิดชอบข้างต้น</span>
            </label>
          </div>

          <div id="confirmUploadProgress" class="upload-progress hidden" style="margin-bottom:16px;">
            <strong id="confirmProgLabel">กำลังบันทึกแบบตอบรับและอัปโหลดสลิป...</strong>
            <div class="progress-track"><div class="progress-fill" id="confirmProgBar"></div></div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-gold" id="btnSaveConfirm">${U.icon('checkCircle', 18)} ${isPreview ? 'ทดสอบจำลองการกดยืนยันแบบตอบรับ (ไม่บันทึกจริง)' : (isPreOrder ? 'ยืนยันสั่งจองโล่รางวัลเกียรติยศล่วงหน้าและส่งสลิป' : 'ยืนยันการตอบรับและส่งสลิปการชำระเงิน')}</button>
          </div>
        </form>
      </div>
    `;

    // Bind ด่านที่ 2: แจ้งขอแก้ไขตัวสะกดชื่อ–สกุลในหน้าตอบรับ
    if (!isPreview && !isPreOrder) {
      bindNameEngravingVerificationCard(host, winner, 'cnfNameFix', (nc) => {
        if (nc && nc.requestedFullName) {
          const wInp = host.querySelector('#wFullName');
          if (wInp) wInp.value = nc.requestedFullName;
        }
      });
    }

    // หากเคยตอบรับไว้แล้ว แสดงการ์ดใบจองสไตล์ตั๋วคอนเสิร์ต VIP ด้านบนทันที พร้อมช่องติ๊กยืนยันชื่อและปุ่มขอแก้ไข
    if (existing) {
      const exTicketHost = host.querySelector('#existingVipTicketHost');
      if (exTicketHost) {
        renderVipConcertTicketSection(exTicketHost, {
          winner,
          confirmation: existing,
          slips: existingSlips,
          wantCert: String(existing.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(existing.certFee || 0) > 0,
          wantPlaque: String(existing.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(existing.plaqueFee || 0) > 0,
          wantPlaqueBox: String(existing.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(existing.plaqueBoxFee || 0) > 0,
          certFee: Number(existing.certFee || certFeeVal),
          plaqueFee: Number(existing.plaqueFee || plaqueFeeVal),
          plaqueBoxFee: Number(existing.plaqueBoxFee || plaqueBoxFeeVal),
          shippingFee: Number(existing.shippingFee || 0),
          isPreview,
          citizenId,
          onRequestNameFix: () => {
            const box = host.querySelector('#cnfNameFix_card') || host.querySelector('#wFullName');
            if (box) {
              box.scrollIntoView({ behavior: 'smooth', block: 'center' });
              const toggleBtn = host.querySelector('#cnfNameFix_btnToggle');
              if (toggleBtn) toggleBtn.click();
              else host.querySelector('#wFullName')?.focus();
            } else {
              openPublicIdentityLockedCorrectionModal(winner.appCode);
            }
          },
          onPreviewPlaque: () => openPersonalizedPlaquePreviewModal(Object.assign({}, winner, { fullName: existing.confirmedFullName || winner.fullName, position: existing.confirmedPosition || winner.position }))
        });
      }
    }

    const newSlipsContainer = host.querySelector('#newSlipsContainer');
    const btnAddNewSlipRow = host.querySelector('#btnAddNewSlipRow');
    let slipRowSeq = 0;

    const getNewSlipCards = () => Array.from(newSlipsContainer?.querySelectorAll('.slip-entry-card') || []);
    const getTotalSlipCount = () => existingSlips.length + getNewSlipCards().length;

    const readNewSlipsDraft = () => getNewSlipCards().map((card) => {
      const amtRaw = String(card.querySelector('[data-sl-amount]')?.value || '').replace(/,/g, '').trim();
      const amt = Number(amtRaw);
      return {
        card,
        payerName: String(card.querySelector('[data-sl-payer]')?.value || '').trim(),
        bankName: String(card.querySelector('[data-sl-bank]')?.value || '').trim(),
        transferDate: String(card.querySelector('[data-sl-date]')?.value || '').trim(),
        transferTime: String(card.querySelector('[data-sl-time]')?.value || '').trim(),
        amount: isNaN(amt) ? 0 : amt,
        file: card.querySelector('[data-sl-file]')?.files?.[0] || null
      };
    });

    const syncAddSlipButtonState = () => {
      const totalCnt = getTotalSlipCount();
      if (!btnAddNewSlipRow) return;
      btnAddNewSlipRow.disabled = totalCnt >= 5;
      btnAddNewSlipRow.innerHTML = totalCnt >= 5
        ? 'แนบครบสูงสุด 5 ใบแล้ว'
        : `${U.icon('plus', 14)} ${existingSlips.length ? `แนบสลิปโอนเงินเพิ่มเติม (เฉพาะกรณีโอนเพิ่ม • ใบที่ ${totalCnt + 1}/5)` : `เพิ่มสลิปการโอนเงิน (ใบที่ ${totalCnt + 1}/5)`}`;
      // Renumber visible slip cards cleanly
      getNewSlipCards().forEach((card, i) => {
        const titleEl = card.querySelector('[data-sl-title]');
        if (titleEl) titleEl.textContent = `สลิปใบที่ ${existingSlips.length + i + 1} (จากสูงสุด 5 ใบ)`;
      });
    };

    const addNewSlipRow = (defaultAmount = '', isAutoSync = false) => {
      if (getTotalSlipCount() >= 5) {
        window.App.toast('แนบสลิปได้สูงสุด 5 ใบต่อรายการ', 'warn');
        return;
      }
      slipRowSeq++;
      const rid = `slRow_${slipRowSeq}`;
      const numLabel = existingSlips.length + getNewSlipCards().length + 1;
      const canRemove = existingSlips.length > 0 || getNewSlipCards().length > 0;
      const div = document.createElement('div');
      div.className = 'slip-entry-card';
      div.dataset.slipRowId = rid;
      div.innerHTML = `
        <div class="slip-entry-head">
          <strong data-sl-title style="color:var(--purple-950); font-size:0.92rem;">สลิปใบที่ ${numLabel} (จากสูงสุด 5 ใบ)</strong>
          ${canRemove ? `<button type="button" class="btn btn-secondary btn-sm" data-sl-remove>ลบช่องนี้</button>` : '<span class="badge badge-purple">หลักฐานหลัก</span>'}
        </div>
        <div class="slip-entry-grid">
          <div class="field" style="grid-column: 1 / -1;">
            <label for="${rid}_payer">ชื่อ–สกุล เจ้าของบัญชีที่โอนเงิน <span class="req">*</span></label>
            <input type="text" id="${rid}_payer" data-sl-payer placeholder="เช่น นางสมหญิง ใจดี (กรณีผู้อื่นโอนแทน ให้กรอกชื่อเจ้าของบัญชีผู้โอน)" required>
          </div>
          <div class="field">
            <label for="${rid}_bank">ธนาคารที่โอนเงิน <span class="req">*</span></label>
            <select id="${rid}_bank" data-sl-bank required>
              <option value="">-- เลือกธนาคารที่โอน --</option>
              ${THAI_BANKS.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="${rid}_amount">ยอดเงินตามหน้าสลิปใบนี้ (บาท) <span class="req">*</span></label>
            <input type="text" id="${rid}_amount" data-sl-amount data-sl-auto="${isAutoSync ? '1' : '0'}" inputmode="decimal" value="${defaultAmount !== '' ? esc(String(defaultAmount)) : ''}" placeholder="เช่น 1300 หรือ 1200" required>
            <span class="field-hint">กรอกเลขให้ตรงตามหน้าสลิปใบนี้เป๊ะๆ (หากโอนแยก 2 สลิป ให้กรอกแยกทีละใบ)</span>
          </div>
          <div class="field">
            <label for="${rid}_date">วันที่โอนเงิน <span class="req">*</span></label>
            <input type="date" id="${rid}_date" data-sl-date value="${todayIso}" required>
          </div>
          <div class="field">
            <label for="${rid}_time">เวลาที่โอนเงิน (เช่น 14:35) <span class="req">*</span></label>
            <input type="time" id="${rid}_time" data-sl-time required>
          </div>
          <div class="field" style="grid-column: 1 / -1;">
            <label for="${rid}_file">ไฟล์ภาพสลิป / PDF <span class="req">${isPreview ? '(โหมดทดลอง — ไม่บังคับแนบ)' : '*'}</span></label>
            <input type="file" id="${rid}_file" data-sl-file accept=".jpg,.jpeg,.png,.pdf" style="font-family:var(--font-main);">
            <div data-sl-preview style="margin-top:6px;"></div>
          </div>
        </div>
      `;
      newSlipsContainer.appendChild(div);

      div.querySelector('[data-sl-remove]')?.addEventListener('click', () => {
        div.remove();
        syncAddSlipButtonState();
        calcAndRenderFees();
      });
      div.querySelector('[data-sl-amount]')?.addEventListener('input', (ev) => {
        if (ev.target) {
          ev.target.dataset.slAuto = '0';
          ev.target.classList.remove('slip-amount-check-pulse');
        }
        calcAndRenderFees();
      });
      div.querySelector('[data-sl-payer]')?.addEventListener('focus', () => {
        ConfirmStepCoach.show(
          'ขั้นที่ 4 • สลิป',
          'ระบุชื่อ–สกุลเจ้าของบัญชีที่โอนเงินจริง',
          'พิมพ์ชื่อ–สกุลตามหน้าสลิป (หากให้ผู้อื่นโอนแทน ให้กรอกชื่อเจ้าของบัญชีผู้โอนจริง เพื่อให้เจ้าหน้าที่ตรวจยอดได้ทันที)',
          'info', 10000
        );
      });
      div.querySelector('[data-sl-bank]')?.addEventListener('focus', () => {
        ConfirmStepCoach.show(
          'ขั้นที่ 4 • สลิป',
          'เลือกธนาคารต้นทางที่ใช้โอนเงิน',
          'เลือกชื่อธนาคารของบัญชีผู้โอนตามที่ปรากฏบนภาพสลิป',
          'info', 8000
        );
      });
      div.querySelector('[data-sl-amount]')?.addEventListener('focus', () => {
        const multiSlip = getTotalSlipCount() > 1;
        ConfirmStepCoach.show(
          'ขั้นที่ 4 • ยอดเงิน',
          'กรอกยอดเงินให้ตรงกับเลขบนหน้าสลิปใบนี้เป๊ะๆ',
          multiSlip
            ? 'ท่านแนบมากกว่า 1 สลิป โปรดตรวจสอบให้แน่ใจว่ากรอกยอดแยกตามหน้าสลิปแต่ละใบ (เช่น ใบที่ 1 = 1200 และใบที่ 2 = 100) ห้ามกรอกยอดรวมซ้ำ'
            : 'โอนรวมยอดเดียว 1 สลิป กรอกยอดตามหน้าสลิปได้เลย (หากโอนแยก 2 สลิป เช่น 1,200 + 100 ให้กรอกยอดแยกตามหน้าสลิปแต่ละใบ)',
          multiSlip ? 'warn' : 'info', 11000
        );
      });
      div.querySelector('[data-sl-date]')?.addEventListener('focus', () => {
        ConfirmStepCoach.show('ขั้นที่ 4 • สลิป', 'ระบุวันที่โอนเงินตามหน้าสลิป', 'เลือกวันที่ที่ทำรายการโอนเงินให้ตรงกับหลักฐานสลิป', 'info', 8000);
      });
      div.querySelector('[data-sl-time]')?.addEventListener('focus', () => {
        ConfirmStepCoach.show('ขั้นที่ 4 • สลิป', 'ระบุเวลาที่โอนเงิน (ชั่วโมง:นาที)', 'กรอกเวลาตามหน้าสลิป เช่น 09:45 หรือ 14:30 เพื่อให้ตรวจสอบ Statement ได้รวดเร็ว', 'info', 9000);
      });
      div.querySelector('[data-sl-file]')?.addEventListener('click', () => {
        ConfirmStepCoach.show(
          'ขั้นที่ 4 • แนบไฟล์',
          'เลือกภาพสลิปที่เห็นยอดเงินและวัน–เวลาชัดเจน',
          existingSlips.length
            ? 'สลิปใบเดิมยังอยู่ในระบบครบถ้วน กรุณาแนบเฉพาะสลิปใบใหม่ที่โอนเพิ่มเท่านั้น (ห้ามแนบสลิปเดิมซ้ำ)'
            : 'สามารถแนบไฟล์ภาพ (.jpg / .png) หรือ PDF ของสลิปการโอนเงินได้ทันที',
          'ok', 10000
        );
      });
      div.querySelector('[data-sl-file]')?.addEventListener('change', (ev) => {
        const f = ev.target.files?.[0];
        const prevWrap = div.querySelector('[data-sl-preview]');
        if (!prevWrap) return;
        if (!f) { prevWrap.innerHTML = ''; return; }
        if (f.type.startsWith('image/')) {
          prevWrap.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="ตัวอย่างสลิป" style="max-height:110px; border-radius:8px; border:1px solid var(--border-strong);">`;
        } else {
          prevWrap.innerHTML = `<span class="badge badge-green">เลือกไฟล์ PDF แล้ว: ${esc(f.name)}</span>`;
        }
      });
      syncAddSlipButtonState();
    };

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
      const balEl = host.querySelector('#slipBalanceIndicator');
      const lines = [];
      if (wantCert) lines.push(`<div class="fee-line"><span>เกียรติบัตร</span><strong class="tabular">${cFee.toLocaleString()} บาท</strong></div>`);
      if (wantPlaque) lines.push(`<div class="fee-line"><span>โล่รางวัลเกียรติยศ</span><strong class="tabular">${pFee.toLocaleString()} บาท</strong></div>`);
      if (wantPlaqueBox) lines.push(`<div class="fee-line"><span>โล่พร้อมกล่อง</span><strong class="tabular">${pbFee.toLocaleString()} บาท</strong></div>`);
      if (isPostal) lines.push(`<div class="fee-line"><span>ค่าจัดส่งทางไปรษณีย์</span><strong class="tabular">${sFee.toLocaleString()} บาท</strong></div>`);
      if (!lines.length) lines.push(`<div class="fee-line" style="color:var(--err-ink);"><span>${certEnabled ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง)' : 'กรุณาเลือกรูปแบบโล่รางวัลเกียรติยศอย่างน้อย 1 รายการ (1,000 บาท หรือ 1,200 บาท)'}</span><strong>-</strong></div>`);
      if (listEl) listEl.innerHTML = lines.join('');
      if (totalEl) totalEl.textContent = `${total.toLocaleString()} บาท`;

      // อัปเดตยอดเงินในช่องสลิปใบแรกอัตโนมัติตามรายการที่ผู้สมัครติ๊กเลือก (ป้องกันลืมแก้เลข 100 เป็น 1,100 / 1,300 / 1,400!)
      const cardsNow = getNewSlipCards();
      if (cardsNow.length === 1) {
        const autoAmtEl = cardsNow[0].querySelector('[data-sl-amount]');
        if (autoAmtEl && autoAmtEl.dataset.slAuto === '1') {
          const autoTarget = Math.max(0, total - existingSlipsSum);
          autoAmtEl.value = autoTarget > 0 ? String(autoTarget) : '';
        }
      }

      const draftListNow = readNewSlipsDraft();
      const draftSum = draftListNow.reduce((s, x) => s + (x.amount > 0 ? x.amount : 0), 0);
      const combinedSlipSum = Math.round((existingSlipsSum + draftSum) * 100) / 100;
      const diff = Math.round((combinedSlipSum - total) * 100) / 100;
      const paidBox = host.querySelector('#alreadyPaidReassureBox');
      const paidTxt = host.querySelector('#alreadyPaidReassureText');
      if (paidBox) {
        const alreadyCovered = existingSlips.length > 0 && total > 0 && existingSlipsSum >= total;
        paidBox.classList.toggle('hidden', !alreadyCovered);
        if (alreadyCovered && paidTxt) {
          paidTxt.textContent = `ท่านแนบสลิปเดิมไว้แล้ว ${existingSlips.length} ใบ (รวม ${existingSlipsSum.toLocaleString()} บาท จากยอดจอง ${total.toLocaleString()} บาท) — ไม่ต้องแนบสลิปเดิมซ้ำ หากต้องการแก้เฉพาะชื่อ–สกุลหรือช่องทางรับรางวัล กดยืนยันด้านล่างได้ทันที`;
        }
      }
      if (balEl) {
        if (total <= 0) {
          balEl.className = 'slip-balance-banner is-over';
          balEl.innerHTML = '<span>กรุณาเลือกรายการโล่รางวัลด้านบนก่อน</span><span class="tabular">-</span>';
        } else if (diff === 0) {
          balEl.className = 'slip-balance-banner is-match';
          balEl.innerHTML = `<span>✓ ยอดสลิปรวมตรงตามยอดจองครบถ้วน</span><span class="tabular">${combinedSlipSum.toLocaleString()} / ${total.toLocaleString()} บาท</span>`;
        } else if (diff < 0) {
          balEl.className = 'slip-balance-banner is-short';
          balEl.innerHTML = `<span>ยังมียอดโอนคงเหลืออีก ${Math.abs(diff).toLocaleString()} บาท (แนบสลิปโอนเพิ่มได้สูงสุด 5 ใบ)</span><span class="tabular">โอนแล้ว ${combinedSlipSum.toLocaleString()} / ${total.toLocaleString()} บาท</span>`;
        } else {
          balEl.className = 'slip-balance-banner is-over';
          balEl.innerHTML = `<span>ยอดสลิปรวมเกินยอดจอง +${diff.toLocaleString()} บาท (กรุณาตรวจสอบรายการที่เลือกหรือยอดเงินในสลิป)</span><span class="tabular">${combinedSlipSum.toLocaleString()} / ${total.toLocaleString()} บาท</span>`;
        }
      }
      return { att, isPostal, isNom, wantCert, wantPlaque, wantPlaqueBox, cFee, pFee, pbFee, sFee, total, combinedSlipSum, diff };
    };

    // สร้างช่องสลิปเริ่มต้น 1 ใบพร้อมเปิด auto-sync ยอดตามรายการที่เลือก
    const initState = calcAndRenderFees();
    if (existingSlips.length === 0) {
      addNewSlipRow(initState.total > 0 ? initState.total : '', true);
    } else if (initState.total > existingSlipsSum && existingSlips.length < 5) {
      addNewSlipRow(initState.total - existingSlipsSum, true);
    } else {
      syncAddSlipButtonState();
    }

    btnAddNewSlipRow?.addEventListener('click', () => {
      const stNow = calcAndRenderFees();
      const cardsBefore = getNewSlipCards();
      let firstAutoFlagged = false;
      if (cardsBefore.length === 1) {
        const firstAmtEl = cardsBefore[0].querySelector('[data-sl-amount]');
        if (firstAmtEl && (firstAmtEl.dataset.slAuto === '1' || Number(String(firstAmtEl.value || '').replace(/,/g, '')) === stNow.total)) {
          firstAmtEl.dataset.slAuto = '0';
          firstAmtEl.classList.add('slip-amount-check-pulse');
          firstAutoFlagged = true;
        }
      }
      const rem = stNow.total - stNow.combinedSlipSum;
      addNewSlipRow(rem > 0 ? rem : '');
      calcAndRenderFees();
      ConfirmStepCoach.show(
        'แนบสลิปเพิ่ม',
        firstAutoFlagged ? 'โปรดตรวจแก้ยอดเงินของ “สลิปใบที่ 1” ด้วย!' : 'เพิ่มช่องแนบสลิปใบใหม่แล้ว',
        firstAutoFlagged
          ? 'เมื่อโอนแยกหลายสลิป (เช่น 1,200 + 100) โปรดแก้ตัวเลขในช่องกรอบสีส้มของสลิปใบที่ 1 ให้ตรงตามหน้าสลิปใบที่ 1 และกรอกยอดใบที่ 2 ตามหน้าสลิปใบที่ 2 (ห้ามแนบสลิปเดิมซ้ำ)'
          : 'สลิปใบเดิมยังอยู่ครบในระบบ กรุณากรอกข้อมูลและแนบเฉพาะสลิปใบใหม่ที่โอนเพิ่มเติมเท่านั้น (ห้ามแนบสลิปเดิมซ้ำ)',
        'warn', 14000
      );
    });

    // เปิดคำแนะนำเริ่มต้นทันทีเมื่อโหลดแบบตอบรับสำเร็จ
    ConfirmStepCoach.show(
      'พร้อมตอบรับแล้ว',
      existing ? 'พบประวัติการตอบรับเดิม — สลิปเดิมอยู่ครบไม่ถูกลบ' : 'ทำตามขั้นตอน 1 → 4 ได้ทันที',
      existing
        ? 'หากต้องการตรวจชื่อ/โหลดการ์ด VIP สามารถดูด้านบนได้ทันที • หากเปลี่ยนใจเพิ่มกล่อง (+200 บ.) ให้ติ๊กเปลี่ยนรายการแล้วแนบเฉพาะสลิปใบใหม่'
        : 'เริ่มจากขั้นที่ 1 ตรวจคำนำหน้า ชื่อ–นามสกุล และกดปุ่ม “ดูตัวอย่างโล่ชื่อของท่านเอง” จากนั้นเลือกรายการ โอนยอดรวม 1 สลิป แล้วกดยืนยัน',
      'ok', 12000
    );

    // ผูกป็อปอัพแนะนำขั้นตอนกับทุกช่องกรอกและทุกตัวเลือกในแบบฟอร์ม
    host.querySelector('#wFullName')?.addEventListener('focus', () => {
      ConfirmStepCoach.show(
        'ขั้นที่ 1 • ตรวจชื่อ',
        'ตรวจสอบคำนำหน้าและชื่อ–นามสกุลให้ถูกต้องทุกตัวอักษร',
        'ชื่อนี้จะใช้สลักบนโล่และเกียรติบัตรจริง แนะนำกดปุ่ม “ดูตัวอย่างโล่ชื่อของท่านเอง” ด้านบน • หากสะกดผิดกดปุ่ม “แจ้งขอแก้ไข” ในกรอบสีม่วงด้านบนได้ทันที',
        'info', 11000
      );
    });
    host.querySelector('#wPosition')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 1 • ตำแหน่ง', 'ตรวจสอบตำแหน่งให้เป็นปัจจุบัน', 'เช่น ครูชำนาญการพิเศษ / ผู้อำนวยการโรงเรียน / นักวิชาการศึกษา เพื่อความถูกต้องในทะเบียนผู้รับรางวัล', 'info', 8000);
    });
    host.querySelector('#wOrg')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 1 • สถานศึกษา', 'ตรวจสอบชื่อสถานศึกษา / หน่วยงาน', 'ระบุชื่อโรงเรียนหรือหน่วยงานสังกัดให้ครบถ้วนชัดเจน', 'info', 8000);
    });
    host.querySelector('#wPhone')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 1 • เบอร์โทร', 'กรอกเบอร์โทรศัพท์ที่ติดต่อได้สะดวก', 'ใช้สำหรับเจ้าหน้าที่ติดต่อประสานงานกรณีข้อมูลหรือหลักฐานการโอนเงินคลาดเคลื่อน', 'info', 8000);
    });
    host.querySelector('#proxyName')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 2 • ผู้รับแทน', 'ระบุชื่อ–สกุลผู้ที่เสนอชื่อที่จะมารับแทน', 'กรอกคำนำหน้า ชื่อ และนามสกุลของผู้เสนอชื่อที่จะเดินทางมารับรางวัลแทนในวันงาน', 'info', 9000);
    });
    host.querySelector('#shippingAddress')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 2 • ไปรษณีย์', 'กรอกที่อยู่จัดส่งให้ครบพร้อมรหัสไปรษณีย์', 'ระบุชื่อผู้รับ บ้านเลขที่ หมู่ ตำบล อำเภอ จังหวัด และรหัสไปรษณีย์ 5 หลัก เพื่อป้องกันพัสดุตีกลับ', 'info', 10000);
    });
    host.querySelector('#shippingPhone')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 2 • ไปรษณีย์', 'เบอร์โทรศัพท์สำหรับเจ้าหน้าที่ไปรษณีย์ติดต่อ', 'กรอกเบอร์โทรที่สามารถรับสายได้ในวันนำส่งพัสดุ', 'info', 8000);
    });
    host.querySelector('#payerType')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('ขั้นที่ 4 • ผู้ชำระเงิน', 'เลือกผู้รับผิดชอบค่าใช้จ่าย', 'เลือก “ผู้ได้รับรางวัล” หรือ “หน่วยงานต้นสังกัด / สถานศึกษา” ตามความเป็นจริง', 'info', 8000);
    });
    host.querySelector('#wNote')?.addEventListener('focus', () => {
      ConfirmStepCoach.show('หมายเหตุ', 'ช่องหมายเหตุเพิ่มเติม (ไม่บังคับกรอก)', 'ใช้แจ้งข้อมูลเพิ่มเติมสำหรับเจ้าหน้าที่ เช่น แจ้งกรณีโอนรวมหรือข้อมูลเฉพาะราย', 'info', 8000);
    });
    host.querySelector('#chkConfirmNameLiability')?.addEventListener('change', (ev) => {
      if (ev.target.checked) {
        ConfirmStepCoach.show(
          'ขั้นสุดท้าย',
          'ตรวจสอบครบถ้วนแล้ว — กดปุ่มยืนยันสีทองด้านล่างได้เลย',
          'เมื่อกดยืนยันสำเร็จ ระบบจะออก “การ์ดใบจอง VIP” ให้บันทึกรูปเก็บไว้เป็นหลักฐานทันที',
          'ok', 9000
        );
      }
    });

    host.querySelectorAll('input[name="attendanceType"]').forEach(r => r.addEventListener('change', () => {
      calcAndRenderFees();
      const val = String(r.value || '');
      if (val.includes('ไปรษณีย์')) {
        ConfirmStepCoach.show(
          'ขั้นที่ 2 • ไปรษณีย์',
          'เลือกจัดส่งทางไปรษณีย์ (+100 บาท)',
          'ระบบบวกค่าจัดส่ง 100 บาทเข้ายอดรวมให้อัตโนมัติ กรุณากรอกที่อยู่พร้อมรหัสไปรษณีย์และเบอร์โทรในช่องสีฟ้าด้านล่างให้ครบถ้วน',
          'info', 10000
        );
      } else if (val.includes('ผู้ที่เสนอชื่อ')) {
        ConfirmStepCoach.show(
          'ขั้นที่ 2 • รับแทน',
          'เลือกให้ผู้ที่เสนอชื่อเข้ารับรางวัลแทน',
          'กรุณาระบุชื่อ–สกุล และเบอร์โทรศัพท์ของผู้เสนอชื่อในช่องด้านล่างให้ครบถ้วน',
          'info', 9000
        );
      } else {
        ConfirmStepCoach.show(
          'ขั้นที่ 2 • งานวันครูฯ',
          'เลือกเข้ารับรางวัลด้วยตนเองในงานวันครู ครั้งที่ 71',
          'วันเสาร์ที่ 16 มกราคม 2570 ณ โรงแรมสุนีย์แกรนด์ จ.อุบลราชธานี • ขั้นถัดไปเลือกรายการรางวัลในข้อ 3 ได้เลย',
          'ok', 9000
        );
      }
    }));
    const chkCertEl = host.querySelector('#chkWantCert');
    const chkPlaqueEl = host.querySelector('#chkWantPlaque');
    const chkPlaqueBoxEl = host.querySelector('#chkWantPlaqueBox');

    // ป็อปอัพเตือนทันทีเมื่อผู้สมัครเผลอติ๊กทั้ง “โล่ 1,000 บ.” และ “โล่พร้อมกล่อง 1,200 บ.” พร้อมกัน (กันยอดกระโดด 2,200–2,300 บ. โดยเข้าใจผิด!)
    const warnIfDoublePlaqueTicked = () => {
      if (!chkPlaqueEl?.checked || !chkPlaqueBoxEl?.checked) return;
      window.App.openModal(`
        <div class="modal-header" style="background:linear-gradient(135deg,#92400E,#B45309); color:#FFFFFF;">
          <h3 style="color:#FFFFFF; display:flex; align-items:center; gap:8px;">${U.icon('alertCircle', 20)} ตรวจสอบรายการโล่รางวัล (ท่านติ๊กเลือกโล่ทั้ง 2 แบบพร้อมกัน)</h3>
          <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body" style="line-height:1.68; font-size:0.94rem;">
          <div class="notice gold" style="margin-bottom:12px;">
            ${U.icon('award', 19)}
            <div>
              <strong>โปรดสังเกต:</strong> รายการ <strong>“โล่พร้อมกล่อง (1,200 บาท)”</strong> <u>รวมตัวโล่รางวัลและกล่องแล้ว</u> ไม่จำเป็นต้องติ๊กช่อง “โล่รางวัล (1,000 บาท)” เพิ่มอีก
            </div>
          </div>
          <p style="margin:0 0 8px;">หากท่านติ๊กทั้ง 2 ช่องพร้อมกัน ระบบจะคิดค่าโล่เป็น <strong>${(plaqueFeeVal + plaqueBoxFeeVal).toLocaleString()} บาท (สั่งทำโล่จำนวน 2 ชิ้น)</strong></p>
          <p style="margin:0; color:var(--ink-secondary);">กรุณาเลือกความประสงค์ที่ถูกต้องด้านล่าง:</p>
        </div>
        <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btnKeepBothPlaques">ยืนยันต้องการสั่งโล่ 2 ชิ้นจริง (${(plaqueFeeVal + plaqueBoxFeeVal).toLocaleString()} บ.)</button>
          <button type="button" class="btn btn-gold" id="btnSwitchToBoxOnly">${U.icon('checkCircle', 16)} เลือกเฉพาะ “โล่พร้อมกล่อง (${plaqueBoxFeeVal.toLocaleString()} บาท)” (แนะนำ)</button>
        </div>
      `);
      document.getElementById('btnSwitchToBoxOnly')?.addEventListener('click', () => {
        if (chkPlaqueEl) chkPlaqueEl.checked = false;
        if (chkPlaqueBoxEl) chkPlaqueBoxEl.checked = true;
        window.App.closeModal();
        const stAfter = calcAndRenderFees();
        ConfirmStepCoach.show(
          'ขั้นที่ 3 • ปรับรายการแล้ว',
          `เลือกโล่พร้อมกล่อง (${plaqueBoxFeeVal.toLocaleString()} บาท) เรียบร้อย`,
          existingSlipsSum > 0 && stAfter.total > existingSlipsSum
            ? `สลิปเดิม ${existingSlipsSum.toLocaleString()} บาท ยังอยู่ครบในระบบ โอนเพิ่มเฉพาะส่วนต่าง ${(stAfter.total - existingSlipsSum).toLocaleString()} บาท แล้วแนบเฉพาะสลิปใบใหม่`
            : `รวมยอดที่ต้องชำระทั้งสิ้น ${stAfter.total.toLocaleString()} บาท — โอนครั้งเดียว 1 สลิปได้เลย`,
          'ok', 11000
        );
      });
      document.getElementById('btnKeepBothPlaques')?.addEventListener('click', () => {
        window.App.closeModal();
      });
    };

    // ล็อกกฎรางวัลอุบลคุรุคุณากรเพชรเสมา (PS): ถ้าติ๊กเกียรติบัตร ต้องมีโล่ หรือโล่พร้อมกล่อง คู่ด้วยเสมอ!
    const enforcePsPlaqueLock = (changedId) => {
      if (!isPS) return;
      const cOn = !!chkCertEl?.checked;
      const pOn = !!chkPlaqueEl?.checked;
      const pbOn = !!chkPlaqueBoxEl?.checked;
      if (changedId === 'cert' && cOn && !pOn && !pbOn) {
        if (chkPlaqueBoxEl) chkPlaqueBoxEl.checked = true;
        window.App.toast('รางวัลอุบลคุรุคุณากรเพชรเสมา: ระบบเลือกโล่รางวัลพร้อมกล่องคู่ให้ด้วย (สามารถเปลี่ยนเป็นเฉพาะโล่ 1,000 บาทได้)', 'info');
      } else if ((changedId === 'plaque' || changedId === 'plaqueBox') && cOn && !pOn && !pbOn) {
        if (changedId === 'plaque' && chkPlaqueEl) chkPlaqueEl.checked = true;
        if (changedId === 'plaqueBox' && chkPlaqueBoxEl) chkPlaqueBoxEl.checked = true;
        window.App.toast('สำหรับรางวัลอุบลคุรุคุณากรเพชรเสมา หากรับเกียรติบัตรต้องเลือกโล่รางวัลหรือโล่พร้อมกล่องอย่างน้อย 1 รายการด้วย', 'warn');
      }
    };
    chkCertEl?.addEventListener('change', () => {
      enforcePsPlaqueLock('cert');
      const st = calcAndRenderFees();
      if (chkCertEl.checked) {
        ConfirmStepCoach.show(
          'ขั้นที่ 3 • เกียรติบัตร',
          `เลือกเกียรติบัตร (+${certFeeVal.toLocaleString()} บาท) — ยอดรวมตอนนี้ ${st.total.toLocaleString()} บาท`,
          existingSlipsSum > 0 && st.total > existingSlipsSum
            ? `สลิปเดิม ${existingSlipsSum.toLocaleString()} บาท อยู่ครบในระบบ โอนเพิ่มเฉพาะส่วนต่าง ${(st.total - existingSlipsSum).toLocaleString()} บาท แล้วกด “+ แนบสลิปเพิ่มเติม”`
            : 'สามารถโอนรวมยอดเดียวพร้อมโล่รางวัลใน 1 สลิปได้เลย ไม่ต้องโอนแยก 2 รอบ',
          'ok', 10000
        );
      }
    });
    chkPlaqueEl?.addEventListener('change', () => {
      enforcePsPlaqueLock('plaque');
      const st = calcAndRenderFees();
      if (chkPlaqueEl.checked && chkPlaqueBoxEl?.checked) {
        warnIfDoublePlaqueTicked();
      } else if (chkPlaqueEl.checked) {
        ConfirmStepCoach.show(
          'ขั้นที่ 3 • เฉพาะโล่',
          `เลือกเฉพาะโล่รางวัล (${plaqueFeeVal.toLocaleString()} บาท • ไม่มีกล่อง)`,
          `ยอดรวมตอนนี้ ${st.total.toLocaleString()} บาท • หากต้องการแบบมีกล่อง ให้ติ๊กช่องนี้ออกแล้วเลือกเฉพาะ “โล่พร้อมกล่อง 1,200 บาท” แทน`,
          'info', 10000
        );
      }
    });
    chkPlaqueBoxEl?.addEventListener('change', () => {
      enforcePsPlaqueLock('plaqueBox');
      const st = calcAndRenderFees();
      if (chkPlaqueEl?.checked && chkPlaqueBoxEl.checked) {
        warnIfDoublePlaqueTicked();
      } else if (chkPlaqueBoxEl.checked) {
        ConfirmStepCoach.show(
          'ขั้นที่ 3 • โล่พร้อมกล่อง',
          `เลือกโล่พร้อมกล่อง (${plaqueBoxFeeVal.toLocaleString()} บาท — รวมตัวโล่แล้ว!)`,
          existingSlipsSum > 0 && st.total > existingSlipsSum
            ? `สลิปเดิม ${existingSlipsSum.toLocaleString()} บาท ยังอยู่ครบในระบบ โอนเพิ่มเฉพาะส่วนต่าง ${(st.total - existingSlipsSum).toLocaleString()} บาท แล้วแนบเฉพาะสลิปใบใหม่ (ห้ามแนบสลิปเดิมซ้ำ)`
            : `ยอดรวมตอนนี้ ${st.total.toLocaleString()} บาท — สแกน QR โอนยอดเดียวครั้งเดียว แนบ 1 สลิปได้เลย`,
          'ok', 11000
        );
      }
    });

    const openMyPlaquePreview = () => {
      const liveName = (host.querySelector('#wFullName')?.value || winner.fullName || '').trim();
      const livePos = (host.querySelector('#wPosition')?.value || winner.position || '').trim();
      openPersonalizedPlaquePreviewModal(
        Object.assign({}, winner, { fullName: liveName, position: livePos }),
        () => {
          if (chkPlaqueBoxEl) chkPlaqueBoxEl.checked = true;
          calcAndRenderFees();
          window.App.toast('เลือกโล่พร้อมกล่อง (1,200 บาท) ให้เรียบร้อยแล้ว', 'ok');
        }
      );
    };
    host.querySelector('#btnPreviewMyPlaqueTop')?.addEventListener('click', openMyPlaquePreview);
    host.querySelector('#btnPreviewMyPlaque')?.addEventListener('click', openMyPlaquePreview);
    calcAndRenderFees();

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
      const newSlips = readNewSlipsDraft();

      if (!fullName || !pos || !org || !phone) {
        window.App.toast('กรุณากรอกข้อมูลชื่อ–สกุล ตำแหน่ง สถานศึกษา และเบอร์โทรศัพท์ให้ครบถ้วน', 'err');
        return;
      }
      if (!host.querySelector('#chkConfirmNameLiability')?.checked) {
        window.App.toast('กรุณาติ๊กถูกช่องยืนยันการตรวจสอบความถูกต้องของชื่อ–สกุลและรับทราบเงื่อนไขก่อนกดยืนยัน', 'err');
        host.querySelector('#chkConfirmNameLiability')?.focus();
        return;
      }
      if (!state.wantCert && !state.wantPlaque && !state.wantPlaqueBox) {
        window.App.toast(certEnabled
          ? 'กรุณาติ๊กเลือกอย่างน้อย 1 รายการ (เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง)'
          : 'กรุณาเลือกรูปแบบโล่รางวัลเกียรติยศอย่างน้อย 1 รายการ (1,000 บาท หรือ 1,200 บาท)', 'err');
        return;
      }
      if (isPS && !state.wantPlaque && !state.wantPlaqueBox) {
        window.App.toast('สำหรับรางวัลอุบลคุรุคุณากรเพชรเสมา กรุณาเลือก “โล่รางวัล (1,000 บาท)” หรือ “โล่รางวัลพร้อมกล่อง (1,200 บาท)” ด้วย (ไม่สามารถเลือกเฉพาะเกียรติบัตรเพียงอย่างเดียวได้)', 'err');
        chkPlaqueBoxEl?.focus();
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
      if (!isPreview && existingSlips.length === 0 && newSlips.length === 0) {
        window.App.toast('กรุณากดปุ่ม "เพิ่มสลิปการโอนเงิน" และแนบหลักฐานอย่างน้อย 1 ใบ', 'err');
        return;
      }
      if (!isPreview && state.total > 0 && state.combinedSlipSum > 0 && state.combinedSlipSum < state.total) {
        const shortfall = Math.round((state.total - state.combinedSlipSum) * 100) / 100;
        const okShort = window.confirm(
          `แจ้งเตือนยอดเงินในช่องสลิปไม่ตรงกับยอดจอง:\n` +
          `• ยอดจองรวมของท่าน: ${state.total.toLocaleString()} บาท\n` +
          `• ยอดเงินที่กรอกในช่องสลิป: ${state.combinedSlipSum.toLocaleString()} บาท (น้อยกว่า ${shortfall.toLocaleString()} บาท)\n\n` +
          `หากในสลิปจริงท่านโอนครบ ${state.total.toLocaleString()} บาทแล้ว กรุณากด "ยกเลิก" เพื่อแก้ตัวเลขในช่อง "ยอดเงินตามหน้าสลิปใบนี้ (บาท)" ให้ตรงกับสลิปจริงก่อนกดยืนยัน\n` +
          `(กด "ตกลง" เฉพาะกรณีโอนแบ่งจ่ายบางส่วนจริงเท่านั้น)`
        );
        if (!okShort) {
          host.querySelector('[data-sl-amount]')?.focus();
          host.querySelector('[data-sl-amount]')?.select?.();
          return;
        }
      }
      if (!isPreview && state.total > 0 && state.combinedSlipSum > state.total) {
        const overpay = Math.round((state.combinedSlipSum - state.total) * 100) / 100;
        const okOver = window.confirm(
          `แจ้งเตือนยอดเงินในช่องสลิปเกินยอดจอง:\n` +
          `• ยอดจองรวมของท่าน: ${state.total.toLocaleString()} บาท\n` +
          `• ยอดรวมในช่องสลิปทั้งหมด: ${state.combinedSlipSum.toLocaleString()} บาท (เกินอยู่ +${overpay.toLocaleString()} บาท)\n\n` +
          `กรณีโอนแยก 2 สลิป (เช่น 1,200 + 100) โปรดตรวจดูว่าช่องยอดเงินของสลิปใบที่ 1 กรอกตรงตามหน้าสลิปใบที่ 1 แล้วหรือไม่ (ห้ามกรอกยอดรวมซ้ำ)\n` +
          `กด "ยกเลิก" เพื่อกลับไปแก้ตัวเลขให้ตรงกับหน้าสลิปจริงก่อนยืนยัน`
        );
        if (!okOver) {
          const firstAmt = host.querySelector('[data-sl-amount]');
          if (firstAmt) {
            firstAmt.classList.add('slip-amount-check-pulse');
            firstAmt.focus();
            firstAmt.select?.();
          }
          return;
        }
      }

      // ตรวจสอบความครบถ้วนของข้อมูลสลิปทุกใบที่เพิ่มเข้ามาใหม่
      for (let i = 0; i < newSlips.length; i++) {
        const s = newSlips[i];
        const no = existingSlips.length + i + 1;
        if (!s.payerName) {
          window.App.toast(`สลิปใบที่ ${no}: กรุณากรอกชื่อ–สกุลเจ้าของบัญชีที่โอนเงิน`, 'err');
          s.card.querySelector('[data-sl-payer]')?.focus();
          return;
        }
        if (!s.bankName) {
          window.App.toast(`สลิปใบที่ ${no}: กรุณาเลือกธนาคารที่โอนเงิน`, 'err');
          s.card.querySelector('[data-sl-bank]')?.focus();
          return;
        }
        if (!s.transferDate || !s.transferTime) {
          window.App.toast(`สลิปใบที่ ${no}: กรุณาระบุวันที่และเวลาที่โอนเงินให้ครบถ้วน`, 'err');
          s.card.querySelector(!s.transferDate ? '[data-sl-date]' : '[data-sl-time]')?.focus();
          return;
        }
        if (!(s.amount > 0)) {
          window.App.toast(`สลิปใบที่ ${no}: กรุณาระบุยอดเงินในสลิปให้ถูกต้อง`, 'err');
          s.card.querySelector('[data-sl-amount]')?.focus();
          return;
        }
        if (!isPreview && !s.file) {
          window.App.toast(`สลิปใบที่ ${no}: กรุณาเลือกไฟล์ภาพหรือ PDF ของสลิปการโอนเงิน`, 'err');
          s.card.querySelector('[data-sl-file]')?.focus();
          return;
        }
      }

      // ป้องกันการแนบสลิปใบเดิมซ้ำ (เทียบกับสลิปเดิมในระบบ และเทียบระหว่างสลิปใหม่ด้วยกันเอง)
      const normSlipKey = (bk, dt, tm, am) => `${String(bk || '').trim().toLowerCase().replace(/\s+/g, '')}|${String(dt || '').trim()}|${String(tm || '').trim()}|${Math.round(Number(am || 0) * 100)}`;
      const seenKeys = new Set();
      const seenFiles = new Set();
      existingSlips.forEach((es) => {
        if (!es.legacy && es.transferDate && es.transferTime) {
          seenKeys.add(normSlipKey(es.bankName, es.transferDate, es.transferTime, es.amount));
        }
      });
      for (let i = 0; i < newSlips.length; i++) {
        const s = newSlips[i];
        const no = existingSlips.length + i + 1;
        const mKey = normSlipKey(s.bankName, s.transferDate, s.transferTime, s.amount);
        if (seenKeys.has(mKey)) {
          window.App.toast(`สลิปใบที่ ${no}: ข้อมูลธนาคาร วันที่ เวลา และยอดเงินซ้ำกับสลิปที่บันทึกไว้แล้ว ระบบบันทึกสลิปเดิมไว้เรียบร้อย ไม่ต้องแนบซ้ำ`, 'err');
          s.card.querySelector('[data-sl-time]')?.focus();
          return;
        }
        seenKeys.add(mKey);
        if (s.file) {
          const fKey = `${s.file.name}|${s.file.size}|${s.file.lastModified}`;
          if (seenFiles.has(fKey)) {
            window.App.toast(`สลิปใบที่ ${no}: ท่านเลือกไฟล์ภาพสลิปใบเดียวกันซ้ำ กรุณาลบช่องสลิปซ้ำออกก่อนส่ง`, 'err');
            s.card.querySelector('[data-sl-file]')?.focus();
            return;
          }
          seenFiles.add(fKey);
        }
      }

      const renderReceipt = (c, finalSlips) => {
        const slipsAll = Array.isArray(finalSlips) ? finalSlips : [];
        const slipsSum = slipsAll.reduce((acc, x) => acc + Number(x.amount || 0), 0);

        host.innerHTML = `
          <div class="receipt-box" style="margin-top:10px;">
            <div class="notice ${isPreview ? 'info' : 'ok'}" style="margin-bottom:14px;">
              ${U.icon('checkCircle', 22)}
              <div>
                <strong>${isPreview ? '[ตัวอย่างการ์ดใบจองจากโหมดทดลอง — ไม่ได้บันทึกลง Google Sheet จริง]' : (isPreOrder ? 'บันทึกการสั่งจองโล่รางวัลเกียรติยศล่วงหน้าและสลิปเรียบร้อยแล้ว' : 'บันทึกแบบตอบรับการเข้ารับรางวัลและสลิปชำระเงินเรียบร้อยแล้ว')}</strong><br>
                โปรดตรวจสอบความถูกต้องของชื่อ–นามสกุลบนการ์ดใบจองด้านล่าง ติ๊กยืนยัน หรือคลิกขอแก้ไขได้ทันที และบันทึกการ์ดใบจองเก็บไว้ในมือถือ
              </div>
            </div>

            <div id="receiptVipTicketHost"></div>

            ${slipsAll.length ? `
              <div style="margin:14px 0; padding:12px 15px; background:#FAF8FE; border:1px solid #DDD2F0; border-radius:12px; font-size:0.85rem;">
                <strong style="color:var(--purple-950);">หลักฐานสลิปที่บันทึกไว้ (${slipsAll.length} ใบ • รวม ${slipsSum.toLocaleString()} บาท)</strong>
                <div style="margin-top:6px;">
                  ${slipsAll.map((s, idx) => `
                    <div style="margin-bottom:4px;">
                      <strong>ใบที่ ${s.slipNo || (idx + 1)}:</strong> ${esc(s.payerName || '-')} (${esc(s.bankName || '-')} ${esc(s.transferDate || '')} ${s.transferTime ? esc(s.transferTime) + ' น.' : ''}) — <strong class="tabular">${Number(s.amount || 0).toLocaleString()} บาท</strong>
                      ${s.url && !String(s.url).startsWith('#demo') ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener" style="color:var(--purple-800); font-weight:700;">[เปิดดู ↗]</a>` : ''}
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <div class="no-print" style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center; margin-top:10px;">
              ${isPreview ? `<button type="button" class="btn btn-primary" id="btnRetryPreviewForm">กลับไปลองเลือกตัวเลือกอื่นอีกครั้ง</button>` : `
                <button type="button" class="btn btn-secondary btn-sm" id="btnEditConfirmAgain">${U.icon('edit', 15)} กลับไปแก้ไขรายการ / แนบสลิปเพิ่ม</button>
                <button type="button" class="btn btn-primary btn-sm" id="btnRateAfterConfirm">${U.icon('star', 15)} ประเมินความพึงพอใจ (5 วินาที)</button>
                <a href="#status" class="btn btn-secondary btn-sm" data-route="status">ตรวจสอบสถานะใบสมัคร</a>
              `}
            </div>
          </div>
        `;

        const receiptTicketHost = host.querySelector('#receiptVipTicketHost');
        if (receiptTicketHost) {
          renderVipConcertTicketSection(receiptTicketHost, {
            winner: Object.assign({}, winner, { fullName: c.confirmedFullName || winner.fullName, position: c.confirmedPosition || winner.position, schoolOrOrg: c.confirmedOrg || winner.schoolOrOrg }),
            confirmation: c,
            slips: slipsAll,
            wantCert: state.wantCert,
            wantPlaque: state.wantPlaque,
            wantPlaqueBox: state.wantPlaqueBox,
            certFee: state.cFee,
            plaqueFee: state.pFee,
            plaqueBoxFee: state.pbFee,
            shippingFee: state.isPostal ? state.sFee : 0,
            isPreview,
            citizenId,
            onRequestNameFix: () => {
              if (isPreview) {
                renderWinnerConfirmationForm(host, winner, feeCfg, existing, citizenId, true);
                return;
              }
              openPublicIdentityLockedCorrectionModal(winner.appCode);
            },
            onPreviewPlaque: () => openPersonalizedPlaquePreviewModal(Object.assign({}, winner, { fullName: c.confirmedFullName || winner.fullName, position: c.confirmedPosition || winner.position }))
          });
        }

        host.querySelector('#btnRetryPreviewForm')?.addEventListener('click', () => {
          renderWinnerConfirmationForm(host, winner, feeCfg, existing, citizenId, true);
        });
        host.querySelector('#btnEditConfirmAgain')?.addEventListener('click', () => {
          renderWinnerConfirmationForm(host, winner, feeCfg, Object.assign({}, c, { slips: slipsAll }), citizenId, false);
        });
        host.querySelector('#btnRateAfterConfirm')?.addEventListener('click', () => {
          window.App.openQuickSatisfactionPopup?.(false);
        });
        if (!isPreview) {
          try { sessionStorage.removeItem('ubn_award2569_survey_dismissed_v1'); } catch (e) {}
          window.App.scheduleAutoSatisfactionPopup?.(2800);
        }
      };

      if (isPreview) {
        window.App.toast('จำลองการบันทึกแบบตอบรับและสลิปหลายใบสำเร็จ (ไม่ได้เขียนลงฐานข้อมูลจริง)', 'ok');
        const mockSlips = existingSlips.concat(newSlips.map((s, i) => ({
          slipNo: existingSlips.length + i + 1,
          payerName: s.payerName, bankName: s.bankName, transferDate: s.transferDate, transferTime: s.transferTime, amount: s.amount, url: ''
        })));
        renderReceipt({
          confirmedFullName: fullName, confirmedPosition: pos, confirmedOrg: org, phone,
          attendanceType: state.att, proxyName, proxyPhone,
          shippingAddress: state.isPostal ? shipAddr : '',
          shippingPhone: state.isPostal ? shipPhone : '',
          totalAmount: state.total
        }, mockSlips);
        return;
      }

      const btn = host.querySelector('#btnSaveConfirm');
      const progWrap = host.querySelector('#confirmUploadProgress');
      const progBar = host.querySelector('#confirmProgBar');
      const progLabel = host.querySelector('#confirmProgLabel');
      btn.disabled = true;
      progWrap.classList.remove('hidden');
      progBar.style.width = '25%';
      progLabel.textContent = 'ขั้นตอนที่ 1/2: กำลังบันทึกแบบตอบรับและยอดค่าใช้จ่าย...';

      const res = await window.ApiClient.call('submitConfirmation', {
        appCode: winner.appCode,
        citizenId,
        allowPreOrder: isPreOrder,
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

      if (!res || !res.ok) {
        window.App.toast(res?.error || 'บันทึกการตอบรับไม่สำเร็จ', 'err');
        btn.disabled = false;
        progWrap.classList.add('hidden');
        return;
      }

      let finalSlips = existingSlips.slice();
      for (let i = 0; i < newSlips.length; i++) {
        const s = newSlips[i];
        try {
          const pct = Math.min(95, 35 + Math.round(((i + 0.5) / newSlips.length) * 60));
          progBar.style.width = `${pct}%`;
          progLabel.textContent = `ขั้นตอนที่ 2/2: กำลังอัปโหลดสลิปใบที่ ${i + 1}/${newSlips.length} เข้าสู่ Google Drive...`;
          const prep = await U.prepareFileForUpload(s.file, 'slip');
          const upRes = await window.ApiClient.call('uploadConfirmationSlip', {
            appCode: winner.appCode,
            citizenId,
            allowPreOrder: isPreOrder,
            payerName: s.payerName,
            bankName: s.bankName,
            transferDate: s.transferDate,
            transferTime: s.transferTime,
            slipAmount: s.amount,
            fileName: prep.fileName || s.file.name,
            mimeType: prep.mimeType,
            base64Data: prep.base64Data
          });
          if (!upRes || !upRes.ok) throw new Error(upRes?.error || 'อัปโหลดสลิปไม่สำเร็จ');
          if (Array.isArray(upRes.slips)) finalSlips = upRes.slips;
        } catch (err) {
          window.App.toast(`บันทึกตอบรับแล้ว แต่อัปโหลดสลิปใบที่ ${i + 1} ไม่สำเร็จ: ${err.message} (สลิปที่ส่งแล้วไม่หาย กดส่งเพิ่มได้ทันที)`, 'err');
          btn.disabled = false;
          progWrap.classList.add('hidden');
          return;
        }
      }

      progBar.style.width = '100%';
      window.App.toast('บันทึกการตอบรับและหลักฐานการชำระเงินเรียบร้อยแล้ว', 'ok');
      renderReceipt(res.confirmation, finalSlips);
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
      try { localStorage.setItem('ubn_award2569_survey_done_v1', '1'); } catch (e) {}
      await window.App.refreshBootstrap();
      window.App.toast('ขอบพระคุณที่ร่วมประเมินความพึงพอใจ', 'ok');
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

  /**
   * Modal แสดงภาพจำลองโล่รางวัลเกียรติยศ 3 มิติ พร้อมชื่อ–สกุล ตำแหน่งดีเด่น และประเภทรางวัลจริงของเจ้าตัว
   */
  function openPersonalizedPlaquePreviewModal(winner, onQuickPickPlaqueBox) {
    const fullName = String(winner.fullName || 'ชื่อ–นามสกุลของท่าน').trim();
    const rawAwardName = String(winner.awardName || 'รางวัลอุบลคุรุคุณากรเพชรเสมา').trim();
    const ribbonAward = rawAwardName.replace(/^รางวัล/, '').trim();
    const rawPlaqueTitle = U.buildPlaqueTitleText(winner);
    const toThaiDigits = (s) => String(s || '').replace(/\d/g, d => '๐๑๒๓๔๕๖๗๘๙'[Number(d)]);
    const thaiPlaqueTitle = toThaiDigits(rawPlaqueTitle);

    window.App.openModal(`
      <div class="modal-header" style="background:linear-gradient(135deg,#240B52 0%,#4C1D95 100%); color:#FFFFFF;">
        <h3 style="color:#FFFFFF; display:flex; align-items:center; gap:8px;">${U.icon('award', 19)} ตัวอย่างโล่รางวัลเกียรติยศของท่าน (ภาพจำลอง)</h3>
        <button type="button" class="modal-close" style="color:#FFFFFF;" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="text-align:center;">
        <div style="background:radial-gradient(circle at 50% 42%, #3D177B 0%, #1C083F 72%, #13042B 100%); border-radius:16px; padding:18px 14px; border:1.5px solid rgba(250,204,21,0.45); display:flex; flex-direction:column; align-items:center;">
          <div id="myPlaqueLoadingMsg" style="color:#FEF08A; font-size:0.88rem; margin-bottom:8px;">กำลังจำลองภาพโล่รางวัลด้วยชื่อของท่าน...</div>
          <canvas id="myPersonalizedPlaqueCanvas" width="693" height="919" style="max-width:min(380px, 100%); height:auto; filter:drop-shadow(0 16px 28px rgba(0,0,0,0.45));"></canvas>
        </div>

        <div style="margin-top:12px; padding:12px 14px; background:#FAF8FE; border:1px solid #DDD2F0; border-radius:12px; text-align:left; font-size:0.86rem; line-height:1.6;">
          <div><strong>ชื่อ–สกุลบนโล่:</strong> <span style="color:var(--purple-900); font-weight:700;">${esc(fullName)}</span></div>
          <div><strong>ตำแหน่งดีเด่นบนโล่:</strong> <span style="color:#065F46; font-weight:700;">${esc(rawPlaqueTitle)}</span></div>
          <div><strong>ประเภทรางวัล:</strong> ${esc(rawAwardName)}</div>
          <div style="margin-top:8px; padding:8px 10px; background:#FFFBEB; border:1px solid #FCD34D; border-radius:8px; color:#92400E; font-size:0.82rem; font-weight:600;">
            ⚠️ หมายเหตุ: ภาพนี้เป็นเพียงภาพจำลองเบื้องต้น ลักษณะ สี และรายละเอียดอาจแตกต่างจากโล่รางวัลจริง
            <div style="font-weight:400; color:#78350F; margin-top:2px;">(ใช้เพื่อตรวจสอบความถูกต้องของคำนำหน้า ชื่อ–นามสกุล และตำแหน่งเบื้องต้นเท่านั้น รูปแบบจริงจัดพิมพ์ตามประเภทรางวัลที่ท่านได้รับ)</div>
          </div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" id="btnDownloadMyPlaquePng">${U.icon('download', 15)} บันทึกรูปตัวอย่างโล่ (.png)</button>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${typeof onQuickPickPlaqueBox === 'function' ? `<button type="button" class="btn btn-gold btn-sm" id="btnPickPlaqueFromPreview">${U.icon('checkCircle', 15)} เลือกโล่พร้อมกล่อง (1,200 บ.)</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
        </div>
      </div>
    `);

    const canvas = document.getElementById('myPersonalizedPlaqueCanvas');
    const loadMsg = document.getElementById('myPlaqueLoadingMsg');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      const img = new Image();
      img.onload = async () => {
        try {
          if (document.fonts && document.fonts.ready) {
            await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
          }
        } catch (e) {}
        if (loadMsg) loadMsg.style.display = 'none';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, 693, 919);

        const fontSans = (px) => `700 ${px}px "Noto Sans Thai", "Sarabun", "Tahoma", sans-serif`;
        const fontTitle = (px) => `italic 700 ${px}px "Noto Sans Thai", "Sarabun", "Tahoma", sans-serif`;
        const fontNote = (px) => `600 ${px}px "Noto Sans Thai", "Sarabun", "Tahoma", sans-serif`;

        // ใช้ drawCenteredCanvasText แบบ manual left-anchor + DOM width measurement
        // เพื่อป้องกันบั๊ก iOS Safari WebKit ที่ ctx.textAlign='center' เลื่อนข้อความภาษาไทยไปทางขวา
        drawCenteredCanvasText(ctx, fullName, 341, 432, 224, 20, 12, '#3B114A', fontSans);
        drawCenteredCanvasText(ctx, thaiPlaqueTitle, 345, 478, 286, 17, 11, '#3B1846', fontTitle);
        drawCenteredCanvasText(ctx, ribbonAward, 345, 544, 214, 20, 12, '#FFFFFF', fontSans);

        // วาดลายน้ำทแยงทับเฉพาะภายในขอบองค์โล่ (“ภาพจำลองตัวอย่างโล่รางวัล”) ป้องกันการแคป/นำไปโพสต์ใน Facebook
        // ใช้ source-atop เพื่อให้ลายน้ำแนบสนิทตามรูปทรงเสมาของโล่ ไม่ล้นออกพื้นหลังโปร่งใส และยังคงอ่านชื่อตรวจตัวสะกดได้ชัดเจน
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.translate(346, 450);
        ctx.rotate(-28 * Math.PI / 180);
        const wmText = 'ภาพจำลองตัวอย่างโล่รางวัล';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.font = '700 26px "Noto Sans Thai", "Sarabun", "Tahoma", sans-serif';
        const stepX = 355, stepY = 122;
        for (let row = -5; row <= 5; row++) {
          const offsetX = (Math.abs(row) % 2 === 1) ? stepX / 2 : 0;
          for (let col = -2; col <= 2; col++) {
            const wx = col * stepX + offsetX;
            const wy = row * stepY;
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
            ctx.strokeText(wmText, wx, wy);
            ctx.fillStyle = 'rgba(120, 22, 74, 0.30)';
            ctx.fillText(wmText, wx, wy);
          }
        }
        ctx.restore();

        // แถบหมายเหตุพื้นสว่างคมชัดอ่านง่ายทั้งบนพื้นหลังสีเข้มและเมื่อดาวน์โหลดภาพ .png (ใช้ arcTo รองรับ iOS ทุกรุ่น)
        ctx.save();
        ctx.fillStyle = 'rgba(255, 251, 235, 0.94)';
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
        ctx.lineWidth = 1.5;
        const bx = 76, by = 892, bw = 541, bh = 24, br = 12;
        ctx.beginPath();
        ctx.moveTo(bx + br, by);
        ctx.arcTo(bx + bw, by, bx + bw, by + bh, br);
        ctx.arcTo(bx + bw, by + bh, bx, by + bh, br);
        ctx.arcTo(bx, by + bh, bx, by, br);
        ctx.arcTo(bx, by, bx + bw, by, br);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawCenteredCanvasText(ctx, '* ภาพจำลองเบื้องต้น ลักษณะ สี และรายละเอียดอาจแตกต่างจากโล่รางวัลจริง', 346, 904, 520, 13, 10, '#92400E', fontNote);
      };
      img.onerror = () => {
        if (loadMsg) loadMsg.textContent = 'ไม่สามารถโหลดภาพต้นแบบโล่รางวัลได้ กรุณาลองใหม่อีกครั้ง';
      };
      img.src = 'assets/plaque-blank-template.png?v=25700101p';
    }

    document.getElementById('btnDownloadMyPlaquePng')?.addEventListener('click', () => {
      if (!canvas) return;
      try {
        const a = document.createElement('a');
        a.download = `ตัวอย่างโล่_${winner.appCode || 'award2569'}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      } catch (e) {
        window.App.toast('ไม่สามารถบันทึกภาพได้บนเบราว์เซอร์นี้ กรุณาแคปหน้าจอแทนครับ', 'warn');
      }
    });

    document.getElementById('btnPickPlaqueFromPreview')?.addEventListener('click', () => {
      if (typeof onQuickPickPlaqueBox === 'function') onQuickPickPlaqueBox();
      window.App.closeModal();
    });
  }

  /**
   * วาดข้อความภาษาไทยจัดกึ่งกลางบน Canvas แบบแม่นยำ 100% ด้วยการสแกนขอบพิกเซลจริง (Offscreen Pixel-Bounds Centering)
   * แก้บั๊ก iOS Safari / Facebook In-App Browser / LINE In-App Browser อย่างถาวร
   * เพราะวัดจากพิกเซลซ้ายสุด–ขวาสุดที่เครื่องนั้นวาดจริง (ไม่พึ่ง ctx.textAlign='center' หรือ measureText ที่คลาดเคลื่อนบน iOS)
   */
  function drawCenteredCanvasText(ctx, text, cx, cy, maxW, startPx, minPx, color, makeFont, baseline = 'middle') {
    const str = String(text || '').trim();
    if (!str) return { fs: startPx, width: 0 };

    const minInt = Math.max(8, Math.round(minPx));
    let fs = Math.round(startPx);
    const padX = 48;
    const tmpH = Math.max(96, Math.ceil(fs * 3.4));
    const tmpW = Math.max(760, Math.ceil((maxW || 600) * 1.8) + padX * 2);

    const tmp = document.createElement('canvas');
    tmp.width = tmpW;
    tmp.height = tmpH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    const baseY = Math.round(tmpH / 2);

    const renderAndScan = (fontSize) => {
      tctx.clearRect(0, 0, tmpW, tmpH);
      tctx.direction = 'ltr';
      tctx.textAlign = 'left';
      tctx.textBaseline = 'middle';
      tctx.fillStyle = color;
      tctx.font = makeFont(fontSize);
      tctx.fillText(str, padX, baseY);

      const data = tctx.getImageData(0, 0, tmpW, tmpH).data;
      let minX = tmpW, maxX = -1, minY = tmpH, maxY = -1;
      for (let y = 0; y < tmpH; y++) {
        const rowOff = y * tmpW * 4;
        for (let x = 0; x < tmpW; x++) {
          if (data[rowOff + x * 4 + 3] > 18) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX) return { ok: false, minX: 0, maxX: 0, w: 0, minY: 0, maxY: 0 };
      return { ok: true, minX, maxX, w: (maxX - minX + 1), minY, maxY };
    };

    let scan = renderAndScan(fs);
    while (maxW > 0 && scan.ok && scan.w > maxW && fs > minInt) {
      fs -= 1;
      scan = renderAndScan(fs);
    }

    if (scan.ok && scan.w > 0) {
      const destX = Math.round(cx - scan.w / 2);
      const destY = baseline === 'top'
        ? Math.round(cy - scan.minY)
        : Math.round(cy - baseY);
      ctx.save();
      ctx.drawImage(tmp, scan.minX, 0, scan.w, tmpH, destX, destY, scan.w, tmpH);
      ctx.restore();
      return { fs, width: scan.w };
    }

    // Fallback กรณีสภาพแวดล้อมจำกัดการอ่าน getImageData
    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = baseline;
    ctx.fillStyle = color;
    ctx.font = makeFont(fs);
    ctx.fillText(str, Math.round(cx), Math.round(cy));
    ctx.restore();
    return { fs, width: 0 };
  }

  /**
   * สร้างแถบบาร์โค้ดเวกเตอร์สไตล์ตั๋วคอนเสิร์ตจากรหัสใบสมัคร
   */
  function buildTicketBarcodeBars(code) {
    const str = String(code || 'UBN69-AWARD').toUpperCase();
    const bars = [];
    let x = 2;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      const pat = [(ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1, 1];
      for (let j = 0; j < pat.length; j++) {
        const w = pat[j] * 1.4;
        if (j % 2 === 0) bars.push({ x, w });
        x += w + 1.3;
      }
    }
    return { bars, totalW: Math.max(140, Math.ceil(x + 2)) };
  }

  /**
   * แสดงการ์ดใบจองเกียรติบัตร / โล่รางวัล / โล่พร้อมกล่อง สไตล์บัตรคอนเสิร์ต VIP
   * พร้อมช่องติ๊กถูกยืนยันความถูกต้องของชื่อ–สกุล และปุ่มคลิกขอแก้ไขหากไม่ถูกต้อง + บันทึกภาพ .png
   */
  function renderVipConcertTicketSection(container, opts) {
    if (!container || !opts) return;
    const {
      winner, confirmation: c, slips = [],
      wantCert, wantPlaque, wantPlaqueBox,
      certFee = 100, plaqueFee = 1000, plaqueBoxFee = 1200, shippingFee = 0,
      isPreview = false, onRequestNameFix, onPreviewPlaque
    } = opts;

    const appCode = String(winner.appCode || c.appCode || '').trim();
    const fullName = String(c.confirmedFullName || winner.fullName || '').trim();
    const pos = String(c.confirmedPosition || winner.position || '').trim();
    const org = String(c.confirmedOrg || winner.schoolOrOrg || '').trim();
    const awardName = String(winner.awardName || c.awardName || '').trim();
    const plaqueTitle = U.buildPlaqueTitleText(Object.assign({}, winner, c, { fullName, position: pos }));
    const totalAmt = Number(c.totalAmount || c.plaqueAmount || 0);
    const slipsSum = (slips || []).reduce((s, x) => s + Number(x.amount || 0), 0);
    const attText = String(c.attendanceType || 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)');
    const isPostal = attText.includes('ไปรษณีย์');
    const isOffice = attText.includes('สำนักงานศึกษาธิการจังหวัด');
    const channelShort = isPostal
      ? `จัดส่งไปรษณีย์ (+${Number(shippingFee || 100)} บ.)`
      : (isOffice ? 'รับที่ สนง.ศธจ.อุบลราชธานี' : 'เสาร์ที่ 16 ม.ค. 2570 • รร.สุนีย์แกรนด์ จ.อุบลฯ');

    const defaultZoneByAward = {
      PS: 'โซนเพชรเสมา',
      RT: 'โซนราชธานี',
      KN: 'โซนคุณูปการ',
      PC: 'โซนปูชนียกร',
      JR: 'โซนจริยากร'
    };
    const awCodeU = String(winner.awardCode || c.awardCode || '').toUpperCase();
    const rawSeatZone = String(c.seatZone || '').trim();
    const rawSeatNo = String(c.seatNumber || '').trim();
    const seatZoneDisplay = (isPostal || isOffice)
      ? (isPostal ? 'จัดส่งไปรษณีย์' : 'รับที่ ศธจ.')
      : (rawSeatZone || defaultZoneByAward[awCodeU] || 'โซนพิธีมอบรางวัล');
    const seatNoDisplay = (isPostal || isOffice)
      ? '—'
      : (rawSeatNo || 'รอประกาศผังที่นั่ง');
    const seatIsPending = !(isPostal || isOffice) && !rawSeatNo;

    const verifyStorageKey = `ubn_award2569_ticket_verified_${appCode}`;
    let isVerified = false;
    try { isVerified = localStorage.getItem(verifyStorageKey) === fullName; } catch (e) {}

    const bc = buildTicketBarcodeBars(appCode);
    const barcodeSvg = `<svg viewBox="0 0 ${bc.totalW} 40" preserveAspectRatio="none" aria-hidden="true">${bc.bars.map(b => `<rect x="${b.x.toFixed(1)}" y="0" width="${b.w.toFixed(1)}" height="40" fill="#1E0845"/>`).join('')}</svg>`;

    container.innerHTML = `
      <div class="vip-ticket-wrap">
        <div class="vip-ticket-shell" role="region" aria-label="การ์ดใบจองรางวัลเกียรติยศ">
          <div class="vip-ticket-main">
            <div class="vip-ticket-head">
              <div class="vip-ticket-brand">
                <div class="vip-ticket-seals" aria-hidden="true">
                  <img src="assets/logo-ksp.png" alt="">
                  <img src="assets/logo-ubnpeo.png" alt="">
                  <img src="assets/logo-ubon.png" alt="">
                </div>
                <div>
                  <div class="vip-ticket-kicker">OFFICIAL VIP AWARD PASS • งานวันครู ครั้งที่ 71</div>
                  <div class="vip-ticket-org">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • รางวัลบุคลากรดีเด่น ประจำปี 2569</div>
                </div>
              </div>
              <span class="vip-ticket-status-pill">${isPreview ? '★ ตัวอย่างบัตรจอง' : '✓ ยืนยันการจองแล้ว'}</span>
            </div>

            <div class="vip-ticket-recipient">
              <span class="vip-ticket-award-tag">${esc(awardName)}</span>
              <div class="vip-ticket-name">${esc(fullName)}</div>
              <div class="vip-ticket-plaque-title">${esc(plaqueTitle)}</div>
              <div class="vip-ticket-suborg">${esc(pos)}${org ? ` • ${esc(org)}` : ''}</div>
            </div>

            <div class="vip-ticket-items-grid" aria-label="รายการที่สั่งจอง">
              <div class="vip-ticket-item ${wantCert ? 'is-selected' : 'is-off'}">
                <span class="vip-ticket-item-name">เกียรติบัตร</span>
                <span class="vip-ticket-item-state tabular">${wantCert ? `✓ จองแล้ว (${Number(certFee).toLocaleString()} บ.)` : '— ไม่รับ'}</span>
              </div>
              <div class="vip-ticket-item ${wantPlaque ? 'is-selected' : 'is-off'}">
                <span class="vip-ticket-item-name">โล่รางวัลเกียรติยศ</span>
                <span class="vip-ticket-item-state tabular">${wantPlaque ? `✓ จองแล้ว (${Number(plaqueFee).toLocaleString()} บ.)` : '— ไม่รับ'}</span>
              </div>
              <div class="vip-ticket-item ${wantPlaqueBox ? 'is-selected' : 'is-off'}">
                <span class="vip-ticket-item-name">โล่พร้อมกล่อง</span>
                <span class="vip-ticket-item-state tabular">${wantPlaqueBox ? `✓ จองแล้ว (${Number(plaqueBoxFee).toLocaleString()} บ.)` : '— ไม่รับ'}</span>
              </div>
            </div>

            <div class="vip-ticket-meta-row">
              <span>📅 <strong>ช่องทางรับรางวัล:</strong> ${esc(channelShort)}</span>
              <span>🧾 <strong>สลิปที่แนบ:</strong> ${slips.length} ใบ (${slipsSum.toLocaleString()} บ.)</span>
              ${c.shippingAddress ? `<span style="width:100%;">📦 <strong>ที่อยู่จัดส่ง:</strong> ${esc(c.shippingAddress)} (โทร. ${esc(U.formatThaiPhone(c.shippingPhone || c.phone))})</span>` : ''}
            </div>
          </div>

          <div class="vip-ticket-stub">
            <div class="vip-stub-admit">ADMIT ONE • VIP RECIPIENT</div>
            <div class="vip-stub-code">${esc(appCode)}</div>
            <div class="vip-stub-seat-grid" aria-label="โซนและเลขที่นั่งพิธีมอบรางวัล">
              <div class="vip-stub-seat-box">
                <div class="vip-stub-seat-lbl">โซน / ZONE</div>
                <div class="vip-stub-seat-val">${esc(seatZoneDisplay)}</div>
              </div>
              <div class="vip-stub-seat-box">
                <div class="vip-stub-seat-lbl">ที่นั่ง / SEAT</div>
                <div class="vip-stub-seat-val ${seatIsPending ? 'is-pending' : ''}">${seatIsPending ? 'รอประกาศ<br>ผังที่นั่ง' : esc(seatNoDisplay)}</div>
              </div>
            </div>
            <div class="vip-stub-barcode">
              ${barcodeSvg}
              <div class="vip-stub-barcode-num">${esc(appCode)}</div>
            </div>
            <div>
              <div class="vip-stub-total-lbl">ยอดจองรวมทั้งสิ้น</div>
              <div class="vip-stub-total-val">${totalAmt.toLocaleString()} บาท</div>
            </div>
            <span class="vip-stub-verify-badge ${isVerified ? 'is-verified' : ''}" data-vip-stub-badge>
              ${isVerified ? '✓ ยืนยันตัวสะกดถูกต้องแล้ว' : '⏳ โปรดติ๊กยืนยันความถูกต้องด้านล่าง'}
            </span>
          </div>
        </div>

        <div class="vip-ticket-verify-bar no-print ${isVerified ? 'is-verified' : ''}" data-vip-verify-bar>
          <div class="vip-liability-notice">
            <strong>⚠️ หมายเหตุสำคัญ (โปรดตรวจสอบข้อมูลของท่านให้ถูกต้องครบถ้วนทุกตัวอักษร):</strong>
            ขอให้ผู้ได้รับรางวัลตรวจสอบ <strong>คำนำหน้าชื่อ ชื่อ–นามสกุล ตำแหน่งดีเด่น และประเภทรางวัล</strong> หากพบข้อผิดพลาดกรุณากดปุ่มขอแก้ไขภายในวันที่ <strong>3 มกราคม 2570</strong>
            <strong>ทั้งนี้ หากข้อมูลบนโล่รางวัลหรือเกียรติบัตรฉบับจริงเกิดความผิดพลาดอันเนื่องมาจากข้อมูลที่ท่านยืนยันไว้ไม่ถูกต้อง ผู้ได้รับรางวัลจะต้องเป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำโล่รางวัล/เกียรติบัตรใหม่ด้วยตนเอง</strong>
          </div>
          <label class="vip-ticket-check-label">
            <input type="checkbox" data-vip-chk-ok ${isVerified ? 'checked' : ''}>
            <span>
              ข้าพเจ้าตรวจสอบแล้ว — <strong>คำนำหน้า ชื่อ–นามสกุล (${esc(fullName)})</strong>, <strong>${esc(plaqueTitle)}</strong> และรายการที่จองบนการ์ดใบจองนี้ <strong>ถูกต้องครบถ้วนทุกประการ</strong> และรับทราบเงื่อนไขข้างต้น
            </span>
          </label>
          <button type="button" class="btn btn-sm" data-vip-btn-fix style="background:#FFF1F2; color:#9F1239; border:1.5px solid #FDA4AF; white-space:nowrap;">
            ${U.icon('edit', 14)} ชื่อไม่ถูกต้อง — คลิกขอแก้ไข
          </button>
        </div>

        <div class="vip-ticket-actions no-print">
          <button type="button" class="btn btn-gold btn-sm" data-vip-btn-png>${U.icon('download', 15)} บันทึกการ์ดใบจองเป็นภาพ (.png)</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.print()">${U.icon('printer', 15)} พิมพ์การ์ดใบจอง</button>
          ${typeof onPreviewPlaque === 'function' ? `<button type="button" class="btn btn-primary btn-sm" data-vip-btn-plaque>${U.icon('award', 15)} ดูตัวอย่างโล่ชื่อของท่าน</button>` : ''}
        </div>
      </div>
    `;

    const chkEl = container.querySelector('[data-vip-chk-ok]');
    const barEl = container.querySelector('[data-vip-verify-bar]');
    const stubBadge = container.querySelector('[data-vip-stub-badge]');

    chkEl?.addEventListener('change', () => {
      isVerified = !!chkEl.checked;
      try {
        if (isVerified) localStorage.setItem(verifyStorageKey, fullName);
        else localStorage.removeItem(verifyStorageKey);
      } catch (e) {}
      barEl?.classList.toggle('is-verified', isVerified);
      if (stubBadge) {
        stubBadge.classList.toggle('is-verified', isVerified);
        stubBadge.textContent = isVerified ? '✓ ยืนยันตัวสะกดถูกต้องแล้ว' : '⏳ โปรดติ๊กยืนยันความถูกต้องด้านล่าง';
      }
      if (isVerified) {
        window.App.toast('ยืนยันความถูกต้องของชื่อ–สกุลบนการ์ดใบจองแล้ว สามารถบันทึกภาพเก็บไว้ได้เลย', 'ok');
      }
    });

    container.querySelector('[data-vip-btn-fix]')?.addEventListener('click', () => {
      if (typeof onRequestNameFix === 'function') onRequestNameFix();
    });

    container.querySelector('[data-vip-btn-plaque]')?.addEventListener('click', () => {
      if (typeof onPreviewPlaque === 'function') onPreviewPlaque();
    });

    container.querySelector('[data-vip-btn-png]')?.addEventListener('click', () => {
      if (!isVerified) {
        window.App.toast('กรุณาตรวจสอบชื่อ–สกุลและติ๊กถูกช่องยืนยันความถูกต้องก่อนบันทึกการ์ดใบจอง', 'warn');
        chkEl?.focus();
        return;
      }
      downloadVipConcertTicketPng({
        appCode, fullName, pos, org, awardName, plaqueTitle,
        wantCert, wantPlaque, wantPlaqueBox,
        certFee, plaqueFee, plaqueBoxFee, shippingFee,
        totalAmt, slipsCount: slips.length, slipsSum,
        channelShort, seatZoneDisplay, seatNoDisplay, isVerified
      });
    });
  }

  /**
   * วาดการ์ดใบจองสไตล์ตั๋วคอนเสิร์ต VIP ความละเอียดสูง (1320 × 620 px) แล้วดาวน์โหลดเป็นไฟล์ .png
   */
  async function downloadVipConcertTicketPng(t) {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
      }
    } catch (e) {}
    const W = 1320, H = 620, STUB_X = 930, R = 28, NR = 24;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const FONT = '"Noto Sans Thai", "Sarabun", "Tahoma", sans-serif';

    const drawRR = (x, y, w, h, rad) => {
      const r = Math.min(rad, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const loadImgSafe = (src) => new Promise(resolve => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });

    // Clip to authentic concert ticket silhouette with top & bottom semi-circle punch notches at x = STUB_X!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(R, 0);
    ctx.lineTo(STUB_X - NR, 0);
    ctx.arc(STUB_X, 0, NR, Math.PI, 0, true);
    ctx.lineTo(W - R, 0);
    ctx.arcTo(W, 0, W, R, R);
    ctx.lineTo(W, H - R);
    ctx.arcTo(W, H, W - R, H, R);
    ctx.lineTo(STUB_X + NR, H);
    ctx.arc(STUB_X, H, NR, 0, Math.PI, true);
    ctx.lineTo(R, H);
    ctx.arcTo(0, H, 0, H - R, R);
    ctx.lineTo(0, R);
    ctx.arcTo(0, 0, R, 0, R);
    ctx.closePath();
    ctx.clip();

    // Rich Royal Purple-Indigo concert pass gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#160535');
    bg.addColorStop(0.55, '#2E0F66');
    bg.addColorStop(1, '#461A8E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle glowing radial highlights
    const g1 = ctx.createRadialGradient(180, 90, 10, 180, 90, 420);
    g1.addColorStop(0, 'rgba(168, 85, 247, 0.34)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(STUB_X + 180, H - 80, 10, STUB_X + 180, H - 80, 340);
    g2.addColorStop(0, 'rgba(250, 204, 21, 0.20)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

    // Darker tear-off stub right panel
    ctx.fillStyle = 'rgba(12, 3, 30, 0.38)';
    ctx.fillRect(STUB_X, 0, W - STUB_X, H);

    // Perforated dashed gold tear-off line
    ctx.save();
    ctx.setLineDash([12, 9]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(STUB_X, NR + 6);
    ctx.lineTo(STUB_X, H - NR - 6);
    ctx.stroke();
    ctx.restore();

    // Inner gold foil border
    drawRR(10, 10, W - 20, H - 20, 22);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.50)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top-left 3 seals pill
    const seals = await Promise.all([
      loadImgSafe('assets/logo-ksp.png'),
      loadImgSafe('assets/logo-ubnpeo.png'),
      loadImgSafe('assets/logo-ubon.png')
    ]);
    drawRR(42, 36, 152, 54, 27);
    ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
    ctx.strokeStyle = '#F5D061'; ctx.lineWidth = 2; ctx.stroke();
    seals.forEach((im, idx) => {
      if (!im) return;
      const cx = 69 + idx * 48, cy = 63, rad = 20;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(im, cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
    });

    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#FDE047';
    ctx.font = '800 18px ' + FONT;
    ctx.fillText('OFFICIAL VIP AWARD PASS • งานวันครู ครั้งที่ 71 พ.ศ. 2570', 210, 41);
    ctx.fillStyle = '#E9D5FF';
    ctx.font = '500 17px ' + FONT;
    ctx.fillText('สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • รางวัลบุคลากรดีเด่น ประจำปี 2569', 210, 67);

    // Recipient Spotlight Card
    drawRR(42, 114, STUB_X - 84, 204, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fill();
    ctx.strokeStyle = 'rgba(253,224,71,0.42)'; ctx.lineWidth = 2; ctx.stroke();

    // Gold award pill
    ctx.font = '800 18px ' + FONT;
    const awW = Math.min(STUB_X - 130, ctx.measureText(t.awardName).width + 36);
    drawRR(66, 134, awW, 34, 17);
    const awGrad = ctx.createLinearGradient(66, 134, 66 + awW, 134);
    awGrad.addColorStop(0, '#F59E0B'); awGrad.addColorStop(1, '#FDE047');
    ctx.fillStyle = awGrad; ctx.fill();
    ctx.fillStyle = '#1E0845'; ctx.textBaseline = 'middle';
    ctx.fillText(t.awardName, 84, 151);

    // Recipient Name (auto-fit)
    ctx.textBaseline = 'top'; ctx.fillStyle = '#FFFFFF';
    let namePx = 40;
    ctx.font = `800 ${namePx}px ${FONT}`;
    while (ctx.measureText(t.fullName).width > STUB_X - 136 && namePx > 22) {
      namePx -= 1.5; ctx.font = `800 ${namePx}px ${FONT}`;
    }
    ctx.fillText(t.fullName, 66, 182);

    ctx.fillStyle = '#FEF08A';
    ctx.font = '700 22px ' + FONT;
    ctx.fillText(t.plaqueTitle, 66, 238);

    ctx.fillStyle = '#DDD0F8';
    ctx.font = '500 19px ' + FONT;
    const subLine = [t.pos, t.org].filter(Boolean).join(' • ');
    ctx.fillText(subLine.length > 68 ? subLine.slice(0, 67) + '…' : subLine, 66, 274);

    // 3 Reserved Item Tiles
    const items = [
      { name: 'เกียรติบัตร', on: t.wantCert, fee: t.certFee },
      { name: 'โล่รางวัลเกียรติยศ', on: t.wantPlaque, fee: t.plaqueFee },
      { name: 'โล่พร้อมกล่อง', on: t.wantPlaqueBox, fee: t.plaqueBoxFee }
    ];
    const tileW = Math.floor((STUB_X - 84 - 24) / 3);
    items.forEach((it, idx) => {
      const tx = 42 + idx * (tileW + 12), ty = 342, th = 104;
      drawRR(tx, ty, tileW, th, 14);
      ctx.fillStyle = it.on ? 'rgba(16, 185, 129, 0.24)' : 'rgba(12, 3, 30, 0.45)';
      ctx.fill();
      ctx.strokeStyle = it.on ? '#FACC15' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = it.on ? 2.5 : 1.5; ctx.stroke();

      ctx.fillStyle = it.on ? '#FFFFFF' : 'rgba(255,255,255,0.52)';
      ctx.font = '700 20px ' + FONT;
      ctx.fillText(it.name, tx + 16, ty + 18);

      ctx.fillStyle = it.on ? '#86EFAC' : 'rgba(203,213,225,0.55)';
      ctx.font = '800 21px ' + FONT;
      ctx.fillText(it.on ? `✓ จองแล้ว (${Number(it.fee).toLocaleString()} บ.)` : '— ไม่รับ', tx + 16, ty + 54);
    });

    // Bottom meta strip on main panel
    ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(42, 474); ctx.lineTo(STUB_X - 42, 474); ctx.stroke();

    const maxFooterW = STUB_X - 84;
    const drawFitLeft = (txt, x, y, startPx, minPx, weight, color) => {
      let px = startPx;
      ctx.fillStyle = color;
      ctx.font = `${weight} ${px}px ${FONT}`;
      while (ctx.measureText(txt).width > maxFooterW && px > minPx) {
        px -= 0.5;
        ctx.font = `${weight} ${px}px ${FONT}`;
      }
      ctx.fillText(txt, x, y);
    };
    drawFitLeft(`ช่องทางรับรางวัล: ${t.channelShort}  •  หลักฐานสลิปในระบบ: ${t.slipsCount} ใบ (${Number(t.slipsSum || 0).toLocaleString()} บ.)`, 42, 490, 19, 13.5, '600', '#F3EAFF');
    drawFitLeft('หมายเหตุ: โปรดตรวจสอบชื่อ–สกุลและตำแหน่งให้ครบถ้วน หากข้อมูลบนโล่/เกียรติบัตรจริงผิดพลาดจากข้อมูลที่ยืนยันไว้', 42, 526, 15.5, 12, '600', '#FDE68A');
    drawFitLeft('ผู้ได้รับรางวัลจะต้องเป็นผู้รับผิดชอบค่าใช้จ่ายในการจัดทำโล่รางวัลหรือเกียรติบัตรใหม่ด้วยตนเอง (แจ้งแก้ไขภายใน 3 ม.ค. 2570)', 42, 550, 15.5, 12, '700', '#FEF08A');

    // RIGHT STUB (x = STUB_X..W) — ใช้ drawCenteredCanvasText ทั้งหมดเพื่อให้จัดกึ่งกลางเป๊ะบน iOS Safari และทุกอุปกรณ์
    const scx = STUB_X + (W - STUB_X) / 2;
    const mkFont = (w) => (px) => `${w} ${px}px ${FONT}`;
    drawCenteredCanvasText(ctx, 'ADMIT ONE • VIP RECIPIENT', scx, 43, W - STUB_X - 40, 14, 11, '#FDE047', mkFont('800'));

    drawRR(STUB_X + 36, 66, W - STUB_X - 72, 46, 11);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(253,224,71,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    drawCenteredCanvasText(ctx, t.appCode, scx, 89, W - STUB_X - 92, 22, 14, '#FFFFFF', mkFont('800'));

    // ZONE & SEAT BOXES (2-column VIP concert seat strip)
    const sbGap = 10, sbTotalW = W - STUB_X - 72, sbW = Math.floor((sbTotalW - sbGap) / 2), sbY = 124, sbH = 68;
    [
      { x: STUB_X + 36, lbl: 'โซน / ZONE', val: t.seatZoneDisplay || 'โซนพิธีมอบรางวัล' },
      { x: STUB_X + 36 + sbW + sbGap, lbl: 'ที่นั่ง / SEAT', val: t.seatNoDisplay || 'รอประกาศผังที่นั่ง' }
    ].forEach(b => {
      drawRR(b.x, sbY, sbW, sbH, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
      ctx.strokeStyle = 'rgba(253,224,71,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      drawCenteredCanvasText(ctx, b.lbl, b.x + sbW / 2, sbY + 18, sbW - 10, 12, 10, '#DDD0F8', mkFont('700'));
      drawCenteredCanvasText(ctx, b.val, b.x + sbW / 2, sbY + 46, sbW - 12, 17, 11, '#FDE047', mkFont('800'));
    });

    // White barcode box
    const bcBoxW = 286, bcBoxH = 92, bcX = scx - bcBoxW / 2, bcY = 206;
    drawRR(bcX, bcY, bcBoxW, bcBoxH, 12);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    const bc = buildTicketBarcodeBars(t.appCode);
    const scaleX = (bcBoxW - 28) / bc.totalW;
    ctx.fillStyle = '#1E0845';
    bc.bars.forEach(b => {
      ctx.fillRect(bcX + 14 + b.x * scaleX, bcY + 12, Math.max(1.5, b.w * scaleX), 50);
    });
    drawCenteredCanvasText(ctx, t.appCode, scx, bcY + 76, bcBoxW - 20, 14, 11, '#1E0845', mkFont('700'));

    drawCenteredCanvasText(ctx, 'ยอดจองรวมทั้งสิ้น', scx, 328, W - STUB_X - 48, 17, 13, '#DDD0F8', mkFont('600'));
    drawCenteredCanvasText(ctx, `${Number(t.totalAmt || 0).toLocaleString()} บาท`, scx, 370, W - STUB_X - 44, 42, 26, '#FDE047', mkFont('800'));

    // Verification Stamp Pill on Stub
    const badgeW = 314, badgeH = 46, badgeX = scx - badgeW / 2, badgeY = 434;
    drawRR(badgeX, badgeY, badgeW, badgeH, 23);
    ctx.fillStyle = t.isVerified ? 'rgba(16, 185, 129, 0.28)' : 'rgba(250, 204, 21, 0.18)';
    ctx.fill();
    ctx.strokeStyle = t.isVerified ? '#6EE7B7' : '#FDE047';
    ctx.lineWidth = 2; ctx.stroke();
    drawCenteredCanvasText(ctx, t.isVerified ? '✓ เจ้าตัวยืนยันตัวสะกดถูกต้องแล้ว' : 'โปรดตรวจยืนยันตัวสะกดในระบบ', scx, badgeY + badgeH / 2, badgeW - 24, 17, 12, t.isVerified ? '#A7F3D0' : '#FEF08A', mkFont('700'));

    drawCenteredCanvasText(ctx, 'เลขที่นั่งจะอัปเดตอัตโนมัติเมื่อประกาศผังที่นั่ง', scx, 530, W - STUB_X - 36, 14, 11, 'rgba(233,213,255,0.82)', mkFont('500'));
    ctx.restore();

    try {
      const a = document.createElement('a');
      a.download = `การ์ดใบจองรางวัล_${t.appCode || 'award2569'}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      window.App.toast('บันทึกภาพการ์ดใบจองรางวัล (.png) เรียบร้อยแล้ว', 'ok');
    } catch (e) {
      window.App.toast('เบราว์เซอร์จำกัดการดาวน์โหลดในโหมดไฟล์ในเครื่อง — บนเว็บจริงดาวน์โหลดได้ปกติทันทีครับ', 'warn');
    }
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
