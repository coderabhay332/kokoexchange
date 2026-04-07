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
    if ((pgClient as any)._connected || (pgClient as any)._ending) {
        // Client already connected, skip
        isPgConnected = true;
        return;
    }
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
    const { symbol, market, interval, startTime, endTime } = req.query;
    
    // Use symbol or market (for backward compatibility)
    const marketSymbol = (symbol || market) as string;

    // Validate required parameters
    if (!marketSymbol) {
        return res.status(400).json({ message: 'Missing required parameter: symbol or market' });
    }
    if (!interval) {
        return res.status(400).json({ message: 'Missing required parameter: interval' });
    }
    if (!startTime || !endTime) {
        return res.status(400).json({ message: 'Missing required parameter: startTime and endTime' });
    }

    let query;
    switch (interval) {
        case '1m':
            query = `SELECT * FROM klines_1m WHERE currency_code = $1 AND bucket >= $2 AND bucket <= $3 ORDER BY bucket`;
            break;
        case '1h':
            query = `SELECT * FROM klines_1h WHERE currency_code = $1 AND bucket >= $2 AND bucket <= $3 ORDER BY bucket`;
            break;
        case '1w':
            query = `SELECT * FROM klines_1w WHERE currency_code = $1 AND bucket >= $2 AND bucket <= $3 ORDER BY bucket`;
            break;
        default:
            return res.status(400).json({ message: 'Invalid interval. Use 1m, 1h, or 1w' });
    }

    try {
        //@ts-ignore
        const result = await pgClient.query(query, [marketSymbol, new Date(Number(startTime) * 1000), new Date(Number(endTime) * 1000)]);
        res.json(result.rows.map(x => ({
            close: x.close,
            end: x.bucket,
            high: x.high,
            low: x.low,
            open: x.open,
            quoteVolume: "0", // Not available in materialized view
            start: x.bucket, // Use bucket as start time
            trades: "0", // Not available in materialized view
            volume: x.volume,
        })));
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: 'Error querying database', error: (err as Error).message });
    }
});