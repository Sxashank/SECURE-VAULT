import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

// The key stays on the server. In the website's code, anyone who opens the site could read it.
const KEY = Buffer.from(process.env.ENCRYPTION_KEY || '', 'hex');
if (KEY.length !== 32) {
    console.error('ENCRYPTION_KEY must be 64 hex characters. Make one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
    process.exit(1);
}

/** Encrypts text with AES-256-GCM, which also notices if the stored text was changed. */
export const seal = (text: string) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', KEY, iv);
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
};

/** Files saved before this existed are returned as they are. The website still knows how to read those. */
export const unseal = (stored: string) => {
    if (!stored.startsWith('v1:')) return stored;
    const [iv, tag, data] = stored.slice(3).split(':').map((part) => Buffer.from(part, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
};
