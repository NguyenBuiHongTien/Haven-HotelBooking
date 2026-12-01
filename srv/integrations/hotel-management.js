class IntegrationError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
async function request(path, { method = 'GET', body, idempotencyKey } = {}) {
    const base = process.env.HOTEL_MANAGEMENT_URL;
    const token = process.env.HOTEL_BOOKING_API_KEY;
    if (!base || !token || token.length < 32)
        throw new IntegrationError(503, 'INTEGRATION_NOT_CONFIGURED', 'Chưa cấu hình kết nối HotelManagement.');
    let url;
    try {
        url = new URL(base.replace(/\/$/, '') + '/api/integrations/hotel-booking' + path);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    } catch {
        throw new IntegrationError(503, 'INTEGRATION_NOT_CONFIGURED', 'Địa chỉ HotelManagement không hợp lệ.');
    }
    let response, data;
    try {
        response = await fetch(url, {
            method, redirect: 'error',
            headers: {
                Authorization: `Bearer ${token}`,
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {})
            },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(Number(process.env.HOTEL_MANAGEMENT_TIMEOUT_MS) || 10000)
        });
        const text = await response.text();
        try { data = JSON.parse(text); } catch { data = null; }
    } catch {
        throw new IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Chưa nhận được kết quả từ khách sạn. Vui lòng thử lại cùng yêu cầu.');
    }
    if (!response.ok) {
        if ([401, 403, 503].includes(response.status))
            throw new IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Kết nối tới khách sạn chưa sẵn sàng. Vui lòng thử lại sau.');
        const messages = {
            400: 'Thông tin đặt phòng không hợp lệ hoặc vượt sức chứa. Vui lòng kiểm tra lại.',
            404: 'Không tìm thấy phòng hoặc booking thuộc website.',
            409: 'Phòng vừa được đặt hoặc booking không còn đủ điều kiện xử lý. Vui lòng kiểm tra lại.',
            429: 'Có quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.'
        };
        throw new IntegrationError(messages[response.status] ? response.status : 503,
            messages[response.status] ? 'MANAGEMENT_REJECTED' : 'MANAGEMENT_UNAVAILABLE',
            messages[response.status] || 'Chưa xác định được kết quả từ khách sạn. Vui lòng thử lại cùng yêu cầu.');
    }
    if (!data || typeof data !== 'object')
        throw new IntegrationError(503, 'MANAGEMENT_UNAVAILABLE', 'Chưa nhận được kết quả hợp lệ. Vui lòng thử lại cùng yêu cầu.');
    return data;
}
module.exports = { request, IntegrationError };
