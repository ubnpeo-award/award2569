/**
 * โมดูลเสริมระดับผู้บริหาร (Executive Modules):
 * 1. แดชบอร์ดสรุปสถิติผู้สมัครแบบ Bento (ตามประกาศ ศธจ.อุบลราชธานี ทั้ง 5 รางวัล, 4 ประเภท, 10 กลุ่มสาระ, 16 สังกัด)
 *    พร้อมกราฟ SVG Donut / Horizontal Bar, ตารางเมทริกซ์ 16 สังกัด × 5 รางวัล, Export PNG (Retina 2x Canvas) และพิมพ์ PDF (A4)
 * 2. การ์ดสรุปผลการพิจารณาฯ ดีไซน์ Glassmorphism Profile Card Detail (2 คอลัมน์จัดชิดเสมอกันทุกฟิลด์ + คะแนนรายข้อเรียงคนละบรรทัด)
 *    ใช้ร่วมกันทั้งหน้า Admin Modal, พิมพ์ A4 (แอดมิน/ผู้สมัคร), บันทึก PNG และหน้าตรวจสอบสถานะของผู้สมัคร
 */
(function () {
  'use strict';

  const D = window.AWARD_DATA;
  const U = window.Utils;
  const esc = (s) => U.escapeHtml(s);

  // จานสีอัญมณีที่สอดคล้องกับธีมสีม่วงดอกกล้วยไม้-ทองของเว็บไซต์ (Contrast สูง แยกความต่างชัด)
  const AWARD_COLORS = {
    PS: '#3B0F8C', // ม่วงเพชรเสมาเข้ม
    RT: '#C8941A', // ทองราชธานี
    KN: '#7C3AED', // ม่วงอเมทิสต์
    PC: '#0F766E', // เขียวมรกต-หยก
    JR: '#BE185D'  // ม่วงกุหลาบ-พลัม
  };

  const PTYPE_COLORS = {
    'ประเภทผู้บริหาร': '#3B0F8C',
    'ประเภทครู': '#7C3AED',
    'ประเภทบุคลากร': '#C8941A',
    'ประเภทศึกษานิเทศก์': '#0F766E',
    'อื่นๆ / ไม่ระบุ': '#64748B'
  };

  const TEACHER_SUBJECT_GROUPS = [
    '(1) ระดับปฐมวัย',
    '(2) ภาษาไทย',
    '(3) คณิตศาสตร์',
    '(4) วิทยาศาสตร์และเทคโนโลยี',
    '(5) สังคมศึกษา ศาสนา และวัฒนธรรม',
    '(6) ศิลปศึกษา',
    '(7) สุขศึกษาและพลศึกษา',
    '(8) การงานอาชีพ',
    '(9) ภาษาต่างประเทศ',
    '(10) กิจกรรมพัฒนาผู้เรียน'
  ];

  // ==========================================================================
  // ตัวช่วยแยกคะแนนรายข้อ (เรียงข้อคนละบรรทัดตามแนบท้ายประกาศ 1–3)
  // ==========================================================================
  function getDomainScoreRows(ev, awardCode) {
    const code = String(awardCode || ev.awardCode || '').toUpperCase();
    let ds = {};
    try {
      const raw = ev.domainScoresJson !== undefined ? ev.domainScoresJson : ev.domainScores;
      ds = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    } catch (e) {
      ds = {};
    }

    if (ev.evalMode === 'passfail' || code === 'JR') {
      return [
        {
          code: 'ข้อ 3.1–3.2',
          label: 'การครองตนปลอดอบายมุข และการเป็นแบบอย่างขยายผล (ตามหนังสือรับรองหน้า 13)',
          score: null,
          max: null,
          passFailText: ev.decision || 'รอพิจารณา'
        }
      ];
    }

    if (code === 'PC') {
      return [
        { code: 'ข้อ 4.1', label: 'การสร้างการเปลี่ยนแปลงในชีวิตผู้เรียน', score: ds.d1 !== undefined && ds.d1 !== '' ? Number(ds.d1) : null, max: 50 },
        { code: 'ข้อ 4.2', label: 'การมีคุณูปการต่อการศึกษาและความทุ่มเทเสียสละ', score: ds.d2 !== undefined && ds.d2 !== '' ? Number(ds.d2) : null, max: 50 }
      ];
    }

    // แนบท้ายประกาศ 1 (PS, RT, KN) — 4 ด้านหลัก 5.1–5.4
    return [
      { code: 'ข้อ 5.1', label: 'ด้านความรู้ความสามารถและประสบการณ์', score: ds.d1 !== undefined && ds.d1 !== '' ? Number(ds.d1) : null, max: 25 },
      { code: 'ข้อ 5.2', label: 'ด้านการครองตน (คุณธรรม จรรยาบรรณ จิตวิญญาณ)', score: ds.d2 !== undefined && ds.d2 !== '' ? Number(ds.d2) : null, max: 25 },
      { code: 'ข้อ 5.3', label: 'ด้านการครองคน (คุณลักษณะที่ดีต่อผู้อื่นและสังคม)', score: ds.d3 !== undefined && ds.d3 !== '' ? Number(ds.d3) : null, max: 25 },
      { code: 'ข้อ 5.4', label: 'ด้านการครองงาน (การปฏิบัติงาน)', score: ds.d4 !== undefined && ds.d4 !== '' ? Number(ds.d4) : null, max: 25 }
    ];
  }

  function renderDomainLinesCompactHtml(ev, awardCode) {
    const rows = getDomainScoreRows(ev, awardCode);
    return `
      <div class="gp-domain-stack">
        ${rows.map(r => {
          if (r.passFailText) {
            return `
              <div class="gp-domain-line">
                <span class="gp-dl-code">${esc(r.code)}</span>
                <span class="gp-dl-name">${esc(r.label)}</span>
                <span class="gp-dl-score tabular">${esc(r.passFailText)}</span>
              </div>
            `;
          }
          const hasNum = r.score !== null && !isNaN(r.score);
          const pct = hasNum && r.max ? Math.min(100, Math.round((r.score / r.max) * 100)) : 0;
          return `
            <div class="gp-domain-line">
              <span class="gp-dl-code">${esc(r.code)}</span>
              <span class="gp-dl-name">${esc(r.label)}</span>
              <span class="gp-dl-bar-wrap" aria-hidden="true"><span class="gp-dl-bar-fill" style="width:${pct}%;"></span></span>
              <span class="gp-dl-score tabular">${hasNum ? `${r.score} / ${r.max}` : `- / ${r.max}`}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // ==========================================================================
  // PART 1: คำนวณสถิติผู้สมัครแบบรอบด้านตามประกาศ (16 สังกัด / 5 รางวัล / 4 ประเภท / 10 กลุ่มสาระ)
  // ==========================================================================
  function normalizeAgencyName(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'อื่นๆ / ไม่ระบุสังกัด';
    const exact = D.AGENCIES.find(ag => ag === s);
    if (exact) return exact;
    const lowered = s.toLowerCase();
    const partial = D.AGENCIES.find(ag => ag.toLowerCase() === lowered);
    return partial || s;
  }

  function normalizePersonnelType(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'อื่นๆ / ไม่ระบุ';
    if (s.includes('ผู้บริหาร')) return 'ประเภทผู้บริหาร';
    if (s.includes('ศึกษานิเทศก์')) return 'ประเภทศึกษานิเทศก์';
    if (s.includes('ครู')) return 'ประเภทครู';
    if (s.includes('บุคลากร')) return 'ประเภทบุคลากร';
    return 'อื่นๆ / ไม่ระบุ';
  }

  function normalizeSubjectGroup(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'ไม่ระบุกลุ่มสาระ';
    if (s.includes('ปฐมวัย')) return '(1) ระดับปฐมวัย';
    if (s.includes('ภาษาไทย')) return '(2) ภาษาไทย';
    if (s.includes('คณิตศาสตร์')) return '(3) คณิตศาสตร์';
    if (s.includes('วิทยาศาสตร์')) return '(4) วิทยาศาสตร์และเทคโนโลยี';
    if (s.includes('สังคมศึกษา')) return '(5) สังคมศึกษา ศาสนา และวัฒนธรรม';
    if (s.includes('ศิลป')) return '(6) ศิลปศึกษา';
    if (s.includes('พลศึกษา') || s.includes('สุขศึกษา')) return '(7) สุขศึกษาและพลศึกษา';
    if (s.includes('การงานอาชีพ')) return '(8) การงานอาชีพ';
    if (s.includes('ภาษาต่างประเทศ')) return '(9) ภาษาต่างประเทศ';
    if (s.includes('กิจกรรมพัฒนาผู้เรียน')) return '(10) กิจกรรมพัฒนาผู้เรียน';
    if (s.includes('ครูผู้สอนในสถานศึกษา')) return 'อื่นๆ / ครูที่เสนอชื่อ (ปูชนียกร)';
    return s;
  }

  function parseServiceYears(app) {
    const y = Number(app.serviceYears);
    if (!isNaN(y) && app.serviceYears !== '' && app.serviceYears !== null && app.serviceYears !== undefined) {
      const m = Number(app.serviceMonths || 0);
      return y + (isNaN(m) ? 0 : m / 12);
    }
    if (app.startDate) {
      const dur = U.calcServiceDuration(app.startDate);
      if (dur && !dur.invalid) return dur.years + dur.months / 12;
    }
    const mTxt = String(app.serviceText || '').match(/(\d+)\s*ปี/);
    if (mTxt) return Number(mTxt[1]);
    return null;
  }

  function computeApplicantAnalytics(applications, scope = 'all') {
    const base = (applications || []).filter(a => a.status !== 'ยกเลิก');
    const list = base.filter(a => {
      if (scope === 'qualified') {
        return ['ผ่านคุณสมบัติ-รอคัดเลือก', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก'].includes(a.status);
      }
      if (scope === 'passed') {
        return a.status === 'ผ่านการคัดเลือก';
      }
      return true;
    });

    const total = list.length;

    // 1. สถานะการตรวจสอบและประเมิน
    let statusPending = 0, statusSupp = 0, statusReady = 0, statusPassed = 0, statusFailed = 0, statusDisq = 0;
    let evalHasScore = 0, fallbackCount = 0, publishedCount = 0;
    let activeGovCount = 0, retiredCount = 0;
    let yearsSum = 0, yearsValidCount = 0, yearsMax = 0;
    let tenureGe20 = 0, tenure10to19 = 0, tenureLt10 = 0, tenureUnknown = 0;

    // 2. แยกตาม 5 ประเภทรางวัล
    const byAwardMap = {};
    D.AWARDS.forEach(aw => {
      byAwardMap[aw.code] = {
        code: aw.code,
        name: aw.name,
        annex: aw.annex,
        color: AWARD_COLORS[aw.code] || '#4C1D95',
        count: 0,
        pending: 0,
        supp: 0,
        ready: 0,
        passed: 0,
        failed: 0,
        disq: 0,
        evaluated: 0,
        byPType: {
          'ประเภทผู้บริหาร': 0,
          'ประเภทครู': 0,
          'ประเภทบุคลากร': 0,
          'ประเภทศึกษานิเทศก์': 0,
          'อื่นๆ / ไม่ระบุ': 0
        }
      };
    });

    // 3. แยกตาม 4 ประเภทบุคลากร
    const pTypesOrder = ['ประเภทผู้บริหาร', 'ประเภทครู', 'ประเภทบุคลากร', 'ประเภทศึกษานิเทศก์'];
    const byPTypeMap = {};
    pTypesOrder.forEach(pt => {
      byPTypeMap[pt] = { label: pt, color: PTYPE_COLORS[pt], count: 0 };
    });
    byPTypeMap['อื่นๆ / ไม่ระบุ'] = { label: 'อื่นๆ / ไม่ระบุ', color: PTYPE_COLORS['อื่นๆ / ไม่ระบุ'], count: 0 };

    // 4. แยกกลุ่มสาระ (สำหรับประเภทครู 10 กลุ่มตามประกาศข้อ 4.2)
    const bySubjectMap = {};
    TEACHER_SUBJECT_GROUPS.forEach(sg => {
      bySubjectMap[sg] = { label: sg, count: 0 };
    });

    // 5. แยกตาม 16 สังกัด (พร้อม Matrix 5 รางวัล)
    const byAgencyMap = {};
    D.AGENCIES.forEach((ag, idx) => {
      byAgencyMap[ag] = {
        order: idx + 1,
        agency: ag,
        shortLabel: ag
          .replace('สำนักงานคณะกรรมการส่งเสริมการศึกษาเอกชน (โรงเรียนเอกชนในจังหวัดอุบลราชธานี)', 'สช. (โรงเรียนเอกชน จ.อุบลฯ)')
          .replace('องค์กรปกครองส่วนท้องถิ่น รวมถึงโรงเรียนในสังกัด อปท. ในจังหวัดอุบลราชธานี', 'อปท. และโรงเรียนสังกัด อปท.')
          .replace('สำนักงานส่งเสริมการเรียนรู้ประจำจังหวัดอุบลราชธานี', 'สกร. ประจำจังหวัดอุบลราชธานี')
          .replace('สำนักงานคณะกรรมการการอาชีวศึกษา', 'อาชีวศึกษา (สอศ.)')
          .replace('สำนักงานพระพุทธศาสนาจังหวัดอุบลราชธานี', 'สำนักงานพระพุทธศาสนา จ.อุบลฯ')
          .replace('โรงเรียนสาธิตมหาวิทยาลัยราชภัฏอุบลราชธานี', 'ร.ร.สาธิต มรภ.อุบลราชธานี')
          .replace('สำนักงานศึกษาธิการจังหวัดอุบลราชธานี', 'ศธจ.อุบลราชธานี'),
        total: 0,
        PS: 0, RT: 0, KN: 0, PC: 0, JR: 0,
        passed: 0
      };
    });

    list.forEach(a => {
      const st = a.status || '';
      if (st === 'รอเจ้าหน้าที่ตรวจสอบ') statusPending++;
      else if (st === 'ขอเอกสารเพิ่มเติม') statusSupp++;
      else if (st === 'ผ่านคุณสมบัติ-รอคัดเลือก') statusReady++;
      else if (st === 'ผ่านการคัดเลือก') statusPassed++;
      else if (st === 'ไม่ผ่านการคัดเลือก') statusFailed++;
      else if (st === 'ไม่ผ่านคุณสมบัติ') statusDisq++;

      const isEvaluatedOrDecided = Number(a.evalCount || 0) > 0 || st === 'ผ่านการคัดเลือก' || st === 'ไม่ผ่านการคัดเลือก';
      if (isEvaluatedOrDecided) evalHasScore++;
      if (String(a.psFallbackEligible).toUpperCase() === 'TRUE') fallbackCount++;
      if (String(a.published).toUpperCase() === 'TRUE') publishedCount++;

      const ns = String(a.nomineeStatus || '');
      const isRetired = ns.includes('เกษียณ');
      if (isRetired) {
        retiredCount++;
      } else {
        activeGovCount++;
        const yrs = parseServiceYears(a);
        if (yrs !== null && yrs >= 0 && yrs <= 70) {
          yearsSum += yrs;
          yearsValidCount++;
          if (yrs > yearsMax) yearsMax = yrs;
          if (yrs >= 20) tenureGe20++;
          else if (yrs >= 10) tenure10to19++;
          else tenureLt10++;
        } else {
          tenureUnknown++;
        }
      }

      const awCode = String(a.awardCode || '').toUpperCase();
      const pt = normalizePersonnelType(a.personnelType);
      if (byPTypeMap[pt]) byPTypeMap[pt].count++;

      const awBucket = byAwardMap[awCode];
      if (awBucket) {
        awBucket.count++;
        if (st === 'รอเจ้าหน้าที่ตรวจสอบ') awBucket.pending++;
        else if (st === 'ขอเอกสารเพิ่มเติม') awBucket.supp++;
        else if (st === 'ผ่านคุณสมบัติ-รอคัดเลือก') awBucket.ready++;
        else if (st === 'ผ่านการคัดเลือก') awBucket.passed++;
        else if (st === 'ไม่ผ่านการคัดเลือก') awBucket.failed++;
        else if (st === 'ไม่ผ่านคุณสมบัติ') awBucket.disq++;
        if (isEvaluatedOrDecided) awBucket.evaluated++;
        if (awBucket.byPType[pt] !== undefined) awBucket.byPType[pt]++;
      }

      if (pt === 'ประเภทครู') {
        const sg = normalizeSubjectGroup(a.subCategory);
        if (!bySubjectMap[sg]) bySubjectMap[sg] = { label: sg, count: 0 };
        bySubjectMap[sg].count++;
      }

      const agName = normalizeAgencyName(a.agency);
      if (!byAgencyMap[agName]) {
        byAgencyMap[agName] = {
          order: 99,
          agency: agName,
          shortLabel: agName,
          total: 0,
          PS: 0, RT: 0, KN: 0, PC: 0, JR: 0,
          passed: 0
        };
      }
      const agRow = byAgencyMap[agName];
      agRow.total++;
      if (agRow[awCode] !== undefined) agRow[awCode]++;
      if (st === 'ผ่านการคัดเลือก') agRow.passed++;
    });

    const byAward = D.AWARDS.map(aw => byAwardMap[aw.code]);
    const byPType = pTypesOrder.map(pt => byPTypeMap[pt]);
    if (byPTypeMap['อื่นๆ / ไม่ระบุ'].count > 0) byPType.push(byPTypeMap['อื่นๆ / ไม่ระบุ']);

    const bySubject = Object.values(bySubjectMap)
      .filter(s => s.count > 0 || TEACHER_SUBJECT_GROUPS.includes(s.label))
      .sort((a, b) => b.count - a.count);

    const byAgencyRanked = Object.values(byAgencyMap).sort((a, b) => (b.total - a.total) || (a.order - b.order));
    const byAgencyOfficial = Object.values(byAgencyMap).sort((a, b) => a.order - b.order);

    const reviewedCount = total - statusPending;
    const reviewedPct = total > 0 ? Math.round((reviewedCount / total) * 1000) / 10 : 0;
    const qualifiedTotal = statusReady + statusPassed + statusFailed;
    const avgYears = yearsValidCount > 0 ? (yearsSum / yearsValidCount) : 0;

    return {
      scope,
      total,
      allActiveTotal: base.length,
      statusPending,
      statusSupp,
      statusReady,
      statusPassed,
      statusFailed,
      statusDisq,
      reviewedCount,
      reviewedPct,
      qualifiedTotal,
      evalHasScore,
      fallbackCount,
      publishedCount,
      activeGovCount,
      retiredCount,
      avgYears,
      yearsMax,
      tenureGe20,
      tenure10to19,
      tenureLt10,
      tenureUnknown,
      byAward,
      byPType,
      bySubject,
      teacherTotal: byPTypeMap['ประเภทครู'].count,
      byAgencyRanked,
      byAgencyOfficial
    };
  }

  // ==========================================================================
  // คำนวณมุมส่วนโค้งแบบหัวท้ายมน (Rounded Pill Caps) พร้อมระยะห่างสม่ำเสมอไม่ทับกัน
  // ==========================================================================
  function computeRoundedDonutSlots(nonZeroSegs, circ, strokeW, visualGap) {
    const k = nonZeroSegs.length;
    if (k === 0) return [];
    const total = nonZeroSegs.reduce((s, d) => s + Number(d.value || 0), 0);
    if (k === 1) {
      return [{ seg: nonZeroSegs[0], frac: 1, startArc: 0, segLen: circ, fullCircle: true }];
    }
    const gapArc = strokeW + visualGap;
    const usable = Math.max(k * 1.5, circ - k * gapArc);
    const minLen = 1.2;
    const raw = nonZeroSegs.map(seg => ({
      seg,
      frac: total > 0 ? seg.value / total : 0,
      len: Math.max(minLen, (seg.value / total) * usable)
    }));
    const rawSum = raw.reduce((s, r) => s + r.len, 0);
    if (rawSum > usable + 0.01) {
      const excess = rawSum - usable;
      const flexSum = raw.reduce((s, r) => s + Math.max(0, r.len - minLen), 0);
      if (flexSum > 0) {
        raw.forEach(r => {
          const flex = Math.max(0, r.len - minLen);
          r.len -= (flex / flexSum) * excess;
        });
      }
    }
    let cursor = 0;
    return raw.map(r => {
      const startArc = cursor + gapArc / 2;
      cursor += r.len + gapArc;
      return { seg: r.seg, frac: r.frac, startArc, segLen: r.len, fullCircle: false };
    });
  }

  // ==========================================================================
  // สร้างกราฟ SVG Donut ขอบหัวท้ายมน (Rounded Caps) คมชัดระดับเวกเตอร์
  // ==========================================================================
  function buildSvgDonut(segments, centerValue, centerLabel, size = 200) {
    const cx = size / 2;
    const cy = size / 2;
    const strokeW = Math.round(size * 0.115); // ~22-23px สัดส่วนโปร่งสวย
    const r = (size / 2) - strokeW / 2 - 8;
    const circ = 2 * Math.PI * r;
    const nonZero = segments.filter(s => Number(s.value || 0) > 0);
    const slots = computeRoundedDonutSlots(nonZero, circ, strokeW, 5.5);

    const arcs = slots.map(sl => {
      if (sl.fullCircle) {
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${sl.seg.color}" stroke-width="${strokeW}"><title>${esc(sl.seg.label)}: ${sl.seg.value.toLocaleString()} ราย (100%)</title></circle>`;
      }
      const offset = -sl.startArc;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${sl.seg.color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-dasharray="${sl.segLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(sl.seg.label)}: ${sl.seg.value.toLocaleString()} ราย (${(sl.frac * 100).toFixed(1)}%)</title></circle>`;
    }).join('');

    return `
      <svg class="bento-donut-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(centerLabel)} ${esc(centerValue)}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#EFEAF8" stroke-width="${strokeW}"/>
        ${arcs}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" dominant-baseline="central" font-family="Google Sans, Noto Sans Thai, sans-serif" font-size="27" font-weight="800" fill="#250B56">${esc(centerValue)}</text>
        <text x="${cx}" y="${cy + 20}" text-anchor="middle" dominant-baseline="central" font-family="Noto Sans Thai, sans-serif" font-size="12" font-weight="600" fill="#63557A">${esc(centerLabel)}</text>
      </svg>
    `;
  }

  // ==========================================================================
  // Render แท็บใหม่ "สรุปสถิติผู้สมัคร" (Executive Bento Dashboard)
  // ==========================================================================
  let currentAnalyticsScope = 'all';
  let currentAgencyView = 'bars'; // 'bars' | 'matrix'

  function renderApplicantAnalyticsTab(host, portalData) {
    const applications = portalData?.applications || [];
    const an = computeApplicantAnalytics(applications, currentAnalyticsScope);
    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';
    const maxAgency = Math.max(1, ...an.byAgencyRanked.map(x => x.total));
    const maxSubj = Math.max(1, ...an.bySubject.map(x => x.count));
    const nowStr = U.formatThaiDateTime(new Date().toISOString());

    const awardSegments = an.byAward.map(a => ({ label: a.name, value: a.count, color: a.color }));
    const pTypeSegments = an.byPType.map(p => ({ label: p.label, value: p.count, color: p.color }));

    host.innerHTML = `
      <div class="bento-analytics-shell">
        <!-- แถบหัวเรื่อง + ตัวกรอง + ปุ่ม Export PNG / PDF / CSV -->
        <div class="bento-topbar">
          <div class="bento-topbar-title">
            <h2>${U.icon('barChart', 21)} สรุปสถิติผู้สมัครคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569</h2>
            <p class="bento-topbar-sub">วิเคราะห์ข้อมูลแบบเรียลไทม์แยกตาม 5 ประเภทรางวัล • 4 ประเภทบุคลากร • 10 กลุ่มสาระฯ • 16 หน่วยงานทางการศึกษาในจังหวัดอุบลราชธานี • <span class="tabular">อัปเดต ${esc(nowStr)}</span></p>
          </div>
          <div class="bento-topbar-actions">
            <select id="anScopeSelect" class="bento-scope-select" aria-label="ขอบเขตข้อมูลสถิติ">
              <option value="all" ${currentAnalyticsScope === 'all' ? 'selected' : ''}>ผู้สมัครทั้งหมดในระบบ (${an.allActiveTotal.toLocaleString()} ราย)</option>
              <option value="qualified" ${currentAnalyticsScope === 'qualified' ? 'selected' : ''}>เฉพาะผู้ผ่านคุณสมบัติขึ้นไป</option>
              <option value="passed" ${currentAnalyticsScope === 'passed' ? 'selected' : ''}>เฉพาะผู้ผ่านการคัดเลือก</option>
            </select>
            <button type="button" class="btn btn-gold btn-sm" id="btnExportAnalyticsPng">${U.icon('image', 15)} บันทึกเป็นรูปภาพ (PNG)</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnPrintAnalyticsPdf">${U.icon('printer', 15)} พิมพ์สรุปรวม (PDF)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnPrintAllAgenciesPdf">${U.icon('fileText', 15)} พิมพ์เจาะลึกครบทุกสังกัด (PDF)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportAllAgenciesXlsx">${U.icon('download', 15)} Excel รายสังกัดละเอียด (.xlsx)</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnExportAnalyticsCsv">${U.icon('download', 15)} CSV สังกัด</button>
          </div>
        </div>

        <!-- Bento Row 1: 4 การ์ด KPI หลัก (อสมมาตร โดดเด่น แม่นยำ และไม่ฉีกคำไทย) -->
        <div class="bento-kpi-grid">
          <div class="bento-card bento-card-royal">
            <div class="bento-card-head-sm">
              <span><span class="tw">จำนวนผู้สมัคร</span><wbr><span class="tw">ตามขอบเขตที่เลือก</span></span>
              <span class="bento-chip-gold tabular">ตรวจแล้ว ${an.reviewedPct}%</span>
            </div>
            <div class="bento-big-num tabular">${an.total.toLocaleString()} <small>ราย</small></div>
            <div class="bento-mini-pills">
              <span class="tw">ผ่านคุณสมบัติฯ <strong class="tabular">${an.qualifiedTotal.toLocaleString()}</strong></span>
              <span class="tw">รอตรวจ <strong class="tabular">${an.statusPending.toLocaleString()}</strong></span>
              <span class="tw">ขอเพิ่มเอกสาร <strong class="tabular">${an.statusSupp.toLocaleString()}</strong></span>
              <span class="tw">ไม่ผ่านคุณสมบัติ <strong class="tabular">${an.statusDisq.toLocaleString()}</strong></span>
            </div>
          </div>

          <div class="bento-card">
            <div class="bento-card-head-sm">
              <span><span class="tw">ความคืบหน้าการประเมิน</span> <span class="tw">(คณะกรรมการ)</span></span>
              <span class="badge badge-purple tabular">${pct(an.evalHasScore, Math.max(1, an.qualifiedTotal))}%</span>
            </div>
            <div class="bento-mid-num tabular">${an.evalHasScore.toLocaleString()} <small>/ ${an.qualifiedTotal.toLocaleString()} ราย</small></div>
            <div class="bento-stat-rows">
              <div class="bento-stat-kv"><span><span class="tw">ผ่านการคัดเลือก</span> <span class="tw">(≥ 95% / จริยากร)</span></span><strong class="tabular" style="color:var(--ok-ink);">${an.statusPassed.toLocaleString()} ราย</strong></div>
              <div class="bento-stat-kv"><span><span class="tw">สิทธิ์โอนรับ</span><wbr><span class="tw">รางวัลอุบลคุรุคุณากรราชธานี</span></span><strong class="tabular" style="color:var(--warn-ink);">${an.fallbackCount.toLocaleString()} ราย</strong></div>
              <div class="bento-stat-kv"><span><span class="tw">ไม่ผ่านเกณฑ์คัดเลือก</span></span><strong class="tabular" style="color:var(--err-ink);">${an.statusFailed.toLocaleString()} ราย</strong></div>
            </div>
          </div>

          <div class="bento-card">
            <div class="bento-card-head-sm">
              <span><span class="tw">สถานภาพการปฏิบัติงาน</span> <span class="tw">(แนบท้าย 2)</span></span>
              <span class="badge badge-muted tw">ทุกประเภทรางวัล</span>
            </div>
            <div class="bento-split-pair">
              <div>
                <div class="bento-split-val tabular" style="color:var(--purple-900);">${an.activeGovCount.toLocaleString()}</div>
                <div class="bento-split-lbl"><span class="tw">ยังอยู่ในราชการ</span> <span class="tw tabular">(${pct(an.activeGovCount, an.total)}%)</span></div>
              </div>
              <div class="bento-split-divider"></div>
              <div>
                <div class="bento-split-val tabular" style="color:#9A6E0A;">${an.retiredCount.toLocaleString()}</div>
                <div class="bento-split-lbl"><span class="tw">เกษียณอายุแล้ว</span> <span class="tw tabular">(${pct(an.retiredCount, an.total)}%)</span></div>
              </div>
            </div>
            <div class="bento-dual-bar" aria-hidden="true">
              <div style="width:${pct(an.activeGovCount, an.total)}%; background:var(--purple-700);"></div>
              <div style="width:${pct(an.retiredCount, an.total)}%; background:#D4A628;"></div>
            </div>
          </div>

          <div class="bento-card">
            <div class="bento-card-head-sm">
              <span><span class="tw">อายุราชการ / อายุงาน</span> <span class="tw">ถึง 25 ธ.ค. 2569</span></span>
              <span class="badge badge-gold tabular tw">สูงสุด ${an.yearsMax.toFixed(0)} ปี</span>
            </div>
            <div class="bento-mid-num tabular">เฉลี่ย ${an.avgYears.toFixed(1)} <small>ปี</small></div>
            <div class="bento-stat-rows">
              <div class="bento-stat-kv"><span><span class="tw">20 ปีขึ้นไป</span> <span class="tw">(เกณฑ์เพชรเสมา)</span></span><strong class="tabular">${an.tenureGe20.toLocaleString()} ราย (${pct(an.tenureGe20, an.total)}%)</strong></div>
              <div class="bento-stat-kv"><span><span class="tw">10–19 ปี</span> <span class="tw">(เกณฑ์ราชธานี)</span></span><strong class="tabular">${an.tenure10to19.toLocaleString()} ราย (${pct(an.tenure10to19, an.total)}%)</strong></div>
              <div class="bento-stat-kv"><span><span class="tw">ต่ำกว่า 10 ปี</span>${an.tenureUnknown ? ` <span class="tw">/ ไม่ระบุ ${an.tenureUnknown}</span>` : ''}</span><strong class="tabular">${an.tenureLt10.toLocaleString()} ราย (${pct(an.tenureLt10, an.total)}%)</strong></div>
              ${an.retiredCount > 0 ? `<div class="bento-stat-kv" style="color:var(--ink-muted); font-size:0.78rem;"><span><span class="tw">เกษียณอายุแล้ว</span> <span class="tw">(ปูชนียกร • ไม่นับรวม)</span></span><strong class="tabular">${an.retiredCount.toLocaleString()} ราย (${pct(an.retiredCount, an.total)}%)</strong></div>` : ''}
            </div>
          </div>
        </div>

        <!-- Bento Row 2: โดนัท 5 ประเภทรางวัล + โดนัท 4 ประเภทบุคลากรพร้อมตารางไขว้ -->
        <div class="bento-charts-grid">
          <article class="bento-card bento-chart-card">
            <div class="bento-card-header">
              <h3>สัดส่วนผู้สมัครแยกตาม 5 ประเภทรางวัล</h3>
              <span class="bento-card-note">อ้างอิงประกาศฯ ข้อ 2 (ชื่อรางวัลเต็ม)</span>
            </div>
            <div class="bento-donut-layout">
              ${buildSvgDonut(awardSegments, an.total.toLocaleString(), 'ผู้สมัครรวม', 200)}
              <ul class="bento-legend-list">
                ${an.byAward.map(aw => `
                  <li>
                    <span class="bento-legend-dot" style="background:${aw.color};"></span>
                    <div class="bento-legend-info">
                      <div class="bento-legend-name">${esc(aw.name)}</div>
                      <div class="bento-legend-bar"><span style="width:${pct(aw.count, an.total)}%; background:${aw.color};"></span></div>
                    </div>
                    <div class="bento-legend-num tabular">
                      <strong>${aw.count.toLocaleString()}</strong>
                      <span>${pct(aw.count, an.total)}%</span>
                    </div>
                  </li>
                `).join('')}
              </ul>
            </div>
          </article>

          <article class="bento-card bento-chart-card">
            <div class="bento-card-header">
              <h3>สัดส่วนผู้สมัครแยกตาม 4 ประเภทบุคลากร</h3>
              <span class="bento-card-note">อ้างอิงแนบท้ายประกาศ 1 ข้อ 4</span>
            </div>
            <div class="bento-donut-layout">
              ${buildSvgDonut(pTypeSegments, an.total.toLocaleString(), 'จำแนก 4 ประเภท', 190)}
              <ul class="bento-legend-list">
                ${an.byPType.map(pt => `
                  <li>
                    <span class="bento-legend-dot" style="background:${pt.color};"></span>
                    <div class="bento-legend-info">
                      <div class="bento-legend-name">${esc(pt.label)}</div>
                      <div class="bento-legend-bar"><span style="width:${pct(pt.count, an.total)}%; background:${pt.color};"></span></div>
                    </div>
                    <div class="bento-legend-num tabular">
                      <strong>${pt.count.toLocaleString()}</strong>
                      <span>${pct(pt.count, an.total)}%</span>
                    </div>
                  </li>
                `).join('')}
              </ul>
            </div>
            <div class="bento-mini-crosstab">
              <table>
                <thead>
                  <tr>
                    <th>ประเภทรางวัล</th>
                    <th class="num">ผู้บริหาร</th>
                    <th class="num">ครู</th>
                    <th class="num">บุคลากร</th>
                    <th class="num">ศน.</th>
                    <th class="num">รวม</th>
                  </tr>
                </thead>
                <tbody>
                  ${an.byAward.map(aw => `
                    <tr>
                      <td><span class="bento-dot-inline" style="background:${aw.color};"></span>${esc(aw.name)}</td>
                      <td class="num tabular">${aw.byPType['ประเภทผู้บริหาร'].toLocaleString()}</td>
                      <td class="num tabular">${aw.byPType['ประเภทครู'].toLocaleString()}</td>
                      <td class="num tabular">${aw.byPType['ประเภทบุคลากร'].toLocaleString()}</td>
                      <td class="num tabular">${aw.byPType['ประเภทศึกษานิเทศก์'].toLocaleString()}</td>
                      <td class="num tabular"><strong>${aw.count.toLocaleString()}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <!-- Bento Row 3: กลุ่มสาระครู 10 กลุ่ม + แถบความคืบหน้าตรวจเอกสารและคัดเลือกแยกตามรางวัล -->
        <div class="bento-charts-grid">
          <article class="bento-card bento-chart-card">
            <div class="bento-card-header">
              <h3>ประเภทครู แยกตาม 10 กลุ่มสาระการเรียนรู้</h3>
              <span class="bento-card-note tabular">รวมประเภทครู ${an.teacherTotal.toLocaleString()} ราย (ประกาศข้อ 4.2)</span>
            </div>
            <div class="bento-hbar-list">
              ${an.bySubject.map((sg, idx) => {
                const w = Math.max(sg.count > 0 ? 4 : 0, Math.round((sg.count / maxSubj) * 100));
                return `
                  <div class="bento-hbar-row">
                    <div class="bento-hbar-meta">
                      <span class="bento-hbar-label">${esc(sg.label)}</span>
                      <span class="bento-hbar-val tabular"><strong>${sg.count.toLocaleString()}</strong> ราย (${pct(sg.count, an.teacherTotal)}%)</span>
                    </div>
                    <div class="bento-hbar-track">
                      <div class="bento-hbar-fill ${idx === 0 ? 'top' : ''}" style="width:${w}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </article>

          <article class="bento-card bento-chart-card">
            <div class="bento-card-header">
              <h3>สถานะการตรวจคุณสมบัติและคัดเลือก (แยกตามรางวัล)</h3>
              <span class="bento-card-note">ติดตามจุดคอขวดรายรางวัลแบบเรียลไทม์</span>
            </div>
            <div class="bento-pipeline-legend">
              <span><i style="background:#15803D;"></i> ผ่านคัดเลือก</span>
              <span><i style="background:#5B21B6;"></i> ผ่านคุณสมบัติ-รอคัดเลือก</span>
              <span><i style="background:#D97706;"></i> ขอเอกสารเพิ่ม</span>
              <span><i style="background:#94A3B8;"></i> รอเจ้าหน้าที่ตรวจ</span>
              <span><i style="background:#DC2626;"></i> ไม่ผ่าน</span>
            </div>
            <div class="bento-pipeline-list">
              ${an.byAward.map(aw => {
                const tot = Math.max(1, aw.count);
                const pPass = (aw.passed / tot) * 100;
                const pReady = (aw.ready / tot) * 100;
                const pSupp = (aw.supp / tot) * 100;
                const pPend = (aw.pending / tot) * 100;
                const pFail = ((aw.failed + aw.disq) / tot) * 100;
                return `
                  <div class="bento-pipe-item">
                    <div class="bento-pipe-top">
                      <strong>${esc(aw.name)}</strong>
                      <span class="tabular">รวม <strong>${aw.count.toLocaleString()}</strong> • ผ่านคุณสมบัติ ${ (aw.ready + aw.passed + aw.failed).toLocaleString() } • ประเมินแล้ว ${aw.evaluated.toLocaleString()}</span>
                    </div>
                    <div class="bento-stacked-bar">
                      ${pPass > 0 ? `<span style="width:${pPass.toFixed(1)}%; background:#15803D;" title="ผ่านคัดเลือก ${aw.passed}"></span>` : ''}
                      ${pReady > 0 ? `<span style="width:${pReady.toFixed(1)}%; background:#5B21B6;" title="ผ่านคุณสมบัติ-รอคัดเลือก ${aw.ready}"></span>` : ''}
                      ${pSupp > 0 ? `<span style="width:${pSupp.toFixed(1)}%; background:#D97706;" title="ขอเอกสารเพิ่มเติม ${aw.supp}"></span>` : ''}
                      ${pPend > 0 ? `<span style="width:${pPend.toFixed(1)}%; background:#94A3B8;" title="รอเจ้าหน้าที่ตรวจ ${aw.pending}"></span>` : ''}
                      ${pFail > 0 ? `<span style="width:${pFail.toFixed(1)}%; background:#DC2626;" title="ไม่ผ่าน ${aw.failed + aw.disq}"></span>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </article>
        </div>

        <!-- Bento Row 4: 16 สังกัดหน่วยงานทางการศึกษา (คลิกชื่อสังกัดเพื่อเจาะลึก 5 รางวัล × 4 ประเภท × 10 กลุ่มสาระฯ) -->
        <article class="bento-card bento-agencies-card">
          <div class="bento-card-header" style="margin-bottom:14px;">
            <div>
              <h3>จำนวนผู้สมัครแยกตาม 16 หน่วยงานทางการศึกษาในจังหวัดอุบลราชธานี</h3>
              <span class="bento-card-note">คลิกที่ชื่อสังกัดใดก็ได้เพื่อดูรายละเอียดเจาะลึก (5 ประเภทรางวัล × 4 ประเภทบุคลากร × 10 กลุ่มสาระการเรียนรู้)</span>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <select id="anAgencyQuickPick" class="bento-scope-select" style="min-width:220px;" aria-label="เลือกสังกัดเพื่อเจาะลึกสถิติ">
                <option value="">เลือกสังกัดเพื่อเจาะลึกรายละเอียด...</option>
                ${an.byAgencyRanked.filter(a => a.total > 0).map(ag => `
                  <option value="${esc(ag.agency)}">${esc(ag.shortLabel)} (${ag.total.toLocaleString()} ราย)</option>
                `).join('')}
              </select>
              <button type="button" class="btn btn-sm ${currentAgencyView === 'bars' ? 'btn-primary' : 'btn-secondary'}" data-ag-view="bars">${U.icon('barChart', 14)} กราฟแท่งจัดอันดับ</button>
              <button type="button" class="btn btn-sm ${currentAgencyView === 'matrix' ? 'btn-primary' : 'btn-secondary'}" data-ag-view="matrix">${U.icon('table', 14)} ตารางเมทริกซ์ 16 สังกัด × 5 รางวัล</button>
            </div>
          </div>

          ${currentAgencyView === 'bars' ? `
            <div class="bento-agency-bars">
              ${an.byAgencyRanked.map((ag, idx) => {
                const w = Math.max(ag.total > 0 ? 3 : 0, Math.round((ag.total / maxAgency) * 100));
                const clickable = ag.total > 0;
                return `
                  <button type="button" class="bento-ag-row ${clickable ? 'is-clickable' : ''}" ${clickable ? `data-ag-drill="${esc(ag.agency)}"` : 'disabled'} title="${clickable ? `คลิกเจาะลึกสถิติ ${esc(ag.agency)}` : esc(ag.agency)}">
                    <div class="bento-ag-rank tabular">${idx + 1}</div>
                    <div class="bento-ag-name">${esc(ag.shortLabel)}</div>
                    <div class="bento-ag-track">
                      <div class="bento-ag-bar ${idx < 3 ? 'top3' : ''}" style="width:${w}%;"></div>
                    </div>
                    <div class="bento-ag-count tabular"><strong>${ag.total.toLocaleString()}</strong> <small>(${pct(ag.total, an.total)}%)</small></div>
                    <span class="bento-ag-drill-tag">${clickable ? 'เจาะลึก →' : '-'}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="table-wrap bento-matrix-wrap" tabindex="0" role="region" aria-label="ตารางสรุปจำนวนผู้สมัครแยกตามสังกัดและประเภทรางวัล">
              <table class="data-table bento-matrix-table">
                <thead>
                  <tr>
                    <th style="width:48px; text-align:center;">ที่</th>
                    <th>สังกัดหน่วยงานทางการศึกษา (คลิกชื่อสังกัดเพื่อเจาะลึก)</th>
                    <th class="num">อุบลคุรุคุณากร<br>เพชรเสมา</th>
                    <th class="num">อุบลคุรุคุณากร<br>ราชธานี</th>
                    <th class="num">อุบลเสมา<br>คุณูปการ</th>
                    <th class="num">อุบลเสมา<br>ปูชนียกร</th>
                    <th class="num">อุบลเสมา<br>จริยากร</th>
                    <th class="num">รวมทั้งสิ้น</th>
                    <th class="num">ร้อยละ</th>
                    <th style="width:92px; text-align:center;">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  ${an.byAgencyOfficial.map((ag, idx) => `
                    <tr class="${ag.total > 0 ? 'bento-ag-tr-clickable' : ''}" ${ag.total > 0 ? `data-ag-drill="${esc(ag.agency)}"` : ''}>
                      <td class="num tabular">${idx + 1}</td>
                      <th>${esc(ag.agency)}</th>
                      <td class="num tabular">${ag.PS ? ag.PS.toLocaleString() : '<span style="color:#CBD5E1;">0</span>'}</td>
                      <td class="num tabular">${ag.RT ? ag.RT.toLocaleString() : '<span style="color:#CBD5E1;">0</span>'}</td>
                      <td class="num tabular">${ag.KN ? ag.KN.toLocaleString() : '<span style="color:#CBD5E1;">0</span>'}</td>
                      <td class="num tabular">${ag.PC ? ag.PC.toLocaleString() : '<span style="color:#CBD5E1;">0</span>'}</td>
                      <td class="num tabular">${ag.JR ? ag.JR.toLocaleString() : '<span style="color:#CBD5E1;">0</span>'}</td>
                      <td class="num tabular"><strong>${ag.total.toLocaleString()}</strong></td>
                      <td class="num tabular">${pct(ag.total, an.total)}%</td>
                      <td style="text-align:center;">${ag.total > 0 ? `<button type="button" class="bento-ag-mini-btn" data-ag-drill="${esc(ag.agency)}">เจาะลึก</button>` : '<span style="color:#CBD5E1;">-</span>'}</td>
                    </tr>
                  `).join('')}
                </tbody>
                <tfoot>
                  <tr class="bento-matrix-total">
                    <td colspan="2"><strong>รวมทั้งสิ้นทุกสังกัดในจังหวัดอุบลราชธานี</strong></td>
                    <td class="num tabular"><strong>${an.byAward[0].count.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${an.byAward[1].count.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${an.byAward[2].count.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${an.byAward[3].count.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${an.byAward[4].count.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${an.total.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>100.0%</strong></td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          `}
        </article>
      </div>
    `;

    host.querySelector('#anScopeSelect')?.addEventListener('change', (e) => {
      currentAnalyticsScope = e.target.value;
      renderApplicantAnalyticsTab(host, portalData);
    });
    host.querySelector('#anAgencyQuickPick')?.addEventListener('change', (e) => {
      const agName = e.target.value;
      if (agName) {
        openAgencyDeepDiveModal(applications, currentAnalyticsScope, agName);
        e.target.value = '';
      }
    });
    host.querySelectorAll('[data-ag-drill]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const agName = el.getAttribute('data-ag-drill');
        if (agName) openAgencyDeepDiveModal(applications, currentAnalyticsScope, agName);
      });
    });
    host.querySelectorAll('[data-ag-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        currentAgencyView = btn.getAttribute('data-ag-view');
        renderApplicantAnalyticsTab(host, portalData);
      });
    });
    host.querySelector('#btnExportAnalyticsPng')?.addEventListener('click', () => {
      openAnalyticsSnapshotPngModal(an);
    });
    host.querySelector('#btnPrintAnalyticsPdf')?.addEventListener('click', () => {
      printApplicantAnalyticsPdf(an);
    });
    host.querySelector('#btnPrintAllAgenciesPdf')?.addEventListener('click', () => {
      printAllAgenciesDeepDivePdf(applications, currentAnalyticsScope);
    });
    host.querySelector('#btnExportAllAgenciesXlsx')?.addEventListener('click', () => {
      exportAllAgenciesDetailedExcel(applications, currentAnalyticsScope);
    });
    host.querySelector('#btnExportAnalyticsCsv')?.addEventListener('click', () => {
      exportAgencyMatrixCsv(an);
    });
    U.enableAllTableDragPan(host);
  }

  // ==========================================================================
  // เจาะลึกสถิติรายสังกัด (5 รางวัล × 4 ประเภทบุคลากร × 10 กลุ่มสาระฯ + Top โรงเรียน)
  // ==========================================================================
  function getScopeLabelThai(scope) {
    if (scope === 'qualified') return 'เฉพาะผู้ผ่านคุณสมบัติขึ้นไป';
    if (scope === 'passed') return 'เฉพาะผู้ผ่านการคัดเลือก';
    return 'ผู้สมัครทั้งหมดในระบบ';
  }

  function filterAppsByScope(applications, scope) {
    const active = (applications || []).filter(a => a && a.status !== 'ยกเลิก');
    if (scope === 'qualified') {
      return active.filter(a => ['ผ่านคุณสมบัติ-รอคัดเลือก', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก'].includes(a.status));
    }
    if (scope === 'passed') {
      return active.filter(a => a.status === 'ผ่านการคัดเลือก');
    }
    return active;
  }

  function computeAgencyDeepDive(applications, scope, agencyName) {
    const scopedAll = filterAppsByScope(applications, scope);
    const targetAgency = normalizeAgencyName(agencyName);
    const rows = scopedAll.filter(a => normalizeAgencyName(a.agency) === targetAgency);

    const shortLabel = targetAgency
      .replace('สำนักงานคณะกรรมการส่งเสริมการศึกษาเอกชน (โรงเรียนเอกชนในจังหวัดอุบลราชธานี)', 'สช. (โรงเรียนเอกชน จ.อุบลฯ)')
      .replace('องค์กรปกครองส่วนท้องถิ่น รวมถึงโรงเรียนในสังกัด อปท. ในจังหวัดอุบลราชธานี', 'อปท. และโรงเรียนสังกัด อปท.')
      .replace('สำนักงานส่งเสริมการเรียนรู้ประจำจังหวัดอุบลราชธานี', 'สกร. ประจำจังหวัดอุบลราชธานี')
      .replace('สำนักงานคณะกรรมการการอาชีวศึกษา', 'อาชีวศึกษา (สอศ.)')
      .replace('สำนักงานพระพุทธศาสนาจังหวัดอุบลราชธานี', 'สำนักงานพระพุทธศาสนา จ.อุบลฯ')
      .replace('โรงเรียนสาธิตมหาวิทยาลัยราชภัฏอุบลราชธานี', 'ร.ร.สาธิต มรภ.อุบลราชธานี')
      .replace('สำนักงานศึกษาธิการจังหวัดอุบลราชธานี', 'ศธจ.อุบลราชธานี');

    const pTypesCore = ['ประเภทผู้บริหาร', 'ประเภทครู', 'ประเภทบุคลากร', 'ประเภทศึกษานิเทศก์'];
    let hasOtherPType = false;

    const awardMap = {};
    D.AWARDS.forEach(aw => {
      awardMap[aw.code] = {
        code: aw.code,
        name: aw.name,
        shortName: aw.shortName || aw.name,
        color: AWARD_COLORS[aw.code] || '#4C1D95',
        byPType: { 'ประเภทผู้บริหาร': 0, 'ประเภทครู': 0, 'ประเภทบุคลากร': 0, 'ประเภทศึกษานิเทศก์': 0, 'อื่นๆ / ไม่ระบุ': 0 },
        total: 0,
        qualified: 0,
        passed: 0,
        failed: 0,
        supp: 0,
        pending: 0
      };
    });

    const subjectMap = {};
    TEACHER_SUBJECT_GROUPS.forEach(sg => {
      subjectMap[sg] = { label: sg, PS: 0, RT: 0, KN: 0, PC: 0, JR: 0, total: 0 };
    });

    const schoolMap = new Map();
    let qualified = 0, passed = 0, failed = 0, ready = 0, supp = 0, pending = 0, disq = 0, fallback = 0;
    let activeGov = 0, retired = 0, teacherTotal = 0;

    rows.forEach(a => {
      const awCode = String(a.awardCode || '').toUpperCase();
      const st = String(a.status || '');
      const pt = normalizePersonnelType(a.personnelType);
      if (pt === 'อื่นๆ / ไม่ระบุ') hasOtherPType = true;

      if (st === 'ผ่านการคัดเลือก') { passed++; qualified++; }
      else if (st === 'ไม่ผ่านการคัดเลือก') { failed++; qualified++; }
      else if (st === 'ผ่านคุณสมบัติ-รอคัดเลือก') { ready++; qualified++; }
      else if (st === 'ขอเอกสารเพิ่มเติม') supp++;
      else if (st === 'ไม่ผ่านคุณสมบัติ') disq++;
      else pending++;

      if (String(a.psFallbackEligible).toUpperCase() === 'TRUE') fallback++;
      if (String(a.nomineeStatus || '').includes('เกษียณ')) retired++;
      else activeGov++;

      const awRow = awardMap[awCode];
      if (awRow) {
        awRow.total++;
        if (awRow.byPType[pt] !== undefined) awRow.byPType[pt]++;
        if (st === 'ผ่านการคัดเลือก') { awRow.passed++; awRow.qualified++; }
        else if (st === 'ไม่ผ่านการคัดเลือก') { awRow.failed++; awRow.qualified++; }
        else if (st === 'ผ่านคุณสมบัติ-รอคัดเลือก') awRow.qualified++;
        else if (st === 'ขอเอกสารเพิ่มเติม') awRow.supp++;
        else if (st !== 'ไม่ผ่านคุณสมบัติ') awRow.pending++;
      }

      if (pt === 'ประเภทครู') {
        teacherTotal++;
        const sg = normalizeSubjectGroup(a.subCategory);
        if (!subjectMap[sg]) {
          subjectMap[sg] = { label: sg, PS: 0, RT: 0, KN: 0, PC: 0, JR: 0, total: 0 };
        }
        subjectMap[sg].total++;
        if (subjectMap[sg][awCode] !== undefined) subjectMap[sg][awCode]++;
      }

      const schName = String(a.schoolOrOrg || 'ไม่ระบุสถานศึกษา/หน่วยงาน').trim() || 'ไม่ระบุสถานศึกษา/หน่วยงาน';
      if (!schoolMap.has(schName)) {
        schoolMap.set(schName, { school: schName, PS: 0, RT: 0, KN: 0, PC: 0, JR: 0, total: 0 });
      }
      const sr = schoolMap.get(schName);
      sr.total++;
      if (sr[awCode] !== undefined) sr[awCode]++;
    });

    const pTypes = hasOtherPType ? [...pTypesCore, 'อื่นๆ / ไม่ระบุ'] : pTypesCore;
    const awardByPType = D.AWARDS.map(aw => awardMap[aw.code]);
    const pTypeTotals = {};
    pTypes.forEach(pt => {
      pTypeTotals[pt] = awardByPType.reduce((s, r) => s + (r.byPType[pt] || 0), 0);
    });

    const subjectByAward = Object.values(subjectMap).filter(s => s.total > 0 || TEACHER_SUBJECT_GROUPS.includes(s.label));
    const subjectAwardTotals = {
      PS: subjectByAward.reduce((s, r) => s + r.PS, 0),
      RT: subjectByAward.reduce((s, r) => s + r.RT, 0),
      KN: subjectByAward.reduce((s, r) => s + r.KN, 0),
      PC: subjectByAward.reduce((s, r) => s + r.PC, 0),
      JR: subjectByAward.reduce((s, r) => s + r.JR, 0),
      total: teacherTotal
    };

    const topSchools = Array.from(schoolMap.values())
      .sort((a, b) => b.total - a.total || a.school.localeCompare(b.school, 'th'));

    return {
      agency: targetAgency,
      shortLabel,
      scope,
      scopeLabel: getScopeLabelThai(scope),
      provinceTotal: scopedAll.length,
      total: rows.length,
      sharePct: scopedAll.length > 0 ? ((rows.length / scopedAll.length) * 100).toFixed(1) : '0.0',
      qualified,
      passed,
      failed,
      ready,
      supp,
      pending,
      disq,
      fallback,
      activeGov,
      retired,
      teacherTotal,
      pTypes,
      awardByPType,
      pTypeTotals,
      subjectByAward,
      subjectAwardTotals,
      topSchools
    };
  }

  function openAgencyDeepDiveModal(applications, scope, agencyName) {
    const an = computeApplicantAnalytics(applications, scope);
    const dd = computeAgencyDeepDive(applications, scope, agencyName);
    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';
    const numCell = (n) => n ? n.toLocaleString() : '<span style="color:#CBD5E1;">0</span>';

    window.App.openModal(`
      <div class="modal-header">
        <div style="display:flex; flex-direction:column; gap:2px; min-width:0;">
          <h3 style="margin:0; display:flex; align-items:center; gap:8px;">${U.icon('barChart', 18)} เจาะลึกสถิติรายสังกัด: ${esc(dd.shortLabel)}</h3>
          <span style="font-size:0.82rem; color:var(--ink-muted);">${esc(dd.agency)} • ขอบเขต: ${esc(dd.scopeLabel)}</span>
        </div>
        <button type="button" class="modal-close" onclick="window.App.closeModal()" aria-label="ปิดหน้าต่าง">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body ag-dd-body">
        <div class="ag-dd-switcher">
          <label for="agDdSelect">สลับดูสังกัดอื่น:</label>
          <select id="agDdSelect" class="bento-scope-select" style="flex:1; max-width:440px;">
            ${an.byAgencyRanked.filter(a => a.total > 0).map(ag => `
              <option value="${esc(ag.agency)}" ${ag.agency === dd.agency ? 'selected' : ''}>${esc(ag.shortLabel)} — ${ag.total.toLocaleString()} ราย (${pct(ag.total, an.total)}%)</option>
            `).join('')}
          </select>
        </div>

        <div class="ag-dd-kpis">
          <div class="ag-dd-kpi primary">
            <div class="lbl">ผู้สมัครในสังกัดนี้</div>
            <div class="val tabular">${dd.total.toLocaleString()} <small>ราย</small></div>
            <div class="sub">คิดเป็น ${dd.sharePct}% ของทั้งจังหวัด (${dd.provinceTotal.toLocaleString()} ราย)</div>
          </div>
          <div class="ag-dd-kpi">
            <div class="lbl">ผ่านคุณสมบัติ / ผ่านคัดเลือก</div>
            <div class="val tabular" style="color:#15803D;">${dd.qualified.toLocaleString()} <small>/ ${dd.passed.toLocaleString()} ราย</small></div>
            <div class="sub">ขอเอกสารเพิ่ม ${dd.supp.toLocaleString()} • รอตรวจ ${dd.pending.toLocaleString()}</div>
          </div>
          <div class="ag-dd-kpi">
            <div class="lbl">จำแนกตาม 4 ประเภทบุคลากร</div>
            <div class="val tabular">${dd.teacherTotal.toLocaleString()} <small>ครู (${pct(dd.teacherTotal, dd.total)}%)</small></div>
            <div class="sub">บริหาร ${dd.pTypeTotals['ประเภทผู้บริหาร'].toLocaleString()} • บุคลากร ${dd.pTypeTotals['ประเภทบุคลากร'].toLocaleString()} • ศน. ${dd.pTypeTotals['ประเภทศึกษานิเทศก์'].toLocaleString()}</div>
          </div>
          <div class="ag-dd-kpi">
            <div class="lbl">จำนวนสถานศึกษา / หน่วยงานที่ส่ง</div>
            <div class="val tabular">${dd.topSchools.length.toLocaleString()} <small>แห่ง</small></div>
            <div class="sub">ในราชการ ${dd.activeGov.toLocaleString()} • เกษียณ ${dd.retired.toLocaleString()}</div>
          </div>
        </div>

        <section class="ag-dd-section">
          <div class="ag-dd-sec-head">
            <h4>1. จำแนกตาม 5 ประเภทรางวัล × 4 ประเภทบุคลากร</h4>
            <span class="badge badge-purple tabular">รวม ${dd.total.toLocaleString()} ราย</span>
          </div>
          <div class="table-wrap">
            <table class="data-table bento-matrix-table">
              <thead>
                <tr>
                  <th>ประเภทรางวัล (ชื่อเต็มตามประกาศฯ)</th>
                  ${dd.pTypes.map(pt => `<th class="num">${esc(pt.replace('ประเภท', ''))}</th>`).join('')}
                  <th class="num">รวมทั้งหมด</th>
                  <th class="num">ร้อยละ</th>
                  <th class="num">ผ่านคัดเลือก</th>
                </tr>
              </thead>
              <tbody>
                ${dd.awardByPType.map(r => `
                  <tr>
                    <th><span class="ag-dd-dot" style="background:${r.color};"></span>${esc(r.name)}</th>
                    ${dd.pTypes.map(pt => `<td class="num tabular">${numCell(r.byPType[pt])}</td>`).join('')}
                    <td class="num tabular"><strong>${r.total.toLocaleString()}</strong></td>
                    <td class="num tabular">${pct(r.total, dd.total)}%</td>
                    <td class="num tabular" style="color:#15803D; font-weight:700;">${r.passed.toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr class="bento-matrix-total">
                  <td><strong>รวมทั้งสิ้นของสังกัด</strong></td>
                  ${dd.pTypes.map(pt => `<td class="num tabular"><strong>${(dd.pTypeTotals[pt] || 0).toLocaleString()}</strong></td>`).join('')}
                  <td class="num tabular"><strong>${dd.total.toLocaleString()}</strong></td>
                  <td class="num tabular"><strong>100.0%</strong></td>
                  <td class="num tabular"><strong>${dd.passed.toLocaleString()}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section class="ag-dd-section">
          <div class="ag-dd-sec-head">
            <h4>2. ประเภทครู จำแนกตาม 10 กลุ่มสาระการเรียนรู้ × 5 ประเภทรางวัล</h4>
            <span class="badge badge-gold tabular">เฉพาะประเภทครู ${dd.teacherTotal.toLocaleString()} ราย</span>
          </div>
          ${dd.teacherTotal > 0 ? `
            <div class="table-wrap">
              <table class="data-table bento-matrix-table">
                <thead>
                  <tr>
                    <th>กลุ่มสาระการเรียนรู้ (แนบท้ายประกาศ 1 ข้อ 4.2)</th>
                    <th class="num">เพชรเสมา</th>
                    <th class="num">ราชธานี</th>
                    <th class="num">คุณูปการ</th>
                    <th class="num">ปูชนียกร</th>
                    <th class="num">จริยากร</th>
                    <th class="num">รวม (ครู)</th>
                    <th class="num">ร้อยละ</th>
                  </tr>
                </thead>
                <tbody>
                  ${dd.subjectByAward.map(sg => `
                    <tr>
                      <th>${esc(sg.label)}</th>
                      <td class="num tabular">${numCell(sg.PS)}</td>
                      <td class="num tabular">${numCell(sg.RT)}</td>
                      <td class="num tabular">${numCell(sg.KN)}</td>
                      <td class="num tabular">${numCell(sg.PC)}</td>
                      <td class="num tabular">${numCell(sg.JR)}</td>
                      <td class="num tabular"><strong>${sg.total.toLocaleString()}</strong></td>
                      <td class="num tabular">${pct(sg.total, dd.teacherTotal)}%</td>
                    </tr>
                  `).join('')}
                </tbody>
                <tfoot>
                  <tr class="bento-matrix-total">
                    <td><strong>รวมประเภทครูทั้งหมดในสังกัด</strong></td>
                    <td class="num tabular"><strong>${dd.subjectAwardTotals.PS.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${dd.subjectAwardTotals.RT.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${dd.subjectAwardTotals.KN.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${dd.subjectAwardTotals.PC.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${dd.subjectAwardTotals.JR.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>${dd.teacherTotal.toLocaleString()}</strong></td>
                    <td class="num tabular"><strong>100.0%</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ` : `<div class="notice info">ไม่มีผู้สมัครประเภทครูในสังกัดนี้</div>`}
        </section>

        <section class="ag-dd-section">
          <div class="ag-dd-sec-head">
            <h4>3. สถานศึกษา / หน่วยงานในสังกัดที่ส่งสมัครสูงสุด (แสดงสูงสุด 10 อันดับแรก จากทั้งหมด ${dd.topSchools.length.toLocaleString()} แห่ง)</h4>
          </div>
          <div class="table-wrap">
            <table class="data-table bento-matrix-table">
              <thead>
                <tr>
                  <th style="width:44px; text-align:center;">ที่</th>
                  <th>สถานศึกษา / หน่วยงาน</th>
                  <th class="num">เพชรเสมา</th>
                  <th class="num">ราชธานี</th>
                  <th class="num">คุณูปการ</th>
                  <th class="num">ปูชนียกร</th>
                  <th class="num">จริยากร</th>
                  <th class="num">รวม</th>
                </tr>
              </thead>
              <tbody>
                ${dd.topSchools.slice(0, 10).map((s, i) => `
                  <tr>
                    <td class="num tabular">${i + 1}</td>
                    <th>${esc(s.school)}</th>
                    <td class="num tabular">${numCell(s.PS)}</td>
                    <td class="num tabular">${numCell(s.RT)}</td>
                    <td class="num tabular">${numCell(s.KN)}</td>
                    <td class="num tabular">${numCell(s.PC)}</td>
                    <td class="num tabular">${numCell(s.JR)}</td>
                    <td class="num tabular"><strong>${s.total.toLocaleString()}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold btn-sm" id="btnAgDdPng">${U.icon('image', 15)} บันทึกเป็นรูปภาพ (PNG ชัดพิเศษ)</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnAgDdPrintPdf">${U.icon('printer', 15)} พิมพ์รายงานสังกัดนี้ (PDF A4)</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btnAgDdCsv">${U.icon('download', 15)} Export CSV สังกัดนี้</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
      </div>
    `);

    const panel = document.getElementById('modalPanel');
    if (panel) panel.style.maxWidth = '980px';

    document.getElementById('agDdSelect')?.addEventListener('change', (e) => {
      if (e.target.value) openAgencyDeepDiveModal(applications, scope, e.target.value);
    });
    document.getElementById('btnAgDdPng')?.addEventListener('click', () => {
      openAgencyDeepDivePngModal(dd, () => openAgencyDeepDiveModal(applications, scope, dd.agency));
    });
    document.getElementById('btnAgDdPrintPdf')?.addEventListener('click', () => printAgencyDeepDivePdf([dd], an));
    document.getElementById('btnAgDdCsv')?.addEventListener('click', () => exportAgencyDeepDiveCsv(dd));
  }

  // ==========================================================================
  // Export ภาพเจาะลึกสถิติรายสังกัด ความละเอียดสูงพิเศษ (Retina 2x — 2,720 px กว้าง คมชัดส่ง LINE ได้ทันที)
  // ==========================================================================
  async function generateAgencyDeepDiveCanvas(dd, nowDate) {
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

    const p2 = (n) => String(n).padStart(2, '0');
    const beYear = nowDate.getFullYear() + 543;
    const thaiMonth = U.THAI_MONTHS[nowDate.getMonth()] || '';
    const fullTimestamp = `ข้อมูล ณ วันที่ ${nowDate.getDate()} ${thaiMonth} ${beYear} เวลา ${p2(nowDate.getHours())}:${p2(nowDate.getMinutes())} น.`;
    const fileStamp = `${beYear}-${p2(nowDate.getMonth() + 1)}-${p2(nowDate.getDate())}_${p2(nowDate.getHours())}${p2(nowDate.getMinutes())}`;
    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';

    const W = 1360;
    const PAD = 38;
    const CW = W - PAD * 2;
    const SCALE = 2; // 2,720 px กว้าง ชัดระดับ Retina
    const FONT = '"Noto Sans Thai", "Google Sans", system-ui, sans-serif';

    const rowH = 42;
    const hdrRowH = 44;
    const sec1H = 74 + hdrRowH + (dd.awardByPType.length + 1) * rowH + 20;
    const hasSubj = dd.teacherTotal > 0;
    const sec2H = hasSubj ? (74 + hdrRowH + (dd.subjectByAward.length + 1) * rowH + 20) : 0;
    const topSch = dd.topSchools.slice(0, 10);
    const hasSch = topSch.length > 0;
    const sec3H = hasSch ? (74 + hdrRowH + topSch.length * rowH + 20) : 0;

    const H = 160 + 24 + 124 + 22 + sec1H + (hasSubj ? 22 + sec2H : 0) + (hasSch ? 22 + sec3H : 0) + 68;

    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.textBaseline = 'middle';

    const rrect = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };

    const drawTruncText = (text, x, y, maxW, align = 'left') => {
      let s = String(text || '');
      if (ctx.measureText(s).width > maxW) {
        while (s.length > 1 && ctx.measureText(s + '…').width > maxW) {
          s = s.slice(0, -1);
        }
        s += '…';
      }
      ctx.textAlign = align;
      ctx.fillText(s, x, y);
    };

    // พื้นหลังครีมอบอุ่นสะอาดตา
    ctx.fillStyle = '#F7F5FB';
    ctx.fillRect(0, 0, W, H);

    // 1. แถบหัวรายงานสีม่วงหลวง + เส้นทอง
    const hdrGrad = ctx.createLinearGradient(0, 0, W, 160);
    hdrGrad.addColorStop(0, '#1D0745');
    hdrGrad.addColorStop(0.55, '#331170');
    hdrGrad.addColorStop(1, '#481C96');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, 156);

    // ประกายแสงทองมุมขวาบน
    const glow = ctx.createRadialGradient(W - 140, 20, 10, W - 140, 20, 340);
    glow.addColorStop(0, 'rgba(242, 204, 92, 0.24)');
    glow.addColorStop(1, 'rgba(242, 204, 92, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 156);

    ctx.fillStyle = '#E5B940';
    ctx.fillRect(0, 156, W, 4);

    // โลโก้ 3 หน่วยงานในแถบวงรีขาว
    rrect(PAD, 36, 196, 76, 38);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E5B940';
    ctx.stroke();

    [logoKsp, logoUbn, logoProv].forEach((im, idx) => {
      if (im) ctx.drawImage(im, PAD + 14 + idx * 58, 48, 52, 52);
    });

    const titleX = PAD + 216;
    const titleMaxW = W - titleX - PAD;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 31px ${FONT}`;
    drawTruncText(`สรุปสถิติผู้สมัครรายสังกัด: ${dd.shortLabel}`, titleX, 54, titleMaxW, 'left');

    ctx.fillStyle = '#FDE68A';
    ctx.font = `600 17px ${FONT}`;
    drawTruncText(`${dd.agency} • งานวันครู ครั้งที่ 71 พ.ศ. 2570`, titleX, 94, titleMaxW, 'left');

    ctx.fillStyle = '#DDD0F7';
    ctx.font = `500 14.5px ${FONT}`;
    drawTruncText(`${fullTimestamp}  |  ขอบเขตข้อมูล: ${dd.scopeLabel}`, titleX, 124, titleMaxW, 'left');

    // 2. KPI 4 การ์ด
    let curY = 184;
    const kpiGap = 16;
    const kpiW = (CW - kpiGap * 3) / 4;
    const kpiH = 124;

    const kpis = [
      {
        royal: true,
        lbl: 'ผู้สมัครในสังกัดนี้',
        val: `${dd.total.toLocaleString()} ราย`,
        sub: `คิดเป็น ${dd.sharePct}% ของทั้งจังหวัด (${dd.provinceTotal.toLocaleString()} ราย)`
      },
      {
        lbl: 'ผ่านคุณสมบัติ / ผ่านคัดเลือก',
        val: `${dd.qualified.toLocaleString()} / ${dd.passed.toLocaleString()} ราย`,
        valColor: '#15803D',
        sub: `ขอเอกสารเพิ่ม ${dd.supp.toLocaleString()} • รอตรวจ ${dd.pending.toLocaleString()}`
      },
      {
        lbl: 'จำแนกตาม 4 ประเภทบุคลากร',
        val: `ครู ${dd.teacherTotal.toLocaleString()} ราย (${pct(dd.teacherTotal, dd.total)}%)`,
        valColor: '#2B0D60',
        sub: `ผู้บริหาร ${(dd.pTypeTotals['ประเภทผู้บริหาร'] || 0).toLocaleString()} • บุคลากร ${(dd.pTypeTotals['ประเภทบุคลากร'] || 0).toLocaleString()} • ศน. ${(dd.pTypeTotals['ประเภทศึกษานิเทศก์'] || 0).toLocaleString()}`
      },
      {
        lbl: 'สถานศึกษา / หน่วยงานที่ส่ง',
        val: `${dd.topSchools.length.toLocaleString()} แห่ง`,
        valColor: '#2B0D60',
        sub: `ในราชการ ${dd.activeGov.toLocaleString()} ราย • เกษียณ ${dd.retired.toLocaleString()} ราย`
      }
    ];

    kpis.forEach((k, idx) => {
      const x = PAD + idx * (kpiW + kpiGap);
      rrect(x, curY, kpiW, kpiH, 16);
      if (k.royal) {
        const g = ctx.createLinearGradient(x, curY, x + kpiW, curY + kpiH);
        g.addColorStop(0, '#270B58');
        g.addColorStop(1, '#43198F');
        ctx.fillStyle = g;
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#E1D7F2';
        ctx.stroke();
      }

      ctx.fillStyle = k.royal ? '#DDD0F7' : '#665884';
      ctx.font = `600 14.5px ${FONT}`;
      drawTruncText(k.lbl, x + 20, curY + 28, kpiW - 40, 'left');

      ctx.fillStyle = k.royal ? '#FDE047' : (k.valColor || '#1D0745');
      ctx.font = `800 28px ${FONT}`;
      drawTruncText(k.val, x + 20, curY + 66, kpiW - 40, 'left');

      ctx.fillStyle = k.royal ? '#F1EAFF' : '#534570';
      ctx.font = `500 13.5px ${FONT}`;
      drawTruncText(k.sub, x + 20, curY + 100, kpiW - 40, 'left');
    });

    curY += kpiH + 22;

    // ฟังก์ชันวาดกล่องตารางความคมชัดสูง
    const drawTableCard = (title, badgeText, cols, rows, totalRow) => {
      const cardH = 74 + hdrRowH + (rows.length + (totalRow ? 1 : 0)) * rowH + 20;
      rrect(PAD, curY, CW, cardH, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#E1D7F2';
      ctx.stroke();

      // หัวการ์ด
      ctx.fillStyle = '#1E0846';
      ctx.font = `800 19px ${FONT}`;
      drawTruncText(title, PAD + 22, curY + 36, CW - 230, 'left');

      if (badgeText) {
        ctx.font = `700 13.5px ${FONT}`;
        const bw = ctx.measureText(badgeText).width + 26;
        rrect(PAD + CW - 22 - bw, curY + 21, bw, 30, 15);
        ctx.fillStyle = '#F2ECFC';
        ctx.fill();
        ctx.fillStyle = '#3B1382';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, PAD + CW - 22 - bw / 2, curY + 36);
      }

      // คำนวณตำแหน่งคอลัมน์
      const tblX = PAD + 22;
      const tblW = CW - 44;
      let ty = curY + 66;
      const colPositions = [];
      let cx = tblX;
      cols.forEach(c => {
        const w = Math.round(tblW * c.ratio);
        colPositions.push({ ...c, x: cx, w });
        cx += w;
      });
      // เก็บเศษพิกเซลให้คอลัมน์สุดท้าย
      colPositions[colPositions.length - 1].w = (tblX + tblW) - colPositions[colPositions.length - 1].x;

      // แถวหัวตาราง
      rrect(tblX, ty, tblW, hdrRowH, 10);
      ctx.fillStyle = '#2B0D60';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 14.5px ${FONT}`;
      colPositions.forEach(c => {
        if (c.align === 'right') {
          drawTruncText(c.label, c.x + c.w - 14, ty + hdrRowH / 2, c.w - 20, 'right');
        } else if (c.align === 'center') {
          drawTruncText(c.label, c.x + c.w / 2, ty + hdrRowH / 2, c.w - 12, 'center');
        } else {
          drawTruncText(c.label, c.x + 14, ty + hdrRowH / 2, c.w - 22, 'left');
        }
      });
      ty += hdrRowH;

      // แถวข้อมูล
      rows.forEach((r, rIdx) => {
        if (rIdx % 2 === 1) {
          ctx.fillStyle = '#FAF8FE';
          ctx.fillRect(tblX, ty, tblW, rowH);
        }
        ctx.strokeStyle = '#ECE6F6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tblX, ty + rowH);
        ctx.lineTo(tblX + tblW, ty + rowH);
        ctx.stroke();

        colPositions.forEach((c, cIdx) => {
          const cell = r[cIdx];
          const text = typeof cell === 'object' && cell !== null ? cell.text : String(cell ?? '');
          const color = (typeof cell === 'object' && cell !== null && cell.color)
            ? cell.color
            : (text === '0' ? '#B9B2C9' : (c.bold ? '#1D0745' : '#2C2144'));
          const bold = (typeof cell === 'object' && cell !== null && cell.bold !== undefined) ? cell.bold : !!c.bold;
          const dotColor = (typeof cell === 'object' && cell !== null) ? cell.dotColor : null;

          ctx.fillStyle = color;
          ctx.font = `${bold ? '700' : '500'} 14.5px ${FONT}`;

          if (c.align === 'right') {
            drawTruncText(text, c.x + c.w - 14, ty + rowH / 2, c.w - 20, 'right');
          } else if (c.align === 'center') {
            drawTruncText(text, c.x + c.w / 2, ty + rowH / 2, c.w - 12, 'center');
          } else {
            let tx = c.x + 14;
            let mw = c.w - 22;
            if (dotColor) {
              ctx.beginPath();
              ctx.arc(tx + 5, ty + rowH / 2, 5, 0, Math.PI * 2);
              ctx.fillStyle = dotColor;
              ctx.fill();
              ctx.fillStyle = color;
              tx += 18;
              mw -= 18;
            }
            drawTruncText(text, tx, ty + rowH / 2, mw, 'left');
          }
        });
        ty += rowH;
      });

      // แถวรวมทั้งสิ้น
      if (totalRow) {
        rrect(tblX, ty + 2, tblW, rowH, 10);
        const tg = ctx.createLinearGradient(tblX, ty, tblX + tblW, ty);
        tg.addColorStop(0, '#260B56');
        tg.addColorStop(1, '#3D1782');
        ctx.fillStyle = tg;
        ctx.fill();

        colPositions.forEach((c, cIdx) => {
          const text = String(totalRow[cIdx] ?? '');
          ctx.fillStyle = cIdx === 0 ? '#FFFFFF' : '#FDE047';
          ctx.font = `800 15px ${FONT}`;
          if (c.align === 'right') {
            drawTruncText(text, c.x + c.w - 14, ty + 2 + rowH / 2, c.w - 20, 'right');
          } else if (c.align === 'center') {
            drawTruncText(text, c.x + c.w / 2, ty + 2 + rowH / 2, c.w - 12, 'center');
          } else {
            drawTruncText(text, c.x + 14, ty + 2 + rowH / 2, c.w - 22, 'left');
          }
        });
      }

      curY += cardH + 22;
    };

    // ตารางที่ 1: 5 ประเภทรางวัล × 4 ประเภทบุคลากร
    const pCols = dd.pTypes.map(pt => ({
      label: pt.replace('ประเภท', ''),
      ratio: dd.pTypes.length > 4 ? 0.088 : 0.105,
      align: 'right'
    }));
    const pRatioTotal = pCols.reduce((s, c) => s + c.ratio, 0);
    const cols1 = [
      { label: 'ประเภทรางวัล (ชื่อเต็มตามประกาศฯ)', ratio: 1 - pRatioTotal - 0.27, align: 'left', bold: true },
      ...pCols,
      { label: 'รวมทั้งหมด', ratio: 0.09, align: 'right', bold: true },
      { label: 'ร้อยละ', ratio: 0.085, align: 'right' },
      { label: 'ผ่านคัดเลือก', ratio: 0.095, align: 'right', bold: true }
    ];
    const rows1 = dd.awardByPType.map(r => [
      { text: r.name, dotColor: r.color, bold: true, color: '#1E0846' },
      ...dd.pTypes.map(pt => (r.byPType[pt] || 0).toLocaleString()),
      { text: r.total.toLocaleString(), bold: true, color: '#1E0846' },
      `${pct(r.total, dd.total)}%`,
      { text: r.passed.toLocaleString(), bold: true, color: '#15803D' }
    ]);
    const total1 = [
      'รวมทั้งสิ้นของสังกัด',
      ...dd.pTypes.map(pt => (dd.pTypeTotals[pt] || 0).toLocaleString()),
      dd.total.toLocaleString(),
      '100.0%',
      dd.passed.toLocaleString()
    ];
    drawTableCard('1. จำแนกตาม 5 ประเภทรางวัล × 4 ประเภทบุคลากร', `รวม ${dd.total.toLocaleString()} ราย`, cols1, rows1, total1);

    // ตารางที่ 2: ประเภทครู 10 กลุ่มสาระ × 5 รางวัล
    if (hasSubj) {
      const cols2 = [
        { label: 'กลุ่มสาระการเรียนรู้ (แนบท้ายประกาศ 1 ข้อ 4.2)', ratio: 0.36, align: 'left', bold: true },
        { label: 'เพชรเสมา', ratio: 0.09, align: 'right' },
        { label: 'ราชธานี', ratio: 0.09, align: 'right' },
        { label: 'คุณูปการ', ratio: 0.09, align: 'right' },
        { label: 'ปูชนียกร', ratio: 0.09, align: 'right' },
        { label: 'จริยากร', ratio: 0.09, align: 'right' },
        { label: 'รวม (ครู)', ratio: 0.10, align: 'right', bold: true },
        { label: 'ร้อยละ', ratio: 0.09, align: 'right' }
      ];
      const rows2 = dd.subjectByAward.map(sg => [
        { text: sg.label, bold: true, color: '#1E0846' },
        sg.PS.toLocaleString(),
        sg.RT.toLocaleString(),
        sg.KN.toLocaleString(),
        sg.PC.toLocaleString(),
        sg.JR.toLocaleString(),
        { text: sg.total.toLocaleString(), bold: true, color: '#3B1382' },
        `${pct(sg.total, dd.teacherTotal)}%`
      ]);
      const total2 = [
        'รวมประเภทครูทั้งหมดในสังกัด',
        dd.subjectAwardTotals.PS.toLocaleString(),
        dd.subjectAwardTotals.RT.toLocaleString(),
        dd.subjectAwardTotals.KN.toLocaleString(),
        dd.subjectAwardTotals.PC.toLocaleString(),
        dd.subjectAwardTotals.JR.toLocaleString(),
        dd.teacherTotal.toLocaleString(),
        '100.0%'
      ];
      drawTableCard('2. ประเภทครู จำแนกตาม 10 กลุ่มสาระการเรียนรู้ × 5 ประเภทรางวัล', `เฉพาะประเภทครู ${dd.teacherTotal.toLocaleString()} ราย`, cols2, rows2, total2);
    }

    // ตารางที่ 3: Top 10 สถานศึกษาในสังกัด
    if (hasSch) {
      const cols3 = [
        { label: 'ที่', ratio: 0.055, align: 'center', bold: true },
        { label: 'สถานศึกษา / หน่วยงานในสังกัด', ratio: 0.425, align: 'left', bold: true },
        { label: 'เพชรเสมา', ratio: 0.085, align: 'right' },
        { label: 'ราชธานี', ratio: 0.085, align: 'right' },
        { label: 'คุณูปการ', ratio: 0.085, align: 'right' },
        { label: 'ปูชนียกร', ratio: 0.085, align: 'right' },
        { label: 'จริยากร', ratio: 0.085, align: 'right' },
        { label: 'รวม', ratio: 0.095, align: 'right', bold: true }
      ];
      const rows3 = topSch.map((s, idx) => [
        { text: String(idx + 1), bold: true, color: '#5B21B6' },
        { text: s.school, bold: true, color: '#1E0846' },
        s.PS.toLocaleString(),
        s.RT.toLocaleString(),
        s.KN.toLocaleString(),
        s.PC.toLocaleString(),
        s.JR.toLocaleString(),
        { text: s.total.toLocaleString(), bold: true, color: '#1E0846' }
      ]);
      drawTableCard(`3. สถานศึกษา / หน่วยงานในสังกัดที่ส่งสมัครสูงสุด (Top ${topSch.length} จาก ${dd.topSchools.length.toLocaleString()} แห่ง)`, `${dd.topSchools.length.toLocaleString()} แห่ง`, cols3, rows3, null);
    }

    // แถบ Footer ด้านล่าง
    ctx.strokeStyle = '#DDD2F2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, H - 52);
    ctx.lineTo(W - PAD, H - 52);
    ctx.stroke();

    ctx.fillStyle = '#534570';
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • โทร. 045-959-660 ต่อ 105', PAD, H - 26);
    ctx.textAlign = 'right';
    ctx.fillText('ubnpeo-award.github.io/award2569 • LINE OA: @695mmoke', W - PAD, H - 26);

    const safeAg = dd.shortLabel.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9_-]/g, '_');
    return {
      dataUrl: canvas.toDataURL('image/png'),
      fileName: `สถิติรายสังกัด_${safeAg}_${fileStamp}.png`,
      fullTimestamp,
      widthPx: canvas.width,
      heightPx: canvas.height
    };
  }

  async function openAgencyDeepDivePngModal(dd, onBack) {
    window.App.openModal(`
      <div class="modal-header">
        <h3>${U.icon('image', 18)} กำลังสร้างภาพสถิติรายสังกัด (ชัดพิเศษ 2x)...</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="text-align:center; padding:34px;">
        <div class="spinner" style="margin:0 auto 12px;"></div>
        <p style="margin:0; color:var(--ink-secondary);">กำลังเรนเดอร์ภาพ PNG ความละเอียดสูง (2,720 px) สำหรับ <strong>${esc(dd.shortLabel)}</strong>...</p>
      </div>
    `);
    try {
      const snap = await generateAgencyDeepDiveCanvas(dd, new Date());
      window.App.openModal(`
        <div class="modal-header">
          <div style="display:flex; flex-direction:column; gap:2px;">
            <h3 style="margin:0;">${U.icon('image', 18)} ภาพสรุปสถิติรายสังกัด: ${esc(dd.shortLabel)}</h3>
            <span style="font-size:0.8rem; color:var(--ink-muted);">ความละเอียด ${snap.widthPx.toLocaleString()} × ${snap.heightPx.toLocaleString()} px (PNG ชัดพิเศษ พร้อมส่งทาง LINE)</span>
          </div>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body" style="background:#F2EDF9; text-align:center; max-height:74vh; overflow-y:auto;">
          <img src="${snap.dataUrl}" alt="ภาพสรุปสถิติรายสังกัด ${esc(dd.shortLabel)}" style="max-width:100%; height:auto; border-radius:12px; box-shadow:0 12px 34px rgba(30,10,68,0.16); border:1px solid #DCD2EE;">
          <p style="margin:10px 0 0; font-size:0.82rem; color:var(--ink-muted);">หากเปิดบนมือถือ สามารถกดปุ่มดาวน์โหลดด้านล่าง หรือแตะค้างที่รูปภาพเพื่อบันทึกลงเครื่องได้ทันที</p>
        </div>
        <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${typeof onBack === 'function' ? `<button type="button" class="btn btn-secondary btn-sm" id="btnAgPngBack">${U.icon('chevronLeft', 15)} กลับหน้าเจาะลึกสังกัด</button>` : ''}
            <button type="button" class="btn btn-gold" id="btnDlAgPng">${U.icon('download', 16)} ดาวน์โหลดไฟล์ PNG (ชัดพิเศษ)</button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.App.closeModal()">ปิดหน้าต่าง</button>
        </div>
      `);
      const panel = document.getElementById('modalPanel');
      if (panel) panel.style.maxWidth = '960px';

      document.getElementById('btnAgPngBack')?.addEventListener('click', () => onBack());
      document.getElementById('btnDlAgPng')?.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = snap.dataUrl;
        a.download = snap.fileName;
        a.click();
        window.App.toast(`บันทึกภาพ ${snap.fileName} เรียบร้อยแล้ว`, 'ok');
      });
    } catch (err) {
      window.App.toast('สร้างภาพไม่สำเร็จ: ' + (err.message || err), 'err');
      if (typeof onBack === 'function') onBack();
    }
  }

  function exportAgencyDeepDiveCsv(dd) {
    const rows = [];
    rows.push([`รายงานสถิติย่อยรายสังกัด: ${dd.agency}`, `ขอบเขต: ${dd.scopeLabel}`, `รวม ${dd.total} ราย (${dd.sharePct}% ของทั้งจังหวัด)`]);
    rows.push([]);
    rows.push(['1. จำแนกตาม 5 ประเภทรางวัล × 4 ประเภทบุคลากร']);
    rows.push(['ประเภทรางวัล', ...dd.pTypes, 'รวมทั้งหมด', 'ร้อยละ', 'ผ่านการคัดเลือก']);
    dd.awardByPType.forEach(r => {
      const p = dd.total > 0 ? ((r.total / dd.total) * 100).toFixed(2) : '0.00';
      rows.push([r.name, ...dd.pTypes.map(pt => r.byPType[pt] || 0), r.total, `${p}%`, r.passed]);
    });
    rows.push(['รวมทั้งสิ้น', ...dd.pTypes.map(pt => dd.pTypeTotals[pt] || 0), dd.total, '100.00%', dd.passed]);
    rows.push([]);
    rows.push([`2. ประเภทครู จำแนกตาม 10 กลุ่มสาระการเรียนรู้ × 5 ประเภทรางวัล (รวม ${dd.teacherTotal} ราย)`]);
    rows.push(['กลุ่มสาระการเรียนรู้', 'รางวัลอุบลคุรุคุณากรเพชรเสมา', 'รางวัลอุบลคุรุคุณากรราชธานี', 'รางวัลอุบลเสมาคุณูปการ', 'รางวัลอุบลเสมาปูชนียกร', 'รางวัลอุบลเสมาจริยากร', 'รวม (ครู)', 'ร้อยละ']);
    dd.subjectByAward.forEach(sg => {
      const p = dd.teacherTotal > 0 ? ((sg.total / dd.teacherTotal) * 100).toFixed(2) : '0.00';
      rows.push([sg.label, sg.PS, sg.RT, sg.KN, sg.PC, sg.JR, sg.total, `${p}%`]);
    });
    rows.push(['รวมประเภทครู', dd.subjectAwardTotals.PS, dd.subjectAwardTotals.RT, dd.subjectAwardTotals.KN, dd.subjectAwardTotals.PC, dd.subjectAwardTotals.JR, dd.teacherTotal, '100.00%']);
    rows.push([]);
    rows.push([`3. สถานศึกษา / หน่วยงานในสังกัด (${dd.topSchools.length} แห่ง)`]);
    rows.push(['ลำดับ', 'สถานศึกษา / หน่วยงาน', 'เพชรเสมา', 'ราชธานี', 'คุณูปการ', 'ปูชนียกร', 'จริยากร', 'รวม']);
    dd.topSchools.forEach((s, i) => rows.push([i + 1, s.school, s.PS, s.RT, s.KN, s.PC, s.JR, s.total]));

    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `สถิติเจาะลึก_${dd.shortLabel.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9_-]/g, '_')}_2569.csv`;
    a.click();
  }

  function printAllAgenciesDeepDivePdf(applications, scope) {
    const an = computeApplicantAnalytics(applications, scope);
    const activeAgencies = an.byAgencyOfficial.filter(ag => ag.total > 0);
    const list = activeAgencies.map(ag => computeAgencyDeepDive(applications, scope, ag.agency));
    printAgencyDeepDivePdf(list, an);
  }

  function printAgencyDeepDivePdf(deepDiveList, an) {
    if (!deepDiveList || !deepDiveList.length) {
      window.App.toast('ไม่พบข้อมูลสังกัดสำหรับพิมพ์รายงาน', 'err');
      return;
    }
    const win = window.open('', '_blank', 'width=1040,height=880');
    if (!win) {
      window.App.toast('กรุณาอนุญาตป๊อปอัป (Pop-up) เพื่อเปิดหน้าพิมพ์รายงาน PDF', 'err');
      return;
    }
    const nowStr = U.formatThaiDateTime(new Date().toISOString());
    const absUrl = (rel) => new URL(rel, window.location.href).href;
    const logoKsp = absUrl('assets/logo-ksp.png');
    const logoUbn = absUrl('assets/logo-ubnpeo.png');
    const logoProv = absUrl('assets/logo-ubon.png');
    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';
    const isMulti = deepDiveList.length > 1;

    const pagesHtml = deepDiveList.map((dd, pageIdx) => `
      <div class="sheet ${pageIdx < deepDiveList.length - 1 ? 'page-break' : ''}">
        <header class="hdr">
          <div class="hdr-left">
            <img src="${esc(logoKsp)}" alt=""><img src="${esc(logoUbn)}" alt=""><img src="${esc(logoProv)}" alt="">
            <div>
              <h1>รายงานสรุปสถิติผู้สมัครแยกตามสังกัด: ${esc(dd.shortLabel)}</h1>
              <div class="sub">${esc(dd.agency)} • งานวันครู ครั้งที่ 71 พ.ศ. 2570</div>
              <div class="meta">ข้อมูล ณ วันที่ ${esc(nowStr)} • ขอบเขต: ${esc(dd.scopeLabel)}</div>
            </div>
          </div>
          <div class="page-pill">สังกัดที่ ${pageIdx + 1} / ${deepDiveList.length}</div>
        </header>

        <div class="kpi-row">
          <div class="kpi royal"><div class="lbl">ผู้สมัครในสังกัด</div><div class="val">${dd.total.toLocaleString()} ราย</div><div class="sm">${dd.sharePct}% ของจังหวัด (${dd.provinceTotal.toLocaleString()})</div></div>
          <div class="kpi"><div class="lbl">ผ่านคุณสมบัติ / ผ่านคัดเลือก</div><div class="val">${dd.qualified.toLocaleString()} / ${dd.passed.toLocaleString()}</div><div class="sm">ขอเพิ่ม ${dd.supp.toLocaleString()} • รอตรวจ ${dd.pending.toLocaleString()}</div></div>
          <div class="kpi"><div class="lbl">ประเภทครู / ผู้บริหาร / บุคลากร / ศน.</div><div class="val">${dd.teacherTotal.toLocaleString()} ครู</div><div class="sm">ผบห. ${dd.pTypeTotals['ประเภทผู้บริหาร']} • บคล. ${dd.pTypeTotals['ประเภทบุคลากร']} • ศน. ${dd.pTypeTotals['ประเภทศึกษานิเทศก์']}</div></div>
          <div class="kpi"><div class="lbl">สถานศึกษา/หน่วยงานที่ส่ง</div><div class="val">${dd.topSchools.length.toLocaleString()} แห่ง</div><div class="sm">ในราชการ ${dd.activeGov} • เกษียณ ${dd.retired}</div></div>
        </div>

        <h2>1. จำแนกตาม 5 ประเภทรางวัล × 4 ประเภทบุคลากร</h2>
        <table>
          <thead>
            <tr>
              <th>ประเภทรางวัล</th>
              ${dd.pTypes.map(pt => `<th class="num">${esc(pt.replace('ประเภท', ''))}</th>`).join('')}
              <th class="num">รวม</th>
              <th class="num">ร้อยละ</th>
              <th class="num">ผ่านคัดเลือก</th>
            </tr>
          </thead>
          <tbody>
            ${dd.awardByPType.map(r => `
              <tr>
                <td>${esc(r.name)}</td>
                ${dd.pTypes.map(pt => `<td class="num">${(r.byPType[pt] || 0).toLocaleString()}</td>`).join('')}
                <td class="num"><strong>${r.total.toLocaleString()}</strong></td>
                <td class="num">${pct(r.total, dd.total)}%</td>
                <td class="num">${r.passed.toLocaleString()}</td>
              </tr>
            `).join('')}
            <tr class="tr-total">
              <td>รวมทั้งสิ้นของสังกัด</td>
              ${dd.pTypes.map(pt => `<td class="num">${(dd.pTypeTotals[pt] || 0).toLocaleString()}</td>`).join('')}
              <td class="num">${dd.total.toLocaleString()}</td>
              <td class="num">100.0%</td>
              <td class="num">${dd.passed.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>

        <h2>2. ประเภทครู จำแนกตาม 10 กลุ่มสาระการเรียนรู้ × 5 ประเภทรางวัล (รวม ${dd.teacherTotal.toLocaleString()} ราย)</h2>
        <table>
          <thead>
            <tr>
              <th>กลุ่มสาระการเรียนรู้ (แนบท้ายประกาศ 1 ข้อ 4.2)</th>
              <th class="num">เพชรเสมา</th>
              <th class="num">ราชธานี</th>
              <th class="num">คุณูปการ</th>
              <th class="num">ปูชนียกร</th>
              <th class="num">จริยากร</th>
              <th class="num">รวม (ครู)</th>
              <th class="num">ร้อยละ</th>
            </tr>
          </thead>
          <tbody>
            ${dd.subjectByAward.map(sg => `
              <tr>
                <td>${esc(sg.label)}</td>
                <td class="num">${sg.PS.toLocaleString()}</td>
                <td class="num">${sg.RT.toLocaleString()}</td>
                <td class="num">${sg.KN.toLocaleString()}</td>
                <td class="num">${sg.PC.toLocaleString()}</td>
                <td class="num">${sg.JR.toLocaleString()}</td>
                <td class="num"><strong>${sg.total.toLocaleString()}</strong></td>
                <td class="num">${pct(sg.total, dd.teacherTotal)}%</td>
              </tr>
            `).join('')}
            <tr class="tr-total">
              <td>รวมประเภทครูทั้งหมดในสังกัด</td>
              <td class="num">${dd.subjectAwardTotals.PS.toLocaleString()}</td>
              <td class="num">${dd.subjectAwardTotals.RT.toLocaleString()}</td>
              <td class="num">${dd.subjectAwardTotals.KN.toLocaleString()}</td>
              <td class="num">${dd.subjectAwardTotals.PC.toLocaleString()}</td>
              <td class="num">${dd.subjectAwardTotals.JR.toLocaleString()}</td>
              <td class="num">${dd.teacherTotal.toLocaleString()}</td>
              <td class="num">${dd.teacherTotal > 0 ? '100.0%' : '0.0%'}</td>
            </tr>
          </tbody>
        </table>

        <h2>3. สถานศึกษา / หน่วยงานในสังกัดที่ส่งสมัครสูงสุด (Top 8 จาก ${dd.topSchools.length.toLocaleString()} แห่ง)</h2>
        <table>
          <thead>
            <tr><th style="width:26px;text-align:center;">ที่</th><th>สถานศึกษา / หน่วยงาน</th><th class="num">เพชรเสมา</th><th class="num">ราชธานี</th><th class="num">คุณูปการ</th><th class="num">ปูชนียกร</th><th class="num">จริยากร</th><th class="num">รวม</th></tr>
          </thead>
          <tbody>
            ${dd.topSchools.slice(0, 8).map((s, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${esc(s.school)}</td>
                <td class="num">${s.PS}</td><td class="num">${s.RT}</td><td class="num">${s.KN}</td><td class="num">${s.PC}</td><td class="num">${s.JR}</td>
                <td class="num"><strong>${s.total}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="foot">
          <span>กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • โทร. 045-959-660 ต่อ 105</span>
          <span>หน้า ${pageIdx + 1} / ${deepDiveList.length}</span>
        </div>
      </div>
    `).join('');

    win.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8">
      <title>${isMulti ? 'รายงานเจาะลึกสถิติรายสังกัดครบทุกหน่วยงาน' : 'รายงานสถิติ_' + esc(deepDiveList[0].shortLabel)} — ศธจ.อุบลราชธานี 2569</title>
      <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap" rel="stylesheet">
      <style>
        @page { size: A4 portrait; margin: 10mm 11mm; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Noto Sans Thai', sans-serif; color: #1A102B; background: #EDE7F6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .toolbar { position: sticky; top: 0; z-index: 20; background: #260B56; color: #FFF; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; }
        .toolbar button { font-family: inherit; font-weight: 700; background: #E8C75A; color: #1E0747; border: none; padding: 8px 18px; border-radius: 999px; cursor: pointer; }
        .sheet { max-width: 210mm; margin: 14px auto; background: #FFF; padding: 12mm 12mm 10mm; border-radius: 10px; box-shadow: 0 10px 28px rgba(34,9,78,0.12); }
        .page-break { page-break-after: always; break-after: page; }
        .hdr { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 8px; border-bottom: 2.5px solid #2B0D60; margin-bottom: 10px; }
        .hdr-left { display: flex; align-items: center; gap: 10px; }
        .hdr-left img { width: 32px; height: 32px; object-fit: contain; }
        .hdr h1 { margin: 0; font-size: 14px; font-weight: 800; color: #260B56; }
        .hdr .sub { font-size: 10.5px; color: #554771; }
        .hdr .meta { font-size: 9.8px; color: #6E5F8A; }
        .page-pill { padding: 4px 10px; border-radius: 999px; background: #F3EEFC; border: 1px solid #C4B5FD; color: #2B0D60; font-size: 10px; font-weight: 700; white-space: nowrap; }
        .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }
        .kpi { border: 1px solid #DDD3F0; border-radius: 8px; padding: 7px 10px; background: #FAF8FE; }
        .kpi.royal { background: linear-gradient(135deg, #270B58, #42178D); color: #FFF; border-color: #270B58; }
        .kpi .lbl { font-size: 9.2px; opacity: 0.85; }
        .kpi .val { font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; margin: 2px 0; }
        .kpi .sm { font-size: 8.8px; opacity: 0.88; }
        h2 { margin: 10px 0 5px; font-size: 11.5px; font-weight: 800; color: #260B56; }
        table { width: 100%; border-collapse: collapse; font-size: 9.6px; margin-bottom: 6px; }
        th, td { border: 1px solid #DCD2EE; padding: 3.6px 6px; }
        th { background: #F3EEFC; color: #22094E; font-weight: 700; text-align: left; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .tr-total td { background: #260B56; color: #FFF; font-weight: 800; border-color: #260B56; }
        .foot { margin-top: 8px; padding-top: 6px; border-top: 1px solid #E5DCF3; display: flex; justify-content: space-between; font-size: 9px; color: #6E5F8A; }
        @media print { body { background: #FFF; } .toolbar { display: none !important; } .sheet { margin: 0; padding: 0; box-shadow: none; border-radius: 0; max-width: none; } }
      </style></head><body>
      <div class="toolbar">
        <div><strong>${isMulti ? `รายงานสถิติย่อยรายสังกัดครบทุกหน่วยงาน (${deepDiveList.length} หน้า A4)` : `รายงานเจาะลึกสถิติ: ${esc(deepDiveList[0].shortLabel)}`}</strong></div>
        <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึกเป็นไฟล์ PDF</button>
      </div>
      ${pagesHtml}
    </body></html>`);
    win.document.close();
  }

  async function exportAllAgenciesDetailedExcel(applications, scope) {
    if (typeof window.XLSX === 'undefined') {
      if (window.ExcelHelper && typeof window.ExcelHelper.ensureXlsxLoaded === 'function') {
        window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ Excel (.xlsx)...', 'info');
        await window.ExcelHelper.ensureXlsxLoaded();
      }
    }
    if (typeof window.XLSX === 'undefined') {
      window.App.toast('ไม่สามารถโหลดตัวสร้างไฟล์ Excel ได้ กรุณาใช้ปุ่ม CSV แทนครับ', 'err');
      return;
    }

    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const an = computeApplicantAnalytics(applications, scope);
    const activeAgencies = an.byAgencyOfficial.filter(ag => ag.total > 0);
    const deepDives = activeAgencies.map(ag => computeAgencyDeepDive(applications, scope, ag.agency));

    // ชีต 1: สรุป 16 สังกัด × 5 รางวัล
    const aoa1 = [['ลำดับ', 'สังกัดหน่วยงานทางการศึกษา', 'รางวัลอุบลคุรุคุณากรเพชรเสมา', 'รางวัลอุบลคุรุคุณากรราชธานี', 'รางวัลอุบลเสมาคุณูปการ', 'รางวัลอุบลเสมาปูชนียกร', 'รางวัลอุบลเสมาจริยากร', 'รวมทั้งสิ้น', 'ร้อยละ']];
    an.byAgencyOfficial.forEach((ag, i) => {
      const p = an.total > 0 ? Number(((ag.total / an.total) * 100).toFixed(2)) : 0;
      aoa1.push([i + 1, ag.agency, ag.PS, ag.RT, ag.KN, ag.PC, ag.JR, ag.total, p]);
    });
    aoa1.push(['', 'รวมทั้งสิ้น', an.byAward[0].count, an.byAward[1].count, an.byAward[2].count, an.byAward[3].count, an.byAward[4].count, an.total, 100]);
    const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
    ws1['!cols'] = [{ wch: 8 }, { wch: 46 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws1, '1_สรุป16สังกัด_5รางวัล');

    // ชีต 2: รายสังกัด × 5 รางวัล × 4 ประเภทบุคลากร
    const aoa2 = [['สังกัดหน่วยงานทางการศึกษา', 'ประเภทรางวัล', 'ประเภทผู้บริหาร', 'ประเภทครู', 'ประเภทบุคลากร', 'ประเภทศึกษานิเทศก์', 'อื่นๆ/ไม่ระบุ', 'รวมทั้งหมด', 'ผ่านการคัดเลือก']];
    deepDives.forEach(dd => {
      dd.awardByPType.forEach(r => {
        aoa2.push([
          dd.shortLabel, r.name,
          r.byPType['ประเภทผู้บริหาร'] || 0,
          r.byPType['ประเภทครู'] || 0,
          r.byPType['ประเภทบุคลากร'] || 0,
          r.byPType['ประเภทศึกษานิเทศก์'] || 0,
          r.byPType['อื่นๆ / ไม่ระบุ'] || 0,
          r.total, r.passed
        ]);
      });
      aoa2.push([
        `รวม ${dd.shortLabel}`, 'ทุกประเภทรางวัล',
        dd.pTypeTotals['ประเภทผู้บริหาร'] || 0,
        dd.pTypeTotals['ประเภทครู'] || 0,
        dd.pTypeTotals['ประเภทบุคลากร'] || 0,
        dd.pTypeTotals['ประเภทศึกษานิเทศก์'] || 0,
        dd.pTypeTotals['อื่นๆ / ไม่ระบุ'] || 0,
        dd.total, dd.passed
      ]);
    });
    const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
    ws2['!cols'] = [{ wch: 30 }, { wch: 30 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws2, '2_สังกัด_รางวัล_ประเภท');

    // ชีต 3: รายสังกัด × 10 กลุ่มสาระการเรียนรู้ × 5 ประเภทรางวัล (ประเภทครู)
    const aoa3 = [['สังกัดหน่วยงานทางการศึกษา', 'กลุ่มสาระการเรียนรู้ (ประเภทครู)', 'เพชรเสมา', 'ราชธานี', 'คุณูปการ', 'ปูชนียกร', 'จริยากร', 'รวม (ครู)']];
    deepDives.forEach(dd => {
      if (!dd.teacherTotal) return;
      dd.subjectByAward.forEach(sg => {
        aoa3.push([dd.shortLabel, sg.label, sg.PS, sg.RT, sg.KN, sg.PC, sg.JR, sg.total]);
      });
      aoa3.push([`รวมครู ${dd.shortLabel}`, 'ทุกกลุ่มสาระฯ', dd.subjectAwardTotals.PS, dd.subjectAwardTotals.RT, dd.subjectAwardTotals.KN, dd.subjectAwardTotals.PC, dd.subjectAwardTotals.JR, dd.teacherTotal]);
    });
    const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
    ws3['!cols'] = [{ wch: 30 }, { wch: 34 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws3, '3_สังกัด_10กลุ่มสาระ_รางวัล');

    // ชีต 4: สถานศึกษา / หน่วยงาน ย่อยในแต่ละสังกัด
    const aoa4 = [['สังกัดหน่วยงานทางการศึกษา', 'สถานศึกษา / หน่วยงาน', 'เพชรเสมา', 'ราชธานี', 'คุณูปการ', 'ปูชนียกร', 'จริยากร', 'รวมทั้งสิ้น']];
    deepDives.forEach(dd => {
      dd.topSchools.forEach(s => {
        aoa4.push([dd.shortLabel, s.school, s.PS, s.RT, s.KN, s.PC, s.JR, s.total]);
      });
    });
    const ws4 = XLSX.utils.aoa_to_sheet(aoa4);
    ws4['!cols'] = [{ wch: 30 }, { wch: 42 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws4, '4_สถานศึกษาแยกสังกัด');

    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    XLSX.writeFile(wb, `สถิติเจาะลึกรายสังกัดครบทุกมิติ_ศธจอุบล_2569_${stamp}.xlsx`);
    window.App.toast(`ส่งออก Excel รายสังกัดละเอียด 4 ชีต (${deepDives.length} สังกัด) เรียบร้อยแล้ว`, 'ok');
  }

  function exportAgencyMatrixCsv(an) {
    const rows = [
      ['ลำดับ', 'สังกัดหน่วยงานทางการศึกษา', 'รางวัลอุบลคุรุคุณากรเพชรเสมา', 'รางวัลอุบลคุรุคุณากรราชธานี', 'รางวัลอุบลเสมาคุณูปการ', 'รางวัลอุบลเสมาปูชนียกร', 'รางวัลอุบลเสมาจริยากร', 'รวมทั้งสิ้น', 'ร้อยละ']
    ];
    an.byAgencyOfficial.forEach((ag, idx) => {
      const p = an.total > 0 ? ((ag.total / an.total) * 100).toFixed(2) : '0.00';
      rows.push([idx + 1, ag.agency, ag.PS, ag.RT, ag.KN, ag.PC, ag.JR, ag.total, `${p}%`]);
    });
    rows.push(['', 'รวมทั้งสิ้น', an.byAward[0].count, an.byAward[1].count, an.byAward[2].count, an.byAward[3].count, an.byAward[4].count, an.total, '100.00%']);
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `สรุปสถิติผู้สมัครแยกตาม16สังกัด_ศธจอุบล_2569.csv`;
    a.click();
  }

  // ==========================================================================
  // Export แดชบอร์ดสถิติเป็นรูปภาพ PNG คมชัดพิเศษ (Canvas 2x Retina — ทำงานได้ทั้งคอมและ iOS Safari)
  // ==========================================================================
  async function generateAnalyticsSnapshotCanvas(an, nowDate) {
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

    const p2 = n => String(n).padStart(2, '0');
    const beYear = nowDate.getFullYear() + 543;
    const thaiMonth = U.THAI_MONTHS[nowDate.getMonth()] || '';
    const fullTimestamp = `ข้อมูล ณ วันที่ ${nowDate.getDate()} ${thaiMonth} ${beYear} เวลา ${p2(nowDate.getHours())}:${p2(nowDate.getMinutes())} น.`;
    const fileStamp = `${beYear}-${p2(nowDate.getMonth() + 1)}-${p2(nowDate.getDate())}_${p2(nowDate.getHours())}${p2(nowDate.getMinutes())}`;
    const scopeLabel = an.scope === 'qualified' ? 'เฉพาะผู้ผ่านคุณสมบัติขึ้นไป' : (an.scope === 'passed' ? 'เฉพาะผู้ผ่านการคัดเลือก' : 'ผู้สมัครทั้งหมดในระบบ');

    const W = 1360;
    const activeAgencies = an.byAgencyRanked.filter(a => a.total > 0);
    const agList = activeAgencies.length ? activeAgencies.slice(0, 16) : an.byAgencyRanked.slice(0, 10);
    const agCardH = 88 + agList.length * 36 + 24;
    const H = 1090 + agCardH + 80;
    const SCALE = 2;

    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    const FONT = '"Noto Sans Thai", "Google Sans", "Thonburi", "Tahoma", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';
    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };
    const drawTextL = (txt, x, y) => { ctx.textAlign = 'left'; ctx.fillText(String(txt ?? ''), x, y); };
    const drawTextC = (txt, cx, y) => {
      const s = String(txt ?? '');
      ctx.textAlign = 'left';
      ctx.fillText(s, cx - ctx.measureText(s).width / 2, y);
    };
    const drawTextR = (txt, rx, y) => {
      const s = String(txt ?? '');
      ctx.textAlign = 'left';
      ctx.fillText(s, rx - ctx.measureText(s).width, y);
    };

    // พื้นหลังครีม-ลาเวนเดอร์สะอาดหรู
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#F6F2FD');
    bgGrad.addColorStop(0.5, '#FAF8FD');
    bgGrad.addColorStop(1, '#FDF8EC');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Header แถบม่วงราชการ-ทอง
    const hdrH = 176;
    const hdrGrad = ctx.createLinearGradient(0, 0, W, hdrH);
    hdrGrad.addColorStop(0, '#22094E');
    hdrGrad.addColorStop(0.55, '#3B157E');
    hdrGrad.addColorStop(1, '#260B56');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, hdrH);
    ctx.fillStyle = '#E5BE4B';
    ctx.fillRect(0, hdrH - 4, W, 4);

    // 3 ตราหน่วยงาน
    const logos = [logoKsp, logoUbn, logoProv];
    logos.forEach((im, idx) => {
      const cx = 68 + idx * 66;
      const cy = 88;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.fill();
      if (im) {
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(im, cx - 23, cy - 23, 46, 46);
        ctx.restore();
      }
    });

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 32px ${FONT}`;
    drawTextL('สรุปสถิติผู้สมัครคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569', 260, 62);
    ctx.fillStyle = '#F6DF8F';
    ctx.font = `600 19px ${FONT}`;
    drawTextL('สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • งานวันครู ครั้งที่ 71 พ.ศ. 2570', 260, 102);
    ctx.fillStyle = '#E6DDF7';
    ctx.font = `500 16px ${FONT}`;
    drawTextL(`${fullTimestamp}  |  ขอบเขตข้อมูล: ${scopeLabel}`, 260, 136);

    // Row 1: 4 การ์ด KPI Bento (y = 204, h = 152)
    const padX = 40;
    const gap = 18;
    const kpiY = 204;
    const kpiH = 154;
    const kpiW = (W - padX * 2 - gap * 3) / 4;

    const kpis = [
      { royal: true, title: 'จำนวนผู้สมัครทั้งหมด', val: `${an.total.toLocaleString()} ราย`, sub1: `ตรวจเอกสารแล้ว ${an.reviewedPct}%`, sub2: `ผ่านคุณสมบัติ ${an.qualifiedTotal.toLocaleString()} • รอตรวจ ${an.statusPending.toLocaleString()}` },
      { royal: false, title: 'ผลการประเมิน (คณะกรรมการ)', val: `${an.evalHasScore.toLocaleString()} ราย`, sub1: `ผ่านการคัดเลือก ${an.statusPassed.toLocaleString()} ราย`, sub2: `สิทธิ์โอนราชธานี ${an.fallbackCount.toLocaleString()} • ไม่ผ่าน ${an.statusFailed.toLocaleString()}` },
      { royal: false, title: 'สถานภาพการปฏิบัติงาน', val: `${an.activeGovCount.toLocaleString()} / ${an.retiredCount.toLocaleString()}`, sub1: `ยังอยู่ในราชการ ${pct(an.activeGovCount, an.total)}%`, sub2: `เกษียณอายุราชการแล้ว ${pct(an.retiredCount, an.total)}%` },
      { royal: false, title: 'อายุราชการเฉลี่ย (เฉพาะในราชการ)', val: `${an.avgYears.toFixed(1)} ปี`, sub1: `≥ 20 ปี: ${an.tenureGe20.toLocaleString()} • 10–19 ปี: ${an.tenure10to19.toLocaleString()}`, sub2: `สูงสุด ${an.yearsMax.toFixed(0)} ปี${an.retiredCount > 0 ? ` • ไม่รวมเกษียณ ${an.retiredCount} ราย` : ` • < 10 ปี: ${an.tenureLt10.toLocaleString()} ราย`}` }
    ];

    kpis.forEach((k, i) => {
      const x = padX + i * (kpiW + gap);
      roundRect(x, kpiY, kpiW, kpiH, 18);
      if (k.royal) {
        const rg = ctx.createLinearGradient(x, kpiY, x + kpiW, kpiY + kpiH);
        rg.addColorStop(0, '#2B0D60');
        rg.addColorStop(1, '#5521A8');
        ctx.fillStyle = rg;
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#DDD3F0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = k.royal ? '#E5D8FA' : '#5D4F78';
      ctx.font = `600 15.5px ${FONT}`;
      drawTextL(k.title, x + 20, kpiY + 30);

      ctx.fillStyle = k.royal ? '#F9DF7E' : '#250B56';
      ctx.font = `800 34px ${FONT}`;
      drawTextL(k.val, x + 20, kpiY + 76);

      ctx.fillStyle = k.royal ? '#FFFFFF' : '#3C2D5A';
      ctx.font = `600 14px ${FONT}`;
      drawTextL(k.sub1, x + 20, kpiY + 114);
      ctx.fillStyle = k.royal ? '#D9CBF5' : '#6A5B86';
      ctx.font = `500 13.5px ${FONT}`;
      drawTextL(k.sub2, x + 20, kpiY + 136);
    });

    // Helper วาดกราฟ Donut ขอบหัวท้ายมน (Rounded Caps) บน Canvas
    const drawCanvasDonut = (cx, cy, radius, thickness, segs, centerBig, centerSmall) => {
      const circ = 2 * Math.PI * radius;
      const nonZero = segs.filter(s => Number(s.value || 0) > 0);
      const slots = computeRoundedDonutSlots(nonZero, circ, thickness, 7);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#EFEAF8';
      ctx.lineWidth = thickness;
      ctx.lineCap = 'butt';
      ctx.stroke();

      slots.forEach(sl => {
        ctx.beginPath();
        if (sl.fullCircle) {
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.lineCap = 'butt';
        } else {
          const startA = -Math.PI / 2 + (sl.startArc / radius);
          const endA = startA + (sl.segLen / radius);
          ctx.arc(cx, cy, radius, startA, endA);
          ctx.lineCap = 'round';
        }
        ctx.strokeStyle = sl.seg.color;
        ctx.lineWidth = thickness;
        ctx.stroke();
      });
      ctx.restore();

      ctx.fillStyle = '#250B56';
      ctx.font = `800 30px ${FONT}`;
      drawTextC(centerBig, cx, cy - 8);
      ctx.fillStyle = '#63557A';
      ctx.font = `600 14px ${FONT}`;
      drawTextC(centerSmall, cx, cy + 20);
    };

    // Row 2: การ์ด 5 ประเภทรางวัล (ซ้าย) + การ์ด 4 ประเภทบุคลากร (ขวา)
    const r2Y = kpiY + kpiH + 22;
    const r2H = 344;
    const halfW = (W - padX * 2 - gap) / 2;

    // ซ้าย: 5 ประเภทรางวัล
    roundRect(padX, r2Y, halfW, r2H, 20);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#DDD3F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#250B56';
    ctx.font = `700 20px ${FONT}`;
    drawTextL('สัดส่วนผู้สมัครแยกตาม 5 ประเภทรางวัล (ตามประกาศข้อ 2)', padX + 24, r2Y + 34);

    drawCanvasDonut(padX + 126, r2Y + 194, 78, 28, an.byAward.map(a => ({ value: a.count, color: a.color })), an.total.toLocaleString(), 'ผู้สมัครรวม');

    an.byAward.forEach((aw, idx) => {
      const ly = r2Y + 86 + idx * 48;
      const lx = padX + 244;
      const barW = halfW - 270;
      ctx.fillStyle = aw.color;
      ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#250B56';
      ctx.font = `600 15.5px ${FONT}`;
      drawTextL(aw.name, lx + 14, ly);

      ctx.fillStyle = '#250B56';
      ctx.font = `700 15.5px ${FONT}`;
      drawTextR(`${aw.count.toLocaleString()} ราย (${pct(aw.count, an.total)}%)`, padX + halfW - 24, ly);

      roundRect(lx + 14, ly + 15, barW - 14, 8, 4);
      ctx.fillStyle = '#EFEAF8'; ctx.fill();
      const fillW = an.total > 0 ? Math.max(aw.count > 0 ? 6 : 0, ((aw.count / an.total) * (barW - 14))) : 0;
      if (fillW > 0) {
        roundRect(lx + 14, ly + 15, fillW, 8, 4);
        ctx.fillStyle = aw.color; ctx.fill();
      }
    });

    // ขวา: 4 ประเภทบุคลากร
    const rx2 = padX + halfW + gap;
    roundRect(rx2, r2Y, halfW, r2H, 20);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#DDD3F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#250B56';
    ctx.font = `700 20px ${FONT}`;
    drawTextL('สัดส่วนผู้สมัครแยกตาม 4 ประเภทบุคลากร (แนบท้าย 1 ข้อ 4)', rx2 + 24, r2Y + 34);

    drawCanvasDonut(rx2 + 126, r2Y + 194, 78, 28, an.byPType.map(p => ({ value: p.count, color: p.color })), an.total.toLocaleString(), 'จำแนก 4 ประเภท');

    an.byPType.slice(0, 5).forEach((pt, idx) => {
      const ly = r2Y + 94 + idx * 52;
      const lx = rx2 + 244;
      const barW = halfW - 270;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#250B56';
      ctx.font = `600 16px ${FONT}`;
      drawTextL(pt.label, lx + 14, ly);

      ctx.fillStyle = '#250B56';
      ctx.font = `700 16px ${FONT}`;
      drawTextR(`${pt.count.toLocaleString()} ราย (${pct(pt.count, an.total)}%)`, rx2 + halfW - 24, ly);

      roundRect(lx + 14, ly + 16, barW - 14, 9, 4.5);
      ctx.fillStyle = '#EFEAF8'; ctx.fill();
      const fillW = an.total > 0 ? Math.max(pt.count > 0 ? 6 : 0, ((pt.count / an.total) * (barW - 14))) : 0;
      if (fillW > 0) {
        roundRect(lx + 14, ly + 16, fillW, 9, 4.5);
        ctx.fillStyle = pt.color; ctx.fill();
      }
    });

    // Row 3: 10 กลุ่มสาระประเภทครู (2 คอลัมน์ในกล่องกว้างเต็ม)
    const r3Y = r2Y + r2H + 22;
    const r3H = 310;
    roundRect(padX, r3Y, W - padX * 2, r3H, 20);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#DDD3F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#250B56';
    ctx.font = `700 20px ${FONT}`;
    drawTextL(`ประเภทครู แยกตาม 10 กลุ่มสาระการเรียนรู้ (รวมประเภทครู ${an.teacherTotal.toLocaleString()} ราย)`, padX + 24, r3Y + 34);

    const maxSubj = Math.max(1, ...an.bySubject.map(s => s.count));
    const colW = (W - padX * 2 - 48 - 36) / 2;
    an.bySubject.slice(0, 10).forEach((sg, idx) => {
      const col = idx < 5 ? 0 : 1;
      const row = idx % 5;
      const sx = padX + 24 + col * (colW + 36);
      const sy = r3Y + 78 + row * 44;

      ctx.fillStyle = '#250B56';
      ctx.font = `600 15px ${FONT}`;
      drawTextL(sg.label, sx, sy);
      ctx.fillStyle = '#4C1D95';
      ctx.font = `700 15px ${FONT}`;
      drawTextR(`${sg.count.toLocaleString()} ราย (${pct(sg.count, an.teacherTotal)}%)`, sx + colW, sy);

      roundRect(sx, sy + 14, colW, 8, 4);
      ctx.fillStyle = '#EFEAF8'; ctx.fill();
      const fw = sg.count > 0 ? Math.max(8, (sg.count / maxSubj) * colW) : 0;
      if (fw > 0) {
        roundRect(sx, sy + 14, fw, 8, 4);
        ctx.fillStyle = idx === 0 ? '#C8941A' : '#6D28D9'; ctx.fill();
      }
    });

    // Row 4: อันดับ 16 สังกัดหน่วยงานทางการศึกษา
    const r4Y = r3Y + r3H + 22;
    roundRect(padX, r4Y, W - padX * 2, agCardH, 20);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#DDD3F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#250B56';
    ctx.font = `700 20px ${FONT}`;
    drawTextL('จำนวนผู้สมัครแยกตามสังกัดหน่วยงานทางการศึกษาในจังหวัดอุบลราชธานี (เรียงมาก → น้อย)', padX + 24, r4Y + 34);

    const maxAg = Math.max(1, ...agList.map(x => x.total));
    const labelW = 360;
    const valW = 140;
    const trackX = padX + 58 + labelW;
    const trackW = W - padX * 2 - 58 - labelW - valW - 24;

    agList.forEach((ag, idx) => {
      const ay = r4Y + 78 + idx * 36;
      ctx.fillStyle = idx < 3 ? '#C8941A' : '#7C6C96';
      ctx.font = `700 15px ${FONT}`;
      drawTextC(String(idx + 1), padX + 36, ay);

      ctx.fillStyle = '#1E1138';
      ctx.font = `600 15px ${FONT}`;
      drawTextL(ag.shortLabel, padX + 58, ay);

      roundRect(trackX, ay - 7, trackW, 14, 7);
      ctx.fillStyle = '#EFEAF8'; ctx.fill();
      const fw = ag.total > 0 ? Math.max(8, (ag.total / maxAg) * trackW) : 0;
      if (fw > 0) {
        roundRect(trackX, ay - 7, fw, 14, 7);
        const bg = ctx.createLinearGradient(trackX, ay, trackX + fw, ay);
        if (idx < 3) {
          bg.addColorStop(0, '#3B0F8C'); bg.addColorStop(1, '#C8941A');
        } else {
          bg.addColorStop(0, '#5B21B6'); bg.addColorStop(1, '#8B5CF6');
        }
        ctx.fillStyle = bg; ctx.fill();
      }

      ctx.fillStyle = '#250B56';
      ctx.font = `700 15px ${FONT}`;
      drawTextR(`${ag.total.toLocaleString()} (${pct(ag.total, an.total)}%)`, W - padX - 24, ay);
    });

    // Footer
    ctx.fillStyle = '#5D4F78';
    ctx.font = `600 15px ${FONT}`;
    drawTextL('กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • โทร. 045-959-660 ต่อ 105', padX, H - 36);
    drawTextR('ubnpeo-award.github.io/award2569 • LINE OA: @695mmoke', W - padX, H - 36);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      fileName: `สรุปสถิติผู้สมัคร_ศธจอุบล_2569_${fileStamp}.png`,
      fullTimestamp
    };
  }

  async function openAnalyticsSnapshotPngModal(an) {
    window.App.openModal(`
      <div class="modal-header">
        <h3>${U.icon('image', 18)} บันทึกภาพสรุปสถิติผู้สมัคร (PNG คมชัดพิเศษ)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="text-align:center; padding:32px;">
        <div class="spinner" style="margin:0 auto 12px;"></div>
        <p style="margin:0; color:var(--ink-secondary);">กำลังเรนเดอร์ภาพอินโฟกราฟิกสถิติผู้สมัครความละเอียดสูง (Retina 2x)...</p>
      </div>
    `);

    try {
      const snap = await generateAnalyticsSnapshotCanvas(an, new Date());
      window.App.openModal(`
        <div class="modal-header">
          <h3>${U.icon('image', 18)} ภาพสรุปสถิติผู้สมัคร (PNG) — ${esc(snap.fullTimestamp)}</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body" style="background:#F3EEF9; text-align:center;">
          <img src="${snap.dataUrl}" alt="ภาพสรุปสถิติผู้สมัคร" style="max-width:100%; height:auto; border-radius:12px; box-shadow:0 12px 34px rgba(30,10,68,0.16); border:1px solid #DCD2EE;">
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-gold" id="btnDlAnalyticsPng">${U.icon('download', 16)} ดาวน์โหลดไฟล์ PNG</button>
          <button type="button" class="btn btn-primary" id="btnCopyAnalyticsPng">${U.icon('clipboard', 16)} คัดลอกภาพวางใน LINE</button>
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิด</button>
        </div>
      `);

      document.querySelector('#btnDlAnalyticsPng')?.addEventListener('click', () => {
        const a = document.createElement('a');
        a.href = snap.dataUrl;
        a.download = snap.fileName;
        a.click();
        window.App.toast('ดาวน์โหลดภาพสรุปสถิติเรียบร้อยแล้ว', 'ok');
      });

      document.querySelector('#btnCopyAnalyticsPng')?.addEventListener('click', async () => {
        try {
          const blob = await (await fetch(snap.dataUrl)).blob();
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          window.App.toast('คัดลอกภาพแล้ว กดวาง (Ctrl+V) ใน LINE ได้ทันที', 'ok');
        } catch (err) {
          window.App.toast('เบราว์เซอร์ไม่รองรับคัดลอกภาพอัตโนมัติ กรุณากด “ดาวน์โหลดไฟล์ PNG” แทนครับ', 'info');
        }
      });
    } catch (err) {
      window.App.toast('สร้างภาพไม่สำเร็จ: ' + err.message, 'err');
    }
  }

  // ==========================================================================
  // พิมพ์รายงานสรุปสถิติผู้สมัคร (A4 PDF ทางการ พร้อมกราฟ SVG และตาราง 16 สังกัด × 5 รางวัล)
  // ==========================================================================
  function printApplicantAnalyticsPdf(an) {
    const logoKsp = new URL('assets/logo-ksp.png', window.location.href).href;
    const logoUbn = new URL('assets/logo-ubnpeo.png', window.location.href).href;
    const logoProv = new URL('assets/logo-ubon.png', window.location.href).href;
    const nowStr = U.formatThaiDateTime(new Date().toISOString());
    const pct = (v, tot) => tot > 0 ? ((v / tot) * 100).toFixed(1) : '0.0';
    const scopeLabel = an.scope === 'qualified' ? 'เฉพาะผู้ผ่านคุณสมบัติขึ้นไป' : (an.scope === 'passed' ? 'เฉพาะผู้ผ่านการคัดเลือก' : 'ผู้สมัครทั้งหมดในระบบ (ไม่รวมยกเลิก)');
    const maxSubj = Math.max(1, ...an.bySubject.map(s => s.count));

    const win = window.open('', '_blank', 'width=1020,height=920');
    if (!win) {
      window.App.toast('กรุณาอนุญาต Pop-up เพื่อเปิดหน้ารายงาน PDF (A4)', 'err');
      return;
    }

    const awardSvg = buildSvgDonut(an.byAward.map(a => ({ label: a.name, value: a.count, color: a.color })), an.total.toLocaleString(), 'ผู้สมัครรวม', 156);
    const pTypeSvg = buildSvgDonut(an.byPType.map(p => ({ label: p.label, value: p.count, color: p.color })), an.total.toLocaleString(), '4 ประเภท', 156);

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>รายงานสรุปสถิติผู้สมัครคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569</title>
<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@500;700&family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 11mm 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; font-family: 'Noto Sans Thai','Google Sans',sans-serif; color: #1C132C; background: #EEEAF6; font-size: 11.5px; line-height: 1.48; }
  .toolbar { position: sticky; top: 0; z-index: 10; background: #260B56; color: #FFF; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  .toolbar button { background: #E5BE4B; color: #1C0842; border: none; padding: 9px 20px; border-radius: 8px; font-weight: 700; font-family: inherit; cursor: pointer; font-size: 13.5px; }
  .sheet { max-width: 210mm; margin: 14px auto; background: #FFF; padding: 13mm 14mm 15mm; box-shadow: 0 8px 32px rgba(24,8,56,0.12); border-radius: 10px; }
  .hdr { text-align: center; border-bottom: 2.5px solid #2D1063; padding-bottom: 10px; margin-bottom: 12px; }
  .logos { display: flex; justify-content: center; gap: 12px; margin-bottom: 6px; }
  .logos img { width: 42px; height: 42px; object-fit: contain; }
  .hdr h1 { margin: 0 0 2px; font-size: 16px; color: #260B56; }
  .hdr .sub { font-size: 12px; color: #4A1F91; font-weight: 600; }
  .hdr .meta { font-size: 10.5px; color: #5E5078; margin-top: 3px; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
  .kpi { border: 1px solid #DDD3F0; border-radius: 10px; padding: 8px 10px; background: #FAF8FE; }
  .kpi.royal { background: linear-gradient(135deg,#280C5C,#4E1F9E); color: #FFF; border-color: #280C5C; }
  .kpi .lbl { font-size: 10px; opacity: 0.85; }
  .kpi .val { font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; margin: 2px 0; color: #260B56; }
  .kpi.royal .val { color: #F9DF7E; }
  .kpi .sm { font-size: 9.8px; color: #5E5078; }
  .kpi.royal .sm { color: #E8DFFA; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
  .box { border: 1px solid #DDD3F0; border-radius: 10px; padding: 10px 12px; background: #FFFFFF; break-inside: avoid; }
  .box h2 { margin: 0 0 8px; font-size: 12.5px; color: #260B56; border-bottom: 1px solid #EFEAF8; padding-bottom: 5px; }
  .donut-wrap { display: flex; align-items: center; gap: 10px; }
  .leg { list-style: none; margin: 0; padding: 0; flex: 1; font-size: 10.5px; }
  .leg li { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 3px 0; border-bottom: 1px dashed #F1ECF9; }
  .leg li:last-child { border-bottom: none; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; flex-shrink: 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .subj-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; }
  .s-row { font-size: 10.5px; }
  .s-top { display: flex; justify-content: space-between; margin-bottom: 2px; }
  .s-bar { height: 6px; background: #EFEAF8; border-radius: 99px; overflow: hidden; }
  .s-fill { height: 100%; background: #5B21B6; border-radius: 99px; }
  table { width: 100%; border-collapse: collapse; font-size: 10.2px; margin-top: 6px; }
  th, td { border: 1px solid #D9CFE9; padding: 4.5px 6px; }
  th { background: #F3EEFC; color: #22094E; font-weight: 700; }
  tfoot td { background: #280C5C; color: #FFF; font-weight: 700; }
  .sign-row { margin-top: 18px; display: flex; justify-content: flex-end; break-inside: avoid; }
  .sign-box { text-align: center; width: 250px; font-size: 11px; line-height: 1.75; }
  .page-break { page-break-before: always; break-before: page; }
  @media print {
    body { background: #FFF; }
    .toolbar { display: none !important; }
    .sheet { margin: 0; padding: 0; box-shadow: none; border-radius: 0; max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>รายงานสรุปสถิติผู้สมัครคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569 (ฉบับพิมพ์ A4 / PDF)</strong>
      <div style="font-size:11.5px; color:#E8DCFA;">เลือกเครื่องพิมพ์เป็น “บันทึกเป็น PDF (Save as PDF)” และเปิด “กราฟิกพื้นหลัง (Background graphics)”</div>
    </div>
    <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึกเป็นไฟล์ PDF</button>
  </div>
  <div class="sheet">
    <header class="hdr">
      <div class="logos">
        <img src="${esc(logoKsp)}" alt="">
        <img src="${esc(logoUbn)}" alt="">
        <img src="${esc(logoProv)}" alt="">
      </div>
      <h1>รายงานสรุปสถิติผู้สมัครเข้ารับการคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569</h1>
      <div class="sub">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • งานวันครู ครั้งที่ 71 พ.ศ. 2570</div>
      <div class="meta">ข้อมูล ณ วันที่ ${esc(nowStr)} • ขอบเขตข้อมูล: ${esc(scopeLabel)}</div>
    </header>

    <div class="kpi-row">
      <div class="kpi royal">
        <div class="lbl">จำนวนผู้สมัครรวม</div>
        <div class="val">${an.total.toLocaleString()} ราย</div>
        <div class="sm">ตรวจแล้ว ${an.reviewedPct}% • ผ่านคุณสมบัติ ${an.qualifiedTotal.toLocaleString()}</div>
      </div>
      <div class="kpi">
        <div class="lbl">ประเมินคะแนนแล้ว</div>
        <div class="val">${an.evalHasScore.toLocaleString()} ราย</div>
        <div class="sm">ผ่านคัดเลือก ${an.statusPassed.toLocaleString()} • โอนราชธานี ${an.fallbackCount.toLocaleString()}</div>
      </div>
      <div class="kpi">
        <div class="lbl">สถานภาพปฏิบัติงาน</div>
        <div class="val">${an.activeGovCount.toLocaleString()} / ${an.retiredCount.toLocaleString()}</div>
        <div class="sm">ในราชการ ${pct(an.activeGovCount, an.total)}% • เกษียณ ${pct(an.retiredCount, an.total)}%</div>
      </div>
      <div class="kpi">
        <div class="lbl">อายุราชการเฉลี่ย (ในราชการ)</div>
        <div class="val">${an.avgYears.toFixed(1)} ปี</div>
        <div class="sm">สูงสุด ${an.yearsMax.toFixed(0)} ปี • ≥20 ปี: ${an.tenureGe20.toLocaleString()}${an.retiredCount > 0 ? ` • ไม่รวมเกษียณ ${an.retiredCount}` : ''}</div>
      </div>
    </div>

    <div class="two-col">
      <div class="box">
        <h2>1. จำแนกตาม 5 ประเภทรางวัล (ตามประกาศข้อ 2)</h2>
        <div class="donut-wrap">
          ${awardSvg}
          <ul class="leg">
            ${an.byAward.map(aw => `<li><span><i class="dot" style="background:${aw.color};"></i>${esc(aw.name)}</span><strong class="num">${aw.count.toLocaleString()} (${pct(aw.count, an.total)}%)</strong></li>`).join('')}
          </ul>
        </div>
      </div>
      <div class="box">
        <h2>2. จำแนกตาม 4 ประเภทบุคลากร (แนบท้าย 1 ข้อ 4)</h2>
        <div class="donut-wrap">
          ${pTypeSvg}
          <ul class="leg">
            ${an.byPType.map(pt => `<li><span><i class="dot" style="background:${pt.color};"></i>${esc(pt.label)}</span><strong class="num">${pt.count.toLocaleString()} (${pct(pt.count, an.total)}%)</strong></li>`).join('')}
          </ul>
        </div>
      </div>
    </div>

    <div class="box" style="margin-bottom:12px;">
      <h2>3. ประเภทครู จำแนกตาม 10 กลุ่มสาระการเรียนรู้ (รวม ${an.teacherTotal.toLocaleString()} ราย — ประกาศข้อ 4.2)</h2>
      <div class="subj-grid">
        ${an.bySubject.slice(0, 10).map(sg => `
          <div class="s-row">
            <div class="s-top"><span>${esc(sg.label)}</span><strong class="num">${sg.count.toLocaleString()} ราย (${pct(sg.count, an.teacherTotal)}%)</strong></div>
            <div class="s-bar"><div class="s-fill" style="width:${Math.round((sg.count / maxSubj) * 100)}%;"></div></div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="box">
      <h2>4. ตารางสรุปจำนวนผู้สมัคร จำแนกตาม 16 หน่วยงานทางการศึกษา × 5 ประเภทรางวัล</h2>
      <table>
        <thead>
          <tr>
            <th style="width:26px; text-align:center;">ที่</th>
            <th>สังกัดหน่วยงานทางการศึกษา (แนบท้ายประกาศ 1 ข้อ 2)</th>
            <th class="num">เพชรเสมา</th>
            <th class="num">ราชธานี</th>
            <th class="num">คุณูปการ</th>
            <th class="num">ปูชนียกร</th>
            <th class="num">จริยากร</th>
            <th class="num">รวม</th>
            <th class="num">ร้อยละ</th>
          </tr>
        </thead>
        <tbody>
          ${an.byAgencyOfficial.map((ag, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td>${esc(ag.agency)}</td>
              <td class="num">${ag.PS.toLocaleString()}</td>
              <td class="num">${ag.RT.toLocaleString()}</td>
              <td class="num">${ag.KN.toLocaleString()}</td>
              <td class="num">${ag.PC.toLocaleString()}</td>
              <td class="num">${ag.JR.toLocaleString()}</td>
              <td class="num"><strong>${ag.total.toLocaleString()}</strong></td>
              <td class="num">${pct(ag.total, an.total)}%</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2">รวมทั้งสิ้นทุกสังกัดในจังหวัดอุบลราชธานี</td>
            <td class="num">${an.byAward[0].count.toLocaleString()}</td>
            <td class="num">${an.byAward[1].count.toLocaleString()}</td>
            <td class="num">${an.byAward[2].count.toLocaleString()}</td>
            <td class="num">${an.byAward[3].count.toLocaleString()}</td>
            <td class="num">${an.byAward[4].count.toLocaleString()}</td>
            <td class="num">${an.total.toLocaleString()}</td>
            <td class="num">100.0%</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="sign-row">
      <div class="sign-box">
        <div>รายงานข้อมูลจากระบบคัดเลือกออนไลน์</div>
        <div style="margin-top:24px;">(..........................................................)</div>
        <div>กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div>
        <div>วันที่ .......... / .................... / 2569</div>
      </div>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  }

  // ==========================================================================
  // PART 2: การ์ดสรุปผลการพิจารณาฯ ดีไซน์ใหม่ Glassmorphism Profile Card Detail
  // (2 คอลัมน์สมดุล ข้อความจัดชิดเสมอกันทุกฟิลด์ + คะแนนรายข้อเรียงข้อคนละบรรทัด + พิมพ์ A4 & บันทึก PNG)
  // ==========================================================================
  function getStatusPillMeta(status) {
    if (status === 'ผ่านการคัดเลือก') return { bg: '#DCFCE7', fg: '#166534', bd: '#86EFAC', label: 'ผ่านการคัดเลือก' };
    if (status === 'ไม่ผ่านการคัดเลือก' || status === 'ไม่ผ่านคุณสมบัติ') return { bg: '#FEE2E2', fg: '#991B1B', bd: '#FCA5A5', label: status };
    if (status === 'ผ่านคุณสมบัติ-รอคัดเลือก') return { bg: '#EDE9FE', fg: '#4C1D95', bd: '#C4B5FD', label: 'ผ่านคุณสมบัติ (รอคัดเลือก)' };
    if (status === 'ขอเอกสารเพิ่มเติม') return { bg: '#FEF3C7', fg: '#92400E', bd: '#FCD34D', label: 'ขอเอกสารเพิ่มเติม' };
    return { bg: '#F1F5F9', fg: '#334155', bd: '#CBD5E1', label: status || 'รอพิจารณา' };
  }

  function buildGlassProfileCardInnerHtml(app, opts = {}) {
    const anonymizeJudges = !!opts.anonymizeJudges;
    const forPrint = !!opts.forPrint;
    const evals = Array.isArray(opts.evaluations) ? opts.evaluations : (app.evaluations || []);
    const hist = anonymizeJudges ? [] : (app.evaluationHistory || []);
    const award = D.getAwardByCode(opts.awardCode || app.awardCode);
    const awardCode = award.code;
    const isPassFailOnly = awardCode === 'JR' || (opts.isPassFailOnly === true);
    const photoSrc = opts.photoSrc || app.photoUrl || U.avatarPlaceholder(app.fullName);
    const stMeta = getStatusPillMeta(app.status);
    const nomineeStatus = String(app.nomineeStatus || '').includes('เกษียณ') ? 'เกษียณอายุราชการแล้ว' : 'ยังอยู่ในราชการ';
    const avgScoreNum = opts.avgScore !== undefined ? opts.avgScore : app.avgScore;
    const evalCount = opts.evalCount !== undefined ? opts.evalCount : (app.evalCount || evals.length || 0);
    const scoreDisplay = isPassFailOnly
      ? (app.status === 'ผ่านการคัดเลือก' ? 'ผ่าน' : (evalCount > 0 ? 'ไม่ผ่าน' : '-'))
      : (avgScoreNum !== '' && avgScoreNum !== null && avgScoreNum !== undefined ? Number(avgScoreNum).toFixed(avgScoreNum % 1 === 0 ? 0 : 2) : '-');
    const citizenText = app.citizenId
      ? (anonymizeJudges ? U.maskCitizenId(app.citizenId) : U.formatCitizenId(app.citizenId))
      : '-';

    const fmtPhone = (p) => (U.formatThaiPhone ? U.formatThaiPhone(p) : (p || '-'));
    const subCatLabel = app.subCategory ? String(app.subCategory).replace('พลศึกษาและสุขศึกษา', 'สุขศึกษาและพลศึกษา') : '';
    const profileFields = [
      { label: 'ตำแหน่ง / วิทยฐานะ', value: `${app.position || '-'}${app.academicRank ? ` (${app.academicRank})` : ''}` },
      { label: 'ประเภทบุคลากร / กลุ่มสาระฯ', value: `${app.personnelType || '-'}${subCatLabel ? ` • ${subCatLabel}` : ''}` },
      { label: 'สถานศึกษา / หน่วยงาน', value: app.schoolOrOrg || '-' },
      { label: 'หน่วยงานต้นสังกัด (16 สังกัด)', value: app.agency || '-' },
      { label: 'เลขประจำตัวประชาชน', value: citizenText, tabular: true },
      { label: 'โทรศัพท์ / อีเมลติดต่อ', value: `${fmtPhone(app.phone)}${app.email ? ` • ${app.email}` : ''}`, tabular: true },
      { label: 'วันที่บรรจุ / เริ่มปฏิบัติงาน', value: app.startDate ? U.formatThaiDate(app.startDate) : '-', tabular: true },
      { label: 'วันที่ดำรงตำแหน่งปัจจุบัน', value: app.positionStartDate ? U.formatThaiDate(app.positionStartDate) : '-', tabular: true }
    ];

    if (awardCode === 'PC' && (app.nominatorName || app.nominatorType)) {
      profileFields.push({
        label: 'ข้อมูลผู้เสนอชื่อ (ปูชนียกร)',
        value: `${app.nominatorType ? app.nominatorType + ': ' : ''}${app.nominatorName || '-'}${app.nominatorOrg ? ` (${app.nominatorOrg})` : ''}${app.nominatorPhone ? ` • โทร. ${fmtPhone(app.nominatorPhone)}` : ''}`,
        full: true
      });
    }
    if (awardCode === 'JR' && app.supervisorName) {
      profileFields.push({
        label: 'ผู้บังคับบัญชาผู้รับรอง (จริยากร)',
        value: `${app.supervisorName}${app.supervisorPosition ? ` • ${app.supervisorPosition}` : ''}${app.supervisorPhone ? ` • โทร. ${fmtPhone(app.supervisorPhone)}` : ''}`,
        full: true
      });
    }

    return `
      <div class="gp-shell ${forPrint ? 'gp-print-mode' : ''}">
        <!-- แถบหัวการ์ดทางการ Glassmorphism -->
        <header class="gp-banner">
          <div class="gp-banner-left">
            <div class="gp-seals">
              <img src="${esc(opts.logoKsp || 'assets/logo-ksp.png')}" alt="คุรุสภา">
              <img src="${esc(opts.logoUbn || 'assets/logo-ubnpeo.png')}" alt="ศธจ.อุบลราชธานี">
              <img src="${esc(opts.logoProv || 'assets/logo-ubon.png')}" alt="จังหวัดอุบลราชธานี">
            </div>
            <div class="gp-banner-text">
              <div class="gp-banner-title"><span class="tw">แบบสรุปผลการพิจารณา</span><wbr><span class="tw">คัดเลือกรางวัลบุคลากรดีเด่น</span> <span class="tw">ประจำปี 2569</span></div>
              <div class="gp-banner-sub"><span class="tw">สำนักงานเลขาธิการคุรุสภา</span> <span class="tw">ร่วมกับ</span> <span class="tw">สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</span> <span class="tw">และจังหวัดอุบลราชธานี</span> • <span class="tw">งานวันครู ครั้งที่ 71</span></div>
            </div>
          </div>
          <div class="gp-edition-pill">${anonymizeJudges ? 'ฉบับผู้สมัคร (สงวนนามกรรมการ)' : 'ฉบับคณะกรรมการ / แอดมิน'}</div>
        </header>

        <!-- โครงสร้าง 2 คอลัมน์ Glassmorphism Profile Detail -->
        <div class="gp-grid">
          <!-- ซ้าย: โปรไฟล์ผู้สมัคร + คะแนนเฉลี่ย + สรุปสถานะ -->
          <aside class="gp-sidebar">
            <div class="gp-avatar-ring">
              <img src="${esc(photoSrc)}" alt="${esc(app.fullName)}" class="gp-avatar" onerror="this.src='${U.avatarPlaceholder(app.fullName)}'">
              <span class="gp-avatar-dot" style="background:${app.status === 'ผ่านการคัดเลือก' ? '#16A34A' : '#D4A628'};"></span>
            </div>

            <div class="gp-code-tag tabular">${esc(app.appCode)}</div>
            <h2 class="gp-fullname">${esc(app.fullName)}</h2>
            <div class="gp-award-name">${esc(app.awardName || award.name)}</div>
            ${app.originalAwardName ? `<div class="gp-transfer-note">โอนสิทธิ์จาก ${esc(app.originalAwardName)}</div>` : ''}

            <!-- กล่องคะแนนเฉลี่ยเด่น -->
            <div class="gp-score-hero">
              <div class="gp-sh-label">${isPassFailOnly ? 'ผลการพิจารณาคัดเลือก' : 'คะแนนเฉลี่ยรวม'}</div>
              <div class="gp-sh-val tabular">${esc(scoreDisplay)}${!isPassFailOnly && scoreDisplay !== '-' ? '<small>/100</small>' : ''}</div>
              <div class="gp-sh-meta">${evalCount > 0 ? `ประเมินแล้ว ${evalCount} กรรมการ` : 'รอผลการประเมิน'}</div>
              <div class="gp-status-chip" style="background:${stMeta.bg}; color:${stMeta.fg}; border-color:${stMeta.bd};">${esc(stMeta.label)}</div>
            </div>

            <!-- รายการคุณสมบัติย่อเรียงชิดซ้ายเป็นระเบียบแบบ Profile Rail -->
            <ul class="gp-rail-list">
              <li>
                <span class="gp-rail-k">สถานภาพการปฏิบัติงาน</span>
                <strong class="gp-rail-v">${esc(nomineeStatus)}</strong>
              </li>
              <li>
                <span class="gp-rail-k">อายุงานถึง 25 ธ.ค. 2569</span>
                <strong class="gp-rail-v tabular">${esc(app.serviceText || '-')}</strong>
              </li>
              <li>
                <span class="gp-rail-k">วัน-เวลาที่ยื่นใบสมัคร</span>
                <strong class="gp-rail-v tabular">${U.formatThaiDateTime(app.createdAt)}</strong>
              </li>
              ${!anonymizeJudges ? `
                <li>
                  <span class="gp-rail-k">ผู้ตรวจเอกสารเบื้องต้น</span>
                  <strong class="gp-rail-v">${esc(app.staffReviewer || 'ยังไม่ระบุ')}</strong>
                </li>
              ` : ''}
            </ul>
          </aside>

          <!-- ขวา: การ์ดโปรไฟล์ข้อมูล 2 คอลัมน์เสมอกัน + การ์ดคะแนนรายกรรมการเรียงข้อคนละบรรทัด -->
          <div class="gp-main">
            <!-- Card 1: ข้อมูลผู้สมัครและประวัติการปฏิบัติงาน -->
            <section class="gp-glass-card">
              <h3 class="gp-card-title">ข้อมูลผู้สมัครและประวัติการปฏิบัติงาน</h3>
              <div class="gp-fields-grid">
                ${profileFields.map(f => `
                  <div class="gp-field ${f.full ? 'gp-field-full' : ''}">
                    <span class="gp-field-label">${esc(f.label)}</span>
                    <div class="gp-field-box ${f.tabular ? 'tabular' : ''}">${esc(f.value)}</div>
                  </div>
                `).join('')}
              </div>

              ${app.summaryHighlight ? `
                <div class="gp-highlight-block">
                  <span class="gp-field-label">สรุปความโดดเด่นและผลงานเชิงประจักษ์</span>
                  <div class="gp-highlight-text">${esc(app.summaryHighlight)}</div>
                </div>
              ` : ''}

              ${!anonymizeJudges && (app.staffReviewer || app.staffNote) ? `
                <div class="gp-staff-strip">
                  <div><strong>บันทึกเจ้าหน้าที่ตรวจสอบเอกสาร:</strong> ${esc(app.staffReviewer || '-')}${app.staffReviewedAt ? ` <span class="tabular">(ตรวจเมื่อ ${U.formatThaiDateTime(app.staffReviewedAt)})</span>` : ''}</div>
                  ${app.staffNote ? `<div class="gp-staff-note"><strong>หมายเหตุ:</strong> ${esc(app.staffNote)}</div>` : ''}
                </div>
              ` : ''}
            </section>

            <!-- Card 2: รายละเอียดคะแนนการพิจารณาแยกตามกรรมการ (เรียงข้อคนละบรรทัด) -->
            <section class="gp-glass-card">
              <div class="gp-card-title-row">
                <h3 class="gp-card-title" style="margin:0;">รายละเอียดคะแนนการพิจารณาแยกตามกรรมการผู้ประเมิน</h3>
                <span class="gp-judge-count tabular">${evals.length} ท่าน</span>
              </div>

              ${evals.length ? `
                <div class="gp-judges-stack">
                  ${evals.map((ev, idx) => {
                    const judgeTitle = anonymizeJudges ? (ev.judgeLabel || `กรรมการคนที่ ${idx + 1}`) : (ev.committeeName || `กรรมการคนที่ ${idx + 1}`);
                    const isPass = ev.decision === 'ผ่านเกณฑ์';
                    const evalTime = ev.updatedAt || ev.evaluatedAt;
                    return `
                      <div class="gp-judge-card">
                        <div class="gp-judge-head">
                          <div>
                            <div class="gp-judge-name">${esc(judgeTitle)}</div>
                            ${!anonymizeJudges && evalTime ? `<div class="gp-judge-time tabular">บันทึกเมื่อ ${U.formatThaiDateTime(evalTime)}</div>` : ''}
                          </div>
                          <div class="gp-judge-right">
                            <span class="gp-judge-total tabular">${ev.evalMode === 'passfail' ? 'ผ่าน/ไม่ผ่าน' : `${ev.totalScore} / ${ev.maxScore}`}</span>
                            <span class="gp-verdict ${isPass ? 'pass' : 'fail'}">${esc(ev.decision || '-')}</span>
                          </div>
                        </div>
                        ${renderDomainLinesCompactHtml(ev, awardCode)}
                        ${ev.comment && String(ev.comment).trim() && String(ev.comment).trim() !== '-' ? `
                          <div class="gp-judge-comment"><strong>ความเห็นกรรมการ:</strong> ${esc(ev.comment)}</div>
                        ` : ''}
                        ${!anonymizeJudges && Number(ev.revisionCount || 0) > 0 ? `
                          <div class="gp-judge-rev">แก้ไขคะแนนแล้ว ${ev.revisionCount} ครั้ง • เหตุผลล่าสุด: ${esc(ev.lastEditReason || '-')}</div>
                        ` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div class="gp-empty-eval">ยังไม่มีผลการประเมินคะแนนจากคณะกรรมการ</div>
              `}

              ${hist.length ? `
                <div class="gp-history-box">
                  <div class="gp-history-title">ประวัติการแก้ไขคะแนนย้อนหลัง (${hist.length} ครั้ง)</div>
                  <table class="gp-hist-table">
                    <thead><tr><th>ครั้งที่</th><th>กรรมการผู้แก้ไข</th><th>คะแนนเดิม → ใหม่</th><th>เหตุผลการแก้ไข</th><th>เวลา</th></tr></thead>
                    <tbody>
                      ${hist.map(h => `
                        <tr>
                          <td class="tabular">${esc(h.revisionNo)}</td>
                          <td>${esc(h.committeeName)}</td>
                          <td class="tabular">${esc(h.oldTotalScore)} → <strong>${esc(h.newTotalScore)}</strong></td>
                          <td>${esc(h.editReason)}</td>
                          <td class="tabular">${U.formatThaiDateTime(h.editedAt)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              ` : ''}
            </section>
          </div>
        </div>

        <footer class="gp-footer">
          <span>* การพิจารณาตัดสินของคณะกรรมการคัดเลือกให้ถือเป็นที่สุด${anonymizeJudges ? ' (สงวนนามคณะกรรมการผู้ประเมินตามระเบียบทางราชการ)' : ''}</span>
          <span>กลุ่มบริหารงานบุคคล ศธจ.อุบลราชธานี • โทร. 045-959-660 ต่อ 105</span>
        </footer>
      </div>
    `;
  }

  // ==========================================================================
  // หน้าต่างพิมพ์การ์ดสรุปผลการพิจารณา A4 สไตล์ Glassmorphism Profile Card Detail
  // ==========================================================================
  function openPrintableGlassEvalCard(app, opts = {}) {
    const anonymizeJudges = !!opts.anonymizeJudges;
    const logoKsp = new URL('assets/logo-ksp.png', window.location.href).href;
    const logoUbn = new URL('assets/logo-ubnpeo.png', window.location.href).href;
    const logoProv = new URL('assets/logo-ubon.png', window.location.href).href;
    const innerHtml = buildGlassProfileCardInnerHtml(app, {
      ...opts,
      forPrint: true,
      logoKsp,
      logoUbn,
      logoProv
    });

    const win = window.open('', '_blank', 'width=1020,height=960');
    if (!win) {
      window.App.toast('กรุณาอนุญาต Pop-up ของเบราว์เซอร์เพื่อเปิดการ์ดสรุปผลการพิจารณา', 'err');
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>แบบสรุปผลการพิจารณา ${esc(app.appCode)} — ${esc(app.fullName)}</title>
<link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@500;600;700&family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    font-family: 'Noto Sans Thai', 'Google Sans', sans-serif;
    color: #1F1235;
    background: radial-gradient(circle at 12% 10%, #E7DCFB 0%, transparent 42%), radial-gradient(circle at 88% 85%, #F7ECCD 0%, transparent 42%), #F1EDF8;
    min-height: 100vh;
  }
  .tabular { font-variant-numeric: tabular-nums; }
  .tw { display: inline-block; white-space: nowrap; }
  .toolbar {
    position: sticky; top: 0; z-index: 20;
    background: linear-gradient(135deg, #240A52 0%, #3E1782 100%);
    color: #FFF; padding: 12px 22px;
    display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
    border-bottom: 2px solid #E5BE4B;
  }
  .toolbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .toolbar button {
    border: none; border-radius: 9px; padding: 9px 18px; font-family: inherit;
    font-size: 13.5px; font-weight: 700; cursor: pointer;
  }
  .btn-print { background: linear-gradient(135deg, #F0CE5E, #D4A628); color: #1B093F; }
  .btn-close { background: rgba(255,255,255,0.16); color: #FFF; border: 1px solid rgba(255,255,255,0.28) !important; }
  .sheet-wrap { max-width: 214mm; margin: 16px auto 28px; padding: 0 8px; }

  /* Glassmorphism Profile Card Detail */
  .gp-shell {
    background:
      radial-gradient(ellipse 68% 55% at 8% 12%, rgba(124, 58, 237, 0.14) 0%, transparent 56%),
      radial-gradient(ellipse 60% 50% at 94% 88%, rgba(212, 166, 40, 0.16) 0%, transparent 56%),
      linear-gradient(145deg, rgba(255, 255, 255, 0.92) 0%, rgba(248, 245, 255, 0.90) 60%, rgba(253, 249, 239, 0.92) 100%);
    border: 1.5px solid rgba(109, 40, 217, 0.22);
    border-radius: 22px;
    overflow: hidden;
    box-shadow: 0 22px 54px rgba(32, 12, 74, 0.14);
  }
  .gp-banner {
    background: linear-gradient(120deg, #240A52 0%, #44198F 58%, #2E1065 100%);
    color: #FFF;
    padding: 15px 20px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    border-bottom: 2.5px solid #E5BE4B;
  }
  .gp-banner-left { display: flex; align-items: center; gap: 12px; }
  .gp-seals { display: flex; gap: 6px; flex-shrink: 0; }
  .gp-seals img { width: 34px; height: 34px; border-radius: 50%; background: #FFF; padding: 2px; object-fit: contain; }
  .gp-banner-title { font-size: 14.5px; font-weight: 800; color: #FFF; line-height: 1.28; }
  .gp-banner-sub { font-size: 10.5px; color: #EFE6FF; margin-top: 2px; }
  .gp-edition-pill {
    font-size: 10.5px; font-weight: 700; color: #1E0A47;
    background: linear-gradient(135deg, #F5DA7C, #D8AA2A);
    padding: 5px 11px; border-radius: 99px; white-space: nowrap; flex-shrink: 0;
  }
  .gp-grid {
    display: grid;
    grid-template-columns: 228px 1fr;
    gap: 14px;
    padding: 16px;
    align-items: start;
  }
  .gp-sidebar {
    background: rgba(255, 255, 255, 0.84);
    border: 1px solid rgba(109, 40, 217, 0.15);
    border-radius: 16px;
    padding: 18px 14px 14px;
    text-align: center;
    box-shadow: 0 6px 20px rgba(40, 16, 90, 0.06);
  }
  .gp-avatar-ring {
    position: relative; width: 98px; height: 98px; margin: 0 auto 10px;
    padding: 3px; border-radius: 50%;
    background: linear-gradient(135deg, #5B21B6, #E5BE4B);
  }
  .gp-avatar { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; background: #2E1065; border: 2px solid #FFF; display: block; }
  .gp-avatar-dot { position: absolute; right: 4px; bottom: 4px; width: 16px; height: 16px; border-radius: 50%; border: 2.5px solid #FFF; }
  .gp-code-tag {
    display: inline-block; font-size: 11px; font-weight: 700;
    color: #4C1D95; background: #F1EAFF; border: 1px solid #D8C7FA;
    padding: 2px 10px; border-radius: 99px; margin-bottom: 6px;
  }
  .gp-fullname { margin: 0 0 3px; font-size: 15.5px; font-weight: 800; color: #22094E; line-height: 1.3; }
  .gp-award-name { font-size: 11.5px; font-weight: 700; color: #6D28D9; line-height: 1.35; }
  .gp-transfer-note { font-size: 10px; color: #92400E; background: #FEF3C7; border-radius: 6px; padding: 3px 6px; margin-top: 5px; font-weight: 600; }
  .gp-score-hero {
    margin: 12px 0;
    padding: 12px 10px;
    border-radius: 14px;
    background: linear-gradient(145deg, #270C5A 0%, #4C1D95 100%);
    color: #FFF;
  }
  .gp-sh-label { font-size: 10.5px; color: #E4D7FC; }
  .gp-sh-val { font-size: 30px; font-weight: 800; color: #F9DF7E; line-height: 1.1; margin: 2px 0; }
  .gp-sh-val small { font-size: 13px; color: #E4D7FC; font-weight: 600; }
  .gp-sh-meta { font-size: 10.5px; color: #DCD0F7; margin-bottom: 7px; }
  .gp-status-chip {
    display: inline-block; font-size: 11px; font-weight: 700;
    padding: 3px 10px; border-radius: 99px; border: 1px solid transparent;
  }
  .gp-rail-list { list-style: none; margin: 0; padding: 0; text-align: left; display: flex; flex-direction: column; gap: 6px; }
  .gp-rail-list li {
    background: #F7F4FC; border: 1px solid #EAE2F8; border-radius: 9px;
    padding: 7px 10px;
  }
  .gp-rail-k { display: block; font-size: 10px; color: #6B5D85; }
  .gp-rail-v { display: block; font-size: 11.5px; color: #22094E; font-weight: 700; margin-top: 1px; line-height: 1.35; }

  .gp-main { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .gp-glass-card {
    background: rgba(255, 255, 255, 0.86);
    border: 1px solid rgba(109, 40, 217, 0.14);
    border-radius: 16px;
    padding: 14px 16px;
    box-shadow: 0 6px 20px rgba(40, 16, 90, 0.05);
  }
  .gp-card-title-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .gp-card-title { margin: 0 0 10px; font-size: 13.5px; font-weight: 800; color: #22094E; }
  .gp-judge-count { font-size: 11px; font-weight: 700; color: #4C1D95; background: #EFE8FF; padding: 2px 9px; border-radius: 99px; }

  .gp-fields-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
  .gp-field { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .gp-field-full { grid-column: 1 / -1; }
  .gp-field-label { font-size: 10.5px; font-weight: 600; color: #675882; }
  .gp-field-box {
    background: #F6F3FB;
    border: 1px solid #E7DFF5;
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 11.8px;
    font-weight: 600;
    color: #1F1235;
    line-height: 1.4;
    word-break: break-word;
  }
  .gp-highlight-block { margin-top: 10px; display: flex; flex-direction: column; gap: 3px; }
  .gp-highlight-text {
    background: #FAF8FE; border: 1px solid #E9E2F6; border-radius: 8px;
    padding: 8px 10px; font-size: 11.2px; color: #36294F; line-height: 1.55; white-space: pre-line;
  }
  .gp-staff-strip {
    margin-top: 9px; padding: 7px 10px; border-radius: 8px;
    background: #F5F0FF; border: 1px solid #DECFF8; font-size: 11px; color: #352357; line-height: 1.48;
  }
  .gp-staff-note { margin-top: 2px; color: #4C1D95; }

  /* การ์ดคะแนนรายกรรมการ เรียงข้อคนละบรรทัด */
  .gp-judges-stack { display: flex; flex-direction: column; gap: 10px; }
  .gp-judge-card {
    background: #FAF8FE; border: 1px solid #E4DBF6; border-radius: 12px; padding: 10px 12px;
    break-inside: avoid;
  }
  .gp-judge-head {
    display: flex; justify-content: space-between; align-items: center; gap: 8px;
    padding-bottom: 7px; margin-bottom: 7px; border-bottom: 1px solid #E8E0F6;
  }
  .gp-judge-name { font-size: 12.5px; font-weight: 800; color: #250B56; }
  .gp-judge-time { font-size: 10px; color: #6E6088; }
  .gp-judge-right { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
  .gp-judge-total { font-size: 13.5px; font-weight: 800; color: #3B0F8C; }
  .gp-verdict { font-size: 10.5px; font-weight: 700; padding: 2px 9px; border-radius: 99px; }
  .gp-verdict.pass { background: #DCFCE7; color: #166534; }
  .gp-verdict.fail { background: #FEE2E2; color: #991B1B; }

  .gp-domain-stack { display: flex; flex-direction: column; gap: 5px; }
  .gp-domain-line {
    display: grid;
    grid-template-columns: 56px 1fr 76px 52px;
    align-items: center;
    gap: 8px;
    font-size: 11.2px;
    padding: 3px 0;
  }
  .gp-dl-code { font-weight: 700; color: #5B21B6; white-space: nowrap; }
  .gp-dl-name { color: #2D2047; font-weight: 500; }
  .gp-dl-bar-wrap { height: 6px; background: #E7DFF6; border-radius: 99px; overflow: hidden; display: block; }
  .gp-dl-bar-fill { height: 100%; display: block; background: linear-gradient(90deg, #5B21B6, #D4A628); border-radius: 99px; }
  .gp-dl-score { font-weight: 800; color: #22094E; text-align: right; white-space: nowrap; }
  .gp-judge-comment { margin-top: 7px; padding-top: 6px; border-top: 1px dashed #E2D8F4; font-size: 11px; color: #3D3058; }
  .gp-judge-rev { margin-top: 4px; font-size: 10px; color: #92400E; font-weight: 600; }
  .gp-empty-eval { text-align: center; padding: 16px; color: #746690; font-size: 12px; }

  .gp-history-box { margin-top: 10px; padding-top: 8px; border-top: 1px solid #E8E0F6; }
  .gp-history-title { font-size: 11.5px; font-weight: 700; color: #92400E; margin-bottom: 5px; }
  .gp-hist-table { width: 100%; border-collapse: collapse; font-size: 10.2px; }
  .gp-hist-table th, .gp-hist-table td { border: 1px solid #E2D8F4; padding: 4px 6px; text-align: left; }
  .gp-hist-table th { background: #F4EEFD; color: #250B56; }

  .gp-footer {
    padding: 10px 18px;
    background: rgba(36, 10, 82, 0.05);
    border-top: 1px solid rgba(109, 40, 217, 0.14);
    display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
    font-size: 10.2px; color: #594B74; font-weight: 600;
  }

  @media print {
    body { background: #FFF; }
    .toolbar { display: none !important; }
    .sheet-wrap { margin: 0; padding: 0; max-width: none; }
    .gp-shell { box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>แบบสรุปผลการพิจารณาคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569 — ${esc(app.appCode)}</strong>
      <div style="font-size:11.5px; color:#E8DCFA;">แนะนำ: ในหน้าพิมพ์ติ๊กเปิด “กราฟิกพื้นหลัง (Background graphics)” เพื่อให้สี Glassmorphism คมชัดสวยงาม</div>
    </div>
    <div class="toolbar-actions">
      <button type="button" class="btn-print" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF (A4)</button>
      <button type="button" class="btn-close" onclick="window.close()">ปิดหน้าต่าง</button>
    </div>
  </div>
  <div class="sheet-wrap">${innerHtml}</div>
</body>
</html>`);
    win.document.close();
  }

  // ==========================================================================
  // PART 3: แท็บเฉพาะผู้ดูแลระบบ (ADMIN ONLY) — ศูนย์คัดกรองยอดพร้อมส่งร้านผลิต (เทียบผลประเมิน + ตรวจชื่อ + เทียบยอดโอน)
  // คัดกรองผู้ที่ยังไม่ตรวจชื่อ–สกุล / คำนำหน้าผิดปกติ / โอนขาด–โอนเกิน / ไม่ผ่านประเมิน ออกก่อน เพื่อให้เห็นยอดพร้อมส่งร้านผลิตจริง 100%
  // ==========================================================================
  let auditFilterBucket = 'ready';
  let auditFilterAward = 'ALL';
  let auditSearchQuery = '';
  let auditExcludeEarlyUnverified = true;
  let auditPage = 1;

  // เวลาที่เปิดใช้งานช่องบังคับติ๊กรับรองตัวสะกดชื่อ–สกุล (#chkConfirmNameLiability) ในหน้าตอบรับ
  const NAME_CHECK_CUTOFF_MS = Date.parse('2027-01-01T02:30:00+07:00');

  function parseAuditSlips(conf) {
    if (!conf) return [];
    let arr = [];
    if (conf.slipsJson) {
      try {
        const parsed = typeof conf.slipsJson === 'string' ? JSON.parse(conf.slipsJson) : conf.slipsJson;
        if (Array.isArray(parsed)) arr = parsed;
      } catch (e) {}
    }
    if (arr.length) return arr;
    const legacyUrl = String(conf.slipUrl || '').trim();
    if (legacyUrl) {
      return [{
        slipNo: 1,
        url: legacyUrl,
        payerName: 'สลิปเดิมในระบบ',
        bankName: '-',
        transferDate: '',
        transferTime: '',
        amount: Number(conf.totalAmount || conf.plaqueAmount || 0),
        legacy: true
      }];
    }
    return [];
  }

  function parseAuditNameCorrection(app) {
    if (!app || !app.nameCorrectionJson) return null;
    try {
      const obj = typeof app.nameCorrectionJson === 'string' ? JSON.parse(app.nameCorrectionJson) : app.nameCorrectionJson;
      return obj && obj.requestedFullName ? obj : null;
    } catch (e) { return null; }
  }

  function inspectNameReadiness(app, conf, excludeEarlyUnverified) {
    const reasons = [];
    const knownPrefixes = ['ว่าที่ร้อยตรีหญิง', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยโทหญิง', 'ว่าที่ร้อยโท', 'ว่าที่ร้อยเอกหญิง', 'ว่าที่ร้อยเอก', 'นางสาว', 'นาย', 'นาง', 'ดร.', 'ผศ.', 'รศ.', 'ศ.', 'พระครู', 'พระมหา'];
    const p = String((app && app.prefix) || '').trim();
    const f = String((app && app.firstName) || '').trim();
    const appFull = String((app && app.fullName) || '').trim();
    const confFull = String((conf && conf.confirmedFullName) || appFull || '').trim();
    const nc = parseAuditNameCorrection(app);

    if (nc && nc.status === 'pending') {
      reasons.push({ code: 'pending_fix', label: `มีคำขอแก้ชื่อ/กลุ่มสาระรออนุมัติ (ขอแก้เป็น “${nc.requestedFullName}”)` });
    }
    if (!confFull || confFull === '-') {
      reasons.push({ code: 'empty_name', label: 'ไม่พบชื่อ–สกุลที่จะสลักบนโล่' });
    } else {
      if (p === 'อื่นๆ' || confFull.startsWith('อื่นๆ')) {
        reasons.push({ code: 'other_prefix', label: 'คำนำหน้ายังเป็นคำว่า “อื่นๆ”' });
      }
      const noSp = confFull.replace(/\s+/g, '');
      if (/^(นายนาย|นางนาง|นางสาวนางสาว|ว่าที่ร้อยตรีว่าที่ร้อยตรี|ดร\.ดร\.)/.test(noSp)) {
        reasons.push({ code: 'dup_prefix', label: 'คำนำหน้าซ้ำซ้อนในชื่อเต็ม' });
      } else if (p && f && f.startsWith(p) && f.length > p.length) {
        reasons.push({ code: 'dup_prefix', label: `คำนำหน้าซ้ำ (“${p}” ซ้ำในช่องชื่อจริง)` });
      } else {
        const hasKnownPrefix = knownPrefixes.some(k => confFull.startsWith(k));
        if (!hasKnownPrefix) {
          reasons.push({ code: 'missing_prefix', label: 'ไม่พบคำนำหน้าชื่อมาตรฐาน (โปรดตรวจสอบคำนำหน้า)' });
        }
      }
      if (/\s{2,}/.test(confFull) || !confFull.includes(' ')) {
        reasons.push({ code: 'spacing', label: 'เว้นวรรคระหว่างชื่อ–นามสกุลผิดปกติ' });
      }
      if (/[0-9]/.test(confFull)) {
        reasons.push({ code: 'chars', label: 'มีตัวเลขปนในชื่อ–สกุล' });
      }
    }
    if (appFull && confFull) {
      const nApp = appFull.replace(/\s+/g, ' ').trim();
      const nConf = confFull.replace(/\s+/g, ' ').trim();
      if (nApp !== nConf) {
        reasons.push({ code: 'mismatch_app', label: `ชื่อบนใบตอบรับไม่ตรงกับชื่อใบสมัคร (“${nApp}”)` });
      }
    }

    // ตรวจสอบว่าผู้สมัครได้ผ่านขั้นตอนติ๊กยืนยันความถูกต้องของชื่อ–สกุลแล้วหรือยัง (รอบหลัง 1 ม.ค. 2570 เวลา 02:30 น. บังคับติ๊กทุกคน)
    const tsRaw = String((conf && (conf.updatedAt || conf.confirmedAt)) || '').trim();
    const tsMs = tsRaw ? Date.parse(tsRaw.includes('T') ? tsRaw : (tsRaw.replace(' ', 'T') + '+07:00')) : NaN;
    const isPreCutoffEarly = !isNaN(tsMs) && tsMs < NAME_CHECK_CUTOFF_MS;
    const hasApprovedCorrection = !!(nc && nc.status === 'approved');
    const nameConfirmedByUser = !isPreCutoffEarly || hasApprovedCorrection;
    if (excludeEarlyUnverified && !nameConfirmedByUser) {
      reasons.push({ code: 'unverified_early', label: 'ตอบรับล่วงหน้าก่อนเปิดช่องบังคับติ๊กยืนยันชื่อ–สกุล (ยังไม่ยืนยันตัวสะกด)' });
    }

    return {
      ok: reasons.length === 0,
      isPreCutoffEarly,
      nameConfirmedByUser,
      hasPendingFix: !!(nc && nc.status === 'pending'),
      reasons
    };
  }

  function computeConfirmAuditData(applications, confirmations, settings, opts = {}) {
    const excludeEarly = opts.excludeEarlyUnverified !== undefined ? !!opts.excludeEarlyUnverified : auditExcludeEarlyUnverified;
    const appByCode = {};
    (applications || []).forEach(a => {
      const code = String(a.appCode || '').trim().toUpperCase();
      if (code) appByCode[code] = a;
    });

    const certFeeDef = Number(settings?.certFeeAmount) > 0 ? Number(settings.certFeeAmount) : 100;
    const plaqueFeeDef = Number(settings?.plaqueFeeAmount) > 0 ? Number(settings.plaqueFeeAmount) : 1000;
    const plaqueBoxFeeDef = Number(settings?.plaqueBoxFeeAmount) > 0 ? Number(settings.plaqueBoxFeeAmount) : 1200;
    const shipFeeDef = Number(settings?.shippingFeeAmount) > 0 ? Number(settings.shippingFeeAmount) : 100;

    const rows = (confirmations || []).map(c => {
      const code = String(c.appCode || '').trim().toUpperCase();
      const app = appByCode[code] || null;
      const appStatus = app ? String(app.status || '').trim() : 'ไม่พบใบสมัครในระบบ';
      const att = String(c.attendanceType || '');
      const isPostal = att.includes('ไปรษณีย์') || Number(c.shippingFee || 0) > 0;

      const wantCert = String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0;
      const wantPlaque = String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
      const wantPlaqueBox = String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;

      const cf = Number(c.certFee || 0) > 0 ? Number(c.certFee) : (wantCert ? certFeeDef : 0);
      const pf = Number(c.plaqueFee || 0) > 0 ? Number(c.plaqueFee) : (wantPlaque ? plaqueFeeDef : 0);
      const pbf = Number(c.plaqueBoxFee || 0) > 0 ? Number(c.plaqueBoxFee) : (wantPlaqueBox ? plaqueBoxFeeDef : 0);
      const sf = Number(c.shippingFee || 0) > 0 ? Number(c.shippingFee) : (isPostal ? shipFeeDef : 0);
      const amount = Number(c.totalAmount || c.plaqueAmount || 0) > 0 ? Number(c.totalAmount || c.plaqueAmount) : (cf + pf + pbf + sf);

      const items = [];
      if (wantCert) items.push(`เกียรติบัตร (${cf})`);
      if (wantPlaque) items.push(`โล่รางวัล (${pf.toLocaleString()})`);
      if (wantPlaqueBox) items.push(`โล่พร้อมกล่อง (${pbf.toLocaleString()})`);
      if (isPostal) items.push(`ไปรษณีย์ (+${sf})`);

      // 1. ตรวจสอบผลประเมินคัดเลือก
      const isFallback = !!(app && (String(app.psFallbackEligible).toUpperCase() === 'TRUE' || app.originalAwardCode === 'PS'));
      let bucket = 'pending';
      let bucketLabel = 'รอผลประเมินจากคณะกรรมการ';
      if (!app || appStatus === 'ไม่ผ่านการคัดเลือก' || appStatus === 'ไม่ผ่านคุณสมบัติ' || appStatus === 'ยกเลิก') {
        bucket = 'failed';
        bucketLabel = app ? appStatus : 'ไม่พบใบสมัคร/ถูกยกเลิก';
      } else if (isFallback && appStatus !== 'ผ่านการคัดเลือก') {
        bucket = 'fallback';
        bucketLabel = 'ได้สิทธิ์โอนรับรางวัลราชธานี';
      } else if (appStatus === 'ผ่านการคัดเลือก') {
        bucket = 'passed';
        bucketLabel = 'ผ่านการคัดเลือกแล้ว';
      }

      // 2. ตรวจสอบยอดโอนสลิป (ตรงยอด / โอนขาด / โอนเกิน / ไม่มีสลิป)
      const slips = parseAuditSlips(c);
      const slipCount = slips.length;
      const isAllLegacy = slipCount > 0 && slips.every(s => s.legacy);
      const slipSum = isAllLegacy
        ? amount
        : (slipCount > 0
            ? Math.round(slips.reduce((sum, s) => sum + Number(s.amount || 0), 0) * 100) / 100
            : Number(c.slipTotalAmount || 0));
      const payDiff = Math.round((slipSum - amount) * 100) / 100;
      let payStatus = 'match';
      if (slipCount === 0) payStatus = 'missing';
      else if (isAllLegacy) payStatus = 'legacy';
      else if (Math.abs(payDiff) < 0.01) payStatus = 'match';
      else if (payDiff < 0) payStatus = 'short';
      else payStatus = 'over';
      const payOk = payStatus === 'match' || payStatus === 'legacy';

      // 3. ตรวจสอบความถูกต้องของคำนำหน้า ชื่อ–สกุล และรายการที่จอง
      const nameCheck = inspectNameReadiness(app, c, excludeEarly);
      const awardObj = D.getAwardByCode(c.awardCode || (app && app.awardCode) || '');
      const awardCode = awardObj.code || String(c.awardCode || '').toUpperCase();
      const isPsCertOnly = awardCode === 'PS' && !wantPlaque && !wantPlaqueBox;
      const isDoublePlaque = wantPlaque && wantPlaqueBox;

      const blockReasons = [];
      if (bucket === 'failed') blockReasons.push({ group: 'eval', text: `ไม่ผ่านประเมิน/ยกเลิก (${bucketLabel})` });
      else if (bucket === 'fallback') blockReasons.push({ group: 'eval', text: 'รอตรวจยืนยันโอนสิทธิ์รางวัลราชธานี' });
      else if (bucket === 'pending') blockReasons.push({ group: 'eval', text: 'ยังรอผลประเมินจากคณะกรรมการ' });

      if (payStatus === 'short') blockReasons.push({ group: 'pay', text: `โอนขาด -${Math.abs(payDiff).toLocaleString()} บาท` });
      else if (payStatus === 'over') blockReasons.push({ group: 'pay', text: `โอนเกิน +${payDiff.toLocaleString()} บาท` });
      else if (payStatus === 'missing') blockReasons.push({ group: 'pay', text: 'ยังไม่พบไฟล์สลิปการโอนเงิน' });

      if (isPsCertOnly) blockReasons.push({ group: 'name', text: 'รางวัลเพชรเสมาจองเฉพาะเกียรติบัตร (ยังไม่สมบูรณ์)' });
      if (isDoublePlaque) blockReasons.push({ group: 'name', text: 'ติ๊กโล่ทั้ง 2 แบบพร้อมกัน (1,000 + 1,200 บ.) — โปรดตรวจยืนยัน' });
      nameCheck.reasons.forEach(nr => blockReasons.push({ group: 'name', text: nr.label }));

      const shopReady = blockReasons.length === 0;
      const hasEvalBlock = bucket !== 'passed';
      const hasPayBlock = !payOk;
      const hasNameBlock = !nameCheck.ok || isPsCertOnly || isDoublePlaque;

      let priority = 5;
      if (hasEvalBlock && bucket === 'failed') priority = 0;
      else if (hasPayBlock) priority = 1;
      else if (hasNameBlock) priority = 2;
      else if (hasEvalBlock) priority = 3;
      else priority = 4;

      const actionAdvice = shopReady
        ? '✓ พร้อมส่งร้านผลิตโล่/เกียรติบัตรได้ทันที'
        : blockReasons.map(x => x.text).join(' • ');

      const plaqueTitle = U.buildPlaqueTitleText(Object.assign({}, app || {}, c));
      const personnelType = (app && app.personnelType) || '';
      const subCategory = U.formatSubCategoryLabel((app && app.subCategory) || '');

      return {
        appCode: code,
        fullName: c.confirmedFullName || (app && app.fullName) || '-',
        position: c.confirmedPosition || (app && app.position) || '-',
        schoolOrOrg: c.confirmedOrg || (app && app.schoolOrOrg) || '-',
        agency: (app && app.agency) || '-',
        phone: U.formatThaiPhone(c.shippingPhone || c.phone || (app && app.phone) || ''),
        awardCode,
        awardName: awardObj.name || c.awardName || (app && app.awardName) || '-',
        personnelType,
        subCategory,
        plaqueTitle,
        appStatus,
        avgScore: app && app.avgScore !== '' && app.avgScore !== undefined ? app.avgScore : '-',
        evalCount: app ? Number(app.evalCount || 0) : 0,
        evalFailCount: app ? Number(app.evalFailCount || 0) : 0,
        attendanceType: att || '-',
        isPostal,
        proxyName: c.proxyName || '',
        proxyPhone: U.formatThaiPhone(c.proxyPhone || ''),
        shippingAddress: c.shippingAddress || '',
        shippingPhone: U.formatThaiPhone(c.shippingPhone || ''),
        payerType: c.payerType || 'ผู้ได้รับรางวัล',
        wantCert,
        wantPlaque,
        wantPlaqueBox,
        wantCertificateText: c.wantCertificate || (wantCert ? `ประสงค์รับเกียรติบัตร (${cf} บาท)` : 'ไม่รับเกียรติบัตร'),
        wantPlaqueText: c.wantPlaque || (wantPlaque ? `ประสงค์รับโล่รางวัล (${pf.toLocaleString()} บาท)` : 'ไม่รับโล่รางวัล'),
        wantPlaqueBoxText: c.wantPlaqueBox || (wantPlaqueBox ? `ประสงค์รับโล่พร้อมกล่อง (${pbf.toLocaleString()} บาท)` : 'ไม่รับโล่พร้อมกล่อง'),
        itemsSummary: items.join(' + ') || '-',
        amount,
        slips,
        slipCount,
        slipSum,
        payDiff,
        payStatus,
        payOk,
        hasSlip: slipCount > 0,
        slipUrl: String(c.slipUrl || (slips[0] && slips[0].url) || '').trim(),
        confirmedAt: c.confirmedAt || c.updatedAt || '',
        updatedAt: c.updatedAt || c.confirmedAt || '',
        bucket,
        bucketLabel,
        nameCheck,
        isPsCertOnly,
        isDoublePlaque,
        hasEvalBlock,
        hasPayBlock,
        hasNameBlock,
        blockReasons,
        shopReady,
        priority,
        actionAdvice,
        app,
        conf: c
      };
    });

    // เรียงรายการตาม priority (มีปัญหาขึ้นก่อนเมื่อดูทั้งหมด / เรียงตามรหัสเมื่อดูพร้อมผลิต)
    rows.sort((a, b) => (a.priority - b.priority) || a.appCode.localeCompare(b.appCode));

    const summarize = (arr) => ({
      count: arr.length,
      amount: arr.reduce((s, x) => s + x.amount, 0),
      certCount: arr.filter(x => x.wantCert).length,
      plaqueCount: arr.filter(x => x.wantPlaque).length,
      plaqueBoxCount: arr.filter(x => x.wantPlaqueBox).length,
      postalCount: arr.filter(x => x.isPostal).length,
      rows: arr
    });

    const ready = summarize(rows.filter(r => r.shopReady));
    const excluded = summarize(rows.filter(r => !r.shopReady));
    const payBlocked = summarize(rows.filter(r => r.hasPayBlock));
    const payShort = summarize(rows.filter(r => r.payStatus === 'short'));
    const payOver = summarize(rows.filter(r => r.payStatus === 'over'));
    const payMissing = summarize(rows.filter(r => r.payStatus === 'missing'));
    const nameBlocked = summarize(rows.filter(r => r.hasNameBlock));
    const earlyUnverifiedCount = rows.filter(r => !r.nameCheck.nameConfirmedByUser).length;
    const failed = summarize(rows.filter(r => r.bucket === 'failed'));
    const fallback = summarize(rows.filter(r => r.bucket === 'fallback'));
    const pending = summarize(rows.filter(r => r.bucket === 'pending'));
    const passed = summarize(rows.filter(r => r.bucket === 'passed'));
    const totalAmount = rows.reduce((s, x) => s + x.amount, 0);

    return {
      rows, ready, excluded,
      payBlocked, payShort, payOver, payMissing,
      nameBlocked, earlyUnverifiedCount,
      failed, fallback, pending, passed,
      totalCount: rows.length, totalAmount
    };
  }

  function renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm) {
    if (portalData?.user?.role !== 'admin') {
      host.innerHTML = `<div class="notice err">${U.icon('lock', 18)}<div><strong>สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น</strong> — บัญชีอื่นไม่สามารถเข้าดูข้อมูลการตรวจสอบยอดตอบรับเทียบผลประเมินได้</div></div>`;
      return;
    }

    const audit = computeConfirmAuditData(portalData.applications || [], portalData.confirmations || [], portalData.settings || {}, {
      excludeEarlyUnverified: auditExcludeEarlyUnverified
    });
    const nowStr = U.formatThaiDateTime(new Date().toISOString());

    const filtered = audit.rows.filter(r => {
      if (auditFilterBucket === 'ready' && !r.shopReady) return false;
      if (auditFilterBucket === 'excluded' && r.shopReady) return false;
      if (auditFilterBucket === 'pay_issue' && !r.hasPayBlock) return false;
      if (auditFilterBucket === 'name_issue' && !r.hasNameBlock) return false;
      if (auditFilterBucket === 'failed' && r.bucket !== 'failed' && r.bucket !== 'fallback') return false;
      if (auditFilterBucket === 'pending' && r.bucket !== 'pending') return false;
      if (auditFilterBucket === 'passed' && r.bucket !== 'passed') return false;
      if (auditFilterAward !== 'ALL' && r.awardCode !== auditFilterAward) return false;
      if (auditSearchQuery) {
        const q = auditSearchQuery.toLowerCase();
        const hay = `${r.appCode} ${r.fullName} ${r.position} ${r.plaqueTitle} ${r.schoolOrOrg} ${r.agency} ${r.phone} ${r.awardName} ${r.actionAdvice}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // ชุดยอดพร้อมส่งร้านผลิต (คำนึงถึงตัวกรองประเภทรางวัลถ้าเลือกเจาะจง 1 รางวัล แต่ไม่รวมรายการที่มีปัญหาเด็ดขาด!)
    const shopReadyForExport = audit.ready.rows.filter(r => auditFilterAward === 'ALL' || r.awardCode === auditFilterAward);
    const readyTotalPlaques = audit.ready.plaqueCount + audit.ready.plaqueBoxCount;
    const filteredAmount = filtered.reduce((s, r) => s + r.amount, 0);

    const perPage = 50;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (auditPage > totalPages) auditPage = totalPages;
    if (auditPage < 1) auditPage = 1;
    const startIdx = (auditPage - 1) * perPage;
    const pageSlice = filtered.slice(startIdx, startIdx + perPage);

    const renderPayBadge = (r) => {
      if (r.payStatus === 'match') return '<span class="badge badge-green">✓ ตรงยอดครบถ้วน</span>';
      if (r.payStatus === 'legacy') return `<span class="badge badge-purple">สลิปเดิม (${r.amount.toLocaleString()} บ.)</span>`;
      if (r.payStatus === 'short') return `<span class="badge badge-red">โอนขาด -${Math.abs(r.payDiff).toLocaleString()} บ.</span>`;
      if (r.payStatus === 'over') return `<span class="badge badge-amber">โอนเกิน +${r.payDiff.toLocaleString()} บ.</span>`;
      return '<span class="badge badge-red">ยังไม่พบสลิป</span>';
    };

    host.innerHTML = `
      <div class="bento-analytics-shell">
        <div class="bento-topbar">
          <div class="bento-topbar-title">
            <h2>${U.icon('shield', 21)} <span class="tw">ตรวจสอบผู้จองตอบรับรางวัล</span> <span class="tw">คัดกรองพร้อมส่งร้านผลิต</span> <span class="badge badge-red" style="font-size:0.74rem;">ลับเฉพาะแอดมิน (Admin Only)</span></h2>
            <p class="bento-topbar-sub">คัดกรองผู้ที่ยังไม่ได้ตรวจชื่อ–สกุล / คำนำหน้าผิดปกติ / โอนขาด–โอนเกิน / ไม่ผ่านประเมิน ออกอัตโนมัติ เพื่อให้ได้ยอดสุทธิที่พร้อมส่งร้านโล่และเกียรติบัตรทันที • <span class="tabular">อัปเดต ${esc(nowStr)}</span></p>
          </div>
          <div class="bento-topbar-actions">
            <button type="button" class="btn btn-line-green btn-sm" id="btnAuditExportShopExcel" style="font-weight:700;">
              ${U.icon('download', 15)} ส่งออก Excel สั่งร้านโล่ (พร้อมผลิต ${shopReadyForExport.length.toLocaleString()} ราย)
            </button>
            <button type="button" class="btn btn-gold btn-sm" id="btnAuditExportPng">${U.icon('image', 15)} บันทึกภาพสรุป (PNG)</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnAuditPrintPdf">${U.icon('printer', 15)} พิมพ์รายงาน A4</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnAuditExportCsv">${U.icon('download', 15)} Export CSV (ตามกรอง)</button>
          </div>
        </div>

        <!-- การ์ด KPI 4 ใบ: ยอดพร้อมส่งร้านผลิตจริง vs กลุ่มถูกคัดกรองออก (การเงิน / ตรวจชื่อ / ผลประเมิน) -->
        <div class="bento-kpi-grid audit-kpi-grid">
          <div class="bento-card" style="background:linear-gradient(155deg,#ECFDF5 0%,#FFFFFF 100%); border:2px solid #16A34A; cursor:pointer;" data-audit-quick-bucket="ready">
            <div class="bento-card-head-sm">
              <span style="color:#14532D; font-weight:800;"><span class="tw">พร้อมส่งร้านผลิตทันที</span> <span class="tw">(ผ่านครบทุกด่าน)</span></span>
              <span class="badge badge-green tw">สั่งร้านได้เลย ✓</span>
            </div>
            <div class="bento-big-num tabular" style="color:#15803D;">${audit.ready.count.toLocaleString()} <small style="color:#166534;">ราย</small></div>
            <div class="bento-stat-rows">
              <div class="bento-stat-kv"><span>ตัวโล่รวม / โล่พร้อมกล่อง / เฉพาะโล่</span><strong class="tabular" style="color:#14532D;">${readyTotalPlaques} (${audit.ready.plaqueBoxCount} / ${audit.ready.plaqueCount})</strong></div>
              <div class="bento-stat-kv"><span>เกียรติบัตร • ยอดเงินสุทธิ</span><strong class="tabular" style="color:#15803D;">${audit.ready.certCount} ใบ • ${audit.ready.amount.toLocaleString()} บ.</strong></div>
            </div>
          </div>

          <div class="bento-card audit-card-danger" style="cursor:pointer;" data-audit-quick-bucket="pay_issue">
            <div class="bento-card-head-sm">
              <span><span class="tw">คัดออก: โอนขาด / โอนเกิน</span> <span class="tw">/ ไม่มีสลิป</span></span>
              <span class="badge badge-red tw">รอเคลียร์ยอด</span>
            </div>
            <div class="bento-mid-num tabular" style="color:#991B1B;">${audit.payBlocked.count.toLocaleString()} <small style="color:#7F1D1D;">ราย</small></div>
            <div class="bento-stat-rows">
              <div class="bento-stat-kv"><span>โอนขาด / โอนเกิน / ไม่มีสลิป</span><strong class="tabular" style="color:#991B1B;">${audit.payShort.count} / ${audit.payOver.count} / ${audit.payMissing.count}</strong></div>
              <div class="bento-stat-kv"><span>ยอดจองกลุ่มนี้</span><strong class="tabular">${audit.payBlocked.amount.toLocaleString()} บาท</strong></div>
            </div>
          </div>

          <div class="bento-card" style="background:#FFFBEB; border:1.5px solid #F59E0B; cursor:pointer;" data-audit-quick-bucket="name_issue">
            <div class="bento-card-head-sm">
              <span style="color:#78350F;"><span class="tw">คัดออก: รอตรวจชื่อ–สกุล</span> <span class="tw">/ รายการจอง</span></span>
              <span class="badge badge-amber tw">รอตรวจข้อมูล</span>
            </div>
            <div class="bento-mid-num tabular" style="color:#B45309;">${audit.nameBlocked.count.toLocaleString()} <small style="color:#92400E;">ราย</small></div>
            <div class="bento-stat-rows">
              <div class="bento-stat-kv"><span>ตอบรับก่อนบังคับติ๊กตรวจชื่อ</span><strong class="tabular" style="color:#92400E;">${audit.earlyUnverifiedCount} ราย</strong></div>
              <div class="bento-stat-kv"><span>คำแนะนำ</span><strong style="color:#92400E;">ตรวจคำนำหน้า/ชื่อก่อนผลิต</strong></div>
            </div>
          </div>

          <div class="bento-card bento-card-royal" style="cursor:pointer;" data-audit-quick-bucket="all">
            <div class="bento-card-head-sm">
              <span><span class="tw">ยอดตอบรับทั้งหมด</span><wbr><span class="tw">ที่เข้าตรวจสอบ</span></span>
              <span class="bento-chip-gold tw">คัดออกรวม ${audit.excluded.count}</span>
            </div>
            <div class="bento-big-num tabular">${audit.totalCount.toLocaleString()} <small>ราย</small></div>
            <div class="bento-mini-pills">
              <span class="tw">ไม่ผ่านประเมิน <strong>${audit.failed.count}</strong> • ยอดรวม <strong class="tabular">${audit.totalAmount.toLocaleString()}</strong> บ.</span>
            </div>
          </div>
        </div>

        <!-- ตัวควบคุมคัดกรองกลุ่มยังไม่ติ๊กตรวจชื่อ + สรุปรายการคัดกรอง -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; background:#FFFFFF; border:1.5px solid #DDD2F0; border-radius:14px; padding:12px 16px;">
          <label style="display:inline-flex; align-items:center; gap:9px; cursor:pointer; font-size:0.88rem; font-weight:700; color:var(--purple-950);">
            <input type="checkbox" id="chkAuditExcludeEarly" ${auditExcludeEarlyUnverified ? 'checked' : ''} style="width:18px; height:18px; accent-color:#4C1D95;">
            <span>คัดกรองผู้ที่ตอบรับล่วงหน้าก่อนเปิดช่องบังคับติ๊กตรวจชื่อ (ก่อน 1 ม.ค. 2570 เวลา 02:30 น. — ${audit.earlyUnverifiedCount} ราย) ออกก่อนด้วย</span>
          </label>
          <span class="badge ${audit.ready.count > 0 ? 'badge-green' : 'badge-amber'}">
            ยอดสุทธิพร้อมสั่งร้านโล่ตอนนี้: ${audit.ready.count.toLocaleString()} ราย (โล่พร้อมกล่อง ${audit.ready.plaqueBoxCount} • เฉพาะโล่ ${audit.ready.plaqueCount} • เกียรติบัตร ${audit.ready.certCount})
          </span>
        </div>

        <!-- ตารางตรวจสอบรายบุคคล (คอลัมน์ครบเทียบเท่าเมนูยอดตอบรับรางวัล + คอลัมน์คัดกรองร้านโล่) -->
        <article class="bento-card">
          <div class="filter-bar" style="margin-bottom:14px;">
            <input type="search" id="auditSearch" value="${esc(auditSearchQuery)}" placeholder="ค้นหารหัสใบสมัคร, ชื่อ-สกุล, ข้อความบนโล่, สถานศึกษา, เบอร์โทร...">
            <select id="auditBucketSel">
              <option value="ready" ${auditFilterBucket === 'ready' ? 'selected' : ''}>🟢 เฉพาะยอดพร้อมส่งร้านผลิตทันที — ผ่านครบทุกด่าน (${audit.ready.count} ราย)</option>
              <option value="excluded" ${auditFilterBucket === 'excluded' ? 'selected' : ''}>🟠 เฉพาะกลุ่มที่คัดกรองออกทั้งหมด — ต้องตรวจแก้ก่อนสั่งร้าน (${audit.excluded.count} ราย)</option>
              <option value="pay_issue" ${auditFilterBucket === 'pay_issue' ? 'selected' : ''}>🔴 เฉพาะโอนขาด / โอนเกิน / ไม่มีสลิป (${audit.payBlocked.count} ราย)</option>
              <option value="name_issue" ${auditFilterBucket === 'name_issue' ? 'selected' : ''}>⚠️ เฉพาะรอตรวจชื่อ–สกุล / คำนำหน้า / รายการจอง (${audit.nameBlocked.count} ราย)</option>
              <option value="failed" ${auditFilterBucket === 'failed' ? 'selected' : ''}>❌ เฉพาะไม่ผ่านประเมิน / ต้องคืนเงิน (${audit.failed.count + audit.fallback.count} ราย)</option>
              <option value="pending" ${auditFilterBucket === 'pending' ? 'selected' : ''}>⏳ เฉพาะยังรอผลประเมิน (${audit.pending.count} ราย)</option>
              <option value="all" ${auditFilterBucket === 'all' ? 'selected' : ''}>📋 ดูทั้งหมดทุกสถานะ (${audit.totalCount} ราย)</option>
            </select>
            <select id="auditAwardSel">
              <option value="ALL">ทุกประเภทรางวัล (5 ประเภท)</option>
              ${D.AWARDS.map(a => `<option value="${a.code}" ${auditFilterAward === a.code ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
            </select>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; font-size:0.84rem; color:var(--ink-secondary);">
            <span>แสดงผล <strong>${filtered.length.toLocaleString()}</strong> รายการ (หน้า ${auditPage}/${totalPages}) • ยอดเงินรวมในรายการที่กรอง <strong class="tabular" style="color:var(--purple-950);">${filteredAmount.toLocaleString()} บาท</strong></span>
            ${auditFilterBucket === 'ready'
              ? `<span class="badge badge-green">✓ รายชื่อในหน้านี้ผ่านการตรวจชื่อ ยอดโอน และผลประเมินครบ 100% ส่งร้านผลิตได้ทันที</span>`
              : `<span class="badge ${audit.excluded.count ? 'badge-amber' : 'badge-green'}">คัดกรองออกทั้งหมด ${audit.excluded.count} ราย (โอนขาด/เกิน ${audit.payBlocked.count} • ตรวจชื่อ/รายการ ${audit.nameBlocked.count} • ไม่ผ่าน/รอผล ${audit.failed.count + audit.pending.count})</span>`}
          </div>

          ${filtered.length ? `
            <div class="table-wrap bento-matrix-wrap" tabindex="0" role="region" aria-label="ตารางตรวจสอบผู้จองตอบรับพร้อมส่งร้านผลิต">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>รหัสใบสมัคร / ประเภทรางวัล</th>
                    <th>ชื่อ–สกุล บนเกียรติบัตร/โล่</th>
                    <th>ข้อความสลักตำแหน่งดีเด่นบนโล่</th>
                    <th>สถานศึกษา / โทรศัพท์</th>
                    <th>รูปแบบรับรางวัล / ที่อยู่จัดส่ง</th>
                    <th>รายการที่เลือก &amp; ยอดจอง</th>
                    <th>สลิป &amp; เทียบยอดโอน</th>
                    <th>สถานะตรวจชื่อ &amp; ความพร้อมส่งร้าน</th>
                    <th style="text-align:center; white-space:nowrap; width:1%;">จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  ${pageSlice.map(r => {
                    const rowCls = !r.shopReady ? (r.bucket === 'failed' || r.hasPayBlock ? 'audit-row-danger' : 'audit-row-warn') : '';
                    return `
                      <tr class="${rowCls}">
                        <td>
                          <span class="code-chip">${esc(r.appCode)}</span>
                          <div style="font-weight:700; color:var(--purple-900); font-size:0.82rem; margin-top:4px;">${esc(r.awardName)}</div>
                        </td>
                        <td>
                          <strong style="color:var(--purple-950);">${esc(r.fullName)}</strong>
                          <div style="font-size:0.79rem; color:var(--ink-muted); margin-top:2px;">${esc(r.position)}</div>
                        </td>
                        <td style="font-size:0.83rem;">
                          <strong style="color:var(--purple-900);">${esc(r.plaqueTitle)}</strong>
                          ${r.personnelType ? `<div style="font-size:0.77rem; color:var(--ink-muted); margin-top:2px;">${esc(r.personnelType)}${r.subCategory ? ' • ' + esc(r.subCategory) : ''}</div>` : ''}
                        </td>
                        <td style="font-size:0.82rem;">
                          <div>${esc(r.schoolOrOrg)}</div>
                          <div style="font-size:0.76rem; color:var(--ink-muted);">${esc(r.agency)}</div>
                          <div class="tabular" style="font-size:0.78rem; color:var(--ink-secondary); margin-top:2px;">โทร. ${esc(r.phone)}</div>
                        </td>
                        <td style="font-size:0.81rem;">
                          <span class="badge ${r.isPostal ? 'badge-indigo' : 'badge-green'}">${esc(r.attendanceType)}</span>
                          ${r.proxyName ? `<div style="font-size:0.78rem; margin-top:3px;">ผู้รับแทน: ${esc(r.proxyName)} (${esc(r.proxyPhone || '-')})</div>` : ''}
                          ${r.shippingAddress ? `<div style="font-size:0.78rem; margin-top:4px; color:var(--ink-secondary);"><strong>ที่อยู่:</strong> ${esc(r.shippingAddress)}${r.shippingPhone ? ` • โทร. ${esc(r.shippingPhone)}` : ''}</div>` : ''}
                        </td>
                        <td style="font-size:0.81rem;">
                          <div>${esc(r.wantCertificateText)}</div>
                          <div>${esc(r.wantPlaqueText)}</div>
                          <div>${esc(r.wantPlaqueBoxText)}</div>
                          <div class="tabular" style="font-weight:700; color:var(--purple-900); margin-top:3px;">รวม ${r.amount.toLocaleString()} บาท <span style="font-weight:400; color:var(--ink-muted);">(${esc(r.payerType)})</span></div>
                        </td>
                        <td class="tabular" style="font-size:0.81rem;">
                          <div style="margin-bottom:4px;">${renderPayBadge(r)}</div>
                          ${r.slips.length ? r.slips.map((s, idx) => `
                            <div style="margin-top:2px;">
                              <a href="${esc(s.url || '#')}" target="_blank" rel="noopener" class="badge badge-gold" style="text-decoration:none;">สลิป #${s.slipNo || (idx + 1)} (${Number(s.amount || 0).toLocaleString()} บ.) ↗</a>
                            </div>
                          `).join('') : ''}
                          <div style="margin-top:4px; font-size:0.75rem; color:var(--ink-muted);">${U.formatThaiDateTime(r.confirmedAt)}</div>
                        </td>
                        <td style="font-size:0.8rem; min-width:190px;">
                          ${r.shopReady
                            ? `<span class="badge badge-green">✓ พร้อมส่งร้านผลิตทันที</span><div style="font-size:0.76rem; color:#166534; margin-top:4px;">ผ่านประเมิน • ชื่อถูกต้อง • ยอดตรง</div>`
                            : `<span class="badge badge-red">คัดกรองออก (ยังไม่ส่งร้าน)</span>
                               <ul style="margin:5px 0 0; padding-left:16px; color:#991B1B; font-weight:600; line-height:1.45;">
                                 ${r.blockReasons.map(br => `<li>${esc(br.text)}</li>`).join('')}
                               </ul>`}
                        </td>
                        <td style="white-space:nowrap;">
                          <div class="table-action-row" style="flex-direction:column; gap:5px;">
                            ${r.app ? `<button type="button" class="btn btn-secondary btn-sm btn-table-action" data-audit-card="${esc(r.appCode)}">${U.icon('eye', 14)}<span>การ์ด</span></button>` : ''}
                            ${typeof onEditConfirm === 'function' && r.conf ? `<button type="button" class="btn btn-gold btn-sm btn-table-action" data-audit-edit-conf="${esc(r.appCode)}">${U.icon('edit', 14)}<span>จัดการ</span></button>` : ''}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
            ${totalPages > 1 ? `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:12px; font-size:0.84rem; color:var(--ink-secondary);">
                <span>แสดงรายการที่ <strong>${startIdx + 1}–${Math.min(startIdx + perPage, filtered.length)}</strong> จากทั้งหมด <strong>${filtered.length.toLocaleString()}</strong> รายการ (หน้า ${auditPage} / ${totalPages})</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="btn btn-secondary btn-sm" data-audit-pg="1" ${auditPage <= 1 ? 'disabled' : ''}>หน้าแรก</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-audit-pg="${auditPage - 1}" ${auditPage <= 1 ? 'disabled' : ''}>ก่อนหน้า</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-audit-pg="${auditPage + 1}" ${auditPage >= totalPages ? 'disabled' : ''}>ถัดไป</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-audit-pg="${totalPages}" ${auditPage >= totalPages ? 'disabled' : ''}>หน้าสุดท้าย</button>
                </div>
              </div>
            ` : ''}
          ` : '<div style="text-align:center; padding:32px; color:var(--ink-muted);">ไม่พบรายการตอบรับที่ตรงกับเงื่อนไขการกรอง</div>'}
        </article>
      </div>
    `;

    host.querySelector('#chkAuditExcludeEarly')?.addEventListener('change', (e) => {
      auditExcludeEarlyUnverified = !!e.target.checked;
      auditPage = 1;
      renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
    });
    host.querySelectorAll('[data-audit-quick-bucket]').forEach(card => {
      card.addEventListener('click', () => {
        auditFilterBucket = card.getAttribute('data-audit-quick-bucket');
        auditPage = 1;
        renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
      });
    });
    host.querySelector('#auditSearch')?.addEventListener('input', (e) => {
      auditSearchQuery = e.target.value.trim();
      auditPage = 1;
      renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
    });
    host.querySelector('#auditBucketSel')?.addEventListener('change', (e) => {
      auditFilterBucket = e.target.value;
      auditPage = 1;
      renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
    });
    host.querySelector('#auditAwardSel')?.addEventListener('change', (e) => {
      auditFilterAward = e.target.value;
      auditPage = 1;
      renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
    });
    host.querySelectorAll('[data-audit-pg]').forEach(b => {
      b.addEventListener('click', () => {
        auditPage = Number(b.getAttribute('data-audit-pg')) || 1;
        renderAdminConfirmAuditTab(host, portalData, onOpenCard, onEditConfirm);
      });
    });
    host.querySelectorAll('[data-audit-card]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-audit-card');
        const found = audit.rows.find(x => x.appCode === code);
        if (found && found.app && typeof onOpenCard === 'function') onOpenCard(found.app);
      });
    });
    host.querySelectorAll('[data-audit-edit-conf]').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-audit-edit-conf');
        const found = audit.rows.find(x => x.appCode === code);
        if (found && found.conf && typeof onEditConfirm === 'function') onEditConfirm(found.conf);
      });
    });
    host.querySelector('#btnAuditExportShopExcel')?.addEventListener('click', () => {
      if (window.ExcelHelper && typeof window.ExcelHelper.exportShopProductionExcel === 'function') {
        window.ExcelHelper.exportShopProductionExcel(shopReadyForExport, {
          awardCode: auditFilterAward,
          filterSummary: auditExcludeEarlyUnverified
            ? 'ผ่านครบทุกด่าน: ผ่านประเมิน + ยอดโอนตรงเป๊ะ + ชื่อถูกต้อง + ผ่านช่องยืนยันตัวสะกดชื่อแล้ว'
            : 'ผ่านครบทุกด่าน: ผ่านประเมิน + ยอดโอนตรงเป๊ะ + ชื่อและคำนำหน้าถูกต้อง (รวมรอบตอบรับล่วงหน้า)'
        });
      } else {
        window.App.toast('ไม่พบโมดูลสร้างไฟล์ Excel กรุณารีเฟรชหน้าเว็บ', 'err');
      }
    });
    host.querySelector('#btnAuditExportPng')?.addEventListener('click', () => openConfirmAuditPngModal(audit));
    host.querySelector('#btnAuditPrintPdf')?.addEventListener('click', () => printConfirmAuditPdf(audit));
    host.querySelector('#btnAuditExportCsv')?.addEventListener('click', () => exportConfirmAuditCsv(filtered));
    U.enableAllTableDragPan(host);
  }

  function exportConfirmAuditCsv(rows) {
    const hdr = ['รหัสใบสมัคร', 'ประเภทรางวัล', 'ชื่อ–สกุล บนโล่/เกียรติบัตร', 'ตำแหน่ง', 'ข้อความสลักตำแหน่งดีเด่นบนโล่', 'ประเภทตามประกาศ', 'กลุ่มสาระ/ตำแหน่งย่อย', 'สถานศึกษา/หน่วยงาน', 'สังกัด', 'เบอร์โทร', 'รูปแบบรับรางวัล', 'ที่อยู่จัดส่ง', 'เกียรติบัตร', 'โล่รางวัล', 'โล่พร้อมกล่อง', 'ยอดจอง(บาท)', 'ยอดสลิปรวม(บาท)', 'ผลต่าง(บาท)', 'สถานะโอนเงิน', 'สถานะพร้อมส่งร้าน', 'เหตุผลคัดกรอง/คำแนะนำ', 'ลิงก์สลิป'];
    const data = rows.map(r => [
      r.appCode, r.awardName, r.fullName, r.position, r.plaqueTitle, r.personnelType, r.subCategory,
      r.schoolOrOrg, r.agency, r.phone, r.attendanceType, r.shippingAddress || '-',
      r.wantCertificateText, r.wantPlaqueText, r.wantPlaqueBoxText,
      r.amount, r.slipSum, r.payDiff,
      r.payStatus === 'match' ? 'ตรงยอด' : (r.payStatus === 'short' ? 'โอนขาด' : (r.payStatus === 'over' ? 'โอนเกิน' : (r.payStatus === 'legacy' ? 'สลิปเดิม' : 'ไม่มีสลิป'))),
      r.shopReady ? 'พร้อมส่งร้านผลิตทันที' : 'คัดกรองออก',
      r.actionAdvice, r.slipUrl
    ]);
    const csv = '\uFEFF' + [hdr, ...data].map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'คัดกรองยอดตอบรับพร้อมส่งร้านผลิต_แอดมิน_2569.csv';
    a.click();
  }

  async function generateConfirmAuditCanvas(audit, nowDate) {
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

    const p2 = n => String(n).padStart(2, '0');
    const beYear = nowDate.getFullYear() + 543;
    const thaiMonth = U.THAI_MONTHS[nowDate.getMonth()] || '';
    const fullTs = `ข้อมูล ณ วันที่ ${nowDate.getDate()} ${thaiMonth} ${beYear} เวลา ${p2(nowDate.getHours())}:${p2(nowDate.getMinutes())} น.`;
    const fileStamp = `${beYear}-${p2(nowDate.getMonth() + 1)}-${p2(nowDate.getDate())}_${p2(nowDate.getHours())}${p2(nowDate.getMinutes())}`;

    const alertRows = [...audit.failed.rows, ...audit.fallback.rows];
    const showList = alertRows.slice(0, 22);
    const listCardH = showList.length ? (96 + showList.length * 46 + 24) : 156;
    const W = 1320;
    const H = 410 + listCardH + 84;
    const SCALE = 2;

    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    const FONT = '"Noto Sans Thai", "Google Sans", "Thonburi", "Tahoma", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const drawL = (t, x, y) => { ctx.textAlign = 'left'; ctx.fillText(String(t ?? ''), x, y); };
    const drawR = (t, rx, y) => { const s = String(t ?? ''); ctx.textAlign = 'left'; ctx.fillText(s, rx - ctx.measureText(s).width, y); };
    const roundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    };

    ctx.fillStyle = '#F6F2FD';
    ctx.fillRect(0, 0, W, H);

    // Header
    const hdrGrad = ctx.createLinearGradient(0, 0, W, 162);
    hdrGrad.addColorStop(0, '#22094E'); hdrGrad.addColorStop(0.6, '#3E1582'); hdrGrad.addColorStop(1, '#260B56');
    ctx.fillStyle = hdrGrad; ctx.fillRect(0, 0, W, 162);
    ctx.fillStyle = '#E5BE4B'; ctx.fillRect(0, 158, W, 4);

    [logoKsp, logoUbn, logoProv].forEach((im, idx) => {
      const cx = 66 + idx * 62;
      ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.arc(cx, 80, 25, 0, Math.PI * 2); ctx.fill();
      if (im) { ctx.save(); ctx.beginPath(); ctx.arc(cx, 80, 22, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(im, cx - 21, 59, 42, 42); ctx.restore(); }
    });

    ctx.fillStyle = '#FFF'; ctx.font = `700 28px ${FONT}`;
    drawL('รายงานตรวจสอบผู้จองตอบรับรางวัล เทียบผลประเมิน (ลับเฉพาะแอดมิน)', 250, 56);
    ctx.fillStyle = '#F6DF8F'; ctx.font = `600 18px ${FONT}`;
    drawL('สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • งานวันครู ครั้งที่ 71 พ.ศ. 2570', 250, 94);
    ctx.fillStyle = '#E6DDF7'; ctx.font = `500 15px ${FONT}`;
    drawL(fullTs, 250, 126);

    // 4 KPI Cards
    const padX = 36, gap = 16, kpiY = 188, kpiH = 154, kpiW = (W - padX * 2 - gap * 3) / 4;
    const readyPlaques = (audit.ready?.plaqueCount || 0) + (audit.ready?.plaqueBoxCount || 0);
    const kpis = [
      { bg: '#F0FDF4', bd: '#16A34A', fg: '#15803D', lbl: 'พร้อมส่งร้านผลิตทันที ✓', val: `${(audit.ready?.count || 0).toLocaleString()} ราย`, sub: `ตัวโล่ ${readyPlaques} • เกียรติบัตร ${audit.ready?.certCount || 0}` },
      { bg: '#FEF2F2', bd: '#FCA5A5', fg: '#991B1B', lbl: 'คัดออก: โอนขาด/เกิน/ไร้สลิป', val: `${(audit.payBlocked?.count || 0).toLocaleString()} ราย`, sub: `ขาด ${audit.payShort?.count || 0} • เกิน ${audit.payOver?.count || 0} • ไร้สลิป ${audit.payMissing?.count || 0}` },
      { bg: '#FFFBEB', bd: '#F59E0B', fg: '#B45309', lbl: 'คัดออก: รอตรวจชื่อ/รายการ', val: `${(audit.nameBlocked?.count || 0).toLocaleString()} ราย`, sub: `ยังไม่ติ๊กยืนยันชื่อ ${audit.earlyUnverifiedCount || 0} ราย` },
      { bg: '#2B0D60', bd: '#2B0D60', fg: '#F9DF7E', dark: true, lbl: 'ยอดตอบรับตรวจสอบรวม', val: `${audit.totalCount.toLocaleString()} ราย`, sub: `ยอดรวม ${audit.totalAmount.toLocaleString()} บาท` }
    ];
    kpis.forEach((k, i) => {
      const x = padX + i * (kpiW + gap);
      roundRect(x, kpiY, kpiW, kpiH, 16);
      ctx.fillStyle = k.bg; ctx.fill();
      ctx.strokeStyle = k.bd; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = k.dark ? '#E8DCFC' : '#4A3D66'; ctx.font = `600 15.5px ${FONT}`;
      drawL(k.lbl, x + 20, kpiY + 32);
      ctx.fillStyle = k.fg; ctx.font = `800 34px ${FONT}`;
      drawL(k.val, x + 20, kpiY + 80);
      ctx.fillStyle = k.dark ? '#FFFFFF' : k.fg; ctx.font = `700 15.5px ${FONT}`;
      drawL(k.sub, x + 20, kpiY + 124);
    });

    // Alert Table Card
    const listY = kpiY + kpiH + 22;
    roundRect(padX, listY, W - padX * 2, listCardH, 18);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#DDD3F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#250B56'; ctx.font = `700 19px ${FONT}`;
    drawL(`รายชื่อผู้จองตอบรับรางวัลที่ไม่ผ่านการประเมิน / ต้องตรวจสอบคืนเงิน (${alertRows.length} ราย)`, padX + 24, listY + 34);

    if (!showList.length) {
      roundRect(padX + 24, listY + 66, W - padX * 2 - 48, 64, 12);
      ctx.fillStyle = '#F0FDF4'; ctx.fill();
      ctx.strokeStyle = '#86EFAC'; ctx.stroke();
      ctx.fillStyle = '#166534'; ctx.font = `700 18px ${FONT}`;
      drawL('✓ ยอดเยี่ยม! ยังไม่พบผู้ที่จองตอบรับรางวัลแล้วไม่ผ่านการประเมิน ณ เวลานี้', padX + 46, listY + 98);
    } else {
      // Header bar
      roundRect(padX + 20, listY + 58, W - padX * 2 - 40, 34, 8);
      ctx.fillStyle = '#F3EEFC'; ctx.fill();
      ctx.fillStyle = '#250B56'; ctx.font = `700 14px ${FONT}`;
      drawL('รหัสใบสมัคร', padX + 34, listY + 75);
      drawL('ชื่อ-สกุล / เบอร์โทร', padX + 195, listY + 75);
      drawL('ประเภทรางวัล', padX + 475, listY + 75);
      drawL('สถานะ / คะแนน', padX + 735, listY + 75);
      drawL('รายการที่จอง', padX + 915, listY + 75);
      drawR('ยอดคืน (บาท)', W - padX - 34, listY + 75);

      showList.forEach((r, idx) => {
        const ry = listY + 114 + idx * 46;
        if (idx % 2 === 1) {
          ctx.fillStyle = '#FAF8FE';
          ctx.fillRect(padX + 20, ry - 20, W - padX * 2 - 40, 44);
        }
        ctx.fillStyle = '#3B0F8C'; ctx.font = `700 14px ${FONT}`;
        drawL(r.appCode, padX + 34, ry - 5);
        ctx.fillStyle = '#1E1138'; ctx.font = `700 14.5px ${FONT}`;
        drawL(r.fullName.slice(0, 26), padX + 195, ry - 6);
        ctx.fillStyle = '#6B5D85'; ctx.font = `500 13px ${FONT}`;
        drawL(`โทร. ${r.phone}`, padX + 195, ry + 12);
        ctx.fillStyle = '#250B56'; ctx.font = `600 13.5px ${FONT}`;
        drawL(r.awardName.slice(0, 25), padX + 465, ry - 2);
        ctx.fillStyle = '#991B1B'; ctx.font = `700 13.5px ${FONT}`;
        drawL(`${r.bucketLabel} (${r.avgScore})`, padX + 735, ry - 2);
        ctx.fillStyle = '#3D3058'; ctx.font = `500 13px ${FONT}`;
        drawL(r.itemsSummary.slice(0, 34), padX + 915, ry - 2);
        ctx.fillStyle = '#991B1B'; ctx.font = `800 15.5px ${FONT}`;
        drawR(`${r.amount.toLocaleString()} บ.`, W - padX - 34, ry - 2);
      });
    }

    ctx.fillStyle = '#5D4F78'; ctx.font = `600 14.5px ${FONT}`;
    drawL('เอกสารภายใน (ลับเฉพาะผู้ดูแลระบบ) • กลุ่มบริหารงานบุคคล ศธจ.อุบลราชธานี โทร. 045-959-660 ต่อ 105', padX, H - 36);
    drawR('ubnpeo-award.github.io/award2569', W - padX, H - 36);

    return { dataUrl: canvas.toDataURL('image/png'), fileName: `ตรวจตอบรับไม่ผ่านประเมิน_แอดมิน_${fileStamp}.png`, fullTs };
  }

  async function openConfirmAuditPngModal(audit) {
    window.App.openModal(`
      <div class="modal-header">
        <h3>${U.icon('image', 18)} บันทึกภาพรายงานตรวจตอบรับ vs ผลประเมิน (PNG)</h3>
        <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
      </div>
      <div class="modal-body" style="text-align:center; padding:32px;">
        <div class="spinner" style="margin:0 auto 12px;"></div>
        <p style="margin:0; color:var(--ink-secondary);">กำลังสร้างภาพสรุปรายงานความละเอียดสูง (Retina 2x)...</p>
      </div>
    `);
    try {
      const snap = await generateConfirmAuditCanvas(audit, new Date());
      window.App.openModal(`
        <div class="modal-header">
          <h3>${U.icon('image', 18)} ภาพรายงานตรวจตอบรับ vs ผลประเมิน — ${esc(snap.fullTs)}</h3>
          <button type="button" class="modal-close" onclick="window.App.closeModal()">${U.icon('x', 18)}</button>
        </div>
        <div class="modal-body" style="background:#F3EEF9; text-align:center;">
          <img src="${snap.dataUrl}" alt="ภาพรายงานตรวจตอบรับเทียบผลประเมิน" style="max-width:100%; height:auto; border-radius:12px; box-shadow:0 12px 34px rgba(30,10,68,0.16); border:1px solid #DCD2EE;">
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-gold" id="btnDlAuditPng">${U.icon('download', 16)} ดาวน์โหลดไฟล์ PNG</button>
          <button type="button" class="btn btn-primary" id="btnCopyAuditPng">${U.icon('clipboard', 16)} คัดลอกภาพวางใน LINE</button>
          <button type="button" class="btn btn-secondary" onclick="window.App.closeModal()">ปิด</button>
        </div>
      `);
      document.querySelector('#btnDlAuditPng')?.addEventListener('click', () => {
        const a = document.createElement('a'); a.href = snap.dataUrl; a.download = snap.fileName; a.click();
        window.App.toast('ดาวน์โหลดภาพรายงานเรียบร้อยแล้ว', 'ok');
      });
      document.querySelector('#btnCopyAuditPng')?.addEventListener('click', async () => {
        try {
          const blob = await (await fetch(snap.dataUrl)).blob();
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          window.App.toast('คัดลอกภาพแล้ว กดวาง (Ctrl+V) ใน LINE ได้ทันที', 'ok');
        } catch (err) {
          window.App.toast('กรุณากด “ดาวน์โหลดไฟล์ PNG” แทนครับ', 'info');
        }
      });
    } catch (err) {
      window.App.toast('สร้างภาพไม่สำเร็จ: ' + err.message, 'err');
    }
  }

  function printConfirmAuditPdf(audit) {
    const logoKsp = new URL('assets/logo-ksp.png', window.location.href).href;
    const logoUbn = new URL('assets/logo-ubnpeo.png', window.location.href).href;
    const logoProv = new URL('assets/logo-ubon.png', window.location.href).href;
    const nowStr = U.formatThaiDateTime(new Date().toISOString());
    const alertRows = [...audit.failed.rows, ...audit.fallback.rows];

    const win = window.open('', '_blank', 'width=1020,height=920');
    if (!win) { window.App.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์รายงาน PDF (A4)', 'err'); return; }

    const renderTableRows = (list, emptyMsg) => list.length
      ? list.map((r, i) => `
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td class="nowrap"><strong>${esc(r.appCode)}</strong></td>
            <td><strong>${esc(r.fullName)}</strong><br><span style="color:#555; font-size:10px;">โทร. ${esc(r.phone)}</span></td>
            <td>${esc(r.awardName)}<br><span style="color:#555; font-size:10px;">${esc(r.schoolOrOrg)}</span></td>
            <td><strong>${esc(r.bucketLabel)}</strong><br><span style="font-size:10px;">คะแนน ${esc(r.avgScore)} (${r.evalCount} กรรมการ)</span></td>
            <td>${esc(r.itemsSummary)}<br><span style="color:#555; font-size:10px;">${esc(r.attendanceType)}</span></td>
            <td class="num"><strong>${r.amount.toLocaleString()}</strong></td>
            <td>${esc(r.actionAdvice)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="8" style="text-align:center; padding:14px; color:#166534; font-weight:600;">${esc(emptyMsg)}</td></tr>`;

    win.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">
      <title>รายงานตรวจสอบผู้จองตอบรับเทียบผลประเมิน (ลับเฉพาะแอดมิน)</title>
      <link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@500;700&family=Noto+Sans+Thai:wght@400;500;600;700;800&display=swap" rel="stylesheet">
      <style>
        @page { size: A4 landscape; margin: 11mm 12mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { margin: 0; font-family: 'Noto Sans Thai','Google Sans',sans-serif; color: #1C132C; background: #EEEAF6; font-size: 11px; line-height: 1.45; }
        .toolbar { position: sticky; top: 0; z-index: 10; background: #260B56; color: #FFF; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        .toolbar button { background: #E5BE4B; color: #1C0842; border: none; padding: 9px 20px; border-radius: 8px; font-weight: 700; font-family: inherit; cursor: pointer; }
        .sheet { max-width: 280mm; margin: 14px auto; background: #FFF; padding: 12mm 14mm; box-shadow: 0 8px 30px rgba(24,8,56,0.12); border-radius: 10px; }
        .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2.5px solid #2D1063; padding-bottom: 10px; margin-bottom: 12px; }
        .hdr-left { display: flex; align-items: center; gap: 10px; }
        .hdr-left img { width: 38px; height: 38px; object-fit: contain; }
        .stamp { background: #FEE2E2; color: #991B1B; border: 1.5px solid #F87171; border-radius: 99px; padding: 4px 12px; font-weight: 800; font-size: 11px; }
        .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
        .kpi { border: 1px solid #DDD3F0; border-radius: 9px; padding: 8px 12px; background: #FAF8FE; }
        .kpi.danger { background: #FEF2F2; border-color: #FCA5A5; color: #991B1B; }
        .kpi .v { font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; margin: 2px 0; }
        h2 { margin: 14px 0 6px; font-size: 12.5px; color: #260B56; }
        table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-bottom: 12px; }
        th, td { border: 1px solid #D9CFE9; padding: 5px 7px; vertical-align: top; }
        th { background: #F3EEFC; color: #22094E; font-weight: 700; text-align: left; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .nowrap { white-space: nowrap; }
        .sign-row { margin-top: 20px; display: flex; justify-content: flex-end; break-inside: avoid; }
        .sign-box { text-align: center; width: 280px; font-size: 11px; line-height: 1.75; }
        @media print { body { background: #FFF; } .toolbar { display: none !important; } .sheet { margin: 0; padding: 0; box-shadow: none; max-width: none; } }
      </style></head><body>
      <div class="toolbar">
        <div><strong>รายงานตรวจสอบผู้จองตอบรับรางวัล เทียบผลประเมิน (A4 แนวนอน • ลับเฉพาะแอดมิน)</strong></div>
        <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึกเป็น PDF</button>
      </div>
      <div class="sheet">
        <div class="hdr">
          <div class="hdr-left">
            <img src="${esc(logoKsp)}"><img src="${esc(logoUbn)}"><img src="${esc(logoProv)}">
            <div>
              <div style="font-size:15px; font-weight:800; color:#260B56;">รายงานตรวจสอบผู้จองตอบรับรางวัลล่วงหน้า เทียบผลการประเมินคัดเลือก ประจำปี 2569</div>
              <div style="font-size:11px; color:#5D4F78;">กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • ข้อมูล ณ วันที่ ${esc(nowStr)}</div>
            </div>
          </div>
          <div class="stamp">ลับเฉพาะผู้ดูแลระบบ (Admin Only)</div>
        </div>
        <div class="kpis">
          <div class="kpi" style="background:#ECFDF5; border-color:#16A34A;"><div>พร้อมส่งร้านผลิตทันที</div><div class="v" style="color:#15803D;">${(audit.ready?.count || 0).toLocaleString()} ราย</div><div>ตัวโล่ ${((audit.ready?.plaqueCount || 0) + (audit.ready?.plaqueBoxCount || 0)).toLocaleString()} • เกียรติบัตร ${(audit.ready?.certCount || 0).toLocaleString()}</div></div>
          <div class="kpi danger"><div>คัดออก: โอนขาด / โอนเกิน</div><div class="v">${(audit.payBlocked?.count || 0).toLocaleString()} ราย</div><div>ขาด ${audit.payShort?.count || 0} • เกิน ${audit.payOver?.count || 0} • ไม่มีสลิป ${audit.payMissing?.count || 0}</div></div>
          <div class="kpi"><div>คัดออก: รอตรวจชื่อ / รายการ</div><div class="v" style="color:#B45309;">${(audit.nameBlocked?.count || 0).toLocaleString()} ราย</div><div>ยังไม่ติ๊กตรวจชื่อ ${audit.earlyUnverifiedCount || 0} ราย</div></div>
          <div class="kpi"><div>ยอดตอบรับทั้งหมดที่ตรวจ</div><div class="v" style="color:#260B56;">${audit.totalCount.toLocaleString()} ราย</div><div>ยอดเงินรวม: ${audit.totalAmount.toLocaleString()} บาท</div></div>
        </div>
        <h2>1. รายการที่ถูกคัดกรองออก (ต้องตรวจสอบก่อนส่งร้านผลิต — ${(audit.excluded?.rows || []).length} ราย)</h2>
        <table>
          <thead><tr><th style="width:28px;text-align:center;">ที่</th><th>รหัส</th><th>ชื่อ-สกุล / เบอร์โทร</th><th>ประเภทรางวัล / สถานศึกษา</th><th>สถานะผลประเมิน</th><th>รายการที่จอง</th><th class="num">ยอด (บาท)</th><th>เหตุผลคัดกรองออก</th></tr></thead>
          <tbody>${renderTableRows((audit.excluded?.rows || []).slice(0, 60), '✓ ยอดเยี่ยม! ทุกรายการผ่านเกณฑ์พร้อมส่งร้านผลิตทั้งหมดแล้ว')}</tbody>
        </table>
        ${audit.pending.rows.length ? `
          <h2>2. รายการผู้จองตอบรับรางวัลที่ยังรอผลประเมินจากคณะกรรมการ (${audit.pending.rows.length} ราย — รอผลก่อนสั่งร้านทำโล่)</h2>
          <table>
            <thead><tr><th style="width:28px;text-align:center;">ที่</th><th>รหัส</th><th>ชื่อ-สกุล / เบอร์โทร</th><th>ประเภทรางวัล / สถานศึกษา</th><th>สถานะปัจจุบัน</th><th>รายการที่จอง</th><th class="num">ยอด (บาท)</th><th>คำแนะนำ</th></tr></thead>
            <tbody>${renderTableRows(audit.pending.rows, '')}</tbody>
          </table>
        ` : ''}
        <div class="sign-row"><div class="sign-box"><div>ผู้ตรวจสอบข้อมูลและรายงาน</div><div style="margin-top:24px;">(..........................................................)</div><div>กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</div></div></div>
      </div></body></html>`);
    win.document.close();
  }

  window.ExecutiveModules = {
    computeApplicantAnalytics,
    computeAgencyDeepDive,
    openAgencyDeepDiveModal,
    openAgencyDeepDivePngModal,
    generateAgencyDeepDiveCanvas,
    printAllAgenciesDeepDivePdf,
    exportAllAgenciesDetailedExcel,
    renderApplicantAnalyticsTab,
    openAnalyticsSnapshotPngModal,
    printApplicantAnalyticsPdf,
    getDomainScoreRows,
    renderDomainLinesCompactHtml,
    buildGlassProfileCardInnerHtml,
    openPrintableGlassEvalCard,
    computeConfirmAuditData,
    renderAdminConfirmAuditTab,
    openConfirmAuditPngModal,
    printConfirmAuditPdf
  };
})();
