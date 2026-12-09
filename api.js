/* الاتصال بالخادم. في وضع التجربة (بلا رابط خادم أو مع ?demo) يعمل خادم وهمي داخل الجهاز. */
var Api = (function () {
  var cfg = window.HM_CONFIG || {};
  var qs = new URLSearchParams(location.search);
  var demo = !cfg.api || qs.has('demo');

  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }

  /* الهوية: داخل تيليجرام نرسل بيانات التطبيق المصغّر الموقّعة، وخارجه الرمز الشخصي من الرابط */
  var Auth = {
    init: function () {
      var m = location.hash.match(/(?:^#|&)t=([A-Za-z0-9._-]+)/);
      if (m) {
        store('hm.token', m[1]);
        history.replaceState(null, '', location.pathname + location.search + '#home');
      }
    },
    get: function () {
      var tg = window.Telegram && Telegram.WebApp && Telegram.WebApp.initData;
      if (tg) return { tg: tg };
      var t = store('hm.token');
      return t ? { token: t } : null;
    },
    has: function () { return demo || !!Auth.get(); }
  };

  function tz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }

  function real(a, body) {
    var payload = Object.assign({ a: a, auth: Auth.get(), tz: tz() }, body || {});
    return fetch(cfg.api, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { var e = new Error(j.error || 'تعذر الاتصال'); e.code = j.code; throw e; }
      return j;
    });
  }

  /* ---------- خادم التجربة ---------- */
  function localToday() {
    if (qs.get('today')) return qs.get('today');
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  var FAKE = [
    ['متسابق أ', 'إثمار ٢', 50], ['متسابق ب', 'إثمار ٣', 45], ['متسابق ج', 'إثمار ٢', 40], ['متسابق د', 'إثمار ٣', 40],
    ['متسابق هـ', 'إثمار ٢', 35], ['متسابق و', 'إثمار ٣', 30], ['متسابق ز', 'إثمار ٢', 25], ['متسابق ح', 'إثمار ٣', 20],
    ['متسابق ط', 'إثمار ٢', 20], ['متسابق ي', 'إثمار ٣', 15], ['متسابق ك', 'إثمار ١', 10], ['متسابق ل', 'إثمار ١', 5]
  ];
  /* بيانات إدارة وهمية ثابتة للتجربة: أسماء مصطنعة لا تخص أحدًا */
  function demoAdmin() {
    var D = window.HM_DATA || { wards: [] }, today = localToday() || new Date().toISOString().slice(0, 10);
    var names = ['متسابق أ', 'متسابق ب', 'متسابق ج', 'متسابق د', 'متسابق هـ', 'متسابق و', 'متسابق ز', 'متسابق ح', 'متسابق ط', 'متسابق ي', 'متسابق ك', 'متسابق ل',
      'متسابقة أ', 'متسابقة ب', 'متسابقة ج', 'متسابقة د', 'متسابقة هـ', 'متسابقة و', 'متسابقة ز', 'متسابقة ح', 'متسابقة ط', 'متسابقة ي'];
    var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var students = names.map(function (n, i) {
      var comp = {}, pts = 0, skill = rnd();
      D.wards.filter(function (w) { return w.date <= today; }).forEach(function (w) {
        var r = rnd(); if (r > skill + 0.25) return;
        var late = rnd() < 0.2 && w.date < today, p = late ? 5 : 10;
        comp[w.n] = { p: p, r: ['excellent', 'good', 'weak'][Math.floor(rnd() * 3)], d: late ? today : w.date }; pts += p;
      });
      return { id: String(1001 + i), name: n, track: ['إثمار ١', 'إثمار ٢', 'إثمار ٣'][i % 3], gender: n.indexOf('متسابقة') === 0 ? 'أنثى' : 'ذكر', tz: 'Asia/Riyadh', seen: today, today: today, points: pts, comp: comp, blocked: false };
    });
    return { ok: true, today: today, wards: D.wards, chapters: D.chapters, test_date: D.test_date, students: students, broadcasts: store('hm.demolog') || [] };
  }
  function demoState() {
    var s = store('hm.demo');
    if (!s) {
      s = { student: { name: 'طالب تجريبي', track: 'إثمار ٢', gender: 'ذكر' }, completions: {}, srs: {} };
      store('hm.demo', s);
    }
    return s;
  }
  function rankOf(s, track) {
    var total = Object.keys(s.completions).reduce(function (a, k) { return a + s.completions[k].points; }, 0) + testPts(s);
    var all = FAKE.map(function (f) { return { name: f[0], track: f[1], points: f[2] }; });
    all.push({ name: s.student.name, track: s.student.track, points: total, me: true });
    if (track) all = all.filter(function (x) { return x.track === track; });
    all.sort(function (a, b) { return b.points - a.points || (a.me ? -1 : 1); });
    var pos = all.findIndex(function (x) { return x.me; });
    return { top: all.slice(0, 10), me: { pos: pos + 1, points: total, of: all.length } };
  }
  /* الاختبار في التجربة: الأسئلة المعتمدة من صفحة الإدارة التجريبية، وإلا تُولَّد هنا */
  function demoQs(n) {
    var q = store('hm.demotest' + n);
    if (!q && window.TestGen) { var D = window.HM_DATA, def = (D.tests || []).find(function (t) { return t.n === n; }); q = TestGen.generate(def, D.items, 7); }
    return q;
  }
  function testPts(s) { var t = s.tests || {}; return Object.keys(t).reduce(function (a, k) { return a + (t[k].submitted ? t[k].score : 0); }, 0); }
  /* الاختبار الفائت في التجربة كما في الخادم: يُفتح مع كل اختبار بعده، وتنقص درجته ٢٠٪ كل أسبوع، ولا تنزل عن ٤٠٪ */
  function demoLate(t, today) {
    if (today <= (t.close || t.date)) return null;
    var m = ((window.HM_DATA || {}).tests || []).find(function (x) { return x.n > t.n && today >= x.date && today <= (x.close || x.date); });
    if (!m) return null;
    var wk = Math.max(1, Math.round((new Date(m.date) - new Date(t.date)) / 6048e5));
    return { close: m.close || m.date, factor: Math.max(0.4, Math.round((1 - 0.2 * wk) * 100) / 100) };
  }
  function demoTests(s) {
    var today = localToday(), mine = s.tests || {};
    return ((window.HM_DATA || {}).tests || []).map(function (t) {
      var r = mine[t.n], o = { n: t.n, date: t.date, approved: true };
      if (r && r.submitted) { o.state = 'done'; o.right = r.right; o.total = r.total; o.score = r.score; }
      else if (r) { o.state = 'running'; o.left = Math.max(0, t.minutes * 60000 - (r.used || 0)); }
      else o.state = today < t.date ? 'upcoming' : today <= (t.close || t.date) ? 'open' : 'missed';
      var lw = demoLate(t, today);
      if (lw && (o.state === 'missed' || (r && !r.submitted && r.late))) { if (!r) o.state = 'open'; o.late = true; o.factor = lw.factor; o.close = lw.close; }
      o.close = o.close || t.close;
      return o;
    });
  }
  function grade(qsA, ans) {
    var right = 0;
    qsA.forEach(function (q) { var a = ans[q.id]; if (q.kind === 'order' ? Array.isArray(a) && a.join() === q.a.join() : a === q.a) right++; });
    return right;
  }
  function demoTest(s, a, body) {
    var D = window.HM_DATA, def = (D.tests || []).find(function (t) { return t.n === body.n; }); if (!def) throw new Error('اختبار غير معروف.');
    s.tests = s.tests || {}; var r = s.tests[def.n], all = demoQs(def.n), today = localToday();
    if (a === 'test.start') {
      if (!r) {
        var lw = demoLate(def, today);
        if (!lw && (today < def.date || today > (def.close || def.date))) throw new Error(today < def.date ? 'يُفتح الاختبار يوم ' + def.date + ' (أضف &today=' + def.date + ' إلى الرابط للتجربة).' : 'انتهى وقت هذا الاختبار.');
        r = s.tests[def.n] = { deadline: Date.now() + def.minutes * 60000, answers: {}, late: !!lw, factor: lw ? lw.factor : 1 }; store('hm.demo', s);
      }
      if (r.submitted) return { ok: true, state: 'done', right: r.right, total: r.total, score: r.score };
      return { ok: true, state: 'running', used: r.used || 0, limit: def.minutes * 60000, factor: r.factor || 1, seed: 1001, questions: all.map(function (q) { var o = Object.assign({}, q); delete o.a; delete o.item; delete o.ward; return o; }), answers: r.answers };
    }
    if (a === 'test.review') {
      var pv = !!body.preview && qs.has('admin'), ans;
      if (!pv && (!r || !r.submitted)) throw new Error('لم تسلّم هذا الاختبار، فلا مراجعة له.');
      if (!pv && today <= (def.close || def.date)) throw new Error('تُفتح مراجعة الاختبار بعد إغلاقه.');
      if (pv) { ans = {}; all.forEach(function (q, i) { ans[q.id] = q.kind === 'order' ? (i % 3 === 2 ? q.a.slice().reverse() : q.a) : (i % 3 === 2 ? (q.a + 1) % q.opts.length : q.a); }); } else ans = r.answers || {};
      var rt = grade(all, ans);
      return { ok: true, preview: pv, n: def.n, right: rt, total: all.length, score: Math.round(rt * def.points / all.length), points: def.points, questions: all.map(function (q) { return Object.assign({}, q, { mine: ans.hasOwnProperty(q.id) ? ans[q.id] : null, ok: grade([q], ans) === 1 }); }) };
    }
    if (!r) throw new Error('لم تبدأ هذا الاختبار.');
    if (a === 'test.save') { if (!r.submitted) { r.answers = body.answers; r.used = Math.max(r.used || 0, body.used || 0); store('hm.demo', s); } return { ok: true }; }
    if (!r.submitted) { var right = grade(all, body.answers || {}); Object.assign(r, { answers: body.answers || {}, submitted: true, right: right, total: all.length, score: Math.round(Math.round(right * def.points / all.length) * (r.factor || 1)) }); store('hm.demo', s); }
    var b = boot(s); b.result = { right: r.right, total: r.total, score: r.score }; return b;
  }
  function boot(s) {
    var honor = qs.has('honor') ? { key: 'six-ontime-2026-11', points: 10 } : null;
    var total = Object.keys(s.completions).reduce(function (a, k) { return a + s.completions[k].points; }, 0) + testPts(s) + (honor ? honor.points : 0);
    return { ok: true, demo: true, student: s.student, today: localToday(), completions: s.completions, total: total, bonus: honor ? honor.points : 0, honor: honor, rank: rankOf(s), srs: s.srs, admin: qs.has('admin'), tests: demoTests(s) };
  }
  function mock(a, body) {
    var s = demoState();
    return new Promise(function (res, rej) {
      setTimeout(function () {
        if (a === 'boot') return res(boot(s));
        if (a === 'complete') {
          var w = (window.HM_DATA.wards || []).find(function (x) { return x.n === body.w; });
          var today = localToday();
          var prev = s.completions[body.w];
          if (prev) { prev.rating = body.rating; store('hm.demo', s); return res(boot(s)); }
          var p = Rules.points(w, today);
          if (p === null) return rej(new Error('هذا الورد لم يُفتح بعد'));
          s.completions[body.w] = { date: today, points: p, rating: body.rating };
          store('hm.demo', s);
          return res(boot(s));
        }
        if (a === 'srs') { s.srs = body.srs; store('hm.demo', s); return res({ ok: true }); }
        if (a === 'honor.seen') return res({ ok: true });
        if (a === 'profile') {
          var nm = String(body.name || '').replace(/\s+/g, ' ').trim();
          if (nm.length < 2 || nm.length > 40) return rej(new Error('اكتب اسمك بين حرفين وأربعين حرفًا.'));
          if (body.gender !== s.student.gender) { if (s.student.gonce) return rej(new Error('غيّرت الجنس من قبل، وهو لا يتغير إلا مرة واحدة.')); s.student.gonce = true; s.student.gender = body.gender; }
          s.student.name = nm; s.student.track = body.track || s.student.track; store('hm.demo', s);
          return res(boot(s));
        }
        if (a === 'rank') return res({ ok: true, rank: rankOf(s, body.track) });
        if (a.indexOf('test.') === 0) { try { return res(demoTest(s, a, body)); } catch (e) { return rej(e); } }
        if (a === 'admin.test' || a === 'admin.test.approve' || a === 'admin.test.withdraw' || a === 'admin.test.window' || a === 'admin.test.ext') {
          var dc = store('hm.democtl') || { win: {}, ext: {} };
          if (a === 'admin.test.window') { if (body.reset) delete dc.win[body.n]; else dc.win[body.n] = { date: body.date, close: body.close }; }
          if (a === 'admin.test.ext') { dc.ext[body.n] = dc.ext[body.n] || {}; (body.students || []).forEach(function (k) { if (body.remove) delete dc.ext[body.n][k]; else dc.ext[body.n][k] = { from: body.from, to: body.to }; }); }
          store('hm.democtl', dc);
          if (a === 'admin.test.approve') store('hm.demotest' + body.n, body.questions);
          if (a === 'admin.test.withdraw') { try { localStorage.removeItem('hm.demotest' + body.n); } catch (e) {} }
          return res({ ok: true, tests: (window.HM_DATA.tests || []).map(function (t) {
            var q = store('hm.demotest' + t.n);
            var w = dc.win[t.n], d = w ? Object.assign({}, t, w) : t;
            return { n: t.n, def: d, questions: q, meta: q ? { by: 'تجربة', ts: '' } : null, started: 0, submitted: 0, avg: 0, ext: dc.ext[t.n] || {}, custom: !!w };
          }) });
        }
        if (a === 'admin') return res(demoAdmin());
        if (a.indexOf('admin.content') === 0) {   // تصحيح المحتوى في التجربة: في الجهاز فقط
          var cf = store('hm.demofix') || { fixes: { items: {}, audio: {} }, log: [] };
          if (a === 'admin.content.save') Object.keys(body.values || {}).forEach(function (f) {
            var v = String(body.values[f] || '').trim(), o = String((body.old || {})[f] || '').trim(); if (v === o) return;
            (cf.fixes.items[body.item] = cf.fixes.items[body.item] || {})[f] = v; cf.log.unshift({ ts: new Date().toISOString().slice(0, 16).replace('T', ' '), by: 'تجربة', item: body.item, field: f, old: o, 'new': v });
          });
          if (a === 'admin.content.audio') cf.fixes.audio[String(body.ward)] = { start: +body.start, end: +body.end };
          store('hm.demofix', cf);
          return res({ ok: true, fixes: cf.fixes, log: cf.log });
        }
        if (a === 'admin.send') {
          var log = store('hm.demolog') || [];
          log.unshift({ ts: new Date().toISOString(), by: 'تجربة', segment: body.segment, track: body.track, gender: body.gender, count: body.expect, sent: body.expect, failed: 0, text: body.text });
          store('hm.demolog', log.slice(0, 20));
          return res({ ok: true, sent: body.expect, failed: 0, blocked: 0 });
        }
        rej(new Error('أمر غير معروف'));
      }, 150);
    });
  }

  return {
    demo: demo,
    Auth: Auth,
    call: function (a, body) { return demo ? mock(a, body) : real(a, body); },
    resetDemo: function () { try { localStorage.removeItem('hm.demo'); } catch (e) {} }
  };
})();
