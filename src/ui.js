(() => {
  const KN = window.__KN__ = window.__KN__ || {};
  const D = KN.data;
  const U = KN.utils;
  const prefs = KN.prefs;

  const STATE = window.__KN_STATE__ = window.__KN_STATE__ || {
    mode: 'list',
    stepCancel: false,
    stepping: false,
    lastListSig: '',
    lastAuditUrl: '',
    currentPillText: 'চালু আছে'
  };

  const navigateToPreview = (item, rowIndex) => {
    const cur = U.readVueListItems();
    if (cur.pg && cur.items.length) {
      U.setSnap({ ...cur.pg, items: cur.items });
      if (cur.pg.page > 1) U.setPendingRet({ page: cur.pg.page, start: cur.pg.start, range: cur.pg.range });
      else U.setPendingRet(null);
    }
    const r = U.getRootVm();
    if (r && r.$router && item && item.id) {
      try {
        r.$router.push(`/online-application-family-card/preview/${item.id}`).catch(() => {});
        return;
      } catch (e) { KN.err && KN.err('ui:navPreview', e); }
    }
    const btns = [...document.querySelectorAll('button,a')].filter(b => !(b.closest && b.closest('#kn-audit-panel,#kn-toast')) && /প্রিভিউ/.test(b.innerText || ''));
    if (btns[rowIndex]) btns[rowIndex].click();
    else U.showToast('প্রিভিউ বাটন পাওয়া যায়নি');
  };

  const navigateBackToList = () => {
    const r = U.getRootVm();
    if (r && r.$router) {
      try {
        r.$router.push('/online-application-family-card/applied').catch(() => {});
        return;
      } catch (e) { KN.err && KN.err('ui:navBack', e); }
    }
    history.back();
  };

  const slowManualStepToPage = async (targetPage, targetStart) => {
    if (STATE.stepping) return;
    STATE.stepping = true;
    STATE.stepCancel = false;
    renderListMode();
    try {
      let guard = 0;
      while (!STATE.stepCancel && guard < 40) {
        const cur = U.readListPagination();
        if (!cur || cur.page >= targetPage || cur.start >= targetStart) break;
        const prevStart = cur.start;
        const nb = U.findNextPageBtn();
        if (!nb) break;
        nb.click();
        let changed = false;
        for (let w = 0; w < 20 && !STATE.stepCancel; w++) {
          await U.wait(250);
          const af = U.readListPagination();
          if (af && af.start !== prevStart) { changed = true; break; }
        }
        if (!changed) break;
        await U.wait(1200);
        guard++;
      }
      const fin = U.readListPagination();
      if (fin && (fin.page >= targetPage || fin.start >= targetStart)) {
        U.setPendingRet(null);
        U.showToast(`✓ পেজ ${U.toBn(fin.page)} (${U.toBn(fin.range)})-এ পৌঁছে গেছে`);
      } else if (STATE.stepCancel) {
        U.showToast('⏹ থামানো হয়েছে');
      } else {
        U.showToast('নেট ধীর থাকায় থেমে গেছে — আবার চেষ্টা করুন');
      }
    } catch (e) {
      KN.err && KN.err('ui:slowStep', e);
    } finally {
      STATE.stepping = false;
      STATE.stepCancel = false;
      renderListMode();
    }
  };

  const applyBoxGeometry = (box) => {
    const vw = window.innerWidth || 390, vh = window.innerHeight || 720;
    if (prefs.minimized) {
      box.style.width = 'auto';
      box.style.maxWidth = Math.min(260, Math.floor(vw * 0.85)) + 'px';
      box.style.maxHeight = '48px';
      box.style.overflow = 'hidden';
      box.style.opacity = '0.96';
    } else {
      const w = Math.min(Math.max(260, prefs.w || 348), Math.floor(vw * 0.95));
      const h = Math.min(Math.max(42, prefs.h || 66), 88);
      box.style.width = w + 'px';
      box.style.maxWidth = '95vw';
      box.style.maxHeight = h + 'vh';
      box.style.overflow = 'auto';
      box.style.opacity = String(Math.min(1, Math.max(0.75, prefs.opacity || 1)));
    }
    if (prefs.boxX !== null && prefs.boxY !== null) {
      const bw = prefs.minimized ? 190 : Math.min(Math.max(260, prefs.w || 348), Math.floor(vw * 0.95));
      const cx = Math.max(6, Math.min(vw - bw - 6, prefs.boxX));
      const cy = Math.max(6, Math.min(vh - 60, prefs.boxY));
      box.style.left = cx + 'px'; box.style.top = cy + 'px';
      box.style.right = 'auto'; box.style.bottom = 'auto';
    } else {
      box.style.right = '10px'; box.style.bottom = '14px';
      box.style.left = 'auto'; box.style.top = 'auto';
    }
  };

  const makeDraggable = (el, handle, onSave, onTap) => {
    if (!handle || handle.__knDragBound) return;
    handle.__knDragBound = true;
    let sx = 0, sy = 0, ol = 0, ot = 0, dragging = false, moved = false;
    const getPt = e => e.touches && e.touches[0] ? e.touches[0] : e;
    const start = (e) => {
      if (e.target && e.target.closest && e.target.closest('button,input,select,a')) return;
      const p = getPt(e), r = el.getBoundingClientRect();
      sx = p.clientX; sy = p.clientY; ol = r.left; ot = r.top; dragging = true; moved = false;
    };
    const move = (e) => {
      if (!dragging) return;
      const p = getPt(e), dx = p.clientX - sx, dy = p.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (e.cancelable) e.preventDefault();
      const vw = window.innerWidth || 390, vh = window.innerHeight || 720;
      const nl = Math.max(4, Math.min(vw - el.offsetWidth - 4, ol + dx));
      const nt = Math.max(4, Math.min(vh - 46, ot + dy));
      el.style.left = nl + 'px'; el.style.top = nt + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        if (onSave) { const r = el.getBoundingClientRect(); onSave(Math.round(r.left), Math.round(r.top)); }
      } else if (onTap) {
        onTap();
      }
    };
    handle.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end, { passive: true });
    handle.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
  };

  const ensurePanel = () => {
    let box = document.getElementById('kn-audit-panel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'kn-audit-panel';
      box.style.cssText = 'position:fixed;z-index:2147483646;background:#f4f7fa;color:#0f2942;border-radius:14px;box-shadow:0 12px 36px rgba(15,41,66,.38);font:13px/1.5 system-ui,-apple-system,"Noto Sans Bengali",sans-serif;border:1.5px solid #93c5fd';
      document.body.appendChild(box);
    }
    box.style.display = 'block';
    applyBoxGeometry(box);
    return box;
  };

  const setMinimized = (val) => {
    prefs.minimized = !!val;
    U.savePrefs();
    const box = ensurePanel();
    const minEl = box.querySelector('#kn-min-pill');
    const fullEl = box.querySelector('#kn-full-wrap');
    if (minEl && fullEl) {
      minEl.style.display = prefs.minimized ? 'flex' : 'none';
      fullEl.style.display = prefs.minimized ? 'none' : 'block';
    }
    applyBoxGeometry(box);
  };

  const buildSettingsHtml = () => `
<div id="kn-set-box" style="display:none;margin-bottom:9px;background:#fff;border:1.5px solid #93c5fd;border-radius:10px;padding:10px;font-size:12px">
<div style="font-weight:700;color:#1b4372;margin-bottom:7px;display:flex;justify-content:space-between;align-items:center">
<span>⚙️ সেটিংস</span>
<div style="display:flex;gap:5px">
<button id="kn-pos-reset" style="background:#f1f5f9;color:#1b4372;border:1px solid #cbd5e1;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer">অবস্থান রিসেট</button>
<button id="kn-clr-btn" style="background:#fff;color:#dc2626;border:1px solid #fecaca;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer">ক্যাশ মুছুন</button>
</div>
</div>
<div style="margin-bottom:8px">
<div style="color:#475569;margin-bottom:4px;font-weight:600">পপআপ সাইজ:</div>
<div style="display:flex;gap:6px">
<button class="kn-sz-btn" data-sz="S" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'S' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'S' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">ছোট (S)</button>
<button class="kn-sz-btn" data-sz="M" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'M' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'M' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">মাঝারি (M)</button>
<button class="kn-sz-btn" data-sz="L" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'L' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'L' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">বড় (L)</button>
</div>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
<label style="color:#475569">প্রস্থ: <b id="kn-w-val">${U.toBn(prefs.w)}</b>px<input id="kn-w-rng" type="range" min="260" max="520" value="${prefs.w}" style="width:100%"></label>
<label style="color:#475569">উচ্চতা: <b id="kn-h-val">${U.toBn(prefs.h)}</b>%<input id="kn-h-rng" type="range" min="45" max="86" value="${prefs.h}" style="width:100%"></label>
</div>
<label style="display:block;color:#475569;margin-bottom:8px">স্বচ্ছতা: <b id="kn-op-val">${U.toBn(Math.round((prefs.opacity || 1) * 100))}</b>%<input id="kn-op-rng" type="range" min="75" max="100" value="${Math.round((prefs.opacity || 1) * 100)}" style="width:100%"></label>
<label style="display:flex;align-items:center;gap:7px;margin-bottom:8px;cursor:pointer"><input id="kn-autochk" type="checkbox" ${prefs.autoCheck ? 'checked' : ''}><span><b>অটো যাচাই:</b> প্রিভিউ খুললেই নিজে যাচাই দেখাবে</span></label>
<div style="display:flex;gap:5px">
<button id="kn-dbg-copy" style="flex:1;background:#f1f5f9;color:#1e3a8a;border:1px solid #cbd5e1;padding:6px;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer">🐞 ডিবাগ লগ কপি</button>
<button id="kn-exit-btn" style="flex:1;background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:6px;border-radius:7px;font-size:11px;font-weight:700;cursor:pointer">টুল বন্ধ করুন</button>
</div>
</div>`;

  const bindCommonControls = (box) => {
    const minPill = box.querySelector('#kn-min-pill');
    const dragHdr = box.querySelector('#kn-drag-hdr');
    makeDraggable(box, dragHdr, (x, y) => { prefs.boxX = x; prefs.boxY = y; U.savePrefs(); });
    makeDraggable(box, minPill, (x, y) => { prefs.boxX = x; prefs.boxY = y; U.savePrefs(); }, () => setMinimized(false));
    const minBtn = box.querySelector('#kn-min-btn');
    if (minBtn) minBtn.onclick = () => setMinimized(true);

    const setBtn = box.querySelector('#kn-set-btn');
    const setBox = box.querySelector('#kn-set-box');
    if (setBtn && setBox) setBtn.onclick = () => { setBox.style.display = setBox.style.display === 'none' ? 'block' : 'none'; };
    const szMap = { S: { w: 290, h: 52 }, M: { w: 348, h: 66 }, L: { w: 450, h: 82 } };
    box.querySelectorAll('.kn-sz-btn').forEach(btn => {
      btn.onclick = () => {
        const k = btn.getAttribute('data-sz');
        prefs.size = k; prefs.w = szMap[k].w; prefs.h = szMap[k].h; U.savePrefs(); applyBoxGeometry(box);
        const wr = box.querySelector('#kn-w-rng'), hr = box.querySelector('#kn-h-rng');
        if (wr) { wr.value = prefs.w; box.querySelector('#kn-w-val').textContent = U.toBn(prefs.w); }
        if (hr) { hr.value = prefs.h; box.querySelector('#kn-h-val').textContent = U.toBn(prefs.h); }
        box.querySelectorAll('.kn-sz-btn').forEach(b2 => {
          const on = b2.getAttribute('data-sz') === k;
          b2.style.background = on ? '#1b4372' : '#f8fafc'; b2.style.color = on ? '#fff' : '#0f2942';
        });
      };
    });
    const wr = box.querySelector('#kn-w-rng'), hr = box.querySelector('#kn-h-rng'), opr = box.querySelector('#kn-op-rng');
    if (wr) wr.oninput = () => { prefs.size = 'custom'; prefs.w = +wr.value; box.querySelector('#kn-w-val').textContent = U.toBn(prefs.w); applyBoxGeometry(box); U.savePrefs(); };
    if (hr) hr.oninput = () => { prefs.size = 'custom'; prefs.h = +hr.value; box.querySelector('#kn-h-val').textContent = U.toBn(prefs.h); applyBoxGeometry(box); U.savePrefs(); };
    if (opr) opr.oninput = () => { prefs.opacity = (+opr.value) / 100; box.querySelector('#kn-op-val').textContent = U.toBn(opr.value); applyBoxGeometry(box); U.savePrefs(); };
    const ac = box.querySelector('#kn-autochk'), pr = box.querySelector('#kn-pos-reset'), clr = box.querySelector('#kn-clr-btn'), ex = box.querySelector('#kn-exit-btn'), dc = box.querySelector('#kn-dbg-copy');
    if (ac) ac.onchange = () => { prefs.autoCheck = ac.checked; U.savePrefs(); };
    if (pr) pr.onclick = () => { prefs.boxX = null; prefs.boxY = null; U.savePrefs(); applyBoxGeometry(box); U.showToast('✓ অবস্থান রিসেট হয়েছে'); };
    if (clr) clr.onclick = () => { localStorage.removeItem(D.HKEY); sessionStorage.removeItem(D.S_CHK); U.showToast('✓ ক্যাশ মুছে ফেলা হয়েছে'); };
    if (dc) dc.onclick = () => U.copyTxt(JSON.stringify({ path: location.pathname, mode: STATE.mode, debug: KN.debug }, null, 2), '✓ ডিবাগ লগ কপি হয়েছে');
    if (ex) ex.onclick = () => {
      STATE.stepCancel = true;
      if (window.__KN_WATCHER__) { clearInterval(window.__KN_WATCHER__); window.__KN_WATCHER__ = null; }
      box.remove(); window.__KN_INSTALLED__ = false;
      U.showToast('টুল বন্ধ করা হয়েছে');
    };
  };

  const renderListMode = (showSlowOption = false) => {
    STATE.mode = 'list';
    const box = ensurePanel();
    const { items, pg } = U.readVueListItems();
    const pend = U.getPendingRet();
    const checkedMap = U.getCheckedMap();

    if (pg && items.length) {
      if (pend && pg.page === 1 && pend.page > 1) {
        // Keep pend intact so user can tap Return to Page X
      } else {
        if (pend && (pg.page >= pend.page || pg.start >= pend.start)) U.setPendingRet(null);
        U.setSnap({ ...pg, items });
      }
    }

    const activePend = U.getPendingRet();
    const needReturn = Boolean(activePend && activePend.page > 1 && (!pg || pg.start < activePend.start));
    const pillLabel = pg ? `পেজ ${U.toBn(pg.page)} (${U.toBn(pg.range)})` : 'তালিকা';
    STATE.currentPillText = pillLabel;

    const statusDot = (id) => {
      const c = checkedMap[String(id)];
      if (!c) return '';
      if (c.status === 'SERIOUS_CONFLICT') return '<span style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🔴 গুরুতর</span>';
      if (c.status === 'FIELD_VERIFICATION') return '<span style="background:#fef3c7;color:#92400e;border:1px solid #fcd34d;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🟡 অমিল</span>';
      return '<span style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🟢 ঠিক</span>';
    };

    const rowsHtml = items.length ? items.map((it, idx) => {
      const chk = checkedMap[String(it.id)];
      const shortName = it.name_bn.length > 22 ? it.name_bn.slice(0, 22) + '…' : (it.name_bn || 'আইডি ' + U.toBn(it.app_id));
      return `
<div style="display:flex;align-items:center;gap:5px;background:#fff;border:1px solid ${chk ? '#93c5fd' : '#e2e8f0'};border-radius:8px;padding:5px 7px;margin-bottom:5px">
<button class="kn-prev-btn" data-idx="${idx}" style="flex-shrink:0;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;border:0;border-radius:6px;padding:5px 8px;font-size:11.5px;font-weight:700;cursor:pointer">প্রিভিউ ${U.toBn(it.serial)}</button>
<div style="flex:1;min-width:0">
<div style="font-size:11.5px;font-weight:700;color:#0f2942;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${U.esc(shortName)}</div>
<div style="display:flex;align-items:center;gap:4px;margin-top:1px;flex-wrap:wrap">
${statusDot(it.id)}
${it.verified ? '<span style="font-size:10px;color:#15803d;font-weight:600">✓ যাচাইকৃত</span>' : '<span style="font-size:10px;color:#64748b">যাচাই হয়নি</span>'}
</div>
</div>
${(chk && chk.copyText && chk.count > 0) ? `<button class="kn-row-copy" data-id="${U.esc(it.id)}" title="সমস্যা কপি করুন" style="flex-shrink:0;background:#fff7ed;color:#c2410c;border:1px solid #fdba74;border-radius:6px;padding:4px 6px;font-size:12px;cursor:pointer">📋</button>` : ''}
</div>`;
    }).join('') : `<div style="background:#fff;border:1px solid #dbe4ee;border-radius:9px;padding:10px;font-size:12px;color:#475569;text-align:center">তালিকার সারি লোড হচ্ছে… একটু অপেক্ষা করুন অথবা ↻ চাপুন।</div>`;

    const returnBannerHtml = needReturn ? `
<div style="background:#eff6ff;border:1.5px solid #3b82f6;border-radius:10px;padding:8px 9px;margin-bottom:8px">
<div style="font-size:11.5px;color:#1e3a8a;font-weight:700;margin-bottom:6px">↩ আগের পেজ: পেজ ${U.toBn(activePend.page)} (${U.toBn(activePend.range)})</div>
<div style="display:flex;gap:5px;flex-wrap:wrap">
${STATE.stepping
  ? `<button id="kn-stop-step" style="flex:1;background:#dc2626;color:#fff;border:0;padding:8px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">⏹ থামুন (চলছে...)</button>`
  : `<button id="kn-direct-ret" style="flex:1;background:linear-gradient(135deg,#0284c7,#1d4ed8);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">↩ পেজ ${U.toBn(activePend.page)} (${U.toBn(activePend.range)})-এ ফিরুন</button>`
}
<button id="kn-dismiss-ret" title="বাদ দিন" style="background:#fff;color:#475569;border:1px solid #cbd5e1;padding:8px 9px;border-radius:8px;font-size:11.5px;cursor:pointer">✕</button>
</div>
${showSlowOption && !STATE.stepping ? `<button id="kn-slow-ret" style="width:100%;margin-top:6px;background:#fff;color:#1d4ed8;border:1px solid #93c5fd;padding:6px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer">▶ সরাসরি না হলে ধীরে যান (১.৬ সে./ধাপ • নিরাপদ)</button>` : ''}
</div>` : '';

    box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span>
<span style="background:rgba(255,255,255,.2);padding:1px 7px;border-radius:999px;font-size:11px">${U.esc(pillLabel)}</span>
<span style="font-size:11px">▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:5;cursor:move;user-select:none">
<div>
<div style="font-size:13.5px;font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<div style="font-size:10px;color:#dbeafe">${pg ? `পেজ ${U.toBn(pg.page)} • সারি ${U.toBn(pg.range)} (মোট ${U.toBn(pg.total)})` : 'তালিকা মোড • টেনে সরাতে পারবেন'}</div>
</div>
<div style="display:flex;gap:5px;align-items:center">
<button id="kn-list-ref" title="তালিকা রিফ্রেশ" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:12px;cursor:pointer">↻</button>
<button id="kn-set-btn" title="সেটিংস" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:13px;cursor:pointer">⚙️</button>
<button id="kn-min-btn" title="ছোট করুন" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:3px 9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer">—</button>
</div>
</div>
<div style="padding:9px">
${buildSettingsHtml()}
${returnBannerHtml}
<div style="font-size:11px;color:#475569;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center">
<span><b>এই পেজের আবেদনসমূহ (${U.toBn(items.length)}টি):</b></span>
<span style="font-size:10px;color:#64748b">ট্যাপ করে প্রিভিউ খুলুন</span>
</div>
${rowsHtml}
</div>
</div>`;

    applyBoxGeometry(box);
    bindCommonControls(box);

    const refBtn = box.querySelector('#kn-list-ref');
    if (refBtn) refBtn.onclick = () => renderListMode(showSlowOption);
    box.querySelectorAll('.kn-prev-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = +btn.getAttribute('data-idx');
        if (items[idx]) navigateToPreview(items[idx], idx);
      };
    });
    box.querySelectorAll('.kn-row-copy').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        const c = checkedMap[id];
        if (c && c.copyText) U.copyTxt(c.copyText, '✓ সমস্যার লেখা কপি হয়েছে — যাচাইয়ে পেস্ট করুন');
      };
    });

    const dRet = box.querySelector('#kn-direct-ret');
    if (dRet && activePend) {
      dRet.onclick = async () => {
        dRet.disabled = true;
        dRet.textContent = `⏳ পেজ ${U.toBn(activePend.page)}-এ যাওয়া হচ্ছে...`;
        const ok = await U.directVueJump(activePend.page, activePend.start);
        if (ok) {
          U.setPendingRet(null);
          U.showToast(`✓ সরাসরি পেজ ${U.toBn(activePend.page)} (${U.toBn(activePend.range)})-এ ফিরে এসেছে`);
          renderListMode(false);
        } else {
          U.showToast('পোর্টাল সরাসরি জাম্প নেয়নি — নিচের নিরাপদ ধাপ বাটন ব্যবহার করুন');
          renderListMode(true);
        }
      };
    }
    const sRet = box.querySelector('#kn-slow-ret');
    if (sRet && activePend) sRet.onclick = () => slowManualStepToPage(activePend.page, activePend.start);
    const stopBtn = box.querySelector('#kn-stop-step');
    if (stopBtn) stopBtn.onclick = () => { STATE.stepCancel = true; };
    const disRet = box.querySelector('#kn-dismiss-ret');
    if (disRet) disRet.onclick = () => { U.setPendingRet(null); renderListMode(false); };
  };

  const runPreviewAudit = async () => {
    if (window.__KN_RUNNING__) return;
    window.__KN_RUNNING__ = true;
    STATE.mode = 'audit';
    try {
      const box = ensurePanel();
      STATE.currentPillText = 'যাচাই হচ্ছে...';
      box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span><span style="font-size:11px">⏳ যাচাই...</span><span>▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;cursor:move;user-select:none">
<div style="font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<button id="kn-min-btn" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:2px 9px;border-radius:7px;font-weight:700;cursor:pointer">—</button>
</div>
<div style="padding:18px;text-align:center;color:#334155">⏳ <b>তথ্য যাচাই চলছে...</b><br><span style="font-size:11.5px;color:#64748b">লোকাল মেমোরি ও ট্যাব পড়া হচ্ছে (অতিরিক্ত সার্ভার কল নেই)</span></div>
</div>`;
      bindCommonControls(box);

      const raw = {};
      const members = [];
      for (let w = 0; w < 22; w++) {
        if (!U.isPreviewPath()) return;
        const tLen = document.querySelectorAll('[role="tab"],.nav-link,.v-tab,.el-tabs__item,.ant-tabs-tab').length;
        if (tLen >= 4 && /যাচাইকরণ ধরন|জাতীয় পরিচিতি|সম্পূর্ণ নাম/.test(document.body?.innerText || '')) break;
        await U.wait(250);
      }

      const tabBtns = [...document.querySelectorAll('[role="tab"],.nav-link,.v-tab,.el-tabs__item,.ant-tabs-tab')].filter(el => /যাচাই|ব্যক্তিগত|যোগাযোগ|প্রোগ্রাম|ব্যাংক|যোগ্যতা|পারিবারিক|অর্থ|অতিরিক্ত|সম্মতি/.test(el.innerText || ''));
      const activeTab = tabBtns.find(b => b.classList.contains('active') || b.classList.contains('v-tab--active') || b.getAttribute('aria-selected') === 'true') || tabBtns[0];
      const hdrText = document.body.innerText || '';
      const idMatch = location.pathname.match(/\/preview\/(\d+)/i);
      raw._url_id = idMatch ? idMatch[1] : '';
      const appIdM = hdrText.match(/ID\s*([০-৯0-9]{6,})/i);
      raw.app_id = appIdM ? U.toEn(appIdM[1]) : raw._url_id;
      const dtM = hdrText.match(/([০-৯0-9]{4}-[০-৯0-9]{2}-[০-৯0-9]{2}\s+[০-৯0-9]{1,2}:[০-৯0-9]{2}\s*(?:এএম|পিএম|AM|PM)?)/i);
      raw.app_dt_raw = dtM ? dtM[1] : '';
      const headings = [...document.querySelectorAll('h1,h2,h3,h4,.applicant-name,.name')].map(e => U.clean(e.innerText)).filter(Boolean);
      for (const h of headings) {
        if (!raw.name_en && /^[A-Za-z.\-\s]{3,}$/.test(h)) raw.name_en = h;
        if (!raw.name_bn && /[\u0980-\u09ff]{2,}/.test(h) && !/যাচাই|তথ্য|ফ্যামিলি|আবেদন|ডাউনলোড|পূর্ববর্তী/.test(h)) raw.name_bn = h;
      }

      const scrapeCurrentTab = (tabName) => {
        const root = document.querySelector('.v-window-item--active,.tab-pane.active,.tab-content,[role="tabpanel"]') || document.body;
        const els = [...root.querySelectorAll('div,li,tr,dl')];
        for (const el of els) {
          if (el.closest && el.closest('#kn-audit-panel,#kn-toast')) continue;
          if (el.tagName === 'TR') {
            const cells = [...el.querySelectorAll('th,td')].map(c => U.clean(c.innerText));
            if (cells.length === 2 && cells[0] && cells[1] && cells[0].length < 95) {
              if (!raw[cells[0]]) raw[cells[0]] = cells[1];
              else if (cells[0] === 'জেলা' && raw[cells[0]] !== cells[1] && !raw._perm_district) raw._perm_district = cells[1];
            }
          } else if (el.children.length === 2) {
            const k = U.clean(el.children[0].innerText), v = U.clean(el.children[1].innerText);
            if (k && v && k.length < 110 && v.length < 350 && !k.includes('\n') && el.children[0].children.length <= 2) {
              if (!raw[k]) raw[k] = v;
              else if (k === 'জেলা' && raw[k] !== v && !raw._perm_district) raw._perm_district = v;
            }
          }
        }
        if (/পারিবারিক|সদস্য/.test(tabName) && !members.length) {
          const tables = [...root.querySelectorAll('table')];
          for (const tb of tables) {
            const hdrs = [...tb.querySelectorAll('thead th,tr:first-child th')].map(h => U.clean(h.innerText));
            if (hdrs.length >= 3 && /নাম/.test(hdrs.join(' ')) && /সম্পর্ক|বয়স|বয়স|পেশা|লিঙ্গ|আয়|আয়/.test(hdrs.join(' '))) {
              [...tb.querySelectorAll('tbody tr')].forEach(tr => {
                const cols = [...tr.querySelectorAll('td')].map(td => U.clean(td.innerText));
                if (cols.length >= 3 && cols.some(Boolean)) {
                  const obj = { _line: members.length + 1, _raw: cols.join(' | ') };
                  hdrs.forEach((h, i) => { if (h) obj[h] = cols[i] || ''; });
                  members.push(obj);
                }
              });
              if (members.length) break;
            }
          }
        }
      };

      for (const btn of tabBtns) {
        try { btn.click(); } catch (e) {}
        await U.wait(80);
        scrapeCurrentTab(U.clean(btn.innerText));
      }
      if (activeTab) { try { activeTab.click(); } catch (e) {} }

      let vueData = null, vueMembers = null;
      U.walkVue(vm => {
        const d = vm.$data;
        if (d && d.data && typeof d.data === 'object' && Array.isArray(d.family_members)) {
          vueData = d.data; vueMembers = d.family_members; return true;
        }
        if (d && d.data && typeof d.data === 'object' && Array.isArray(d.data.family_members)) {
          vueData = d.data; vueMembers = d.data.family_members; return true;
        }
        return false;
      });
      if (!vueMembers && vueData && Array.isArray(vueData.family_members)) vueMembers = vueData.family_members;

      const getF = (...pats) => {
        const entries = Object.entries(raw);
        for (const p of pats) {
          const re = p instanceof RegExp ? p : new RegExp(p, 'i');
          for (const [k, v] of entries) { if (re.test(k) && !U.isNA(v)) return v; }
        }
        return '';
      };
      const getM = (m, ...pats) => {
        const entries = Object.entries(m);
        for (const p of pats) {
          const re = p instanceof RegExp ? p : new RegExp(p, 'i');
          for (const [k, v] of entries) { if (re.test(k) && !U.isNA(v)) return v; }
        }
        return '';
      };
      const vObjName = o => !o ? '' : (typeof o === 'string' ? o : (o.name_bn || o.name_en || o.title_bn || o.label || ''));

      const refDate = U.parseDateTime(raw.app_dt_raw || (vueData && vueData.created_at)) || new Date();
      const accTypeRaw = getF(/অ্যাকাউন্ট ধরন|হিসাবের ধরন|পেমেন্ট মাধ্যম/) || vObjName(vueData?.account_type);
      const bankNameRaw = getF(/ব্যাংকের নাম|এমএফএস.*নাম/) || vObjName(vueData?.bank) || vueData?.bank_name || vObjName(vueData?.mfs) || vueData?.mfs_name || '';
      const isMfsAcc = /বিকাশ|নগদ|রকেট|উপায়|উপায়|MFS|মোবাইল ব্যাংকিং/i.test(accTypeRaw + ' ' + bankNameRaw);
      const rawAccNo = U.toEn(getF(/হিসাব নম্বর|একাউন্ট নম্বর|অ্যাকাউন্ট নম্বর/) || vueData?.account_number || '').replace(/\D/g, '');
      const rawMfsNo = U.toEn(getF(/এমএফএস নম্বর|MFS.*নম্বর/i)).replace(/\D/g, '') || (isMfsAcc ? rawAccNo : '');

      const permDistFromVue = vueData?.permanent_location?.parent?.parent?.name_bn || vueData?.permanent_location?.district?.name_bn || '';
      const locRaw = getF(/খানাটি বা বাসস্থানটি কোথায় অবস্থিত|খানার অবস্থান|এলাকার ধরন/) || vObjName(vueData?.location_type);

      const rec = {
        app_id: raw.app_id || String(vueData?.application_id || vueData?.id || raw._url_id || ''),
        app_dt_raw: raw.app_dt_raw || String(vueData?.created_at || ''),
        name_bn: raw.name_bn || vueData?.name_bn || getF(/সম্পূর্ণ নাম \(বাংলা\)|আবেদনকারীর নাম/),
        name_en: raw.name_en || vueData?.name_en || getF(/সম্পূর্ণ নাম \(ইংরেজি\)/),
        gender: (() => {
          const g = getF(/^লিঙ্গ|আবেদনকারীর লিঙ্গ/);
          if (/নারী|মহিলা|female/i.test(g)) return 'F';
          if (/পুরুষ|male/i.test(g)) return 'M';
          if (/হিজড়া|হিজড়া|তৃতীয়/.test(g)) return 'H';
          return vueData?.gender_id === 2 ? 'F' : (vueData?.gender_id === 1 ? 'M' : '');
        })(),
        nid: U.toEn(getF(/জাতীয় পরিচিতি|জাতীয় পরিচিতি|এনআইডি|পরিচয়পত্র|পরিচয়পত্র|NID/i) || vueData?.verification_number || '').replace(/\D/g, ''),
        id_type: /জন্ম/.test(getF(/যাচাইকরণ ধরন|পরিচয়পত্রের ধরন/)) || vueData?.verification_type === 2 ? 'BRN' : 'NID',
        dob_raw: getF(/জন্ম\s*তারিখ/) || vueData?.date_of_birth || '',
        age_field: U.parseIntBn(getF(/^বয়স|^বয়স|আবেদনকারীর বয়স/)) ?? (vueData?.age != null ? U.parseIntBn(vueData.age) : null),
        marital: U.mapMarital(getF(/বৈবাহিক অবস্থা/) || vObjName(vueData?.marital_status)),
        marital_raw: getF(/বৈবাহিক অবস্থা/) || vObjName(vueData?.marital_status),
        mobile: U.toEn(getF(/মোবাইল নম্বর|ফোন নম্বর/) || vueData?.mobile || '').replace(/\D/g, ''),
        father_bn: getF(/পিতার নাম \(বাংলা\)|পিতার নাম/) || vueData?.father_name_bn || '',
        father_en: getF(/পিতার নাম \(ইংরেজি\)/) || vueData?.father_name_en || '',
        mother_bn: getF(/মাতার নাম \(বাংলা\)|মাতার নাম/) || vueData?.mother_name_bn || '',
        mother_en: getF(/মাতার নাম \(ইংরেজি\)/) || vueData?.mother_name_en || '',
        division: getF(/^বিভাগ|বর্তমান বিভাগ/),
        district: getF(/^জেলা|বর্তমান জেলা/),
        perm_district: getF(/স্থায়ী জেলা|স্থায়ী জেলা/) || raw._perm_district || permDistFromVue || '',
        upazila: getF(/উপজেলা|থানা/),
        union: getF(/ইউনিয়ন|ইউনিয়ন|পৌরসভা/),
        ward: getF(/ওয়ার্ড|ওয়ার্ড/),
        address: getF(/গ্রাম\/বাড়ি|গ্রাম\/বাড়ি|বর্তমান ঠিকানা|গ্রাম.*মহল্লা|বাড়ি.*রাস্তা|রোড নং/) || vueData?.current_address || vueData?.address || '',
        account_type: accTypeRaw,
        bank_name: bankNameRaw,
        branch_name: getF(/ব্যাংক শাখার নাম|শাখার নাম|ব্যাংক শাখা/) || vObjName(vueData?.branch) || vueData?.branch_name || '',
        account_name: getF(/হিসাবের নাম|হিসাবধারীর নাম/) || vueData?.account_name || '',
        account_no: isMfsAcc ? '' : rawAccNo,
        mfs_number: rawMfsNo,
        nominee_name_bn: getF(/নমিনির নাম \(বাংলা\)|নমিনির নাম/) || vueData?.nominee_bn || '',
        nominee_name_en: getF(/নমিনির নাম \(ইংরেজি\)/) || vueData?.nominee_en || '',
        nominee_rel: U.mapRel(getF(/নমিনির.*সম্পর্ক/) || vObjName(vueData?.get_nominee_relationship)),
        nominee_rel_raw: getF(/নমিনির.*সম্পর্ক/) || vObjName(vueData?.get_nominee_relationship),
        nominee_id: U.toEn(getF(/নমিনির.*(এনআইডি|পরিচিতি|নিবন্ধন|নম্বর)/) || vueData?.nominee_verification_number || '').replace(/\D/g, ''),
        nominee_dob: U.parseDate(getF(/নমিনির.*জন্ম\s*তারিখ/) || vueData?.nominee_date_of_birth || ''),
        nominee_addr: getF(/নমিনির.*ঠিকানা/) || vueData?.nominee_address || '',
        wall: (() => { const w = getF(/দেয়াল|দেয়াল/); if (/মিশ্র/.test(w)) return 'mixed'; if (/ইট|সিমেন্ট|পাকা/.test(w)) return 'brick'; if (/খড়|খড়|বাঁশ|পলিথিন|প্লাস্টিক|ছন/.test(w)) return 'straw'; if (/মাটি/.test(w)) return 'mud'; if (/টিন/.test(w)) return 'tin'; if (/কাঠ/.test(w)) return 'wood'; return ''; })(),
        roof: (() => { const r = getF(/ছাদ/); if (/ঢালাই|ইট|সিমেন্ট|পাকা/.test(r)) return 'brick'; if (/টিন/.test(r)) return 'tin'; if (/খড়|খড়|ছন|বাঁশ|পলিথিন/.test(r)) return 'straw'; if (/টালি|ট্যালী/.test(r)) return 'tile'; return ''; })(),
        floor: (() => { const f = getF(/মেঝে/); if (/টাইলস|মোজাইক/.test(f)) return 'tiles'; if (/সিমেন্ট|ঢালাই|পাকা|কংক্রিট/.test(f)) return 'cement'; if (/মাটি/.test(f)) return 'mud'; if (/বাঁশ|চাটাই|গুঁড়ি/.test(f)) return 'bamboo'; if (/কাঠ/.test(f)) return 'wood'; return ''; })(),
        toilet: (() => { const t = getF(/টয়লেট|টয়লেট|পায়খানা|পায়খানা|স্যানিটেশন|ল্যাট্রিন/); if (/কোনোটিই নেই|টয়লেট নেই|খোলা জায়গা/.test(t)) return 'none'; if (/অনুন্নত|কাঁচা|খোলা|ঝুলন্ত|গর্ত/.test(t)) return 'unimproved'; if (/পাকা|স্যানিটারি|ফ্লাশ|উন্নত|স্ল্যাব/.test(t)) return 'improved'; return ''; })(),
        water: (() => { const w = getF(/খাবার পানি|পানির উৎস/); if (/সাপ্লাই|ট্যাপ|পাইপ/.test(w)) return 'supply'; if (/টিউবওয়েল|নলকূপ/.test(w)) return 'tubewell'; if (/পুকুর|নদী|খাল|লেক/.test(w)) return 'pond_river'; return w; })(),
        electricity: (() => { const e = getF(/বিদ্যুৎ|বিদ্যুতের উৎস/); if (/সোলার|সৌর/.test(e)) return 'solar'; if (/নেই|নাই|^না$/.test(e)) return 'none'; if (/জাতীয়|জাতীয়|গ্রিড|পল্লী|পিডিবি|ডেসকো|নেসকো|হ্যাঁ/.test(e)) return 'grid'; return ''; })(),
        fuel: (() => { const f = getF(/রান্নার.*জ্বালানি|জ্বালানি/); if (/সাপ্লাই|পাইপলাইন|প্রাকৃতিক গ্যাস/.test(f)) return 'supply_gas'; if (/এলপিজি|সিলিন্ডার|LPG/i.test(f)) return 'lpg'; if (/বিদ্যুৎ|ইলেকট্রিক|ইনডাকশন/.test(f)) return 'electric'; if (/খড়|পাতা|তুষ/.test(f)) return 'straw'; if (/কাঠ|খড়ি|লাকড়ি/.test(f)) return 'wood'; if (/গোবর|কয়লা|চারকোল/.test(f)) return 'dung'; return f; })(),
        tenure: (() => { const t = getF(/মালিকানা|বাসস্থানের ধরন/); if (/সাবলেট/.test(t)) return 'sublet'; if (/বিনা ভাড়া/.test(t)) return 'rent_free'; if (/ভাড়া/.test(t)) return 'rent'; if (/খাস|আশ্রয়ন|অন্যের/.test(t)) return 'khas_other'; if (/নিজ/.test(t)) return 'own'; return ''; })(),
        location: U.mapLocation(locRaw),
        lpg_kg: U.parseFloatBn(getF(/এলপিজি.*ব্যবহার|মাসিক.*এলপিজি/)),
        rooms: U.parseIntBn(getF(/মোট রুম|মোট কক্ষ|কক্ষের সংখ্যা|কক্ষ সংখ্যা/)),
        dining: U.mapYesNo(getF(/পৃথক খাবার ঘর|খাবার ঘর/)),
        kitchen: U.mapYesNo(getF(/পৃথক রান্নাঘর|রান্নাঘর/)),
        hh_size: U.parseIntBn(getF(/খানার.*সদস্য সংখ্যা|মোট সদস্য/)) ?? (vueData?.no_of_family_members != null ? U.parseIntBn(vueData.no_of_family_members) : null),
        family_size_hdr: U.parseIntBn(getF(/পরিবারের সদস্য সংখ্যা/)),
        children: U.parseIntBn(getF(/শিশুর সংখ্যা|শিশু সংখ্যা/)),
        head_age_band: U.parseAgeBand(getF(/খানার প্রধানের বয়স|খানা প্রধানের বয়স|প্রধানের বয়স/)),
        head_edu: getF(/খানা প্রধানের শিক্ষা/),
        spouse_edu: getF(/স্বামীর শিক্ষা|স্বামী.*স্ত্রী.*শিক্ষা/),
        abroad: ((U.parseIntBn(getF(/বিদেশে.*পুরুষ/)) || 0) + (U.parseIntBn(getF(/বিদেশে.*মহিলা|বিদেশে.*নারী/)) || 0) + (U.parseIntBn(getF(/বিদেশে.*হিজড়া|বিদেশে.*হিজড়া/)) || 0)) || (U.parseIntBn(getF(/বিদেশে.*সদস্য|প্রবাসী.*সংখ্যা/)) || 0) || (U.mapYesNo(getF(/বিদেশে.*থাকে|প্রবাসী/)) ? 1 : 0),
        remittance: U.mapYesNo(getF(/রেমিট্যান্স|বিদেশ.*অর্থ|বিদেশে অবস্থানরত.*অর্থ/)),
        laborer: (() => { const l = getF(/শ্রমিক|দিনমজুর/); if (/নেই|নই|^না$/.test(l)) return 'none'; if (/উভয়/.test(l)) return 'both'; if (/অকৃষি/.test(l)) return 'nonagri'; if (/কৃষি/.test(l)) return 'agri'; return ''; })(),
        land: (() => {
          const l = getF(/জমির পরিমাণ|মোট জমি/);
          if (!l) return '';
          const nums = (U.toEn(l).match(/\d+(?:\.\d+)?/g) || []).map(Number);
          if (/নেই|নই|জমি নেই/.test(l) && (!nums.length || Math.max(...nums) === 0)) return 'none';
          if (nums.length && Math.max(...nums) === 0) return 'none';
          if (nums.length && Math.max(...nums) > 0.5 && (nums.length > 1 || !/কম|নিচে|নীচে/.test(l))) return 'gt050';
          if (nums.length && Math.max(...nums) <= 0.5 && /কম|নিচে|নীচে|পর্যন্ত/.test(l)) return 'le050';
          return 'has';
        })(),
        assets_raw: getF(/পরিসম্পদ|সম্পদের তালিকা|আসবাবপত্র|ইলেকট্রনিক/),
        money_total: U.parseIntBn(getF(/অর্থ ব্যবহারের মোট|মোট.*টাকা|মোট খরচ/)),
        money_items: Object.entries(raw).filter(([k, v]) => /খাদ্য|স্বাস্থ্য|শিক্ষা|ব্যবসা|সঞ্চয়|সঞ্চয়|ঋণ|অন্যান্য খাত|বাসস্থান/.test(k) && !/মোট/.test(k) && U.parseIntBn(v) !== null).map(([k, v]) => [k, U.parseIntBn(v)]),
        dup_msg: U.clean(vueData?.duplicate_message || ''),
        members: []
      };
      rec.dob = U.parseDate(rec.dob_raw);
      rec.age = rec.age_field ?? (rec.dob.d ? U.ageOn(rec.dob.d, refDate) : null);
      rec.money_sum = rec.money_items.reduce((s, [, a]) => s + (a || 0), 0);
      rec.assets_blank = U.isNA(rec.assets_raw);

      const assetSet = new Set();
      const ar = rec.assets_raw;
      if (/ফ্রিজ|রেফ্রিজারেটর|ওভেন|ওয়াশিং|ওয়াশিং/.test(ar)) assetSet.add('fridge');
      if (/টিভি|টেলিভিশন/.test(ar)) assetSet.add('tv');
      if (/ফ্যান|পাখা/.test(ar)) assetSet.add('fan');
      if (/কম্পিউটার|ল্যাপটপ/.test(ar)) assetSet.add('computer');
      if (/মোটর\s*সাইকেল/.test(ar)) assetSet.add('motorcycle');
      if (/সেচ পাম্প|পাওয়ার পাম্প|পাওয়ার পাম্প/.test(ar)) assetSet.add('pump');
      if (/পাওয়ার টিলার|পাওয়ার টিলার|টিলার|ট্রাক্টর/.test(ar)) assetSet.add('tiller');
      if (/সোফা/.test(ar)) assetSet.add('sofa');
      if (/ডাইনিং|খাবার টেবিল/.test(ar)) assetSet.add('dining_table');
      if (/হিটার|ইনডাকশন/.test(ar)) assetSet.add('heater');
      if (/মোবাইল|ফোন/.test(ar)) assetSet.add('mobile');
      if (/খাট|পালঙ্ক/.test(ar)) assetSet.add('bed');
      if (/কার্পেট/.test(ar)) assetSet.add('carpet');
      if (/আলমারি|ওয়ারড্রব|ওয়ারড্রব|শোকেস|ড্রেসিং/.test(ar)) assetSet.add('almirah');
      if (/ডিশ|ভিসিআর|ভিসিপি|কেবল/.test(ar)) assetSet.add('dish');
      if (/সাইকেল|বাইসাইকেল/.test(ar) && !/মোটর\s*সাইকেল/.test(ar.replace(/বাইসাইকেল/g, ''))) assetSet.add('bicycle');
      if (/বাইসাইকেল|সাইকেল\/রিকশা/.test(ar)) assetSet.add('bicycle');
      if (/মোটর কার|প্রাইভেট কার|সেডান|মাইক্রো|SUV|জিপ|গাড়ী|গাড়ী|গাড়ি|গাড়ি/.test(ar)) assetSet.add('car');
      if (/ক্যামেরা/.test(ar)) assetSet.add('camera');
      if (/সোলার প্যানেল/.test(ar)) assetSet.add('solar');
      if (/টিউবওয়েল|টিউবওয়েল/.test(ar)) assetSet.add('tubewell');
      if (/নৌকা/.test(ar)) assetSet.add('boat');
      rec.assets = assetSet;

      members.forEach(m => {
        let dobObj = U.parseDate(getM(m, /জন্ম|dob|birth/i));
        if (!dobObj.d && m._raw) {
          const dm = U.toEn(m._raw).match(/(\d{4}-\d{2}-\d{2}|\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}|\d{1,2}\s*(?:জানু|ফেব্রু|মার্চ|মাচ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|আগষ্ট|সেপ্টে|অক্টো|নভে|ডিসে|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\u0980-\u09ffa-z\.]*\s*\d{4})/i);
          if (dm) dobObj = U.parseDate(dm[1]);
        }
        let ageVal = U.parseIntBn(getM(m, /বয়স|বয়স|age/i));
        if (ageVal === null && m._raw) { const am = U.toEn(m._raw).match(/(\d{1,3})\s*(?:বছর|বৎসর|yr|year)/i); if (am) ageVal = +am[1]; }
        if (ageVal === null && dobObj.d) ageVal = U.ageOn(dobObj.d, refDate);
        const relRaw = getM(m, /সম্পর্ক/), rel = U.mapRel(relRaw);
        let gRaw = getM(m, /লিঙ্গ/);
        if (!gRaw && m._raw) { const gm = m._raw.match(/(নারী|মহিলা|পুরুষ|হিজড়া|হিজড়া)/); if (gm) gRaw = gm[1]; }
        if (!gRaw) {
          if (/স্বামী|পুত্র|ছেলে|পিতা|বাবা|ভাই|দাদা|নানা|নাতি|শ্বশুর|দেবর|জামাতা/.test(relRaw)) gRaw = 'পুরুষ';
          else if (/স্ত্রী|কন্যা|মেয়ে|মেয়ে|মাতা|মা|বোন|দাদী|নানী|নাতনি|শাশুড়ি|ননদ|পুত্রবধূ/.test(relRaw)) gRaw = 'নারী';
          else if (rel === 'self' && rec.gender) gRaw = rec.gender === 'F' ? 'নারী' : 'পুরুষ';
        }
        const idNo = U.toEn(getM(m, /এনআইডি|পরিচিতি|নিবন্ধন|পরিচয়|NID/i)).replace(/\D/g, '');
        const idTypeRaw = getM(m, /পরিচয়.*ধরন|ধরন/);
        const idType = /জন্ম|BRN/i.test(idTypeRaw) ? 'BRN' : (/NID|এনআইডি|জাতীয়/i.test(idTypeRaw) ? 'NID' : (idNo ? (idNo.length === 17 && (ageVal !== null && ageVal < 18) ? 'BRN' : 'NID') : ''));
        const occRaw = getM(m, /পেশা|জীবিকা/);
        rec.members.push({
          line: m._line, name_bn: getM(m, /নাম.*বাংলা|^নাম/), name_en: getM(m, /নাম.*ইংরেজি/),
          rel, rel_raw: relRaw,
          gender: /নারী|মহিলা|^f$/i.test(gRaw) ? 'F' : (/পুরুষ|^m$/i.test(gRaw) ? 'M' : (/হিজড়া|হিজড়া|^h$/i.test(gRaw) ? 'H' : '')),
          dob: dobObj.d || dobObj.imp ? dobObj : (rel === 'self' ? rec.dob : dobObj),
          age: ageVal !== null ? ageVal : (rel === 'self' ? rec.age : null),
          id_no: idNo, id_type: idType,
          marital: U.mapMarital(getM(m, /বৈবাহিক/)) || (rel === 'self' ? rec.marital : ''),
          marital_raw: getM(m, /বৈবাহিক/) || (rel === 'self' ? rec.marital_raw : ''),
          mobile: U.toEn(getM(m, /মোবাইল|ফোন/)).replace(/\D/g, ''),
          livelihood: U.mapOcc(occRaw), livelihood_raw: occRaw,
          govt_employee: U.mapYesNo(getM(m, /সরকারি চাকরি/)),
          income: U.parseIntBn(getM(m, /আয়|আয়/)) ?? 0, income_present: !!getM(m, /আয়|আয়/),
          education: getM(m, /শিক্ষা/), literacy: getM(m, /সাক্ষরতা|পড়তে/),
          student: U.mapYesNo(getM(m, /শিক্ষার্থী/)),
          disabled: U.mapYesNo(getM(m, /প্রতিবন্ধী/)), disability_type: getM(m, /প্রতিবন্ধিতার ধরন/),
          health: U.mapHealth(getM(m, /স্বাস্থ্য|সক্ষমতা/))
        });
      });

      if (Array.isArray(vueMembers) && vueMembers.length && (rec.members.length === 0 || vueMembers.length === rec.members.length)) {
        vueMembers.forEach((am, idx) => {
          const target = rec.members[idx] || (rec.members[idx] = {
            line: idx + 1, name_bn: '', name_en: '', rel: '', rel_raw: '', gender: '', dob: { d: null, imp: false }, age: null,
            id_no: '', id_type: '', marital: '', marital_raw: '', mobile: '', livelihood: null, livelihood_raw: '',
            govt_employee: null, income: 0, income_present: false, education: '', literacy: '', student: null, disabled: null, disability_type: '', health: ''
          });
          if (am.name_bn && !target.name_bn) target.name_bn = U.clean(am.name_bn);
          if (am.name_en && !target.name_en) target.name_en = U.clean(am.name_en);
          const rlStr = vObjName(am.relationship);
          if (rlStr && !target.rel_raw) { target.rel_raw = rlStr; target.rel = U.mapRel(rlStr); }
          if (am.verification_number && !target.id_no) target.id_no = U.toEn(am.verification_number).replace(/\D/g, '');
          if (am.verification_type != null) target.id_type = am.verification_type === 2 ? 'BRN' : 'NID';
          if (am.estimate_annual_income !== null && am.estimate_annual_income !== undefined && am.estimate_annual_income !== '') {
            target.income = U.parseIntBn(am.estimate_annual_income) ?? 0;
            target.income_present = true;
          }
          if (typeof am.is_gov_job_holder === 'boolean' && target.govt_employee === null) target.govt_employee = am.is_gov_job_holder;
          if (typeof am.is_member_disabled === 'boolean' && target.disabled === null) target.disabled = am.is_member_disabled;
          if (!target.gender && target.rel_raw) {
            if (/স্বামী|পুত্র|ছেলে|পিতা|বাবা|ভাই|দাদা|নানা|নাতি|শ্বশুর|দেবর|জামাতা/.test(target.rel_raw)) target.gender = 'M';
            else if (/স্ত্রী|কন্যা|মেয়ে|মেয়ে|মাতা|মা|বোন|দাদী|নানী|নাতনি|শাশুড়ি|ননদ|পুত্রবধূ/.test(target.rel_raw)) target.gender = 'F';
            else if (target.rel === 'self' && rec.gender) target.gender = rec.gender;
          }
          if (target.rel === 'self') {
            if (!target.dob.d && rec.dob.d) target.dob = rec.dob;
            if (target.age === null && rec.age !== null) target.age = rec.age;
            if (!target.marital && rec.marital) { target.marital = rec.marital; target.marital_raw = rec.marital_raw; }
            if (!target.livelihood && vueData?.profession) {
              const pr = vObjName(vueData.profession);
              if (pr) { target.livelihood_raw = pr; target.livelihood = U.mapOcc(pr); }
            }
            if (!target.education && vueData?.education_status) target.education = vObjName(vueData.education_status);
          }
        });
      }

      for (const m of rec.members) {
        if (m.age === null && m.id_no && m.id_no.length === 17) {
          const by = +m.id_no.slice(0, 4);
          if (by >= 1915 && by <= refDate.getFullYear()) m.age = refDate.getFullYear() - by;
        }
      }

      // Run exact v1.22.0 rules engine from src/rules.js
      const res = KN.rules.evaluate(rec, refDate);
      const {
        findings: dedupFindings, notes, batchNotes, incomeAnalysis,
        hhScore, dcScore, score, status, redReasons, copyIssuesText,
        spouseMem, holderAge, hGen
      } = res;

      U.setCheckedEntry(raw._url_id || rec.app_id, { status, count: dedupFindings.length, score, copyText: copyIssuesText });

      const totMem = rec.members.length || rec.hh_size || 0;
      const maleCnt = rec.members.filter(m => m.gender === 'M').length;
      const femCnt = rec.members.filter(m => m.gender === 'F').length;
      const u18Cnt = rec.members.filter(m => m.age !== null && m.age < 18).length;
      const groupedKeys = new Set(['self', 'spouse', ...D.REL_GROUPS.map(g => g[0])]);
      const otherMems = rec.members.filter(m => !groupedKeys.has(m.rel));
      const fmtPerson = m => `<div style="border:1px solid #cbd5e1;border-left:4px solid ${m.gender === 'F' ? '#c2417b' : (m.gender === 'M' ? '#1d5fa8' : '#7c3aed')};background:#fff;border-radius:6px;padding:4px 8px;text-align:left"><div style="font-weight:700;font-size:12px;color:#0f2942">${U.esc(U.nm(m))}</div><div style="font-size:10.5px;color:#64748b">${U.esc(m.rel_raw || m.rel || 'সদস্য')}${m.age !== null ? ' · ' + U.toBn(m.age) + ' বছর' : ''}${m.gender ? ' · ' + (m.gender === 'F' ? 'নারী' : (m.gender === 'M' ? 'পুরুষ' : 'হিজড়া')) : ''}</div></div>`;
      const treeGroupsHtml = D.REL_GROUPS.map(([k, label, kind]) => {
        const lst = rec.members.filter(m => m.rel === k).sort((a, b) => (b.age ?? -1) - (a.age ?? -1));
        if (!lst.length) return '';
        return `<div style="border:${kind === 'marriage' ? '1.5px dashed #b4537a' : '1.5px solid #9db8dc'};background:#f8fafc;border-radius:8px;padding:6px 8px;width:100%"><div style="font-size:11px;color:${kind === 'marriage' ? '#8a2f57' : '#1f4e79'};font-weight:700;margin-bottom:4px">${label} (${U.toBn(lst.length)})</div><div style="display:flex;flex-direction:column;gap:4px">${lst.map(fmtPerson).join('')}</div></div>`;
      }).filter(Boolean).join('');

      const treeHtml = `
<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 2px">
<div style="border:2px solid #1f4e79;background:#eef4ff;border-radius:8px;padding:6px 10px;text-align:center;width:100%">
<div style="font-weight:700;color:#0f2942;font-size:12.5px">${U.esc(rec.name_bn || 'আবেদনকারী')}</div>
<div style="font-size:10.5px;color:#475569">আবেদনকারী · নিজ${holderAge !== null ? ' · ' + U.toBn(holderAge) + ' বছর' : ''}${hGen ? ' · ' + (hGen === 'F' ? 'নারী' : 'পুরুষ') : ''}${rec.marital_raw ? ' · ' + U.esc(rec.marital_raw) : ''}</div>
</div>
${spouseMem ? `<div style="color:#8a2f57;font-size:10.5px;font-weight:700">║ বিবাহ ║</div><div style="width:100%">${fmtPerson(spouseMem)}</div>` : ''}
${treeGroupsHtml}
${otherMems.length ? `<div style="border:1px solid #9aa3ad;background:#f6f7f9;border-radius:8px;padding:6px 8px;width:100%"><div style="font-size:11px;color:#374151;font-weight:700;margin-bottom:4px">অন্যান্য (${U.toBn(otherMems.length)})</div><div style="display:flex;flex-direction:column;gap:4px">${otherMems.map(fmtPerson).join('')}</div></div>` : ''}
</div>`;

      const imgs = [...document.querySelectorAll('img')].filter(i => !(i.closest && i.closest('#kn-audit-panel')) && i.src && i.naturalWidth >= 80 && i.naturalHeight >= 40);
      const pImg = imgs.find(i => i.naturalWidth === 180 && i.naturalHeight === 200) || imgs[0];
      const sImg = imgs.find(i => i.naturalWidth === 200 && i.naturalHeight === 80) || imgs[1];
      const hImg = imgs.find(i => i.naturalWidth === 600 && i.naturalHeight === 400) || imgs[2];

      const stMap = {
        NO_ISSUE_FOUND: { bg: '#dcfce7', bd: '#16a34a', tx: '#14532d', t: 'সাংঘর্ষিক তথ্য নেই', pill: '🟢 ঠিক আছে' },
        FIELD_VERIFICATION: { bg: '#fef3c7', bd: '#d97706', tx: '#78350f', t: 'তথ্যে অমিল — যাচাই ও সংশোধন', pill: `🟡 অমিল (${U.toBn(dedupFindings.length)})` },
        SERIOUS_CONFLICT: { bg: '#fee2e2', bd: '#dc2626', tx: '#7f1d1d', t: 'গুরুতর সাংঘর্ষিক তথ্য — আগে যাচাই করুন', pill: `🔴 গুরুতর (${U.toBn(dedupFindings.length)})` }
      };
      const stCfg = { ...stMap[status] };
      if (redReasons.length) stCfg.t = '🚩 রেড ফ্ল্যাগ — ' + redReasons.join('; ');
      STATE.currentPillText = stCfg.pill;

      const sevColor = { CRITICAL: '#dc2626', MAJOR: '#d97706', MINOR: '#0284c7', INFO: '#64748b' };
      const nonInfoN = dedupFindings.filter(f => f.sev !== 'INFO').length;
      const smallNote = (status === 'NO_ISSUE_FOUND' && nonInfoN > 0)
        ? `<div style="margin-top:6px;font-size:11.5px;color:#0369a1;background:#e0f2fe;padding:5px 8px;border-radius:6px">দেওয়া তথ্যগুলোর মধ্যে সাংঘর্ষিক কিছু পাওয়া যায়নি। ${U.toBn(nonInfoN)}টি ছোট অমিল সংশোধন করা যায়।</div>` : '';

      const actionBoxHtml = dedupFindings.length ? dedupFindings.map((f, i) => `
<div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid ${sevColor[f.sev]};border-radius:8px;padding:9px 10px;margin-bottom:7px">
<div style="display:flex;justify-content:space-between;align-items:center;gap:5px;margin-bottom:3px;flex-wrap:wrap">
<span style="font-size:11px;font-weight:700;color:${sevColor[f.sev]}">${f.code} • ${f.cat}</span>
<span style="font-size:10px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;padding:1px 6px;border-radius:999px">${f.who}</span>
</div>
<div style="font-size:12.5px;color:#0f172a;margin-bottom:4px"><b>${U.toBn(i + 1)}.</b> ${U.esc(f.prob)}</div>
<div style="font-size:11.5px;color:#1e40af;background:#f8fafc;padding:4px 7px;border-radius:6px"><b>করণীয়:</b> ${U.esc(f.act)}</div>
</div>`).join('') : `<div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid #16a34a;border-radius:8px;padding:9px 11px;font-size:12.5px;color:#0f2942"><b style="color:#1b4372">করণীয়:</b> কিছু করতে হবে না।</div>`;

      const incAnaHtml = incomeAnalysis ? `
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:8px 10px;margin-bottom:8px;font-size:12px">
<div style="font-weight:700;color:#1b4372;margin-bottom:3px">আয় বনাম সম্পদ <span style="font-size:10.5px;padding:1px 6px;border-radius:999px;background:${incomeAnalysis.risk === 'উচ্চ' ? '#fee2e2;color:#b91c1c' : (incomeAnalysis.risk === 'মধ্যম' ? '#fef3c7;color:#92400e' : '#dcfce7;color:#166534')}">${incomeAnalysis.decision} (ঝুঁকি: ${incomeAnalysis.risk})</span></div>
<div style="color:#334155">${U.esc(incomeAnalysis.reason)}</div>
</div>` : '';

      const notesHtml = (batchNotes.length || notes.length) ? `
<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:8px 10px;margin-bottom:8px;font-size:11.5px;color:#78350f">
<div style="font-weight:700;margin-bottom:3px">ℹ️ অতিরিক্ত নোট</div>
${batchNotes.map(n => `<div style="margin-bottom:3px">• <b>${U.esc(n)}</b></div>`).join('')}
${notes.map(n => `<div style="margin-bottom:2px">• ${U.esc(n)}</div>`).join('')}
</div>` : '';

      const snap = U.getSnap();
      const checkedMap = U.getCheckedMap();
      const quickStripHtml = snap.items && snap.items.length ? `
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:9px;padding:7px 8px;margin-bottom:8px">
<div style="font-size:10.5px;color:#475569;font-weight:700;margin-bottom:5px">পেজ ${U.toBn(snap.page)} (${U.toBn(snap.range)}) — দ্রুত প্রিভিউ:</div>
<div style="display:flex;flex-wrap:wrap;gap:4px">
${snap.items.map((it, idx) => {
  const isCur = String(it.id) === String(raw._url_id);
  const c = checkedMap[String(it.id)];
  const dot = c ? (c.status === 'SERIOUS_CONFLICT' ? '🔴' : (c.status === 'FIELD_VERIFICATION' ? '🟡' : '🟢')) : '';
  return `<button class="kn-q-prev" data-idx="${idx}" style="padding:3px 7px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${isCur ? '#1d4ed8' : '#cbd5e1'};background:${isCur ? '#1d4ed8' : '#f8fafc'};color:${isCur ? '#fff' : '#0f2942'}">${U.toBn(it.serial)}${dot ? ' ' + dot : ''}</button>`;
}).join('')}
</div>
</div>` : '';

      box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span>
<span style="background:rgba(255,255,255,.2);padding:1px 7px;border-radius:999px;font-size:11px">${U.esc(stCfg.pill)}</span>
<span style="font-size:11px">▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:5;cursor:move;user-select:none">
<div>
<div style="font-size:13.5px;font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<div style="font-size:10px;color:#dbeafe">টেনে সরাতে পারবেন • ফ্যামিলি কার্ড যাচাই</div>
</div>
<div style="display:flex;gap:5px;align-items:center">
<button id="kn-recheck" title="আবার যাচাই করুন" style="background:#f59e0b;color:#fff;border:0;padding:4px 8px;border-radius:7px;font-weight:700;font-size:11px;cursor:pointer">↻ চেক</button>
<button id="kn-set-btn" title="সেটিংস" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:13px;cursor:pointer">⚙️</button>
<button id="kn-min-btn" title="ছোট করুন" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:3px 9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer">—</button>
</div>
</div>
<div style="padding:9px">
${buildSettingsHtml()}
<button id="kn-back-list" style="width:100%;margin-bottom:8px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">← তালিকায় ফিরুন${snap.range ? ` (পেজ ${U.toBn(snap.page)}: ${U.toBn(snap.range)})` : ''}</button>
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:11px;padding:10px;margin-bottom:9px">
<div style="font-size:15px;font-weight:700;color:#0f2942">${U.esc(rec.name_bn || 'আবেদনকারী')}</div>
<div style="font-size:11px;color:#64748b;margin-top:1px">${U.esc(rec.name_en || '')}${rec.name_en ? ' • ' : ''}আইডি ${U.toBn(rec.app_id || '—')}${rec.upazila || rec.district ? ' • ' + U.esc([rec.upazila, rec.district].filter(Boolean).join(', ')) : ''}</div>
<div style="margin-top:8px;background:${stCfg.bg};border:1.5px solid ${stCfg.bd};color:${stCfg.tx};border-radius:9px;padding:7px 9px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
<span>${U.esc(stCfg.t)}</span>
${dedupFindings.length ? `<span style="font-size:11px;font-weight:600">সমস্যা: ${U.toBn(dedupFindings.length)}টি • স্কোর: ${U.toBn(score)}/১০০</span>` : ''}
</div>
${smallNote}
${dedupFindings.length ? `<button id="kn-copy-iss" style="width:100%;margin-top:8px;background:linear-gradient(135deg,#dc2626,#ea580c);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">📋 সমস্যাগুলো কপি করুন (যাচাইয়ে পেস্টের জন্য)</button>` : ''}
<div style="margin-top:8px">${actionBoxHtml}</div>
</div>
${notesHtml}
${incAnaHtml}
${quickStripHtml}
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="font-weight:700;color:#0f2942;margin-bottom:4px;font-size:12px">খানার গঠন <span style="font-weight:400;color:#64748b;font-size:11px">(সদস্য-তালিকা অনুযায়ী)</span></div>
<div style="font-size:12px;color:#1e293b">মোট: <b>${U.toBn(totMem)}</b> • পুরুষ: <b>${U.toBn(maleCnt)}</b> • নারী: <b>${U.toBn(femCnt)}</b> • শিশু (&lt;১৮): <b>${U.toBn(u18Cnt)}</b></div>
</div>
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="font-weight:700;color:#0f2942;font-size:12px">পারিবারিক গাছ <span style="font-weight:400;color:#64748b;font-size:11px">(মূলে আবেদনকারী)</span></div>
${treeHtml}
</div>
${(pImg || hImg || sImg) ? `<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
${pImg ? `<div style="text-align:center"><img src="${pImg.src}" style="height:68px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">আবেদনকারী</div></div>` : ''}
${hImg ? `<div style="text-align:center"><img src="${hImg.src}" style="height:68px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">বাসা</div></div>` : ''}
${sImg ? `<div style="text-align:center"><img src="${sImg.src}" style="height:42px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">স্বাক্ষর</div></div>` : ''}
</div>
</div>` : ''}
<button id="kn-dbg-btn" style="width:100%;background:#fff;color:#1b4372;border:1px solid #cbd5e1;padding:6px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer">🔍 ডেটা ও ডিবাগ (${U.toBn(Object.keys(raw).length)}${KN.debug && KN.debug.errors.length ? ' • ⚠ ' + U.toBn(KN.debug.errors.length) : ''})</button>
<pre id="kn-dbg" style="display:none;margin-top:7px;background:#0f172a;color:#93c5fd;padding:8px;border-radius:8px;font-size:10px;max-height:190px;overflow:auto;white-space:pre-wrap"></pre>
</div>`;

      applyBoxGeometry(box);
      bindCommonControls(box);

      box.querySelector('#kn-back-list').onclick = navigateBackToList;
      box.querySelector('#kn-recheck').onclick = () => runPreviewAudit();
      const cIss = box.querySelector('#kn-copy-iss');
      if (cIss) cIss.onclick = () => U.copyTxt(copyIssuesText, '✓ সমস্যার লেখা কপি হয়েছে — যাচাইয়ে পেস্ট করুন');
      box.querySelectorAll('.kn-q-prev').forEach(btn => {
        btn.onclick = () => {
          const idx = +btn.getAttribute('data-idx');
          if (snap.items && snap.items[idx]) navigateToPreview(snap.items[idx], idx);
        };
      });
      box.querySelector('#kn-dbg-btn').onclick = () => {
        const el = box.querySelector('#kn-dbg');
        if (el.style.display === 'none') {
          el.textContent = JSON.stringify({
            app_id: rec.app_id, status, score, hhScore, dcScore,
            location: rec.location, perm_district: rec.perm_district,
            vue_mem_ok: Boolean(vueData), members_count: rec.members.length,
            member_ages: rec.members.map(m => m.age), member_genders: rec.members.map(m => m.gender),
            dup_msg: rec.dup_msg,
            debug: KN.debug
          }, null, 2);
          el.style.display = 'block';
        } else el.style.display = 'none';
      };

      STATE.lastAuditUrl = location.href;
    } catch (e) {
      KN.err && KN.err('ui:audit', e);
      U.showToast('খানা নিরীক্ষা ত্রুটি: ' + e.message);
    } finally {
      window.__KN_RUNNING__ = false;
    }
  };

  const syncUI = (forceAudit = false) => {
    if (U.isPreviewPath()) {
      if (forceAudit || (prefs.autoCheck && STATE.lastAuditUrl !== location.href)) {
        runPreviewAudit();
      } else {
        ensurePanel();
      }
    } else {
      const { items, pg } = U.readVueListItems();
      const sig = (pg ? pg.range : '') + '|' + items.map(x => x.id + (x.verified ? '1' : '0')).join(',');
      if (STATE.mode !== 'list' || sig !== STATE.lastListSig || !document.getElementById('kn-audit-panel')) {
        STATE.lastListSig = sig;
        renderListMode(false);
      }
    }
  };

  const init = () => {
    if (!window.__KN_INSTALLED__) {
      window.__KN_INSTALLED__ = true;
      let lastHref = location.href;
      let wasPrev = U.isPreviewPath();

      window.__KN_WATCHER__ = setInterval(() => {
        const curPrev = U.isPreviewPath();
        if (location.href !== lastHref) {
          const prevWasPrev = wasPrev;
          lastHref = location.href;
          wasPrev = curPrev;
          if (!curPrev && prevWasPrev) {
            STATE.lastListSig = '';
            const snap = U.getSnap();
            if (snap.page > 1) U.setPendingRet({ page: snap.page, start: snap.start, range: snap.range });
            setTimeout(() => syncUI(false), 450);
          } else if (curPrev) {
            STATE.lastAuditUrl = '';
            if (prefs.autoCheck) syncUI(true);
          }
        } else if (!curPrev) {
          const { items, pg } = U.readVueListItems();
          const sig = (pg ? pg.range : '') + '|' + items.map(x => x.id + (x.verified ? '1' : '0')).join(',');
          if (sig !== STATE.lastListSig && !STATE.stepping) {
            STATE.lastListSig = sig;
            renderListMode(false);
          }
        }
      }, 900);

      prefs.minimized = false;
      U.savePrefs();
      syncUI(true);
    } else {
      reopen();
    }
  };

  const reopen = () => {
    setMinimized(false);
    syncUI(U.isPreviewPath());
  };

  KN.ui = { init, reopen, renderListMode, runPreviewAudit, syncUI };
})();
