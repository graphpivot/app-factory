import { createServer } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import { assertId } from '../../packages/domain/project.ts';
const secret = process.env.PREVIEW_SECRET;
if (!secret || secret.length < 32)
    throw new Error('PREVIEW_SECRET mindestens 32 Zeichen.');
const root = process.env.DATA_DIR ?? '/data';
const appOrigin = new URL(process.env.APP_ORIGIN!).origin;
async function isReady(): Promise<boolean> {
    try {
        await access(root, constants.R_OK | constants.X_OK);
        return true;
    } catch {
        return false;
    }
}
createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health/ready') {
        const ready = await isReady();
        res.writeHead(ready ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(JSON.stringify({ ok: ready }));
        return;
    }
    try {
        if (req.method !== 'GET')
            throw new Error();
        const match = /^\/view\/([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(req.url ?? '');
        if (!match)
            throw new Error();
        const [, payload, sig] = match;
        const expected = createHmac('sha256', secret).update(payload).digest();
        const given = Buffer.from(sig, 'base64url');
        if (given.length !== expected.length || !timingSafeEqual(expected, given))
            throw new Error();
        const v = JSON.parse(Buffer.from(payload, 'base64url').toString());
        assertId(v.p);
        assertId(v.r);
        if (v.exp < Date.now() || !(/^(app|concept-[0-2])\.html$/.test(v.f)))
            throw new Error();
        const policy = v.f.startsWith('concept-') ? "sandbox; script-src 'none'" : "sandbox allow-scripts allow-downloads; script-src 'unsafe-inline'";
        const html = await readFile(join(root, 'factory', v.p, v.r, v.f));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': `${policy}; default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors ${appOrigin}` });
        res.end(html);
    }
    catch {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Vorschau nicht verfügbar.');
    }
}).listen(Number(process.env.PREVIEW_PORT ?? 3001), '0.0.0.0');
