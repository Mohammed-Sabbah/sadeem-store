# Sadeem Delivery System

This document describes the current delivery-task implementation in the backend.

## Delivery plans and routing

Checkout creates one `Order` per store and an `OrderGroup` for the whole
checkout. Each Order stores its delivery-plan snapshot and ordered legs:

- `LOCAL_ONLY`: one `LOCAL_DELIVERY` leg from the store to the customer.
- `MIXED_EXTERNAL`: `COLLECTING`, each adjacent `HUB_TRANSFER`, then
  `FINAL_DELIVERY`.

The route order is defined in `backend/constants/delivery-route.js`.
Mixed deliveries keep the existing `WAIT_ALL` rule: final delivery legs
become ready only after all non-cancelled Orders in the same OrderGroup
have arrived at the destination Hub.

Legs remain backend workflow records. Admin task-creation requests contain
Order IDs; the backend selects and stores each Order's next READY leg.

## Task states and assignment

The task status lifecycle is:

`IN_PROGRESS → COMPLETED`

An Admin creates a task with both `orderIds` and an active `driverId`.
Creation validates each Order, selects exactly one eligible READY leg per
Order, checks prerequisites and route compatibility, snapshots the task
locations, and changes those legs from `READY` to `IN_PROGRESS` in the
same MongoDB transaction. The new task starts with `IN_PROGRESS`,
`assignedAt`, and `startedAt` set.

There is no driver acceptance, start, assignment, or reassignment endpoint.
Only the assigned Driver can read or process the task. Admins can list and
inspect tasks and create them; drivers cannot change assignment or manage
other drivers' tasks.

Each task item represents one Order and its internal delivery-leg ID. Its
outcome starts as `pending`, and can become `succeeded` or `cancelled`.
The task remains `IN_PROGRESS` while any item is pending. It becomes
`COMPLETED` when every task item has a terminal outcome. Delivery legs
continue through their own plan states, and a later stage requires a new
task.

## Creating a task

`POST /api/delivery` — Admin:

```json
{
  "orderIds": [
    "64f000000000000000000001",
    "64f000000000000000000002"
  ],
  "driverId": "64f000000000000000000003"
}
```

The request rejects duplicate, invalid, missing, cancelled, or otherwise
ineligible Orders; Orders with no READY stage; and Orders whose next legs
do not share a compatible type, origin, destination, and route. The
backend also checks `WAIT_ALL` before creating a final-delivery task.
Clients cannot submit `legId`, task type, locations, or earnings.

## Completing Orders in a task

`PATCH /api/delivery/:id/complete` — assigned Driver:

```json
{
  "items": [
    {
      "orderId": "64f000000000000000000001",
      "outcome": "succeeded"
    }
  ]
}
```

Requests may handle one or more task Orders at a time. Each `orderId`
must belong to the task and must still be pending; duplicate IDs, extra
Orders, and repeated terminal outcomes are rejected. Supported outcomes
are `succeeded` and `cancelled`.

For `succeeded`, the backend completes that Order's task leg, advances
its delivery plan, releases any newly eligible `WAIT_ALL` final legs,
updates Order and OrderGroup completion, and records the stored earning
allocation for that task item. All changes are in one MongoDB
transaction. The task remains `IN_PROGRESS` until every task Order has a
terminal outcome.

An Order-level `cancelled` outcome is accepted by request validation but
currently rejected by the service with `409`. Existing Order cancellation
rules do not allow cancellation while a related task is in progress or
after a delivery leg has completed. Those rules are not bypassed by task
completion; a safe policy for cancelling a whole Order during delivery
requires a separate decision.

## Unavailable items during collection

An assigned Driver may cancel an unavailable item only while handling an
active `COLLECTING` task and only when its Order belongs to that task:

`PATCH /api/delivery/:id/orders/:orderId/items/:variantId/cancel-unavailable`

```json
{
  "cancellationReason": "Out of stock at the store"
}
```

The reason is required and must indicate that the item is unavailable.
The operation reuses the existing order-item cancellation service and
refund, inventory restoration, OrderGroup delivery-fee recalculation,
and pending store-earning update, all in the existing MongoDB
transaction. A duplicate cancellation is rejected.

If active items remain in that Order, the Order and task item remain
eligible for the Driver to continue collection. If this was the Order's
last active item, the existing service cancels the Order and its
non-completed legs, records the task item's `cancelled` outcome, and
keeps other Orders in the OrderGroup unchanged. If all Orders in the
group are cancelled, the existing OrderGroup cancellation and refund
behavior applies.

This driver-specific item flow does not relax the separate
OrderGroup-cancellation rules. It does not provide whole-Order
cancellation during an active delivery task.

## Driver earnings

At task creation, the backend calculates each task item's expected
earning using the existing delivery-fee allocation rules and stores it
on the item. The task's `driverEarning` is the rounded sum of those item
allocations and is for display; task creation does not create an earning
transaction or change the driver's balance.

When an Order's task leg succeeds, its stored item allocation is recorded
as one approved `DRIVER_EARNING` transaction in the same MongoDB
transaction as the leg and task-item update. A deterministic
task-and-Order idempotency key and the unique transaction index prevent
duplicate earnings. Cancelled task items do not earn. Completion does not
recalculate the stored allocation.

Thus a task with some cancelled Orders records earnings only for
successfully completed task items. The task-level expected total may be
higher than the sum actually earned if some Orders are cancelled.

## Cancellation and retries

There is no task-level admin cancellation, failed-item outcome, or
retry-failed endpoint in this lifecycle. Tasks begin in progress, so the
former unstarted-task cancellation workflow is not compatible. Drivers
cannot cancel a whole Order through the task completion endpoint when
delivery work is active.

Whole-OrderGroup cancellation remains available only under its existing
OrderGroup, delivery-leg, and related-task restrictions. The driver
unavailable-item route is separate and does not weaken those restrictions.

## Authorization and transaction boundaries

- Task creation is Admin-only and requires an active Driver.
- Task listing and details are available to Admins and Drivers; a Driver
  only sees tasks assigned to their own user ID.
- Completion and unavailable-item cancellation require the assigned
  Driver, verified again in the service layer.
- Task creation, per-Order completion, Order/OrderGroup updates, earnings,
  and unavailable-item cancellation use MongoDB transactions.
- The database must support transactions (replica set or sharded cluster).

## Known limitations

- Whole-Order cancellation after a task starts is rejected by the
  existing cancellation policy; no new refund policy is introduced.
- Admin cannot cancel a task after its creation because it starts in
  progress and the former endpoint only allowed unstarted tasks.
- If an unavailable item is cancelled after task creation, the task's
  expected earning snapshot is not recalculated; completion uses the
  amount stored at creation. Any policy for adjusting that expectation
  after a delivery-fee recalculation remains unresolved.
- There is no automatic dispatch, automatic retry, driver cash
  settlement, GPS location, or delivery-event history.
