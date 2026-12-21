/* QQQ 주간 RSI 스위치 지표 (TQQQ·USD 페이지 공용)
 * - 주간 = 금요일에 끝나는 주의 마지막 종가. RSI(14, Wilder). 직전 완료 주 RSI ≥ 기준(50)이면 ON
 * - UPRO-VT(중심주가 USD + TQQQ RSI 전환) 페이지의 weeklyRsi와 같은 계산
 * - 사용: <div id="rsiSwitch" data-src="data/prices.csv"></div> + <script src="rsi-switch.js"></script>
 *   CSV에는 date, qqq 열이 있어야 한다
 */
(function () {
  'use strict';
  const N = 14, TH = 50, SHOW = 10;
  const box = document.getElementById('rsiSwitch');
  if (!box) return;
  const src = box.dataset.src || 'data/prices.csv';

  const css = `
.rs-box > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rs-box > summary::-webkit-details-marker { display: none; }
.rs-num { font-family: var(--mono); font-size: 22px; font-weight: 700; color: var(--text); line-height: 1; }
.rs-chev { margin-left: auto; font-size: 12.5px; color: var(--faint); }
.rs-chev::after { content: '자세히 ▾'; }
.rs-box[open] .rs-chev::after { content: '접기 ▴'; }
.rs-box[open] > summary { margin-bottom: 12px; }
.rs { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 760px) { .rs { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); align-items: center; } }
.rs-title { font-size: 14px; font-weight: 700; color: var(--text); }
.rs-badge { font-size: 13px; font-weight: 800; letter-spacing: .04em; padding: 3px 12px; border-radius: 999px; }
.rs-badge.on { background: var(--pos-weak); color: var(--pos); border: 1px solid var(--pos); }
.rs-badge.off { background: var(--surface-2); color: var(--muted); border: 1px solid var(--border-strong); }
.rs-new { font-size: 12px; font-weight: 700; color: var(--warn); background: var(--warn-weak); padding: 2px 8px; border-radius: 999px; }
.rs-line { font-size: 13px; color: var(--muted); margin-top: 4px; line-height: 1.5; }
.rs-line b { color: var(--text); font-family: var(--mono); font-weight: 600; }
.rs-weeks { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.rs-wk { border-radius: 8px; padding: 6px 4px; text-align: center; border: 1px solid var(--border); background: var(--surface-2); }
.rs-wk.on { background: var(--pos-weak); border-color: transparent; }
.rs-wk .d { font-size: 11px; color: var(--faint); font-family: var(--mono); }
.rs-wk .v { font-size: 14px; font-weight: 700; font-family: var(--mono); color: var(--muted); }
.rs-wk.on .v { color: var(--pos); }
.rs-wk.flip { box-shadow: inset 0 0 0 2px var(--warn); }
.rs-wk.prov { border-style: dashed; }
.rs-note { font-size: 12px; color: var(--faint); margin-top: 6px; }`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const pad = n => String(n).padStart(2, '0');
  const iso = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const friOf = s => { const t = Date.parse(s + 'T00:00:00Z'), w = new Date(t).getUTCDay(); return iso(t + ((5 - w + 7) % 7) * 864e5); };
  const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const f1 = x => x.toFixed(1), f2 = x => x.toFixed(2);

  // 주간 종가 → Wilder RSI. 반환: [{fri, last, close, rsi, ag, al}]
  function weekly(rows) {
    const wk = [];
    for (const [d, q] of rows) {
      const k = friOf(d), w = wk[wk.length - 1];
      if (w && w.fri === k) { w.close = q; w.last = d; } else wk.push({ fri: k, last: d, close: q });
    }
    let ag = null, al = null;
    for (let i = 1; i < wk.length; i++) {
      const dlt = wk[i].close - wk[i - 1].close, u = Math.max(dlt, 0), v = Math.max(-dlt, 0);
      if (ag == null) { ag = u; al = v; } else { ag += (u - ag) / N; al += (v - al) / N; }
      Object.assign(wk[i], { ag, al, rsi: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
    }
    return wk;
  }

  // 그 주가 끝났는지: 금요일 봉이 있거나, 뉴욕 시간으로 금요일 장 마감(21:10 UTC 여유)이 지났으면 완료
  const done = w => w.last === w.fri || Date.now() > Date.parse(w.fri + 'T21:10:00Z');

  function render(wk) {
    let k = wk.length - 1;
    const prov = !done(wk[k]) ? wk[k] : null;      // 진행 중인 주 (잠정)
    if (prov) k--;
    const cur = wk[k], on = cur.rsi >= TH, prevOn = wk[k - 1] && wk[k - 1].rsi >= TH;
    const flip = wk[k - 1] && on !== prevOn;
    // 이번 주 금요일 종가가 얼마면 RSI가 기준과 같아지는지 (r = TH/(100−TH))
    //   오르는 경우 P* = 지난 주 종가 + (N−1)(r·AL − AG), 내리는 경우 P* = 지난 주 종가 − (N−1)(AG/r − AL)
    const r = TH / (100 - TH);
    const pStar = on ? cur.close - (N - 1) * (cur.ag / r - cur.al) : cur.close + (N - 1) * (r * cur.al - cur.ag);
    const pct = pStar / cur.close - 1;
    let seen = null; try { seen = localStorage.getItem('rsiSwitch.seen'); } catch (e) { /* 저장소 없음 */ }
    const isNew = flip && seen !== cur.fri;
    try { localStorage.setItem('rsiSwitch.seen', cur.fri); } catch (e) { /* 저장소 없음 */ }

    const nextLine = on
      ? `이번 주 금요일 QQQ 종가가 <b>$${f2(pStar)}</b> 아래(지난 주 대비 ${f1(pct * 100)}%)면 다음 주 OFF`
      : `이번 주 금요일 QQQ 종가가 <b>$${f2(pStar)}</b> 이상(지난 주 대비 +${f1(pct * 100)}%)이면 다음 주 ON`;
    let provLine = '';
    if (prov) {
      const pOn = prov.rsi >= TH;
      provLine = `<div class="rs-line">이번 주 잠정 (${md(prov.last)} 종가 $${f2(prov.close)} 기준): RSI <b>${f1(prov.rsi)}</b> → ${pOn ? 'ON' : 'OFF'} 쪽</div>`;
    }
    const list = wk.slice(Math.max(1, k - SHOW + 1), k + 1);
    if (prov) list.push(prov);
    const chips = list.slice(-SHOW).map((w, i, a) => {
      const j = wk.indexOf(w), o = w.rsi >= TH, p = wk[j - 1] && wk[j - 1].rsi >= TH;
      const cls = ['rs-wk', o ? 'on' : '', w === prov ? 'prov' : '', (wk[j - 1] && o !== p && w !== prov) ? 'flip' : ''].join(' ');
      return `<div class="${cls}" title="${w.fri} 주 RSI ${f1(w.rsi)}${w === prov ? ' (잠정)' : ''}"><div class="d">${md(w.fri)}${w === prov ? '*' : ''}</div><div class="v">${f1(w.rsi)}</div></div>`;
    }).join('');

    box.innerHTML = `<details class="rs-box">
  <summary class="rs-sum">
    <span class="rs-title">QQQ 주간 RSI(${N})</span>
    <span class="rs-num">${f1(cur.rsi)}</span>
    <span class="rs-badge ${on ? 'on' : 'off'}">${on ? 'ON' : 'OFF'}</span>
    ${flip ? `<span class="rs-new">${isNew ? '새로 ' : ''}전환</span>` : ''}
    <span class="rs-chev" aria-hidden="true"></span>
  </summary>
  <div class="rs">
    <div>
      <div class="rs-line">기준 ${TH} · ${cur.rsi >= TH ? '+' : '−'}${f1(Math.abs(cur.rsi - TH))} · ${md(cur.fri)} 주 마감 (QQQ $${f2(cur.close)}) 기준, ${TH} 이상이면 ON (다음 주 내내 유지)</div>
      <div class="rs-line">${nextLine}</div>
      ${provLine}
    </div>
    <div>
      <div class="rs-weeks" role="list" aria-label="최근 주간 RSI">${chips}</div>
      <div class="rs-note">초록 = ON(≥${TH}), 테두리 = 그 주에 전환, 점선* = 진행 중인 주(잠정). 금요일 종가로 주를 끊고 Wilder 방식으로 계산.</div>
    </div>
  </div>
</details>`;
    box.hidden = false;
  }

  fetch(src, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
    const lines = t.trim().split(/\r?\n/), head = lines[0].split(','), qi = head.indexOf('qqq');
    if (qi < 0) throw new Error('qqq 열 없음');
    const rows = [];
    for (let i = 1; i < lines.length; i++) { const c = lines[i].split(','); const q = +c[qi]; if (c[0] && q > 0) rows.push([c[0], q]); }
    const wk = weekly(rows);
    if (wk.length > N + 2) render(wk);
  }).catch(() => { box.hidden = true; });
})();
