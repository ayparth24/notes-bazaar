# Notes Bazaar

Students apne notes upload karte hain, baaki log padhte hain, rate karte hain aur download karte hain.

Live app: **https://ayparth24.github.io/notes-bazaar/**

Ye ek asli login wala app hai, single HTML file nahi: accounts, password hashing,
database, file storage aur per-user permissions — sab server side.

---

## Abhi kya chalta hai

| Cheez | Status |
| --- | --- |
| Teen alag slots: Notes / Practice questions / Mind maps | Chal raha hai |
| Browse + search + class filter + sorting | Chal raha hai |
| Signup / login / logout, refresh ke baad bhi session | Chal raha hai |
| Upload (PDF, JPG, PNG, TXT, DOCX) — slot ke saath | Chal raha hai |
| Rating (1–5 star, ek user ek note ko ek baar) | Chal raha hai |
| Download + download count | Chal raha hai |
| Preview (PDF / image) | Chal raha hai |
| "Meri notes" + apni note delete | Chal raha hai |
| Ek account se doosre phone par notes dikhna | **Backend connect hone ke baad** |

App do modes me chalta hai:

- **Demo mode** (abhi live hai): koi backend nahi. Accounts aur notes usi browser ke
  `localStorage` me rehte hain. Isliye doosre device par login nahi hoga aur dost
  ek doosre ki notes nahi dekh payenge. Banner me saaf likha rehta hai.
- **Live mode**: Supabase (Postgres + Auth + Storage) connect hone par. Sab kuch
  asli server par, sab log ek hi bazaar me.

Live mode chalu karna 5 minute ka kaam hai — neeche dekho.

---

## Local chalana

Koi build step nahi hai. Bas ek static server:

```bash
git clone https://github.com/ayparth24/notes-bazaar.git
cd notes-bazaar
python3 -m http.server 8000
# http://localhost:8000
```

(`file://` se seedha kholne par module imports block ho jate hain, isliye server chahiye.)

---

## Live backend (Supabase)

Supabase free tier me Auth, Postgres aur file storage teenon milte hain, isliye
poora backend wahin hai. Frontend GitHub Pages par hi rehta hai.

**Ye project pehle se configured hai.** Live site ab demo mode me nahi chalti:

- Supabase project: `notes-bazaar`, region **South Asia (Mumbai)**, ref `myoxbtfyvbukhnfbgovg`
- Schema chala hua hai: tables, RLS policies, triggers aur `notes` storage bucket sab maujood
- Signup par **email confirmation off** hai (school project ke liye), isliye account bante hi login ho jata hai
- Site URL `https://ayparth24.github.io/notes-bazaar/` par set hai

Neeche ke steps sirf tab chahiye jab naya project banana ho.

1. **Project banao** — [supabase.com](https://supabase.com) par GitHub se sign in karo,
   "New project" → naam `notes-bazaar`, region `Mumbai (ap-south-1)`, database password
   kahin save karo. Project banne me ~2 minute lagte hain.
2. **Schema chalao** — dashboard me **SQL Editor → New query**, [`schema.sql`](schema.sql)
   ka poora content paste karke **Run**. Ye tables, RLS policies, triggers aur
   `notes` storage bucket bana deta hai.
3. **Keys copy karo** — **Project Settings → API**: `Project URL` aur `anon public` key.
4. **Config me daalo** — [`config.js`](config.js):

   ```js
   export const SUPABASE_URL = 'https://xxxxxxxx.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
   ```

   `anon` key public hone ke liye hi banti hai — usme sirf wahi kaam kar sakta hai
   jo RLS policies allow karti hain. `service_role` key kabhi client me mat daalna.
5. **Commit karo** — GitHub Pages 1 minute me naya version serve karega. Banner gayab
   ho jayega, matlab live mode.

**Email confirmation**: default me Supabase signup ke baad email confirm maangta hai.
Testing ke liye **Authentication → Sign In / Providers → Email → "Confirm email" off**
kar sakte ho; public app ke liye on hi rakho.

---

## Structure

```
index.html          app shell
styles.css          saara CSS
app.js              router + saare screens (browse, note, upload, mine, auth)
config.js           backend keys (khaali = demo mode)
helpers.js          escaping, formatting, constants
store-demo.js       demo backend (localStorage) — sirf demo ke liye
store-supabase.js   asli backend client
demo-seed.js        demo mode ke sample notes + chhota PDF generator
schema.sql          database, RLS policies, triggers, storage bucket
```

Dono stores ek hi interface dete hain (`signIn`, `listNotes`, `uploadNote`, `rate`,
`download`, …), isliye UI ko farak nahi padta ki backend kaun sa hai.

---

## Bundled official material

`content/` folder me ready-made chapter material hai (Class 10 Science aur Mathematics:
notes, mind maps, practice sets), aur `content/index.json` uska manifest hai.

- Ye files repo me hain, kisi server par nahi — isliye GitHub Pages par turant chalti hain,
  backend connect hone se pehle bhi.
- App inhe read-only dikhata hai: koi delete ya rate nahi kar sakta, sirf padh aur download.
- Naya material add karna ho to PDF `content/` me daalo aur `index.json` me ek entry likho
  (`file`, `title`, `subject`, `classLevel`, `kind`, `chapter`, `description`).
  `kind` teen me se ek: `notes`, `mindmap`, `questions`.

---

## Database aur security

`notes` aur `ratings` do tables hain, plus `profiles` (naam ke liye). Har note ka
`kind` hota hai: `notes`, `questions` ya `mindmap` — isi se browse ke teen slots bante hain,
aur check constraint database me hi galat value rok deta hai.

Security browser me nahi, database me hai:

- **Row Level Security** har table par on hai. Padhna sabke liye, likhna sirf login
  wale user ke liye, aur apni row par hi.
- **Ek user, ek note, ek rating** — `ratings` ka primary key `(note_id, user_id)` hai,
  isliye duplicate rating database hi rok deta hai.
- **Apni note rate nahi kar sakte** — trigger check karta hai.
- **Uploader ka naam client se nahi aata** — `prepare_note` trigger `auth.users` se
  khud bharta hai, isliye koi doosre ka naam use nahi kar sakta.
- **File path** `<user_id>/<random>.<ext>` hona zaroori hai, aur storage policy bhi
  wahi check karti hai — koi doosre ki folder me upload nahi kar sakta.
- **Download aur rating counters** client nahi badal sakta: `update` sirf title,
  subject, class aur description columns par granted hai; counters trigger aur
  `increment_download()` function se badhte hain.
- **File limits**: 20 MB, sirf PDF/PNG/JPG/TXT/DOCX — bucket level par bhi enforced.
- UI me har user-generated string `esc()` se guzarti hai (XSS se bachne ke liye).
- **SQL injection**: client kabhi SQL nahi likhta. Sab kuch supabase-js se jaata hai, jo
  PostgREST ko parameterised request bhejta hai (values query string me nahi, proper
  filters/RPC arguments me). `schema.sql` me koi dynamic SQL (`execute ... ||`) nahi hai,
  sab fixed statements aur parameters hain. Login Supabase Auth (GoTrue) handle karta hai.
  Search box se filter grammar ke characters (comma, brackets, %, *, quotes, backtick,
  semicolon, colon) hata diye jaate hain, taaki koi `or=` filter me apna expression na ghusa sake.
  Test: `' OR 1=1 --`, `admin'--`, `" OR ""="` login aur upload dono me daal ke dekha —
  koi bypass nahi, sirf normal validation error.

### Admin account

Admin ek **alag account** hai, kisi user row par flag nahi:

- `public.admins` table — apni `id`, apna `user_id`, `role`. Is table par koi RLS policy
  nahi hai, matlab koi client (admin ho ya na ho) isse padh ya likh nahi sakta.
- Admin banane ka ek hi raasta: SQL editor me
  `insert into public.admins (user_id, role) select id, 'owner' from auth.users where email = '<admin ka email>';`
- Admin ko extra power sirf RLS policy se milti hai (`admins can delete any note`), aur
  har delete `admin_actions` me log hota hai. Browser me button chhupana sirf UI hai —
  asli check database me hota hai.

Demo mode me passwords PBKDF2-SHA256 (120k iterations) se hash hote hain, par wo
security sirf dikhawa hai — data user ke apne browser me hai. Isliye demo mode
sirf preview ke liye hai.

---

## Abhi nahi hai (aage ka kaam)

- Comments / questions per note
- Report / moderation queue (abhi koi bhi kuch bhi upload kar sakta hai)
- College/branch ke hisaab se filtering
- Profile page (apni saari notes ek jagah, naam badalna)
- Rate limiting (ek user bahut saari uploads na kar de)

---

## License

MIT — [`LICENSE`](LICENSE).

**Admin account.** Admin ek alag account hai, kisi normal user par flag nahi. Jo account
admin banana hai us se pehle app par sign up karo, phir SQL editor me:

```sql
insert into public.admins (user_id, role, note)
select id, 'owner', 'main admin' from auth.users where email = '<admin ka email>';
```

Ab us account se login karne par "Admin" tab dikhega. Is project me admin account
`livee072+notesbazaar@gmail.com` hai (role `owner`).
