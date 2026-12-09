const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const { ROLE } = require('../constants/enums');
const { getWishlist, changeWishlist, importWishlist } = require('../controllers/wishlist.controller');
const { validateWishlistChange, validateWishlistImport } = require('../schemas/wishlistSchema');

router.use(authenticate);
router.use(authorize(ROLE.USER));
router.get('/', getWishlist);
router.patch('/', validateWishlistChange, changeWishlist);
router.post('/import', validateWishlistImport, importWishlist);

module.exports = router;
