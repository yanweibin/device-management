package com.device.flyway;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * P2 体验与扩展增强校验工具。
 */
@SpringBootTest
public class EquipmentModelP2ValidationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    public void validateP2() {
        StringBuilder report = new StringBuilder();
        report.append("\n========== P2 体验与扩展增强校验报告 ==========\n");

        // 同步日志表
        Long syncLogCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model_sync_log", Long.class);
        report.append("equipment_model_sync_log 记录数: ").append(syncLogCount).append("\n");
        assertTrue(syncLogCount != null, "同步日志表必须可查询");

        // 全文索引检查
        Long fulltextIndexCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM information_schema.statistics "
                + "WHERE table_schema = DATABASE() AND table_name = 'equipment_document_generic' AND index_type = 'FULLTEXT'",
            Long.class);
        report.append("equipment_document_generic FULLTEXT 索引数: ").append(fulltextIndexCount).append("\n");
        assertTrue(fulltextIndexCount != null && fulltextIndexCount > 0,
            "通用文档表必须存在 FULLTEXT 索引");

        // 分析索引检查
        Long equipmentModelIdx = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM information_schema.statistics "
                + "WHERE table_schema = DATABASE() AND table_name = 'equipment' AND index_name = 'idx_model_id'",
            Long.class);
        report.append("equipment.idx_model_id 存在: ").append(equipmentModelIdx != null && equipmentModelIdx > 0).append("\n");
        assertTrue(equipmentModelIdx != null && equipmentModelIdx > 0,
            "equipment 表必须存在 idx_model_id 索引");

        Long overhaulModelIdx = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM information_schema.statistics "
                + "WHERE table_schema = DATABASE() AND table_name = 'overhaul_spare_part' AND index_name = 'idx_model_id'",
            Long.class);
        report.append("overhaul_spare_part.idx_model_id 存在: ").append(overhaulModelIdx != null && overhaulModelIdx > 0).append("\n");
        assertTrue(overhaulModelIdx != null && overhaulModelIdx > 0,
            "overhaul_spare_part 表必须存在 idx_model_id 索引");

        // 所有型号 category 已映射（若存在未映射则给出提示，不强制失败）
        Long unmappedCategoryCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model "
                + "WHERE category IS NOT NULL AND category != '' "
                + "AND category NOT IN (SELECT value FROM field_option WHERE field_code = 'equipment_model.category' AND is_enabled = 1)",
            Long.class);
        report.append("未映射型号类别数: ").append(unmappedCategoryCount).append("\n");

        report.append("========== 报告结束 ==========\n");
        System.out.println(report);
    }
}
