package com.device.dto;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public class InspectionDTO {

    /** 测点明细 DTO */
    @Data
    public static class PointDTO {
        private Long id;
        private Long recordId;
        private String part;
        private String positionNo;
        private String measurePoint;
        private String material;
        private BigDecimal standardValue;
        private BigDecimal actualValue;
        private BigDecimal wearValue;
        private Integer isQualified;
    }

    /** 测量记录主 DTO（一条记录 = 同一批次 + 同一风机），含测点明细与汇总 */
    @Data
    public static class RecordDTO {
        private Long id;
        private String checkItemType;
        private String batchName;
        private String equipmentName;
        private LocalDate inspectDate;
        private String inspector;
        private String reviewer;
        private String remark;
        // 矩阵布局: row-position=行位置列测点 / row-point=行测点列位置
        private String layoutMode;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;

        private List<PointDTO> points;
        // 测点列名列表（可自定义名称、可增删列）
        private List<String> measurePoints;
        // 手写单照片 URL 列表
        private List<String> photos;
        // 汇总字段
        private Integer pointCount;
        private Integer unqualifiedCount;
        private BigDecimal maxWear;
        private BigDecimal avgWear;
    }

    /** 新建/更新测量记录请求：表头 + 测点明细数组 */
    @Data
    public static class CreateRequest {
        private String checkItemType;
        private String batchName;
        private String equipmentName;
        private LocalDate inspectDate;
        private String inspector;
        private String reviewer;
        private String remark;
        // 矩阵布局: row-position=行位置列测点 / row-point=行测点列位置
        private String layoutMode;
        private List<PointDTO> points;
        // 测点列名列表（可自定义名称、可增删列）
        private List<String> measurePoints;
        // 手写单照片 URL 列表
        private List<String> photos;
    }

    /** 测点模板 DTO：一个设备的测点结构（部位 + 位置列表），按部位分组 */
    @Data
    public static class TemplateDTO {
        private Long id;
        private String checkItemType;
        private String equipmentName;
        // 矩阵布局: row-position=行部位-位置/列测点（默认） / col-part=行位置/列部位
        private String layout;
        // 设备级测点列名（如 测点1/测点2/测点3 或 测点1/测点2/中盘（25）），col-part 下不使用
        private List<String> measurePoints;
        private List<TemplatePartDTO> parts;
        // col-part 布局：按区块划分（主体 / 蜗壳Q345 …），每个区块一张小表
        private List<TemplateBlockDTO> blocks;
    }

    /** 模板区块：col-part 布局下一张独立小表（含材质说明横条 + 若干部位列） */
    @Data
    public static class TemplateBlockDTO {
        private String blockName;
        // 顶部材质说明（跨所有数据列）
        private String materialNote;
        // 区块级测点列：非空时该区块的列 = 这些测点名（如蜗壳 测点1/2/3），
        // 为空时该区块的列 = 部位名（主体区块）
        private List<String> measurePoints;
        private List<TemplatePartDTO> parts;
    }

    /** 测点模板部位明细：部位 + 位置列表 + 标准值 */
    @Data
    public static class TemplatePartDTO {
        private String part;
        private List<String> positions;
        // 该部位标准值(mm)（模板配置，套用时优先于标准值配置）
        private BigDecimal standardValue;
    }

    @Data
    public static class StandardDTO {
        private Long id;
        private String checkItemType;
        private String equipmentName;
        private String part;
        private String positionNo;
        private String material;
        private BigDecimal standardValue;
        private BigDecimal qualifiedThreshold;
        private String remark;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Data
    public static class ImportResultDTO {
        private int standardCount;
        private int recordCount;
        private int pointCount;
        private List<String> errors;
    }

    /** 不合格测点扁平明细（含所属风机/批次，供看板展示） */
    @Data
    public static class UnqualifiedPointDTO {
        private Long id;
        private Long recordId;
        private String equipmentName;
        private String batchName;
        private String part;
        private String positionNo;
        private String measurePoint;
        private BigDecimal standardValue;
        private BigDecimal actualValue;
        private BigDecimal wearValue;
    }

    @Data
    public static class DashboardDTO {
        private long totalRecords;      // 测量记录数
        private long totalPoints;       // 测点数
        private long equipmentCount;    // 涉及风机数
        private long unqualifiedCount;  // 不合格测点数
        private double avgWear;         // 平均磨损量
        private List<Map<String, Object>> wearByEquipmentPart;
        private List<Map<String, Object>> wearTrend;
        private List<UnqualifiedPointDTO> unqualifiedList;
    }

    /** 烟囱磨损：双时间段对比结果 */
    @Data
    public static class ChimneyCompareDTO {
        private Double avgDelta;                  // 平均新增减薄（B - A）
        private String maxDeltaPoint;             // 最大新增减薄测点名称
        private Double maxDelta;                  // 最大差值
        private int comparableCount;              // 可比测点数
        private int totalCount;                   // 标准测点总数
        private List<ChimneyComparePointDTO> points;
    }

    /** 烟囱磨损：单测点双时间段对比明细 */
    @Data
    public static class ChimneyComparePointDTO {
        private String part;
        private String positionNo;
        private BigDecimal standardValue;         // 原厚度
        private Double wearA;                     // A期平均减薄量
        private Double wearB;                     // B期平均减薄量
        private Double delta;                     // B - A
    }

    /** 烟囱磨损：逐月趋势 */
    @Data
    public static class ChimneyTrendDTO {
        private List<String> months;              // ["2026-03", ...] 升序
        private List<Double> avgSeries;           // 全测点月均减薄量，与 months 对齐（无数据为 null）
        private List<ChimneyTrendPointDTO> points; // 逐测点
    }

    /** 烟囱磨损：单测点逐月序列 */
    @Data
    public static class ChimneyTrendPointDTO {
        private String part;
        private String positionNo;
        private List<Double> values;              // 与 months 对齐，无数据为 null
    }
}
