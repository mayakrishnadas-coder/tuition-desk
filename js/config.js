/* Backend address (Apps Script Web App URL). Safe to publish: tutor
   actions need the secret key, and parents need their code + PIN. */
window.TD_BACKEND = 'https://script.google.com/macros/s/AKfycbxi-o7lXCdvMJ-Zfy_tYHox0EGzJ4cz2fW_cHU_0-pMbgRdRC0d_TsJxpQwcI5FQ1ZSEA/exec';

/* Practice mode: index.html?demo=1 / class.html?demo=1 – separate data, nothing sent anywhere */
window.TD_DEMO = /[?&]demo=1\b/.test(location.search);
if (window.TD_DEMO) window.TD_BACKEND = '';

/* Tutor login (only a one-way hash is stored here, never the password) */
window.TD_LOGIN = { hash: '940205f8700bbef1d88d0dc81665f707af6de2c9df274bbc5b0434f9ba1fcfc8' };
