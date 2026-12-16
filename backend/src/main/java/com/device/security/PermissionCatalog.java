package com.device.security;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 权限目录（单一事实来源）：模块 -> 功能 两级权限。
 * <p>
 * 权限编码统一为 {@code 模块编码:功能编码}，例如 {@code equipment:create}。
 * 前端菜单/路由访问以 {@code 模块:view} 为门槛，接口层按 HTTP 方法与路径映射到具体功能权限。
 */
public final class PermissionCatalog {

    private PermissionCatalog() {
    }

    public record FunctionDef(String code, String name) {
    }

    public record ModuleDef(String moduleCode, String moduleName, String groupName, String description,
                            List<FunctionDef> functions) {
    }

    public record GroupDef(String groupName, List<ModuleDef> modules) {
    }

    private static ModuleDef module(String groupName, String moduleCode, String moduleName, String description,
                                    String... functionPairs) {
        List<FunctionDef> functions = new ArrayList<>();
        for (int i = 0; i + 1 < functionPairs.length; i += 2) {
            functions.add(new FunctionDef(moduleCode + ":" + functionPairs[i], functionPairs[i + 1]));
        }
        return new ModuleDef(moduleCode, moduleName, groupName, description, List.copyOf(functions));
    }

    private static final List<GroupDef> GROUPS = List.of(
            new GroupDef("总览", List.of(
                    module("总览", "dashboard", "系统概览", "数据看板与统计概览",
                            "view", "查看")
            )),
            new GroupDef("设备管理", List.of(
                    module("设备管理", "equipment", "设备台账", "设备清单、设备详情、设备树、技术参数与文档",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "export", "导出", "archive", "归档管理"),
                    module("设备管理", "generic_equipment", "通用设备库", "通用设备库、参数模板同步与导入导出",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出", "sync", "同步")
            )),
            new GroupDef("检修维护", List.of(
                    module("检修维护", "overhaul", "检修管理", "检修计划、检修项目、日报与备件",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "export", "导出"),
                    module("检修维护", "notices", "施工通知单", "施工通知单与安全许可单",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "export", "导出"),
                    module("检修维护", "acceptance", "验收单管理", "验收单列表、附件与导出",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "export", "导出"),
                    module("检修维护", "spare_parts_overview", "备品备件总览", "大检修备品备件总览与导出",
                            "view", "查看", "export", "导出"),
                    module("检修维护", "emergency_repair", "抢修记录", "抢修记录、备件与验收",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "acceptance", "验收"),
                    module("检修维护", "crane_usage", "吊车使用记录", "吊车使用记录、时段结算与费用统计",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "export", "导出", "settle", "结算"),
                    module("检修维护", "spare_parts", "备件目录", "备件目录维护",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除")
            )),
            new GroupDef("检测管理", List.of(
                    module("检测管理", "inspection", "检查台账", "五大风机测厚、烟囱测厚、窑筒体测厚及配置看板",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "export", "导出", "config", "配置与看板")
            )),
            new GroupDef("特种设备", List.of(
                    module("特种设备", "air_tank", "储气罐管理", "储气罐台账及安全阀/压力表绑定",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出", "bind", "绑定附件设备"),
                    module("特种设备", "safety_valve", "安全阀管理", "安全阀台账",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出"),
                    module("特种设备", "pressure_gauge", "压力表管理", "压力表台账",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出"),
                    module("特种设备", "forklift", "叉车管理", "叉车台账",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出"),
                    module("特种设备", "boiler", "锅炉管理", "锅炉台账与检验记录",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出", "inspection", "检验记录"),
                    module("特种设备", "inspection_cycle_config", "定检周期配置", "特种设备定检周期配置",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除")
            )),
            new GroupDef("合作与合同", List.of(
                    module("合作与合同", "supplier", "合作单位", "合作单位与联系人管理",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除"),
                    module("合作与合同", "contract", "合同管理", "合同台账、明细与附件",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "export", "导出")
            )),
            new GroupDef("系统管理", List.of(
                    module("系统管理", "field_management", "字段管理", "字段库与选项维护",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除"),
                    module("系统管理", "param_templates", "参数模板", "设备参数模板维护与导入导出",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "import", "导入", "export", "导出"),
                    module("系统管理", "device_category", "设备类型映射", "标准设备类型树维护",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除"),
                    module("系统管理", "operation_log", "操作日志", "操作日志查询",
                            "view", "查看"),
                    module("系统管理", "account_management", "账号管理", "账号维护、分组归属与账号独立授权",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除",
                            "reset_password", "重置密码", "assign", "分配独立权限"),
                    module("系统管理", "permission_management", "分组权限", "账号分组维护与分组授权",
                            "view", "查看", "create", "新增", "update", "编辑", "delete", "删除", "assign", "分配权限")
            ))
    );

    private static final Map<String, ModuleDef> MODULE_MAP;
    private static final Map<String, String> CODE_TO_NAME;
    private static final Set<String> ALL_CODES;

    static {
        Map<String, ModuleDef> moduleMap = new LinkedHashMap<>();
        Map<String, String> codeNames = new LinkedHashMap<>();
        for (GroupDef group : GROUPS) {
            for (ModuleDef module : group.modules()) {
                moduleMap.put(module.moduleCode(), module);
                for (FunctionDef fn : module.functions()) {
                    codeNames.put(fn.code(), module.moduleName() + " - " + fn.name());
                }
            }
        }
        MODULE_MAP = Collections.unmodifiableMap(moduleMap);
        CODE_TO_NAME = Collections.unmodifiableMap(codeNames);
        ALL_CODES = Collections.unmodifiableSet(new LinkedHashSet<>(codeNames.keySet()));
    }

    public static List<GroupDef> groups() {
        return GROUPS;
    }

    public static Set<String> allCodes() {
        return ALL_CODES;
    }

    public static boolean isValid(String code) {
        return code != null && ALL_CODES.contains(code);
    }

    public static ModuleDef moduleOf(String moduleCode) {
        return MODULE_MAP.get(moduleCode);
    }

    public static String describe(String permissionCode) {
        return CODE_TO_NAME.getOrDefault(permissionCode, permissionCode);
    }

    /** 返回给前端权限配置页的目录树（分组 -> 模块 -> 功能） */
    public static List<Map<String, Object>> toCatalogTree() {
        List<Map<String, Object>> result = new ArrayList<>();
        for (GroupDef group : GROUPS) {
            Map<String, Object> groupNode = new LinkedHashMap<>();
            groupNode.put("groupName", group.groupName());
            List<Map<String, Object>> modules = new ArrayList<>();
            for (ModuleDef module : group.modules()) {
                Map<String, Object> moduleNode = new LinkedHashMap<>();
                moduleNode.put("moduleCode", module.moduleCode());
                moduleNode.put("moduleName", module.moduleName());
                moduleNode.put("description", module.description());
                List<Map<String, String>> functions = new ArrayList<>();
                for (FunctionDef fn : module.functions()) {
                    Map<String, String> fnNode = new LinkedHashMap<>();
                    fnNode.put("code", fn.code());
                    fnNode.put("name", fn.name());
                    functions.add(fnNode);
                }
                moduleNode.put("functions", functions);
                modules.add(moduleNode);
            }
            groupNode.put("modules", modules);
            result.add(groupNode);
        }
        return result;
    }
}
