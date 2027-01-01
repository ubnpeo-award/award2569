/**
 * เครื่องมือช่วยคำนวณ ตรวจสอบข้อมูล บีบอัดไฟล์ภาพ พิมพ์แบบฟอร์มรับรองหน้า 13-14
 * และไอคอน SVG มาตรฐาน (เส้นสม่ำเสมอ ไม่ใช้อีโมจิ)
 */
window.Utils = {
  THAI_MONTHS: [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ],

  escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  /**
   * ป้องกันคำเฉพาะภาษาไทยและวันที่สำคัญถูกตัดฉีกกลางคำ (เช่น โรงแรมสุ/นีย์แกรนด์, เพชร/เสมา)
   */
  formatThaiSafe(str) {
    const safe = this.escapeHtml(str);
    const terms = [
      'โรงแรมสุนีย์แกรนด์',
      'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี',
      'อุบลคุรุคุณากรเพชรเสมา',
      'อุบลคุรุคุณากรราชธานี',
      'อุบลเสมาคุณูปการ',
      'อุบลเสมาปูชนียกร',
      'อุบลเสมาจริยากร',
      'โล่รางวัลพร้อมกล่อง',
      'โล่รางวัล',
      'เกียรติบัตร',
      'จังหวัดอุบลราชธานี',
      'จ.อุบลราชธานี',
      'งานวันครู ครั้งที่ 71',
      '25 ธันวาคม 2569',
      '25 ธ.ค. 2569',
      '30 ธันวาคม 2569',
      '30 ธ.ค. 2569',
      '29 ธันวาคม 2569',
      '29 ธ.ค. 2569',
      '4 มกราคม 2570',
      '4 ม.ค. 2570',
      '16 มกราคม 2570',
      '16 ม.ค. 2570',
      '12.00 น.',
      '23.59 น.'
    ];
    const pattern = new RegExp('(' + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g');
    return safe.replace(pattern, '<span class="nowrap">$1</span>');
  },

  formatThaiDate(isoDate) {
    if (!isoDate) return '-';
    const raw = String(isoDate).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
      const dt = new Date(raw);
      if (!isNaN(dt.getTime())) {
        return `${dt.getDate()} ${this.THAI_MONTHS[dt.getMonth()] || ''} ${dt.getFullYear() + 543}`;
      }
    }
    const s = raw.split(/[ T]/)[0];
    const parts = s.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
    const beYear = parts[0] + 543;
    return `${parts[2]} ${this.THAI_MONTHS[parts[1] - 1] || ''} ${beYear}`;
  },

  formatThaiDateTime(dtStr) {
    if (!dtStr) return '-';
    const raw = String(dtStr).trim();
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
      const dt = new Date(raw);
      if (!isNaN(dt.getTime())) {
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        return `${dt.getDate()} ${this.THAI_MONTHS[dt.getMonth()] || ''} ${dt.getFullYear() + 543} เวลา ${hh}:${mm} น.`;
      }
    }
    const [d, t] = raw.split(' ');
    const datePart = this.formatThaiDate(d);
    return t ? `${datePart} เวลา ${t.substring(0, 5)} น.` : datePart;
  },

  normalizeApplicationCloseIso(customIso) {
    const raw = String(customIso || (window.APP_ENV && window.APP_ENV.APPLICATION_CLOSE_ISO) || '2026-12-30T12:00:00+07:00').trim();
    const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/.exec(raw);
    if (m) return `${m[1]}T${m[2]}:${m[3] || '00'}+07:00`;
    return '2026-12-30T12:00:00+07:00';
  },

  isApplicationDeadlinePassed(customIso) {
    const closeIso = this.normalizeApplicationCloseIso(customIso);
    return Date.now() > new Date(closeIso).getTime();
  },

  formatApplicationCloseThai(customIso) {
    const iso = this.normalizeApplicationCloseIso(customIso);
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
    if (!m) return '30 ธันวาคม 2569 เวลา 12.00 น.';
    const beYear = Number(m[1]) + 543;
    const monthName = this.THAI_MONTHS[Number(m[2]) - 1] || '';
    return `${Number(m[3])} ${monthName} ${beYear} เวลา ${m[4]}.${m[5]} น.`;
  },

  normalizeSupplementIso(customIso) {
    const raw = String(customIso || (window.APP_ENV && window.APP_ENV.SUPPLEMENT_CLOSE_ISO) || '2026-12-30T12:00:00+07:00').trim();
    const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/.exec(raw);
    if (m) return `${m[1]}T${m[2]}:${m[3] || '00'}+07:00`;
    return '2026-12-30T12:00:00+07:00';
  },

  isSupplementDeadlinePassed(customIso) {
    const iso = this.normalizeSupplementIso(customIso);
    return Date.now() > new Date(iso).getTime();
  },

  formatSupplementDeadlineThai(customIso) {
    const iso = this.normalizeSupplementIso(customIso);
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
    if (!m) return '30 ธันวาคม 2569 เวลา 12.00 น.';
    const beYear = Number(m[1]) + 543;
    const monthName = this.THAI_MONTHS[Number(m[2]) - 1] || '';
    return `${Number(m[3])} ${monthName} ${beYear} เวลา ${m[4]}.${m[5]} น.`;
  },

  normalizeAnnouncementUnlockIso(customIso) {
    const raw = String(customIso || (window.APP_ENV && window.APP_ENV.ANNOUNCEMENT_UNLOCK_ISO) || '2027-01-01T00:00:00+07:00').trim();
    const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/.exec(raw);
    if (m) return `${m[1]}T${m[2]}:${m[3] || '00'}+07:00`;
    return '2027-01-01T00:00:00+07:00';
  },

  getAnnouncementHeroFlipIso(customIso) {
    const target = '2027-01-01T00:00:00+07:00';
    if (customIso) {
      const norm = this.normalizeAnnouncementUnlockIso(customIso);
      const tNorm = new Date(norm).getTime();
      const tDef = new Date(target).getTime();
      if (!isNaN(tNorm) && tNorm <= tDef) return norm;
    }
    return target;
  },

  formatAnnouncementDateLabel(rawText) {
    const s = String(rawText || '').trim();
    if (!s || /^(?:ภายใน\s*)?(?:วันจันทร์ที่|วันที่)\s*4\s*มกราคม\s*2570$/.test(s)) {
      return 'ภายในวันที่ 4 มกราคม 2570';
    }
    return s;
  },

  /**
   * เรียงรายชื่อตามตัวอักษรภาษาไทย (ก–ฮ) โดยเรียงจากชื่อจริง -> นามสกุล (ตัดคำนำหน้าออก)
   */
  extractSortableThaiName(obj) {
    if (!obj) return '';
    const fn = String(obj.firstName || '').trim();
    const ln = String(obj.lastName || '').trim();
    if (fn) return `${fn} ${ln}`.trim();
    let full = String(obj.fullName || obj.confirmedFullName || '').trim();
    full = full.replace(/^(?:ว่าที่ร้อยเอกหญิง|ว่าที่ร้อยโทหญิง|ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยเอก|ว่าที่ร้อยโท|ว่าที่ร้อยตรี|นางสาว|พระครู|พระมหา|นาง|นาย|ดร\.|ผศ\.|รศ\.|ศ\.)\s*/i, '').trim();
    return full;
  },

  sortThaiAlphabetical(a, b) {
    const na = this.extractSortableThaiName(a);
    const nb = this.extractSortableThaiName(b);
    const cmp = na.localeCompare(nb, 'th');
    if (cmp !== 0) return cmp;
    return String(a?.appCode || '').localeCompare(String(b?.appCode || ''));
  },

  /**
   * จัดรูปแบบชื่อกลุ่มงาน/ตำแหน่งย่อยให้กระชับและไม่เกิดวงเล็บซ้อนหลายชั้น
   * เช่น "บุคลากรทางการศึกษา (38 ค.(2))" -> "บุคลากรทางการศึกษาอื่น 38ค.(2)"
   */
  formatSubCategoryLabel(subCat) {
    const raw = String(subCat || '').trim();
    if (!raw) return '';
    return raw
      .replace(/บุคลากรทางการศึกษา(?:อื่น)?\s*\(\s*38\s*ค\.?\s*\(\s*2\s*\)\s*\)/g, 'บุคลากรทางการศึกษาอื่น 38ค.(2)')
      .replace(/บุคลากรทางการศึกษาอื่น\s*38\s*ค\.?\s*\(\s*2\s*\)/g, 'บุคลากรทางการศึกษาอื่น 38ค.(2)');
  },

  /**
   * สร้างข้อความตำแหน่งดีเด่นสำหรับสลักบนโล่/เกียรติบัตร ตามตัวอย่างโล่จริง (วันครู ครั้งที่ 71 พ.ศ. 2570)
   * - ครู: ดึงกลุ่มสาระการเรียนรู้ -> "เป็นครู[กลุ่มสาระ]ดีเด่น ประจำปี 2569"
   * - ผู้บริหาร: แยก "เป็นผู้บริหารสถานศึกษาดีเด่น" vs "เป็นผู้บริหารการศึกษาดีเด่น"
   * - ศึกษานิเทศก์: "เป็นศึกษานิเทศก์ดีเด่น ประจำปี 2569"
   * - บุคลากร: "เป็นบุคลากรทางการศึกษาดีเด่น ประจำปี 2569"
   */
  buildPlaqueTitleText(item) {
    if (!item) return 'เป็นบุคลากรทางการศึกษาดีเด่น ประจำปี 2569';
    const pt = String(item.personnelType || '').trim();
    const subRaw = String(item.subCategory || '').trim();
    const pos = String(item.position || item.confirmedPosition || '').trim();
    const cleanSub = subRaw.replace(/^\(\d+\)\s*/, '').trim();

    if (pt === 'ประเภทครู' || (!pt && /^ครู|อาจารย์|ผู้สอน/.test(pos))) {
      if (!cleanSub) return 'เป็นครูดีเด่น ประจำปี 2569';
      if (cleanSub.includes('ปฐมวัย')) return 'เป็นครูปฐมวัยดีเด่น ประจำปี 2569';
      if (cleanSub.includes('ภาษาต่างประเทศ') || /ภาษา(?:อังกฤษ|จีน|ญี่ปุ่น|ฝรั่งเศส|เกาหลี|เยอรมัน|เวียดนาม|เขมร|กัมพูชา|ลาว|พม่า|เมียนมา|มลายู|สเปน|อาหรับ|รัสเซีย|บาลี|สันสกฤต)/.test(cleanSub)) {
        const langMatch = cleanSub.match(/ภาษา(อังกฤษ|จีน|ญี่ปุ่น|ฝรั่งเศส|เกาหลี|เยอรมัน|เวียดนาม|เขมร|กัมพูชา|ลาว|พม่า|เมียนมา|มลายู|สเปน|อาหรับ|รัสเซีย|บาลี|สันสกฤต)/);
        if (langMatch) return `เป็นครูภาษา${langMatch[1]}ดีเด่น ประจำปี 2569`;
        const parenMatch = cleanSub.match(/ภาษาต่างประเทศ\s*\(([^)]+)\)/);
        if (parenMatch && parenMatch[1]) {
          const customLang = parenMatch[1].trim().replace(/^ภาษา/, '').trim();
          if (customLang && !customLang.includes('อื่นๆ')) return `เป็นครูภาษา${customLang}ดีเด่น ประจำปี 2569`;
        }
        return 'เป็นครูภาษาอังกฤษดีเด่น ประจำปี 2569';
      }
      if (cleanSub.includes('ภาษาไทย')) return 'เป็นครูภาษาไทยดีเด่น ประจำปี 2569';
      if (cleanSub.includes('คณิตศาสตร์')) return 'เป็นครูคณิตศาสตร์ดีเด่น ประจำปี 2569';
      if (cleanSub.includes('วิทยาศาสตร์')) return 'เป็นครูวิทยาศาสตร์และเทคโนโลยีดีเด่น ประจำปี 2569';
      if (cleanSub.includes('สังคมศึกษา')) return 'เป็นครูสังคมศึกษา ศาสนา และวัฒนธรรมดีเด่น ประจำปี 2569';
      if (cleanSub.includes('ศิลป')) return 'เป็นครูศิลปศึกษาดีเด่น ประจำปี 2569';
      if (cleanSub.includes('สุขศึกษา') || cleanSub.includes('พลศึกษา')) return 'เป็นครูสุขศึกษาและพลศึกษาดีเด่น ประจำปี 2569';
      if (cleanSub.includes('การงานอาชีพ')) return 'เป็นครูการงานอาชีพดีเด่น ประจำปี 2569';
      if (cleanSub.includes('กิจกรรมพัฒนาผู้เรียน')) return 'เป็นครูกิจกรรมพัฒนาผู้เรียนดีเด่น ประจำปี 2569';
      return `เป็นครู${cleanSub}ดีเด่น ประจำปี 2569`;
    }

    if (pt === 'ประเภทผู้บริหาร' || (!pt && /ผู้อำนวยการ|ผู้บริหาร|ศึกษาธิการ|ผู้รับใบอนุญาต|ผู้จัดการ/.test(pos))) {
      const checkStr = `${cleanSub} ${pos}`;
      const isEduAdmin = /ศึกษาธิการจังหวัด|เขตพื้นที่การศึกษา|หน่วยงานทางการศึกษา|ผู้อำนวยการกลุ่ม|ผู้อำนวยการหน่วย|ผู้อำนวยการฝ่าย|ผู้อำนวยการกอง|ผู้อำนวยการสำนัก/.test(checkStr);
      if (isEduAdmin) return 'เป็นผู้บริหารการศึกษาดีเด่น ประจำปี 2569';
      return 'เป็นผู้บริหารสถานศึกษาดีเด่น ประจำปี 2569';
    }

    if (pt === 'ประเภทศึกษานิเทศก์' || (!pt && pos.includes('ศึกษานิเทศก์'))) {
      return 'เป็นศึกษานิเทศก์ดีเด่น ประจำปี 2569';
    }

    return 'เป็นบุคลากรทางการศึกษาดีเด่น ประจำปี 2569';
  },

  isAnnouncementDateReached(customIso) {
    const rawIso = (customIso && typeof customIso === 'object') ? customIso.announcementUnlockIso : customIso;
    const unlockIso = this.normalizeAnnouncementUnlockIso(rawIso);
    return Date.now() >= new Date(unlockIso).getTime();
  },

  getCountdownParts(targetIso) {
    const diff = new Date(targetIso).getTime() - Date.now();
    if (isNaN(diff) || diff <= 0) {
      return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
    }
    const totalSec = Math.floor(diff / 1000);
    return {
      expired: false,
      days: Math.floor(totalSec / 86400),
      hours: Math.floor((totalSec % 86400) / 3600),
      minutes: Math.floor((totalSec % 3600) / 60),
      seconds: totalSec % 60
    };
  },

  getOfficialFormPdf(type) {
    if (type === 'EXTENSION') {
      return {
        url: 'forms/announcement-extension-30dec2569.pdf',
        downloadName: 'ประกาศขยายระยะเวลาการรับสมัคร_รางวัลบุคลากรดีเด่น_2569_ถึง30ธค69.pdf',
        title: 'ประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี เรื่อง ขยายระยะเวลาการรับสมัครและยื่นเอกสารเพิ่มเติม (ถึง 30 ธ.ค. 2569 เวลา 12.00 น.)'
      };
    }
    if (type === 'ANNOUNCEMENT') {
      return {
        url: 'forms/announcement-2569.pdf',
        downloadName: 'ประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี_รางวัลบุคลากรดีเด่น_2569.pdf',
        title: 'ประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี เรื่อง การคัดเลือกรางวัลบุคลากรดีเด่น ประจำปี 2569 (ฉบับลงนาม 14 หน้า)'
      };
    }
    if (type === 'JR') {
      return {
        url: 'forms/form-jariyakorn.pdf',
        downloadName: 'แบบฟอร์มหนังสือรับรองความประพฤติและการปลอดอบายมุข.pdf',
        title: 'แบบฟอร์มหนังสือรับรองความประพฤติและการปลอดอบายมุข (รางวัลอุบลเสมาจริยากร)'
      };
    }
    return {
      url: 'forms/form-puchaniyakorn.pdf',
      downloadName: 'แบบรับรองการเสนอชื่อรางวัล_อุบลเสมาปูชนียกร.pdf',
      title: 'แบบรับรองการเสนอชื่อรางวัล “อุบลเสมาปูชนียกร”'
    };
  },

  /**
   * แปลงเลขบัตรประชาชน 13 หลัก หรือเลข Work Permit / หนังสือเดินทาง (ครูต่างชาติ) ให้เป็นมาตรฐานเดียวกัน
   */
  normalizeIdentityId(raw) {
    const s = String(raw || '').replace(/^'/, '').trim();
    if (!s) return '';
    if (/[a-zA-Z]/.test(s)) {
      return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    }
    return s.replace(/\D/g, '').slice(0, 20);
  },

  /**
   * ตรวจสอบเลข Work Permit / หนังสือเดินทางของครูต่างชาติ (5–20 ตัวอักษร/ตัวเลข)
   */
  isValidWorkPermitOrPassport(raw) {
    const id = this.normalizeIdentityId(raw);
    return /^[A-Z0-9]{5,20}$/.test(id);
  },

  /**
   * ตรวจสอบรหัสประจำตัวผู้สมัคร: รองรับทั้งเลข ปชช. 13 หลัก (Mod 11) และ Work Permit/Passport ครูต่างชาติ
   */
  isValidApplicantId(raw, allowWorkPermit = false) {
    const id = this.normalizeIdentityId(raw);
    if (!id) return false;
    if (this.isValidThaiId(id)) return true;
    if (allowWorkPermit && /^[A-Z0-9]{5,20}$/.test(id)) return true;
    if (/[A-Z]/.test(id) && /^[A-Z0-9]{5,20}$/.test(id)) return true;
    return false;
  },

  /**
   * ตรวจสอบเลขประจำตัวประชาชน 13 หลัก ตามสูตร Mod 11 ของกรมการปกครอง
   */
  isValidThaiId(raw) {
    const id = String(raw || '').replace(/\D/g, '');
    if (!/^\d{13}$/.test(id)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += parseInt(id.charAt(i), 10) * (13 - i);
    }
    const check = (11 - (sum % 11)) % 10;
    return check === parseInt(id.charAt(12), 10);
  },

  formatCitizenId(raw) {
    const s = String(raw || '').replace(/^'/, '').trim();
    if (!s) return '';
    // หากเป็นเลข Work Permit / หนังสือเดินทางที่มีตัวอักษรภาษาอังกฤษ หรือยาวไม่เท่ากับ 13 หลัก (เมื่อเป็นตัวเลขล้วน <= 12 หรือ > 13)
    if (/[a-zA-Z]/.test(s)) {
      return s.toUpperCase().replace(/[^A-Z0-9\-/]/g, '').slice(0, 24);
    }
    const rawDigits = s.replace(/\D/g, '');
    if (rawDigits.length > 13) return rawDigits.slice(0, 20);
    const id = rawDigits.slice(0, 13);
    if (id.length <= 1) return id;
    if (id.length <= 5) return `${id.slice(0, 1)}-${id.slice(1)}`;
    if (id.length <= 10) return `${id.slice(0, 1)}-${id.slice(1, 5)}-${id.slice(5)}`;
    if (id.length <= 12) return `${id.slice(0, 1)}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10)}`;
    return `${id.slice(0, 1)}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id.slice(12)}`;
  },

  maskCitizenId(raw) {
    const norm = this.normalizeIdentityId(raw);
    if (!norm) return '-';
    if (/^\d{13}$/.test(norm)) {
      return `${norm[0]}-${norm.slice(1, 5)}-XXXXX-${norm.slice(10, 12)}-${norm[12]}`;
    }
    if (norm.length <= 4) return '****';
    return `${norm.slice(0, 3)}${'*'.repeat(Math.max(3, norm.length - 5))}${norm.slice(-2)}`;
  },

  /**
   * กู้คืนเลข 0 นำหน้าเบอร์โทรศัพท์ไทยที่ถูก Google Sheets ตัดออกอัตโนมัติ
   * เช่น 897181153 -> 0897181153, 45959660 -> 045959660, +66897181153 -> 0897181153
   */
  normalizeThaiPhoneDigits(raw) {
    if (raw === null || raw === undefined) return '';
    const str = String(raw).trim();
    if (!str || str === '-') return '';
    // กรณีมีส่วนขยาย เช่น "ต่อ 105" ให้คงข้อความส่วนท้ายไว้
    const extMatch = str.match(/^(.*?)(\s*(?:ต่อ|ext\.?)\s*\d+.*)$/i);
    const mainPart = extMatch ? extMatch[1].trim() : str;
    const extPart = extMatch ? extMatch[2] : '';

    // รองรับหลายเบอร์คั่นด้วย , หรือ /
    const parts = mainPart.split(/\s*[,/]\s*/).filter(Boolean);
    const normalized = parts.map(part => {
      let d = part.replace(/\D/g, '');
      if (!d) return part.trim();
      if (d.length === 11 && d.startsWith('66')) d = '0' + d.slice(2);
      else if (d.length === 10 && d.startsWith('66')) d = '0' + d.slice(2);
      else if (d.length === 9 && /^[689]/.test(d)) d = '0' + d;
      else if (d.length === 8 && /^[23457]/.test(d)) d = '0' + d;
      return d;
    });
    return normalized.join(', ') + extPart;
  },

  /**
   * แสดงผลเบอร์โทรศัพท์ไทยให้สวยงามมีเลข 0 นำหน้าครบถ้วน (เช่น 089-718-1153 หรือ 045-959-660)
   */
  formatThaiPhone(raw) {
    const norm = this.normalizeThaiPhoneDigits(raw);
    if (!norm) return '-';
    const extMatch = norm.match(/^(.*?)(\s*(?:ต่อ|ext\.?)\s*\d+.*)$/i);
    const mainPart = extMatch ? extMatch[1].trim() : norm;
    const extPart = extMatch ? extMatch[2] : '';
    const formatted = mainPart.split(/\s*,\s*/).map(d => {
      if (/^0[689]\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
      if (/^02\d{7}$/.test(d)) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
      if (/^0[3457]\d{7}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
      return d;
    });
    return formatted.join(', ') + extPart;
  },

  /**
   * คำนวณอายุงานอย่างแม่นยำจาก "วันที่บรรจุ" ถึง "วันที่ 25 ธันวาคม 2569 (2026-12-25)"
   */
  calcServiceDuration(startDateStr, cutoffStr = window.APP_ENV.CUTOFF_DATE) {
    if (!startDateStr) return null;
    const sParts = String(startDateStr).split('-').map(Number);
    const cParts = String(cutoffStr).split('-').map(Number);
    if (sParts.length !== 3 || cParts.length !== 3) return null;

    const start = new Date(sParts[0], sParts[1] - 1, sParts[2]);
    const end = new Date(cParts[0], cParts[1] - 1, cParts[2]);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
    if (start > end) {
      return { invalid: true, message: 'วันที่บรรจุต้องไม่เกินวันที่ปิดรับสมัคร (25 ธันวาคม 2569)' };
    }

    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();

    if (days < 0) {
      months--;
      const prevMonthLast = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
      days += prevMonthLast;
    }
    if (months < 0) {
      years--;
      months += 12;
    }

    return {
      invalid: false,
      years,
      months,
      days,
      text: `${years} ปี ${months} เดือน ${days} วัน`,
      eligiblePhetSema: years >= 20,
      eligibleRatchathani: years >= 10
    };
  },

  /**
   * แปลงไฟล์เป็น Base64 พร้อมบีบอัดภาพอัตโนมัติ (ถ้าเป็น JPG/PNG ขนาดใหญ่) เพื่อไม่ให้อัปโหลด Error
   */
  async prepareFileForUpload(file, docType) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');

    if (!isPdf && !isImg) {
      throw new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG/PNG) หรือไฟล์ PDF เท่านั้น');
    }

    if (docType === 'photo' && !isImg) {
      throw new Error('รูปถ่ายผู้สมัครต้องเป็นไฟล์รูปภาพ (JPG/PNG) เท่านั้น');
    }

    if (docType === 'evidence' && !isPdf) {
      throw new Error('เอกสารหลักฐานหรือร่องรอยการปฏิบัติงาน ต้องจัดรวมเป็นไฟล์ PDF 1 ไฟล์ตามประกาศฯ');
    }

    // ย่อรูปถ่ายผู้สมัครให้ขนาดกะทัดรัด (max 600px, ~50KB) เพื่อโหลดการ์ดสรุปคะแนนไวมากแม้วันละ 2,000 ราย
    if (docType === 'photo' && isImg) {
      const compressed = await this.compressImageToBase64(file, 600, 0.84);
      return {
        fileName: file.name.replace(/\.\w+$/, '.jpg'),
        mimeType: 'image/jpeg',
        base64Data: compressed.base64,
        dataUrlPreview: 'data:image/jpeg;base64,' + compressed.base64,
        sizeLabel: `${(compressed.bytes / 1024).toFixed(0)} KB (ปรับขนาดอัตโนมัติ)`
      };
    }

    const maxBytes = (isPdf ? window.APP_ENV.MAX_PDF_MB : window.APP_ENV.MAX_IMAGE_MB) * 1024 * 1024;
    if (isPdf && file.size > maxBytes) {
      throw new Error(`ไฟล์ PDF "${file.name}" มีขนาด ${(file.size / 1048576).toFixed(1)} MB เกินกำหนด ${window.APP_ENV.MAX_PDF_MB} MB กรุณาย่อขนาดไฟล์ PDF ก่อนอัปโหลดเพื่อป้องกันการส่งไม่ผ่าน`);
    }

    // หากเป็นรูปภาพขนาดเกิน 2.2 MB ให้ย่อความละเอียดอัตโนมัติ (คงความคมชัดสูง 2200px)
    if (isImg && file.size > 2.2 * 1024 * 1024) {
      const compressed = await this.compressImageToBase64(file, 2200, 0.88);
      return {
        fileName: file.name.replace(/\.\w+$/, '.jpg'),
        mimeType: 'image/jpeg',
        base64Data: compressed.base64,
        sizeLabel: `${(compressed.bytes / 1048576).toFixed(2)} MB (ปรับขนาดอัตโนมัติ)`
      };
    }

    const base64 = await this.readFileAsBase64(file);
    return {
      fileName: file.name,
      mimeType: isPdf ? 'application/pdf' : (file.type || 'image/jpeg'),
      base64Data: base64,
      sizeLabel: `${(file.size / 1048576).toFixed(2)} MB`
    };
  },

  readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx > -1 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์จากเครื่องได้'));
      reader.readAsDataURL(file);
    });
  },

  compressImageToBase64(file, maxDim = 2200, quality = 0.88) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, bytes: Math.round((base64.length * 3) / 4) });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('ไม่สามารถประมวลผลไฟล์รูปภาพได้'));
      };
      img.src = url;
    });
  },

  exportToCsv(filename, headers, rows) {
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  /**
   * เปิดหน้าต่างพิมพ์แบบฟอร์มรับรองทางการ (หน้า 13 รางวัลจริยากร / หน้า 14 รางวัลปูชนียกร)
   */
  openPrintableOfficialForm(type, prefill = {}) {
    const e = this.escapeHtml;
    const fullName = prefill.fullName || '..................................................................................';
    const position = prefill.position || '........................................................';
    const academicRank = prefill.academicRank || '....................................';
    const schoolOrOrg = prefill.schoolOrOrg || '........................................................';
    const agency = prefill.agency || '........................................................';

    let bodyHtml = '';
    if (type === 'JR') {
      const yrs = prefill.serviceYears != null ? prefill.serviceYears : '..........';
      const mos = prefill.serviceMonths != null ? prefill.serviceMonths : '..........';
      bodyHtml = `
        <div class="doc-title">แบบฟอร์มหนังสือรับรองความประพฤติและการปลอดอบายมุข</div>
        <div class="doc-subtitle">ประกอบการคัดเลือกรางวัล “อุบลเสมาจริยากร” ประจำปี พ.ศ. 2569</div>
        <div class="doc-right">
          เขียนที่ ${e(prefill.schoolOrOrg || '........................................................................')}<br>
          วันที่ ............ เดือน ........................................ พ.ศ. 2569
        </div>
        <div class="section-head">ส่วนที่ 1 ข้อมูลของผู้บังคับบัญชา (ผู้รับรอง)</div>
        <p>ข้าพเจ้า (นาย/นาง/นางสาว) ${e(prefill.supervisorName || '.................................................................................................................................')}</p>
        <p>ตำแหน่ง ${e(prefill.supervisorPosition || '.............................................................................................................................................................')}</p>
        <p>สถานศึกษา/หน่วยงาน ${e(prefill.schoolOrOrg || '......................................................................................................................................')}</p>
        <p>สังกัด ${e(prefill.agency || '.................................................................................................................................................................')}</p>
        <p>หมายเลขโทรศัพท์ที่ติดต่อได้ ${e(prefill.supervisorPhone || '................................................................................................................................')}</p>

        <div class="section-head">ส่วนที่ 2 ข้อมูลของผู้สมัครเข้ารับการคัดเลือก</div>
        <p>ขอรับรองว่า (นาย/นาง/นางสาว) ${e(fullName)}</p>
        <p>ตำแหน่ง ${e(position)} &nbsp;&nbsp; วิทยฐานะ/ระดับ (ถ้ามี) ${e(academicRank)}</p>
        <p>สถานศึกษา/หน่วยงาน ${e(schoolOrOrg)} &nbsp;&nbsp; สังกัด ${e(agency)}</p>
        <p>ปฏิบัติงานด้านการศึกษาในจังหวัดอุบลราชธานี มาแล้วเป็นระยะเวลา &nbsp; ${e(yrs)} &nbsp; ปี &nbsp; ${e(mos)} &nbsp; เดือน</p>

        <div class="section-head">ส่วนที่ 3 รายการรับรองคุณสมบัติและความประพฤติ</div>
        <p class="indent">ข้าพเจ้าขอรับรองว่าผู้สมัครรายดังกล่าว มีคุณสมบัติและความประพฤติครบถ้วนตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี เรื่อง การคัดเลือกรางวัลบุคลากรดีเด่นของหน่วยงานทางการศึกษา ประจำปี 2569 (แนบท้ายประกาศ 3 รางวัล “อุบลเสมาจริยากร”) ดังนี้</p>
        <p class="check-item">[ &nbsp; ] <strong>ด้านการครองตนปลอดอบายมุข</strong> เป็นผู้ประพฤติปฏิบัติตนสุจริต ยึดมั่นในคุณธรรม ศีลธรรม จริยธรรม และจรรยาบรรณแห่งวิชาชีพ ปลอดจากอบายมุขทุกประเภท (เช่น บุหรี่ บุหรี่ไฟฟ้า เครื่องดื่มแอลกอฮอล์ ยาเสพติด และการพนัน) มีวิถีชีวิตที่สะอาด เรียบง่าย พอเพียง และเป็นที่ยอมรับของเพื่อนร่วมงาน ผู้เรียน และชุมชน</p>
        <p class="check-item">[ &nbsp; ] <strong>ด้านการเป็นแบบอย่างและขยายผล</strong> มีบทบาทส่งเสริม สนับสนุน หรือมีกิจกรรม/โครงการรณรงค์ป้องกันและแก้ไขปัญหาอบายมุขในสถานศึกษา หน่วยงาน หรือชุมชนอย่างเป็นรูปธรรม</p>
        <p class="check-item">[ &nbsp; ] <strong>ด้านวินัยและจรรยาบรรณ</strong> ไม่เคยถูกลงโทษทางวินัย ไม่อยู่ระหว่างการสอบสวนทางวินัยหรือการดำเนินคดีใด ๆ และไม่เคยมีประวัติการประพฤติผิดจรรยาบรรณแห่งวิชาชีพ</p>

        <div class="section-head">ส่วนที่ 4 ความคิดเห็นเพิ่มเติมของผู้บังคับบัญชา (ถ้ามี)</div>
        <div class="dotted-line"></div>
        <div class="dotted-line"></div>

        <p class="indent" style="margin-top:16px;">ข้าพเจ้าขอรับรองว่าข้อความข้างต้นเป็นความจริงทุกประการ หากตรวจสอบพบภายหลังว่าไม่เป็นความจริง ให้ถือว่าการเสนอชื่อหรือการรับรางวัลเป็นอันสิ้นสุด</p>

        <div class="sign-block">
          <div>ลงชื่อ ........................................................................... ผู้บังคับบัญชา/ผู้รับรอง</div>
          <div>( ${e(prefill.supervisorName || '...........................................................................')} )</div>
          <div>ตำแหน่ง ${e(prefill.supervisorPosition || '...........................................................................')}</div>
          <div>วันที่ ............. / ......................................... / 2569</div>
        </div>
      `;
    } else {
      const nt = prefill.nominatorType || '';
      const ns = prefill.nomineeStatus || '';
      bodyHtml = `
        <div class="doc-title">แบบรับรองการเสนอชื่อรางวัล “อุบลเสมาปูชนียกร”</div>
        <div class="doc-subtitle">ตามประกาศสำนักงานศึกษาธิการจังหวัดอุบลราชธานี ประจำปี พ.ศ. 2569 (แนบท้ายประกาศ 2)</div>
        <div class="doc-right">
          เขียนที่ ${e(prefill.nominatorOrg || '........................................................................')}<br>
          วันที่ ............ เดือน ........................................ พ.ศ. 2569
        </div>
        <div class="section-head">ข้อมูลผู้เสนอชื่อ</div>
        <p class="check-item">[ ${nt === 'สถานศึกษา/หน่วยงาน' ? '✓' : '&nbsp;'} ] สถานศึกษา/หน่วยงาน (แนบสำเนารายงานการประชุม)</p>
        <p class="check-item">[ ${nt === 'ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง' ? '✓' : '&nbsp;'} ] ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง (แนบสำเนาบัตรประชาชนของผู้เสนอชื่อ)</p>
        <p class="check-item">[ ${nt.startsWith('อื่นๆ') ? '✓' : '&nbsp;'} ] ${nt.startsWith('อื่นๆ') ? e(nt) : 'อื่นๆ'}</p>
        <p>ชื่อ–สกุล ${e(prefill.nominatorName || '................................................................................')} &nbsp; ตำแหน่ง/สถานะ ${e(prefill.nominatorPosition || '..........................................................')}</p>
        <p>หน่วยงาน/ที่อยู่ ${e(prefill.nominatorOrg || '........................................................................')} &nbsp; โทร. ${e(prefill.nominatorPhone || '.....................................................')}</p>

        <div class="section-head">ข้อมูลผู้ได้รับการเสนอชื่อ</div>
        <p>ผู้ได้รับการเสนอชื่อ ${e(fullName)}</p>
        <p>ตำแหน่ง ${e(position)} &nbsp;&nbsp; หน่วยงาน/สังกัด ${e(schoolOrOrg)} / ${e(agency)}</p>
        <p><strong>สถานภาพ</strong> &nbsp; [ ${ns === 'ปฏิบัติหน้าที่อยู่' ? '✓' : '&nbsp;'} ] ปฏิบัติหน้าที่อยู่ &nbsp;&nbsp;&nbsp; [ ${ns === 'เกษียณอายุราชการ' ? '✓' : '&nbsp;'} ] เกษียณอายุราชการ</p>

        <p class="indent" style="margin-top:24px;">รับรองว่ามิใช่การเสนอชื่อตนเอง เป็นผู้มีคุณธรรม จริยธรรม ไม่เคยถูกลงโทษทางวินัยหรืออยู่ระหว่างสอบสวน และมีผลงานเชิงประจักษ์ตามเกณฑ์แนบท้ายประกาศ 2</p>

        <div class="sign-block" style="margin-top:42px;">
          <div>ลงชื่อ ........................................................................... ผู้เสนอชื่อ/ผู้รับรอง</div>
          <div>( ${e(prefill.nominatorName || '...........................................................................')} )</div>
          <div>วันที่ ............. / ......................................... / 2569</div>
        </div>
      `;
    }

    const win = window.open('', '_blank', 'width=900,height=1050');
    if (!win) {
      alert('กรุณาอนุญาต Pop-up เพื่อพิมพ์แบบฟอร์มรับรอง');
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>แบบฟอร์มรับรอง - สำนักงานศึกษาธิการจังหวัดอุบลราชธานี</title>
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 18mm 20mm; }
  body { font-family: 'Sarabun', sans-serif; font-size: 15.5pt; line-height: 1.55; color: #111; margin: 0; padding: 24px; background: #f3f1ec; }
  .sheet { background: #fff; max-width: 210mm; min-height: 270mm; margin: 0 auto; padding: 20mm 22mm; box-shadow: 0 8px 32px rgba(0,0,0,0.12); box-sizing: border-box; }
  .doc-title { text-align: center; font-weight: 700; font-size: 17pt; }
  .doc-subtitle { text-align: center; font-weight: 600; font-size: 15pt; margin-bottom: 18px; }
  .doc-right { text-align: right; margin-bottom: 14px; }
  .section-head { font-weight: 700; margin-top: 14px; margin-bottom: 4px; }
  p { margin: 4px 0; }
  .indent { text-indent: 42px; }
  .check-item { padding-left: 24px; margin: 6px 0; }
  .dotted-line { border-bottom: 1px dotted #555; height: 28px; margin: 4px 0; }
  .sign-block { width: 65%; margin-left: auto; text-align: center; margin-top: 30px; line-height: 1.85; }
  .toolbar { text-align: center; margin-bottom: 16px; }
  .btn-print { background: #4C1D95; color: #fff; border: none; padding: 10px 26px; font-family: 'Sarabun', sans-serif; font-size: 15pt; font-weight: 600; border-radius: 8px; cursor: pointer; }
  @media print {
    body { background: #fff; padding: 0; }
    .toolbar { display: none; }
    .sheet { box-shadow: none; padding: 0; min-height: auto; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-print" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF (A4)</button>
  </div>
  <div class="sheet">${bodyHtml}</div>
</body>
</html>`);
    win.document.close();
  },

  /**
   * เสียงแจ้งเตือนสุภาพผ่าน Web Audio API (ไม่ต้องใช้ไฟล์เสียงภายนอก ฟรี 100%)
   */
  playNotificationChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.3);
      });
    } catch (e) {}
  },

  /**
   * สร้างรูปโปรไฟล์ SVG สะอาดสวยงามเป็นภาพแทนเมื่อผู้สมัครยังไม่มีรูปถ่าย
   */
  avatarPlaceholder(fullName) {
    const clean = String(fullName || 'บุคลากร')
      .replace(/^(ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|ว่าที่ร้อยเอก|นางสาว|นาง|นาย|ดร\.)\s*/g, '')
      .trim();
    const ch = clean.slice(0, 2) || 'ค';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200" viewBox="0 0 160 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3E1782"/><stop offset="100%" stop-color="#260D52"/></linearGradient></defs><rect width="160" height="200" fill="url(#g)"/><circle cx="80" cy="72" r="34" fill="#F2ECFC" opacity="0.22"/><path d="M28 186c8-36 32-52 52-52s44 16 52 52" fill="#F2ECFC" opacity="0.22"/><text x="80" y="96" text-anchor="middle" fill="#E8C75A" font-family="sans-serif" font-size="38" font-weight="700">${ch}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  },

  /**
   * เปิดใช้งานการคลิกค้างลากเมาส์เลื่อน ซ้าย-ขวา / ขึ้น-ลง บนตาราง (โดยไม่รบกวนช่องกรอก ปุ่ม หรือลิงก์)
   */
  enableMouseDragPan(el) {
    if (!el || el.dataset.dragPanBound === '1') return;
    el.dataset.dragPanBound = '1';
    el.classList.add('drag-pan-ready');

    let isDown = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let startWinY = 0;

    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('input, textarea, select, button, a, label, [contenteditable]')) return;
      isDown = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      startScrollLeft = el.scrollLeft;
      startScrollTop = el.scrollTop;
      startWinY = window.scrollY;
      el.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      moved = true;
      e.preventDefault();
      if (el.scrollWidth > el.clientWidth + 2) {
        el.scrollLeft = startScrollLeft - dx;
      }
      if (el.scrollHeight > el.clientHeight + 2) {
        el.scrollTop = startScrollTop - dy;
      } else {
        window.scrollTo(window.scrollX, Math.max(0, startWinY - dy));
      }
    });

    const endDrag = () => {
      if (!isDown) return;
      isDown = false;
      el.classList.remove('is-dragging');
    };
    window.addEventListener('mouseup', endDrag);
    window.addEventListener('blur', endDrag);

    el.addEventListener('wheel', (e) => {
      if (e.shiftKey && el.scrollWidth > el.clientWidth + 2) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  },

  enableAllTableDragPan(container) {
    if (!container) return;
    container.querySelectorAll('.table-wrap').forEach(w => this.enableMouseDragPan(w));
  },

  /**
   * ชุดไอคอน SVG สม่ำเสมอ (Uniform stroke-width 1.85, zero emoji)
   */
  icon(name, size = 18) {
    const paths = {
      bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
      table: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
      edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
      history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
      send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
      home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>',
      filePlus: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15h6"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
      award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
      checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
      alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
      star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
      lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
      printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      externalLink: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
      clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
      fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
      chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
      chevronRight: '<polyline points="9 18 15 12 9 6"/>',
      pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
      play: '<polygon points="6 4 20 12 6 20 6 4"/>',
      menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
      x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
      refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
      eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
      image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
      barChart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/>',
      plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
      clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'
    };
    return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
  },

  // --------------------------------------------------------------------------
  // ระบบเลื่อนตาราง ซ้าย–ขวา ด้านบนตาราง (Sticky Top Scrollbar + ปุ่มซ้าย/ขวา + ลากเมาส์)
  // ใช้งานอัตโนมัติกับทุก .table-wrap ทั้งเว็บไซต์ ไม่ต้องเลื่อนลงไปหาสกอร์บาร์ใต้ตาราง
  // --------------------------------------------------------------------------
  enhanceTableWrap(wrap) {
    if (!wrap || wrap.dataset.hscrollInit === '1') return;
    if (wrap.classList.contains('no-top-hscroll')) return;
    wrap.dataset.hscrollInit = '1';

    const bar = document.createElement('div');
    bar.className = 'table-hscroll-bar is-hidden no-print';
    bar.innerHTML = `
      <button type="button" class="table-hscroll-btn" data-hdir="-1" aria-label="เลื่อนตารางไปทางซ้าย">◀ ซ้าย</button>
      <div class="table-hscroll-track" aria-label="แถบเลื่อนตารางซ้าย-ขวา"><div class="table-hscroll-phantom"></div></div>
      <button type="button" class="table-hscroll-btn" data-hdir="1" aria-label="เลื่อนตารางไปทางขวา">ขวา ▶</button>
      <span class="table-hscroll-hint">ลากตารางซ้าย–ขวาได้</span>
    `;
    if (wrap.parentNode) {
      wrap.parentNode.insertBefore(bar, wrap);
    }

    const track = bar.querySelector('.table-hscroll-track');
    const phantom = bar.querySelector('.table-hscroll-phantom');
    const btnLeft = bar.querySelector('[data-hdir="-1"]');
    const btnRight = bar.querySelector('[data-hdir="1"]');

    let syncing = false;
    const updateButtons = () => {
      const maxScroll = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
      if (btnLeft) btnLeft.disabled = wrap.scrollLeft <= 2;
      if (btnRight) btnRight.disabled = wrap.scrollLeft >= maxScroll - 2;
    };

    const syncMetrics = () => {
      if (!document.body.contains(wrap)) return;
      const overflow = wrap.scrollWidth - wrap.clientWidth;
      if (overflow > 4) {
        bar.classList.remove('is-hidden');
        phantom.style.width = `${wrap.scrollWidth}px`;
        track.scrollLeft = wrap.scrollLeft;
        wrap.classList.add('drag-pan-ready');
        updateButtons();
      } else {
        bar.classList.add('is-hidden');
        wrap.classList.remove('drag-pan-ready');
      }
    };

    wrap._syncHScroll = syncMetrics;

    track.addEventListener('scroll', () => {
      if (syncing) return;
      syncing = true;
      wrap.scrollLeft = track.scrollLeft;
      updateButtons();
      syncing = false;
    }, { passive: true });

    wrap.addEventListener('scroll', () => {
      if (syncing) return;
      syncing = true;
      track.scrollLeft = wrap.scrollLeft;
      updateButtons();
      syncing = false;
    }, { passive: true });

    const panStep = (dir) => {
      const step = Math.max(240, Math.round(wrap.clientWidth * 0.55));
      wrap.scrollBy({ left: dir * step, behavior: 'smooth' });
    };
    btnLeft?.addEventListener('click', () => panStep(-1));
    btnRight?.addEventListener('click', () => panStep(1));

    // Shift + Mouse Wheel เพื่อเลื่อนซ้าย-ขวาได้สะดวกบนคอมพิวเตอร์
    wrap.addEventListener('wheel', (e) => {
      if (e.shiftKey && wrap.scrollWidth > wrap.clientWidth + 4) {
        e.preventDefault();
        wrap.scrollLeft += (e.deltaY || e.deltaX);
      }
    }, { passive: false });

    // กดค้างแล้วลากเมาส์เลื่อนตาราง ซ้าย–ขวา ได้โดยตรง
    let dragging = false;
    let startX = 0;
    let startScroll = 0;
    wrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || wrap.scrollWidth <= wrap.clientWidth + 4) return;
      if (e.target.closest('a, button, input, select, textarea, label, [role="button"]')) return;
      dragging = true;
      startX = e.pageX;
      startScroll = wrap.scrollLeft;
      wrap.classList.add('is-dragging');
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.pageX - startX;
      if (Math.abs(dx) > 3) {
        wrap.scrollLeft = startScroll - dx;
      }
    });
    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('is-dragging');
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncMetrics());
      ro.observe(wrap);
      const tbl = wrap.querySelector('table');
      if (tbl) ro.observe(tbl);
    }
    requestAnimationFrame(syncMetrics);
  },

  refreshTableHScrolls(root) {
    const scope = root || document;
    scope.querySelectorAll('.table-wrap').forEach(w => {
      if (w.dataset.hscrollInit !== '1') {
        this.enhanceTableWrap(w);
      } else if (typeof w._syncHScroll === 'function') {
        w._syncHScroll();
      }
    });
  },

  initGlobalTableHScroll() {
    if (this._tableHScrollBound) return;
    this._tableHScrollBound = true;
    let rafId = 0;
    const scheduleScan = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        this.refreshTableHScrolls(document);
      });
    };
    const mo = new MutationObserver(scheduleScan);
    mo.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', scheduleScan, { passive: true });
    scheduleScan();
  }
};
