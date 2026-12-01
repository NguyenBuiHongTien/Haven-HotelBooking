const cds = require('@sap/cds');
// Add only the new integration table. Never redeploy/seed existing data.
async function ensureStorage() {
    const model = cds.model || await cds.load('srv/hotel-service.cds');
    const db = await cds.connect.to('db');
    const statement = cds.compile.to.sql(model).find(sql => /^CREATE TABLE hotel_booking_OnlineRequests\b/.test(sql));
    if (!statement) throw new Error('Missing OnlineRequests storage model');
    await db.run(statement.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS '));
    const columns = await db.run('PRAGMA table_info(hotel_booking_OnlineRequests)');
    for (const [name, type] of [['outcome', "NVARCHAR(20) DEFAULT 'PENDING'"], ['failureStatus', 'INTEGER']]) {
        if (!columns.some(column => column.name === name))
            await db.run(`ALTER TABLE hotel_booking_OnlineRequests ADD COLUMN ${name} ${type}`);
    }
}
module.exports = { ensureStorage };
