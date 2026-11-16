package com.device.dto;

import lombok.Data;
import java.util.List;

/**
 * 参数同步执行请求
 */
@Data
public class SyncExecuteRequest {
    /** 需要同步的设备ID列表 */
    private List<Long> equipmentIds;
}
