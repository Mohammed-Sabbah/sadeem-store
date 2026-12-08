const OrderNumberCounter = require("../models/OrderNumberCounter.model");

async function generateOrderNumber(session = null) {
    const year = new Date().getUTCFullYear();
    const key = `order-number:${year}`;
    let query = OrderNumberCounter.findOneAndUpdate(
        { key },
        {
            $setOnInsert: { key },
            $inc: { sequence: 1 },
        },
        {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
            runValidators: true,
        }
    );
    if (session) query = query.session(session);
    const counter = await query;
    return `ORD-${year}-${String(counter.sequence).padStart(6, "0")}`;
}

module.exports = { generateOrderNumber };
