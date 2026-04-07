
import { Router } from "express";

export const tickersRouter = Router();

// Returns list of markets from Backpack mapped to the frontend's ticker shape
tickersRouter.get("/", async (req, res) => {
    try {
        // Add timeout to prevent hanging
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
        
        const response = await fetch("https://api.backpack.exchange/api/v1/markets", {
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        
        if (!response.ok) {
            return res.status(502).json({ message: "Failed to fetch markets" });
        }
        const markets: any[] = await response.json();

        // Try to fetch a ticker/stats listing if Backpack exposes one. This is best-effort.
        let symbolToStats: Record<string, any> = {};
        try {
            const statsCandidates = [
                "https://api.backpack.exchange/api/v1/tickers",
                "https://api.backpack.exchange/api/v1/ticker/24hr"
            ];
            for (const url of statsCandidates) {
                try {
                    const statsController = new AbortController();
                    const statsTimeoutId = setTimeout(() => statsController.abort(), 3000);
                    const r = await fetch(url, { signal: statsController.signal });
                    clearTimeout(statsTimeoutId);
                    
                    if (r.ok) {
                        const data = await r.json();
                        // Build a symbol->stats map. Support common shapes.
                        if (Array.isArray(data)) {
                            const map: Record<string, any> = {};
                            for (const row of data) {
                                const sym = row?.symbol ?? row?.market ?? row?.name;
                                if (!sym) continue;
                                map[sym] = row;
                            }
                            symbolToStats = map;
                            break;
                        }
                    }
                } catch (err) {
                    // Continue to next candidate or fall back to empty stats
                    continue;
                }
            }
        } catch (_) {
            // Ignore stats fetch errors; we'll fall back to zeros
        }

       
        const tickers = markets
            .filter((m) => m?.visible && m?.orderBookState === "Open")
            .map((m) => ({
                symbol: m?.symbol ?? "",
                // Try to read common stat fields from symbolToStats, else default to "0"
                lastPrice: (() => {
                    const s = symbolToStats[m?.symbol];
                    return (
                        s?.lastPrice ?? s?.last ?? s?.price ?? "0"
                    ) + "";
                })(),
                high: (() => {
                    const s = symbolToStats[m?.symbol];
                    return (
                        s?.high ?? s?.highPrice ?? s?.high24h ?? "0"
                    ) + "";
                })(),
                low: (() => {
                    const s = symbolToStats[m?.symbol];
                    return (
                        s?.low ?? s?.lowPrice ?? s?.low24h ?? "0"
                    ) + "";
                })(),
                volume: (() => {
                    const s = symbolToStats[m?.symbol];
                    return (
                        s?.volume ?? s?.quoteVolume ?? s?.baseVolume ?? "0"
                    ) + "";
                })(),
                priceChangePercent: (() => {
                    const s = symbolToStats[m?.symbol];
                    return (
                        s?.priceChangePercent ?? s?.change24h ?? s?.change ?? "0"
                    ) + "";
                })(),
                // Optional fields present in the frontend Ticker type; defaulting to empty/zero strings
                firstPrice: "0",
                priceChange: "0",
                quoteVolume: "0",
                trades: "0"
            }));

        return res.json(tickers);
    } catch (err) {
        return res.status(500).json({ message: "Unexpected error fetching markets" });
    }
});