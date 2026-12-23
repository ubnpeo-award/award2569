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

  // ตัวจับเวลา Countdown (เคลียร์อัตโนมัติเมื่อเปลี่ยนหน้า)
  let activeCountdownTimer = null;
  function clearCountdown() {
    if (activeCountdownTimer) {
      clearInterval(activeCountdownTimer);
      activeCountdownTimer = null;
    }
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
    const deadlinePassed = U.isApplicationDeadlinePassed() || !settings.applicationOpen;
    const isResultsReady = settings.announcementPublished && U.isAnnouncementDateReached();
    const pdfAnn = U.getOfficialFormPdf('ANNOUNCEMENT');
    const pdfJR = U.getOfficialFormPdf('JR');
    const pdfPC = U.getOfficialFormPdf('PC');

    root.innerHTML = `
      <section class="hero-banner">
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

            <h1>การคัดเลือกรางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา <span class="hero-highlight nowrap">ประจำปี 2569</span></h1>
            <p class="hero-lead">
              เชิดชูเกียรติผู้ประกอบวิชาชีพทางการศึกษา บุคลากรทางการศึกษา และผู้ทำคุณประโยชน์ต่อการศึกษาทุกสังกัดใน<span class="nowrap">จังหวัดอุบลราชธานี</span>
              เพื่อเข้ารับรางวัลใน<span class="nowrap">งานวันครู ครั้งที่ 71 พ.ศ. 2570</span>
            </p>

            <div class="hero-event-strip">
              <span class="hero-event-item">${U.icon('calendar', 17)}<span>กำหนดมอบรางวัล: <strong><span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></strong></span></span>
              <span class="hero-event-item">${U.icon('shield', 17)}<span>${deadlinePassed ? 'ปิดรับการยื่นใบสมัครแล้ว (ครบกำหนดเวลา 24.00 น. วันที่ 25 ธันวาคม 2569)' : 'ปิดรับยื่นใบสมัครอัตโนมัติ <strong class="nowrap">25 ธันวาคม 2569 เวลา 24.00 น.</strong> • ไม่ต้องส่งรูปเล่มฉบับจริง'}</span></span>
            </div>

            <div class="hero-actions">
              <a href="#apply" class="btn btn-gold" data-route="apply">
                ${U.icon('filePlus', 18)} ${deadlinePassed ? 'ดูสถานะการรับสมัคร' : 'คัดกรองคุณสมบัติ / ยื่นใบสมัคร'}
              </a>
              <a href="#status" class="btn btn-ghost-light" data-route="status">
                ${U.icon('search', 18)} ตรวจสถานะ / ส่งเอกสารเพิ่มเติม
              </a>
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
      </section>

      <section class="schedule-ribbon" aria-label="กำหนดการดำเนินการ">
        <div class="container">
          <div class="schedule-grid">
            <div class="schedule-step">
              <span class="schedule-badge tabular">1</span>
              <div class="schedule-body">
                <strong>คัดกรองและยื่นใบสมัคร</strong>
                <span class="schedule-desc">ภายใน <span class="nowrap">25 ธันวาคม 2569</span> <span class="nowrap">เวลา 24.00 น.</span><br>(<span class="nowrap">รับรหัสใบสมัครทันที</span>)</span>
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
                <span class="schedule-desc">ภายใน <span class="nowrap">วันอังคารที่ 29 ธันวาคม 2569</span><br>(ล็อกหน้าประกาศผลจนถึงวันดังกล่าว)</span>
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
                <span class="b-sub">${deadlinePassed ? 'ปิดรับสมัครแล้วเมื่อ <span class="nowrap">25 ธ.ค. 2569</span> เวลา <span class="nowrap">24.00 น.</span>' : 'ไม่จำกัดจำนวนผู้ได้รับรางวัล • <span id="homeDeadlineCountdown" class="tabular">กำลังคำนวณเวลา...</span>'}</span>
              </div>
              <div class="bento-box">
                <span class="b-label">สถานะการประกาศผลรางวัล</span>
                <span class="b-val" style="font-size:1.3rem;">${isResultsReady ? 'เปิดประกาศผลรางวัลแล้ว' : 'ล็อกไว้จนถึง <span class="nowrap">29 ธ.ค. 2569</span>'}</span>
                <span class="b-sub">${isResultsReady ? 'ตรวจสอบรายชื่อได้ที่เมนูประกาศผล' : 'กำหนดประกาศรายชื่อภายใน <span class="nowrap">วันอังคารที่ 29 ธันวาคม 2569</span>'}</span>
              </div>
              <div class="bento-box">
                <span class="b-label">ความพึงพอใจในการใช้งานระบบ</span>
                <span class="b-val tabular" data-stat-sat>${stats.avgSatisfaction ? stats.avgSatisfaction + ' / 5' : '-'}</span>
                <span class="b-sub">จากผู้ร่วมประเมินทั้งหมด <strong class="tabular" data-stat-satcount>${(stats.surveyCount || 0).toLocaleString()}</strong> คน</span>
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
                  <strong>กำหนดการสำคัญ:</strong> ปิดรับใบสมัครอัตโนมัติ <span class="nowrap">25 ธันวาคม 2569</span> เวลา <span class="nowrap">24.00 น.</span> • ประกาศผลภายใน <span class="nowrap">29 ธันวาคม 2569</span> (การตัดสินของคณะกรรมการถือเป็นที่สุด)
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    if (!deadlinePassed) {
      startCountdownLoop(window.APP_ENV.APPLICATION_CLOSE_ISO, 'homeDeadlineCountdown', 'inline');
    }

    root.querySelectorAll('[data-apply-award]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.App.navigate('apply', { award: btn.getAttribute('data-apply-award') });
      });
    });

    root.querySelector('#btnViewPastPS')?.addEventListener('click', openPastPhetSemaModal);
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
    const deadlinePassed = U.isApplicationDeadlinePassed() || settings.deadlinePassed;

    if (deadlinePassed || !settings.applicationOpen) {
      root.innerHTML = `
        <div class="page-band"><div class="container"><h1>ยื่นใบสมัคร / เสนอชื่อเข้ารับการคัดเลือกรางวัล ประจำปี 2569</h1></div></div>
        <section class="page-section"><div class="container">
          <div class="panel" style="max-width:740px; margin:0 auto; text-align:center; padding:38px 26px;">
            <div style="color:var(--err-ink); margin-bottom:10px;">${U.icon('lock', 42)}</div>
            <h2 style="margin:0 0 8px; color:var(--purple-950);">ปิดรับการยื่นใบสมัคร / เสนอชื่อแล้ว</h2>
            <p style="color:var(--ink-secondary); margin:0 0 20px;">
              ${deadlinePassed
                ? 'ระบบได้ปิดรับการยื่นใบสมัครโดยอัตโนมัติตามกำหนดการ <strong>เวลา 24.00 น. ของวันศุกร์ที่ 25 ธันวาคม 2569</strong>'
                : 'ขณะนี้ระบบปิดรับการยื่นใบสมัคร/เสนอชื่อชั่วคราวตามการตั้งค่าของสำนักงานฯ'}
              <br>หากท่านได้ยื่นใบสมัครไว้แล้ว สามารถตรวจสอบสถานะการพิจารณาได้ที่เมนู “ตรวจสถานะ”
            </p>
            <a href="#status" class="btn btn-primary" data-route="status">${U.icon('search', 16)} ตรวจสอบสถานะใบสมัคร</a>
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

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>คัดกรองคุณสมบัติและตรวจสอบสิทธิ์ก่อนยื่นใบสมัคร ประจำปี 2569</h1>
          <p>ระบบจะตรวจสอบคุณสมบัติเบื้องต้น รายชื่อผู้เคยได้รับรางวัลเพชรเสมา 2568 (48 ราย) และอายุการทำงานก่อน • ปิดรับสมัครอัตโนมัติ <strong class="nowrap">25 ธันวาคม 2569 เวลา 24.00 น.</strong> (<span id="applyDeadlineInline" class="tabular"></span>)</p>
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
                <label for="sc_citizenId">เลขประจำตัวประชาชน 13 หลัก ${isNom ? '(ผู้ได้รับการเสนอชื่อ)' : ''} <span class="req">*</span></label>
                <input type="text" id="sc_citizenId" value="${esc(prev.citizenId ? U.formatCitizenId(prev.citizenId) : '')}" maxlength="17" inputmode="numeric" placeholder="X-XXXX-XXXXX-XX-X" required>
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
    startCountdownLoop(window.APP_ENV.APPLICATION_CLOSE_ISO, 'applyDeadlineInline', 'inline');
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
              <button type="button" class="btn btn-primary btn-sm" data-alt-award="RT">สลับไปยื่น "อุบลคุรุคุณากรราชธานี"</button>
              <button type="button" class="btn btn-secondary btn-sm" data-alt-award="KN">สลับไปยื่น "อุบลเสมาคุณูปการ"</button>
              <button type="button" class="btn btn-secondary btn-sm" data-alt-award="JR">สลับไปยื่น "อุบลเสมาจริยากร"</button>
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

    // Live Thai ID Checksum
    const cidEl = root.querySelector('#sc_citizenId');
    const cidHint = root.querySelector('#sc_cidHint');
    cidEl?.addEventListener('input', () => {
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
        cidHint.textContent = 'เลขประจำตัวประชาชนไม่ถูกต้อง กรุณาตรวจสอบตัวเลขอีกครั้ง';
        cidHint.style.color = 'var(--err-ink)';
      }
    });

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
            citizenId: cidEl.value.replace(/\D/g, ''),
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
      const citizenId = cidEl.value.replace(/\D/g, '');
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
      if (!U.isValidThaiId(citizenId)) {
        window.App.toast('กรุณากรอกเลขประจำตัวประชาชน 13 หลักให้ถูกต้อง', 'err');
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
        const existingActionHtml = ex ? `
          <div style="padding-left:32px; margin-top:4px;">
            ${isNeedsSupp ? `
              <div style="font-size:0.9rem; font-weight:700; color:var(--purple-950); margin-bottom:6px;">
                ใบสมัครเดิมของท่าน (${esc(ex.appCode)}) อยู่ในสถานะ “เจ้าหน้าที่ขอเอกสารเพิ่มเติม” — ท่านสามารถอัปโหลดเอกสารที่ขาดเพิ่มได้ทันทีโดยไม่ต้องยื่นใบสมัครใหม่:
              </div>
              ${ex.staffNote ? `<div style="font-size:0.85rem; color:var(--ink-secondary); margin-bottom:8px;">หมายเหตุเจ้าหน้าที่: ${esc(ex.staffNote)}</div>` : ''}
            ` : `
              <div style="font-size:0.86rem; font-weight:700; margin-bottom:6px;">หากเจ้าหน้าที่แจ้งขอเอกสารเพิ่มเติม หรือต้องการติดตามสถานะใบสมัครเดิม (${esc(ex.appCode)}):</div>
            `}
            <button type="button" class="btn ${isNeedsSupp ? 'btn-gold' : 'btn-primary'} btn-sm" id="btnGoSupplementFromScreen">
              ${U.icon('upload', 15)} ${isNeedsSupp ? `คลิกที่นี่เพื่ออัปโหลดเอกสารเพิ่มเติม (${esc(ex.appCode)})` : `ตรวจสอบสถานะ / ส่งเอกสารเพิ่มเติม (${esc(ex.appCode)})`}
            </button>
          </div>
        ` : '';

        host.innerHTML = `
          <div class="notice ${isNeedsSupp ? 'gold' : 'err'}" style="flex-direction:column; gap:10px;">
            <div style="display:flex; gap:10px; align-items:flex-start;">
              ${U.icon('alertCircle', 22)}
              <div>
                <strong>${isNeedsSupp ? `พบใบสมัครเดิมรหัส ${esc(ex.appCode)} (สถานะ: ขอเอกสารเพิ่มเติม)` : `ไม่ผ่านการคัดกรองคุณสมบัติสำหรับ ${esc(award.name)}`}</strong>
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
            applyState.screenedData = { prefix, firstName, lastName, citizenId, startDate, nomineeStatus };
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

  // ==========================================================================
  // 3. หน้าตรวจสอบสถานะใบสมัคร & ส่งเอกสารเพิ่มเติม (STATUS + SUPPLEMENT UPLOAD)
  // ==========================================================================
  function renderStatus(root, appState, params = {}) {
    clearCountdown();
    const prefillCode = String(params.code || '').trim().toUpperCase();

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตรวจสอบสถานะใบสมัคร และส่งเอกสารเพิ่มเติม</h1>
          <p>กรอกรหัสใบสมัคร (เช่น UBN69-PS-0001) หรือเลขประจำตัวประชาชน 13 หลัก เพื่อติดตามขั้นตอนการตรวจสอบและอัปโหลดเอกสารเพิ่มเติมกรณีเจ้าหน้าที่แจ้งขอ</p>
        </div>
      </div>
      <section class="page-section">
        <div class="container">
          <div class="panel" style="max-width:820px; margin:0 auto;">
            <form id="statusSearchForm" class="filter-bar" style="margin-bottom:0;">
              <input type="text" id="statusQueryInput" value="${esc(prefillCode)}" placeholder="กรอกรหัสใบสมัคร (เช่น UBN69-PS-0001) หรือเลขบัตรประชาชน 13 หลัก" required>
              <button type="submit" class="btn btn-primary">${U.icon('search', 17)} ตรวจสอบสถานะ</button>
            </form>
            <div style="margin-top:10px; font-size:0.83rem; color:var(--ink-muted);">
              ${window.ApiClient.isDemoMode() ? 'รหัสตัวอย่างสำหรับทดลองค้นหา: <strong>UBN69-PS-0001</strong>, <strong>UBN69-RT-0001</strong>, <strong>UBN69-KN-0001</strong>, <strong>UBN69-PC-0001</strong>, <strong>UBN69-JR-0001</strong>' : 'ตรวจสอบสถานะและส่งเอกสารเพิ่มเติมได้ตลอด 24 ชั่วโมง (ก่อน 25 ธันวาคม 2569 เวลา 24.00 น.)'}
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

      // ช่องอัปโหลดเพิ่มเติมตามแนบท้ายประกาศ (รองรับครบทุกไฟล์รวมรูปถ่ายและ ก.พ.7)
      const canSupp = app.status === 'ขอเอกสารเพิ่มเติม' && !U.isApplicationDeadlinePassed() && app.canUploadSupplement !== false;
      const suppSlots = annex === 1
        ? [
            { key: 'kp7', label: 'สำเนา ก.พ.7 / ทะเบียนประวัติ / สมุดประจำตัวครู / สัญญาจ้าง หรือหนังสือรับรองการทำงาน (ข้อ 6.1 (1))', accept: '.pdf,.jpg,.jpeg,.png', highlight: !app.hasKp7 },
            { key: 'evidence', label: 'เอกสารหลักฐานผลงานเพิ่มเติม/ฉบับรวมใหม่ (PDF 1 ไฟล์ — ข้อ 6.1 (2)–(4))', accept: '.pdf' },
            { key: 'infographic', label: 'อินโฟกราฟิก (Infographic) 1 หน้า (กรณีแก้ไขใหม่)', accept: '.jpg,.jpeg,.png,.pdf' },
            { key: 'photo', label: 'รูปถ่ายหน้าตรงผู้สมัคร (กรณีแก้ไข/เปลี่ยนรูปใหม่ — JPG/PNG)', accept: '.jpg,.jpeg,.png' },
            { key: 'extra', label: 'เอกสารแนบเพิ่มเติมอื่นๆ (PDF / JPG / PNG)', accept: '.pdf,.jpg,.jpeg,.png' }
          ]
        : [
            { key: 'certForm', label: annex === 3 ? 'หนังสือรับรองความประพฤติและการปลอดอบายมุข ลงนามผู้บังคับบัญชา (หน้า 13)' : 'แบบรับรองการเสนอชื่อ พร้อมสำเนาบัตร ปชช. ผู้เสนอชื่อ / สำเนารายงานการประชุม (หน้า 14)', accept: '.pdf,.jpg,.jpeg,.png', highlight: !app.hasCertForm },
            { key: 'evidence', label: 'เอกสารหลักฐานหรือร่องรอยการปฏิบัติงานเพิ่มเติม (PDF 1 ไฟล์)', accept: '.pdf' },
            { key: 'infographic', label: 'อินโฟกราฟิก (Infographic) 1 หน้า (กรณีแก้ไขใหม่)', accept: '.jpg,.jpeg,.png,.pdf' },
            { key: 'photo', label: 'รูปถ่ายหน้าตรงผู้สมัคร (กรณีแก้ไข/เปลี่ยนรูปใหม่ — JPG/PNG)', accept: '.jpg,.jpeg,.png' },
            { key: 'extra', label: 'เอกสารแนบเพิ่มเติมอื่นๆ (PDF / JPG / PNG)', accept: '.pdf,.jpg,.jpeg,.png' }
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
                  ${app.hasInfographic ? '<span class="badge badge-green">Infographic 1 หน้า ✓</span>' : '<span class="badge badge-muted">ยังไม่พบ Infographic</span>'}
                  ${annex === 1 ? (app.hasKp7 ? '<span class="badge badge-green">สำเนา ก.พ.7 / รับรองการทำงาน ✓</span>' : '<span class="badge badge-red">ยังไม่พบ ก.พ.7 แยกช่อง</span>') : ''}
                  ${app.hasEvidence ? '<span class="badge badge-green">ไฟล์หลักฐาน PDF ✓</span>' : ''}
                  ${app.hasCertForm ? '<span class="badge badge-green">แบบฟอร์มรับรอง ✓</span>' : ''}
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

          ${app.status === 'ขอเอกสารเพิ่มเติม' ? (
            canSupp ? `
              <div class="supplement-upload-card">
                <div class="panel-head" style="margin-bottom:12px;">
                  <h3 style="margin:0; color:var(--purple-950); display:flex; align-items:center; gap:8px;">
                    ${U.icon('upload', 18)} อัปโหลดเอกสารเพิ่มเติมส่งเจ้าหน้าที่ตรวจสอบอีกครั้ง
                  </h3>
                  <span class="badge badge-amber">ส่งได้ถึง 25 ธ.ค. 2569 เวลา 24.00 น.</span>
                </div>
                <p style="margin:0 0 14px; font-size:0.88rem; color:var(--ink-secondary);">
                  กรุณายืนยัน <strong>เลขประจำตัวประชาชน 13 หลัก</strong> ของผู้สมัคร แล้วเลือกไฟล์เอกสารที่ขาดอย่างน้อย 1 รายการ (ระบบจะบันทึกเข้าโฟลเดอร์ Google Drive เดิมของรหัส <strong>${esc(app.appCode)}</strong> และแจ้งเตือนเจ้าหน้าที่ทาง Telegram ทันที)
                </p>
                <form id="supplementUploadForm">
                  <div class="form-grid" style="margin-bottom:14px;">
                    <div class="field">
                      <label for="suppCitizenId">ยืนยันเลขประจำตัวประชาชน 13 หลัก <span class="req">*</span></label>
                      <input type="text" id="suppCitizenId" maxlength="17" inputmode="numeric" placeholder="X-XXXX-XXXXX-XX-X" required>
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
                <div>เลยกำหนดเวลาส่งเอกสารเพิ่มเติมแล้ว (สิ้นสุด 25 ธันวาคม 2569 เวลา 24.00 น.) กรุณาติดต่อสำนักงานศึกษาธิการจังหวัดอุบลราชธานีโดยตรง</div>
              </div>
            `
          ) : ''}

          ${app.isWinnerPublished ? `
            <div class="notice ok">
              ${U.icon('award', 20)}
              <div>
                <strong>ขอแสดงความยินดี! ท่านมีรายชื่อในประกาศผลผู้ได้รับรางวัล</strong><br>
                ${app.confirmed
                  ? `ท่านได้ตอบรับการเข้ารับรางวัลเรียบร้อยแล้ว (${esc(app.confirmationSummary?.attendanceType || '')} • ${esc(app.confirmationSummary?.wantCertificate || '')})`
                  : (app.confirmationOpen
                      ? 'ระบบเปิดให้ตอบรับการเข้ารับรางวัลแล้ว กรุณายืนยันการเข้าร่วมพิธีรับรางวัลในงานวันครู ครั้งที่ 71'
                      : 'กรุณารอสำนักงานศึกษาธิการจังหวัดอุบลราชธานีเปิดระบบตอบรับการเข้ารับรางวัล')}
              </div>
            </div>
            ${app.confirmationOpen ? `<a href="#confirm" class="btn btn-gold" data-route="confirm">${U.icon('checkCircle', 17)} ไปหน้าตอบรับการเข้ารับรางวัล</a>` : ''}
          ` : ''}
        </div>
      `;

      // Bind Supplement Upload Form events
      const suppCidEl = resArea.querySelector('#suppCitizenId');
      suppCidEl?.addEventListener('input', () => { suppCidEl.value = U.formatCitizenId(suppCidEl.value); });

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
        const cid = (resArea.querySelector('#suppCitizenId')?.value || '').replace(/\D/g, '');
        if (!U.isValidThaiId(cid)) {
          window.App.toast('กรุณากรอกเลขประจำตัวประชาชน 13 หลักให้ถูกต้อง', 'err');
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

    const dateUnlocked = U.isAnnouncementDateReached() && res.announcementDateUnlocked !== false;
    if (!dateUnlocked || !res.announcementPublished) {
      body.innerHTML = `
        <div class="panel" style="max-width:760px; margin:0 auto; text-align:center; padding:42px 28px;">
          <div style="color:var(--purple-800); margin-bottom:12px;">${U.icon('lock', 46)}</div>
          <h2 style="margin:0 0 8px; color:var(--purple-950);">หน้าประกาศผลรางวัลถูกล็อกไว้จนถึง<span class="nowrap">วันอังคารที่ 29 ธันวาคม 2569</span></h2>
          <p style="color:var(--ink-secondary); margin:0 0 6px; max-width:60ch; margin-left:auto; margin-right:auto;">
            ตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี จะประกาศรายชื่อผู้ผ่านการพิจารณาคัดเลือกอย่างเป็นทางการภายใน
            <strong><span class="nowrap">${esc(res.announcementDateText || 'วันอังคารที่ 29 ธันวาคม 2569')}</span></strong>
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
        startCountdownLoop(window.APP_ENV.ANNOUNCEMENT_UNLOCK_ISO, 'resultsCountdownBoxes', 'boxes');
      }
      return;
    }

    const winners = res.winners || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${U.icon('award', 20)} รายชื่อผู้ผ่านการคัดเลือกและมีชื่อในประกาศผล (${winners.length} รายการ)</h2>
          ${res.confirmationOpen
            ? `<a href="#confirm" class="btn btn-gold btn-sm" data-route="confirm">${U.icon('checkCircle', 16)} ตอบรับการเข้ารับรางวัล</a>`
            : `<span class="badge badge-amber">ระบบตอบรับการเข้ารับรางวัลจะเปิดหลังประกาศผลครบถ้วน</span>`}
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
                <th>รหัสใบสมัคร</th>
                <th>ประเภทรางวัล</th>
                <th>ชื่อ–สกุล / ตำแหน่ง</th>
                <th>สถานศึกษา / หน่วยงานต้นสังกัด</th>
                <th>ประเภท / กลุ่มสาระฯ</th>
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
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:28px; color:var(--ink-muted);">ไม่พบรายชื่อตามเงื่อนไขที่ค้นหา</td></tr>';
        return;
      }

      tbody.innerHTML = filtered.map(w => {
        const awInfo = D.getAwardByCode(w.awardCode);
        const attendBadge = awInfo.attendanceRule === 'self_only'
          ? '<div style="margin-top:4px;"><span class="badge badge-gold">มารับรางวัลด้วยตนเอง</span></div>'
          : (awInfo.attendanceRule === 'self_or_nominator'
              ? '<div style="margin-top:4px;"><span class="badge badge-purple">ผู้รับรางวัลหรือผู้เสนอชื่อมารับ</span></div>'
              : '');
        return `
          <tr>
            <td><span class="code-chip">${esc(w.appCode)}</span></td>
            <td>
              <strong><span class="nowrap">${esc(w.awardName)}</span></strong>
              ${attendBadge}
            </td>
            <td>
              <strong>${esc(w.fullName)}</strong>
              <div style="font-size:0.83rem; color:var(--ink-muted);">${esc(w.position)} ${w.academicRank ? esc(w.academicRank) : ''}</div>
            </td>
            <td>
              <div>${esc(w.schoolOrOrg)}</div>
              <div style="font-size:0.81rem; color:var(--ink-muted);">${esc(w.agency)}</div>
            </td>
            <td>
              <div>${esc(w.personnelType || '-')}</div>
              <div style="font-size:0.81rem; color:var(--ink-muted);">${esc(w.subCategory || '')}</div>
            </td>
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
  // 5. หน้าตอบรับการเข้ารับรางวัล (CONFIRM — เงื่อนไขมารับด้วยตนเอง PS/JR/PC เคร่งครัด)
  // ==========================================================================
  function renderConfirm(root, appState) {
    clearCountdown();
    const settings = appState.bootstrap?.settings || {};

    root.innerHTML = `
      <div class="page-band">
        <div class="container">
          <h1>ตอบรับการเข้ารับรางวัล (งานวันครู ครั้งที่ 71 พ.ศ. 2570)</h1>
          <p>สงวนสิทธิ์เฉพาะผู้ที่ผ่านการพิจารณาคัดเลือกจากคณะกรรมการและมีรายชื่อในประกาศผลเท่านั้น • พิธีมอบรางวัล<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></p>
        </div>
      </div>

      <section class="page-section">
        <div class="container">
          ${!settings.confirmationOpen ? `
            <div class="panel" style="max-width:780px; margin:0 auto;">
              <div class="notice gold">
                ${U.icon('lock', 20)}
                <div>
                  <strong>ระบบตอบรับการเข้ารับรางวัลยังไม่เปิดใช้งานในขณะนี้</strong><br>
                  สำนักงานศึกษาธิการจังหวัดอุบลราชธานีจะเปิดให้ผู้ที่ผ่านการคัดเลือกและมีรายชื่อในประกาศเข้ามายืนยันการตอบรับการเข้ารับรางวัล
                  ภายหลังการประกาศผลใน<strong>${esc(settings.announcementDateText || 'วันอังคารที่ 29 ธันวาคม 2569')}</strong>
                </div>
              </div>
              <div class="notice info" style="margin-bottom:20px;">
                ${U.icon('award', 18)}
                <div>
                  <strong>ข้อกำหนดการเข้ารับรางวัลในงานวันครู ครั้งที่ 71 (<span class="nowrap">16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span>):</strong><br>
                  • <strong><span class="nowrap">รางวัลอุบลคุรุคุณากรเพชรเสมา</span>:</strong> ต้องเข้ารับเกียรติบัตรจากผู้ว่าราชการ<span class="nowrap">จังหวัดอุบลราชธานี</span>ด้วยตนเอง<br>
                  • <strong><span class="nowrap">รางวัลอุบลเสมาจริยากร</span>:</strong> ผู้ได้รับรางวัลต้องเข้ารับรางวัลด้วยตนเอง<br>
                  • <strong><span class="nowrap">รางวัลอุบลเสมาปูชนียกร</span>:</strong> ผู้ได้รับรางวัลมารับด้วยตนเอง หรือผู้ที่เสนอชื่อมารับแทนก็ได้<br>
                  • <strong>เกียรติบัตรและโล่รางวัลเพิ่มเติม:</strong> เป็นไปตามหมายเหตุและช่องทางที่สำนักงานศึกษาธิการ<span class="nowrap">จังหวัดอุบลราชธานี</span>กำหนด
                </div>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <a href="#results" class="btn btn-primary" data-route="results">ตรวจสอบประกาศผลรางวัล</a>
                <a href="#portal" class="btn btn-secondary" data-route="portal">แอดมิน: เปิดสวิตช์รับตอบรับในหน้าตั้งค่า</a>
              </div>
            </div>
          ` : `
            <div class="panel" style="max-width:820px; margin:0 auto;">
              <div class="panel-head">
                <h2>${U.icon('shield', 20)} ยืนยันตัวตนผู้มีรายชื่อในประกาศผล</h2>
              </div>
              <form id="verifyWinnerForm" class="form-grid" style="align-items:end;">
                <div class="field">
                  <label for="cnfAppCode">รหัสใบสมัคร <span class="req">*</span></label>
                  <input type="text" id="cnfAppCode" placeholder="เช่น UBN69-PS-0001" required>
                </div>
                <div class="field">
                  <label for="cnfCitizenId">เลขประจำตัวประชาชน 13 หลัก <span class="req">*</span></label>
                  <input type="text" id="cnfCitizenId" maxlength="17" inputmode="numeric" placeholder="X-XXXX-XXXXX-XX-X" required>
                </div>
                <div class="field full">
                  <button type="submit" class="btn btn-primary">${U.icon('checkCircle', 17)} ตรวจสอบสิทธิ์และเปิดแบบตอบรับการเข้ารับรางวัล</button>
                  ${window.ApiClient.isDemoMode() ? '<span class="field-hint">ข้อมูลทดสอบใน Demo: รหัส <strong>UBN69-PS-0001</strong> เลข ปชช. <strong>1100800123457</strong> หรือ รหัส <strong>UBN69-RT-0001</strong> เลข ปชช. <strong>1349900234567</strong></span>' : ''}
                </div>
              </form>
              <div id="confirmFormHost" style="margin-top:24px;"></div>
            </div>
          `}
        </div>
      </section>
    `;

    const cnfIdInput = root.querySelector('#cnfCitizenId');
    cnfIdInput?.addEventListener('input', () => {
      cnfIdInput.value = U.formatCitizenId(cnfIdInput.value);
    });

    const verifyForm = root.querySelector('#verifyWinnerForm');
    const host = root.querySelector('#confirmFormHost');
    verifyForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const appCode = root.querySelector('#cnfAppCode').value.trim().toUpperCase();
      const citizenId = root.querySelector('#cnfCitizenId').value.replace(/\D/g, '');
      host.innerHTML = '<div class="loading-shell" style="padding:28px 0;"><div class="spinner"></div><p>กำลังตรวจสอบสิทธิ์กับฐานข้อมูลประกาศผล...</p></div>';

      const res = await window.ApiClient.call('verifyWinnerForConfirmation', { appCode, citizenId });
      if (!res.ok) {
        host.innerHTML = `<div class="notice err">${U.icon('alertCircle', 18)}<div>${esc(res.error)}</div></div>`;
        return;
      }

      renderWinnerConfirmationForm(host, res.winner, res.plaqueConfig, res.existingConfirmation, citizenId);
    });
  }

  function renderWinnerConfirmationForm(host, winner, plaqueCfg, existing, citizenId) {
    const awInfo = D.getAwardByCode(winner.awardCode);
    const rule = winner.attendanceRule || awInfo.attendanceRule || 'flexible';
    const att = existing?.attendanceType || 'มารับด้วยตนเอง';
    const wantPlaque = existing?.wantPlaque === 'ประสงค์สั่งจองโล่รางวัลเพิ่มเติม';

    let attendanceOptionsHtml = '';
    if (rule === 'self_only') {
      attendanceOptionsHtml = `
        <div class="notice gold">
          ${U.icon('alertCircle', 18)}
          <div><strong>ข้อกำหนดตามประกาศและผู้จัดงาน:</strong> ผู้ได้รับ${esc(winner.awardName)} <strong>จะต้องเข้ารับรางวัลด้วยตนเอง</strong> ในงานวันครู ครั้งที่ 71 (ไม่สามารถมอบผู้แทนรับแทนได้)</div>
        </div>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="มารับด้วยตนเอง" ${att === 'มารับด้วยตนเอง' ? 'checked' : ''}>
          <span><strong>ยืนยันเข้ารับรางวัลด้วยตนเอง</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span>)</span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ไม่สามารถมาร่วมงาน" ${att === 'ไม่สามารถมาร่วมงาน' ? 'checked' : ''}>
          <span>ไม่สามารถเดินทางมารับด้วยตนเองได้ (แจ้งเหตุจำเป็น / สละสิทธิ์ขึ้นรับบนเวที)</span>
        </label>
      `;
    } else if (rule === 'self_or_nominator') {
      attendanceOptionsHtml = `
        <div class="notice info">
          ${U.icon('alertCircle', 18)}
          <div><strong>ข้อกำหนดรางวัลอุบลเสมาปูชนียกร:</strong> ผู้จัดงานประสงค์ให้ <strong>ผู้ได้รับรางวัลมารับด้วยตนเอง หรือผู้ที่เสนอชื่อมารับแทน</strong> ในงานวันครู ครั้งที่ 71</div>
        </div>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="มารับด้วยตนเอง" ${att === 'มารับด้วยตนเอง' ? 'checked' : ''}>
          <span><strong>ผู้ได้รับรางวัลเข้ารับด้วยตนเอง</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span></span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ผู้เสนอชื่อมารับแทน" ${att === 'ผู้เสนอชื่อมารับแทน' ? 'checked' : ''}>
          <span><strong>ผู้เสนอชื่อเข้ารับรางวัลแทน</strong> ในงานวันครู ครั้งที่ 71</span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="ไม่สามารถมาร่วมงาน" ${att === 'ไม่สามารถมาร่วมงาน' ? 'checked' : ''}>
          <span>ไม่สามารถมาร่วมงานได้ (ติดต่อรับภายหลังที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี)</span>
        </label>
      `;
    } else {
      attendanceOptionsHtml = `
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="มารับด้วยตนเอง" ${att === 'มารับด้วยตนเอง' ? 'checked' : ''}>
          <span><strong>ยืนยันเข้ารับรางวัลด้วยตนเอง</strong> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span> (<span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span>)</span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="มอบผู้แทนรับ" ${att === 'มอบผู้แทนรับ' ? 'checked' : ''}>
          <span><strong>มอบหมายผู้แทนเข้ารับรางวัลแทน</strong> ในงานวันครู ครั้งที่ 71</span>
        </label>
        <label class="check-box-row">
          <input type="radio" name="attendanceType" value="รับภายหลังที่ ศธจ." ${att === 'รับภายหลังที่ ศธจ.' ? 'checked' : ''}>
          <span><strong>ไม่สามารถมาร่วมงานได้</strong> ขอติดต่อรับเกียรติบัตรภายหลังที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span>
        </label>
      `;
    }

    const showProxyInit = (att === 'มอบผู้แทนรับ' || att === 'ผู้เสนอชื่อมารับแทน');

    host.innerHTML = `
      <div style="border-top:2px solid var(--gold-500); padding-top:22px;">
        <div class="notice ok">
          ${U.icon('award', 20)}
          <div>
            <strong>ตรวจสอบสิทธิ์ผ่านเรียบร้อย!</strong> ท่านมีรายชื่อในประกาศผลผู้ได้รับ <strong>${esc(winner.awardName)}</strong><br>
            รหัสใบสมัคร: <span class="code-chip">${esc(winner.appCode)}</span> • เกียรติบัตรลงนามโดย: ${esc(winner.signer)}
          </div>
        </div>

        ${existing ? `<div class="notice info">${U.icon('checkCircle', 18)}<div>ท่านได้บันทึกการตอบรับไว้แล้วเมื่อ ${U.formatThaiDateTime(existing.updatedAt)} สามารถแก้ไขข้อมูลและกดบันทึกใหม่ได้</div></div>` : ''}

        <form id="winnerConfirmSubmitForm">
          <h3 style="margin:12px 0 14px; color:var(--purple-950);">1. ตรวจสอบความถูกต้องของข้อมูลที่จะพิมพ์บนเกียรติบัตร</h3>
          <div class="form-grid" style="margin-bottom:20px;">
            <div class="field">
              <label for="wFullName">ชื่อ–สกุล (สำหรับพิมพ์ลงเกียรติบัตร) <span class="req">*</span></label>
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
              <label for="wPhone">เบอร์โทรศัพท์ติดต่อวันงาน <span class="req">*</span></label>
              <input type="tel" id="wPhone" value="${esc(existing?.phone || winner.phone)}" required>
            </div>
          </div>

          <h3 style="margin:18px 0 12px; color:var(--purple-950);">2. การเข้าร่วมพิธีมอบรางวัล <span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span></h3>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:18px;">
            ${attendanceOptionsHtml}
          </div>

          <div id="proxyFields" class="form-grid ${showProxyInit ? '' : 'hidden'}" style="margin-bottom:20px;">
            <div class="field">
              <label for="proxyName">${rule === 'self_or_nominator' ? 'ชื่อ–สกุล ผู้เสนอชื่อที่จะมารับแทน' : 'ชื่อ–สกุล ผู้รับแทน'}</label>
              <input type="text" id="proxyName" value="${esc(existing?.proxyName || winner.nominatorName || '')}" placeholder="ระบุชื่อ-สกุล">
            </div>
            <div class="field">
              <label for="proxyPhone">${rule === 'self_or_nominator' ? 'เบอร์โทรศัพท์ผู้เสนอชื่อ' : 'เบอร์โทรศัพท์ผู้รับแทน'}</label>
              <input type="tel" id="proxyPhone" value="${esc(existing?.proxyPhone || winner.nominatorPhone || '')}" placeholder="08X-XXX-XXXX">
            </div>
          </div>

          <h3 style="margin:18px 0 12px; color:var(--purple-950);">3. เกียรติบัตรและโล่รางวัล (ตามหมายเหตุท้ายประกาศฯ)</h3>
          <div class="notice ok" style="margin-bottom:12px;">
            ${U.icon('checkCircle', 18)}
            <div><strong>เกียรติบัตร:</strong> รับเกียรติบัตร (ไม่มีค่าใช้จ่ายตามนโยบายรอบตอบรับนี้)</div>
          </div>

          ${plaqueCfg.plaqueOrderOpen ? `
            <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:16px;">
              <label class="check-box-row">
                <input type="radio" name="wantPlaque" value="ไม่รับโล่เพิ่มเติม" ${!wantPlaque ? 'checked' : ''}>
                <span>รับเฉพาะเกียรติบัตร (ไม่มีค่าใช้จ่าย)</span>
              </label>
              <label class="check-box-row" style="background:var(--gold-50); border-color:var(--gold-400);">
                <input type="radio" name="wantPlaque" value="ประสงค์สั่งจองโล่รางวัลเพิ่มเติม" ${wantPlaque ? 'checked' : ''}>
                <span><strong>ประสงค์สั่งจองโล่รางวัลเพิ่มเติม</strong> ${plaqueCfg.plaqueFeeAmount > 0 ? `(ค่าจัดทำโล่รางวัล ${plaqueCfg.plaqueFeeAmount.toLocaleString()} บาท)` : '(มีค่าใช้จ่ายตามอัตราที่ ศธจ. กำหนด)'}</span>
              </label>
            </div>
            <div id="plaqueExtraBox" class="${wantPlaque ? '' : 'hidden'}" style="margin-bottom:18px; padding:16px; background:var(--bg-subtle); border:1px solid var(--border-hairline); border-radius:var(--radius-sm);">
              <p style="margin:0 0 12px; font-size:0.89rem;">${esc(plaqueCfg.plaquePaymentInfo)}</p>
              <div class="form-grid">
                <div class="field">
                  <label for="payerType">ผู้รับผิดชอบค่าจัดทำโล่รางวัล</label>
                  <select id="payerType">
                    <option value="ผู้ได้รับรางวัล" ${existing?.payerType === 'ผู้ได้รับรางวัล' ? 'selected' : ''}>ผู้ได้รับรางวัล</option>
                    <option value="หน่วยงานต้นสังกัด" ${existing?.payerType === 'หน่วยงานต้นสังกัด' ? 'selected' : ''}>หน่วยงานต้นสังกัด</option>
                  </select>
                </div>
                <div class="field">
                  <label for="slipFile">แนบสลิปการโอนเงินค่าโล่รางวัล (ถ้าโอนแล้ว)</label>
                  <input type="file" id="slipFile" accept=".jpg,.jpeg,.png,.pdf">
                </div>
              </div>
            </div>
          ` : `
            <div class="notice info" style="margin-bottom:18px;">
              ${U.icon('alertCircle', 18)}
              <div><strong>โล่รางวัลเพิ่มเติม (มีค่าใช้จ่าย):</strong> ระบบรองรับการสั่งจองไว้แล้ว ขณะนี้ยังไม่เปิดรอบสั่งจองโล่รางวัล (รับเฉพาะเกียรติบัตร)</div>
            </div>
          `}

          <div class="field full" style="margin-bottom:20px;">
            <label for="wNote">หมายเหตุเพิ่มเติม (ถ้ามี)</label>
            <input type="text" id="wNote" value="${esc(existing?.note || '')}" placeholder="เช่น ข้อมูลเพิ่มเติมสำหรับวันงาน">
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-gold" id="btnSaveConfirm">${U.icon('checkCircle', 18)} ยืนยันการตอบรับการเข้ารับรางวัล</button>
          </div>
        </form>
      </div>
    `;

    host.querySelectorAll('input[name="attendanceType"]').forEach(r => {
      r.addEventListener('change', () => {
        const proxyBox = host.querySelector('#proxyFields');
        if (proxyBox) proxyBox.classList.toggle('hidden', r.value !== 'มอบผู้แทนรับ' && r.value !== 'ผู้เสนอชื่อมารับแทน');
      });
    });

    host.querySelectorAll('input[name="wantPlaque"]').forEach(r => {
      r.addEventListener('change', () => {
        const box = host.querySelector('#plaqueExtraBox');
        if (box) box.classList.toggle('hidden', r.value !== 'ประสงค์สั่งจองโล่รางวัลเพิ่มเติม');
      });
    });

    host.querySelector('#winnerConfirmSubmitForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = host.querySelector('#btnSaveConfirm');
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึกการตอบรับ...';

      const attendanceType = host.querySelector('input[name="attendanceType"]:checked')?.value || 'มารับด้วยตนเอง';
      const wantPlaqueVal = host.querySelector('input[name="wantPlaque"]:checked')?.value || 'ไม่รับโล่เพิ่มเติม';

      const res = await window.ApiClient.call('submitConfirmation', {
        appCode: winner.appCode,
        citizenId,
        confirmedFullName: host.querySelector('#wFullName').value.trim(),
        confirmedPosition: host.querySelector('#wPosition').value.trim(),
        confirmedOrg: host.querySelector('#wOrg').value.trim(),
        phone: host.querySelector('#wPhone').value.trim(),
        attendanceType,
        proxyName: host.querySelector('#proxyName')?.value.trim() || '',
        proxyPhone: host.querySelector('#proxyPhone')?.value.trim() || '',
        wantPlaque: wantPlaqueVal,
        payerType: host.querySelector('#payerType')?.value || 'ผู้ได้รับรางวัล',
        note: host.querySelector('#wNote').value.trim()
      });

      if (!res.ok) {
        window.App.toast(res.error || 'บันทึกการตอบรับไม่สำเร็จ', 'err');
        btn.disabled = false;
        btn.innerHTML = `${U.icon('checkCircle', 18)} ยืนยันการตอบรับการเข้ารับรางวัล`;
        return;
      }

      const slipFile = host.querySelector('#slipFile')?.files?.[0];
      if (plaqueCfg.plaqueOrderOpen && wantPlaqueVal === 'ประสงค์สั่งจองโล่รางวัลเพิ่มเติม' && slipFile) {
        try {
          const prep = await U.prepareFileForUpload(slipFile, 'slip');
          await window.ApiClient.call('uploadConfirmationSlip', {
            appCode: winner.appCode,
            citizenId,
            mimeType: prep.mimeType,
            base64Data: prep.base64Data
          });
        } catch (err) {
          window.App.toast('บันทึกตอบรับแล้ว แต่อัปโหลดสลิปไม่สำเร็จ: ' + err.message, 'err');
        }
      }

      window.App.toast('บันทึกการตอบรับการเข้ารับรางวัลเรียบร้อยแล้วค่ะ', 'ok');
      host.innerHTML = `
        <div class="notice ok" style="margin-top:16px;">
          ${U.icon('checkCircle', 22)}
          <div>
            <strong>บันทึกการตอบรับการเข้ารับรางวัลเรียบร้อยแล้ว</strong><br>
            รหัสใบสมัคร: <strong>${esc(winner.appCode)}</strong> • ชื่อบนเกียรติบัตร: <strong>${esc(res.confirmation.confirmedFullName)}</strong><br>
            รูปแบบการเข้าร่วม: <strong>${esc(res.confirmation.attendanceType)}</strong> • ${esc(res.confirmation.wantCertificate)} (${esc(res.confirmation.wantPlaque)})<br>
            พบกันในงานวันครู ครั้งที่ 71 พ.ศ. 2570 <span class="nowrap">วันเสาร์ที่ 16 มกราคม 2570</span> ณ <span class="nowrap">โรงแรมสุนีย์แกรนด์</span> <span class="nowrap">จังหวัดอุบลราชธานี</span>
          </div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a href="#survey" class="btn btn-primary" data-route="survey">${U.icon('star', 16)} ร่วมประเมินความพึงพอใจระบบ</a>
          <a href="#results" class="btn btn-secondary" data-route="results">กลับไปหน้าประกาศผล</a>
        </div>
      `;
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
