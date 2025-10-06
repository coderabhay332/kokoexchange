import { Client } from 'pg'; 
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
export const client = new PrismaClient({
    datasourceUrl: process.env.POSTGRESS_URL || '',
});
client.$connect();
dotenv.config();

export const pgClient = new Client({
    user: process.env.POSTGRESS_USERNAME,
    host: process.env.POSTGRESS_HOST,
    database: process.env.POSTGRESS_DATABASE_NAME,
    password: process.env.POSTGRESS_PASSWORD,
    port: process.env.POSTGRESS_PORT ? Number(process.env.POSTGRESS_PORT) : 33173,
});
pgClient.connect();
async function refreshViews() {

    await pgClient.query('REFRESH MATERIALIZED VIEW klines_1m');
    await pgClient.query('REFRESH MATERIALIZED VIEW klines_1h');
    await pgClient.query('REFRESH MATERIALIZED VIEW klines_1w');

    console.log("Materialized views refreshed successfully");
}

refreshViews().catch(console.error);

setInterval(() => {
    refreshViews()
}, 1000 * 10 );