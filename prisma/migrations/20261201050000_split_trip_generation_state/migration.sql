-- 旧 generating 同时承担“生成中”和“待选择”，按是否已有方案拆分历史数据。
UPDATE "Trip"
SET "status" = 'pending_selection'
WHERE "status" = 'generating'
  AND EXISTS (
    SELECT 1
    FROM "Itinerary"
    WHERE "Itinerary"."tripId" = "Trip"."id"
  );

-- isVisited 仅由行程状态推导，不再由打卡数量独立维护。
UPDATE "Trip"
SET "isVisited" = CASE WHEN "status" = 'completed' THEN 1 ELSE 0 END;
