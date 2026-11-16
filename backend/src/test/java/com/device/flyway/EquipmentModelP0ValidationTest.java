package com.device.flyway;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * P0 数据恢复校验工具。
 *
 * <p>运行后输出可读校验报告，并断言关键验收指标。请在已执行
 * {@code V9999999__equipment_model_p0_data_recovery.sql} 的测试数据库上运行。</p>
 *
 * <p>执行命令：</p>
 * <pre>{@code
 * cd backend
 * mvn test -Dtest=EquipmentModelP0ValidationTest
 * }</pre>
 */
@SpringBootTest
public class EquipmentModelP0ValidationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    public void validateP0Recovery() {
        StringBuilder report = new StringBuilder();
        report.append("\n========== P0 数据恢复校验报告 ==========\n");

        Long totalModels = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment_model", Long.class);
        report.append("equipment_model 总记录数: ").append(totalModels).append("\n");

        Long modelLibraryDevices = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment WHERE add_source = 'model_library'", Long.class);
        Long matchedModelLibrary = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment WHERE add_source = 'model_library' AND model_id IS NOT NULL",
            Long.class);
        report.append("model_library 设备总数: ").append(modelLibraryDevices)
              .append("，已匹配 model_id: ").append(matchedModelLibrary).append("\n");
        if (modelLibraryDevices != null && modelLibraryDevices > 0) {
            double rate = matchedModelLibrary * 100.0 / modelLibraryDevices;
            report.append("model_library 匹配率: ").append(String.format("%.2f%%", rate)).append("\n");
        }

        Long invalidEquipmentFk = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM equipment e "
                + "WHERE e.model_id IS NOT NULL "
                + "AND NOT EXISTS (SELECT 1 FROM equipment_model em WHERE em.id = e.model_id)",
            Long.class);
        report.append("equipment.model_id 无效外键数: ").append(invalidEquipmentFk).append("\n");

        Long invalidSparePartFk = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM overhaul_spare_part osp "
                + "WHERE osp.model_id IS NOT NULL "
                + "AND NOT EXISTS (SELECT 1 FROM equipment_model em WHERE em.id = osp.model_id)",
            Long.class);
        report.append("overhaul_spare_part.model_id 无效外键数: ").append(invalidSparePartFk).append("\n");

        Long duplicateCodes = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM (SELECT code FROM equipment_model GROUP BY code HAVING COUNT(*) > 1) t",
            Long.class);
        report.append("重复型号编码数: ").append(duplicateCodes).append("\n");

        Long modelSourceParts = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM overhaul_spare_part WHERE source = 'model'", Long.class);
        Long matchedModelSourceParts = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM overhaul_spare_part WHERE source = 'model' AND model_id IS NOT NULL",
            Long.class);
        report.append("source='model' 备件总数: ").append(modelSourceParts)
              .append("，已匹配: ").append(matchedModelSourceParts).append("\n");

        report.append("\n--- 未匹配 equipment 清单 ---\n");
        List<Map<String, Object>> unmatchedEquipment = jdbcTemplate.queryForList(
            "SELECT id, code, name, model, category, add_source "
                + "FROM equipment "
                + "WHERE model_id IS NULL AND model IS NOT NULL AND TRIM(model) != '' "
                + "ORDER BY add_source = 'model_library' DESC, id");
        if (unmatchedEquipment.isEmpty()) {
            report.append("无未匹配设备\n");
        } else {
            for (Map<String, Object> row : unmatchedEquipment) {
                report.append(row.toString()).append("\n");
            }
        }

        report.append("\n--- 未匹配 overhaul_spare_part（source='model'）清单 ---\n");
        List<Map<String, Object>> unmatchedParts = jdbcTemplate.queryForList(
            "SELECT id, item_id, plan_id, name, unit, source "
                + "FROM overhaul_spare_part "
                + "WHERE source = 'model' AND model_id IS NULL "
                + "ORDER BY id");
        if (unmatchedParts.isEmpty()) {
            report.append("无未匹配 source='model' 备件\n");
        } else {
            for (Map<String, Object> row : unmatchedParts) {
                report.append(row.toString()).append("\n");
            }
        }

        report.append("========== 报告结束 ==========\n");
        System.out.println(report);

        // 验收断言
        assertTrue(totalModels != null && totalModels > 0,
            "equipment_model 记录数必须大于 0");
        if (modelLibraryDevices != null && modelLibraryDevices > 0) {
            double rate = matchedModelLibrary * 100.0 / modelLibraryDevices;
            assertTrue(rate >= 80.0,
                "model_library 设备 model_id 匹配率必须 >= 80%，实际为 " + String.format("%.2f%%", rate));
        }
        assertEquals(0L, invalidEquipmentFk, "equipment.model_id 外键必须有效");
        assertEquals(0L, invalidSparePartFk, "overhaul_spare_part.model_id 外键必须有效");
        assertEquals(0L, duplicateCodes, "型号编码不能重复");
    }
}
