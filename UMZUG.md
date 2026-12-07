# Umzug zu Marko – Checkliste

Ziel: Danach kann sich **nur noch Marko** anmelden. Niemand sonst kann ein Konto anlegen oder seine Daten sehen.

## 1. Markos Supabase-Projekt
- [ ] Supabase-Konto mit Markos E-Mail anlegen, Projekt `marko-orga`, Region Central EU (Frankfurt). Alternativ das Test-Projekt in Markos Organisation übertragen.
- [ ] Wenn neues Projekt: `supabase/einrichtung.sql` im SQL-Editor ausführen.
- [ ] Authentication → Email Templates → „Magic Link“: `Dein Anmeldecode für Marko Orga: {{ .Token }}`
- [ ] Authentication → URL Configuration → Site URL = Adresse der App

## 2. App umstellen
- [ ] In der App die zwei Werte (Project URL, anon key) auf Markos Projekt ändern. Das erledigt Claude.
- [ ] GitHub-Secrets `SUPABASE_URL` und `SUPABASE_ANON_KEY` auf Markos Projekt ändern (für den täglichen Wachhalter).

## 3. Nur Marko zulassen
- [ ] Marko meldet sich einmal auf seinem iPhone mit seiner E-Mail und dem Code an.
- [ ] Danach: Authentication → Sign In / Providers → „Allow new users to sign up“ **ausschalten**. Ab dann kann niemand mehr ein Konto anlegen; Markos Anmeldung funktioniert weiter.
- [ ] Authentication → Users: prüfen, dass nur Markos Konto da ist. Test-Konten löschen.

## 4. Aufräumen
- [ ] Auf deinem Handy die App vom Startbildschirm entfernen (deine Testdaten liegen sonst lokal weiter).
- [ ] Dein Test-Projekt in deinem Supabase-Konto löschen (falls nicht übertragen).
- [ ] Entscheiden, ob du im Projekt bleibst: Als Mitglied siehst du im Supabase-Dashboard Markos Daten (die Tabelle zeigt alles an). Für Updates der App brauchst du das nicht – die laufen über GitHub. Wenn nur Marko seine Daten sehen soll: dich aus dem Team entfernen lassen.

## 5. Marko einrichten
- [ ] Face ID-Sperre einschalten, Wiederherstellungscode sicher aufbewahren.
- [ ] Signatur prüfen (Menü → Signatur für E-Mails).
- [ ] Diktierfunktion in den iPhone-Einstellungen eingeschaltet.
