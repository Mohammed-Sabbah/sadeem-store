const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const { error, success } = require("../utils/responses");
const { subscribe, unsubscribe, testPush } = require("../controllers/push.controller");
const { publicKey } = require("../services/push.service");

router.get("/", (_req, res) => success(res, 200, { publicKey }));
router.post("/remove", unsubscribe);
router.use(rateLimit({
    windowMs: 60000, max: 12, keyGenerator: req => String(req.user._id),
    handler: (_req, res) => error(res, 429, "حاول مرة أخرى بعد دقيقة."),
}));
router.post("/", subscribe);
router.post("/test", testPush);

module.exports = router;
