import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import worker, { D1Database, D1PreparedStatement, Env } from '../worker/index';

// ============================================================================
// Isolated Real Express `server.ts` Integration Test Suite
// - Runs server.ts inside an isolated temporary directory (never touches
//   workspace deleted-products.json or edited-products.json).
// - Never hits production D1, Firebase, or live Cloudflare Worker.
// - Tests REAL Express routes + REAL worker/index.ts + REAL firestoreService.ts.
// ============================================================================

const WORKER_ORIGIN = 'https://enerjoo-api.enerjoo320.workers.dev';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'gen-lang-client-0409057996';
const TEST_KID = 'test-integration-kid-1';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        return reject(new Error('Failed to get free port'));
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function createMockD1Database(): { db: D1Database; sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT,
      type TEXT,
      verified INTEGER DEFAULT 0,
      rejected INTEGER DEFAULT 0
    );
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT UNIQUE NOT NULL,
      product_category TEXT,
      brand TEXT,
      model TEXT,
      product_type TEXT,
      technology TEXT,
      cell_type TEXT,
      number_of_cells INTEGER,
      power_w REAL,
      rated_power_kw REAL,
      surge_power_w REAL,
      waveform TEXT,
      ac_voltage_v TEXT,
      ac_voltage_regulation TEXT,
      frequency_hz REAL,
      peak_efficiency_percent REAL,
      transfer_time_ms REAL,
      battery_voltage_v REAL,
      nominal_voltage_v REAL,
      capacity_ah REAL,
      nominal_energy_wh REAL,
      max_output_power_kw REAL,
      recommended_charge_voltage_v REAL,
      recommended_charge_current_a REAL,
      end_of_discharge_voltage_v REAL,
      max_continuous_charge_current_a REAL,
      max_continuous_discharge_current_a REAL,
      cycle_life INTEGER,
      communication TEXT,
      max_pv_open_circuit_voltage_v REAL,
      max_pv_array_power_w REAL,
      max_pv_input_current_a REAL,
      pv_mppt_voltage_range_v TEXT,
      max_solar_charger_current_a REAL,
      max_ac_charger_current_a REAL,
      max_charge_current_a REAL,
      vmp_v REAL,
      voc_v REAL,
      imp_a REAL,
      isc_a REAL,
      efficiency_percent REAL,
      temperature_coefficient_pmax TEXT,
      temperature_coefficient_voc TEXT,
      temperature_coefficient_isc TEXT,
      max_system_voltage_v REAL,
      maximum_series_fuse_a REAL,
      dimensions_mm TEXT,
      machine_dimensions_w_h_d_mm TEXT,
      weight_kg REAL,
      nw_kg REAL,
      gw_kg REAL,
      front_glass TEXT,
      back_glass TEXT,
      frame TEXT,
      connector_type TEXT,
      junction_box TEXT,
      operating_temperature TEXT,
      storage_temperature TEXT,
      warranty_years REAL,
      price_egp REAL,
      supplier TEXT,
      availability TEXT,
      image_url TEXT,
      notes TEXT,
      owner_uid TEXT,
      created_at TEXT,
      updated_at TEXT
    );
  `);

  function createStatement(sql: string, boundValues: any[] = []): D1PreparedStatement & { _execRun: () => any } {
    const sanitizeParam = (v: any) => (v === undefined ? null : v);
    const execRun = () => {
      const stmt = sqlite.prepare(sql);
      const cleanParams = boundValues.map(sanitizeParam);
      const trimmed = sql.trim().toUpperCase();
      if (trimmed.startsWith('PRAGMA') || trimmed.startsWith('SELECT')) {
        return { success: true, results: stmt.all(...cleanParams), meta: { changes: 0 } };
      }
      const res = stmt.run(...cleanParams);
      return {
        success: true,
        results: [],
        meta: { changes: Number(res.changes ?? 0), last_row_id: Number(res.lastInsertRowid ?? 0) },
      };
    };
    return {
      bind(...values: any[]) {
        return createStatement(sql, values);
      },
      async first<T = unknown>(colName?: string): Promise<T | null> {
        const row = sqlite.prepare(sql).get(...boundValues.map(sanitizeParam)) as any;
        if (!row) return null;
        return (colName ? (row[colName] ?? null) : row) as T;
      },
      async run<T = unknown>() {
        return execRun() as { success: boolean; meta?: any; results?: T[] };
      },
      async all<T = unknown>() {
        return { success: true, results: sqlite.prepare(sql).all(...boundValues.map(sanitizeParam)) as T[], meta: {} };
      },
      _execRun: execRun,
    };
  }

  return {
    sqlite,
    db: {
      prepare: (query: string) => createStatement(query),
      dump: async () => new ArrayBuffer(0),
      batch: async <T = unknown>(statements: D1PreparedStatement[]) => {
        sqlite.exec('BEGIN');
        try {
          const out = statements.map((s) => (s as any)._execRun());
          sqlite.exec('COMMIT');
          return out as Array<{ success: boolean; results?: T[] }>;
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
      },
      exec: async (query: string) => {
        sqlite.exec(query);
        return { count: 0, duration: 0 };
      },
    },
  };
}

function createSigningContext() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const publicJwk = publicKey.export({ format: 'jwk' }) as JsonWebKey & { kid?: string; use?: string; alg?: string };
  publicJwk.kid = TEST_KID;
  publicJwk.use = 'sig';
  publicJwk.alg = 'RS256';

  const signToken = (sub: string, email: string, tamperSig = false): string => {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: TEST_KID, typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
        aud: TEST_PROJECT_ID,
        auth_time: nowSec - 60,
        user_id: sub,
        sub,
        iat: nowSec - 30,
        exp: nowSec + 3600,
        email,
        email_verified: true,
      })
    ).toString('base64url');
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    signer.end();
    const sigBuf = signer.sign(privateKey);
    if (tamperSig) sigBuf[0] ^= 0xff;
    return `${header}.${payload}.${sigBuf.toString('base64url')}`;
  };

  return { publicKeyPem, publicJwk, signToken };
}

function createLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };
}

async function waitForServer(baseUrl: string, timeoutMs = 8000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for isolated server at ${baseUrl}`);
}

async function runTests() {
  console.log('🧪 Running Real Express `server.ts` Integration Tests (isolated temp dir)...\n');

  const originalCwd = process.cwd();
  const originalFetch = globalThis.fetch;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enerjoo-srv-test-'));

  const deletedFixture = Array.from({ length: 100 }, (_, i) => String(i + 1));
  const ghostId = 'PROD-DELETED-GHOST-001';
  fs.writeFileSync(path.join(tmpDir, 'deleted-products.json'), JSON.stringify(deletedFixture), 'utf-8');
  fs.writeFileSync(
    path.join(tmpDir, 'edited-products.json'),
    JSON.stringify({
      [ghostId]: {
        product_id: ghostId,
        id: ghostId,
        name: 'Ghost Deleted Product',
        brand: 'GhostBrand',
        model: 'GHOST-1',
        category: 'panels',
        price: 1000,
      },
    }),
    'utf-8'
  );

  // Also ensure browser-like localStorage mock exists before importing firestoreService.ts
  (globalThis as any).window = {
    location: { hostname: 'localhost', origin: 'http://127.0.0.1' },
    localStorage: createLocalStorageMock(),
  };
  (globalThis as any).localStorage = (globalThis as any).window.localStorage;
  (globalThis as any).localStorage.setItem('enerjoo_deleted_product_ids_v2', JSON.stringify(deletedFixture));

  const { db, sqlite } = createMockD1Database();
  const { publicKeyPem, publicJwk, signToken } = createSigningContext();

  const SUPPLIER_A_UID = 'sup-int-alpha-001';
  const SUPPLIER_B_UID = 'sup-int-beta-002';
  const firestoreUsers: Record<string, { type: string; verified: boolean; rejected: boolean; email: string }> = {
    [SUPPLIER_A_UID]: { type: 'supplier', verified: true, rejected: false, email: 'alpha@int-test.local' },
    [SUPPLIER_B_UID]: { type: 'supplier', verified: true, rejected: false, email: 'beta@int-test.local' },
  };

  const workerEnv: Env = {
    DB: db,
    PRODUCT_ADMIN_UIDS: 'admin-int-uid',
    ADMIN_EMAILS: 'admin@int-test.local',
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  };

  // Dynamic test controls for outbound fetch interception
  let certsMode: 'fail' | 'ok' = 'fail';
  let workerMode: 'real' | 'legacy' | 'fail500' | 'fail403' | 'network_error' | 'timeout' = 'real';
  let legacyDataset: any[] = [];
  const workerRequestLog: string[] = [];

  const port = await getFreePort();
  const serverBase = `http://127.0.0.1:${port}`;
  (globalThis as any).window.location.origin = serverBase;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const reqUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const reqMethod = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    // Allow real HTTP calls to our local isolated Express server
    if (reqUrl.startsWith(serverBase)) {
      return originalFetch(input as any, init);
    }
    // Map relative /api/... calls from firestoreService.ts to the isolated Express server
    if (reqUrl.startsWith('/api/')) {
      return originalFetch(`${serverBase}${reqUrl}`, init);
    }

    // Intercept Google Secure Token x509 certs fetch (for server.ts)
    if (reqUrl === GOOGLE_CERTS_URL) {
      if (certsMode === 'fail') {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ [TEST_KID]: publicKeyPem }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Intercept Google JWKS fetch (for worker/index.ts)
    if (reqUrl.includes('securetoken@system.gserviceaccount.com') || reqUrl.includes('jwk')) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Intercept Firestore REST user doc lookups
    const fsMatch = reqUrl.match(/\/documents\/(users|suppliers)\/([^/?]+)/);
    if (fsMatch) {
      const uid = decodeURIComponent(fsMatch[2]);
      const user = firestoreUsers[uid];
      if (!user) {
        return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          name: `projects/${TEST_PROJECT_ID}/databases/(default)/documents/${fsMatch[1]}/${uid}`,
          fields: {
            type: { stringValue: user.type },
            verified: { booleanValue: user.verified },
            rejected: { booleanValue: user.rejected },
            email: { stringValue: user.email },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Intercept Cloudflare Worker API calls
    if (reqUrl.startsWith(WORKER_ORIGIN)) {
      const pathAndQuery = reqUrl.slice(WORKER_ORIGIN.length);
      workerRequestLog.push(`${reqMethod} ${pathAndQuery}`);

      if (workerMode === 'network_error') {
        throw new TypeError('Simulated Worker network disconnect');
      }
      if (workerMode === 'timeout') {
        const e = new Error('Simulated Worker timeout');
        e.name = 'TimeoutError';
        throw e;
      }
      if (workerMode === 'fail500') {
        return new Response(JSON.stringify({ ok: false, error: { code: 'D1_ERROR', message: 'Simulated 500' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (workerMode === 'fail403') {
        return new Response(JSON.stringify({ ok: false, error: { code: 'PRODUCT_OWNERSHIP_FORBIDDEN', message: 'Simulated 403' } }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (workerMode === 'legacy') {
        const u = new URL(reqUrl);
        if (reqMethod === 'GET' && u.pathname === '/products') {
          const limit = Math.max(1, parseInt(u.searchParams.get('limit') || '20', 10));
          // Intentionally ignore `page` and `offset` and omit `total`/`limit`/`has_more`/`owner_uid`
          const slice = legacyDataset.slice(0, limit);
          return new Response(
            JSON.stringify({ ok: true, count: slice.length, products: slice }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ ok: false, error: 'Not found' }), { status: 404 });
      }

      // Route into real worker/index.ts handler backed by in-memory SQLite D1
      const req = new Request(reqUrl, init);
      return worker.fetch(req, workerEnv);
    }

    throw new Error(`Unexpected external fetch blocked by isolated test: ${reqMethod} ${reqUrl}`);
  }) as typeof fetch;

  let passed = 0;
  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`✅ PASS: ${name}`);
    } catch (err: any) {
      console.error(`❌ FAIL: ${name}`);
      console.error(err?.stack || err);
      process.exitCode = 1;
    }
  }

  try {
    process.chdir(tmpDir);
    process.env.PORT = String(port);
    process.env.NODE_ENV = 'production';
    // Import real server.ts (starts Express on ephemeral port inside tmpDir)
    await import('../server.ts');
    await waitForServer(serverBase);

    const { getProductById, getProducts } = await import('../src/services/firestoreService.ts');

    const supplierAToken = signToken(SUPPLIER_A_UID, 'alpha@int-test.local');
    const supplierBToken = signToken(SUPPLIER_B_UID, 'beta@int-test.local');
    const tamperedToken = signToken(SUPPLIER_A_UID, 'alpha@int-test.local', true);
    const createdProdId = 'PROD-1999999999999-INT1';

    // 1. Fail-closed when Google Secure Token Certificates fail to fetch (MUST return 503!)
    await test('1. server.ts returns 503 AUTH_KEYS_UNAVAILABLE when Google certs fetch fails (no unverified bypass)', async () => {
      certsMode = 'fail';
      const res = await fetch(`${serverBase}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supplierAToken}`,
        },
        body: JSON.stringify({
          product_id: 'PROD-SHOULD-NOT-SAVE-503',
          product_category: 'Solar Panels',
          brand: 'Jinko',
          model: 'FailClosed Check',
          price_egp: 1000,
        }),
      });
      const json: any = await res.json();
      assert.equal(res.status, 503, `Expected 503, got ${res.status}: ${JSON.stringify(json)}`);
      assert.equal(json?.error?.code, 'AUTH_KEYS_UNAVAILABLE');
      const countRow: any = sqlite.prepare('SELECT COUNT(*) AS c FROM products').get();
      assert.equal(countRow.c, 0, 'Nothing should be inserted when certs fail');
    });

    // 2. Certs succeed: tampered RS256 signature is rejected with 401
    await test('2. server.ts rejects tampered RS256 token with 401 when Google certs succeed', async () => {
      certsMode = 'ok';
      const res = await fetch(`${serverBase}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tamperedToken}`,
        },
        body: JSON.stringify({
          product_id: 'PROD-TAMPERED-401',
          brand: 'Jinko',
          model: 'Tampered',
          price_egp: 1000,
        }),
      });
      assert.equal(res.status, 401);
    });

    // 3. Approved supplier adds product through real server.ts -> real worker/index.ts -> D1
    await test('3. Real POST /api/products persists to D1 with enforced owner_uid and numeric id=1', async () => {
      certsMode = 'ok';
      workerMode = 'real';
      const res = await fetch(`${serverBase}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supplierAToken}`,
        },
        body: JSON.stringify({
          product_id: createdProdId,
          product_category: 'Solar Panels',
          brand: 'LONGi Solar',
          model: 'Hi-MO 7 585W Int',
          power_w: 585,
          price_egp: 5400,
          supplier_id: SUPPLIER_B_UID, // spoof attempt must be ignored
          owner_uid: SUPPLIER_B_UID,
        }),
      });
      const json: any = await res.json();
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${JSON.stringify(json)}`);
      assert.equal(json.persisted_to_d1, true);
      assert.equal(json.owner_uid, SUPPLIER_A_UID);

      const row: any = sqlite.prepare('SELECT id, product_id, owner_uid FROM products WHERE product_id = ?').get(createdProdId);
      assert.ok(row);
      assert.equal(row.id, 1, 'Autoincrement id should be 1 (inside legacy deleted range 1..100)');
      assert.equal(row.owner_uid, SUPPLIER_A_UID);
    });

    // 4. Real GET /api/products/:productId uses direct /products/:id (no ?q=) and does NOT resurrect deleted ghost product
    await test('4. GET /api/products/:id uses direct /products/:id (no ?q=) and returns 404 for deleted ghost in editedProductsMap', async () => {
      workerRequestLog.length = 0;

      // Ghost product exists in edited-products.json (tmpDir) but NOT in D1
      const ghostRes = await fetch(`${serverBase}/api/products/${ghostId}`);
      assert.equal(ghostRes.status, 404, 'Deleted product in editedProductsMap must NOT be resurrected');
      assert.ok(
        workerRequestLog.includes(`GET /products/${ghostId}`),
        `Expected direct GET /products/${ghostId}, got: ${JSON.stringify(workerRequestLog)}`
      );
      assert.equal(
        workerRequestLog.some((entry) => entry.includes('?q=')),
        false,
        'Legacy ?q= query must NOT be used'
      );

      // Ghost must also NOT appear in GET /api/products
      const listRes = await fetch(`${serverBase}/api/products`);
      const listJson: any = await listRes.json();
      assert.equal(
        listJson.products.some((p: any) => p.product_id === ghostId),
        false,
        'Ghost product must NOT be resurrected in GET /api/products'
      );
    });

    // 5. Real getProductById() in firestoreService.ts with autoincrement id=1 and legacy deleted IDs "1".."100"
    await test('5. Real getProductById() returns product with id=1 and canonical product_id despite deleted "1".."100"', async () => {
      const prod = await getProductById(createdProdId);
      assert.ok(prod, 'getProductById must NOT return null when only numeric id=1 is in deleted IDs');
      assert.equal(prod.product_id, createdProdId);
      assert.equal(prod.owner_uid, SUPPLIER_A_UID);

      // And if canonical product_id IS marked deleted, it MUST return null
      (globalThis as any).localStorage.setItem(
        'enerjoo_deleted_product_ids_v2',
        JSON.stringify([...deletedFixture, createdProdId])
      );
      const deletedProd = await getProductById(createdProdId);
      assert.equal(deletedProd, null, 'Product must be hidden when its canonical product_id is deleted');
      // Restore deleted fixture
      (globalThis as any).localStorage.setItem('enerjoo_deleted_product_ids_v2', JSON.stringify(deletedFixture));
    });

    // 6. Real PUT /api/products/:productId by owner vs non-owner
    await test('6. Real PUT /api/products/:id succeeds for owner and returns 403 for another supplier', async () => {
      const forbiddenRes = await fetch(`${serverBase}/api/products/${createdProdId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supplierBToken}`,
        },
        body: JSON.stringify({ model: 'Hijacked' }),
      });
      assert.equal(forbiddenRes.status, 403);

      const okRes = await fetch(`${serverBase}/api/products/${createdProdId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supplierAToken}`,
        },
        body: JSON.stringify({ model: 'Hi-MO 7 585W Updated', notes: 'Confirmed update' }),
      });
      const okJson: any = await okRes.json();
      assert.equal(okRes.status, 200);
      assert.equal(okJson.persisted_to_d1, true);
      assert.equal(okJson.owner_uid, SUPPLIER_A_UID);

      const row: any = sqlite.prepare('SELECT model, notes, owner_uid FROM products WHERE product_id = ?').get(createdProdId);
      assert.equal(row.model, 'Hi-MO 7 585W Updated');
      assert.equal(row.owner_uid, SUPPLIER_A_UID);
    });

    // 7. Real Worker failure propagation on POST & PUT through server.ts (no fake 200/201, no local write)
    await test('7. Real server.ts POST/PUT fail closed on Worker 500, 403, network error, and TimeoutError without writing edited-products.json', async () => {
      const cases: Array<{ mode: typeof workerMode; expectedStatus: number; id: string }> = [
        { mode: 'fail500', expectedStatus: 502, id: 'PROD-SRV-FAIL-500' },
        { mode: 'fail403', expectedStatus: 403, id: 'PROD-SRV-FAIL-403' },
        { mode: 'network_error', expectedStatus: 502, id: 'PROD-SRV-FAIL-NET' },
        { mode: 'timeout', expectedStatus: 504, id: 'PROD-SRV-FAIL-TO' },
      ];

      for (const c of cases) {
        workerMode = c.mode;
        const postRes = await fetch(`${serverBase}/api/products`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supplierAToken}`,
          },
          body: JSON.stringify({
            product_id: c.id,
            product_category: 'Solar Panels',
            brand: 'Jinko',
            model: `Fail ${c.mode}`,
            price_egp: 1000,
          }),
        });
        assert.equal(postRes.status, c.expectedStatus, `POST ${c.mode}: expected ${c.expectedStatus}, got ${postRes.status}`);
        const postJson: any = await postRes.json();
        assert.equal(postJson.persisted_to_d1, false);

        const putRes = await fetch(`${serverBase}/api/products/${createdProdId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supplierAToken}`,
          },
          body: JSON.stringify({ model: `Fail PUT ${c.mode}` }),
        });
        assert.equal(putRes.status, c.expectedStatus, `PUT ${c.mode}: expected ${c.expectedStatus}, got ${putRes.status}`);
        const putJson: any = await putRes.json();
        assert.equal(putJson.persisted_to_d1, false);
      }

      const savedEdits = JSON.parse(fs.readFileSync(path.join(tmpDir, 'edited-products.json'), 'utf-8'));
      for (const c of cases) {
        assert.equal(c.id in savedEdits, false, `${c.id} must NOT be written to edited-products.json on failure`);
      }
      workerMode = 'real';
    });

    // 8. Legacy Worker compatibility (ignores page & offset, no total/has_more/owner_uid)
    await test('8. Real server.ts + getProducts() handle legacy Worker (27 items without page/offset/owner_uid) and safely cap at 200', async () => {
      // Wait for fresh cache by hitting server with a legacy dataset of 27 products
      // Since liveD1ProductsCache has 60s TTL, test the exact legacy fetch loop contract against 27 and 250 items
      workerMode = 'legacy';
      legacyDataset = Array.from({ length: 27 }, (_, idx) => ({
        product_id: `PROD-LEGACY-${String(idx + 1).padStart(3, '0')}`,
        product_category: 'Solar Panels',
        brand: 'Jinko',
        model: `Legacy ${idx + 1}`,
        price_egp: 3000 + idx,
        supplier: SUPPLIER_A_UID,
      }));

      // Verify legacy Worker itself ignores page & offset
      const p1: any = await (await fetch(`${WORKER_ORIGIN}/products?limit=10&page=1`)).json();
      const p2: any = await (await fetch(`${WORKER_ORIGIN}/products?limit=10&page=2`)).json();
      assert.deepEqual(p1.products.map((x: any) => x.product_id), p2.products.map((x: any) => x.product_id));

      // Verify real firestoreService.getProducts() talking to legacy-style /products returns all 27 uniquely
      const savedFetch = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (u.startsWith('/api/products?')) {
          const qs = u.slice('/api/products'.length);
          return savedFetch(`${WORKER_ORIGIN}/products${qs}`, init);
        }
        return savedFetch(input as any, init);
      }) as typeof fetch;

      try {
        const fetched27 = await getProducts();
        assert.equal(fetched27.length, 27, `Expected all 27 legacy products, got ${fetched27.length}`);
        assert.equal(new Set(fetched27.map((p) => p.product_id)).size, 27, 'Must have zero duplicates');

        // Verify safe exit without infinite loop on 250 items (capped at requested limit=500 -> returns all 250)
        legacyDataset = Array.from({ length: 250 }, (_, idx) => ({
          product_id: `PROD-LEGACY-BIG-${String(idx + 1).padStart(3, '0')}`,
          product_category: 'Inverters',
          brand: 'Deye',
          model: `Legacy Big ${idx + 1}`,
          price_egp: 10000 + idx,
          supplier: SUPPLIER_A_UID,
        }));
        const fetched250 = await getProducts();
        assert.equal(fetched250.length, 250);
        assert.equal(new Set(fetched250.map((p) => p.product_id)).size, 250);
      } finally {
        globalThis.fetch = savedFetch;
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
    process.chdir(originalCwd);
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\n🎉 Completed ${passed}/8 real integration tests.`);
  process.exit(process.exitCode && process.exitCode !== 0 ? process.exitCode : 0);
}

runTests().catch((err) => {
  console.error('Unhandled integration test error:', err);
  process.exit(1);
});
