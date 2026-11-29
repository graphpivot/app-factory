import { createHmac, randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
export class SessionService {
    private readonly secret: string;
    constructor(secret: string) {
        if (secret.length < 32)
            throw new Error('SESSION_SECRET benötigt mindestens 32 Zeichen.');
        this.secret = secret;
    }
    issue(userId: string, now = Date.now()): string {
        const body = Buffer.from(JSON.stringify({ userId, exp: now + 8 * 3600000, nonce: randomBytes(24).toString('hex') })).toString('base64url');
        return `${body}.${this.sign(body)}`;
    }
    verify(token: string | undefined, now = Date.now()): string | null {
        if (!token || token.length > 2048)
            return null;
        const parts = token.split('.');
        if (parts.length !== 2)
            return null;
        const [body, sig] = parts;
        if (!equal(sig, this.sign(body)))
            return null;
        try {
            const data = JSON.parse(Buffer.from(body, 'base64url').toString());
            return typeof data.userId === 'string' && Number.isFinite(data.exp) && data.exp > now ? data.userId : null;
        }
        catch {
            return null;
        }
    }
    private sign(body: string): string {
        return createHmac('sha256', this.secret).update(body).digest('base64url');
    }
}
export function equal(a: string, b: string): boolean {
    const x = Buffer.from(a), y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
}
export class AdminCredentials {
    readonly username: string;
    private readonly salt: Buffer;
    private readonly digest: Buffer;
    constructor(username: string, password: string) {
        if (!username || password.length < 16)
            throw new Error('Admin-Passwort: mindestens 16 Zeichen.');
        this.username = username;
        this.salt = randomBytes(16);
        this.digest = scryptSync(password, this.salt, 64);
    }
    verify(username: unknown, password: unknown): boolean {
        if (typeof username !== 'string' || typeof password !== 'string' || password.length > 512)
            return false;
        const candidate = scryptSync(password, this.salt, 64);
        return timingSafeEqual(candidate, this.digest) && equal(username, this.username);
    }
}
export class LoginLimiter {
    private readonly limit: number;
    constructor(limit = 5) { this.limit = limit; }
    private readonly attempts = new Map<string, {
        count: number;
        until: number;
    }>();
    allow(key: string, now = Date.now()): boolean {
        for (const [k, v] of this.attempts)
            if (v.until <= now)
                this.attempts.delete(k);
        if (this.attempts.size >= 10000 && !this.attempts.has(key))
            return false;
        const v = this.attempts.get(key) ?? { count: 0, until: now + 60000 };
        if (v.count >= this.limit)
            return false;
        v.count++;
        this.attempts.set(key, v);
        return true;
    }
}
export function cookieValue(header: string | undefined, name: string): string | undefined {
    return header?.split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))?.slice(name.length + 1);
}
