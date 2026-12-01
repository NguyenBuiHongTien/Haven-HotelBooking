import { useEffect, useRef, useState } from 'react';
import './App.css';

const stayDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatStayDate = value => value ? stayDate.format(new Date(value + 'T00:00:00Z')) : 'Unavailable';
const countLabel = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const serviceErrors = {
    INVALID_STAY: 'Check your dates and guest count. Stays must be 1 to 30 nights, starting today or later, for up to 10 guests.',
    INVALID_GUEST: 'Check your guest details, including your email and Vietnamese phone number.',
    BOOKING_NOT_FOUND: 'No booking matches that reference and access key.',
    REQUEST_REJECTED: 'This request was declined. Search for a room to start a new booking.',
    INVALID_REQUEST_KEY: 'The booking request is missing its recovery details.',
    REQUEST_CHANGED: 'The details of a pending booking request cannot be changed.',
    BOOKING_RESULT_PENDING: 'The hotel received your request. Check the status of the same booking again shortly.',
    INTEGRATION_NOT_CONFIGURED: 'Online booking is temporarily unavailable. Please try again later.',
    MANAGEMENT_UNAVAILABLE: 'The hotel booking service is temporarily unavailable. Please try again shortly.'
};

function serviceMessage(code, status, action) {
    if (Object.hasOwn(serviceErrors, code)) return serviceErrors[code];
    if (status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (action === 'lookupBooking' && status === 404) return serviceErrors.BOOKING_NOT_FOUND;
    if (action === 'createBooking' && status === 409) return 'The room may no longer be available for these dates. Search again to check availability.';
    if (action === 'cancelBooking' && status === 409) return 'This booking cannot be cancelled online. Please contact the hotel.';
    return 'We could not complete your request. Please try again.';
}

const money = value => new Intl.NumberFormat('en-VN', { style: 'currency', currency: 'VND' }).format(value);
const dateAfter = days => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const d = new Date(today + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};
const statusLabels = { pending: 'Pending confirmation', confirmed: 'Confirmed', checked_in: 'Checked in', checked_out: 'Checked out', cancelled: 'Cancelled' };
const normalizePhoneVN = value => {
    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('84') && digits.length >= 10) digits = '0' + digits.slice(2);
    return digits;
};
const pendingKey = 'haven.pendingBooking.v1';
const referenceFor = id => `HB-${id.replaceAll('-', '').toUpperCase()}`;
const cancelReasons = {
    ALREADY_CANCELLED: 'This booking has already been cancelled.', BOOKING_STARTED: 'This booking can no longer be cancelled after check-in or check-out.',
    INVOICE_PAID: 'This booking has been paid. Please contact the hotel.',
    CANCELLATION_DEADLINE_PASSED: 'Online cancellation is available before the check-in date.'
};
const sessionBookingsKey = 'haven.sessionBookings.v1';

function readSessionBookings() {
    try {
        const bookings = JSON.parse(sessionStorage.getItem(sessionBookingsKey));
        return Array.isArray(bookings) ? bookings : [];
    } catch {
        return [];
    }
}

function readPending() {
    try {
        const item = JSON.parse(localStorage.getItem(pendingKey));
        return item?.requestId && item?.accessToken && item?.roomId ? item : null;
    } catch { return null; }
}
async function api(path, body) {
    const response = await fetch(`/hotel/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).catch(() => {
        throw new Error('The booking service is unreachable. Please try again shortly.');
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const error = new Error(serviceMessage(data?.error?.code, response.status, path));
        error.status = response.status;
        throw error;
    }
    if (!data) throw new Error('The booking service returned an incomplete response. Please try again.');
    return data;
}
function RoomImage({ room }) {
    if (!room.imageUrl) return null;
    return (
        <img
            key={room.imageUrl}
            className="room-image"
            src={room.imageUrl}
            alt={room.type ? room.type + ' room' : room.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={event => { event.currentTarget.hidden = true; }}
        />
    );
}

function RoomRating({ average, count }) {
    if (count == null) return null;
    if (count === 0) return <p className="room-rating">No reviews yet</p>;
    return (
        <p className="room-rating">
            <span className="rating-star" aria-hidden="true">★</span>
            <strong>{Number(average).toFixed(1)} / 5</strong>
            <span>· {countLabel(count, 'review')}</span>
        </p>
    );
}

function RoomReviews({ roomId }) {
    const [data, setData] = useState(null);
    const [offset, setOffset] = useState(0);
    const [loading, setLoading] = useState(Boolean(roomId));
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!roomId) return;
        let active = true;
        api(`roomReviews(roomId='${encodeURIComponent(roomId)}',offset=${offset})`)
            .then(page => {
                if (!active) return;
                setData(previous => ({
                    ...page,
                    reviews: offset ? [...previous.reviews, ...page.reviews] : page.reviews
                }));
            })
            .catch(() => { if (active) setError(true); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [roomId, offset, retry]);

    const comments = data?.reviews.filter(review => review.comment?.trim()) ?? [];
    const commentCount = data?.commentCount ?? (data?.reviewCount === data?.reviews.length ? comments.length : null);

    return (
        <section className="room-reviews" aria-labelledby="room-reviews-title">
            <h3 id="room-reviews-title">Guest comments</h3>
            {!roomId && <p>Comments are currently unavailable.</p>}
            {data && <>
                {commentCount != null && <p className="room-review-note">{countLabel(commentCount, 'comment')}</p>}
                {comments.length > 0 && <ul className="review-list">
                    {comments.map((review, index) => (
                        <li key={index}>
                            {review.createdAt && <time dateTime={review.createdAt}>{formatStayDate(review.createdAt.slice(0, 10))}</time>}
                            <p>{review.comment}</p>
                        </li>
                    ))}
                </ul>}
            </>}
            {loading && <p role="status">Loading comments…</p>}
            {error && <>
                <p role="status">Comments could not be loaded.</p>
                <button type="button" className="outline" onClick={() => { setError(false); setLoading(true); setRetry(value => value + 1); }}>Try again</button>
            </>}
            {!loading && !error && data?.nextOffset != null && (commentCount == null || comments.length < commentCount) && (
                <button type="button" className="outline" onClick={() => { setLoading(true); setOffset(data.nextOffset); }}>Load more comments</button>
            )}
        </section>
    );
}

function RoomDetails({ room, stay, nights, bookingDisabled, onClose, onBook }) {
    const dialogRef = useRef(null);
    useEffect(() => {
        const dialog = dialogRef.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    function closeDetails() {
        dialogRef.current.close();
        onClose();
    }

    const amenities = room.amenities?.split(' · ').filter(Boolean) || [];

    return (
        <dialog
            ref={dialogRef}
            className="modal room-details"
            aria-labelledby="room-details-title"
            onCancel={event => { event.preventDefault(); closeDetails(); }}
        >
            <button type="button" className="close" aria-label="Close room details" autoFocus onClick={closeDetails}>×</button>
            {room.type && <p className="eyebrow">{room.type}</p>}
            <h2 id="room-details-title">{room.name}</h2>
            <RoomImage room={room} />
            {room.description && <p className="room-details-description">{room.description}</p>}
            <div className="booking-details-grid room-details-grid">
                <section aria-labelledby="room-features-title">
                    <h3 id="room-features-title">Room features</h3>
                    <dl>
                        <dt>Capacity</dt><dd>Up to {countLabel(room.capacity, 'guest')}</dd>
                    </dl>
                    {amenities.length > 0 && <>
                        <h4>Amenities</h4>
                        <ul className="room-amenities">
                            {amenities.map((item, index) => <li key={index}>{item}</li>)}
                        </ul>
                    </>}
                </section>
                <section aria-labelledby="room-stay-title">
                    <h3 id="room-stay-title">Your stay</h3>
                    <dl>
                        <dt>Check-in</dt><dd><time dateTime={stay.checkIn}>{formatStayDate(stay.checkIn)}</time></dd>
                        <dt>Check-out</dt><dd><time dateTime={stay.checkOut}>{formatStayDate(stay.checkOut)}</time></dd>
                        <dt>Stay</dt><dd>{countLabel(nights, 'night')} · {countLabel(stay.guests, 'guest')}</dd>
                        <dt>Nightly rate</dt><dd>{money(room.price)}</dd>
                    </dl>
                </section>
            </div>
            <div className="total room-details-total">
                <span>Estimated total</span>
                <strong>{money(room.price * nights)}</strong>
            </div>
            <p className="room-details-note">Payment is due at the hotel. Availability and the final price are confirmed when you book.</p>
            <button type="button" className="primary" disabled={bookingDisabled} onClick={onBook}>Book this room</button>
            {bookingDisabled && <p className="room-details-note">Complete or check your current booking request first.</p>}
            <RoomReviews roomId={room.ID} />
        </dialog>
    );
}

export default function App() {
    const [stay, setStay] = useState({ checkIn: dateAfter(1), checkOut: dateAfter(2), guests: 2 });
    const [rooms, setRooms] = useState([]);
    const [searchedStay, setSearchedStay] = useState(null);
    const [selected, setSelected] = useState(null);
    const [detailsRoom, setDetailsRoom] = useState(null);
    const [type, setType] = useState('All rooms');
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [receipt, setReceipt] = useState(null);
    const [tab, setTab] = useState('rooms');
    const [lookup, setLookup] = useState({ reference: '', accessToken: '' });
    const [lookupPhone, setLookupPhone] = useState('');
    const [useBookingCodes, setUseBookingCodes] = useState(false);
    const [sessionBookings, setSessionBookings] = useState(readSessionBookings);
    const [phoneMatches, setPhoneMatches] = useState([]);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [guest, setGuest] = useState({ guestName: '', email: '', phone: '', note: '' });
    const [pending, setPending] = useState(readPending);
    const modalRef = useRef(null);
    useEffect(() => {
        if (!selected)
            return;
        const previousFocus = document.activeElement;
        function handleKey(event) {
            if (event.key === 'Escape' && !busy)
                setSelected(null);
            if (event.key !== 'Tab')
                return;
            const elements = modalRef.current?.querySelectorAll('button:not(:disabled), input, textarea');
            if (!elements?.length)
                return;
            const first = elements[0], last = elements[elements.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
        document.addEventListener('keydown', handleKey);
        const oldOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('keydown', handleKey); document.body.style.overflow = oldOverflow; previousFocus?.focus(); };
    }, [selected, busy]);
    const nights = searchedStay ? (Date.parse(searchedStay.checkOut) - Date.parse(searchedStay.checkIn)) / 86400000 : 0;
    async function search(event) {
        event?.preventDefault();
        setLoading(true);
        setError('');
        setSelected(null);
        setDetailsRoom(null);
        setSearchedStay(null);
        try {
            const data = await api(`availableRooms(checkIn=${stay.checkIn},checkOut=${stay.checkOut},guests=${Number(stay.guests)})`);
            setRooms(data.value || []);
            setSearchedStay({ ...stay, guests: Number(stay.guests) });
        }
        catch (err) {
            setError(err.message);
            setRooms([]);
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => { search(); }, []);
    function updateStay(field, value) { setStay({ ...stay, [field]: value }); setSelected(null); setDetailsRoom(null); setSearchedStay(null); setRooms([]); }
    async function book(event) {
        event?.preventDefault();
        if (busy) return;
        if (!pending && !/^0\d{9,10}$/.test(normalizePhoneVN(guest.phone))) {
            setError('Enter a Vietnamese phone number with 10–11 digits. You can use the +84 country code.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const attempt = pending || {
                requestId: crypto.randomUUID(),
                accessToken: Array.from(crypto.getRandomValues(new Uint8Array(24)), value => value.toString(16).padStart(2, '0')).join(''),
                roomId: selected.ID, ...guest, phone: normalizePhoneVN(guest.phone), ...searchedStay
            };
            // Persist the exact request BEFORE sending; retry never creates a new key.
            try { localStorage.setItem(pendingKey, JSON.stringify(attempt)); }
            catch { throw new Error('We could not save your recovery details. Enable browser storage before booking.'); }
            setPending(attempt);
            const data = await api('createBooking', attempt);
            try { localStorage.removeItem(pendingKey); } catch { /* Replay remains safe. */ }
            setPending(null);
            setReceipt(data);
            rememberBooking(attempt.phone, data);
            setLookupPhone(attempt.phone);
            setUseBookingCodes(false);
            setPhoneMatches([]);
            setLookup({ reference: data.reference, accessToken: data.accessToken });
            setSelected(null);
            setTab('booking');
            setConfirmCancel(false);
            setRooms([]);
            setSearchedStay(null);
        }
        catch (err) {
            if (err.status >= 400 && err.status < 500 && err.status !== 429) {
                try { localStorage.removeItem(pendingKey); } catch { /* No remote success. */ }
                setPending(null);
                setError(err.message);
            } else {
                setError(`${err.message} If you already submitted your booking, use “Check booking status” to check the same request.`);
            }
            setSelected(null);
        }
        finally {
            setBusy(false);
        }
    }
    function rememberBooking(phone, { reference, accessToken }) {
        const bookings = [{ phone, reference, accessToken }, ...sessionBookings.filter(item => item.reference !== reference)];
        setSessionBookings(bookings);
        try { sessionStorage.setItem(sessionBookingsKey, JSON.stringify(bookings)); }
        catch { /* The current page can still use its in-memory session. */ }
    }

    function searchByPhone(event) {
        event.preventDefault();
        setError('');
        setReceipt(null);
        setPhoneMatches([]);
        const phone = normalizePhoneVN(lookupPhone);
        if (!/^0\d{9,10}$/.test(phone)) {
            setError('Enter a valid Vietnamese phone number.');
            return;
        }

        const matches = sessionBookings.filter(item => item.phone === phone);
        if (pending?.phone === phone && !matches.some(item => item.reference === referenceFor(pending.requestId))) {
            matches.unshift({ reference: referenceFor(pending.requestId), accessToken: pending.accessToken });
        }
        if (!matches.length) {
            setError('No matching booking is saved in this tab. Use your booking reference and access key.');
            return;
        }
        if (matches.length === 1) {
            void findBooking(matches[0]);
            return;
        }
        setPhoneMatches(matches);
    }

    async function findBooking({ reference, accessToken }) {
        setBusy(true);
        setError('');
        setReceipt(null);
        setConfirmCancel(false);
        try {
            const data = await api('lookupBooking', { reference, accessToken });
            setReceipt(data);
            if (pending && reference === referenceFor(pending.requestId)) {
                rememberBooking(pending.phone, data);
                try { localStorage.removeItem(pendingKey); } catch { /* Safe replay if retained. */ }
                setPending(null);
            }
        }
        catch (err) {
            setError(err.message);
        }
        finally {
            setBusy(false);
        }
    }
    async function cancelBooking() {
        setBusy(true);
        setError('');
        try {
            setReceipt(await api('cancelBooking', { reference: receipt.reference, accessToken: receipt.accessToken }));
            setConfirmCancel(false);
        }
        catch (err) {
            setError(err.message);
        }
        finally {
            setBusy(false);
        }
    }
    function saveBooking() {
        const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${receipt.reference}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
    const filtered = rooms.filter(room => type === 'All rooms' || room.type === type);
    const roomTypes = ['All rooms', ...new Set(rooms.map(room => room.type).filter(Boolean))];
    return <div className="app">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    {pending && <section className="receipt" role="status"><h2>Your booking request is pending</h2>
      <p>Use the existing request to check the status, even after refreshing the page. Please avoid submitting a second booking.</p>
      <p>Booking reference: <strong>{referenceFor(pending.requestId)}</strong></p>
      <p>Access key: <span className="token">{pending.accessToken}</span></p>
      <button className="primary" disabled={busy} onClick={() => book()}>{busy ? 'Checking…' : 'Check booking status'}</button>
    </section>}
    <header className="header shell">
      <a className="brand" href="#" aria-label="Haven Hotel home" onClick={() => { setTab('rooms'); setError(''); }}>
        <span className="brand-mark" aria-hidden="true">H</span>
        <span className="brand-name">HAVEN <small>HOTEL</small></span>
      </a>
      <nav aria-label="Main navigation">
        {tab === 'rooms'
          ? <a href="#rooms">Explore rooms</a>
          : <button onClick={() => { setTab('rooms'); setError(''); }}>Explore rooms</button>}
        <button aria-current={tab === 'booking' ? 'page' : undefined} onClick={() => { setTab('booking'); setError(''); }}>Find a booking <span aria-hidden="true">↗</span></button>
      </nav>
    </header>
    <main id="main-content">
    {tab === 'rooms' ? <>
      <section className="hero shell" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">Stay at <em>Haven.</em></h1>
          <p>Find a room and book your stay directly.</p>
        </div>
        <figure className="hero-photo">
          <img src="/haven-interior.webp" alt="Striped pillows beside a sunlit window" fetchPriority="high" />
          <figcaption>Illustrative photo</figcaption>
        </figure>
        <form id="stay-search" className="search-panel" aria-label="Check availability" onSubmit={search}><label>Check-in<input required type="date" min={dateAfter(0)} value={stay.checkIn} onChange={e => updateStay('checkIn', e.target.value)}/></label><label>Check-out<input required type="date" min={stay.checkIn ? new Date(Date.parse(stay.checkIn) + 86400000).toISOString().slice(0, 10) : dateAfter(1)} max={stay.checkIn ? new Date(Date.parse(stay.checkIn) + 30 * 86400000).toISOString().slice(0, 10) : undefined} value={stay.checkOut} onChange={e => updateStay('checkOut', e.target.value)}/></label><label>Guests<select value={stay.guests} onChange={e => updateStay('guests', Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{countLabel(i + 1, 'guest')}</option>)}</select></label><button className="primary" disabled={loading}>{loading ? 'Searching…' : 'Check availability'}</button></form>
      </section>
      {error && <div className="shell"><p role="alert" className="error">{error}</p></div>}
      <section id="rooms" className="shell" aria-labelledby="rooms-heading">
        <div className="section-heading">
          <div>
            <h2 id="rooms-heading">Explore our rooms</h2>
            <p aria-live="polite">{searchedStay
              ? `${countLabel(rooms.length, 'room')} available · ${formatStayDate(searchedStay.checkIn)} – ${formatStayDate(searchedStay.checkOut)} · ${countLabel(nights, 'night')}`
              : 'Choose your dates to see available rooms and nightly rates.'}</p>
          </div>
          {roomTypes.length > 1 && <div className="filters room-type-buttons" role="group" aria-label="Room type">
            {roomTypes.map(item => (
              <button key={item} aria-pressed={type === item} className={type === item ? 'active' : ''} onClick={() => setType(item)}>{item}</button>
            ))}
          </div>}
        </div>
        {roomTypes.length > 1 && (
          <label className="room-type-select">Room type
            <select value={type} onChange={event => setType(event.target.value)}>
              {roomTypes.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        )}
        {loading ? (
          <p className="empty" role="status">Checking availability…</p>
        ) : (
          <div className="room-grid">
            {filtered.map(room => (
              <article className="room-card" key={room.ID}>
                <RoomImage room={room} />
                <div className="room-content">
                  <div className="room-meta">{room.type.toUpperCase()} <span>Up to {countLabel(room.capacity, 'guest')}</span></div>
                  <h3>{room.name}</h3>
                  <RoomRating average={room.averageRating} count={room.reviewCount} />
                  {room.description && <p className="room-card-description">{room.description}</p>}
                  <div className="room-bottom">
                    <div><strong>{money(room.price)}</strong><small> / night</small></div>
                    <div className="room-actions">
                      <button className="outline" aria-label={'View room details: ' + room.name} onClick={() => setDetailsRoom(room)}>View room details</button>
                      <button className="primary" disabled={busy || !!pending} onClick={() => { setSelected(room); setError(''); }}>Book room ↗</button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {!loading && searchedStay && filtered.length === 0 && <p className="empty">No rooms match your search. Try different dates or another room type.</p>}
      </section>
    </> : <section className="booking-page shell">
      <p className="eyebrow">YOUR STAY</p>
      <h1>Find a booking</h1>
      <p>{useBookingCodes ? 'Enter the reference and access key you received when you booked.' : 'Enter the phone number you used to book in this browser tab.'}</p>
      {useBookingCodes ? (
        <form className="lookup-form" onSubmit={event => { event.preventDefault(); void findBooking(lookup); }}>
          <label>Booking reference<input required value={lookup.reference} onChange={e => setLookup({ ...lookup, reference: e.target.value.trim() })}/></label>
          <label>Access key<input required type="password" value={lookup.accessToken} onChange={e => setLookup({ ...lookup, accessToken: e.target.value.trim() })}/></label>
          <button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Find booking'}</button>
        </form>
      ) : (
        <form className="lookup-form phone-lookup" onSubmit={searchByPhone}>
          <label>Phone number<input required type="tel" autoComplete="tel" maxLength={25} value={lookupPhone} onChange={e => { setLookupPhone(e.target.value); setPhoneMatches([]); setError(''); }}/></label>
          <button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Find booking'}</button>
        </form>
      )}
      <button type="button" className="lookup-option" disabled={busy} onClick={() => { setUseBookingCodes(!useBookingCodes); setPhoneMatches([]); setError(''); }}>
        {useBookingCodes ? 'Use phone number' : 'Use booking reference and access key'}
      </button>
      {!useBookingCodes && phoneMatches.length > 0 && (
        <div className="filters" aria-label="Matching saved bookings">
          {phoneMatches.map(item => (
            <button key={item.reference} className="outline" disabled={busy} onClick={() => void findBooking(item)}>{item.reference}</button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      {receipt && (
        <article className="receipt booking-details" aria-live="polite">
          <header className="booking-details-heading">
            <div>
              <h2>Booking details</h2>
              <p>{receipt.roomName}</p>
            </div>
            <div className="booking-status">
              <span>Booking status</span>
              <span className={`badge ${receipt.status === 'cancelled' ? 'cancelled' : ''}`}>
                {statusLabels[receipt.status] || 'Status unavailable'}
              </span>
            </div>
          </header>
          <div className="booking-details-grid">
            <section aria-labelledby="guest-details-heading">
              <h3 id="guest-details-heading">Guest details</h3>
              <dl>
                <dt>Full name</dt><dd>{receipt.guestName}</dd>
                <dt>Phone number</dt><dd>{receipt.phone || 'Unavailable'}</dd>
                {receipt.email && <><dt>Email</dt><dd>{receipt.email}</dd></>}
              </dl>
            </section>
            <section aria-labelledby="stay-details-heading">
              <h3 id="stay-details-heading">Stay details</h3>
              <dl>
                <dt>Room</dt><dd>{receipt.roomName}</dd>
                <dt>Check-in</dt><dd><time dateTime={receipt.checkIn}>{formatStayDate(receipt.checkIn)}</time></dd>
                <dt>Check-out</dt><dd><time dateTime={receipt.checkOut}>{formatStayDate(receipt.checkOut)}</time></dd>
                <dt>Stay</dt><dd>{countLabel(receipt.nights, 'night')} · {countLabel(receipt.guests, 'guest')}</dd>
                <dt>Total</dt><dd><strong>{money(receipt.totalPrice)}</strong></dd>
              </dl>
            </section>
          </div>
          <details className="booking-access">
            <summary>Booking reference and access key</summary>
            <dl>
              <dt>Booking reference</dt><dd>{receipt.reference}</dd>
              <dt>Access key</dt><dd className="token">{receipt.accessToken}</dd>
            </dl>
            <p>Keep these details to look up your booking on another device.</p>
          </details>
          {!['checked_out', 'cancelled'].includes(receipt.status) && <p className="hint">Payment is due at the hotel.</p>}
          {!receipt.canCancel && receipt.cancelReasonCode && (
            <p className="hint">{cancelReasons[receipt.cancelReasonCode] || 'Please contact the hotel about cancelling this booking.'}</p>
          )}
          <button className="outline" onClick={saveBooking}>Download booking details</button>
          {receipt.canCancel && (
            <div className="cancel-area">
              {confirmCancel ? (
                <>
                  <p>Are you sure you want to cancel this booking?</p>
                  <button className="danger" disabled={busy} onClick={cancelBooking}>Confirm cancellation</button>
                  <button className="outline" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep booking</button>
                </>
              ) : (
                <button className="text-button" onClick={() => setConfirmCancel(true)}>Cancel booking</button>
              )}
            </div>
          )}
        </article>
      )}
    </section>}
    </main>
    <footer className="footer">
      <div className="shell footer-inner">
        <span className="footer-brand">HAVEN <small>HOTEL</small></span>
        <a href="https://commons.wikimedia.org/wiki/File:Buenos_Aires,_Argentina_(Unsplash_YMOHw3F1Hdk).jpg">Illustrative photography by Nik Lanús</a>
      </div>
    </footer>
    {detailsRoom && searchedStay && (
      <RoomDetails
        room={detailsRoom}
        stay={searchedStay}
        nights={nights}
        bookingDisabled={busy || !!pending}
        onClose={() => setDetailsRoom(null)}
        onBook={() => { setSelected(detailsRoom); setDetailsRoom(null); setError(''); }}
      />
    )}
    {selected && <div className="modal-backdrop"><section ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="booking-title"><button className="close" aria-label="Close" disabled={busy} onClick={() => setSelected(null)}>×</button><p className="eyebrow">COMPLETE YOUR BOOKING</p><h2 id="booking-title">{selected.name}</h2><p>{searchedStay.checkIn} → {searchedStay.checkOut} · {countLabel(nights, 'night')} · {countLabel(searchedStay.guests, 'guest')}</p><form onSubmit={book}><label>Full name<input autoFocus required maxLength={100} value={guest.guestName} onChange={e => setGuest({ ...guest, guestName: e.target.value })} autoComplete="name"/></label><label>Email (optional)<input type="email" maxLength={200} value={guest.email} onChange={e => setGuest({ ...guest, email: e.target.value })} autoComplete="email"/></label><label>Phone number<input required type="tel" maxLength={25} placeholder="0901234567 / +84 901 234 567" value={guest.phone} onChange={e => setGuest({ ...guest, phone: e.target.value })} autoComplete="tel"/></label><label>Notes (optional)<textarea maxLength={500} value={guest.note} onChange={e => setGuest({ ...guest, note: e.target.value })}/></label><div className="total"><span>Total due at the hotel</span><strong>{money(selected.price * nights)}</strong></div>{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Booking…' : 'Confirm booking'}</button></form></section></div>}
  </div>;
}
