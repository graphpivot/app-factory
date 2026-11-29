import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
import type { Source } from './contracts.ts';
export const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export class SingleHtmlBuilder {
    build(s: Source): string {
        if (s.imported) {
            if (s.modules.length || s.css)
                throw new Error('Import-Patch darf nicht zusätzlich gebündelt werden.');
            return s.html;
        }
        if (!s.modules.length || s.html.split('<!--FACTORY_CSS-->').length !== 2 || s.html.split('<!--FACTORY_JS-->').length !== 2)
            throw new Error('Build-Platzhalter oder Module fehlen.');
        if (/<\/style/i.test(s.css) || s.modules.some(m => /<\/script/i.test(m.code)))
            throw new Error('Unsichere HTML-Taggrenze im Modul.');
        const code = s.modules.map(m => `// ${m.name}\n${m.code}\n;`).join('\n');
        new Script(code, { filename: 'app-modules.js' }); // Parse only, never execute.
        return s.html.replace(/<!--FACTORY_(CSS|JS)-->/g, (_, kind) => kind === 'CSS' ? `<style>\n${s.css}\n</style>` : `<script>\n${code}\n</script>`);
    }
}
