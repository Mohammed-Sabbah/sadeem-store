const wishlistService = require('../services/wishlist.service');
const { success } = require('../utils/responses');

async function getWishlist(req, res, next) {
    try {
        return success(res, 200, { wishlist: await wishlistService.getWishlist(req.user._id) });
    } catch (err) {
        return next(err);
    }
}

async function changeWishlist(req, res, next) {
    try {
        return success(res, 200, { wishlist: await wishlistService.writeWishlist(req.user._id, req.body) });
    } catch (err) {
        return next(err);
    }
}

async function importWishlist(req, res, next) {
    try {
        return success(res, 200, { wishlist: await wishlistService.writeWishlist(req.user._id, req.body, true) });
    } catch (err) {
        return next(err);
    }
}

module.exports = { getWishlist, changeWishlist, importWishlist };
