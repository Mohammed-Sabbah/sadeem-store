const mongoose = require("mongoose");

const orderNumberCounterSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            trim: true,
            unique: true,
        },
        sequence: {
            type: Number,
            required: true,
            min: 0,
        },
    },
    { versionKey: false, timestamps: true }
);

module.exports = mongoose.model(
    "OrderNumberCounter",
    orderNumberCounterSchema
);
