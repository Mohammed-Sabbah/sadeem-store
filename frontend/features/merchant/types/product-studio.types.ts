// =========================================================
// Product Studio Types and Realistic Constants
// Single Source of Truth for Merchant Product Studio
// =========================================================

export type ProductEditorMode = 'create' | 'edit';

export interface VariantRowState {
  id: string; // Real DB _id or temp generated ID
  dbId?: string; // Present only if it already exists in MongoDB
  source?: 'manual' | 'generated'; // Local draft provenance, never sent to the API
  attributes: Record<string, string>;
  price: number | '';
  compareAtPrice?: number | '';
  stock: number | '';
  sku?: string;
  status: 'active' | 'inActive';
  isEnabled?: boolean;
  image?: string;
  imageFile?: File;
}
