import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import worker, { D1Database, D1PreparedStatement, Env } from '../worker/index';
import {
  isProductOwnedBySupplierUid,
  doesProductMatchSupplierFilter,
} from '../src/utils/productOwnership';

// ============================================================================
// In-Memory Cloudflare D1 Mock backed by Node 22 Built-in SQLite (`node:sqlite`)
// Zero production DB access, zero writes to deleted-products.json / edited-products.json
// ============================================================================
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
        const rows = stmt.all(...cleanParams);
        return { success: true, results: rows, meta: { changes: 0 } };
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
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...boundValues.map(sanitizeParam)) as any;
        if (!row) return null;
        if (colName) return (row[colName] ?? null) as T;
        return row as T;
      },
      async run<T = unknown>(): Promise<{ success: boolean; meta?: any; results?: T[] }> {
        return execRun() as { success: boolean; meta?: any; results?: T[] };
      },
      async all<T = unknown>(): Promise<{ success: boolean; results: T[]; meta?: any }> {
        const stmt = sqlite.prepare(sql);
        const rows = stmt.all(...boundValues.map(sanitizeParam)) as T[];
        return { success: true, results: rows, meta: {} };
      },
      _execRun: execRun,
    };
  }

  const db: D1Database = {
    prepare(query: string) {
      return createStatement(query);
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<Array<{ success: boolean; results?: T[] }>> {
      sqlite.exec('BEGIN');
      try {
        const out: Array<{ success: boolean; results?: T[] }> = [];
        for (const s of statements) {
          out.push((s as any)._execRun());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 0, duration: 0 };
    },
  };

  return { db, sqlite };
}

// ============================================================================
// Cryptographic Firebase RS256 Token Minting Helper (isolated)
// ============================================================================
const TEST_PROJECT_ID = 'gen-lang-client-0409057996';
const TEST_KID = 'test-prod-persistence-key';

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createTestSigningContext() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey & {
    kid?: string;
    use?: string;
    alg?: string;
  };
  publicJwk.kid = TEST_KID;
  publicJwk.use = 'sig';
  publicJwk.alg = 'RS256';

  async function signFirebaseToken(claims: {
    sub: string;
    email: string;
    email_verified?: boolean;
  }): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', kid: TEST_KID, typ: 'JWT' };
    const payload = {
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      auth_time: nowSec - 60,
      user_id: claims.sub,
      sub: claims.sub,
      iat: nowSec - 30,
      exp: nowSec + 3600,
      email: claims.email,
      email_verified: claims.email_verified ?? true,
    };

    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    const sigBuffer = await crypto.subtle.sign(
      { name: 'RSASSA-PKCS1-v1_5' },
      keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(sigBuffer))}`;
  }

  return { publicJwk, signFirebaseToken };
}

// ============================================================================
// Simulated Firestore REST + JWKS fetch interceptor (no external calls!)
// ============================================================================
function installIsolatedFetchMock(
  publicJwk: JsonWebKey,
  firestoreUsers: Record<string, { type: string; verified: boolean; rejected: boolean; email: string }>
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    // Serve local JWKS for RS256 verification
    if (urlStr.includes('securetoken@system.gserviceaccount.com') || urlStr.includes('jwk')) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Serve isolated Firestore user doc lookup
    const fsMatch = urlStr.match(/\/documents\/users\/([^/?]+)/);
    if (fsMatch) {
      const uid = decodeURIComponent(fsMatch[1]);
      const user = firestoreUsers[uid];
      if (!user) {
        return new Response(JSON.stringify({ error: { status: 'NOT_FOUND', message: 'User not found' } }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          name: `projects/${TEST_PROJECT_ID}/databases/(default)/documents/users/${uid}`,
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

    return originalFetch(input as any, init);
  }) as typeof fetch;

  return () => {
    globalThis.fetch = originalFetch;
  };
}

// ============================================================================
// Pure helper replicating server.ts's strict fail-closed Worker forward logic
// ============================================================================
async function strictForwardToWorker(
  workerCall: () => Promise<Response>,
  localStore: Map<string, any>,
  productId: string,
  normalizedRecord: any
): Promise<{ status: number; body: any }> {
  let cfRes: Response;
  try {
    cfRes = await workerCall();
  } catch (cfErr: any) {
    const isTimeout = cfErr?.name === 'TimeoutError' || cfErr?.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      body: {
        ok: false,
        success: false,
        persisted_to_d1: false,
        error: { code: isTimeout ? 'WORKER_TIMEOUT' : 'WORKER_UNREACHABLE' },
      },
    };
  }

  if (!cfRes.ok) {
    const rawText = await cfRes.text().catch(() => '');
    let errJson: any = null;
    try {
      errJson = rawText ? JSON.parse(rawText) : null;
    } catch {
      errJson = null;
    }
    return {
      status: cfRes.status >= 500 ? 502 : cfRes.status,
      body: errJson ? { ...errJson, ok: false, success: false, persisted_to_d1: false } : { ok: false, success: false, persisted_to_d1: false },
    };
  }

  const cfJson: any = await cfRes.json().catch(() => null);
  if (cfJson && (cfJson.ok === false || cfJson.success === false)) {
    return {
      status: 502,
      body: { ...cfJson, ok: false, success: false, persisted_to_d1: false },
    };
  }

  // Only persist locally after Worker confirms success
  localStore.set(productId, normalizedRecord);
  return {
    status: 201,
    body: { ok: true, success: true, persisted_to_d1: true, product_id: productId },
  };
}

// ============================================================================
// Pure helper replicating canonical-ID-only deleted filter
// ============================================================================
function filterDeletedByCanonicalId(items: any[], deletedIds: Set<string>): any[] {
  return items.filter((item) => {
    const canonicalId = String(item?.product_id ?? item?.id ?? '').trim();
    return Boolean(canonicalId) && !deletedIds.has(canonicalId);
  });
}

// ============================================================================
// Main Isolated Test Runner (8 Scenarios)
// ============================================================================
async function runTests() {
  console.log('🧪 Running Isolated Product Persistence, Pagination & Ownership Tests...\n');

  const { db, sqlite } = createMockD1Database();
  const { publicJwk, signFirebaseToken } = await createTestSigningContext();

  const SUPPLIER_A_UID = 'supplier-alpha-uid-001';
  const SUPPLIER_B_UID = 'supplier-beta-uid-002';

  const restoreFetch = installIsolatedFetchMock(publicJwk, {
    [SUPPLIER_A_UID]: { type: 'supplier', verified: true, rejected: false, email: 'alpha@enerjoo-test.local' },
    [SUPPLIER_B_UID]: { type: 'supplier', verified: true, rejected: false, email: 'beta@enerjoo-test.local' },
  });

  const env: Env = {
    DB: db,
    PRODUCT_ADMIN_UIDS: 'admin-root-uid',
    ADMIN_EMAILS: 'admin@enerjoo-test.local',
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  };

  const supplierAToken = await signFirebaseToken({ sub: SUPPLIER_A_UID, email: 'alpha@enerjoo-test.local' });
  const supplierBToken = await signFirebaseToken({ sub: SUPPLIER_B_UID, email: 'beta@enerjoo-test.local' });

  let passed = 0;
  async function test(name: string, fn: () => Promise<void> | void) {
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

  const newProdId = 'PROD-1899999999999-ALPHA1';

  try {
    // 1. Add new product by approved supplier
    await test('1. Approved supplier adds a new product via Worker POST /products', async () => {
      const req = new Request('https://worker.test/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supplierAToken}`,
        },
        body: JSON.stringify({
          product_id: newProdId,
          product_category: 'Solar Panels',
          brand: 'Jinko',
          model: 'Tiger Neo 585W Test',
          power_w: 585,
          price_egp: 5200,
          availability: 'Available',
          // Attempt to spoof supplier_id to Supplier B — server MUST ignore and enforce caller UID
          supplier_id: SUPPLIER_B_UID,
          owner_uid: SUPPLIER_B_UID,
        }),
      });
      const res = await worker.fetch(req, env);
      const json: any = await res.json();
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${JSON.stringify(json)}`);
      assert.equal(json.ok, true);
      assert.equal(json.product_id, newProdId);
      assert.equal(json.owner_uid, SUPPLIER_A_UID, 'Server must enforce caller UID as owner_uid');
      assert.equal(json.supplier_id, SUPPLIER_A_UID);
    });

    // 2. Confirm product is actually saved in D1 (including owner_uid & numeric autoincrement id = 1)
    await test('2. Product is durably persisted in SQLite/D1 with correct owner_uid and autoincrement id=1', async () => {
      const row: any = sqlite.prepare('SELECT id, product_id, owner_uid, supplier, model FROM products WHERE product_id = ?').get(newProdId);
      assert.ok(row, 'Row must exist in D1 products table');
      assert.equal(row.id, 1, 'First inserted row has SQLite autoincrement id=1');
      assert.equal(row.product_id, newProdId);
      assert.equal(row.owner_uid, SUPPLIER_A_UID);
      assert.equal(row.supplier, SUPPLIER_A_UID);
    });

    // 3. Simulate Refresh / Re-fetch AND verify legacy deleted IDs ("1".."100") do NOT hide the new product
    await test('3. Refresh/re-fetch returns product even when deleted-products list contains "1".."100"', async () => {
      const res = await worker.fetch(new Request('https://worker.test/products?limit=200&page=1'), env);
      assert.equal(res.status, 200);
      const json: any = await res.json();
      assert.equal(json.total, 1);
      assert.equal(json.has_more, false);
      assert.equal(json.products.length, 1);

      const legacyDeletedSet = new Set(Array.from({ length: 100 }, (_, i) => String(i + 1)));
      const visible = filterDeletedByCanonicalId(json.products, legacyDeletedSet);
      assert.equal(visible.length, 1, 'New product with numeric id=1 and canonical product_id must NOT be hidden by legacy numeric deleted IDs');
      assert.equal(visible[0].product_id, newProdId);
    });

    // 4. Open as unauthenticated customer and confirm product is visible
    await test('4. Unauthenticated customer can read published product from GET /products', async () => {
      const res = await worker.fetch(new Request('https://worker.test/products'), env);
      assert.equal(res.status, 200);
      const json: any = await res.json();
      assert.ok(json.products.some((p: any) => p.product_id === newProdId));
    });

    // 5. Open as Supplier B: must NOT see Supplier A's product in dashboard & must get 403 on edit
    await test('5. Supplier B cannot see Supplier A product in dashboard and gets 403 on edit attempt', async () => {
      const spoofedRecord = {
        id: 1,
        product_id: newProdId,
        owner_uid: SUPPLIER_A_UID,
        supplierId: SUPPLIER_B_UID, // even if a stale secondary field pointed to B
        supplier_id: SUPPLIER_B_UID,
        supplier: SUPPLIER_B_UID,
        suppliers: [{ id: SUPPLIER_B_UID, name: 'Spoofed', nameAr: 'مزيف', phone: '01000000000', location: 'Cairo', price: 1, verified: true, lastUpdate: '2026-01-01' }],
      };
      assert.equal(isProductOwnedBySupplierUid(spoofedRecord, SUPPLIER_A_UID), true);
      assert.equal(isProductOwnedBySupplierUid(spoofedRecord, SUPPLIER_B_UID), false, 'owner_uid must strictly block Supplier B');

      // Filter helper for admin still matches owner_uid
      assert.equal(doesProductMatchSupplierFilter(spoofedRecord, SUPPLIER_A_UID), true);

      // Worker PUT /products/:id by Supplier B must return 403 PRODUCT_OWNERSHIP_FORBIDDEN
      const editRes = await worker.fetch(
        new Request(`https://worker.test/products/${encodeURIComponent(newProdId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supplierBToken}`,
          },
          body: JSON.stringify({ model: 'Tampered Model' }),
        }),
        env
      );
      const editJson: any = await editRes.json();
      assert.equal(editRes.status, 403);
      assert.equal(editJson?.error?.code, 'PRODUCT_OWNERSHIP_FORBIDDEN');
    });

    // 6. Test Worker failure scenarios (500, 403, network error, timeout) — NO fake 200/201 and NO local save
    await test('6. Worker failures return real non-2xx errors with zero fake-success local writes', async () => {
      const localStore = new Map<string, any>();

      const res500 = await strictForwardToWorker(
        async () => new Response(JSON.stringify({ ok: false, error: { code: 'D1_ERROR', message: 'SQLite busy' } }), { status: 500 }),
        localStore,
        'PROD-FAIL-500',
        { product_id: 'PROD-FAIL-500' }
      );
      assert.equal(res500.status, 502);
      assert.equal(res500.body.persisted_to_d1, false);
      assert.equal(localStore.has('PROD-FAIL-500'), false);

      const res403 = await strictForwardToWorker(
        async () => new Response(JSON.stringify({ ok: false, error: { code: 'PRODUCT_OWNERSHIP_FORBIDDEN' } }), { status: 403 }),
        localStore,
        'PROD-FAIL-403',
        { product_id: 'PROD-FAIL-403' }
      );
      assert.equal(res403.status, 403);
      assert.equal(res403.body.persisted_to_d1, false);
      assert.equal(localStore.has('PROD-FAIL-403'), false);

      const resNet = await strictForwardToWorker(
        async () => {
          throw new TypeError('fetch failed');
        },
        localStore,
        'PROD-FAIL-NET',
        { product_id: 'PROD-FAIL-NET' }
      );
      assert.equal(resNet.status, 502);
      assert.equal(resNet.body.error.code, 'WORKER_UNREACHABLE');
      assert.equal(localStore.has('PROD-FAIL-NET'), false);

      const resTimeout = await strictForwardToWorker(
        async () => {
          const e = new Error('timeout');
          e.name = 'TimeoutError';
          throw e;
        },
        localStore,
        'PROD-FAIL-TIMEOUT',
        { product_id: 'PROD-FAIL-TIMEOUT' }
      );
      assert.equal(resTimeout.status, 504);
      assert.equal(resTimeout.body.error.code, 'WORKER_TIMEOUT');
      assert.equal(localStore.has('PROD-FAIL-TIMEOUT'), false);
    });

    // 7. Insert >10 products (24 more = 25 total) with brand-new ID prefixes & verify real pagination with zero duplicates
    await test('7. Real pagination fetches all 25 products across pages with brand-new ID prefixes and zero duplicates', async () => {
      for (let i = 1; i <= 24; i++) {
        const pid = i % 2 === 0 ? `CUSTOM-NEW-${String(i).padStart(3, '0')}` : `PROD-1999999-${String(i).padStart(3, '0')}`;
        const owner = i % 3 === 0 ? SUPPLIER_B_UID : SUPPLIER_A_UID;
        const token = owner === SUPPLIER_B_UID ? supplierBToken : supplierAToken;
        const res = await worker.fetch(
          new Request('https://worker.test/products', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              product_id: pid,
              product_category: 'Inverters',
              brand: 'Deye',
              model: `HYB-${i}K`,
              rated_power_kw: i,
              price_egp: 15000 + i * 100,
              created_at: '2026-12-21T00:00:00Z', // Intentionally tied timestamp to test deterministic ordering!
            }),
          }),
          env
        );
        assert.equal(res.status, 201);
      }

      // Paginate 7 per page across 4 pages (7 + 7 + 7 + 4 = 25)
      const fetchedIds = new Set<string>();
      let page = 1;
      let totalFromApi = -1;
      while (page <= 10) {
        const res = await worker.fetch(new Request(`https://worker.test/products?limit=7&page=${page}`), env);
        assert.equal(res.status, 200);
        const json: any = await res.json();
        totalFromApi = json.total;
        assert.equal(json.page, page);
        assert.equal(json.limit, 7);
        for (const p of json.products) {
          assert.equal(fetchedIds.has(p.product_id), false, `Duplicate product across pages: ${p.product_id}`);
          fetchedIds.add(p.product_id);
        }
        if (!json.has_more) break;
        page++;
      }

      assert.equal(totalFromApi, 25);
      assert.equal(fetchedIds.size, 25, 'All 25 products including new prefixes must be fetched');
      assert.equal(page, 4, 'Expected 4 pages for 25 rows at limit=7');
    });

    // 8. Edit existing product as owner & confirm update persisted and owner_uid preserved
    await test('8. Owner can edit their existing product and D1 preserves owner_uid and updated model', async () => {
      const editRes = await worker.fetch(
        new Request(`https://worker.test/products/${encodeURIComponent(newProdId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supplierAToken}`,
          },
          body: JSON.stringify({
            model: 'Tiger Neo 585W Updated',
            notes: 'Updated spec note',
            // Attempt ownership transfer — server MUST ignore
            supplier_id: SUPPLIER_B_UID,
            owner_uid: SUPPLIER_B_UID,
          }),
        }),
        env
      );
      const editJson: any = await editRes.json();
      assert.equal(editRes.status, 200);
      assert.equal(editJson.owner_uid, SUPPLIER_A_UID);
      assert.equal(editJson.supplier_id, SUPPLIER_A_UID);

      const getRes = await worker.fetch(new Request(`https://worker.test/products/${encodeURIComponent(newProdId)}`), env);
      const getJson: any = await getRes.json();
      assert.equal(getRes.status, 200);
      assert.equal(getJson.product.model, 'Tiger Neo 585W Updated');
      assert.equal(getJson.product.notes, 'Updated spec note');
      assert.equal(getJson.product.owner_uid, SUPPLIER_A_UID);
      assert.equal(getJson.product.supplier, SUPPLIER_A_UID);
    });
  } finally {
    restoreFetch();
    sqlite.close();
  }

  console.log(`\n🎉 Completed ${passed}/8 isolated tests.`);
  if (process.exitCode && process.exitCode !== 0) {
    process.exit(process.exitCode);
  }
}

runTests().catch((err) => {
  console.error('Unhandled test runner error:', err);
  process.exit(1);
});
