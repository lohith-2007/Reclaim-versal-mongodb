# ReClaim: college lost and found

Finder reports an item, hands it to the coordinator with a handover code, the owner claims it
with proof, and the coordinator verifies the proof before returning it.

```
public/index.html   the app (plain HTML, CSS, JavaScript)
api/items.js        public: list items, report found / lost, close a lost report
api/claim.js        public: send a claim with proof
api/coord.js        coordinator only (PIN): receive, approve, reject, seed, clear
lib/db.js           MongoDB connection and small helpers
```

The browser never talks to MongoDB. It calls `/api/...` on Vercel, and only those functions
hold `MONGODB_URI`. The hidden detail, handover code, finder roll no., claim proof and lost-report
contact are returned **only** by `/api/coord`, which needs the `x-coord-pin` header.

## Deploy (all of this works from a phone browser)

1. **MongoDB Atlas**: create a free cluster. Database Access: add a user with a password.
   Network Access: allow `0.0.0.0/0` (Vercel has no fixed IP). Connect > Drivers: copy the
   connection string and put your password in it.
2. **GitHub**: create a repo and upload every file in this folder (Add file > Upload files).
3. **Vercel**: sign in with GitHub, Add New > Project, pick the repo, then add Environment Variables:

   | name | value |
   |------|-------|
   | `MONGODB_URI` | the Atlas connection string |
   | `MONGODB_DB` | `reclaim` |
   | `COORD_PIN` | a long PIN only the coordinator knows |

   Press Deploy. Every later push to GitHub redeploys by itself.
4. Open the Vercel link, go to Coordinator, enter `COORD_PIN`, tap **Load sample data** to try it,
   and **Clear all data** before real use.

## Known limits (say these honestly in the pitch)

- Students do not log in yet. Anyone with the link can report or claim; the coordinator is the check.
- One shared coordinator PIN, no per-person accounts. PIN guesses are slowed by 0.6 s, not rate limited.
- The app refreshes every 6 seconds. It is not push-live and sends no alerts.
- Photos are stored as small JPEGs inside the database. Move them to Cloudinary or Vercel Blob for real use.
- Matching is by category and keywords, not by photo.

## Next steps

College email sign-in (for example NextAuth with a domain check), per-coordinator accounts,
rate limiting, email or WhatsApp alerts on a match, QR posters that open the app.
