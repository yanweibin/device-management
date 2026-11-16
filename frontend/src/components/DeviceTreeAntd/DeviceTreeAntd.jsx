import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  FolderOutlined,
  FileOutlined,
  CaretRightOutlined,
  CaretDownOutlined,
} from '@ant-design/icons';
import { Dropdown } from 'antd';
import './DeviceTreeAntd.css';

// ==========================================
// 单节点组件
// ==========================================

const TreeNode = React.memo(function TreeNode({
  node, level, expandedMap, selectedId, onToggle, onSelect, keyword,
  onContextMenu, dragOverId, setDragOverId, onDropDevice, draggedDevice, expandPath,
}) {
  const isFolder = node.nodeType === 'folder';
  const isUncategorized = isFolder && (node.id === 0 || String(node.id) === '0');
  const hasChildren = !!node.children && node.children.length > 0;
  const nodeIdStr = String(node.id);
  const isExpanded = expandedMap[nodeIdStr] || false;
  const isSelected = selectedId === nodeIdStr;
  const indentWidth = level * 16;
  const rowRef = useRef(null);

  // 处理右键菜单
  const handleContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu?.(e, node);
  };

  // 拖拽开始（仅设备节点可拖拽）
  const handleDragStart = (e) => {
    if (isFolder) { e.preventDefault(); return; }
    e.dataTransfer.setData('text/plain', nodeIdStr);
    e.dataTransfer.effectAllowed = 'move';
    e.stopPropagation();
  };

  // 拖拽进入文件夹
  const handleDragOver = (e) => {
    if (!isFolder || isUncategorized) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDragOverId(nodeIdStr);
  };

  // 拖拽离开文件夹
  const handleDragLeave = (e) => {
    e.stopPropagation();
    setDragOverId(prev => prev === nodeIdStr ? null : prev);
  };

  // 释放到文件夹
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverId(null);
    if (!isFolder || isUncategorized) return;
    const deviceId = e.dataTransfer.getData('text/plain');
    if (deviceId && deviceId !== nodeIdStr) {
      onDropDevice?.(deviceId, node.id === 0 ? null : node.id, node.name);
    }
  };

  const isDragOver = dragOverId === nodeIdStr;

  if (isFolder) {
    return (
      <div>
        <div
          ref={rowRef}
          className={`tree-node-row archive-folder-row ${isExpanded ? 'expanded' : ''} ${isDragOver ? 'drag-over' : ''}`}
          style={{ paddingLeft: `${indentWidth + 4}px` }}
          onClick={() => { onSelect(nodeIdStr, 'folder'); onToggle(nodeIdStr); }}
          onContextMenu={handleContextMenu}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <span className="tree-node-arrow">
            {isExpanded ? (
              <CaretDownOutlined style={{ fontSize: 10 }} />
            ) : (
              <CaretRightOutlined style={{ fontSize: 10 }} />
            )}
          </span>
          <span className="tree-node-icon archive-folder-icon">
            <FolderOutlined style={{ color: '#faad14', fontSize: 14 }} />
          </span>
          <span className="tree-node-text">
            <span className="archive-folder-name">{node.name || '-'}</span>
            {node.children && node.children.length > 0 && (
              <span className="archive-folder-count">{node.children.length}</span>
            )}
          </span>
        </div>
        {isExpanded && node.children && (
          <div>
            {node.children.map((child) => (
              <TreeNode
                key={child.id}
                node={child}
                level={level + 1}
                expandedMap={expandedMap}
                selectedId={selectedId}
                onToggle={onToggle}
                onSelect={onSelect}
                keyword={keyword}
                onContextMenu={onContextMenu}
                dragOverId={dragOverId}
                setDragOverId={setDragOverId}
                onDropDevice={onDropDevice}
                draggedDevice={draggedDevice}
                expandPath={expandPath}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // 搜索高亮文本
  const highlightText = (text) => {
    if (!keyword?.trim() || !text) return text || '-';
    const kw = keyword.trim();
    const lowerText = text.toLowerCase();
    const lowerKw = kw.toLowerCase();
    const idx = lowerText.indexOf(lowerKw);
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <span style={{ background: '#fff566', padding: '0 1px', borderRadius: 2, fontWeight: 500 }}>
          {text.slice(idx, idx + kw.length)}
        </span>
        {text.slice(idx + kw.length)}
      </>
    );
  };

  const kw = keyword?.trim().toLowerCase();
  const isMatch = kw && (
    String(node.code || '').toLowerCase().includes(kw) ||
    String(node.name || '').toLowerCase().includes(kw) ||
    String(node.aliases || '').toLowerCase().includes(kw) ||
    String(node.model || '').toLowerCase().includes(kw)
  );

  return (
    <div>
      <div
        data-tree-id={nodeIdStr}
        className={`tree-node-row ${isSelected ? 'selected' : ''}`}
        style={{
          paddingLeft: `${indentWidth + 4}px`,
          background: isMatch ? '#fffbe6' : undefined,
          transition: 'background 0.2s'
        }}
        onClick={() => onSelect(nodeIdStr, node.nodeType)}
        onContextMenu={handleContextMenu}
        draggable
        onDragStart={handleDragStart}
      >
        <span
          className={`tree-node-arrow ${hasChildren ? '' : 'invisible'}`}
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggle(nodeIdStr);
          }}
        >
          {hasChildren &&
            (isExpanded ? (
              <CaretDownOutlined style={{ fontSize: 10 }} />
            ) : (
              <CaretRightOutlined style={{ fontSize: 10 }} />
            ))}
        </span>
        <span className={`tree-node-icon ${isExpanded ? 'expanded' : ''}`}>
          {hasChildren ? <FolderOutlined /> : <FileOutlined />}
        </span>
        <span className="tree-node-text">
          <span className="tree-node-name">
            {highlightText(node.name) || '-'}
          </span>
          {node.aliases && (
            <span className="tree-node-alias">({highlightText(node.aliases)})</span>
          )}
          <span className="tree-node-code">
            {highlightText(node.code) || ''}
          </span>
        </span>
      </div>
      {hasChildren && isExpanded && (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              level={level + 1}
              expandedMap={expandedMap}
              selectedId={selectedId}
              onToggle={onToggle}
              onSelect={onSelect}
              keyword={keyword}
              onContextMenu={onContextMenu}
              dragOverId={dragOverId}
              setDragOverId={setDragOverId}
              onDropDevice={onDropDevice}
              draggedDevice={draggedDevice}
              expandPath={expandPath}
            />
          ))}
        </div>
      )}
    </div>
  );
});

// ==========================================
// 底部状态栏
// ==========================================

const Footer = React.memo(function Footer({ selectedId, data }) {
  // 使用 Map 缓存 id→name，避免每次递归遍历全树
  const nodeNameMap = useMemo(() => {
    const map = new Map()
    const walk = (list) => {
      if (!Array.isArray(list)) return
      for (const n of list) {
        if (n.nodeType !== 'folder' && n.name) {
          map.set(String(n.id), n.name)
        }
        if (n.children) walk(n.children)
      }
    }
    walk(data)
    return map
  }, [data])

  const selectedName = useMemo(() => {
    if (!selectedId) return '无'
    return nodeNameMap.get(selectedId) || '子节点'
  }, [selectedId, nodeNameMap])

  return (
    <div className="device-tree-footer">
      <span>选中: {selectedName}</span>
    </div>
  );
});

// ==========================================
// 主组件
// ==========================================

export default function DeviceTreeAntd({
  data,
  title = '设备层级树',
  totalCount,
  matchCount,
  className = '',
  onSelect,
  defaultSelectedId,
  searchExpandedMap = {},
  keyword = '',
  onContextMenu,
  onDropDevice,
}) {
  const safeData = Array.isArray(data) ? data : [];

  const [expandedMap, setExpandedMap] = useState({});
  const [selectedId, setSelectedId] = useState(defaultSelectedId ? String(defaultSelectedId) : null);
  const [dragOverId, setDragOverId] = useState(null);

  const mergedExpandedMap = useMemo(() => {
    return { ...expandedMap, ...searchExpandedMap };
  }, [expandedMap, searchExpandedMap]);

  const handleToggle = useCallback((id) => {
    const idStr = String(id);
    setExpandedMap((prev) => ({ ...prev, [idStr]: !prev[idStr] }));
  }, []);

  const handleSelect = useCallback((id, nodeType) => {
    const idStr = String(id);
    setSelectedId(idStr);
    onSelect?.(idStr, nodeType);
  }, [onSelect]);

  // 空白区域右键
  const handleEmptyContextMenu = (e) => {
    e.preventDefault();
    onContextMenu?.(e, null);
  };

  return (
    <div className={`device-tree-container ${className}`}>
      <div className="device-tree-header">
        <div className="device-tree-header-title">
          <FolderOutlined style={{ fontSize: 18, color: '#1677ff' }} />
          <h3>{title}</h3>
        </div>
        <span className="device-tree-header-count">
          {matchCount !== undefined && matchCount !== totalCount
            ? `匹配 ${matchCount.toLocaleString()} / 共 ${(totalCount !== undefined ? totalCount : safeData.length).toLocaleString()} 台`
            : totalCount !== undefined
              ? `共 ${totalCount.toLocaleString()} 台`
              : `共 ${safeData.length} 项`}
        </span>
      </div>

      <div className="device-tree-content" onContextMenu={handleEmptyContextMenu}>
        {safeData.length === 0 ? (
          <div className="device-tree-empty">
            <FolderOutlined className="empty-icon" />
            <p>暂无设备数据</p>
          </div>
        ) : (
          safeData.map((node) => (
            <TreeNode
              key={node.id}
              node={node}
              level={0}
              expandedMap={mergedExpandedMap}
              selectedId={selectedId}
              onToggle={handleToggle}
              onSelect={handleSelect}
              keyword={keyword}
              onContextMenu={onContextMenu}
              dragOverId={dragOverId}
              setDragOverId={setDragOverId}
              onDropDevice={onDropDevice}
            />
          ))
        )}
      </div>

      <Footer
        selectedId={selectedId}
        data={safeData}
      />
    </div>
  );
}
