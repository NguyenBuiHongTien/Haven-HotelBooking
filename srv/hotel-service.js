const cds = require('@sap/cds');
const { createHash, timingSafeEqual } = require('node:crypto');
const management = require('./integrations/hotel-management');
const { SELECT, INSERT, UPDATE } = cds.ql;
const digest = value => createHash('sha256').update(value).digest('hex');
const referenceFor = id => `HB-${id.replaceAll('-', '').toUpperCase()}`;
const today = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());

function validateStay(data, checkPast = true) {
    const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
    if (!validDate(data.checkIn) || !validDate(data.checkOut))
        throw new management.IntegrationError(400, 'INVALID_STAY', 'Ngày nhận và trả phòng không hợp lệ.');
    const nights = (Date.parse(data.checkOut) - Date.parse(data.checkIn)) / 86400000;
    if ((checkPast && data.checkIn < today()) || nights < 1 || nights > 30)
        throw new management.IntegrationError(400, 'INVALID_STAY', 'Ngày nhận từ hôm nay; kỳ nghỉ từ 1 đến 30 đêm.');
    if (!Number.isInteger(data.guests) || data.guests < 1 || data.guests > 10)
        throw new management.IntegrationError(400, 'INVALID_STAY', 'Số khách phải từ 1 đến 10.');
}

function normalize(data) {
    const text = (key, max, required = false) => {
        const value = data[key] ?? '';
        if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim()))
            throw new management.IntegrationError(400, 'INVALID_GUEST', 'Thông tin khách hoặc ghi chú không hợp lệ.');
        return value.trim();
    };
    let phone = text('phone', 25, true).replace(/\D/g, '');
    if (phone.startsWith('84') && phone.length >= 10) phone = `0${phone.slice(2)}`;
    const result = {
        roomId: text('roomId', 100, true).toLowerCase(),
        checkIn: data.checkIn, checkOut: data.checkOut, guests: data.guests,
        guestName: text('guestName', 100, true), phone,
        email: text('email', 200).toLowerCase(), note: text('note', 500)
    };
    if (!/^[a-f\d]{24}$/.test(result.roomId) || !/^0\d{9,10}$/.test(phone)
        || (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)))
        throw new management.IntegrationError(400, 'INVALID_GUEST', 'Mã phòng, email hoặc số điện thoại Việt Nam không hợp lệ.');
    validateStay(result, false);
    return result;
}

function roomView(room) {
    const image = typeof room.imageUrl === 'string' ? URL.parse(room.imageUrl) : null;
    const imageUrl = image?.protocol === 'https:' && !image.username && !image.password ? image.href : null;
    return { ID: room.roomId, name: room.name, type: room.roomType?.name || '',
        description: room.description || '', capacity: room.capacity, price: room.nightlyRate,
        amenities: (room.amenities || []).join(' · '), imageUrl,
        averageRating: room.averageRating ?? null, reviewCount: room.reviewCount ?? null };
}

module.exports = class HotelService extends cds.ApplicationService {
    init() {
        const { OnlineRequests } = cds.entities('hotel.booking');
        // Root transactions commit recovery data BEFORE remote HTTP; no DB lock during HTTP.
        const local = work => cds.db.tx(work);
        const protect = (row, token) => {
            if (!row || typeof token !== 'string' || !/^[a-f\d]{48}$/.test(token)
                || !timingSafeEqual(Buffer.from(row.tokenHash, 'hex'), Buffer.from(digest(token), 'hex')))
                throw new management.IntegrationError(404, 'BOOKING_NOT_FOUND', 'Không tìm thấy booking hoặc khóa tra cứu không đúng.');
            return row;
        };
        const receipt = (booking, row, token) => {
            if (booking?.bookingId !== row.externalBookingId || !Number.isFinite(booking.totalPrice) || booking.totalPrice < 0
                || typeof booking.canCancel !== 'boolean' || !['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'].includes(booking.status))
                throw new management.IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Thông tin booking từ khách sạn chưa hợp lệ. Hãy kiểm tra lại cùng yêu cầu.');
            // Use the original authorized request, never the upstream guest profile.
            const contact = JSON.parse(row.payload);
            return {
            reference: row.reference, accessToken: token,
            roomName: booking.roomName, guestName: contact.guestName ?? booking.guestName,
            phone: contact.phone || null, email: contact.email || null,
            checkIn: booking.checkIn, checkOut: booking.checkOut, guests: booking.guests,
            nights: booking.nights, totalPrice: booking.totalPrice, currency: booking.currency,
            status: booking.status, canCancel: booking.canCancel === true,
            cancelReasonCode: booking.cancelReasonCode, cancelReason: booking.cancelReason
            };
        };
        const safe = handler => async req => {
            try { return await handler(req); }
            catch (error) {
                if (error instanceof management.IntegrationError) return req.reject({ status: error.status, code: error.code, message: error.message });
                return req.reject(503, 'Chưa xử lý được yêu cầu. Vui lòng giữ nguyên mã yêu cầu và thử lại.');
            }
        };
        const locate = async data => {
            if (typeof data.reference !== 'string') return protect(null, data.accessToken);
            const reference = data.reference.trim();
            const row = await local(async tx => {
                const existing = await tx.run(SELECT.one.from(OnlineRequests).where({ reference }));
                if (existing) return existing;
                // The pre-confirmation recovery code continues to work after confirmation.
                if (/^HB-[A-F\d]{32}$/.test(reference)) {
                    const hex = reference.slice(3).toLowerCase();
                    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
                    return tx.run(SELECT.one.from(OnlineRequests).where({ ID: id }));
                }
            });
            return protect(row, data.accessToken);
        };
        const resolve = async row => {
            if (row.externalBookingId) return row;
            if (row.outcome === 'REJECTED')
                throw new management.IntegrationError(row.failureStatus || 409, 'REQUEST_REJECTED', 'Yêu cầu này đã bị từ chối. Hãy tìm phòng và tạo yêu cầu mới.');
            let created;
            try {
                created = await management.request('/bookings', {
                    method: 'POST', body: JSON.parse(row.payload), idempotencyKey: row.ID
                });
            } catch (error) {
                if ([400, 404, 409].includes(error.status)) {
                    await local(tx => tx.run(UPDATE(OnlineRequests).set({ outcome: 'REJECTED', failureStatus: error.status }).where({ ID: row.ID })));
                }
                throw error;
            }
            if (!/^[a-f\d]{24}$/i.test(created?.bookingId || '') || typeof created.reference !== 'string' || !created.reference || created.reference.length > 64)
                throw new management.IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Chưa nhận được mã booking hợp lệ. Hãy thử lại cùng yêu cầu.');
            await local(tx => tx.run(UPDATE(OnlineRequests).set({ reference: created.reference, externalBookingId: created.bookingId, outcome: 'CONFIRMED' }).where({ ID: row.ID })));
            return { ...row, reference: created.reference, externalBookingId: created.bookingId };
        };
        const current = row => management.request(`/bookings/${encodeURIComponent(row.externalBookingId)}`);

        this.on('READ', 'Rooms', safe(async req => {
            const result = await management.request('/rooms');
            const rooms = result.rooms.map(roomView);
            const id = req.params?.[0]?.ID;
            return id ? rooms.find(room => room.ID === id) || req.reject(404, 'Không tìm thấy phòng.') : rooms;
        }));
        this.on('availableRooms', safe(async req => {
            validateStay(req.data);
            const query = new URLSearchParams({ checkIn: req.data.checkIn, checkOut: req.data.checkOut, guests: String(req.data.guests) });
            const result = await management.request(`/rooms/available?${query}`);
            return result.rooms.map(roomView);
        }));
        this.on('roomReviews', safe(async req => {
            const { roomId, offset } = req.data;
            if (typeof roomId !== 'string' || !/^[a-f\d]{24}$/i.test(roomId)
                || !Number.isInteger(offset) || offset < 0)
                throw new management.IntegrationError(400, 'INVALID_REVIEW_QUERY', 'Thông tin tra cứu đánh giá không hợp lệ.');
            const result = await management.request(`/rooms/${roomId}/reviews?offset=${offset}`);
            if (!Array.isArray(result.reviews))
                throw new management.IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Chưa tải được đánh giá từ khách sạn.');
            return {
                averageRating: result.averageRating ?? null,
                reviewCount: result.reviewCount,
                commentCount: result.commentCount ?? null,
                nextOffset: result.nextOffset ?? null,
                reviews: result.reviews.map(({ rating, comment, createdAt }) => ({ rating, comment, createdAt }))
            };
        }));

        this.on('createBooking', safe(async req => {
            const { requestId, accessToken } = req.data;
            if (typeof requestId !== 'string' || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(requestId)
                || typeof accessToken !== 'string' || !/^[a-f\d]{48}$/.test(accessToken))
                throw new management.IntegrationError(400, 'INVALID_REQUEST_KEY', 'Thiếu mã yêu cầu hoặc khóa khôi phục hợp lệ.');
            const payload = JSON.stringify(normalize(req.data));
            const id = requestId.toLowerCase();
            let row = await local(async tx => {
                const existing = await tx.run(SELECT.one.from(OnlineRequests).where({ ID: id }));
                if (existing) {
                    protect(existing, accessToken);
                    if (existing.payload !== payload)
                        throw new management.IntegrationError(409, 'REQUEST_CHANGED', 'Không được thay đổi nội dung của yêu cầu đang xử lý.');
                    return existing;
                }
                validateStay(req.data);
                const entry = { ID: id, reference: referenceFor(id), tokenHash: digest(accessToken), payload, outcome: 'PENDING' };
                await tx.run(INSERT.into(OnlineRequests).entries(entry));
                return entry;
            });
            row = await resolve(row);
            try { return receipt(await current(row), row, accessToken); }
            catch {
                throw new management.IntegrationError(503, 'BOOKING_RESULT_PENDING', 'Khách sạn đã nhận yêu cầu; chưa tải được thông tin mới nhất. Hãy kiểm tra lại cùng yêu cầu.');
            }
        }));
        this.on('lookupBooking', safe(async req => {
            const row = await resolve(await locate(req.data));
            return receipt(await current(row), row, req.data.accessToken);
        }));
        this.on('cancelBooking', safe(async req => {
            const row = await resolve(await locate(req.data));
            const booking = await management.request(`/bookings/${encodeURIComponent(row.externalBookingId)}/cancel`, { method: 'POST', body: {} });
            return receipt(booking, row, req.data.accessToken);
        }));
        return super.init();
    }
};
