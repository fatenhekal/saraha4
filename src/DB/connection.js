import mongoose from 'mongoose';
import { DB_URI } from '../config/config.service.js';
import { client, isUsingMemoryCache } from "./redis.connection.js";

const connectDB = async () => {
  try {
await mongoose.connect(DB_URI);
        console.log("DB connected");
        await Promise.all(
            Object.values(mongoose.models).map((model) => model.createIndexes())
        );
        await client.connect();
        console.log(
            isUsingMemoryCache
                ? "In-memory cache connected (development only)"
                : "redis connected"
        );
    } catch (e) {
        console.log(e.message);
        process.exit(1);
    }
};

export default connectDB;