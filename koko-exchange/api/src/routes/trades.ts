import { Router } from "express";

export const tradesRouter = Router();

tradesRouter.get("/", async (req, res) => {
    const { symbol } = req.query;
    
    // Return sample trades data
    const trades = [
        {
            id: "1",
            price: "1001.5",
            quantity: "1.0",
            side: "buy",
            timestamp: Date.now() - 1000
        },
        {
            id: "2", 
            price: "1002.0",
            quantity: "0.5",
            side: "sell",
            timestamp: Date.now() - 2000
        },
        {
            id: "3",
            price: "1000.8",
            quantity: "2.0", 
            side: "buy",
            timestamp: Date.now() - 3000
        }
    ];
    
    res.json(trades);
})
