/**
 * Temp debug helper: parses a uiautomator XML dump and prints tappable
 * candidates (label, class, clickable, center x/y) so the app can be driven
 * over adb. Usage: node scripts/_ui_probe.js [filterRegex] [dumpPath]
 */
const fs = require('fs');

const dumpPath = process.argv[3] || '.tmp-ui.xml';
const arg = process.argv[2] || '';
const TEXTS_MODE = arg === '--texts';
const ALL_MODE = arg === '--all';
const filter = TEXTS_MODE || ALL_MODE ? null : arg ? new RegExp(arg, 'i') : /chat|send|ask|message|input|edit|type|hint/i;

const xml = fs.readFileSync(dumpPath, 'utf8');
const re = /<node[^>]*>/g;
let m;
let count = 0;
const texts = [];
while ((m = re.exec(xml))) {
  const s = m[0];
  const attr = a => {
    const r = s.match(new RegExp(a + '="([^"]*)"'));
    return r ? r[1] : '';
  };
  const text = attr('text');
  if (TEXTS_MODE) {
    if (text && text.trim().length >= 3) texts.push(text.trim());
    continue;
  }
  const desc = attr('content-desc');
  const cl = attr('clickable');
  const cls = attr('class').replace('android.widget.', '').replace('android.view.', '').replace('android.surface.', '');
  const b = attr('bounds');
  const label = text || desc;
  const isEditText = cls === 'EditText';
  if (ALL_MODE) {
    if (!label && !isEditText) continue;
    const bm = b.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (bm) {
      console.log(
        JSON.stringify({
          label: (label || '<EditText>').slice(0, 45),
          cls,
          clickable: cl,
          x: Math.round((+bm[1] + +bm[3]) / 2),
          y: Math.round((+bm[2] + +bm[4]) / 2),
        }),
      );
    }
    count++;
    continue;
  }
  if (!label && !isEditText) continue;
  if (!isEditText && !filter.test(label)) continue;
  const bm = b.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
  if (!bm) continue;
  console.log(
    JSON.stringify({
      label: (label || '<EditText>').slice(0, 40),
      cls,
      clickable: cl,
      x: Math.round((+bm[1] + +bm[3]) / 2),
      y: Math.round((+bm[2] + +bm[4]) / 2),
    }),
  );
  count++;
}
if (TEXTS_MODE) {
  console.log(texts.slice(0, 18).join(' | ') || 'NO_TEXTS');
} else if (count === 0) {
  console.log('NO_MATCHES');
}
