const test = require("node:test");
const assert = require("node:assert/strict");
const Transaction = require("../models/Transaction.model");
const { updateTransaction } = require("../services/transaction.service");

test("transaction money fields are immutable in the schema", () => {
    assert.equal(Transaction.schema.path("amount").options.immutable, true);
    assert.equal(
        Transaction.schema.path("allocations.storeCreditBalance").options.immutable,
        true
    );
    assert.equal(
        Transaction.schema.path("allocations.withdrawableBalance").options.immutable,
        true
    );
});

test("transaction service rejects amount and allocation updates", async () => {
    await assert.rejects(
        updateTransaction({
            transactionId: "unused",
            updates: { amount: 25 },
        }),
        /Transaction amount and allocations are immutable/
    );
    await assert.rejects(
        updateTransaction({
            transactionId: "unused",
            updates: { allocations: { withdrawableBalance: 25 } },
        }),
        /Transaction amount and allocations are immutable/
    );
});
