import 'server-only';
import { Pool } from 'pg';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from '../prisma/contract';
import contractJson from '../prisma/contract.json' with { type: 'json' };

export const contract = contractFromJson<Contract>(contractJson);

const globalForDatabase = globalThis as typeof globalThis & {
    diaryDb?: ReturnType<typeof postgres<Contract>>;
};

export const db = globalForDatabase.diaryDb ?? postgres({
    contract,
    pg: new Pool({ connectionString: process.env.DATABASE_URL }),
});

if (process.env.NODE_ENV !== 'production') globalForDatabase.diaryDb = db;

let dbHealthy = true;

export const isDbHealthy = () => dbHealthy;

export async function safeRead<T>(
    read: () => Promise<T>,
    fallback: T,
    options: { retryWhenUnhealthy?: boolean } = {},
): Promise<T> {
    if (!dbHealthy && !options.retryWhenUnhealthy) return fallback;

    try {
        const result = await read();
        dbHealthy = true;
        return result;
    } catch (error) {
        console.error('Database read failed; using the unavailable-database fallback.', error);
        dbHealthy = false;
        return fallback;
    }
}
