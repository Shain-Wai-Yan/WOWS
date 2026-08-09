import { connectToDatabase } from "../database/mongoose";

connectToDatabase()
    .then(() => {
        console.log("Database connection succeeded");
        process.exitCode = 0;
    })
    .catch((error) => {
        console.error("Database connection failed:", error);
        process.exitCode = 1;
    });
