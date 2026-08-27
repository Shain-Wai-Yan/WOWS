import { MongoClient } from "mongodb";

async function run() {
  const m = new MongoClient("mongodb://localhost:27017");
  await m.connect();
  const db = m.db("stocktracker");
  const pt = await db.collection("papertrading").findOne({});
  console.log("equity curve length:", pt?.equityCurve?.length);
  console.log("sample point:", pt?.equityCurve?.[0]);
  await m.close();
}
run();
