import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true });
const pg = await b.newPage();
await pg.goto('http://localhost:3000/login', { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', process.env.KARANT_TEST_USER_EMAIL);
await pg.fill('input[type=password]', process.env.KARANT_TEST_USER_PASSWORD);
await pg.click('button[type=submit]');
await pg.waitForTimeout(4000);
await pg.goto('http://localhost:3000/projects/d51a007e-7aaa-4eae-8bad-60fb38f314f8/workflows/648b8d16-81bf-410c-916d-6d11d85765b7', { waitUntil: 'networkidle', timeout: 45000 });
const text = await pg.evaluate(() => document.body.innerText);
const lines = text.split('\n').filter(l => /verif|finding|blocking/i.test(l)).slice(0, 12);
console.log('ARTIFACT B (fresh render):');
for (const l of lines) console.log('  |', l.trim());
if (!lines.length) { console.log('  (no verify lines — page url:', pg.url(), ')'); console.log(text.slice(0,400)); }
await b.close();
