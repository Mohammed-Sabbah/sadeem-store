const router = require("express").Router()
const { ROLE } = require("../constants/enums")
const {
    getMe,
    updateProfile,
    createDriver,
    listUsers,
    listUser,
    changeUserStatus,
    changeDriverStatus
} = require("../controllers/user.controller")
const { authenticate, authorize } = require("../middleware/auth")
const {
    validateCreateDriver,
    validateListUsers,
    validateUpdateProfile,
    validateUserId,
    validateChangeUserStatus,
} = require("../schemas/userSchema")

router.use(authenticate)

router.get("/me", getMe)
router.patch("/profile", validateUpdateProfile, updateProfile)

router.get('/me/influencer', authorize(ROLE.USER), require('../schemas/couponSchema').pagination,
    require('../controllers/coupon.controller').me);

router.use(authorize(ROLE.ADMIN))
router.get("/", validateListUsers, listUsers)
router.post("/driver", validateCreateDriver, createDriver)
router.get("/:id", validateUserId, listUser)
router.patch("/user/:id/status", validateChangeUserStatus, changeUserStatus)
router.patch("/driver/:id/status", validateChangeUserStatus, changeDriverStatus)

module.exports = router