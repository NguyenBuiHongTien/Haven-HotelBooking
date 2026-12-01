using { hotel.booking as db } from '../db/hotel';

@path: '/hotel'
service HotelService {
  @readonly @cds.persistence.skip entity Rooms {
    key ID : String(100);
    name : String;
    type : String;
    description : String;
    capacity : Integer;
    price : Decimal(12,0);
    amenities : String;
    imageUrl : String;
    averageRating : Decimal(2,1);
    reviewCount : Integer;
  }
  type BookingReceipt {
    reference : String;
    accessToken : String;
    roomName : String;
    guestName : String;
    phone : String;
    email : String;
    checkIn : Date;
    checkOut : Date;
    guests : Integer;
    nights : Integer;
    totalPrice : Decimal(12,0);
    currency : String;
    status : String;
    canCancel : Boolean;
    cancelReasonCode : String;
    cancelReason : String;
  }
  type RoomReview {
    rating : Integer;
    comment : String;
    createdAt : Timestamp;
  }
  type RoomReviews {
    averageRating : Decimal(2,1);
    reviewCount : Integer;
    commentCount : Integer;
    nextOffset : Integer;
    reviews : many RoomReview;
  }
  function roomReviews(roomId: String, offset: Integer) returns RoomReviews;

  function availableRooms(checkIn: Date, checkOut: Date, guests: Integer) returns many Rooms;
  action createBooking(requestId: UUID, accessToken: String, roomId: String, guestName: String, email: String, phone: String,
    checkIn: Date, checkOut: Date, guests: Integer, note: String) returns BookingReceipt;
  action lookupBooking(reference: String, accessToken: String) returns BookingReceipt;
  action cancelBooking(reference: String, accessToken: String) returns BookingReceipt;
}
