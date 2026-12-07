/* Marko Orga – E-Mail-Auswertung und Antwortvorlagen (komplett auf dem Gerät, ohne KI-Dienst) */
(function (root) {
  'use strict';
  var P = root.MOParser || (typeof require !== 'undefined' ? require('./parser.js') : null);

  var GREET_RE = /^(hallo|hi|hey|moin|servus|guten (tag|morgen|abend)|sehr geehrte[rs]?|liebe[rs]?|grüß gott|grüezi|salut)\b/i;
  var CLOSE_RE = /^(mit )?(freundlichen|besten|herzlichen|lieben|viele|beste|liebe|schöne)?\s*(grüßen|grüssen|grüße|grüsse|gruß|gruss)\b|^(lg|vg|mfg|best regards|kind regards|regards|cheers|ciao|bis bald|danke und gruß)\b/i;
  var HEADER_RE = /^(von|from|an|to|kopie|cc|bcc|datum|date|gesendet|sent|betreff|subject|antwort an|reply-to)\s*:/i;
  var JUNK_RE = /^(\d{1,2}[:.]\d{2}\s*(uhr)?|[\W\d_]{0,6}|.*\b(5g|lte|wlan)\b.*|posteingang|inbox|zurück|antworten|weiterleiten|löschen|archivieren|details|ausblenden|mehr anzeigen)$/i;

  function cleanLines(text) {
    return String(typeof text === 'string' ? text : '').slice(0, 30000).replace(/\r/g, '').replace(/(\p{L})-\n\s*(\p{Ll})/gu, '$1$2').split('\n')
      .map(function (l) { return l.replace(/[|_~^`]+/g, ' ').replace(/\s+/g, ' ').trim(); })
      .filter(function (l) { return l && !JUNK_RE.test(l) && /\p{L}{2,}/u.test(l); });
  }
  function cap(s) { s = (s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function stripMail(s) { return s.replace(/<[^>]*>?/g, '').replace(/\S+@\S+/g, '').replace(/["„“]/g, '').replace(/\s+/g, ' ').trim(); }
  var ORG_RE = /(^|\s)(ihr|ihre|euer|eure|team|kundenservice|kundendienst|service|support|newsletter|gmbh|ag|kg|ug|ohg|e\.v\.|verwaltung|hausverwaltung|abteilung|info|stadtwerke|bank|sparkasse|versicherung|praxis|restaurant|amt|bürgeramt|finanzamt|krankenkasse|shop|online|kanzlei|hotel|pension|ihk|hwk|mvz|immobilien|physiotherapie|ergotherapie|klinik|klinikum|zentrum|apotheke|steuerberatung|steuerkanzlei|autohaus|werkstatt|elektro|sanitär|kita|schule|verein|stiftung|institut|agentur|verlag|studio|salon|bedarf|handel|vertrieb|logistik|versand|zalando|amazon|paypal|vodafone|telekom|o2|dhl|hermes|ikea|netflix|spotify|zahnarztpraxis|arztpraxis|gemeinschaftspraxis|kundenportal|noreply|no-reply)(\s|$|-)/i;
  function isOrg(s) { return !!s && (ORG_RE.test(s) || /(^|\s)\p{Lu}{2,}(\s|$)/u.test(s) || /\p{L}-\p{Lu}/u.test(s)); }
  function looksPerson(s) { return !!s && looksName(s.replace(/^(dr\.|prof\.|frau|herr)\s+/i, '')) && !isOrg(s.replace(/^(dr\.|prof\.)\s+/i, '')) && s.split(' ').length <= 4; }
  var DATELINE_RE = /^(heute|gestern|vorgestern)\b|^(mo|di|mi|do|fr|sa|so)\p{L}*\.?,?\s+\d|^\d{1,2}\.\s?\p{L}+\.?\s+\d{4}|^\d{1,2}\.\d{1,2}\.\d{2,4}(\s*(,|um)|$)|^\d{1,2}:\d{2}$/iu;
  function looksName(s) {
    var w = s.split(' ');
    return w.length >= 1 && w.length <= 4 && s.length <= 40 && w.every(function (x) { return /^(\p{Lu}[\p{L}'.-]*|von|van|de|der|zu|und|&|GmbH|AG|KG|e\.V\.|UG)$/u.test(x); });
  }

  function analyze(text, now) {
    now = now || new Date();
    var lines = cleanLines(text);
    var a = { absender: '', betreff: '', name: '', anrede: 'sie', typ: 'info', termin: null, frist: '', betrag: '', frage: false, text: lines.join('\n') };
    var gi = -1, ci = -1;
    // Absender-Adresse (für "In Mail öffnen")
    var em = (String(text || '').match(/(?:von|from)\s*:[^\n]*?([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/i) || [])[1] || (String(text || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/) || [])[0] || '';
    a.email = em.replace(/[.,;>]+$/, '');
    lines.forEach(function (l, i) {
      var m;
      if ((m = l.match(/^(von|from)\s*:\s*(.+)$/i)) && !a.absender) a.absender = stripMail(m[2]) || m[2].trim();
      if ((m = l.match(/^(betreff|subject)\s*:\s*(.+)$/i)) && !a.betreff) a.betreff = m[2].trim();
      if (gi < 0 && GREET_RE.test(l)) gi = i;
      if (CLOSE_RE.test(l)) ci = i;
    });
    // Betreff ohne "Betreff:": Zeile direkt vor der Anrede, die kein Kopf-/Datumsfeld ist
    if (!a.betreff && gi > 0) {
      for (var k = gi - 1; k >= 0 && k >= gi - 4; k--) {
        var c = lines[k];
        if (HEADER_RE.test(c) || DATELINE_RE.test(c) || c.length < 4 || /@/.test(c)) continue;
        if (a.absender && c.indexOf(a.absender) >= 0) continue;
        a.betreff = c; break;
      }
    }
    a.betreff = a.betreff.replace(/^((aw|re|wg|fwd?)\s*:\s*)+/i, '').slice(0, 120);
    // Name aus der Grußformel (Zeile nach "Viele Grüße")
    if (ci >= 0) {
      var tail = lines[ci].replace(CLOSE_RE, '').replace(/^[\s,.]+/, '').trim();
      var cand = looksName(tail) && tail ? tail : (lines[ci + 1] || '');
      cand = stripMail(cand.replace(/,$/, ''));
      if (looksPerson(cand)) a.name = cand;
    }
    if (!a.absender && gi > 0) { for (var j = 0; j < gi; j++) { var s = stripMail(lines[j]); if (looksName(s) && !HEADER_RE.test(lines[j]) && !DATELINE_RE.test(lines[j])) { a.absender = s; break; } } }
    if (!a.absender) a.absender = a.name;
    if (!a.name && looksPerson(a.absender)) a.name = a.absender;

    var bodyLines = lines.slice(gi >= 0 ? gi : 0, ci >= 0 && ci > gi ? ci : lines.length).filter(function (l) { return !HEADER_RE.test(l) && !DATELINE_RE.test(l); });
    var body = bodyLines.join(' ');
    var bodyNoGreet = (gi >= 0 ? bodyLines.slice(1) : bodyLines).join('\n');
    var bl = body.toLowerCase();
    var duHits = (bl.match(/(^|[^\p{L}])(du|dich|dir|dein|deine|deinen|deinem|euch|ihr habt|hast|kannst|bist)(?=[^\p{L}]|$)/gu) || []).length;
    var sieHits = (body.match(/(^|[^\p{L}])(Ihnen|Ihr|Ihre|Ihren|Ihrem|Ihrer)(?=[^\p{L}]|$)|sehr geehrte|(^|[^.!?]\s)Sie(?=[^\p{L}])/giu) || []).length;
    var greet = gi >= 0 ? lines[gi].toLowerCase() : '';
    a.anrede = /sehr geehrte|guten tag/.test(greet) ? 'sie' : (duHits > sieHits || /^(hallo|hi|hey|moin|servus|liebe)/.test(greet) && sieHits === 0) ? 'du' : 'sie';
    a.frage = /\?/.test(body) || /bitte (um|teilen|geben|bestätigen|melden|antworten|rückmeldung)|rückmeldung|bescheid|bestätigen sie|teilen sie|lassen sie|lass mich|gib mir/i.test(body);

    var all = lines.join(' ');
    // Betrag: bevorzugt Gesamt/Brutto/zu zahlen, sonst der größte
    var amounts = [], am, AM = /(?:(\d{1,3}(?:\.\d{3})+|\d+)(,\d{2}|,-{1,2})?\s*(?:€|eur\b|euro\b))|(?:(?:€|eur)\s*(\d{1,3}(?:\.\d{3})+|\d+)(,\d{2})?)/gi;
    while ((am = AM.exec(body))) {
      var whole = am[1] || am[3], cents = (am[2] || am[4] || ',00').replace(/,-+/, ',00');
      var val = parseFloat(whole.replace(/\./g, '') + '.' + cents.slice(1));
      var before = body.slice(Math.max(0, am.index - 40), am.index).toLowerCase();
      amounts.push({ v: val, s: whole + cents + ' €', key: /gesamt|brutto|zu zahlen|zahlbetrag|offene[nr]? betrag|endbetrag|summe|forderung|fällig/.test(before) });
    }
    if (amounts.length) { var pick = amounts.filter(function (x) { return x.key; }).pop() || amounts.slice().sort(function (x, y) { return y.v - x.v; })[0]; a.betrag = pick.s; }
    var PHISH = /konto (wurde |wird )?(vorübergehend )?(gesperrt|eingeschränkt)|bestätigen sie ihre (daten|identität|zahlungsdaten)|klicken sie (hier|auf den (folgenden )?link)|verifizieren sie|ungewöhnliche aktivität|zugangsdaten|\btan\b|passwort (ändern|bestätigen)|zollgebühr|zustellgebühr|ihr paket (konnte|wartet)|gewinn(er)?\b.*(ausgewählt|abholen)/i;
    var ADS = /newsletter|abmelden|unsubscribe|rabatt|gutschein|\bsale\b|% auf|angebot(e)? (der woche|nur)|jetzt (shoppen|kaufen|entdecken)|black friday|cyber monday|nicht mehr erhalten/i;
    var CANCEL = /abgesagt|absagen|absage|fällt (leider )?aus|entfällt|entfallen|storniert|stornierung|verschieben müssen|verschoben werden|leider nicht stattfinden|nicht wahrnehmen/i;
    var MONEY = /rechnung|mahnung|zahlungserinnerung|inkasso|lnkasso|forderung|offene[nr]? (betrag|posten)|überweisen sie|bitte überweisen|fällig|lastschrift|zahlungsaufforderung|beitrag/i;
    var DOCS = /unterlagen|dokumente|nachweis|nachweise|belege|formular|ausfüllen|einreichen|zusenden|zuschicken|kopie (ihres|deines)|bescheinigung/i;
    var CALLBACK = /rückruf|zurückrufen|rufen sie (mich|uns)|ruf (mich|mal) an|melden sie sich|meld dich|um rückmeldung|kurz telefonieren/i;
    if (PHISH.test(all)) a.typ = 'warnung';
    else if (ADS.test(all) && !/termin|rechnung/i.test(a.betreff)) a.typ = 'werbung';
    else if (CANCEL.test(body)) a.typ = 'absage';
    else if (DOCS.test(body) && !a.betrag && !/mahnung|inkasso|lnkasso|zahlungserinnerung/i.test(body)) a.typ = 'unterlagen';
    else if (MONEY.test(body) && (a.betrag || /mahnung|inkasso|lnkasso|forderung|rechnung/i.test(body))) a.typ = 'rechnung';
    else if (DOCS.test(body)) a.typ = 'unterlagen';
    else if (/termin|einladung|einladen|treffen|besprechung|meeting|vorbeikommen|besuch|wartung|ablesung|reservierung|reserviert|gespräch|feier|party|essen gehen|kaffee/i.test(body)) a.typ = 'termin';
    else if (CALLBACK.test(body)) a.typ = 'rueckruf';
    else if (a.frage) a.typ = 'anfrage';
    var mf = body.match(/(?:bis|spätestens)\s+(?:spätestens\s+)?(?:zum |am )?(\d{1,2}\.\s?\d{1,2}\.(?:\d{2,4})?|\d{1,2}\.\s?(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(?:\s\d{4})?|(?:nächste[nm]? )?(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|morgen|übermorgen|ende (?:der|des|dieser|nächster) (?:woche|monats))/iu);
    if (mf) a.frist = 'bis ' + mf[1].trim();
    // Termin: erster Satz mit konkretem Datum in der Zukunft
    if (P) {
      var prot = bodyNoGreet.replace(/\n/g, ' ').replace(/(\d)\.\s+/g, '$1.\u00a7').replace(/(^|\s)(mo|di|mi|do|fr|sa|so|ca|bzw|nr|str|dr|tel|inkl|evtl|ggf|z\.b|u\.a)\.\s+/gi, '$1$2.\u00a7');
      var sents = prot.split(/[.!?]\s+/).map(function (x) { return x.replace(/\u00a7/g, ' '); });
      for (var q = 0; q < sents.length; q++) {
        if (!/\d|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag/i.test(sents[q])) continue;
        var r = P.parse(sents[q], now);
        if (a.typ === 'absage' || a.typ === 'werbung' || a.typ === 'warnung') break;
        if (r.type === 'termin' && r.date && r.date >= P.ymd(now)) {
          var far = (new Date(r.date) - now) / 864e5 > 300 && !/\d{4}/.test(sents[q]);
          if (far) continue; // z. B. "am 30.11." liegt in der Vergangenheit, nicht im nächsten Jahr
          var isDeadline = /(^|\s)(bis|spätestens|ab|gültig|zum)\s+(spätestens\s+)?(zum |dem |am |den )?(\d|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|ende)/i.test(sents[q]) && !/termin|treffen|kommt|kommen|vorbei|besuch|einladung/i.test(sents[q]);
          if (isDeadline && a.typ !== 'rechnung') { a.fristDate = a.fristDate || r.date; if (!a.frist) a.frist = 'bis ' + fmtDate(r.date, null); continue; }
          var time = r.time;
          if (!time && sents[q + 1] && /\d{1,2}(:\d{2})?\s*uhr|(^|\s)um \d|(^|\s)ab \d/i.test(sents[q + 1])) { var r2 = P.parse(sents[q + 1], now); if (r2.time) time = r2.time; }
          var goodSubj = a.betreff && /\p{L}{5,}/u.test(a.betreff) && !/^(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|heute|morgen|termin|frage|info|hallo|hi)\W*$/i.test(a.betreff);
          var title = a.typ === 'rechnung' ? 'Bezahlen: ' + (a.absender || a.betreff || 'Rechnung') + (a.betrag ? ' (' + a.betrag + ')' : '') : goodSubj ? a.betreff : a.name ? 'Termin mit ' + a.name : (a.absender ? 'Termin: ' + a.absender : 'Termin');
          a.termin = { date: r.date, time: time, title: title.slice(0, 50) };
          break;
        }
      }
    }
    if (a.termin && !a.termin.frist && /^(anfrage|info|rueckruf)$/.test(a.typ)) a.typ = 'termin';
    if (/versandbestätigung|versendet|ihre sendung|sendungsnummer|zustellung|wird (ihnen )?geliefert|ist unterwegs|bestellbestätigung|buchungsbestätigung|vielen dank für ihre bestellung/i.test(all) && !a.frage) { a.typ = 'info'; if (a.termin) a.termin.title = (a.betreff || 'Lieferung').slice(0, 40); }
    if (!a.termin && a.fristDate && a.typ !== 'werbung' && a.typ !== 'warnung') a.termin = { date: a.fristDate, time: null, title: 'Frist: ' + (a.betreff || a.absender || 'E-Mail').slice(0, 40), frist: true };
    if (a.typ === 'termin' && !a.termin && !/termin|einladung|treffen/i.test(body)) a.typ = a.frage ? 'anfrage' : 'info';
    return a;
  }

  function fmtDate(d, t) {
    var p = d.split('-').map(Number), x = new Date(p[0], p[1] - 1, p[2]);
    return x.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (t ? ' um ' + t + ' Uhr' : '');
  }
  function wishSentence(w) {
    w = (w || '').trim().replace(/\s+/g, ' ');
    if (!w) return '';
    w = cap(w);
    if (!/[.!?]$/.test(w)) w += '.';
    return w;
  }

  function replies(a, wish, signature) {
    var du = a.anrede === 'du';
    var first = (a.name || '').split(' ')[0];
    var hello;
    var nm = a.name || '', fam = nm.split(' ').pop();
    var gender = /^frau\s/i.test(nm) || new RegExp('frau\\s+(dr\\.\\s+)?' + fam, 'i').test(a.text) ? 'f' : /^herr\s/i.test(nm) || new RegExp('herr(n)?\\s+(dr\\.\\s+)?' + fam, 'i').test(a.text) ? 'm' : '';
    var dr = /(^|\s)dr\.\s/i.test(nm) ? 'Dr. ' : '';
    if (du) hello = first && !/^(frau|herr|dr\.)$/i.test(first) ? 'Hallo ' + first + ',' : 'Hallo,';
    else if (nm && gender === 'f') hello = 'Sehr geehrte Frau ' + dr + fam + ',';
    else if (nm && gender === 'm') hello = 'Sehr geehrter Herr ' + dr + fam + ',';
    else if (nm && nm.split(' ').length >= 2) hello = 'Guten Tag ' + nm.replace(/^(frau|herr)\s+/i, '') + ',';
    else hello = 'Sehr geehrte Damen und Herren,';
    var thanks = du ? 'danke für deine Nachricht.' : 'vielen Dank für Ihre Nachricht.';
    var Sie = du ? 'du' : 'Sie', Ihnen = du ? 'dir' : 'Ihnen', Ihr = du ? 'dein' : 'Ihr';
    var sig = (signature || 'Mit freundlichen Grüssen').trim();
    var subj = 'AW: ' + (a.betreff || (du ? 'Deine Nachricht' : 'Ihre Nachricht'));
    function mk(art, body) { return { art: art, betreff: subj, text: hello + '\n\n' + body.trim() + '\n\n' + sig }; }
    var out = [];
    var w = wishSentence(wish);
    if (w) out.push(mk('Dein Wunsch', thanks + ' ' + w));
    var when = a.termin ? fmtDate(a.termin.date, a.termin.time) : '';
    var Kon = 'Könn' + (du ? 'test du' : 'ten Sie');
    if (a.typ === 'warnung' || a.typ === 'werbung') return [];
    if (a.typ === 'absage') {
      out.push(mk('Danke, neuer Termin', thanks + ' Schade, dass es nicht klappt. ' + Kon + ' mir bitte einen neuen Termin vorschlagen?'));
      out.push(mk('Alles klar', (du ? 'danke für die Info, alles klar.' : 'vielen Dank für die Information, das ist in Ordnung.')));
      out.push(mk('Ich melde mich', thanks + ' Ich melde mich in den nächsten Tagen wegen eines neuen Termins.'));
    } else if (a.typ === 'unterlagen') {
      out.push(mk('Schicke ich', thanks + ' Ich schicke ' + Ihnen + ' die Unterlagen so schnell wie möglich' + (a.frist ? ', spätestens ' + a.frist.replace(/^bis\s+/, 'bis ') : '') + '.'));
      out.push(mk('Rückfrage', thanks + ' Welche Unterlagen brauch' + (du ? 'st du' : 'en Sie') + ' genau? Dann kann ich sie gezielt zusammenstellen.'));
      out.push(mk('Mehr Zeit', thanks + ' Ich brauche für die Unterlagen leider noch etwas Zeit. Ist das in Ordnung?'));
    } else if (a.typ === 'rueckruf') {
      out.push(mk('Rufe an', thanks + ' Ich rufe ' + (du ? 'dich' : 'Sie') + ' so bald wie möglich zurück.'));
      out.push(mk('Zeitpunkt', thanks + ' Wann ' + (du ? 'bist du' : 'sind Sie') + ' am besten telefonisch erreichbar?'));
      out.push(mk('Lieber per Mail', thanks + ' Ich bin gerade schlecht erreichbar. ' + Kon + ' mir das Anliegen bitte kurz per E-Mail schreiben?'));
    } else if (a.typ === 'termin') {
      out.push(mk('Zusagen', thanks + (when ? ' Den Termin am ' + when + ' bestätige ich gerne. Ich bin da.' : ' Der Termin passt mir gut, ich bin dabei.')));
      out.push(mk('Anderer Termin', thanks + (when ? ' Am ' + when + ' kann ich leider nicht.' : ' Zu dem Zeitpunkt kann ich leider nicht.') + ' Könn' + (du ? 'test du' : 'ten Sie') + ' mir bitte einen anderen Termin vorschlagen?'));
      out.push(mk('Rückfrage', thanks + ' Bevor ich zusage, noch eine kurze Frage: Wie lange wird der Termin ungefähr dauern, und muss ich etwas vorbereiten oder mitbringen?'));
    } else if (a.typ === 'rechnung') {
      out.push(mk('Ich zahle', thanks + ' Ich überweise den offenen Betrag fristgerecht.'));
      out.push(mk('Schon bezahlt', thanks + ' Ich habe die Zahlung bereits veranlasst. Bitte prüf' + (du ? '' : 'en Sie') + ' noch einmal den Zahlungseingang.'));
      out.push(mk('Rückfrage', thanks + ' Zu der Rechnung habe ich noch eine Frage. Könn' + (du ? 'test du' : 'ten Sie') + ' mir die einzelnen Positionen bitte genauer aufschlüsseln?'));
    } else if (a.typ === 'anfrage') {
      out.push(mk('Zusagen', thanks + ' Gerne, das passt so für mich.'));
      out.push(mk('Ich melde mich', thanks + ' Ich kümmere mich darum und melde mich in den nächsten Tagen bei ' + Ihnen + '.'));
      out.push(mk('Absagen', thanks + ' Das ist für mich leider nicht möglich. Ich bitte um ' + Ihr + ' Verständnis.'));
    } else {
      out.push(mk('Danke', thanks + ' Ich habe alles erhalten und gelesen.'));
      out.push(mk('Ich melde mich', thanks + ' Ich schaue mir das in Ruhe an und melde mich bei ' + Ihnen + '.'));
      out.push(mk('Rückruf', thanks + ' Könn' + (du ? 'test du' : 'ten Sie') + ' mich bitte kurz anrufen? Dann können wir das am Telefon klären.'));
    }
    return out.slice(0, 3);
  }

  function summary(a) {
    var s = [];
    var who = a.absender || 'Jemand';
    s.push(who + (a.betreff ? ' schreibt wegen „' + a.betreff + '“.' : ' hat dir geschrieben.'));
    if (a.typ === 'warnung') return 'Achtung: Diese Mail sieht nach Betrug (Phishing) aus. Nicht antworten, keinen Link öffnen und keine Daten eingeben. Im Zweifel die Firma direkt über die bekannte Telefonnummer anrufen.';
    if (a.typ === 'werbung') return who + ' schickt Werbung oder einen Newsletter. Eine Antwort ist nicht nötig.';
    if (a.typ === 'absage') s.push('Ein Termin wurde abgesagt oder verschoben.');
    if (a.typ === 'unterlagen') s.push('Es werden Unterlagen von dir gebraucht.');
    if (a.typ === 'rueckruf') s.push('Du wirst um einen Rückruf gebeten.');
    if (a.typ === 'rechnung') s.push('Es geht um Geld' + (a.betrag ? ': ' + a.betrag + ' (bitte in der Mail prüfen)' : '') + '.');
    if (a.termin && !a.termin.frist) s.push((a.typ === 'rechnung' ? 'Zahlen bis: ' : 'Termin: ') + fmtDate(a.termin.date, a.termin.time) + '.');
    else if (a.frist) s.push('Frist: ' + a.frist + '.');
    if (a.frage && a.typ !== 'rueckruf') s.push('Du wirst um eine Antwort gebeten.');
    return s.join(' ');
  }

  var api = { analyze: analyze, replies: replies, summary: summary, cleanLines: cleanLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MOMail = api;
})(typeof window !== 'undefined' ? window : globalThis);
