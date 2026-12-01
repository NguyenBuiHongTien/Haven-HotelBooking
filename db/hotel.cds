namespace hotel.booking;
using { cuid, managed } from '@sap/cds/common';

entity Rooms : cuid, managed {
  name : String(100);
  type : String(40);
  description : String(1000);
  capacity : Integer;
  price : Decimal(12,0);
  amenities : String(500);
  active : Boolean default true;
  externalRoomId : String(100);
}

entity Bookings : cuid, managed {
  reference : String(30);
  accessToken : String(64);
  room : Association to Rooms;
  guestName : String(100);
  email : String(200);
  phone : String(25);
  checkIn : Date;
  checkOut : Date;
  guests : Integer;
  nights : Integer;
  nightlyRate : Decimal(12,0);
  totalPrice : Decimal(12,0);
  currency : String(3) default 'VND';
  status : String(20) default 'confirmed';
  note : String(500);
  externalBookingId : String(100);
}

// Recovery/access control only. HotelManagement owns the actual booking.
entity OnlineRequests {
  key ID : UUID;
  tokenHash : String(64);
  payload : LargeString;
  reference : String(64);
  externalBookingId : String(100);
  outcome : String(20) default 'PENDING';
  failureStatus : Integer;
}
