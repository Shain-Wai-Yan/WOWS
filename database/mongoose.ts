import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;

declare global {
    var mongooseCache: {
        conn: typeof mongoose | null;
        promise: Promise<typeof mongoose> | null;
    }
}

let cached = global.mongooseCache;

if(!cached) {
    cached = global.mongooseCache = { conn: null, promise: null };
}

export const connectToDatabase = async () => {
    const uri = process.env.MONGODB_URI ?? MONGODB_URI;
    // During build time, MongoDB connection might not be available
    // This is okay as auth pages are dynamic
    if(!uri) {
        console.warn('MONGODB_URI is not set - database connection will be unavailable');
        throw new Error('MONGODB_URI must be set');
    }

    if(cached.conn) return cached.conn;

    if(!cached.promise) {
        cached.promise = mongoose.connect(uri, {
            bufferCommands: false,
            // 10 s gives Atlas M0 time to wake from its idle sleep.
            // The previous 5 s was set for build-time fail-fast and is too
            // tight for production cold-start round trips to Atlas free tier.
            serverSelectionTimeoutMS: 10_000,
            // Cap the connection pool so many concurrent Vercel Lambda
            // cold-starts don’t exhaust Atlas M0’s 500-connection limit.
            maxPoolSize: 10,
        });
    }

    try {
        cached.conn = await cached.promise;
        // Suppress in production — each Vercel Lambda logs this on its own
        // cold start, which is noisy and looks like repeated reconnects in
        // log aggregators. Development keeps it for quick local feedback.
        if (process.env.NODE_ENV !== 'production') {
            console.log(`Connected to database ${cached.conn.connection.name || 'connected'}`);
        }
    } catch (err) {
        cached.promise = null;
        console.error('MongoDB connection error:', err);
        throw err;
    }

    return cached.conn;
}

/**
 * One-shot processes (backup jobs, CLI scripts) must explicitly close the
 * shared Mongoose connection. Otherwise Node keeps the socket alive after the
 * work completed and a scheduler eventually marks the run as timed out.
 */
export const disconnectFromDatabase = async (): Promise<void> => {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
    cached.conn = null;
    cached.promise = null;
}
