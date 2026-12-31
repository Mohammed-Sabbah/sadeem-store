const error = require("./error");

function normalizeNote(value) {
    if (typeof value !== "string" || value.length > 500) {
        throw error("يجب أن تكون ملاحظات الطلب نصاً لا يتجاوز 500 حرف.", 400);
    }
    return value.trim();
}

function normalizeOrderNotes({ customerNote, customerNotesByStore }) {
    if (customerNotesByStore === undefined) {
        const note = customerNote === undefined ? "" : normalizeNote(customerNote);
        return note ? { customerNote: note } : {};
    }
    if (customerNote !== undefined || !customerNotesByStore ||
        typeof customerNotesByStore !== "object" || Array.isArray(customerNotesByStore)) {
        throw error("ملاحظات المتاجر غير صالحة.", 400);
    }
    const notes = {};
    for (const [id, value] of Object.entries(customerNotesByStore)) {
        if (!/^[a-f0-9]{24}$/.test(id)) throw error("معرّف المتجر غير صالح.", 400);
        const note = normalizeNote(value);
        if (note) notes[id] = note;
    }
    return Object.keys(notes).length ? { customerNotesByStore: notes } : {};
}

// Bind even a single note to the server-resolved store before deferred payment.
function resolveStoreNotes({ customerNote, customerNotesByStore = {} }, orders) {
    const ids = orders.map(order => String(order.storeId));
    if (customerNote && ids.length === 1) return { [ids[0]]: customerNote };
    if (customerNote || Object.keys(customerNotesByStore).some(id => !ids.includes(id))) {
        throw error("حدّد ملاحظات كل متجر في الطلب بشكل منفصل.", 400);
    }
    return customerNotesByStore;
}

module.exports = { normalizeOrderNotes, resolveStoreNotes };
