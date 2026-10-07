import { CustomerForm } from "../customer-form";
import { createCustomer } from "../actions";

export default function NewCustomerPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Add Customer</h1>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <CustomerForm action={createCustomer} submitLabel="Save Customer" />
      </div>
    </div>
  );
}

