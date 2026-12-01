const { existsSync } = require('node:fs');
if (existsSync('.env')) process.loadEnvFile('.env');
const cds = require('@sap/cds');
(async () => {
    cds.model = await cds.load('srv/hotel-service.cds');
    await require('./integration-storage').ensureStorage();
    await require('@sap/cds/bin/serve').exec('HotelService', '--from', 'srv/hotel-service.cds');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
