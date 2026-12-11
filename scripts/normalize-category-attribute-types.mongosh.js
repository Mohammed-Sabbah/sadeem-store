// One-time data fix. Run manually with mongosh; NOT imported by the application.
//
// Some legacy category documents store variant attribute types capitalized
// ('String', 'Number', ...). The API compares types case-sensitively, so
// normalize every stored type to its lowercase canonical form once.
//
// Usage:
//   mongosh "<MONGO_URI>" --file scripts/normalize-category-attribute-types.mongosh.js
//
// Verify afterwards:
//   mongosh "<MONGO_URI>" --eval 'db.categories.countDocuments({"variantAttributes": {$elemMatch: {type: {$nin: ["string","number","boolean"]}}}})'
// (expected: 0)
//
// Safe to re-run: categories already canonical are left untouched.

const canonicalTypes = ['string', 'number', 'boolean'];
let fixedCount = 0;
let scannedCount = 0;

db.categories.find({ variantAttributes: { $exists: true, $ne: [] } }).forEach((category) => {
  scannedCount += 1;
  let changed = false;
  const variantAttributes = (category.variantAttributes || []).map((attribute) => {
    const normalized = String(attribute.type || 'string').trim().toLowerCase();
    const type = canonicalTypes.includes(normalized) ? normalized : 'string';
    if (type !== attribute.type) changed = true;
    return { ...attribute, type };
  });

  if (changed) {
    db.categories.updateOne(
      { _id: category._id },
      { $set: { variantAttributes } }
    );
    fixedCount += 1;
    print(`Normalized attribute types in category ${category._id} (${category.title || category.slug || 'untitled'})`);
  }
});

print(`Scanned ${scannedCount} categories with variant attributes; normalized ${fixedCount}.`);
