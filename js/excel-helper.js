/**
 * ============================================================================
 * เครื่องมือสร้างไฟล์ Excel (.xlsx) / CSV เฉพาะผู้สมัครรายใหม่สำหรับกรรมการ
 * และอ่าน/ตรวจสอบไฟล์คะแนนที่อัปโหลดกลับ (รองรับ 2,000+ ราย ฟรี 100%)
 * ----------------------------------------------------------------------------
 * ปรับปรุงตามมติ ศธจ.อุบลราชธานี (แนวทางที่ 1):
 * - แนบท้าย 1 (เพชรเสมา / ราชธานี / คุณูปการ): คะแนนวิทยาศาสตร์ 4 ด้าน เต็ม 100 (ผ่าน ≥ 95%)
 * - แนบท้าย 2 (อุบลเสมาปูชนียกร): คะแนนวิทยาศาสตร์ 2 ด้าน เต็ม 100 (ผ่าน ≥ 95%)
 * - แนบท้าย 3 (อุบลเสมาจริยากร): เกณฑ์ ผ่านเกณฑ์ / ไม่ผ่านเกณฑ์ ตามหนังสือรับรองผู้บังคับบัญชา
 * - จัดเรียงรายชื่อตามอายุราชการ / อายุการทำงาน (มาก → น้อย)
 * ============================================================================
 */
window.ExcelHelper = (() => {
  const D = window.AWARD_DATA;
  const U = window.Utils;

  let xlsxPromise = null;
  function ensureXlsxLoaded() {
    if (typeof window.XLSX !== 'undefined') return Promise.resolve(window.XLSX);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.onload = () => resolve(window.XLSX || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  function sortSeniority(list) {
    return list.slice().sort((a, b) => {
      const da = Number(a.serviceYears || 0) * 365 + Number(a.serviceMonths || 0) * 30 + Number(a.serviceDays || 0);
      const db = Number(b.serviceYears || 0) * 365 + Number(b.serviceMonths || 0) * 30 + Number(b.serviceDays || 0);
      if (db !== da) return db - da;
      return String(a.appCode || '').localeCompare(String(b.appCode || ''));
    });
  }

  /**
   * ส่งออกเฉพาะรายใหม่ที่กรรมการท่านนี้ยังไม่เคยประเมิน (!app.myEvaluation)
   */
  async function downloadPendingTemplate(pendingApps, user, format = 'xlsx', passThreshold = 95) {
    if (!pendingApps.length) {
      window.App.toast('ไม่มีผู้สมัครรายใหม่ที่รอการประเมินในขณะนี้ (ท่านประเมินครบทุกรายแล้ว)', 'info');
      return;
    }

    if (format === 'xlsx' && typeof window.XLSX === 'undefined') {
      window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ Excel (.xlsx)...', 'info');
      await ensureXlsxLoaded();
    }

    const sortedAll = sortSeniority(pendingApps);
    const annex1Apps = sortedAll.filter(a => D.getAwardByCode(a.awardCode).annex === 1);
    const annex2Apps = sortedAll.filter(a => a.awardCode === 'PC');
    const annex3Apps = sortedAll.filter(a => a.awardCode === 'JR');
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const safeUser = String(user.username || 'judge').replace(/[^a-zA-Z0-9_-]/g, '');

    // ส่งออก CSV UTF-8 BOM
    if (format === 'csv' || typeof window.XLSX === 'undefined') {
      const headers = [
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'ประเภทบุคลากร/กลุ่มสาระ', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_PDFหลักฐาน',
        'ด้านที่1_(แนบท้าย1เต็ม25/ปูชนียกรเต็ม50/จริยากรเว้นว่าง)', 'ด้านที่2_(แนบท้าย1เต็ม25/ปูชนียกรเต็ม50/จริยากรเว้นว่าง)',
        'ด้านที่3_(เฉพาะแนบท้าย1เต็ม25)', 'ด้านที่4_(เฉพาะแนบท้าย1เต็ม25)',
        'สรุปมติ_(ผ่านเกณฑ์/ไม่ผ่านเกณฑ์)', 'ความเห็นกรรมการ'
      ];
      const rows = sortedAll.map(a => [
        a.appCode, a.awardName, `${a.personnelType || ''} ${a.subCategory || ''}`.trim(),
        a.fullName, a.schoolOrOrg, a.agency, a.serviceText || '-',
        a.infographicUrl || '', a.evidenceUrl || a.certFormUrl || '',
        '', '', '', '', '', ''
      ]);
      U.exportToCsv(`แบบฟอร์มคีย์คะแนน_${safeUser}_เฉพาะรายใหม่_${dateStamp}.csv`, headers, rows);
      window.App.toast(`ดาวน์โหลด CSV เฉพาะรายใหม่จำนวน ${sortedAll.length} รายเรียบร้อยแล้ว`, 'ok');
      return;
    }

    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();

    if (annex1Apps.length > 0) {
      const aoa1 = [[
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'ประเภท/กลุ่มสาระฯ', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_PDFหลักฐาน',
        'ด้าน 5.1 ความรู้ประสบการณ์ (เต็ม 25)', 'ด้าน 5.2 การครองตน (เต็ม 25)',
        'ด้าน 5.3 การครองคน (เต็ม 25)', 'ด้าน 5.4 การครองงาน (เต็ม 25)',
        'รวมคะแนน (เต็ม 100)', `สรุปมติ (ผ่าน >= ${passThreshold}%)`, 'ความเห็นกรรมการ'
      ]];
      annex1Apps.forEach((a, i) => {
        const r = i + 2;
        aoa1.push([
          a.appCode, a.awardName, `${a.personnelType || ''} ${a.subCategory || ''}`.trim(),
          a.fullName, a.schoolOrOrg, a.agency, a.serviceText || '-',
          a.infographicUrl || '', a.evidenceUrl || '',
          '', '', '', '',
          { f: `IF(COUNT(J${r}:M${r})=0,"",SUM(J${r}:M${r}))` },
          { f: `IF(N${r}="","",IF(N${r}>=${passThreshold},"ผ่านเกณฑ์","ไม่ผ่านเกณฑ์"))` },
          ''
        ]);
      });
      const ws1 = XLSX.utils.aoa_to_sheet(aoa1);
      ws1['!cols'] = [
        { wch: 16 }, { wch: 28 }, { wch: 26 }, { wch: 24 }, { wch: 26 },
        { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 28 },
        { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 },
        { wch: 16 }, { wch: 20 }, { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, ws1, 'ประเมิน_แนบท้าย1_4ด้าน');
    }

    if (annex2Apps.length > 0) {
      const aoa2 = [[
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'สถานภาพ', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_แบบรับรอง/PDF',
        'ด้าน 4.1 สร้างการเปลี่ยนแปลง (เต็ม 50)', 'ด้าน 4.2 คุณูปการและทุ่มเท (เต็ม 50)',
        'รวมคะแนน (เต็ม 100)', `สรุปมติ (ผ่าน >= ${passThreshold}%)`, 'ความเห็นกรรมการ'
      ]];
      annex2Apps.forEach((a, i) => {
        const r = i + 2;
        aoa2.push([
          a.appCode, a.awardName, `${a.nomineeStatus || a.personnelType || ''}`.trim(),
          a.fullName, a.schoolOrOrg, a.agency, a.serviceText || '-',
          a.infographicUrl || '', a.certFormUrl || a.evidenceUrl || '',
          '', '',
          { f: `IF(COUNT(J${r}:K${r})=0,"",SUM(J${r}:K${r}))` },
          { f: `IF(L${r}="","",IF(L${r}>=${passThreshold},"ผ่านเกณฑ์","ไม่ผ่านเกณฑ์"))` },
          ''
        ]);
      });
      const ws2 = XLSX.utils.aoa_to_sheet(aoa2);
      ws2['!cols'] = [
        { wch: 16 }, { wch: 24 }, { wch: 20 }, { wch: 24 }, { wch: 26 },
        { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 28 },
        { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 20 }, { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, ws2, 'ประเมิน_ปูชนียกร_2ด้าน');
    }

    if (annex3Apps.length > 0) {
      const aoa3 = [[
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'สถานภาพ', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_หนังสือรับรองหน้า13',
        'สรุปมติ (พิมพ์: ผ่านเกณฑ์ หรือ ไม่ผ่านเกณฑ์)', 'ความเห็น / เหตุผลกรรมการ'
      ]];
      annex3Apps.forEach((a) => {
        aoa3.push([
          a.appCode, a.awardName, `${a.nomineeStatus || a.personnelType || ''}`.trim(),
          a.fullName, a.schoolOrOrg, a.agency, a.serviceText || '-',
          a.infographicUrl || '', a.certFormUrl || a.evidenceUrl || '',
          '', ''
        ]);
      });
      const ws3 = XLSX.utils.aoa_to_sheet(aoa3);
      ws3['!cols'] = [
        { wch: 16 }, { wch: 24 }, { wch: 20 }, { wch: 24 }, { wch: 26 },
        { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 28 },
        { wch: 32 }, { wch: 34 }
      ];
      XLSX.utils.book_append_sheet(wb, ws3, 'ประเมิน_จริยากร_ผ่านไม่ผ่าน');
    }

    const guide = [
      ['คู่มือการกรอกคะแนนในไฟล์ Excel (สำหรับคณะกรรมการคัดเลือก ประจำปี 2569)'],
      ['กรรมการผู้ดาวน์โหลด:', user.fullName + ' (' + user.username + ')'],
      ['จำนวนผู้สมัครรายใหม่ที่ยังไม่เคยประเมิน:', sortedAll.length + ' ราย (เรียงตามอายุราชการ/อายุงาน มาก → น้อย)'],
      ['เกณฑ์คะแนนผ่านขั้นต่ำ (แนบท้าย 1–2):', `ร้อยละ ${passThreshold} ขึ้นไป (${passThreshold} / 100 คะแนน)`],
      ['เกณฑ์รางวัลอุบลเสมาจริยากร (แนบท้าย 3):', 'พิจารณา ผ่านเกณฑ์ / ไม่ผ่านเกณฑ์ ตามหนังสือรับรองผู้บังคับบัญชา (หน้า 13)'],
      [''],
      ['คำแนะนำการใช้งาน:'],
      ['1. แท็บแนบท้าย 1 (เพชรเสมา/ราชธานี/คุณูปการ): กรอกคะแนน 4 ด้าน (ด้านละ 0–25 คะแนน) รวมเต็ม 100 คะแนน'],
      ['2. แท็บปูชนียกร: กรอกคะแนน 2 ด้าน (ด้านละ 0–50 คะแนน) รวมเต็ม 100 คะแนน'],
      ['3. แท็บจริยากร: พิมพ์คำว่า "ผ่านเกณฑ์" หรือ "ไม่ผ่านเกณฑ์" ในช่องสรุปมติ (ไม่ต้องใส่ตัวเลขคะแนน)'],
      ['4. รายการใดที่ยังไม่ได้ประเมิน สามารถเว้นว่างไว้ก่อนได้ ระบบจะข้ามรายการที่เว้นว่างให้อัตโนมัติ'],
      ['5. ห้ามแก้ไข "รหัสใบสมัคร" ในคอลัมน์ A เพราะระบบใช้รหัสนี้เชื่อมตรงกับตัวบุคคล'],
      ['6. เมื่อกรอกเสร็จ กดบันทึกไฟล์แล้วนำไปอัปโหลดกลับในหน้าเว็บ ระบบจะไม่ทับคะแนนเดิมที่ท่านเคยบันทึกไว้แล้ว']
    ];
    const wsGuide = XLSX.utils.aoa_to_sheet(guide);
    wsGuide['!cols'] = [{ wch: 46 }, { wch: 56 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'คำแนะนำการคีย์คะแนน');

    XLSX.writeFile(wb, `แบบฟอร์มคีย์คะแนน_${safeUser}_เฉพาะรายใหม่_${dateStamp}.xlsx`);
    window.App.toast(`ดาวน์โหลด Excel (.xlsx) เฉพาะรายใหม่จำนวน ${sortedAll.length} รายเรียบร้อยแล้ว`, 'ok');
  }

  /**
   * อ่านและตรวจสอบไฟล์คะแนนที่กรรมการอัปโหลดกลับ (รองรับ .xlsx, .xls และ .csv)
   */
  async function parseUploadedScoreFile(file, evaluableApps, myEvaluatedCodeSet, passThreshold = 95) {
    const appByCode = {};
    evaluableApps.forEach(a => { appByCode[String(a.appCode).toUpperCase()] = a; });

    const ext = file.name.toLowerCase().split('.').pop();
    let rawRows = [];

    if (ext === 'xlsx' || ext === 'xls') {
      if (typeof window.XLSX === 'undefined') await ensureXlsxLoaded();
      if (typeof window.XLSX === 'undefined') {
        throw new Error('ไม่สามารถโหลดตัวอ่านไฟล์ Excel ได้ กรุณาบันทึกเป็น .csv แล้วอัปโหลดแทน');
      }
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      wb.SheetNames.forEach(sheetName => {
        if (sheetName.includes('คำแนะนำ')) return;
        const ws = wb.Sheets[sheetName];
        const rows = window.XLSX.utils.sheet_to_json(ws, { defval: '' });
        rows.forEach((r, idx) => rawRows.push({ sheetName, rowNo: idx + 2, data: r }));
      });
    } else if (ext === 'csv') {
      const text = await file.text();
      rawRows = parseCsvText(text).map((r, idx) => ({ sheetName: 'CSV', rowNo: idx + 2, data: r }));
    } else {
      throw new Error('รองรับเฉพาะไฟล์ Excel (.xlsx, .xls) หรือ .csv เท่านั้น');
    }

    const ready = [];
    const skippedExisting = [];
    const blankCount = { n: 0 };
    const errors = [];
    const seenCodes = new Set();

    const findCol = (obj, patterns) => {
      const keys = Object.keys(obj);
      for (const pat of patterns) {
        const k = keys.find(key => key.replace(/\s+/g, '').includes(pat));
        if (k !== undefined) return obj[k];
      }
      return '';
    };

    rawRows.forEach(({ sheetName, rowNo, data }) => {
      const code = String(findCol(data, ['รหัสใบสมัคร', 'appCode', 'รหัส']) || '').trim().toUpperCase();
      if (!code) return;
      if (seenCodes.has(code)) return;
      seenCodes.add(code);

      if (myEvaluatedCodeSet.has(code)) {
        skippedExisting.push({ sheetName, rowNo, appCode: code });
        return;
      }

      const app = appByCode[code];
      if (!app) {
        errors.push({ sheetName, rowNo, appCode: code, reason: 'ไม่พบรหัสใบสมัครนี้ในรายการที่ท่านมีสิทธิ์ประเมิน' });
        return;
      }

      const annex = D.getAwardByCode(app.awardCode).annex;
      const d1Raw = findCol(data, ['ด้าน5.1', 'ด้าน4.1', 'ด้านที่1']);
      const d2Raw = findCol(data, ['ด้าน5.2', 'ด้าน4.2', 'ด้านที่2']);
      const d3Raw = findCol(data, ['ด้าน5.3', 'ด้านที่3']);
      const d4Raw = findCol(data, ['ด้าน5.4', 'ด้านที่4']);
      const decRaw = String(findCol(data, ['สรุปมติ', 'มติ']) || '').trim();
      const comment = String(findCol(data, ['ความเห็น', 'เหตุผล', 'หมายเหตุ']) || '').trim();

      const isBlank = (v) => v === '' || v === null || v === undefined;

      // แนบท้าย 3: อุบลเสมาจริยากร (ผ่านเกณฑ์ / ไม่ผ่านเกณฑ์ เท่านั้น)
      if (app.awardCode === 'JR' || annex === 3) {
        if (!decRaw) {
          blankCount.n++;
          return;
        }
        let normalizedDec = '';
        if (decRaw === 'ผ่านเกณฑ์' || decRaw === 'ผ่าน' || decRaw === 'ผ่านการคัดเลือก') normalizedDec = 'ผ่านเกณฑ์';
        else if (decRaw === 'ไม่ผ่านเกณฑ์' || decRaw === 'ไม่ผ่าน' || decRaw === 'ไม่ผ่านการคัดเลือก') normalizedDec = 'ไม่ผ่านเกณฑ์';
        else {
          errors.push({ sheetName, rowNo, appCode: code, reason: 'รางวัลอุบลเสมาจริยากร ต้องกรอกสรุปมติเป็น "ผ่านเกณฑ์" หรือ "ไม่ผ่านเกณฑ์"' });
          return;
        }
        ready.push({
          appCode: code, fullName: app.fullName, awardName: app.awardName,
          evalMode: 'passfail', domainScores: {}, scores: {},
          totalScore: 0, maxScore: 0, decision: normalizedDec, comment
        });
        return;
      }

      if (annex === 1) {
        if (isBlank(d1Raw) && isBlank(d2Raw) && isBlank(d3Raw) && isBlank(d4Raw) && !decRaw) {
          blankCount.n++;
          return;
        }
        const d1 = Number(d1Raw), d2 = Number(d2Raw), d3 = Number(d3Raw), d4 = Number(d4Raw);
        if ([d1, d2, d3, d4].some(n => isNaN(n) || n < 0 || n > 25) || [d1Raw, d2Raw, d3Raw, d4Raw].some(isBlank)) {
          errors.push({ sheetName, rowNo, appCode: code, reason: 'แนบท้าย 1 ต้องกรอกคะแนนด้าน 5.1–5.4 ครบทั้ง 4 ด้าน (ด้านละ 0–25 คะแนน)' });
          return;
        }
        const total = Number((d1 + d2 + d3 + d4).toFixed(2));
        const decision = total >= passThreshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
        ready.push({
          appCode: code, fullName: app.fullName, awardName: app.awardName,
          evalMode: 'domain', domainScores: { d1, d2, d3, d4 }, scores: {},
          totalScore: total, maxScore: 100, decision, comment
        });
      } else {
        if (isBlank(d1Raw) && isBlank(d2Raw) && !decRaw) {
          blankCount.n++;
          return;
        }
        const d1 = Number(d1Raw), d2 = Number(d2Raw);
        if ([d1, d2].some(n => isNaN(n) || n < 0 || n > 50) || [d1Raw, d2Raw].some(isBlank)) {
          errors.push({ sheetName, rowNo, appCode: code, reason: 'รางวัลอุบลเสมาปูชนียกร ต้องกรอกคะแนนด้าน 4.1–4.2 ครบทั้ง 2 ด้าน (ด้านละ 0–50 คะแนน)' });
          return;
        }
        const total = Number((d1 + d2).toFixed(2));
        const decision = total >= passThreshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
        ready.push({
          appCode: code, fullName: app.fullName, awardName: app.awardName,
          evalMode: 'domain', domainScores: { d1, d2 }, scores: {},
          totalScore: total, maxScore: 100, decision, comment
        });
      }
    });

    return { ready, skippedExisting, blankCount: blankCount.n, errors };
  }

  function parseCsvText(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const lines = [];
    let cur = [], field = '', inQ = false;
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i];
      if (inQ) {
        if (c === '"' && clean[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') inQ = false;
        else field += c;
      } else {
        if (c === '"') inQ = true;
        else if (c === ',') { cur.push(field); field = ''; }
        else if (c === '\r' || c === '\n') {
          if (c === '\r' && clean[i + 1] === '\n') i++;
          cur.push(field);
          if (cur.some(x => x.trim() !== '')) lines.push(cur);
          cur = []; field = '';
        } else field += c;
      }
    }
    if (field || cur.length) { cur.push(field); lines.push(cur); }
    if (lines.length < 2) return [];
    const headers = lines[0].map(h => h.trim());
    return lines.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] !== undefined ? row[i].trim() : ''; });
      return obj;
    });
  }

  /**
   * ส่งออกไฟล์ Excel (.xlsx) รายชื่อผู้ตอบรับการเข้ารับรางวัล แยกชีตตามความประสงค์รับรางวัลและรายการจัดทำ
   * เพื่อส่งต่อร้านทำเกียรติบัตร ร้านทำโล่รางวัล ทีมหน้างานโรงแรม และทีมจัดส่งไปรษณีย์ได้ทันที!
   */
  async function exportConfirmationsExcel(confirmations, applications = []) {
    const list = Array.isArray(confirmations) ? confirmations : [];
    const appMap = new Map((Array.isArray(applications) ? applications : []).map(a => [String(a.appCode || '').trim().toUpperCase(), a]));
    const getPlaqueMeta = (c) => {
      const a = appMap.get(String(c.appCode || '').trim().toUpperCase()) || {};
      const merged = Object.assign({}, a, c);
      return {
        personnelType: a.personnelType || c.personnelType || '-',
        subCategory: a.subCategory || c.subCategory || '-',
        plaqueTitle: U.buildPlaqueTitleText(merged)
      };
    };
    if (!list.length) {
      window.App.toast('ยังไม่มีรายชื่อผู้ตอบรับการเข้ารับรางวัลสำหรับส่งออกไฟล์ Excel', 'info');
      return;
    }

    if (typeof window.XLSX === 'undefined') {
      window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ Excel แยกชีต (.xlsx)...', 'info');
      await ensureXlsxLoaded();
    }
    if (typeof window.XLSX === 'undefined') {
      window.App.toast('ไม่สามารถโหลดตัวสร้างไฟล์ .xlsx ได้ กรุณาใช้ปุ่ม Export CSV แทนครับ', 'err');
      return;
    }

    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
    const sorted = list.slice().sort((a, b) => {
      const oa = awardOrder[a.awardCode] || 99, ob = awardOrder[b.awardCode] || 99;
      if (oa !== ob) return oa - ob;
      return String(a.appCode || '').localeCompare(String(b.appCode || ''));
    });

    const hasCert = c => String(c.wantCertificate || '').includes('ประสงค์รับเกียรติบัตร') || Number(c.certFee || 0) > 0;
    const hasPlaque = c => String(c.wantPlaque || '').includes('ประสงค์รับโล่รางวัล') || Number(c.plaqueFee || 0) > 0;
    const hasPlaqueBox = c => String(c.wantPlaqueBox || '').includes('ประสงค์รับโล่รางวัลพร้อมกล่อง') || Number(c.plaqueBoxFee || 0) > 0;
    const isPostal = c => String(c.attendanceType || '').includes('ไปรษณีย์');
    const isSelf = c => !isPostal(c);

    const itemSummary = c => {
      const arr = [];
      if (hasCert(c)) arr.push('เกียรติบัตร (100)');
      if (hasPlaque(c)) arr.push('โล่รางวัล (1,000)');
      if (hasPlaqueBox(c)) arr.push('โล่รางวัลพร้อมกล่อง (1,200)');
      return arr.join(' + ') || '-';
    };

    // ชีต 1: สรุปยอดรวมจัดทำรางวัลสำหรับสั่งร้านค้าและการเงิน
    const sumAoa = [
      ['สรุปยอดจัดทำเกียรติบัตร โล่รางวัล และรูปแบบการรับรางวัล — งานวันครู ครั้งที่ 71 พ.ศ. 2570'],
      ['สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • ข้อมูล ณ วันที่:', new Date().toLocaleString('th-TH')],
      [''],
      ['ประเภทรางวัล (ชื่อเต็ม)', 'ผู้ตอบรับทั้งหมด (ราย)', 'เกียรติบัตร 100 บ. (ใบ)', 'โล่รางวัล 1,000 บ. (อัน)', 'โล่รางวัลพร้อมกล่อง 1,200 บ. (ชุด)', 'รับเองในงานวันครู (ราย)', 'จัดส่งไปรษณีย์ (ราย)', 'ยอดชำระรวม (บาท)']
    ];
    let gTotal = 0, gCert = 0, gPlq = 0, gBox = 0, gSelf = 0, gPost = 0, gMoney = 0;
    D.AWARDS.forEach(aw => {
      const sub = sorted.filter(c => c.awardCode === aw.code);
      const nCert = sub.filter(hasCert).length;
      const nPlq = sub.filter(hasPlaque).length;
      const nBox = sub.filter(hasPlaqueBox).length;
      const nSelf = sub.filter(isSelf).length;
      const nPost = sub.filter(isPostal).length;
      const nMoney = sub.reduce((s, c) => s + Number(c.totalAmount || c.plaqueAmount || 0), 0);
      gTotal += sub.length; gCert += nCert; gPlq += nPlq; gBox += nBox; gSelf += nSelf; gPost += nPost; gMoney += nMoney;
      sumAoa.push([aw.name, sub.length, nCert, nPlq, nBox, nSelf, nPost, nMoney]);
    });
    sumAoa.push(['รวมทั้งหมดทุกประเภทรางวัล', gTotal, gCert, gPlq, gBox, gSelf, gPost, gMoney]);
    const wsSum = XLSX.utils.aoa_to_sheet(sumAoa);
    wsSum['!cols'] = [{ wch: 36 }, { wch: 18 }, { wch: 20 }, { wch: 20 }, { wch: 26 }, { wch: 20 }, { wch: 18 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsSum, 'สรุปยอดรวมจัดทำรางวัล');

    const appendListSheet = (sheetName, rowsData, mode) => {
      const cols = mode === 'postal'
        ? ['ลำดับ', 'รหัสใบสมัคร', 'ประเภทรางวัล', 'ชื่อ–สกุล ผู้รับรางวัล', 'ข้อความสลักตำแหน่งดีเด่นบนโล่', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'รายการรางวัลที่ต้องแพ็คส่ง', 'ที่อยู่จัดส่งทางไปรษณีย์', 'เบอร์โทรศัพท์สำหรับจัดส่ง', 'ยอดชำระรวม (บาท)', 'ลิงก์สลิป']
        : (mode === 'shop'
            ? ['ลำดับ', 'รหัสใบสมัคร', 'ประเภทรางวัล', 'ชื่อ–สกุล (สำหรับพิมพ์บนเกียรติบัตร/โล่)', 'ข้อความสลักตำแหน่งดีเด่นบนโล่/เกียรติบัตร', 'ประเภทตามประกาศ', 'กลุ่มสาระ/ตำแหน่งย่อย', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'รูปแบบการรับรางวัล', 'เบอร์โทรศัพท์', 'หมายเหตุ']
            : ['ลำดับ', 'รหัสใบสมัคร', 'ประเภทรางวัล', 'ชื่อ–สกุล ผู้รับรางวัล', 'ข้อความสลักตำแหน่งดีเด่นบนโล่', 'ประเภทตามประกาศ', 'กลุ่มสาระ/ตำแหน่งย่อย', 'ตำแหน่ง', 'สถานศึกษา/หน่วยงาน', 'รูปแบบการรับรางวัล', 'ผู้เสนอชื่อมารับแทน', 'รายการที่เลือก', 'ที่อยู่จัดส่งไปรษณีย์', 'เบอร์โทรติดต่อ', 'ค่าเกียรติบัตร', 'ค่าโล่รางวัล', 'ค่าโล่พร้อมกล่อง', 'ค่าจัดส่ง', 'ยอดชำระรวม (บาท)', 'ลิงก์สลิป', 'เวลาตอบรับ']);
      const aoa = [cols];
      rowsData.forEach((c, idx) => {
        const awInfo = D.getAwardByCode(c.awardCode);
        const pm = getPlaqueMeta(c);
        if (mode === 'postal') {
          aoa.push([
            idx + 1, c.appCode, c.awardName, c.confirmedFullName, pm.plaqueTitle, c.confirmedPosition, c.confirmedOrg,
            itemSummary(c), c.shippingAddress || '-', U.formatThaiPhone(c.shippingPhone || c.phone || ''),
            Number(c.totalAmount || c.plaqueAmount || 0), c.slipUrl || ''
          ]);
        } else if (mode === 'shop') {
          aoa.push([
            idx + 1, c.appCode, c.awardName, c.confirmedFullName, pm.plaqueTitle, pm.personnelType, pm.subCategory, c.confirmedPosition, c.confirmedOrg,
            c.attendanceType, U.formatThaiPhone(c.phone || ''), c.note || ''
          ]);
        } else {
          aoa.push([
            idx + 1, c.appCode, c.awardName, c.confirmedFullName, pm.plaqueTitle, pm.personnelType, pm.subCategory, c.confirmedPosition, c.confirmedOrg,
            c.attendanceType, c.proxyName || '-', itemSummary(c), c.shippingAddress || '-',
            U.formatThaiPhone(c.shippingPhone || c.phone || ''),
            Number(c.certFee || 0), Number(c.plaqueFee || 0), Number(c.plaqueBoxFee || 0), Number(c.shippingFee || 0),
            Number(c.totalAmount || c.plaqueAmount || 0), c.slipUrl || '', c.confirmedAt || ''
          ]);
        }
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = cols.map((_, i) => ({ wch: i === 0 ? 8 : (i === 2 || i === 4 || i === 5 || i === 8 ? 34 : 22) }));
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    // ชีต 2–4: แยกตามรายการสั่งจัดทำสำหรับร้านค้า (เกียรติบัตร / โล่ 1,000 / โล่พร้อมกล่อง 1,200)
    appendListSheet('1_ร้านทำเกียรติบัตร_100', sorted.filter(hasCert), 'shop');
    appendListSheet('2_ร้านทำโล่รางวัล_1000', sorted.filter(hasPlaque), 'shop');
    appendListSheet('3_ร้านทำโล่พร้อมกล่อง_1200', sorted.filter(hasPlaqueBox), 'shop');

    // ชีต 5–6: แยกตามช่องทางการรับรางวัล (งานวันครู / จัดส่งไปรษณีย์)
    appendListSheet('4_รับเอง_งานวันครู71', sorted.filter(isSelf), 'full');
    appendListSheet('5_จัดส่งทางไปรษณีย์', sorted.filter(isPostal), 'postal');

    // ชีต 7: ตารางรวมทั้งหมดสำหรับงานการเงิน
    appendListSheet('6_รวมทั้งหมดและการเงิน', sorted, 'full');

    XLSX.writeFile(wb, `รายงานตอบรับแยกประเภทจัดทำรางวัล_วันครู71_${dateStamp}.xlsx`);
    window.App.toast(`ส่งออกไฟล์ Excel แยก 7 ชีต (รวม ${sorted.length} รายการ) เรียบร้อยแล้ว`, 'ok');
  }

  /**
   * ส่งออกไฟล์ Excel (.xlsx) ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป (เรียงลำดับตามตัวอักษร ก–ฮ แยกชีต 5 รางวัล)
   */
  async function exportAnnouncementExcel(applications) {
    const allApps = Array.isArray(applications) ? applications : [];
    const activePassed = allApps.filter(a => a.status !== 'ยกเลิก' && (String(a.published || '').toUpperCase() === 'TRUE' || a.status === 'ผ่านการคัดเลือก'));
    const list = activePassed.length ? activePassed : allApps.filter(a => a.status !== 'ยกเลิก');
    if (!list.length) {
      window.App.toast('ไม่พบรายชื่อสำหรับส่งออกประกาศผล Excel', 'info');
      return;
    }

    if (typeof window.XLSX === 'undefined') {
      window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ประกาศผล Excel (.xlsx)...', 'info');
      await ensureXlsxLoaded();
    }
    if (typeof window.XLSX === 'undefined') {
      window.App.toast('ไม่สามารถโหลดตัวสร้างไฟล์ .xlsx ได้ กรุณาใช้ปุ่ม Export CSV แทนครับ', 'err');
      return;
    }

    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
    const sortedAll = list.slice().sort((a, b) => {
      const oa = awardOrder[a.awardCode] || 99, ob = awardOrder[b.awardCode] || 99;
      if (oa !== ob) return oa - ob;
      return U.sortThaiAlphabetical(a, b);
    });

    // ชีต 1: สรุปจำนวนแยกตาม 5 รางวัล
    const sumAoa = [
      ['ประกาศรายชื่อผู้ผ่านการประเมิน ที่ได้รับคะแนน 95 คะแนนขึ้นไป — รางวัลบุคลากรดีเด่น ประจำปี 2569'],
      ['สำนักงานศึกษาธิการจังหวัดอุบลราชธานี • งานวันครู ครั้งที่ 71 พ.ศ. 2570 • เรียงลำดับตามตัวอักษร (ก–ฮ)'],
      ['หมายเหตุ: ขอให้ผู้ผ่านการคัดเลือกตรวจสอบความถูกต้องของคำนำหน้า ชื่อ–นามสกุล และประเภทตามประกาศ ภายในวันที่ 3 มกราคม 2570 เพื่อนำไปจัดทำเกียรติบัตรและโล่รางวัล'],
      [''],
      ['ลำดับ', 'ประเภทรางวัล', 'จำนวนผู้ผ่านการประเมิน (ราย)', 'ผู้บริหาร', 'ครู', 'บุคลากร', 'ศึกษานิเทศก์', 'ขึ้นประกาศแล้ว']
    ];
    D.AWARDS.forEach((aw, i) => {
      const sub = sortedAll.filter(a => a.awardCode === aw.code);
      sumAoa.push([
        i + 1, aw.name, sub.length,
        sub.filter(a => a.personnelType === 'ประเภทผู้บริหาร').length,
        sub.filter(a => a.personnelType === 'ประเภทครู').length,
        sub.filter(a => a.personnelType === 'ประเภทบุคลากร').length,
        sub.filter(a => a.personnelType === 'ประเภทศึกษานิเทศก์').length,
        sub.filter(a => String(a.published || '').toUpperCase() === 'TRUE').length
      ]);
    });
    sumAoa.push([
      '', 'รวมทั้งหมดทุกประเภทรางวัล', sortedAll.length,
      sortedAll.filter(a => a.personnelType === 'ประเภทผู้บริหาร').length,
      sortedAll.filter(a => a.personnelType === 'ประเภทครู').length,
      sortedAll.filter(a => a.personnelType === 'ประเภทบุคลากร').length,
      sortedAll.filter(a => a.personnelType === 'ประเภทศึกษานิเทศก์').length,
      sortedAll.filter(a => String(a.published || '').toUpperCase() === 'TRUE').length
    ]);
    const wsSum = XLSX.utils.aoa_to_sheet(sumAoa);
    wsSum['!cols'] = [{ wch: 8 }, { wch: 36 }, { wch: 24 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wsSum, 'สรุปยอดประกาศผล');

    const headers = [
      'ลำดับ', 'รหัสใบสมัคร', 'ประเภทรางวัล', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ชื่อ–สกุลเต็ม',
      'ประเภทตามประกาศ', 'กลุ่มสาระ / ตำแหน่งย่อย', 'ข้อความสลักตำแหน่งดีเด่นบนโล่',
      'ตำแหน่ง', 'สถานศึกษา / หน่วยงาน', 'สังกัด', 'ผลการประเมิน', 'สถานะขึ้นประกาศ'
    ];
    const buildSheet = (sheetName, rowsData) => {
      const aoa = [headers];
      rowsData.forEach((a, idx) => {
        aoa.push([
          idx + 1, a.appCode || '', a.awardName || '', a.prefix || '', a.firstName || '', a.lastName || '', a.fullName || '',
          a.personnelType || '-', a.subCategory || '-', U.buildPlaqueTitleText(a),
          a.position || '', a.schoolOrOrg || '', a.agency || '',
          'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป',
          String(a.published || '').toUpperCase() === 'TRUE' ? 'ขึ้นประกาศแล้ว' : 'รอขึ้นประกาศ'
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 8 }, { wch: 18 }, { wch: 30 }, { wch: 14 }, { wch: 18 }, { wch: 20 }, { wch: 28 },
        { wch: 20 }, { wch: 28 }, { wch: 34 }, { wch: 24 }, { wch: 30 }, { wch: 28 }, { wch: 28 }, { wch: 16 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    buildSheet('รวมทั้งหมด_เรียง ก-ฮ', sortedAll);
    const sheetNames = {
      PS: '1_เพชรเสมา',
      RT: '2_ราชธานี',
      KN: '3_คุณูปการ',
      PC: '4_ปูชนียกร',
      JR: '5_จริยากร'
    };
    D.AWARDS.forEach(aw => {
      const sub = sortedAll.filter(a => a.awardCode === aw.code);
      buildSheet(sheetNames[aw.code] || aw.code, sub);
    });

    XLSX.writeFile(wb, `ประกาศรายชื่อผู้ผ่านการประเมิน_95คะแนนขึ้นไป_เรียงตัวอักษร_${dateStamp}.xlsx`);
    window.App.toast(`ดาวน์โหลดไฟล์ประกาศผล Excel แยก 7 ชีต (รวม ${sortedAll.length.toLocaleString()} ราย — เรียง ก–ฮ) เรียบร้อยแล้ว`, 'ok');
  }

  /**
   * ส่งออกไฟล์ Excel (.xlsx) ใบสั่งผลิตสำหรับ “ร้านทำโล่และเกียรติบัตร” โดยเฉพาะ (เข้าใจง่าย ร้านไม่สับสน)
   * รับเฉพาะรายชื่อที่ผ่านการคัดกรองความถูกต้องแล้ว 100% (ตัดโอนขาด/โอนเกิน/ยังไม่ตรวจชื่อ/ไม่ผ่านประเมินออกทั้งหมด)
   */
  async function exportShopProductionExcel(readyRows, meta = {}) {
    const list = Array.isArray(readyRows) ? readyRows : [];
    if (!list.length) {
      window.App.toast('ไม่มีรายการที่ผ่านเกณฑ์พร้อมส่งร้านผลิตในเงื่อนไขที่เลือก', 'warn');
      return;
    }

    if (typeof window.XLSX === 'undefined') {
      window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ใบสั่งผลิตร้านโล่ (.xlsx)...', 'info');
      await ensureXlsxLoaded();
    }
    if (typeof window.XLSX === 'undefined') {
      window.App.toast('ไม่สามารถโหลดตัวสร้างไฟล์ .xlsx ได้ กรุณาใช้ปุ่ม Export CSV แทน', 'err');
      return;
    }

    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
    const ribbonAwardName = (awName) => String(awName || '').replace(/^รางวัล\s*/, '').trim();

    const sorted = list.slice().sort((a, b) => {
      const oa = awardOrder[a.awardCode] || 99, ob = awardOrder[b.awardCode] || 99;
      if (oa !== ob) return oa - ob;
      return U.sortThaiAlphabetical(
        { firstName: a.app?.firstName || '', lastName: a.app?.lastName || '', fullName: a.fullName },
        { firstName: b.app?.firstName || '', lastName: b.app?.lastName || '', fullName: b.fullName }
      );
    });

    const boxRows = sorted.filter(r => r.wantPlaqueBox);
    const barePlaqueRows = sorted.filter(r => r.wantPlaque);
    const certRows = sorted.filter(r => r.wantCert);
    // รวมทุกชิ้นที่ต้องผลิตตัวโล่ (กรณีรายเดียวสั่งทั้ง 2 แบบ ให้แยก 2 แถวชัดเจนเพื่อให้ยอดผลิตตรงเป๊ะ!)
    const allPlaqueJobs = [];
    sorted.forEach(r => {
      if (r.wantPlaqueBox) allPlaqueJobs.push({ row: r, packLabel: 'ใส่กล่อง (โล่พร้อมกล่อง)' });
      if (r.wantPlaque) allPlaqueJobs.push({ row: r, packLabel: 'ไม่ใส่กล่อง (เฉพาะโล่)' });
    });

    // ชีต 1: ใบสรุปยอดสั่งผลิตรวมสำหรับเจ้าของร้าน
    const sumAoa = [
      ['ใบสรุปยอดสั่งผลิตโล่รางวัลและเกียรติบัตร — งานวันครู ครั้งที่ 71 พ.ศ. 2570 (ส่งร้านผลิต)'],
      ['หน่วยงาน: กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี | วันที่ออกไฟล์:', new Date().toLocaleString('th-TH')],
      ['หมายเหตุคัดกรอง:', meta.filterSummary || 'ผ่านการคัดกรองครบทุกด่านแล้ว (ตัดรายชื่อโอนขาด/โอนเกิน/รอตรวจชื่อ/ไม่ผ่านประเมินออกทั้งหมด)'],
      [''],
      ['ประเภทรางวัล (ข้อความสลักบนริบบิ้น)', 'จำนวนผู้รับ (ราย)', 'เฉพาะโล่ ไม่ใส่กล่อง (อัน)', 'โล่พร้อมกล่อง (ชุด)', 'รวมตัวโล่ต้องผลิตทั้งหมด (อัน)', 'เกียรติบัตร (ใบ)', 'รับงานวันครู (ราย)', 'จัดส่งไปรษณีย์ (ราย)']
    ];
    let tPeople = 0, tBare = 0, tBox = 0, tAllPlaque = 0, tCert = 0, tSelf = 0, tPost = 0;
    D.AWARDS.forEach(aw => {
      const sub = sorted.filter(r => r.awardCode === aw.code);
      const nBare = sub.filter(r => r.wantPlaque).length;
      const nBox = sub.filter(r => r.wantPlaqueBox).length;
      const nAllP = nBare + nBox;
      const nCert = sub.filter(r => r.wantCert).length;
      const nPost = sub.filter(r => r.isPostal).length;
      const nSelf = sub.length - nPost;
      tPeople += sub.length; tBare += nBare; tBox += nBox; tAllPlaque += nAllP; tCert += nCert; tSelf += nSelf; tPost += nPost;
      sumAoa.push([ribbonAwardName(aw.name), sub.length, nBare, nBox, nAllP, nCert, nSelf, nPost]);
    });
    sumAoa.push(['รวมยอดสั่งผลิตทั้งหมดทุกประเภทรางวัล', tPeople, tBare, tBox, tAllPlaque, tCert, tSelf, tPost]);
    sumAoa.push(['']);
    sumAoa.push(['คำแนะนำสำหรับร้านผลิต:', '1) ใช้ชีต “1_โล่พร้อมกล่อง” และ “2_เฉพาะโล่_ไม่ใส่กล่อง” แยกแพ็คกล่องได้ทันที | 2) ใช้ชีต “3_รวมโล่ทุกชิ้น_รันคิวผลิต” หากต้องการรันคิวตัด/พิมพ์โล่พร้อมกัน | 3) ข้อความที่ต้องสลักบนโล่เรียงตามคอลัมน์ บรรทัด 1 → บรรทัด 2 → บรรทัด 3 ชัดเจนแล้ว']);

    const wsSum = XLSX.utils.aoa_to_sheet(sumAoa);
    wsSum['!cols'] = [{ wch: 34 }, { wch: 16 }, { wch: 24 }, { wch: 20 }, { wch: 26 }, { wch: 16 }, { wch: 18 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsSum, '0_สรุปยอดสั่งผลิต');

    const appendPlaqueSheet = (sheetName, jobs) => {
      const cols = [
        'ลำดับ',
        'รหัสอ้างอิง (ติดหลังโล่/กล่อง)',
        'บรรทัด 1: คำนำหน้า ชื่อ–นามสกุล (สลักบนโล่)',
        'บรรทัด 2: ข้อความตำแหน่งดีเด่น (สลักบนโล่)',
        'บรรทัด 3: ประเภทรางวัล (สลักบนริบบิ้นโล่)',
        'บรรจุภัณฑ์ (กล่อง)',
        'ประเภทตามประกาศ',
        'กลุ่มสาระ / ตำแหน่งย่อย',
        'สถานศึกษา / หน่วยงาน',
        'ช่องทางรับรางวัล'
      ];
      const aoa = [cols];
      jobs.forEach((job, idx) => {
        const r = job.row;
        aoa.push([
          idx + 1,
          r.appCode,
          r.fullName,
          r.plaqueTitle,
          ribbonAwardName(r.awardName),
          job.packLabel,
          r.personnelType || '-',
          r.subCategory || '-',
          r.schoolOrOrg || '-',
          r.isPostal ? 'จัดส่งทางไปรษณีย์' : 'รับในงานวันครู ครั้งที่ 71'
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [
        { wch: 8 }, { wch: 22 }, { wch: 32 }, { wch: 42 }, { wch: 28 },
        { wch: 24 }, { wch: 20 }, { wch: 28 }, { wch: 32 }, { wch: 22 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    appendPlaqueSheet('1_โล่พร้อมกล่อง', boxRows.map(r => ({ row: r, packLabel: 'ใส่กล่อง (โล่พร้อมกล่อง)' })));
    appendPlaqueSheet('2_เฉพาะโล่_ไม่ใส่กล่อง', barePlaqueRows.map(r => ({ row: r, packLabel: 'ไม่ใส่กล่อง (เฉพาะโล่)' })));
    appendPlaqueSheet('3_รวมโล่ทุกชิ้น_รันคิวผลิต', allPlaqueJobs);

    // ชีต 5: สั่งพิมพ์เกียรติบัตร
    const certCols = [
      'ลำดับ',
      'รหัสใบสมัคร',
      'คำนำหน้า ชื่อ–นามสกุล (พิมพ์บนเกียรติบัตร)',
      'ข้อความตำแหน่งดีเด่น',
      'ประเภทรางวัล',
      'ประเภทตามประกาศ',
      'กลุ่มสาระ / ตำแหน่งย่อย',
      'สถานศึกษา / หน่วยงาน',
      'ช่องทางรับรางวัล'
    ];
    const certAoa = [certCols];
    certRows.forEach((r, idx) => {
      certAoa.push([
        idx + 1,
        r.appCode,
        r.fullName,
        r.plaqueTitle,
        r.awardName,
        r.personnelType || '-',
        r.subCategory || '-',
        r.schoolOrOrg || '-',
        r.isPostal ? 'จัดส่งทางไปรษณีย์' : 'รับในงานวันครู ครั้งที่ 71'
      ]);
    });
    const wsCert = XLSX.utils.aoa_to_sheet(certAoa);
    wsCert['!cols'] = [
      { wch: 8 }, { wch: 18 }, { wch: 32 }, { wch: 42 }, { wch: 30 },
      { wch: 20 }, { wch: 28 }, { wch: 32 }, { wch: 22 }
    ];
    XLSX.utils.book_append_sheet(wb, wsCert, '4_สั่งพิมพ์เกียรติบัตร');

    const scopeTag = meta.awardCode && meta.awardCode !== 'ALL' ? `_${meta.awardCode}` : '';
    XLSX.writeFile(wb, `ใบสั่งผลิตร้านโล่และเกียรติบัตร${scopeTag}_พร้อมผลิต_${sorted.length}ราย_${dateStamp}.xlsx`);
    window.App.toast(`ส่งออกใบสั่งผลิตร้านโล่และเกียรติบัตร (พร้อมผลิต ${sorted.length.toLocaleString()} ราย • ตัวโล่ ${tAllPlaque} อัน • กล่อง ${tBox} ใบ • เกียรติบัตร ${tCert} ใบ) เรียบร้อยแล้ว`, 'ok');
  }

  return {
    ensureXlsxLoaded,
    downloadPendingTemplate,
    parseUploadedScoreFile,
    exportConfirmationsExcel,
    exportAnnouncementExcel,
    exportShopProductionExcel
  };
})();
