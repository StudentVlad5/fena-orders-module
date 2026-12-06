import type { ToastType } from "../components/UI/Toast/Toast";
import { useCreateOrder } from "../hooks/orders/useCreateOrder";
import { CustomerSelector } from "../components/orders/create_form/CustomerSelector";
import { ProductCatalog } from "../components/orders/create_form/ProductCatalog";
import { OrderSummary } from "../components/orders/create_form/OrderSummary";

interface CreateOrderPageProps {
  onOrderCreated: (orderId: string) => void;
  onNotify?: (type: ToastType, text: string) => void;
}

export function CreateOrderPage({
  onOrderCreated,
  onNotify,
}: CreateOrderPageProps) {
  const orderState = useCreateOrder({ onOrderCreated, onNotify });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <CustomerSelector
          emailInput={orderState.emailInput}
          onEmailChange={orderState.setEmailInput}
          onVerify={orderState.selectCustomerEmail}
          isVerifying={orderState.isLookingUpCustomer}
          seedCustomers={orderState.seedCustomers}
          selectedCustomer={orderState.selectedCustomer}
          lookupError={orderState.customerLookupError}
        />

        <ProductCatalog
          products={orderState.products}
          isLoading={orderState.productsLoading}
          activeCurrency={orderState.activeCurrency}
          cart={orderState.cart}
          getProductPriceMinor={orderState.getProductPriceMinor}
          getMaxAllowedQuantity={orderState.getMaxAllowedQuantity}
          onAddToCart={orderState.addToCart}
        />
      </div>

      <div className="lg:col-span-1">
        <OrderSummary
          cart={orderState.cart}
          selectedCustomer={orderState.selectedCustomer}
          emailInput={orderState.emailInput}
          activeCurrency={orderState.activeCurrency}
          activeVatRate={orderState.activeVatRate}
          couponCode={orderState.couponCode}
          onCouponChange={orderState.setCouponCode}
          getProductPriceMinor={orderState.getProductPriceMinor}
          getMaxAllowedQuantity={orderState.getMaxAllowedQuantity}
          onUpdateQuantity={orderState.updateQuantity}
          previewTotals={orderState.previewTotals}
          submitError={orderState.submitError}
          isSubmitting={orderState.isSubmittingOrder}
          onSubmitOrder={orderState.submitOrder}
        />
      </div>
    </div>
  );
}
