/* Marko Orga – deutscher Sprach-Parser (läuft komplett auf dem Gerät, ohne Server) */
(function (root) {
  'use strict';

  var MONTHS = { januar: 1, jan: 1, jänner: 1, februar: 2, feb: 2, 'märz': 3, maerz: 3, 'mär': 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12 };
  var WD = { sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6 };
  var MONTH_RE = Object.keys(MONTHS).sort(function (a, b) { return b.length - a.length; }).join('|');
  var WD_RE = Object.keys(WD).join('|');
  var L = '[^\\p{L}\\d]';

  /* ---------- Zahlwörter ---------- */
  var BASE = ['', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  var TENS = { 20: 'zwanzig', 30: 'dreißig', 40: 'vierzig', 50: 'fünfzig' };
  var CARD = { ein: 1, eine: 1, einer: 1, einem: 1, einen: 1 };
  for (var i = 1; i < 20; i++) CARD[BASE[i]] = i;
  Object.keys(TENS).forEach(function (t) {
    t = +t; CARD[TENS[t]] = t;
    for (var u = 1; u < 10; u++) CARD[(u === 1 ? 'ein' : BASE[u]) + 'und' + TENS[t]] = t + u;
  });
  CARD['dreissig'] = 30;
  var ORD = {};
  var ordStem = function (n) {
    var special = { 1: 'erst', 3: 'dritt', 7: 'siebt', 8: 'acht' };
    if (special[n]) return special[n];
    if (n < 20) return BASE[n] + 't';
    var t = Math.floor(n / 10) * 10, u = n % 10;
    return (u ? (u === 1 ? 'ein' : BASE[u]) + 'und' : '') + TENS[t] + 'st';
  };
  for (var n = 1; n <= 31; n++) ORD[ordStem(n)] = n;
  var byLen = function (o) { return Object.keys(o).sort(function (a, b) { return b.length - a.length; }).join('|'); };
  var CARD_RE = byLen(CARD), ORD_RE = byLen(ORD);
  var CARD_NUM_RE = Object.keys(CARD).filter(function (k) { return !/^ein(e|er|em|en)?$/.test(k); }).sort(function (a, b) { return b.length - a.length; }).join('|');

  function W(src, flags) { return new RegExp('(^|' + L + ')(?:' + src + ')(?=$|' + L + ')', flags || 'giu'); }

  function convertNumbers(text) {
    var t = text;
    // Ordinalzahlen: "am dritten Dezember" -> "am 3. Dezember"
    t = t.replace(W('(am|den|zum|vom|bis zum|ab dem)\\s+(' + ORD_RE + ')(?:e|en|er|es)'), function (m, p, pre, w) { return p + pre + ' ' + ORD[w.toLowerCase()] + '.'; });
    t = t.replace(W('(' + ORD_RE + ')(?:e|en|er|es)(\\s+(?:' + MONTH_RE + '))'), function (m, p, w, rest) { return p + ORD[w.toLowerCase()] + '.' + rest; });
    // "in einer Woche" -> "in 1 Woche"
    t = t.replace(W('(in)\\s+(einer|einem|einen|eine|ein)(\\s+(?:tag|tagen|woche|wochen|monat|monaten|stunde|stunden|minute|minuten))'), function (m, p, a, b, c) { return p + a + ' 1' + c; });
    // Zahlwort nach Präposition
    t = t.replace(W('(um|gegen|ab|bis|halb|viertel nach|viertel vor|dreiviertel|in)\\s+(' + CARD_RE + ')'), function (m, p, pre, w) { return p + pre + ' ' + CARD[w.toLowerCase()]; });
    // Zahlwort vor Einheit
    t = t.replace(W('(' + CARD_RE + ')(\\s+(?:uhr|tag|tage|tagen|woche|wochen|monat|monate|monaten|stunde|stunden|minute|minuten))'), function (m, p, w, rest) { return p + CARD[w.toLowerCase()] + rest; });
    // "17 Uhr dreißig"
    t = t.replace(W('(uhr)\\s+(' + CARD_NUM_RE + ')'), function (m, p, u, w) { return p + u + ' ' + CARD[w.toLowerCase()]; });
    return t;
  }

  /* ---------- Hilfen ---------- */
  function each(re, s, fn) {
    re.lastIndex = 0; var m, out = [];
    while ((m = re.exec(s))) {
      var start = m.index + m[1].length;
      out.push({ m: m, s: start, e: m.index + m[0].length });
      if (m[0].length === 0) re.lastIndex++;
    }
    out.forEach(function (o) { fn(o.m, o.s, o.e); });
  }
  function overlaps(spans, s, e) { return spans.some(function (x) { return s < x[1] && e > x[0]; }); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function validDate(y, m, d) { var x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? x : null; }
  function cap(s) { s = s.trim(); return s ? s.charAt(0).toLocaleUpperCase('de-DE') + s.slice(1) : s; }
  function hintOf(w) {
    w = (w || '').toLowerCase();
    if (/früh|morgen|vormittag/.test(w)) return 'morgens';
    if (/nachmittag|nach dem mittag|nach der mittag/.test(w)) return 'nachmittags';
    if (/mittag/.test(w)) return 'mittags';
    if (/abend/.test(w)) return 'abends';
    if (/nacht/.test(w)) return 'nachts';
    return null;
  }

  /* ---------- Hauptfunktion ---------- */
  function parse(text, now) {
    now = now || new Date();
    var raw = (typeof text === 'string' ? text : '').slice(0, 4000).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(/(^|\s)(?:äh+m*|ähm|öhm|ehm|hmm+)(?=[\s,.!?]|$)[,.]?/gi, '$1');
    // Optionales Kategorie-Wort am Anfang erzwingt die Kategorie
    var forced = null, pm = raw.match(/^\s*(?:(?:äh+m?|also|ok(?:ay)?)[\s,.]+)?(notiz|neue notiz|notiere|notier|merken|idee|gedanke|to[\s-]?do|todo|aufgabe|kalender(?:eintrag)?|termin(?=\s*[:,.-]))\s*[:,.\-–]?\s*/i);
    if (pm) {
      var k = pm[1].toLowerCase();
      forced = /notiz|notier|merken|idee|gedanke/.test(k) ? 'notiz' : /to|aufgabe/.test(k) ? 'todo' : 'termin';
      if (!/idee|gedanke/.test(k)) raw = raw.slice(pm[0].length);
    }
    var conv = convertNumbers(raw);
    var low = conv.toLowerCase();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var spans = [], date = null, time = null, hint = null, soft = false;
    var PRE = '(?:(?:bis spätestens|spätestens|spätestens am|bis zum|am|um|ab|gegen|für|bis|den|zum|vom|der)\\s+)?';
    function claim(s, e) { spans.push([s, e]); }
    function setDate(d, s, e) {
      if (!d) return false;
      if (date) { if (!overlaps(spans, s, e)) claim(s, e); return false; }
      date = d; claim(s, e); return true;
    }
    function futureYear(m, d, y) {
      if (y) { y = +y; if (y < 100) y += 2000; return validDate(y, m, d); }
      var x = validDate(today.getFullYear(), m, d);
      if (x && x < today) x = validDate(today.getFullYear() + 1, m, d);
      return x;
    }

    // 6) in 3 Tagen / Wochen / Monaten
    each(W('in\\s+(\\d{1,3})\\s+(tag|tagen|woche|wochen|monat|monaten)'), low, function (m, s, e) {
      var k = +m[2], u = m[3], d;
      if (u.indexOf('tag') === 0) d = addDays(today, k);
      else if (u.indexOf('woche') === 0) d = addDays(today, 7 * k);
      else { d = new Date(today); d.setMonth(d.getMonth() + k); }
      setDate(d, s, e);
    });
    // 1) 15.12. / 15.12.2026
    each(W('((?:am|ab|bis|den|zum|vom|bis zum)\\s+)?(\\d{1,2})\\.(\\d{1,2})(\\.(\\d{4}|\\d{2})?)?(?!\\s*uhr)(?![\\d:])'), low, function (m, s, e) {
      if (!m[2] && !m[5]) return; // "Raum 4.12" (ohne Schlusspunkt) ist kein Datum
      var d = +m[3], mo = +m[4]; m = [m[0], m[1], m[3], m[4], m[6]];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) setDate(futureYear(mo, d, m[4]), s, e);
    });
    // 2) 15. Dezember (2026)
    each(W(PRE + '(\\d{1,2})\\.?\\s*(' + MONTH_RE + ')\\.?(?:\\s+(\\d{4}))?'), low, function (m, s, e) {
      setDate(futureYear(MONTHS[m[3]], +m[2], m[4]), s, e);
    });
    // 3) "am 15." (Tag im aktuellen / nächsten Monat)
    each(W('(?:am|den|zum|der|bis zum|spätestens am)\\s+(\\d{1,2})\\.(?![\\d])(?!\\s*(?:weihnachtstag|advent|mai))'), low, function (m, s, e) {
      var d = +m[2]; if (d < 1 || d > 31) return;
      var x = validDate(today.getFullYear(), today.getMonth() + 1, d);
      if (!x || x < today) { var nm = new Date(today.getFullYear(), today.getMonth() + 1, 1); x = validDate(nm.getFullYear(), nm.getMonth() + 1, d); }
      setDate(x, s, e);
    });
    // Feiertage
    each(W(PRE + '(heiligabend|heiligen abend|silvester|neujahr|weihnachten|1\\. weihnachtstag|2\\. weihnachtstag|zweiten weihnachtstag|ersten weihnachtstag)'), low, function (m, s, e) {
      var k = m[2], md = /heilig/.test(k) ? [12, 24] : /silvester/.test(k) ? [12, 31] : /neujahr/.test(k) ? [1, 1] : /2\.|zweit/.test(k) ? [12, 26] : [12, 25];
      setDate(futureYear(md[0], md[1]), s, e);
    });
    // 4) heute / morgen / übermorgen (+ Tageszeit)
    each(W('(heute|übermorgen|morgen)(?:\\s+(früh|morgen|vormittag|mittag|nachmittag|abend|nacht))?'), low, function (m, s, e) {
      var before = low.slice(Math.max(0, s - 7), s);
      if (m[2] === 'morgen' && /(am|jeden|guten|bis|den|einen)\s*$/.test(before)) return;
      var add = m[2] === 'heute' ? 0 : m[2] === 'morgen' ? 1 : 2;
      if (setDate(addDays(today, add), s, e)) { soft = m[2] === 'heute'; if (m[3]) hint = hintOf(m[3]); }
    });
    // 5) Wochentage
    each(W('(?:(übernächste[nmrs]?|nächste[nmrs]?|kommende[nmrs]?|diese[nmrs]?|am)\\s+)?(' + WD_RE + ')(morgen|vormittag|mittag|nachmittag|abend|nacht)?(?:\\s+(früh|morgen|vormittag|mittag|nachmittag|abend|nacht))?'), low, function (m, s, e) {
      if (/(herr|frau|familie)\s*$/.test(low.slice(Math.max(0, s - 8), s))) return;
      var wd = WD[m[3]], diff = (wd - today.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      if (m[2] && m[2].indexOf('übernächst') === 0) diff += 7;
      if (setDate(addDays(today, diff), s, e)) hint = hintOf(m[4] || m[5]) || hint;
    });
    // 6b) in 20 Minuten / in 2 Stunden -> Uhrzeit
    var relTime = null;
    each(W('in\\s+(\\d{1,3}\\s+halben|\\d{1,3}|einer halben|einer|einem|anderthalb|eineinhalb)\\s*(minuten|minute|min|stunden|stunde|std)'), low, function (m, s, e) {
      if (relTime || overlaps(spans, s, e)) return;
      var q = m[2], k = /halb/.test(q) ? 0.5 : /anderthalb|eineinhalb/.test(q) ? 1.5 : /einer|einem/.test(q) ? 1 : +q;
      var mins = /^st/.test(m[3]) ? k * 60 : k;
      relTime = new Date(+now + mins * 60000); claim(s, e);
    });
    // 6c) Ende der Woche / des Monats, nächsten Monat, Anfang nächster Woche
    each(W('(?:bis\\s+)?(?:zum\\s+)?(ende|anfang)\\s+(der|dieser|nächster|des|diesen|nächsten|dieses)\\s+(woche|monats)'), low, function (m, s, e) {
      var d, which = m[2], next = /nächst/.test(m[3]);
      if (m[4] === 'woche') {
        var toMon = (1 - today.getDay() + 7) % 7 || 7;
        d = which === 'anfang' ? addDays(today, toMon + (next ? 0 : 0)) : addDays(today, ((5 - today.getDay() + 7) % 7) + (next ? 7 : 0));
      } else {
        d = which === 'anfang' ? new Date(today.getFullYear(), today.getMonth() + 1, 1) : new Date(today.getFullYear(), today.getMonth() + (next ? 2 : 1), 0);
      }
      setDate(d, s, e);
    });
    each(W('(?:im\\s+)?(nächsten|kommenden)\\s+monat'), low, function (m, s, e) {
      setDate(new Date(today.getFullYear(), today.getMonth() + 1, 1), s, e);
    });
    // 7) nächste / übernächste Woche  -> Montag
    each(W('(übernächste|nächste|kommende)\\s+woche'), low, function (m, s, e) {
      var diff = (1 - today.getDay() + 7) % 7 || 7;
      if (m[2] === 'übernächste') diff += 7;
      setDate(addDays(today, diff), s, e);
    });
    // 8) am Wochenende -> Samstag
    each(W('(?:am\\s+|übers\\s+|dieses\\s+|nächstes\\s+)?wochenende'), low, function (m, s, e) {
      var diff = (6 - today.getDay() + 7) % 7 || 7; setDate(addDays(today, diff), s, e);
    });

    /* Uhrzeit */
    var T = '(?:(?:um|gegen|ab|so gegen|so um)\\s+)?';
    function setTime(h, mi, s, e) {
      if (time || overlaps(spans, s, e)) return false;
      if (h > 24 || mi > 59) return false;
      if (h === 24) h = 0;
      time = { h: h, m: mi }; claim(s, e); return true;
    }
    each(W('(?:(?:zwischen|von|ab)\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*uhr)?\\s*(?:-|–|und|bis)\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*uhr'), low, function (m, s, e) { setTime(+m[2], m[3] ? +m[3] : 0, s, e); });
    each(W('zwischen\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\s+und\\s+(\\d{1,2})(?:[:.](\\d{2}))?'), low, function (m, s, e) { setTime(+m[2], m[3] ? +m[3] : 0, s, e); });
    each(W('(?:von|ab)\\s+(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*uhr)?\\s*(?:bis|-|–)\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*uhr)?'), low, function (m, s, e) { setTime(+m[2], m[3] ? +m[3] : 0, s, e); });
    each(W(T + '(\\d{1,2}):(\\d{2})(?:\\s*uhr)?'), low, function (m, s, e) { setTime(+m[2], +m[3], s, e); });
    each(W(T + '(\\d{1,2})\\.(\\d{2})\\s*uhr'), low, function (m, s, e) { setTime(+m[2], +m[3], s, e); });
    each(W(T + '(\\d{1,2})\\.(\\d{2})(?![\\d.])'), low, function (m, s, e) { if (+m[3] > 12 && +m[2] < 24 && !MONEY_RE.test(low)) setTime(+m[2], +m[3], s, e); });
    each(W(T + '(\\d{1,2})\\s*uhr(?:\\s+(\\d{1,2})(?![\\d.]))?'), low, function (m, s, e) { setTime(+m[2], m[3] ? +m[3] : 0, s, e); });
    each(W(T + 'halb\\s+(\\d{1,2})'), low, function (m, s, e) { setTime((+m[2] + 23) % 24, 30, s, e); });
    each(W(T + 'viertel\\s+nach\\s+(\\d{1,2})'), low, function (m, s, e) { setTime(+m[2], 15, s, e); });
    each(W(T + '(?:viertel\\s+vor|dreiviertel)\\s+(\\d{1,2})'), low, function (m, s, e) { setTime((+m[2] + 23) % 24, 45, s, e); });
    each(W('(?:um|gegen|ab)\\s+(\\d{1,2})(?![\\d.:])(?!\\s*(?:prozent|%|euro|€|cent|stück|kisten|grad|kilo|kg|leute|personen|minuten|stunden|tage|jahre))'), low, function (m, s, e) { setTime(+m[2], 0, s, e); });
    each(W('(?:heute|morgen|übermorgen|' + WD_RE + ')\\s+(\\d{1,2})(?![\\d.:])(?!\\s*(?:euro|€|kisten|stück|leute|personen|gäste|tische?|uhr))'), low, function (m, s, e) {
      var n2 = +m[2]; if (n2 > 23) return; var s2 = e - m[2].length; setTime(n2, 0, s2, e);
    });
    // lose Tageszeit-Wörter
    each(W('(?:nach dem mittag(?:essen)?|nach der mittagspause|in der früh|früh morgens|morgens|vormittags|mittags|nachmittags|abends|nachts|am vormittag|am nachmittag|am abend|zu mittag)'), low, function (m, s, e) {
      if (overlaps(spans, s, e)) return;
      hint = hint || hintOf(m[0]); claim(s, e);
    });

    if (time) {
      var h = time.h;
      if (hint === 'nachmittags' || hint === 'abends') { if (h < 12) h += 12; }
      else if (hint === 'nachts') { if (h >= 7 && h < 12) h += 12; }
      else if (hint === 'mittags') { if (h <= 3) h += 12; }
      else if (!hint) {
        if (h >= 1 && h <= 6 && !MORNING_RE.test(low)) h += 12;
        else if (h >= 7 && h <= 11 && EVENING_RE.test(low)) h += 12;
      }
      time.h = h;
      if (hint === 'nachts' && time.h <= 5 && date && ymd(date) === ymd(today)) date = addDays(today, 1);
    } else if (hint === 'mittags' && date) time = { h: 12, m: 0 };

    if (relTime && !time) {
      if (!date || ymd(date) === ymd(relTime)) { date = new Date(relTime.getFullYear(), relTime.getMonth(), relTime.getDate()); time = { h: relTime.getHours(), m: relTime.getMinutes() }; }
    }
    // Uhrzeit ohne Datum: heute, sonst morgen
    if (time && !date) {
      var cand = new Date(today); cand.setHours(time.h, time.m);
      date = cand > now ? today : addDays(today, 1);
    }

    /* Rest -> Titel + Details */
    var past = PAST_RE.test(low), idea = IDEA_RE.test(low), strongTodo = STRONG_TODO_RE.test(low);
    // Rückblick ("heute war …", "gestern hatte …") oder Gedanke ("heute Idee …") ist kein Termin
    var fact = soft && !time && FACT_RE.test(low), info = INFO_RE.test(low);
    var participle = PARTICIPLE_RE.test(low);
    var pastAny = past || participle;
    var keepAsTask = FUTURE_RE.test(low) || (TODO_RE.test(low) && !/(^|\s)(war|waren|hatte|hatten)(\s|$)/.test(low));
    if (date && !keepAsTask && (info || pastAny || (soft && idea) || fact)) { date = null; time = null; spans = []; }
    past = pastAny;
    var lastWord = (raw.trim().match(/(\p{L}+)[.!]?$/u) || ['', ''])[1];
    var infEnd = lastWord.length >= 4 && /en$/.test(lastWord) && lastWord === lastWord.toLowerCase() && raw.trim().split(/\s+/).length <= 8;
    var type = date ? 'termin' : (strongTodo || ((TODO_RE.test(low) || infEnd) && !past && !idea)) ? 'todo' : 'notiz';
    if (forced) {
      type = forced;
      if (forced !== 'termin') { date = null; time = null; }
      else if (!date) date = today;
    }

    if (forced && forced !== 'termin') spans = [];
    var chars = conv.split('');
    spans.forEach(function (sp) { for (var k = sp[0]; k < sp[1]; k++) chars[k] = ' '; });
    var rest = tidy(chars.join(''));
    rest = stripFiller(rest);

    var sep = rest.search(/[,.;!?]|\s(weil|wegen|damit|denn|aber|und zwar|bezüglich|betreffend|eventuell)(?=\s|$)/i);
    var head = sep > 0 ? rest.slice(0, sep) : rest;
    var tail = sep > 0 ? rest.slice(sep).replace(/^[\s,.;!?]+/, '') : '';
    head = stripFiller(tidy(head));

    var title = head, mm;
    if (type === 'termin') {
      if ((mm = head.match(/^(?:(?:einen|ein|den)\s+)?termin\s+(?:beim|bei der|bei dem|bei|im|in der|zum|zur)\s+(.+)$/i))) title = mm[1];
      else if ((mm = head.match(/^(?:(?:einen|ein|den)\s+)?termin\s+mit\s+(.+)$/i))) title = 'Termin mit ' + mm[1];
      else if ((mm = head.match(/^(?:(?:einen|ein|den)\s+)?termin\s+(.+)$/i))) title = mm[1];
      else if ((mm = head.match(/^(?:zum|zur|beim)\s+(.+)$/i))) title = mm[1];
      title = title.replace(/\s+(gehen|fahren|hin|müssen|muss|haben|habe)$/i, '');
    }
    if (type !== 'notiz') title = title.replace(/\s+zu\s+(\p{L}+en)$/u, ' $1')
      .replace(/(^|\s)(ab|an|auf|aus|ein|mit|nach|vor|weg|zurück|her|hin|los|um|durch|fest|vorbei)zu(\p{L}+en)$/u, '$1$2$3');
    if (title.length > 3 && title === title.toUpperCase() && /\p{Lu}/u.test(title)) title = title.toLowerCase();
    title = cap(tidy(title));
    if (!title) { title = cap(tail.split(/\s+/).slice(0, 6).join(' ')); tail = ''; }
    var full = title;
    if (title.length > 42) {
      var cut = title.slice(0, 42); var sp = cut.lastIndexOf(' ');
      title = (sp > 20 ? cut.slice(0, sp) : cut).replace(/[\s,.;:-]+$/, '') + '…';
    }
    var detail = cap(tidy(tail));
    if (full !== title && !detail) detail = cap(rest);
    if (!title) title = type === 'termin' ? 'Termin' : type === 'todo' ? 'To-Do' : 'Notiz';

    return {
      type: type,
      title: title,
      detail: detail,
      date: date ? ymd(date) : null,
      time: time ? String(time.h).padStart(2, '0') + ':' + String(time.m).padStart(2, '0') : null
    };
  }

  var IDEA_RE = W('idee|ideen|gedanke|gedanken|überlegt|überlegung|aufgefallen|eingefallen|ist mir|mir fällt|vielleicht könnte|man könnte|wäre gut|wäre cool', 'iu');
  var STRONG_TODO_RE = W('rückruf|kündigung|ist alle|sind alle|ist leer|sind leer|kaputt|defekt|muss|musst|müssen|müsste|sollte|soll|nicht vergessen|vergiss|denk dran|denk daran|dran denken|daran denken|erinner\\p{L}*|to ?do|aufgabe|erledigen', 'iu');
  var INFO_RE = W('immer|jeden|jede|jedes|täglich|wöchentlich|monatlich|meistens|normalerweise|regelmäßig|in der regel|öffnungszeit\\p{L}*|geöffnet|geschlossen|schließt|ruhetag|(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s|läuft am|schicht geht', 'iu');
  var PARTICIPLE_RE = W('(?:ist|sind|hat|haben|habe|hab|hatte|hatten|wurde|wurden)\\s+(?:[\\p{L}\\d%]+\\s+){0,7}(?:\\p{L}*ge\\p{L}{2,}(?:t|en)|\\p{L}*(?:iert))', 'iu');
  var MONEY_RE = W('euro|€|preis|preise|kostet|kosten|cent', 'iu');
  var FACT_RE = W('euro|€|umsatz|trinkgeld|prozent|gäste|kunden|war|waren|lief', 'iu');
  var PAST_RE = W('war|waren|hatte|hatten|hat\\s+(?:\\p{L}+\\s+){0,4}(?:gesagt|gemacht|angerufen|geschrieben|gekauft|erzählt|gefragt|bestellt|geliefert|vergessen|gebracht|erklärt|gezeigt|gemeint)|habe\\s+(?:\\p{L}+\\s+){0,4}(?:gesehen|gehört|gelesen|gelernt|gemerkt|bemerkt|getroffen|gesprochen|probiert|gegessen|gemacht|gekauft|bestellt)|gestern|vorgestern|letzte woche|letzten|fand|gefiel|lief|kam|gab|ging|wurde', 'iu');
  var FUTURE_RE = W('reserviert|gebucht|angemeldet|eingeladen|bestätigt|verschoben|verlegt|vereinbart|ausgemacht|abgemacht|muss|müssen|soll|sollte|will|werde|wird|geht\\s+es|ist\\s+(?:der|die|das)?\\s*termin|termin|treffen|erinner\\p{L}*|nicht vergessen', 'iu');
  var MORNING_RE = W('aufstehen|wecker|frühstück\\p{L}*|bäcker|brötchen|flug|flughafen|zug|morgens|früh', 'iu');
  var EVENING_RE = W('kino|abendessen|essen gehen|party|feier|geburtstagsfeier|konzert|theater|bar|disco|club|dinner|fußball\\p{L}*|training|abends|treffen mit|date', 'iu');
  var TODO_RE = W('muss|musst|müssen|müsste|sollte|soll|nicht vergessen|vergiss|denk dran|denk daran|erinner\\p{L}*|erledigen|kaufen|einkaufen|besorgen|anrufen|zurückrufen|bezahlen|überweisen|abholen|bringen|wegbringen|schicken|senden|abschicken|schreiben|buchen|reservieren|kündigen|beantragen|reparieren|putzen|waschen|aufräumen|todo|to-do|to do|aufgabe|klären|fragen|nachfragen|bestellen|abgeben|verlängern|termin machen|ausmachen|vereinbaren|absagen|verschieben|dran denken|daran denken|einkaufsliste|liste|holen|rückruf|kündigung|anmeldung|abmeldung|reparatur|nachfüllen|auffüllen|leer|ist alle|sind alle|kaputt|defekt|geht nicht|fehlt|brauchen|brauche|fehlt|fehlen|bestellung|beantworten|antworten|rausstellen|entkalken|erhöhen|ändern|tauschen|wechseln|mitbringen|vorbereiten|ausdrucken|unterschreiben|prüfen|checken|kontrollieren|\\p{L}+zu\\p{L}+en|zu \\p{L}+en', 'iu');

  function tidy(s) {
    return s.replace(/\s+/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/([,.;:!?])(?:\s*[,.;:!?])+/g, '$1')
      .replace(/^[\s,.;:!?\-–]+/, '')
      .replace(/(\s(am|um|ab|gegen|und|für|bis|den|zum|so|spätestens|ist der|ist die|der|die|das|vom|zwischen))+\s*$/i, '')
      .replace(/(^|\s)(bis spätestens|spätestens|bis)(?=\s)/gi, ' ')
      .replace(/[\s,;:\-–]+$/, '')
      .trim();
  }
  var FILLER = new RegExp('^(?:(?:mo|di|mi|do|fr|sa|so)\\.|also|äh+m*|ähm|öhm|ehm|hm+|okay|ok|ja|so|und|dann|bitte|hey|hallo|neue notiz|notiz|termin eintragen|eintragen|trag(?:e)? (?:mal )?ein|erinnere? mich(?: daran| an)?(?: dass)?|nicht vergessen|vergiss nicht|denk(?:e)? (?:dran|daran)(?: dass)?|ich (?:habe|hab|hätte|muss|müsste|sollte|soll|will|möchte|werde|darf|brauche)|wir (?:haben|müssen|sollten)|hab|habe|muss|noch|mal|eventuell|vielleicht|da (?:ist|hab ich)|mir ist (?:aufgefallen|eingefallen)(?: dass)?|mir fällt ein(?: dass)?|wollte noch sagen(?: dass)?|kurze info|info|zur info|ich|dass)(?=$|[^\\p{L}])[\\s,.:]*', 'iu');
  function stripFiller(s) {
    var prev;
    do { prev = s; s = s.replace(FILLER, ''); } while (s !== prev && s);
    return s.trim();
  }

  /* ---------- Erinnerungen ---------- */
  // Minuten vor dem Termin. Ganztägig: Ankerzeit 8:00, 0 = "am Morgen"
  function reminderOptions(time) {
    return time ? [{ v: 10080, l: '1 Woche vorher' }, { v: 1440, l: '1 Tag vorher' }, { v: 60, l: '1 Stunde vorher' }, { v: 15, l: '15 Min. vorher' }]
                : [{ v: 10080, l: '1 Woche vorher' }, { v: 1440, l: '1 Tag vorher' }, { v: 0, l: 'Am Morgen (8 Uhr)' }];
  }
  function anchor(date, time) {
    var p = date.split('-').map(Number), t = time ? time.split(':').map(Number) : [8, 0];
    return new Date(p[0], p[1] - 1, p[2], t[0], t[1]);
  }
  function defaultReminders(date, time, now) {
    if (!date) return [];
    now = now || new Date();
    var at = anchor(date, time), diff = (at - now) / 60000;
    return reminderOptions(time).map(function (o) { return o.v; }).filter(function (v) { return v !== 15 && (v === 0 ? diff > 0 : diff > v); });
  }

  var api = { parse: parse, defaultReminders: defaultReminders, reminderOptions: reminderOptions, anchor: anchor, ymd: ymd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MOParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
