/**
 * โมดูลสไลด์นำเสนอระเบียบวาระการประชุมคณะกรรมการประเมินรางวัลบุคลากรดีเด่น ประจำปี 2569 (ครั้งที่ 1/2569)
 * วันจันทร์ที่ 28 ธันวาคม 2569 เวลา 10.30 น. ณ ห้องประชุมปทุมชาติ ศธจ.อุบลราชธานี และระบบออนไลน์ (Zoom Meeting)
 * - สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
 * - ดีไซน์ Royal Thai Glassmorphism บนพื้นหลังแบนเนอร์เว็บไซต์ (banner-bg.jpg)
 * - คำนวณตัวเลขกระทบยอดและสถานะคะแนนเบื้องต้นสดจากฐานข้อมูลจริงแบบเรียลไทม์
 * - รองรับโหมดฉายเต็มจอ (Zoom Screen Share Mode) + คีย์บอร์ด ← → F Esc + พิมพ์ 16:9 PDF
 */
window.MeetingDeck = (() => {
  'use strict';

  const D = window.AWARD_DATA;
  const U = window.Utils;
  const esc = (s) => U.escapeHtml(s);

  const TOTAL_COMMITTEE_COUNT = 15;

  const COMMITTEE_MEMBERS = [
    { no: 1, name: 'ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์', pos: 'ศึกษาธิการจังหวัดอุบลราชธานี', role: 'ประธานกรรมการ', chair: true },
    { no: 2, name: 'วัฒนธรรมจังหวัดอุบลราชธานี หรือผู้แทน', pos: 'สำนักงานวัฒนธรรมจังหวัดอุบลราชธานี', role: 'กรรมการ' },
    { no: 3, name: 'ผู้อำนวยการสำนักงานพระพุทธศาสนาจังหวัดอุบลราชธานี', pos: 'หรือผู้แทน', role: 'กรรมการ' },
    { no: 4, name: 'นายทรงพล สมภาค', pos: 'รองศึกษาธิการจังหวัดอุบลราชธานี', role: 'กรรมการ' },
    { no: 5, name: 'นายศกลวัฒน์ กองสมบัติ', pos: 'รองศึกษาธิการจังหวัดอุบลราชธานี', role: 'กรรมการ' },
    { no: 6, name: 'นายมานะ ไชยโชติ', pos: 'รองศึกษาธิการจังหวัดอุบลราชธานี', role: 'กรรมการ' },
    { no: 7, name: 'นางสุวิมล ไวยารัตน์', pos: 'ผู้อำนวยการกลุ่มนิเทศ ติดตาม และประเมินผล', role: 'กรรมการ' },
    { no: 8, name: 'นางสาวจรัสศรี โพธิ์ย้อย', pos: 'ผู้อำนวยการกลุ่มนโยบายและแผน', role: 'กรรมการ' },
    { no: 9, name: 'นางจิตตวดี ทองทั่ว', pos: 'ศึกษานิเทศก์ชำนาญการพิเศษ', role: 'กรรมการ' },
    { no: 10, name: 'นายคัมภีร์ เจริญราษฎร์', pos: 'ศึกษานิเทศก์ชำนาญการพิเศษ', role: 'กรรมการ' },
    { no: 11, name: 'นางสาวจรัญญาภรณ์ พจน์ธีรมนตรี', pos: 'ศึกษานิเทศก์ชำนาญการพิเศษ', role: 'กรรมการ' },
    { no: 12, name: 'นางจิราพร วงศ์สวัสดิ์', pos: 'ผู้อำนวยการกลุ่มบริหารงานบุคคล', role: 'กรรมการและเลขานุการ', chair: true, sec: true },
    { no: 13, name: 'นางสาวชญานิศา พงษ์กิ่ง', pos: 'นักทรัพยากรบุคคลปฏิบัติการ', role: 'กรรมการและผู้ช่วยเลขานุการ', sec: true },
    { no: 14, name: 'นายณดล ตะเคียนเกลี้ยง', pos: 'นักทรัพยากรบุคคลปฏิบัติการ', role: 'กรรมการและผู้ช่วยเลขานุการ', sec: true },
    { no: 15, name: 'นางสาวขนิษฐา หาระสาร', pos: 'เจ้าพนักงานธุรการปฏิบัติงาน', role: 'กรรมการและผู้ช่วยเลขานุการ', sec: true }
  ];

  const AWARD_BAR_GRADIENTS = {
    PS: 'linear-gradient(90deg, #F5D36C 0%, #D99B16 100%)',
    RT: 'linear-gradient(90deg, #C084FC 0%, #9333EA 100%)',
    KN: 'linear-gradient(90deg, #818CF8 0%, #6366F1 100%)',
    PC: 'linear-gradient(90deg, #5EEAD4 0%, #14B8A6 100%)',
    JR: 'linear-gradient(90deg, #F9A8D4 0%, #EC4899 100%)'
  };

  let activeDeckCleanup = null;

  function fmt(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function pct(part, total, digits = 2) {
    if (!total) return (0).toFixed(digits);
    return ((Number(part || 0) / Number(total)) * 100).toFixed(digits);
  }

  function computeLiveMeetingStats(portalData) {
    const allApps = Array.isArray(portalData?.applications) ? portalData.applications : [];
    const active = allApps.filter(a => a.status !== 'ยกเลิก');
    const cancelledCount = allApps.length - active.length;
    const analytics = window.ExecutiveModules
      ? window.ExecutiveModules.computeApplicantAnalytics(allApps, 'all')
      : null;

    const evaluatorMap = new Map();
    let totalEvalRecords = 0;

    const byAward = D.AWARDS.map(aw => {
      const rows = active.filter(a => String(a.awardCode || '').toUpperCase() === aw.code);
      const passed = rows.filter(a => a.status === 'ผ่านการคัดเลือก').length;
      const failed = rows.filter(a => a.status === 'ไม่ผ่านการคัดเลือก').length;
      const ready = rows.filter(a => a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก').length;
      const supp = rows.filter(a => a.status === 'ขอเอกสารเพิ่มเติม').length;
      const pending = rows.filter(a => a.status === 'รอเจ้าหน้าที่ตรวจสอบ').length;
      const disq = rows.filter(a => a.status === 'ไม่ผ่านคุณสมบัติ').length;
      const uploading = rows.filter(a => a.status === 'กำลังอัปโหลดเอกสาร').length;
      const other = rows.length - (passed + failed + ready + supp + pending + disq + uploading);
      const qualified = passed + failed + ready;
      const evaluatedRows = rows.filter(a => Number(a.evalCount || 0) > 0);
      const evaluated = evaluatedRows.length;
      const fallback = rows.filter(a => String(a.psFallbackEligible).toUpperCase() === 'TRUE').length;

      let evalCountSum = 0;
      let minJudges = Infinity;
      let maxJudges = 0;
      evaluatedRows.forEach(a => {
        const cnt = Number(a.evalCount || 0);
        evalCountSum += cnt;
        if (cnt < minJudges) minJudges = cnt;
        if (cnt > maxJudges) maxJudges = cnt;
        const evList = Array.isArray(a.evaluations) ? a.evaluations : [];
        evList.forEach(ev => {
          const uname = String(ev.committeeUsername || '').trim();
          const cname = String(ev.committeeName || uname).trim();
          if (uname) {
            const prev = evaluatorMap.get(uname) || { username: uname, name: cname, count: 0 };
            prev.count++;
            evaluatorMap.set(uname, prev);
          }
          totalEvalRecords++;
        });
      });

      const avgJudges = evaluated > 0 ? (evalCountSum / evaluated) : 0;

      return {
        code: aw.code,
        name: aw.name,
        shortName: aw.shortName || aw.name,
        barBg: AWARD_BAR_GRADIENTS[aw.code] || AWARD_BAR_GRADIENTS.PS,
        total: rows.length,
        qualified,
        passed,
        failed,
        ready,
        evaluated,
        fallback,
        supp,
        pending: pending + uploading + Math.max(0, other),
        disq,
        avgJudges,
        minJudges: evaluated > 0 ? minJudges : 0,
        maxJudges
      };
    });

    const totals = byAward.reduce((acc, r) => {
      acc.total += r.total;
      acc.qualified += r.qualified;
      acc.passed += r.passed;
      acc.failed += r.failed;
      acc.ready += r.ready;
      acc.evaluated += r.evaluated;
      acc.fallback += r.fallback;
      acc.supp += r.supp;
      acc.pending += r.pending;
      acc.disq += r.disq;
      acc.evalSum += (r.avgJudges * r.evaluated);
      return acc;
    }, { total: 0, qualified: 0, passed: 0, failed: 0, ready: 0, evaluated: 0, fallback: 0, supp: 0, pending: 0, disq: 0, evalSum: 0 });

    const overallAvgJudges = totals.evaluated > 0 ? (totals.evalSum / totals.evaluated) : 0;
    const evaluatorsScoredList = Array.from(evaluatorMap.values()).sort((a, b) => b.count - a.count);
    const distinctEvaluatorsCount = evaluatorsScoredList.length || (totals.evaluated > 0 ? Math.round(overallAvgJudges) : 0);
    const remainingCommitteeCount = Math.max(0, TOTAL_COMMITTEE_COUNT - distinctEvaluatorsCount);

    const psBorderlineRows = active.filter(a =>
      String(a.awardCode || '').toUpperCase() === 'PS' &&
      a.status === 'ไม่ผ่านการคัดเลือก' &&
      Number(a.avgScore || 0) >= 85 &&
      Number(a.avgScore || 0) < 95
    );
    const psBorderlineMin = psBorderlineRows.length
      ? Math.min(...psBorderlineRows.map(a => Number(a.avgScore || 0)))
      : 0;
    const psBorderlineMax = psBorderlineRows.length
      ? Math.max(...psBorderlineRows.map(a => Number(a.avgScore || 0)))
      : 0;

    const pendingReviewCases = active.filter(a => a.status === 'รอเจ้าหน้าที่ตรวจสอบ' || a.status === 'กำลังอัปโหลดเอกสาร');
    const retiredCount = analytics ? analytics.retiredCount : active.filter(a => String(a.nomineeStatus || '').includes('เกษียณ')).length;
    const activeGovCount = Math.max(0, totals.total - retiredCount);
    const reviewedCount = Math.max(0, totals.total - totals.pending);

    // ประเภทบุคลากร (fallback หาก ExecutiveModules ไม่พร้อม)
    let byPType = analytics && Array.isArray(analytics.byPType) ? analytics.byPType : [];
    if (!byPType.length) {
      const pMap = new Map();
      active.forEach(a => {
        const k = String(a.personnelType || 'ไม่ระบุ').trim() || 'ไม่ระบุ';
        pMap.set(k, (pMap.get(k) || 0) + 1);
      });
      byPType = Array.from(pMap.entries()).map(([label, count]) => ({ label, count }));
    }

    // สังกัดหน่วยงานหลัก Top 5
    let topAgencies = [];
    if (analytics && Array.isArray(analytics.byAgencyRanked) && analytics.byAgencyRanked.length) {
      topAgencies = analytics.byAgencyRanked
        .filter(x => Number(x.total || x.count || 0) > 0)
        .slice(0, 5)
        .map(x => ({
          name: x.shortLabel || x.agency || x.shortName || x.name || x.label,
          count: Number(x.total ?? x.count ?? 0)
        }));
    } else {
      const aMap = new Map();
      active.forEach(a => {
        const k = String(a.agency || 'ไม่ระบุสังกัด').trim() || 'ไม่ระบุสังกัด';
        aMap.set(k, (aMap.get(k) || 0) + 1);
      });
      topAgencies = Array.from(aMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));
    }

    const now = new Date();
    const asOfText = `${now.getDate()} ${U.THAI_MONTHS[now.getMonth()]} ${now.getFullYear() + 543} เวลา ${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')} น.`;

    return {
      byAward,
      totals,
      cancelledCount,
      pendingReviewCases,
      retiredCount,
      activeGovCount,
      reviewedCount,
      byPType,
      topAgencies,
      overallAvgJudges,
      distinctEvaluatorsCount,
      remainingCommitteeCount,
      evaluatorsScoredList,
      totalEvalRecords,
      psBorderlineCount: psBorderlineRows.length,
      psBorderlineMin,
      psBorderlineMax,
      asOfText
    };
  }

  function sealsHtml() {
    return `
      <div class="md-seals">
        <img src="assets/logo-ksp.png" alt="คุรุสภา">
        <img src="assets/logo-ubnpeo.png" alt="ศธจ.อุบลราชธานี">
        <img src="assets/logo-ubon.png" alt="จังหวัดอุบลราชธานี">
      </div>
    `;
  }

  function slideHeader(badgeText, title, subtitle) {
    return `
      <header class="md-header">
        <div class="md-header-left">
          <div class="md-agenda-pill">${esc(badgeText)}</div>
          <div class="md-header-titles">
            <h2>${title}</h2>
            <p>${subtitle}</p>
          </div>
        </div>
        ${sealsHtml()}
      </header>
    `;
  }

  function slideFooter(leftHtml, pageNum, totalPages) {
    return `
      <footer class="md-footer">
        <div>${leftHtml}</div>
        <div class="md-page-num tabular">หน้า ${pageNum} / ${totalPages}</div>
      </footer>
    `;
  }

  function checkSvg(checked) {
    if (checked) {
      return `<svg class="md-chk-svg" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="4" fill="#22C55E" stroke="#86EFAC" stroke-width="1.2"/><path d="M4.5 8.2L7 10.6L11.5 5.6" stroke="#052E16" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    return `<svg class="md-chk-svg" width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.2" y="1.2" width="13.6" height="13.6" rx="3.8" stroke="rgba(255,255,255,0.55)" stroke-width="1.4"/></svg>`;
  }

  function buildSlidesMarkup(st, totalPages) {
    const t = st.totals;
    const reconSum = t.qualified + t.supp + t.pending + t.disq;
    const evalRem = Math.max(0, t.qualified - t.evaluated);

    const leftComm = COMMITTEE_MEMBERS.slice(0, 8);
    const rightComm = COMMITTEE_MEMBERS.slice(8);

    const renderCommRows = (rows) => rows.map(c => `
      <tr class="${c.sec ? 'md-comm-sec' : ''}">
        <td class="md-comm-no tabular">${c.no}</td>
        <td>
          <span class="md-comm-name">${esc(c.name)}</span>
          <span class="md-comm-pos">${esc(c.pos)}</span>
        </td>
        <td class="md-comm-role ${c.chair ? 'chair' : ''}">${esc(c.role)}</td>
      </tr>
    `).join('');

    const pendingCasesHtml = st.pendingReviewCases.length
      ? st.pendingReviewCases.slice(0, 5).map((a, idx) => {
          const shortNote = String(a.staffNote || 'รอเจ้าหน้าที่ตรวจสอบเอกสารหลักฐานประกอบเกณฑ์และขอความวินิจฉัยจากคณะกรรมการ').replace(/\s+/g, ' ').trim();
          return `
          <div class="md-case-item">
            <div class="md-case-num tabular">${idx + 1}</div>
            <div class="md-case-body">
              <div class="md-case-top">
                <strong>${esc(a.appCode)} — ${esc(a.fullName)}</strong>
                <span class="md-chip md-chip-gold">${esc(D.getAwardByCode(a.awardCode).shortName)}</span>
              </div>
              <div class="md-case-meta">${esc(a.position || '-')} • ${esc(a.schoolOrOrg || '-')}</div>
              <div class="md-case-note" title="${esc(shortNote)}">ประเด็น: ${esc(shortNote)}</div>
            </div>
            <button type="button" class="md-case-btn" data-md-inspect="${esc(a.appCode)}">เปิดดูข้อมูล</button>
          </div>
          `;
        }).join('')
      : `<div class="md-empty-ok">ไม่มีรายชื่อค้างรอเจ้าหน้าที่ตรวจสอบในระบบแล้ว (ตรวจครบ 100%)</div>`;

    const psRangeText = st.psBorderlineCount > 0
      ? `${st.psBorderlineMin.toFixed(2)}–${st.psBorderlineMax.toFixed(2)}`
      : '85.00–94.99';

    return [
      // ====== สไลด์ 1 : หน้าปก (Website Hero Banner Glassmorphism) ======
      `
      <section class="md-slide md-slide-cover is-active" data-md-slide="0" data-md-label="หน้าปก">
        <div class="md-cover-frame" aria-hidden="true"></div>
        <div class="md-cover-top">
          <div class="md-cover-seals">
            <img src="assets/logo-ksp.png" alt="คุรุสภา">
            <img src="assets/logo-ubnpeo.png" alt="ศธจ.อุบลราชธานี">
            <img src="assets/logo-ubon.png" alt="จังหวัดอุบลราชธานี">
            <span class="md-cover-seals-sep" aria-hidden="true"></span>
            <div class="md-cover-seals-text">
              สำนักงานศึกษาธิการจังหวัดอุบลราชธานี
              <span>กลุ่มบริหารงานบุคคล • งานวันครู ครั้งที่ 71 พ.ศ. 2570</span>
            </div>
          </div>
          <div class="md-cover-badge">
            <strong>การประชุมครั้งที่ 1/2569</strong>
            <span>คำสั่ง ศธจ.อุบลราชธานี ที่ 198/2569</span>
          </div>
        </div>

        <div class="md-cover-main">
          <h1 class="md-cover-title">
            ระเบียบวาระการประชุมคณะกรรมการประเมิน<br>
            <span class="nowrap">รางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา</span> <span class="md-gold nowrap">ประจำปี 2569</span>
          </h1>
          <p class="md-cover-meta-line">
            วันจันทร์ที่ 28 ธันวาคม 2569 เวลา 10.30 น. • ณ ห้องประชุมปทุมชาติ ศธจ.อุบลราชธานี และระบบออนไลน์ (Zoom Meeting)
          </p>
          <p class="md-cover-sub">
            รายงานสรุปจำนวนผู้ยื่นสมัครทั้ง 5 ประเภทรางวัล <strong class="md-gold">(กระทบยอดจากฐานข้อมูล ${fmt(t.total)} ราย)</strong>
            ผลการตรวจสอบคุณสมบัติ ความคืบหน้าการประเมินคะแนน และแนวทางพิจารณาตัดสินผู้สมควรได้รับรางวัล
          </p>

          <div class="md-cover-kpis">
            <div class="md-kpi-box gold">
              <div class="lbl">ผู้สมัครใช้งานจริงรวม</div>
              <div class="val tabular">${fmt(t.total)} <small>ราย</small></div>
            </div>
            <div class="md-kpi-box emerald">
              <div class="lbl">ผ่านคุณสมบัติ (เข้าประเมิน)</div>
              <div class="val tabular">${fmt(t.qualified)} <small>ราย</small></div>
            </div>
            <div class="md-kpi-box amber">
              <div class="lbl">ขอเอกสารเพิ่มเติม</div>
              <div class="val tabular">${fmt(t.supp)} <small>ราย</small></div>
            </div>
            <div class="md-kpi-box rose">
              <div class="lbl">รอตรวจสอบ / เอกสารมีปัญหา</div>
              <div class="val tabular">${fmt(t.pending)} <small>ราย</small></div>
            </div>
          </div>
        </div>

        <div class="md-cover-footer">
          <div class="nowrap">ฝ่ายเลขานุการ: <strong>กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</strong></div>
          <div class="nowrap">ข้อมูล ณ <strong>${esc(st.asOfText)}</strong> • กำหนดประกาศผล <strong>29 ธ.ค. 2569</strong></div>
        </div>
      </section>
      `,

      // ====== สไลด์ 2 : วาระที่ 1 และ วาระที่ 2 ======
      `
      <section class="md-slide" data-md-slide="1" data-md-label="วาระที่ 1–2">
        ${slideHeader('วาระที่ 1 – 2', 'ระเบียบวาระที่ 1 เรื่องที่ประธานแจ้งให้ทราบ &amp; วาระที่ 2 รับรองรายงานการประชุม', 'การประชุมคณะกรรมการประเมินรางวัลบุคลากรดีเด่น ประจำปี 2569 ครั้งที่ 1/2569 • วันจันทร์ที่ 28 ธันวาคม 2569 เวลา 10.30 น.')}
        <div class="md-body">
          <div class="md-grid-2" style="flex:1;">
            <div class="md-glass md-glass-gold" style="display:flex; flex-direction:column; gap:14px;">
              <div class="md-card-title">
                <span>ระเบียบวาระที่ 1 : เรื่องที่ประธานแจ้งให้ที่ประชุมทราบ</span>
                <span class="md-chip md-chip-gold">ประธานกรรมการ</span>
              </div>
              <div class="md-chair-block">
                <strong class="md-gold" style="font-size:18px;">ว่าที่ร้อยเอก ดร.สาคร กิ่งจันทร์</strong>
                <div style="font-size:14px; color:#DDD0F7; margin-top:2px;">ศึกษาธิการจังหวัดอุบลราชธานี • ประธานกรรมการประเมินรางวัลฯ</div>
              </div>
              <div style="display:flex; flex-direction:column; flex:1; margin-top:4px;">
                <label class="md-note-label" for="mdAgenda1Note">บันทึกเพิ่มเติมของที่ประชุม (พิมพ์ได้ระหว่างแชร์จอ Zoom):</label>
                <textarea id="mdAgenda1Note" class="md-note-input" rows="8" style="flex:1; min-height:210px;" placeholder="พิมพ์ข้อสั่งการหรือประเด็นที่ประธานแจ้งเพิ่มเติม..."></textarea>
              </div>
            </div>

            <div class="md-glass" style="display:flex; flex-direction:column; justify-content:space-between; gap:14px;">
              <div>
                <div class="md-card-title">
                  <span>ระเบียบวาระที่ 2 : เรื่องรับรองรายงานการประชุม</span>
                  <span class="md-chip md-chip-glass">ครั้งที่ 1/2569</span>
                </div>
                <div class="md-empty-dash">
                  <div class="md-empty-dash-title">— ไม่มี —</div>
                  <div class="md-empty-dash-sub">เนื่องจากการประชุมวันนี้เป็นการประชุมคณะกรรมการประเมินรางวัลฯ ครั้งที่ 1/2569</div>
                </div>
              </div>

              <div class="md-glass-inset">
                <strong class="md-gold">ภาพรวมระเบียบวาระการประชุมวันนี้ (5 วาระ):</strong><br>
                วาระที่ 1 เรื่องประธานแจ้งทราบ • วาระที่ 2 รับรองรายงานฯ (ไม่มี) • <strong>วาระที่ 3 เรื่องเพื่อทราบ (3.1–3.4)</strong> • <strong>วาระที่ 4 เรื่องเพื่อพิจารณาตัดสินรางวัล 5 ประเภท</strong> • วาระที่ 5 เรื่องอื่น ๆ
              </div>
            </div>
          </div>
        </div>
        ${slideFooter('<strong>ห้องประชุมปทุมชาติ สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</strong> และระบบออนไลน์ (Zoom Meeting)', 2, totalPages)}
      </section>
      `,

      // ====== สไลด์ 3 : วาระที่ 3.1 (คำสั่งแต่งตั้งคณะกรรมการฯ เอกสารที่แนบ 1) ======
      `
      <section class="md-slide" data-md-slide="2" data-md-label="วาระ 3.1 คณะกรรมการ">
        ${slideHeader('วาระที่ 3.1', 'เรื่องเพื่อทราบ : แต่งตั้งคณะกรรมการประเมินรางวัลบุคลากรดีเด่น ประจำปี 2569', 'อ้างอิงคำสั่ง ศธจ.อุบลราชธานี ที่ 198/2569 (ลงวันที่ 22 ธ.ค. 2569 / ประกาศ ณ วันที่ 23 ธ.ค. 2569 • เอกสารที่แนบ 1)')}
        <div class="md-body">
          <div class="md-grid-2" style="flex:1;">
            <div class="md-glass" style="padding:10px 14px;">
              <table class="md-comm-table"><tbody>${renderCommRows(leftComm)}</tbody></table>
            </div>
            <div class="md-glass" style="padding:10px 14px;">
              <table class="md-comm-table"><tbody>${renderCommRows(rightComm)}</tbody></table>
            </div>
          </div>
          <div class="md-mandate">
            <span class="md-chip md-chip-gold">อำนาจหน้าที่</span>
            <div>กำหนดเกณฑ์การให้คะแนน พิจารณาประเมินผลงานและคุณสมบัติของผู้ผ่านการตรวจสอบคุณสมบัติ ตัดสินผู้ได้รับรางวัลบุคลากรดีเด่น ประจำปี 2569 และรายงานผลต่อผู้มีอำนาจประกาศรายชื่อ ทั้งนี้ <strong>การพิจารณาตัดสินของคณะกรรมการถือเป็นที่สุด</strong> (ประกาศฯ ข้อ 5 และแนบท้ายฯ ข้อ 8)</div>
          </div>
        </div>
        ${slideFooter('<strong>ระเบียบวาระที่ 3.1</strong> • เอกสารที่แนบ 1 (คณะกรรมการประเมินรางวัลฯ รวม 15 ท่าน)', 3, totalPages)}
      </section>
      `,

      // ====== สไลด์ 4 : วาระที่ 3.2 (กรอบการดำเนินการและกำหนดการสำคัญ) ======
      `
      <section class="md-slide" data-md-slide="3" data-md-label="วาระ 3.2 กำหนดการ">
        ${slideHeader('วาระที่ 3.2', 'เรื่องเพื่อทราบ : กรอบการดำเนินการและกำหนดการสำคัญ', 'ลำดับขั้นตอนการรับสมัคร การขยายเวลาส่งเอกสารเพิ่มเติม การพิจารณาตัดสิน และการประกาศผลอย่างเป็นทางการ')}
        <div class="md-body" style="justify-content:space-between;">
          <div class="md-timeline">
            <div class="md-tl done">
              <div class="md-tl-head"><span class="md-tl-num">1</span><span class="md-chip md-chip-emerald">ปิดรับแล้ว</span></div>
              <div class="md-tl-date">ศุกร์ที่ 25 ธ.ค. 2569<br>เวลา 23.59 น.</div>
              <div class="md-tl-title">ปิดรับเอกสารไฟล์ดิจิทัล</div>
              <div class="md-tl-desc">รับยื่นใบสมัคร/เสนอชื่อออนไลน์ผ่านระบบครบทั้ง 5 ประเภทรางวัล รวม <strong class="tabular md-gold">${fmt(t.total)}</strong> ราย</div>
            </div>
            <div class="md-tl done">
              <div class="md-tl-head"><span class="md-tl-num">2</span><span class="md-chip md-chip-emerald">ปิดรับแล้ว</span></div>
              <div class="md-tl-date">อาทิตย์ที่ 27 ธ.ค. 2569<br>เวลา 12.00 น.</div>
              <div class="md-tl-title">สิ้นสุดขยายอัปโหลดเพิ่มเติม</div>
              <div class="md-tl-desc">แจ้งเตือนผู้ที่เอกสารไม่ครบทางอีเมลอัตโนมัติ และเปิดช่องทางอัปโหลดเพิ่มเติมหน้าเว็บจนครบกำหนด</div>
            </div>
            <div class="md-tl active">
              <div class="md-tl-head"><span class="md-tl-num">3</span><span class="md-chip md-chip-gold">วันนี้</span></div>
              <div class="md-tl-date">จันทร์ที่ 28 ธ.ค. 2569<br>เวลา 10.30 น.</div>
              <div class="md-tl-title">ประชุมคณะกรรมการประเมินฯ</div>
              <div class="md-tl-desc">พิจารณากรณีเอกสารไม่ครบ/รอตรวจ ประเมินผลงาน และลงมติรับรองผู้สมควรได้รับรางวัลทั้ง 5 ประเภท</div>
            </div>
            <div class="md-tl upcoming">
              <div class="md-tl-head"><span class="md-tl-num">4</span><span class="md-chip md-chip-glass">ประกาศผล</span></div>
              <div class="md-tl-date">อังคารที่ 29 ธ.ค. 2569<br>ภายในวันอังคาร</div>
              <div class="md-tl-title">ประกาศผลการคัดเลือก</div>
              <div class="md-tl-desc">ประกาศทางเว็บไซต์ <strong>ubnpeo.go.th</strong>, ระบบออนไลน์ และเพจเฟซบุ๊ก ศธจ.อุบลราชธานี</div>
            </div>
            <div class="md-tl upcoming">
              <div class="md-tl-head"><span class="md-tl-num">5</span><span class="md-chip md-chip-gold">พิธีมอบรางวัล</span></div>
              <div class="md-tl-date">เสาร์ที่ 16 ม.ค. 2570<br>งานวันครู ครั้งที่ 71</div>
              <div class="md-tl-title">พิธีมอบรางวัลเชิดชูเกียรติ</div>
              <div class="md-tl-desc">จัดพิธีมอบเกียรติบัตรและโล่รางวัล ณ <strong>โรงแรมสุนีย์แกรนด์ จังหวัดอุบลราชธานี</strong></div>
            </div>
          </div>

          <div class="md-grid-2">
            <div class="md-glass md-glass-gold">
              <div class="md-card-title">ช่องทางประกาศผลอย่างเป็นทางการ</div>
              <p class="md-glass-copy">
                1. เว็บไซต์สำนักงานศึกษาธิการจังหวัดอุบลราชธานี : <strong>https://www.ubnpeo.go.th</strong><br>
                2. เพจเฟซบุ๊ก (Facebook Page) : <strong>สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</strong><br>
                3. ระบบตรวจสอบสถานะและตอบรับออนไลน์ : <strong>ubnpeo-award.github.io/award2569</strong>
              </p>
            </div>
            <div class="md-glass md-glass-emerald">
              <div class="md-card-title">มาตรฐานความโปร่งใสในการตรวจและประเมิน</div>
              <p class="md-glass-copy">
                • ระบบคำนวณ <strong>คะแนนเฉลี่ยจากคณะกรรมการทุกท่านที่ร่วมประเมิน</strong> (เกณฑ์ผ่านขั้นต่ำ ≥ 95% สำหรับแนบท้าย 1–2 และผ่านเกณฑ์รับรองสำหรับจริยากร)<br>
                • บันทึกประวัติการตรวจสอบและแก้ไขคะแนนทุกรายการอย่างตรวจสอบย้อนหลังได้ 100%
              </p>
            </div>
          </div>
        </div>
        ${slideFooter('<strong>ระเบียบวาระที่ 3.2</strong> • กรอบการดำเนินการและกำหนดการสำคัญ งานวันครู ครั้งที่ 71 พ.ศ. 2570', 4, totalPages)}
      </section>
      `,

      // ====== สไลด์ 5 : วาระที่ 3.3 (สรุปจำนวนผู้สมัครทั้ง 5 ประเภทรางวัล — เอกสารที่แนบ 2) ======
      `
      <section class="md-slide" data-md-slide="4" data-md-label="วาระ 3.3 สรุป 5 รางวัล">
        ${slideHeader('วาระที่ 3.3', `เรื่องเพื่อทราบ : สรุปจำนวนผู้สมัคร / เสนอชื่อ ทั้ง 5 ประเภทรางวัล (รวม ${fmt(t.total)} ราย)`, 'เอกสารที่แนบ 2 — ข้อมูลคำนวณจากฐานข้อมูลจริง จำแนกตามประเภทรางวัล ประเภทบุคลากร และหน่วยงานสังกัด')}
        <div class="md-body">
          <div class="md-grid-2-rev" style="flex:1;">
            <div class="md-glass" style="display:flex; flex-direction:column; justify-content:space-between;">
              <div>
                <div class="md-card-title">
                  <span>จำแนกตามประเภทรางวัลทั้ง 5 ประเภท</span>
                  <span class="md-chip md-chip-gold tabular">รวม ${fmt(t.total)} ราย</span>
                </div>
                <div class="md-bars">
                  ${st.byAward.map((aw, i) => `
                    <div class="md-bar-row">
                      <div class="md-bar-top">
                        <span>${i + 1}) ${esc(aw.name)}</span>
                        <span class="tabular"><strong class="md-gold">${fmt(aw.total)} ราย</strong> <small style="color:#CFC0EE;">(${pct(aw.total, t.total, 1)}%)</small></span>
                      </div>
                      <div class="md-bar-track"><div class="md-bar-fill" style="width:${pct(aw.total, t.total, 1)}%; background:${aw.barBg};"></div></div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <div class="md-stat-pair">
                <div class="md-sp-box">
                  <div class="lbl">ยังอยู่ในราชการ / ปฏิบัติหน้าที่อยู่</div>
                  <div class="val tabular">${fmt(st.activeGovCount)} <small>ราย (${pct(st.activeGovCount, t.total, 1)}%)</small></div>
                </div>
                <div class="md-sp-box gold">
                  <div class="lbl">เกษียณอายุแล้ว (ปูชนียกร)</div>
                  <div class="val tabular">${fmt(st.retiredCount)} <small>ราย (${pct(st.retiredCount, t.total, 1)}%)</small></div>
                </div>
              </div>
            </div>

            <div class="md-glass" style="display:flex; flex-direction:column; justify-content:space-between; gap:14px;">
              <div>
                <div class="md-card-title">
                  <span>จำแนกตาม 4 ประเภทบุคลากร</span>
                  <span class="md-chip md-chip-glass">แนบท้ายประกาศ 1 ข้อ 4</span>
                </div>
                <div class="md-ptype-grid">
                  ${st.byPType.map(p => `
                    <div class="md-ptype-tile">
                      <div class="md-ptype-lbl">${esc(p.label)}</div>
                      <div class="md-ptype-val tabular">${fmt(p.count)} <small>ราย (${pct(p.count, t.total, 1)}%)</small></div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <div class="md-divider-line" aria-hidden="true"></div>

              <div style="flex:1; display:flex; flex-direction:column; justify-content:space-between;">
                <div class="md-card-title" style="margin-bottom:8px;">
                  <span>หน่วยงานทางการศึกษาที่มีผู้สมัครสูงสุด (5 อันดับแรก)</span>
                  <span class="md-chip md-chip-emerald">สังกัดหลัก</span>
                </div>
                <div class="md-agency-list">
                  ${st.topAgencies.map((ag, idx) => `
                    <div class="md-agency-row">
                      <span class="md-agency-rank tabular">${idx + 1}</span>
                      <span class="md-agency-name">${esc(ag.name)}</span>
                      <span class="md-agency-val tabular"><strong>${fmt(ag.count)}</strong> ราย <small>(${pct(ag.count, t.total, 1)}%)</small></span>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
        ${slideFooter(`<strong>ระเบียบวาระที่ 3.3</strong> • เอกสารที่แนบ 2 (ไม่นับรวมใบสมัครที่กดยกเลิกซ้ำซ้อนแล้ว ${fmt(st.cancelledCount)} รายการ) • ข้อมูล ณ ${esc(st.asOfText)}`, 5, totalPages)}
      </section>
      `,

      // ====== สไลด์ 6 : วาระที่ 3.4 (รายงานผลตรวจคุณสมบัติ & ตารางกระทบยอด 1,349 ราย) ======
      `
      <section class="md-slide" data-md-slide="5" data-md-label="วาระ 3.4 กระทบยอด">
        ${slideHeader('วาระที่ 3.4', `รายงานผลการตรวจสอบคุณสมบัติและตารางกระทบยอดรวม ${fmt(t.total)} ราย`, 'สรุปจำนวนผู้สมัครแยกตามประเภทรางวัล 5 ประเภท × สถานะการตรวจสอบคุณสมบัติ (ตรวจสอบผลรวมตรง 100.00%)')}
        <div class="md-body" style="gap:12px;">
          <div class="md-glass" style="padding:12px 18px;">
            <div class="md-stacked-head">
              <span>ความคืบหน้าตรวจคุณสมบัติ: ตรวจแล้ว <strong class="tabular md-gold">${pct(st.reviewedCount, t.total, 1)}%</strong> (${fmt(st.reviewedCount)} / ${fmt(t.total)} ราย)</span>
              <span class="md-chip md-chip-emerald tabular">กระทบยอดรวม = ${fmt(reconSum)} ราย (100.00%)</span>
            </div>
            <div class="md-stacked-bar">
              <div style="width:${pct(t.qualified, t.total)}%; background:linear-gradient(90deg,#34D399,#10B981);"></div>
              <div style="width:${pct(t.supp, t.total)}%; background:linear-gradient(90deg,#FBBF24,#F59E0B);"></div>
              <div style="width:${pct(t.pending, t.total)}%; background:linear-gradient(90deg,#FB7185,#E11D48);"></div>
              <div style="width:${pct(t.disq, t.total)}%; background:#94A3B8;"></div>
            </div>
            <div class="md-stacked-leg tabular">
              <span><i style="background:#34D399;"></i>ผ่านคุณสมบัติ <strong>${fmt(t.qualified)}</strong> (${pct(t.qualified, t.total)}%)</span>
              <span><i style="background:#FBBF24;"></i>ขอเอกสารเพิ่มเติม <strong>${fmt(t.supp)}</strong> (${pct(t.supp, t.total)}%)</span>
              <span><i style="background:#FB7185;"></i>รอเจ้าหน้าที่ตรวจ <strong>${fmt(t.pending)}</strong> (${pct(t.pending, t.total)}%)</span>
              <span><i style="background:#94A3B8;"></i>ไม่ผ่านคุณสมบัติ <strong>${fmt(t.disq)}</strong> (${pct(t.disq, t.total)}%)</span>
            </div>
          </div>

          <div class="md-table-wrap">
            <table class="md-table">
              <thead>
                <tr>
                  <th style="width:36%;">ประเภทรางวัล (ประกาศฯ ข้อ 2)</th>
                  <th class="num">ผ่านคุณสมบัติ</th>
                  <th class="num">ขอเอกสารเพิ่ม</th>
                  <th class="num">รอตรวจสอบ</th>
                  <th class="num">ไม่ผ่านคุณสมบัติ</th>
                  <th class="num">รวมทั้งหมด</th>
                  <th class="num">ร้อยละ</th>
                </tr>
              </thead>
              <tbody>
                ${st.byAward.map((aw, idx) => `
                  <tr>
                    <td><strong>${idx + 1}. ${esc(aw.name)}</strong></td>
                    <td class="num tabular md-num-green">${fmt(aw.qualified)}</td>
                    <td class="num tabular ${aw.supp ? 'md-num-amber' : 'md-num-muted'}">${fmt(aw.supp)}</td>
                    <td class="num tabular ${aw.pending ? 'md-num-rose' : 'md-num-muted'}">${fmt(aw.pending)}</td>
                    <td class="num tabular md-num-muted">${fmt(aw.disq)}</td>
                    <td class="num tabular md-num-strong">${fmt(aw.total)}</td>
                    <td class="num tabular">${pct(aw.total, t.total, 1)}%</td>
                  </tr>
                `).join('')}
                <tr class="md-tr-total">
                  <td>รวมกระทบยอดทั้งสิ้น (5 ประเภทรางวัล)</td>
                  <td class="num tabular">${fmt(t.qualified)}</td>
                  <td class="num tabular">${fmt(t.supp)}</td>
                  <td class="num tabular">${fmt(t.pending)}</td>
                  <td class="num tabular">${fmt(t.disq)}</td>
                  <td class="num tabular">${fmt(t.total)}</td>
                  <td class="num tabular">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        ${slideFooter(`<strong>ตรวจสอบสูตรกระทบยอด:</strong> ผ่านคุณสมบัติ (${fmt(t.qualified)}) + ขอเอกสารเพิ่ม (${fmt(t.supp)}) + รอตรวจ (${fmt(t.pending)}) + ไม่ผ่าน (${fmt(t.disq)}) = <strong>${fmt(reconSum)} ราย</strong>`, 6, totalPages)}
      </section>
      `,

      // ====== สไลด์ 7 : วาระที่ 4 (ตอนที่ 1) — พิจารณากลุ่มขอเอกสารเพิ่มเติม & เคสรอตรวจ ======
      `
      <section class="md-slide" data-md-slide="6" data-md-label="วาระ 4 เอกสารค้าง/รอตรวจ">
        ${slideHeader('วาระที่ 4 (1/2)', `เรื่องเพื่อพิจารณา : กลุ่มขอเอกสารเพิ่มเติม (${fmt(t.supp)} ราย) และรอตรวจสอบ (${fmt(t.pending)} ราย)`, 'เสนอแนวทางวินิจฉัยตามระเบียบประกาศฯ เพื่อความโปร่งใส เป็นธรรม และไม่กระทบกำหนดประกาศผล 29 ธ.ค. 2569')}
        <div class="md-body">
          <div class="md-grid-2" style="flex:1;">
            <div class="md-glass md-glass-amber" style="display:flex; flex-direction:column; gap:11px;">
              <div class="md-card-title">
                <span>กลุ่มขอเอกสารเพิ่มเติม (ไม่ส่ง / ส่งเพิ่มแล้วยังไม่ครบ)</span>
                <span class="md-chip md-chip-amber tabular">${fmt(t.supp)} ราย</span>
              </div>
              <div class="md-strip-rose">
                <strong>กรณี 1ก — ขาดเอกสารยืนยันคุณสมบัติหลัก:</strong><br>
                ไม่มีสำเนา ก.พ.7/รับรองอายุงาน หรือไม่มี Infographic 1 หน้า หรือแบบรับรองบังคับ (หน้า 13–14) → <strong>เสนอพิจารณา “ไม่ผ่านการตรวจสอบคุณสมบัติและเอกสาร”</strong> (พิสูจน์คุณสมบัติตามประกาศฯ ข้อ 3 และ 6.1 ไม่ได้)
              </div>
              <div class="md-strip-emerald">
                <strong>กรณี 1ข — เอกสารหลักครบ ขาดเฉพาะหลักฐานประกอบบางข้อ:</strong><br>
                มี ก.พ.7 + Infographic ครบแล้ว ขาดเฉพาะคำสั่งวิทยากร/เกียรติบัตร (ข้อ 6.1 (3)–(4)) → <strong>เสนอพิจารณา “ประเมินตามเอกสารหลักฐานเท่าที่ปรากฏในระบบเท่านั้น”</strong> (ถูกต้องตามแนบท้ายฯ ข้อ 7–8 และเป็นธรรมสูงสุด)
              </div>
              <div class="md-footnote-line">
                * กลุ่มนี้สิ้นสุดการขยายเวลาหน้าเว็บแล้ว (27 ธ.ค. 12.00 น.) และปิดรับเฉพาะรายทาง LINE OA เมื่อ 28 ธ.ค. 09.00 น.
              </div>
            </div>

            <div class="md-glass md-glass-rose" style="display:flex; flex-direction:column; gap:11px;">
              <div class="md-card-title">
                <span>กลุ่มเอกสารมีปัญหา / รอเจ้าหน้าที่ตรวจสอบ (ดึงจากระบบ)</span>
                <span class="md-chip md-chip-rose tabular">${fmt(t.pending)} ราย</span>
              </div>
              <div class="md-case-list">${pendingCasesHtml}</div>
              <div class="md-footnote-line">
                * แอดมินสามารถคลิกปุ่ม <strong>“เปิดดูข้อมูล”</strong> เพื่อแสดงเอกสารจริงในที่ประชุม Zoom ได้ทันทีโดยไม่ต้องออกจากหน้าเว็บ
              </div>
            </div>
          </div>
        </div>
        ${slideFooter('<strong>ระเบียบวาระที่ 4 (ตอนที่ 1)</strong> • การพิจารณาตัดสินของคณะกรรมการถือเป็นที่สุด (ประกาศฯ ข้อ 5)', 7, totalPages)}
      </section>
      `,

      // ====== สไลด์ 8 : วาระที่ 4 (ตอนที่ 2) — ความคืบหน้าการประเมินเบื้องต้น (รอคะแนนครบองค์ประชุม 15 ท่าน) ======
      `
      <section class="md-slide" data-md-slide="7" data-md-label="วาระ 4 ความคืบหน้าผลประเมิน">
        ${slideHeader('วาระที่ 4 (2/2)', `ความคืบหน้าการประเมินคะแนนเบื้องต้น ทั้ง 5 ประเภทรางวัล (ยังไม่สรุปผลสิ้นสุด)`, `บันทึกคะแนนเบื้องต้นแล้วโดยกรรมการ ${fmt(st.distinctEvaluatorsCount)} จาก ${TOTAL_COMMITTEE_COUNT} ท่าน (เฉลี่ย ${st.overallAvgJudges.toFixed(1)} ท่าน/ราย) — รอกรรมการท่านอื่นร่วมประเมินเพื่อหาค่าเฉลี่ยรวม`)}
        <div class="md-body" style="gap:12px;">
          <div class="md-table-wrap">
            <table class="md-table">
              <thead>
                <tr>
                  <th style="width:33%;">ประเภทรางวัล (เกณฑ์ผ่าน ≥ 95% / จริยากรผ่านเกณฑ์)</th>
                  <th class="num">ผ่านคุณสมบัติ</th>
                  <th class="num">มีคะแนนเบื้องต้น</th>
                  <th class="num">เฉลี่ยกรรมการ/ราย</th>
                  <th class="num">เฉลี่ยเบื้องต้น ≥ 95%</th>
                  <th class="num">กลุ่มรอคะแนนเพิ่ม (&lt; 95%)</th>
                  <th class="num">ยังไม่ประเมิน</th>
                </tr>
              </thead>
              <tbody>
                ${st.byAward.map((aw, idx) => `
                  <tr>
                    <td><strong>${idx + 1}. ${esc(aw.name)}</strong></td>
                    <td class="num tabular">${fmt(aw.qualified)}</td>
                    <td class="num tabular">${fmt(aw.evaluated)}</td>
                    <td class="num tabular md-num-gold">${aw.evaluated > 0 ? `${aw.avgJudges.toFixed(1)} / ${TOTAL_COMMITTEE_COUNT} ท่าน` : '-'}</td>
                    <td class="num tabular md-num-green">${fmt(aw.passed)}</td>
                    <td class="num tabular ${aw.failed ? 'md-num-amber' : 'md-num-muted'}">${fmt(aw.failed)}</td>
                    <td class="num tabular ${aw.ready ? 'md-num-rose' : 'md-num-muted'}">${fmt(aw.ready)}</td>
                  </tr>
                `).join('')}
                <tr class="md-tr-total">
                  <td>รวมผลคะแนนเบื้องต้น (5 ประเภทรางวัล)</td>
                  <td class="num tabular">${fmt(t.qualified)}</td>
                  <td class="num tabular">${fmt(t.evaluated)}</td>
                  <td class="num tabular">${st.overallAvgJudges.toFixed(1)} / ${TOTAL_COMMITTEE_COUNT} ท่าน</td>
                  <td class="num tabular">${fmt(t.passed)}</td>
                  <td class="num tabular">${fmt(t.failed)}</td>
                  <td class="num tabular">${fmt(evalRem)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="md-grid-2">
            <div class="md-glass md-glass-amber">
              <div class="md-card-title">
                <span>เหตุผลที่ยังไม่สรุปผลสิ้นสุดในขณะนี้</span>
                <span class="md-chip md-chip-amber tabular">เหลืออีก ${fmt(st.remainingCommitteeCount)} ท่าน</span>
              </div>
              <p class="md-glass-copy">
                • องค์ประกอบคณะกรรมการมีทั้งหมด <strong>${TOTAL_COMMITTEE_COUNT} ท่าน</strong> ปัจจุบันลงคะแนนในระบบแล้ว <strong>${fmt(st.distinctEvaluatorsCount)} ท่าน</strong> (เฉลี่ย ${st.overallAvgJudges.toFixed(1)} ท่าน/ราย) โดยระบบเชื่อมต่อและคำนวณ <strong>ค่าเฉลี่ยรวมแบบเรียลไทม์</strong> จากกรรมการทุกท่านที่ลงคะแนน<br>
                ${st.psBorderlineCount > 0
                  ? `• กลุ่ม <strong>รางวัลอุบลคุรุคุณากรเพชรเสมา</strong> ที่เฉลี่ยเบื้องต้น <strong>${psRangeText}%</strong> (${fmt(st.psBorderlineCount)} ราย) หากกรรมการท่านอื่นลงคะแนนเพิ่ม คะแนนเฉลี่ยสามารถปรับขึ้นผ่านเกณฑ์ <strong>≥ 95%</strong> และได้รับรางวัลเพชรเสมาได้ทันที`
                  : `• ณ ขณะนี้ผู้ผ่านคุณสมบัติที่มีคะแนนแล้วทั้ง <strong>${fmt(t.evaluated)} ราย</strong> มีคะแนนเฉลี่ยเบื้องต้นผ่านเกณฑ์ <strong>≥ 95%</strong> ครบทุกราย (ต่ำกว่าเกณฑ์ <strong>0 ราย</strong>) คงเหลือรอคะแนนจากกรรมการท่านอื่นเพิ่มเติมให้ครบตามมติที่ประชุม`}
              </p>
            </div>
            <div class="md-glass md-glass-gold">
              <div class="md-card-title">
                <span>เสนอที่ประชุมกำหนดแนวทางสรุปคะแนน</span>
                <span class="md-chip md-chip-gold">ขอมติที่ประชุม</span>
              </div>
              <p class="md-glass-copy">
                • <strong>แนวทางที่ 1 (ลงคะแนนเพิ่มเติมวันนี้):</strong> เปิดให้กรรมการที่ยังไม่ได้ลงคะแนนเข้าระบบประเมินเพิ่มเติมภายในเวลาที่ที่ประชุมกำหนด (เช่น <strong>28 ธ.ค. 2569 เวลา 16.00 น.</strong>) แล้วสรุปค่าเฉลี่ยรวมทุกท่านก่อนล็อกระบบ<br>
                • <strong>แนวทางที่ 2 (วินิจฉัยร่วมกันในที่ประชุม):</strong> พิจารณาผลคะแนนร่วมกันบนจอประชุมและลงมติรับรองผลตามเสียงข้างมาก เพื่อเสนอประกาศผลทัน <strong>วันอังคารที่ 29 ธ.ค. 2569</strong>
              </p>
            </div>
          </div>
        </div>
        ${slideFooter(`<strong>ระเบียบวาระที่ 4 (ตอนที่ 2)</strong> • ข้อมูลคะแนนกรรมการ ณ ${esc(st.asOfText)} (เชื่อมข้อมูลเรียลไทม์อัตโนมัติทุก 30 วินาที)`, 8, totalPages)}
      </section>
      `,

      // ====== สไลด์ 9 : สรุปมติที่ประชุม & วาระที่ 5 เรื่องอื่น ๆ ======
      `
      <section class="md-slide" data-md-slide="8" data-md-label="มติที่ประชุมและวาระ 5">
        ${slideHeader('สรุปมติ & วาระที่ 5', 'สรุปมติที่ประชุม (วาระที่ 4) และ ระเบียบวาระที่ 5 เรื่องอื่น ๆ (ถ้ามี)', 'คลิกที่แต่ละข้อเพื่อบันทึกสถานะ “มติเห็นชอบ” บนหน้าจอระหว่างการประชุม Zoom ได้ทันที')}
        <div class="md-body" style="justify-content:space-between; gap:10px;">
          <div class="md-res-list">
            <div class="md-res-row" data-md-res="1">
              <div class="md-res-num">มติ 1</div>
              <div class="md-res-copy">
                <h4>รับทราบรายงานสรุปจำนวนผู้สมัครทั้ง 5 ประเภทรางวัล (กระทบยอด ${fmt(t.total)} ราย)</h4>
                <p>ผ่านคุณสมบัติ ${fmt(t.qualified)} + ขอเอกสารเพิ่มเติม ${fmt(t.supp)} + รอตรวจสอบ ${fmt(t.pending)} + ไม่ผ่านคุณสมบัติ ${fmt(t.disq)} = ${fmt(reconSum)} ราย (ตรวจสอบยอดตรง 100.00%)</p>
              </div>
              <div class="md-res-check">${checkSvg(false)}<span>รอลงมติ</span></div>
            </div>

            <div class="md-res-row" data-md-res="2">
              <div class="md-res-num">มติ 2</div>
              <div class="md-res-copy">
                <h4>อนุมัติแนวทางวินิจฉัยกลุ่มขอเอกสารเพิ่มเติม (${fmt(t.supp)} ราย) และผลการพิจารณารายกรณีกลุ่มรอตรวจ (${fmt(t.pending)} ราย)</h4>
                <p>ขาดเอกสารหลัก = ไม่ผ่านคุณสมบัติ • เอกสารหลักครบขาดเฉพาะหลักฐานประกอบ = ประเมินตามหลักฐานที่มีในระบบ โดยถือมติคณะกรรมการเป็นที่สุด</p>
              </div>
              <div class="md-res-check">${checkSvg(false)}<span>รอลงมติ</span></div>
            </div>

            <div class="md-res-row" data-md-res="3">
              <div class="md-res-num">มติ 3</div>
              <div class="md-res-copy">
                <h4>กำหนดกรอบเวลาปิดรับคะแนนคณะกรรมการทั้ง ${TOTAL_COMMITTEE_COUNT} ท่าน และแนวทางรับรองผลประกาศรายชื่อ (29 ธ.ค. 2569)</h4>
                <p>เปิดให้กรรมการลงคะแนนเพิ่มเติมให้ครบตามมติที่ประชุม แล้วคำนวณค่าเฉลี่ยรวมและรับรองสิทธิ์โอนรับรางวัลราชธานี ก่อนเสนอศึกษาธิการจังหวัดลงนามประกาศผล</p>
              </div>
              <div class="md-res-check">${checkSvg(false)}<span>รอลงมติ</span></div>
            </div>
          </div>

          <div class="md-glass" style="padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:16px;">
            <div style="flex:1;">
              <div style="font-size:14.5px; font-weight:700; color:#FDE68A; margin-bottom:5px;">ระเบียบวาระที่ 5 : เรื่องอื่น ๆ (ถ้ามี)</div>
              <input type="text" id="mdAgenda5Note" class="md-note-input" placeholder="บันทึกประเด็นเพิ่มเติมในวาระที่ 5 (เช่น กำหนดเวลาปิดรับคะแนนกรรมการ หรือการเตรียมพิธีมอบรางวัล 16 ม.ค. 2570)...">
            </div>
            <div style="width:210px; flex-shrink:0;">
              <div style="font-size:13px; font-weight:700; color:#FDE68A; margin-bottom:5px;">เลิกประชุมเวลา</div>
              <div style="display:flex; align-items:center; gap:6px;">
                <input type="text" id="mdEndTime" class="md-note-input tabular" placeholder="เช่น 12.00" style="text-align:center;">
                <span style="font-weight:700; color:#FDE68A;">น.</span>
              </div>
            </div>
          </div>

          <div class="md-mandate" style="justify-content:space-between;">
            <div><strong>ขอขอบพระคุณคณะกรรมการประเมินรางวัลทุกท่าน</strong> • สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div>
            <div class="nowrap md-gold" style="font-weight:700;">พิธีมอบรางวัล : วันเสาร์ที่ 16 มกราคม 2570 ณ โรงแรมสุนีย์แกรนด์</div>
          </div>
        </div>
        ${slideFooter('<strong>ระเบียบวาระที่ 4 – 5</strong> • การประชุมคณะกรรมการประเมินรางวัลฯ ครั้งที่ 1/2569 (28 ธันวาคม 2569)', 9, totalPages)}
      </section>
      `
    ].join('');
  }

  function renderAdminMeetingDeckTab(host, portalData, onInspectApp, onLiveRefresh) {
    if (activeDeckCleanup) {
      activeDeckCleanup();
      activeDeckCleanup = null;
    }

    if (!portalData || portalData.user?.role !== 'admin') {
      host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</div></div>`;
      return;
    }

    let latestPortalData = portalData;
    const stats = computeLiveMeetingStats(latestPortalData);
    const totalPages = 9;
    const slidesHtml = buildSlidesMarkup(stats, totalPages);

    const slideNavLabels = [
      '1. หน้าปก',
      '2. วาระ 1–2',
      '3. วาระ 3.1 คณะกรรมการ',
      '4. วาระ 3.2 กำหนดการ',
      '5. วาระ 3.3 สรุป 5 รางวัล',
      '6. วาระ 3.4 กระทบยอด',
      '7. วาระ 4 เอกสารค้าง',
      '8. วาระ 4 ผลประเมินเบื้องต้น',
      '9. สรุปมติ & วาระ 5'
    ];

    host.innerHTML = `
      <div class="md-shell" id="meetingDeckShell">
        <div class="md-toolbar">
          <div class="md-toolbar-left">
            <span class="badge badge-gold">Admin Only • Zoom Ready</span>
            <strong style="color:var(--purple-950);">สไลด์ระเบียบวาระการประชุม ครั้งที่ 1/2569 (28 ธ.ค. 2569 เวลา 10.30 น.)</strong>
            <span class="md-live-pill tabular" id="mdLiveBadge">ข้อมูลจากฐานข้อมูล: ${fmt(stats.totals.total)} ราย • กรรมการลงคะแนน ${fmt(stats.distinctEvaluatorsCount)}/${TOTAL_COMMITTEE_COUNT} ท่าน</span>
          </div>
          <div class="md-toolbar-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="mdBtnSync" title="ดึงคะแนนกรรมการล่าสุดแบบเรียลไทม์">${U.icon('refresh', 14)} อัปเดตข้อมูล</button>
            <button type="button" class="btn btn-secondary btn-sm" id="mdBtnPrev">${U.icon('chevronLeft', 15)} ก่อนหน้า</button>
            <span class="md-counter tabular" id="mdCounter">1 / ${totalPages}</span>
            <button type="button" class="btn btn-secondary btn-sm" id="mdBtnNext">ถัดไป ${U.icon('chevronRight', 15)}</button>
            <button type="button" class="btn btn-gold btn-sm" id="mdBtnFullscreen">ฉายเต็มจอแชร์ Zoom (F)</button>
            <button type="button" class="btn btn-primary btn-sm" id="mdBtnPrint">พิมพ์ / บันทึก PDF</button>
          </div>
        </div>

        <nav class="md-pills" aria-label="เลือกสไลด์วาระการประชุม">
          ${slideNavLabels.map((lbl, i) => `
            <button type="button" class="md-pill" data-md-goto="${i}" ${i === 0 ? 'aria-current="true"' : ''}>${esc(lbl)}</button>
          `).join('')}
        </nav>

        <div class="md-viewport" id="mdViewport">
          <div class="md-stage" id="mdStage">
            ${slidesHtml}
          </div>
          <div class="md-fs-bar" id="mdFsBar" aria-label="แถบควบคุมระหว่างฉายเต็มจอ">
            <button type="button" class="md-fs-btn" id="mdFsPrev" aria-label="สไลด์ก่อนหน้า">← ก่อนหน้า</button>
            <span class="md-fs-counter tabular" id="mdFsCounter">สไลด์ 1 / ${totalPages}</span>
            <button type="button" class="md-fs-btn" id="mdFsNext" aria-label="สไลด์ถัดไป">ถัดไป →</button>
            <button type="button" class="md-fs-btn" id="mdFsSync" aria-label="อัปเดตคะแนนเรียลไทม์">อัปเดตข้อมูล</button>
            <button type="button" class="md-fs-btn exit" id="mdFsExit" aria-label="ออกจากโหมดเต็มจอ">ออก (Esc)</button>
          </div>
        </div>

        <p class="visually-hidden" id="mdLiveStatus" role="status" aria-live="polite"></p>
      </div>
    `;

    const shell = host.querySelector('#meetingDeckShell');
    const viewport = host.querySelector('#mdViewport');
    const stage = host.querySelector('#mdStage');
    const pills = Array.from(shell.querySelectorAll('.md-pill'));
    const counterEl = shell.querySelector('#mdCounter');
    const fsCounterEl = shell.querySelector('#mdFsCounter');
    const liveBadgeEl = shell.querySelector('#mdLiveBadge');
    const liveStatus = shell.querySelector('#mdLiveStatus');

    let slides = Array.from(stage.querySelectorAll('.md-slide'));
    let current = 0;
    let isZoomMode = false;
    let isSyncing = false;

    const bindSlideInteractive = () => {
      slides = Array.from(stage.querySelectorAll('.md-slide'));
      // คลิกติ๊กมติที่ประชุมบนสไลด์ 9 (SVG checkbox)
      stage.querySelectorAll('.md-res-row').forEach(row => {
        row.addEventListener('click', () => {
          const on = row.classList.toggle('approved');
          const chk = row.querySelector('.md-res-check');
          if (chk) chk.innerHTML = `${checkSvg(on)}<span>${on ? 'มติเห็นชอบ' : 'รอลงมติ'}</span>`;
        });
      });

      // ปุ่มเปิดดูข้อมูลเคสรอตรวจจริงบนสไลด์ 7
      stage.querySelectorAll('[data-md-inspect]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const code = btn.getAttribute('data-md-inspect');
          const found = (latestPortalData.applications || []).find(a => a.appCode === code);
          if (found && typeof onInspectApp === 'function') {
            if (isZoomMode) exitZoomMode();
            onInspectApp(found);
          }
        });
      });
    };

    const applyFreshDataInPlace = (freshData) => {
      if (!freshData || !Array.isArray(freshData.applications)) return;
      latestPortalData = freshData;
      // เก็บข้อความที่กำลังพิมพ์และสถานะติ๊กมติไว้ไม่ให้หายระหว่างอัปเดตเรียลไทม์
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.id === 'mdAgenda1Note' || activeEl.id === 'mdAgenda5Note' || activeEl.id === 'mdEndTime')) {
        return; // ไม่ขัดจังหวะขณะแอดมินกำลังพิมพ์บันทึกในที่ประชุม
      }
      const savedNote1 = stage.querySelector('#mdAgenda1Note')?.value || '';
      const savedNote5 = stage.querySelector('#mdAgenda5Note')?.value || '';
      const savedEndTime = stage.querySelector('#mdEndTime')?.value || '';
      const approvedIds = Array.from(stage.querySelectorAll('.md-res-row.approved')).map(r => r.getAttribute('data-md-res'));

      const freshStats = computeLiveMeetingStats(latestPortalData);
      stage.innerHTML = buildSlidesMarkup(freshStats, totalPages);
      bindSlideInteractive();

      const n1 = stage.querySelector('#mdAgenda1Note');
      if (n1 && savedNote1) n1.value = savedNote1;
      const n5 = stage.querySelector('#mdAgenda5Note');
      if (n5 && savedNote5) n5.value = savedNote5;
      const et = stage.querySelector('#mdEndTime');
      if (et && savedEndTime) et.value = savedEndTime;
      approvedIds.forEach(id => {
        const row = stage.querySelector(`.md-res-row[data-md-res="${id}"]`);
        if (row) {
          row.classList.add('approved');
          const chk = row.querySelector('.md-res-check');
          if (chk) chk.innerHTML = `${checkSvg(true)}<span>มติเห็นชอบ</span>`;
        }
      });

      goTo(current, false);
      if (liveBadgeEl) {
        liveBadgeEl.textContent = `ข้อมูลจากฐานข้อมูล: ${fmt(freshStats.totals.total)} ราย • กรรมการลงคะแนน ${fmt(freshStats.distinctEvaluatorsCount)}/${TOTAL_COMMITTEE_COUNT} ท่าน`;
      }
    };

    const triggerLiveSync = async (isManual = false) => {
      if (isSyncing || typeof onLiveRefresh !== 'function' || !document.body.contains(shell)) return;
      if (!isManual && document.hidden) return;
      isSyncing = true;
      const btn = shell.querySelector('#mdBtnSync');
      const fsBtn = shell.querySelector('#mdFsSync');
      if (isManual && btn) btn.disabled = true;
      if (isManual && fsBtn) fsBtn.textContent = 'กำลังอัปเดต...';
      try {
        const fresh = await onLiveRefresh();
        if (fresh) {
          applyFreshDataInPlace(fresh);
          if (isManual && window.App?.toast) {
            window.App.toast('อัปเดตข้อมูลคะแนนกรรมการล่าสุดบนสไลด์แล้ว', 'ok');
          }
        }
      } catch (e) {
        if (isManual && window.App?.toast) {
          window.App.toast('ไม่สามารถอัปเดตข้อมูลล่าสุดได้ในขณะนี้', 'err');
        }
      } finally {
        isSyncing = false;
        if (btn) btn.disabled = false;
        if (fsBtn) fsBtn.textContent = 'อัปเดตข้อมูล';
      }
    };

    const scaleStage = () => {
      const availW = isZoomMode ? window.innerWidth : Math.max(300, viewport.clientWidth - 20);
      const availH = isZoomMode ? window.innerHeight : Math.max(200, Math.round(availW * (720 / 1280)));
      const scale = Math.min(availW / 1280, availH / 720);
      stage.style.transform = `scale(${scale.toFixed(4)})`;
      if (!isZoomMode) {
        viewport.style.height = `${Math.round(720 * scale) + 20}px`;
      } else {
        viewport.style.height = '';
      }
    };

    const goTo = (idx, announce = true) => {
      current = Math.max(0, Math.min(slides.length - 1, idx));
      slides.forEach((s, i) => s.classList.toggle('is-active', i === current));
      pills.forEach((p, i) => {
        if (i === current) p.setAttribute('aria-current', 'true');
        else p.removeAttribute('aria-current');
      });
      counterEl.textContent = `${current + 1} / ${slides.length}`;
      fsCounterEl.textContent = `สไลด์ ${current + 1} / ${slides.length}`;
      if (announce && liveStatus) {
        const lbl = slides[current].getAttribute('data-md-label') || `สไลด์ที่ ${current + 1}`;
        liveStatus.textContent = `กำลังแสดง ${lbl} (${current + 1} จาก ${slides.length})`;
      }
    };

    const enterZoomMode = () => {
      isZoomMode = true;
      document.body.classList.add('md-zoom-presenting');
      shell.classList.add('is-presenting');
      scaleStage();
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };

    const exitZoomMode = () => {
      isZoomMode = false;
      document.body.classList.remove('md-zoom-presenting');
      shell.classList.remove('is-presenting');
      scaleStage();
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };

    const onPrint = () => {
      const wasPresenting = isZoomMode;
      if (wasPresenting) exitZoomMode();
      document.body.classList.add('md-printing');
      window.print();
      setTimeout(() => {
        document.body.classList.remove('md-printing');
        scaleStage();
      }, 400);
    };

    shell.querySelector('#mdBtnSync')?.addEventListener('click', () => triggerLiveSync(true));
    shell.querySelector('#mdFsSync')?.addEventListener('click', () => triggerLiveSync(true));
    shell.querySelector('#mdBtnPrev')?.addEventListener('click', () => goTo(current - 1));
    shell.querySelector('#mdBtnNext')?.addEventListener('click', () => goTo(current + 1));
    shell.querySelector('#mdFsPrev')?.addEventListener('click', () => goTo(current - 1));
    shell.querySelector('#mdFsNext')?.addEventListener('click', () => goTo(current + 1));
    shell.querySelector('#mdFsExit')?.addEventListener('click', exitZoomMode);
    shell.querySelector('#mdBtnFullscreen')?.addEventListener('click', enterZoomMode);
    shell.querySelector('#mdBtnPrint')?.addEventListener('click', onPrint);

    pills.forEach(p => {
      p.addEventListener('click', () => goTo(Number(p.getAttribute('data-md-goto') || 0)));
    });

    bindSlideInteractive();

    // ซิงค์ข้อมูลคะแนนกรรมการจากระบบจริงอัตโนมัติทุก 30 วินาที
    const livePollTimer = typeof onLiveRefresh === 'function'
      ? setInterval(() => triggerLiveSync(false), 30000)
      : null;

    const onKeyDown = (e) => {
      if (!document.body.contains(shell)) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goTo(current + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goTo(current - 1);
      } else if (e.key === ' ' && isZoomMode) {
        e.preventDefault();
        goTo(current + 1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (isZoomMode) exitZoomMode();
        else enterZoomMode();
      } else if (e.key === 'Escape' && isZoomMode) {
        e.preventDefault();
        exitZoomMode();
      }
    };

    const onFsChange = () => {
      if (!document.fullscreenElement && isZoomMode) {
        isZoomMode = false;
        document.body.classList.remove('md-zoom-presenting');
        shell.classList.remove('is-presenting');
      }
      scaleStage();
    };

    window.addEventListener('resize', scaleStage);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);

    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(scaleStage);
      ro.observe(viewport);
    }

    goTo(0, false);
    scaleStage();

    activeDeckCleanup = () => {
      if (livePollTimer) clearInterval(livePollTimer);
      document.body.classList.remove('md-zoom-presenting', 'md-printing');
      window.removeEventListener('resize', scaleStage);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
      if (ro) ro.disconnect();
    };
  }

  return {
    renderAdminMeetingDeckTab,
    computeLiveMeetingStats
  };
})();
