package com.device.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import com.device.dto.GenericDocumentDTO;
import com.device.dto.GenericDocumentPageQuery;
import com.device.entity.*;
import com.device.mapper.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * 通用文档服务（设备/型号共用）。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GenericDocumentService extends ServiceImpl<EquipmentDocumentGenericMapper, EquipmentDocumentGeneric> {

    private final EquipmentDocumentGenericVersionMapper versionMapper;
    private final EquipmentDocumentGenericLogMapper logMapper;
    private final EquipmentDocumentTagMapper tagMapper;

    /**
     * 分页查询文档列表。
     */
    public IPage<EquipmentDocumentGeneric> pageList(GenericDocumentPageQuery query) {
        LambdaQueryWrapper<EquipmentDocumentGeneric> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(StringUtils.hasText(query.getOwnerType()), EquipmentDocumentGeneric::getOwnerType, query.getOwnerType());
        wrapper.eq(query.getOwnerId() != null, EquipmentDocumentGeneric::getOwnerId, query.getOwnerId());
        wrapper.eq(query.getTagId() != null, EquipmentDocumentGeneric::getTagId, query.getTagId());
        wrapper.eq(StringUtils.hasText(query.getPermission()), EquipmentDocumentGeneric::getPermission, query.getPermission());
        if (StringUtils.hasText(query.getKeyword())) {
            String kw = query.getKeyword().trim();
            wrapper.and(w -> w.like(EquipmentDocumentGeneric::getFileName, kw)
                    .or().like(EquipmentDocumentGeneric::getDisplayName, kw)
                    .or().like(EquipmentDocumentGeneric::getRemark, kw));
        }
        wrapper.eq(EquipmentDocumentGeneric::getIsDeleted, 0);
        wrapper.orderByDesc(EquipmentDocumentGeneric::getCreatedAt);
        return baseMapper.selectPage(Page.of(query.getPage(), query.getPageSize()), wrapper);
    }

    /**
     * 获取文档详情。
     */
    public EquipmentDocumentGeneric getDetail(Long documentId) {
        if (documentId == null) return null;
        EquipmentDocumentGeneric doc = baseMapper.selectById(documentId);
        if (doc != null && doc.getTagId() != null) {
            EquipmentDocumentTag tag = tagMapper.selectById(doc.getTagId());
            if (tag != null) {
                doc.setTagName(tag.getTagName());
                doc.setTagColor(tag.getTagColor());
            }
        }
        return doc;
    }

    /**
     * 上传文档。
     */
    @Transactional
    public EquipmentDocumentGeneric upload(String ownerType, Long ownerId, EquipmentDocumentGeneric document) {
        if (document == null) throw new IllegalArgumentException("文档不能为空");
        document.setOwnerType(ownerType);
        document.setOwnerId(ownerId);
        document.setCurrentVersion(1);
        document.setIsDeleted(0);
        if (!StringUtils.hasText(document.getPermission())) {
            document.setPermission("DOWNLOADABLE");
        }
        baseMapper.insert(document);
        writeLog(document.getId(), "UPLOAD", "上传文档", document.getCreatedBy(), null);
        return getDetail(document.getId());
    }

    /**
     * 更新文档信息。
     */
    @Transactional
    public EquipmentDocumentGeneric updateDocument(Long documentId, EquipmentDocumentGeneric update) {
        EquipmentDocumentGeneric existing = baseMapper.selectById(documentId);
        if (existing == null) throw new IllegalArgumentException("文档不存在");
        if (update.getDisplayName() != null) existing.setDisplayName(update.getDisplayName());
        if (update.getRemark() != null) existing.setRemark(update.getRemark());
        if (update.getTagId() != null) existing.setTagId(update.getTagId());
        if (update.getPermission() != null) existing.setPermission(update.getPermission());
        baseMapper.updateById(existing);
        writeLog(documentId, "RENAME", "更新文档信息", update.getCreatedBy(), null);
        return getDetail(documentId);
    }

    /**
     * 删除文档（逻辑删除）。
     */
    @Transactional
    public void deleteDocument(Long documentId, String operator) {
        EquipmentDocumentGeneric existing = baseMapper.selectById(documentId);
        if (existing == null) return;
        existing.setIsDeleted(1);
        baseMapper.updateById(existing);
        writeLog(documentId, "DELETE", "删除文档", operator, null);
    }

    /**
     * 上传新版本。
     */
    @Transactional
    public EquipmentDocumentGeneric uploadVersion(Long documentId, String fileName, String fileUrl,
                                                   Long fileSize, String fileHash, String changeNote, String operator) {
        EquipmentDocumentGeneric doc = baseMapper.selectById(documentId);
        if (doc == null) return null;

        Integer newVersion = (doc.getCurrentVersion() != null ? doc.getCurrentVersion() : 0) + 1;

        EquipmentDocumentGenericVersion version = new EquipmentDocumentGenericVersion();
        version.setDocumentId(documentId);
        version.setVersionNum(newVersion);
        version.setFileName(fileName);
        version.setFileUrl(fileUrl);
        version.setFileSize(fileSize);
        version.setFileHash(fileHash);
        version.setChangeNote(changeNote);
        version.setCreatedBy(operator);
        versionMapper.insert(version);

        doc.setCurrentVersion(newVersion);
        doc.setFileName(fileName);
        doc.setFileUrl(fileUrl);
        doc.setFileSize(fileSize);
        doc.setFileHash(fileHash);
        baseMapper.updateById(doc);

        writeLog(documentId, "VERSION_UPLOAD", "上传新版本: " + changeNote, operator, null);
        return getDetail(documentId);
    }

    /**
     * 获取版本列表。
     */
    public List<EquipmentDocumentGenericVersion> getVersions(Long documentId) {
        if (documentId == null) return new ArrayList<>();
        return versionMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentGenericVersion>()
                        .eq(EquipmentDocumentGenericVersion::getDocumentId, documentId)
                        .orderByDesc(EquipmentDocumentGenericVersion::getVersionNum));
    }

    /**
     * 更新权限。
     */
    @Transactional
    public void updatePermission(Long documentId, String permission, String operator) {
        EquipmentDocumentGeneric doc = baseMapper.selectById(documentId);
        if (doc == null) throw new IllegalArgumentException("文档不存在");
        doc.setPermission(permission);
        baseMapper.updateById(doc);
        writeLog(documentId, "PERMISSION_CHANGE", "权限变更为: " + permission, operator, null);
    }

    /**
     * 记录下载日志。
     */
    @Transactional
    public void logDownload(Long documentId, String operator, String ip) {
        writeLog(documentId, "DOWNLOAD", "下载文档", operator, ip);
    }

    /**
     * 记录预览日志。
     */
    @Transactional
    public void logPreview(Long documentId, String operator, String ip) {
        writeLog(documentId, "PREVIEW", "预览文档", operator, ip);
    }

    /**
     * 获取文档日志。
     */
    public List<EquipmentDocumentGenericLog> getLogs(Long documentId) {
        if (documentId == null) return new ArrayList<>();
        return logMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentGenericLog>()
                        .eq(EquipmentDocumentGenericLog::getDocumentId, documentId)
                        .orderByDesc(EquipmentDocumentGenericLog::getCreatedAt));
    }

    /**
     * 全文检索文档。
     */
    public IPage<EquipmentDocumentGeneric> fulltextSearch(String ownerType, String keyword, int page, int pageSize) {
        if (page <= 0) page = 1;
        if (pageSize <= 0 || pageSize > 100) pageSize = 20;
        long offset = (long) (page - 1) * pageSize;
        List<EquipmentDocumentGeneric> records = baseMapper.fulltextSearch(ownerType, keyword, offset, pageSize);
        Long total = baseMapper.fulltextSearchCount(ownerType, keyword);

        IPage<EquipmentDocumentGeneric> result = new Page<>();
        result.setRecords(records != null ? records : new ArrayList<>());
        result.setTotal(total != null ? total : 0L);
        result.setCurrent(page);
        result.setSize(pageSize);
        return result;
    }

    /**
     * 获取标签列表。
     */
    public List<EquipmentDocumentTag> getTags() {
        return tagMapper.selectList(
                new LambdaQueryWrapper<EquipmentDocumentTag>()
                        .orderByAsc(EquipmentDocumentTag::getSortOrder));
    }

    public EquipmentDocumentTag createTag(String tagName, String tagColor) {
        EquipmentDocumentTag tag = new EquipmentDocumentTag();
        tag.setTagName(tagName);
        tag.setTagColor(tagColor != null ? tagColor : "#1677ff");
        Integer max = tagMapper.selectList(null).stream()
                .mapToInt(t -> t.getSortOrder() != null ? t.getSortOrder() : 0).max().orElse(0);
        tag.setSortOrder(max + 1);
        tagMapper.insert(tag);
        return tag;
    }

    public void deleteTag(Long id) {
        tagMapper.deleteById(id);
    }

    private void writeLog(Long documentId, String action, String detail, String operator, String ip) {
        EquipmentDocumentGenericLog log = new EquipmentDocumentGenericLog();
        log.setDocumentId(documentId);
        log.setAction(action);
        log.setDetail(detail);
        log.setOperator(operator != null ? operator : "system");
        log.setIpAddress(ip);
        logMapper.insert(log);
    }

    /**
     * 转换为 DTO（扩展标签信息）。
     */
    public GenericDocumentDTO convertToDto(EquipmentDocumentGeneric doc) {
        if (doc == null) return null;
        GenericDocumentDTO dto = new GenericDocumentDTO();
        dto.setId(doc.getId());
        dto.setOwnerType(doc.getOwnerType());
        dto.setOwnerId(doc.getOwnerId());
        dto.setTagId(doc.getTagId());
        dto.setFileName(doc.getFileName());
        dto.setDisplayName(doc.getDisplayName());
        dto.setFileUrl(doc.getFileUrl());
        dto.setFileSize(doc.getFileSize());
        dto.setMimeType(doc.getMimeType());
        dto.setFileHash(doc.getFileHash());
        dto.setPermission(doc.getPermission());
        dto.setCurrentVersion(doc.getCurrentVersion());
        dto.setRemark(doc.getRemark());
        dto.setCreatedBy(doc.getCreatedBy());
        dto.setCreatedAt(doc.getCreatedAt());
        dto.setUpdatedAt(doc.getUpdatedAt());
        dto.setTagName(doc.getTagName());
        dto.setTagColor(doc.getTagColor());
        return dto;
    }
}
