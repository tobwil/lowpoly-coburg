// Opt-out switch on datenschutz.html for the visitor statistics (Umami reads localStorage 'umami.disabled').
// A file of its own because the Content-Security-Policy allows no inline scripts.
(function () {
  var box = document.getElementById('statsOn'), out = document.getElementById('statsState');
  var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1';
  function off() { try { return !!localStorage.getItem('umami.disabled'); } catch (e) { return false; } }
  function show(announce) {
    box.checked = !off();
    var txt = dnt ? 'Dein Browser sendet „Do Not Track“: Es wird ohnehin nichts gezählt.'
      : box.checked ? 'Die Statistik ist in diesem Browser eingeschaltet.' : 'Die Statistik ist in diesem Browser abgeschaltet.';
    if (announce || dnt || !box.checked) out.textContent = txt;
  }
  box.addEventListener('change', function () {
    try { if (box.checked) localStorage.removeItem('umami.disabled'); else localStorage.setItem('umami.disabled', '1'); }
    catch (e) { out.textContent = 'Dein Browser erlaubt keinen lokalen Speicher; nutze stattdessen „Do Not Track“ oder einen Inhaltsblocker.'; return; }
    show(true);
  });
  show(false);
})();
