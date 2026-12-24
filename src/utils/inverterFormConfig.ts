/**
 * Single Source of Truth for Enerjoo's dynamic Inverter form, validation,
 * payload filtering, D1 specs serialization, and ProductDetail display.
 *
 * Strictly scoped to the `inverters` category — does not affect panels,
 * batteries, pumps, cables, or other categories.
 */

import { InverterType, InverterPhase } from '../types/inverter';
import { classifyInverterType, classifyInverterPhase } from './inverterClassification';

export const HP_TO_KW_FACTOR = 0.746;

export const INVERTER_TYPE_OPTIONS: Array<{
  value: InverterType;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
}> = [
  {
    value: 'On-Grid',
    labelAr: 'On-Grid (متصل بالشبكة)',
    labelEn: 'On-Grid (Grid-Tied)',
    descriptionAr: 'يعمل مباشرة مع شبكة الكهرباء لتقليل الفاتورة بدون بطاريات.',
    descriptionEn: 'Operates directly with the utility grid without batteries.',
  },
  {
    value: 'Off-Grid',
    labelAr: 'Off-Grid (منفصل عن الشبكة)',
    labelEn: 'Off-Grid (Stand-Alone)',
    descriptionAr: 'يعمل بشكل مستقل مع بنك بطاريات للمناطق البعيدة أو انقطاع الكهرباء.',
    descriptionEn: 'Runs independently with battery storage.',
  },
  {
    value: 'Hybrid',
    labelAr: 'Hybrid (هايبرد / هجين)',
    labelEn: 'Hybrid (Grid + Battery)',
    descriptionAr: 'يجمع بين الشبكة والبطاريات مع مخرج طوارئ Backup/EPS.',
    descriptionEn: 'Combines grid-tie and battery backup with EPS output.',
  },
  {
    value: 'Pump Inverter',
    labelAr: 'Pump Inverter (إنفرتر طلمبات ري)',
    labelEn: 'Pump Inverter (Solar Pumping)',
    descriptionAr: 'مخصص لتشغيل طلمبات ومواتير الري بالحصان (HP).',
    descriptionEn: 'Dedicated solar pumping / VFD rated in horsepower (HP).',
  },
];

export const INVERTER_PHASE_OPTIONS: Array<{
  value: InverterPhase;
  labelAr: string;
  labelEn: string;
}> = [
  { value: 'Single Phase', labelAr: 'Single Phase (1 Phase)', labelEn: 'Single Phase (1 Phase)' },
  { value: 'Three Phase', labelAr: 'Three Phase (3 Phase)', labelEn: 'Three Phase (3 Phase)' },
];

export const IP_RATING_OPTIONS = ['IP65', 'IP66', 'IP54', 'IP21', 'IP20', 'IP67'] as const;

export const BATTERY_VOLTAGE_TYPE_OPTIONS: Array<{
  value: 'Low Voltage' | 'High Voltage';
  labelAr: string;
  labelEn: string;
}> = [
  { value: 'Low Voltage', labelAr: 'Low Voltage (جهد منخفض)', labelEn: 'Low Voltage' },
  { value: 'High Voltage', labelAr: 'High Voltage (جهد مرتفع)', labelEn: 'High Voltage' },
];

export const PUMP_OUTPUT_TYPE_OPTIONS: Array<{
  value: string;
  labelAr: string;
  labelEn: string;
}> = [
  { value: 'AC Submersible Pump', labelAr: 'طلمبة غاطسة AC', labelEn: 'AC Submersible Pump' },
  { value: 'Surface AC Pump', labelAr: 'طلمبة سطحية AC', labelEn: 'Surface AC Pump' },
  { value: 'Deep Well Pump', labelAr: 'طلمبة آبار عميقة', labelEn: 'Deep Well Pump' },
  { value: 'Induction Motor', labelAr: 'موتور حثي (Induction Motor)', labelEn: 'Induction Motor' },
  { value: 'BLDC / PMSM Pump', labelAr: 'طلمبة BLDC / PMSM', labelEn: 'BLDC / PMSM Pump' },
];

export const YES_NO_OPTIONS = [
  { value: 'yes', labelAr: 'نعم (Yes)', labelEn: 'Yes' },
  { value: 'no', labelAr: 'لا (No)', labelEn: 'No' },
] as const;

export type YesNoValue = '' | 'yes' | 'no';

export interface InverterDynamicFormState {
  inverterType: InverterType;
  phase: InverterPhase;
  // Power input (kW for On-Grid / Off-Grid / Hybrid, HP for Pump Inverter)
  powerKw: string;
  hp: string;

  // Shared MPPT & DC inputs (shown only on types that include them)
  mpptCount: string;
  mpptRangeV: string;
  maxPvDcVoltageV: string;
  maxPvArrayPowerKw: string;

  // On-Grid specific
  maxPvInputCurrentA: string;
  maxAcOutputCurrentA: string;
  peakEfficiencyPercent: string;
  ipRating: string;

  // Off-Grid specific
  batteryNominalVoltageV: string;
  maxSolarChargerCurrentA: string;
  maxAcChargerCurrentA: string;
  surgePowerValue: string;
  surgePowerUnit: 'W' | 'kW';
  parallelCapable: YesNoValue;

  // Hybrid specific
  batteryVoltageType: '' | 'Low Voltage' | 'High Voltage';
  batteryVoltageRangeV: string;
  maxBatteryChargeCurrentA: string;
  maxBatteryDischargeCurrentA: string;
  backupEpsPowerKw: string;
  transferTimeMs: string;
  batteryFreeOperation: YesNoValue;

  // Pump Inverter specific
  pumpOutputType: string;
  pumpInputVoltageV: string;
  pumpOutputVoltageV: string;
  acInputSupport: YesNoValue;
  dryRunProtection: YesNoValue;
  waterLevelControl: YesNoValue;
}

/**
 * Exact HP -> kW conversion formula required by Enerjoo:
 * kW = HP * 0.746 (rounded to 3 decimal places for display, e.g. 5.5 -> 4.103).
 */
export function convertHpToKw(hp: number | string | null | undefined): number | null {
  if (hp === null || hp === undefined || hp === '') return null;
  const num = typeof hp === 'number' ? hp : parseFloat(String(hp).trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number((num * HP_TO_KW_FACTOR).toFixed(3));
}

export function formatCalculatedKw(hp: number | string | null | undefined): string {
  const kw = convertHpToKw(hp);
  if (kw === null) return '';
  return kw.toString();
}

export function parseYesNo(val: unknown): YesNoValue {
  if (val === true || val === 'yes' || val === 'Yes' || val === 'true') return 'yes';
  if (val === false || val === 'no' || val === 'No' || val === 'false') return 'no';
  return '';
}

export function yesNoToBoolean(val: YesNoValue): boolean | undefined {
  if (val === 'yes') return true;
  if (val === 'no') return false;
  return undefined;
}

function toCleanStr(val: unknown): string {
  if (val === undefined || val === null) return '';
  const s = String(val).trim();
  if (!s || s === 'Unknown' || s === 'N/A' || s === 'null' || s === 'undefined') return '';
  return s;
}

function stripNumericSuffix(val: unknown): string {
  const s = toCleanStr(val);
  if (!s) return '';
  const m = s.match(/^(\d+(?:\.\d+)?)/);
  return m ? m[1] : s;
}

/**
 * Safely parses `specs_json` stored as a JSON string or object on a D1 row.
 */
export function parseSpecsJsonColumn(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, any>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Resolves the InverterType strictly from explicit saved fields first,
 * falling back to the legacy classifier for old products.
 */
export function resolveInverterType(product: any): InverterType {
  if (!product) return 'On-Grid';
  const specsJson = parseSpecsJsonColumn(product.specs_json);
  const explicit =
    product.product_type ||
    specsJson.inverter_type ||
    product.specs?.inverterType ||
    product.specs?.inverter_type ||
    product.specs?.productType ||
    product.specs?.type;

  if (typeof explicit === 'string') {
    const clean = explicit.trim();
    if (clean === 'On-Grid' || clean === 'Off-Grid' || clean === 'Hybrid' || clean === 'Pump Inverter') {
      return clean;
    }
  }
  return classifyInverterType(product);
}

/**
 * Resolves Phase strictly from explicit saved fields first,
 * falling back to the legacy classifier for old products.
 */
export function resolveInverterPhase(product: any): InverterPhase {
  if (!product) return 'Three Phase';
  const specsJson = parseSpecsJsonColumn(product.specs_json);
  const explicit =
    specsJson.phase ||
    product.specs?.phase ||
    product.phase;
  if (explicit === 'Single Phase' || explicit === 'Three Phase') {
    return explicit;
  }
  return classifyInverterPhase(product);
}

export function createEmptyInverterState(): InverterDynamicFormState {
  return {
    inverterType: 'On-Grid',
    phase: 'Three Phase',
    powerKw: '',
    hp: '',
    mpptCount: '',
    mpptRangeV: '',
    maxPvDcVoltageV: '',
    maxPvArrayPowerKw: '',
    maxPvInputCurrentA: '',
    maxAcOutputCurrentA: '',
    peakEfficiencyPercent: '',
    ipRating: '',
    batteryNominalVoltageV: '',
    maxSolarChargerCurrentA: '',
    maxAcChargerCurrentA: '',
    surgePowerValue: '',
    surgePowerUnit: 'W',
    parallelCapable: '',
    batteryVoltageType: '',
    batteryVoltageRangeV: '',
    maxBatteryChargeCurrentA: '',
    maxBatteryDischargeCurrentA: '',
    backupEpsPowerKw: '',
    transferTimeMs: '',
    batteryFreeOperation: '',
    pumpOutputType: '',
    pumpInputVoltageV: '',
    pumpOutputVoltageV: '',
    acInputSupport: '',
    dryRunProtection: '',
    waterLevelControl: '',
  };
}

/**
 * Hydrates the dynamic Inverter form state when editing an existing product
 * (supporting both newly structured products and legacy D1 products).
 */
export function extractInitialInverterState(data?: any | null): InverterDynamicFormState {
  if (!data) return createEmptyInverterState();

  const specs = data.specs || {};
  const specsJson = parseSpecsJsonColumn(data.specs_json);

  const inverterType = resolveInverterType(data);
  const phase = resolveInverterPhase(data);

  // Power input: preserve original HP if saved as HP, never confuse calculated kW with user-entered kW
  let hp = '';
  if (specsJson.power_input_unit === 'HP' && specsJson.power_input_value !== undefined) {
    hp = toCleanStr(specsJson.power_input_value);
  } else {
    hp = stripNumericSuffix(
      specsJson.hp ?? data.hp ?? specs.hp ?? specs.horsepower ?? specs.horsePower ?? specs.pumpHorsepower ?? ''
    );
  }

  let powerKw = '';
  if (specsJson.power_input_unit === 'kW' && specsJson.power_input_value !== undefined) {
    powerKw = toCleanStr(specsJson.power_input_value);
  } else if (inverterType !== 'Pump Inverter') {
    const rawKw = data.rated_power_kw ?? specs.ratedPowerKw ?? specs.powerKw;
    if (rawKw !== undefined && rawKw !== null && rawKw !== '' && Number(rawKw) > 0) {
      powerKw = stripNumericSuffix(rawKw);
    } else if (data.power && Number(data.power) > 0) {
      powerKw = String(Number((Number(data.power) / 1000).toFixed(3)));
    }
  } else if (data.rated_power_kw && Number(data.rated_power_kw) > 0 && !hp) {
    // Legacy Pump Inverter stored only in kW: leave hp blank so user sees it explicitly without silent fake HP
    powerKw = stripNumericSuffix(data.rated_power_kw);
  }

  const maxPvArrayPowerKwRaw =
    specsJson.max_pv_array_power_kw ??
    specs.maxPvArrayPowerKw ??
    (data.max_pv_array_power_w || specs.maxPvArrayPowerW
      ? Number((Number(data.max_pv_array_power_w ?? specs.maxPvArrayPowerW) / 1000).toFixed(3))
      : '');

  const rawSurgeW = data.surge_power_w ?? specs.surgePowerW;
  let surgePowerValue = '';
  let surgePowerUnit: 'W' | 'kW' = 'W';
  if (specsJson.surge_power_unit === 'kW') {
    surgePowerUnit = 'kW';
    if (specsJson.surge_power_value !== undefined) {
      surgePowerValue = toCleanStr(specsJson.surge_power_value);
    } else if (rawSurgeW !== undefined && rawSurgeW !== null && rawSurgeW !== '' && Number(rawSurgeW) > 0) {
      surgePowerValue = String(Number((Number(rawSurgeW) / 1000).toFixed(3)));
    }
  } else if (specsJson.surge_power_value !== undefined && specsJson.surge_power_unit) {
    surgePowerValue = toCleanStr(specsJson.surge_power_value);
    surgePowerUnit = 'W';
  } else if (rawSurgeW !== undefined && rawSurgeW !== null && rawSurgeW !== '' && Number(rawSurgeW) > 0) {
    surgePowerValue = stripNumericSuffix(rawSurgeW);
    surgePowerUnit = 'W';
  }

  const peakEffRaw =
    data.peak_efficiency_percent ??
    specsJson.peak_efficiency_percent ??
    specs.peakEfficiency ??
    (data.efficiency_percent && Number(data.efficiency_percent) > 0 ? data.efficiency_percent : undefined) ??
    (data.efficiency && Number(data.efficiency) > 0 ? data.efficiency : '');

  return {
    inverterType,
    phase,
    powerKw,
    hp,
    mpptCount: stripNumericSuffix(
      specsJson.mppt_count ?? specs.mpptCount ?? specs.numberOfMppt ?? data.mppt_count ?? ''
    ),
    mpptRangeV: toCleanStr(
      data.pv_mppt_voltage_range_v ?? specs.pvMpptVoltageRangeV ?? specs.mppt ?? specs.mpptVoltageRange
    ),
    maxPvDcVoltageV: stripNumericSuffix(
      data.max_pv_open_circuit_voltage_v ?? specs.maxPvOpenCircuitVoltageV ?? specs.maxPvVoltage ?? ''
    ),
    maxPvArrayPowerKw: toCleanStr(maxPvArrayPowerKwRaw),
    maxPvInputCurrentA: stripNumericSuffix(
      data.max_pv_input_current_a ?? specsJson.max_pv_input_current_a ?? specs.maxPvInputCurrentA ?? ''
    ),
    maxAcOutputCurrentA: stripNumericSuffix(
      specsJson.max_ac_output_current_a ?? specs.maxAcOutputCurrentA ?? ''
    ),
    peakEfficiencyPercent: stripNumericSuffix(peakEffRaw),
    ipRating: toCleanStr(specsJson.ip_rating ?? specs.ipRating),
    batteryNominalVoltageV: stripNumericSuffix(
      data.battery_voltage_v ?? data.nominal_voltage_v ?? specs.batteryVoltageV ?? specs.nominalVoltage ?? ''
    ),
    maxSolarChargerCurrentA: stripNumericSuffix(
      data.max_solar_charger_current_a ?? specsJson.max_solar_charger_current_a ?? specs.maxSolarChargerCurrentA ?? ''
    ),
    maxAcChargerCurrentA: stripNumericSuffix(
      data.max_ac_charger_current_a ?? specsJson.max_ac_charger_current_a ?? specs.maxAcChargerCurrentA ?? ''
    ),
    surgePowerValue,
    surgePowerUnit,
    parallelCapable: parseYesNo(specsJson.parallel_capable ?? specs.parallelCapable),
    batteryVoltageType:
      specsJson.battery_voltage_type === 'Low Voltage' || specsJson.battery_voltage_type === 'High Voltage'
        ? specsJson.battery_voltage_type
        : specs.batteryVoltageType === 'Low Voltage' || specs.batteryVoltageType === 'High Voltage'
        ? specs.batteryVoltageType
        : '',
    batteryVoltageRangeV: toCleanStr(specsJson.battery_voltage_range ?? specs.batteryVoltageRange),
    maxBatteryChargeCurrentA: stripNumericSuffix(
      data.max_continuous_charge_current_a ?? specsJson.max_continuous_charge_current_a ?? specs.maxContinuousChargeCurrentA ?? ''
    ),
    maxBatteryDischargeCurrentA: stripNumericSuffix(
      data.max_continuous_discharge_current_a ?? specsJson.max_continuous_discharge_current_a ?? specs.maxContinuousDischargeCurrentA ?? ''
    ),
    backupEpsPowerKw: stripNumericSuffix(
      data.max_output_power_kw ?? specsJson.backup_eps_power_kw ?? specs.maxOutputPowerKw ?? specs.backupEpsPowerKw ?? ''
    ),
    transferTimeMs: stripNumericSuffix(
      data.transfer_time_ms ?? specsJson.transfer_time_ms ?? specs.transferTimeMs ?? ''
    ),
    batteryFreeOperation: parseYesNo(specsJson.battery_free_operation ?? specs.batteryFreeOperation),
    pumpOutputType: toCleanStr(specsJson.pump_output_type ?? specs.pumpOutputType),
    pumpInputVoltageV: toCleanStr(specsJson.pump_input_voltage_v ?? specs.pumpInputVoltageV),
    pumpOutputVoltageV: toCleanStr(
      specsJson.pump_output_voltage_v ?? specs.pumpOutputVoltageV ?? (inverterType === 'Pump Inverter' ? data.ac_voltage_v ?? specs.acVoltageV : '')
    ),
    acInputSupport: parseYesNo(specsJson.ac_input_support ?? specs.acInputSupport),
    dryRunProtection: parseYesNo(specsJson.dry_run_protection ?? specs.dryRunProtection),
    waterLevelControl: parseYesNo(specsJson.water_level_control ?? specs.waterLevelControl),
  };
}

export interface InverterValidationResult {
  valid: boolean;
  errorMessage?: string;
  field?: string;
}

function parseOptionalPositiveNumber(
  raw: string,
  labelAr: string,
  labelEn: string,
  lang: 'ar' | 'en',
  opts: { required?: boolean; integerOnly?: boolean; allowZero?: boolean } = {}
): { ok: boolean; value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (opts.required) {
      return {
        ok: false,
        value: null,
        error: lang === 'ar' ? `حقل "${labelAr}" مطلوب.` : `"${labelEn}" is required.`,
      };
    }
    return { ok: true, value: null };
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    return {
      ok: false,
      value: null,
      error:
        lang === 'ar'
          ? `القيمة في حقل "${labelAr}" يجب أن تكون رقماً صحيحاً صالحاً.`
          : `"${labelEn}" must be a valid number.`,
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return {
      ok: false,
      value: null,
      error:
        lang === 'ar'
          ? `القيمة في حقل "${labelAr}" غير صالحة.`
          : `"${labelEn}" is invalid.`,
    };
  }
  if (num < 0 || (!opts.allowZero && num === 0)) {
    return {
      ok: false,
      value: null,
      error:
        lang === 'ar'
          ? `القيمة في حقل "${labelAr}" يجب أن تكون ${opts.allowZero ? 'صفر أو أكبر (بدون قيم سالبة)' : 'أكبر من صفر (بدون قيم سالبة)'}.`
          : `"${labelEn}" must be ${opts.allowZero ? 'zero or greater' : 'greater than zero'}.`,
    };
  }
  if (opts.integerOnly && !Number.isInteger(num)) {
    return {
      ok: false,
      value: null,
      error:
        lang === 'ar'
          ? `القيمة في حقل "${labelAr}" يجب أن تكون رقماً صحيحاً بدون كسور.`
          : `"${labelEn}" must be an integer.`,
    };
  }
  return { ok: true, value: num };
}

/**
 * Validates ONLY the fields relevant to the currently selected InverterType.
 * Hidden fields from other types are never validated or sent.
 */
export function validateInverterForm(
  state: InverterDynamicFormState,
  lang: 'ar' | 'en'
): InverterValidationResult {
  const type = state.inverterType;

  // Power validation
  if (type === 'Pump Inverter') {
    const hpCheck = parseOptionalPositiveNumber(state.hp, 'القدرة بالحصان (HP)', 'Power (HP)', lang, {
      required: true,
    });
    if (!hpCheck.ok) return { valid: false, field: 'hp', errorMessage: hpCheck.error };
  } else {
    const kwCheck = parseOptionalPositiveNumber(state.powerKw, 'القدرة بالكيلووات (kW)', 'Power (kW)', lang, {
      required: true,
    });
    if (!kwCheck.ok) return { valid: false, field: 'powerKw', errorMessage: kwCheck.error };
  }

  // Type-specific optional numeric validations
  if (type === 'On-Grid') {
    const checks = [
      parseOptionalPositiveNumber(state.mpptCount, 'عدد MPPT', 'MPPT Count', lang, { integerOnly: true }),
      parseOptionalPositiveNumber(state.maxPvDcVoltageV, 'أقصى جهد دخل DC (V)', 'Max DC Input Voltage (V)', lang),
      parseOptionalPositiveNumber(state.maxPvArrayPowerKw, 'أقصى قدرة ألواح PV (kW)', 'Max PV Array Power (kW)', lang),
      parseOptionalPositiveNumber(state.maxPvInputCurrentA, 'أقصى تيار دخل لكل MPPT (A)', 'Max Input Current per MPPT (A)', lang),
      parseOptionalPositiveNumber(state.maxAcOutputCurrentA, 'أقصى تيار خرج AC (A)', 'Max AC Output Current (A)', lang),
      parseOptionalPositiveNumber(state.peakEfficiencyPercent, 'الكفاءة القصوى (%)', 'Max Efficiency (%)', lang),
    ];
    for (const c of checks) if (!c.ok) return { valid: false, errorMessage: c.error };
    const eff = state.peakEfficiencyPercent.trim() ? Number(state.peakEfficiencyPercent.trim()) : null;
    if (eff !== null && eff > 100) {
      return {
        valid: false,
        field: 'peakEfficiencyPercent',
        errorMessage: lang === 'ar' ? 'الكفاءة القصوى يجب ألا تتجاوز 100%.' : 'Max efficiency cannot exceed 100%.',
      };
    }
  } else if (type === 'Off-Grid') {
    const checks = [
      parseOptionalPositiveNumber(state.batteryNominalVoltageV, 'جهد البطارية الاسمي (V)', 'Nominal Battery Voltage (V)', lang),
      parseOptionalPositiveNumber(state.maxPvArrayPowerKw, 'أقصى قدرة دخل الألواح (kW)', 'Max PV Input Power (kW)', lang),
      parseOptionalPositiveNumber(state.mpptCount, 'عدد MPPT', 'MPPT Count', lang, { integerOnly: true }),
      parseOptionalPositiveNumber(state.maxSolarChargerCurrentA, 'أقصى تيار الشحن الشمسي (A)', 'Max Solar Charge Current (A)', lang),
      parseOptionalPositiveNumber(state.maxAcChargerCurrentA, 'أقصى تيار شحن AC (A)', 'Max AC Charge Current (A)', lang),
      parseOptionalPositiveNumber(
        state.surgePowerValue,
        `قدرة الاندفاع Surge (${state.surgePowerUnit})`,
        `Surge Power (${state.surgePowerUnit})`,
        lang
      ),
    ];
    for (const c of checks) if (!c.ok) return { valid: false, errorMessage: c.error };
  } else if (type === 'Hybrid') {
    const checks = [
      parseOptionalPositiveNumber(state.maxBatteryChargeCurrentA, 'أقصى تيار شحن البطارية (A)', 'Max Battery Charge Current (A)', lang),
      parseOptionalPositiveNumber(state.maxBatteryDischargeCurrentA, 'أقصى تيار تفريغ البطارية (A)', 'Max Battery Discharge Current (A)', lang),
      parseOptionalPositiveNumber(state.mpptCount, 'عدد MPPT', 'MPPT Count', lang, { integerOnly: true }),
      parseOptionalPositiveNumber(state.maxPvArrayPowerKw, 'أقصى قدرة دخل الألواح (kW)', 'Max PV Input Power (kW)', lang),
      parseOptionalPositiveNumber(state.backupEpsPowerKw, 'قدرة خرج Backup/EPS (kW)', 'Backup/EPS Output Power (kW)', lang),
      parseOptionalPositiveNumber(state.transferTimeMs, 'زمن التحويل (ms)', 'Transfer Time (ms)', lang, { allowZero: true }),
    ];
    for (const c of checks) if (!c.ok) return { valid: false, errorMessage: c.error };
  } else if (type === 'Pump Inverter') {
    const checks = [
      parseOptionalPositiveNumber(state.maxPvDcVoltageV, 'أقصى جهد دخل DC (V)', 'Max DC Input Voltage (V)', lang),
    ];
    for (const c of checks) if (!c.ok) return { valid: false, errorMessage: c.error };
  }

  return { valid: true };
}

function toNumOrUndef(raw: string): number | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function toStrOrUndef(raw: string): string | undefined {
  const s = raw.trim();
  return s.length > 0 ? s : undefined;
}

/**
 * Builds the strictly scoped Inverter payload for saving.
 * ONLY fields belonging to `state.inverterType` are included so other types'
 * fields are NEVER sent or overwritten.
 *
 * Crucial Pump Inverter power rule:
 * - Saves user-entered HP in `specs_json.power_input_value` + `power_input_unit: 'HP'`.
 * - Does NOT save the calculated `HP * 0.746` kW value as a user-entered `kW` rating.
 * - Preserves existing `rated_power_kw` / `power_w` on legacy products if already present.
 */
export function buildInverterPayload(
  state: InverterDynamicFormState,
  existingProduct?: any | null
): {
  d1Fields: Record<string, any>;
  specs: Record<string, any>;
  specsJson: Record<string, any>;
  powerWForProduct: number;
  efficiencyForProduct: number;
  hpForProduct: number | undefined;
} {
  const type = state.inverterType;
  const d1Fields: Record<string, any> = {
    product_type: type,
  };
  const specs: Record<string, any> = {
    type,
    productType: type,
    inverterType: type,
    phase: state.phase,
    batterySupport: type === 'Hybrid' || type === 'Off-Grid',
  };
  const specsJson: Record<string, any> = {
    schema_version: 1,
    phase: state.phase,
  };

  let powerWForProduct = 0;
  let efficiencyForProduct = 0;
  let hpForProduct: number | undefined = undefined;

  if (type === 'Pump Inverter') {
    const hpNum = toNumOrUndef(state.hp);
    hpForProduct = hpNum;
    if (hpNum !== undefined) {
      specsJson.power_input_value = hpNum;
      specsJson.power_input_unit = 'HP';
      specs.hp = hpNum;
      specs.powerInputValue = hpNum;
      specs.powerInputUnit = 'HP';
    }
    // DO NOT write calculated HP * 0.746 into rated_power_kw or power_w.
    // Preserve any existing rated_power_kw / power_w ONLY on same-type legacy Pump Inverter edits.
    if (
      existingProduct &&
      resolveInverterType(existingProduct) === 'Pump Inverter' &&
      existingProduct.power &&
      Number(existingProduct.power) > 0
    ) {
      powerWForProduct = Number(existingProduct.power);
    }

    const pumpOutType = toStrOrUndef(state.pumpOutputType);
    if (pumpOutType) {
      specs.pumpOutputType = pumpOutType;
      specsJson.pump_output_type = pumpOutType;
    }
    const pumpInV = toStrOrUndef(state.pumpInputVoltageV);
    if (pumpInV) {
      specs.pumpInputVoltageV = pumpInV;
      specsJson.pump_input_voltage_v = pumpInV;
    }
    const pumpOutV = toStrOrUndef(state.pumpOutputVoltageV);
    if (pumpOutV) {
      // Stored strictly in existing D1 column `ac_voltage_v` (no duplication in specs_json)
      d1Fields.ac_voltage_v = pumpOutV;
      specs.pumpOutputVoltageV = pumpOutV;
      specs.acVoltageV = pumpOutV;
    }
    const mppt = toStrOrUndef(state.mpptRangeV);
    if (mppt) {
      d1Fields.pv_mppt_voltage_range_v = mppt;
      specs.pvMpptVoltageRangeV = mppt;
      specs.mppt = mppt;
    }
    const maxDcV = toNumOrUndef(state.maxPvDcVoltageV);
    if (maxDcV !== undefined) {
      d1Fields.max_pv_open_circuit_voltage_v = maxDcV;
      specs.maxPvOpenCircuitVoltageV = maxDcV;
      specs.maxPvVoltage = maxDcV;
    }
    const acIn = yesNoToBoolean(state.acInputSupport);
    if (acIn !== undefined) {
      specs.acInputSupport = acIn;
      specsJson.ac_input_support = acIn;
    }
    const dryRun = yesNoToBoolean(state.dryRunProtection);
    if (dryRun !== undefined) {
      specs.dryRunProtection = dryRun;
      specsJson.dry_run_protection = dryRun;
    }
    const waterLvl = yesNoToBoolean(state.waterLevelControl);
    if (waterLvl !== undefined) {
      specs.waterLevelControl = waterLvl;
      specsJson.water_level_control = waterLvl;
    }
  } else {
    // On-Grid / Off-Grid / Hybrid share kW power input stored in existing D1 columns
    const kwNum = toNumOrUndef(state.powerKw);
    if (kwNum !== undefined) {
      d1Fields.rated_power_kw = kwNum;
      d1Fields.power_w = Math.round(kwNum * 1000);
      powerWForProduct = Math.round(kwNum * 1000);
      specs.ratedPowerKw = kwNum;
      specs.powerKw = kwNum;
      specs.powerInputValue = kwNum;
      specs.powerInputUnit = 'kW';
      // Only store unit metadata in specs_json — numeric value lives in `rated_power_kw` / `power_w`
      specsJson.power_input_unit = 'kW';
    }

    const mpptCount = toNumOrUndef(state.mpptCount);
    if (mpptCount !== undefined) {
      specs.mpptCount = mpptCount;
      specs.numberOfMppt = mpptCount;
      specsJson.mppt_count = mpptCount;
    }
    const mppt = toStrOrUndef(state.mpptRangeV);
    if (mppt) {
      d1Fields.pv_mppt_voltage_range_v = mppt;
      specs.pvMpptVoltageRangeV = mppt;
      specs.mppt = mppt;
    }
    const maxPvKw = toNumOrUndef(state.maxPvArrayPowerKw);
    if (maxPvKw !== undefined) {
      // Stored strictly in existing D1 column `max_pv_array_power_w`
      d1Fields.max_pv_array_power_w = Math.round(maxPvKw * 1000);
      specs.maxPvArrayPowerKw = maxPvKw;
      specs.maxPvArrayPowerW = Math.round(maxPvKw * 1000);
    }

    if (type === 'On-Grid') {
      const maxDcV = toNumOrUndef(state.maxPvDcVoltageV);
      if (maxDcV !== undefined) {
        d1Fields.max_pv_open_circuit_voltage_v = maxDcV;
        specs.maxPvOpenCircuitVoltageV = maxDcV;
        specs.maxPvVoltage = maxDcV;
      }
      const maxPvCurr = toNumOrUndef(state.maxPvInputCurrentA);
      if (maxPvCurr !== undefined) {
        // Stored strictly in existing D1 column `max_pv_input_current_a`
        d1Fields.max_pv_input_current_a = maxPvCurr;
        specs.maxPvInputCurrentA = maxPvCurr;
      }
      const maxAcCurr = toNumOrUndef(state.maxAcOutputCurrentA);
      if (maxAcCurr !== undefined) {
        specs.maxAcOutputCurrentA = maxAcCurr;
        specs.current = maxAcCurr;
        specsJson.max_ac_output_current_a = maxAcCurr;
      }
      const peakEff = toNumOrUndef(state.peakEfficiencyPercent);
      if (peakEff !== undefined) {
        // Stored strictly in existing D1 columns `peak_efficiency_percent` / `efficiency_percent`
        d1Fields.peak_efficiency_percent = peakEff;
        d1Fields.efficiency_percent = peakEff;
        efficiencyForProduct = peakEff;
        specs.peakEfficiency = peakEff;
        specs.efficiency = peakEff;
      }
      const ip = toStrOrUndef(state.ipRating);
      if (ip) {
        specs.ipRating = ip;
        specsJson.ip_rating = ip;
      }
    } else if (type === 'Off-Grid') {
      const batV = toNumOrUndef(state.batteryNominalVoltageV);
      if (batV !== undefined) {
        d1Fields.battery_voltage_v = batV;
        d1Fields.nominal_voltage_v = batV;
        specs.batteryVoltageV = batV;
        specs.nominalVoltage = batV;
      }
      const solarChg = toNumOrUndef(state.maxSolarChargerCurrentA);
      if (solarChg !== undefined) {
        // Stored strictly in existing D1 column `max_solar_charger_current_a`
        d1Fields.max_solar_charger_current_a = solarChg;
        specs.maxSolarChargerCurrentA = solarChg;
      }
      const acChg = toNumOrUndef(state.maxAcChargerCurrentA);
      if (acChg !== undefined) {
        // Stored strictly in existing D1 column `max_ac_charger_current_a`
        d1Fields.max_ac_charger_current_a = acChg;
        specs.maxAcChargerCurrentA = acChg;
      }
      const surgeVal = toNumOrUndef(state.surgePowerValue);
      if (surgeVal !== undefined) {
        const surgeW = state.surgePowerUnit === 'kW' ? Math.round(surgeVal * 1000) : surgeVal;
        d1Fields.surge_power_w = surgeW;
        specs.surgePowerW = surgeW;
        specsJson.surge_power_unit = state.surgePowerUnit;
        if (state.surgePowerUnit === 'kW') {
          specsJson.surge_power_value = surgeVal;
        }
      }
      const parallel = yesNoToBoolean(state.parallelCapable);
      if (parallel !== undefined) {
        specs.parallelCapable = parallel;
        specsJson.parallel_capable = parallel;
      }
    } else if (type === 'Hybrid') {
      if (state.batteryVoltageType) {
        specs.batteryVoltageType = state.batteryVoltageType;
        specsJson.battery_voltage_type = state.batteryVoltageType;
      }
      const batRange = toStrOrUndef(state.batteryVoltageRangeV);
      if (batRange) {
        specs.batteryVoltageRange = batRange;
        specsJson.battery_voltage_range = batRange;
      }
      const batChg = toNumOrUndef(state.maxBatteryChargeCurrentA);
      if (batChg !== undefined) {
        // Stored strictly in existing D1 column `max_continuous_charge_current_a`
        d1Fields.max_continuous_charge_current_a = batChg;
        specs.maxContinuousChargeCurrentA = batChg;
      }
      const batDis = toNumOrUndef(state.maxBatteryDischargeCurrentA);
      if (batDis !== undefined) {
        // Stored strictly in existing D1 column `max_continuous_discharge_current_a`
        d1Fields.max_continuous_discharge_current_a = batDis;
        specs.maxContinuousDischargeCurrentA = batDis;
      }
      const epsKw = toNumOrUndef(state.backupEpsPowerKw);
      if (epsKw !== undefined) {
        // Stored strictly in existing D1 column `max_output_power_kw`
        d1Fields.max_output_power_kw = epsKw;
        specs.maxOutputPowerKw = epsKw;
        specs.backupEpsPowerKw = epsKw;
      }
      const transferMs = toNumOrUndef(state.transferTimeMs);
      if (transferMs !== undefined) {
        // Stored strictly in existing D1 column `transfer_time_ms`
        d1Fields.transfer_time_ms = transferMs;
        specs.transferTimeMs = transferMs;
      }
      const batFree = yesNoToBoolean(state.batteryFreeOperation);
      if (batFree !== undefined) {
        specs.batteryFreeOperation = batFree;
        specsJson.battery_free_operation = batFree;
      }
    }
  }

  return {
    d1Fields,
    specs,
    specsJson,
    powerWForProduct,
    efficiencyForProduct,
    hpForProduct,
  };
}

export interface InverterDisplaySpecItem {
  key: string;
  label: string;
  value: string;
}

/**
 * Returns strictly the populated, type-appropriate specs for ProductDetail.
 * Never shows blank/missing values or specs belonging to other inverter types.
 */
export function buildInverterDetailSpecs(product: any, lang: 'ar' | 'en'): InverterDisplaySpecItem[] {
  const isAr = lang === 'ar';
  const state = extractInitialInverterState(product);
  const type = state.inverterType;
  const items: InverterDisplaySpecItem[] = [];

  const yesNoText = (v: YesNoValue) => (v === 'yes' ? (isAr ? 'نعم' : 'Yes') : isAr ? 'لا' : 'No');
  const formatUnit = (val: string, unit: string) =>
    new RegExp(unit, 'i').test(val) ? val : `${val} ${unit}`;

  items.push({
    key: 'inverter_type',
    label: isAr ? 'نوع الإنفرتر' : 'Inverter Type',
    value: type,
  });

  items.push({
    key: 'phase',
    label:
      type === 'Pump Inverter'
        ? isAr
          ? 'فاز خرج الطلمبة (Phase)'
          : 'Pump Output Phase'
        : isAr
        ? 'الطور (Phase)'
        : 'Phase',
    value: state.phase === 'Single Phase' ? 'Single Phase (1 Phase)' : 'Three Phase (3 Phase)',
  });

  if (type === 'Pump Inverter') {
    if (state.hp) {
      const calcKw = formatCalculatedKw(state.hp);
      items.push({
        key: 'power_hp',
        label: isAr ? 'القدرة (HP)' : 'Power (HP)',
        value: calcKw
          ? isAr
            ? `${state.hp} HP (≈ ${calcKw} kW محسوبة)`
            : `${state.hp} HP (≈ ${calcKw} kW calculated)`
          : `${state.hp} HP`,
      });
    } else if (product.rated_power_kw || product.power) {
      const legacyKw = product.rated_power_kw || Number((Number(product.power) / 1000).toFixed(3));
      items.push({
        key: 'power_kw_legacy',
        label: isAr ? 'القدرة (kW)' : 'Power (kW)',
        value: `${legacyKw} kW`,
      });
    }

    if (state.pumpOutputType) {
      const found = PUMP_OUTPUT_TYPE_OPTIONS.find((o) => o.value === state.pumpOutputType);
      items.push({
        key: 'pump_output_type',
        label: isAr ? 'نوع خرج الطلمبة' : 'Pump Output Type',
        value: found ? (isAr ? found.labelAr : found.labelEn) : state.pumpOutputType,
      });
    }
    if (state.pumpInputVoltageV) {
      items.push({
        key: 'pump_input_voltage_v',
        label: isAr ? 'جهد الدخل' : 'Input Voltage',
        value: formatUnit(state.pumpInputVoltageV, 'V'),
      });
    }
    if (state.pumpOutputVoltageV) {
      items.push({
        key: 'pump_output_voltage_v',
        label: isAr ? 'جهد الخرج' : 'Output Voltage',
        value: formatUnit(state.pumpOutputVoltageV, 'V'),
      });
    }
    if (state.mpptRangeV) {
      items.push({
        key: 'mppt_range',
        label: isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range',
        value: formatUnit(state.mpptRangeV, 'V'),
      });
    }
    if (state.maxPvDcVoltageV) {
      items.push({
        key: 'max_pv_dc_v',
        label: isAr ? 'أقصى جهد دخل DC' : 'Max DC Input Voltage',
        value: formatUnit(state.maxPvDcVoltageV, 'V'),
      });
    }
    if (state.acInputSupport) {
      items.push({
        key: 'ac_input_support',
        label: isAr ? 'دعم دخل الكهرباء AC' : 'AC Input Support',
        value: yesNoText(state.acInputSupport),
      });
    }
    if (state.dryRunProtection) {
      items.push({
        key: 'dry_run_protection',
        label: isAr ? 'حماية التشغيل الجاف Dry Run' : 'Dry Run Protection',
        value: yesNoText(state.dryRunProtection),
      });
    }
    if (state.waterLevelControl) {
      items.push({
        key: 'water_level_control',
        label: isAr ? 'التحكم في مستوى المياه' : 'Water Level Control',
        value: yesNoText(state.waterLevelControl),
      });
    }
  } else {
    if (state.powerKw) {
      items.push({
        key: 'power_kw',
        label: isAr ? 'القدرة الكهربائية (kW)' : 'Rated Power (kW)',
        value: `${state.powerKw} kW`,
      });
    }

    if (type === 'On-Grid') {
      if (state.mpptCount) items.push({ key: 'mppt_count', label: isAr ? 'عدد MPPT' : 'MPPT Trackers', value: state.mpptCount });
      if (state.mpptRangeV) items.push({ key: 'mppt_range', label: isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range', value: formatUnit(state.mpptRangeV, 'V') });
      if (state.maxPvDcVoltageV) items.push({ key: 'max_pv_dc_v', label: isAr ? 'أقصى جهد دخل DC' : 'Max DC Input Voltage', value: formatUnit(state.maxPvDcVoltageV, 'V') });
      if (state.maxPvArrayPowerKw) items.push({ key: 'max_pv_kw', label: isAr ? 'أقصى قدرة ألواح PV' : 'Max PV Array Power', value: `${state.maxPvArrayPowerKw} kW` });
      if (state.maxPvInputCurrentA) items.push({ key: 'max_pv_curr', label: isAr ? 'أقصى تيار دخل لكل MPPT' : 'Max Input Current / MPPT', value: `${state.maxPvInputCurrentA} A` });
      if (state.maxAcOutputCurrentA) items.push({ key: 'max_ac_curr', label: isAr ? 'أقصى تيار خرج AC' : 'Max AC Output Current', value: `${state.maxAcOutputCurrentA} A` });
      if (state.peakEfficiencyPercent) items.push({ key: 'peak_eff', label: isAr ? 'الكفاءة القصوى' : 'Max Efficiency', value: `${state.peakEfficiencyPercent}%` });
      if (state.ipRating) items.push({ key: 'ip_rating', label: isAr ? 'درجة الحماية IP' : 'IP Rating', value: state.ipRating });
    } else if (type === 'Off-Grid') {
      if (state.batteryNominalVoltageV) items.push({ key: 'bat_v', label: isAr ? 'جهد البطارية الاسمي' : 'Nominal Battery Voltage', value: `${state.batteryNominalVoltageV} V` });
      if (state.maxPvArrayPowerKw) items.push({ key: 'max_pv_kw', label: isAr ? 'أقصى قدرة دخل الألواح' : 'Max PV Input Power', value: `${state.maxPvArrayPowerKw} kW` });
      if (state.mpptCount) items.push({ key: 'mppt_count', label: isAr ? 'عدد MPPT' : 'MPPT Trackers', value: state.mpptCount });
      if (state.mpptRangeV) items.push({ key: 'mppt_range', label: isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range', value: formatUnit(state.mpptRangeV, 'V') });
      if (state.maxSolarChargerCurrentA) items.push({ key: 'solar_chg', label: isAr ? 'أقصى تيار الشحن الشمسي' : 'Max Solar Charge Current', value: `${state.maxSolarChargerCurrentA} A` });
      if (state.maxAcChargerCurrentA) items.push({ key: 'ac_chg', label: isAr ? 'أقصى تيار شحن AC' : 'Max AC Charge Current', value: `${state.maxAcChargerCurrentA} A` });
      if (state.surgePowerValue) items.push({ key: 'surge', label: isAr ? 'قدرة الاندفاع Surge' : 'Surge Power', value: `${state.surgePowerValue} ${state.surgePowerUnit}` });
      if (state.parallelCapable) items.push({ key: 'parallel', label: isAr ? 'إمكانية التوصيل على التوازي' : 'Parallel Capable', value: yesNoText(state.parallelCapable) });
    } else if (type === 'Hybrid') {
      if (state.batteryVoltageType) items.push({ key: 'bat_type', label: isAr ? 'نوع جهد البطارية' : 'Battery Voltage Type', value: state.batteryVoltageType });
      if (state.batteryVoltageRangeV) items.push({ key: 'bat_range', label: isAr ? 'نطاق جهد البطارية' : 'Battery Voltage Range', value: formatUnit(state.batteryVoltageRangeV, 'V') });
      if (state.maxBatteryChargeCurrentA) items.push({ key: 'bat_chg', label: isAr ? 'أقصى تيار شحن البطارية' : 'Max Battery Charge Current', value: `${state.maxBatteryChargeCurrentA} A` });
      if (state.maxBatteryDischargeCurrentA) items.push({ key: 'bat_dis', label: isAr ? 'أقصى تيار تفريغ البطارية' : 'Max Battery Discharge Current', value: `${state.maxBatteryDischargeCurrentA} A` });
      if (state.mpptCount) items.push({ key: 'mppt_count', label: isAr ? 'عدد MPPT' : 'MPPT Trackers', value: state.mpptCount });
      if (state.mpptRangeV) items.push({ key: 'mppt_range', label: isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range', value: formatUnit(state.mpptRangeV, 'V') });
      if (state.maxPvArrayPowerKw) items.push({ key: 'max_pv_kw', label: isAr ? 'أقصى قدرة دخل الألواح' : 'Max PV Input Power', value: `${state.maxPvArrayPowerKw} kW` });
      if (state.backupEpsPowerKw) items.push({ key: 'backup_kw', label: isAr ? 'قدرة خرج Backup/EPS' : 'Backup/EPS Output Power', value: `${state.backupEpsPowerKw} kW` });
      if (state.transferTimeMs) items.push({ key: 'transfer_ms', label: isAr ? 'زمن التحويل' : 'Transfer Time', value: `${state.transferTimeMs} ms` });
      if (state.batteryFreeOperation) items.push({ key: 'bat_free', label: isAr ? 'التشغيل بدون بطارية' : 'Battery-Free Operation', value: yesNoText(state.batteryFreeOperation) });
    }
  }

  // Warranty (if recorded)
  const warrantyVal = product.warranty ?? product.warranty_years ?? product.specs?.warranty;
  if (warrantyVal && Number(warrantyVal) > 0) {
    items.push({
      key: 'warranty',
      label: isAr ? 'الضمان' : 'Warranty',
      value: isAr ? `${warrantyVal} سنوات` : `${warrantyVal} Years`,
    });
  }

  return items;
}
