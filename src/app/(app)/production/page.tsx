import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import {
  FLOW_STATUSES,
  STATUS_LABELS,
  formatOrderNumber,
  isFlowStatus,
  type FlowStatus,
  type OrderStatusValue,
} from "@/lib/orders";
import { isReceived } from "@/lib/outsourcing";
import { todayInKarachi, formatDate, dayDiff } from "@/lib/dates";
import { advanceFromQueue } from "./actions";
import { AdvanceButton } from "./advance-button";
import { RefreshButton } from "./refresh-button";

type SearchParams = Promise<{ stage?: string }>;

const QUEUE_STATUSES: OrderStatusValue[] = [...FLOW_STATUSES, "PARTIALLY_DELIVERED"];

function stageTitle(stage: FlowStatus): string {
  return stage === "READY" ? "Ready / To deliver" : STATUS_LABELS[stage];
}

function dueText(diff: number, deliveryDate: Date): string {
  if (diff < 0) {
    const days = -diff;
    return `Overdue by ${days} day${days === 1 ? "" : "s"} (${formatDate(deliveryDate)})`;
  }
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  return `Due ${formatDate(deliveryDate)}`;
}

async function QueueContent({ searchParams }: { searchParams: SearchParams }) {
  const { stage } = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view the production queue.
      </p>
    );
  }

  const canMove = can(user.role, "orders.changeStatus");
  const canDeliver = can(user.role, "orders.deliver");
  const today = todayInKarachi();

  const orders = await prisma.order.findMany({
    where: { factoryId: user.factoryId, status: { in: QUEUE_STATUSES } },
    orderBy: [{ priority: "desc" }, { deliveryDate: "asc" }, { orderNumber: "asc" }],
    take: 300,
    include: {
      customer: { select: { name: true } },
      manufacturer: { select: { name: true } },
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
      deliveries: {
        where: { voidedAt: null },
        select: { items: { select: { quantity: true } } },
      },
    },
  });

  const cards = orders.map((order) => {
    const group: FlowStatus =
      order.status === "PARTIALLY_DELIVERED" ? "READY" : (order.status as FlowStatus);
    const totalQty = order.items.reduce((s, i) => s + i.quantity, 0);
    const delivered = order.deliveries.reduce(
      (s, d) => s + d.items.reduce((x, di) => x + di.quantity, 0),
      0
    );
    const diff = dayDiff(order.deliveryDate, today);
    return {
      order,
      group,
      totalQty,
      delivered,
      diff,
      overdue: diff < 0,
      urgent: order.priority === "URGENT",
    };
  });

  const stageParam = stage ?? "";
  const filter: "all" | "attention" | FlowStatus =
    stageParam === "attention" ? "attention" : isFlowStatus(stageParam) ? stageParam : "all";

  const attentionCount = cards.filter((c) => c.overdue || c.urgent).length;
  const overdueCount = cards.filter((c) => c.overdue).length;
  const urgentCount = cards.filter((c) => c.urgent).length;

  const visible =
    filter === "all"
      ? cards
      : filter === "attention"
      ? cards.filter((c) => c.overdue || c.urgent)
      : cards.filter((c) => c.group === filter);

  const stagesToShow: FlowStatus[] =
    filter === "all"
      ? [...FLOW_STATUSES]
      : filter === "attention"
      ? FLOW_STATUSES.filter((s) => visible.some((c) => c.group === s))
      : [filter];

  const chips = [
    { value: "all", label: `All (${cards.length})` },
    { value: "attention", label: `Needs attention (${attentionCount})` },
    ...FLOW_STATUSES.map((s) => ({
      value: s,
      label: `${STATUS_LABELS[s]} (${cards.filter((c) => c.group === s).length})`,
    })),
  ];

  return (
    <div className="space-y-6">
      {(overdueCount > 0 || urgentCount > 0) && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
          {overdueCount > 0 && (
            <p className="font-semibold">
              {overdueCount} overdue order{overdueCount === 1 ? "" : "s"}
            </p>
          )}
          {urgentCount > 0 && (
            <p className="font-semibold">
              {urgentCount} urgent order{urgentCount === 1 ? "" : "s"}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {chips.map((chip) => (
          <Link
            key={chip.value}
            href={chip.value === "all" ? "/production" : `/production?stage=${chip.value}`}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium ${
              filter === chip.value
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {chip.label}
          </Link>
        ))}
      </div>

      {stagesToShow.length === 0 && (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          Nothing needs attention right now.
        </div>
      )}

      {stagesToShow.map((stageName) => {
        const group = visible.filter((c) => c.group === stageName);
        const nextStage =
          stageName !== "READY" ? FLOW_STATUSES[FLOW_STATUSES.indexOf(stageName) + 1] : null;

        return (
          <section key={stageName} className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              {stageTitle(stageName)}
              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-sm font-medium text-gray-700">
                {group.length}
              </span>
            </h2>

            {group.length === 0 ? (
              <p className="rounded-xl border bg-white p-4 text-gray-500">No orders in this stage.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.map(({ order, totalQty, delivered, diff, overdue, urgent }) => {
                  const shownItems = order.items.slice(0, 3);
                  const moreItems = order.items.length - shownItems.length;
                  const withFactory =
                    !!order.manufacturer && !!order.manufacturerRate && !isReceived(order.status);

                  return (
                    <div
                      key={order.id}
                      className={`rounded-xl border bg-white p-4 ${
                        overdue ? "border-l-4 border-l-red-600" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            href={`/orders/${order.id}`}
                            className="text-sm font-semibold text-blue-700 underline"
                          >
                            {formatOrderNumber(order.orderNumber)}
                          </Link>
                          <p className="text-lg font-semibold">{order.customer.name}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {urgent && (
                            <span className="rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white">
                              URGENT
                            </span>
                          )}
                          {withFactory && order.manufacturer && (
                            <span className="rounded-full bg-purple-100 px-2 py-1 text-xs font-bold text-purple-800">
                              With {order.manufacturer.name}
                            </span>
                          )}
                          {order.status === "PARTIALLY_DELIVERED" && (
                            <StatusBadge status="Partially Delivered" />
                          )}
                        </div>
                      </div>

                      <ul className="mt-2 space-y-1 text-sm text-gray-700">
                        {shownItems.map((i) => (
                          <li key={i.id}>
                            {i.boxType}
                            {i.sizeLabel ? ` (${i.sizeLabel})` : ""} · {i.length.toString()} ×{" "}
                            {i.width.toString()}
                            {i.height ? ` × ${i.height.toString()}` : ""} in ·{" "}
                            <span className="font-semibold">{i.quantity.toLocaleString("en-US")}</span>
                            {i.cuttingLength && i.cuttingWidth && (
                              <span className="block text-gray-500">
                                Cut {i.cuttingLength.toString()} × {i.cuttingWidth.toString()} in
                                {i.rollWidth ? ` · Roll ${i.rollWidth.toString()} in` : ""}
                              </span>
                            )}
                          </li>
                        ))}
                        {moreItems > 0 && <li className="text-gray-500">+ {moreItems} more</li>}
                      </ul>

                      <p className="mt-2 text-sm text-gray-600">
                        {delivered > 0
                          ? `${Math.max(totalQty - delivered, 0).toLocaleString("en-US")} of ${totalQty.toLocaleString("en-US")} boxes left to deliver`
                          : `${totalQty.toLocaleString("en-US")} boxes in total`}
                      </p>

                      <p
                        className={`mt-1 text-sm font-medium ${
                          overdue ? "text-red-700" : diff <= 1 ? "text-orange-700" : "text-gray-600"
                        }`}
                      >
                        {dueText(diff, order.deliveryDate)}
                      </p>

                      {order.notes && (
                        <p className="mt-2 line-clamp-2 text-sm text-gray-500">Note: {order.notes}</p>
                      )}

                      {canMove && withFactory && order.manufacturer && (
                        <AdvanceButton
                          action={advanceFromQueue.bind(null, order.id)}
                          current={order.status}
                          target="READY"
                          label={`Received from ${order.manufacturer.name} → Ready`}
                        />
                      )}

                      {canMove && !withFactory && nextStage && (
                        <AdvanceButton
                          action={advanceFromQueue.bind(null, order.id)}
                          current={order.status}
                          target={nextStage}
                          label={`Move to ${STATUS_LABELS[nextStage]} →`}
                        />
                      )}

                      {canDeliver && stageName === "READY" && (
                        <Link
                          href={`/orders/${order.id}/deliver`}
                          className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-md bg-blue-600 px-4 text-base font-medium text-white hover:bg-blue-700"
                        >
                          Record Delivery
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export default function ProductionPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Production Queue</h1>
        <RefreshButton />
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading production queue...</p>}>
        <QueueContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

