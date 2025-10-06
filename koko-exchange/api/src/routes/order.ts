import { Router } from "express";
import { RedisManager } from "../RedisManager";
import { CREATE_ORDER, CANCEL_ORDER, ON_RAMP, GET_OPEN_ORDERS, GET_BALANCE } from "../types";
import { 
    OrderPlacedResponse, 
    OrderCancelledResponse, 
    OpenOrdersResponse, 
    BalanceResponse 
} from "../../../shared-types";

export const orderRouter = Router();



orderRouter.post("/", async (req, res) => {
    const { market, price, quantity, side, userId } = req.body;
    console.log('Order request:', { market, price, quantity, side, userId })
    
    try {
        // Send order to engine via Redis
        const response = await RedisManager.getInstance().sendAndAwait({
            type: CREATE_ORDER,
            data: {
                market,
                price,
                quantity,
                side,
                userId
            }
        });
        
        // Type-safe response handling
        const orderResponse: OrderPlacedResponse = response.payload as OrderPlacedResponse;
        console.log('Order response from engine:', orderResponse);
        res.json(orderResponse);
    } catch (error) {
        console.error('Error creating order:', error);
        res.status(500).json({ error: 'Failed to create order' });
    }
});

orderRouter.delete("/", async (req, res) => {
    const { orderId, market } = req.body;
    
    try {
        const response = await RedisManager.getInstance().sendAndAwait({
            type: CANCEL_ORDER,
            data: {
                orderId,
                market
            }
        });
        
        // Type-safe response handling
        const cancelResponse: OrderCancelledResponse = response.payload as OrderCancelledResponse;
        res.json(cancelResponse);
    } catch (error) {
        console.error('Error cancelling order:', error);
        res.status(500).json({ error: 'Failed to cancel order' });
    }
});

orderRouter.get("/open", async (req, res) => {
    try {
        const response = await RedisManager.getInstance().sendAndAwait({
            type: GET_OPEN_ORDERS,
            data: {
                userId: req.query.userId as string,
                market: req.query.market as string
            }
        });
        
        // Type-safe response handling
        const openOrdersResponse: OpenOrdersResponse = { orders: response.payload as any[] };
        res.json(openOrdersResponse);
    } catch (error) {
        console.error('Error fetching open orders:', error);
        res.status(500).json({ error: 'Failed to fetch open orders' });
    }
});

orderRouter.get("/balance", async (req, res) => {
    try {
        const response = await RedisManager.getInstance().sendAndAwait({
            type: GET_BALANCE,
            data: {
                userId: req.query.userId as string
            }
        });
        
        // Type-safe response handling
        const balanceResponse: BalanceResponse = response.payload as BalanceResponse;
        console.log('Balance response from engine:', balanceResponse);
        res.json(balanceResponse);
    } catch (error) {
        console.error('Error fetching balance:', error);
        res.status(500).json({ error: 'Failed to fetch balance' });
    }
});