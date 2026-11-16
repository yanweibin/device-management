package com.device.entity;

import com.baomidou.mybatisplus.annotation.*;
import lombok.Data;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 窑筒体厚度测量记录（主表）
 * 一条记录 = 一次定期测厚；节段与测点明细见 {@link KilnShellMeasureItem}
 */
@Data
@TableName("kiln_shell_measure")
public class KilnShellMeasure {
    @TableId(type = IdType.AUTO)
    private Long id;

    private LocalDate measureDate;
    private String drafter;

    private Integer sectionCount;
    private Integer groupCount;
    private Integer filledGroupCount;
    private Integer warnGroupCount;
    private Integer negativeGroupCount;

    private String notes;
    private String remark;

    /** 现场检测图片 URL 列表（JSON 数组字符串，无图为 null），文件实体在 uploads/ 下 */
    private String photos;

    @TableField(fill = FieldFill.INSERT)
    private LocalDateTime createdAt;
    @TableField(fill = FieldFill.INSERT_UPDATE)
    private LocalDateTime updatedAt;
}
