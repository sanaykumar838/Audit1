(() => {
  const VER = '1.22.6';
  const FILES = ['src/data.js', 'src/utils.js', 'src/rules.js', 'src/ui.js'];

  // Re-tapping bookmarklet when already running: restore popup immediately
  if (window.__KN_INSTALLED__ && window.__KN__ && window.__KN__.ui && typeof window.__KN__.ui.reopen === 'function') {
    window.__KN__.ui.reopen();
    return;
  }
  if (window.__KN_LOADING__) return;
  window.__KN_LOADING__ = true;

  const curSrc = (document.currentScript && document.currentScript.src) || '';
  const detectedBase = curSrc ? curSrc.replace(/audit\.js(\?.*)?$/i, '') : '';
  const BASE_PRIMARY = detectedBase || 'https://cdn.jsdelivr.net/gh/sanaykumar838/Audit1@main/';
  const BASE_FALLBACK = 'https://raw.githubusercontent.com/sanaykumar838/Audit1/main/';

  const KN = window.__KN__ = {
    ver: VER,
    base: BASE_PRIMARY,
    debug: { ver: VER, base: BASE_PRIMARY, loaded: [], errors: [], logs: [] },
    log(tag, msg) {
      this.debug.logs.push(`[${new Date().toTimeString().slice(0, 8)}] ${tag}: ${msg}`);
      if (this.debug.logs.length > 40) this.debug.logs.shift();
    },
    err(tag, e) {
      const m = `${tag} → ${(e && e.message) ? e.message : String(e)}`;
      this.debug.errors.push(m);
      if (this.debug.errors.length > 30) this.debug.errors.shift();
      this.log('ERR', m);
    }
  };

  const loadScriptTag = (url) => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.onload = () => { s.remove(); resolve(); };
    s.onerror = () => { s.remove(); reject(new Error('Script load failed: ' + url)); };
    document.head.appendChild(s);
  });

  const loadEvalFallback = async (url, file) => {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} (${file})`);
    const code = await resp.text();
    (0, eval)(`${code}\n//# sourceURL=kn-${file}`);
  };

  const loadOne = async (file) => {
    const q = `?v=${encodeURIComponent(VER)}`;
    const primaryUrl = BASE_PRIMARY + file + q;
    const fallbackUrl = BASE_FALLBACK + file + q;
    try {
      if (BASE_PRIMARY.includes('raw.githubusercontent.com')) {
        await loadEvalFallback(primaryUrl, file);
      } else {
        await loadScriptTag(primaryUrl);
      }
      KN.debug.loaded.push(file);
    } catch (e1) {
      KN.log('loader', `${file} primary failed, trying fallback`);
      await loadEvalFallback(fallbackUrl, file);
      KN.debug.loaded.push(file + ' (raw)');
    }
  };

  (async () => {
    try {
      for (const f of FILES) {
        await loadOne(f);
      }
      if (!KN.ui || typeof KN.ui.init !== 'function') {
        throw new Error('src/ui.js সঠিকভাবে লোড হয়নি');
      }
      KN.ui.init();
    } catch (e) {
      KN.err('loader', e);
      alert(`খানা নিরীক্ষা লোড এরর:\n${e.message}\nলোড হয়েছে: ${KN.debug.loaded.join(', ') || 'কোনোটি নয়'}`);
    } finally {
      window.__KN_LOADING__ = false;
    }
  })();
})();
