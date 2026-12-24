/**
 * Local SQLite test suite for Enerjoo Dynamic Inverter Form & specs_json.
 *
 * Strictly local — uses in-memory SQLite (`node:sqlite`), NEVER touches live D1.
 * Covers:
 *   1. All 4 inverter types (On-Grid, Off-Grid, Hybrid, Pump Inverter)
 *   2. Exact HP -> kW conversion (5.5 HP -> 4.103 kW) & Pump Inverter preserving HP/unit
 *      without writing calculated HP * 0.746 into rated_power_kw or power_w
 *   3. Single Phase & Three Phase persistence and display
 *   4. Zero duplication of existing D1 columns inside specs_json
 *   5. Switching inverter types on PUT/edit without leaking old type specs
 *   6. Partial PATCH preserving omitted specs_json and omitted D1 columns
 *   7. Invalid / negative / oversized / malformed specs_json rejection (Arabic errors)
 *   8. buildInverterDetailSpecs displaying only populated matching-type specs
 *   9. Legacy products compatibility (specs_json = NULL)
 *  10. Pre-migration safety (exact 68-column live schema WITHOUT specs_json column!)
 *  11. Migration SQL file verification (contains ONLY ALTER TABLE products ADD COLUMN specs_json TEXT;)
 *  12. Non-inverter categories intact (panels, batteries, pumps, cables)
 *  13. Supplier/Admin RBAC & owner_uid ownership enforcement unchanged
 *
 * Run with: npx tsx tests/inverter-dynamic-form.test.ts
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index';
import {
  convertHpToKw,
  createEmptyInverterState,
  extractInitialInverterState,
  validateInverterForm,
  buildInverterPayload,
  buildInverterDetailSpecs,
  resolveInverterType,
  resolveInverterPhase,
} from '../src/utils/inverterFormConfig';
import {
  classifyInverter,
  getEffectiveInverterPowerKw,
  getEffectiveInverterPowerW,
  getPumpInverterHp,
} from '../src/utils/inverterClassification';
import { getInverterPowerRange } from '../src/types/inverter';
import {
  matchInverters,
  buildAgentInverterRecommendation,
} from '../src/utils/inverterMatching';
import {
  mapProductToD1Payload,
  mapD1ProductToProduct,
} from '../src/services/firestoreService';

const TEST_PROJECT_ID = 'gen-lang-client-0409057996';
const WORKER_ORIGIN = 'https://enerjoo-api.enerjoo320.workers.dev';

// Exact 68-column live Cloudflare D1 schema (NO `id` column!)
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
  'owner_uid TEXT',
];

function createMockD1(includeSpecsJson: boolean) {
  const sqlite = new DatabaseSync(':memory:');
  const cols = [...LIVE_PRODUCT_COLUMNS];
  sqlite.exec(`CREATE TABLE products (${cols.join(', ')})`);
  if (includeSpecsJson) {
    const migSql = fs.readFileSync(
      path.join(process.cwd(), 'migrations/0004_add_specs_json_to_products.sql'),
      'utf8'
    );
    sqlite.exec(migSql);
  }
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

  const db = {
    prepare(sql: string) {
      let bound: any[] = [];
      const stmt = {
        bind(...args: any[]) {
          bound = args;
          return stmt;
        },
        async first() {
          const row = sqlite.prepare(sql).get(...bound);
          return row ?? null;
        },
        async all() {
          const results = sqlite.prepare(sql).all(...bound);
          return { results, success: true, meta: {} };
        },
        async run() {
          const res = sqlite.prepare(sql).run(...bound);
          return { success: true, meta: { changes: res.changes } };
        },
      };
      return stmt;
    },
    _sqlite: sqlite,
  };
  return db;
}

// RSA keypair for signing mock Firebase ID tokens
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-inv-kid', alg: 'RS256', use: 'sig' };

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes('securetoken.system.gserviceaccount.com') || url.includes('googleapis.com/service_accounts')) {
    return new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
    });
  }
  if (url.includes('firestore.googleapis.com')) {
    const uid = url.split('/suppliers/')[1]?.split('?')[0] || '';
    if (uid === 'sup-approved-1' || uid === 'sup-approved-2') {
      return new Response(
        JSON.stringify({
          fields: {
            verified: { booleanValue: true },
            approved: { booleanValue: true },
            rejected: { booleanValue: false },
            role: { stringValue: 'supplier' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  }
  return originalFetch(input, init);
}) as typeof fetch;

function signJwt(payload: Record<string, any>) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-inv-kid' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      iat: now - 10,
      exp: now + 3600,
      auth_time: now - 10,
      ...payload,
    })
  ).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  const sig = signer.sign(privateKey).toString('base64url');
  return `${header}.${body}.${sig}`;
}

const adminToken = signJwt({
  sub: 'admin-uid-1',
  user_id: 'admin-uid-1',
  email: 'enerjoo320@gmail.com',
  email_verified: true,
});
const supplier1Token = signJwt({
  sub: 'sup-approved-1',
  user_id: 'sup-approved-1',
  email: 'supplier1@example.com',
  email_verified: true,
});
const supplier2Token = signJwt({
  sub: 'sup-approved-2',
  user_id: 'sup-approved-2',
  email: 'supplier2@example.com',
  email_verified: true,
});

function makeEnv(db: any) {
  return {
    DB: db,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    ADMIN_EMAILS: 'enerjoo320@gmail.com,enerjoo365@gmail.com',
  } as any;
}

async function callWorker(db: any, method: string, pathname: string, body?: any, token?: string) {
  const headers: Record<string, string> = { Origin: 'https://enerjoo.com' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const req = new Request(`${WORKER_ORIGIN}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  const res = await worker.fetch(req, makeEnv(db));
  const data = await res.json();
  return { status: res.status, data };
}

// Keys that already have dedicated D1 columns and MUST NEVER appear inside specs_json
const FORBIDDEN_DUPLICATE_KEYS = [
  'inverter_type',
  'hp',
  'max_pv_array_power_kw',
  'max_pv_input_current_a',
  'peak_efficiency_percent',
  'max_solar_charger_current_a',
  'max_ac_charger_current_a',
  'max_continuous_charge_current_a',
  'max_continuous_discharge_current_a',
  'backup_eps_power_kw',
  'transfer_time_ms',
  'pump_output_voltage_v',
  'pv_mppt_voltage_range_v',
  'max_pv_open_circuit_voltage_v',
  'battery_voltage_v',
  'nominal_voltage_v',
  'rated_power_kw',
  'power_w',
];

function assertNoDuplicatedColumns(specsJson: Record<string, any>, label: string) {
  for (const key of FORBIDDEN_DUPLICATE_KEYS) {
    assert.equal(key in specsJson, false, `${label}: specs_json must NOT duplicate D1 column key "${key}"`);
  }
}

let passed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

async function run() {
  console.log('Running local SQLite Inverter Dynamic Form test suite...\n');

  await test('1. Migration file contains ONLY ALTER TABLE products ADD COLUMN specs_json TEXT', () => {
    const migPath = path.join(process.cwd(), 'migrations/0004_add_specs_json_to_products.sql');
    assert.equal(fs.existsSync(migPath), true, 'Migration file must exist');
    const content = fs
      .readFileSync(migPath, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('--'))
      .join(' ');
    assert.equal(
      content,
      'ALTER TABLE products ADD COLUMN specs_json TEXT;',
      `Unexpected SQL in migration: ${content}`
    );
  });

  await test('2. Exact HP -> kW conversion formula (kW = HP * 0.746)', () => {
    assert.equal(convertHpToKw(5.5), 4.103);
    assert.equal(convertHpToKw('5.5'), 4.103);
    assert.equal(convertHpToKw(10), 7.46);
    assert.equal(convertHpToKw(0), null);
    assert.equal(convertHpToKw(-5), null);
    assert.equal(convertHpToKw('abc'), null);
  });

  await test('3. Validation blocks negative numbers and returns Arabic errors', () => {
    const s = createEmptyInverterState();
    s.inverterType = 'On-Grid';
    s.powerKw = '-5';
    const r1 = validateInverterForm(s, 'ar');
    assert.equal(r1.valid, false);
    assert.match(r1.errorMessage || '', /سالبة|أكبر من صفر/);

    s.powerKw = '10';
    s.peakEfficiencyPercent = '105';
    const r2 = validateInverterForm(s, 'ar');
    assert.equal(r2.valid, false);
    assert.match(r2.errorMessage || '', /100%/);

    s.peakEfficiencyPercent = '98.6';
    s.mpptCount = '2.5';
    const r3 = validateInverterForm(s, 'ar');
    assert.equal(r3.valid, false);
    assert.match(r3.errorMessage || '', /بدون كسور/);

    // Pump Inverter requires HP
    const p = createEmptyInverterState();
    p.inverterType = 'Pump Inverter';
    p.hp = '';
    const r4 = validateInverterForm(p, 'ar');
    assert.equal(r4.valid, false);
    assert.match(r4.errorMessage || '', /HP/);
  });

  await test('4. CRUD & zero-duplication for all 4 inverter types on migrated SQLite', async () => {
    const db = createMockD1(true);

    // --- A. On-Grid ---
    const onGridState = {
      ...createEmptyInverterState(),
      inverterType: 'On-Grid' as const,
      phase: 'Three Phase' as const,
      powerKw: '10',
      mpptCount: '2',
      mpptRangeV: '160-950',
      maxPvDcVoltageV: '1100',
      maxPvArrayPowerKw: '15',
      maxPvInputCurrentA: '16',
      maxAcOutputCurrentA: '15.2',
      peakEfficiencyPercent: '98.6',
      ipRating: 'IP65',
      // Stale hidden field from another type must be IGNORED
      dryRunProtection: 'yes' as const,
      batteryNominalVoltageV: '48',
    };
    assert.equal(validateInverterForm(onGridState, 'ar').valid, true);
    const onGridBuilt = buildInverterPayload(onGridState);
    assertNoDuplicatedColumns(onGridBuilt.specsJson, 'On-Grid');
    assert.equal('dry_run_protection' in onGridBuilt.specsJson, false);
    assert.equal('battery_voltage_v' in onGridBuilt.d1Fields, false);

    const onGridPost = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-ONGRID-1',
        product_category: 'Inverters',
        brand: 'Huawei',
        model: 'SUN2000-10KTL',
        price_egp: 65000,
        ...onGridBuilt.d1Fields,
        specs_json: JSON.stringify(onGridBuilt.specsJson),
      },
      supplier1Token
    );
    assert.equal(onGridPost.status, 201);

    const onGridGet = await callWorker(db, 'GET', '/products/INV-ONGRID-1');
    assert.equal(onGridGet.status, 200);
    const onGridRow = onGridGet.data.product;
    assert.equal(onGridRow.product_type, 'On-Grid');
    assert.equal(onGridRow.rated_power_kw, 10);
    assert.equal(onGridRow.power_w, 10000);
    assert.equal(onGridRow.pv_mppt_voltage_range_v, '160-950');
    assert.equal(onGridRow.max_pv_open_circuit_voltage_v, 1100);
    assert.equal(onGridRow.max_pv_array_power_w, 15000);
    assert.equal(onGridRow.max_pv_input_current_a, 16);
    assert.equal(onGridRow.peak_efficiency_percent, 98.6);
    const onGridJson = JSON.parse(onGridRow.specs_json);
    assert.equal(onGridJson.phase, 'Three Phase');
    assert.equal(onGridJson.mppt_count, 2);
    assert.equal(onGridJson.max_ac_output_current_a, 15.2);
    assert.equal(onGridJson.ip_rating, 'IP65');
    assert.equal('power_input_value' in onGridJson, false);
    assert.equal(onGridJson.power_input_unit, 'kW');

    const onGridSpecs = buildInverterDetailSpecs(onGridRow, 'ar');
    assert.equal(onGridSpecs.some((x) => x.key === 'ip_rating' && x.value === 'IP65'), true);
    assert.equal(onGridSpecs.some((x) => x.key === 'dry_run_protection'), false);
    assert.equal(onGridSpecs.some((x) => x.key === 'bat_v'), false);

    // --- B. Off-Grid (surge in kW keeps unit & value!) ---
    const offGridState = {
      ...createEmptyInverterState(),
      inverterType: 'Off-Grid' as const,
      phase: 'Single Phase' as const,
      powerKw: '5',
      batteryNominalVoltageV: '48',
      maxPvArrayPowerKw: '6',
      mpptCount: '1',
      mpptRangeV: '120-450',
      maxSolarChargerCurrentA: '100',
      maxAcChargerCurrentA: '60',
      surgePowerValue: '10',
      surgePowerUnit: 'kW' as const,
      parallelCapable: 'yes' as const,
    };
    const offGridBuilt = buildInverterPayload(offGridState);
    assertNoDuplicatedColumns(offGridBuilt.specsJson, 'Off-Grid');
    const offGridPost = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-OFFGRID-1',
        product_category: 'Inverters',
        brand: 'Felicity',
        model: 'IVEM5048',
        price_egp: 28000,
        ...offGridBuilt.d1Fields,
        specs_json: offGridBuilt.specsJson,
      },
      supplier1Token
    );
    assert.equal(offGridPost.status, 201);
    const offGridRow = (await callWorker(db, 'GET', '/products/INV-OFFGRID-1')).data.product;
    assert.equal(offGridRow.battery_voltage_v, 48);
    assert.equal(offGridRow.surge_power_w, 10000);
    assert.equal(offGridRow.max_solar_charger_current_a, 100);
    assert.equal(offGridRow.max_ac_charger_current_a, 60);
    assert.equal(JSON.parse(offGridRow.specs_json).parallel_capable, true);
    assert.equal(JSON.parse(offGridRow.specs_json).surge_power_unit, 'kW');
    assert.equal(extractInitialInverterState(offGridRow).surgePowerValue, '10');
    assert.equal(extractInitialInverterState(offGridRow).surgePowerUnit, 'kW');

    // --- C. Hybrid ---
    const hybridState = {
      ...createEmptyInverterState(),
      inverterType: 'Hybrid' as const,
      phase: 'Single Phase' as const,
      powerKw: '8',
      batteryVoltageType: 'Low Voltage' as const,
      batteryVoltageRangeV: '40-60',
      maxBatteryChargeCurrentA: '120',
      maxBatteryDischargeCurrentA: '120',
      mpptCount: '2',
      mpptRangeV: '120-500',
      maxPvArrayPowerKw: '10.4',
      backupEpsPowerKw: '8',
      transferTimeMs: '10',
      batteryFreeOperation: 'yes' as const,
    };
    const hybridBuilt = buildInverterPayload(hybridState);
    assertNoDuplicatedColumns(hybridBuilt.specsJson, 'Hybrid');
    const hybridPost = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-HYBRID-1',
        product_category: 'Inverters',
        brand: 'Deye',
        model: 'SUN-8K-SG01LP1',
        price_egp: 72000,
        ...hybridBuilt.d1Fields,
        specs_json: hybridBuilt.specsJson,
      },
      supplier1Token
    );
    assert.equal(hybridPost.status, 201);
    const hybridRow = (await callWorker(db, 'GET', '/products/INV-HYBRID-1')).data.product;
    assert.equal(hybridRow.max_continuous_charge_current_a, 120);
    assert.equal(hybridRow.max_continuous_discharge_current_a, 120);
    assert.equal(hybridRow.max_output_power_kw, 8);
    assert.equal(hybridRow.transfer_time_ms, 10);
    assert.equal(hybridRow.max_pv_array_power_w, 10400);
    const hybridJson = JSON.parse(hybridRow.specs_json);
    assert.equal(hybridJson.battery_voltage_type, 'Low Voltage');
    assert.equal(hybridJson.battery_voltage_range, '40-60');
    assert.equal(hybridJson.battery_free_operation, true);

    // --- D. Pump Inverter (HP preserved, kW NOT written to rated_power_kw/power_w) ---
    const pumpState = {
      ...createEmptyInverterState(),
      inverterType: 'Pump Inverter' as const,
      phase: 'Three Phase' as const,
      hp: '5.5',
      pumpOutputType: 'AC Submersible Pump',
      pumpInputVoltageV: '300-800',
      pumpOutputVoltageV: '380',
      mpptRangeV: '300-750',
      maxPvDcVoltageV: '900',
      acInputSupport: 'yes' as const,
      dryRunProtection: 'yes' as const,
      waterLevelControl: 'no' as const,
    };
    const pumpBuilt = buildInverterPayload(pumpState);
    assertNoDuplicatedColumns(pumpBuilt.specsJson, 'Pump Inverter');
    assert.equal('rated_power_kw' in pumpBuilt.d1Fields, false);
    assert.equal('power_w' in pumpBuilt.d1Fields, false);
    assert.equal(pumpBuilt.specsJson.power_input_value, 5.5);
    assert.equal(pumpBuilt.specsJson.power_input_unit, 'HP');

    const pumpPost = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-PUMP-1',
        product_category: 'Inverters',
        brand: 'INVT',
        model: 'GD100-PV-4KW',
        price_egp: 19000,
        ...pumpBuilt.d1Fields,
        specs_json: pumpBuilt.specsJson,
      },
      supplier1Token
    );
    assert.equal(pumpPost.status, 201);
    const pumpRow = (await callWorker(db, 'GET', '/products/INV-PUMP-1')).data.product;
    assert.equal(pumpRow.rated_power_kw, null, 'Calculated HP*0.746 MUST NOT be saved in rated_power_kw');
    assert.equal(pumpRow.power_w, null, 'Calculated HP*0.746 MUST NOT be saved in power_w');
    assert.equal(pumpRow.ac_voltage_v, '380');
    const pumpJson = JSON.parse(pumpRow.specs_json);
    assert.equal(pumpJson.power_input_value, 5.5);
    assert.equal(pumpJson.power_input_unit, 'HP');
    assert.equal(pumpJson.pump_output_type, 'AC Submersible Pump');
    assert.equal(pumpJson.pump_input_voltage_v, '300-800');
    assert.equal(pumpJson.ac_input_support, true);
    assert.equal(pumpJson.dry_run_protection, true);
    assert.equal(pumpJson.water_level_control, false);

    // Display & classification read exact 0.746 conversion
    const pumpDetailSpecs = buildInverterDetailSpecs(pumpRow, 'ar');
    const hpItem = pumpDetailSpecs.find((x) => x.key === 'power_hp');
    assert.ok(hpItem, 'Pump detail specs must show power_hp');
    assert.match(hpItem!.value, /5\.5 HP/);
    assert.match(hpItem!.value, /4\.103 kW/);
    const classifiedPump = classifyInverter(pumpRow);
    assert.equal(classifiedPump.pump_horsepower_hp, 5.5);
    assert.match(classifiedPump.motor_power_range, /4\.103 kW/);

    // Partial PATCH preserves omitted specs_json and D1 columns
    const patchRes = await callWorker(
      db,
      'PATCH',
      '/products/INV-HYBRID-1',
      { price_egp: 75000 },
      supplier1Token
    );
    assert.equal(patchRes.status, 200);
    const patchedHybrid = patchRes.data.product;
    assert.equal(patchedHybrid.price_egp, 75000);
    assert.equal(patchedHybrid.max_continuous_charge_current_a, 120);
    assert.equal(patchedHybrid.max_output_power_kw, 8);
    assert.equal(patchedHybrid.transfer_time_ms, 10);
    assert.equal(JSON.parse(patchedHybrid.specs_json).battery_voltage_range, '40-60');

    // Partial PATCH updating specs_json merges without losing existing keys
    const mergeRes = await callWorker(
      db,
      'PATCH',
      '/products/INV-ONGRID-1',
      { specs_json: { ip_rating: 'IP66' } },
      supplier1Token
    );
    assert.equal(mergeRes.status, 200);
    const mergedJson = JSON.parse(mergeRes.data.product.specs_json);
    assert.equal(mergedJson.ip_rating, 'IP66');
    assert.equal(mergedJson.mppt_count, 2);
    assert.equal(mergedJson.phase, 'Three Phase');

    // Switching inverter type replaces specs_json so old type keys do NOT leak
    const switchState = {
      ...createEmptyInverterState(),
      inverterType: 'On-Grid' as const,
      phase: 'Three Phase' as const,
      powerKw: '12',
      mpptCount: '3',
      ipRating: 'IP65',
    };
    const switchBuilt = buildInverterPayload(switchState);
    const switchRes = await callWorker(
      db,
      'PUT',
      '/products/INV-HYBRID-1',
      {
        ...switchBuilt.d1Fields,
        specs_json: switchBuilt.specsJson,
        replace_specs_json: true,
      },
      supplier1Token
    );
    assert.equal(switchRes.status, 200);
    const switchedJson = JSON.parse(switchRes.data.product.specs_json);
    assert.equal(switchedJson.mppt_count, 3);
    assert.equal('battery_voltage_type' in switchedJson, false);
    assert.equal('battery_voltage_range' in switchedJson, false);
    assert.equal('battery_free_operation' in switchedJson, false);

    // Delete works
    const delRes = await callWorker(db, 'DELETE', '/products/INV-ONGRID-1', undefined, supplier1Token);
    assert.equal(delRes.status, 200);
    assert.equal((await callWorker(db, 'GET', '/products/INV-ONGRID-1')).status, 404);
  });

  await test('5. Invalid / oversized / malformed specs_json rejected with 400', async () => {
    const db = createMockD1(true);
    const bad1 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-BAD-1',
        brand: 'Test',
        model: 'Bad',
        specs_json: '{not-valid-json',
      },
      adminToken
    );
    assert.equal(bad1.status, 400);
    assert.equal(bad1.data.error.code, 'INVALID_SPECS_JSON');

    const bad2 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-BAD-2',
        brand: 'Test',
        model: 'BadArr',
        specs_json: '[1,2,3]',
      },
      adminToken
    );
    assert.equal(bad2.status, 400);

    const bad3 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'INV-BAD-3',
        brand: 'Test',
        model: 'Huge',
        specs_json: { note: 'x'.repeat(20000) },
      },
      adminToken
    );
    assert.equal(bad3.status, 400);
  });

  await test('6. Legacy inverter (specs_json = NULL) works seamlessly & RBAC unchanged', async () => {
    const db = createMockD1(true);
    // Insert legacy row directly mimicking production data before migration
    db._sqlite
      .prepare(
        `INSERT INTO products (product_id, product_category, brand, model, product_type, rated_power_kw, power_w, peak_efficiency_percent, pv_mppt_voltage_range_v, owner_uid, price_egp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run('LEGACY-INV-1', 'Inverters', 'Huawei', 'SUN2000-50KTL', 'On-Grid', 50, 50000, 98.7, '200-1000', 'sup-approved-1', 180000);

    const getRes = await callWorker(db, 'GET', '/products/LEGACY-INV-1');
    assert.equal(getRes.status, 200);
    assert.equal(getRes.data.product.specs_json, null);
    assert.equal(resolveInverterType(getRes.data.product), 'On-Grid');
    assert.equal(resolveInverterPhase(getRes.data.product), 'Three Phase');
    const detail = buildInverterDetailSpecs(getRes.data.product, 'ar');
    assert.equal(detail.some((i) => i.key === 'power_kw' && i.value === '50 kW'), true);
    assert.equal(detail.some((i) => i.key === 'peak_eff' && i.value === '98.7%'), true);

    // Supplier 2 MUST be forbidden (403) from editing Supplier 1's inverter
    const forbidden = await callWorker(
      db,
      'PATCH',
      '/products/LEGACY-INV-1',
      { price_egp: 1 },
      supplier2Token
    );
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.data.error.code, 'PRODUCT_OWNERSHIP_FORBIDDEN');

    // Admin CAN update legacy inverter without losing rated_power_kw
    const adminUpdate = await callWorker(
      db,
      'PATCH',
      '/products/LEGACY-INV-1',
      { price_egp: 175000, max_pv_input_current_a: 30 },
      adminToken
    );
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.data.product.rated_power_kw, 50);
    assert.equal(adminUpdate.data.product.max_pv_input_current_a, 30);
    assert.equal(adminUpdate.data.product.owner_uid, 'sup-approved-1');

    // Legacy Pump Inverter with rated_power_kw only: updating HP preserves existing rated_power_kw
    db._sqlite
      .prepare(
        `INSERT INTO products (product_id, product_category, brand, model, product_type, rated_power_kw, power_w, owner_uid, price_egp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run('LEGACY-PUMP-1', 'Inverters', 'INVT', 'Legacy Pump 4kW', 'Pump Inverter', 4, 4000, 'sup-approved-1', 15000);
    const legPumpState = extractInitialInverterState(
      (await callWorker(db, 'GET', '/products/LEGACY-PUMP-1')).data.product
    );
    assert.equal(legPumpState.hp, '', 'Must NOT fabricate fake HP for legacy kW-only Pump Inverter');
    assert.equal(legPumpState.powerKw, '4');
    legPumpState.hp = '5.5';
    const legPumpBuilt = buildInverterPayload(legPumpState);
    const legPumpUpd = await callWorker(
      db,
      'PUT',
      '/products/LEGACY-PUMP-1',
      { ...legPumpBuilt.d1Fields, specs_json: legPumpBuilt.specsJson },
      supplier1Token
    );
    assert.equal(legPumpUpd.status, 200);
    assert.equal(legPumpUpd.data.product.rated_power_kw, 4, 'Legacy rated_power_kw must remain preserved');
    assert.equal(legPumpUpd.data.product.power_w, 4000, 'Legacy power_w must remain preserved');
    assert.equal(JSON.parse(legPumpUpd.data.product.specs_json).power_input_value, 5.5);
  });

  await test('7. Pre-migration live schema (WITHOUT specs_json) stays 100% safe', async () => {
    const preMigDb = createMockD1(false);
    const res = await callWorker(
      preMigDb,
      'POST',
      '/products',
      {
        product_id: 'PREMIG-INV-1',
        product_category: 'Inverters',
        brand: 'Huawei',
        model: 'SUN2000-15KTL',
        product_type: 'On-Grid',
        rated_power_kw: 15,
        power_w: 15000,
        price_egp: 82000,
        specs_json: { phase: 'Three Phase', mppt_count: 2 },
      },
      adminToken
    );
    assert.equal(res.status, 201, 'Worker must NOT crash before migration is applied');

    const upd = await callWorker(
      preMigDb,
      'PATCH',
      '/products/PREMIG-INV-1',
      { price_egp: 80000, peak_efficiency_percent: 98.5 },
      adminToken
    );
    assert.equal(upd.status, 200);
    assert.equal(upd.data.product.peak_efficiency_percent, 98.5);
  });

  await test('8. Non-inverter categories remain completely unaffected', async () => {
    const db = createMockD1(true);
    const items = [
      { product_id: 'CAT-PANEL-1', product_category: 'Solar Panels', brand: 'Jinko', model: 'JKM580N', power_w: 580, vmp_v: 42.4, voc_v: 51.2, price_egp: 5200 },
      { product_id: 'CAT-BAT-1', product_category: 'Batteries', brand: 'Pylontech', model: 'US5000', nominal_voltage_v: 48, capacity_ah: 100, price_egp: 48000 },
      { product_id: 'CAT-PUMP-1', product_category: 'Pumps', brand: 'Grundfos', model: 'SQFlex', power_w: 1500, price_egp: 35000 },
      { product_id: 'CAT-CABLE-1', product_category: 'Cables', brand: 'Elsewedy', model: 'DC 6mm', price_egp: 85 },
    ];
    for (const item of items) {
      const r = await callWorker(db, 'POST', '/products', item, adminToken);
      assert.equal(r.status, 201, `Failed creating ${item.product_id}`);
      const g = await callWorker(db, 'GET', `/products/${item.product_id}`);
      assert.equal(g.status, 200);
      assert.equal(g.data.product.specs_json, null);
    }
  });

  await test('9. Legacy edit preserves image_url, notes, availability, price_egp, warranty_years & owner_uid', async () => {
    const db = createMockD1(true);
    db._sqlite
      .prepare(
        `INSERT INTO products (
          product_id, product_category, brand, model, product_type, rated_power_kw, power_w,
          peak_efficiency_percent, pv_mppt_voltage_range_v, price_egp, warranty_years,
          weight_kg, image_url, notes, availability, owner_uid, supplier
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'LEGACY-FULL-1',
        'Inverters',
        'SMA',
        'Sunny Tripower 20kW',
        'On-Grid',
        20,
        20000,
        98.4,
        '200-800',
        120000,
        10,
        26,
        'https://cdn.enerjoo.com/legacy-sma.png',
        'وصف أصلي لمنتج قديم',
        'Limited',
        'sup-approved-1',
        'sup-approved-1'
      );

    // Partial PATCH touching ONLY one field — every other field must stay intact
    const patchRes = await callWorker(
      db,
      'PATCH',
      '/products/LEGACY-FULL-1',
      { max_pv_input_current_a: 25 },
      supplier1Token
    );
    assert.equal(patchRes.status, 200);
    const after = patchRes.data.product;
    assert.equal(after.image_url, 'https://cdn.enerjoo.com/legacy-sma.png');
    assert.equal(after.notes, 'وصف أصلي لمنتج قديم');
    assert.equal(after.availability, 'Limited');
    assert.equal(after.price_egp, 120000);
    assert.equal(after.warranty_years, 10);
    assert.equal(after.weight_kg, 26);
    assert.equal(after.rated_power_kw, 20);
    assert.equal(after.power_w, 20000);
    assert.equal(after.owner_uid, 'sup-approved-1');
    assert.equal(after.max_pv_input_current_a, 25);

    // Same-type edit (On-Grid -> On-Grid) preserving omitted shared columns
    const sameTypePut = await callWorker(
      db,
      'PUT',
      '/products/LEGACY-FULL-1',
      {
        product_type: 'On-Grid',
        specs_json: { phase: 'Three Phase', ip_rating: 'IP65' },
      },
      adminToken
    );
    assert.equal(sameTypePut.status, 200);
    const sameAfter = sameTypePut.data.product;
    assert.equal(sameAfter.image_url, 'https://cdn.enerjoo.com/legacy-sma.png');
    assert.equal(sameAfter.notes, 'وصف أصلي لمنتج قديم');
    assert.equal(sameAfter.availability, 'Limited');
    assert.equal(sameAfter.price_egp, 120000);
    assert.equal(sameAfter.rated_power_kw, 20);
    assert.equal(sameAfter.owner_uid, 'sup-approved-1');
    assert.equal(JSON.parse(sameAfter.specs_json).ip_rating, 'IP65');
  });

  await test('10. Full Pump Inverter E2E chain: Form -> mapProductToD1Payload -> server JSON -> Worker -> D1 -> GET -> mapD1ProductToProduct -> extract -> re-save', async () => {
    const db = createMockD1(true);

    // Step 1: Build payload as ProductForm does for a brand-new 5.5 HP Pump Inverter
    const state = {
      ...createEmptyInverterState(),
      inverterType: 'Pump Inverter' as const,
      phase: 'Three Phase' as const,
      hp: '5.5',
      pumpOutputType: 'AC Submersible Pump',
      pumpInputVoltageV: '300-800',
      pumpOutputVoltageV: '380',
      mpptRangeV: '350-750',
      maxPvDcVoltageV: '900',
      acInputSupport: 'yes' as const,
      dryRunProtection: 'yes' as const,
      waterLevelControl: 'no' as const,
    };
    assert.equal(validateInverterForm(state, 'ar').valid, true);
    const built = buildInverterPayload(state, null);

    const formProduct: any = {
      id: 'PUMP-E2E-1',
      name: 'INVT GD100 5.5HP',
      nameAr: 'INVT GD100 5.5HP',
      brand: 'INVT',
      category: 'inverters',
      price: 22500,
      power: built.powerWForProduct,
      hp: built.hpForProduct,
      efficiency: 0,
      warranty: 2,
      weight_kg: 5.2,
      image: 'https://cdn.enerjoo.com/pump-e2e.png',
      image_url: 'https://cdn.enerjoo.com/pump-e2e.png',
      description: 'إنفرتر طلمبة 5.5 حصان',
      notes: 'إنفرتر طلمبة 5.5 حصان',
      status: 'available',
      ...built.d1Fields,
      specs: built.specs,
      specs_json: built.specsJson,
      replace_specs_json: true,
    };

    // Step 2: mapProductToD1Payload (client -> Express)
    const d1Payload = mapProductToD1Payload(formProduct);
    assert.equal(d1Payload.rated_power_kw, undefined, 'HP Pump Inverter must NOT write rated_power_kw');
    assert.equal(d1Payload.power_w, undefined, 'HP Pump Inverter must NOT write power_w');
    assert.equal(d1Payload.product_type, 'Pump Inverter');

    // Step 3: Simulate server.ts serialization
    const serverBody = {
      ...d1Payload,
      product_id: 'PUMP-E2E-1',
      product_category: 'Inverters',
      model: 'GD100-5.5HP',
      specs_json: typeof d1Payload.specs_json === 'object' ? JSON.stringify(d1Payload.specs_json) : d1Payload.specs_json,
    };

    // Step 4: POST -> SQLite D1
    const postRes = await callWorker(db, 'POST', '/products', serverBody, supplier1Token);
    assert.equal(postRes.status, 201);

    // Step 5: GET from Worker -> check raw D1 row
    const get1 = await callWorker(db, 'GET', '/products/PUMP-E2E-1');
    assert.equal(get1.status, 200);
    const rawRow1 = get1.data.product;
    assert.equal(rawRow1.rated_power_kw, null, 'D1 rated_power_kw must remain NULL');
    assert.equal(rawRow1.power_w, null, 'D1 power_w must remain NULL');
    assert.equal(JSON.parse(rawRow1.specs_json).power_input_value, 5.5);
    assert.equal(JSON.parse(rawRow1.specs_json).power_input_unit, 'HP');

    // Step 6: mapD1ProductToProduct -> extractInitialInverterState (open edit form)
    const mapped1 = mapD1ProductToProduct(rawRow1);
    assert.equal(getPumpInverterHp(mapped1), 5.5);
    assert.equal(getEffectiveInverterPowerKw(mapped1), 4.103);
    assert.equal(getEffectiveInverterPowerW(mapped1), 4103);
    const reloadedState = extractInitialInverterState(mapped1);
    assert.equal(reloadedState.inverterType, 'Pump Inverter');
    assert.equal(reloadedState.hp, '5.5', 'Reloaded edit form MUST show original 5.5 HP (never converted kW)');
    assert.equal(reloadedState.powerKw, '');

    // Step 7: Re-save (edit price only) -> verify NO double conversion
    const built2 = buildInverterPayload(reloadedState, mapped1);
    const d1Payload2 = mapProductToD1Payload({
      id: 'PUMP-E2E-1',
      name: mapped1.name,
      brand: mapped1.brand,
      category: 'inverters',
      price: 23900,
      power: built2.powerWForProduct,
      hp: built2.hpForProduct,
      ...built2.d1Fields,
      specs: built2.specs,
      specs_json: built2.specsJson,
      replace_specs_json: true,
    } as any);
    const putRes = await callWorker(db, 'PUT', '/products/PUMP-E2E-1', d1Payload2, supplier1Token);
    assert.equal(putRes.status, 200);
    const rawRow2 = putRes.data.product;
    assert.equal(rawRow2.price_egp, 23900);
    assert.equal(rawRow2.rated_power_kw, null, 'Re-save must NOT populate rated_power_kw');
    assert.equal(rawRow2.power_w, null, 'Re-save must NOT populate power_w');
    const json2 = JSON.parse(rawRow2.specs_json);
    assert.equal(json2.power_input_value, 5.5, 'Re-save MUST keep original 5.5 HP (no double conversion)');
    assert.equal(json2.power_input_unit, 'HP');
    const mapped2 = mapD1ProductToProduct(rawRow2);
    assert.equal(getEffectiveInverterPowerKw(mapped2), 4.103);
    assert.equal(buildInverterDetailSpecs(mapped2, 'ar').some((s) => s.key === 'power_hp' && s.value.includes('5.5 HP') && s.value.includes('4.103 kW')), true);
  });

  await test('11. Switching Hybrid -> On-Grid and On-Grid -> Pump Inverter clears obsolete D1 columns while keeping general fields', async () => {
    const db = createMockD1(true);

    // Create Hybrid inverter with Hybrid-specific D1 columns
    const hybridState = {
      ...createEmptyInverterState(),
      inverterType: 'Hybrid' as const,
      phase: 'Single Phase' as const,
      powerKw: '6',
      mpptCount: '2',
      mpptRangeV: '120-500',
      maxPvArrayPowerKw: '9',
      batteryVoltageType: 'Low Voltage' as const,
      batteryVoltageRangeV: '40-60',
      maxBatteryChargeCurrentA: '120',
      maxBatteryDischargeCurrentA: '135',
      backupEpsPowerKw: '6',
      transferTimeMs: '10',
      batteryFreeOperation: 'yes' as const,
    };
    const hybridBuilt = buildInverterPayload(hybridState);
    const createRes = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'SWITCH-TEST-1',
        product_category: 'Inverters',
        brand: 'Deye',
        model: 'SUN-6K-SG03LP1',
        price_egp: 68000,
        warranty_years: 5,
        weight_kg: 21,
        image_url: 'https://cdn.enerjoo.com/deye.png',
        notes: 'ملاحظات عامة ثابتة',
        availability: 'Available',
        ...hybridBuilt.d1Fields,
        specs_json: hybridBuilt.specsJson,
      },
      supplier1Token
    );
    assert.equal(createRes.status, 201);

    // Switch Hybrid -> On-Grid (PUT)
    const onGridState = {
      ...createEmptyInverterState(),
      inverterType: 'On-Grid' as const,
      phase: 'Three Phase' as const,
      powerKw: '10',
      mpptCount: '2',
      mpptRangeV: '140-850',
      maxPvDcVoltageV: '1100',
      maxPvArrayPowerKw: '15',
      maxPvInputCurrentA: '16',
      maxAcOutputCurrentA: '15.2',
      peakEfficiencyPercent: '98.6',
      ipRating: 'IP65',
    };
    const onGridBuilt = buildInverterPayload(onGridState);
    const toOnGridRes = await callWorker(
      db,
      'PUT',
      '/products/SWITCH-TEST-1',
      {
        ...onGridBuilt.d1Fields,
        specs_json: onGridBuilt.specsJson,
        replace_specs_json: true,
      },
      supplier1Token
    );
    assert.equal(toOnGridRes.status, 200);
    const og = toOnGridRes.data.product;
    // Old Hybrid D1 columns MUST be NULL
    assert.equal(og.max_continuous_charge_current_a, null);
    assert.equal(og.max_continuous_discharge_current_a, null);
    assert.equal(og.max_output_power_kw, null);
    assert.equal(og.transfer_time_ms, null);
    // New On-Grid columns saved
    assert.equal(og.rated_power_kw, 10);
    assert.equal(og.power_w, 10000);
    assert.equal(og.max_pv_input_current_a, 16);
    assert.equal(og.peak_efficiency_percent, 98.6);
    // Old Hybrid JSON keys gone
    const ogJson = JSON.parse(og.specs_json);
    assert.equal('battery_voltage_type' in ogJson, false);
    assert.equal('battery_voltage_range' in ogJson, false);
    assert.equal('battery_free_operation' in ogJson, false);
    // Shared/general product metadata MUST be preserved
    assert.equal(og.price_egp, 68000);
    assert.equal(og.warranty_years, 5);
    assert.equal(og.weight_kg, 21);
    assert.equal(og.image_url, 'https://cdn.enerjoo.com/deye.png');
    assert.equal(og.notes, 'ملاحظات عامة ثابتة');
    assert.equal(og.availability, 'Available');
    assert.equal(og.owner_uid, 'sup-approved-1');

    // Switch On-Grid -> Pump Inverter (PUT)
    const pumpState = {
      ...createEmptyInverterState(),
      inverterType: 'Pump Inverter' as const,
      phase: 'Three Phase' as const,
      hp: '7.5',
      pumpOutputVoltageV: '380',
      dryRunProtection: 'yes' as const,
    };
    const pumpBuilt = buildInverterPayload(pumpState, og);
    assert.equal(pumpBuilt.powerWForProduct, 0, 'Must NOT carry old On-Grid powerW when switching to Pump Inverter');
    const toPumpRes = await callWorker(
      db,
      'PUT',
      '/products/SWITCH-TEST-1',
      {
        ...pumpBuilt.d1Fields,
        specs_json: pumpBuilt.specsJson,
        replace_specs_json: true,
      },
      supplier1Token
    );
    assert.equal(toPumpRes.status, 200);
    const pm = toPumpRes.data.product;
    // Old On-Grid D1 columns MUST be NULL (including rated_power_kw, power_w, mppt range left empty!)
    assert.equal(pm.rated_power_kw, null);
    assert.equal(pm.power_w, null);
    assert.equal(pm.max_pv_array_power_w, null);
    assert.equal(pm.max_pv_input_current_a, null);
    assert.equal(pm.peak_efficiency_percent, null);
    assert.equal(pm.efficiency_percent, null);
    assert.equal(pm.pv_mppt_voltage_range_v, null);
    assert.equal(pm.max_pv_open_circuit_voltage_v, null);
    // New Pump Inverter values saved
    assert.equal(pm.product_type, 'Pump Inverter');
    assert.equal(pm.ac_voltage_v, '380');
    const pmJson = JSON.parse(pm.specs_json);
    assert.equal(pmJson.power_input_value, 7.5);
    assert.equal(pmJson.power_input_unit, 'HP');
    assert.equal('ip_rating' in pmJson, false);
    assert.equal('mppt_count' in pmJson, false);
    // Shared/general product metadata STILL preserved
    assert.equal(pm.price_egp, 68000);
    assert.equal(pm.warranty_years, 5);
    assert.equal(pm.image_url, 'https://cdn.enerjoo.com/deye.png');
    assert.equal(pm.notes, 'ملاحظات عامة ثابتة');
    assert.equal(pm.owner_uid, 'sup-approved-1');
  });

  await test('12. POST /products ON CONFLICT respects replace_specs_json=true even when specs_json is null', async () => {
    const db = createMockD1(true);
    const r1 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'UPSERT-1',
        product_category: 'Inverters',
        brand: 'Growatt',
        model: 'SPH 6000',
        product_type: 'Hybrid',
        rated_power_kw: 6,
        power_w: 6000,
        max_continuous_charge_current_a: 66,
        price_egp: 55000,
        specs_json: { phase: 'Single Phase', battery_voltage_type: 'Low Voltage' },
      },
      adminToken
    );
    assert.equal(r1.status, 201);

    // Without replace_specs_json: null specs_json MUST preserve old specs_json (existing COALESCE behavior)
    const r2 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'UPSERT-1',
        product_category: 'Inverters',
        brand: 'Growatt',
        model: 'SPH 6000',
        product_type: 'Hybrid',
        price_egp: 56000,
        specs_json: null,
      },
      adminToken
    );
    assert.equal(r2.status, 201);
    const g2 = await callWorker(db, 'GET', '/products/UPSERT-1');
    assert.equal(JSON.parse(g2.data.product.specs_json).battery_voltage_type, 'Low Voltage');

    // WITH replace_specs_json: true and specs_json: null -> MUST clear specs_json to NULL
    const r3 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'UPSERT-1',
        product_category: 'Inverters',
        brand: 'Growatt',
        model: 'SPH 6000',
        product_type: 'Hybrid',
        price_egp: 57000,
        specs_json: null,
        replace_specs_json: true,
      },
      adminToken
    );
    assert.equal(r3.status, 201);
    const g3 = await callWorker(db, 'GET', '/products/UPSERT-1');
    assert.equal(g3.data.product.specs_json, null);

    // POST type switch Hybrid -> On-Grid with replace_specs_json: true clears Hybrid columns
    const r4 = await callWorker(
      db,
      'POST',
      '/products',
      {
        product_id: 'UPSERT-1',
        product_category: 'Inverters',
        brand: 'Growatt',
        model: 'MIN 6000TL-X',
        product_type: 'On-Grid',
        rated_power_kw: 6,
        power_w: 6000,
        price_egp: 35000,
        specs_json: { phase: 'Single Phase', ip_rating: 'IP65' },
        replace_specs_json: true,
      },
      adminToken
    );
    assert.equal(r4.status, 201);
    const g4 = await callWorker(db, 'GET', '/products/UPSERT-1');
    assert.equal(g4.data.product.max_continuous_charge_current_a, null);
    assert.equal(JSON.parse(g4.data.product.specs_json).ip_rating, 'IP65');
    assert.equal('battery_voltage_type' in JSON.parse(g4.data.product.specs_json), false);
  });

  await test('13. Power helpers, filters, compare & matching handle Pump Inverter (HP), missing, zero, NaN, and Infinity safely', () => {
    const pumpNewRaw: any = {
      id: 'PUMP-NEW-1',
      category: 'inverters',
      product_category: 'Inverters',
      product_type: 'Pump Inverter',
      brand: 'INVT',
      model: 'GD100-5.5HP',
      name: 'INVT Pump 5.5HP',
      price: 20000,
      power: 0,
      rated_power_kw: null,
      power_w: null,
      specs_json: JSON.stringify({ phase: 'Three Phase', power_input_value: 5.5, power_input_unit: 'HP' }),
      availability: 'Available',
    };
    const pumpBigRaw: any = {
      ...pumpNewRaw,
      id: 'PUMP-NEW-2',
      model: 'GD100-10HP',
      name: 'INVT Pump 10HP',
      price: 30000,
      specs_json: JSON.stringify({ phase: 'Three Phase', power_input_value: 10, power_input_unit: 'HP' }),
    };
    const missingPowerRaw: any = {
      id: 'INV-MISS-1',
      category: 'inverters',
      product_category: 'Inverters',
      product_type: 'On-Grid',
      brand: 'NoPower',
      model: 'NP-X',
      name: 'Unknown Power Inverter',
      price: 15000,
      power: 0,
      rated_power_kw: null,
      power_w: null,
      availability: 'Available',
    };
    const invalidPowerRaw: any = {
      ...missingPowerRaw,
      id: 'INV-BADPOW-1',
      power: NaN,
      rated_power_kw: Infinity,
      power_w: -500,
    };

    // Unified helpers
    assert.equal(getPumpInverterHp(pumpNewRaw), 5.5);
    assert.equal(getEffectiveInverterPowerKw(pumpNewRaw), 4.103);
    assert.equal(getEffectiveInverterPowerW(pumpNewRaw), 4103);
    assert.equal(getEffectiveInverterPowerKw(pumpBigRaw), 7.46);
    assert.equal(getInverterPowerRange(getEffectiveInverterPowerKw(pumpNewRaw)!), '≤ 5 kW');
    assert.equal(getInverterPowerRange(getEffectiveInverterPowerKw(pumpBigRaw)!), '5–10 kW');
    assert.equal(getEffectiveInverterPowerKw(missingPowerRaw), null);
    assert.equal(getEffectiveInverterPowerW(missingPowerRaw), null);
    assert.equal(getEffectiveInverterPowerKw(invalidPowerRaw), null);

    const inv1 = classifyInverter(pumpNewRaw);
    const inv2 = classifyInverter(pumpBigRaw);
    const invMiss = classifyInverter(missingPowerRaw);
    assert.equal(inv1.rated_power_kw, 4.103);
    assert.equal(inv2.rated_power_kw, 7.46);
    assert.equal(invMiss.rated_power_kw, 0);

    // Match against 4 kW Pump Inverter requirement
    const matchRes = matchInverters([inv1, inv2, invMiss], {
      type: 'Pump Inverter',
      rated_power_kw: 4,
      phase: 'Three Phase',
    });
    assert.equal(matchRes[0].product.id, 'PUMP-NEW-1');
    assert.equal(matchRes[0].isCompatible, true);

    // Recommendation engine MUST NOT produce Infinity or NaN even with missing/zero power products!
    const rec = buildAgentInverterRecommendation([invMiss, inv1, inv2], {
      phase: 'Three Phase',
    });
    assert.equal(rec.conversational_response_ar.includes('NaN'), false);
    assert.equal(rec.conversational_response_ar.includes('Infinity'), false);
    assert.equal(rec.best_value?.why_chosen_ar.includes('NaN'), false);
    assert.equal(rec.best_value?.why_chosen_ar.includes('Infinity'), false);
  });

  console.log(`\nALL ${passed}/${passed} INVERTER DYNAMIC FORM TESTS PASSED.`);
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
