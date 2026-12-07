const {
    normalizeAttributeKey,
    getNormalizedAttributeDefinitionKey,
} = require('./attributes');

function slugify(text) {
    return String(text || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\w\u0621-\u064A-]+/g, '')
        .replace(/--+/g, '-');
}

function mergeVariantAttributes(currentDefinitions, submittedDefinitions) {
    const mergedDefinitions = [...currentDefinitions];
    const definitionIndexes = new Map(
        mergedDefinitions.map((definition, index) => [
            getNormalizedAttributeDefinitionKey(definition),
            index,
        ])
    );

    for (const definition of submittedDefinitions) {
        const normalizedKey = getNormalizedAttributeDefinitionKey(definition);
        const existingIndex = definitionIndexes.get(normalizedKey);
        if (existingIndex === undefined) {
            definitionIndexes.set(normalizedKey, mergedDefinitions.length);
            mergedDefinitions.push(definition);
        } else {
            mergedDefinitions[existingIndex] = definition;
        }
    }

    return mergedDefinitions;
}

function removeVariantAttribute(definitions, attributeKey) {
    const normalizedKey = normalizeAttributeKey(attributeKey);
    return definitions.filter((definition) =>
        getNormalizedAttributeDefinitionKey(definition) !== normalizedKey
    );
}

module.exports = {
    mergeVariantAttributes,
    removeVariantAttribute,
    slugify,
};
