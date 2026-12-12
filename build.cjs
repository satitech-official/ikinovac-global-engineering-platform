const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const archive = Buffer.from(fs.readFileSync('pages.json.gz.b64', 'utf8'), 'base64');
for (const [name, bytes] of Object.entries(JSON.parse(gunzipSync(archive)))) {
  const output = path.join('dist', name);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, Buffer.from(bytes, 'base64'));
}
