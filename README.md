<h1 align="center">Haven HotelBooking</h1>

<p align="center">A direct hotel booking website powered by SAP CAP and HotelManagement.</p>

<p align="center">
  <img alt="Node.js 22.12+" src="https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=node.js&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white">
  <img alt="SAP CAP" src="https://img.shields.io/badge/SAP-CAP-0070F2?logo=sap&logoColor=white">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white">
</p>

## Table of contents

- [Overview](#overview)
- [Quick start](#quick-start)
- [Screenshots](#screenshots)
- [Main features](#main-features)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Environment configuration](#environment-configuration)
- [Main API](#main-api)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Known limitations and roadmap](#known-limitations-and-roadmap)
- [Project documentation](#project-documentation)

## Overview

Haven is the guest-facing website for HotelManagement. Guests can find available rooms, compare prices and ratings, make a reservation, and manage an existing booking. The interface is in English and prices are in VND.

The React frontend calls the SAP CAP service at `/hotel`. CAP connects to HotelManagement at `/api/integrations/hotel-booking`. HotelManagement owns room inventory, availability, pricing, booking status, and cancellation eligibility. Haven uses local SQLite to persist booking recovery requests, hashed access keys, and links to confirmed reservations.

## Quick start

### Prerequisites

- Node.js **22.12 or newer** and npm.
- A compatible HotelManagement backend with its booking integration enabled.
- Docker with Compose if you run HotelManagement and MongoDB in containers.

### 1. Start HotelManagement

If you already have a running backend, use its base URL. For a local Docker setup, run the following from the **HotelManagement repository root** after configuring that project's environment.

```powershell
docker compose up -d --build backend
```

HotelManagement normally listens on port `5000`. Rooms must have `isBookableOnline` enabled in HotelManagement to appear on Haven. Use a backend version that provides image URLs and reviews keyed by individual room IDs.

### 2. Configure and start Haven

Run the following from the **Haven HotelBooking repository root**. Create `.env` from [.env.example](.env.example) only if it is missing, then set the integration URL and service key as described below.

```powershell
if (!(Test-Path -LiteralPath '.env')) { Copy-Item '.env.example' '.env' }
```

```powershell
npm.cmd install
npm.cmd run build:hotel
npm.cmd start
```

Open [Haven on port 4004](http://localhost:4004/). SAP CAP serves the application build and the booking API. Startup creates the SQLite integration table if needed and preserves existing data. The legacy `db:hotel` script initializes sample data and should be reserved for disposable databases.

### 3. Develop the frontend with hot reload

Keep CAP running and execute this command in a second terminal.

```powershell
npm.cmd run dev:hotel
```

Open [Vite on port 5173](http://localhost:5173/). Vite proxies `/hotel` to CAP on port `4004`. Run `npm.cmd run build:hotel` again to update the assets served by CAP.

## Screenshots

### Room search
![Haven room search and availability results](docs/screenshots/room-search.png)

### Room details
![Room details with amenities, pricing, and guest comments](docs/screenshots/room-details.png)

### Booking lookup
![Find a booking using a phone number or booking credentials](docs/screenshots/booking-lookup-form.png)

## Main features

- **Room search.** Check availability by check-in date, check-out date, and guest count. Filter results by room type.
- **Room details.** View photos, descriptions, amenities, capacity, nightly prices, and an estimated total for the selected stay. Room cards show the average rating for each individual room. **View room details** shows the public comment count and individual comments, with more comments loaded as needed.
- **Online reservation.** Book one room for 1–30 nights and 1–10 guests, subject to room capacity. Check-in dates follow Vietnam time. A name and Vietnamese phone number are required. Email and notes are optional. HotelManagement confirms the final price, and payment is due at the hotel.
- **Booking recovery.** When the result is uncertain, **Check booking status** retries the original request with the same idempotency key. This also works after reloading the page.
- **Booking lookup.** Use a phone number for bookings saved in the current browser tab session. Use the booking reference and access key from another tab or device. The booking details show the guest, room, stay dates, total, and current status, and can be downloaded.
- **Online cancellation.** HotelManagement determines whether cancellation is allowed. Online cancellation is available before the check-in date (Vietnam time) for eligible bookings without a paid invoice.

## Tech stack

- **Frontend** — React 19 and Vite 8.
- **Backend** — Node.js, SAP CAP, CDS, and Express.
- **Local persistence** — SQLite for booking recovery and lookup authorization.
- **Upstream service** — Express and MongoDB in the separate HotelManagement project.
- **Tests** — Node's built-in test runner and an HTTP mock for HotelManagement, with an optional MongoDB replica set integration suite.

## Repository layout

```text
app/hotel/          React UI, Vite configuration, and public assets
db/                 CDS data model and legacy sample files
srv/                CAP service, booking handlers, and HotelManagement adapter
scripts/            Startup, integration storage, and integration test scripts
test/               Automated CAP tests
docs/               API and booking integration documentation
.codex/             Architecture, business rules, and verification workflows
```

## Environment configuration

Set these variables in Haven's root `.env`. Configure the matching service key in HotelManagement as well.

- `HOTEL_MANAGEMENT_URL` — Backend base URL, such as `http://localhost:5000`. CAP appends the integration API path.
- `HOTEL_BOOKING_API_KEY` — Shared service key of at least 32 characters. Keep it on the server and out of Git and `VITE_*` variables.
- `HOTEL_MANAGEMENT_TIMEOUT_MS` — Optional upstream request timeout in milliseconds. Defaults to `10000`.

## Main API

All paths below are relative to the Haven server. The booking and lookup payloads are defined in the [CDS service contract](srv/hotel-service.cds).

- `GET /hotel/Rooms` — Online room catalog.
- `GET /hotel/availableRooms(checkIn=...,checkOut=...,guests=...)` — Rooms available for the requested stay.
- `GET /hotel/roomReviews(roomId='...',offset=0)` — Paginated public reviews for an individual room.
- `POST /hotel/createBooking` — Create a booking or retry the same request.
- `POST /hotel/lookupBooking` — Read the current booking with a reference and access key.
- `POST /hotel/cancelBooking` — Request cancellation with the same lookup credentials.

## Testing

From the Haven repository root, run the CAP suite and build the frontend.

```powershell
npm.cmd run test:hotel
npm.cmd run build:hotel
```

The CAP suite uses in-memory SQLite and a mock HTTP upstream to cover availability, reviews, lookup authorization, cancellation, duplicate requests, and recovery after a lost response.

For the end-to-end suite, install HotelManagement's backend dependencies and use a **test MongoDB replica set**. Use the example URL only if the local port points to that test instance.

```powershell
$env:MONGODB_TEST_URL='mongodb://localhost:27017/?directConnection=true'
npm.cmd run test:integration
```

The suite looks for HotelManagement at `../Hotel-Management-System-main/backend` by default. Override this location with `HOTEL_MANAGEMENT_BACKEND_PATH`. The suite creates an isolated MongoDB database with a `hotel_cap_test_...` name and uses in-memory SQLite.

## Troubleshooting

- **Vite loads but requests fail.** Check that CAP is running on port `4004`.
- **CAP cannot load rooms.** Check [HotelManagement health](http://localhost:5000/api/health), the backend base URL, and the shared key. Then try the [CAP room catalog](http://localhost:4004/hotel/Rooms).
- **The catalog loads but availability returns no rooms.** Check the selected dates, guest count, room capacity, and online publication settings in HotelManagement.
- **CAP serves an older page.** Rebuild the frontend with `npm.cmd run build:hotel`, or use Vite for live development.

## Known limitations and roadmap

The current version supports one room per booking and payment at the hotel. Phone lookup is limited to the tab session. SMS OTP, automatic confirmation emails, booking changes, customer accounts, and online payments are outside the current implementation.

See the [project roadmap](.codex/roadmap.md) for planned work and verification priorities.

## Project documentation

- [Integration contract and booking recovery](docs/HOTEL-INTEGRATION.md)
- [Architecture](.codex/architecture.md)
- [Booking rules](.codex/booking-rules.md)
- [Verification workflow](.codex/workflows/verification.md)
- [Repository instructions](AGENTS.md)
