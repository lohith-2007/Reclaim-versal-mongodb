import { MongoClient } from 'mongodb';

// One connection is reused between calls on the same serverless instance.
let clientPromise;

export function getDb() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  if (!clientPromise) {
    clientPromise = new MongoClient(process.env.MONGODB_URI).connect();
  }
  return clientPromise.then((c) => c.db(process.env.MONGODB_DB || 'reclaim'));
}

export const CATEGORIES = [
  'ID / Cards',
  'Phone / Electronics',
  'Books / Stationery',
  'Bag / Wallet',
  'Keys',
  'Clothing / Accessories',
  'Bottle / Lunch box',
  'Other',
];

export const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export function readBody(req) {
  try {
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return {};
  }
}
