// `npx cap add android` sonrası çalışır: mikrofon ve kamera izinlerini AndroidManifest.xml'e ekler.
import { readFileSync, writeFileSync } from 'node:fs';
const p = 'android/app/src/main/AndroidManifest.xml';
let xml = readFileSync(p, 'utf8');
const perms = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
];
const add = perms.filter((x) => !xml.includes(`"${x}"`)).map((x) => `    <uses-permission android:name="${x}" />`).join('\n');
if (add) xml = xml.replace('</manifest>', `${add}\n</manifest>`);
writeFileSync(p, xml);
console.log(add ? 'İzinler eklendi:\n' + add : 'İzinler zaten mevcut.');
