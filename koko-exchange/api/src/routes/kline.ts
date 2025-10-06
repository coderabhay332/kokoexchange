import { Client } from 'pg';
import { Router } from "express";
import { RedisManager } from "../RedisManager";

const pgClient = new Client({
    user: process.env.PGUSER || 'postgres',
    host: process.env.PGHOST || 'localhost',
    database: process.env.PGDATABASE || 'my_database',
    password: process.env.PGPASSWORD || 'password',
    port: process.env.PGPORT ? Number(process.env.PGPORT) : 5432,
});
let isPgConnected = false;
async function ensurePgConnected() {
    if (isPgConnected) return;
    try {
        await pgClient.connect();
        isPgConnected = true;
    } catch (err) {
        // Defer connection errors to request time without crashing server
        throw err;
    }
}

export const klineRouter = Router();

klineRouter.get("/", async (req, res) => {
    try {
        await ensurePgConnected();
    } catch (err) {
        return res.status(503).json({ message: "Database unavailable", error: (err as Error).message });
    }
    const { market, interval, startTime, endTime } = req.query;

    let query;
    switch (interval) {
        case '1m':
            query = `SELECT * FROM klines_1m WHERE bucket >= $1 AND bucket <= $2`;
            break;
        case '1h':
            query = `SELECT * FROM klines_1m WHERE  bucket >= $1 AND bucket <= $2`;
            break;
        case '1w':
            query = `SELECT * FROM klines_1w WHERE bucket >= $1 AND bucket <= $2`;
            break;
        default:
            return res.status(400).send('Invalid interval');
    }

    try {
        //@ts-ignore
        const result = await pgClient.query(query, [new Date(startTime * 1000 as string), new Date(endTime * 1000 as string)]);
        res.json(result.rows.map(x => ({
            close: x.close,
            end: x.bucket,
            high: x.high,
            low: x.low,
            open: x.open,
            quoteVolume: x.quoteVolume,
            start: x.start,
            trades: x.trades,
            volume: x.volume,
        })));
    } catch (err) {
        console.log(err);
        res.status(500).send(err);
    }
});