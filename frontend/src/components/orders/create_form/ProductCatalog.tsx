import { UI_CONSTANTS } from "../../../config/constants";
import type { CartItem, Product } from "../../../types/models";
import type { CurrencyCodeEnum } from "../../../types/enums";
import { formatMoney } from "../../../utils/formatters";
import { Button } from "../../UI/Button/Button";

interface ProductCatalogProps {
  products: Product[];
  isLoading: boolean;
  activeCurrency: CurrencyCodeEnum;
  cart: CartItem[];
  getProductPriceMinor: (product: Product) => number | null;
  getMaxAllowedQuantity: (product: Product) => number;
  onAddToCart: (product: Product) => void;
}

export function ProductCatalog({
  products,
  isLoading,
  activeCurrency,
  cart,
  getProductPriceMinor,
  getMaxAllowedQuantity,
  onAddToCart,
}: ProductCatalogProps) {
  return (
    <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-slate-900">
          2. Product Catalog
        </h2>
        <span className="text-xs text-slate-500">
          Prices shown in {activeCurrency} (excl. VAT)
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading products...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {products.map((product) => {
            const priceMinor = getProductPriceMinor(product);
            const inCartQty =
              cart.find((item) => item.product.id === product.id)?.quantity ??
              0;
            const maxAllowed = getMaxAllowedQuantity(product);
            const isOutOfStock = maxAllowed <= 0;
            const reachedMaxLimit = inCartQty >= maxAllowed;
            const isUnavailableInCurrency = priceMinor == null;

            return (
              <div
                key={product.id}
                className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between bg-slate-50/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-slate-900 text-sm">
                      {product.name}
                    </h3>
                    {product.category && (
                      <span className="text-[11px] uppercase tracking-wide px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium">
                        {product.category.name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {product.shortDescription}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {priceMinor != null
                        ? formatMoney(priceMinor, activeCurrency)
                        : `N/A in ${activeCurrency}`}
                    </div>
                    <div className="text-xs text-slate-500">
                      {product.inStock > 0
                        ? `In stock: ${product.inStock}`
                        : product.allowSellingWhenOutOfStock
                          ? `Pre-order (max ${UI_CONSTANTS.MAX_BACKORDER_QUANTITY_PER_ITEM})`
                          : "Out of stock"}
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={
                      isOutOfStock || reachedMaxLimit || isUnavailableInCurrency
                    }
                    onClick={() => onAddToCart(product)}
                  >
                    {inCartQty > 0
                      ? reachedMaxLimit
                        ? `Max (${inCartQty})`
                        : `Add More (${inCartQty})`
                      : "Add to Order"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
