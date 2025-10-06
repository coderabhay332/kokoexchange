// Shared types between API and Engine

export interface UserBalance {
    [key: string]: {
        available: number;
        locked: number;
    };
}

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

export interface Depth {
    bids: [string, string][];
    asks: [string, string][];
}

// API Response Types
export interface OrderPlacedResponse {
    orderId: string;
    executedQty: number;
    fills: {
        price: string;
        qty: number;
        tradeId: number;
    }[];
}

export interface OrderCancelledResponse {
    orderId: string;
    executedQty: number;
    remainingQty: number;
}

export interface OpenOrdersResponse {
    orders: Order[];
}

export interface BalanceResponse {
    [key: string]: {
        available: number;
        locked: number;
    };
}

// Message Types
export const CREATE_ORDER = "CREATE_ORDER";
export const CANCEL_ORDER = "CANCEL_ORDER";
export const ON_RAMP = "ON_RAMP";
export const GET_OPEN_ORDERS = "GET_OPEN_ORDERS";
export const GET_BALANCE = "GET_BALANCE";
export const GET_DEPTH = "GET_DEPTH";
export const ORDER_UPDATE = "ORDER_UPDATE";
export const TRADE_ADDED = "TRADE_ADDED";

export interface CreateOrderMessage {
    type: typeof CREATE_ORDER;
    data: {
        market: string;
        price: string;
        quantity: string;
        side: "buy" | "sell";
        userId: string;
    };
}

export interface CancelOrderMessage {
    type: typeof CANCEL_ORDER;
    data: {
        orderId: string;
        market: string;
    };
}

export interface GetOpenOrdersMessage {
    type: typeof GET_OPEN_ORDERS;
    data: {
        userId: string;
        market: string;
    };
}

export interface GetBalanceMessage {
    type: typeof GET_BALANCE;
    data: {
        userId: string;
    };
}

export interface GetDepthMessage {
    type: typeof GET_DEPTH;
    data: {
        market: string;
    };
}

export type MessageFromApi = 
    | CreateOrderMessage 
    | CancelOrderMessage 
    | GetOpenOrdersMessage 
    | GetBalanceMessage 
    | GetDepthMessage;

export interface MessageToApi {
    type: "DEPTH" | "ORDER_PLACED" | "ORDER_CANCELLED" | "OPEN_ORDERS" | "BALANCE";
    payload: any;
}

