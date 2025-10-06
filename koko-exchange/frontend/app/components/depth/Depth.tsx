"use client";

import { useEffect, useState } from "react";
import { getDepth, getKlines, getTicker, getTrades } from "../../utils/httpClient";
import { BidTable } from "./BidTable";
import { AskTable } from "./AskTable";
import { SignalingManager } from "../../utils/SignalingManager";

export function Depth({ market }: {market: string}) {
    const [bids, setBids] = useState<[string, string][]>();
    const [asks, setAsks] = useState<[string, string][]>();
    const [price, setPrice] = useState<string>();

    useEffect(() => {
        SignalingManager.getInstance().registerCallback("depth", (data: any) => {
            console.log("depth has been updated");
            console.log(data);
            
            // Since we now receive complete orderbook data, we can directly set it
            if (data.bids && Array.isArray(data.bids)) {
                // Filter out zero quantity bids and sort by price (highest first)
                const validBids = data.bids
                    .filter((bid: [string, string]) => Number(bid[1]) > 0)
                    .sort((a: [string, string], b: [string, string]) => Number(b[0]) - Number(a[0]));
                setBids(validBids);
            }
            
            if (data.asks && Array.isArray(data.asks)) {
                // Filter out zero quantity asks and sort by price (lowest first)
                const validAsks = data.asks
                    .filter((ask: [string, string]) => Number(ask[1]) > 0)
                    .sort((a: [string, string], b: [string, string]) => Number(a[0]) - Number(b[0]));
                setAsks(validAsks);
            }
        }, `DEPTH-${market}`);
        
        SignalingManager.getInstance().sendMessage({"method":"SUBSCRIBE","params":[`depth@${market}`]});

        getDepth(market).then(d => {    
            setBids(d.bids.reverse());
            setAsks(d.asks);
        });

        getTicker(market).then(t => setPrice(t.lastPrice));
       
        getTrades(market).then(t => {
            // Only set price from trades if there are trades available
            if (Array.isArray(t) && t.length > 0) {
                setPrice(t[0].price);
            }
        }).catch(err => {
            console.error('Error fetching trades:', err);
        });

        return () => {
            SignalingManager.getInstance().sendMessage({"method":"UNSUBSCRIBE","params":[`depth@${market}`]});
            SignalingManager.getInstance().deRegisterCallback("depth", `DEPTH-${market}`);
        }
    }, [])
    
    return <div>
        <TableHeader />
        {asks && <AskTable asks={asks} />}
        {price && <div>{price}</div>}
        {bids && <BidTable bids={bids} />}
    </div>
}

function TableHeader() {
    return <div className="flex justify-between text-xs">
    <div className="text-white">Price</div>
    <div className="text-slate-500">Size</div>
    <div className="text-slate-500">Total</div>
</div>
}