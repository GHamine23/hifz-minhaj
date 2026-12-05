/* قواعد النقاط: ملف واحد يستعمله الخادم (أبس سكريبت) والواجهة (للعرض والتجربة).
   القرارات في docs/decisions.md. */
var Rules = (function () {
  // استثناء الورد الأول: يُحسب ١٠ لمن أنجزه حتى نهاية الجمعة ٢٠ نوفمبر
  // والورد العاشر: يُحسب ١٠ حتى نهاية الأحد ٦ ديسمبر، تعويضًا عن توقف المنصة يومي الجمعة والسبت (قرار أمين ٥ ديسمبر)
  var GRACE = { 1: '2026-11-20', 10: '2026-12-06' };
  // أيام الاستدراك (قرار أمين ٢٦ نوفمبر): الفائت فيها بعشر نقاط، كيوم الجمعة. فرصة استثنائية
  var CATCH = { '2026-11-27': 1, '2026-11-28': 1, '2026-11-29': 1 };

  function isFriday(iso) {
    var d = new Date(iso + 'T12:00:00Z');
    return d.getUTCDay() === 5;
  }

  /* ward: {n, date}، localDate: تاريخ يوم الطالب بتوقيت بلده (yyyy-mm-dd).
     يعيد null إن لم يُفتح الورد بعد. */
  /* آخر يوم للورد: من الورد ٨ صار للورد يومان (قرار أمين ٢٩ نوفمبر)، وقبله يوم واحد */
  function end(ward) { return ward.end || ward.date; }
  /* الورد قائم في هذا اليوم (يومه الأول أو الثاني) */
  function on(ward, localDate) { return localDate >= ward.date && localDate <= end(ward); }
  function points(ward, localDate) {
    if (localDate < ward.date) return null;
    if (localDate <= end(ward)) return 10;
    if (GRACE[ward.n] && localDate <= GRACE[ward.n]) return 10;
    if (CATCH[localDate]) return 10;   // أيام الاستدراك (٢٧–٢٩ نوفمبر). ولا استدراك يوم الجمعة بعدها، فالجمعة صارت يوم ورد
    return 5;
  }

  function status(ward, localDate, done) {
    if (done) return done.points === 10 ? 'ontime' : 'late';
    if (localDate < ward.date) return 'upcoming';
    if (localDate <= end(ward)) return 'today';
    return 'missed';
  }

  return { points: points, status: status, isFriday: isFriday, end: end, on: on, GRACE: GRACE, CATCH: CATCH };
})();
if (typeof module !== 'undefined') module.exports = Rules;
