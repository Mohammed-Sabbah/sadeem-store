const HEBRON_TZ = "Asia/Hebron";
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function getHebronMidnightUtc(year, month, day) {
    const utcGuess = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    const hourParts = new Intl.DateTimeFormat("en-US", {
        timeZone: HEBRON_TZ,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).formatToParts(utcGuess);
    const hebronHour = Number(hourParts.find((p) => p.type === "hour")?.value ?? 0);
    const offsetHours = hebronHour >= 12 ? hebronHour - 24 : hebronHour;
    return new Date(utcGuess.getTime() - offsetHours * 60 * 60 * 1000);
}

function parseDateOnlyParts(raw) {
    const match = DATE_ONLY_PATTERN.exec(String(raw || "").trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== month - 1 ||
        check.getUTCDate() !== day
    ) {
        return null;
    }
    return { year, month, day };
}

/**
 * Converts a date filter string into a MongoDB range boundary using Asia/Hebron
 * calendar boundaries for YYYY-MM-DD inputs.
 * Returns { operator: "$gte" | "$lt" | "$lte", date: Date } or null if invalid.
 */
function parseHebronDateBoundary(value, { endOfDay = false } = {}) {
    const trimmed = String(value || "").trim();
    if (!trimmed) return null;

    if (DATE_ONLY_PATTERN.test(trimmed)) {
        const parts = parseDateOnlyParts(trimmed);
        if (!parts) return null;
        if (endOfDay) {
            const nextDayUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
            const nextStart = getHebronMidnightUtc(
                nextDayUtc.getUTCFullYear(),
                nextDayUtc.getUTCMonth() + 1,
                nextDayUtc.getUTCDate()
            );
            return { operator: "$lt", date: nextStart };
        }
        return {
            operator: "$gte",
            date: getHebronMidnightUtc(parts.year, parts.month, parts.day),
        };
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
        operator: endOfDay ? "$lte" : "$gte",
        date: parsed,
    };
}

function buildHebronCreatedAtFilter(fromValue, toValue) {
    const filter = {};
    let startDate = null;
    let endDate = null;
    let endInclusive = true;

    if (fromValue) {
        const startBoundary = parseHebronDateBoundary(fromValue, { endOfDay: false });
        if (!startBoundary) return { invalid: "start" };
        filter[startBoundary.operator] = startBoundary.date;
        startDate = startBoundary.date;
    }

    if (toValue) {
        const endBoundary = parseHebronDateBoundary(toValue, { endOfDay: true });
        if (!endBoundary) return { invalid: "end" };
        filter[endBoundary.operator] = endBoundary.date;
        endDate = endBoundary.date;
        endInclusive = endBoundary.operator === "$lte";
    }

    if (startDate && endDate && (endInclusive ? startDate > endDate : startDate >= endDate)) {
        return { invalid: "range" };
    }

    return { filter };
}

module.exports = {
    HEBRON_TZ,
    getHebronMidnightUtc,
    parseHebronDateBoundary,
    buildHebronCreatedAtFilter,
};
