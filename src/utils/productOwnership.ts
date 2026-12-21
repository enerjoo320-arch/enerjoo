import { Product } from '../types';

/**
 * Checks whether a product belongs to a specific supplier UID.
 * Prioritizes `owner_uid`: when `owner_uid` is present and non-empty,
 * it must strictly match the supplier UID (no fallback to secondary fields).
 * Legacy products without `owner_uid` fall back to `supplierId` / `supplier_id` / `supplier` / `suppliers[].id`.
 */
export function isProductOwnedBySupplierUid(
  product: Partial<Product> & Record<string, any> | null | undefined,
  supplierUid: string | null | undefined
): boolean {
  const uid = String(supplierUid || '').trim();
  if (!uid || !product) return false;

  const ownerUid = String(product.owner_uid || '').trim();
  if (ownerUid) {
    return ownerUid === uid;
  }

  return (
    String(product.supplierId || '').trim() === uid ||
    String(product.supplier_id || '').trim() === uid ||
    String(product.supplier || '').trim() === uid ||
    Boolean(product.suppliers?.some((s: any) => String(s?.id || '').trim() === uid))
  );
}

/**
 * Matches a product against a supplier filter ID (for admin views / public supplier filtering).
 * Checks `owner_uid`, `supplierId`, `supplier_id`, `supplier`, and `suppliers[].id`.
 */
export function doesProductMatchSupplierFilter(
  product: Partial<Product> & Record<string, any> | null | undefined,
  filterId: string | number | null | undefined
): boolean {
  const target = String(filterId ?? '').trim();
  if (!target || !product) return false;

  return (
    String(product.owner_uid || '').trim() === target ||
    String(product.supplierId || '').trim() === target ||
    String(product.supplier_id || '').trim() === target ||
    String(product.supplier || '').trim() === target ||
    Boolean(product.suppliers?.some((s: any) => String(s?.id || '').trim() === target))
  );
}
