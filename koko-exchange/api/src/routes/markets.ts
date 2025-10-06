import { Router } from "express";

export const marketsRouter = Router();

// Proxies Backpack markets as-is so the frontend can use full market metadata
marketsRouter.get("/", async (req, res) => {
    try {
        const response = await fetch("https://api.backpack.exchange/api/v1/markets");
        if (!response.ok) {
            return res.status(502).json({ message: "Failed to fetch markets" });
        }
        const data = await response.json();
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ message: "Unexpected error fetching markets" });
    }
});


