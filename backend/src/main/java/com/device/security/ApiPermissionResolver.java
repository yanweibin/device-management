package com.device.security;

import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 接口 -> 权限映射解析器。
 * <p>
 * 未匹配的后端接口默认拒绝（403），保证新增接口不会"裸奔"；仅需登录即可访问的公共能力
 * （字段库批量读取、文件上传、文档预览等）显式标注为 authOnly。
 * <p>
 * 规则按注册顺序匹配，精确/特殊规则必须写在通配规则之前。
 */
@Component
public class ApiPermissionResolver {

    /** 权限需求：authOnly=true 表示任意已登录用户均可访问 */
    public record Requirement(boolean authOnly, boolean deny, Set<String> anyOf) {
        static Requirement loginOnly() {
            return new Requirement(true, false, Set.of());
        }

        static Requirement denied() {
            return new Requirement(false, true, Set.of());
        }

        static Requirement of(String... codes) {
            return new Requirement(false, false, new LinkedHashSet<>(Arrays.asList(codes)));
        }
    }

    private record Rule(String method, String pattern, Requirement requirement) {
    }

    private final List<Rule> rules = new ArrayList<>();
    private final AntPathMatcher matcher = new AntPathMatcher();

    public ApiPermissionResolver() {
        registerRules();
    }

    public Requirement resolve(String method, String path) {
        String normalized = normalize(path);
        String upperMethod = method == null ? "GET" : method.toUpperCase();
        for (Rule rule : rules) {
            if ("*".equals(rule.method) || rule.method.equalsIgnoreCase(upperMethod)) {
                if (matcher.match(rule.pattern, normalized)) {
                    return rule.requirement;
                }
            }
        }
        return Requirement.denied();
    }

    private String normalize(String path) {
        if (path == null || path.isEmpty()) {
            return "/";
        }
        String p = path;
        if (p.length() > 1 && p.endsWith("/")) {
            p = p.substring(0, p.length() - 1);
        }
        return p;
    }

    private void get(String pattern, String... codes) {
        rules.add(new Rule("GET", pattern, Requirement.of(codes)));
    }

    private void post(String pattern, String... codes) {
        rules.add(new Rule("POST", pattern, Requirement.of(codes)));
    }

    private void put(String pattern, String... codes) {
        rules.add(new Rule("PUT", pattern, Requirement.of(codes)));
    }

    private void delete(String pattern, String... codes) {
        rules.add(new Rule("DELETE", pattern, Requirement.of(codes)));
    }

    private void any(String pattern, String... codes) {
        rules.add(new Rule("*", pattern, Requirement.of(codes)));
    }

    private void authOnly(String method, String pattern) {
        rules.add(new Rule(method, pattern, Requirement.loginOnly()));
    }

    private void registerRules() {
        // ---------- 仅需登录 ----------
        rules.add(new Rule("*", "/auth/**", Requirement.loginOnly()));
        authOnly("GET", "/system/permissions/catalog");
        authOnly("POST", "/field-options/batch");
        authOnly("GET", "/field-options/batch");
        authOnly("POST", "/upload");
        authOnly("GET", "/upload/**");
        authOnly("GET", "/doc-view/**");
        authOnly("GET", "/workshop/**");
        authOnly("POST", "/operation-logs");
        authOnly("POST", "/crane-usage/extract-time");

        // ---------- 账号与分组权限管理 ----------
        get("/system/accounts/**", "account_management:view");
        post("/system/accounts", "account_management:create");
        put("/system/accounts/*/permissions", "account_management:assign");
        put("/system/accounts/*/password", "account_management:reset_password");
        put("/system/accounts/**", "account_management:update");
        delete("/system/accounts/**", "account_management:delete");
        get("/system/groups/**", "permission_management:view", "account_management:view");
        post("/system/groups", "permission_management:create");
        put("/system/groups/*/permissions", "permission_management:assign");
        put("/system/groups/**", "permission_management:update");
        delete("/system/groups/**", "permission_management:delete");

        // ---------- 系统概览 ----------
        get("/dashboard/stats", "dashboard:view");

        // ---------- 设备台账 ----------
        get("/equipment/export", "equipment:export");
        get("/equipment/**", "equipment:view");
        put("/equipment/*/archive-folder", "equipment:archive");
        post("/equipment/batch-move-to-folder", "equipment:archive");
        post("/equipment/*/batch-set-parent", "equipment:update");
        post("/equipment/batch-status", "equipment:update");
        post("/equipment/**", "equipment:create");
        put("/equipment/**", "equipment:update");
        delete("/equipment/**", "equipment:delete");
        get("/equipment-references/**", "equipment:view");
        post("/equipment-references/**", "equipment:create");
        put("/equipment-references/**", "equipment:update");
        delete("/equipment-references/**", "equipment:delete");
        get("/archive-folder/**", "equipment:view");
        post("/archive-folder/**", "equipment:archive");
        put("/archive-folder/**", "equipment:archive");
        delete("/archive-folder/**", "equipment:archive");

        // ---------- 通用设备库 ----------
        get("/generic-equipment/export", "generic_equipment:export");
        get("/generic-equipment/import-template", "generic_equipment:export");
        get("/generic-equipment/**", "generic_equipment:view");
        post("/generic-equipment/import/**", "generic_equipment:import");
        post("/generic-equipment/*/sync-execute", "generic_equipment:sync");
        post("/generic-equipment/**", "generic_equipment:create");
        put("/generic-equipment/**", "generic_equipment:update");
        delete("/generic-equipment/**", "generic_equipment:delete");

        // ---------- 合作单位 ----------
        get("/supplier/**", "supplier:view");
        post("/supplier/**", "supplier:create");
        put("/supplier/**", "supplier:update");
        delete("/supplier/**", "supplier:delete");

        // ---------- 合同管理 ----------
        get("/contract/export", "contract:export");
        get("/contract", "contract:view");
        get("/contract/**", "contract:view");
        post("/contract/**", "contract:create");
        put("/contract/**", "contract:update");
        delete("/contract/**", "contract:delete");

        // ---------- 参数模板 ----------
        get("/param-templates/import-template", "param_templates:export");
        get("/param-templates/**", "param_templates:view");
        post("/param-templates/import", "param_templates:import");
        post("/param-templates/**", "param_templates:create");
        put("/param-templates/**", "param_templates:update");
        delete("/param-templates/**", "param_templates:delete");

        // ---------- 字段管理 ----------
        get("/field-options/**", "field_management:view");
        post("/field-options/**", "field_management:create");
        put("/field-options/**", "field_management:update");
        delete("/field-options/**", "field_management:delete");

        // ---------- 设备类型映射 ----------
        get("/device-category/**", "device_category:view");
        post("/device-category/**", "device_category:create");
        put("/device-category/**", "device_category:update");
        delete("/device-category/**", "device_category:delete");

        // ---------- 定检周期配置 ----------
        get("/inspection-cycle-config/**", "inspection_cycle_config:view");
        post("/inspection-cycle-config/**", "inspection_cycle_config:create");
        put("/inspection-cycle-config/**", "inspection_cycle_config:update");
        delete("/inspection-cycle-config/**", "inspection_cycle_config:delete");

        // ---------- 操作日志 ----------
        get("/operation-logs/**", "operation_log:view");

        // ---------- 大检修：验收单 ----------
        get("/overhaul/acceptance-list", "acceptance:view");
        post("/overhaul/acceptance-records/*/export", "acceptance:export");
        get("/overhaul/acceptance-records/**", "acceptance:view");
        post("/overhaul/acceptance-records/*/attachments", "acceptance:update");
        post("/overhaul/acceptance-records", "acceptance:create");
        put("/overhaul/acceptance-records/**", "acceptance:update");
        delete("/overhaul/acceptance-records/**", "acceptance:delete");
        // 检修项目验收单 / 验收附件（归入验收单权限，避免误落到 overhaul:* 通配规则）
        get("/overhaul/items/*/acceptance/attachments", "acceptance:view");
        get("/overhaul/acceptance/attachments/*/download", "acceptance:view");
        delete("/overhaul/acceptance/attachments/*", "acceptance:delete");
        post("/overhaul/items/*/acceptance/upload", "acceptance:update");
        post("/overhaul/items/*/acceptance/export", "acceptance:export", "overhaul:export");
        put("/overhaul/items/*/acceptance", "acceptance:create", "acceptance:update");

        // ---------- 大检修：施工通知单 / 安全许可单 ----------
        get("/overhaul/construction-notice/*/export", "notices:export");
        get("/overhaul/permits/*/export", "notices:export");
        get("/overhaul/construction-notice/**", "notices:view");
        get("/overhaul/notices/**", "notices:view");
        get("/overhaul/permits/**", "notices:view");
        get("/overhaul/plans/*/construction-notice", "notices:view");
        get("/overhaul/items/*/construction-notice", "notices:view");
        post("/overhaul/plans/*/construction-notice", "notices:create");
        post("/overhaul/construction-notice", "notices:create");
        post("/overhaul/permits", "notices:create");
        put("/overhaul/construction-notice/**", "notices:update");
        put("/overhaul/permits/**", "notices:update");
        delete("/overhaul/construction-notice/**", "notices:delete");
        delete("/overhaul/permits/**", "notices:delete");

        // ---------- 大检修：备件总览 ----------
        get("/overhaul/spare-parts-overview", "spare_parts_overview:view");
        get("/overhaul/plans/*/export-spare-parts", "spare_parts_overview:export");

        // ---------- 大检修：计划/项目/日报 ----------
        get("/overhaul/plans/*/export-daily-report", "overhaul:export");
        get("/overhaul/**", "overhaul:view");
        post("/overhaul/plans", "overhaul:create");
        post("/overhaul/items", "overhaul:create");
        post("/overhaul/**/daily-log", "overhaul:create");
        post("/overhaul/**", "overhaul:update");
        put("/overhaul/**", "overhaul:update");
        delete("/overhaul/**", "overhaul:delete");

        // ---------- 抢修记录 ----------
        get("/emergency-repair/**", "emergency_repair:view");
        post("/emergency-repair/**", "emergency_repair:create");
        put("/emergency-repair/records/*/acceptance", "emergency_repair:acceptance");
        put("/emergency-repair/**", "emergency_repair:update");
        delete("/emergency-repair/**", "emergency_repair:delete");

        // ---------- 吊车使用记录 ----------
        get("/crane-usage/records/export", "crane_usage:export");
        get("/crane-usage/records/*/export", "crane_usage:export");
        get("/crane-usage/**", "crane_usage:view");
        post("/crane-usage/settlement-periods/batch", "crane_usage:view", "crane_usage:settle");
        post("/crane-usage/**", "crane_usage:create");
        put("/crane-usage/**", "crane_usage:update");
        delete("/crane-usage/**", "crane_usage:delete");

        // ---------- 备件目录 ----------
        get("/spare-parts/**", "spare_parts:view");
        post("/spare-parts/**", "spare_parts:create");
        put("/spare-parts/**", "spare_parts:update");
        delete("/spare-parts/**", "spare_parts:delete");

        // ---------- 检查台账 ----------
        get("/inspection/records/*/export", "inspection:export");
        get("/inspection/**", "inspection:view");
        post("/inspection/standards/**", "inspection:config");
        put("/inspection/standards/**", "inspection:config");
        delete("/inspection/standards/**", "inspection:config");
        post("/inspection/import", "inspection:create");
        post("/inspection/records", "inspection:create");
        put("/inspection/records/**", "inspection:update");
        delete("/inspection/records/**", "inspection:delete");
        post("/inspection/**", "inspection:update");
        put("/inspection/**", "inspection:update");
        delete("/inspection/**", "inspection:delete");
        get("/kiln-shell-measures/**", "inspection:view");
        post("/kiln-shell-measures/**", "inspection:create");
        put("/kiln-shell-measures/**", "inspection:update");
        delete("/kiln-shell-measures/**", "inspection:delete");

        // ---------- 特种设备：储气罐 ----------
        get("/special-equipment/air-tanks/import-template", "air_tank:export");
        get("/special-equipment/air-tanks/**", "air_tank:view");
        post("/special-equipment/air-tanks/import/**", "air_tank:import");
        post("/special-equipment/air-tanks/preset/import", "air_tank:import");
        post("/special-equipment/air-tanks/*/bind-valves", "air_tank:bind");
        post("/special-equipment/air-tanks/*/bind-gauges", "air_tank:bind");
        delete("/special-equipment/air-tanks/*/valves/*", "air_tank:bind");
        delete("/special-equipment/air-tanks/*/gauges/*", "air_tank:bind");
        post("/special-equipment/air-tanks/**", "air_tank:create");
        put("/special-equipment/air-tanks/**", "air_tank:update");
        delete("/special-equipment/air-tanks/**", "air_tank:delete");

        // ---------- 特种设备：安全阀 / 压力表 / 叉车（结构一致） ----------
        registerSimpleSpecialEquipment("/special-equipment/safety-valves", "safety_valve");
        registerSimpleSpecialEquipment("/special-equipment/pressure-gauges", "pressure_gauge");
        registerSimpleSpecialEquipment("/special-equipment/forklifts", "forklift");

        // ---------- 特种设备：锅炉 ----------
        get("/special-equipment/boilers/import-template", "boiler:export");
        get("/special-equipment/boilers/**", "boiler:view");
        post("/special-equipment/boilers/import/**", "boiler:import");
        post("/special-equipment/boilers/*/inspections", "boiler:inspection");
        post("/special-equipment/boilers/**", "boiler:create");
        put("/special-equipment/boilers/inspections/*", "boiler:inspection");
        put("/special-equipment/boilers/**", "boiler:update");
        delete("/special-equipment/boilers/inspections/*", "boiler:inspection");
        delete("/special-equipment/boilers/**", "boiler:delete");
    }

    private void registerSimpleSpecialEquipment(String basePath, String module) {
        get(basePath + "/import-template", module + ":export");
        get(basePath + "/**", module + ":view");
        post(basePath + "/import/**", module + ":import");
        post(basePath + "/**", module + ":create");
        put(basePath + "/**", module + ":update");
        delete(basePath + "/**", module + ":delete");
    }
}
