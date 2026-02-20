export class Logger {
    private static getTime(): string {
        return new Date().toISOString().replace(/T/, ' ').replace(/\..+/, '');
    }

    static info(message: string): void {
        console.log(`\x1b[34m[INFO] [${this.getTime()}]\x1b[0m ${message}`);
    }

    static success(message: string): void {
        console.log(`\x1b[32m[SUCCESS] [${this.getTime()}]\x1b[0m ${message}`);
    }

    static warn(message: string): void {
        console.warn(`\x1b[33m[WARN] [${this.getTime()}]\x1b[0m ${message}`);
    }

    static error(message: string, error?: any): void {
        console.error(`\x1b[31m[ERROR] [${this.getTime()}]\x1b[0m ${message}`, error?.message || error || '');
    }

    static ai(engine: string, message: string): void {
        console.log(`\x1b[35m[AI] [${engine.toUpperCase()}] [${this.getTime()}]\x1b[0m ${message}`);
    }
}
