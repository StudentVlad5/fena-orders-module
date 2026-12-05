import { useState } from "react";
import { CreateOrderPage } from "./pages/CreateOrderPage";
import { OrdersListPage } from "./pages/OrdersListPage";
import { OrderDetailsPage } from "./pages/OrderDetailsPage";

type ActiveTab = "create" | "list" | "details";

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("create");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const openOrderDetails = (orderId: string) => {
    setSelectedOrderId(orderId);
    setActiveTab("details");
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Fena — Orders Management Module
            </h1>
            <p className="text-xs text-slate-500">
              E-Commerce Order Creation, Payment Simulation, Async Workers &
              Refunds
            </p>
          </div>

          <nav className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("create")}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === "create"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              + New Order
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("list")}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === "list" || activeTab === "details"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Orders List
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {activeTab === "create" && (
          <CreateOrderPage onOrderCreated={openOrderDetails} />
        )}
        {activeTab === "list" && (
          <OrdersListPage onSelectOrder={openOrderDetails} />
        )}
        {activeTab === "details" && selectedOrderId && (
          <OrderDetailsPage
            orderId={selectedOrderId}
            onBack={() => setActiveTab("list")}
          />
        )}
      </main>
    </div>
  );
}

export default App;
