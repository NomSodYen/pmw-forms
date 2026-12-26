/* PMW forms: shared helpers, backend client, and print renderers. */
const PMW = (() => {
  const COMPANY = 'ห้างหุ้นส่วนจำกัด  ประพันธ์ เมทั่ล เวิร์ค';
  const COMPANY_CAR = 'ห้างหุ้นส่วนจำกัด ประพันธ์ เมทั่ล เวิร์ค';
  const MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
  const has = v => String(v ?? '').trim() !== '';
  const money = v => has(v) ? num(v).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '';
  const moneyIf = n => n ? money(n) : '';
  // ผู้ขอเบิก column is narrow: first name only (drop title and surname). "นาง"/"คุณ" need a space after them
  // so names such as นางนวล or คุณากร are not cut.
  const firstName = n => String(n ?? '').trim()
    .replace(/^(นางสาว|น\.\s?ส\.|นาย)\s*/, '').replace(/^(นาง|คุณ)\s+/, '').split(/\s+/)[0];
  const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const parts = iso => { const [y, m, d] = String(iso || '').split('-').map(Number); return y ? {d, m, y, be: y + 543} : null; };
  const dateShort = iso => { const p = parts(iso); return p ? `${String(p.d).padStart(2,'0')}/${String(p.m).padStart(2,'0')}/${String(p.be).slice(-2)}` : ''; };
  // วว/ดด/ปปปป (พ.ศ.) <-> ISO yyyy-mm-dd
  const thInput = iso => { const p = parts(iso); return p ? `${String(p.d).padStart(2,'0')}/${String(p.m).padStart(2,'0')}/${p.be}` : ''; };
  function parseTh(s) {
    const m = String(s || '').trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/);
    if (!m) return '';
    let d = +m[1], mo = +m[2], y = +m[3];
    if (m[3].length === 2) y += 2500;          // 69 -> 2569
    if (y >= 2400) y -= 543;                   // พ.ศ. -> ค.ศ.
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }
  // the slash appears by itself after the day and the month (typing "/" yourself also works)
  function dateMask(el) {
    el.addEventListener('input', e => {
      if (e.inputType && e.inputType.startsWith('delete')) return;
      let v = el.value.replace(/[.\-]/g, '/').replace(/[^\d\/]/g, '').replace(/\/{2,}/g, '/');
      if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) v += '/';
      el.value = v.slice(0, 10);
    });
  }
  const monthKey = iso => String(iso || '').slice(0, 7);
  const monthLabel = key => { const p = parts(key + '-01'); return p ? `${MONTHS[p.m - 1]} ${p.be}` : ''; };

  /* ---------- running number of a cash withdrawal (same rules as Code.gs) ---------- */
  // 'M0012', '12', '0012' and '๐๐๑๒' are the same number; '' = not a number from 1 to 999999.
  // Shown and printed with an M in front; sent to and kept in the sheet as bare digits (0012). ท = the M key on a Thai keyboard.
  const unq = v => String(v ?? '').replace(/^'/, '').trim();
  const normNo = v => {
    const s = unq(v).replace(/^[mท]\s*-?\s*/i, '').replace(/[๐-๙]/g, c => c.charCodeAt(0) - 0x0E50);
    return /^\d{1,12}$/.test(s) && +s >= 1 && +s <= 999999 ? String(+s) : '';
  };
  const rawNo = v => { const s = normNo(v); return s ? s.padStart(4, '0') : ''; };
  const padNo = v => { const s = rawNo(v); return s && 'M' + s; };
  const advOf = v => rawNo(v) || unq(v).slice(0, 20);
  const KEYS = ['oil', 'toll', 'food', 'other'];
  const r2 = n => Math.round(n * 100) / 100;
  const paidOf = r => r2(KEYS.reduce((a, k) => a + num(r[k]), 0));
  const advanceOf = rep => r2((rep.rows || []).reduce((a, x) => a + num(x && x.advance), 0));

  function bahtText(amount) {
    const D = ['ศูนย์','หนึ่ง','สอง','สาม','สี่','ห้า','หก','เจ็ด','แปด','เก้า'], P = ['','สิบ','ร้อย','พัน','หมื่น','แสน'];
    const read = s => {
      s = s.replace(/^0+/, ''); if (!s) return '';
      if (s.length > 6) return read(s.slice(0, -6)) + 'ล้าน' + read(s.slice(-6));
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const v = +s[i], pos = s.length - i - 1; if (!v) continue;
        if (pos === 1 && v === 1) out += 'สิบ';
        else if (pos === 1 && v === 2) out += 'ยี่สิบ';
        else if (pos === 0 && v === 1 && s.length > 1) out += 'เอ็ด';
        else out += D[v] + P[pos];
      }
      return out;
    };
    const [b, st] = (Math.round(num(amount) * 100) / 100).toFixed(2).split('.');
    const bt = read(b), stt = read(st);
    if (!bt && !stt) return 'ศูนย์บาทถ้วน';
    return (bt ? bt + 'บาท' : '') + (stt ? stt + 'สตางค์' : 'ถ้วน');
  }

  /* ---------- backend: Apps Script web app, or a local mock when no URL is set ---------- */
  const cfg = window.PMW_CONFIG || {};
  const mockLoad = () => ({cash: [], car: [], noIssued: 0, ...JSON.parse(localStorage.getItem('pmw_mock') || '{}')});
  const mockSave = db => localStorage.setItem('pmw_mock', JSON.stringify(db));
  if (!cfg.API_URL) document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.className = 'screen';
    b.style.cssText = 'background:#ffe08a;color:#5a4300;padding:8px 12px;text-align:center;font-size:14px';
    b.textContent = 'โหมดทดสอบ: ยังไม่ได้เชื่อม Google Sheet ข้อมูลที่กรอกเก็บไว้ในเครื่องนี้เท่านั้น';
    document.body.prepend(b);
  });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // the same cleaning, answers and refusals as Code.gs, so that what works in test mode works for real
  const COLS = {
    cash: ['id', 'created', 'date', 'item', 'oil', 'toll', 'food', 'other', 'name', 'printed', 'no', 'voidedAt', 'spent'],
    car: ['id', 'created', 'date', 'plate', 'rows', 'staff', 'timeOut', 'timeBack', 'driver', 'requester', 'name', 'printed', 'cashPrinted', 'advNo']};
  const txt = v => String(v ?? '').slice(0, 300);
  const amt = v => { const t = txt(v).replace(/,/g, ''); return /^\d{0,9}(\.\d{1,2})?$/.test(t) ? t : ''; };
  function dataOf(kind, r) {
    if (kind === 'cash') return {date: txt(r.date), item: txt(r.item), oil: amt(r.oil), toll: amt(r.toll), food: amt(r.food), other: amt(r.other), name: txt(r.name)};
    if (kind === 'car') return {date: txt(r.date), plate: txt(r.plate),
      rows: (Array.isArray(r.rows) ? r.rows : []).slice(0, 4).map(x => ({place: txt(x.place), advance: amt(x.advance), oil: amt(x.oil), toll: amt(x.toll), food: amt(x.food), other: amt(x.other)})),
      staff: txt(r.staff), timeOut: txt(r.timeOut), timeBack: txt(r.timeBack), driver: txt(r.driver), requester: txt(r.requester), name: txt(r.name)};
    return null;
  }
  function mockApi(b) {
    const db = mockLoad(), no0 = error => ({ok: false, error}), BAD_NO = 'เลขที่ต้องเป็นตัวเลข 1 ถึง 999999', NOT_FOUND = 'ไม่พบรายการนี้ (อาจถูกลบไปแล้ว)';
    const usedNo = no => ({ok: false, code: 'dup', error: `เลขที่ ${rawNo(no)} ถูกใช้แล้ว ใช้ซ้ำไม่ได้`});
    const add = (kind, data, extra) => {
      const rec = {}; COLS[kind].forEach(c => rec[c] = '');
      Object.assign(rec, data, extra, {id: uid(), created: new Date().toISOString()});
      db[kind].push(rec); return rec.id;
    };
    const done = res => { mockSave(db); return res; };
    const unprint = v => {
      const n = normNo(v); if (!n) return;
      db.cash.forEach(r => { if (normNo(r.no) === n) r.printed = ''; });
      db.car.forEach(r => { if (normNo(r.advNo) === n) r.cashPrinted = ''; });
    };
    const r = b.record || {}, cashNo = n => db.cash.filter(x => normNo(x.no) === n);
    // test mode has no office password, but the public form key must still not open an office action
    const isPublic = !!cfg.SUBMIT_KEY && b.key === cfg.SUBMIT_KEY;

    if (b.action === 'submit') {
      if (b.kind === 'cash' && isPublic) return no0('รหัสออฟฟิศไม่ถูกต้อง');
      const data = dataOf(b.kind, r); if (!data) return no0('bad kind');
      if (b.kind === 'car') return done({ok: true, id: add('car', data, {advNo: advOf(r.advNo)})});
      if (!unq(r.no)) return done({ok: true, id: add('cash', data, {})});
      const no = normNo(r.no); if (!no) return no0(BAD_NO);
      if (cashNo(no).length) return usedNo(no);
      return done({ok: true, id: add('cash', data, {no: rawNo(no)}), no: rawNo(no)});
    }
    if (b.action === 'checkAdvance') {
      const no = normNo(b.no), hit = no && cashNo(no).find(x => !x.voidedAt);
      if (!hit) return {ok: true, found: false, match: false};
      const sent = db.car.filter(x => normNo(x.advNo) === no).reduce((a, x) => a + advanceOf(x), 0);
      return {ok: true, found: true, match: Math.abs(paidOf(hit) - sent - num(b.advance)) < 0.005};
    }
    if (isPublic) return no0('รหัสออฟฟิศไม่ถูกต้อง');
    if (b.action === 'list') {
      const res = {ok: true, noIssued: db.noIssued};
      ['cash', 'car'].forEach(k => res[k] = db[k].map(x => { const o = {}; COLS[k].forEach(c => o[c] = x[c] ?? (c === 'rows' ? [] : '')); return o; }));
      return res;
    }
    if (b.action === 'mark') {
      if (!COLS[b.kind] || !COLS[b.kind].includes(b.field) || !['printed', 'cashPrinted'].includes(b.field)) return no0('bad field');
      const hits = db[b.kind].filter(x => (b.ids || []).includes(x.id));
      hits.forEach(x => x[b.field] = txt(b.value));
      return done({ok: true, count: hits.length});
    }
    if (b.action === 'delete') {
      if (!COLS[b.kind]) return no0('bad kind');
      const hit = db[b.kind].find(x => x.id === b.id); if (!hit) return {ok: true};
      if (b.kind === 'cash' && hit.no) return no0('รายการที่มีเลขที่ลบไม่ได้ ให้กดยกเลิกเลขแทน');
      if (b.kind === 'car') unprint(hit.advNo);
      db[b.kind] = db[b.kind].filter(x => x !== hit); return done({ok: true});
    }
    if (b.action === 'update') {
      const data = dataOf(b.kind, r); if (!data) return no0('bad kind');
      const hit = db[b.kind].find(x => x.id === b.id); if (!hit) return no0(NOT_FOUND);
      const set = {printed: ''}; if (b.kind === 'car') set.cashPrinted = '';
      let moved = '';
      if (b.kind === 'cash' && r.no !== undefined) {
        const no = normNo(r.no), was = normNo(hit.no);
        if (!no && unq(r.no)) return no0(BAD_NO);
        if (!no && was) return no0('เอาเลขที่ออกไม่ได้ แก้เป็นเลขอื่นหรือกดยกเลิกเลขแทน');
        if (no !== was) {
          if (cashNo(no).length) return usedNo(no);
          const cars = was ? db.car.filter(x => normNo(x.advNo) === was).length : 0;
          if (cars && !b.confirmLinked) return {ok: false, code: 'linked', linked: cars,
            error: `เลขที่ ${rawNo(was)} มีใบรถผูกอยู่ ${cars} ใบ ถ้าเปลี่ยนเลข ใบรถจะยังชี้เลขเดิม ต้องไปแก้ที่ใบรถเอง`};
          set.no = rawNo(no); moved = was;
        }
      }
      if (b.kind === 'car' && r.advNo !== undefined && advOf(r.advNo) !== (hit.advNo || '')) { set.advNo = advOf(r.advNo); moved = hit.advNo; }
      unprint(moved);
      Object.assign(hit, data, set);
      return done({ok: true});
    }
    if (b.action === 'issued') {
      const no = normNo(b.no); if (!no) return no0(BAD_NO);
      db.noIssued = Math.max(db.noIssued, +no); return done({ok: true, noIssued: db.noIssued});
    }
    if (b.action === 'voidNo') {
      const no = normNo(b.no); if (!no) return no0(BAD_NO);
      const now = new Date().toISOString(), hits = cashNo(no);
      if (!hits.length) return done({ok: true, id: add('cash', dataOf('cash', {}), {no: rawNo(no), voidedAt: now}), voidedAt: now});
      const live = hits.find(x => !x.voidedAt);
      if (!live) return {ok: true, id: hits[0].id, voidedAt: hits[0].voidedAt};
      unprint(no); live.voidedAt = now; return done({ok: true, id: live.id, voidedAt: now});
    }
    if (b.action === 'clear') {
      const hit = db.cash.find(x => x.id === b.id);
      if (!hit) return no0(NOT_FOUND);
      if (!hit.no) return no0('รายการเก่าที่ไม่มีเลขที่ ไม่ต้องเคลียร์');
      if (hit.voidedAt) return no0('เลขที่นี้ยกเลิกแล้ว');
      let spent = '';
      if (b.spent) {
        const o = {};
        for (const k of KEYS) { o[k] = amt(b.spent[k]); if (!o[k] && txt(b.spent[k]).trim()) return no0('จำนวนเงินต้องเป็นตัวเลข'); }
        if (KEYS.every(k => !o[k])) return no0('ใส่ยอดใช้จริงอย่างน้อยหนึ่งช่อง (ไม่ได้ใช้เลยให้ใส่ 0)');
        spent = JSON.stringify(o);
      }
      unprint(hit.no); hit.spent = spent; return done({ok: true, spent});
    }
    return no0('unknown action');
  }

  // a refusal is thrown in both modes; err.code and err.linked say which one it is
  function answer(data) {
    if (data.ok) return data;
    throw Object.assign(new Error((data.error || 'server error').replace(/(เลขที่ )(?=\d{4,6}(?!\d))/g, '$1M')), {code: data.code || '', linked: data.linked || 0});
  }
  const bare = o => { const c = {...o}; ['no', 'advNo'].forEach(k => { if (c[k] !== undefined) c[k] = rawNo(c[k]) || c[k]; }); return c; };
  async function api(body) {
    body = bare(body); if (body.record) body.record = bare(body.record);
    if (!cfg.API_URL) return answer(mockApi(JSON.parse(JSON.stringify(body))));     // local test mode
    const res = await fetch(cfg.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(body)});
    return answer(await res.json());
  }

  /* ---------- ใบเบิกเงินสด (one A4 per 22 rows) ---------- */
  // last column นับจริง = blank, for the office to write the cash actually counted back
  const CASH_W = [42, 100, 42, 43, 42, 44, 50, 50, 56, 47], CASH_TW = 516, CASH_X = (595 - 516) / 2, CASH_ROWS = 22;
  const colgroup = w => '<colgroup>' + w.map(x => `<col style="width:${x}pt">`).join('') + '</colgroup>';

  function cashSheet(month, rows, isLast, grand) {
    const tot = [0, 0, 0, 0, 0, 0];   // oil toll food other total left
    let body = '';
    for (let i = 0; i < CASH_ROWS; i++) {
      const r = rows[i];
      if (r) {
        const v = [num(r.oil), num(r.toll), num(r.food), num(r.other)], s = v.reduce((a, b) => a + b, 0);
        const left = has(r.left) ? num(r.left) : null;
        v.forEach((x, k) => tot[k] += x); tot[4] += s; if (left !== null) tot[5] += left;
        body += `<tr style="height:20.3pt"><td class="c">${esc(dateShort(r.date))}</td><td>${r.no ? padNo(r.no) + ' ' : ''}${esc(r.item)}</td>` +
          v.map(x => `<td class="num">${moneyIf(x)}</td>`).join('') +
          `<td class="num">${moneyIf(s)}</td><td class="num">${left !== null ? money(left) : ''}</td><td class="c">${esc(firstName(r.name))}</td><td></td></tr>`;
      } else body += '<tr style="height:20.3pt">' + '<td></td>'.repeat(CASH_W.length) + '</tr>';
    }
    const totRow = `<tr style="height:20.3pt"><td class="nob"></td><td class="nob" style="text-align:right;padding-right:1pt">รวมจำนวนเงิน</td>` +
      '<td></td>'.repeat(8) + '</tr>';   // totals left blank: the owner sums them by hand
    const sumText = '';                 // สรุปยอดค่าใช้จ่าย: written by hand
    return `<div class="sheet cash">
      <div class="abs center" style="top:49pt;font-size:20pt;font-weight:bold">${COMPANY}</div>
      <div class="abs" style="top:82pt;left:${CASH_X}pt;width:${CASH_TW}pt;border-top:1.5pt solid #000"></div>
      <div class="abs center" style="top:87pt;font-size:16.5pt;font-weight:bold">ใบเบิกเงินสด</div>
      <div class="abs" style="top:113pt;left:${CASH_X + 1}pt">ประจำเดือน <span class="fld" style="width:115pt">${esc(month)}</span></div>
      <table style="top:155pt;left:${CASH_X}pt;width:${CASH_TW}pt">${colgroup(CASH_W)}
        <tr style="height:20.5pt"><th>วัน/เดือน/ปี</th><th>รายการ</th><th>ค่าน้ำมัน</th><th>ค่าทางด่วน</th><th>ค่ากิน</th><th>อื่นๆ</th><th>ยอดรวม</th><th>คงเหลือ</th><th>ผู้ขอเบิก</th><th>นับจริง</th></tr>
        ${body}${totRow}</table>
      <div class="abs" style="top:661pt;left:128.5pt">สรุปยอดค่าใช้จ่าย <span class="fld" style="width:240pt">${esc(sumText)}</span></div>
      <div class="abs" style="top:702pt;right:${595 - 544.5}pt">ผู้อนุมัติ<span class="fld" style="width:140pt"></span></div>
    </div>`;
  }

  function renderCash(month, rows) {
    rows = rows.filter(r => !r.voided).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.created).localeCompare(String(b.created)));
    const grand = rows.reduce((a, r) => a + num(r.oil) + num(r.toll) + num(r.food) + num(r.other), 0);
    const pages = Math.max(1, Math.ceil(rows.length / CASH_ROWS));
    let html = '';
    for (let p = 0; p < pages; p++) html += cashSheet(month, rows.slice(p * CASH_ROWS, (p + 1) * CASH_ROWS), p === pages - 1, grand);
    return html;
  }

  /* ---------- ใบเซ็นรับเงินเบิก: pre-numbered lines, signed by hand (50 per A4: two halves of 25, so a line stays 9.5 mm high) ---------- */
  const SIGN_W = [39, 38, 70, 46, 72], SIGN_GAP = 9, SIGN_ROWS = 50, SIGN_HALF = SIGN_ROWS / 2, SIGN_X = 28, SIGN_TW = 595 - 2 * SIGN_X;
  function renderSign(from, sheets) {
    const head = '<th>เลขที่</th><th>วันที่</th><th>ชื่อผู้เบิก</th><th>จำนวนเงิน</th><th>ลายเซ็น</th>', gap = '<td class="gap"></td>';
    const line = n => `<td class="c no">${padNo(n)}</td>${'<td></td>'.repeat(4)}`;
    let html = '';
    for (let p = 0; p < sheets; p++) {
      const a = from + p * SIGN_ROWS, b = a + SIGN_ROWS - 1;
      let body = '';
      for (let i = 0; i < SIGN_HALF; i++) body += `<tr style="height:27pt">${line(a + i)}${gap}${line(a + i + SIGN_HALF)}</tr>`;
      html += `<div class="sheet sign">
      <div class="abs center" style="top:26pt;font-size:19pt;font-weight:bold">${COMPANY}</div>
      <div class="abs center" style="top:50pt;font-size:16pt;font-weight:bold">ใบเซ็นรับเงินเบิก</div>
      <div class="abs" style="top:52pt;right:${SIGN_X}pt;font-size:15pt;font-weight:bold">เลขที่ ${padNo(a)}-${padNo(b)}</div>
      <table style="top:78pt;left:${SIGN_X}pt;width:${SIGN_TW}pt">${colgroup([...SIGN_W, SIGN_GAP, ...SIGN_W])}
        <tr style="height:21pt">${head}${gap}${head}</tr>
        ${body}</table>
      <div class="abs" style="top:780pt;left:${SIGN_X}pt;width:${SIGN_TW}pt;white-space:normal">ข้าพเจ้าได้รับเงินตามจำนวนที่ลงชื่อไว้ครบถ้วนแล้ว บรรทัดที่เขียนผิดให้ขีดฆ่า ห้ามใช้เลขซ้ำ</div>
    </div>`;
    }
    return html;
  }

  /* ---------- ใบรายงานการใช้รถ (3 per A4) ---------- */
  const CAR_W = [33, 110, 58, 60, 58, 58, 76, 61], CAR_X = 40.5, CAR_STEP = 249, CAR_TOP = 14, CAR_END = 240; // CAR_END = bottom of the signature lines
  const carLeft = r => num(r.advance) - num(r.oil) - num(r.toll) - num(r.food) - num(r.other);

  // one vehicle report -> one row of the ใบเบิกเงินสด (summed per column); null if it has no money at all
  function carToCash(rep) {
    const rows = (rep.rows || []).filter(r => r && (has(r.place) || has(r.advance) || has(r.oil) || has(r.toll) || has(r.food) || has(r.other)));
    const sum = k => rows.reduce((a, r) => a + num(r[k]), 0);
    const [adv, oil, toll, food, other] = ['advance', 'oil', 'toll', 'food', 'other'].map(sum);
    if (!adv && !oil && !toll && !food && !other) return null;
    const places = [...new Set(rows.map(r => String(r.place || '').trim()).filter(Boolean))];
    return {id: 'car-' + rep.id, fromCar: true, date: rep.date, created: rep.created,
      item: places.join(', '),          // places only (owner: no plate)
      oil: oil || '', toll: toll || '', food: food || '', other: other || '', left: rows.some(r => has(r.advance)) ? adv - oil - toll - food - other : '',
      name: rep.requester || rep.driver || ''};
  }

  /* ---------- withdrawals and car reports of the same number become one row (pure functions) ---------- */
  const localDay = iso => { const d = new Date(unq(iso)); if (isNaN(d)) return ''; d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  function spentOf(r) {
    const s = unq(r.spent); if (!s) return null;
    try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  const newest = list => list.every(Boolean) ? [...list].sort().pop() || '' : '';

  // db = {cash, car} as the "list" action returns it.
  // rows: one per withdrawal, plus one per car report that belongs to none. Each row has
  //   status '' (no number) | 'open' | 'cleared' | 'void',  paid, diff (paid minus the advances on its car reports),
  //   warn [text], cars [report], month, printed (only when every record in it is printed), marks (ids to mark, both sheets)
  // carState: report id -> {warn} or {cash: its withdrawal}
  function linkCash(db) {
    const cash = db.cash || [], car = db.car || [], live = new Map(), dead = new Set(), cars = new Map(), carState = {}, solo = [];
    cash.forEach(r => {
      const n = normNo(r.no); if (!n) return;
      if (unq(r.voidedAt)) dead.add(n); else if (!live.has(n)) live.set(n, r);
    });
    car.forEach(rep => {
      const raw = unq(rep.advNo), n = normNo(raw), to = n && live.get(n);
      if (to) { cars.set(to, (cars.get(to) || []).concat(rep)); carState[rep.id] = {cash: to}; return; }
      carState[rep.id] = {warn: !raw ? '' : dead.has(n) ? `เลขที่ ${padNo(n)} ถูกยกเลิกแล้ว` : `ไม่พบเลขที่ ${padNo(n) || raw} ในใบเบิก`};
      solo.push(rep);
    });
    const rows = cash.map(r => {
      const n = normNo(r.no), base = {...r, no: padNo(n), status: '', paid: paidOf(r), warn: [], cars: [], month: monthKey(r.date),
        printed: unq(r.printed), marks: {cash: [r.id], car: []}};
      if (!n) return base;
      if (unq(r.voidedAt)) return {...base, status: 'void', voided: true, month: base.month || monthKey(localDay(r.voidedAt))};
      if (live.get(n) !== r) return {...base, status: 'open', warn: [`เลขที่ ${padNo(n)} ซ้ำกับอีกรายการ`]};
      const reps = cars.get(r) || [], own = spentOf(r);
      if (!reps.length && !own) return {...base, status: 'open'};
      const real = {};
      KEYS.forEach(k => real[k] = r2(reps.length ? reps.reduce((a, rep) => a + (rep.rows || []).reduce((t, x) => t + num(x && x[k]), 0), 0) : num(own[k])));
      const out = {...base, status: 'cleared', cars: reps, left: r2(base.paid - paidOf(real))};
      KEYS.forEach(k => out[k] = real[k] || '');
      if (reps.length) {
        out.advance = r2(reps.reduce((a, rep) => a + advanceOf(rep), 0));
        out.diff = r2(base.paid - out.advance);
        if (out.diff) out.warn.push(`ยอดไม่ตรง: จ่าย ${money(base.paid)} แต่ใบรถกรอกว่าเบิก ${money(out.advance)} ต่างกัน ${money(Math.abs(out.diff))}`);
        if (own) out.warn.push('มีทั้งใบรถและยอดที่เคลียร์เอง ใช้ยอดจากใบรถ');
        out.marks.car = reps.map(rep => rep.id);
        out.printed = newest([out.printed, ...reps.map(rep => unq(rep.cashPrinted))]);
      }
      return out;
    });
    solo.forEach(rep => {
      const c = carToCash(rep); if (!c) return;
      const w = carState[rep.id].warn;
      rows.push({...c, carId: rep.id, printed: unq(rep.cashPrinted), status: '', warn: w ? [w] : [], cars: [rep], month: monthKey(rep.date), marks: {cash: [], car: [rep.id]}});
    });
    return {rows, carState};
  }
  const cashRows = (db, month) => linkCash(db).rows.filter(r => r.month === month);
  // ids for the "mark" action, both sheets at once
  const marksOf = rows => [{kind: 'cash', field: 'printed', ids: rows.flatMap(r => r.marks.cash)}, {kind: 'car', field: 'cashPrinted', ids: rows.flatMap(r => r.marks.car)}];
  // withdrawals of every month that nobody has cleared yet, oldest first
  function openAdvances(db, today) {
    const day = iso => { const p = parts(iso); return p ? Date.UTC(p.y, p.m - 1, p.d) / 864e5 : NaN; };
    return linkCash(db).rows.filter(r => r.status === 'open').map(r => ({...r, days: Math.max(0, day(today) - day(r.date)) || 0}))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || normNo(a.no) - normNo(b.no));
  }
  const usedNos = cash => [...new Set((cash || []).map(r => +normNo(r.no)).filter(Boolean))].sort((a, b) => a - b);   // cancelled ones included
  const topNo = cash => usedNos(cash).pop() || 0;
  const nextNo = cash => topNo(cash) + 1;
  // gaps between the first and the highest number used, as [from, to] (a mistyped 90000 must not make a list of 90,000 lines)
  function missingNos(cash) {
    const u = usedNos(cash), gaps = [];
    for (let i = 1; i < u.length; i++) if (u[i] > u[i - 1] + 1) gaps.push([u[i - 1] + 1, u[i] - 1]);
    return gaps;
  }
  const gapText = ([a, b]) => a === b ? padNo(a) : `${padNo(a)}-${padNo(b)}`;
  // next signing sheet starts after everything printed or used
  const nextSign = db => Math.max(+db.noIssued || 0, topNo(db.cash)) + 1;

  function carBlock(rep, top) {
    const t = y => top + y;
    let rows = '';
    for (let i = 0; i < 4; i++) {
      const r = (rep && rep.rows || [])[i];
      if (r && (has(r.place) || has(r.advance) || has(r.oil) || has(r.toll) || has(r.food) || has(r.other))) {
        rows += `<tr style="height:18pt"><td class="c">${i + 1}</td><td>${esc(r.place)}</td><td class="num">${money(r.advance)}</td>` +
          `<td class="num">${money(r.oil)}</td><td class="num">${money(r.toll)}</td><td class="num">${money(r.food)}</td><td class="num">${money(r.other)}</td>` +
          `<td class="num">${has(r.advance) ? money(carLeft(r)) : ''}</td></tr>`;
      } else rows += '<tr style="height:18pt">' + '<td></td>'.repeat(8) + '</tr>';
    }
    const p = rep ? parts(rep.date) : null;
    const f = (v, w) => `<span class="fld" style="width:${w}pt">${esc(v || '')}</span>`;
    return `
      <div class="abs center" style="top:${t(20)}pt;font-size:14.8pt"><span class="ul">${COMPANY_CAR}</span></div>
      <div class="abs center ul" style="top:${t(47)}pt">ใบรายงานการใช้รถยนต์ออกไซด์งานข้างนอก เลขทะเบียน${f(rep && rep.plate, 100)} วันที่${f(p && p.d, 42)}เดือน${f(p && MONTHS[p.m - 1], 62)}ปี${f(p && p.be, 50)}</div>
      <table style="top:${t(74)}pt;left:${CAR_X}pt;width:514pt">${colgroup(CAR_W)}
        <tr style="height:19pt"><th>ลำดับที่</th><th>สถานที่ไป</th><th>เงินที่เบิกไป</th><th>ค่าน้ำมัน</th><th>ค่าทางด่วน</th><th>ค่าข้าว/ค่าน้ำ</th><th>อื่นๆ</th><th>เงินคงเหลือ</th></tr>
        ${rows}
        <tr style="height:28pt"><td colspan="8" class="staff" style="vertical-align:bottom;padding:0 2pt 2pt;position:relative">
          จำนวนพนักงานที่ไป${f(rep && rep.staff, 70)}คน
          <span style="position:absolute;left:263pt;bottom:2pt">เวลาออกเดินทาง${f(rep && rep.timeOut, 70)}เวลาเดินทางกลับ${f(rep && rep.timeBack, 80)}</span>
        </td></tr></table>
      <div class="abs" style="top:${t(222)}pt;left:${CAR_X + 2}pt">ลงชื่อ${f(rep && rep.driver, 150)}ผู้ขับขี่</div>
      <div class="abs" style="top:${t(222)}pt;left:${CAR_X + 321}pt">ลงชื่อ${f(rep && rep.requester, 150)}ผู้เบิก</div>`;
  }

  // perPage 3 = original layout; 2 = one per half page (cut in half); 1 = one at the top
  function renderCar(reports, perPage = 3) {
    perPage = [1, 2, 3].includes(+perPage) ? +perPage : 3;
    const step = perPage === 2 ? 421 : CAR_STEP;
    const list = reports.length ? reports : [null];
    let html = '';
    for (let i = 0; i < list.length; i += perPage) {
      html += '<div class="sheet car">';
      for (let k = 0; k < perPage; k++) html += carBlock(list[i + k] || null, CAR_TOP + k * step);
      // dashed cut lines: 3 per page = midway between forms, 2 = middle of the A4, 1 = under the form
      const cuts = perPage === 3 ? [1, 2].map(k => CAR_TOP + (k - 1) * step + (CAR_END + step + 20) / 2)
                 : perPage === 2 ? [841 / 2] : [CAR_TOP + CAR_END + 30];
      cuts.forEach(y => html += `<div class="cut" style="top:${y}pt"><span>&#9986;</span></div>`);
      html += '</div>';
    }
    return html;
  }

  // Long text: shrink the font until it fits its cell/field; a table cell that is still too
  // long at 75% wraps onto 2 lines (smaller font) inside the same row height.
  // Must run on a VISIBLE copy of the sheets (it measures the layout).
  function fitText(root) {
    const over = el => el.scrollWidth > el.clientWidth + 0.5;
    root.querySelectorAll('.sheet td, .sheet .fld').forEach(el => {
      if (el.tagName === 'TD' && el.children.length) return;  // cells holding fields (staff row): fit the fields instead
      if (!el.textContent.trim() || !over(el)) return;
      const base = parseFloat(getComputedStyle(el).fontSize);
      let size = base;
      while (over(el) && size > base * 0.75) { size -= base * 0.025; el.style.fontSize = size + 'px'; }
      if (!over(el) || el.tagName !== 'TD') return;
      const h = el.clientHeight;                       // keep the printed row height
      el.style.fontSize = '';
      el.innerHTML = `<div style="white-space:normal;line-height:.92;overflow-wrap:anywhere">${el.innerHTML}</div>`;
      const box = el.firstChild;
      size = base * 0.8;
      do { box.style.fontSize = size + 'px'; size -= base * 0.025; }
      while ((box.offsetHeight > h || box.scrollWidth > box.clientWidth + 0.5) && size > base * 0.45);
    });
    return root;
  }

  return {unq, normNo, padNo, paidOf, advanceOf, spentOf, linkCash, cashRows, marksOf, openAdvances, usedNos, topNo, nextNo, missingNos, gapText, nextSign, renderSign, SIGN_ROWS, KEYS,
    thInput, parseTh, dateMask, esc, num, has, money, todayISO, dateShort, monthKey, monthLabel, bahtText, api, renderCash, renderCar, carLeft, carToCash, fitText, MONTHS};
})();
