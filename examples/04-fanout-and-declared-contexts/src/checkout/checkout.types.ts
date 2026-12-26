export interface StartCheckoutDto {
  checkoutId: string;
  sku: string;
  qty: number;
}

export interface BranchResult {
  branch: string;
  tenant: string | undefined;
  requestId: string | undefined;
  detail: string;
}
