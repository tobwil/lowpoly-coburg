// Printable riddle maps: birthday version on/off, name and age of the birthday child, print button, fit the A4 pages to small screens.
// Name and age only live in the address after "#" (never sent to the server) and on the printed paper.
// A file of its own because the Content-Security-Policy allows no inline scripts.
(function () {
  var body = document.body;
  var box = document.getElementById('bday'), nameIn = document.getElementById('bname'), ageIn = document.getElementById('bage');
  var title0 = document.title;

  function read() {
    var h = new URLSearchParams(location.hash.slice(1));
    box.checked = h.has('geburtstag');
    nameIn.value = (h.get('name') || '').slice(0, 20);
    ageIn.value = (h.get('alter') || '').replace(/\D/g, '').slice(0, 2);
  }
  function genitive(n) { return /(s|ß|x|z|ce)$/i.test(n) ? n + '’' : n + 's'; }
  function each(sel, txt) { document.querySelectorAll(sel).forEach(function (el) { el.textContent = txt; }); }
  function show(write) {
    var on = box.checked, name = nameIn.value.trim(), age = ageIn.value.trim();
    body.classList.toggle('bday', on);
    var t = name ? 'Schatzsuche zu ' + genitive(name) + ' ' + (age ? age + '. ' : '') + 'Geburtstag' : 'Schatzsuche zum Geburtstag';
    each('.bTitle', t);
    each('.bName', name || 'dem Geburtstagskind');
    each('.bParents', name ? genitive(name) + ' Eltern' : 'den Eltern');
    document.title = on ? t + ' · MiniCoburg' : title0;
    if (write) {
      var h = new URLSearchParams();
      if (on) { h.set('geburtstag', ''); if (name) h.set('name', name); if (age) h.set('alter', age); }
      var s = h.toString().replace('geburtstag=', 'geburtstag');
      history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
      // keep the choice when switching to another round
      document.querySelectorAll('.bar nav a').forEach(function (a) { a.hash = s; });
    }
  }
  function fit() {
    var page = document.querySelector('.page'); if (!page) return;
    var w = page.offsetWidth + 24;
    // phones may widen the layout to the A4 page, so the screen width counts too
    var vw = Math.min(window.innerWidth, document.documentElement.clientWidth || 1e4, screen.width || 1e4);
    document.documentElement.style.setProperty('--zoom', Math.min(1, vw / w).toFixed(3));
  }

  if (!(window.CSS && CSS.supports && CSS.supports('page', 'land'))) document.documentElement.classList.add('nopage');
  read(); show(true); fit();
  box.addEventListener('change', function () { show(true); if (box.checked) nameIn.focus(); });
  nameIn.addEventListener('input', function () { show(true); });
  ageIn.addEventListener('input', function () { show(true); });
  window.addEventListener('hashchange', function () { read(); show(false); });
  window.addEventListener('resize', fit);
  document.getElementById('print').addEventListener('click', function () { window.print(); });
})();
