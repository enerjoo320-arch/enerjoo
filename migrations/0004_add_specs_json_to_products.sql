-- Migration: Add optional nullable specs_json column to products table
-- Purpose: Store dynamic inverter-specific specs that have no dedicated column
--          (e.g. phase, power_input_value/unit for Pump Inverter HP, mppt_count,
--          ip_rating, parallel_capable, battery_voltage_type, pump_output_type, etc.)
--          without duplicating existing D1 columns.
-- Safety: Strictly additive and nullable. Does NOT modify, delete, or rewrite any existing row.
--         Existing products keep specs_json = NULL and remain fully compatible.
-- NOTE: Do NOT execute on production D1 without explicit approval.

ALTER TABLE products ADD COLUMN specs_json TEXT;
