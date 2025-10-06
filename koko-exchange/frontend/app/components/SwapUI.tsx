"use client";
import { useState, useEffect } from "react";
import { createOrder, getBalance } from "../utils/httpClient";
import toast, { Toaster } from 'react-hot-toast';

export function SwapUI({ market }: {market: string}) {
    const [amount, setAmount] = useState('');
    const [activeTab, setActiveTab] = useState('buy');
    const [type, setType] = useState('limit');
    const [price, setPrice] = useState('');
    const [quantity, setQuantity] = useState('');
    const [balances, setBalances] = useState<{[key: string]: {available: number, locked: number}}>({});
    const [loading, setLoading] = useState(false);
    
    // Parse market to get base and quote assets
    const [baseAsset, quoteAsset] = market.split('_');
    
    // Get balance for a specific asset
    const getAssetBalance = (asset: string) => {
        const balance = balances[asset]?.available || 0;
        console.log(`Balance for ${asset}:`, balance, 'Full balances:', balances);
        return balance;
    };
    
    // Fetch balances when component mounts or market changes
    const fetchBalances = async () => {
        try {
            setLoading(true);
            const userBalances = await getBalance('1'); // Hardcoded userId for now
            console.log('Fetched balances:', userBalances);
            setBalances(userBalances);
        } catch (error) {
            console.error('Error fetching balances:', error);
            toast.error('Failed to fetch balances');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Reset form when market changes
        setAmount('');
        setPrice('');
        setQuantity('');
        // Fetch balances when market changes
        fetchBalances();
    }, [market]);

    const handlePlaceOrder = async () => {
        if (!price || !quantity || Number(price) <= 0 || Number(quantity) <= 0) {
            toast.error('Please enter valid price and quantity');
            return;
        }

        // Check if user has sufficient balance
        const requiredBalance = activeTab === 'buy' 
            ? Number(price) * Number(quantity) // Need quote asset for buy
            : Number(quantity); // Need base asset for sell
        
        const availableBalance = activeTab === 'buy' 
            ? getAssetBalance(quoteAsset)
            : getAssetBalance(baseAsset);

        if (requiredBalance > availableBalance) {
            toast.error(`Insufficient ${activeTab === 'buy' ? quoteAsset : baseAsset} balance`);
            return;
        }

        try {
            const orderData = {
                market: market,
                price: price,
                quantity: quantity,
                side: activeTab as 'buy' | 'sell',
                userId: '1' // Hardcoded for now, should come from auth
            };

            toast.loading('Placing order...', { id: 'order' });
            const response = await createOrder(orderData);
            console.log('Order placed:', response);
            
            // Check if order was successful
            if (response.orderId && response.orderId !== '') {
                toast.success(`${activeTab === 'buy' ? 'Buy' : 'Sell'} order placed successfully!`, { id: 'order' });
                // Reset form after successful order
                setPrice('');
                setQuantity('');
                // Refresh balances after successful order
                await fetchBalances();
            } else {
                toast.error('Order failed to place. Please try again.', { id: 'order' });
            }
        } catch (error) {
            console.error('Error placing order:', error);
            toast.error('Failed to place order. Please try again.', { id: 'order' });
        }
    };

    return <div>
        <Toaster 
            position="top-right"
            toastOptions={{
                duration: 4000,
                style: {
                    background: '#1a1a1a',
                    color: '#fff',
                    border: '1px solid #333',
                },
            }}
        />
        <div className="flex flex-col">
            <div className="flex flex-row h-[60px]">
                <BuyButton activeTab={activeTab} setActiveTab={setActiveTab} />
                <SellButton activeTab={activeTab} setActiveTab={setActiveTab} />
            </div>
            <div className="flex flex-col gap-1">
                <div className="px-3">
                    <div className="flex flex-row flex-0 gap-5 undefined">
                        <LimitButton type={type} setType={setType} />
                        <MarketButton type={type} setType={setType} />                       
                    </div>
                </div>
                <div className="flex flex-col px-3">
                    <div className="flex flex-col flex-1 gap-3 text-baseTextHighEmphasis">
                        <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between flex-row">
                                <p className="text-xs font-normal text-baseTextMedEmphasis">Available Balance</p>
                                <p className="font-medium text-xs text-baseTextHighEmphasis">
                                    {activeTab === 'buy' 
                                        ? `${getAssetBalance(quoteAsset).toFixed(2)} ${quoteAsset}`
                                        : `${getAssetBalance(baseAsset).toFixed(2)} ${baseAsset}`
                                    }
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2">
                            <p className="text-xs font-normal text-baseTextMedEmphasis">
                                Price
                            </p>
                            <div className="flex flex-col relative">
                                <input 
                                    step="0.01" 
                                    placeholder="0" 
                                    className="h-12 rounded-lg border-2 border-solid border-baseBorderLight bg-[var(--background)] pr-12 text-right text-2xl leading-9 text-[$text] placeholder-baseTextMedEmphasis ring-0 transition focus:border-accentBlue focus:ring-0" 
                                    type="text" 
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)}
                                />
                                <div className="flex flex-row absolute right-1 top-1 p-2">
                                    <div className="relative">
                                        <img src={`/${quoteAsset.toLowerCase()}.webp`} className="w-6 h-6" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-col gap-2">
                        <p className="text-xs font-normal text-baseTextMedEmphasis">
                            Quantity
                        </p>
                        <div className="flex flex-col relative">
                            <input 
                                step="0.01" 
                                placeholder="0" 
                                className="h-12 rounded-lg border-2 border-solid border-baseBorderLight bg-[var(--background)] pr-12 text-right text-2xl leading-9 text-[$text] placeholder-baseTextMedEmphasis ring-0 transition focus:border-accentBlue focus:ring-0" 
                                type="text" 
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                            />
                            <div className="flex flex-row absolute right-1 top-1 p-2">
                                <div className="relative">
                                    <img src={`/${baseAsset.toLowerCase()}.webp`} className="w-6 h-6" />
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-end flex-row">
                            <p className="font-medium pr-2 text-xs text-baseTextMedEmphasis">≈ {(Number(price || 0) * Number(quantity || 0)).toFixed(2)} {quoteAsset}</p>
                        </div>
                        <div className="flex justify-center flex-row mt-2 gap-3">
                            <div 
                                className="flex items-center justify-center flex-row rounded-full px-[16px] py-[6px] text-xs cursor-pointer bg-baseBackgroundL2 hover:bg-baseBackgroundL3"
                                onClick={() => setQuantity((getAssetBalance(baseAsset) * 0.25).toString())}
                            >
                                25%
                            </div>
                            <div 
                                className="flex items-center justify-center flex-row rounded-full px-[16px] py-[6px] text-xs cursor-pointer bg-baseBackgroundL2 hover:bg-baseBackgroundL3"
                                onClick={() => setQuantity((getAssetBalance(baseAsset) * 0.5).toString())}
                            >
                                50%
                            </div>
                            <div 
                                className="flex items-center justify-center flex-row rounded-full px-[16px] py-[6px] text-xs cursor-pointer bg-baseBackgroundL2 hover:bg-baseBackgroundL3"
                                onClick={() => setQuantity((getAssetBalance(baseAsset) * 0.75).toString())}
                            >
                                75%
                            </div>
                            <div 
                                className="flex items-center justify-center flex-row rounded-full px-[16px] py-[6px] text-xs cursor-pointer bg-baseBackgroundL2 hover:bg-baseBackgroundL3"
                                onClick={() => setQuantity(getAssetBalance(baseAsset).toString())}
                            >
                                Max
                            </div>
                        </div>
                    </div>
                    <button 
                        type="button" 
                        className={`font-semibold focus:ring-blue-200 focus:none focus:outline-none text-center h-12 rounded-xl text-base px-4 py-2 my-4 active:scale-98 ${
                            activeTab === 'buy' 
                                ? 'bg-greenPrimaryButtonBackground text-greenPrimaryButtonText' 
                                : 'bg-redPrimaryButtonBackground text-redPrimaryButtonText'
                        }`}
                        onClick={handlePlaceOrder}
                        disabled={!price || !quantity || Number(price) <= 0 || Number(quantity) <= 0 || loading}
                    >
                        {loading ? 'Loading...' : `${activeTab === 'buy' ? 'Buy' : 'Sell'} ${baseAsset}`}
                    </button>
                    <div className="flex justify-between flex-row mt-1">
                        <div className="flex flex-row gap-2">
                            <div className="flex items-center">
                                <input className="form-checkbox rounded border border-solid border-baseBorderMed bg-base-950 font-light text-transparent shadow-none shadow-transparent outline-none ring-0 ring-transparent checked:border-baseBorderMed checked:bg-base-900 checked:hover:border-baseBorderMed focus:bg-base-900 focus:ring-0 focus:ring-offset-0 focus:checked:border-baseBorderMed cursor-pointer h-5 w-5" id="postOnly" type="checkbox" data-rac="" />
                                <label className="ml-2 text-xs">Post Only</label>
                            </div>
                            <div className="flex items-center">
                                <input className="form-checkbox rounded border border-solid border-baseBorderMed bg-base-950 font-light text-transparent shadow-none shadow-transparent outline-none ring-0 ring-transparent checked:border-baseBorderMed checked:bg-base-900 checked:hover:border-baseBorderMed focus:bg-base-900 focus:ring-0 focus:ring-offset-0 focus:checked:border-baseBorderMed cursor-pointer h-5 w-5" id="ioc" type="checkbox" data-rac="" />
                                <label className="ml-2 text-xs">IOC</label>
                            </div>
                        </div>
                </div>
            </div>
        </div>
    </div>
</div>
}

function LimitButton({ type, setType }: { type: string, setType: any }) {
    return <div className="flex flex-col cursor-pointer justify-center py-2" onClick={() => setType('limit')}>
    <div className={`text-sm font-medium py-1 border-b-2 ${type === 'limit' ? "border-accentBlue text-baseTextHighEmphasis" : "border-transparent text-baseTextMedEmphasis hover:border-baseTextHighEmphasis hover:text-baseTextHighEmphasis"}`}>
        Limit
    </div>
</div>
}

function MarketButton({ type, setType }: { type: string, setType: any }) {
    return  <div className="flex flex-col cursor-pointer justify-center py-2" onClick={() => setType('market')}>
    <div className={`text-sm font-medium py-1 border-b-2 ${type === 'market' ? "border-accentBlue text-baseTextHighEmphasis" : "border-b-2 border-transparent text-baseTextMedEmphasis hover:border-baseTextHighEmphasis hover:text-baseTextHighEmphasis"} `}>
        Market
    </div>
    </div>
}

function BuyButton({ activeTab, setActiveTab }: { activeTab: string, setActiveTab: any }) {
    return <div className={`flex flex-col mb-[-2px] flex-1 cursor-pointer justify-center border-b-2 p-4 ${activeTab === 'buy' ? 'border-b-greenBorder bg-greenBackgroundTransparent' : 'border-b-baseBorderMed hover:border-b-baseBorderFocus'}`} onClick={() => setActiveTab('buy')}>
        <p className="text-center text-sm font-semibold text-greenText">
            Buy
        </p>
    </div>
}

function SellButton({ activeTab, setActiveTab }: { activeTab: string, setActiveTab: any }) {
    return <div className={`flex flex-col mb-[-2px] flex-1 cursor-pointer justify-center border-b-2 p-4 ${activeTab === 'sell' ? 'border-b-redBorder bg-redBackgroundTransparent' : 'border-b-baseBorderMed hover:border-b-baseBorderFocus'}`} onClick={() => setActiveTab('sell')}>
        <p className="text-center text-sm font-semibold text-redText">
            Sell
        </p>
    </div>
}