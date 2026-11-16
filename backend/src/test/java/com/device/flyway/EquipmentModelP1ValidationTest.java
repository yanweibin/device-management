package com.device.flyway;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * P1 数据关系优化校验工具。
 */
@SpringBootTest
public class EquipmentModelP1ValidationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    public void validateP1() {
        StringBuilder report = new StringBuilder();
        report.append("\n========== P1 数据关系优化校验报告 ==========\n");

        // 字段库选项
        Long categoryOptionCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM field_option WHERE field_code = 'equipment_model.category' AND is_enabled = 1",
            Long.class);
        report.append("equipment_model.category 选项数: ").append(categoryOptionCount).append("\n");
        assertTrue(categoryOptionCount != null && categoryOptionCount > 0,
            "equipment_model.category 字段库选项必须存在");

        Long unitOptionCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM field_option WHERE field_code = 'equipment.quantity_unit' AND is_enabled = 1",
            Long.class);
        report.append("equipment.quantity_unit 选项数: ").append(unitOptionCount).append("\n");
        assertTrue(unitOptionCount != null && unitOptionCount > 0,
            "equipment.quantity_unit 字段库选项必须存在");

        // 型号参数中间表
        Long modelParamCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model_param", Long.class);
        report.append("equipment_model_param 记录数: ").append(modelParamCount).append("\n");

        // 通用文档表
        Long genericDocCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_document_generic", Long.class);
        report.append("equipment_document_generic 记录数: ").append(genericDocCount).append("\n");
        assertTrue(genericDocCount != null, "通用文档表必须可查询");

        Long genericVersionCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_document_generic_version", Long.class);
        report.append("equipment_document_generic_version 记录数: ").append(genericVersionCount).append("\n");

        Long genericLogCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_document_generic_log", Long.class);
        report.append("equipment_document_generic_log 记录数: ").append(genericLogCount).append("\n");

        // 未映射 category 检查
        Long unmappedCategoryCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model "
                + "WHERE category IS NOT NULL AND category != '' "
                + "AND category NOT IN (SELECT value FROM field_option WHERE field_code = 'equipment_model.category' AND is_enabled = 1)",
            Long.class);
        report.append("未映射型号类别数: ").append(unmappedCategoryCount).append("\n");

        // 未映射 unit 检查
        Long unmappedUnitCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model "
                + "WHERE unit IS NOT NULL AND unit != '' "
                + "AND unit NOT IN (SELECT value FROM field_option WHERE field_code = 'equipment.quantity_unit' AND is_enabled = 1)",
            Long.class);
        report.append("未映射型号单位数: ").append(unmappedUnitCount).append("\n");

        // manufacturer_name 已同步
        Long missingManufacturerName = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model "
                + "WHERE manufacturer_id IS NOT NULL AND (manufacturer_name IS NULL OR manufacturer_name = '')",
            Long.class);
        report.append("manufacturer_id 非空但 manufacturer_name 为空数: ").append(missingManufacturerName).append("\n");

        // 编码唯一性
        Long duplicateCodes = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM (SELECT code FROM equipment_model GROUP BY code HAVING COUNT(*) > 1) t",
            Long.class);
        report.append("重复型号编码数: ").append(duplicateCodes).append("\n");
        assertEquals(0L, duplicateCodes, "型号编码必须唯一");

        report.append("========== 报告结束 ==========\n");
        System.out.println(report);
    }
}
