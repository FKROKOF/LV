-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "friendCode" TEXT NOT NULL,
    "nickname" TEXT,
    "bio" TEXT,
    "avatarStyle" TEXT NOT NULL DEFAULT 'sunset',
    "theme" TEXT NOT NULL DEFAULT 'spring',
    "viewMode" TEXT NOT NULL DEFAULT 'footprint',
    "preferences" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Trip" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "origin" TEXT,
    "destination" TEXT NOT NULL,
    "destinations" TEXT,
    "days" INTEGER NOT NULL,
    "budget" TEXT NOT NULL,
    "budgetAmount" INTEGER,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "durationDays" INTEGER NOT NULL DEFAULT 0,
    "durationNights" INTEGER NOT NULL DEFAULT 0,
    "arrivalTimeSlot" TEXT,
    "departureTimeSlot" TEXT,
    "arrivalExactTime" TEXT,
    "departureExactTime" TEXT,
    "hotelNeed" TEXT NOT NULL DEFAULT 'need_recommend',
    "hotelDetails" TEXT,
    "hotelAddress" TEXT,
    "hotelLat" DOUBLE PRECISION,
    "hotelLng" DOUBLE PRECISION,
    "travelKeywords" TEXT NOT NULL DEFAULT '[]',
    "travelPace" TEXT NOT NULL DEFAULT 'moderate',
    "transportPreference" TEXT NOT NULL DEFAULT 'ai_recommend',
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "preferences" TEXT NOT NULL DEFAULT '[]',
    "customRequirements" TEXT,
    "status" TEXT NOT NULL DEFAULT 'generating',
    "isVisited" BOOLEAN NOT NULL DEFAULT false,
    "distance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "transportMode" TEXT NOT NULL DEFAULT '',
    "shareToken" TEXT,
    "shareCreatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Itinerary" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "variantLabel" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "days" TEXT NOT NULL,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Itinerary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Place" (
    "id" TEXT NOT NULL,
    "itineraryId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "address" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "amapPoiId" TEXT,
    "notes" TEXT,
    "transitDetails" TEXT,

    CONSTRAINT "Place_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CheckIn" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "placeName" TEXT NOT NULL,
    "province" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT '中国',
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "photos" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT NOT NULL DEFAULT '',
    "visitDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CityTicket" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cityName" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "coverPhotoUrl" TEXT,
    "customPhotoCount" INTEGER,
    "customDistance" DOUBLE PRECISION,
    "customStartDate" TIMESTAMP(3),
    "customEndDate" TIMESTAMP(3),
    "templateStyle" TEXT NOT NULL DEFAULT 'classic',
    "themeColor" TEXT NOT NULL DEFAULT 'default',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CityTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Expense" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'expense',
    "title" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "payer" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PhotoMeta" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "checkInId" TEXT,
    "localDbKey" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "takenAt" TIMESTAMP(3) NOT NULL,
    "locationName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotoMeta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ChecklistItem" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Friendship" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "friendId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TripGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "tripId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Message" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '{}',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "public"."User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_friendCode_key" ON "public"."User"("friendCode");

-- CreateIndex
CREATE UNIQUE INDEX "Trip_shareToken_key" ON "public"."Trip"("shareToken");

-- CreateIndex
CREATE INDEX "Trip_userId_createdAt_idx" ON "public"."Trip"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Itinerary_tripId_idx" ON "public"."Itinerary"("tripId");

-- CreateIndex
CREATE INDEX "Place_itineraryId_dayIndex_sortOrder_idx" ON "public"."Place"("itineraryId", "dayIndex", "sortOrder");

-- CreateIndex
CREATE INDEX "CheckIn_userId_visitDate_idx" ON "public"."CheckIn"("userId", "visitDate");

-- CreateIndex
CREATE INDEX "CheckIn_tripId_visitDate_idx" ON "public"."CheckIn"("tripId", "visitDate");

-- CreateIndex
CREATE INDEX "CityTicket_userId_updatedAt_idx" ON "public"."CityTicket"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CityTicket_userId_cityName_key" ON "public"."CityTicket"("userId", "cityName");

-- CreateIndex
CREATE INDEX "Expense_tripId_date_idx" ON "public"."Expense"("tripId", "date");

-- CreateIndex
CREATE INDEX "Expense_tripId_category_idx" ON "public"."Expense"("tripId", "category");

-- CreateIndex
CREATE INDEX "Expense_tripId_region_idx" ON "public"."Expense"("tripId", "region");

-- CreateIndex
CREATE UNIQUE INDEX "PhotoMeta_localDbKey_key" ON "public"."PhotoMeta"("localDbKey");

-- CreateIndex
CREATE INDEX "PhotoMeta_tripId_takenAt_idx" ON "public"."PhotoMeta"("tripId", "takenAt");

-- CreateIndex
CREATE INDEX "PhotoMeta_checkInId_takenAt_idx" ON "public"."PhotoMeta"("checkInId", "takenAt");

-- CreateIndex
CREATE INDEX "ChecklistItem_tripId_category_idx" ON "public"."ChecklistItem"("tripId", "category");

-- CreateIndex
CREATE INDEX "ChecklistItem_tripId_createdAt_idx" ON "public"."ChecklistItem"("tripId", "createdAt");

-- CreateIndex
CREATE INDEX "Friendship_friendId_status_idx" ON "public"."Friendship"("friendId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_userId_friendId_key" ON "public"."Friendship"("userId", "friendId");

-- CreateIndex
CREATE UNIQUE INDEX "TripGroup_inviteCode_key" ON "public"."TripGroup"("inviteCode");

-- CreateIndex
CREATE INDEX "TripGroup_ownerId_idx" ON "public"."TripGroup"("ownerId");

-- CreateIndex
CREATE INDEX "GroupMember_userId_joinedAt_idx" ON "public"."GroupMember"("userId", "joinedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMember_groupId_userId_key" ON "public"."GroupMember"("groupId", "userId");

-- CreateIndex
CREATE INDEX "Message_receiverId_isRead_createdAt_idx" ON "public"."Message"("receiverId", "isRead", "createdAt");

-- AddForeignKey
ALTER TABLE "public"."Trip" ADD CONSTRAINT "Trip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Itinerary" ADD CONSTRAINT "Itinerary_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Place" ADD CONSTRAINT "Place_itineraryId_fkey" FOREIGN KEY ("itineraryId") REFERENCES "public"."Itinerary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CheckIn" ADD CONSTRAINT "CheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CheckIn" ADD CONSTRAINT "CheckIn_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CityTicket" ADD CONSTRAINT "CityTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Expense" ADD CONSTRAINT "Expense_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PhotoMeta" ADD CONSTRAINT "PhotoMeta_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PhotoMeta" ADD CONSTRAINT "PhotoMeta_checkInId_fkey" FOREIGN KEY ("checkInId") REFERENCES "public"."CheckIn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ChecklistItem" ADD CONSTRAINT "ChecklistItem_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Friendship" ADD CONSTRAINT "Friendship_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Friendship" ADD CONSTRAINT "Friendship_friendId_fkey" FOREIGN KEY ("friendId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TripGroup" ADD CONSTRAINT "TripGroup_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TripGroup" ADD CONSTRAINT "TripGroup_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "public"."Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GroupMember" ADD CONSTRAINT "GroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."TripGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GroupMember" ADD CONSTRAINT "GroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

