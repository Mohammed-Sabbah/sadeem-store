const { error } = require('../utils/responses');

function notFound(req, res) {
    return error(res, 404, 'المسار المطلوب غير موجود.');
}

module.exports = notFound;
