import React, { useEffect, useState, useMemo } from 'react'
import { Card, Row, Col, DatePicker, Table, Tag, Empty, Spin, Segmented, Statistic } from 'antd'
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons'
import { inspectionApi, CHIMNEY_ITEM_TYPE } from '../../api/inspection'
import dayjs from 'dayjs'

// 逐测点多线配色（最多 9 个测点）
const PALETTE = ['#185FA5', '#D85A30', '#639922', '#534AB7', '#BA7517', '#993556', '#0F6E56', '#888780', '#E24B4A']

// '2026-08' -> [dayjs 月初, dayjs 月末]
const monthRange = (monthStr) => {
  const [y, m] = monthStr.split('-').map(Number)
  const start = dayjs(`${y}-${String(m).padStart(2, '0')}-01`)
  return [start, start.add(1, 'month').subtract(1, 'day')]
}

const fmt = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))

// 将含 null 的序列拆成连续段（null 处断线）
function buildSegments(values, xFn, yFn) {
  const segs = []
  let cur = []
  values.forEach((v, i) => {
    if (v === null || v === undefined) {
      if (cur.length) { segs.push(cur); cur = [] }
    } else {
      cur.push(`${xFn(i)},${yFn(v)}`)
    }
  })
  if (cur.length) segs.push(cur)
  return segs
}

// SVG 手绘折线图：months 为 x 轴标签，series 为多条序列
function TrendChart({ months, series }) {
  const W = 720
  const H = 300
  const padL = 52
  const padR = 20
  const padT = 24
  const padB = 44
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  const allVals = series.flatMap(s => s.values).map(fmt).filter(v => v !== null)
  const rawMax = allVals.length ? Math.max(...allVals) : 1
  const maxVal = Math.max(0.5, Math.ceil(rawMax * 2) / 2)

  const x = i => padL + (months.length <= 1 ? plotW / 2 : i * (plotW / (months.length - 1)))
  const y = v => padT + plotH - (v / maxVal) * plotH

  const ticks = [0, 0.5, 1].map(r => Math.round(maxVal * r * 100) / 100)

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={padL} y1={y(t)} x2={W - padR} y2={y(t)} stroke="#eee" strokeWidth="0.5" />
            <text x={padL - 6} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize="11" fill="#999">{t}</text>
          </g>
        ))}
        <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#ccc" strokeWidth="0.5" />
        {months.map((m, i) => (
          <text key={m} x={x(i)} y={H - padB + 20} textAnchor="middle" fontSize="11" fill="#888">{m}</text>
        ))}
        {series.map((s, si) => (
          <g key={s.name}>
            {buildSegments(s.values.map(fmt), x, y).map((seg, j) => (
              <polyline key={j} points={seg} fill="none" stroke={s.color} strokeWidth={si === 0 ? 2 : 1.5} />
            ))}
            {s.values.map((v, i) => fmt(v) !== null && (
              <circle key={i} cx={x(i)} cy={y(fmt(v))} r={3} fill={s.color} />
            ))}
          </g>
        ))}
      </svg>
      {series.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginTop: 8, paddingLeft: padL }}>
          {series.map(s => (
            <span key={s.name} style={{ fontSize: 12, color: '#666', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color, display: 'inline-block' }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ChimneyWearModule() {
  const [rangeA, setRangeA] = useState(null)
  const [rangeB, setRangeB] = useState(null)
  const [compare, setCompare] = useState(null)
  const [trend, setTrend] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('avg') // 'avg' 全测点月均 | 'byPoint' 逐测点

  // 初始化默认时间段：B = 最新检测所在自然月，A = 次新（不同月）所在自然月
  useEffect(() => {
    (async () => {
      try {
        const res = await inspectionApi.listRecords({ checkItemType: CHIMNEY_ITEM_TYPE, page: 1, pageSize: 50 })
        const recs = res.data || []
        if (recs.length === 0) { setLoading(false); return }
        const bMonth = dayjs(recs[0].inspectDate).format('YYYY-MM')
        setRangeB(monthRange(bMonth))
        const aRec = recs.find(r => dayjs(r.inspectDate).format('YYYY-MM') !== bMonth)
        const aMonth = aRec
          ? dayjs(aRec.inspectDate).format('YYYY-MM')
          : dayjs(recs[0].inspectDate).subtract(1, 'month').format('YYYY-MM')
        setRangeA(monthRange(aMonth))
      } catch {
        setLoading(false)
      }
    })()
  }, [])

  // 逐月趋势（一次性加载）
  useEffect(() => {
    inspectionApi.chimneyTrend(CHIMNEY_ITEM_TYPE).then(res => setTrend(res.data)).catch(() => setTrend(null))
  }, [])

  // 双时间段对比（依赖 rangeA / rangeB）
  useEffect(() => {
    if (!rangeA || !rangeB) return
    setLoading(true)
    inspectionApi.chimneyCompare({
      checkItemType: CHIMNEY_ITEM_TYPE,
      aStart: rangeA[0].format('YYYY-MM-DD'),
      aEnd: rangeA[1].format('YYYY-MM-DD'),
      bStart: rangeB[0].format('YYYY-MM-DD'),
      bEnd: rangeB[1].format('YYYY-MM-DD')
    }).then(res => setCompare(res.data)).catch(() => setCompare(null)).finally(() => setLoading(false))
  }, [rangeA, rangeB])

  // 趋势图序列
  const trendSeries = useMemo(() => {
    if (!trend || !trend.months || trend.months.length === 0) return null
    if (mode === 'avg') {
      return [{ name: '全测点月均', color: PALETTE[0], values: trend.avgSeries || [] }]
    }
    return (trend.points || []).map((p, i) => ({
      name: p.part || '未命名测点',
      color: PALETTE[i % PALETTE.length],
      values: p.values || []
    }))
  }, [trend, mode])

  const points = compare?.points || []
  const deltaColor = (v) => (v > 0 ? '#cf1322' : '#52c41a')

  return (
    <Spin spinning={loading}>
      {/* 双时间段对比 */}
      <Card
        title="双时间段磨损量对比"
        size="small"
        style={{ borderRadius: 8, marginBottom: 16 }}
        extra={
          <span style={{ fontSize: 12, color: '#999' }}>时间段内同一测点取平均减薄量，差值 = B 期 − A 期</span>
        }
      >
        <Row gutter={12} style={{ marginBottom: 12 }}>
          <Col>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>时间段 A（较旧/基准）</div>
            <DatePicker.RangePicker
              value={rangeA}
              onChange={v => setRangeA(v && v.length === 2 ? v : null)}
              style={{ width: 240 }}
            />
          </Col>
          <Col>
            <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>时间段 B（较新/对比）</div>
            <DatePicker.RangePicker
              value={rangeB}
              onChange={v => setRangeB(v && v.length === 2 ? v : null)}
              style={{ width: 240 }}
            />
          </Col>
        </Row>

        <Row gutter={12} style={{ marginBottom: 12 }}>
          <Col flex="1">
            <Card size="small" style={{ background: '#fafafa', border: 'none' }}>
              <Statistic
                title="平均新增减薄"
                value={compare?.avgDelta ?? '—'}
                precision={compare?.avgDelta != null ? 2 : undefined}
                suffix="mm"
                valueStyle={{ color: compare?.avgDelta > 0 ? '#cf1322' : '#52c41a' }}
                prefix={compare?.avgDelta > 0 ? <ArrowUpOutlined /> : compare?.avgDelta != null ? <ArrowDownOutlined /> : null}
              />
            </Card>
          </Col>
          <Col flex="1">
            <Card size="small" style={{ background: '#fafafa', border: 'none' }}>
              <Statistic
                title="最大新增减薄测点"
                value={compare?.maxDeltaPoint ?? '—'}
                suffix={compare?.maxDelta != null ? ` +${compare.maxDelta}mm` : ''}
                valueStyle={{ color: '#cf1322', fontSize: 18 }}
              />
            </Card>
          </Col>
          <Col flex="1">
            <Card size="small" style={{ background: '#fafafa', border: 'none' }}>
              <Statistic
                title="可比测点"
                value={compare ? `${compare.comparableCount} / ${compare.totalCount}` : '—'}
                valueStyle={{ fontSize: 18 }}
              />
            </Card>
          </Col>
        </Row>

        {points.length === 0 ? (
          <Empty description="所选时间段内无可比测点（需两个时间段均有同一检测点的数据）" />
        ) : (
          <Table
            rowKey={(r) => `${r.part}|${r.positionNo}`}
            size="small"
            pagination={false}
            dataSource={points}
            columns={[
              { title: '检测点', dataIndex: 'part', width: 160, render: v => <Tag color="blue">{v}</Tag> },
              { title: '标高（楼层）', dataIndex: 'positionNo', width: 140, render: v => v || '—' },
              { title: '原厚度(mm)', dataIndex: 'standardValue', width: 110, align: 'right', render: v => v ?? '—' },
              { title: 'A 期减薄(mm)', dataIndex: 'wearA', width: 120, align: 'right', render: v => v ?? '—' },
              { title: 'B 期减薄(mm)', dataIndex: 'wearB', width: 120, align: 'right', render: v => v ?? '—' },
              {
                title: '差值 Δ(mm)', dataIndex: 'delta', width: 110, align: 'right',
                render: v => <span style={{ color: deltaColor(v), fontWeight: 500 }}>{v > 0 ? `+${v}` : v}</span>
              }
            ]}
          />
        )}
      </Card>

      {/* 逐月趋势 */}
      <Card
        title="逐月磨损趋势"
        size="small"
        style={{ borderRadius: 8 }}
        extra={
          <Segmented
            size="small"
            value={mode}
            onChange={setMode}
            options={[
              { label: '全测点月均', value: 'avg' },
              { label: '逐测点', value: 'byPoint' }
            ]}
          />
        }
      >
        {!trendSeries || trendSeries.length === 0 ? (
          <Empty description="暂无趋势数据" />
        ) : (
          <TrendChart months={trend.months} series={trendSeries} />
        )}
      </Card>
    </Spin>
  )
}
