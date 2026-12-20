/**
 * ============================================================================
 * เครื่องมือสร้างไฟล์ Excel (.xlsx) / CSV เฉพาะผู้สมัครรายใหม่สำหรับกรรมการ
 * และอ่าน/ตรวจสอบไฟล์คะแนนที่อัปโหลดกลับ (รองรับ 2,000+ ราย ฟรี 100%)
 * ============================================================================
 */
window.ExcelHelper = (() => {
  const D = window.AWARD_DATA;
  const U = window.Utils;

  // โหลด SheetJS (xlsx.full.min.js) แบบ Lazy-Load เฉพาะเมื่อกรรมการกดใช้งาน Excel เท่านั้น เพื่อไม่ให้หน้าเว็บหลักโหลดช้า!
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

  /**
   * ส่งออกเฉพาะรายใหม่ที่กรรมการท่านนี้ยังไม่เคยประเมิน (!app.myEvaluation)
   */
  async function downloadPendingTemplate(pendingApps, user, format = 'xlsx', passThreshold = 80) {
    if (!pendingApps.length) {
      window.App.toast('ไม่มีผู้สมัครรายใหม่ที่รอการประเมินในขณะนี้ (ท่านประเมินครบทุกรายแล้ว)', 'info');
      return;
    }

    if (format === 'xlsx' && typeof window.XLSX === 'undefined') {
      window.App.toast('กำลังเตรียมเครื่องมือสร้างไฟล์ Excel (.xlsx)...', 'info');
      await ensureXlsxLoaded();
    }

    const annex1Apps = pendingApps.filter(a => D.getAwardByCode(a.awardCode).annex === 1);
    const annex23Apps = pendingApps.filter(a => D.getAwardByCode(a.awardCode).annex !== 1);
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const safeUser = String(user.username || 'judge').replace(/[^a-zA-Z0-9_-]/g, '');

    // หากขอ CSV หรือโหลด SheetJS ไม่ได้ ให้ส่งออก CSV UTF-8 BOM (เปิด Excel ภาษาไทยชัด 100%)
    if (format === 'csv' || typeof window.XLSX === 'undefined') {
      const headers = [
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'ประเภทบุคลากร/กลุ่มสาระ', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_PDFหลักฐาน',
        'ด้านที่1_(แนบท้าย1เต็ม25/แนบท้าย2-3เต็ม50)', 'ด้านที่2_(แนบท้าย1เต็ม25/แนบท้าย2-3เต็ม50)',
        'ด้านที่3_(เฉพาะแนบท้าย1เต็ม25)', 'ด้านที่4_(เฉพาะแนบท้าย1เต็ม25)',
        'สรุปมติ_(ผ่านเกณฑ์/ไม่ผ่านเกณฑ์)', 'ความเห็นกรรมการ'
      ];
      const rows = pendingApps.map(a => [
        a.appCode, a.awardName, `${a.personnelType || ''} ${a.subCategory || ''}`.trim(),
        a.fullName, a.schoolOrOrg, a.agency, a.serviceText || '-',
        a.infographicUrl || '', a.evidenceUrl || '',
        '', '', '', '', '', ''
      ]);
      U.exportToCsv(`แบบฟอร์มคีย์คะแนน_${safeUser}_เฉพาะรายใหม่_${dateStamp}.csv`, headers, rows);
      window.App.toast(`ดาวน์โหลด CSV เฉพาะรายใหม่จำนวน ${pendingApps.length} รายเรียบร้อยแล้ว`, 'ok');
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
        'รวมคะแนน (เต็ม 100)', 'สรุปมติ (ผ่านเกณฑ์/ไม่ผ่านเกณฑ์)', 'ความเห็นกรรมการ'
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
        { wch: 16 }, { wch: 26 }, { wch: 26 }, { wch: 24 }, { wch: 26 },
        { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 28 },
        { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 },
        { wch: 15 }, { wch: 20 }, { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, ws1, 'ประเมิน_แนบท้าย1_4ด้าน');
    }

    if (annex23Apps.length > 0) {
      const aoa2 = [[
        'รหัสใบสมัคร', 'ประเภทรางวัล', 'สถานภาพ/ประเภท', 'ชื่อ-สกุล', 'สถานศึกษา/หน่วยงาน',
        'สังกัด', 'อายุงานถึง_25ธค69', 'ลิงก์_Infographic', 'ลิงก์_แบบรับรอง/PDF',
        'ด้านที่ 1 (เต็ม 50)', 'ด้านที่ 2 (เต็ม 50)',
        'รวมคะแนน (เต็ม 100)', 'สรุปมติ (ผ่านเกณฑ์/ไม่ผ่านเกณฑ์)', 'ความเห็นกรรมการ'
      ]];
      annex23Apps.forEach((a, i) => {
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
        { wch: 16 }, { wch: 24 }, { wch: 22 }, { wch: 24 }, { wch: 26 },
        { wch: 26 }, { wch: 18 }, { wch: 28 }, { wch: 28 },
        { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 30 }
      ];
      XLSX.utils.book_append_sheet(wb, ws2, 'ประเมิน_ปูชนียกร_จริยากร');
    }

    const guide = [
      ['คู่มือการกรอกคะแนนในไฟล์ Excel (สำหรับคณะกรรมการคัดเลือก ประจำปี 2569)'],
      ['กรรมการผู้ดาวน์โหลด:', user.fullName + ' (' + user.username + ')'],
      ['จำนวนผู้สมัครรายใหม่ที่ยังไม่เคยประเมิน:', pendingApps.length + ' ราย'],
      ['เกณฑ์คะแนนผ่านขั้นต่ำของระบบ:', passThreshold + ' คะแนน (ร้อยละ ' + passThreshold + ')'],
      [''],
      ['คำแนะนำการใช้งาน:'],
      ['1. กรอกตัวเลขคะแนนเฉพาะช่องสีด้านที่ 1-4 (แนบท้าย 1 ด้านละไม่เกิน 25 คะแนน) หรือ ด้านที่ 1-2 (ปูชนียกร/จริยากร ด้านละไม่เกิน 50 คะแนน)'],
      ['2. ช่อง "รวมคะแนน" และ "สรุปมติ" มีสูตรคำนวณให้อัตโนมัติ (หรือท่านสามารถพิมพ์คำว่า ผ่านเกณฑ์ / ไม่ผ่านเกณฑ์ เองก็ได้)'],
      ['3. รายการใดที่ยังไม่ได้ประเมิน สามารถเว้นว่างไว้ก่อนได้ ระบบจะข้ามรายการที่เว้นว่างให้อัตโนมัติ'],
      ['4. ห้ามแก้ไข "รหัสใบสมัคร" ในคอลัมน์ A เพราะระบบใช้รหัสนี้เชื่อมตรงกับตัวบุคคล'],
      ['5. เมื่อกรอกเสร็จ กดบันทึกไฟล์แล้วนำไปอัปโหลดกลับในหน้าเว็บ ระบบจะไม่ทับคะแนนเดิมที่ท่านเคยบันทึกไว้แล้ว']
    ];
    const wsGuide = XLSX.utils.aoa_to_sheet(guide);
    wsGuide['!cols'] = [{ wch: 46 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'คำแนะนำการคีย์คะแนน');

    XLSX.writeFile(wb, `แบบฟอร์มคีย์คะแนน_${safeUser}_เฉพาะรายใหม่_${dateStamp}.xlsx`);
    window.App.toast(`ดาวน์โหลด Excel (.xlsx) เฉพาะรายใหม่จำนวน ${pendingApps.length} รายเรียบร้อยแล้ว`, 'ok');
  }

  /**
   * อ่านและตรวจสอบไฟล์คะแนนที่กรรมการอัปโหลดกลับ (รองรับทั้ง .xlsx, .xls และ .csv)
   */
  async function parseUploadedScoreFile(file, evaluableApps, myEvaluatedCodeSet, passThreshold = 80) {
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
      const d1Raw = findCol(data, ['ด้าน5.1', 'ด้านที่1']);
      const d2Raw = findCol(data, ['ด้าน5.2', 'ด้านที่2']);
      const d3Raw = findCol(data, ['ด้าน5.3', 'ด้านที่3']);
      const d4Raw = findCol(data, ['ด้าน5.4', 'ด้านที่4']);
      const decRaw = String(findCol(data, ['สรุปมติ', 'มติ']) || '').trim();
      const comment = String(findCol(data, ['ความเห็น', 'หมายเหตุ']) || '').trim();

      const isBlank = (v) => v === '' || v === null || v === undefined;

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
        const decision = (decRaw === 'ผ่านเกณฑ์' || decRaw === 'ไม่ผ่านเกณฑ์') ? decRaw : (total >= passThreshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์');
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
          errors.push({ sheetName, rowNo, appCode: code, reason: 'ปูชนียกร/จริยากร ต้องกรอกคะแนนด้านที่ 1–2 ครบทั้ง 2 ด้าน (ด้านละ 0–50 คะแนน)' });
          return;
        }
        const total = Number((d1 + d2).toFixed(2));
        const decision = (decRaw === 'ผ่านเกณฑ์' || decRaw === 'ไม่ผ่านเกณฑ์') ? decRaw : (total >= passThreshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์');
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

  return {
    downloadPendingTemplate,
    parseUploadedScoreFile
  };
})();
