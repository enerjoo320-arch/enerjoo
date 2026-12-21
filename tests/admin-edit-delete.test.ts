import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import worker, { D1Database, D1PreparedStatement, Env } from '../worker/index';

// ============================================================================
// Isolated Admin Product Edit & Delete Verification Suite
// - Runs against an in-memory SQLite mock D1 and real `worker/index.ts`
// - Runs real Express `server.ts` in an isolated temp directory
// - Never modifies production D1, Firebase, deleted-products.json, or edited-products.json
// ============================================================================

const WORKER_ORIGIN = 'https://enerjoo-api.enerjoo320.workers.dev';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'gen-lang-client-0409057996';
const TEST_KID = 'test-admin-edit-delete-kid';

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

function createMockD1(): { db: D1Database; sqlite: DatabaseSync } {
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
    CREATE TABLE product_reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_id TEXT,
      user_name TEXT,
      rating INTEGER,
      comment TEXT
    );
    CREATE TABLE quotation_items (
      id TEXT PRIMARY KEY,
      quotation_id TEXT NOT NULL,
      product_id TEXT
    );
  `);

  const makeStmt = (sql: string, boundValues: any[] = []): D1PreparedStatement => ({
    bind(...values: any[]) {
      return makeStmt(sql, values);
    },
    async first<T = unknown>(colName?: string): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row: any = stmt.get(...boundValues);
      if (!row) return null;
      return (colName ? row[colName] : row) as T;
    },
    async all<T = unknown>() {
      const stmt = sqlite.prepare(sql);
      const results = stmt.all(...boundValues) as T[];
      return { success: true, results, meta: {} };
    },
    async run() {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...boundValues);
      return { success: true, meta: { changes: Number(info.changes ?? 0) }, results: [] };
    },
  });

  const db: D1Database = {
    prepare: (query: string) => makeStmt(query),
    dump: async () => new ArrayBuffer(0),
    batch: async () => [],
    exec: async (query: string) => {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
  };

  return { db, sqlite };
}

function generateRsaKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: TEST_KID, alg: 'RS256', use: 'sig' };
  const certPem = publicKey.export({ format: 'pem', type: 'spki' }).toString();
  return { privateKey, jwk, certPem };
}

function signToken(
  privateKey: crypto.KeyObject,
  claims: Record<string, any>,
  kid = TEST_KID
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      iat: nowSec - 10,
      exp: nowSec + 3600,
      ...claims,
    })
  ).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const sig = signer.sign(privateKey).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

async function runTests() {
  const { privateKey, jwk, certPem } = generateRsaKeys();
  const { db, sqlite } = createMockD1();

  // Seed users & products (zero production data)
  sqlite.prepare(`INSERT INTO users (id, email, type, verified, rejected) VALUES (?, ?, ?, ?, ?)`).run(
    'sup-approved-1',
    'supplier1@example.com',
    'supplier',
    1,
    0
  );
  sqlite.prepare(`INSERT INTO users (id, email, type, verified, rejected) VALUES (?, ?, ?, ?, ?)`).run(
    'sup-other-2',
    'supplier2@example.com',
    'supplier',
    1,
    0
  );
  sqlite.prepare(`INSERT INTO users (id, email, type, verified, rejected) VALUES (?, ?, ?, ?, ?)`).run(
    'cust-1',
    'customer@example.com',
    'customer',
    1,
    0
  );

  // Row id=1, product_id='PROD-A'
  sqlite
    .prepare(
      `INSERT INTO products (product_id, product_category, brand, model, power_w, efficiency_percent, price_egp, supplier, owner_uid, availability, image_url, notes, pv_mppt_voltage_range_v, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
    .run(
      'PROD-A',
      'inverters',
      'Huawei',
      'SUN2000-10KTL',
      10000,
      98.6,
      45000,
      'Enerjoo',
      'sup-approved-1',
      'Out of Stock',
      'https://example.com/old.jpg',
      'Original note',
      '140-980V'
    );

  // Row id=2, product_id='1' (tests strict product_id matching vs numeric id collision!)
  sqlite
    .prepare(
      `INSERT INTO products (product_id, product_category, brand, model, power_w, price_egp, supplier, availability, image_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    )
    .run('1', 'panels', 'LONGi', 'Hi-MO 7 615W', 615, 5300, 'enerjoo ', 'Available', 'https://example.com/p2.jpg');

  // Seed references on PROD-A
  sqlite.prepare(`INSERT INTO product_reviews (id, product_id, user_id, user_name, rating, comment) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'rev-1',
    'PROD-A',
    'cust-1',
    'Test Customer',
    5,
    'Great'
  );
  sqlite.prepare(`INSERT INTO quotation_items (id, quotation_id, product_id) VALUES (?, ?, ?)`).run(
    'qi-1',
    'q-1',
    'PROD-A'
  );

  const env: Env = {
    DB: db,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    ADMIN_EMAILS: 'extra-admin@example.com',
  };

  const adminToken = signToken(privateKey, {
    sub: 'admin-uid-1',
    email: 'enerjoo320@gmail.com',
    email_verified: true,
  });
  const envAdminToken = signToken(privateKey, {
    sub: 'extra-admin-uid',
    email: 'extra-admin@example.com',
    email_verified: true,
  });
  const unverifiedAdminToken = signToken(privateKey, {
    sub: 'unverified-admin-uid',
    email: 'enerjoo320@gmail.com',
    email_verified: false,
  });
  const supplier1Token = signToken(privateKey, {
    sub: 'sup-approved-1',
    email: 'supplier1@example.com',
    email_verified: true,
  });
  const supplier2Token = signToken(privateKey, {
    sub: 'sup-other-2',
    email: 'supplier2@example.com',
    email_verified: true,
  });
  const customerToken = signToken(privateKey, {
    sub: 'cust-1',
    email: 'customer@example.com',
    email_verified: true,
  });

  let forceJwksFail = false;
  let forceWorkerDelete500 = false;

  const originalFetch = globalThis.fetch;
  const serverPort = await getFreePort();
  const originalCwd = process.cwd();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enerjoo-admin-test-'));

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (urlStr.startsWith(`http://127.0.0.1:${serverPort}`)) {
      return originalFetch(input, init);
    }
    if (urlStr === GOOGLE_JWKS_URL) {
      if (forceJwksFail) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ keys: [jwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (urlStr === GOOGLE_CERTS_URL) {
      return new Response(JSON.stringify({ [TEST_KID]: certPem }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      const m = urlStr.match(/\/documents\/users\/([^/?]+)/);
      if (m) {
        const uid = decodeURIComponent(m[1]);
        const row: any = sqlite.prepare('SELECT * FROM users WHERE id = ?').get(uid);
        if (row) {
          return new Response(
            JSON.stringify({
              fields: {
                email: { stringValue: row.email },
                type: { stringValue: row.type },
                verified: { booleanValue: Boolean(row.verified) },
                rejected: { booleanValue: Boolean(row.rejected) },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
    }
    if (urlStr.startsWith(WORKER_ORIGIN)) {
      const method = (init?.method || 'GET').toUpperCase();
      if (forceWorkerDelete500 && method === 'DELETE') {
        return new Response(JSON.stringify({ ok: false, success: false, error: 'D1 temporary outage' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return worker.fetch(new Request(urlStr, init), env);
    }
    return new Response('Blocked external network call in test', { status: 500 });
  }) as typeof fetch;

  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void>) => {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  };

  try {
    // 1. Test JWKS outage returns 503 AUTH_KEYS_UNAVAILABLE (not 401 KEY_NOT_FOUND)
    await runCase('Worker returns 503 AUTH_KEYS_UNAVAILABLE when JWKS cannot be fetched', async () => {
      forceJwksFail = true;
      const unknownKidToken = signToken(privateKey, { sub: 'admin-uid-1', email: 'enerjoo320@gmail.com', email_verified: true }, 'unknown-kid-999');
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${unknownKidToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ price_egp: 46000 }),
        }),
        env
      );
      forceJwksFail = false;
      assert.equal(res.status, 503);
      const data: any = await res.json();
      assert.equal(data.error?.code, 'AUTH_KEYS_UNAVAILABLE');
    });

    // 2. Test unverified admin email returns explicit 403 ADMIN_EMAIL_NOT_VERIFIED
    await runCase('Worker rejects unverified admin email with explicit ADMIN_EMAIL_NOT_VERIFIED', async () => {
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${unverifiedAdminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ price_egp: 46000 }),
        }),
        env
      );
      assert.equal(res.status, 403);
      const data: any = await res.json();
      assert.equal(data.error?.code, 'ADMIN_EMAIL_NOT_VERIFIED');
    });

    // 3. Test ADMIN_EMAILS secret is honored on Worker
    await runCase('Worker honors env.ADMIN_EMAILS on admin edits', async () => {
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${envAdminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'SUN2000-10KTL-UPDATED' }),
        }),
        env
      );
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.product?.model, 'SUN2000-10KTL-UPDATED');
      // Must NOT overwrite Out of Stock with Available!
      assert.equal(data.product?.availability, 'Out of Stock');
      assert.equal(data.product?.image_url, 'https://example.com/old.jpg');
      assert.equal(data.product?.notes, 'Original note');
      assert.equal(data.product?.owner_uid, 'sup-approved-1');
    });

    // 4. Test Admin edits price, specs, and image URL (preserving omitted fields)
    await runCase('Admin can edit price, technical specs, and image URL via Worker PUT', async () => {
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            price_egp: 49900,
            power_w: 12000,
            efficiency_percent: 98.8,
            pv_mppt_voltage_range_v: '160-1000V',
            image_url: 'https://example.com/new.jpg',
          }),
        }),
        env
      );
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.product?.price_egp, 49900);
      assert.equal(data.product?.power_w, 12000);
      assert.equal(data.product?.efficiency_percent, 98.8);
      assert.equal(data.product?.pv_mppt_voltage_range_v, '160-1000V');
      assert.equal(data.product?.image_url, 'https://example.com/new.jpg');
      assert.equal(data.product?.availability, 'Out of Stock');
      assert.equal(data.product?.supplier, 'Enerjoo');
      assert.equal(data.product?.owner_uid, 'sup-approved-1');
      assert.equal(data.product?.model, 'SUN2000-10KTL-UPDATED');
    });

    // 5. Test unauthorized supplier & customer cannot edit/delete other products
    await runCase('Other supplier and customer are blocked (403) from editing/deleting PROD-A', async () => {
      const s2Put = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${supplier2Token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ price_egp: 1 }),
        }),
        env
      );
      assert.equal(s2Put.status, 403);

      const s2Del = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${supplier2Token}` },
        }),
        env
      );
      assert.equal(s2Del.status, 403);

      const custDel = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${customerToken}` },
        }),
        env
      );
      assert.equal(custDel.status, 403);
    });

    // 6. Test approved supplier can still edit their own product
    await runCase('Approved supplier can still edit their own owned product', async () => {
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/PROD-A`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${supplier1Token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: 'Updated by owner' }),
        }),
        env
      );
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.product?.notes, 'Updated by owner');
      assert.equal(data.product?.owner_uid, 'sup-approved-1');
    });

    // 7. Test strict product_id DELETE does NOT delete row id=1 ('PROD-A') when deleting product_id='1'
    await runCase('DELETE /products/1 removes strictly product_id="1" and keeps id=1 (PROD-A)', async () => {
      const res = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products/1`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        env
      );
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.deleted, true);
      assert.equal(data.product_id, '1');

      const prodA = sqlite.prepare(`SELECT product_id FROM products WHERE product_id = 'PROD-A'`).get();
      const prod1 = sqlite.prepare(`SELECT product_id FROM products WHERE product_id = '1'`).get();
      assert.ok(prodA, 'PROD-A (id=1) MUST remain intact!');
      assert.equal(prod1, undefined, 'product_id="1" MUST be deleted!');
    });

    // 8. Start real Express server.ts in isolated temp dir (NODE_ENV=production skips Vite middleware)
    process.env.PORT = String(serverPort);
    process.env.NODE_ENV = 'production';
    process.env.ADMIN_EMAILS = 'extra-admin@example.com';
    fs.writeFileSync(path.join(tempDir, 'deleted-products.json'), JSON.stringify([]));
    fs.writeFileSync(path.join(tempDir, 'edited-products.json'), JSON.stringify({}));
    process.chdir(tempDir);

    await import('../server');
    const serverBase = `http://127.0.0.1:${serverPort}`;
    for (let i = 0; i < 40; i++) {
      try {
        const h = await originalFetch(`${serverBase}/api/health`);
        if (h.ok) break;
      } catch {
        // Retry until listening
      }
      await new Promise(r => setTimeout(r, 150));
    }

    await runCase('server.ts DELETE fails closed (502) and does NOT hide product when Worker/D1 fails', async () => {
      forceWorkerDelete500 = true;
      const res = await originalFetch(`${serverBase}/api/products/PROD-A`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      forceWorkerDelete500 = false;
      assert.equal(res.status, 502);
      const body: any = await res.json();
      assert.equal(body.persisted_to_d1, false);

      const deletedJson = JSON.parse(fs.readFileSync(path.join(tempDir, 'deleted-products.json'), 'utf8'));
      assert.equal(deletedJson.includes('PROD-A'), false, 'PROD-A must NOT be marked deleted locally on Worker failure');
      const stillInD1 = sqlite.prepare(`SELECT product_id FROM products WHERE product_id = 'PROD-A'`).get();
      assert.ok(stillInD1, 'PROD-A must still exist in D1');
    });

    await runCase('server.ts PUT preserves supplier and returns updated product row from D1', async () => {
      const res = await originalFetch(`${serverBase}/api/products/PROD-A`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ price_egp: 51500 }),
      });
      assert.equal(res.status, 200);
      const body: any = await res.json();
      assert.equal(body.persisted_to_d1, true);
      assert.equal(body.product?.price, 51500);
      assert.equal(body.product?.owner_uid, 'sup-approved-1');
    });

    await runCase('server.ts DELETE succeeds for Admin, returns reference counts, and removes from D1 & GET', async () => {
      const res = await originalFetch(`${serverBase}/api/products/PROD-A`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.status, 200);
      const body: any = await res.json();
      assert.equal(body.deleted, true);
      assert.equal(body.persisted_to_d1, true);
      assert.equal(body.product_id, 'PROD-A');
      assert.equal(body.references?.product_reviews, 1);
      assert.equal(body.references?.quotation_items, 1);

      const checkD1 = sqlite.prepare(`SELECT product_id FROM products WHERE product_id = 'PROD-A'`).get();
      assert.equal(checkD1, undefined);

      const getAfter = await originalFetch(`${serverBase}/api/products/PROD-A`);
      assert.equal(getAfter.status, 404);
    });

    console.log(`\nALL ${passed} ADMIN EDIT/DELETE TESTS PASSED`);
  } finally {
    process.chdir(originalCwd);
    globalThis.fetch = originalFetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
    sqlite.close();
  }
  process.exit(0);
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
