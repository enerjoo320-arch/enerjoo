import React from 'react';
import { Zap, Droplets, BatteryCharging, ShieldCheck, Activity } from 'lucide-react';
import {
  InverterDynamicFormState,
  INVERTER_TYPE_OPTIONS,
  INVERTER_PHASE_OPTIONS,
  IP_RATING_OPTIONS,
  BATTERY_VOLTAGE_TYPE_OPTIONS,
  PUMP_OUTPUT_TYPE_OPTIONS,
  YES_NO_OPTIONS,
  formatCalculatedKw,
  YesNoValue,
} from '../utils/inverterFormConfig';
import { InverterType, InverterPhase } from '../types/inverter';

interface InverterDynamicFieldsProps {
  lang: 'ar' | 'en';
  state: InverterDynamicFormState;
  onChange: (patch: Partial<InverterDynamicFormState>) => void;
}

const inputCls =
  'w-full bg-solar-bg border border-solar-border rounded-xl px-4 py-3 min-h-[48px] text-base sm:text-sm outline-none focus:border-solar-blue transition font-bold text-solar-text';
const selectCls =
  'w-full bg-solar-bg border border-solar-border rounded-xl px-3 py-3 min-h-[48px] text-sm outline-none focus:border-solar-blue transition font-bold text-solar-text';

const UnitInput: React.FC<{
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
  required?: boolean;
  isAr: boolean;
}> = ({ label, unit, value, onChange, placeholder, inputMode = 'decimal', required, isAr }) => (
  <div className="space-y-1.5">
    <label className="text-[11px] font-black text-solar-muted uppercase flex items-center justify-between gap-2 px-1">
      <span>
        {label}
        {required ? <span className="text-red-500 mx-0.5">*</span> : null}
      </span>
      <span className="text-[10px] font-black text-solar-blue bg-solar-blue/10 px-2 py-0.5 rounded-md">
        {unit}
      </span>
    </label>
    <input
      type="text"
      inputMode={inputMode}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      required={required}
      dir={isAr ? 'ltr' : 'ltr'}
      className={inputCls}
    />
  </div>
);

const YesNoSelect: React.FC<{
  label: string;
  value: YesNoValue;
  onChange: (v: YesNoValue) => void;
  isAr: boolean;
}> = ({ label, value, onChange, isAr }) => (
  <div className="space-y-1.5">
    <label className="text-[11px] font-black text-solar-muted uppercase px-1 block">{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as YesNoValue)}
      className={selectCls}
    >
      <option value="">{isAr ? '— غير محدد (اختياري) —' : '— Not specified —'}</option>
      {YES_NO_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {isAr ? opt.labelAr : opt.labelEn}
        </option>
      ))}
    </select>
  </div>
);

export const InverterDynamicFields: React.FC<InverterDynamicFieldsProps> = ({
  lang,
  state,
  onChange,
}) => {
  const isAr = lang === 'ar';
  const type = state.inverterType;
  const calculatedKw = type === 'Pump Inverter' ? formatCalculatedKw(state.hp) : '';

  return (
    <div className="col-span-full space-y-4">
      {/* Group 1: Inverter Type Selection & Shared Phase */}
      <div className="bg-solar-card border border-solar-blue/25 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Zap size={18} className="text-solar-blue" />
          <h3 className="text-sm font-black text-solar-text">
            {isAr ? 'نوع الإنفرتر (Inverter Type)' : 'Inverter Type'}
          </h3>
        </div>

        {/* 4 Clear Type Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {INVERTER_TYPE_OPTIONS.map((opt) => {
            const active = type === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ inverterType: opt.value as InverterType })}
                className={`text-start rounded-xl border p-3 transition cursor-pointer ${
                  active
                    ? 'bg-solar-blue/10 border-solar-blue ring-2 ring-solar-blue/25 text-solar-text'
                    : 'bg-solar-bg border-solar-border hover:border-solar-blue/50 text-solar-muted'
                }`}
              >
                <div className="text-xs font-black text-solar-text flex items-center justify-between gap-2">
                  <span>{opt.value}</span>
                  {active && (
                    <span className="w-2.5 h-2.5 rounded-full bg-solar-blue shrink-0" />
                  )}
                </div>
                <div className="text-[11px] font-bold mt-1 text-solar-muted">
                  {isAr ? opt.labelAr.replace(/^.*?\(/, '').replace(/\)$/, '') : opt.labelEn}
                </div>
              </button>
            );
          })}
        </div>

        {/* Shared Phase & Power Rating Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-solar-border/60">
          {/* Phase Selector (Shared across all 4 types) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-black text-solar-muted uppercase flex items-center justify-between px-1">
              <span>
                {type === 'Pump Inverter'
                  ? isAr
                    ? 'الطور — نوع فاز خرج الإنفرتر للطلمبة (Phase)'
                    : 'Pump Output Phase (Phase)'
                  : isAr
                  ? 'الطور (Phase)'
                  : 'Phase'}
              </span>
              <span className="text-[10px] font-black text-solar-blue bg-solar-blue/10 px-2 py-0.5 rounded-md">
                Phase
              </span>
            </label>
            <select
              value={state.phase}
              onChange={(e) => onChange({ phase: e.target.value as InverterPhase })}
              className={selectCls}
            >
              {INVERTER_PHASE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isAr ? opt.labelAr : opt.labelEn}
                </option>
              ))}
            </select>
          </div>

          {/* Power Rating: kW for On-Grid/Off-Grid/Hybrid | HP + read-only kW for Pump Inverter */}
          {type === 'Pump Inverter' ? (
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-solar-muted uppercase flex items-center justify-between px-1">
                <span>
                  {isAr ? 'القدرة بالحصان' : 'Motor Rating'}
                  <span className="text-red-500 mx-0.5">*</span>
                </span>
                <span className="text-[10px] font-black text-solar-blue bg-solar-blue/10 px-2 py-0.5 rounded-md">
                  HP
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-stretch">
                <input
                  type="text"
                  inputMode="decimal"
                  value={state.hp}
                  onChange={(e) => onChange({ hp: e.target.value })}
                  placeholder={isAr ? 'مثال: 5.5 أو 10' : 'e.g. 5.5 or 10'}
                  dir="ltr"
                  required
                  className={inputCls}
                />
                {/* Read-only calculated kW badge — NOT an editable input */}
                <div
                  aria-live="polite"
                  className="bg-solar-bg/70 border border-dashed border-solar-blue/40 rounded-xl px-3.5 py-2.5 min-h-[48px] flex flex-col justify-center"
                >
                  <span className="text-[10px] font-bold text-solar-muted">
                    {isAr ? 'القيمة المحولة تلقائياً (للعرض فقط)' : 'Auto-converted (read-only)'}
                  </span>
                  <span className="text-sm font-black text-solar-blue" dir="ltr">
                    {calculatedKw ? `≈ ${calculatedKw} kW` : '— kW'}
                  </span>
                </div>
              </div>
              <p className="text-[10px] font-bold text-solar-muted px-1">
                {isAr
                  ? 'المعادلة: kW = HP × 0.746 — تُحفظ القدرة الأصلية بالحصان (HP) فقط دون تعديل القيمة المحولة.'
                  : 'Formula: kW = HP × 0.746 — original HP is stored without overwriting kW.'}
              </p>
              {!state.hp && state.powerKw ? (
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 px-1">
                  {isAr
                    ? `منتج قديم محفوظ بقدرة: ${state.powerKw} kW — أدخل القدرة الأصلية بالحصان (HP) عند التحديث.`
                    : `Legacy product saved with: ${state.powerKw} kW — enter the original HP rating when updating.`}
                </p>
              ) : null}
            </div>
          ) : (
            <UnitInput
              label={isAr ? 'القدرة الكهربائية' : 'Rated Power'}
              unit="kW"
              value={state.powerKw}
              onChange={(v) => onChange({ powerKw: v })}
              placeholder={isAr ? 'مثال: 5 أو 10 أو 15' : 'e.g. 5, 10, 15'}
              required
              isAr={isAr}
            />
          )}
        </div>
      </div>

      {/* Group 2: Type-Specific Technical Specifications */}
      <div className="bg-solar-card border border-solar-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          {type === 'On-Grid' && <Activity size={17} className="text-solar-blue" />}
          {type === 'Off-Grid' && <BatteryCharging size={17} className="text-solar-warning" />}
          {type === 'Hybrid' && <ShieldCheck size={17} className="text-solar-success" />}
          {type === 'Pump Inverter' && <Droplets size={17} className="text-solar-blue" />}
          <h4 className="text-xs font-black text-solar-text">
            {type === 'On-Grid' && (isAr ? 'مواصفات On-Grid الفنية (اختيارية)' : 'On-Grid Specifications (Optional)')}
            {type === 'Off-Grid' && (isAr ? 'مواصفات Off-Grid الفنية (اختيارية)' : 'Off-Grid Specifications (Optional)')}
            {type === 'Hybrid' && (isAr ? 'مواصفات Hybrid الفنية (اختيارية)' : 'Hybrid Specifications (Optional)')}
            {type === 'Pump Inverter' && (isAr ? 'مواصفات Pump Inverter الفنية (اختيارية)' : 'Pump Inverter Specifications (Optional)')}
          </h4>
        </div>

        {/* On-Grid Fields (8 fields) */}
        {type === 'On-Grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UnitInput label={isAr ? 'عدد MPPT' : 'MPPT Trackers'} unit="Number" value={state.mpptCount} onChange={(v) => onChange({ mpptCount: v })} placeholder="2" inputMode="numeric" isAr={isAr} />
            <UnitInput label={isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range'} unit="V" value={state.mpptRangeV} onChange={(v) => onChange({ mpptRangeV: v })} placeholder="160-950" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى جهد دخل DC' : 'Max DC Input Voltage'} unit="V" value={state.maxPvDcVoltageV} onChange={(v) => onChange({ maxPvDcVoltageV: v })} placeholder="1100" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى قدرة ألواح PV' : 'Max PV Array Power'} unit="kW" value={state.maxPvArrayPowerKw} onChange={(v) => onChange({ maxPvArrayPowerKw: v })} placeholder="15" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار دخل لكل MPPT' : 'Max Input Current per MPPT'} unit="A" value={state.maxPvInputCurrentA} onChange={(v) => onChange({ maxPvInputCurrentA: v })} placeholder="16" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار خرج AC' : 'Max AC Output Current'} unit="A" value={state.maxAcOutputCurrentA} onChange={(v) => onChange({ maxAcOutputCurrentA: v })} placeholder="15.2" isAr={isAr} />
            <UnitInput label={isAr ? 'الكفاءة القصوى' : 'Max Efficiency'} unit="%" value={state.peakEfficiencyPercent} onChange={(v) => onChange({ peakEfficiencyPercent: v })} placeholder="98.6" isAr={isAr} />
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-solar-muted uppercase flex items-center justify-between px-1">
                <span>{isAr ? 'درجة الحماية IP' : 'IP Rating'}</span>
                <span className="text-[10px] font-black text-solar-blue bg-solar-blue/10 px-2 py-0.5 rounded-md">IP</span>
              </label>
              <select value={state.ipRating} onChange={(e) => onChange({ ipRating: e.target.value })} className={selectCls}>
                <option value="">{isAr ? '— غير محدد (اختياري) —' : '— Not specified —'}</option>
                {IP_RATING_OPTIONS.map((ip) => (
                  <option key={ip} value={ip}>{ip}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Off-Grid Fields (8 fields) */}
        {type === 'Off-Grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UnitInput label={isAr ? 'جهد البطارية الاسمي' : 'Nominal Battery Voltage'} unit="V" value={state.batteryNominalVoltageV} onChange={(v) => onChange({ batteryNominalVoltageV: v })} placeholder="48" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى قدرة دخل الألواح' : 'Max PV Input Power'} unit="kW" value={state.maxPvArrayPowerKw} onChange={(v) => onChange({ maxPvArrayPowerKw: v })} placeholder="6" isAr={isAr} />
            <UnitInput label={isAr ? 'عدد MPPT' : 'MPPT Trackers'} unit="Number" value={state.mpptCount} onChange={(v) => onChange({ mpptCount: v })} placeholder="1" inputMode="numeric" isAr={isAr} />
            <UnitInput label={isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range'} unit="V" value={state.mpptRangeV} onChange={(v) => onChange({ mpptRangeV: v })} placeholder="120-450" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار الشحن الشمسي' : 'Max Solar Charge Current'} unit="A" value={state.maxSolarChargerCurrentA} onChange={(v) => onChange({ maxSolarChargerCurrentA: v })} placeholder="100" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار شحن AC' : 'Max AC Charge Current'} unit="A" value={state.maxAcChargerCurrentA} onChange={(v) => onChange({ maxAcChargerCurrentA: v })} placeholder="60" isAr={isAr} />
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-solar-muted uppercase flex items-center justify-between px-1">
                <span>{isAr ? 'قدرة الاندفاع Surge' : 'Surge Power'}</span>
                <span className="text-[10px] font-black text-solar-blue bg-solar-blue/10 px-2 py-0.5 rounded-md">{state.surgePowerUnit}</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={state.surgePowerValue}
                  onChange={(e) => onChange({ surgePowerValue: e.target.value })}
                  placeholder={state.surgePowerUnit === 'kW' ? '10' : '10000'}
                  dir="ltr"
                  className={inputCls}
                />
                <select
                  value={state.surgePowerUnit}
                  onChange={(e) => onChange({ surgePowerUnit: e.target.value === 'kW' ? 'kW' : 'W' })}
                  className="bg-solar-bg border border-solar-border rounded-xl px-3 min-h-[48px] text-sm font-black text-solar-text outline-none focus:border-solar-blue"
                >
                  <option value="W">W</option>
                  <option value="kW">kW</option>
                </select>
              </div>
            </div>
            <YesNoSelect label={isAr ? 'إمكانية التوصيل على التوازي' : 'Parallel Capable'} value={state.parallelCapable} onChange={(v) => onChange({ parallelCapable: v })} isAr={isAr} />
          </div>
        )}

        {/* Hybrid Fields (10 fields) */}
        {type === 'Hybrid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-solar-muted uppercase px-1 block">
                {isAr ? 'نوع جهد البطارية' : 'Battery Voltage Type'}
              </label>
              <select
                value={state.batteryVoltageType}
                onChange={(e) => onChange({ batteryVoltageType: e.target.value as any })}
                className={selectCls}
              >
                <option value="">{isAr ? '— غير محدد (اختياري) —' : '— Not specified —'}</option>
                {BATTERY_VOLTAGE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <UnitInput label={isAr ? 'نطاق جهد البطارية' : 'Battery Voltage Range'} unit="V" value={state.batteryVoltageRangeV} onChange={(v) => onChange({ batteryVoltageRangeV: v })} placeholder="40-60" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار شحن البطارية' : 'Max Battery Charge Current'} unit="A" value={state.maxBatteryChargeCurrentA} onChange={(v) => onChange({ maxBatteryChargeCurrentA: v })} placeholder="120" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى تيار تفريغ البطارية' : 'Max Battery Discharge Current'} unit="A" value={state.maxBatteryDischargeCurrentA} onChange={(v) => onChange({ maxBatteryDischargeCurrentA: v })} placeholder="120" isAr={isAr} />
            <UnitInput label={isAr ? 'عدد MPPT' : 'MPPT Trackers'} unit="Number" value={state.mpptCount} onChange={(v) => onChange({ mpptCount: v })} placeholder="2" inputMode="numeric" isAr={isAr} />
            <UnitInput label={isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range'} unit="V" value={state.mpptRangeV} onChange={(v) => onChange({ mpptRangeV: v })} placeholder="120-500" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى قدرة دخل الألواح' : 'Max PV Input Power'} unit="kW" value={state.maxPvArrayPowerKw} onChange={(v) => onChange({ maxPvArrayPowerKw: v })} placeholder="10" isAr={isAr} />
            <UnitInput label={isAr ? 'قدرة خرج Backup/EPS' : 'Backup/EPS Output Power'} unit="kW" value={state.backupEpsPowerKw} onChange={(v) => onChange({ backupEpsPowerKw: v })} placeholder="8" isAr={isAr} />
            <UnitInput label={isAr ? 'زمن التحويل' : 'Transfer Time'} unit="ms" value={state.transferTimeMs} onChange={(v) => onChange({ transferTimeMs: v })} placeholder="10" isAr={isAr} />
            <YesNoSelect label={isAr ? 'التشغيل بدون بطارية' : 'Battery-Free Operation'} value={state.batteryFreeOperation} onChange={(v) => onChange({ batteryFreeOperation: v })} isAr={isAr} />
          </div>
        )}

        {/* Pump Inverter Fields (8 fields — independent from Phase!) */}
        {type === 'Pump Inverter' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-black text-solar-muted uppercase px-1 block">
                {isAr ? 'نوع خرج الطلمبة (مستقل عن الفاز)' : 'Pump Output Type (Independent from Phase)'}
              </label>
              <select
                value={state.pumpOutputType}
                onChange={(e) => onChange({ pumpOutputType: e.target.value })}
                className={selectCls}
              >
                <option value="">{isAr ? '— غير محدد (اختياري) —' : '— Not specified —'}</option>
                {PUMP_OUTPUT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.labelAr : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>
            <UnitInput label={isAr ? 'جهد الدخل' : 'Input Voltage'} unit="V" value={state.pumpInputVoltageV} onChange={(v) => onChange({ pumpInputVoltageV: v })} placeholder="300-800" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'جهد الخرج' : 'Output Voltage'} unit="V" value={state.pumpOutputVoltageV} onChange={(v) => onChange({ pumpOutputVoltageV: v })} placeholder="380" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'نطاق جهد MPPT' : 'MPPT Voltage Range'} unit="V" value={state.mpptRangeV} onChange={(v) => onChange({ mpptRangeV: v })} placeholder="300-750" inputMode="text" isAr={isAr} />
            <UnitInput label={isAr ? 'أقصى جهد دخل DC' : 'Max DC Input Voltage'} unit="V" value={state.maxPvDcVoltageV} onChange={(v) => onChange({ maxPvDcVoltageV: v })} placeholder="900" isAr={isAr} />
            <YesNoSelect label={isAr ? 'دعم دخل الكهرباء AC' : 'AC Input Support'} value={state.acInputSupport} onChange={(v) => onChange({ acInputSupport: v })} isAr={isAr} />
            <YesNoSelect label={isAr ? 'حماية التشغيل الجاف Dry Run' : 'Dry Run Protection'} value={state.dryRunProtection} onChange={(v) => onChange({ dryRunProtection: v })} isAr={isAr} />
            <YesNoSelect label={isAr ? 'التحكم في مستوى المياه' : 'Water Level Control'} value={state.waterLevelControl} onChange={(v) => onChange({ waterLevelControl: v })} isAr={isAr} />
          </div>
        )}
      </div>
    </div>
  );
};
