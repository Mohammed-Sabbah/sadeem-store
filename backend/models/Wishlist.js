const mongoose = require('mongoose');

const wishlistItemSchema = new mongoose.Schema({
    productId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, maxlength: 160 },
}, { _id: false });

const wishlistSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    revision: { type: Number, default: 0, min: 0 },
    items: { type: [wishlistItemSchema], default: [] },
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Wishlist', wishlistSchema);
