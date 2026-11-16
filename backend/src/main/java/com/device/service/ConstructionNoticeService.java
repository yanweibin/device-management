package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.entity.ConstructionNotice;
import com.device.entity.OverhaulSafetyPermit;
import com.device.mapper.ConstructionNoticeMapper;
import com.device.mapper.OverhaulSafetyPermitMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 施工通知单 Service
 */
@Service
public class ConstructionNoticeService extends ServiceImpl<ConstructionNoticeMapper, ConstructionNotice> {

    private final OverhaulSafetyPermitMapper permitMapper;

    public ConstructionNoticeService(OverhaulSafetyPermitMapper permitMapper) {
        this.permitMapper = permitMapper;
    }

    /**
     * 按计划ID查询施工通知单列表
     */
    public List<ConstructionNotice> getByPlanId(Long planId) {
        return list(new LambdaQueryWrapper<ConstructionNotice>()
                .eq(ConstructionNotice::getPlanId, planId)
                .orderByDesc(ConstructionNotice::getCreatedAt));
    }

    /**
     * 按项目ID查询施工通知单列表
     */
    public List<ConstructionNotice> getByItemId(Long itemId) {
        return list(new LambdaQueryWrapper<ConstructionNotice>()
                .eq(ConstructionNotice::getItemId, itemId)
                .orderByDesc(ConstructionNotice::getCreatedAt));
    }

    /**
     * 保存或更新施工通知单，并在保存后强制同步共用字段到关联的安全许可单。
     * 主从模型：施工通知单为主，安全许可单为从，共用字段以通知单为权威源。
     */
    @Override
    @Transactional
    public boolean saveOrUpdate(ConstructionNotice notice) {
        boolean saved = super.saveOrUpdate(notice);
        if (notice.getId() != null) {
            syncPermitsForNotice(notice.getId());
        }
        return saved;
    }

    /**
     * 将施工通知单的共用字段强制同步到其关联的安全许可单（严格一对一，通常 0~1 条）。
     * 共用字段映射：
     *   projectName(工程名称)        -> projectName(项目名称)
     *   supervisorInstall(安装单位负责人) -> siteLeader(现场负责人)
     *   supervisorSafety(施工单位安全员)  -> safetyLeader(安全监护人)
     *   contractorName(施工单位)     -> workUnit(作业单位)
     *   constructionContent(施工内容) -> workContent(作业内容)
     *   periodStart+periodEnd(施工期限) -> workTime(作业时间 "起 至 止")
     *   fileNo(文件号)              -> fileNo(文件号)
     */
    public void syncPermitsForNotice(Long noticeId) {
        ConstructionNotice n = getById(noticeId);
        if (n == null) return;
        List<OverhaulSafetyPermit> permits = permitMapper.selectList(
                new LambdaQueryWrapper<OverhaulSafetyPermit>()
                        .eq(OverhaulSafetyPermit::getNoticeId, noticeId));
        for (OverhaulSafetyPermit p : permits) {
            // 强制覆盖（updateById 不更新 null，通知单空字段时保留许可单原值，避免误清空）
            p.setProjectName(n.getProjectName());
            p.setSiteLeader(n.getSupervisorInstall());
            p.setSafetyLeader(n.getSupervisorSafety());
            p.setWorkUnit(n.getContractorName());
            p.setWorkContent(n.getConstructionContent());
            p.setFileNo(n.getFileNo());
            if (n.getPeriodStart() != null && n.getPeriodEnd() != null) {
                p.setWorkTime(n.getPeriodStart() + " 至 " + n.getPeriodEnd());
            }
            permitMapper.updateById(p);
        }
    }
}
