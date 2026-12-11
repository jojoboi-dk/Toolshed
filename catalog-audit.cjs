const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const extensions = fs.readFileSync(path.join(root, 'extensions.js'), 'utf8');
const reference = JSON.parse(fs.readFileSync(path.join(root, 'data/jellykit-catalog.json'), 'utf8'));
const boundary = app.indexOf('function openTool(name)');
if (boundary < 0) throw new Error('Could not find the end of app initialization declarations.');
const fakeStorage = { getItem: () => null, setItem: () => {} };
const element = { querySelector: () => element, querySelectorAll: () => [], value: '', classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {} };
const document = { querySelector: () => element, querySelectorAll: () => [], createElement: () => element };
const source = app.slice(0, boundary) + `\nreturn { tools: TOOL_DATA, extended: EXTENDED_TOOLS, images: IMAGE_TOOLS, pdfs: PDF_TOOLS, files: FILE_TOOLS, media: MEDIA_TOOLS, markup: TOOL_DATA.map(tool => [tool[0], toolHandlerName(tool[0]), buildToolMarkup(toolHandlerName(tool[0]))]) };`;
const catalog = Function('localStorage', 'document', 'window', 'crypto', 'navigator', source)(fakeStorage, document, {}, globalThis.crypto, {});
const failures = [];
const names = catalog.tools.map(tool => tool[0]);
const officialNames = reference.tools.map(tool => tool.name);
if (names.length !== 549) failures.push(`Expected 549 tools; found ${names.length}.`);
if (new Set(names).size !== names.length) failures.push('Catalog contains duplicate tool names.');
const current = new Set(names), official = new Set(officialNames);
for (const name of officialNames) if (!current.has(name)) failures.push(`Missing Jellykit tool: ${name}`);
for (const name of names) if (!official.has(name)) failures.push(`Unexpected non-Jellykit tool: ${name}`);
const basicRun = new Set(['Image Compressor','Photo Editor','Image Converter','Background Remover','Merge PDF','PDF Compressor','Sign a PDF','PDF to JPG','CSV Studio','Audio Trimmer','Invoice Maker','Invoice Generator','ZIP Creator']);
const timers = new Set(['Stopwatch','Pomodoro Timer']);
const qrTools = new Set(['QR Code Maker','QR Code Generator']);
const specialAction = new Set(['Password Generator']);
for (const [name, route, html] of catalog.markup) {
  if (html.includes('Tool unavailable.')) failures.push(`${name}: unavailable placeholder markup.`);
  if (catalog.pdfs.has(route)) { if (!html.includes('data-action="catalog-pdf"')) failures.push(`${name}: missing PDF processor route.`); }
  else if (catalog.files.has(route)) { if (!html.includes('data-action="catalog-file"')) failures.push(`${name}: missing file processor route.`); }
  else if (catalog.media.has(route) && !basicRun.has(route)) { if (!html.includes('data-action="catalog-media"') && !html.includes('data-action="capture-media"')) failures.push(`${name}: missing media processor route.`); }
  else if (catalog.images.has(route) && !basicRun.has(route)) { if (!html.includes('data-action="catalog-image"')) failures.push(`${name}: missing image processor route.`); }
  if (timers.has(route) && !html.includes('timer-toggle')) failures.push(`${name}: missing timer controls.`);
  if (specialAction.has(route) && !html.includes('data-action="password"')) failures.push(`${name}: missing password generator route.`);
  if (qrTools.has(route) && !html.includes('data-action="qr"')) failures.push(`${name}: missing QR generator route.`);
  if (basicRun.has(route) && !html.includes('data-run="1"')) failures.push(`${name}: missing primary run route.`);
  if (!catalog.images.has(route) && !catalog.pdfs.has(route) && !catalog.files.has(route) && !catalog.media.has(route) && !timers.has(route) && !specialAction.has(route) && !qrTools.has(route) && !basicRun.has(route) && !/(data-action|data-run|id="unitKind")/.test(html)) failures.push(`${name}: no interactive control.`);
}
const extStart = app.indexOf('async function runExtendedTool');
const extEnd = app.indexOf('function currentTextOutput', extStart);
const directCases = [...app.slice(extStart, extEnd).matchAll(/case ['"]([^'"]+)['"]/g)].map(m => m[1]);
const catalogEnd = extensions.indexOf('\nasync function runCatalogImageTool');
const delegatedCases = [...extensions.slice(0, catalogEnd).matchAll(/case ['"]([^'"]+)['"]/g)].map(m => m[1]);
const explicitHandlers = new Set([...directCases, ...delegatedCases]);
const activeExtended = new Set(catalog.markup.map(([, route]) => route).filter(route => catalog.extended.has(route) && !catalog.images.has(route) && !catalog.pdfs.has(route) && !catalog.files.has(route) && !catalog.media.has(route) && !timers.has(route) && !qrTools.has(route) && !specialAction.has(route) && !basicRun.has(route)));
for (const route of activeExtended) if (!explicitHandlers.has(route)) failures.push(`${route}: no named text/data processor handler.`);
if (failures.length) {
  console.error(`Catalog audit failed (${failures.length} issue(s)):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Catalog audit passed: ${names.length} exact Jellykit names, each with a screen and named action route.`);
  console.log(`Specialized routes: ${catalog.images.size} image, ${catalog.pdfs.size} PDF, ${catalog.files.size} file, ${catalog.media.size} media.`);
}
