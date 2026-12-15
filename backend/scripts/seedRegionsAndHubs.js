const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { GAZA_REGIONS } = require('../constants/gaza-regions');
const Region = require('../models/Region');
const Hub = require('../models/Hub.model');

async function seedRegionsAndHubs() {
    await connectDB();

    await Promise.all([
        Region.syncIndexes(),
        Hub.syncIndexes(),
    ]);

    const regions = [];
    const hubs = [];

    for (const region of GAZA_REGIONS) {
        const upsertedRegion = await Region.findOneAndUpdate(
            { id: region.id },
            {
                $set: {
                    id: region.id,
                    name: region.name,
                    isActive: true,
                    center: region.center,
                    cities: region.cities,
                },
            },
            { upsert: true, new: true, runValidators: true }
        );
        regions.push(upsertedRegion);

        const primaryCity = region.cities[0];
        const upsertedHub = await Hub.findOneAndUpdate(
            { 'address.region': region.id },
            {
                $set: {
                    name: `مركز تجميع ${region.name}`,
                    address: {
                        region: region.id,
                        city: primaryCity.id,
                        detailedAddress: `${region.name} - ${primaryCity.name}`,
                        coordinates: region.center,
                    },
                    isActive: true,
                },
            },
            { upsert: true, new: true, runValidators: true }
        );
        hubs.push(upsertedHub);
    }

    console.log(
        `Seeded ${regions.length} active regions (${regions.reduce((sum, r) => sum + (r.cities?.length || 0), 0)} cities) and ${hubs.length} active hubs.`
    );
    for (const region of regions) {
        console.log(`- Region: ${region.id} (${region.name}) | active=${region.isActive} | cities=${region.cities.length}`);
    }
    for (const hub of hubs) {
        console.log(`- Hub: ${hub.name} | region=${hub.address.region} | city=${hub.address.city} | active=${hub.isActive}`);
    }
}

seedRegionsAndHubs()
    .catch((err) => {
        console.error('Failed to seed regions and hubs:', err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect().catch(() => {});
    });
