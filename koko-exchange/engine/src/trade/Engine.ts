import fs from "fs";
import { RedisManager } from "../RedisManager";
import { ORDER_UPDATE, TRADE_ADDED } from "../types/index";
import { CANCEL_ORDER, CREATE_ORDER, GET_DEPTH, GET_OPEN_ORDERS, GET_BALANCE, MessageFromApi, ON_RAMP } from "../types/fromApi";
import { MessageToApi } from "../types/toApi";
import { Fill, Order, Orderbook } from "./Orderbook";
import { UserBalance } from "../shared-types";
import { Decimal, multiply, add, subtract } from "../utils/decimal";

export const BASE_CURRENCY = "INR";

export class Engine {
    private orderbooks: Orderbook[] = [];
    private balances: Map<string, UserBalance> = new Map();

    constructor() {
        let snapshot = null
        try {
            if (process.env.WITH_SNAPSHOT) {
                snapshot = fs.readFileSync("./snapshot.json");
            }
        } catch (e) {
            console.log("No snapshot found");
        }

        if (snapshot) {
            const snapshotSnapshot = JSON.parse(snapshot.toString());
            this.orderbooks = snapshotSnapshot.orderbooks.map((o: any) => new Orderbook(o.baseAsset, o.quoteAsset, o.bids, o.asks, o.lastTradeId, o.currentPrice));
            this.balances = new Map(snapshotSnapshot.balances);
        } else {
            // Initialize with common trading pairs
            this.orderbooks = [
                new Orderbook("SOL", "USDC", [], [], 0, 0),
                new Orderbook("BTC", "USDC", [], [], 0, 0),
                new Orderbook("ETH", "USDC", [], [], 0, 0),
                new Orderbook("JUP", "USDC", [], [], 0, 0),
                new Orderbook("TATA", "INR", [], [], 0, 0)
            ];
            this.setBaseBalances();
        }
        setInterval(() => {
            this.saveSnapshot();
        }, 1000 * 3);
    }

    saveSnapshot() {
        const snapshotSnapshot = {
            orderbooks: this.orderbooks.map(o => o.getSnapshot()),
            balances: Array.from(this.balances.entries())
        }
        fs.writeFileSync("./snapshot.json", JSON.stringify(snapshotSnapshot));
    }

    process({ message, clientId }: {message: MessageFromApi, clientId: string}) {
        switch (message.type) {
            case CREATE_ORDER:
                try {
                    const { executedQty, fills, orderId } = this.createOrder(message.data.market, message.data.price, message.data.quantity, message.data.side, message.data.userId);
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "ORDER_PLACED",
                        payload: {
                            orderId,
                            executedQty,
                            fills
                        }
                    });
                } catch (e) {
                    console.log(e);
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "ORDER_CANCELLED",
                        payload: {
                            orderId: "",
                            executedQty: 0,
                            remainingQty: 0
                        }
                    });
                }
                break;
            case CANCEL_ORDER:
                try {
                    const orderId = message.data.orderId;
                    const cancelMarket = message.data.market;
                    const cancelOrderbook = this.getOrCreateOrderbook(cancelMarket);
                    const [baseAsset, quoteAsset] = cancelMarket.split("_");

                    const order = cancelOrderbook.asks.find(o => o.orderId === orderId) || cancelOrderbook.bids.find(o => o.orderId === orderId);
                    if (!order) {
                        console.log("No order found");
                        throw new Error("No order found");
                    }

                    if (order.side === "buy") {
                        const price = cancelOrderbook.cancelBid(order)
                        const leftQuantity = order.quantity - order.filled;
                        const leftValue = leftQuantity * order.price;
                        const userBalance = this.balances.get(order.userId);
                        if (userBalance) {
                            userBalance[quoteAsset].available += leftValue;
                            userBalance[quoteAsset].locked -= leftValue;
                        }
                        if (price) {
                            this.sendUpdatedDepthAt(price.toString(), cancelMarket);
                        }
                    } else {
                        const price = cancelOrderbook.cancelAsk(order)
                        const leftQuantity = order.quantity - order.filled;
                        const userBalance = this.balances.get(order.userId);
                        if (userBalance) {
                            userBalance[baseAsset].available += leftQuantity;
                            userBalance[baseAsset].locked -= leftQuantity;
                        }
                        if (price) {
                            this.sendUpdatedDepthAt(price.toString(), cancelMarket);
                        }
                    }

                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "ORDER_CANCELLED",
                        payload: {
                            orderId,
                            executedQty: 0,
                            remainingQty: 0
                        }
                    });
                    
                } catch (e) {
                    console.log("Error hwile cancelling order", );
                    console.log(e);
                }
                break;
            case GET_OPEN_ORDERS:
                try {
                    const openOrderbook = this.getOrCreateOrderbook(message.data.market);
                    const openOrders = openOrderbook.getOpenOrders(message.data.userId);

                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "OPEN_ORDERS",
                        payload: openOrders
                    }); 
                } catch(e) {
                    console.log(e);
                }
                break;
            case ON_RAMP:
                const userId = message.data.userId;
                const amount = Number(message.data.amount);
                this.onRamp(userId, amount);
                break;
            case GET_DEPTH:
                try {
                    const market = message.data.market;
                    const orderbook = this.getOrCreateOrderbook(market);
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "DEPTH",
                        payload: orderbook.getDepth()
                    });
                } catch (e) {
                    console.log(e);
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "DEPTH",
                        payload: {
                            bids: [],
                            asks: []
                        }
                    });
                }
                break;
            case GET_BALANCE:
                try {
                    const userId = message.data.userId;
                    let userBalance = this.balances.get(userId);
                    
                    // Initialize user with default balances if they don't exist
                    if (!userBalance) {
                        this.initializeUserBalances(userId);
                        userBalance = this.balances.get(userId);
                    }
                    
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "BALANCE",
                        payload: userBalance || {}
                    } as MessageToApi);
                } catch (e) {
                    console.log("Error getting balance:", e);
                    RedisManager.getInstance().sendToApi(clientId, {
                        type: "BALANCE",
                        payload: {}
                    } as MessageToApi);
                }
                break;
        }
    }

    addOrderbook(orderbook: Orderbook) {
        this.orderbooks.push(orderbook);
    }

    getOrCreateOrderbook(market: string): Orderbook {
        let orderbook = this.orderbooks.find(o => o.ticker() === market);
        if (!orderbook) {
            const [baseAsset, quoteAsset] = market.split("_");
            if (!baseAsset || !quoteAsset) {
                throw new Error(`Invalid market format: ${market}. Expected format: BASE_QUOTE`);
            }
            orderbook = new Orderbook(baseAsset, quoteAsset, [], [], 0, 0);
            this.orderbooks.push(orderbook);
            console.log(`Created new orderbook for market: ${market}`);
        }
        return orderbook;
    }

    createOrder(market: string, price: string, quantity: string, side: "buy" | "sell", userId: string) {

        const orderbook = this.getOrCreateOrderbook(market);
        const baseAsset = market.split("_")[0];
        const quoteAsset = market.split("_")[1];

        this.checkAndLockFunds(baseAsset, quoteAsset, side, userId, quoteAsset, price, quantity);

        const order: Order = {
            price: Number(price),
            quantity: Number(quantity),
            orderId: Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
            filled: 0,
            side,
            userId
        }
        
        const { fills, executedQty } = orderbook.addOrder(order);
        this.updateBalance(userId, baseAsset, quoteAsset, side, fills, executedQty);

        this.createDbTrades(fills, market, userId);
        this.updateDbOrders(order, executedQty, fills, market);
        this.publisWsDepthUpdates(fills, price, side, market);
        this.publishWsTrades(fills, userId, market);
        return { executedQty, fills, orderId: order.orderId };
    }

    updateDbOrders(order: Order, executedQty: number, fills: Fill[], market: string) {
        RedisManager.getInstance().pushMessage({
            type: ORDER_UPDATE,
            data: {
                orderId: order.orderId,
                executedQty: executedQty,
                market: market,
                price: order.price.toString(),
                quantity: order.quantity.toString(),
                side: order.side,
            }
        });

        fills.forEach(fill => {
            RedisManager.getInstance().pushMessage({
                type: ORDER_UPDATE,
                data: {
                    orderId: fill.markerOrderId,
                    executedQty: fill.qty
                }
            });
        });
    }

    createDbTrades(fills: Fill[], market: string, userId: string) {
        fills.forEach(fill => {
            RedisManager.getInstance().pushMessage({
                type: TRADE_ADDED,
                data: {
                    market: market,
                    id: fill.tradeId.toString(),
                    isBuyerMaker: false, // The current user is always the taker, the other user is the maker
                    price: fill.price,
                    quantity: fill.qty.toString(),
                    quoteQuantity: (fill.qty * Number(fill.price)).toString(),
                    timestamp: Date.now()
                }
            });
        });
    }

    publishWsTrades(fills: Fill[], userId: string, market: string) {
        fills.forEach(fill => {
            RedisManager.getInstance().publishMessage(`trade@${market}`, {
                stream: `trade@${market}`,
                data: {
                    e: "trade",
                    t: fill.tradeId,
                    m: false, // The current user is always the taker, the other user is the maker
                    p: fill.price,
                    q: fill.qty.toString(),
                    s: market,
                }
            });
        });
    }

    sendUpdatedDepthAt(price: string, market: string) {
        const orderbook = this.getOrCreateOrderbook(market);
        const depth = orderbook.getDepth();
        const updatedBids = depth?.bids.filter(x => x[0] === price);
        const updatedAsks = depth?.asks.filter(x => x[0] === price);
        
        RedisManager.getInstance().publishMessage(`depth@${market}`, {
            stream: `depth@${market}`,
            data: {
                a: updatedAsks.length ? updatedAsks : [[price, "0"]],
                b: updatedBids.length ? updatedBids : [[price, "0"]],
                e: "depth"
            }
        });
    }

    publisWsDepthUpdates(fills: Fill[], price: string, side: "buy" | "sell", market: string) {
        const orderbook = this.getOrCreateOrderbook(market);
        const depth = orderbook.getDepth();
        
        console.log("publish ws depth updates for market:", market);
        console.log("current depth:", depth);
        
        // Send the complete orderbook depth instead of partial updates
        RedisManager.getInstance().publishMessage(`depth@${market}`, {
            stream: `depth@${market}`,
            data: {
                a: depth?.asks || [],
                b: depth?.bids || [],
                e: "depth"
            }
        });
    }

    updateBalance(userId: string, baseAsset: string, quoteAsset: string, side: "buy" | "sell", fills: Fill[], executedQty: number) {
        console.log(`Updating balance for user ${userId}, side: ${side}, executedQty: ${executedQty}, fills:`, fills.length);
        
        if (side === "buy") {
            // For the buyer (userId): unlock the remaining quote asset and add base asset from fills
            const buyerBalance = this.balances.get(userId);
            if (buyerBalance) {
                // Calculate total cost of all fills
                let totalFillCost = 0;
                fills.forEach(fill => {
                    const fillCost = multiply(fill.qty.toString(), fill.price);
                    totalFillCost = parseFloat(add(totalFillCost.toString(), fillCost));
                });
                
                // Unlock the remaining quote asset (total locked - total fill cost)
                const totalLocked = buyerBalance[quoteAsset].locked;
                const remainingLocked = parseFloat(subtract(totalLocked.toString(), totalFillCost.toString()));
                buyerBalance[quoteAsset].locked = remainingLocked;
                buyerBalance[quoteAsset].available = parseFloat(add(buyerBalance[quoteAsset].available.toString(), totalFillCost.toString()));
                
                // Add base asset from fills
                fills.forEach(fill => {
                    buyerBalance[baseAsset].available = parseFloat(add(buyerBalance[baseAsset].available.toString(), fill.qty.toString()));
                    console.log(`Buyer balance updated: ${baseAsset} +${fill.qty}, ${quoteAsset} unlocked +${multiply(fill.qty.toString(), fill.price)}`);
                });
            }

            // For each seller (fill.otherUserId): remove locked base asset and add quote asset
            fills.forEach(fill => {
                const sellerBalance = this.balances.get(fill.otherUserId);
                if (sellerBalance) {
                    const fillCost = multiply(fill.qty.toString(), fill.price);
                    sellerBalance[baseAsset].locked = parseFloat(subtract(sellerBalance[baseAsset].locked.toString(), fill.qty.toString()));
                    sellerBalance[quoteAsset].available = parseFloat(add(sellerBalance[quoteAsset].available.toString(), fillCost));
                    console.log(`Seller balance updated: ${baseAsset} locked -${fill.qty}, ${quoteAsset} +${fillCost}`);
                }
            });
            
        } else {
            // For the seller (userId): remove locked base asset and add quote asset from fills
            const sellerBalance = this.balances.get(userId);
            if (sellerBalance) {
                // Calculate total base asset sold
                let totalBaseSold = 0;
                fills.forEach(fill => {
                    totalBaseSold = parseFloat(add(totalBaseSold.toString(), fill.qty.toString()));
                });
                
                // Remove locked base asset
                sellerBalance[baseAsset].locked = parseFloat(subtract(sellerBalance[baseAsset].locked.toString(), totalBaseSold.toString()));
                
                // Add quote asset from fills
                fills.forEach(fill => {
                    const fillCost = multiply(fill.qty.toString(), fill.price);
                    sellerBalance[quoteAsset].available = parseFloat(add(sellerBalance[quoteAsset].available.toString(), fillCost));
                    console.log(`Seller balance updated: ${baseAsset} locked -${fill.qty}, ${quoteAsset} +${fillCost}`);
                });
            }

            // For each buyer (fill.otherUserId): remove locked quote asset and add base asset
            fills.forEach(fill => {
                const buyerBalance = this.balances.get(fill.otherUserId);
                if (buyerBalance) {
                    const fillCost = multiply(fill.qty.toString(), fill.price);
                    buyerBalance[quoteAsset].locked = parseFloat(subtract(buyerBalance[quoteAsset].locked.toString(), fillCost));
                    buyerBalance[baseAsset].available = parseFloat(add(buyerBalance[baseAsset].available.toString(), fill.qty.toString()));
                    console.log(`Buyer balance updated: ${baseAsset} +${fill.qty}, ${quoteAsset} locked -${fillCost}`);
                }
            });
        }
        
        // Log final balance for debugging
        const finalBalance = this.balances.get(userId);
        if (finalBalance) {
            console.log(`Final balance for user ${userId}:`, {
                [baseAsset]: finalBalance[baseAsset],
                [quoteAsset]: finalBalance[quoteAsset]
            });
        }
    }

    checkAndLockFunds(baseAsset: string, quoteAsset: string, side: "buy" | "sell", userId: string, asset: string, price: string, quantity: string) {
        let userBalance = this.balances.get(userId);
        if (!userBalance) {
            // Initialize user with default balances if they don't exist
            this.initializeUserBalances(userId);
            userBalance = this.balances.get(userId);
        }

        // Ensure userBalance exists after initialization
        if (!userBalance) {
            throw new Error("Failed to initialize user balances");
        }

        if (side === "buy") {
            const totalCost = multiply(quantity, price);
            const availableBalance = userBalance[quoteAsset]?.available || 0;
            if (availableBalance < parseFloat(totalCost)) {
                throw new Error(`Insufficient ${quoteAsset} funds. Available: ${availableBalance}, Required: ${totalCost}`);
            }
            
            // Lock the quote asset (USDC) for the buy order
            userBalance[quoteAsset].available = parseFloat(subtract(availableBalance.toString(), totalCost));
            userBalance[quoteAsset].locked = parseFloat(add((userBalance[quoteAsset].locked || 0).toString(), totalCost));
        } else {
            const qty = parseFloat(quantity);
            const availableBalance = userBalance[baseAsset]?.available || 0;
            if (availableBalance < qty) {
                throw new Error(`Insufficient ${baseAsset} funds. Available: ${availableBalance}, Required: ${qty}`);
            }
            
            // Lock the base asset (SOL/BTC/ETH) for the sell order
            userBalance[baseAsset].available = parseFloat(subtract(availableBalance.toString(), qty.toString()));
            userBalance[baseAsset].locked = parseFloat(add((userBalance[baseAsset].locked || 0).toString(), qty.toString()));
        }
    }

    onRamp(userId: string, amount: number) {
        const userBalance = this.balances.get(userId);
        if (!userBalance) {
            this.balances.set(userId, {
                [BASE_CURRENCY]: {
                    available: amount,
                    locked: 0
                }
            });
        } else {
            userBalance[BASE_CURRENCY].available = userBalance[BASE_CURRENCY].available + amount;
        }
    }

    setBaseBalances() {
        // Get all unique assets from existing orderbooks
        const allAssets = new Set<string>();
        
        // Add base currency
        allAssets.add(BASE_CURRENCY);
        
        // Add all assets from orderbooks
        this.orderbooks.forEach(orderbook => {
            allAssets.add(orderbook.baseAsset);
            allAssets.add(orderbook.quoteAsset);
        });
        
        // Create balances for all assets
        const defaultBalances: UserBalance = {};
        allAssets.forEach(asset => {
            defaultBalances[asset] = {
                available: 1000, // Give more tokens for testing
                locked: 0
            };
        });

        this.balances.set("1", JSON.parse(JSON.stringify(defaultBalances)));
        this.balances.set("2", JSON.parse(JSON.stringify(defaultBalances)));
        this.balances.set("5", JSON.parse(JSON.stringify(defaultBalances)));
        
        console.log(`Initialized base balances with assets:`, Object.keys(defaultBalances));
    }

    initializeUserBalances(userId: string) {
        // Get all unique assets from existing orderbooks
        const allAssets = new Set<string>();
        
        // Add base currency
        allAssets.add(BASE_CURRENCY);
        
        // Add all assets from orderbooks
        this.orderbooks.forEach(orderbook => {
            allAssets.add(orderbook.baseAsset);
            allAssets.add(orderbook.quoteAsset);
        });
        
        // Create balances for all assets
        const defaultBalances: UserBalance = {};
        allAssets.forEach(asset => {
            defaultBalances[asset] = {
                available: 1000, // Give more tokens for testing
                locked: 0
            };
        });

        this.balances.set(userId, defaultBalances);
        console.log(`Initialized balances for user ${userId} with assets:`, Object.keys(defaultBalances));
    }

    getUserBalance(userId: string): UserBalance | undefined {
        return this.balances.get(userId);
    }

}