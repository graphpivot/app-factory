/** Conservative site separation: reject even different public-suffix domains sharing the final two labels.
 * This intentionally requires unrelated suffixes rather than guessing the public suffix list. */
export function assertSeparatePreview(app: string, preview: string): void {
    const a = new URL(app), b = new URL(preview);
    const suffix = (u: URL) => u.hostname.toLowerCase().replace(/\.$/, '').split('.').slice(-2).join('.');
    if (b.protocol !== 'https:' || b.username || b.password || b.pathname !== '/' || b.search || b.hash || suffix(a) === suffix(b) || !b.hostname.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(b.hostname))
        throw Error('Preview benötigt eine unabhängige HTTPS-Domain (nicht dieselbe Site).');
}
