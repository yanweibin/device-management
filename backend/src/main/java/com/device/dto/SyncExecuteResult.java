package com.device.dto;

import lombok.Data;

/**
 * 参数同步执行结果
 */
@Data
public class SyncExecuteResult {
    /** 实际更新的参数条数 */
    private int totalUpdated;
    /** 被跳过的参数条数（已被手动覆盖，is_inherited=0） */
    private int totalSkipped;
}
