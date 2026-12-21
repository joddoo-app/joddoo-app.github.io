(function () {
  'use strict';

  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location.replace(window.location.href); } catch (e) {}
    return;
  }

  const en = document.documentElement.lang === 'en';
  const RELEASES = 'https://github.com/joddoo-app/releases/releases/download/';
  const POLICY = 'policy_ok_19';
  const dl = document.getElementById('dl');
  const count = document.getElementById('count');

  if (count) {
    const base = 425;
    const assets = new Map([['917655267', 2]]);
    const render = (partial = false) => {
      const sum = [...assets.values()].reduce((n, value) => n + value, base);
      const n = sum.toLocaleString(en ? 'en-GB' : 'th-TH');
      count.textContent = en ? `About ${n} APK downloads` : `ดาวน์โหลดแล้วประมาณ ${n} ครั้ง`;
      if (partial) count.textContent += en ? ' · Partial data' : ' · ข้อมูลบางส่วน';
      count.title = en ? 'Includes an estimated 425 earlier downloads. Repeat downloads count.' :
        'รวมยอดเดิมโดยประมาณ 425 ครั้ง นับการดาวน์โหลดซ้ำด้วย';
      count.hidden = false;
    };
    const merge = (id, value) => {
      if (/^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(value) && value >= 0)
        assets.set(String(id), Math.max(assets.get(String(id)) || 0, value));
    };
    const read = async url => {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      return response.json();
    };
    const snapshot = async () => {
      const file = await read('https://api.github.com/repos/joddoo-app/joddoo-app.github.io/contents/downloads.json?ref=download-history');
      const data = JSON.parse(atob(file.content));
      Object.entries(data).forEach(([id, value]) => merge(id, value));
      render();
    };
    const live = async () => {
      for (let page = 1; page <= 10; page++) {
        const list = await read(`https://api.github.com/repos/joddoo-app/releases/releases?per_page=100&page=${page}`);
        for (const rel of list) {
          for (const a of rel.assets || []) {
            if (/\.apk$/i.test(a.name) && a.created_at >= '2026-12-21T20:05:41Z') merge(a.id, a.download_count);
          }
        }
        render();
        if (list.length < 100) break;
      }
    };
    Promise.allSettled([snapshot(), live()]).then(results => {
      render(results.some(result => result.status === 'rejected'));
    });
  }

  if (dl) {
    fetch('https://api.github.com/repos/joddoo-app/releases/releases/latest')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(rel => {
        const apk = (rel.assets || []).find(a => /^JodDoo-[0-9.]+\.apk$/.test(a.name));
        if (!apk || typeof apk.browser_download_url !== 'string' || !apk.browser_download_url.startsWith(RELEASES)) return;
        dl.href = apk.browser_download_url;
        const ver = document.getElementById('ver');
        if (!ver) return;
        const mb = (apk.size / 1048576).toFixed(1);
        const date = new Date(rel.published_at).toLocaleDateString(en ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
        const tag = String(rel.tag_name).replace(/^v/, '');
        ver.textContent = en
          ? `Version ${tag} · ${mb} MB · ${date} · Android 8 or later`
          : `เวอร์ชัน ${tag} · ${mb} MB · ${date} · Android 8 ขึ้นไป`;
      })
      .catch(() => {});

    const t = en ? {
      title: 'Terms of use and privacy policy',
      lead: 'Please read to the end before downloading JodDoo.',
      loading: 'Loading…',
      failed: 'Couldn’t load the policy. ',
      open: 'Read it on its own page',
      scroll: 'Scroll to the end to continue',
      agree: 'I have read and accept the terms of use and privacy policy',
      go: 'Accept and download',
      cancel: 'Cancel',
    } : {
      title: 'ข้อตกลงการใช้งานและนโยบายความเป็นส่วนตัว',
      lead: 'โปรดอ่านให้จบก่อนดาวน์โหลด JodDoo',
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
    const build = () => {
      dialog = el('dialog', 'consent');
      dialog.setAttribute('aria-labelledby', 'consent-title');
      const head = el('div', 'consent-head');
      const h = el('h2', '', t.title);
      h.id = 'consent-title';
      head.append(h, el('p', '', t.lead));
      const body = el('div', 'consent-body');
      body.tabIndex = 0;
      const note = el('p', 'consent-note', t.loading);
      body.append(note);
      const foot = el('div', 'consent-foot');
      const hint = el('small', 'consent-hint', t.scroll);
      const label = el('label', 'consent-agree');
      const box = el('input');
      box.type = 'checkbox';
      box.disabled = true;
      label.append(box, el('span', '', t.agree));
      const actions = el('div', 'consent-actions');
      const cancel = el('button', 'btn text', t.cancel);
      const go = el('button', 'btn filled', t.go);
      cancel.type = go.type = 'button';
      go.disabled = true;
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

      fetch('policy.html', { cache: 'no-cache' })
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
          note.textContent = t.failed;
          const a = el('a', '', t.open);
          a.href = 'policy.html';
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          note.append(a);
          box.disabled = false;
          hint.hidden = true;
        });
    };

    dl.addEventListener('click', e => {
      if (accepted() || typeof HTMLDialogElement === 'undefined') return;
      e.preventDefault();
      if (!dialog) build();
      dialog.showModal();
    });
  }

  const form = document.getElementById('report');
  if (form) {
    const KEY = 'AIzaSyBmBVDQ7K1BLmD_aLMBemDLNdXtdjQKW1g';
    const DOC = 'projects/joddoo-rbb/databases/(default)/documents';
    const status = document.getElementById('status');
    const send = document.getElementById('send');
    const m = en ? {
      topic: 'Choose a topic first',
      details: 'Please add a few more details',
      sending: 'Sending…',
      sent: 'Sent. Thank you! The developer will read it soon.',
      failed: 'Couldn\'t send. Check your connection and try again.',
      wait: 'Please wait a moment before sending again.',
    } : {
      topic: 'เลือกเรื่องที่พบก่อน',
      details: 'เขียนรายละเอียดอีกนิด',
      sending: 'กำลังส่ง…',
      sent: 'ส่งเรื่องแล้ว ขอบคุณครับ ผู้พัฒนาจะอ่านและแก้ไขโดยเร็ว',
      failed: 'ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง',
      wait: 'รอสักครู่ก่อนส่งเรื่องถัดไป',
    };
    const say = (text, cls) => { status.textContent = text; status.className = 'status' + (cls ? ' ' + cls : ''); };
    const clean = (v, max) => String(v || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
    const q = new URLSearchParams(location.search);
    const fromApp = /^[0-9.]{1,20}$/.test(q.get('v') || '');
    if (fromApp) form.version.value = q.get('v');
    if (q.get('phone')) form.phone.value = clean(q.get('phone'), 100);
    const askedTopic = q.get('topic');
    if (fromApp && askedTopic && [...form.topic.options].some(o => o.value && o.value === askedTopic)) form.topic.value = askedTopic;
    const info = fromApp ? clean(q.get('info'), 600) : '';
    if (info && !form.details.value) form.details.value = '\n\n— ' + (en ? 'From the app' : 'ข้อมูลจากแอป') + ' —\n' + info;
    const opened = Date.now();
    const cooldown = 'jd-report-sent';
    let last = 0;
    const recent = () => {
      try { return Math.max(last, Number(localStorage.getItem(cooldown)) || 0); }
      catch { return last; }
    };

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (form.website.value || Date.now() - opened < 3000) return;
      if (send.disabled) return;
      const elapsed = Date.now() - recent();
      if (elapsed >= 0 && elapsed < 30000) { say(m.wait, 'err'); return; }
      const topic = clean(form.topic.value, 60);
      const details = clean(form.details.value, 3000);
      if (!topic) { say(m.topic, 'err'); return; }
      if (details.length < 5) { say(m.details, 'err'); return; }
      const fields = {
        topic: { stringValue: topic },
        details: { stringValue: details },
        source: { stringValue: fromApp ? 'app' : (en ? 'web-en' : 'web') },
      };
      for (const [k, max] of [['phone', 100], ['car', 100], ['version', 20], ['contact', 150]]) {
        const v = clean(form[k].value, max);
        if (v) fields[k] = { stringValue: v };
      }
      send.disabled = true;
      say(m.sending);
      try {
        const start = crypto.getRandomValues(new Uint8Array(1))[0] % 8;
        let minute = Math.floor(Date.now() / 60000);
        let synced = false;
        for (let i = 0; i < 8; i++) {
          const slot = minute + '-' + ((start + i) % 8);
          const r = await fetch('https://firestore.googleapis.com/v1/' + DOC + ':commit?key=' + KEY, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            referrerPolicy: 'strict-origin',
            body: JSON.stringify({ writes: [{
              update: { name: DOC + '/reports/' + slot, fields },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            }] }),
          });
          if (r.ok) break;
          if (r.status === 403 && !synced) {
            synced = true;
            const head = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
            const server = Math.floor(Date.parse(head.headers.get('Date')) / 60000);
            if (Number.isFinite(server) && server !== minute) {
              minute = server;
              i = -1;
              continue;
            }
          }
          if (r.status !== 409) throw new Error();
          if (i === 7) { say(m.wait, 'err'); return; }
        }
        last = Date.now();
        try { localStorage.setItem(cooldown, String(last)); } catch {}
        form.reset();
        say(m.sent, 'ok');
      } catch (err) {
        say(m.failed, 'err');
      } finally {
        send.disabled = false;
      }
    });
  }
})();
