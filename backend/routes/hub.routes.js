const router = require('express').Router();
const { ROLE } = require('../constants/enums');
const { authenticate, authorize } = require('../middleware/auth');
const {
    validateHubId,
    validateHubFilters,
    validateCreateHub,
    validateUpdateHub,
} = require('../schemas/hubSchema');
const {
    loadHub,
    createHub,
    getHubs,
    getHubById,
    updateHub,
    toggleHubStatus,
} = require('../controllers/hub.controller');

router.use(authenticate, authorize(ROLE.ADMIN));

router.post('/', validateCreateHub, createHub);
router.get('/', validateHubFilters, getHubs);
router.get('/:hubId', validateHubId, getHubById);
router.patch('/:hubId', validateHubId, loadHub, validateUpdateHub, updateHub);
router.patch('/:hubId/status', validateHubId, toggleHubStatus);

module.exports = router;
