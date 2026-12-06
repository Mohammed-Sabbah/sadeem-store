const router = require('express').Router();
const { authenticate, authorize } = require('../middleware/auth');
const { ROLE } = require('../constants/enums');
const { getCart, changeCart, importCart } = require('../controllers/cart.controller');
const { validateCartChange, validateCartImport } = require('../schemas/cartSchema');

router.use(authenticate);
router.use(authorize(ROLE.USER));
router.get('/', getCart);
router.patch('/', validateCartChange, changeCart);
router.post('/import', validateCartImport, importCart);

module.exports = router;
