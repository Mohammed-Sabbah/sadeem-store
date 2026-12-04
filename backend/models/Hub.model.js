const mongoose = require('mongoose');
const { addressSchema } = require('./address');

const hubSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        address: {
            type: addressSchema,
            required: true,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);
hubSchema.index({ "address.region": 1 }, { unique: true });

module.exports = mongoose.model('Hub', hubSchema);
