// COORDINATOR api. Every call needs the header  x-coord-pin  matching COORD_PIN.
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { getDb, clip, readBody } from '../lib/db.js';

const digest = (s) => createHash('sha256').update(String(s)).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function authed(req) {
  const pin = process.env.COORD_PIN;
  if (!pin) return false;
  return timingSafeEqual(digest(req.headers['x-coord-pin'] || ''), digest(pin));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authed(req)) {
    await sleep(600); // slows down PIN guessing
    return res.status(401).json({ error: 'Wrong PIN' });
  }
  try {
    const col = (await getDb()).collection('items');

    if (req.method === 'GET') {
      const items = await col
        .find({ type: 'found' }, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .limit(500)
        .toArray();
      return res.status(200).json({ items });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const b = readBody(req);
    const id = clip(b.id, 64);
    const now = Date.now();
    const log = (m) => ({ $push: { log: { t: now, m } } });

    if (b.action === 'receive') {
      const shelf = clip(b.shelf, 30);
      if (!shelf) return res.status(400).json({ error: 'Shelf location is required' });
      const r = await col.updateOne(
        { id, type: 'found', status: 'reported' },
        { $set: { status: 'received', shelf }, ...log('Received at desk') }
      );
      return r.matchedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
    }

    if (b.action === 'approve') {
      const doc = await col.findOne({ id, type: 'found', status: 'claimed' });
      if (!doc) return res.status(404).json({ error: 'Not found' });
      await col.updateOne({ id }, { $set: { status: 'returned' }, ...log('Handed to ' + doc.claim.name) });
      return res.json({ ok: true });
    }

    if (b.action === 'reject') {
      const r = await col.updateOne(
        { id, type: 'found', status: 'claimed' },
        { $set: { status: 'received' }, $unset: { claim: '' }, ...log('Claim rejected') }
      );
      return r.matchedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found' });
    }

    if (b.action === 'seed') {
      const mk = (title, category, place, secret, status, shelf, mins) => ({
        id: randomUUID(), type: 'found', status, title, category, place,
        desc: 'Sample item', secret, photo: '', finderName: 'Sample finder',
        finderRoll: '000xx000', code: 'FND-' + (1000 + Math.floor(Math.random() * 9000)),
        shelf, createdAt: now - mins * 60000, log: [],
      });
      await col.insertMany([
        mk('Black leather wallet', 'Bag / Wallet', 'Library', 'Bus pass and a 500 rupee note inside', 'received', 'A-1', 120),
        mk('Blue earbuds case', 'Phone / Electronics', 'Canteen', 'Cat sticker on the lid', 'received', 'A-2', 300),
        mk('College ID card', 'ID / Cards', 'Bus stand', 'Name starts with K', 'received', 'B-1', 1500),
        mk('Steel water bottle', 'Bottle / Lunch box', 'IT Lab 2', 'Dent near the bottom', 'reported', '', 20),
      ]);
      return res.json({ ok: true });
    }

    if (b.action === 'clear') {
      await col.deleteMany({});
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}
