import { BASE_CURRENCY } from "./Engine";

export interface Order {
    price: number;
    quantity: number;
    orderId: string;
    filled: number;
    side: "buy" | "sell";
    userId: string;
}

export interface Fill {
    price: string;
    qty: number;
    tradeId: number;
    otherUserId: string;
    markerOrderId: string;
}

export class Orderbook {
    bids: Order[];
    asks: Order[];
    baseAsset: string;
    quoteAsset: string;
    lastTradeId: number;
    currentPrice: number;
    private depthCache: { bids: [string, string][], asks: [string, string][] } | null = null;

    constructor(baseAsset: string, quoteAsset: string, bids: Order[], asks: Order[], lastTradeId: number, currentPrice: number) {
        this.bids = bids;
        this.asks = asks;
        this.baseAsset = baseAsset;
        this.quoteAsset = quoteAsset;
        this.lastTradeId = lastTradeId || 0;
        this.currentPrice = currentPrice || 0;
        this.depthCache = null; // Will be computed on first call
    }

    ticker() {
        return `${this.baseAsset}_${this.quoteAsset}`;
    }

    getSnapshot() {
        return {
            baseAsset: this.baseAsset,
            quoteAsset: this.quoteAsset,
            bids: this.bids,
            asks: this.asks,
            lastTradeId: this.lastTradeId,
            currentPrice: this.currentPrice
        }
    }

    addOrder(order: Order): {
        executedQty: number,
        fills: Fill[]
    } {
        // Invalidate depth cache when orderbook changes
        this.depthCache = null;
        
        if (order.side === "buy") {
            const {executedQty, fills} = this.matchBid(order); 
            order.filled = executedQty;
            if (executedQty === order.quantity) {
                return {
                    executedQty,
                    fills
                }
            }
            // Insert bid in proper position (price descending, then FIFO)
            this.insertBidOrder(order);
            return {
                executedQty,
                fills
            }
        } else {
            const {executedQty, fills} = this.matchAsk(order);
            order.filled = executedQty;
            if (executedQty === order.quantity) {
                return {
                    executedQty,
                    fills
                }
            }
            // Insert ask in proper position (price ascending, then FIFO)
            this.insertAskOrder(order);
            return {
                executedQty,
                fills
            }
        }
    }

    private insertBidOrder(order: Order) {
        // Insert bid in descending price order (highest first), then FIFO
        let insertIndex = this.bids.length;
        for (let i = 0; i < this.bids.length; i++) {
            if (this.bids[i].price < order.price) {
                insertIndex = i;
                break;
            }
        }
        this.bids.splice(insertIndex, 0, order);
    }

    private insertAskOrder(order: Order) {
        // Insert ask in ascending price order (lowest first), then FIFO
        let insertIndex = this.asks.length;
        for (let i = 0; i < this.asks.length; i++) {
            if (this.asks[i].price > order.price) {
                insertIndex = i;
                break;
            }
        }
        this.asks.splice(insertIndex, 0, order);
    }

    matchBid(order: Order): {fills: Fill[], executedQty: number} {
        const fills: Fill[] = [];
        let executedQty = 0;

        // Sort asks by price (ascending) and then by time (FIFO)
        const sortedAsks = [...this.asks].sort((a, b) => {
            if (a.price !== b.price) {
                return a.price - b.price; // Lower price first
            }
            // If same price, maintain original order (FIFO) - use orderId as tiebreaker
            return a.orderId.localeCompare(b.orderId);
        });

        for (let i = 0; i < sortedAsks.length; i++) {
            const askOrder = sortedAsks[i];
            
            // Skip fully filled orders
            const askRemainingQty = askOrder.quantity - askOrder.filled;
            if (askRemainingQty <= 0) {
                continue;
            }
            
            // Check if we can match (ask price <= bid price)
            if (askOrder.price <= order.price && executedQty < order.quantity) {
                const bidRemainingQty = order.quantity - executedQty;
                const filledQty = Math.min(bidRemainingQty, askRemainingQty);
                
                if (filledQty > 0) {
                    executedQty += filledQty;
                    askOrder.filled += filledQty;
                    fills.push({
                        price: askOrder.price.toString(),
                        qty: filledQty,
                        tradeId: this.lastTradeId++,
                        otherUserId: askOrder.userId,
                        markerOrderId: askOrder.orderId
                    });
                }
            }
        }

        // Remove fully filled ask orders
        for (let i = this.asks.length - 1; i >= 0; i--) {
            if (this.asks[i].filled === this.asks[i].quantity) {
                this.asks.splice(i, 1);
            }
        }

        return {
            fills,
            executedQty
        };
    }

    matchAsk(order: Order): {fills: Fill[], executedQty: number} {
        const fills: Fill[] = [];
        let executedQty = 0;
        
        // Sort bids by price (descending) and then by time (FIFO)
        const sortedBids = [...this.bids].sort((a, b) => {
            if (a.price !== b.price) {
                return b.price - a.price; // Higher price first
            }
            // If same price, maintain original order (FIFO) - use orderId as tiebreaker
            return a.orderId.localeCompare(b.orderId);
        });

        for (let i = 0; i < sortedBids.length; i++) {
            const bidOrder = sortedBids[i];
            
            // Skip fully filled orders
            const bidRemainingQty = bidOrder.quantity - bidOrder.filled;
            if (bidRemainingQty <= 0) {
                continue;
            }
            
            // Check if we can match (bid price >= ask price)
            if (bidOrder.price >= order.price && executedQty < order.quantity) {
                const askRemainingQty = order.quantity - executedQty;
                const filledQty = Math.min(askRemainingQty, bidRemainingQty);
                
                if (filledQty > 0) {
                    executedQty += filledQty;
                    bidOrder.filled += filledQty;
                    fills.push({
                        price: bidOrder.price.toString(),
                        qty: filledQty,
                        tradeId: this.lastTradeId++,
                        otherUserId: bidOrder.userId,
                        markerOrderId: bidOrder.orderId
                    });
                }
            }
        }

        // Remove fully filled bid orders
        for (let i = this.bids.length - 1; i >= 0; i--) {
            if (this.bids[i].filled === this.bids[i].quantity) {
                this.bids.splice(i, 1);
            }
        }

        return {
            fills,
            executedQty
        };
    }

    getDepth() {
        // Return cached depth if available
        if (this.depthCache) {
            return this.depthCache;
        }

        const bids: [string, string][] = [];
        const asks: [string, string][] = [];

        const bidsObj: {[key: string]: number} = {};
        const asksObj: {[key: string]: number} = {};

        for (let i = 0; i < this.bids.length; i++) {
            const order = this.bids[i];
            const remainingQuantity = order.quantity - order.filled;
            if (remainingQuantity > 0) {
                if (!bidsObj[order.price]) {
                    bidsObj[order.price] = 0;
                }
                bidsObj[order.price] += remainingQuantity;
            }
        }

        for (let i = 0; i < this.asks.length; i++) {
            const order = this.asks[i];
            const remainingQuantity = order.quantity - order.filled;
            if (remainingQuantity > 0) {
                if (!asksObj[order.price]) {
                    asksObj[order.price] = 0;
                }
                asksObj[order.price] += remainingQuantity;
            }
        }

        // Sort bids by price (descending) and asks by price (ascending)
        const sortedBidPrices = Object.keys(bidsObj).sort((a, b) => parseFloat(b) - parseFloat(a));
        const sortedAskPrices = Object.keys(asksObj).sort((a, b) => parseFloat(a) - parseFloat(b));

        for (const price of sortedBidPrices) {
            bids.push([price, bidsObj[price].toString()]);
        }

        for (const price of sortedAskPrices) {
            asks.push([price, asksObj[price].toString()]);
        }

        // Cache the result
        this.depthCache = { bids, asks };
        
        return {
            bids,
            asks
        };
    }

    getOpenOrders(userId: string): Order[] {
        const asks = this.asks.filter(x => x.userId === userId);
        const bids = this.bids.filter(x => x.userId === userId);
        return [...asks, ...bids];
    }

    cancelBid(order: Order) {
        const index = this.bids.findIndex(x => x.orderId === order.orderId);
        if (index !== -1) {
            const price = this.bids[index].price;
            this.bids.splice(index, 1);
            // Invalidate depth cache when orderbook changes
            this.depthCache = null;
            return price
        }
    }

    cancelAsk(order: Order) {
        const index = this.asks.findIndex(x => x.orderId === order.orderId);
        if (index !== -1) {
            const price = this.asks[index].price;
            this.asks.splice(index, 1);
            // Invalidate depth cache when orderbook changes
            this.depthCache = null;
            return price
        }
    }

}
