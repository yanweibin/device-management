-- 将现有的 ordered 状态记录转换为 pending（未到货）
UPDATE overhaul_spare_part SET status = 'pending' WHERE status = 'ordered';

-- 已有实际到货时间的记录，状态必须为 delivered（已到货）
UPDATE overhaul_spare_part SET status = 'delivered' WHERE actual_date IS NOT NULL AND status = 'pending';
