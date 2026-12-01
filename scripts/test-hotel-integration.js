// Real CAP -> HotelManagement HTTP -> MongoDB test, isolated from business data.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const { randomUUID, randomBytes } = require('node:crypto');
const cds = require('@sap/cds');
const express = require('express');

async function main() {
    if (!process.env.MONGODB_TEST_URL) throw new Error('Set MONGODB_TEST_URL to a test replica set connection.');
    const backend = process.env.HOTEL_MANAGEMENT_BACKEND_PATH || path.resolve(__dirname, '../../Hotel-Management-System-main/backend');
    const load = createRequire(path.join(backend, 'package.json'));
    const mongoose = load('mongoose');
    const Room = load('./models/roomModel');
    const RoomType = load('./models/roomTypeModel');
    const Booking = load('./models/bookingModel');
    const BookingRequest = load('./models/bookingRequestModel');
    const Guest = load('./models/guestModel');
    const Invoice = load('./models/invoiceModel');
    const database = `hotel_cap_test_${randomUUID().replaceAll('-', '')}`;
    let managementServer, capServer;
    try {
        process.env.NODE_ENV = 'test';
        process.env.FRONTEND_URL = 'http://localhost:5173';
        process.env.HOTEL_BOOKING_API_KEY = randomUUID();
        await mongoose.connect(process.env.MONGODB_TEST_URL, { dbName: database, serverSelectionTimeoutMS: 5000 });
        await Promise.all([Room, RoomType, Booking, BookingRequest, Guest, Invoice].map(model => model.init()));
        const type = await RoomType.create({ typeName: 'Live Test Double', basePrice: 800000, capacity: 2, amenities: ['wifi'] });
        const room = await Room.create({ roomNumber: 'CAP-TEST', floor: '1', roomType: type._id, isBookableOnline: true });
        managementServer = load('./app')().listen(0, '127.0.0.1');
        await new Promise(resolve => managementServer.once('listening', resolve));
        process.env.HOTEL_MANAGEMENT_URL = `http://127.0.0.1:${managementServer.address().port}`;
        const model = await cds.load('srv/hotel-service.cds');
        await cds.deploy(model).to('sqlite::memory:');
        const app = express();
        await cds.serve('HotelService').from(model).in(app);
        capServer = app.listen(0, '127.0.0.1');
        await new Promise(resolve => capServer.once('listening', resolve));
        const base = `http://127.0.0.1:${capServer.address().port}/hotel`;
        const post = async (action, body) => {
            const response = await fetch(`${base}/${action}`, { method: 'POST',
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
            return { status: response.status, body: await response.json() };
        };
        const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
        const item = { requestId: randomUUID(), accessToken: randomBytes(24).toString('hex'), roomId: String(room._id),
            checkIn: day(10), checkOut: day(12), guests: 2, guestName: 'CAP Integration Guest', phone: '0901234567' };
        const availability = async () => (await (await fetch(`${base}/availableRooms(checkIn=${item.checkIn},checkOut=${item.checkOut},guests=2)`)).json()).value;
        assert.equal((await availability()).length, 1);
        const created = await post('createBooking', item);
        assert.equal(created.status, 200, JSON.stringify(created.body));
        assert.equal(Number(created.body.totalPrice), 1600000);
        assert.equal(created.body.canCancel, true);
        assert.equal(await Booking.countDocuments(), 1);
        assert.equal((await availability()).length, 0);
        assert.equal((await post('createBooking', item)).status, 200);
        assert.equal(await Booking.countDocuments(), 1);
        const keys = { reference: created.body.reference, accessToken: created.body.accessToken };
        const booking = await Booking.findOne();
        assert.equal(booking.source, 'hotelbooking');
        assert.equal(booking.createdBy, undefined);
        await Booking.updateOne({ _id: booking._id }, { status: 'checked_in' });
        const checkedIn = await post('lookupBooking', keys);
        assert.equal(checkedIn.body.status, 'checked_in');
        assert.equal(checkedIn.body.canCancel, false);
        assert.equal((await post('cancelBooking', keys)).status, 409);
        await Booking.updateOne({ _id: booking._id }, { status: 'confirmed' });
        await Invoice.create({ booking: booking._id, totalAmount: booking.totalPrice, paymentStatus: 'paid' });
        assert.equal((await post('lookupBooking', keys)).body.cancelReasonCode, 'INVOICE_PAID');
        assert.equal((await post('cancelBooking', keys)).status, 409);
        await Invoice.updateOne({ booking: booking._id }, { paymentStatus: 'pending' });
        assert.equal((await post('cancelBooking', keys)).body.status, 'cancelled');
        assert.equal((await post('cancelBooking', keys)).body.status, 'cancelled');
        assert.equal((await availability()).length, 1);
        assert.equal((await post('createBooking', item)).body.status, 'cancelled');
        assert.equal(await Booking.countDocuments(), 1);
        console.log('PASS: real CAP -> HotelManagement -> MongoDB; availability, pricing, replay, check-in, invoice, cancellation.');
    } finally {
        for (const server of [capServer, managementServer]) if (server) await new Promise(resolve => server.close(resolve));
        await cds.disconnect();
        if (mongoose.connection.readyState === 1 && mongoose.connection.name === database) await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
