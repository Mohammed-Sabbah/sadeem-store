const test = require("node:test");
const assert = require("node:assert/strict");
const {
    selectTaskItemsForOrderGroup,
    getDriverItemCancellationState,
} = require("../services/deliveryTask.service");
const {
    DELIVERY_LEG_STATUS,
    DELIVERY_LEG_TYPE,
    DELIVERY_TASK_STATUS,
    ORDER_STATUS,
} = require("../constants/enums");

test("selects only the task orders belonging to the requested order group", () => {
    const taskItems = [
        { orderId: "order-1" },
        { orderId: "order-2" },
        { orderId: "order-3" },
    ];

    assert.deepEqual(
        selectTaskItemsForOrderGroup(taskItems, ["order-1", "order-3"]),
        [taskItems[0], taskItems[2]]
    );
    assert.deepEqual(selectTaskItemsForOrderGroup(taskItems, []), []);
});

test("driver item cancellation is allowed before local delivery starts", () => {
    assert.deepEqual(
        getDriverItemCancellationState({
            status: DELIVERY_TASK_STATUS.PENDING,
            type: DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
        }),
        {
            orderStatus: ORDER_STATUS.PENDING,
            legStatus: DELIVERY_LEG_STATUS.READY,
        }
    );
});

test("driver item cancellation during collecting requires an active collecting task", () => {
    assert.deepEqual(
        getDriverItemCancellationState({
            status: DELIVERY_TASK_STATUS.IN_PROGRESS,
            type: DELIVERY_LEG_TYPE.COLLECTING,
        }),
        {
            orderStatus: ORDER_STATUS.COLLECTING,
            legStatus: DELIVERY_LEG_STATUS.IN_PROGRESS,
        }
    );
    assert.equal(
        getDriverItemCancellationState({
            status: DELIVERY_TASK_STATUS.IN_PROGRESS,
            type: DELIVERY_LEG_TYPE.LOCAL_DELIVERY,
        }),
        null
    );
});
