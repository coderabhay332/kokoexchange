import axios from "axios";
import { Depth, KLine, Ticker, Trade } from "./types";

// const BASE_URL = "https://exchange-proxy.100xdevs.com/api/v1";
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3000/api/v1";

export async function getTicker(market: string): Promise<Ticker> {
    const tickers = await getTickers();
    const ticker = tickers.find(t => t.symbol === market); 
    if (ticker) return ticker;
    // Fallback: return a safe default to avoid runtime errors if symbol isn't present yet
    return {
        firstPrice: "0",
        high: "0",
        lastPrice: "0",
        low: "0",
        priceChange: "0",
        priceChangePercent: "0",
        quoteVolume: "0",
        symbol: market,
        trades: "0",
        volume: "0"
    };
}

export async function getTickers(): Promise<Ticker[]> {
    const response = await axios.get(`${BASE_URL}/tickers`);
    return response.data;
}


export async function getDepth(market: string): Promise<Depth> {
    const response = await axios.get(`${BASE_URL}/depth?symbol=${market}`);
    return response.data;
}
export async function getTrades(market: string): Promise<Trade[]> {
    const response = await axios.get(`${BASE_URL}/trades?symbol=${market}`);
    return response.data;
}

export async function getKlines(market: string, interval: string, startTime: number, endTime: number): Promise<KLine[]> {
    const response = await axios.get(`${BASE_URL}/klines?symbol=${market}&interval=${interval}&startTime=${startTime}&endTime=${endTime}`);
    const data: KLine[] = response.data;
    return data.sort((x, y) => (Number(x.end) < Number(y.end) ? -1 : 1));
}

export async function createOrder(orderData: {
    market: string;
    price: string;
    quantity: string;
    side: 'buy' | 'sell';
    userId: string;
}) {
    const response = await axios.post(`${BASE_URL}/order`, orderData);
    return response.data;
}

export async function getBalance(userId: string): Promise<{[key: string]: {available: number, locked: number}}> {
    const response = await axios.get(`${BASE_URL}/order/balance?userId=${userId}`);
    return response.data;
}