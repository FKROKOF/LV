-- 行程目的地所属省市（JSON 数组，与 destinations 对齐）
-- 目的地在联想框里选中的是门店/景区这类 POI 时，光靠名字无法反推省份，
-- 会导致足迹地图的「出发中」点亮不出来。创建时把省市一起存下来。
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "destRegions" TEXT;
