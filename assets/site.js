(function () {
  'use strict';

  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(window.location.href); } catch (e) {}
    return;
  }

  const en = document.documentElement.lang === 'en';
  const RELEASES = 'https://github.com/joddoo-app/releases/releases/download/';
  const POLICY = 'policy_ok_22';
  const dl = document.getElementById('dl');
  const count = document.getElementById('count');

  if (dl) {
    const paused = 'paused' in dl.dataset;
    const status = document.getElementById('download-status');
    const history = document.getElementById('new-release');
    const releases = new Map();
    const published = [...document.querySelectorAll('[data-release]')].map(n => n.dataset.release);
    function addRelease(rel) {
      const tag = String(rel.tag_name).replace(/^v/, '');
      if (!history || !/^\d+\.\d+\.\d+$/.test(tag) || rel.draft || rel.prerelease ||
          published.includes(tag) || releases.has(tag) || tag.localeCompare(published[0], 'en', {numeric:true}) < 0) return;
      releases.set(tag, rel);
      history.replaceChildren();
      const versions = [...releases.keys()].sort((a,b) => b.localeCompare(a, 'en', {numeric:true}));
      for (const version of versions.slice(0, 1)) {
        const raw = String(releases.get(version).body || '').replace(/\r/g, '');
        const sections = raw.split(/^#{0,4}\s*(?:English|EN)\s*$/im);
        const text = (en && sections[1] ? sections[1] : sections[0]).split('\n')
          .filter(line => !/https?:|[a-f0-9]{64}|@/i.test(line)).map(line => line.replace(/^[#*\s-]+/, '').trim()).filter(Boolean).slice(0,4).join(' ');
        const row = document.createElement('p');
        const title = document.createElement('b');
        title.textContent = version;
        row.append(title, ' ');
        if (text) {
          const body = document.createElement('span');
          body.lang = /[ก-๙]/.test(text) ? 'th' : 'en';
          if (en && body.lang === 'th') row.append('Release notes in Thai · ');
          body.textContent = text.length > 360 ? text.slice(0,357) + '…' : text;
          row.append(body);
        }
        const link = document.createElement('a');
        link.href = 'https://github.com/joddoo-app/releases/releases/tag/v' + version;
        link.textContent = en ? 'Full notes' : 'อ่านเพิ่มเติม';
        row.append(' ', link);
        history.append(row);
      }
      history.hidden = false;
      history.nextElementSibling.hidden = true;
    }
    const dataUrl = 'https://raw.githubusercontent.com/joddoo-app/joddoo-app.github.io/download-history/latest.json';
    const storageKey = 'jd-release-v2';
    const archiveUrl = 'https://raw.githubusercontent.com/joddoo-app/joddoo-app.github.io/download-history/downloads.json';
    const liveUrl = 'https://api.github.com/repos/joddoo-app/releases/releases?per_page=100';
    const liveKey = 'jd-live-v2';
    let active = null;
    let live = 0;
    function showCount() {
      const n = Math.max(active ? active.downloads : 0, live).toLocaleString(en ? 'en-GB' : 'th-TH');
      count.textContent = en ? n + ' APK downloads' : 'ดาวน์โหลดแล้ว ' + n + ' ครั้ง';
    }
    function applySnapshot(data) {
      if (!data || typeof data.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(data.version) ||
          !Number.isSafeInteger(data.downloads) || data.downloads <= 0 ||
          !Number.isSafeInteger(data.size) || data.size <= 0 || !Number.isFinite(Date.parse(data.published))) return false;
      if (active && Date.parse(data.published) < Date.parse(active.published)) return false;
      active = {...data, downloads:Math.max(data.downloads, active ? active.downloads : 0)};
      const tag = data.version;
      const mb = (data.size / 1048576).toFixed(1);
      const date = new Date(data.published).toLocaleDateString(en ? 'en-GB' : 'th-TH', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok'
      });
      if (!paused) dl.href = RELEASES + 'v' + tag + '/JodDoo-' + tag + '.apk';
      document.getElementById('ver').textContent = (en ? 'Version ' : 'เวอร์ชัน ') + tag + ' · ' + mb + ' MB · ' + (en ? 'Android 9 or later' : 'Android 9 ขึ้นไป');
      document.getElementById('release-info').textContent = en ? 'Version ' + tag + ' · Updated ' + date : 'เวอร์ชัน ' + tag + ' · อัปเดต ' + date;
      showCount();
      if (Array.isArray(data.notes)) {
        for (const rel of data.notes.slice(0,4)) {
          if (rel && typeof rel.tag_name === 'string' && typeof rel.body === 'string') addRelease(rel);
        }
      }
      return true;
    }
    applySnapshot({version:dl.dataset.version, size:Number(dl.dataset.size), published:dl.dataset.published, downloads:Number(count.dataset.total)});
    try { applySnapshot(JSON.parse(localStorage.getItem(storageKey))); } catch {}
    async function refreshLive() {
      try {
        const saved = JSON.parse(localStorage.getItem(liveKey));
        if (Number.isSafeInteger(saved?.total) && saved.total > live) { live = saved.total; showCount(); }
        const age = Date.now() - saved?.at;
        if (age >= 0 && age < 300000) return;
      } catch {}
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let at = Date.now() - 240000;
      try {
        const [archive, releases] = await Promise.all([archiveUrl, liveUrl].map(async url => {
          const response = await fetch(url, {cache:'no-cache', credentials:'omit', signal:controller.signal});
          if (!response.ok) throw new Error();
          return response.json();
        }));
        const counts = new Map(Object.entries(archive));
        for (const release of releases) {
          for (const asset of release.assets) {
            if (!/\.apk$/i.test(asset.name) || asset.created_at < '2026-12-21T20:05:41Z') continue;
            const id = String(asset.id);
            counts.set(id, Math.max(counts.get(id) || 0, asset.download_count));
          }
        }
        let total = 0;
        for (const n of counts.values()) {
          if (!Number.isSafeInteger(n) || n < 0) throw new Error();
          total += n;
        }
        if (total > live) { live = total; showCount(); }
        at = Date.now();
      } catch {} finally {
        clearTimeout(timer);
        try { localStorage.setItem(liveKey, JSON.stringify({total:live, at})); } catch {}
      }
    }
    let checked = 0;
    async function refresh() {
      checked = Date.now();
      refreshLive();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(dataUrl, {cache:'no-cache', credentials:'omit', signal:controller.signal});
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!applySnapshot(data)) return;
        status.hidden = true;
        try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch {}
      } catch {
        if (paused) return;
        status.hidden = false;
        status.textContent = en ? 'Showing saved release details. ' : 'กำลังแสดงข้อมูลรุ่นที่บันทึกไว้ ';
        const link = document.createElement('a');
        link.href = 'https://github.com/joddoo-app/releases/releases/latest';
        link.textContent = en ? 'Check GitHub' : 'ตรวจสอบบน GitHub';
        status.append(link);
      } finally {
        clearTimeout(timer);
      }
    }
    refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - checked >= 300000) refresh();
    });
    setInterval(() => {
      if (!document.hidden && Date.now() - checked >= 300000) refresh();
    }, 300000);

    const t = en ? {
      title: 'Terms of use and privacy policy',
      lead: 'Some phone models may not show the JodDoo icon on the car screen even when Android Auto connects.',
      loading: 'Loading…',
      failed: 'Couldn’t load the policy. ',
      open: 'Read it on its own page',
      scroll: 'Scroll to the end to continue',
      agree: 'I have read and accept the terms of use and privacy policy',
      go: 'Accept and download',
      cancel: 'Cancel',
    } : {
      title: 'ข้อตกลงการใช้งานและนโยบายความเป็นส่วนตัว',
      lead: 'JodDoo อาจยังไม่รองรับมือถือทุกรุ่น แม้เชื่อมต่อ Android Auto ได้ ไอคอนแอปก็อาจไม่ปรากฏบนจอรถ',
      loading: 'กำลังโหลด…',
      failed: 'โหลดข้อตกลงไม่ได้ ',
      open: 'เปิดอ่านในหน้าของมันเอง',
      scroll: 'เลื่อนอ่านให้จบเพื่อไปต่อ',
      agree: 'ฉันอ่านและยอมรับข้อตกลงการใช้งานและนโยบายความเป็นส่วนตัวแล้ว',
      go: 'ยอมรับและดาวน์โหลด',
      cancel: 'ยกเลิก',
    };
    const accepted = () => { try { return localStorage.getItem(POLICY) === '1'; } catch (e) { return false; } };
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };

    let dialog = null;
    let load = null;
    const build = () => {
      dialog = el('dialog', 'consent');
      dialog.setAttribute('aria-labelledby', 'consent-title');
      const head = el('div', 'consent-head');
      const h = el('h2', '', t.title);
      h.id = 'consent-title';
      head.append(h, el('p', '', t.lead));
      const body = el('div', 'consent-body');
      body.tabIndex = 0;
      const note = el('p', 'consent-note');
      const foot = el('div', 'consent-foot');
      const hint = el('small', 'consent-hint', t.scroll);
      const label = el('label', 'consent-agree');
      const box = el('input');
      box.type = 'checkbox';
      label.append(box, el('span', '', t.agree));
      const actions = el('div', 'consent-actions');
      const cancel = el('button', 'btn text', t.cancel);
      const go = el('button', 'btn filled', t.go);
      cancel.type = go.type = 'button';
      actions.append(cancel, go);
      foot.append(hint, label, actions);
      dialog.append(head, body, foot);

      const checkEnd = () => {
        if (body.scrollTop + body.clientHeight >= body.scrollHeight - 24) {
          box.disabled = false;
          hint.hidden = true;
        }
      };
      body.addEventListener('scroll', checkEnd);
      box.addEventListener('change', () => { go.disabled = !box.checked; });
      cancel.addEventListener('click', () => dialog.close());
      go.addEventListener('click', () => {
        try { localStorage.setItem(POLICY, '1'); } catch (e) {}
        dialog.close();
        if (dl.href.startsWith(RELEASES) || dl.href.startsWith('https://github.com/joddoo-app/releases/')) location.href = dl.href;
      });
      document.body.append(dialog);

      let asked = false;
      load = () => {
        if (asked) return;
        asked = true;
        note.textContent = t.loading;
        body.replaceChildren(note);
        box.checked = false;
        box.disabled = go.disabled = true;
        hint.hidden = false;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        fetch('policy.html', { cache: 'no-cache', signal: controller.signal })
          .then(r => r.ok ? r.text() : Promise.reject())
          .then(html => {
            const page = new DOMParser().parseFromString(html, 'text/html');
            const parts = page.querySelectorAll('main .summary, main .doc');
            if (!parts.length) throw new Error();
            const tags = new Set(['A', 'B', 'I', 'STRONG', 'EM', 'BR', 'DIV', 'SECTION', 'H1', 'H2', 'H3', 'P', 'UL', 'OL', 'LI', 'SPAN', 'svg', 'path']);
            const attrs = new Set(['class', 'id', 'aria-hidden', 'aria-label', 'viewBox', 'd', 'href']);
            parts.forEach(p => [p, ...p.querySelectorAll('*')].forEach(el => {
              if (el !== p && !tags.has(el.tagName)) { el.remove(); return; }
              [...el.attributes].forEach(a => {
                if (!attrs.has(a.name) || (a.name === 'href' && !/^(#|https:\/\/|mailto:)/i.test(a.value.trim()))) el.removeAttribute(a.name);
              });
            }));
            body.replaceChildren(...[...parts].map(p => document.importNode(p, true)));
            body.querySelectorAll('a[href^="#"]').forEach(a => a.removeAttribute('href'));
            body.scrollTop = 0;
            checkEnd();
          })
          .catch(() => {
            asked = false;
            note.textContent = t.failed;
            const a = el('a', '', t.open);
            a.href = 'policy.html';
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            note.append(a);
            box.disabled = false;
            hint.hidden = true;
          })
          .finally(() => clearTimeout(timer));
      };
    };

    if (!paused) dl.addEventListener('click', e => {
      if (accepted() || typeof HTMLDialogElement === 'undefined') return;
      e.preventDefault();
      if (!dialog) build();
      load();
      dialog.showModal();
    });
  }

  const form = document.getElementById('report');
  if (form) {
    const KEY = 'AIzaSyBmBVDQ7K1BLmD_aLMBemDLNdXtdjQKW1g';
    const DOC = 'projects/joddoo-rbb/databases/(default)/documents';
    const EMAIL = 'support.joddoo@gmail.com';
    const status = document.getElementById('status');
    const send = document.getElementById('send');
    const m = en ? {
      fill: 'Please fill in: ',
      names: { topic: 'topic', details: 'a description of the problem', phone: 'phone', car: 'car or head unit', version: 'JodDoo version', contact: 'how to reach you' },
      sending: 'Sending…',
      sent: 'Sent. Thank you! Please keep an eye out for updates. We will work on the problem you found for the next version.',
      failed: 'Couldn\'t send. Check your connection and try again, or email ',
      slow: 'No answer from the server. Try again, or email ',
      busy: 'Many reports are coming in right now. Wait a minute and try again, or email ',
      down: 'Reports can\'t be received right now. Try again later, or email ',
      again: 'Press Send once more to confirm.',
      wait: 'Please wait a moment before sending again.',
    } : {
      fill: 'กรอกให้ครบก่อนส่ง: ',
      names: { topic: 'เรื่องที่พบ', details: 'รายละเอียดอาการที่พบ', phone: 'รุ่นมือถือ', car: 'รุ่นรถหรือจอรถ', version: 'เวอร์ชัน JodDoo', contact: 'ช่องทางติดต่อกลับ' },
      sending: 'กำลังส่ง…',
      sent: 'ส่งเรื่องแล้ว ขอบคุณครับ ติดตามอัปเดตเรื่อย ๆ นะครับ ปัญหาที่ท่านเจอเราจะปรับปรุงในเวอร์ชันถัดไป',
      failed: 'ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง หรือส่งอีเมลถึง ',
      slow: 'ระบบยังไม่ตอบ ลองกดส่งอีกครั้ง หรือส่งอีเมลถึง ',
      busy: 'ตอนนี้มีเรื่องเข้ามาหลายเรื่อง รอ 1 นาทีแล้วกดส่งอีกครั้ง หรือส่งอีเมลถึง ',
      down: 'ตอนนี้ระบบรับเรื่องไม่ได้ ลองใหม่ภายหลัง หรือส่งอีเมลถึง ',
      again: 'กดส่งอีกครั้งเพื่อยืนยัน',
      wait: 'รอสักครู่ก่อนส่งเรื่องถัดไป',
    };
    const limits = { topic: 60, details: 3000, phone: 100, car: 100, version: 20, contact: 150 };
    const say = (text, cls) => { status.textContent = text; status.className = 'status' + (cls ? ' ' + cls : ''); };
    const offerEmail = text => {
      const line = document.createElement('span');
      const link = document.createElement('a');
      link.href = 'mailto:' + EMAIL;
      link.textContent = EMAIL;
      link.addEventListener('click', () => {
        const body = Object.keys(limits).map(k => m.names[k] + ': ' + form[k].value.trim()).join('\r\n');
        const full = 'mailto:' + EMAIL + '?' + new URLSearchParams({ subject: 'JodDoo', body }).toString().replace(/\+/g, '%20');
        link.href = full.length < 2000 || /Android|iPhone/.test(navigator.userAgent) ? full : 'mailto:' + EMAIL;
      });
      line.append(text, link);
      say('', 'err');
      status.append(line);
    };
    const clean = (v, max) => String(v || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
    const kept = () => new URLSearchParams(location.hash.slice(1));
    const asked = new URLSearchParams(location.search);
    const q = kept().has('v') ? kept() : asked;
    const fromApp = /^[0-9.]{1,20}$/.test(q.get('v') || '');
    if (fromApp && q === asked) window.history.replaceState(null, '', location.pathname + '#' + q);
    window.addEventListener('hashchange', () => {
      if (!kept().has('v') || String(kept()) === String(q)) return;
      form.reset();
      location.reload();
    });
    if (fromApp) form.version.value = q.get('v');
    if (q.get('phone')) form.phone.value = clean(q.get('phone'), 100);
    const helpTopics = new Map([
      ['issues', 'ติดตั้งไม่ได้ หรือ Play Protect บล็อก'], ['car', 'ไม่ขึ้นบนจอรถ'],
      ['devices', 'รุ่นมือถือและความเข้ากันได้'], ['trust', 'ความปลอดภัยและความเป็นส่วนตัว'],
      ['faq', 'คำถามทั่วไปและการใช้งาน']
    ]);
    const area = q.get('area');
    if (!fromApp && helpTopics.has(area)) form.topic.value = helpTopics.get(area);
    const askedTopic = q.get('topic');
    if (fromApp && askedTopic && [...form.topic.options].some(o => o.value && o.value === askedTopic)) form.topic.value = askedTopic;
    const info = fromApp ? clean(q.get('info'), 600) : '';
    const appPart = info ? '— ' + (en ? 'From the app' : 'ข้อมูลจากแอป') + ' —\n' + info : '';
    const fromAppLines = appPart.split('\n').map(line => line.trim());
    if (appPart && !form.details.value) form.details.value = '\n\n' + appPart;
    const language = document.querySelector('header .lang');
    const draftKey = 'jd-report-draft';
    if (fromApp) language.hash = q;
    else language.search = location.search;
    language.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      const draft = { app: appPart };
      for (const k of Object.keys(limits)) draft[k] = form[k].value;
      try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch {}
    });
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey));
      sessionStorage.removeItem(draftKey);
      if (draft) {
        for (const k of Object.keys(limits)) form[k].value = draft[k];
        form.details.value = draft.details.replace(draft.app, () => appPart);
      }
    } catch {}
    form.addEventListener('input', e => e.target.removeAttribute('aria-invalid'));
    const cooldown = 'jd-report-sent';
    let last = 0;
    const recent = () => {
      try { return Math.max(last, Number(localStorage.getItem(cooldown)) || 0); }
      catch { return last; }
    };

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (send.disabled) return;
      if (form.website.value) {
        form.website.value = '';
        say(m.again, 'err');
        return;
      }
      const elapsed = Date.now() - recent();
      if (elapsed >= 0 && elapsed < 30000) { say(m.wait, 'err'); return; }
      const fields = { source: { stringValue: fromApp ? 'app' : (en ? 'web-en' : 'web') } };
      const missing = [];
      for (const [k, max] of Object.entries(limits)) {
        const v = clean(form[k].value, max);
        const filled = k === 'details' ? v.split('\n').filter(line => !fromAppLines.includes(line.trim())).join('').trim().length >= 5 : v;
        if (filled) form[k].removeAttribute('aria-invalid');
        else { form[k].setAttribute('aria-invalid', 'true'); missing.push(k); }
        fields[k] = { stringValue: v };
      }
      if (missing.length) {
        say(m.fill + missing.map(k => m.names[k]).join(', '), 'err');
        form[missing[0]].focus();
        return;
      }
      send.disabled = true;
      say(m.sending);
      const early = Math.max(0, 3000 - performance.now());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), early + 20000);
      try {
        await new Promise(done => setTimeout(done, early));
        const start = crypto.getRandomValues(new Uint8Array(1))[0] % 8;
        let minute = Math.floor(Date.now() / 60000);
        let synced = false;
        for (let i = 0; i < 8; i++) {
          const slot = minute + '-' + ((start + i) % 8);
          const r = await fetch('https://firestore.googleapis.com/v1/' + DOC + ':commit?key=' + KEY, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            referrerPolicy: 'strict-origin',
            signal: controller.signal,
            body: JSON.stringify({ writes: [{
              update: { name: DOC + '/reports/' + slot, fields },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            }] }),
          });
          if (r.ok) break;
          if (r.status === 403 && !synced) {
            synced = true;
            const head = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
            const server = Math.floor(Date.parse(head.headers.get('Date')) / 60000);
            if (Number.isFinite(server) && server !== minute) {
              minute = server;
              i = -1;
              continue;
            }
          }
          if (r.status !== 409) throw new Error('down');
          if (i === 7) { offerEmail(m.busy); return; }
        }
        last = Date.now();
        try { localStorage.setItem(cooldown, String(last)); } catch {}
        form.reset();
        say(m.sent, 'ok');
      } catch (err) {
        offerEmail(err.name === 'AbortError' ? m.slow : err.message === 'down' ? m.down : m.failed);
      } finally {
        clearTimeout(timer);
        send.disabled = false;
      }
    });
    say('');
    send.disabled = false;
  }
})();

(function () {
  const toggle = document.querySelector('.menu-toggle');
  if (toggle) {
    const close = () => toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
    });
    document.addEventListener('click', event => {
      if (!toggle.contains(event.target)) close();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        close();
        toggle.focus();
      }
    });
    document.addEventListener('focusin', event => {
      if (!event.target.closest('header.top')) close();
    });
  }
  const en = document.documentElement.lang.startsWith('en');
  const search = document.getElementById('question');
  if (!search && document.getElementById('popular')) {
    function redirectHelp() {
      if (/^#(help|car-icons?|aa-developer|break-reminder|advanced|play-protect|(?:issues|devices|faq|trust|verify)(?:-\d+)?)$/.test(location.hash)) {
        location.replace('help.html' + location.hash);
      }
    }
    redirectHelp();
    window.addEventListener('hashchange', redirectHelp);
  }
  if (search) {
    const matches = document.getElementById('matches');
    const cards = document.querySelector('.topics');
    const panels = [...document.querySelectorAll('.help-page > section')];
    const alike = [
      [/[’‘]/g, "'"], [/wi[-‑]fi|ไวไฟ/g, 'wifi'], [/อั[พป]เด[ทต]/g, 'อัปเดต'], [/รีสตาร์[ทต]/g, 'รีสตาร์ต'],
      [/แคม(?:ป์|ป)?ปิ้ง/g, 'แคมป์ปิ้ง'], [/บนจอ/g, 'จอ'], [/หน้าจอรถ/g, 'จอรถ'], [/โทรศัพท์/g, 'มือถือ'],
      [/ถอนการติดตั้ง/g, 'ถอนแอป'], [/แป้นพิมพ์/g, 'คีย์บอร์ด'], [/แอนดรอย(?:ด์)?/g, 'android'],
      [/เน็ต(?:ฟลิก|ฟิก)(?:ซ์|ส์)?/g, 'netflix'], [/ยูทู[บป]/g, 'youtube'], [/ไอโฟน/g, 'iphone'], [/ซัมซุง/g, 'samsung'],
      [/เสี่?ยวหมี่|เซียวมี่/g, 'xiaomi'], [/อ[อ๊็]+[ปบ]โป้?/g, 'oppo'], [/วีโว่?/g, 'vivo'], [/เรียลมี/g, 'realme'],
      [/หัวเ[วห]่ย/g, 'huawei'], [/ออเนอร์/g, 'honor'], [/อินฟินิกซ์/g, 'infinix']
    ];
    const plain = text => alike.reduce((all, [from, to]) => all.replace(from, to), text.toLowerCase());
    const asked = text => {
      const short = text.replace(/ทำไม|ทำยังไง|ทำอย่างไร|ยังไง|อย่างไร|ได้ไหม|ได้มั้ย|ไหม|มั้ย|(?:ครับ|ค่ะ|คะ)$|\?/g, ' ').trim();
      return short || text;
    };
    const entries = [...document.querySelectorAll('.help-page details, .device-results, .verify .tile')].map(item => ({
      item,
      title: item.querySelector('summary, .label, h3').textContent.trim(),
      text: plain(item.textContent + ' ' + (item.dataset.words || ''))
    }));
    function showPanel(panel) {
      const group = panel?.id === 'verify' ? 'trust' : panel?.id;
      for (const section of panels) {
        section.hidden = section.id !== group && !(group === 'trust' && section.id === 'verify');
      }
      for (const link of cards.querySelectorAll('a')) {
        if (link.hash === '#' + group) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    function filter() {
      const query = asked(plain(search.value.trim()));
      cards.hidden = !!query;
      matches.replaceChildren();
      showPanel(null);
      if (!query) return;
      const words = query.split(/\s+/);
      let found = entries.filter(entry => words.every(word => entry.text.includes(word)));
      if (!found.length) found = entries.filter(entry => words.some(word => word.length > 2 && entry.text.includes(word)));
      found.sort((a,b) => Number(plain(b.title).includes(query)) - Number(plain(a.title).includes(query)));
      if (!found.length) {
        matches.textContent = en ? 'No matches. Try a shorter phrase.' : 'ไม่พบคำตอบ ลองใช้คำสั้นลง';
        const report = document.createElement('a');
        report.href = 'report.html';
        report.textContent = en ? 'Report a problem' : 'แจ้งปัญหา';
        matches.append(report);
      }
      for (const {item, title} of found) {
        const link = document.createElement('a');
        link.href = '#' + item.id;
        link.textContent = title;
        matches.append(link);
      }
    }
    function reveal() {
      const target = document.getElementById(location.hash.slice(1));
      const panel = panels.find(section => section.contains(target));
      if (target && !panel) return;
      search.value = '';
      cards.hidden = false;
      matches.replaceChildren();
      showPanel(panel);
      if (!panel) return;
      if (target instanceof HTMLDetailsElement) target.open = true;
      const focus = target.querySelector('summary') || target;
      if (!focus.matches('summary')) focus.tabIndex = -1;
      target.scrollIntoView({block:'start'});
      focus.focus({preventScroll:true});
    }
    search.addEventListener('input', filter);
    window.addEventListener('hashchange', reveal);
    document.querySelector('.help-page').addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (link && link.hash === location.hash) reveal();
    });
    showPanel(null);
    reveal();
  }


  const language = document.querySelector('header a.lang');
  if (language) {
    const url = new URL(language.href);
    const fromApp = url.hash;
    const sections = [...document.querySelectorAll('main > section[id], main .clause[id], main .part[id], main > form[id]')];
    const details = [...document.querySelectorAll('main details[id]')];
    function updateLanguage() {
      const line = Math.min(200, innerHeight * 0.35);
      const current = node => node.getBoundingClientRect().top <= line && node.getBoundingClientRect().bottom > 86;
      const visible = node => node.getBoundingClientRect().height && node.getBoundingClientRect().top < innerHeight && node.getBoundingClientRect().bottom > 86;
      const anchor = document.getElementById(location.hash.slice(1));
      let target = sections.filter(current).pop();
      if (anchor && anchor.closest('main') && visible(anchor) && (anchor.tagName !== 'DETAILS' || anchor.open)) target = anchor;
      const opened = details.filter(node => node.open && visible(node));
      const last = opened.find(node => node.matches(':focus-within')) || opened.find(current) || opened[0];
      if (last && !(target instanceof HTMLDetailsElement) && (!target || target.contains(last) || current(last))) target = last;
      if (target?.id === 'download') target = null;
      url.hash = fromApp || target?.dataset.other || target?.id || '';
      if (language.href !== url.href) language.href = url.href;
    }
    if (!search) {
      const showDetail = () => {
        const node = document.getElementById(location.hash.slice(1));
        if (node instanceof HTMLDetailsElement) {
          node.open = true;
          node.scrollIntoView({block:'start'});
        }
      };
      showDetail();
      window.addEventListener('hashchange', showDetail);
    }
    language.addEventListener('pointerdown', updateLanguage);
    language.addEventListener('focus', updateLanguage);
    window.addEventListener('hashchange', updateLanguage);
    window.addEventListener('scroll', updateLanguage, {passive:true});
    document.addEventListener('toggle', updateLanguage, true);
    updateLanguage();
  }


  const zoom = document.querySelectorAll('.shots img, .steps img, .step-shots img, .guide-grid img, .icon-guide img');
  if (zoom.length) {
    const viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    const photo = document.createElement('img');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = en ? 'Close ×' : 'ปิด ×';
    close.className = 'btn surface sm';
    viewer.append(photo, close);
    document.body.append(viewer);
    viewer.addEventListener('click', () => viewer.close());
    zoom.forEach(image => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'zoom';
      button.setAttribute('aria-label', (en ? 'Enlarge ' : 'ขยายภาพ ') + image.alt);
      image.replaceWith(button);
      button.append(image);
      button.addEventListener('click', () => {
        photo.src = image.src;
        photo.alt = image.alt;
        viewer.setAttribute('aria-label', image.alt);
        viewer.showModal();
      });
    });
  }

  const sections = [...document.querySelectorAll('main > section[id]')];
  const nav = [...document.querySelectorAll('#main-menu a[href^="#"]')];
  function updatePosition() {
    if (!nav.length) return;
    let id = 'download';
    const line = Math.max(140, 2 * innerHeight + window.scrollY - document.documentElement.scrollHeight);
    for (const section of sections) {
      if (!section.hidden && section.getBoundingClientRect().top <= line) id = section.id;
    }
    const key = ['features', 'shots', 'modes'].includes(id) ? 'features' : ['download', 'install', 'support'].includes(id) ? id : 'help';
    const support = document.querySelector('#main-menu a[href="support.html"]');
    const help = document.querySelector('#main-menu a[href="help.html"]');
    if (id === 'popular') help.setAttribute('aria-current', 'location');
    else help.removeAttribute('aria-current');
    if (id === 'support') support.setAttribute('aria-current', 'location');
    else support.removeAttribute('aria-current');
    nav.forEach(link => {
      if (link.hash === '#' + key) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', updatePosition, {passive:true});
  window.addEventListener('resize', updatePosition);
  updatePosition();
})();
