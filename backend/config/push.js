const webPush = require("web-push");

function configure() {
    const { VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
    if (!VAPID_SUBJECT && !VAPID_PUBLIC_KEY && !VAPID_PRIVATE_KEY) return null;
    try {
        if (!VAPID_SUBJECT || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) throw new Error();
        webPush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
        return VAPID_PUBLIC_KEY;
    } catch {
        console.warn("[push] Invalid VAPID configuration. Merchant push disabled.");
        return null;
    }
}
const publicKey = configure();

module.exports = { publicKey };
