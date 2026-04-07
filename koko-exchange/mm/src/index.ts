import axios from "axios";

const BASE_URL = "http://api:3000";
const TOTAL_BIDS = 15;
const TOTAL_ASK = 15;
const MARKET = "TATA_INR";
const USER_ID = "5";

async function main() {
    const price = 1000 + Math.random() * 10;
    let orders: any[] = [];
    try {
        const openOrders = await axios.get(`${BASE_URL}/api/v1/order/open?userId=${USER_ID}&market=${MARKET}`);
        orders = Array.isArray(openOrders.data) ? openOrders.data : openOrders.data?.orders || [];
    } catch (e) {
        await new Promise(r => setTimeout(r, 1000));
        return main();
    }

    const totalBids = orders.filter((o: any) => o.side === "buy").length;
    const totalAsks = orders.filter((o: any) => o.side === "sell").length;

    // Ensure we have budget for at least one unit at current price: cancel oldest bid if short on INR
    const balance = await getBalance();
    if ((balance?.INR?.available || 0) < price) {
        const existingBid = orders.find((o: any) => o.side === "buy");
        if (existingBid) {
            await axios.delete(`${BASE_URL}/api/v1/order`, { data: { orderId: existingBid.orderId, market: MARKET } });
        }
    }

    const cancelledBids = await cancelBidsMoreThan(orders, price);
    const cancelledAsks = await cancelAsksLessThan(orders, price);


    let bidsToAdd = TOTAL_BIDS - totalBids - cancelledBids;
    let asksToAdd = TOTAL_ASK - totalAsks - cancelledAsks;

    while(bidsToAdd > 0 || asksToAdd > 0) {
        if (bidsToAdd > 0) {
            await axios.post(`${BASE_URL}/api/v1/order`, {
                market: MARKET,
                price: (price - Math.random() * 1).toFixed(1).toString(),
                quantity: "1",
                side: "buy",
                userId: USER_ID
            });
            bidsToAdd--;
        }
        if (asksToAdd > 0) {
            await axios.post(`${BASE_URL}/api/v1/order`, {
                market: MARKET,
                price: (price + Math.random() * 1).toFixed(1).toString(),
                quantity: "1",
                side: "sell",
                userId: USER_ID
            });
            asksToAdd--;
        }
    }

    await new Promise(resolve => setTimeout(resolve, 1000));

    main();
}

async function getBalance() {
    try {
        const res = await axios.get(`${BASE_URL}/api/v1/order/balance?userId=${USER_ID}`);
        return res.data;
    } catch {
        return {} as any;
    }
}

async function cancelBidsMoreThan(openOrders: any[], price: number) {
    let promises: any[] = [];
    openOrders.map(o => {
        if (o.side === "buy" && (o.price > price || Math.random() < 0.1)) {
            promises.push(axios.delete(`${BASE_URL}/api/v1/order`, {
                data: {
                    orderId: o.orderId,
                    market: MARKET
                }
            }));
        }
    });
    await Promise.all(promises);
    return promises.length;
}

async function cancelAsksLessThan(openOrders: any[], price: number) {
    let promises: any[] = [];
    openOrders.map(o => {
        if (o.side === "sell" && (o.price < price || Math.random() < 0.5)) {
            promises.push(axios.delete(`${BASE_URL}/api/v1/order`, {
                data: {
                    orderId: o.orderId,
                    market: MARKET
                }
            }));
        }
    });

    await Promise.all(promises);
    return promises.length;
}

main();