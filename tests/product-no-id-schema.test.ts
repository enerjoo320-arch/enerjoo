/**
 * Regression test suite mirroring the EXACT live Cloudflare D1 `products` schema
 * (68 columns, primary key `product_id`, NO `id` column).
 *
 * Prevents recurrence of `500 Internal Server Error` ("no such column: id")
 * when adding, reading, updating, reviewing, or deleting any product category.
 *
 * Run with: npx tsx tests/product-no-id-schema.test.ts
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index';

const TEST_PROJECT_ID = 'gen-lang-client-0409057996';
const WORKER_ORIGIN = 'https://enerjoo-api.enerjoo320.workers.dev';

const LIVE_PRODUCT_COLUMNS = [
  'product_id TEXT PRIMARY KEY',
  'product_category TEXT',
  'brand TEXT',
  'model TEXT',
  'product_type TEXT',
  'technology TEXT',
  'cell_type TEXT',
  'number_of_cells REAL',
  'power_w REAL',
  'rated_power_kw REAL',
  'surge_power_w REAL',
  'waveform TEXT',
  'ac_voltage_v TEXT',
  'ac_voltage_range TEXT',
  'ac_voltage_regulation TEXT',
  'frequency_hz REAL',
  'peak_efficiency_percent REAL',
  'transfer_time_ms REAL',
  'battery_voltage_v REAL',
  'nominal_voltage_v REAL',
  'capacity_ah REAL',
  'nominal_energy_wh REAL',
  'max_output_power_kw REAL',
  'recommended_charge_voltage_v REAL',
  'recommended_charge_current_a REAL',
  'end_of_discharge_voltage_v REAL',
  'max_continuous_charge_current_a REAL',
  'max_continuous_discharge_current_a REAL',
  'cycle_life REAL',
  'communication TEXT',
  'max_pv_open_circuit_voltage_v REAL',
  'max_pv_array_power_w REAL',
  'max_pv_input_current_a REAL',
  'pv_mppt_voltage_range_v TEXT',
  'max_solar_charger_current_a REAL',
  'max_ac_charger_current_a REAL',
  'max_charge_current_a REAL',
  'vmp_v REAL',
  'voc_v REAL',
  'imp_a REAL',
  'isc_a REAL',
  'efficiency_percent REAL',
  'temperature_coefficient_pmax TEXT',
  'temperature_coefficient_voc TEXT',
  'temperature_coefficient_isc TEXT',
  'max_system_voltage_v REAL',
  'maximum_series_fuse_a REAL',
  'dimensions_mm TEXT',
  'machine_dimensions_w_h_d_mm TEXT',
  'weight_kg REAL',
  'nw_kg REAL',
  'gw_kg REAL',
  'front_glass TEXT',
  'back_glass TEXT',
  'frame TEXT',
  'connector_type TEXT',
  'junction_box TEXT',
  'operating_temperature TEXT',
  'storage_temperature TEXT',
  'warranty_years REAL',
  'price_egp REAL',
  'supplier TEXT',
  'availability TEXT',
  'image_url TEXT',
  'notes TEXT',
  'created_at TEXT',
  'updated_at TEXT',
];

function createMockD1(includeOwnerUid: boolean) {
  const sqlite = new DatabaseSync(':memory:');
  const cols = includeOwnerUid
    ? [...LIVE_PRODUCT_COLUMNS, 'owner_uid TEXT']
    : [...LIVE_PRODUCT_COLUMNS];
  sqlite.exec(`CREATE TABLE products (${cols.join(', ')})`);
  sqlite.exec(`
    CREATE TABLE product_reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT,
      rating INTEGER,
      comment TEXT,
      created_at TEXT
    );
  `);
  sqlite.exec(`
    CREATE TABLE quotation_items (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL
    );
  `);

  return {
    prepare(sql: string) {
      let bound: any[] = [];
      const stmt = {
        bind(...args: any[]) {
          bound = args;
          return stmt;
        },
        async first() {
          return sqlite.prepare(sql).get(...bound) ?? null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bound) };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...bound);
          return { success: true, meta: { changes: Number(info.changes || 0) } };
        },
      };
      return stmt;
    },
  };
}

function signToken(privateKey: crypto.KeyObject, payload: Record<string, any>, kid = 'no-id-kid-1'): string {
  const now = Math.floor(Date.now() / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      iat: now - 10,
      exp: now + 3600,
      ...payload,
    })
  ).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${headerB64}.${payloadB64}`), privateKey).toString('base64url');
  return `${headerB64}.${payloadB64}.${sig}`;
}

async function runTests() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'no-id-kid-1', alg: 'RS256', use: 'sig' };
  const adminToken = signToken(privateKey, {
    sub: 'admin-uid-test',
    email: 'enerjoo320@gmail.com',
    email_verified: true,
    name: 'Enerjoo Admin',
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('service_accounts/v1/jwk/securetoken')) {
      return new Response(JSON.stringify({ keys: [jwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return origFetch(input, init);
  }) as typeof fetch;

  const db = createMockD1(true);
  const env: any = { DB: db, FIREBASE_PROJECT_ID: TEST_PROJECT_ID };
  const req = (path: string, method = 'GET', body?: any, token = adminToken) =>
    worker.fetch(
      new Request(`${WORKER_ORIGIN}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
      env
    );

  let passed = 0;
  const check = async (label: string, fn: () => Promise<void>) => {
    await fn();
    passed++;
    console.log(`PASS: ${label}`);
  };

  try {
    await check('GET /products/NON_EXISTENT returns 404 (not 500) without id column', async () => {
      const r = await req('/products/NON_EXISTENT_CHECK');
      assert.equal(r.status, 404);
    });

    const sampleProducts = [
      {
        label: 'Battery',
        payload: {
          product_id: 'PROD-BAT-NOID-1',
          product_category: 'batteries',
          brand: 'Dyness',
          model: 'Dyness B4850 48V 50Ah',
          price_egp: 35000,
          nominal_voltage_v: 48,
          battery_voltage_v: 48,
          capacity_ah: 50,
          warranty_years: 10,
          availability: 'Available',
        },
        editPrice: 36500,
      },
      {
        label: 'Solar Panel',
        payload: {
          product_id: 'PROD-PNL-NOID-1',
          product_category: 'panels',
          brand: 'LONGi Solar',
          model: 'Hi-MO 7 620W',
          price_egp: 7200,
          power_w: 620,
          vmp_v: 41.2,
          voc_v: 49.5,
          imp_a: 15.05,
          isc_a: 16.01,
          efficiency_percent: 22.8,
          availability: 'Available',
        },
        editPrice: 7400,
      },
      {
        label: 'Inverter',
        payload: {
          product_id: 'PROD-INV-NOID-1',
          product_category: 'inverters',
          brand: 'Huawei',
          model: 'SUN2000-10KTL-M1',
          price_egp: 58000,
          rated_power_kw: 10,
          power_w: 10000,
          ac_voltage_v: '380/400',
          pv_mppt_voltage_range_v: '140-980V',
          max_pv_open_circuit_voltage_v: 1100,
          efficiency_percent: 98.6,
          availability: 'Available',
        },
        editPrice: 59500,
      },
      {
        label: 'Pump',
        payload: {
          product_id: 'PROD-PMP-NOID-1',
          product_category: 'pumps',
          brand: 'Himel',
          model: 'Himel VFD 7.5kW',
          price_egp: 22000,
          rated_power_kw: 7.5,
          power_w: 7500,
          availability: 'Available',
        },
        editPrice: 23000,
      },
    ];

    for (const item of sampleProducts) {
      await check(`${item.label}: POST -> GET -> PUT -> REVIEW -> DELETE all succeed without id column`, async () => {
        const pid = item.payload.product_id;
        const postRes = await req('/products', 'POST', item.payload);
        assert.equal(postRes.status, 201, await postRes.clone().text());

        // Re-POST (upsert) must also succeed
        const upsertRes = await req('/products', 'POST', { ...item.payload, price_egp: item.payload.price_egp + 100 });
        assert.equal(upsertRes.status, 201);

        const getRes = await req(`/products/${pid}`);
        assert.equal(getRes.status, 200);
        const getJson: any = await getRes.json();
        assert.equal(getJson.product.product_id, pid);

        const putRes = await req(`/products/${pid}`, 'PUT', { price_egp: item.editPrice });
        assert.equal(putRes.status, 200);
        const putJson: any = await putRes.json();
        assert.equal(putJson.product.price_egp, item.editPrice);

        const revRes = await req('/reviews', 'POST', { product_id: pid, rating: 5, comment: 'Great product' });
        assert.equal(revRes.status, 201, await revRes.clone().text());

        const delRes = await req(`/products/${pid}`, 'DELETE');
        assert.equal(delRes.status, 200);

        const afterDel = await req(`/products/${pid}`);
        assert.equal(afterDel.status, 404);
      });
    }

    await check('Missing product returns 404 (not 500) on PUT, PATCH, DELETE, and POST /reviews', async () => {
      assert.equal((await req('/products/MISSING-X', 'PUT', { price_egp: 100 })).status, 404);
      assert.equal((await req('/products/MISSING-X', 'PATCH', { price_egp: 100 })).status, 404);
      assert.equal((await req('/products/MISSING-X', 'DELETE')).status, 404);
      assert.equal(
        (await req('/reviews', 'POST', { product_id: 'MISSING-X', rating: 4, comment: 'Missing' })).status,
        404
      );
    });

    await check('Legacy schema (no id AND no owner_uid) still allows POST /products', async () => {
      const legacyDb = createMockD1(false);
      const legacyEnv: any = { DB: legacyDb, FIREBASE_PROJECT_ID: TEST_PROJECT_ID };
      const r = await worker.fetch(
        new Request(`${WORKER_ORIGIN}/products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            product_id: 'PROD-LEGACY-BAT-1',
            product_category: 'batteries',
            brand: 'Pylontech',
            model: 'US5000',
            price_egp: 42000,
            nominal_voltage_v: 48,
            capacity_ah: 100,
          }),
        }),
        legacyEnv
      );
      assert.equal(r.status, 201, await r.clone().text());
    });

    console.log(`ALL ${passed} NO-ID SCHEMA REGRESSION TESTS PASSED`);
  } finally {
    globalThis.fetch = origFetch;
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
