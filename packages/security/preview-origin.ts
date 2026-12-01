/** Conservative site separation: reject even different public-suffix domains sharing the final two labels.
 * This intentionally requires unrelated suffixes rather than guessing the public suffix list. */
export function assertSeparatePreview(app: string, preview: string): void {
    const a = new URL(app), b = URL.parse(preview);
    const suffix = (u: URL) => u.hostname.toLowerCase().replace(/\.$/, '').split('.').slice(-2).join('.');
    if (!b || b.protocol !== 'https:' || b.username || b.password || b.pathname !== '/' || b.search || b.hash || !b.hostname.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(b.hostname))
        throw new Error('PREVIEW_ORIGIN benötigt eine HTTPS-Domain ohne Zugangsdaten, Pfad, Query oder Fragment.');
    if (suffix(a) === suffix(b))
        throw new Error('PREVIEW_ORIGIN und APP_ORIGIN brauchen getrennte HTTPS-Sites. Zwei Subdomains derselben Domain reichen nicht aus.');
}
