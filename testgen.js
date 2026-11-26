/* مولّد أسئلة الاختبار الأسبوعي: تستعمله صفحة الإدارة (ثم يراجع المدير الأسئلة ويعتمدها)، وخادم التجربة.
   الأنواع: من الراوي؟ وما المصدر؟ (سهلة)، وأكمل الكلمة الناقصة وأكمل النص (متوسطة)، ورتّب الأجزاء (صعبة).
   كل سؤال: {id, kind, level, item, ward, q, intro, show, quran, opts, a} أو {… parts, a: ترتيب الأجزاء الصحيح}.
   مراجع الآيات لا يُختبر فيها (قرار أمين). */
var TestGen = (function () {
  'use strict';
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); }); }
  function rng(seed) {   // مولّد عشوائي ثابت البذرة
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(a, R) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a, R) { return a[Math.floor(R() * a.length)]; }
  /* للمقارنة: بلا تشكيل ولا علامات، والواو في أوله لا تفرّق */
  function bare(s) {
    return String(s).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[﴿﴾«»().,،:؛؟!\-\[\]"]/g, ' ')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().replace(/^و(?=\S{2})/, '');
  }
  function textOf(it) { return String(it.type === 'hadith' ? it.matn : it.text).replace(/\s*\n\s*/g, ' '); }
  function words(it) { return textOf(it).split(' ').filter(Boolean); }
  function plainWords(it) {   // كلمات النص بلا ما بين ﴿﴾
    var d = 0;
    return words(it).filter(function (w) { var inV = d > 0 || w.indexOf('﴿') >= 0; if (w.indexOf('﴿') >= 0) d++; if (w.indexOf('﴾') >= 0) d = Math.max(0, d - 1); return !inV; });
  }
  /* أرقام الأحاديث (رقمه في الكتاب، وأرقامه في المصادر) ليست من المطلوب حفظه (قرار أمين ٢٦ نوفمبر)، فلا تُعرض ولا يُسأل عنها */
  function noNums(s) { return String(s).replace(/\s*\([٠-٩0-9،,\s\-–]+\)/g, '').replace(/\s+([،.])/g, '$1').replace(/\s+/g, ' ').trim(); }
  function ctx(it) { return it.type === 'ayah' ? 'من آية ' + ar(it.ref_text) : it.type === 'note' ? 'من الفوائد' : 'من حديث ' + noNums(it.narrator).split(' ').filter(function (w, i) { return i || ['عن', 'وعن', 'قال'].indexOf(bare(w)) < 0; }).join(' '); }
  var STOP = { 'من': 1, 'في': 1, 'علي': 1, 'الي': 1, 'عن': 1, 'الله': 1, 'الذي': 1, 'التي': 1, 'الذين': 1, 'ان': 1, 'كان': 1, 'قال': 1, 'ما': 1, 'لا': 1, 'هو': 1, 'هم': 1, 'ثم': 1, 'او': 1, 'اذا': 1, 'ذلك': 1, 'هذا': 1, 'رسول': 1, 'صلي': 1, 'عليه': 1, 'وسلم': 1, 'رضي': 1, 'عنه': 1, 'عنها': 1 };
  function clean(w) { return w.replace(/^[«(\["]+|[»)\]"،.:؛؟!]+$/g, ''); }
  /* هل النافذة تقطع آية مقتبسة داخل الحديث؟ */
  function cutsVerse(ws) { var t = ws.join(' '), o = (t.match(/﴿/g) || []).length, c = (t.match(/﴾/g) || []).length; return o !== c || /﴿[^﴾]*$/.test(t); }

  /* خيارات متعددة: الصحيح وثلاثة مختلفة عنه وعن بعضها */
  function mcq(right, pool, R) {
    var seen = {}, out = [right]; seen[bare(right)] = 1;
    shuffle(pool, R).forEach(function (x) { var k = bare(x); if (out.length < 4 && x && !seen[k]) { seen[k] = 1; out.push(x); } });
    if (out.length < 4) return null;
    var opts = shuffle(out, R);
    return { opts: opts, a: opts.indexOf(right) };
  }

  var MAKE = {
    narrator: function (it, all, R) {
      var m = mcq(it.narrator, all.filter(function (x) { return x.type === 'hadith'; }).map(function (x) { return x.narrator; }), R);
      if (!m) return null;
      var ws = words(it), n = Math.min(ws.length, 14);
      return { level: 1, q: 'من راوي هذا الحديث؟', intro: '', show: (it.lead ? it.lead + ' ' : '') + ws.slice(0, n).join(' ') + (n < ws.length ? ' …' : ''), opts: m.opts, a: m.a };
    },
    source: function (it, all, R) {
      // المصدر بلا أرقام: يتميّز الصحيح بأسماء الكتب وحدها
      var m = mcq(noNums(it.source), all.filter(function (x) { return x.type === 'hadith'; }).map(function (x) { return noNums(x.source); }), R);
      if (!m) return null;
      var ws = words(it), n = Math.min(ws.length, 12);
      return { level: 1, q: 'ما مصدر هذا الحديث؟', intro: '', show: it.narrator + ' ' + (it.lead ? it.lead + ' ' : '') + ws.slice(0, n).join(' ') + (n < ws.length ? ' …' : ''), opts: m.opts, a: m.a };
    },
    cloze: function (it, all, R) {
      var ws = words(it), depth = 0, cand = [];
      ws.forEach(function (w, i) {
        var inV = depth > 0 || w.indexOf('﴿') >= 0;
        if (w.indexOf('﴿') >= 0) depth++;
        if (w.indexOf('﴾') >= 0) depth = Math.max(0, depth - 1);
        var b = bare(clean(w));
        if (i > 0 && !inV && b.length >= 4 && !STOP[b] && !/[﴿﴾]/.test(w)) cand.push(i);
      });
      if (!cand.length) return null;
      var i = pick(cand, R), word = clean(ws[i]);
      // البدائل من نوع النص نفسه (فلا تكشفها طريقة الرسم أو التشكيل)، وليست من النص نفسه، ولا من آية مقتبسة في حديث
      var pool = [], own = {};
      ws.forEach(function (w) { own[bare(clean(w))] = 1; });
      all.forEach(function (x) {
        if (x.type !== it.type) return;
        plainWords(x).forEach(function (w) { w = clean(w); var b = bare(w); if (b.length >= 3 && !STOP[b] && !own[b]) pool.push(w); });
      });
      var L = bare(word).length;
      pool = shuffle(pool, R).sort(function (a, b) { return Math.abs(bare(a).length - L) - Math.abs(bare(b).length - L); }).slice(0, 14);
      var m = mcq(word, pool, R);
      if (!m) return null;
      var s = Math.max(0, i - 8), e = Math.min(ws.length, i + 7), pre = ws[i].match(/^[«(\["]+/), post = ws[i].match(/[»)\]"،.:؛؟!]+$/);
      while (s < i && cutsVerse(ws.slice(s, i))) s++;
      while (e > i + 1 && cutsVerse(ws.slice(i + 1, e))) e--;
      var show = (s ? '… ' : '') + ws.slice(s, i).join(' ') + (s < i ? ' ' : '') + (pre ? pre[0] : '') + '\u2063' + (post ? post[0] : '') + (i + 1 < e ? ' ' : '') + ws.slice(i + 1, e).join(' ') + (e < ws.length ? ' …' : '');
      return { level: 2, q: 'اختر الكلمة الناقصة', intro: ctx(it), show: show, quran: it.type === 'ayah', opts: m.opts, a: m.a };
    },
    complete: function (it, all, R) {
      var ws = words(it); if (ws.length < 10) return null;
      var tries = 0, c, k;
      do { c = Math.floor(ws.length * (0.3 + R() * 0.35)); k = Math.min(7, ws.length - c); tries++; }
      while (tries < 12 && (k < 4 || cutsVerse(ws.slice(c, c + k)) || cutsVerse(ws.slice(Math.max(0, c - 14), c))));
      if (k < 4 || cutsVerse(ws.slice(c, c + k))) return null;
      var right = ws.slice(c, c + k).join(' '), pool = [];
      // البدائل مقاطع من نصوص أخرى من النوع نفسه (والفوائد قليلة فتُضم إليها الأحاديث)
      var same = all.filter(function (x) { return x.id !== it.id && x.type === it.type && words(x).length >= k + 2; });
      if (same.length < 3 && it.type === 'note') same = same.concat(all.filter(function (x) { return x.type === 'hadith'; }));
      same.forEach(function (x) {
        var xs = words(x);
        for (var t = 0; t < 3; t++) { var p = 1 + Math.floor(R() * (xs.length - k)), seg = xs.slice(p, p + k); if (!cutsVerse(seg)) pool.push(seg.join(' ')); }
      });
      var m = mcq(right, pool, R);
      if (!m) return null;
      var s = Math.max(0, c - 14);
      return { level: 2, q: it.type === 'ayah' ? 'أكمل الآية' : it.type === 'note' ? 'أكمل الفائدة' : 'أكمل الحديث', intro: ctx(it), show: (s ? '… ' : '') + ws.slice(s, c).join(' ') + ' …', quran: it.type === 'ayah', opts: m.opts, a: m.a };
    },
    order: function (it, all, R) {
      var ws = words(it); if (ws.length < 9) return null;
      var len = Math.min(ws.length, 24), starts = [0];
      ws.forEach(function (w, i) { if (i && i + len <= ws.length && /[،.:؛؟!]»?$/.test(ws[i - 1])) starts.push(i); });
      var s = 0, win;
      for (var t = 0; t < 10; t++) { s = pick(starts, R); win = ws.slice(s, s + len); if (!cutsVerse(win)) break; }
      if (cutsVerse(win)) { s = 0; win = ws.slice(0, len); if (cutsVerse(win)) return null; }
      var n = win.length >= 12 ? 4 : 3, size = win.length / n, parts = [];
      for (var p = 0; p < n; p++) parts.push(win.slice(Math.round(p * size), Math.round((p + 1) * size)).join(' '));
      if (parts.some(function (x) { return cutsVerse(x.split(' ')); })) return null;
      var idx = parts.map(function (x, i) { return i; }), sh;
      do { sh = shuffle(idx, R); } while (sh.every(function (x, i) { return x === i; }));
      var shown = sh.map(function (i) { return parts[i]; });
      return { level: 3, q: 'رتّب الأجزاء كما في ' + (it.type === 'ayah' ? 'الآية' : it.type === 'note' ? 'الفائدة' : 'الحديث'), intro: ctx(it),
        show: s ? '… ' + ws.slice(Math.max(0, s - 6), s).join(' ') : '', quran: it.type === 'ayah', parts: shown, a: idx.map(function (i) { return sh.indexOf(i); }) };
    }
  };
  /* ---- أنواع أصعب لأصحاب الحفظ الجيد ---- */
  var DIG = '٠١٢٣٤٥٦٧٨٩';
  function numVariants(s, R) {   // المصدر نفسه بأرقام أو كتب مغيّرة قليلًا
    var out = [], nums = s.match(/[٠-٩]{2,}/g) || [];
    nums.forEach(function (n) {
      for (var i = 0; i + 1 < n.length; i++) if (n[i] !== n[i + 1]) out.push(s.replace(n, n.slice(0, i) + n[i + 1] + n[i] + n.slice(i + 2)));
      var k = Math.floor(R() * n.length), d = DIG.indexOf(n[k]), nd = DIG[(d + 1 + Math.floor(R() * 8)) % 10];
      out.push(s.replace(n, n.slice(0, k) + nd + n.slice(k + 1)));
    });
    if (nums.length >= 2) out.push(s.replace(nums[0], '\u0001').replace(nums[1], nums[0]).replace('\u0001', nums[1]));
    var books = [['البخاري', 'مسلم'], ['أحمد', 'الترمذي'], ['أبو داود', 'النسائي'], ['ابن ماجه', 'أبو داود'], ['مالك', 'أحمد'], ['الحاكم', 'البيهقي']];
    books.forEach(function (b) { if (s.indexOf(b[0]) >= 0 && s.indexOf(b[1]) < 0) out.push(s.replace(b[0], b[1])); else if (s.indexOf(b[1]) >= 0 && s.indexOf(b[0]) < 0) out.push(s.replace(b[1], b[0])); });
    return out.filter(function (x) { return x !== s; });
  }
  function head(it, n) { var ws = words(it); return ws.slice(0, n).join(' ') + (ws.length > n ? ' …' : ''); }
  function opening(it) {   // بداية العنصر كما يُعرض في خيار
    if (it.type === 'ayah') { var ws = words(it), n = Math.min(ws.length, 5); return '﴿' + ws.slice(0, n).join(' ') + (ws.length > n ? ' …' : '') + '﴾'; }
    return head(it, 6);
  }
  MAKE.source2 = function (it, all, R) {
    var vs = shuffle(numVariants(it.source, R), R), seen = {}, out = [it.source]; seen[it.source] = 1;
    vs.forEach(function (v) { if (out.length < 4 && !seen[v]) { seen[v] = 1; out.push(v); } });
    if (out.length < 4) { var m = mcq(it.source, all.filter(function (x) { return x.type === 'hadith'; }).map(function (x) { return x.source; }).concat(vs), R); if (!m) return null; out = m.opts; }
    var opts = shuffle(out, R), ws = words(it), n = Math.min(ws.length, 10);
    return { level: 3, q: 'ما مصدر هذا الحديث بدقة؟', intro: 'انتبه للأرقام وأسماء الكتب', show: it.narrator + ' ' + (it.lead ? it.lead + ' ' : '') + ws.slice(0, n).join(' ') + (n < ws.length ? ' …' : ''), opts: opts, a: opts.indexOf(it.source) };
  };
  MAKE.rev = function (it, all, R) {
    var others = all.filter(function (x) { return x.type === 'hadith' && x.id !== it.id && (bare(noNums(x.source)) !== bare(noNums(it.source)) || bare(x.narrator) !== bare(it.narrator)); }).map(function (x) { return head(x, 8); });
    var right = head(it, 8), m = mcq(right, others, R);
    if (!m) return null;
    return { level: 2, q: 'أي حديث هذا راويه وهذا مصدره؟', intro: '', show: it.narrator + '، ' + noNums(it.source), opts: m.opts, a: m.a };
  };
  MAKE.exact = function (it, all, R) {
    var ws = it.type === 'hadith' ? plainWords(it) : words(it); if (ws.length < 9) return null;
    var L = ws.length >= 14 ? 5 : 4, s, tries = 0;
    do { s = 1 + Math.floor(R() * (ws.length - L - 1)); tries++; } while (tries < 10 && cutsVerse(ws.slice(s, s + L)));
    if (cutsVerse(ws.slice(s, s + L))) return null;
    var ph = ws.slice(s, s + L), right = ph.join(' '), pool = [];
    all.forEach(function (x) { if (x.type === it.type) plainWords(x).forEach(function (w) { var b = bare(clean(w)); if (b.length >= 3 && !STOP[b]) pool.push(clean(w)); }); });
    var vs = [], swap = function (i) { var p = ph.slice(); var t = p[i]; p[i] = p[i + 1]; p[i + 1] = t; return p.join(' '); };
    for (var i = 0; i + 1 < L; i++) vs.push(swap(i));
    for (var t2 = 0; t2 < 12; t2++) {
      var k = 1 + Math.floor(R() * (L - 1)), w = clean(ph[k]), lw = bare(w).length;
      var near = pool.filter(function (x) { return Math.abs(bare(x).length - lw) <= 1 && bare(x) !== bare(w); });
      if (!near.length) continue;
      var p2 = ph.slice(); p2[k] = ph[k].replace(w, pick(near, R)); vs.push(p2.join(' '));
    }
    var seen = {}, out = [right]; seen[bare(right)] = 1;
    shuffle(vs, R).forEach(function (v) { var b = bare(v); if (out.length < 4 && !seen[b]) { seen[b] = 1; out.push(v); } });
    if (out.length < 4) return null;
    var a0 = Math.max(0, s - 10), e = Math.min(ws.length, s + L + 6), opts = shuffle(out, R);
    return { level: 3, q: 'اختر الصياغة الصحيحة للموضع الناقص', intro: ctx(it), quran: it.type === 'ayah',
      show: (a0 ? '… ' : '') + ws.slice(a0, s).join(' ') + ' \u2063 ' + ws.slice(s + L, e).join(' ') + (e < ws.length ? ' …' : ''), opts: opts, a: opts.indexOf(right) };
  };
  MAKE.next = function (it, all, R) {
    var k = all.indexOf(it), nx = all[k + 1];
    if (!nx || nx.ward !== it.ward || words(nx).length < 4) return null;
    var near = all.filter(function (x) { return x !== it && x !== nx && words(x).length >= 4 && x.ward <= it.ward && x.ward >= it.ward - 2; }).map(opening);
    var m = mcq(opening(nx), near, R);
    if (!m) return null;
    var lbl = it.type === 'ayah' ? '﴿' + words(it).slice(-6).join(' ') + '﴾' : '… ' + words(it).slice(-8).join(' ');
    return { level: 3, q: 'ما الذي يلي هذا مباشرة في المتن؟', intro: it.type === 'ayah' ? 'آخر آية ' + ar(it.ref_text) : ctx(it) + '، آخره', show: lbl, opts: m.opts, a: m.a };
  };
  var ELIG = {
    source2: function (it) { return it.type === 'hadith'; },
    rev: function (it) { return it.type === 'hadith'; },
    exact: function (it) { return words(it).length >= 9; },
    next: function (it) { return words(it).length >= 4; },
    narrator: function (it) { return it.type === 'hadith'; },
    source: function (it) { return it.type === 'hadith'; },
    cloze: function (it) { return words(it).length >= 6; },
    complete: function (it) { return words(it).length >= 10; },
    order: function (it) { return words(it).length >= 9; }
  };
  var LABEL = { narrator: 'من الراوي', source: 'ما المصدر', cloze: 'الكلمة الناقصة', complete: 'أكمل', order: 'رتّب', source2: 'المصدر بدقة', rev: 'أي حديث', exact: 'الصياغة الدقيقة', next: 'ما بعده', custom: 'سؤال خاص' };
  /* توزيع الأنواع (لثلاثين سؤالًا):
     سهلة ٨: راوٍ ٤، مصدر ٤. متوسطة ١٢: كلمة ناقصة ٦، أكمل ٤، أي حديث ٢.
     صعبة ١٠: رتّب ٣، الصياغة الدقيقة ٤، ما بعده ٣. («المصدر بدقة» أُلغي: كان يختبر الأرقام) */
  var MIX = [['narrator', 4], ['source', 4], ['cloze', 6], ['complete', 4], ['rev', 2], ['order', 3], ['exact', 4], ['next', 3]];
  var ADDABLE = ['narrator', 'source', 'cloze', 'complete', 'rev', 'order', 'exact', 'next'];

  function one(kind, items, all, R, use, wuse) {
    var el = items.filter(ELIG[kind]);
    // الأقل استعمالًا أولًا (العنصر ثم الورد)، ليتوزع الاختبار على الأوراد كلها
    for (var tries = 0; tries < 8 && el.length; tries++) {
      var best = shuffle(el, R).sort(function (a, b) { return (use[a.id] || 0) - (use[b.id] || 0) || (wuse[a.ward] || 0) - (wuse[b.ward] || 0); })[0];
      var q = MAKE[kind](best, all, R);
      if (q) {
        use[best.id] = (use[best.id] || 0) + 1; wuse[best.ward] = (wuse[best.ward] || 0) + 1;
        q.kind = kind; q.item = best.id; q.ward = best.ward;
        return q;
      }
      el = el.filter(function (x) { return x !== best; });
    }
    return null;
  }
  function counts(total) {
    var base = MIX.reduce(function (a, m) { return a + m[1]; }, 0), out = MIX.map(function (m) { return [m[0], Math.floor(m[1] * total / base)]; }), got = out.reduce(function (a, m) { return a + m[1]; }, 0);
    for (var i = 0; got < total; i = (i + 1) % out.length, got++) out[i][1]++;
    return out;
  }
  /* def: {wards, count}، all: عناصر المحتوى المعتمدة كلها */
  /* البدائل من الأوراد المحفوظة فقط (لا من أوراد بعد الاختبار) */
  function upto(def, all) { var mx = Math.max.apply(null, def.wards); return all.filter(function (it) { return it.ward <= mx; }); }
  function generate(def, all, seed) {
    all = upto(def, all);
    var R = rng(seed || Date.now()), items = all.filter(function (it) { return def.wards.indexOf(it.ward) >= 0; }), use = {}, wuse = {}, qs = [];
    counts(def.count).forEach(function (m) {
      // الكلمة الناقصة وأكمل: آيات وأحاديث بالتناوب
      for (var k = 0; k < m[1]; k++) {
        var pool = items;
        if (m[0] === 'cloze' || m[0] === 'complete' || m[0] === 'order' || m[0] === 'exact' || m[0] === 'next') {
          // الشمول: من النوع (آيات وفوائد، أو أحاديث) الذي بقي فيه أكثر ما لم يُسأل عنه
          var el = items.filter(ELIG[m[0]]), fresh = function (h) { return el.filter(function (x) { return (x.type === 'hadith') === h && !use[x.id]; }).length; };
          var fh = fresh(true), fa = fresh(false), wantH = fh === fa ? k % 2 === 0 : fh > fa;
          var sub = el.filter(function (x) { return (x.type === 'hadith') === wantH; }); if (sub.length) pool = sub;
        }
        var q = one(m[0], pool, all, R, use, wuse) || one(m[0], items, all, R, use, wuse);
        if (q) qs.push(q);
      }
    });
    while (qs.length < def.count) { var q2 = one('cloze', items, all, R, use, wuse); if (!q2) break; qs.push(q2); }
    qs.sort(function (a, b) { return a.level - b.level; });
    qs.forEach(function (q, i) { q.id = 'q' + (i + 1); });
    return qs;
  }
  /* استبدال سؤال واحد بسؤال من نوعه، من عنصر آخر إن أمكن */
  function replace(def, all, qs, i, seed) {
    all = upto(def, all);
    var R = rng(seed || Date.now()), items = all.filter(function (it) { return def.wards.indexOf(it.ward) >= 0; }), use = {}, wuse = {};
    qs.forEach(function (q, k) { if (k !== i) { use[q.item] = (use[q.item] || 0) + 1; wuse[q.ward] = (wuse[q.ward] || 0) + 1; } });
    use[qs[i].item] = (use[qs[i].item] || 0) + 5;
    var q = one(ELIG[qs[i].kind] && qs[i].kind !== 'source2' ? qs[i].kind : 'exact', items, all, R, use, wuse);
    if (!q) return qs;
    q.id = qs[i].id;
    var out = qs.slice(); out[i] = q; return out;
  }
  function nextId(qs) { return 'q' + (qs.reduce(function (m, q) { return Math.max(m, +String(q.id).slice(1) || 0); }, 0) + 1); }
  /* إضافة سؤال مولَّد من نوع يختاره المدير، من عنصر لم يُسأل عنه إن أمكن */
  function add(def, all, qs, kind, seed) {
    all = upto(def, all);
    var R = rng(seed || Date.now()), items = all.filter(function (it) { return def.wards.indexOf(it.ward) >= 0; }), use = {}, wuse = {};
    qs.forEach(function (q) { use[q.item] = (use[q.item] || 0) + 1; wuse[q.ward] = (wuse[q.ward] || 0) + 1; });
    var q = one(kind, items, all, R, use, wuse); if (!q) return null;
    q.id = nextId(qs); return q;
  }
  /* سؤال يكتبه المدير: اختيار من متعدد */
  function blank(qs) { return { id: nextId(qs), kind: 'custom', level: 2, item: '', ward: 0, q: '', intro: '', show: '', quran: false, opts: ['', '', '', ''], a: 0 }; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* نص السؤال: الآيات المقتبسة ﴿…﴾ بخط الآيات، ومكان الكلمة الناقصة */
  function html(text, blank) {
    var out = esc(text).replace(/﴿[^﴾]*﴾/g, function (m) { return '<span class="q">' + m + '</span>'; });
    return out.replace('\u2063', blank || '<span class="blank" aria-label="كلمة ناقصة"></span>');
  }
  return { generate: generate, replace: replace, add: add, blank: blank, html: html, rng: rng, shuffle: shuffle, LABEL: LABEL, ADDABLE: ADDABLE, bare: bare, noNums: noNums };
})();
if (typeof module !== 'undefined') module.exports = TestGen;
