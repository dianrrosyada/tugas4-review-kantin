import 'dotenv/config';
import express, { type Application, type Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { sql } from 'drizzle-orm';
import { getDb } from './db/index.ts';
import { authRouter } from './routes/authRouter.ts';
import { userRouter } from './routes/userRouter.ts';
import { stallRouter } from './routes/stallRouter.ts';
import { menuItemRouter } from './routes/menuItemRouter.ts';
import { reviewRouter } from './routes/reviewRouter.ts';
import { likeRouter } from './routes/likeRouter.ts';
import { flagRouter } from './routes/flagRouter.ts';
import { auditLogRouter } from './routes/auditLogRouter.ts';
import { orderRouter } from './routes/orderRouter.ts';
import { notFoundHandler } from './middlewares/notFound.ts';
import { errorHandler } from './middlewares/errorHandler.ts';
import { corsMiddleware } from './middlewares/cors.ts';
import { openapiSpec } from './docs/openapi.ts';
import { getJwtSecret } from './services/tokenService.ts';

// Gagal-cepat: server menolak start kalau JWT_SECRET belum diisi di .env.
getJwtSecret();

const app: Application = express();
const PORT: number = Number(process.env.PORT ?? 3000);

// CORS harus paling awal supaya preflight (OPTIONS) dari frontend langsung dijawab.
app.use(corsMiddleware);
app.use(express.json());

// Tanpa try/catch: Express 5 meneruskan handler async yang reject ke errorHandler.
app.get('/health', async (_req, res) => {
  const db = await getDb();
  await db.execute(sql`SELECT 1 AS ok`);
  res.status(200).json({ status: 'success', message: 'Server dan database terhubung' });
});

// Dokumentasi Swagger UI (OpenAPI): http://localhost:3000/docs  (spec mentah: /docs.json)
app.get('/', (_req, res) => res.redirect('/docs'));
app.get('/docs.json', (_req, res) => res.json(openapiSpec));
app.use(
  '/docs',
  swaggerUi.serve,
  swaggerUi.setup(openapiSpec, {
    customSiteTitle: 'Review Kantin API',
    swaggerOptions: { docExpansion: 'list', tagsSorter: 'alpha', operationsSorter: 'alpha' },
  }),
);

const apiRoutes: Array<[string, Router]> = [
  ['/auth', authRouter], // register & login (publik), me & logout (login)
  ['/users', userRouter],
  ['/stalls', stallRouter],
  ['/menu-items', menuItemRouter],
  ['/reviews', reviewRouter],
  ['/likes', likeRouter],
  ['/flags', flagRouter],
  ['/audit-logs', auditLogRouter],
  ['/orders', orderRouter], // Tugas 5: baseline order + audit
];

// Prefix utama /api/v1 (sejak Tugas 2, dipakai frontend). Tugas 5: /api juga dibuka sebagai alias,
// supaya URL persis seperti di soal (mis. GET /api/audit-logs) ikut berjalan. Router-nya sama.
for (const prefix of ['/api/v1', '/api']) {
  for (const [path, router] of apiRoutes) app.use(`${prefix}${path}`, router);
}

// 404 untuk rute yang tidak dikenal, lalu error handling terpusat (paling akhir).
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
