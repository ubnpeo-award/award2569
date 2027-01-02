/**
 * ============================================================================
 * API Client เชื่อมต่อ Google Apps Script (CORS-Safe text/plain + Auto-Retry)
 * พร้อม Built-in Interactive Demo Engine เมื่อยังไม่ได้วาง URL ของ GAS
 * ============================================================================
 */
window.ApiClient = (() => {
  const STORAGE_KEY = 'UBN_AWARD_2569_DEMO_DB_V1';
  const TOKEN_KEY = 'UBN_AWARD_2569_AUTH_TOKEN';
  const USER_KEY = 'UBN_AWARD_2569_AUTH_USER';

  const PHONE_KEYS = new Set(['phone', 'nominatorPhone', 'supervisorPhone', 'shippingPhone', 'proxyPhone']);
  function normalizePayloadPhones(node) {
    if (!node || typeof node !== 'object' || !window.Utils || !window.Utils.normalizeThaiPhoneDigits) return node;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) normalizePayloadPhones(node[i]);
      return node;
    }
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = node[k];
      if (PHONE_KEYS.has(k) && v !== null && v !== undefined && v !== '') {
        node[k] = window.Utils.normalizeThaiPhoneDigits(v);
      } else if (v && typeof v === 'object') {
        normalizePayloadPhones(v);
      }
    }
    return node;
  }

  function isDemoMode() {
    const url = (window.APP_ENV && window.APP_ENV.GAS_URL) ? String(window.APP_ENV.GAS_URL).trim() : '';
    return !url || url === 'DEMO' || !url.startsWith('http');
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setSession(token, user) {
    if (token && user) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }

  // --------------------------------------------------------------------------
  // Live Google Apps Script Transport (Zero-CORS text/plain POST + GET + Retry)
  // --------------------------------------------------------------------------
  async function liveCall(action, payload = {}, method = 'POST', retries = 2) {
    const baseUrl = String(window.APP_ENV.GAS_URL).trim();
    const token = getToken();
    const bodyObj = Object.assign({ action }, payload);
    if (token && !bodyObj.token) bodyObj.token = token;

    const slowActions = [
      'createApplication', 'finalizeApplication', 'uploadDocument', 'uploadSupplementDocument',
      'finalizeSupplementUpload', 'submitConfirmation', 'uploadConfirmationSlip', 'bulkSaveEvaluations',
      'adminUpdateSettings', 'adminTestBrevoEmail', 'adminTestEmailRelays', 'adminSendEarlyConfirmBatch',
      'adminSendResultEmailBatch', 'adminSendSlipMismatchEmail', 'adminSendPsIncompleteConfirmEmail',
      'adminResolveNameCorrection', 'adminUpdateConfirmation', 'adminUploadConfirmationSlip',
      'adminUpdateConfirmationSlipAmount', 'adminRemoveConfirmationSlip', 'adminDeleteConfirmation',
      'adminEditApplication', 'adminAddBackofficeApplicant', 'adminBulkPublishPassed',
      'adminTestLineOaBot', 'adminTestTelegram', 'adminRecalculateAllEvaluations', 'submitObjection'
    ];
    const noRetryActions = [
      'adminTestBrevoEmail', 'adminTestEmailRelays', 'adminSendEarlyConfirmBatch',
      'adminSendResultEmailBatch', 'adminUpdateConfirmation', 'adminUploadConfirmationSlip',
      'adminUpdateConfirmationSlipAmount', 'adminRemoveConfirmationSlip', 'adminSendPsIncompleteConfirmEmail',
      'adminSendSlipMismatchEmail', 'adminResolveNameCorrection', 'adminDeleteConfirmation', 'adminAddBackofficeApplicant', 'submitObjection'
    ];
    const maxRetries = noRetryActions.includes(action) ? 0 : (action === 'createApplication' ? 1 : retries);
    let lastErr = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutMs = slowActions.includes(action) ? 65000 : 25000;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        let res;
        if (method === 'GET') {
          const qs = new URLSearchParams(bodyObj).toString();
          res = await fetch(`${baseUrl}?${qs}`, { method: 'GET', redirect: 'follow', signal: controller ? controller.signal : undefined });
        } else {
          // ใช้ text/plain เพื่อหลีกเลี่ยง CORS Preflight (OPTIONS) ที่ Google Apps Script ไม่รองรับ
          res = await fetch(baseUrl, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bodyObj),
            signal: controller ? controller.signal : undefined
          });
        }
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        // หากเซิร์ฟเวอร์แจ้งว่ากำลังบันทึกข้อมูลจำนวนมาก (Lock busy) ให้หน่วงแล้วส่งซ้ำอัตโนมัติแบบสุ่มเวลาเพื่อลดการชนกัน
        const isTransientBusy = data && data.ok === false && /ระบบกำลัง(บันทึก|ประมวลผล)/.test(String(data.error || ''));
        if (isTransientBusy && attempt < maxRetries && !noRetryActions.includes(action)) {
          await new Promise(r => setTimeout(r, 900 + Math.floor(Math.random() * 900) + attempt * 800));
          continue;
        }
        return normalizePayloadPhones(data);
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastErr = err;
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, 600 + Math.floor(Math.random() * 700) + attempt * 600));
        }
      }
    }
    const isTimeoutAbort = lastErr && (lastErr.name === 'AbortError' || /aborted/i.test(String(lastErr.message || '')));
    return {
      ok: false,
      error: isTimeoutAbort
        ? 'การเชื่อมต่อใช้เวลานานเกินกำหนด (ขณะนี้มีผู้ใช้งานระบบพร้อมกันจำนวนมาก) กรุณากด “รีเฟรชข้อมูล” เพื่อตรวจสอบว่าบันทึกสำเร็จแล้วหรือไม่ก่อนลองใหม่อีกครั้ง'
        : `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Google Apps Script ได้ (${lastErr ? lastErr.message : 'Network Error'}) กรุณาตรวจสอบอินเทอร์เน็ตหรือลิงก์ Web App`
    };
  }

  // --------------------------------------------------------------------------
  // Interactive Demo Store (สำหรับทดสอบครบทุกขั้นตอนในเครื่องก่อนต่อ GAS จริง)
  // --------------------------------------------------------------------------
  function nowStr() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function createSeedDb() {
    const t = nowStr();
    return {
      settings: {
        applicationOpen: 'TRUE',
        applicationCloseIso: '2026-12-30T12:00:00+07:00',
        heroBannerMode: 'auto',
        applicationDeadline: '2026-12-25',
        supplementDeadlineIso: '2026-12-30T12:00:00+07:00',
        emailRelaySecret: 'UBN69-PEO-RELAY-2569',
        emailRelayUrl1: '',
        emailRelayUrl2: '',
        emailRelayUrl3: '',
        emailRelayUrl4: '',
        announcementPublished: 'FALSE', // ล็อกไว้จนถึงกำหนดประกาศผลภายในวันจันทร์ที่ 4 มกราคม 2570
        announcementUnlockIso: '2027-01-04T00:00:00+07:00',
        announcementUnlockDate: '2027-01-04',
        announcementDateText: 'ภายในวันที่ 4 มกราคม 2570',
        ceremonyDateText: 'วันเสาร์ที่ 16 มกราคม 2570 ณ โรงแรมสุนีย์แกรนด์ จังหวัดอุบลราชธานี',
        confirmationOpen: 'TRUE', // เปิดอัตโนมัติพร้อมประกาศผลวันที่ 29 ธ.ค. 2569
        earlyConfirmEnabled: 'TRUE',
        earlyConfirmAwardsV2: 'RT,KN,PC,JR',
        earlyConfirmEmailAutoSend: 'FALSE',
        certOptionEnabled: 'FALSE',
        plaqueOrderOpen: 'TRUE',
        certFeeAmount: '100',
        plaqueFeeAmount: '1000',
        plaqueBoxFeeAmount: '1200',
        shippingFeeAmount: '100',
        plaquePaymentInfo: 'โล่รางวัล 1,000 บาท | โล่รางวัลพร้อมกล่อง 1,200 บาท | ค่าจัดส่งไปรษณีย์ 100 บาท (เฉพาะรางวัลอุบลคุรุคุณากรราชธานีและรางวัลอุบลเสมาคุณูปการ)',
        evalPassThreshold: '95',
        psFallbackThreshold: '85',
        evalMode: 'all',
        staffQualifiedLocked: 'TRUE',
        evaluationLocked: 'FALSE',
        resultEmailAutoQueue: 'FALSE',
        telegramEnabled: 'FALSE',
        telegramBotToken: '',
        telegramChatId: '',
        allowDuplicateAcrossAwards: 'FALSE',
        driveRootFolderId: 'DEMO_DRIVE_FOLDER',
        driveRootFolderUrl: 'https://drive.google.com',
        contactPhone: 'กลุ่มบริหารงานบุคคล สำนักงานศึกษาธิการจังหวัดอุบลราชธานี โทร. 045-959-660 ต่อ 105',
        announcementNote: 'การพิจารณาตัดสินของคณะกรรมการให้ถือเป็นที่สุด'
      },
      visits: { total: 1248, today: 86, date: new Date().toISOString().slice(0, 10) },
      users: [
        { username: 'admin', password: 'Ubn@2569', role: 'admin', fullName: 'ผู้ดูแลระบบหลัก (ศธจ.อุบลราชธานี)', position: 'ผู้ดูแลระบบ', org: 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี', assignedAwards: 'ALL', assignedPersonnelTypes: 'ALL', assignedSubjects: 'ALL', active: true },
        { username: 'staff01', password: 'Staff@2569', role: 'staff', fullName: 'นางสาวกัญญาพัชร วงศ์อุบล', position: 'นักทรัพยากรบุคคลชำนาญการ', org: 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี', assignedAwards: 'ALL', assignedPersonnelTypes: 'ALL', assignedSubjects: 'ALL', active: true },
        { username: 'judge01', password: 'Judge@2569', role: 'committee', fullName: 'ดร.สุรชัย วัฒนากุล (กรรมการทุกรางวัล)', position: 'ผู้ทรงคุณวุฒิด้านการศึกษา', org: 'คณะกรรมการคัดเลือก จ.อุบลราชธานี', assignedAwards: 'ALL', assignedPersonnelTypes: 'ALL', assignedSubjects: 'ALL', active: true },
        { username: 'judge_ps', password: 'Judge@2569', role: 'committee', fullName: 'ผอ.สมศักดิ์ พิทักษ์ศึกษา (กรรมการแนบท้าย 1)', position: 'ผู้อำนวยการเชี่ยวชาญ', org: 'คณะกรรมการแนบท้ายประกาศ 1', assignedAwards: 'PS,RT,KN', assignedPersonnelTypes: 'ALL', assignedSubjects: 'ALL', active: true },
        { username: 'judge_pc', password: 'Judge@2569', role: 'committee', fullName: 'นางนงนุช ศรีสุวรรณ (กรรมการปูชนียกร/จริยากร)', position: 'ศึกษานิเทศก์เชี่ยวชาญ', org: 'คณะกรรมการแนบท้ายประกาศ 2-3', assignedAwards: 'PC,JR', assignedPersonnelTypes: 'ALL', assignedSubjects: 'ALL', active: true }
      ],
      applications: [
        {
          appCode: 'UBN69-PS-0001', createdAt: '2026-12-10 09:15:00', updatedAt: '2026-12-16 14:20:00',
          awardCode: 'PS', awardName: 'รางวัลอุบลคุรุคุณากรเพชรเสมา',
          personnelType: 'ประเภทครู', subCategory: '(4) วิทยาศาสตร์และเทคโนโลยี',
          agency: 'สพม.อุบลราชธานี อำนาจเจริญ', schoolOrOrg: 'โรงเรียนเบ็ญจะมะมหาราช',
          prefix: 'นาง', firstName: 'วิไลวรรณ', lastName: 'ศรีสุวรรณ', fullName: 'นางวิไลวรรณ ศรีสุวรรณ',
          citizenId: '1100800123457', position: 'ครู', academicRank: 'ครูเชี่ยวชาญ',
          phone: '0812345678', email: 'wilaiwan@example.th',
          startDate: '2001-05-16', positionStartDate: '2019-10-01',
          serviceYears: 25, serviceMonths: 7, serviceDays: 9, serviceText: '25 ปี 7 เดือน 9 วัน',
          neverReceivedPhetSema: 'TRUE', disciplineClean: 'TRUE', viceFreeCertified: 'FALSE',
          supervisorName: 'นายกิตติพงศ์ ธรรมรักษ์', supervisorPosition: 'ผู้อำนวยการโรงเรียน', supervisorPhone: '045262001',
          nomineeStatus: 'ปฏิบัติหน้าที่อยู่', nominatorType: '', nominatorName: '', nominatorCitizenId: '', nominatorOrg: '', nominatorPosition: '', nominatorPhone: '',
          summaryHighlight: 'ผู้พัฒนานวัตกรรมการสอนวิทยาศาสตร์โครงงานฐานวิจัยระดับชาติ นำนักเรียนคว้ารางวัลเหรียญทองระดับนานาชาติต่อเนื่อง 5 ปี',
          driveFolderId: 'DEMO_F1', driveFolderUrl: '#demo-drive',
          infographicFileId: 'DEMO_INFO1', infographicUrl: 'assets/banner-bg.jpg',
          evidenceFileId: 'DEMO_PDF1', evidenceUrl: '#demo-pdf',
          certFormFileId: '', certFormUrl: '', extraFileId: '', extraUrl: '',
          status: 'ผ่านการคัดเลือก', staffReviewer: 'นางสาวกัญญาพัชร วงศ์อุบล (staff01)', staffNote: 'เอกสาร ก.พ.7 และอินโฟกราฟิกครบถ้วน ตรงตามประกาศ', staffReviewedAt: '2026-12-12 10:00:00',
          avgScore: 95.5, evalCount: 2, evalPassCount: 2, evalFailCount: 0, committeeResult: 'ผ่านเกณฑ์',
          published: 'TRUE', publishedAt: '2026-12-18 09:00:00'
        },
        {
          appCode: 'UBN69-RT-0001', createdAt: '2026-12-11 11:30:00', updatedAt: '2026-12-17 15:10:00',
          awardCode: 'RT', awardName: 'รางวัลอุบลคุรุคุณากรราชธานี',
          personnelType: 'ประเภทผู้บริหาร', subCategory: 'ผู้บริหารสถานศึกษา',
          agency: 'สพป.อุบลราชธานี เขต 1', schoolOrOrg: 'โรงเรียนอนุบาลอุบลราชธานี',
          prefix: 'นาย', firstName: 'ธนากร', lastName: 'พิทักษ์วงศ์', fullName: 'นายธนากร พิทักษ์วงศ์',
          citizenId: '1349900234567', position: 'ผู้อำนวยการสถานศึกษา', academicRank: 'ชำนาญการพิเศษ',
          phone: '0898765432', email: 'thanakorn@example.th',
          startDate: '2012-06-01', positionStartDate: '2021-10-01',
          serviceYears: 14, serviceMonths: 6, serviceDays: 24, serviceText: '14 ปี 6 เดือน 24 วัน',
          neverReceivedPhetSema: 'FALSE', disciplineClean: 'TRUE', viceFreeCertified: 'FALSE',
          supervisorName: 'ผอ.สพป.อุบลราชธานี เขต 1', supervisorPosition: 'ผู้อำนวยการเขตพื้นที่การศึกษา', supervisorPhone: '045241001',
          nomineeStatus: 'ปฏิบัติหน้าที่อยู่', nominatorType: '', nominatorName: '', nominatorCitizenId: '', nominatorOrg: '', nominatorPosition: '', nominatorPhone: '',
          summaryHighlight: 'บริหารสถานศึกษาสู่มาตรฐานสากล ยกระดับผลสัมฤทธิ์ทางการเรียนระดับประถมศึกษาสูงสุดในเขตพื้นที่',
          driveFolderId: 'DEMO_F2', driveFolderUrl: '#demo-drive',
          infographicFileId: 'DEMO_INFO2', infographicUrl: 'assets/banner-bg.jpg',
          evidenceFileId: 'DEMO_PDF2', evidenceUrl: '#demo-pdf',
          certFormFileId: '', certFormUrl: '', extraFileId: '', extraUrl: '',
          status: 'ผ่านการคัดเลือก', staffReviewer: 'นางสาวกัญญาพัชร วงศ์อุบล (staff01)', staffNote: 'คุณสมบัติอายุงานครบ 10 ปีขึ้นไป เอกสารครบถ้วน', staffReviewedAt: '2026-12-13 13:15:00',
          avgScore: 91, evalCount: 1, evalPassCount: 1, evalFailCount: 0, committeeResult: 'ผ่านเกณฑ์',
          published: 'TRUE', publishedAt: '2026-12-18 09:00:00'
        },
        {
          appCode: 'UBN69-KN-0001', createdAt: '2026-12-14 10:20:00', updatedAt: '2026-12-15 16:40:00',
          awardCode: 'KN', awardName: 'รางวัลอุบลเสมาคุณูปการ',
          personnelType: 'ประเภทบุคลากร', subCategory: 'บุคลากรทางการศึกษาอื่น 38ค.(2)',
          agency: 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี', schoolOrOrg: 'กลุ่มพัฒนาการศึกษา สนง.ศธจ.อุบลราชธานี',
          prefix: 'นางสาว', firstName: 'ปิยะพร', lastName: 'แก้วมณี', fullName: 'นางสาวปิยะพร แก้วมณี',
          citizenId: '1340100345676', position: 'นักวิชาการศึกษา', academicRank: 'ชำนาญการ',
          phone: '0845556677', email: 'piyaporn@example.th',
          startDate: '2018-04-02', positionStartDate: '2022-04-02',
          serviceYears: 8, serviceMonths: 8, serviceDays: 23, serviceText: '8 ปี 8 เดือน 23 วัน',
          neverReceivedPhetSema: 'FALSE', disciplineClean: 'TRUE', viceFreeCertified: 'FALSE',
          supervisorName: 'รองศึกษาธิการจังหวัดอุบลราชธานี', supervisorPosition: 'รองศึกษาธิการจังหวัด', supervisorPhone: '045244590',
          nomineeStatus: 'ปฏิบัติหน้าที่อยู่', nominatorType: '', nominatorName: '', nominatorCitizenId: '', nominatorOrg: '', nominatorPosition: '', nominatorPhone: '',
          summaryHighlight: 'ขับเคลื่อนโครงการเครือข่ายพัฒนาการศึกษาจังหวัดอุบลราชธานีแบบบูรณาการทุกสังกัด',
          driveFolderId: 'DEMO_F3', driveFolderUrl: '#demo-drive',
          infographicFileId: 'DEMO_INFO3', infographicUrl: 'assets/banner-bg.jpg',
          evidenceFileId: 'DEMO_PDF3', evidenceUrl: '#demo-pdf',
          certFormFileId: '', certFormUrl: '', extraFileId: '', extraUrl: '',
          status: 'ผ่านคุณสมบัติ-รอคัดเลือก', staffReviewer: 'นางสาวกัญญาพัชร วงศ์อุบล (staff01)', staffNote: 'เอกสารครบถ้วน ส่งต่อคณะกรรมการพิจารณา', staffReviewedAt: '2026-12-15 16:40:00',
          avgScore: '', evalCount: 0, evalPassCount: 0, evalFailCount: 0, committeeResult: 'รอพิจารณา',
          published: 'FALSE', publishedAt: ''
        },
        {
          appCode: 'UBN69-PC-0001', createdAt: '2026-12-15 09:05:00', updatedAt: '2026-12-16 11:00:00',
          awardCode: 'PC', awardName: 'รางวัลอุบลเสมาปูชนียกร',
          personnelType: 'ประเภทครู', subCategory: 'ครูผู้สอนในสถานศึกษาสังกัดภาครัฐ',
          agency: 'สพป.อุบลราชธานี เขต 3', schoolOrOrg: 'โรงเรียนบ้านโขงเจียม (อดีตข้าราชการครู)',
          prefix: 'นาย', firstName: 'บุญส่ง', lastName: 'สุริยวงศ์', fullName: 'นายบุญส่ง สุริยวงศ์',
          citizenId: '3340500456781', position: 'ครูผู้สอน (เกษียณอายุราชการ)', academicRank: 'ชำนาญการพิเศษ',
          phone: '0819991122', email: '',
          startDate: '1986-05-16', positionStartDate: '',
          serviceYears: 40, serviceMonths: 7, serviceDays: 9, serviceText: '40 ปี 7 เดือน 9 วัน',
          neverReceivedPhetSema: 'FALSE', disciplineClean: 'TRUE', viceFreeCertified: 'FALSE',
          supervisorName: '', supervisorPosition: '', supervisorPhone: '',
          nomineeStatus: 'เกษียณอายุราชการ', nominatorType: 'ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง',
          nominatorName: 'นายเกรียงไกร ศิษย์รักครู', nominatorCitizenId: '1349900888770',
          nominatorOrg: 'ชมรมศิษย์เก่าโรงเรียนบ้านโขงเจียม', nominatorPosition: 'ประธานชมรมศิษย์เก่า', nominatorPhone: '0871112233',
          summaryHighlight: 'อุทิศตนสอนนักเรียนในพื้นที่ห่างไกลแนวชายแดนกว่า 38 ปี หลังเกษียณยังคงมาสอนเสริมและมอบทุนการศึกษาแก่เด็กยากจนต่อเนื่อง',
          driveFolderId: 'DEMO_F4', driveFolderUrl: '#demo-drive',
          infographicFileId: 'DEMO_INFO4', infographicUrl: 'assets/banner-bg.jpg',
          evidenceFileId: 'DEMO_PDF4', evidenceUrl: '#demo-pdf',
          certFormFileId: 'DEMO_CERT4', certFormUrl: '#demo-cert', extraFileId: '', extraUrl: '',
          status: 'ผ่านคุณสมบัติ-รอคัดเลือก', staffReviewer: 'นางสาวกัญญาพัชร วงศ์อุบล (staff01)', staffNote: 'แนบแบบรับรองหน้า 14 และสำเนาบัตร ปชช. ผู้เสนอชื่อเรียบร้อย (มิใช่การเสนอชื่อตนเอง)', staffReviewedAt: '2026-12-16 11:00:00',
          avgScore: '', evalCount: 0, evalPassCount: 0, evalFailCount: 0, committeeResult: 'รอพิจารณา',
          published: 'FALSE', publishedAt: ''
        },
        {
          appCode: 'UBN69-JR-0001', createdAt: '2026-12-17 14:45:00', updatedAt: '2026-12-17 14:45:00',
          awardCode: 'JR', awardName: 'รางวัลอุบลเสมาจริยากร',
          personnelType: 'ประเภทครู', subCategory: '(5) สังคมศึกษา ศาสนา และวัฒนธรรม',
          agency: 'สำนักงานคณะกรรมการการอาชีวศึกษา', schoolOrOrg: 'วิทยาลัยเทคนิคอุบลราชธานี',
          prefix: 'นาย', firstName: 'ประเสริฐ', lastName: 'ศีลธรรม', fullName: 'นายประเสริฐ ศีลธรรม',
          citizenId: '1341500567898', position: 'ครู', academicRank: 'ชำนาญการพิเศษ',
          phone: '0863334455', email: 'prasert@example.th',
          startDate: '2010-05-17', positionStartDate: '2018-05-17',
          serviceYears: 16, serviceMonths: 7, serviceDays: 8, serviceText: '16 ปี 7 เดือน 8 วัน',
          neverReceivedPhetSema: 'FALSE', disciplineClean: 'TRUE', viceFreeCertified: 'TRUE',
          supervisorName: 'นายสุพจน์ วิชาการ', supervisorPosition: 'ผู้อำนวยการวิทยาลัยเทคนิคอุบลราชธานี', supervisorPhone: '045240577',
          nomineeStatus: 'ปฏิบัติหน้าที่อยู่', nominatorType: '', nominatorName: '', nominatorCitizenId: '', nominatorOrg: '', nominatorPosition: '', nominatorPhone: '',
          summaryHighlight: 'เป็นแบบอย่างการครองตนปลอดบุหรี่ บุหรี่ไฟฟ้า และเครื่องดื่มแอลกอฮอล์ตลอดชีวิต พร้อมก่อตั้งชมรมอาชีวะสีขาวปลอดอบายมุขในสถานศึกษา',
          driveFolderId: 'DEMO_F5', driveFolderUrl: '#demo-drive',
          infographicFileId: 'DEMO_INFO5', infographicUrl: 'assets/banner-bg.jpg',
          evidenceFileId: 'DEMO_PDF5', evidenceUrl: '#demo-pdf',
          certFormFileId: 'DEMO_CERT5', certFormUrl: '#demo-cert', extraFileId: '', extraUrl: '',
          status: 'รอเจ้าหน้าที่ตรวจสอบ', staffReviewer: '', staffNote: '', staffReviewedAt: '',
          avgScore: '', evalCount: 0, evalPassCount: 0, evalFailCount: 0, committeeResult: 'รอพิจารณา',
          published: 'FALSE', publishedAt: ''
        }
      ],
      evaluations: [
        {
          evalId: 'EV-UBN69-PS-0001-judge01', appCode: 'UBN69-PS-0001', awardCode: 'PS',
          committeeUsername: 'judge01', committeeName: 'ดร.สุรชัย วัฒนากุล (กรรมการทุกรางวัล)',
          evalMode: 'detailed', scoresJson: '{}', domainScoresJson: '{"d1":24,"d2":24,"d3":23,"d4":25}',
          totalScore: 96, maxScore: 100, percentage: 96, decision: 'ผ่านเกณฑ์',
          comment: 'ผลงานเชิงประจักษ์โดดเด่นระดับชาติ ครองตน ครองคน ครองงานครบถ้วน สมควรได้รับรางวัลเพชรเสมา',
          revisionCount: 0, lastEditReason: '',
          evaluatedAt: '2026-12-16 10:30:00', updatedAt: '2026-12-16 10:30:00'
        },
        {
          evalId: 'EV-UBN69-PS-0001-judge_ps', appCode: 'UBN69-PS-0001', awardCode: 'PS',
          committeeUsername: 'judge_ps', committeeName: 'ผอ.สมศักดิ์ พิทักษ์ศึกษา (กรรมการแนบท้าย 1)',
          evalMode: 'detailed', scoresJson: '{}', domainScoresJson: '{"d1":24,"d2":24,"d3":23,"d4":24}',
          totalScore: 95, maxScore: 100, percentage: 95, decision: 'ผ่านเกณฑ์',
          comment: 'เอกสารหลักฐานชัดเจน เป็นแบบอย่างที่ดีของวงการศึกษาอุบลราชธานี',
          revisionCount: 0, lastEditReason: '',
          evaluatedAt: '2026-12-16 14:20:00', updatedAt: '2026-12-16 14:20:00'
        },
        {
          evalId: 'EV-UBN69-RT-0001-judge01', appCode: 'UBN69-RT-0001', awardCode: 'RT',
          committeeUsername: 'judge01', committeeName: 'ดร.สุรชัย วัฒนากุล (กรรมการทุกรางวัล)',
          evalMode: 'detailed', scoresJson: '{}', domainScoresJson: '{"d1":23,"d2":23,"d3":22,"d4":23}',
          totalScore: 91, maxScore: 100, percentage: 91, decision: 'ผ่านเกณฑ์',
          comment: 'มีภาวะผู้นำทางวิชาการและการบริหารสถานศึกษาที่เห็นผลชัดเจน',
          revisionCount: 0, lastEditReason: '',
          evaluatedAt: '2026-12-17 15:10:00', updatedAt: '2026-12-17 15:10:00'
        }
      ],
      evaluationHistory: [],
      confirmations: [],
      surveys: [
        { surveyId: 'SRV-0001', respondentRole: 'ผู้สมัครรับรางวัล', awardCode: 'PS', q1_ease: 5, q2_speed: 5, q3_clarity: 5, q4_design: 5, q5_overall: 5, avgRating: 5, suggestion: 'ระบบใช้งานง่าย คำนวณอายุงานให้ชัดเจน ไม่ต้องส่งเอกสารกระดาษ', submittedAt: '2026-12-15 11:20:00' },
        { surveyId: 'SRV-0002', respondentRole: 'กรรมการคัดเลือก', awardCode: 'ALL', q1_ease: 5, q2_speed: 4, q3_clarity: 5, q4_design: 5, q5_overall: 5, avgRating: 4.8, suggestion: 'เปิดดูอินโฟกราฟิกประกอบการให้คะแนนสะดวกมากครับ', submittedAt: '2026-12-16 15:00:00' }
      ],
      pastPhetSema: (window.AWARD_DATA && window.AWARD_DATA.PAST_PHET_SEMA_2568)
        ? window.AWARD_DATA.PAST_PHET_SEMA_2568.map(x => Object.assign({}, x))
        : [],
      auditLogs: [
        { logId: 'LOG-1', timestamp: t, actorUsername: 'SYSTEM', actorRole: 'admin', action: 'INIT_DEMO', targetCode: '-', detail: 'เริ่มต้นฐานข้อมูลตัวอย่างสำหรับทดสอบระบบครบวงจร' }
      ]
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.pastPhetSema) || !parsed.pastPhetSema.length) {
          parsed.pastPhetSema = (window.AWARD_DATA?.PAST_PHET_SEMA_2568 || []).map(x => Object.assign({}, x));
          saveDb(parsed);
        }
        if (!Array.isArray(parsed.evaluationHistory)) {
          parsed.evaluationHistory = [];
          saveDb(parsed);
        }
        return parsed;
      }
    } catch (e) {}
    const seeded = createSeedDb();
    saveDb(seeded);
    return seeded;
  }

  function saveDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function resetDemoDb() {
    const seeded = createSeedDb();
    saveDb(seeded);
    return seeded;
  }

  function addLog(db, actor, role, action, target, detail) {
    db.auditLogs.push({
      logId: 'LOG-' + Date.now(),
      timestamp: nowStr(),
      actorUsername: actor,
      actorRole: role,
      action,
      targetCode: target,
      detail
    });
  }

  function splitScope(s) {
    const str = String(s || 'ALL').trim();
    if (!str || str.toUpperCase() === 'ALL') return ['ALL'];
    return str.split(',').map(x => x.trim()).filter(Boolean);
  }

  function sanitizeUser(u) {
    const { password, ...safe } = u;
    return Object.assign({}, safe, {
      canViewConfirmations: safe.role === 'admin' || safe.canViewConfirmations === true || String(safe.canViewConfirmations || '').trim().toUpperCase() === 'TRUE'
    });
  }

  function getDemoAuthUser(db, token) {
    if (!token || !token.startsWith('DEMO_')) return null;
    const uname = token.replace('DEMO_', '');
    const u = db.users.find(x => x.username === uname && x.active);
    return u ? sanitizeUser(u) : null;
  }

  async function demoCall(action, data = {}) {
    await new Promise(r => setTimeout(r, 120));
    const db = loadDb();
    const token = data.token || getToken();
    const user = getDemoAuthUser(db, token);

    if (action === 'health') {
      return {
        ok: true,
        mode: 'DEMO',
        driveConnected: true,
        applicationOpen: db.settings.applicationOpen === 'TRUE',
        announcementPublished: db.settings.announcementPublished === 'TRUE',
        confirmationOpen: db.settings.confirmationOpen === 'TRUE'
      };
    }

    if (action === 'recordVisit') {
      const todayStr = new Date().toISOString().slice(0, 10);
      if (!db.visits) db.visits = { total: 0, today: 0, date: todayStr };
      db.visits.total = Number(db.visits.total || 0) + 1;
      db.visits.today = (db.visits.date === todayStr) ? (Number(db.visits.today || 0) + 1) : 1;
      db.visits.date = todayStr;
      saveDb(db);
      return { ok: true, visits: db.visits };
    }

    if (action === 'getPublicBootstrap') {
      if (String(data.countVisit) === '1' || data.countVisit === true) {
        const todayStr = new Date().toISOString().slice(0, 10);
        if (!db.visits) db.visits = { total: 1248, today: 86, date: todayStr };
        db.visits.total = Number(db.visits.total || 0) + 1;
        db.visits.today = (db.visits.date === todayStr) ? (Number(db.visits.today || 0) + 1) : 1;
        db.visits.date = todayStr;
        saveDb(db);
      }
      const active = db.applications.filter(a => a.status !== 'ยกเลิก');
      const byAward = { PS: 0, RT: 0, KN: 0, PC: 0, JR: 0 };
      const byStatus = { total: active.length, pendingStaff: 0, verified: 0, passed: 0, published: 0 };
      active.forEach(a => {
        if (byAward[a.awardCode] !== undefined) byAward[a.awardCode]++;
        if (a.status === 'รอเจ้าหน้าที่ตรวจสอบ') byStatus.pendingStaff++;
        if (a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก') byStatus.verified++;
        if (a.status === 'ผ่านการคัดเลือก') byStatus.passed++;
        if (a.published === 'TRUE') byStatus.published++;
      });
      const avgSat = db.surveys.length
        ? Number((db.surveys.reduce((s, x) => s + Number(x.avgRating || 0), 0) / db.surveys.length).toFixed(2))
        : 0;
      const appCloseIso = window.Utils.normalizeApplicationCloseIso(db.settings.applicationCloseIso);
      const annUnlockIso = window.Utils.normalizeAnnouncementUnlockIso(db.settings.announcementUnlockIso);
      const deadlinePassed = window.Utils.isApplicationDeadlinePassed(appCloseIso);
      const dateUnlocked = window.Utils.isAnnouncementDateReached(annUnlockIso);
      const annActive = db.settings.announcementPublished === 'TRUE' && dateUnlocked;
      return {
        ok: true,
        settings: {
          applicationOpen: db.settings.applicationOpen === 'TRUE' && !deadlinePassed,
          deadlinePassed,
          applicationCloseIso: appCloseIso,
          applicationCloseText: window.Utils.formatApplicationCloseThai(appCloseIso),
          applicationExtended: appCloseIso > '2026-12-25T23:59:59+07:00',
          heroBannerMode: String(db.settings.heroBannerMode || 'auto').trim(),
          applicationDeadline: db.settings.applicationDeadline,
          supplementDeadlineIso: window.Utils.normalizeSupplementIso(db.settings.supplementDeadlineIso),
          supplementDeadlineText: window.Utils.formatSupplementDeadlineThai(db.settings.supplementDeadlineIso),
          supplementDeadlinePassed: window.Utils.isSupplementDeadlinePassed(db.settings.supplementDeadlineIso),
          announcementPublished: annActive,
          announcementDateUnlocked: dateUnlocked,
          announcementUnlockIso: annUnlockIso,
          announcementDateText: window.Utils.formatAnnouncementDateLabel(db.settings.announcementDateText),
          ceremonyDateText: db.settings.ceremonyDateText,
          confirmationOpen: annActive && db.settings.confirmationOpen !== 'FALSE',
          confirmationSettingEnabled: db.settings.confirmationOpen !== 'FALSE',
          earlyConfirmEnabled: db.settings.earlyConfirmEnabled !== 'FALSE',
          earlyConfirmAwards: String(db.settings.earlyConfirmAwardsV2 || 'RT,KN,PC,JR').split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS'),
          earlyConfirmEmailAutoSend: String(db.settings.earlyConfirmEmailAutoSend || '').toUpperCase() === 'TRUE',
          certOptionEnabled: String(db.settings.certOptionEnabled || '').toUpperCase() === 'TRUE' || annActive,
          plaqueOrderOpen: true,
          certFeeAmount: Number(db.settings.certFeeAmount || 100),
          plaqueFeeAmount: Number(db.settings.plaqueFeeAmount || 1000),
          plaqueBoxFeeAmount: Number(db.settings.plaqueBoxFeeAmount || 1200),
          shippingFeeAmount: Number(db.settings.shippingFeeAmount || 100),
          plaquePaymentInfo: db.settings.plaquePaymentInfo,
          evalPassThreshold: Number(db.settings.evalPassThreshold || 95),
          psFallbackThreshold: Number(db.settings.psFallbackThreshold || 85),
          contactPhone: db.settings.contactPhone,
          announcementNote: db.settings.announcementNote
        },
        stats: { totalApplications: active.length, byAward, byStatus, surveyCount: db.surveys.length, avgSatisfaction: avgSat },
        visits: db.visits || { total: 1248, today: 86, date: new Date().toISOString().slice(0, 10) }
      };
    }

    if (action === 'getAnnouncements') {
      const annUnlockIso = window.Utils.normalizeAnnouncementUnlockIso(db.settings.announcementUnlockIso);
      const dateUnlocked = window.Utils.isAnnouncementDateReached(annUnlockIso);
      const isPub = db.settings.announcementPublished === 'TRUE' && dateUnlocked;
      const confSet = new Set(db.confirmations.map(c => c.appCode));
      const awardOrder = { PS: 1, RT: 2, KN: 3, PC: 4, JR: 5 };
      const winners = isPub
        ? db.applications.filter(a => a.published === 'TRUE' && a.status === 'ผ่านการคัดเลือก').map(a => {
            const info = window.AWARD_DATA.getAwardByCode(a.awardCode);
            return {
              appCode: a.appCode, awardCode: a.awardCode, awardName: a.awardName,
              originalAwardCode: a.originalAwardCode || '', originalAwardName: a.originalAwardName || '',
              personnelType: a.personnelType, subCategory: a.subCategory,
              prefix: a.prefix || '', firstName: a.firstName || '', lastName: a.lastName || '',
              fullName: a.fullName, position: a.position, academicRank: a.academicRank,
              schoolOrOrg: a.schoolOrOrg, agency: a.agency,
              serviceYears: Number(a.serviceYears || 0), serviceMonths: Number(a.serviceMonths || 0), serviceDays: Number(a.serviceDays || 0),
              serviceText: a.serviceText || '-',
              avgScore: '',
              resultText: 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป',
              signer: info.signer, mustAttendSelf: info.mustAttendSelf,
              publishedAt: a.publishedAt, confirmed: confSet.has(a.appCode)
            };
          }).sort((a, b) => {
            const oa = awardOrder[a.awardCode] || 99, ob = awardOrder[b.awardCode] || 99;
            if (oa !== ob) return oa - ob;
            return window.Utils.sortThaiAlphabetical(a, b);
          })
        : [];
      return {
        ok: true,
        announcementPublished: isPub,
        announcementDateUnlocked: dateUnlocked,
        announcementUnlockIso: annUnlockIso,
        announcementDateText: window.Utils.formatAnnouncementDateLabel(db.settings.announcementDateText),
        ceremonyDateText: db.settings.ceremonyDateText,
        confirmationOpen: isPub && db.settings.confirmationOpen !== 'FALSE',
        announcementNote: db.settings.announcementNote,
        winners
      };
    }

    if (action === 'checkStatus') {
      const q = String(data.query || '').trim();
      const digits = q.replace(/\D/g, '');
      const found = db.applications.find(a =>
        a.status !== 'ยกเลิก' && (a.appCode.toUpperCase() === q.toUpperCase() || (window.Utils.normalizeIdentityId(q).length >= 5 && window.Utils.normalizeIdentityId(a.citizenId) === window.Utils.normalizeIdentityId(q)))
      );
      if (!found) return { ok: false, error: 'ไม่พบข้อมูลใบสมัครจากรหัสหรือเลขประจำตัวประชาชนที่ระบุ' };
      const dateUnlocked = window.Utils.isAnnouncementDateReached(db.settings.announcementUnlockIso);
      const isGlobalOpen = db.settings.announcementPublished === 'TRUE' && dateUnlocked;
      const isWinnerPub = isGlobalOpen && found.status === 'ผ่านการคัดเลือก' && found.published === 'TRUE';
      let publicStatus = found.status;
      if (!isGlobalOpen && (found.status === 'ผ่านการคัดเลือก' || found.status === 'ไม่ผ่านการคัดเลือก')) {
        publicStatus = 'อยู่ระหว่างการพิจารณาของคณะกรรมการ';
      }
      const conf = db.confirmations.find(c => c.appCode === found.appCode);
      const passThreshold = Number(db.settings.evalPassThreshold || 95);
      const psFallbackThreshold = Number(db.settings.psFallbackThreshold || 85);

      let evaluationCard = null;
      let psFallbackEligible = false;
      if (isGlobalOpen && (found.status === 'ผ่านการคัดเลือก' || found.status === 'ไม่ผ่านการคัดเลือก')) {
        if (isWinnerPub || found.status === 'ผ่านการคัดเลือก') {
          evaluationCard = {
            displayMode: 'pass_95_plus',
            resultSummaryText: 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป',
            awardCode: found.awardCode,
            evaluatedAwardCode: found.originalAwardCode || found.awardCode,
            awardAnnex: window.AWARD_DATA.getAwardByCode(found.originalAwardCode || found.awardCode).annex,
            isPassFailOnly: false,
            evalCount: 0,
            scoredCount: 0,
            avgScore: null,
            passThreshold,
            psFallbackThreshold,
            committeeResult: 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป',
            passCount: 0,
            failCount: 0,
            domainAverages: {},
            itemAverages: {},
            hasDetailedItems: false,
            anonymousEvaluations: []
          };
        }
      }

      return {
        ok: true,
        application: {
          appCode: found.appCode, awardCode: found.awardCode, awardName: found.awardName,
          originalAwardCode: found.originalAwardCode || '', originalAwardName: found.originalAwardName || '',
          psFallbackAcceptedAt: found.psFallbackAcceptedAt || '',
          personnelType: found.personnelType, subCategory: found.subCategory,
          prefix: found.prefix || '', firstName: found.firstName || '', lastName: found.lastName || '',
          fullName: found.fullName,
          personnelType: found.personnelType || '',
          subCategory: found.subCategory || '',
          nameCorrection: (() => { try { return found.nameCorrectionJson ? JSON.parse(found.nameCorrectionJson) : null; } catch (e) { return null; } })(),
          position: found.position, academicRank: found.academicRank || '',
          schoolOrOrg: found.schoolOrOrg, agency: found.agency, serviceText: found.serviceText,
          startDate: found.startDate || '', positionStartDate: found.positionStartDate || '',
          nomineeStatus: found.nomineeStatus || '', summaryHighlight: found.summaryHighlight || '',
          photoUrl: found.photoUrl || '', createdAt: found.createdAt,
          status: publicStatus,
          staffNote: (found.status === 'ขอเอกสารเพิ่มเติม' || found.status === 'ไม่ผ่านคุณสมบัติ') ? found.staffNote : '',
          hasPhoto: !!found.photoFileId,
          hasInfographic: !!found.infographicFileId,
          hasKp7: !!found.kp7FileId,
          hasEvidence: !!found.evidenceFileId,
          hasCertForm: !!found.certFormFileId,
          hasExtra: !!found.extraFileId,
          awardAnnex: window.AWARD_DATA.getAwardByCode(found.awardCode).annex,
          canUploadSupplement: (found.status === 'ขอเอกสารเพิ่มเติม' || found.status === 'กำลังอัปโหลดเอกสาร') && !window.Utils.isSupplementDeadlinePassed(db.settings.supplementDeadlineIso),
          deadlinePassed: window.Utils.isApplicationDeadlinePassed(),
          supplementDeadlineIso: window.Utils.normalizeSupplementIso(db.settings.supplementDeadlineIso),
          supplementDeadlineText: window.Utils.formatSupplementDeadlineThai(db.settings.supplementDeadlineIso),
          supplementDeadlinePassed: window.Utils.isSupplementDeadlinePassed(db.settings.supplementDeadlineIso),
          lastApplicantNotifAt: found.lastApplicantNotifAt || '',
          staffChecklistJson: found.staffChecklistJson || '',
          announcementDateUnlocked: dateUnlocked,
          announcementPublished: isGlobalOpen,
          evaluationCard,
          psFallbackEligible,
          psFallbackThreshold,
          passThreshold,
          isWinnerPublished: isWinnerPub,
          canEarlyConfirm: (db.settings.earlyConfirmEnabled !== 'FALSE') && String(db.settings.earlyConfirmAwardsV2 || 'RT,KN,PC,JR').split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS').includes(found.awardCode) && (found.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || found.status === 'ผ่านการคัดเลือก'),
          confirmationOpen: (isGlobalOpen && db.settings.confirmationOpen !== 'FALSE') || ((db.settings.earlyConfirmEnabled !== 'FALSE') && String(db.settings.earlyConfirmAwardsV2 || 'RT,KN,PC,JR').split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS').includes(found.awardCode) && (found.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || found.status === 'ผ่านการคัดเลือก')),
          confirmed: !!conf,
          confirmationSummary: conf || null
        }
      };
    }

    if (action === 'acceptPhetSemaFallback') {
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const found = db.applications.find(a => a.appCode === code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
      if (!found) return { ok: false, error: 'ไม่พบใบสมัครหรือเลขประจำตัวประชาชนไม่ตรงกัน' };
      const now = nowStr();
      found.originalAwardCode = 'PS';
      found.originalAwardName = 'รางวัลอุบลคุรุคุณากรเพชรเสมา';
      found.awardCode = 'RT';
      found.awardName = 'รางวัลอุบลคุรุคุณากรราชธานี';
      found.status = 'ผ่านการคัดเลือก';
      found.committeeResult = 'ผ่านเกณฑ์ (โอนสิทธิ์จากเพชรเสมา)';
      found.psFallbackEligible = 'ACCEPTED';
      found.psFallbackAcceptedAt = now;
      found.published = 'TRUE';
      found.publishedAt = now;
      found.updatedAt = now;
      saveDb(db);
      return { ok: true, appCode: code, newAwardCode: 'RT', newAwardName: 'รางวัลอุบลคุรุคุณากรราชธานี', confirmationOpen: db.settings.confirmationOpen !== 'FALSE' };
    }

    if (action === 'precheckEligibility') {
      if (window.Utils.isApplicationDeadlinePassed()) {
        return { ok: false, closed: true, error: 'ปิดรับการยื่นใบสมัครแล้ว (สิ้นสุดเวลา 23.59 น. ของวันศุกร์ที่ 25 ธันวาคม 2569)' };
      }
      if (db.settings.applicationOpen !== 'TRUE') {
        return { ok: false, closed: true, error: 'ขณะนี้ปิดรับการยื่นใบสมัคร/เสนอชื่อแล้ว' };
      }
      const awardCode = String(data.awardCode || 'PS').toUpperCase();
      const award = window.AWARD_DATA.getAwardByCode(awardCode);
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const fn = String(data.firstName || '').trim();
      const ln = String(data.lastName || '').trim();
      const active = db.applications.filter(a => a.status !== 'ยกเลิก');

      const reasons = [];
      let existingApp = null;
      if (cid && db.settings.allowDuplicateAcrossAwards !== 'TRUE') {
        existingApp = active.find(a => a.citizenId === cid) || null;
        if (existingApp) {
          reasons.push(`เลขประจำตัวประชาชนนี้ได้ยื่นสมัคร/ถูกเสนอชื่อไว้แล้วในรหัส ${existingApp.appCode} (${existingApp.awardName}) ตามกติกา 1 ท่านสามารถยื่นได้ 1 รางวัลเท่านั้น`);
        }
      }

      const pastHit = window.AWARD_DATA.findPastPhetSemaWinner(fn, ln, db.pastPhetSema);
      if (awardCode === 'PS' && pastHit) {
        reasons.push(`พบรายชื่อในฐานข้อมูลผู้เคยได้รับรางวัล “อุบลคุรุคุณากรเพชรเสมา ประจำปี ${pastHit.year || '2568'}” (ลำดับที่ ${pastHit.no}: ${pastHit.prefix}${pastHit.firstName} ${pastHit.lastName} — ${pastHit.org}) ตามแนบท้ายประกาศ 1 ข้อ 3.3 ผู้ได้รับรางวัลเพชรเสมาจะได้รับเพียงครั้งเดียว จึงไม่สามารถยื่นขอรางวัลเพชรเสมาซ้ำได้`);
      }

      let tenure = null;
      if (data.startDate) {
        tenure = window.Utils.calcServiceDuration(data.startDate, db.settings.applicationDeadline);
        if (tenure && tenure.invalid) {
          reasons.push(tenure.message);
        } else if (tenure && award.minYears > 0 && tenure.years < award.minYears) {
          reasons.push(`อายุการทำงานของท่านคือ ${tenure.text} (นับจากวันบรรจุถึง 25 ธ.ค. 2569) ยังไม่ครบเกณฑ์ขั้นต่ำ ${award.minYears} ปี ของ${award.name}`);
        }
      } else if (awardCode === 'PS' || awardCode === 'RT') {
        reasons.push(`กรุณาระบุวันที่บรรจุเพื่อตรวจสอบอายุงานขั้นต่ำ ${award.minYears} ปี`);
      }

      // คำนวณรางวัลอื่นที่มีสิทธิ์สมัครได้ทันที
      const years = (tenure && !tenure.invalid) ? tenure.years : 0;
      const eligibleAlternatives = [];
      if (!existingApp) {
        if (!pastHit && years >= 20 && awardCode !== 'PS') eligibleAlternatives.push('PS');
        if (years >= 10 && awardCode !== 'RT') eligibleAlternatives.push('RT');
        if (awardCode !== 'KN') eligibleAlternatives.push('KN');
        if (awardCode !== 'JR') eligibleAlternatives.push('JR');
        if (awardCode !== 'PC') eligibleAlternatives.push('PC');
      }

      return {
        ok: true,
        eligible: reasons.length === 0,
        reasons,
        pastPhetSemaHit: pastHit || null,
        existingApp: existingApp ? {
          appCode: existingApp.appCode,
          awardName: existingApp.awardName,
          status: existingApp.status,
          staffNote: existingApp.status === 'ขอเอกสารเพิ่มเติม' ? (existingApp.staffNote || '') : ''
        } : null,
        tenure,
        eligibleAlternatives
      };
    }

    if (action === 'createApplication') {
      if (window.Utils.isApplicationDeadlinePassed()) {
        return { ok: false, error: 'ปิดรับการยื่นใบสมัครแล้ว (สิ้นสุดเวลา 23.59 น. ของวันศุกร์ที่ 25 ธันวาคม 2569)' };
      }
      if (db.settings.applicationOpen !== 'TRUE') return { ok: false, error: 'ขณะนี้ปิดรับการยื่นใบสมัครแล้ว' };
      const award = window.AWARD_DATA.getAwardByCode(data.awardCode);
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const allowWpDemo = !!data.isForeignWorkPermit || /[A-Z]/.test(cid) || /^0\d{12}$/.test(cid);
      if (!window.Utils.isValidApplicantId(cid, allowWpDemo)) return { ok: false, error: 'เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ไม่ถูกต้อง' };

      if (award.code === 'PS') {
        const pastHit = window.AWARD_DATA.findPastPhetSemaWinner(data.firstName, data.lastName, db.pastPhetSema);
        if (pastHit) {
          return { ok: false, error: `ไม่สามารถยื่นรางวัลเพชรเสมาซ้ำได้ เนื่องจากพบรายชื่อผู้เคยได้รับรางวัลอุบลคุรุคุณากรเพชรเสมา ปี 2568 (${pastHit.prefix}${pastHit.firstName} ${pastHit.lastName} — ${pastHit.org}) กรุณาเลือกยื่นรางวัลอื่นที่มีสิทธิ์แทน` };
        }
      }

      const duration = data.startDate ? window.Utils.calcServiceDuration(data.startDate, db.settings.applicationDeadline) : { years: 0, months: 0, days: 0, text: '-' };
      if (duration && duration.invalid) return { ok: false, error: duration.message };
      if (award.code === 'PS' && duration.years < 20) return { ok: false, error: `รางวัลเพชรเสมาต้องมีอายุงาน 20 ปีขึ้นไป (นับถึง 25 ธ.ค. 2569) ของท่านคือ ${duration.text}` };
      if (award.code === 'PS' && !data.neverReceivedPhetSema) return { ok: false, error: 'รางวัลเพชรเสมาต้องไม่เคยได้รับมาก่อน' };
      if (award.code === 'RT' && duration.years < 10) return { ok: false, error: `รางวัลราชธานีต้องมีอายุงาน 10 ปีขึ้นไป (นับถึง 25 ธ.ค. 2569) ของท่านคือ ${duration.text}` };

      const active = db.applications.filter(a => a.status !== 'ยกเลิก');
      if (db.settings.allowDuplicateAcrossAwards !== 'TRUE') {
        const dup = active.find(a => a.citizenId === cid);
        if (dup) return { ok: false, error: `เลขประจำตัวประชาชนนี้สมัครไว้แล้วในรหัส ${dup.appCode} (${dup.awardName}) — 1 ท่านสมัคร/ถูกเสนอชื่อได้ 1 รางวัลเท่านั้น` };
      }

      if (award.code === 'PC') {
        const nCid = String(data.nominatorCitizenId || '').replace(/\D/g, '');
        if (nCid && nCid === cid) return { ok: false, error: 'ตามแนบท้ายประกาศ 2 ข้อ 3.3 ห้ามเสนอชื่อตนเอง' };
        if (data.nominatorType === 'สถานศึกษา/หน่วยงาน' && data.nominatorOrg) {
          const dupOrg = active.find(a => a.awardCode === 'PC' && a.nominatorType === 'สถานศึกษา/หน่วยงาน' && a.nominatorOrg.trim() === data.nominatorOrg.trim());
          if (dupOrg) return { ok: false, error: `สถานศึกษา/หน่วยงานนี้เสนอชื่อไปแล้ว (${dupOrg.appCode}) ตามประกาศฯ เสนอได้แห่งละไม่เกิน 1 คน` };
        }
        if (data.nominatorType === 'ศิษย์เก่า/ผู้มีส่วนเกี่ยวข้อง' && nCid) {
          const dupNom = active.find(a => a.awardCode === 'PC' && a.nominatorCitizenId === nCid);
          if (dupNom) return { ok: false, error: `ผู้เสนอชื่อนี้เสนอชื่อไปแล้ว (${dupNom.appCode}) ตามประกาศฯ เสนอได้คนละไม่เกิน 1 คน` };
        }
      }

      const seq = db.applications.filter(a => a.awardCode === award.code).length + 1;
      const appCode = `UBN69-${award.code}-${String(seq).padStart(4, '0')}`;
      const uploadToken = 'DEMO_UP_' + Date.now();
      const fullName = `${data.prefix}${data.firstName} ${data.lastName}`.trim();
      const now = nowStr();

      db.applications.push({
        appCode, createdAt: now, updatedAt: now,
        awardCode: award.code, awardName: award.name,
        personnelType: data.personnelType || '', subCategory: data.subCategory || '',
        agency: data.agency || '', schoolOrOrg: data.schoolOrOrg || '',
        prefix: data.prefix, firstName: data.firstName, lastName: data.lastName, fullName,
        citizenId: cid, position: data.position || '', academicRank: data.academicRank || '',
        phone: data.phone || '', email: data.email || '',
        startDate: data.startDate || '', positionStartDate: data.positionStartDate || '',
        serviceYears: duration.years, serviceMonths: duration.months, serviceDays: duration.days, serviceText: duration.text,
        neverReceivedPhetSema: data.neverReceivedPhetSema ? 'TRUE' : 'FALSE',
        disciplineClean: 'TRUE', viceFreeCertified: data.viceFreeCertified ? 'TRUE' : 'FALSE',
        supervisorName: data.supervisorName || '', supervisorPosition: data.supervisorPosition || '', supervisorPhone: data.supervisorPhone || '',
        nomineeStatus: data.nomineeStatus || 'ปฏิบัติหน้าที่อยู่',
        nominatorType: data.nominatorType || '', nominatorName: data.nominatorName || '',
        nominatorCitizenId: String(data.nominatorCitizenId || '').replace(/\D/g, ''),
        nominatorOrg: data.nominatorOrg || '', nominatorPosition: data.nominatorPosition || '', nominatorPhone: data.nominatorPhone || '',
        summaryHighlight: data.summaryHighlight || '',
        driveFolderId: 'DEMO_DIR_' + appCode, driveFolderUrl: '#demo-drive',
        infographicFileId: '', infographicUrl: '', evidenceFileId: '', evidenceUrl: '',
        certFormFileId: '', certFormUrl: '', extraFileId: '', extraUrl: '',
        uploadToken, status: 'กำลังอัปโหลดเอกสาร',
        staffReviewer: '', staffNote: '', staffReviewedAt: '',
        avgScore: '', evalCount: 0, evalPassCount: 0, evalFailCount: 0, committeeResult: 'รอพิจารณา',
        published: 'FALSE', publishedAt: ''
      });
      addLog(db, appCode, 'applicant', 'CREATE_APPLICATION', appCode, `${award.name} - ${fullName}`);
      saveDb(db);
      return { ok: true, appCode, uploadToken, serviceText: duration.text };
    }

    if (action === 'uploadDocument') {
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      const map = {
        photo: ['photoFileId', 'photoUrl'],
        infographic: ['infographicFileId', 'infographicUrl'],
        kp7: ['kp7FileId', 'kp7Url'],
        evidence: ['evidenceFileId', 'evidenceUrl'],
        certForm: ['certFormFileId', 'certFormUrl'],
        extra: ['extraFileId', 'extraUrl']
      };
      const cols = map[data.docType];
      if (!cols) return { ok: false, error: 'ประเภทไฟล์ไม่ถูกต้อง' };
      app[cols[0]] = 'DEMO_FILE_' + Date.now();
      if (data.docType === 'photo' && data.base64Data) {
        app[cols[1]] = `data:${data.mimeType || 'image/jpeg'};base64,${data.base64Data}`;
      } else {
        app[cols[1]] = data.mimeType && data.mimeType.startsWith('image/') ? 'assets/banner-bg.jpg' : '#demo-pdf';
      }
      app.updatedAt = nowStr();
      saveDb(db);
      return { ok: true, appCode: app.appCode, docType: data.docType, fileName: data.fileName };
    }

    if (action === 'finalizeApplication') {
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      app.status = 'รอเจ้าหน้าที่ตรวจสอบ';
      app.updatedAt = nowStr();
      addLog(db, app.appCode, 'applicant', 'FINALIZE_APPLICATION', app.appCode, 'ส่งใบสมัครและอัปโหลดไฟล์ครบถ้วน');
      saveDb(db);
      return {
        ok: true,
        appCode: app.appCode,
        awardCode: app.awardCode,
        awardName: app.awardName,
        fullName: app.fullName,
        position: app.position || '',
        schoolOrOrg: app.schoolOrOrg || '',
        phone: app.phone || '',
        nominatorName: app.nominatorName || '',
        nominatorPhone: app.nominatorPhone || '',
        serviceText: app.serviceText,
        createdAt: app.createdAt,
        status: app.status
      };
    }

    if (action === 'uploadSupplementDocument') {
      if (window.Utils.isSupplementDeadlinePassed(db.settings.supplementDeadlineIso)) {
        return { ok: false, error: `เลยกำหนดส่งเอกสารเพิ่มเติมแล้ว (สิ้นสุด ${window.Utils.formatSupplementDeadlineThai(db.settings.supplementDeadlineIso)})` };
      }
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const app = db.applications.find(a => a.appCode === code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัครหรือเลขประจำตัวประชาชน/Work Permit ไม่ตรงกัน' };
      if (app.status !== 'ขอเอกสารเพิ่มเติม' && app.status !== 'กำลังอัปโหลดเอกสาร') return { ok: false, error: 'ใบสมัครนี้ไม่ได้อยู่ในสถานะที่รออัปโหลดเอกสารเพิ่มเติม' };
      const map = {
        photo: ['photoFileId', 'photoUrl'],
        kp7: ['kp7FileId', 'kp7Url'],
        evidence: ['evidenceFileId', 'evidenceUrl'],
        certForm: ['certFormFileId', 'certFormUrl'],
        infographic: ['infographicFileId', 'infographicUrl'],
        extra: ['extraFileId', 'extraUrl']
      };
      const cols = map[data.docType];
      if (!cols) return { ok: false, error: 'ประเภทไฟล์ไม่ถูกต้อง' };
      app[cols[0]] = 'DEMO_SUPP_' + Date.now();
      app[cols[1]] = data.mimeType && data.mimeType.startsWith('image/') ? 'assets/banner-bg.jpg' : '#demo-pdf';
      app.updatedAt = nowStr();
      saveDb(db);
      return { ok: true, appCode: app.appCode, docType: data.docType, fileName: data.fileName };
    }

    if (action === 'finalizeSupplementUpload') {
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const app = db.applications.find(a => a.appCode === code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัครหรือเลขประจำตัวประชาชนไม่ถูกต้อง' };
      const now = nowStr();
      const docSummary = (data.uploadedLabels || []).join(', ') || 'เอกสารเพิ่มเติม';
      app.status = 'รอเจ้าหน้าที่ตรวจสอบ';
      app.staffNote = `${app.staffNote ? app.staffNote + ' | ' : ''}[ผู้สมัครส่งเพิ่มเติมเมื่อ ${now}: ${docSummary}${data.applicantNote ? ' — ' + data.applicantNote : ''}]`;
      app.updatedAt = now;
      addLog(db, app.appCode, 'applicant', 'UPLOAD_SUPPLEMENT', app.appCode, `ผู้สมัครส่งเอกสารเพิ่มเติม: ${docSummary}`);
      saveDb(db);
      return { ok: true, appCode: app.appCode, status: app.status, docSummary };
    }

    if (action === 'verifyWinnerForConfirmation') {
      const earlyEnabled = db.settings.earlyConfirmEnabled !== 'FALSE';
      const earlyList = String(db.settings.earlyConfirmAwardsV2 || 'RT,KN,PC,JR').split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS');
      const isGlobalOpen = window.Utils.isAnnouncementDateReached(db.settings.announcementUnlockIso) && db.settings.announcementPublished === 'TRUE' && db.settings.confirmationOpen !== 'FALSE';
      const allowPreOrder = data.allowPreOrder === true || data.allowPreOrder === 'TRUE';
      const annText = db.settings.announcementDateText || 'ภายในวันจันทร์ที่ 4 มกราคม 2570';
      if (!allowPreOrder && !isGlobalOpen && (!earlyEnabled || !earlyList.length)) {
        return { ok: false, closed: true, error: `หน้าประกาศผลและระบบตอบรับการเข้ารับรางวัลจะเปิดเผยแพร่${annText}` };
      }
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      if (!window.Utils.isValidApplicantId(cid, true)) return { ok: false, error: 'กรุณากรอกเลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ให้ครบถ้วน' };
      const found = db.applications.find(a => a.status !== 'ยกเลิก' && window.Utils.normalizeIdentityId(a.citizenId) === cid && (!code || a.appCode === code));
      if (!found) return { ok: false, error: code ? 'ไม่พบข้อมูลที่ตรงกับรหัสใบสมัครและเลขประจำตัวประชาชน 13 หลัก' : 'ไม่พบข้อมูลใบสมัครจากเลขประจำตัวประชาชน 13 หลักที่ระบุ' };
      const isPubWin = isGlobalOpen && found.published === 'TRUE' && found.status === 'ผ่านการคัดเลือก';
      const isEarlyOk = earlyEnabled && earlyList.includes(found.awardCode) && (found.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || found.status === 'ผ่านการคัดเลือก');
      const isPreOrderOk = allowPreOrder && !!code && found.status !== 'ไม่ผ่านคุณสมบัติ' && found.status !== 'ยกเลิก';
      if (!isPubWin && !isEarlyOk && !isPreOrderOk) {
        if (!isGlobalOpen && !earlyList.includes(found.awardCode)) {
          return { ok: false, error: `ขณะนี้เปิดรอบตอบรับล่วงหน้าเฉพาะ 4 ประเภทรางวัลที่ผ่านการตรวจสอบเอกสารแล้ว (รางวัลอุบลคุรุคุณากรราชธานี, รางวัลอุบลเสมาคุณูปการ, รางวัลอุบลเสมาปูชนียกร และรางวัลอุบลเสมาจริยากร) สำหรับ “${found.awardName}” จะเปิดให้ตอบรับภายหลังประกาศผลอย่างเป็นทางการ (${annText})` };
        }
        return { ok: false, error: `ใบสมัครรหัส ${found.appCode} ปัจจุบันอยู่ในสถานะ “${found.status}” ต้องผ่านตรวจสอบเอกสารจากเจ้าหน้าที่ก่อนจึงจะสามารถทำแบบตอบรับล่วงหน้าได้` };
      }
      const info = window.AWARD_DATA.getAwardByCode(found.awardCode);
      const allowShipping = found.awardCode === 'RT' || found.awardCode === 'KN';
      const certEnabled = (isPreOrderOk && !isPubWin) ? false : String(db.settings.certOptionEnabled || '').toUpperCase() === 'TRUE';
      const rawExisting = db.confirmations.find(c => c.appCode === found.appCode) || null;
      const parseSlipsDemo = (c) => {
        if (!c) return [];
        try {
          const arr = c.slipsJson ? JSON.parse(c.slipsJson) : null;
          if (Array.isArray(arr) && arr.length) return arr;
        } catch (e) {}
        if (c.slipUrl) {
          return [{ slipNo: 1, url: c.slipUrl, fileName: 'สลิปเดิมในระบบ', payerName: 'สลิปเดิมในระบบ (ก่อนเพิ่มช่องชื่อบัญชี)', bankName: '-', transferDate: '', transferTime: '', amount: Number(c.totalAmount || c.plaqueAmount || 0), uploadedAt: c.confirmedAt || '', legacy: true }];
        }
        return [];
      };
      const existingConfirmation = rawExisting ? Object.assign({}, rawExisting, {
        slips: parseSlipsDemo(rawExisting),
        slipCount: parseSlipsDemo(rawExisting).length,
        slipTotalAmount: parseSlipsDemo(rawExisting).reduce((s, x) => s + Number(x.amount || 0), 0)
      }) : null;
      return {
        ok: true,
        isEarlyConfirm: !isPubWin && (isEarlyOk || isPreOrderOk),
        isPreOrder: !isPubWin && isPreOrderOk,
        winner: {
          appCode: found.appCode, awardCode: found.awardCode, awardName: found.awardName,
          originalAwardName: found.originalAwardName || '',
          prefix: found.prefix || '', firstName: found.firstName || '', lastName: found.lastName || '',
          fullName: found.fullName,
          personnelType: found.personnelType || '',
          subCategory: found.subCategory || '',
          nameCorrection: (() => { try { return found.nameCorrectionJson ? JSON.parse(found.nameCorrectionJson) : null; } catch (e) { return null; } })(),
          position: found.position, academicRank: found.academicRank,
          schoolOrOrg: found.schoolOrOrg, agency: found.agency, phone: found.phone,
          nominatorName: found.nominatorName || '', nominatorPhone: found.nominatorPhone || '',
          signer: info.signer, mustAttendSelf: info.mustAttendSelf, attendanceRule: info.attendanceRule,
          allowShipping, isEarlyConfirm: !isPubWin && (isEarlyOk || isPreOrderOk), isPreOrder: !isPubWin && isPreOrderOk
        },
        feeConfig: {
          certOptionEnabled: certEnabled,
          certFee: Number(db.settings.certFeeAmount || 100),
          plaqueFee: Number(db.settings.plaqueFeeAmount || 1000),
          plaqueBoxFee: Number(db.settings.plaqueBoxFeeAmount || 1200),
          shippingFee: Number(db.settings.shippingFeeAmount || 100),
          allowShipping,
          allowOfficePickup: false,
          announcementDateText: annText,
          paymentInfo: db.settings.plaquePaymentInfo || ''
        },
        plaqueConfig: {
          plaqueOrderOpen: true,
          plaqueFeeAmount: Number(db.settings.plaqueFeeAmount || 1000),
          plaqueBoxFeeAmount: Number(db.settings.plaqueBoxFeeAmount || 1200),
          plaquePaymentInfo: db.settings.plaquePaymentInfo
        },
        existingConfirmation
      };
    }

    if (action === 'submitConfirmation') {
      const verify = await demoCall('verifyWinnerForConfirmation', data);
      if (!verify.ok) return verify;
      const w = verify.winner;
      const f = verify.feeConfig;
      const att = String(data.attendanceType || '').trim();
      const isPostal = att === 'ประสงค์ให้จัดส่งรางวัลทางไปรษณีย์';
      const isOffice = att === 'ประสงค์รับรางวัลที่สำนักงานศึกษาธิการจังหวัดอุบลราชธานี';
      const isNom = att.includes('ผู้ที่เสนอชื่อ');
      const wantCertBool = !!f.certOptionEnabled && !!data.wantCert;
      const wantPlaqueBool = !!data.wantPlaque;
      const wantPlaqueBoxBool = !!data.wantPlaqueBox;
      if (!wantCertBool && !wantPlaqueBool && !wantPlaqueBoxBool) {
        return { ok: false, error: f.certOptionEnabled ? 'กรุณาเลือกอย่างน้อย 1 รายการ (เกียรติบัตร / โล่รางวัล / โล่รางวัลพร้อมกล่อง)' : 'กรุณาเลือกอย่างน้อย 1 รายการ (โล่รางวัล 1,000 บาท หรือ โล่รางวัลพร้อมกล่อง 1,200 บาท)' };
      }
      if (String(w.awardCode || '').toUpperCase() === 'PS' && !wantPlaqueBool && !wantPlaqueBoxBool) {
        return { ok: false, error: 'สำหรับรางวัลอุบลคุรุคุณากรเพชรเสมา กรุณาเลือก “โล่รางวัล (1,000 บาท)” หรือ “โล่รางวัลพร้อมกล่อง (1,200 บาท)” ด้วย (หากประสงค์รับเกียรติบัตรต้องเลือกคู่กับโล่รางวัล ไม่สามารถเลือกเฉพาะเกียรติบัตรเพียงอย่างเดียวได้)' };
      }
      if ((w.awardCode === 'PS' || w.awardCode === 'JR') && (isPostal || isOffice || isNom)) return { ok: false, error: `ผู้ได้รับ${w.awardName} ต้องเข้ารับรางวัลด้วยตนเองเท่านั้น` };
      if (w.awardCode === 'PC' && (isPostal || isOffice)) return { ok: false, error: 'รางวัลอุบลเสมาปูชนียกร ผู้รับรางวัลหรือผู้เสนอชื่อต้องเข้ารับด้วยตนเอง' };
      if (isOffice) return { ok: false, error: 'กรุณาเลือกรูปแบบการรับรางวัล (เข้ารับด้วยตนเองในงานวันครู ครั้งที่ 71 หรือ จัดส่งทางไปรษณีย์)' };
      if (isPostal && !String(data.shippingAddress || '').trim()) return { ok: false, error: 'กรุณาระบุที่อยู่จัดส่งทางไปรษณีย์' };
      if (isPostal && !String(data.shippingPhone || data.phone || '').trim()) return { ok: false, error: 'กรุณาระบุเบอร์โทรศัพท์สำหรับจัดส่งทางไปรษณีย์' };
      const certFee = wantCertBool ? f.certFee : 0;
      const plaqueFee = wantPlaqueBool ? f.plaqueFee : 0;
      const plaqueBoxFee = wantPlaqueBoxBool ? f.plaqueBoxFee : 0;
      const shippingFee = (isPostal && w.allowShipping) ? f.shippingFee : 0;
      const totalAmount = certFee + plaqueFee + plaqueBoxFee + shippingFee;
      const now = nowStr();
      const existing = db.confirmations.find(c => c.appCode === w.appCode);
      const rec = {
        confirmId: existing ? existing.confirmId : 'CNF-' + w.appCode,
        appCode: w.appCode,
        citizenId: window.Utils.normalizeIdentityId(data.citizenId),
        awardCode: w.awardCode, awardName: w.awardName,
        confirmedFullName: data.confirmedFullName || w.fullName,
        confirmedPosition: data.confirmedPosition || w.position,
        confirmedOrg: data.confirmedOrg || w.schoolOrOrg,
        phone: data.phone || w.phone,
        attendanceType: att,
        proxyName: isNom ? (data.proxyName || '') : '',
        proxyPhone: isNom ? (data.proxyPhone || '') : '',
        shippingAddress: isPostal ? String(data.shippingAddress || '').trim() : '',
        shippingPhone: isPostal ? String(data.shippingPhone || data.phone || '').trim() : '',
        wantCertificate: wantCertBool ? `ประสงค์รับเกียรติบัตร (${certFee} บาท)` : 'ไม่รับเกียรติบัตร',
        wantPlaque: wantPlaqueBool ? `ประสงค์รับโล่รางวัล (${plaqueFee.toLocaleString()} บาท)` : 'ไม่รับโล่รางวัล',
        wantPlaqueBox: wantPlaqueBoxBool ? `ประสงค์รับโล่รางวัลพร้อมกล่อง (${plaqueBoxFee.toLocaleString()} บาท)` : 'ไม่รับโล่รางวัลพร้อมกล่อง',
        payerType: data.payerType || 'ผู้ได้รับรางวัล',
        certFee, plaqueFee, plaqueBoxFee, shippingFee, totalAmount, plaqueAmount: totalAmount,
        slipUrl: existing ? (existing.slipUrl || '') : '',
        slipsJson: existing ? (existing.slipsJson || '') : '',
        slipTotalAmount: existing ? Number(existing.slipTotalAmount || 0) : 0,
        slipCount: existing ? Number(existing.slipCount || 0) : 0,
        payerAccountSummary: existing ? (existing.payerAccountSummary || '') : '',
        note: verify.isPreOrder ? `[จองโล่ล่วงหน้าหลังสมัคร]${data.note ? ' ' + data.note : ''}` : (data.note || ''),
        confirmedAt: existing ? existing.confirmedAt : now, updatedAt: now
      };
      const idx = db.confirmations.findIndex(c => c.appCode === rec.appCode);
      if (idx > -1) db.confirmations[idx] = rec; else db.confirmations.push(rec);
      addLog(db, rec.appCode, 'winner', 'SUBMIT_CONFIRMATION', rec.appCode, `${rec.attendanceType} | รวม ${totalAmount} บาท`);
      saveDb(db);
      return { ok: true, confirmation: rec };
    }

    if (action === 'uploadConfirmationSlip') {
      const code = String(data.appCode || '').toUpperCase();
      const c = db.confirmations.find(x => x.appCode === code);
      if (!c) return { ok: false, error: 'กรุณาบันทึกข้อมูลการตอบรับก่อนแนบหลักฐาน' };
      const payerName = String(data.payerName || '').trim();
      const bankName = String(data.bankName || '').trim();
      const transferDate = String(data.transferDate || '').trim();
      const transferTime = String(data.transferTime || '').trim();
      const slipAmount = Number(data.slipAmount || 0);
      if (!payerName || !bankName || !transferDate || !transferTime || !(slipAmount > 0)) {
        return { ok: false, error: 'กรุณากรอกข้อมูลสลิปให้ครบถ้วน (ชื่อ–สกุลเจ้าของบัญชีที่โอน, ธนาคาร, วันที่, เวลา และยอดเงิน)' };
      }
      let slips = [];
      try { slips = c.slipsJson ? JSON.parse(c.slipsJson) : []; } catch (e) { slips = []; }
      if (!slips.length && c.slipUrl) {
        slips.push({ slipNo: 1, url: c.slipUrl, fileName: 'สลิปเดิมในระบบ', payerName: 'สลิปเดิมในระบบ', bankName: '-', transferDate: '', transferTime: '', amount: Number(c.totalAmount || 0), uploadedAt: c.confirmedAt || '', legacy: true });
      }
      if (slips.length >= 5) return { ok: false, error: 'แนบสลิปครบสูงสุด 5 ใบแล้ว' };
      const b64 = String(data.base64Data || '');
      const slipHash = b64 ? `demo_${b64.length}_${b64.slice(0, 24)}_${b64.slice(-24)}` : '';
      const norm = v => String(v || '').trim().toLowerCase().replace(/\s+/g, '');
      const dupSlip = slips.find((s) => {
        if (slipHash && s.hash && s.hash === slipHash) return true;
        return !s.legacy && norm(s.bankName) === norm(bankName) && norm(s.transferDate) === norm(transferDate) && norm(s.transferTime) === norm(transferTime) && Math.abs(Number(s.amount || 0) - slipAmount) < 0.01;
      });
      if (dupSlip) {
        return { ok: false, duplicateSlip: true, error: `สลิปนี้ซ้ำกับสลิปใบที่ ${dupSlip.slipNo || 1} ที่บันทึกไว้ในระบบแล้ว ไม่ต้องส่งสลิปเดิมซ้ำ` };
      }
      const newSlip = {
        slipNo: slips.length + 1,
        url: '#demo-slip-' + (slips.length + 1),
        fileName: data.fileName || `SLIP_${code}_${slips.length + 1}.jpg`,
        payerName, bankName, transferDate, transferTime,
        amount: Math.round(slipAmount * 100) / 100,
        note: String(data.slipNote || '').trim(),
        uploadedAt: nowStr(),
        hash: slipHash,
        legacy: false
      };
      slips.push(newSlip);
      const slipTotalAmount = slips.reduce((s, x) => s + Number(x.amount || 0), 0);
      c.slipUrl = newSlip.url;
      c.slipsJson = JSON.stringify(slips);
      c.slipTotalAmount = slipTotalAmount;
      c.slipCount = slips.length;
      c.payerAccountSummary = slips.map(s => `#${s.slipNo} ${s.payerName} (${s.bankName} ${s.transferDate} ${s.transferTime} น. = ${s.amount.toLocaleString()} บ.)`).join(' | ');
      c.updatedAt = nowStr();
      saveDb(db);
      return { ok: true, slipUrl: newSlip.url, slip: newSlip, slips, slipTotalAmount, slipCount: slips.length };
    }

    if (action === 'submitNameCorrectionRequest') {
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const app = db.applications.find(a => a.appCode === code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัครหรือเลขประจำตัวประชาชนไม่ตรงกัน (ระบบล็อกป้องกันบุคคลอื่นแก้ไขแทน)' };
      const reqPrefix = String(data.prefix || '').trim();
      const reqFirst = String(data.firstName || '').trim();
      const reqLast = String(data.lastName || '').trim();
      const reqPType = String(data.personnelType || '').trim();
      const reqSubCat = String(data.subCategory || '').trim();
      if (!reqPrefix || !reqFirst || !reqLast) return { ok: false, error: 'กรุณากรอกคำนำหน้า ชื่อ และนามสกุลให้ครบถ้วน' };
      const reqFullName = `${reqPrefix}${reqFirst} ${reqLast}`.replace(/\s+/g, ' ').trim();
      const payload = {
        status: 'pending',
        oldPrefix: app.prefix || '', oldFirstName: app.firstName || '', oldLastName: app.lastName || '', oldFullName: app.fullName || '',
        oldPersonnelType: app.personnelType || '', oldSubCategory: app.subCategory || '',
        requestedPrefix: reqPrefix, requestedFirstName: reqFirst, requestedLastName: reqLast, requestedFullName: reqFullName,
        requestedPersonnelType: reqPType || app.personnelType || '',
        requestedSubCategory: reqSubCat !== '' ? reqSubCat : (app.subCategory || ''),
        reason: String(data.reason || '').trim() || 'ผู้สมัครแจ้งขอแก้ไขคำนำหน้า ชื่อ–สกุล หรือประเภทตามประกาศ',
        requestedAt: nowStr()
      };
      app.nameCorrectionJson = JSON.stringify(payload);
      app.updatedAt = nowStr();
      addLog(db, app.appCode, 'applicant', 'REQUEST_NAME_CORRECTION', app.appCode, `${app.fullName} -> ${reqFullName} [Telegram Alert]`);
      saveDb(db);
      return { ok: true, appCode: app.appCode, nameCorrection: payload };
    }

    if (action === 'recordPreOrderDeferred') {
      const code = String(data.appCode || '').trim().toUpperCase();
      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const app = db.applications.find(a => a.appCode === code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      app.preOrderDeferredAt = nowStr();
      app.updatedAt = app.preOrderDeferredAt;
      addLog(db, app.appCode, 'applicant', 'PREORDER_DEFERRED', app.appCode, 'เลือกยังไม่สะดวกจองโล่ล่วงหน้า (Demo)');
      saveDb(db);
      return { ok: true, appCode: app.appCode, preOrderDeferredAt: app.preOrderDeferredAt };
    }

    if (action === 'submitSatisfaction') {
      const avg = Number(((+data.q1_ease + +data.q2_speed + +data.q3_clarity + +data.q4_design + +data.q5_overall) / 5).toFixed(2));
      const row = {
        surveyId: 'SRV-' + String(db.surveys.length + 1).padStart(4, '0'),
        respondentRole: data.respondentRole || 'ผู้ใช้งานทั่วไป',
        awardCode: data.awardCode || 'ALL',
        q1_ease: +data.q1_ease, q2_speed: +data.q2_speed, q3_clarity: +data.q3_clarity, q4_design: +data.q4_design, q5_overall: +data.q5_overall,
        avgRating: avg, suggestion: data.suggestion || '', submittedAt: nowStr()
      };
      db.surveys.push(row);
      saveDb(db);
      return { ok: true, surveyId: row.surveyId, avgRating: avg };
    }

    if (action === 'login') {
      const uname = String(data.username || '').trim().toLowerCase();
      const found = db.users.find(u => u.username.toLowerCase() === uname && u.password === data.password && u.active);
      if (!found) return { ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
      const safe = sanitizeUser(found);
      addLog(db, safe.username, safe.role, 'LOGIN', '-', 'เข้าสู่ระบบ (โหมดทดลอง)');
      saveDb(db);
      return { ok: true, token: 'DEMO_' + safe.username, user: safe };
    }

    if (action === 'me') {
      if (!user) return { ok: false, error: 'ยังไม่ได้เข้าสู่ระบบ' };
      return { ok: true, user };
    }

    if (!user) return { ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };

    if (action === 'changeMyPassword') {
      const cur = String(data.currentPassword || '').trim();
      const next = String(data.newPassword || '').trim();
      if (!cur || !next) return { ok: false, error: 'กรุณากรอกรหัสผ่านเดิมและรหัสผ่านใหม่ให้ครบถ้วน' };
      if (next.length < 6) return { ok: false, error: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' };
      if (next === cur) return { ok: false, error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม' };
      const target = db.users.find(u => u.username.toLowerCase() === user.username.toLowerCase() && u.active);
      if (!target || target.password !== cur) {
        return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่อีกครั้ง' };
      }
      target.password = next;
      addLog(db, user.username, user.role, 'CHANGE_PASSWORD', user.username, 'เปลี่ยนรหัสผ่านส่วนตัวเรียบร้อยแล้ว (โหมดทดลอง)');
      saveDb(db);
      return { ok: true, message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว กรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งถัดไป' };
    }

    const isStaffQualifiedLockedDemo = () => {
      const raw = db.settings && db.settings.staffQualifiedLocked !== undefined && db.settings.staffQualifiedLocked !== ''
        ? String(db.settings.staffQualifiedLocked).trim().toUpperCase()
        : 'TRUE';
      return raw !== 'FALSE';
    };
    const isQualifiedLockedAppDemo = (a) => {
      if (!a) return false;
      const st = String(a.status || '').trim();
      return (
        st === 'ผ่านคุณสมบัติ-รอคัดเลือก' ||
        st === 'ผ่านการคัดเลือก' ||
        st === 'ไม่ผ่านการคัดเลือก' ||
        String(a.published || '').toUpperCase() === 'TRUE'
      );
    };

    if (action === 'getPortalData') {
      let apps = db.applications.slice();
      const staffLockActive = isStaffQualifiedLockedDemo();
      if (user.role === 'committee') {
        const aw = splitScope(user.assignedAwards);
        const pt = splitScope(user.assignedPersonnelTypes);
        const sb = splitScope(user.assignedSubjects);
        apps = apps.filter(a => {
          const okSt = ['ผ่านคุณสมบัติ-รอคัดเลือก', 'ผ่านการคัดเลือก', 'ไม่ผ่านการคัดเลือก'].includes(a.status);
          if (!okSt) return false;
          if (!aw.includes('ALL') && !aw.includes(a.awardCode)) return false;
          if (!pt.includes('ALL') && a.personnelType && !pt.includes(a.personnelType)) return false;
          if (!sb.includes('ALL') && a.personnelType === 'ประเภทครู' && a.subCategory && !sb.includes(a.subCategory)) return false;
          return true;
        });
      }
      const locks = db.staffLocks || {};
      const nowMs = Date.now();
      let lockedStubSeq = 0;
      const enriched = apps.map(a => {
        if (user.role === 'staff' && staffLockActive && isQualifiedLockedAppDemo(a)) {
          lockedStubSeq++;
          return {
            appCode: 'LOCKED-' + lockedStubSeq,
            isQualifiedLocked: true,
            status: a.status,
            published: a.published || 'FALSE',
            awardCode: a.awardCode,
            awardName: a.awardName,
            agency: a.agency,
            schoolOrOrg: a.schoolOrOrg,
            personnelType: a.personnelType,
            subCategory: a.subCategory,
            nomineeStatus: a.nomineeStatus,
            serviceYears: a.serviceYears,
            serviceMonths: a.serviceMonths,
            serviceDays: a.serviceDays,
            evalCount: a.evalCount || 0,
            psFallbackEligible: a.psFallbackEligible || 'FALSE',
            staffReviewer: a.staffReviewer || '',
            staffReviewedAt: a.staffReviewedAt || '',
            createdAt: a.createdAt || '',
            updatedAt: a.updatedAt || '',
            myEvaluation: null,
            evaluations: [],
            evaluationHistory: [],
            confirmation: null,
            activeReviewLock: null
          };
        }
        const evs = db.evaluations.filter(e => e.appCode === a.appCode);
        const myEv = evs.find(e => e.committeeUsername === user.username) || null;
        const hists = (db.evaluationHistory || []).filter(h => h.appCode === a.appCode);
        const lk = locks[a.appCode];
        const activeReviewLock = (lk && lk.expiresAt > nowMs) ? { username: lk.username, fullName: lk.fullName, lockedAt: lk.lockedAt } : null;
        return Object.assign({}, a, {
          isQualifiedLocked: isQualifiedLockedAppDemo(a),
          myEvaluation: myEv,
          evaluations: ['admin', 'staff', 'staff_committee'].includes(user.role) ? evs : (myEv ? [myEv] : []),
          evaluationHistory: ['admin', 'staff', 'staff_committee'].includes(user.role) ? hists : hists.filter(h => h.committeeUsername === user.username),
          confirmation: db.confirmations.find(c => c.appCode === a.appCode) || null,
          activeReviewLock
        });
      });
      const canViewConf = user.role === 'admin' || !!user.canViewConfirmations;
      const res = {
        ok: true, user, settings: db.settings, applications: enriched,
        confirmations: canViewConf ? db.confirmations : [],
        visits: db.visits || { total: 1248, today: 86, date: new Date().toISOString().slice(0, 10) },
        emailQuotaRemaining: ['admin', 'staff', 'staff_committee'].includes(user.role) ? 98 : -1
      };
      if (user.role === 'admin') {
        res.users = db.users.map(sanitizeUser);
        res.surveys = db.surveys;
        res.pastPhetSema = db.pastPhetSema || [];
        res.objections = (db.objections || []).slice().reverse();
        res.emailQueueStatus = {
          ok: true,
          remainingDailyQuota: 98,
          autoQueueActive: db.settings.resultEmailAutoQueue === 'TRUE',
          stats: { priorityPending: 0, prioritySent: 0, passedPending: 0, fallbackPending: 0, otherPending: 0, otherSent: 0 }
        };
      }
      return res;
    }

    if (action === 'adminAddPastPhetSema') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const fn = String(data.firstName || '').trim();
      const ln = String(data.lastName || '').trim();
      if (!fn || !ln) return { ok: false, error: 'กรุณากรอกชื่อและนามสกุล' };
      db.pastPhetSema.push({
        no: db.pastPhetSema.length + 1,
        prefix: String(data.prefix || '').trim(),
        firstName: fn,
        lastName: ln,
        position: String(data.position || '').trim(),
        org: String(data.org || '').trim(),
        agency: String(data.agency || '').trim(),
        year: String(data.year || '2568').trim()
      });
      addLog(db, user.username, user.role, 'ADD_PAST_PHETSEMA', `${fn} ${ln}`, `เพิ่มรายชื่อผู้เคยรับเพชรเสมา ปี ${data.year || '2568'}`);
      saveDb(db);
      return { ok: true, pastPhetSema: db.pastPhetSema };
    }

    if (action === 'claimStaffReviewLock') {
      if (!['admin', 'staff', 'staff_committee'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์' };
      const code = String(data.appCode || '').trim().toUpperCase();
      if (user.role !== 'admin' && isStaffQualifiedLockedDemo()) {
        const targetApp = db.applications.find(a => a.appCode === code);
        if (targetApp && isQualifiedLockedAppDemo(targetApp)) {
          return { ok: false, qualifiedLocked: true, error: `ใบสมัครรหัส ${code} ผ่านการตรวจสอบคุณสมบัติเบื้องต้นและถูกล็อกแล้ว เจ้าหน้าที่ไม่สามารถเข้าตรวจสอบหรือแก้ไขย้อนหลังได้` };
        }
      }
      if (!db.staffLocks) db.staffLocks = {};
      const cur = db.staffLocks[code];
      const nowMs = Date.now();
      if (cur && cur.expiresAt > nowMs && cur.username !== user.username && !data.forceTakeover) {
        return { ok: true, appCode: code, lockedByOther: true, lockInfo: { username: cur.username, fullName: cur.fullName, lockedAt: cur.lockedAt } };
      }
      const lockInfo = { username: user.username, fullName: user.fullName, lockedAt: nowStr(), expiresAt: nowMs + 5 * 60 * 1000 };
      db.staffLocks[code] = lockInfo;
      saveDb(db);
      return { ok: true, appCode: code, lockedByOther: false, lockInfo: { username: lockInfo.username, fullName: lockInfo.fullName, lockedAt: lockInfo.lockedAt } };
    }

    if (action === 'releaseStaffReviewLock') {
      if (!['admin', 'staff', 'staff_committee'].includes(user.role)) return { ok: true };
      const code = String(data.appCode || '').trim().toUpperCase();
      if (db.staffLocks && db.staffLocks[code] && db.staffLocks[code].username === user.username) {
        delete db.staffLocks[code];
        saveDb(db);
      }
      return { ok: true, appCode: code };
    }

    if (action === 'staffEditApplication') {
      if (!['admin', 'staff', 'staff_committee'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์แก้ไขข้อมูลผู้สมัคร' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const reason = String(data.editReason || '').trim();
      if (!reason) return { ok: false, error: 'กรุณาระบุเหตุผลการแก้ไขข้อมูล' };
      const app = db.applications.find(a => a.appCode === code);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร ' + code };
      if (user.role !== 'admin' && isStaffQualifiedLockedDemo() && isQualifiedLockedAppDemo(app)) {
        return { ok: false, qualifiedLocked: true, error: `ใบสมัครรหัส ${code} ผ่านการตรวจสอบคุณสมบัติเบื้องต้นและถูกล็อกแล้ว เจ้าหน้าที่ไม่สามารถแก้ไขข้อมูลได้ (ติดต่อผู้ดูแลระบบหากจำเป็นต้องปลดล็อก)` };
      }

      const prefix = String(data.prefix || '').trim();
      const firstName = String(data.firstName || '').trim();
      const lastName = String(data.lastName || '').trim();
      if (!prefix || !firstName || !lastName) return { ok: false, error: 'กรุณากรอกคำนำหน้า ชื่อ และนามสกุลให้ครบถ้วน' };

      const cid = window.Utils.normalizeIdentityId(data.citizenId);
      const allowWpEditDemo = !!data.isForeignWorkPermit || /[A-Z]/.test(cid) || /^0\d{12}$/.test(cid);
      if (cid && !window.Utils.isValidApplicantId(cid, allowWpEditDemo)) return { ok: false, error: 'เลขประจำตัวประชาชน 13 หลัก หรือเลข Work Permit ไม่ถูกต้อง' };
      if (cid && cid !== window.Utils.normalizeIdentityId(app.citizenId) && db.settings.allowDuplicateAcrossAwards !== 'TRUE') {
        const dup = db.applications.find(a => a.status !== 'ยกเลิก' && a.appCode !== code && window.Utils.normalizeIdentityId(a.citizenId) === cid);
        if (dup) return { ok: false, error: `เลขประจำตัวประชาชนนี้ซ้ำกับใบสมัครรหัส ${dup.appCode} (${dup.fullName})` };
      }

      const oldName = app.fullName;
      app.prefix = prefix;
      app.firstName = firstName;
      app.lastName = lastName;
      app.fullName = `${prefix}${firstName} ${lastName}`.trim();
      if (cid) app.citizenId = cid;
      app.phone = String(data.phone || '').replace(/\D/g, '');
      app.email = String(data.email || '').trim();
      app.agency = String(data.agency || app.agency || '').trim();
      app.schoolOrOrg = String(data.schoolOrOrg || app.schoolOrOrg || '').trim();
      app.personnelType = String(data.personnelType !== undefined ? data.personnelType : (app.personnelType || '')).trim();
      app.subCategory = String(data.subCategory !== undefined ? data.subCategory : (app.subCategory || '')).trim();
      app.position = String(data.position || app.position || '').trim();
      app.academicRank = String(data.academicRank !== undefined ? data.academicRank : (app.academicRank || '')).trim();
      app.nomineeStatus = String(data.nomineeStatus || app.nomineeStatus || 'ปฏิบัติหน้าที่อยู่').trim();
      app.startDate = String(data.startDate !== undefined ? data.startDate : (app.startDate || '')).trim();
      app.positionStartDate = String(data.positionStartDate !== undefined ? data.positionStartDate : (app.positionStartDate || '')).trim();
      app.summaryHighlight = String(data.summaryHighlight !== undefined ? data.summaryHighlight : (app.summaryHighlight || '')).trim();
      if (app.awardCode === 'PC') {
        if (data.nominatorName !== undefined) app.nominatorName = String(data.nominatorName || '').trim();
        if (data.nominatorOrg !== undefined) app.nominatorOrg = String(data.nominatorOrg || '').trim();
        if (data.nominatorPosition !== undefined) app.nominatorPosition = String(data.nominatorPosition || '').trim();
        if (data.nominatorPhone !== undefined) app.nominatorPhone = String(data.nominatorPhone || '').replace(/\D/g, '');
      }
      if (app.awardCode === 'JR') {
        if (data.supervisorName !== undefined) app.supervisorName = String(data.supervisorName || '').trim();
        if (data.supervisorPosition !== undefined) app.supervisorPosition = String(data.supervisorPosition || '').trim();
        if (data.supervisorPhone !== undefined) app.supervisorPhone = String(data.supervisorPhone || '').replace(/\D/g, '');
      }
      if (app.startDate) {
        const dur = window.Utils.calcServiceDuration(app.startDate, db.settings.applicationDeadline || '2026-12-25');
        if (!dur || dur.invalid) return { ok: false, error: dur ? dur.message : 'วันที่บรรจุไม่ถูกต้อง' };
        app.serviceYears = dur.years;
        app.serviceMonths = dur.months;
        app.serviceDays = dur.days;
        app.serviceText = dur.text;
      }
      app.updatedAt = nowStr();
      addLog(db, user.username, user.role, 'EDIT_APPLICATION', code, `เหตุผล: ${reason} | ${oldName} -> ${app.fullName}`);
      saveDb(db);
      return { ok: true, application: Object.assign({}, app) };
    }

    if (action === 'staffReviewApplication') {
      if (!['admin', 'staff', 'staff_committee'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์' };
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      if (user.role !== 'admin' && isStaffQualifiedLockedDemo() && isQualifiedLockedAppDemo(app)) {
        return { ok: false, qualifiedLocked: true, error: `ใบสมัครรหัส ${app.appCode} ผ่านการตรวจสอบคุณสมบัติเบื้องต้นและถูกล็อกแล้ว เจ้าหน้าที่ไม่สามารถเปลี่ยนแปลงผลตรวจได้ (ติดต่อผู้ดูแลระบบหากจำเป็นต้องปลดล็อก)` };
      }
      const expectedUpdatedAt = String(data.expectedUpdatedAt || '').trim();
      const currentUpdatedAt = String(app.updatedAt || '').trim();
      if (expectedUpdatedAt && !data.forceOverwrite && currentUpdatedAt && currentUpdatedAt !== expectedUpdatedAt) {
        return {
          ok: false,
          conflict: true,
          error: `ใบสมัคร ${app.appCode} เพิ่งถูกอัปเดตโดย ${app.staffReviewer || 'ผู้ใช้งานอื่น'} เมื่อ ${currentUpdatedAt} (สถานะล่าสุด: ${app.status}) — ระบบระงับการบันทึกทับเพื่อป้องกันข้อมูลซ้ำซ้อน`,
          latestState: {
            status: app.status,
            staffReviewer: app.staffReviewer || '',
            staffReviewedAt: app.staffReviewedAt || '',
            staffNote: app.staffNote || '',
            staffChecklistJson: app.staffChecklistJson || '',
            updatedAt: currentUpdatedAt,
            lastApplicantNotifAt: app.lastApplicantNotifAt || ''
          }
        };
      }
      const now = nowStr();
      app.status = data.decision;
      app.staffReviewer = `${user.fullName} (${user.username})`;
      app.staffNote = data.note || '';
      if (data.checklist) app.staffChecklistJson = JSON.stringify(data.checklist);
      app.staffReviewedAt = now;
      app.updatedAt = now;
      if (db.staffLocks && db.staffLocks[app.appCode]) delete db.staffLocks[app.appCode];
      const shouldEmail = data.decision === 'ขอเอกสารเพิ่มเติม' || data.decision === 'ไม่ผ่านคุณสมบัติ';
      const hasEmail = !!(app.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(app.email));
      const emailNotification = {
        attempted: shouldEmail,
        sent: shouldEmail && hasEmail,
        email: app.email || '',
        reason: shouldEmail && !hasEmail ? 'ผู้สมัครรายนี้ไม่ได้ระบุอีเมลไว้ในใบสมัคร' : '',
        remainingQuota: 97
      };
      if (emailNotification.sent) app.lastApplicantNotifAt = `${now} (Email: ${app.email})`;

      let earlyConfirmEmailNotification = { attempted: false, sent: false, alreadyConfirmed: false, email: app.email || '', reason: '' };
      if (data.decision === 'ผ่านคุณสมบัติ-รอคัดเลือก') {
        const alreadyConf = db.confirmations.some(c => c.appCode === app.appCode);
        if (alreadyConf) {
          earlyConfirmEmailNotification = { attempted: false, sent: false, alreadyConfirmed: true, email: app.email || '', reason: 'ผู้สมัครสั่งจองโล่รางวัลล่วงหน้าไว้แล้ว' };
        } else if (!app.earlyConfirmEmailSentAt && hasEmail) {
          app.earlyConfirmEmailSentAt = `${now} (Demo Relay: ${app.email})`;
          earlyConfirmEmailNotification = { attempted: true, sent: true, alreadyConfirmed: false, sentVia: 'Demo Relay', email: app.email };
        }
      }

      addLog(db, user.username, user.role, 'STAFF_REVIEW', app.appCode, `${data.decision} ${data.note || ''}`);
      saveDb(db);
      return {
        ok: true,
        appCode: app.appCode,
        status: app.status,
        staffReviewer: app.staffReviewer,
        staffReviewedAt: app.staffReviewedAt,
        updatedAt: app.updatedAt,
        lastApplicantNotifAt: app.lastApplicantNotifAt || '',
        earlyConfirmEmailSentAt: app.earlyConfirmEmailSentAt || '',
        emailNotification,
        earlyConfirmEmailNotification
      };
    }

    if (action === 'pollNotifications') {
      if (!['admin', 'staff', 'staff_committee'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์' };
      const hideLocked = user.role !== 'admin' && isStaffQualifiedLockedDemo();
      const apps = db.applications.filter(a => {
        if (a.status === 'ยกเลิก' || a.status === 'กำลังอัปโหลดเอกสาร') return false;
        if (hideLocked && isQualifiedLockedAppDemo(a)) return false;
        return true;
      });
      const parseSupp = (note) => {
        const re = /\[ผู้สมัครส่งเพิ่มเติมเมื่อ\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}):\s*([^\]]+)\]/g;
        let m, last = null;
        while ((m = re.exec(String(note || ''))) !== null) last = { time: m[1].trim(), detail: m[2].trim() };
        return last;
      };
      let pendingCount = 0;
      let supplementPendingCount = 0;
      const mapped = apps.map(a => {
        const isPending = a.status === 'รอเจ้าหน้าที่ตรวจสอบ';
        const supp = parseSupp(a.staffNote);
        const revAt = String(a.staffReviewedAt || '').trim();
        const isSupplementResubmitted = isPending && !!supp && (!revAt || supp.time >= revAt);
        if (isPending) pendingCount++;
        if (isSupplementResubmitted) supplementPendingCount++;
        const eventType = isSupplementResubmitted ? 'supplement_uploaded' : (isPending ? 'new_application' : 'status_update');
        const eventTime = isSupplementResubmitted ? supp.time : (isPending ? String(a.createdAt || '') : String(a.updatedAt || a.createdAt || ''));
        return {
          appCode: a.appCode, awardName: a.awardName, fullName: a.fullName,
          schoolOrOrg: a.schoolOrOrg, agency: a.agency, status: a.status,
          createdAt: a.createdAt, updatedAt: a.updatedAt || a.createdAt,
          isPending, isSupplementResubmitted, eventType, eventTime,
          eventDetail: isSupplementResubmitted ? supp.detail : ''
        };
      });
      mapped.sort((a, b) => {
        if (a.isPending !== b.isPending) return a.isPending ? -1 : 1;
        return String(b.eventTime || '').localeCompare(String(a.eventTime || ''));
      });
      const recent = mapped.slice(0, 20);
      const latestPending = mapped.find(x => x.isPending) || null;
      const latestAlertKey = latestPending ? `${latestPending.appCode}|${latestPending.eventType}|${latestPending.eventTime}` : '';
      return {
        ok: true, totalCount: apps.length, pendingCount, supplementPendingCount,
        latestAppCode: recent[0]?.appCode || '', latestAlertKey, recent, serverTime: nowStr()
      };
    }

    if (action === 'adminTestTelegram') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      if (!data.telegramBotToken || !data.telegramChatId) return { ok: false, error: 'กรุณากรอก Bot Token และ Chat ID ก่อนทดสอบ' };
      return { ok: true, message: '(โหมด Demo) รูปแบบ Bot Token และ Chat ID พร้อมใช้งานแล้ว — เมื่อเชื่อม Google Apps Script จริง ข้อความจะถูกส่งเข้ากลุ่ม Telegram ทันทีค่ะ' };
    }

    if (action === 'adminTestLineOaBot') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      if (!String(data.lineChannelAccessToken || '').trim()) return { ok: false, error: 'กรุณากรอก LINE Channel Access Token ก่อนทดสอบ' };
      return { ok: true, message: '(โหมด Demo) เชื่อมต่อ LINE OA สำเร็จ! ชื่อบัญชี: วันครูอุบลฯ #71 (@695mmoke)' };
    }

    if (action === 'adminTestBrevoEmail') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      if (!String(data.brevoApiKey || '').trim() || !String(data.brevoSenderEmail || '').trim()) {
        return { ok: false, error: 'กรุณากรอก Brevo API Key และอีเมลผู้ส่งก่อนทดสอบ' };
      }
      return { ok: true, message: '(โหมด Demo) ทดสอบส่งอีเมลผ่าน Brevo API สำเร็จ (ฟรี 300 ฉบับ/วัน ไม่กินโควตา Gmail)' };
    }

    if (action === 'adminSendEarlyConfirmBatch') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      if (String(db.settings.earlyConfirmEmailAutoSend || '').toUpperCase() !== 'TRUE') {
        return { ok: false, paused: true, error: 'ขณะนี้ระงับการส่งอีเมลเชิญตอบรับล่วงหน้าไว้ชั่วคราวตามนโยบาย (เปิดสวิตช์ได้ในแท็บตั้งค่าระบบ)' };
      }
      const earlyList = String(db.settings.earlyConfirmAwardsV2 || 'RT,KN,PC,JR').split(',').map(x => x.trim().toUpperCase()).filter(x => x && x !== 'PS');
      const confSet = new Set(db.confirmations.map(c => c.appCode));
      let sent = 0;
      db.applications.forEach(a => {
        if (earlyList.includes(a.awardCode) && (a.status === 'ผ่านคุณสมบัติ-รอคัดเลือก' || a.status === 'ผ่านการคัดเลือก') && !confSet.has(a.appCode) && !a.earlyConfirmEmailSentAt) {
          a.earlyConfirmEmailSentAt = nowStr() + ' (Demo Brevo)';
          sent++;
        }
      });
      saveDb(db);
      return { ok: true, sentCount: sent, failedCount: 0, remainingCount: 0, errors: [] };
    }

    if (action === 'saveEvaluation') {
      if (!['committee', 'staff_committee', 'admin'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์' };
      if (db.settings.evaluationLocked === 'TRUE' && user.role !== 'admin') {
        return { ok: false, error: 'แอดมินได้ปิดและล็อกรอบการให้คะแนนแล้ว ไม่สามารถบันทึกหรือแก้ไขคะแนนย้อนหลังได้' };
      }
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      const now = nowStr();
      const maxScore = Number(data.maxScore || 100);
      const totalScore = Number(data.totalScore || 0);
      const pct = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(2)) : 0;

      const idx = db.evaluations.findIndex(e => e.appCode === app.appCode && e.committeeUsername === user.username);
      const existing = idx > -1 ? db.evaluations[idx] : null;
      const editReason = String(data.editReason || '').trim();
      if (existing && !editReason) {
        return { ok: false, error: 'กรุณาระบุ "เหตุผลการแก้ไขคะแนน" ทุกครั้ง เพื่อความโปร่งใสและตรวจสอบย้อนหลังได้' };
      }

      const revCount = existing ? (Number(existing.revisionCount || 0) + 1) : 0;
      const ev = {
        evalId: `EV-${app.appCode}-${user.username}`,
        appCode: app.appCode, awardCode: app.awardCode,
        committeeUsername: user.username, committeeName: user.fullName,
        evalMode: data.evalMode || 'detailed',
        scoresJson: JSON.stringify(data.scores || {}),
        domainScoresJson: JSON.stringify(data.domainScores || {}),
        totalScore, maxScore, percentage: pct,
        decision: data.decision, comment: data.comment || '',
        revisionCount: revCount,
        lastEditReason: existing ? editReason : '',
        evaluatedAt: existing ? existing.evaluatedAt : now,
        updatedAt: now
      };

      if (existing) {
        db.evaluations[idx] = ev;
        db.evaluationHistory = db.evaluationHistory || [];
        db.evaluationHistory.push({
          historyId: 'EH-' + Date.now(),
          evalId: ev.evalId, appCode: app.appCode,
          committeeUsername: user.username, committeeName: user.fullName,
          revisionNo: revCount,
          oldTotalScore: existing.totalScore, newTotalScore: totalScore,
          oldDecision: existing.decision, newDecision: data.decision,
          editReason, editedAt: now
        });
      } else {
        db.evaluations.push(ev);
      }

      const appEvs = db.evaluations.filter(e => e.appCode === app.appCode);
      const threshold = Number(db.settings.evalPassThreshold || 95);
      const psFallbackTh = Number(db.settings.psFallbackThreshold || 85);
      const isJR = app.awardCode === 'JR';
      const scored = isJR ? [] : appEvs.filter(e => e.evalMode !== 'passfail');
      const passCount = appEvs.filter(e => e.decision === 'ผ่านเกณฑ์').length;
      const failCount = appEvs.length - passCount;
      const avgScore = scored.length ? Number((scored.reduce((s, x) => s + Number(x.percentage), 0) / scored.length).toFixed(2)) : '';
      const passed = isJR ? (passCount >= failCount && passCount > 0) : (scored.length ? avgScore >= threshold : (passCount >= failCount && passCount > 0));

      app.avgScore = avgScore;
      app.evalCount = appEvs.length;
      app.evalPassCount = passCount;
      app.evalFailCount = failCount;
      app.committeeResult = passed ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
      app.status = passed ? 'ผ่านการคัดเลือก' : 'ไม่ผ่านการคัดเลือก';
      app.psFallbackEligible = (app.awardCode === 'PS' && !passed && avgScore !== '' && avgScore >= psFallbackTh) ? 'TRUE' : 'FALSE';
      app.updatedAt = now;
      addLog(db, user.username, user.role, existing ? 'REVISE_EVALUATION' : 'SAVE_EVALUATION', app.appCode,
        (existing ? `แก้ไขครั้งที่ ${revCount} (${existing.totalScore}->${totalScore}) เหตุผล: ${editReason} | ` : '') + `${totalScore}/${maxScore} | ${data.decision}`);
      saveDb(db);
      return { ok: true, evaluation: ev, summary: { avgScore, evalCount: appEvs.length, committeeResult: app.committeeResult, status: app.status } };
    }

    if (action === 'bulkSaveEvaluations') {
      if (!['committee', 'staff_committee', 'admin'].includes(user.role)) return { ok: false, error: 'ไม่มีสิทธิ์' };
      if (db.settings.evaluationLocked === 'TRUE' && user.role !== 'admin') {
        return { ok: false, error: 'แอดมินได้ปิดและล็อกรอบการให้คะแนนแล้ว' };
      }
      const items = Array.isArray(data.evaluations) ? data.evaluations : [];
      const threshold = Number(db.settings.evalPassThreshold || 95);
      const psFallbackTh = Number(db.settings.psFallbackThreshold || 85);
      const aw = splitScope(user.assignedAwards);
      const pt = splitScope(user.assignedPersonnelTypes);
      const now = nowStr();
      let importedCount = 0;
      const skippedCodes = [];
      const errorRows = [];

      items.forEach((item, idx) => {
        const code = String(item.appCode || '').trim().toUpperCase();
        const app = db.applications.find(a => a.appCode === code);
        if (!app) { errorRows.push({ row: idx + 1, appCode: code, reason: 'ไม่พบรหัสใบสมัครในระบบ' }); return; }
        if (db.evaluations.some(e => e.appCode === code && e.committeeUsername === user.username)) {
          skippedCodes.push(code);
          return;
        }
        if (user.role === 'committee') {
          if (!aw.includes('ALL') && !aw.includes(app.awardCode)) { errorRows.push({ row: idx + 1, appCode: code, reason: 'นอกขอบเขตรางวัลที่ได้รับมอบหมาย' }); return; }
          if (!pt.includes('ALL') && app.personnelType && !pt.includes(app.personnelType)) { errorRows.push({ row: idx + 1, appCode: code, reason: 'นอกขอบเขตประเภทบุคลากร' }); return; }
        }
        const maxScore = Number(item.maxScore || 100);
        const totalScore = Number(item.totalScore || 0);
        if (isNaN(totalScore) || totalScore < 0 || totalScore > maxScore) {
          errorRows.push({ row: idx + 1, appCode: code, reason: `คะแนนไม่ถูกต้อง (${totalScore}/${maxScore})` });
          return;
        }
        const pct = Number(((totalScore / maxScore) * 100).toFixed(2));
        const decision = (item.decision === 'ผ่านเกณฑ์' || item.decision === 'ไม่ผ่านเกณฑ์') ? item.decision : (pct >= threshold ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์');
        db.evaluations.push({
          evalId: `EV-${code}-${user.username}`, appCode: code, awardCode: app.awardCode,
          committeeUsername: user.username, committeeName: user.fullName,
          evalMode: item.evalMode || 'domain',
          scoresJson: JSON.stringify(item.scores || {}),
          domainScoresJson: JSON.stringify(item.domainScores || {}),
          totalScore, maxScore, percentage: pct, decision,
          comment: String(item.comment || '').trim(),
          revisionCount: 0, lastEditReason: '', evaluatedAt: now, updatedAt: now
        });
        importedCount++;

        const appEvs = db.evaluations.filter(e => e.appCode === code);
        const scored = appEvs.filter(e => e.evalMode !== 'passfail');
        const passCount = appEvs.filter(e => e.decision === 'ผ่านเกณฑ์').length;
        const failCount = appEvs.length - passCount;
        const avgScore = scored.length ? Number((scored.reduce((s, x) => s + Number(x.percentage), 0) / scored.length).toFixed(2)) : '';
        const passed = scored.length ? (avgScore >= threshold && passCount >= failCount) : (passCount >= failCount && passCount > 0);
        app.avgScore = avgScore; app.evalCount = appEvs.length; app.evalPassCount = passCount; app.evalFailCount = failCount;
        app.committeeResult = passed ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
        app.status = passed ? 'ผ่านการคัดเลือก' : 'ไม่ผ่านการคัดเลือก';
        app.updatedAt = now;
      });

      if (importedCount > 0) {
        addLog(db, user.username, user.role, 'BULK_SAVE_EVALUATIONS', 'BATCH', `นำเข้าคะแนนชุดใหญ่ ${importedCount} รายการ (ข้ามซ้ำ ${skippedCodes.length})`);
        saveDb(db);
      }
      return { ok: true, importedCount, skippedCount: skippedCodes.length, skippedCodes, errorRows };
    }

    if (action === 'adminTogglePublish') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      if (data.publish && app.status !== 'ผ่านการคัดเลือก') return { ok: false, error: 'อนุมัติขึ้นประกาศผลได้เฉพาะผู้ที่ผ่านการคัดเลือกเท่านั้น' };
      app.published = data.publish ? 'TRUE' : 'FALSE';
      app.publishedAt = data.publish ? nowStr() : '';
      addLog(db, user.username, user.role, data.publish ? 'PUBLISH_WINNER' : 'UNPUBLISH_WINNER', app.appCode, app.fullName);
      saveDb(db);
      return { ok: true };
    }

    if (action === 'adminBulkPublishPassed') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const mode = String(data.mode || 'passed_only').trim().toLowerCase();
      let cnt = 0;
      let promoted = 0;
      let totalApproved = 0;
      const now = nowStr();
      db.applications.forEach(a => {
        if (a.status === 'ยกเลิก') return;
        if (data.awardCode && data.awardCode !== 'ALL' && a.awardCode !== data.awardCode) return;
        if (mode === 'all_active') {
          totalApproved++;
          if (a.status !== 'ผ่านการคัดเลือก') {
            a.status = 'ผ่านการคัดเลือก';
            promoted++;
          }
          a.committeeResult = 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป';
          a.psFallbackEligible = 'FALSE';
          if (a.published !== 'TRUE') {
            a.published = 'TRUE';
            a.publishedAt = now;
            cnt++;
          }
          a.updatedAt = now;
        } else if (a.status === 'ผ่านการคัดเลือก') {
          totalApproved++;
          if (a.published !== 'TRUE') {
            a.published = 'TRUE';
            a.publishedAt = now;
            a.updatedAt = now;
            cnt++;
          }
        }
      });
      addLog(db, user.username, user.role, mode === 'all_active' ? 'BULK_APPROVE_AND_PUBLISH_ALL' : 'BULK_PUBLISH_WINNERS', data.awardCode || 'ALL', `อนุมัติรวม ${totalApproved} ราย (ปรับผ่านใหม่ ${promoted}, ประกาศใหม่ ${cnt})`);
      saveDb(db);
      return { ok: true, mode, totalApproved, newlyPromotedCount: promoted, publishedCount: cnt };
    }

    if (action === 'adminUpdateSettings') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      Object.assign(db.settings, data.settings || {});
      addLog(db, user.username, user.role, 'UPDATE_SETTINGS', 'SETTINGS', JSON.stringify(data.settings));
      saveDb(db);
      return { ok: true, settings: db.settings };
    }

    if (action === 'adminSaveUser') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const uname = String(data.username || '').trim().toLowerCase();
      const idx = db.users.findIndex(u => u.username === uname);
      const canViewConf = data.role === 'admin' || data.canViewConfirmations === true || String(data.canViewConfirmations || '').trim().toUpperCase() === 'TRUE';
      if (idx > -1) {
        const u = db.users[idx];
        u.role = data.role;
        u.fullName = data.fullName;
        u.position = data.position || '';
        u.org = data.org || '';
        u.assignedAwards = data.assignedAwards || 'ALL';
        u.assignedPersonnelTypes = data.assignedPersonnelTypes || 'ALL';
        u.assignedSubjects = data.assignedSubjects || 'ALL';
        u.canViewConfirmations = canViewConf;
        u.active = data.active !== false;
        if (data.password && data.password.length >= 6) u.password = data.password;
      } else {
        if (!data.password || data.password.length < 6) return { ok: false, error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' };
        db.users.push({
          username: uname, password: data.password, role: data.role,
          fullName: data.fullName, position: data.position || '', org: data.org || '',
          assignedAwards: data.assignedAwards || 'ALL',
          assignedPersonnelTypes: data.assignedPersonnelTypes || 'ALL',
          assignedSubjects: data.assignedSubjects || 'ALL',
          canViewConfirmations: canViewConf, active: true
        });
      }
      addLog(db, user.username, user.role, 'SAVE_USER', uname, data.fullName);
      saveDb(db);
      return { ok: true, users: db.users.map(sanitizeUser) };
    }

    if (action === 'adminDeleteUser') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      if (data.username === 'admin' || data.username === user.username) return { ok: false, error: 'ไม่สามารถลบบัญชีนี้ได้' };
      db.users = db.users.filter(u => u.username !== data.username);
      saveDb(db);
      return { ok: true, users: db.users.map(sanitizeUser) };
    }

    if (action === 'adminUpdateApplicationStatus') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const app = db.applications.find(a => a.appCode === data.appCode);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      app.status = data.status;
      if (data.note) app.staffNote = data.note;
      if (app.status !== 'ผ่านการคัดเลือก') { app.published = 'FALSE'; app.publishedAt = ''; }
      saveDb(db);
      return { ok: true };
    }

    if (action === 'adminUpdateConfirmation') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const oldCode = String(data.appCode || '').trim().toUpperCase();
      const newCode = String(data.newAppCode || oldCode).trim().toUpperCase();
      const idx = db.confirmations.findIndex(c => String(c.appCode || '').toUpperCase() === oldCode);
      if (idx === -1) return { ok: false, error: `ไม่พบรายการจองรหัส ${oldCode}` };
      const oldRec = db.confirmations[idx];
      const isTransfer = newCode && newCode !== oldCode;
      let targetApp = null;
      if (isTransfer) {
        targetApp = db.applications.find(a => String(a.appCode || '').toUpperCase() === newCode);
        if (!targetApp) return { ok: false, error: `ไม่พบรหัสใบสมัครปลายทาง ${newCode}` };
        if (targetApp.status === 'ยกเลิก') return { ok: false, error: `ใบสมัครปลายทาง ${newCode} ถูกยกเลิกแล้ว` };
        if (db.confirmations.some(c => String(c.appCode || '').toUpperCase() === newCode)) {
          return { ok: false, error: `รหัสใบสมัครปลายทาง ${newCode} มีรายการจองอยู่แล้ว` };
        }
      }
      const awardCode = targetApp ? targetApp.awardCode : oldRec.awardCode;
      const awardName = targetApp ? targetApp.awardName : oldRec.awardName;
      let att = String(data.attendanceType !== undefined ? data.attendanceType : (oldRec.attendanceType || '')).trim();
      if (isTransfer && (awardCode === 'PS' || awardCode === 'JR') && !att.includes('ด้วยตนเอง')) {
        att = 'ประสงค์เข้ารับรางวัลด้วยตนเอง (งานวันครู ครั้งที่ 71)';
      }
      const isPostal = att.includes('ไปรษณีย์') && (awardCode === 'RT' || awardCode === 'KN');
      const isNom = att.includes('ผู้ที่เสนอชื่อ');
      const wantCert = data.wantCert !== undefined ? !!data.wantCert : String(oldRec.wantCertificate || '').includes('ประสงค์รับ');
      const wantPlaque = data.wantPlaque !== undefined ? !!data.wantPlaque : String(oldRec.wantPlaque || '').includes('ประสงค์รับ');
      const wantPlaqueBox = data.wantPlaqueBox !== undefined ? !!data.wantPlaqueBox : String(oldRec.wantPlaqueBox || '').includes('ประสงค์รับ');
      if (!wantCert && !wantPlaque && !wantPlaqueBox) return { ok: false, error: 'กรุณาเลือกอย่างน้อย 1 รายการ' };
      const cFee = wantCert ? (Number(db.settings.certFeeAmount) || 100) : 0;
      const pFee = wantPlaque ? (Number(db.settings.plaqueFeeAmount) || 1000) : 0;
      const pbFee = wantPlaqueBox ? (Number(db.settings.plaqueBoxFeeAmount) || 1200) : 0;
      const sFee = isPostal ? (Number(db.settings.shippingFeeAmount) || 100) : 0;
      const totalAmount = cFee + pFee + pbFee + sFee;
      const now = nowStr();
      let note = String(data.note !== undefined ? data.note : (oldRec.note || '')).trim();
      if (isTransfer && !note.includes(`โอนย้ายจาก ${oldCode}`)) {
        note = `${note ? note + ' ' : ''}[โอนย้ายจาก ${oldCode} → ${newCode} โดย ${user.username}]`;
      }
      const updated = Object.assign({}, oldRec, {
        confirmId: isTransfer ? `CNF-${newCode}` : oldRec.confirmId,
        appCode: isTransfer ? newCode : oldCode,
        citizenId: targetApp ? window.Utils.normalizeIdentityId(targetApp.citizenId) : oldRec.citizenId,
        awardCode, awardName,
        confirmedFullName: String(data.confirmedFullName ?? oldRec.confirmedFullName).trim(),
        confirmedPosition: String(data.confirmedPosition ?? oldRec.confirmedPosition).trim(),
        confirmedOrg: String(data.confirmedOrg ?? oldRec.confirmedOrg).trim(),
        phone: String(data.phone ?? oldRec.phone).trim(),
        attendanceType: att,
        proxyName: isNom ? String(data.proxyName ?? oldRec.proxyName ?? '').trim() : '',
        proxyPhone: isNom ? String(data.proxyPhone ?? oldRec.proxyPhone ?? '').trim() : '',
        shippingAddress: isPostal ? String(data.shippingAddress ?? oldRec.shippingAddress ?? '').trim() : '',
        shippingPhone: isPostal ? String(data.shippingPhone ?? oldRec.shippingPhone ?? '').trim() : '',
        wantCertificate: wantCert ? `ประสงค์รับเกียรติบัตร (${cFee} บาท)` : 'ไม่รับเกียรติบัตร',
        wantPlaque: wantPlaque ? `ประสงค์รับโล่รางวัล (${pFee.toLocaleString()} บาท)` : 'ไม่รับโล่รางวัล',
        wantPlaqueBox: wantPlaqueBox ? `ประสงค์รับโล่รางวัลพร้อมกล่อง (${pbFee.toLocaleString()} บาท)` : 'ไม่รับโล่รางวัลพร้อมกล่อง',
        payerType: String(data.payerType ?? oldRec.payerType ?? 'ผู้ได้รับรางวัล').trim(),
        certFee: cFee, plaqueFee: pFee, plaqueBoxFee: pbFee, shippingFee: sFee, totalAmount, plaqueAmount: totalAmount,
        note, updatedAt: now
      });
      db.confirmations[idx] = updated;
      addLog(db, user.username, user.role, isTransfer ? 'ADMIN_TRANSFER_CONFIRMATION' : 'ADMIN_EDIT_CONFIRMATION', updated.appCode, `${isTransfer ? `โอนย้ายจาก ${oldCode} -> ${newCode} | ` : ''}${updated.confirmedFullName} รวม ${totalAmount} บาท`);
      saveDb(db);
      return { ok: true, confirmation: updated, transferredFrom: isTransfer ? oldCode : '' };
    }

    if (action === 'adminRemoveConfirmationSlip') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const slipIdx = Number(data.slipIndex);
      const c = db.confirmations.find(x => String(x.appCode || '').toUpperCase() === code);
      if (!c) return { ok: false, error: `ไม่พบรายการจองรหัส ${code}` };
      let slips = [];
      try { slips = c.slipsJson ? JSON.parse(c.slipsJson) : []; } catch (e) { slips = []; }
      if (!slips.length && c.slipUrl) {
        slips = [{ slipNo: 1, url: c.slipUrl, fileName: 'สลิปเดิมในระบบ', payerName: 'สลิปเดิมในระบบ', bankName: '-', transferDate: '', transferTime: '', amount: Number(c.totalAmount || 0), legacy: true }];
      }
      if (isNaN(slipIdx) || slipIdx < 0 || slipIdx >= slips.length) return { ok: false, error: 'ลำดับสลิปไม่ถูกต้อง' };
      const removed = slips.splice(slipIdx, 1)[0];
      slips = slips.map((s, i) => Object.assign({}, s, { slipNo: i + 1 }));
      const slipTotalAmount = slips.reduce((s, x) => s + Number(x.amount || 0), 0);
      const latest = slips.length ? slips[slips.length - 1] : null;
      c.slipUrl = latest ? (latest.url || '') : '';
      c.slipsJson = slips.length ? JSON.stringify(slips) : '';
      c.slipTotalAmount = slipTotalAmount;
      c.slipCount = slips.length;
      c.payerAccountSummary = slips.map(s => `#${s.slipNo} ${s.payerName} (${s.bankName} = ${Number(s.amount || 0).toLocaleString()} บ.)`).join(' | ');
      c.updatedAt = nowStr();
      addLog(db, user.username, user.role, 'ADMIN_REMOVE_SLIP', code, `ลบสลิป #${removed.slipNo || (slipIdx + 1)} (${removed.amount} บ.) | ${data.reason || ''}`);
      saveDb(db);
      return { ok: true, appCode: code, removedSlip: removed, slips, slipTotalAmount, slipCount: slips.length };
    }

    if (action === 'adminUploadConfirmationSlip') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const c = db.confirmations.find(x => String(x.appCode || '').toUpperCase() === code);
      if (!c) return { ok: false, error: `ไม่พบรายการจองรหัส ${code}` };
      const amt = Number(data.slipAmount || 0);
      if (!data.payerName || !data.bankName || !data.transferDate || !data.transferTime || !(amt > 0)) {
        return { ok: false, error: 'กรุณากรอกข้อมูลสลิปให้ครบถ้วน' };
      }
      let slips = [];
      try { if (c.slipsJson) slips = JSON.parse(c.slipsJson); } catch (e) {}
      if (!Array.isArray(slips)) slips = [];
      const newSlip = {
        slipNo: slips.length + 1,
        url: '#demo-admin-slip-' + Date.now(),
        fileName: data.fileName || 'admin_slip.jpg',
        payerName: String(data.payerName).trim(),
        bankName: String(data.bankName).trim(),
        transferDate: String(data.transferDate).trim(),
        transferTime: String(data.transferTime).trim(),
        amount: amt,
        note: String(data.slipNote || 'แอดมินแนบสลิปแทนผู้สมัคร').trim(),
        uploadedAt: nowStr(),
        uploadedBy: user.username,
        legacy: false
      };
      slips.push(newSlip);
      const slipTotalAmount = slips.reduce((s, x) => s + Number(x.amount || 0), 0);
      c.slipUrl = newSlip.url;
      c.slipsJson = JSON.stringify(slips);
      c.slipTotalAmount = slipTotalAmount;
      c.slipCount = slips.length;
      c.payerAccountSummary = slips.map(s => `#${s.slipNo} ${s.payerName} (${s.bankName} = ${Number(s.amount || 0).toLocaleString()} บ.)`).join(' | ');
      c.updatedAt = nowStr();
      addLog(db, user.username, user.role, 'ADMIN_UPLOAD_SLIP', code, `แอดมินแนบสลิป #${newSlip.slipNo} (${amt} บ.)`);
      saveDb(db);
      return { ok: true, appCode: code, slip: newSlip, slips, slipTotalAmount, slipCount: slips.length, payerAccountSummary: c.payerAccountSummary };
    }

    if (action === 'adminUpdateConfirmationSlipAmount') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const slipIdx = Number(data.slipIndex);
      const newAmt = Number(String(data.amount || '').replace(/,/g, '').trim());
      const c = db.confirmations.find(x => String(x.appCode || '').toUpperCase() === code);
      if (!c) return { ok: false, error: `ไม่พบรายการจองรหัส ${code}` };
      let slips = [];
      try { if (c.slipsJson) slips = JSON.parse(c.slipsJson); } catch (e) {}
      if (!Array.isArray(slips) || slipIdx < 0 || slipIdx >= slips.length) return { ok: false, error: 'ลำดับสลิปไม่ถูกต้อง' };
      if (!(newAmt > 0)) return { ok: false, error: 'กรุณาระบุยอดเงินที่ถูกต้อง' };
      slips[slipIdx].amount = Math.round(newAmt * 100) / 100;
      slips[slipIdx].legacy = false;
      const slipTotalAmount = slips.reduce((s, x) => s + Number(x.amount || 0), 0);
      c.slipsJson = JSON.stringify(slips);
      c.slipTotalAmount = slipTotalAmount;
      c.slipCount = slips.length;
      c.payerAccountSummary = slips.map(s => `#${s.slipNo} ${s.payerName} (${s.bankName} = ${Number(s.amount || 0).toLocaleString()} บ.)`).join(' | ');
      c.updatedAt = nowStr();
      addLog(db, user.username, user.role, 'ADMIN_EDIT_SLIP_AMOUNT', code, `แก้ยอดสลิป #${slipIdx + 1} เป็น ${newAmt} บ.`);
      saveDb(db);
      return { ok: true, appCode: code, slips, slipTotalAmount, slipCount: slips.length, payerAccountSummary: c.payerAccountSummary };
    }

    if (action === 'adminSendPsIncompleteConfirmEmail') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const targetCode = String(data.appCode || '').trim().toUpperCase();
      const targets = db.confirmations.filter(c => {
        const aw = String(c.awardCode || '').toUpperCase();
        const hasP = String(c.wantPlaque || '').includes('ประสงค์รับ') || Number(c.plaqueFee || 0) > 0;
        const hasPB = String(c.wantPlaqueBox || '').includes('ประสงค์รับ') || Number(c.plaqueBoxFee || 0) > 0;
        if (targetCode === 'ALL_PS_CERT_ONLY') return aw === 'PS' && !hasP && !hasPB;
        return String(c.appCode || '').toUpperCase() === targetCode;
      });
      if (!targets.length) return { ok: false, error: 'ไม่พบรายการเพชรเสมาที่จองเฉพาะเกียรติบัตร' };
      const now = nowStr();
      const sentDetails = targets.map(c => {
        const stamp = `[แจ้งอีเมลตอบรับเพชรเสมาไม่สมบูรณ์แล้ว ${now}]`;
        c.note = c.note ? `${c.note} | ${stamp}` : stamp;
        c.updatedAt = now;
        return `${c.appCode} → demo@ubnpeo.go.th (Demo Relay)`;
      });
      addLog(db, user.username, user.role, 'ADMIN_SEND_PS_INCOMPLETE_EMAIL', targetCode, `ส่งอีเมลแจ้งเพชรเสมาตอบรับไม่สมบูรณ์ ${targets.length} ราย (Demo)`);
      saveDb(db);
      return { ok: true, sentCount: targets.length, totalTargets: targets.length, sentDetails, failedList: [] };
    }

    if (action === 'adminSendSlipMismatchEmail') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const singleCode = String(data.appCode || '').trim().toUpperCase();
      const rawCodes = Array.isArray(data.appCodes) ? data.appCodes.map(x => String(x || '').trim().toUpperCase()).filter(Boolean) : [];
      const mode = String(data.mode || '').trim().toLowerCase();
      const codeSet = new Set([singleCode, ...rawCodes].filter(Boolean));
      const targets = db.confirmations.filter(c => {
        const code = String(c.appCode || '').toUpperCase();
        if (codeSet.size && !codeSet.has(code)) return false;
        const booked = Number(c.totalAmount || c.plaqueAmount || 0);
        let slips = [];
        try { slips = c.slipsJson ? JSON.parse(c.slipsJson) : []; } catch (e) { slips = []; }
        const slipSum = slips.length ? slips.reduce((s, x) => s + Number(x.amount || 0), 0) : Number(c.slipTotalAmount || 0);
        const diff = Math.round((slipSum - booked) * 100) / 100;
        if (booked <= 0 || Math.abs(diff) < 0.01) return false;
        if (!codeSet.size) {
          if (mode === 'short' && diff >= 0) return false;
          if (mode === 'over' && diff <= 0) return false;
        }
        return true;
      });
      if (!targets.length) return { ok: false, error: 'ไม่พบรายการที่มียอดโอนขาดหรือโอนเกินตามเงื่อนไขที่เลือก' };
      const now = nowStr();
      const sentDetails = targets.map(c => {
        const booked = Number(c.totalAmount || c.plaqueAmount || 0);
        let slips = [];
        try { slips = c.slipsJson ? JSON.parse(c.slipsJson) : []; } catch (e) { slips = []; }
        const slipSum = slips.length ? slips.reduce((s, x) => s + Number(x.amount || 0), 0) : Number(c.slipTotalAmount || 0);
        const diff = Math.round((slipSum - booked) * 100) / 100;
        const label = diff < 0 ? `โอนขาด -${Math.abs(diff).toLocaleString()} บ.` : `โอนเกิน +${diff.toLocaleString()} บ.`;
        const stamp = `[แจ้งอีเมล${label} แล้ว ${now}]`;
        c.note = c.note ? `${c.note} | ${stamp}` : stamp;
        c.updatedAt = now;
        return `${c.appCode} → demo@ubnpeo.go.th (${label})`;
      });
      addLog(db, user.username, user.role, 'ADMIN_SEND_SLIP_MISMATCH_EMAIL', singleCode || mode || 'BATCH', `ส่งอีเมลแจ้งโอนขาด/เกิน ${targets.length} ราย (Demo)`);
      saveDb(db);
      return { ok: true, sentCount: targets.length, totalTargets: targets.length, sentDetails, failedList: [] };
    }

    if (action === 'adminDeleteConfirmation') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const reason = String(data.reason || '').trim();
      if (!reason) return { ok: false, error: 'กรุณาระบุเหตุผลในการลบรายการจอง' };
      const idx = db.confirmations.findIndex(x => String(x.appCode || '').toUpperCase() === code);
      if (idx === -1) return { ok: false, error: `ไม่พบรายการจองรหัส ${code}` };
      const removed = db.confirmations.splice(idx, 1)[0];
      addLog(db, user.username, user.role, 'ADMIN_DELETE_CONFIRMATION', code, `ลบรายการจองของ ${removed.confirmedFullName} (${reason})`);
      saveDb(db);
      return { ok: true, deletedAppCode: code };
    }

    if (action === 'adminGetEmailQueueStatus') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const evaluated = db.applications.filter(a => a.status === 'ผ่านการคัดเลือก' || a.status === 'ไม่ผ่านการคัดเลือก');
      let priorityPending = 0, prioritySent = 0, passedPending = 0, fallbackPending = 0, otherPending = 0, otherSent = 0;
      evaluated.forEach(a => {
        const isPassed = a.status === 'ผ่านการคัดเลือก' && a.published === 'TRUE';
        const isFallback = a.status === 'ไม่ผ่านการคัดเลือก' && a.awardCode === 'PS' && a.psFallbackEligible === 'TRUE';
        if (isPassed || isFallback) {
          if (a.resultEmailSentAt) prioritySent++;
          else { priorityPending++; if (isPassed) passedPending++; if (isFallback) fallbackPending++; }
        } else {
          if (a.resultEmailSentAt) otherSent++; else otherPending++;
        }
      });
      return { ok: true, remainingDailyQuota: 95, autoQueueActive: db.settings.resultEmailAutoQueue === 'TRUE', stats: { priorityPending, prioritySent, passedPending, fallbackPending, otherPending, otherSent, noEmailCount: 0 } };
    }

    if (action === 'adminSendResultEmailBatch') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const now = nowStr();
      let sent = 0;
      db.applications.forEach(a => {
        if (a.resultEmailSentAt) return;
        const isPassed = a.status === 'ผ่านการคัดเลือก' && a.published === 'TRUE';
        const isFallback = a.status === 'ไม่ผ่านการคัดเลือก' && a.awardCode === 'PS' && a.psFallbackEligible === 'TRUE';
        if ((data.scope === 'all_evaluated' && (a.status === 'ผ่านการคัดเลือก' || a.status === 'ไม่ผ่านการคัดเลือก')) || isPassed || isFallback) {
          a.resultEmailSentAt = now;
          a.resultEmailStatus = 'ส่งแล้ว (Demo)';
          sent++;
        }
      });
      saveDb(db);
      return { ok: true, sentCount: sent, failedCount: 0, remainingInQueue: 0, remainingDailyQuota: Math.max(0, 95 - sent) };
    }

    if (action === 'adminToggleAutoEmailQueue') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      db.settings.resultEmailAutoQueue = data.enable ? 'TRUE' : 'FALSE';
      saveDb(db);
      return { ok: true, autoQueueActive: !!data.enable };
    }

    if (action === 'adminRecalculateAllEvaluations') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const th = Number(db.settings.evalPassThreshold || 95);
      const fbTh = Number(db.settings.psFallbackThreshold || 85);
      let cnt = 0;
      db.applications.forEach(a => {
        const evs = db.evaluations.filter(e => e.appCode === a.appCode);
        if (!evs.length || (a.originalAwardCode === 'PS' && a.awardCode === 'RT')) return;
        const isJR = a.awardCode === 'JR';
        const passC = evs.filter(e => e.decision === 'ผ่านเกณฑ์').length;
        const failC = evs.length - passC;
        const scored = isJR ? [] : evs.filter(e => e.evalMode !== 'passfail');
        const avg = scored.length ? Number((scored.reduce((s, x) => s + Number(x.percentage), 0) / scored.length).toFixed(2)) : '';
        const passed = isJR ? (passC >= failC && passC > 0) : (scored.length ? avg >= th : passC >= failC);
        a.avgScore = avg; a.evalPassCount = passC; a.evalFailCount = failC;
        a.committeeResult = passed ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์';
        a.status = passed ? 'ผ่านการคัดเลือก' : 'ไม่ผ่านการคัดเลือก';
        a.psFallbackEligible = (a.awardCode === 'PS' && !passed && avg !== '' && avg >= fbTh) ? 'TRUE' : 'FALSE';
        cnt++;
      });
      saveDb(db);
      return { ok: true, updatedCount: cnt };
    }

    if (action === 'adminTestEmailRelays') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const urls = Array.isArray(data.relayUrls) ? data.relayUrls : [db.settings.emailRelayUrl1, db.settings.emailRelayUrl2, db.settings.emailRelayUrl3, db.settings.emailRelayUrl4];
      const hints = ['ubonpeo.moe@gmail.com', 'khanittha.harasan@gmail.com', 'kumwahn.khanittha@gmail.com', 'kumwahnharasan3@gmail.com'];
      let totalBackup = 0;
      const relays = hints.map((h, idx) => {
        const u = String(urls[idx] || '').trim();
        if (!u) return { slot: idx + 1, hintEmail: h, configured: false, ok: false, remainingQuota: 0, status: 'ยังไม่วางลิงก์' };
        totalBackup += 100;
        return { slot: idx + 1, hintEmail: h, configured: true, ok: true, senderEmail: h, remainingQuota: 100, status: 'พร้อมใช้งาน (เหลือ 100 ฉบับ — Demo)' };
      });
      return { ok: true, primaryRemainingQuota: 100, totalBackupQuota: totalBackup, totalCombinedQuota: 100 + totalBackup, relays };
    }

    if (action === 'adminSendSupplementExtensionEmailBatch') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const limit = Math.min(120, Math.max(1, Number(data.batchLimit || 50)));
      const force = !!data.forceResend;
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      let sentCount = 0, skippedNoEmail = 0, remainingPending = 0, totalSupplementApps = 0, alreadySentBefore = 0;
      const sentList = [];
      const now = nowStr();
      db.applications.forEach(a => {
        if (a.status !== 'ขอเอกสารเพิ่มเติม') return;
        totalSupplementApps++;
        if (a.extSuppNotifSentAt && !force) { alreadySentBefore++; return; }
        if (!emailRe.test(String(a.email || '').trim())) { skippedNoEmail++; return; }
        if (sentCount >= limit) { remainingPending++; return; }
        a.extSuppNotifSentAt = `${now} (Demo Relay)`;
        sentCount++;
        sentList.push({ appCode: a.appCode, fullName: a.fullName, email: a.email, sentVia: 'Demo Relay' });
      });
      if (sentCount) addLog(db, user.username, 'admin', 'SEND_EXT_SUPP_EMAIL_BATCH', 'BATCH', `ส่งแจ้งขยายเวลาขอเอกสารเพิ่มเติม ${sentCount} ราย (Demo)`);
      saveDb(db);
      return { ok: true, sentCount, failedCount: 0, skippedNoEmail, alreadySentBefore, remainingPending, totalSupplementApps, sentList, failedList: [] };
    }

    if (action === 'adminResolveNameCorrection') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const code = String(data.appCode || '').trim().toUpperCase();
      const decision = String(data.decision || '').trim().toLowerCase();
      const app = db.applications.find(a => a.appCode === code);
      if (!app) return { ok: false, error: 'ไม่พบใบสมัคร' };
      let req = null;
      try { req = app.nameCorrectionJson ? JSON.parse(app.nameCorrectionJson) : null; } catch (e) {}
      if (!req) return { ok: false, error: 'ไม่พบคำขอแก้ไขชื่อ' };
      const now = nowStr();
      const prevStatus = String(req.status || 'pending').toLowerCase();
      const wasApproved = prevStatus === 'approved';
      const effectiveStatus = decision === 'notify'
        ? (prevStatus === 'approved' ? 'approved' : 'rejected')
        : (decision === 'approve' ? 'approved' : 'rejected');
      const wantSendEmail = data.sendEmail === true || decision === 'notify';
      const finalAdminNote = (decision === 'notify' && !data.adminNote) ? String(req.adminNote || '').trim() : String(data.adminNote || '').trim();
      const resolved = Object.assign({}, req, {
        status: effectiveStatus,
        resolvedBy: user.fullName,
        resolvedAt: now,
        adminNote: finalAdminNote
      });
      if (wantSendEmail) {
        resolved.emailNotifiedAt = now;
        resolved.emailNotifiedTo = app.email || 'demo@ubnpeo.go.th';
      }
      app.nameCorrectionJson = JSON.stringify(resolved);
      let confirmationSynced = false;
      let revertedToOld = false;
      if (decision === 'approve') {
        app.prefix = req.requestedPrefix;
        app.firstName = req.requestedFirstName;
        app.lastName = req.requestedLastName;
        app.fullName = req.requestedFullName;
        if (req.requestedPersonnelType) app.personnelType = req.requestedPersonnelType;
        if (req.requestedSubCategory !== undefined && req.requestedSubCategory !== '') app.subCategory = req.requestedSubCategory;
        const conf = db.confirmations.find(c => c.appCode === code);
        if (conf) { conf.confirmedFullName = req.requestedFullName; conf.updatedAt = now; confirmationSynced = true; }
      } else if (decision === 'reject' && wasApproved) {
        if (req.oldPrefix) app.prefix = req.oldPrefix;
        if (req.oldFirstName) app.firstName = req.oldFirstName;
        if (req.oldLastName) app.lastName = req.oldLastName;
        if (req.oldFullName) app.fullName = req.oldFullName;
        if (req.oldPersonnelType) app.personnelType = req.oldPersonnelType;
        if (req.oldSubCategory !== undefined) app.subCategory = req.oldSubCategory;
        revertedToOld = true;
        const conf = db.confirmations.find(c => c.appCode === code);
        if (conf && req.oldFullName) { conf.confirmedFullName = req.oldFullName; conf.updatedAt = now; confirmationSynced = true; }
      }
      app.updatedAt = now;
      addLog(db, user.username, 'admin', decision === 'approve' ? 'APPROVE_NAME_CORRECTION' : (revertedToOld ? 'REVERT_REJECT_NAME_CORRECTION' : 'REJECT_NAME_CORRECTION'), code, `${req.oldFullName} -> ${req.requestedFullName}`);
      saveDb(db);
      return { ok: true, appCode: code, decision: effectiveStatus, revertedToOld, fullName: app.fullName, confirmationSynced, emailSent: wantSendEmail, emailTo: resolved.emailNotifiedTo || '', nameCorrection: resolved };
    }

    if (action === 'adminAddBackofficeApplicant') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      const awardCode = String(data.awardCode || 'KN').trim().toUpperCase();
      const awInfo = window.AWARD_DATA.getAwardByCode(awardCode);
      const prefix = String(data.prefix || '').trim();
      const firstName = String(data.firstName || '').trim();
      const lastName = String(data.lastName || '').trim();
      if (!prefix || !firstName || !lastName) return { ok: false, error: 'กรุณากรอกคำนำหน้า ชื่อ และนามสกุลให้ครบถ้วน' };
      const fullName = `${prefix}${firstName} ${lastName}`.replace(/\s+/g, ' ').trim();
      const dup = db.applications.find(a => a.status !== 'ยกเลิก' && a.awardCode === awardCode && String(a.fullName || '').replace(/\s+/g, '') === fullName.replace(/\s+/g, ''));
      if (dup) return { ok: false, error: `พบรายชื่อ “${fullName}” ใน${awInfo.name} อยู่แล้ว (${dup.appCode})` };
      let maxSeq = 0;
      const reSeq = new RegExp(`^UBN69-${awardCode}-(\\d+)$`, 'i');
      db.applications.forEach(a => { const m = reSeq.exec(String(a.appCode || '')); if (m) maxSeq = Math.max(maxSeq, Number(m[1])); });
      const appCode = `UBN69-${awardCode}-${String(maxSeq + 1).padStart(4, '0')}`;
      const now = nowStr();
      const rawCid = window.Utils.normalizeIdentityId(data.citizenId || '');
      const publishNow = data.publishNow !== false;
      db.applications.push({
        appCode, awardCode, awardName: awInfo.name, submissionType: awInfo.submissionType || 'self',
        personnelType: String(data.personnelType || 'ประเภทบุคลากร').trim(),
        subCategory: String(data.subCategory || '').trim(),
        citizenId: rawCid || ('BO' + appCode.replace(/[^A-Z0-9]/g, '')),
        prefix, firstName, lastName, fullName,
        position: String(data.position || '').trim(), academicRank: '',
        schoolOrOrg: String(data.schoolOrOrg || '').trim(),
        agency: String(data.agency || 'สำนักงานศึกษาธิการจังหวัดอุบลราชธานี').trim(),
        phone: window.Utils.normalizeIdentityId(data.phone || ''), email: String(data.email || '').trim(),
        serviceYears: 0, serviceMonths: 0, serviceDays: 0, serviceText: '-',
        status: 'ผ่านการคัดเลือก', committeeResult: 'ผ่านเกณฑ์ประเมิน 95 คะแนนขึ้นไป',
        avgScore: '', evalCount: 0, evalPassCount: 0, evalFailCount: 0, psFallbackEligible: 'FALSE',
        published: publishNow ? 'TRUE' : 'FALSE', publishedAt: publishNow ? now : '',
        staffNote: String(data.note || 'เพิ่มรายชื่อกรณีพิเศษจากหลังบ้าน').trim(),
        createdAt: now, updatedAt: now
      });
      addLog(db, user.username, 'admin', 'ADMIN_ADD_BACKOFFICE_APP', appCode, fullName);
      saveDb(db);
      return { ok: true, appCode, fullName, awardCode, awardName: awInfo.name, published: publishNow ? 'TRUE' : 'FALSE' };
    }

    if (action === 'submitObjection') {
      const targetCode = String(data.targetAppCode || '').trim().toUpperCase();
      const target = db.applications.find(a => a.appCode === targetCode);
      if (!target) return { ok: false, error: 'ไม่พบรหัสใบสมัครผู้ถูกคัดค้านในระบบ' };
      const reason = String(data.reason || '').trim();
      const objName = String(data.objectorName || '').trim();
      const objPhone = window.Utils.normalizeIdentityId(data.objectorPhone || '');
      const evs = Array.isArray(data.evidenceFiles) ? data.evidenceFiles.slice(0, 3) : [];
      if (!data.category) return { ok: false, error: 'กรุณาเลือกประเด็นการคัดค้าน' };
      if (reason.length < 15) return { ok: false, error: 'กรุณาระบุเหตุผลการคัดค้านอย่างน้อย 15 ตัวอักษร' };
      if (!objName || objPhone.length < 9) return { ok: false, error: 'กรุณาระบุชื่อ–นามสกุล และเบอร์โทรศัพท์ผู้ยื่นคัดค้าน (ไม่รับบัตรสนเท่ห์)' };
      if (!data.certifyTruth) return { ok: false, error: 'กรุณาติ๊กยืนยันคำรับรองความจริง' };
      if (!evs.length) return { ok: false, error: 'กรุณาแนบพยานหลักฐานอย่างน้อย 1 ไฟล์' };
      db.objections = db.objections || [];
      const objectionId = 'OBJ69-' + String(db.objections.length + 1).padStart(4, '0');
      const now = nowStr();
      db.objections.push({
        objectionId, submittedAt: now,
        targetAppCode: targetCode, targetFullName: target.fullName, targetAwardName: target.awardName, targetOrg: target.schoolOrOrg || '',
        category: String(data.category || ''), reason,
        objectorName: objName, objectorPosition: String(data.objectorPosition || ''), objectorOrg: String(data.objectorOrg || ''),
        objectorPhone: objPhone, objectorEmail: String(data.objectorEmail || ''),
        evidence1Name: evs[0]?.fileName || '', evidence1Url: evs[0] ? '#demo-evidence-1' : '',
        evidence2Name: evs[1]?.fileName || '', evidence2Url: evs[1] ? '#demo-evidence-2' : '',
        evidence3Name: evs[2]?.fileName || '', evidence3Url: evs[2] ? '#demo-evidence-3' : '',
        status: 'รอตรวจสอบ', adminNote: '', resolvedBy: '', resolvedAt: ''
      });
      addLog(db, objName, 'public', 'SUBMIT_OBJECTION', targetCode, `${objectionId} | ${data.category}`);
      saveDb(db);
      return { ok: true, objectionId, submittedAt: now, evidenceCount: evs.length };
    }

    if (action === 'adminResolveObjection') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      db.objections = db.objections || [];
      const item = db.objections.find(o => o.objectionId === String(data.objectionId || '').trim().toUpperCase());
      if (!item) return { ok: false, error: 'ไม่พบคำร้องคัดค้าน' };
      item.status = String(data.status || 'รอตรวจสอบ');
      item.adminNote = String(data.adminNote || '').trim();
      item.resolvedBy = user.fullName;
      item.resolvedAt = nowStr();
      addLog(db, user.username, 'admin', 'RESOLVE_OBJECTION', item.objectionId, item.status);
      saveDb(db);
      return { ok: true, objectionId: item.objectionId, status: item.status, resolvedBy: item.resolvedBy, resolvedAt: item.resolvedAt };
    }

    if (action === 'adminGetAuditLogs') {
      if (user.role !== 'admin') return { ok: false, error: 'เฉพาะแอดมินเท่านั้น' };
      return { ok: true, logs: db.auditLogs.slice().reverse() };
    }

    return { ok: false, error: 'Unknown action: ' + action };
  }

  async function call(action, payload = {}, method = 'POST') {
    if (isDemoMode()) return demoCall(action, payload);
    return liveCall(action, payload, method);
  }

  return {
    isDemoMode,
    getToken,
    getStoredUser,
    setSession,
    resetDemoDb,
    call
  };
})();
