export class Config {
    readonly origin: string;
    readonly port: number;
    readonly dataDir: string;
    readonly databaseUrl: string;
    readonly secret: string;
    readonly username: string;
    readonly password: string;
    readonly secure: boolean;
    constructor(env: NodeJS.ProcessEnv = process.env) {
        this.origin = new URL(required(env, 'APP_ORIGIN')).origin;
        this.secure = this.origin.startsWith('https://');
        if (!this.secure && !['localhost', '127.0.0.1'].includes(new URL(this.origin).hostname))
            throw new Error('HTTPS erforderlich.');
        if (env.NODE_ENV === 'production' && !this.secure)
            throw new Error('Produktion benötigt HTTPS.');
        this.port = Number(env.PORT ?? 3000);
        this.dataDir = env.DATA_DIR ?? './data';
        this.databaseUrl = required(env, 'DATABASE_URL');
        this.secret = required(env, 'SESSION_SECRET');
        this.username = required(env, 'ADMIN_USERNAME');
        this.password = required(env, 'ADMIN_PASSWORD');
    }
}
function required(env: NodeJS.ProcessEnv, name: string): string {
    const value = env[name];
    if (!value || value.startsWith('CHANGE_ME'))
        throw new Error(`${name} fehlt oder enthält einen Platzhalter.`);
    return value;
}
