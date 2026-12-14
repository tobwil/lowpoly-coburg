// Writes CHANGELOG.md in the repository root from src/changelog.json (the same list as "Was ist neu" in the
// map and the text page /neu/). Run after adding an entry: npm run changelog
// --check: exit 1 if CHANGELOG.md is not up to date (for a quick look before a pull request)
import fs from 'node:fs';

const CHANGES = JSON.parse(fs.readFileSync(new URL('../src/changelog.json', import.meta.url), 'utf8'));
const OUT = new URL('../../CHANGELOG.md', import.meta.url);
const day = (iso, l) => new Intl.DateTimeFormat(l === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
const block = (l) => CHANGES.map((d) => `### ${day(d.date, l)}\n\n${d.items.map((it) => `- ${it[l] || it.de}`).join('\n')}\n`).join('\n');

const md = `# Was ist neu

Was in [MiniCoburg](https://minicoburg.de) dazugekommen ist, das Neueste zuerst. Dieselbe Liste steht in der App unter **Über MiniCoburg → Was ist neu** und als Textseite auf [minicoburg.de/neu/](https://minicoburg.de/neu/).

<!-- Diese Datei wird aus web/src/changelog.json erzeugt (npm run changelog im Ordner web). Bitte dort ändern. -->

${block('de')}
## In English

What has been added to MiniCoburg, newest first. Also in the app under **About MiniCoburg → What’s new** and at [minicoburg.de/en/whats-new/](https://minicoburg.de/en/whats-new/).

${block('en')}`;

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== md) { console.error('CHANGELOG.md is out of date: npm run changelog'); process.exit(1); }
  console.log('CHANGELOG.md up to date');
} else {
  fs.writeFileSync(OUT, md);
  console.log('CHANGELOG.md written');
}
