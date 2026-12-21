(() => {
  const KN = window.__KN__ = window.__KN__ || {};
  const D = KN.data;

  let prefs = { ...D.DEF_PREFS };
  try { prefs = { ...D.DEF_PREFS, ...JSON.parse(localStorage.getItem(D.PKEY) || '{}') }; } catch (e) {}
  KN.prefs = prefs;
  const savePrefs = () => { try { localStorage.setItem(D.PKEY, JSON.stringify(KN.prefs)); } catch (e) {} };

  const loadSS = (k, def) => { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  const saveSS = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  const BN_DIG = '০১২৩৪৫৬৭৮৯';
  const toEn = s => String(s ?? '').replace(/[০-৯]/g, c => BN_DIG.indexOf(c));
  const toBn = s => String(s ?? '').replace(/[0-9]/g, c => BN_DIG[+c]);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clean = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isPreviewPath = (p = location.pathname) => /\/preview\/\d+/i.test(p);

  const tkBn = n => {
    const s = String(Math.round(Number(n) || 0));
    if (s.length <= 3) return toBn(s);
    let tail = s.slice(-3), head = s.slice(0, -3), parts = [];
    while (head.length > 2) { parts.unshift(head.slice(-2)); head = head.slice(0, -2); }
    if (head) parts.unshift(head);
    return toBn(parts.join(',') + ',' + tail);
  };

  const showToast = (msg) => {
    const oldT = document.getElementById('kn-toast'); if (oldT) oldT.remove();
    const t = document.createElement('div');
    t.id = 'kn-toast';
    t.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#0f2942;color:#fff;padding:8px 14px;border-radius:10px;font:600 12px/1.4 system-ui,-apple-system,"Noto Sans Bengali",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);border:1px solid rgba(56,189,248,.45);max-width:90vw;text-align:center';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { try { t.remove(); } catch (e) {} }, 3200);
  };

  const copyTxt = async (txt, okMsg) => {
    try { await navigator.clipboard.writeText(txt); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      ta.remove();
    }
    showToast(okMsg || '✓ কপি হয়েছে');
  };

  const getSnap = () => loadSS(D.S_SNAP, { page: 1, start: 1, end: 10, total: 0, pageSize: 10, range: '', items: [] });
  const setSnap = (sn) => saveSS(D.S_SNAP, sn);
  const getCheckedMap = () => loadSS(D.S_CHK, {});
  const setCheckedEntry = (id, entry) => {
    if (!id) return;
    const m = getCheckedMap();
    m[String(id)] = entry;
    const ks = Object.keys(m);
    if (ks.length > 400) delete m[ks[0]];
    saveSS(D.S_CHK, m);
  };
  const getPendingRet = () => loadSS(D.S_RET, null);
  const setPendingRet = (v) => { try { if (v) sessionStorage.setItem(D.S_RET, JSON.stringify(v)); else sessionStorage.removeItem(D.S_RET); } catch (e) {} };

  const getRootVm = () => document.getElementById('app')?.__vue__ || null;
  const walkVue = (fn) => {
    const r = getRootVm();
    if (!r) return;
    const q = [r], seen = new Set();
    while (q.length && seen.size < 700) {
      const vm = q.shift();
      if (!vm || seen.has(vm)) continue;
      seen.add(vm);
      if (fn(vm) === true) return;
      if (vm.$children && vm.$children.length) {
        for (const ch of vm.$children) q.push(ch);
      }
    }
  };

  const readListPagination = () => {
    const txt = toEn(document.body?.innerText || '');
    const m = txt.match(/(\d+)\s*[-–]\s*(\d+)\s*(?:of|এর)\s*(\d+)/i);
    if (!m) return null;
    const s = +m[1], e = +m[2], tot = +m[3];
    const prev = getSnap();
    let ps = prev.pageSize || 10;
    if (e < tot && (e - s + 1) >= 5) ps = e - s + 1;
    else if (s === 1 && e >= 5) ps = e;
    const pg = Math.floor((s - 1) / Math.max(1, ps)) + 1;
    return { start: s, end: e, total: tot, pageSize: ps, page: pg, range: `${s}-${e}` };
  };

  const readVueListItems = () => {
    let listArr = null, listVm = null;
    walkVue(vm => {
      const d = vm.$data;
      if (!d || typeof d !== 'object') return false;
      if (Array.isArray(d.appliedApplications)) { listArr = d.appliedApplications; listVm = vm; return true; }
      for (const [k, v] of Object.entries(d)) {
        if (/applied|applications/i.test(k) && Array.isArray(v) && v.length > 0 && v.length <= 200 && v[0] && typeof v[0] === 'object' && ('id' in v[0] || 'application_id' in v[0])) {
          listArr = v; listVm = vm; return true;
        }
      }
      return false;
    });
    const pg = readListPagination();
    const baseStart = pg ? pg.start : 1;
    const items = (listArr || []).map((row, idx) => ({
      serial: baseStart + idx,
      id: String(row.id || ''),
      app_id: String(row.application_id || row.id || ''),
      name_bn: clean(row.name_bn || row.name_en || ''),
      verified: Boolean(row.verified)
    })).filter(x => x.id);
    return { items, pg, listVm };
  };

  const findNextPageBtn = () => {
    const exact = document.querySelector('button[aria-label="Next page"]:not([disabled])');
    if (exact) return exact;
    const btns = [...document.querySelectorAll('button,a')].filter(b => !(b.closest && b.closest('#kn-audit-panel,#kn-toast')) && !b.disabled);
    return btns.find(b => /next page|পরবর্তী পেজ/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || '')) || null;
  };

  const directVueJump = async (targetPage, targetStart) => {
    let tableVm = null, footerVm = null, listVm = null;
    walkVue(vm => {
      const tag = String(vm.$options?.name || vm.$options?._componentTag || '').toLowerCase();
      if (!tableVm && (tag === 'v-data-table' || typeof vm.updateOptions === 'function')) tableVm = vm;
      if (!footerVm && tag === 'v-data-footer') footerVm = vm;
      if (!listVm && vm.$data && Array.isArray(vm.$data.appliedApplications)) listVm = vm;
      return false;
    });

    let triggered = false;
    try {
      if (tableVm && typeof tableVm.updateOptions === 'function') {
        tableVm.updateOptions({ page: targetPage });
        triggered = true;
      } else if (footerVm) {
        const baseOpt = (footerVm.options && typeof footerVm.options === 'object') ? footerVm.options : {};
        footerVm.$emit('update:options', { ...baseOpt, page: targetPage });
        triggered = true;
      }
    } catch (e) { KN.err && KN.err('utils:vueJump1', e); }

    await wait(160);
    try {
      if (listVm && listVm.$data) {
        const d = listVm.$data;
        if (d.options && typeof d.options === 'object' && 'page' in d.options && d.options.page !== targetPage) {
          d.options.page = targetPage; triggered = true;
        } else if (d.pagination && typeof d.pagination === 'object' && 'page' in d.pagination && d.pagination.page !== targetPage) {
          d.pagination.page = targetPage; triggered = true;
        } else if (d.pagination && typeof d.pagination === 'object' && 'current' in d.pagination && d.pagination.current !== targetPage) {
          d.pagination.current = targetPage; triggered = true;
        } else if (typeof d.page === 'number' && d.page !== targetPage) {
          d.page = targetPage; triggered = true;
        } else if (typeof d.currentPage === 'number' && d.currentPage !== targetPage) {
          d.currentPage = targetPage; triggered = true;
        } else if (typeof d.current_page === 'number' && d.current_page !== targetPage) {
          d.current_page = targetPage; triggered = true;
        }
      }
    } catch (e) { KN.err && KN.err('utils:vueJump2', e); }

    if (!triggered) return false;
    for (let i = 0; i < 18; i++) {
      await wait(200);
      const nowP = readListPagination();
      if (nowP && (nowP.page === targetPage || nowP.start >= targetStart)) return true;
    }
    return false;
  };

  const isNA = s => {
    const t = clean(s).toLowerCase();
    return !t || /^(n\/a|na|none|null|-+|—+|প্রযোজ্য নয়|প্রযোজ্য নয়|উল্লেখ নেই)$/.test(t);
  };
  const parseIntBn = s => { const m = toEn(s).replace(/,/g, '').match(/-?\d+/); return m ? parseInt(m[0], 10) : null; };
  const parseFloatBn = s => { const m = toEn(s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  const skel = s => clean(s).toLowerCase()
    .replace(/^(মৃত\.?|মরহুম|মরহুমা|মোঃ|মো:|মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোহাম্মদ|মুহাম্মদ|মোছাম্মৎ|মোসাম্মৎ|শ্রী|শ্রীমতী|md\.?|mst\.?|mrs\.?|mr\.?)\s+/i, '')
    .replace(/[^a-z0-9\u0985-\u09b9\u09dc-\u09df]/g, '');
  const personKey = name => {
    let t = clean(name);
    const rx = /^\s*(মৃত|মৃৃত|মরহুম|মরহুমা|late|মোঃ|মো:|মোহাম্মদ|মুহাম্মদ|মোছাঃ|মোসাঃ|মোছাম্মৎ|মোসাম্মৎ|md\.?|mst\.?)\s*/i;
    for (let i = 0; i < 3; i++) t = t.replace(rx, '');
    const k = skel(t);
    return k.length >= 3 ? k : '';
  };

  const seqRatio = (a, b) => {
    a = String(a || ''); b = String(b || '');
    if (!a && !b) return 1;
    if (!a || !b) return 0;
    const matchCount = (s1, s2) => {
      if (!s1.length || !s2.length) return 0;
      let bestLen = 0, bestI = 0, bestJ = 0;
      const dp = new Int16Array(s2.length + 1);
      for (let i = 1; i <= s1.length; i++) {
        let prev = 0;
        for (let j = 1; j <= s2.length; j++) {
          const cur = dp[j];
          if (s1[i - 1] === s2[j - 1]) {
            dp[j] = prev + 1;
            if (dp[j] > bestLen) { bestLen = dp[j]; bestI = i - bestLen; bestJ = j - bestLen; }
          } else dp[j] = 0;
          prev = cur;
        }
      }
      if (!bestLen) return 0;
      return bestLen + matchCount(s1.slice(0, bestI), s2.slice(0, bestJ)) + matchCount(s1.slice(bestI + bestLen), s2.slice(bestJ + bestLen));
    };
    return (2 * matchCount(a, b)) / (a.length + b.length);
  };

  const trStrip = (t, rx) => { let s = clean(t); for (let i = 0; i < 3; i++) s = s.replace(rx, ''); return s; };
  const trBnClean = name => trStrip(clean(name).replace(/(^|[^\u0980-\u09ff])আ[ঃ:]\s*/g, '$1আব্দুল ').replace(/আু/g, 'আব্দু'), D.TR_TITLES_BN);
  const bnClasses = (name, stripped = false) => {
    const t = (stripped ? clean(name) : trBnClean(name)).replace(/য়/g, 'য\u09bc');
    const out = [];
    for (let n = 0; n < t.length; n++) {
      const ch = t[n]; let c = null;
      if (n + 1 < t.length && t[n + 1] === '\u09bc' && Object.prototype.hasOwnProperty.call(D.TR_NUKTA, ch)) c = D.TR_NUKTA[ch] || null;
      else if (ch === 'য' && n > 0 && t[n - 1] === '\u09cd') continue;
      else c = D.TR_BN[ch] || null;
      if (c && (!out.length || out[out.length - 1] !== c)) out.push(c);
    }
    return out.join('');
  };
  const enClasses = (name, stripped = false) => {
    const t = (stripped ? clean(name) : trStrip(name, D.TR_TITLES_EN)).toLowerCase().replace(/[^a-z]/g, '');
    const out = []; let n = 0;
    while (n < t.length) {
      let matched = false;
      for (const [g, c] of D.TR_EN) {
        if (t.startsWith(g, n)) {
          for (const x of c) { if (!out.length || out[out.length - 1] !== x) out.push(x); }
          n += g.length; matched = true; break;
        }
      }
      if (!matched) n++;
    }
    return out.join('');
  };
  const nameMatch = (bn, en) => {
    const a = bnClasses(bn), b = enClasses(en);
    if (Math.max(a.length, b.length) < 3 || Math.min(a.length, b.length) < 2) return null;
    let s = seqRatio(a, b);
    const pa = trBnClean(bn).split(/[\s.,]+/).filter(w => bnClasses(w, true));
    const pe = trStrip(en, D.TR_TITLES_EN).split(/[\s.,]+/).filter(w => enClasses(w, true));
    if (pa.length === pe.length && pe.length >= 2) {
      for (let i = 0; i < pa.length; i++) {
        const x = pa[i], y = pe[i].toLowerCase();
        if ((D.TR_MALE_BN.has(x) && D.TR_FEMALE_EN.has(y)) || (D.TR_FEMALE_BN.has(x) && D.TR_MALE_EN.has(y))) return 0.0;
        const cx = bnClasses(x, true), cy = enClasses(y, true);
        if (Math.min(cx.length, cy.length) >= 2) { const r = seqRatio(cx, cy); if (r < 0.5) s = Math.min(s, r); }
      }
    }
    return s;
  };

  const sameDistrict = (a, b) => !!(a && b && skel(a) === skel(b));
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const findDistricts = (text) => {
    const t = clean(text), low = t.toLowerCase(), hits = [];
    for (const [bn, ens] of D.DIST_LIST) {
      let idx = t.indexOf(bn);
      while (idx !== -1) { hits.push([idx, bn, bn]); idx = t.indexOf(bn, idx + bn.length); }
      for (const en of ens) {
        const re = new RegExp(`(?<![a-z])${escRe(en)}(?![a-z])`, 'g');
        let m;
        while ((m = re.exec(low)) !== null) hits.push([m.index, bn, t.slice(m.index, m.index + m[0].length)]);
      }
    }
    hits.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const h of hits) {
      if (out.length && h[0] < out[out.length - 1][0] + out[out.length - 1][2].length && h[2].length <= out[out.length - 1][2].length) continue;
      out.push(h);
    }
    return out;
  };
  const addressDistrict = (text) => {
    let hits = findDistricts(text);
    if (!hits.length) return null;
    if (hits.length >= 2) {
      const toks = clean(text).split(/[,،]/);
      const lastTok = (toks[toks.length - 1] || '').trim().toLowerCase().replace(/^[\s.-]+|[\s.-]+$/g, '');
      const lastHit = hits[hits.length - 1][2].toLowerCase();
      if (D.DIVISIONS.has(lastHit) && lastHit === lastTok) hits = hits.slice(0, -1);
    }
    return hits[hits.length - 1][1];
  };
  const branchDistrict = (branch) => {
    const b = clean(branch);
    if (b.includes('-')) {
      const hits = findDistricts(b.slice(b.lastIndexOf('-') + 1));
      if (hits.length) return hits[hits.length - 1][1];
    }
    const hits = findDistricts(b);
    return hits.length === 1 ? hits[0][1] : null;
  };

  const parseDate = s => {
    const t = toEn(clean(s));
    if (!t) return { d: null, imp: false };
    let y, m, day;
    let mm = t.match(/(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
    if (mm) { y = +mm[1]; m = +mm[2]; day = +mm[3]; }
    else {
      mm = t.match(/(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})/);
      if (mm) { day = +mm[1]; m = +mm[2]; y = +mm[3]; }
      else {
        for (const [k, v] of Object.entries(D.BN_MONTHS)) {
          if (t.toLowerCase().includes(k)) {
            const nums = t.match(/\d+/g) || [];
            if (nums.length >= 2) {
              const yr = nums.find(x => x.length === 4), dy = nums.find(x => x.length <= 2);
              if (yr && dy) { y = +yr; m = v; day = +dy; break; }
            }
          }
        }
      }
    }
    if (!y || !m || !day) return { d: null, imp: false };
    const dt = new Date(y, m - 1, day);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== day) return { d: null, imp: true };
    return { d: dt, imp: false, y, m, day };
  };
  const parseDateTime = s => {
    const t = toEn(clean(s));
    const p = parseDate(t);
    if (!p.d) return null;
    const tm = t.match(/(\d{1,2}):(\d{2})\s*(am|pm|এএম|পিএম)?/i);
    if (tm) {
      let h = +tm[1], mi = +tm[2], ap = (tm[3] || '').toLowerCase();
      if ((ap === 'pm' || ap === 'পিএম') && h < 12) h += 12;
      if ((ap === 'am' || ap === 'এএম') && h === 12) h = 0;
      p.d.setHours(h, mi, 0, 0);
    }
    return p.d;
  };
  const ageOn = (dob, ref) => {
    if (!dob || !ref) return null;
    let a = ref.getFullYear() - dob.getFullYear();
    if (ref.getMonth() < dob.getMonth() || (ref.getMonth() === dob.getMonth() && ref.getDate() < dob.getDate())) a--;
    return a;
  };
  const phoneProblem = p => {
    let n = toEn(p).replace(/\D/g, '');
    if (!n) return false;
    if (n.startsWith('880')) n = n.slice(2);
    if (!/^01[3-9]\d{8}$/.test(n)) return true;
    const tail = n.slice(3);
    if (new Set(tail).size === 1) return true;
    if ('0123456789'.includes(tail) || '9876543210'.includes(tail)) return true;
    return new Set(n.slice(2)).size <= 2;
  };
  const isPlaceholder = v => {
    const t = clean(v);
    if (!t || isNA(t)) return false;
    if (/^(test|testing|abc|abcd|xyz|asdf|qwerty|demo|sample|name|nam|na|none|nil|x+|ক+|খ+|অ+|[.\-_/,\s]+|\d+)$/i.test(t)) return true;
    return skel(t).length === 0 && !/[A-Za-z]{2}/.test(t);
  };
  const titleGender = s => {
    const t = clean(s);
    if (!t) return null;
    if (/^\s*(মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোছাম্মৎ|মোসাম্মৎ|মোসাম্মাত|মিসেস|mst(?:\.|\b)|mosammat|mrs(?:\.|\b))/i.test(t)) return 'F';
    if (/^\s*(মোঃ|মো:|মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|md(?:\.|\b)|mohammad|mohammed|muhammad)/i.test(t)) return 'M';
    return null;
  };
  const eduYears = s => {
    const t = clean(s);
    if (!t || /প্রযোজ্য/.test(t)) return null;
    if (/স্নাতকোত্তর|মাস্টার্স|কামিল|পিএইচডি|দাওরা/.test(t)) return 16;
    if (/স্নাতক|অনার্স|ডিগ্রি|ফাজিল|বিএসসি|বিএ|বিবিএ/.test(t)) return 14;
    if (/এইচএসসি|আলিম|উচ্চ মাধ্যমিক|ডিপ্লোমা/.test(t)) return 12;
    if (/এসএসসি|দাখিল|মাধ্যমিক/.test(t)) return 10;
    if (/প্লে|নার্সারি|কেজি|প্রাক/.test(t)) return 0;
    const m = toEn(t).match(/\d+/);
    if (m) { const n = +m[0]; return /শিক্ষার্থী/.test(t) ? Math.max(0, n - 1) : n; }
    if (/পঞ্চম|প্রাথমিক/.test(t)) return 5;
    if (/অষ্টম|জেএসসি/.test(t)) return 8;
    return null;
  };
  const parseAgeBand = raw => {
    const t = clean(raw);
    if (!t || isNA(t)) return null;
    const nums = (toEn(t).match(/\d+/g) || []).map(Number);
    if (nums.length >= 2) return [nums[0], nums[1]];
    if (nums.length === 1) return /উপর|উপের|ঊর্ধ্ব|বেশি|বশী/.test(t) ? [nums[0], 200] : [0, nums[0]];
    return null;
  };
  const mapOcc = s => {
    const t = clean(s);
    if (!t || isNA(t)) return null;
    if (/সরকারি চাকরি/.test(t)) return 'govt_job';
    if (/বেসরকারি চাকরি/.test(t)) return 'private_job';
    if (/গার্মেন্টস/.test(t)) return 'garment';
    if (/দিনমজুর/.test(t)) return 'day_labor';
    if (/রিকশা|ভ্যান/.test(t)) return 'rickshaw';
    if (/পরিবহন/.test(t)) return 'transport';
    if (/হোটেল|রেস্টুরেন্ট/.test(t)) return 'hotel';
    if (/গৃহকর্মী/.test(t)) return 'domestic';
    if (/কৃষি|কৃষক|চাষ/.test(t)) return 'farming';
    if (/ব্যবসা/.test(t)) return 'business';
    if (/ছাত্র|ছাত্রী|শিক্ষার্থী/.test(t)) return 'student';
    if (/শিক্ষানবিশ/.test(t)) return 'trainee';
    if (/বেকার|কর্মহীন/.test(t)) return 'unemployed';
    if (/অবসরপ্রাপ্ত|পেনশন/.test(t)) return 'retired';
    if (/বয়স্ক|বয়স্ক|অক্ষম|অসুস্থ/.test(t)) return 'elderly';
    if (/গৃহিণী|গৃহিনী/.test(t)) return 'housewife';
    if (/অন্যান্য/.test(t)) return 'other';
    return null;
  };
  const mapRel = s => {
    const r = clean(s);
    if (!r || isNA(r)) return '';
    if (/^(ী|্রী)$/.test(r) || /স্বামী|স্ত্রী|spouse|husband|wife/i.test(r)) return 'spouse';
    if (/নিজ|আবেদনকারী|প্রধান|self|head/i.test(r)) return 'self';
    if (/পুত্রবধূ|জামাতা|ছেলের বউ|ছেলের বৌ|child_in_law/i.test(r)) return 'child_in_law';
    if (/ভাতিজা|ভাতিজি|ভাগ্নে|ভাগ্নি|sibling_child/i.test(r)) return 'sibling_child';
    if (/নাতি|নাতনি|নাতিন|নাতনী|grandchild/i.test(r)) return 'grandchild';
    if (/দাদা|দাদী|দাদি|নানা|নানী|নানি|grandparent/i.test(r)) return 'grandparent';
    if (/শ্বশুর|শাশুড়ি|শ্বাশুড়ি|parent_in_law/i.test(r)) return 'parent_in_law';
    if (/দেবর|ননদ|শ্যালক|শ্যালিকা|ভাবী|দুলাভাই|sibling_in_law/i.test(r)) return 'sibling_in_law';
    if (/গৃহকর্মী|domestic/i.test(r)) return 'domestic_worker';
    if (/কন্যা|পুত্র|ছেলে|মেয়ে|মেয়ে|সন্তান|child|son|daughter/i.test(r)) return 'child';
    if (/পিতা|মাতা|বাবা|মা|parent|father|mother/i.test(r)) return 'parent';
    if (/ভাই|বোন|sibling/i.test(r)) return 'sibling';
    return 'other';
  };
  const mapMarital = s => {
    const m = clean(s);
    if (!m || isNA(m)) return '';
    if (/অবিবাহিত|single/i.test(m)) return 'single';
    if (/বিধবা|বিপত্নীক|widow/i.test(m)) return 'widowed';
    if (/তালাক|divorce/i.test(m)) return 'divorced';
    if (/বিচ্ছিন্ন|পরিত্যক্তা|নিগৃহীতা|পৃথক|separat/i.test(m)) return 'separated';
    if (/বিবাহিত|married/i.test(m)) return 'married';
    return '';
  };
  const mapYesNo = s => {
    if (typeof s === 'boolean') return s;
    const t = clean(s);
    if (!t || isNA(t)) return null;
    if (/^(1|true|yes|হ্যাঁ|হাঁ|হা|হ্যা)$/i.test(t) || t.startsWith('হ্য')) return true;
    if (/^(0|false|no|না|নাই)$/i.test(t)) return false;
    return null;
  };
  const mapHealth = s => {
    const t = clean(s);
    if (!t || isNA(t)) return '';
    if (/সম্পূর্ণ অক্ষম|^অক্ষম$/.test(t)) return 'incapable';
    if (/আংশিক/.test(t)) return 'partial';
    if (/প্রতিবন্ধী/.test(t)) return 'disabled';
    if (/কর্মক্ষম/.test(t)) return 'capable';
    return '';
  };
  const mapLocation = s => {
    const l = clean(s);
    if (!l) return '';
    if (/সিটি কর্পোরেশন|সিটি|city/i.test(l)) return 'city';
    if (/পৌরসভা|pourashava|municipality/i.test(l)) return 'pourashava';
    if (/উপজেলা শহর|কেন্দ্রীয় উপজেলা|upazila.*town/i.test(l)) return 'upazila_town';
    if (/ক্যান্টনমেন্ট|সেনানিবাস|cantonment/i.test(l)) return 'cantonment';
    if (/ইউনিয়ন|ইউনিয়ন|পল্লী|গ্রাম|union|rural/i.test(l)) return 'rural';
    return '';
  };
  const simpleHash = s => {
    if (!s) return '';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };
  const nm = x => (x && (x.name_bn || x.name_en)) ? (x.name_bn || x.name_en) : ('লাইন ' + (x ? toBn(x.line) : ''));

  KN.utils = {
    savePrefs, loadSS, saveSS, toEn, toBn, esc, clean, wait, isPreviewPath, tkBn,
    showToast, copyTxt, getSnap, setSnap, getCheckedMap, setCheckedEntry,
    getPendingRet, setPendingRet, getRootVm, walkVue, readListPagination,
    readVueListItems, findNextPageBtn, directVueJump, isNA, parseIntBn,
    parseFloatBn, skel, personKey, seqRatio, trStrip, trBnClean, bnClasses,
    enClasses, nameMatch, sameDistrict, escRe, findDistricts, addressDistrict,
    branchDistrict, parseDate, parseDateTime, ageOn, phoneProblem, isPlaceholder,
    titleGender, eduYears, parseAgeBand, mapOcc, mapRel, mapMarital, mapYesNo,
    mapHealth, mapLocation, simpleHash, nm
  };
})();
