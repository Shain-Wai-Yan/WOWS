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
    // During build time, MongoDB connection might not be available
    // This is okay as auth pages are dynamic
    if(!MONGODB_URI) {
        console.warn('MONGODB_URI is not set - database connection will be unavailable');
        throw new Error('MONGODB_URI must be set');
    }

    if(cached.conn) return cached.conn;

    if(!cached.promise) {
        cached.promise = mongoose.connect(MONGODB_URI, { 
            bufferCommands: false,
            serverSelectionTimeoutMS: 5000, // Fail fast during build
        });
    }

    try {
        cached.conn = await cached.promise;
        console.log(`Connected to database ${process.env.NODE_ENV}`);
    } catch (err) {
        cached.promise = null;
        console.error('MongoDB connection error:', err);
        throw err;
    }

    return cached.conn;
}
