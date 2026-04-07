import { RedisClientType, createClient } from "redis";
import { UserManager } from "./UserManager";
import { WebSocket } from "ws";

export class SubscriptionManager {
    private static instance: SubscriptionManager;
    private subscriptions: Map<string, string[]> = new Map();
    private reverseSubscriptions: Map<string, string[]> = new Map();
    private redisClient: RedisClientType;
    private upstream?: WebSocket;
    private upstreamReady: boolean = false;
    private upstreamUrl: string = "wss://ws.backpack.exchange/";
    private upstreamDesiredSubs: Set<string> = new Set();

    private constructor() {
        const defaultUrl = process.env.NODE_ENV === 'production' ? 'redis://redis:6379' : 'redis://localhost:6379';
        const redisUrl = process.env.REDIS_URL || defaultUrl;
        this.redisClient = createClient({ url: redisUrl });
        this.redisClient.connect().then(() => {
            console.log("Connected to Redis");
        }).catch((error) => {
            console.error("Failed to connect to Redis:", error);
        });
        this.connectUpstream();
    }

    public static getInstance() {
        if (!this.instance)  {
            this.instance = new SubscriptionManager();
        }
        return this.instance;
    }

    public subscribe(userId: string, subscription: string) {
        if (this.subscriptions.get(userId)?.includes(subscription)) {
            return
        }

        this.subscriptions.set(userId, (this.subscriptions.get(userId) || []).concat(subscription));
        this.reverseSubscriptions.set(subscription, (this.reverseSubscriptions.get(subscription) || []).concat(userId));
        if (this.reverseSubscriptions.get(subscription)?.length === 1) {
            // Subscribe to local bus if we have a Redis producer for this channel
            try {
                this.redisClient.subscribe(subscription, this.redisCallbackHandler);
            } catch {}
            // For upstream market data, mirror subscription when first local subscriber appears
            if (this.isUpstreamMarketChannel(subscription)) {
                this.subscribeUpstream(subscription);
            }
        }
    }

    private redisCallbackHandler = (message: string, channel: string) => {
        const parsedMessage = JSON.parse(message);
        this.reverseSubscriptions.get(channel)?.forEach(s => UserManager.getInstance().getUser(s)?.emit(parsedMessage));
    }

    public unsubscribe(userId: string, subscription: string) {
        const subscriptions = this.subscriptions.get(userId);
        if (subscriptions) {
            this.subscriptions.set(userId, subscriptions.filter(s => s !== subscription));
        }
        const reverseSubscriptions = this.reverseSubscriptions.get(subscription);
        if (reverseSubscriptions) {
            this.reverseSubscriptions.set(subscription, reverseSubscriptions.filter(s => s !== userId));
            if (this.reverseSubscriptions.get(subscription)?.length === 0) {
                this.reverseSubscriptions.delete(subscription);
                try {
                    this.redisClient.unsubscribe(subscription);
                } catch {}
                if (this.isUpstreamMarketChannel(subscription)) {
                    this.unsubscribeUpstream(subscription);
                }
            }
        }
    }

    public userLeft(userId: string) {
        console.log("user left " + userId);
        this.subscriptions.get(userId)?.forEach(s => this.unsubscribe(userId, s));
    }
    
    getSubscriptions(userId: string) {
        return this.subscriptions.get(userId) || [];
    }

    // Upstream wiring
    private connectUpstream() {
        try {
            console.log("Connecting to upstream WebSocket:", this.upstreamUrl);
            this.upstream = new WebSocket(this.upstreamUrl);

            this.upstream.on("open", () => {
                console.log("Connected to upstream WebSocket");
                this.upstreamReady = true;
                // Resubscribe desired topics
                this.upstreamDesiredSubs.forEach((sub) => this.sendUpstreamSubscribe(sub));
            });

            this.upstream.on("message", (raw: Buffer) => {
                try {
                    const text = raw.toString();
                    const parsed = JSON.parse(text);
                    // Try to infer the channel key used for routing
                    const stream: string | undefined = parsed.stream || parsed.topic || parsed.channel || parsed.s || parsed.symbol;
                    if (stream) {
                        const channel = this.normalizeIncomingStream(stream, parsed);
                        this.reverseSubscriptions.get(channel)?.forEach((userId) => {
                            UserManager.getInstance().getUser(userId)?.emit(parsed);
                        });
                    }
                } catch (e) {
                    // Ignore malformed messages
                }
            });

            const scheduleReconnect = () => {
                console.log("Upstream WebSocket disconnected, reconnecting in 1 second...");
                this.upstreamReady = false;
                setTimeout(() => this.connectUpstream(), 1000);
            };

            this.upstream.on("close", (code, reason) => {
                console.log("Upstream WebSocket closed:", code, reason.toString());
                scheduleReconnect();
            });
            this.upstream.on("error", (error) => {
                console.error("Upstream WebSocket error:", error);
                scheduleReconnect();
            });
        } catch (error) {
            console.error("Failed to create upstream WebSocket:", error);
            setTimeout(() => this.connectUpstream(), 1000);
        }
    }

    private isUpstreamMarketChannel(subscription: string) {
        // We proxy channels like "bookTicker.SYMBOL" and potentially others later
        return subscription.startsWith("bookTicker.");
    }

    private subscribeUpstream(subscription: string) {
        this.upstreamDesiredSubs.add(subscription);
        if (this.upstreamReady) {
            this.sendUpstreamSubscribe(subscription);
        }
    }

    private unsubscribeUpstream(subscription: string) {
        this.upstreamDesiredSubs.delete(subscription);
        if (this.upstreamReady) {
            this.sendUpstreamUnsubscribe(subscription);
        }
    }

    private sendUpstreamSubscribe(subscription: string) {
        this.upstream?.send(JSON.stringify({ id: Date.now(), method: "SUBSCRIBE", params: [subscription] }));
    }

    private sendUpstreamUnsubscribe(subscription: string) {
        this.upstream?.send(JSON.stringify({ id: Date.now(), method: "UNSUBSCRIBE", params: [subscription] }));
    }

    private normalizeIncomingStream(streamOrSymbol: string, payload: any): string {
        // If upstream sends just the symbol like "SOL_USDC" along with a data type, build our channel key
        if (streamOrSymbol.includes(".")) {
            return streamOrSymbol;
        }
        if (payload && (payload.type === "bookTicker" || payload.data?.e === "bookTicker")) {
            return `bookTicker.${streamOrSymbol}`;
        }
        // Fallback to bookTicker stream convention
        return `bookTicker.${streamOrSymbol}`;
    }
}