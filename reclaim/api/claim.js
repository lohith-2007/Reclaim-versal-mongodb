// A claimant sends proof. The coordinator decides in /api/coord.
import { getDb, clip, readBody } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const b = readBody(req);
    const id = clip(b.id, 64);
    const claim = {
      name: clip(b.name, 60),
      roll: clip(b.roll, 30),
      contact: clip(b.contact, 80),
      proof: clip(b.proof, 400),
      at: Date.now(),
    };
    if (!id || !claim.name || !claim.roll || !claim.proof) {
      return res.status(400).json({ error: 'Proof, name and roll no. are required' });
    }
    const col = (await getDb()).collection('items');
    const r = await col.updateOne(
      { id, type: 'found', status: 'received' },
      { $set: { status: 'claimed', claim }, $push: { log: { t: claim.at, m: 'Claim by ' + claim.name } } }
    );
    if (!r.matchedCount) {
      return res.status(409).json({ error: 'This item is no longer available to claim' });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }
}
