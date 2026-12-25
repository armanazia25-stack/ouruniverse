# Our Universe

Екі адамға арналған 3D әлем. Жоспар бойынша 1-кезең дайын: кіру, PIN, қонақ режимі, өңдеу режимі, басқару бөлмесі, база мен файл қоймасының негізі.

## Құрылымы

| Папка | Не бар |
| --- | --- |
| `src/world` | 3D әлем: үй, колидор, кинотеатр, армандар бөлмесі, кабинет, лифт, әр жылдың музейі, кейіпкерлер, камера, жүру |
| `src/ui` | Кіру беті, жоғарғы жолақ, бөлмелер тізімі, басқару кабинеті, армандар, джойстик |
| `src/i18n.ts`, `src/music.ts` | Үш тіл; браузердің өзі ойнайтын музыка |
| `public/world` | Модельдер мен текстуралар, авторлары `CREDITS.txt` ішінде |
| `server` | Барлық ереже осында: кім не көреді, не өзгертеді |
| `api/index.ts` | Vercel-ге кіретін жалғыз есік, `server/app.ts` шақырады |
| `supabase/migrations` | База кестелері |
| `tests` | Серверді нақты Postgres пен S3-ке қарсы тексеретін тесттер |

Браузер базаға тікелей қосылмайды. Барлық кестеде RLS қосулы, рұқсат тек серверлік кілтте.

## Vercel баптаулары

`.env.example` ішіндегі атауларды Vercel → Settings → Environment Variables бөліміне енгіз. Кілттерді репоға да, чатқа да жазба.

R2 қоймасына (`R2_BUCKET`) CORS керек, әйтпесе браузер файл жүктей алмайды:

```json
[{ "AllowedOrigins": ["https://САЙТ-МЕКЕНЖАЙЫ"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```

## Компьютерде іске қосу және тексеру

```sh
npm install
export PG_BIN=/usr/lib/postgresql/16/bin POSTGREST=/path/to/postgrest MOTO=/path/to/moto_server
tests/stack.sh start   # жергілікті база мен қойма
npm test               # тесттер бос базаны күтеді, қайталау үшін stack.sh start
npx tsx tests/local.ts # сайт: http://localhost:5173, паролі main-password, өңдеу edit-password
tests/stack.sh stop
```

Бөлме өзгерсе, оның шағылысын (`*_env.webp`) қайта түсіру керек: жергілікті сайтта `tests/capture.ts` ішіндегі `capture('home')` алты жақты суретті қайтарады.
