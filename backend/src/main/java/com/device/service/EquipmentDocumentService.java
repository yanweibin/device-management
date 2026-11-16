package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.DocumentPageQuery;
import com.device.entity.*;
import com.device.mapper.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class EquipmentDocumentService extends ServiceImpl<EquipmentDocumentMapper, EquipmentDocument> {

    private final EquipmentDocumentVersionMapper versionMapper;
    private final EquipmentDocumentTagMapper tagMapper;
    private final EquipmentDocumentLogMapper logMapper;

    // ==================== 文档 CRUD ====================

    /**
     * 分页查询设备文档（含标签名称/颜色）
     */
    public IPage<EquipmentDocument> pageByEquipment(DocumentPageQuery query) {
        LambdaQueryWrapper<EquipmentDocument> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(EquipmentDocument::getEquipmentId, query.getEquipmentId());
        if (query.getTagId() != null) {
            wrapper.eq(EquipmentDocument::getTagId, query.getTagId());
        }
        if (StringUtils.hasText(query.getKeyword())) {
            wrapper.and(w -> w.like(EquipmentDocument::getFileName, query.getKeyword())
                    .or().like(EquipmentDocument::getDisplayName, query.getKeyword())
                    .or().like(EquipmentDocument::getRemark, query.getKeyword()));
        }
        if (StringUtils.hasText(query.getPermission())) {
            wrapper.eq(EquipmentDocument::getPermission, query.getPermission());
        }
        wrapper.orderByDesc(EquipmentDocument::getCreatedAt);

        Page<EquipmentDocument> page = Page.of(query.getPage(), query.getPageSize());
        IPage<EquipmentDocument> result = baseMapper.selectPage(page, wrapper);

        // 填充标签信息
        if (!result.getRecords().isEmpty()) {
            Set<Long> tagIds = result.getRecords().stream()
                    .map(EquipmentDocument::getTagId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            if (!tagIds.isEmpty()) {
                Map<Long, EquipmentDocumentTag> tagMap = tagMapper.selectBatchIds(tagIds)
                        .stream()
                        .collect(Collectors.toMap(EquipmentDocumentTag::getId, t -> t));
                result.getRecords().forEach(doc -> {
                    EquipmentDocumentTag tag = tagMap.get(doc.getTagId());
                    if (tag != null) {
                        doc.setTagName(tag.getTagName());
                        doc.setTagColor(tag.getTagColor());
                    }
                });
            }
        }
        return result;
    }

    /**
     * 上传文档（首次）
     */
    @Transactional
    public EquipmentDocument upload(Long equipmentId, EquipmentDocument doc) {
        doc.setEquipmentId(equipmentId);
        doc.setCurrentVersion(1);
        if (!StringUtils.hasText(doc.getDisplayName())) {
            doc.setDisplayName(doc.getFileName());
        }
        baseMapper.insert(doc);

        // 记录初始版本
        saveVersion(doc.getId(), 1, doc.getFileName(), doc.getFileUrl(),
                doc.getFileSize(), doc.getFileHash(), "初始上传", doc.getCreatedBy());

        // 记录日志
        writeLog(doc.getId(), "UPLOAD", "上传文档：" + doc.getFileName(),
                doc.getCreatedBy(), null);

        return doc;
    }

    /**
     * 获取文档详情（含版本列表）
     */
    public EquipmentDocument getDetail(Long documentId) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return null;
        // 填充标签
        if (doc.getTagId() != null) {
            EquipmentDocumentTag tag = tagMapper.selectById(doc.getTagId());
            if (tag != null) {
                doc.setTagName(tag.getTagName());
                doc.setTagColor(tag.getTagColor());
            }
        }
        return doc;
    }

    /**
     * 获取文档的所有版本（按版本号降序）
     */
    public List<EquipmentDocumentVersion> getVersions(Long documentId) {
        return versionMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentVersion>()
                        .eq(EquipmentDocumentVersion::getDocumentId, documentId)
                        .orderByDesc(EquipmentDocumentVersion::getVersionNum)
        );
    }

    /**
     * 更新文档信息（重命名/备注/标签/排序）
     */
    @Transactional
    public void updateDocument(Long documentId, EquipmentDocument update) {
        EquipmentDocument exist = baseMapper.selectById(documentId);
        if (exist == null) return;

        if (StringUtils.hasText(update.getDisplayName())
                && !update.getDisplayName().equals(exist.getDisplayName())) {
            writeLog(documentId, "RENAME",
                    "名称由「" + exist.getDisplayName() + "」改为「" + update.getDisplayName() + "」",
                    update.getCreatedBy(), null);
        }

        update.setId(documentId);
        update.setEquipmentId(null); // 不允许修改设备归属
        update.setFileUrl(null);     // 不允许修改文件URL
        update.setFileSize(null);
        update.setFileHash(null);
        baseMapper.updateById(update);

        // 重新读取以确保返回最新数据
        EquipmentDocument updated = baseMapper.selectById(documentId);
        if (updated != null) {
            // 写回到update对象以供Controller使用
            update.setFileName(updated.getFileName());
            update.setFileUrl(updated.getFileUrl());
            update.setFileSize(updated.getFileSize());
            update.setMimeType(updated.getMimeType());
        }
    }

    /**
     * 软删除文档
     */
    @Transactional
    public void deleteDocument(Long documentId, String operator) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return;
        baseMapper.deleteById(documentId); // 逻辑删除（@TableLogic）
        writeLog(documentId, "DELETE", "删除文档：" + doc.getFileName(), operator, null);
    }

    /**
     * 上传新版本
     */
    @Transactional
    public EquipmentDocument uploadVersion(Long documentId, String fileName, String fileUrl,
                                           Long fileSize, String fileHash, String changeNote, String operator) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return null;

        int newVersion = doc.getCurrentVersion() + 1;

        // 更新主文档
        doc.setFileName(fileName);
        doc.setFileUrl(fileUrl);
        doc.setFileSize(fileSize);
        doc.setFileHash(fileHash);
        doc.setCurrentVersion(newVersion);
        baseMapper.updateById(doc);

        // 保存版本记录
        saveVersion(documentId, newVersion, fileName, fileUrl, fileSize, fileHash,
                changeNote, operator);

        // 记录日志
        writeLog(documentId, "VERSION_UPLOAD",
                "上传版本 v" + newVersion + (changeNote != null ? "：" + changeNote : ""),
                operator, null);

        return doc;
    }

    /**
     * 修改文档权限
     */
    @Transactional
    public void updatePermission(Long documentId, String permission, String operator) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return;
        String oldPermission = doc.getPermission();
        doc.setPermission(permission);
        baseMapper.updateById(doc);
        writeLog(documentId, "PERMISSION_CHANGE",
                "权限由 " + oldPermission + " 改为 " + permission, operator, null);
    }

    /**
     * 记录下载日志
     */
    public void logDownload(Long documentId, String operator, String ip) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return;
        writeLog(documentId, "DOWNLOAD", "下载文档 v" + doc.getCurrentVersion(), operator, ip);
    }

    /**
     * 记录预览日志
     */
    public void logPreview(Long documentId, String operator, String ip) {
        EquipmentDocument doc = baseMapper.selectById(documentId);
        if (doc == null) return;
        writeLog(documentId, "PREVIEW", "预览文档：" + doc.getFileName(), operator, ip);
    }

    // ==================== 标签管理 ====================

    /**
     * 获取所有标签
     */
    public List<EquipmentDocumentTag> getTags() {
        return tagMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentTag>()
                        .orderByAsc(EquipmentDocumentTag::getSortOrder)
        );
    }

    // ==================== 操作日志 ====================

    /**
     * 获取文档操作日志
     */
    public List<EquipmentDocumentLog> getLogs(Long documentId) {
        return logMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentLog>()
                        .eq(EquipmentDocumentLog::getDocumentId, documentId)
                        .orderByDesc(EquipmentDocumentLog::getCreatedAt)
        );
    }

    // ==================== 全文搜索 ====================

    /**
     * 全文搜索文档（跨设备）
     */
    public IPage<EquipmentDocument> fulltextSearch(String keyword, int page, int pageSize) {
        LambdaQueryWrapper<EquipmentDocument> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            // 先用 LIKE 搜索（MySQL FULLTEXT 需要 MyISAM 或 InnoDB 5.6+ 配置）
            wrapper.and(w -> w.like(EquipmentDocument::getFileName, keyword)
                    .or().like(EquipmentDocument::getDisplayName, keyword)
                    .or().like(EquipmentDocument::getRemark, keyword));
        }
        wrapper.orderByDesc(EquipmentDocument::getCreatedAt);
        return baseMapper.selectPage(Page.of(page, pageSize), wrapper);
    }

    // ==================== 内部辅助方法 ====================

    private void saveVersion(Long documentId, int versionNum, String fileName, String fileUrl,
                             Long fileSize, String fileHash, String changeNote, String createdBy) {
        EquipmentDocumentVersion version = new EquipmentDocumentVersion();
        version.setDocumentId(documentId);
        version.setVersionNum(versionNum);
        version.setFileName(fileName);
        version.setFileUrl(fileUrl);
        version.setFileSize(fileSize);
        version.setFileHash(fileHash);
        version.setChangeNote(changeNote);
        version.setCreatedBy(createdBy);
        versionMapper.insert(version);
    }

    private void writeLog(Long documentId, String action, String detail, String operator, String ip) {
        EquipmentDocumentLog log = new EquipmentDocumentLog();
        log.setDocumentId(documentId);
        log.setAction(action);
        log.setDetail(detail);
        log.setOperator(operator);
        log.setIpAddress(ip);
        logMapper.insert(log);
    }
}
