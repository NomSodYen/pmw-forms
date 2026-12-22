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
  const mockLoad = () => JSON.parse(localStorage.getItem('pmw_mock') || '{"cash":[],"car":[]}');
  const mockSave = db => localStorage.setItem('pmw_mock', JSON.stringify(db));
  if (!cfg.API_URL) document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.className = 'screen';
    b.style.cssText = 'background:#ffe08a;color:#5a4300;padding:8px 12px;text-align:center;font-size:14px';
    b.textContent = 'โหมดทดสอบ: ยังไม่ได้เชื่อม Google Sheet ข้อมูลที่กรอกเก็บไว้ในเครื่องนี้เท่านั้น';
    document.body.prepend(b);
  });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  async function api(body) {
    if (!cfg.API_URL) {                       // local test mode
      const db = mockLoad();
      if (body.action === 'submit') {
        const rec = {...body.record, id: uid(), created: new Date().toISOString()};
        db[body.kind].push(rec); mockSave(db); return {ok: true, id: rec.id};
      }
      if (body.action === 'list') return {ok: true, ...db};
      if (body.action === 'mark') {
        let count = 0;
        db[body.kind].forEach(r => { if ((body.ids || []).includes(r.id)) { r[body.field] = body.value; count++; } });
        mockSave(db); return {ok: true, count};
      }
      if (body.action === 'update') {
        const i = db[body.kind].findIndex(r => r.id === body.id);
        if (i < 0) return {ok: false, error: 'ไม่พบรายการนี้'};
        const o = db[body.kind][i];
        db[body.kind][i] = {...body.record, id: o.id, created: o.created, printed: '', cashPrinted: ''};
        mockSave(db); return {ok: true};
      }
      if (body.action === 'delete') { db[body.kind] = db[body.kind].filter(r => r.id !== body.id); mockSave(db); return {ok: true}; }
      return {ok: false, error: 'unknown action'};
    }
    const res = await fetch(cfg.API_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(body)});
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'server error');
    return data;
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
        body += `<tr style="height:20.3pt"><td class="c">${esc(dateShort(r.date))}</td><td>${esc(r.item)}</td>` +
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
    rows = [...rows].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.created).localeCompare(String(b.created)));
    const grand = rows.reduce((a, r) => a + num(r.oil) + num(r.toll) + num(r.food) + num(r.other), 0);
    const pages = Math.max(1, Math.ceil(rows.length / CASH_ROWS));
    let html = '';
    for (let p = 0; p < pages; p++) html += cashSheet(month, rows.slice(p * CASH_ROWS, (p + 1) * CASH_ROWS), p === pages - 1, grand);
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

  return {thInput, parseTh, dateMask, esc, num, has, money, todayISO, dateShort, monthKey, monthLabel, bahtText, api, renderCash, renderCar, carLeft, carToCash, fitText, MONTHS};
})();
