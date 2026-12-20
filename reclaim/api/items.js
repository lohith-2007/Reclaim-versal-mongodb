// PUBLIC api. Never returns the hidden detail, handover code, finder roll no.,
// claim details or lost-report contact info. Those live only behind /api/coord.
import { randomUUID, randomBytes } from 'node:crypto';
import { getDb, CATEGORIES, clip, readBody } from '../lib/db.js';

const PUBLIC = {
  projection: {
    _id: 0, id: 1, type: 1, status: 1, title: 1, category: 1,
    place: 1, desc: 1, photo: 1, shelf: 1, createdAt: 1, name: 1,
  },
};

const validPhoto = (p) =>
  typeof p === 'string' && p.startsWith('data:image/jpeg;base64,') && p.length < 150000;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const col = (await getDb()).collection('items');

    if (req.method === 'GET') {
      const [items, reported] = await Promise.all([
        col
          .find(
            {
              $or: [
                { type: 'found', status: { $in: ['received', 'claimed', 'returned'] } },
                { type: 'lost', status: 'open' },
              ],
            },
            PUBLIC
          )
          .sort({ createdAt: -1 })
          .limit(300)
          .toArray(),
        col.countDocuments({ type: 'found', status: 'reported' }),
      ]);
      return res.status(200).json({ items, counts: { reported } });
    }

    if (req.method === 'POST') {
      const b = readBody(req);
      const now = Date.now();

      if (b.action === 'resolve') {
        const r = await col.updateOne(
          { id: clip(b.id, 64), type: 'lost', editKey: clip(b.editKey, 64) },
          { $set: { status: 'resolved' } }
        );
        if (!r.matchedCount) return res.status(404).json({ error: 'Report not found' });
        return res.status(200).json({ ok: true });
      }

      const category = CATEGORIES.includes(b.category) ? b.category : 'Other';
      const title = clip(b.title, 80);
      if (!title) return res.status(400).json({ error: 'Item name is required' });

      if (b.type === 'found') {
        const place = clip(b.place, 80);
        const finderName = clip(b.finderName, 60);
        const finderRoll = clip(b.finderRoll, 30);
        if (!place || !finderName || !finderRoll) {
          return res.status(400).json({ error: 'Place, name and roll no. are required' });
        }
        let code;
        for (let i = 0; i < 8; i++) {
          code = 'FND-' + (1000 + Math.floor(Math.random() * 9000));
          if (!(await col.findOne({ code, status: 'reported' }, { projection: { _id: 1 } }))) break;
        }
        const doc = {
          id: randomUUID(), type: 'found', status: 'reported', title, category, place,
          desc: clip(b.desc, 300), secret: clip(b.secret, 200),
          photo: validPhoto(b.photo) ? b.photo : '',
          finderName, finderRoll, code, shelf: '', createdAt: now,
          log: [{ t: now, m: 'Reported by finder' }],
        };
        await col.insertOne(doc);
        return res.status(201).json({ id: doc.id, code });
      }

      if (b.type === 'lost') {
        const name = clip(b.name, 60);
        const roll = clip(b.roll, 30);
        if (!name || !roll) return res.status(400).json({ error: 'Name and roll no. are required' });
        const doc = {
          id: randomUUID(), type: 'lost', status: 'open', title, category,
          place: clip(b.place, 80) || 'Not sure', desc: clip(b.desc, 300),
          name, roll, contact: clip(b.contact, 80),
          editKey: randomBytes(16).toString('hex'), createdAt: now,
        };
        await col.insertOne(doc);
        return res.status(201).json({ id: doc.id, editKey: doc.editKey });
      }

      return res.status(400).json({ error: 'Unknown type' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}
