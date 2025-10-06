import { describe, expect, it, vi } from "vitest";
import { Engine } from "../trade/Engine";
import { RedisManager } from "../RedisManager";
import { CREATE_ORDER, GET_BALANCE } from "../types/fromApi";

vi.mock("../RedisManager", () => ({
    RedisManager: {
      getInstance: () => ({
        publishMessage: vi.fn(),
        sendToApi: vi.fn(),
        pushMessage: vi.fn()
      })
    }
}));


describe("Engine", () => {
    //TODO: How to test the singleton class RedisManager directly?
    it("Publishes Trade updates", () => {
        const engine = new Engine();
        const publishSpy = vi.spyOn(engine, "publishWsTrades");
        engine.process({
            message: {
                type: CREATE_ORDER,
                data: {
                    market: "TATA_INR",
                    price: "1000",
                    quantity: "1",
                    side: "buy",
                    userId: "1"
                }
            },
            clientId: "1"
        });

        engine.process({
            message: {
                type: CREATE_ORDER,
                data: {
                    market: "TATA_INR",
                    price: "1001",
                    quantity: "1",
                    side: "sell",
                    userId: "2"
                }
            },
            clientId: "1"
        });
        
        expect(publishSpy).toHaveBeenCalledTimes(2);

    });

    it("Should have hardcoded quantities of 100 for each coin", () => {
        const engine = new Engine();
        const userBalance = engine.getUserBalance("1");
        
        expect(userBalance).toBeDefined();
        expect(userBalance?.["SOL"].available).toBe(100);
        expect(userBalance?.["BTC"].available).toBe(100);
        expect(userBalance?.["ETH"].available).toBe(100);
        expect(userBalance?.["USDC"].available).toBe(100);
        expect(userBalance?.["TATA"].available).toBe(100);
        expect(userBalance?.["INR"].available).toBe(100);
    });

    it("Should update balances correctly when buying", () => {
        const engine = new Engine();
        
        // User 1 buys 1 SOL with USDC at price 1 (costs 1 USDC)
        engine.process({
            message: {
                type: CREATE_ORDER,
                data: {
                    market: "SOL_USDC",
                    price: "1",
                    quantity: "1",
                    side: "buy",
                    userId: "1"
                }
            },
            clientId: "1"
        });

        // User 2 sells 1 SOL for USDC at price 1
        engine.process({
            message: {
                type: CREATE_ORDER,
                data: {
                    market: "SOL_USDC",
                    price: "1",
                    quantity: "1",
                    side: "sell",
                    userId: "2"
                }
            },
            clientId: "2"
        });

        const user1Balance = engine.getUserBalance("1");
        const user2Balance = engine.getUserBalance("2");
        
        // User 1 should have 1 more SOL and 1 less USDC
        expect(user1Balance?.["SOL"].available).toBe(101); // 100 + 1
        expect(user1Balance?.["USDC"].available).toBe(99); // 100 - 1
        
        // User 2 should have 1 less SOL and 1 more USDC
        expect(user2Balance?.["SOL"].available).toBe(99); // 100 - 1
        expect(user2Balance?.["USDC"].available).toBe(101); // 100 + 1
    });
});