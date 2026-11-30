import { createClient } from "redis";
import configService from "../config/config.service.js";

const nodeEnvironment = process.env.NODE_ENV || "development";
export const isUsingMemoryCache =
    nodeEnvironment === "development" && !configService.REDIS_URI;

const createMemoryCache = () => {
    const entries = new Map();

    const getEntry = (key) => {
        const entry = entries.get(key);

        if (entry?.expiresAt !== null && entry?.expiresAt <= Date.now()) {
            entries.delete(key);
            return undefined;
        }

        return entry;
    };

    return {
        async connect() {
            console.warn("REDIS_URI is not configured; using in-memory cache for development only.");
        },
        async set(key, value, options) {
            entries.set(key, {
                value,
                expiresAt: options?.EX ? Date.now() + options.EX * 1000 : null,
            });
            return "OK";
        },
        async get(key) {
            return getEntry(key)?.value ?? null;
        },
        async ttl(key) {
            const entry = getEntry(key);
            if (!entry) return -2;
            if (entry.expiresAt === null) return -1;
            return Math.floor((entry.expiresAt - Date.now()) / 1000);
        },
        async expire(key, seconds) {
            const entry = getEntry(key);
            if (!entry) return 0;
            entry.expiresAt = Date.now() + seconds * 1000;
            return 1;
        },
        async exists(key) {
            return getEntry(key) ? 1 : 0;
        },
        async keys(pattern) {
            const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : null;
            return [...entries.keys()].filter((key) => {
                if (!getEntry(key)) return false;
                return prefix === null ? key === pattern : key.startsWith(prefix);
            });
        },
        async del(keys) {
            const keysToDelete = Array.isArray(keys) ? keys : [keys];
            return keysToDelete.reduce((count, key) => count + Number(entries.delete(key)), 0);
        },
        async incrBy(key, increment) {
            const entry = getEntry(key);
            const currentValue = entry ? Number(entry.value) : 0;

            if (!Number.isSafeInteger(currentValue) || !Number.isSafeInteger(increment)) {
                throw new Error("Cache value and increment must be safe integers");
            }

            const nextValue = currentValue + increment;
            if (!Number.isSafeInteger(nextValue)) {
                throw new Error("Cache increment exceeds the safe integer range");
            }

            entries.set(key, {
                value: String(nextValue),
                expiresAt: entry?.expiresAt ?? null,
            });
            return nextValue;
        },
    };
};

export const client = isUsingMemoryCache
    ? createMemoryCache()
    : createClient({ url: configService.REDIS_URI });

if (!isUsingMemoryCache) {
    client.on("error", (err) => {
        console.log("Redis Client Error", err);
    });
}