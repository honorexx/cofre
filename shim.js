/* Ponte de armazenamento do Cofre fora do Claude: implementa a mesma interface
   (claude.use('db') / claude.use('user')) usando a API /api/data com PIN. */
(function () {
  const KEY = 'cofre-pin';
  const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) {} };
  let pin = lsGet(KEY), pinReady = null;

  async function api(method, body) {
    const r = await fetch('/api/data', { method, headers: { 'content-type': 'application/json', 'x-cofre-pin': pin || '' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    if (r.status === 401) { lsSet(KEY, null); pin = null; const e = new Error('pin'); e.code = 'pin'; throw e }
    if (!r.ok) { const e = new Error('http ' + r.status); e.code = 'http'; throw e }
    return r.json();
  }

  function askPin() {
    if (pinReady) return pinReady;
    pinReady = new Promise(resolve => {
      const st = document.createElement('style');
      st.textContent = `#pinGate{position:fixed;inset:0;z-index:999;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(120% 80% at 50% 0%,#1d3a2a 0%,#0c1712 60%);color:#eef5ef;font-family:inherit;touch-action:none}
      #pinGate .bx{width:100%;max-width:340px;text-align:center}#pinGate .lg{width:64px;height:64px;border-radius:18px;margin:0 auto 18px;display:block;box-shadow:0 12px 40px rgba(143,227,171,.18)}
      #pinGate h1{font-size:24px;font-weight:500;margin:0 0 6px;letter-spacing:-.02em}#pinGate p{margin:0 0 22px;color:#9fb3a6;font-size:14px}
      #pinGate .dots{display:flex;gap:14px;justify-content:center;margin-bottom:22px}#pinGate .dots i{width:14px;height:14px;border-radius:50%;border:1.5px solid #5d7a68;transition:background .15s,transform .15s}#pinGate .dots i.on{background:#8fe3ab;border-color:#8fe3ab;transform:scale(1.1)}
      #pinGate .kp{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}#pinGate .kp button{height:64px;border-radius:20px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);color:inherit;font-size:24px;font-family:inherit;-webkit-tap-highlight-color:transparent}#pinGate .kp button:active{background:rgba(143,227,171,.2)}
      #pinGate .kp .gh{background:none;border:none;font-size:15px;color:#9fb3a6}#pinGate .err{min-height:20px;color:#ff8a7a;font-size:13px;margin-top:14px}
      #pinGate.shake .dots{animation:pg .4s}@keyframes pg{20%,60%{transform:translateX(-10px)}40%,80%{transform:translateX(10px)}}`;
      document.head.appendChild(st);
      const g = document.createElement('div'); g.id = 'pinGate';
      g.innerHTML = `<div class="bx"><img class="lg" src="/icons/icon-192.png" alt=""><h1>Cofre</h1><p>Digite seu PIN</p><div class="dots"></div><div class="kp">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-n="${n}">${n}</button>`).join('')}<button type="button" class="gh" data-x>Apagar</button><button type="button" data-n="0">0</button><button type="button" class="gh" data-ok>Entrar</button></div><div class="err"></div></div>`;
      const show = () => document.body.appendChild(g); document.body ? show() : document.addEventListener('DOMContentLoaded', show);
      let v = ''; const LEN = 4;
      const draw = () => { g.querySelector('.dots').innerHTML = Array.from({ length: LEN }, (_, i) => `<i class="${i < v.length ? 'on' : ''}"></i>`).join('') }; draw();
      const tryPin = async () => {
        if (!v) return; pin = v; g.querySelector('.err').textContent = '';
        try { await api('GET'); lsSet(KEY, pin); g.style.transition = 'opacity .3s'; g.style.opacity = 0; setTimeout(() => g.remove(), 300); resolve(); }
        catch (e) { v = ''; draw(); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); g.querySelector('.err').textContent = e.code === 'pin' ? 'PIN incorreto' : 'Sem conexão. Tente de novo.'; if (navigator.vibrate) navigator.vibrate(80) }
      };
      g.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n != null && v.length < LEN) { v += b.dataset.n; draw(); if (v.length === LEN) tryPin() } else if ('x' in b.dataset) { v = v.slice(0, -1); draw() } else if ('ok' in b.dataset) tryPin() });
      document.addEventListener('keydown', e => { if (!document.getElementById('pinGate')) return; if (/^\d$/.test(e.key) && v.length < LEN) { v += e.key; draw(); if (v.length === LEN) tryPin() } else if (e.key === 'Backspace') { v = v.slice(0, -1); draw() } else if (e.key === 'Enter') tryPin() });
    }).then(() => { pinReady = null });
    return pinReady;
  }

  async function ensurePin() { if (pin) { try { await api('GET'); return } catch (e) { if (e.code !== 'pin') return } } await askPin() }

  const db = {
    collection() {
      return {
        doc(id) { return { set: async data => { try { return await api('PUT', { id, data }) } catch (e) { if (e.code === 'pin') { await askPin(); return api('PUT', { id, data }) } throw e } } } },
        onSnapshot(cb) {
          let busy = false;
          const pull = async () => {
            if (busy) return; busy = true;
            try { const { docs } = await api('GET'); cb({ docs: Object.entries(docs || {}).map(([id, d]) => ({ id, exists: true, data: () => d })), metadata: { fromCache: false } }) }
            catch (e) { if (e.code === 'pin') { await askPin(); busy = false; return pull() } }
            busy = false;
          };
          pull(); const t = setInterval(() => { if (document.visibilityState === 'visible') pull() }, 45000);
          document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull() });
          return () => clearInterval(t);
        }
      };
    }
  };
  window.claude = { use: async name => { if (name === 'db') { await ensurePin(); return db } if (name === 'user') return { id: async () => 'me' }; throw Object.assign(new Error('unsupported'), { code: 'unsupported' }) } };
  const showErr = m => { try { let d = document.getElementById('cofreErr'); if (!d) { d = document.createElement('div'); d.id = 'cofreErr'; d.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:9999;background:#b42318;color:#fff;font:13px/1.35 system-ui;padding:10px 12px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.3)'; d.onclick = () => d.remove(); document.body.appendChild(d) } d.textContent = 'Erro: ' + m + ' (toque para fechar e me mande um print)' } catch (e) {} };
  addEventListener('error', e => showErr((e.message || 'desconhecido') + (e.lineno ? ' @' + e.lineno : '')));
  addEventListener('unhandledrejection', e => showErr(String(e.reason && e.reason.message || e.reason)));
  window.cofreLogout = () => { lsSet(KEY, null); location.reload() };
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();
