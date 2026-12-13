import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import {
  FLOW_STATUSES,
  STATUS_LABELS,
  CLOSED_STATUSES,
  formatOrderNumber,
  isFlowStatus,
} from "@/lib/orders";
import { isReceived } from "@/lib/outsourcing";
import { todayInKarachi, formatDate, dateKey } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { changeOrderStatus, cancelOrder } from "../manage-actions";
import { voidDelivery } from "../delivery-actions";
import { StatusChanger } from "./status-changer";
import { CancelOrder } from "./cancel-order";
import { VoidDelivery } from "./void-delivery";
import { OrderPayments } from "./order-payments";
import { OrderCosting } from "./order-costing";
import { OrderRolls } from "./order-rolls";





async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view orders.
      </p>
    );
  }

  const order = await prisma.order.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      customer: { select: { id: true, name: true, companyName: true } },
      createdBy: { select: { fullName: true } },
      manufacturer: { select: { id: true, name: true } },
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
      records: {
        orderBy: { createdAt: "desc" },
        include: { changedBy: { select: { fullName: true } } },
      },
      deliveries: {
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: { select: { fullName: true } },
          voidedBy: { select: { fullName: true } },
          items: { select: { orderItemId: true, quantity: true } },
        },
      },
    },
  });
  if (!order) notFound();

  const showRates = can(user.role, "orders.viewRates");
  const inFlow = isFlowStatus(order.status);
  const canChange = inFlow && can(user.role, "orders.changeStatus");
  const canEdit = can(user.role, "orders.edit");
  const canCancel = inFlow && can(user.role, "orders.cancel");
  const canDeliver =
    (order.status === "READY" || order.status === "PARTIALLY_DELIVERED") &&
    can(user.role, "orders.deliver");
  const canVoid = can(user.role, "orders.voidDelivery");
  const linesLocked = !inFlow || order.deliveries.length > 0;

  const today = todayInKarachi();
  const overdue = !CLOSED_STATUSES.includes(order.status) && dateKey(order.deliveryDate) < today;

  const totalQuantity = order.items.reduce((s, i) => s + i.quantity, 0);
  const totalCents = order.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);

  const outsourced = !!order.manufacturer && !!order.manufacturerRate;
  const received = isReceived(order.status);
  const withFactory = outsourced && !received && order.status !== "CANCELLED";
  const manufacturerRateCents = order.manufacturerRate ? toCents(order.manufacturerRate.toString()) : 0;

  const deliveredByItem = new Map<string, number>();
  for (const delivery of order.deliveries) {
    if (delivery.voidedAt) continue;
    for (const di of delivery.items) {
      deliveredByItem.set(di.orderItemId, (deliveredByItem.get(di.orderItemId) ?? 0) + di.quantity);
    }
  }
  const totalDelivered = Array.from(deliveredByItem.values()).reduce((s, n) => s + n, 0);
  const showDelivery = totalDelivered > 0 || order.status === "READY";

  const itemLabel = new Map(
    order.items.map((i) => [i.id, i.sizeLabel ? `${i.boxType} — ${i.sizeLabel}` : i.boxType])
  );

  const currentIndex = inFlow
    ? FLOW_STATUSES.indexOf(order.status as (typeof FLOW_STATUSES)[number])
    : order.status === "CANCELLED"
    ? -1
    : FLOW_STATUSES.length;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/orders" className="text-sm text-gray-600 underline">
          ← Back to Orders
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{formatOrderNumber(order.orderNumber)}</h1>
          <StatusBadge status={STATUS_LABELS[order.status]} />
          {withFactory && order.manufacturer && (
            <span className="rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-800">
              With {order.manufacturer.name}
            </span>
          )}
          {order.priority === "URGENT" && (
            <span className="rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white">
              URGENT
            </span>
          )}
          {overdue && (
            <span className="rounded-full bg-orange-600 px-2 py-1 text-xs font-bold text-white">
              OVERDUE
            </span>
          )}
        </div>
        <p className="mt-1 text-lg">
          <Link href={`/customers/${order.customer.id}`} className="font-semibold text-blue-700 underline">
            {order.customer.name}
          </Link>
          {order.customer.companyName && (
            <span className="text-gray-600"> · {order.customer.companyName}</span>
          )}
        </p>
      </div>

      {currentIndex >= 0 && (
        <ol className="flex gap-1 overflow-x-auto pb-1">
          {FLOW_STATUSES.map((stage, i) => (
            <li
              key={stage}
              className={`whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium ${
                i < currentIndex
                  ? "bg-green-100 text-green-800"
                  : i === currentIndex
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {STATUS_LABELS[stage]}
            </li>
          ))}
        </ol>
      )}

      {canChange && isFlowStatus(order.status) && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-lg font-bold">Production stage</h2>
          <StatusChanger
            action={changeOrderStatus.bind(null, order.id)}
            current={order.status}
            canSetAny={can(user.role, "orders.setAnyStage")}
            outsourcedTo={outsourced && order.manufacturer ? order.manufacturer.name : null}
          />
        </section>
      )}

      {canDeliver && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-1 text-lg font-bold">Delivery</h2>
          <p className="mb-3 text-gray-600">
            {Math.max(totalQuantity - totalDelivered, 0).toLocaleString("en-US")} boxes still to
            deliver.
          </p>
          <Link
            href={`/orders/${order.id}/deliver`}
            className="inline-flex h-12 items-center rounded-md bg-blue-600 px-6 text-base font-medium text-white hover:bg-blue-700"
          >
            Record Delivery
          </Link>
        </section>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Order details</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-gray-500">Order date</dt>
            <dd>{formatDate(order.orderDate)}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Delivery date</dt>
            <dd>{formatDate(order.deliveryDate)}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Total boxes</dt>
            <dd>
              {totalQuantity.toLocaleString("en-US")}
              {totalDelivered > 0 && (
                <span className="text-gray-600">
                  {" "}
                  ({totalDelivered.toLocaleString("en-US")} delivered)
                </span>
              )}
            </dd>
          </div>
        </dl>
        <div className="mt-3">
          <p className="text-sm text-gray-500">Made by</p>
          {outsourced && order.manufacturer ? (
            <div>
              <p>
                <Link href={`/suppliers/${order.manufacturer.id}`} className="font-semibold underline">
                  {order.manufacturer.name}
                </Link>{" "}
                · {formatCents(manufacturerRateCents)} per box
              </p>
              <p className="text-sm text-gray-600">
                Their bill: {totalQuantity.toLocaleString("en-US")} boxes ×{" "}
                {formatCents(manufacturerRateCents)} ={" "}
                <span className="font-semibold">
                  {formatCents(totalQuantity * manufacturerRateCents)}
                </span>
                .{" "}
                {order.status === "CANCELLED"
                  ? "The order is cancelled, so there is no bill."
                  : received
                  ? "It has been added to their khata."
                  : "It is added to their khata when the order is received (Ready)."}
              </p>
            </div>
          ) : (
            <p>Our factory</p>
          )}
        </div>
        <div className="mt-3">
          <p className="text-sm text-gray-500">Notes</p>
          <p className="whitespace-pre-line">{order.notes ?? "—"}</p>
        </div>
        <p className="mt-3 text-sm text-gray-500">Created by {order.createdBy.fullName}</p>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Boxes</h2>
        <div className="space-y-3">
          {order.items.map((item) => {
            const done = deliveredByItem.get(item.id) ?? 0;
            return (
              <div key={item.id} className="border-b pb-3 last:border-0 last:pb-0">
                <p className="font-semibold">
                  {item.boxType}
                  {item.sizeLabel ? ` — ${item.sizeLabel}` : ""}
                </p>
                <p className="text-sm text-gray-600">
                  {item.length.toString()} × {item.width.toString()}
                  {item.height ? ` × ${item.height.toString()}` : ""} in
                </p>
                <p className="text-base">
                  {item.quantity.toLocaleString("en-US")} boxes
                  {showRates && (
                    <span>
                      {" "}
                      × {formatCents(toCents(item.rate))} ={" "}
                      <span className="font-bold">
                        {formatCents(lineTotalCents(item.quantity, item.rate))}
                      </span>
                    </span>
                  )}
                </p>
                {showDelivery && (
                  <p className="text-sm text-gray-600">
                    Delivered {done.toLocaleString("en-US")} · Remaining{" "}
                    {Math.max(item.quantity - done, 0).toLocaleString("en-US")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {showRates && (
          <p className="mt-4 rounded-lg bg-gray-100 p-3 text-xl">
            Order total: <span className="font-bold">{formatCents(totalCents)}</span>
          </p>
        )}
      </section>

      <Suspense fallback={null}>
        <OrderCosting
          orderId={order.id}
          sellingCents={totalCents}
          totalBoxes={totalQuantity}
          cancelled={order.status === "CANCELLED"}
        />
      </Suspense>

      <Suspense fallback={null}>
        <OrderPayments
          orderId={order.id}
          totalCents={totalCents}
          cancelled={order.status === "CANCELLED"}
        />
      </Suspense>

            <Suspense fallback={null}>
        <OrderRolls orderId={order.id} />
      </Suspense>

        
      {order.deliveries.length > 0 && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-lg font-bold">Deliveries</h2>
          <div className="space-y-4">
            {order.deliveries.map((d) => {
              const boxes = d.items.reduce((s, i) => s + i.quantity, 0);
              const voided = !!d.voidedAt;
              return (
                <div key={d.id} className="border-b pb-4 last:border-0 last:pb-0">
                  <div className={voided ? "text-gray-400 line-through" : ""}>
                    <p className="font-semibold">
                      {formatDate(d.deliveryDate)} · {boxes.toLocaleString("en-US")} boxes
                    </p>
                    {d.items.map((di) => (
                      <p key={di.orderItemId} className="text-sm">
                        {itemLabel.get(di.orderItemId) ?? "Box"}: {di.quantity.toLocaleString("en-US")}
                      </p>
                    ))}
                    {d.notes && <p className="text-sm">Notes: {d.notes}</p>}
                  </div>
                  <p className="text-sm text-gray-500">Recorded by {d.createdBy.fullName}</p>
                    {d.challanNumber && (
                    <p className="text-sm">
                      <Link href={`/challans/${d.id}`} className="underline">
                        Challan CH-{String(d.challanNumber).padStart(4, "0")}
                      </Link>
                    </p>
                  )}
                  {voided ? (
                    <p className="text-sm font-medium text-red-700">
                      Voided by {d.voidedBy?.fullName ?? "Owner"}
                      {d.voidReason ? `: ${d.voidReason}` : ""}
                    </p>
                  ) : (
                    canVoid && <VoidDelivery action={voidDelivery.bind(null, d.id)} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(canEdit || canCancel) && (
        <div className="flex flex-wrap items-start gap-3">
          {canEdit && (
            <Link
              href={`/orders/${order.id}/edit`}
              className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
            >
              {linesLocked ? "Edit Notes" : "Edit Order"}
            </Link>
          )}
          {canCancel && <CancelOrder action={cancelOrder.bind(null, order.id)} />}
        </div>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">History</h2>
        <div className="space-y-3">
          {order.records.map((r) => {
            const when = r.createdAt.toLocaleString("en-GB", {
              timeZone: "Asia/Karachi",
              dateStyle: "medium",
              timeStyle: "short",
            });
            const title = !r.fromStatus
              ? `Order created (${STATUS_LABELS[r.toStatus]})`
              : r.fromStatus === r.toStatus
              ? r.note ?? "Updated"
              : `${STATUS_LABELS[r.fromStatus]} → ${STATUS_LABELS[r.toStatus]}`;
            const showNote = r.fromStatus && r.fromStatus !== r.toStatus && r.note;

            return (
              <div key={r.id} className="border-b pb-3 last:border-0 last:pb-0">
                <p className="font-medium">{title}</p>
                {showNote && <p className="text-sm text-gray-700">Note: {r.note}</p>}
                <p className="text-sm text-gray-500">
                  {r.changedBy.fullName} · {when}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading order...</p>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}


