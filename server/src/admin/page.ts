/**
 * The juristen website, served by GET /admin. Self-contained (no build step,
 * no external assets) so it runs on the existing server. User data is only
 * ever inserted with textContent, never as HTML. The inline script and style
 * carry a per-request CSP nonce.
 *
 * Keep the script free of template literals: this file is itself a template.
 */
export function adminPage(nonce: string): string {
  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>FixJeZaak · Juristen</title>
<style nonce="${nonce}">
  :root {
    --navy: #101C3D; --bg: #F7F5F1; --surface: #FFFFFF; --muted: #F1EEE8;
    --border: #E6E2D9; --text: #12172B; --text2: #5B6272; --text3: #8B90A0;
    --accent: #2F6FED; --accentBg: #E8EEFC; --success: #1B8A5A; --successBg: #E7F5EE;
    --warning: #C8760A; --warningBg: #FCF0DE; --danger: #C3402F; --dangerBg: #FBEAE7;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); }
  header { background: var(--navy); color: #fff; padding: 16px 24px; display: flex; align-items: center; gap: 16px; }
  header h1 { font-size: 18px; margin: 0; flex: 1; }
  header h1 span { opacity: .6; font-weight: 400; }
  main { max-width: 920px; margin: 0 auto; padding: 24px 16px 64px; }
  button, select, input, textarea { font: inherit; }
  button { border: 0; border-radius: 999px; padding: 8px 16px; cursor: pointer; background: var(--muted); color: var(--text); }
  button:hover { filter: brightness(.96); }
  button:disabled { opacity: .5; cursor: default; }
  button.primary { background: var(--navy); color: #fff; }
  button.link { background: none; color: #fff; opacity: .8; padding: 4px 8px; }
  .tabs { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
  .tabs button.active { background: var(--navy); color: #fff; }
  .count { display: inline-block; min-width: 20px; padding: 0 6px; margin-left: 6px; border-radius: 999px; background: var(--warning); color: #fff; font-size: 12px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 20px; margin-bottom: 12px; }
  .card h2 { font-size: 17px; margin: 0 0 4px; }
  .meta { color: var(--text2); font-size: 14px; }
  .grid { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 12px 0; font-size: 14px; }
  .grid dt { color: var(--text3); }
  .grid dd { margin: 0; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  .badge { display: inline-block; font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; }
  .badge.open { background: var(--warningBg); color: var(--warning); }
  .badge.done { background: var(--successBg); color: var(--success); }
  .badge.info { background: var(--accentBg); color: var(--accent); }
  details { margin-top: 12px; }
  summary { cursor: pointer; color: var(--accent); font-size: 14px; }
  pre { white-space: pre-wrap; background: var(--muted); border-radius: 12px; padding: 12px; font: 13px/1.5 ui-monospace, Menlo, monospace; }
  .handle { border-top: 1px solid var(--border); margin-top: 16px; padding-top: 16px; display: grid; gap: 8px; }
  .handle label { font-size: 13px; color: var(--text2); }
  select, input, textarea { border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; background: #fff; width: 100%; }
  textarea { min-height: 64px; resize: vertical; }
  .empty { text-align: center; color: var(--text2); padding: 48px 16px; }
  .error { background: var(--dangerBg); color: var(--danger); border-radius: 12px; padding: 12px 16px; margin-bottom: 16px; }
  .login { max-width: 380px; margin: 80px auto; }
  .login p { color: var(--text2); }
  .login form { display: grid; gap: 12px; }
  .hidden { display: none !important; }
  .question { white-space: pre-wrap; background: var(--muted); border-radius: 12px; padding: 12px; margin: 12px 0 0; }
</style>
</head>
<body>
<header>
  <h1>FixJeZaak <span>· Juristen</span></h1>
  <button id="refresh" class="link hidden" type="button">Vernieuwen</button>
  <button id="logout" class="link hidden" type="button">Uitloggen</button>
</header>
<main>
  <section id="login" class="card login hidden">
    <h2>Inloggen</h2>
    <p>Vul de admin-token in. Die staat als ADMIN_TOKEN in de .env van de server.</p>
    <form id="login-form">
      <input id="token" type="password" autocomplete="current-password" placeholder="Admin-token" required>
      <button class="primary" type="submit">Inloggen</button>
    </form>
  </section>
  <section id="app" class="hidden">
    <div id="error" class="error hidden"></div>
    <nav class="tabs">
      <button type="button" data-tab="open">Bezwaren indienen<span id="count-open" class="count hidden"></span></button>
      <button type="button" data-tab="done">Ingediend</button>
      <button type="button" data-tab="bookings">Gesprekken<span id="count-bookings" class="count hidden"></span></button>
    </nav>
    <div id="list"></div>
  </section>
</main>
<script nonce="${nonce}">
(function () {
  'use strict';
  var TOKEN_KEY = 'fjz-admin-token';
  var JURIST_KEY = 'fjz-admin-jurist';
  var state = { tab: 'open', juristen: [] };
  var OPTION_LABELS = { '15min': 'Gesprek van 15 minuten', '30min': 'Gesprek van 30 minuten', volledige_review: 'Volledige review' };
  var BOOKING_STATUS = { requested: 'Nieuw', contacted: 'Contact opgenomen', done: 'Afgerond' };

  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === 'text') node.textContent = attrs[key];
        else if (key === 'class') node.className = attrs[key];
        else if (key === 'onclick') node.addEventListener('click', attrs[key]);
        else node.setAttribute(key, attrs[key]);
      });
    }
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function formatDate(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function token() { return sessionStorage.getItem(TOKEN_KEY) || ''; }

  function api(path, options) {
    options = options || {};
    var headers = { 'x-admin-token': token() };
    if (options.body) headers['content-type'] = 'application/json';
    return fetch('/admin/api' + path, { method: options.method || 'GET', headers: headers, body: options.body ? JSON.stringify(options.body) : undefined })
      .then(function (res) {
        if (res.status === 401) { logout(); throw new Error('Je sessie is verlopen. Log opnieuw in.'); }
        return res.json().then(function (data) {
          if (!res.ok) {
            var messages = { mandate_revoked: 'De gebruiker heeft de machtiging ingetrokken. Dien dit bezwaar niet in.', not_open: 'Deze aanvraag is al afgehandeld of ingetrokken.' };
            throw new Error(messages[data.error] || ('Er ging iets mis (' + res.status + ').'));
          }
          return data;
        });
      });
  }

  function showError(message) {
    var box = $('error');
    box.textContent = message || '';
    box.classList.toggle('hidden', !message);
  }

  function download(filename, text) {
    var url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    var link = el('a', { href: url, download: filename });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function letterText(item) { return item.paragraphs.join('\\n\\n'); }
  function mandateText(item) { return item.mandate ? item.mandate.text + '\\n\\nVerificatiecode: ' + item.mandate.verificationCode : ''; }

  function row(label, value) {
    if (!value) return [];
    return [el('dt', { text: label }), el('dd', { text: value })];
  }

  function grid(rows) {
    var dl = el('dl', { class: 'grid' });
    rows.forEach(function (pair) { pair.forEach(function (node) { dl.appendChild(node); }); });
    return dl;
  }

  function juristSelect() {
    var select = el('select', { 'aria-label': 'Jurist' });
    var saved = localStorage.getItem(JURIST_KEY);
    state.juristen.forEach(function (j) {
      var option = el('option', { value: j.id, text: j.name });
      if (j.id === saved) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener('change', function () { localStorage.setItem(JURIST_KEY, select.value); });
    return select;
  }

  function submissionCard(item) {
    var m = item.mandate;
    var done = item.status === 'submitted';
    var title = (m ? m.fullName : 'Onbekend') + ' - ' + (item.recipient || '');
    var card = el('article', { class: 'card' }, [
      el('span', { class: 'badge ' + (done ? 'done' : 'open'), text: done ? 'Ingediend' : 'Te doen' }),
      el('h2', { text: title }),
      el('div', { class: 'meta', text: done ? 'Ingediend ' + formatDate(item.submittedAt) + (item.submittedBy ? ' door ' + item.submittedBy.name : '') : 'Aangevraagd ' + formatDate(item.requestedAt) }),
      grid([].concat(
        [row('Instantie', item.recipient)],
        m ? [row('Onderwerp', m.subject), row('Kenmerk', m.reference), row('Adres', m.address + ', ' + m.postcode + ' ' + m.city),
             row('Machtiging', 'Ondertekend ' + formatDate(m.signedAt) + ' - code ' + m.verificationCode + (m.revokedAt ? ' (ingetrokken)' : ''))] : [row('Machtiging', 'Niet gevonden')],
        [row('Notitie', item.juristNote), row('Dossier', item.caseId)]
      )),
      el('div', { class: 'actions' }, [
        el('button', { type: 'button', text: 'Brief downloaden', onclick: function () { download('bezwaar-' + item.actionId + '.txt', letterText(item)); } }),
        m ? el('button', { type: 'button', text: 'Machtiging downloaden', onclick: function () { download('machtiging-' + m.verificationCode + '.txt', mandateText(item)); } }) : null,
        el('button', { type: 'button', text: 'Brief kopiëren', onclick: function (event) {
          var button = event.currentTarget;
          navigator.clipboard.writeText(letterText(item)).then(function () { button.textContent = 'Gekopieerd'; setTimeout(function () { button.textContent = 'Brief kopiëren'; }, 1500); });
        } })
      ]),
      el('details', null, [el('summary', { text: 'Brief bekijken' }), el('pre', { text: letterText(item) })]),
      m ? el('details', null, [el('summary', { text: 'Machtiging bekijken' }), el('pre', { text: mandateText(item) })]) : null
    ]);

    if (!done && m) {
      var select = juristSelect();
      var note = el('textarea', { placeholder: 'Bijvoorbeeld: ingediend via het CJIB-formulier, ontvangstbevestiging 12345', maxlength: '1000' });
      var submit = el('button', { class: 'primary', type: 'button', text: 'Markeer als ingediend' });
      submit.addEventListener('click', function () {
        if (!confirm('Heb je het bezwaar met de machtiging ingediend bij ' + (item.recipient || 'de instantie') + '? De gebruiker krijgt hiervan bericht.')) return;
        submit.disabled = true;
        api('/submissions/' + encodeURIComponent(item.actionId) + '/submitted', { method: 'POST', body: { juristId: select.value, note: note.value.trim() || undefined } })
          .then(function () { showError(''); load(); })
          .catch(function (error) { submit.disabled = false; showError(error.message); });
      });
      card.appendChild(el('div', { class: 'handle' }, [
        el('label', { text: 'Ingediend door' }), select,
        el('label', { text: 'Notitie voor de gebruiker (optioneel)' }), note,
        el('div', null, [submit])
      ]));
    }
    return card;
  }

  function bookingCard(booking) {
    var jurist = state.juristen.filter(function (j) { return j.id === booking.professionalId; })[0];
    var buttons = el('div', { class: 'actions' });
    ['contacted', 'done'].forEach(function (status) {
      if (booking.status === status) return;
      buttons.appendChild(el('button', { type: 'button', text: BOOKING_STATUS[status], onclick: function (event) {
        event.currentTarget.disabled = true;
        api('/bookings/' + encodeURIComponent(booking.id) + '/status', { method: 'POST', body: { status: status } })
          .then(function () { showError(''); load(); })
          .catch(function (error) { showError(error.message); });
      } }));
    });
    var email = el('a', { href: 'mailto:' + booking.email, text: booking.email });
    var dl = grid([row('Jurist', jurist ? jurist.name : booking.professionalId), row('Telefoon', booking.phone), row('Aangevraagd', formatDate(booking.createdAt))]);
    dl.insertBefore(el('dd', null, [email]), dl.firstChild);
    dl.insertBefore(el('dt', { text: 'E-mail' }), dl.firstChild);
    return el('article', { class: 'card' }, [
      el('span', { class: 'badge ' + (booking.status === 'done' ? 'done' : booking.status === 'contacted' ? 'info' : 'open'), text: BOOKING_STATUS[booking.status] || booking.status }),
      el('h2', { text: booking.name + ' - ' + (OPTION_LABELS[booking.option] || booking.option) }),
      dl,
      el('div', { class: 'question', text: booking.question }),
      buttons
    ]);
  }

  function render(items, makeCard, emptyText) {
    var list = $('list');
    list.replaceChildren();
    if (items.length === 0) { list.appendChild(el('div', { class: 'empty', text: emptyText })); return; }
    items.forEach(function (item) { list.appendChild(makeCard(item)); });
  }

  function setCount(id, n) {
    var badge = $(id);
    badge.textContent = String(n);
    badge.classList.toggle('hidden', !n);
  }

  function load() {
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === state.tab); });
    return Promise.all([api('/submissions?state=open'), api('/bookings')]).then(function (results) {
      var open = results[0], bookings = results[1];
      setCount('count-open', open.length);
      setCount('count-bookings', bookings.filter(function (b) { return b.status === 'requested'; }).length);
      if (state.tab === 'open') render(open, submissionCard, 'Geen bezwaren om in te dienen.');
      else if (state.tab === 'bookings') render(bookings, bookingCard, 'Nog geen aanvragen voor een gesprek.');
      else return api('/submissions?state=done').then(function (done) { render(done, submissionCard, 'Nog niets ingediend.'); });
    }).catch(function (error) { showError(error.message); });
  }

  function showApp(loggedIn) {
    $('login').classList.toggle('hidden', loggedIn);
    $('app').classList.toggle('hidden', !loggedIn);
    $('logout').classList.toggle('hidden', !loggedIn);
    $('refresh').classList.toggle('hidden', !loggedIn);
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    showApp(false);
  }

  function start() {
    return api('/me').then(function (me) {
      state.juristen = me.juristen;
      showApp(true);
      showError('');
      return load();
    });
  }

  $('login-form').addEventListener('submit', function (event) {
    event.preventDefault();
    sessionStorage.setItem(TOKEN_KEY, $('token').value.trim());
    start().catch(function () { alert('Onjuiste token.'); });
  });
  $('logout').addEventListener('click', logout);
  $('refresh').addEventListener('click', function () { load(); });
  document.querySelectorAll('[data-tab]').forEach(function (button) {
    button.addEventListener('click', function () { state.tab = button.getAttribute('data-tab'); load(); });
  });
  setInterval(function () { if (token() && !document.hidden) load(); }, 60000);

  if (token()) start().catch(function () { showApp(false); }); else showApp(false);
})();
</script>
</body>
</html>`;
}
