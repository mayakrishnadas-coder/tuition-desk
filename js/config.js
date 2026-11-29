/* Backend address (Apps Script Web App URL). Safe to publish: tutor
   actions need the secret key, and parents need their code + PIN. */
window.TD_BACKEND = '';

/* Practice mode: index.html?demo=1 / class.html?demo=1 – separate data, nothing sent anywhere */
window.TD_DEMO = /[?&]demo=1\b/.test(location.search);
if (window.TD_DEMO) window.TD_BACKEND = '';
