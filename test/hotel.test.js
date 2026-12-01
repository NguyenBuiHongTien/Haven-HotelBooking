const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const express = require('express');
const cds = require('@sap/cds');
let server, upstream, base, failAfterCommit = false, failRead = false;
const remote = new Map(), keys = new Map(), calls = [];
const roomId = '123456789012345678901234';
const roomImage = 'https://images.example.test/double.webp';
const roomTypeId = 'abc456789012345678901234';
const room = { roomId, imageUrl: roomImage, name: 'Room 101', roomType: { id: roomTypeId, name: 'Double' }, averageRating: 4.7, reviewCount: 21, description: 'Live room', capacity: 2, nightlyRate: 700000, amenities: ['wifi'], currency: 'VND' };
const day = offset => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0, 10);
};
const attempt = extra => ({ requestId: randomUUID(), accessToken: randomBytes(24).toString('hex'), roomId,
    checkIn: day(10), checkOut: day(12), guests: 2, guestName: 'An', phone: '+84 901 234 567', email: '', note: '', ...extra });
const post = async (action, body) => {
    const response = await fetch(`${base}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
};
const ref = id => `HB-${id.replaceAll('-', '').toUpperCase()}`;
const access = item => ({ reference: ref(item.requestId), accessToken: item.accessToken });

before(async () => {
    process.env.HOTEL_BOOKING_API_KEY = 'test-service-key-at-least-32-characters';
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        assert.equal(req.headers.authorization, `Bearer ${process.env.HOTEL_BOOKING_API_KEY}`);
        calls.push(req.method + ' ' + req.path);
        next();
    });
    const prefix = '/api/integrations/hotel-booking';
    app.get(prefix + '/rooms', (req, res) => res.json({ rooms: [
        room,
        { ...room, roomId: '223456789012345678901234', imageUrl: undefined, averageRating: null, reviewCount: 0 },
        { ...room, roomId: '323456789012345678901234', imageUrl: 'http://images.example.test/room.webp', averageRating: undefined, reviewCount: undefined }
    ] }));
    app.get(prefix + '/rooms/available', (req, res) => {
        assert.equal(req.query.guests, '2');
        res.json({ rooms: [room] });
    });
    app.get(prefix + '/rooms/:roomId/reviews', (req, res) => {
        if (req.params.roomId !== roomId) return res.json({ averageRating: null, reviewCount: 0, commentCount: 0, nextOffset: null, reviews: [] });
        const nextPage = req.query.offset === '20';
        assert.ok(req.query.offset === '0' || nextPage);
        res.json({
            averageRating: 4.7, reviewCount: 21, commentCount: 19, nextOffset: nextPage ? null : 20,
            reviews: [{ rating: 5, comment: nextPage ? 'More feedback' : 'Great room', createdAt: '2026-01-01T00:00:00.000Z',
                guestEmail: 'private@example.test', booking: 'private-booking' }]
        });
    });

    app.post(prefix + '/bookings', (req, res) => {
        const key = req.get('Idempotency-Key');
        assert.ok(key);
        assert.equal(req.body.phone, '0901234567');
        assert.equal(req.body.requestId, undefined);
        assert.equal(req.body.accessToken, undefined);
        if (req.body.note === 'conflict') return res.status(409).json({ message: 'Room is already booked' });
        if (keys.has(key)) return res.json(keys.get(key));
        const bookingId = randomBytes(12).toString('hex');
        const booking = { ...req.body, bookingId, reference: 'REMOTE-' + key, roomName: room.name,
            totalPrice: 1400000, nights: 2, currency: 'VND', status: 'confirmed', canCancel: true,
            // Deliberately ensure CAP does not expose an upstream Guest's private fields.
            email: 'previous@example.test', phone: '0909999999', cancelReason: null, cancelReasonCode: null };
        keys.set(key, structuredClone(booking)); remote.set(bookingId, booking);
        if (failAfterCommit) { failAfterCommit = false; return req.socket.destroy(); }
        res.status(201).json(booking);
    });
    app.get(prefix + '/bookings/:id', (req, res) => {
        if (failRead) return res.status(500).json({ message: 'Internal failure' });
        res.json(remote.get(req.params.id));
    });
    app.post(prefix + '/bookings/:id/cancel', (req, res) => {
        const booking = remote.get(req.params.id);
        if (!booking.canCancel && booking.status !== 'cancelled') return res.status(409).json({ message: 'Blocked' });
        Object.assign(booking, { status: 'cancelled', canCancel: false, cancelReasonCode: 'ALREADY_CANCELLED' });
        res.json(booking);
    });
    upstream = app.listen(0);
    await new Promise(resolve => upstream.once('listening', resolve));
    process.env.HOTEL_MANAGEMENT_URL = `http://localhost:${upstream.address().port}`;
    const model = await cds.load('srv/hotel-service.cds');
    await cds.deploy(model).to('sqlite::memory:');
    const cap = express();
    await cds.serve('HotelService').from(model).in(cap);
    server = cap.listen(0);
    await new Promise(resolve => server.once('listening', resolve));
    base = `http://localhost:${server.address().port}/hotel`;
});
after(async () => {
    for (const srv of [server, upstream]) if (srv) await new Promise(resolve => srv.close(resolve));
    await cds.disconnect();
});

test('catalog and availability use Management data and ObjectIds, not SQLite samples', async () => {
    const catalog = await (await fetch(base + '/Rooms')).json();
    assert.equal(catalog.value.length, 3);
    assert.deepEqual(catalog.value.map(item => [Number(item.averageRating), item.reviewCount]), [[4.7, 21], [0, 0], [0, null]]);
    assert.deepEqual(catalog.value.map(item => item.imageUrl), [roomImage, null, null]);
    assert.equal(catalog.value[0].ID, roomId);
    assert.equal(Number(catalog.value[0].price), 700000);
    const result = await fetch(`${base}/availableRooms(checkIn=${day(10)},checkOut=${day(12)},guests=2)`);
    assert.equal(result.status, 200);
    const [available] = (await result.json()).value;
    assert.equal(available.type, 'Double');
    assert.equal(available.imageUrl, roomImage);
    assert.equal(Number(available.averageRating), 4.7);
    assert.equal(available.reviewCount, 21);
});
test('room reviews are paginated and expose only public fields', async () => {
    const invalid = await fetch(`${base}/roomReviews(roomId='bad',offset=0)`);
    assert.equal(invalid.status, 400);
    const other = await fetch(`${base}/roomReviews(roomId='223456789012345678901234',offset=0)`);
    assert.equal(other.status, 200);
    assert.equal((await other.json()).reviewCount, 0);
    for (const offset of [0, 20]) {
        const response = await fetch(`${base}/roomReviews(roomId='${roomId}',offset=${offset})`);
        assert.equal(response.status, 200);
        const page = await response.json();
        assert.equal(Number(page.averageRating), 4.7);
        assert.equal(page.reviewCount, 21);
        assert.equal(page.commentCount, 19);
        assert.equal(page.nextOffset, offset ? null : 20);
        assert.equal(page.reviews[0].comment, offset ? 'More feedback' : 'Great room');
        assert.deepEqual(Object.keys(page.reviews[0]).sort(), ['comment', 'createdAt', 'rating']);
    }
});


test('booking, current status, private lookup, cancellation and replay', async () => {
    const item = attempt();
    const created = await post('createBooking', item);
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal(created.body.reference, 'REMOTE-' + item.requestId);
    assert.equal(Number(created.body.totalPrice), 1400000);
    assert.equal(created.body.canCancel, true);
    assert.equal(created.body.email, null);
    assert.equal(created.body.phone, '0901234567');
    const stored = await cds.run(cds.ql.SELECT.one.from('hotel.booking.OnlineRequests').where({ ID: item.requestId }));
    assert.equal(stored.tokenHash.length, 64);
    assert.equal(JSON.stringify(stored).includes(item.accessToken), false);
    const beforeCalls = calls.length;
    assert.equal((await post('lookupBooking', { ...access(item), accessToken: '0'.repeat(48) })).status, 404);
    assert.equal(calls.length, beforeCalls);
    const booking = remote.get(stored.externalBookingId);
    Object.assign(booking, { status: 'checked_in', canCancel: false, cancelReasonCode: 'BOOKING_STARTED' });
    const latest = await post('lookupBooking', access(item));
    assert.equal(latest.body.status, 'checked_in');
    assert.equal(latest.body.phone, '0901234567');
    assert.equal(latest.body.email, null);
    assert.equal(latest.body.canCancel, false);
    assert.equal((await post('cancelBooking', access(item))).status, 409);
    Object.assign(booking, { status: 'confirmed', canCancel: true });
    assert.equal((await post('cancelBooking', access(item))).body.status, 'cancelled');
    assert.equal((await post('cancelBooking', access(item))).body.status, 'cancelled');
    assert.equal((await post('createBooking', item)).body.status, 'cancelled');
    assert.equal((await fetch(base + '/OnlineRequests')).status, 404);
});
test('lost response after remote commit recovers with same durable request and no duplicate', async () => {
    const item = attempt();
    const count = remote.size;
    failAfterCommit = true;
    assert.equal((await post('createBooking', item)).status, 503);
    const stored = await cds.run(cds.ql.SELECT.one.from('hotel.booking.OnlineRequests').where({ ID: item.requestId }));
    assert.ok(stored);
    assert.equal(stored.externalBookingId, null);
    assert.equal((await post('lookupBooking', access(item))).status, 200);
    assert.equal((await post('createBooking', item)).status, 200);
    assert.equal(remote.size, count + 1);
});
test('failure to read status after creation retains request for safe retry', async () => {
    const item = attempt();
    const count = remote.size;
    failRead = true;
    const result = await post('createBooking', item);
    assert.equal(result.status, 503);
    failRead = false;
    assert.equal((await post('createBooking', item)).status, 200);
    assert.equal(remote.size, count + 1);
});
test('reject changed payload or wrong secret for an existing request', async () => {
    const item = attempt();
    assert.equal((await post('createBooking', item)).status, 200);
    assert.equal((await post('createBooking', { ...item, note: 'changed' })).status, 409);
    assert.equal((await post('createBooking', { ...item, accessToken: '0'.repeat(48) })).status, 404);
});
test('validate integration rules locally and surface upstream conflicts', async () => {
    for (const invalid of [{ checkOut: day(50) }, { guests: 0 }, { phone: '1234567890' }, { email: 'bad' }, { checkIn: day(-1) }]) {
        assert.equal((await post('createBooking', attempt(invalid))).status, 400);
    }
    const rejected = attempt({ note: 'conflict' });
    assert.equal((await post('createBooking', rejected)).status, 409);
    const before = calls.length;
    assert.equal((await post('lookupBooking', access(rejected))).status, 409);
    assert.equal(calls.length, before, 'A definitive rejection must not create a booking later during lookup');
});
test('concurrent duplicate requests produce a single external booking', async () => {
    const item = attempt();
    const count = remote.size;
    const results = await Promise.all([post('createBooking', item), post('createBooking', item)]);
    assert.deepEqual(results.map(result => result.status), [200, 200]);
    assert.equal(remote.size, count + 1);
});
test('missing service configuration fails closed instead of using local rooms', async () => {
    const key = process.env.HOTEL_BOOKING_API_KEY;
    delete process.env.HOTEL_BOOKING_API_KEY;
    try { assert.equal((await fetch(base + '/Rooms')).status, 503); }
    finally { process.env.HOTEL_BOOKING_API_KEY = key; }
});
