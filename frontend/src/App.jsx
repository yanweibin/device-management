import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Spin, App as AntApp } from 'antd'
import Layout from './components/Layout'
import { useAuth } from './contexts/AuthContext'

// 路由懒加载 — 按页面拆分 chunk，减少首屏加载体积
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const EquipmentList = lazy(() => import('./pages/equipment/EquipmentList'))
const EquipmentDetail = lazy(() => import('./pages/equipment/EquipmentDetail'))
const EquipmentTreeView = lazy(() => import('./pages/equipment/EquipmentTreeView'))
const SupplierList = lazy(() => import('./pages/supplier/SupplierList'))
const SupplierDetail = lazy(() => import('./pages/supplier/SupplierDetail'))
const ContractList = lazy(() => import('./pages/contract/ContractList'))
const ContractDetail = lazy(() => import('./pages/contract/ContractDetail'))
const FieldManagement = lazy(() => import('./pages/system/FieldManagement'))
const ParamTemplateList = lazy(() => import('./pages/system/ParamTemplateList'))
const AccountManagement = lazy(() => import('./pages/system/AccountManagement'))
const GroupPermissionPage = lazy(() => import('./pages/system/GroupPermissionPage'))
const OverhaulPlanList = lazy(() => import('./pages/overhaul/OverhaulPlanList'))
const OverhaulPlanDetail = lazy(() => import('./pages/overhaul/OverhaulPlanDetail'))
const AcceptanceList = lazy(() => import('./pages/overhaul/AcceptanceList'))
const NoticeList = lazy(() => import('./pages/overhaul/NoticeList'))
const SparePartsOverview = lazy(() => import('./pages/overhaul/SparePartsOverview'))
const EmergencyRepairList = lazy(() => import('./pages/emergency-repair/EmergencyRepairList'))
const CraneUsageList = lazy(() => import('./pages/crane-usage/CraneUsageList'))
const DeviceCategoryManagement = lazy(() => import('./pages/DeviceCategoryManagement'))
const InspectionCycleConfigPage = lazy(() => import('./pages/system/InspectionCycleConfigPage'))
const InspectionLedgerList = lazy(() => import('./pages/inspection/InspectionLedgerList'))
const ChimneyThicknessList = lazy(() => import('./pages/inspection/ChimneyThicknessList'))
const KilnShellThicknessList = lazy(() => import('./pages/inspection/KilnShellThicknessList'))
const ConfigDashboard = lazy(() => import('./pages/inspection/ConfigDashboard'))
const AirTankList = lazy(() => import('./pages/special-equipment/AirTankList'))
const SafetyValveList = lazy(() => import('./pages/special-equipment/SafetyValveList'))
const PressureGaugeList = lazy(() => import('./pages/special-equipment/PressureGaugeList'))
const ForkliftList = lazy(() => import('./pages/special-equipment/ForkliftList'))
const BoilerList = lazy(() => import('./pages/special-equipment/BoilerList'))

/** 路由切换时的统一 loading 占位 */
const PageLoading = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
    <Spin size="large" />
  </div>
)

/** 登录守卫：未登录（或登录校验中）跳转登录页，并记录来源地址 */
function RequireAuth({ children }) {
  const { loading, isAuthenticated } = useAuth()
  const location = useLocation()
  if (loading) {
    return <PageLoading />
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return children
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AntApp>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="login" element={<Login />} />
            <Route path="/" element={<RequireAuth><Layout /></RequireAuth>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="equipment" element={<EquipmentList />} />
              <Route path="equipment/:id" element={<EquipmentDetail />} />
              <Route path="equipment-tree" element={<EquipmentTreeView />} />
              {/* 旧型号库路径重定向 */}
              <Route path="equipment-model" element={<Navigate to="/equipment" replace />} />
              <Route path="equipment-model/:id" element={<Navigate to="/equipment" replace />} />
              <Route path="supplier" element={<SupplierList />} />
              <Route path="supplier/:id" element={<SupplierDetail />} />
              <Route path="contract" element={<ContractList />} />
              <Route path="contract/:id" element={<ContractDetail />} />
              <Route path="system/accounts" element={<AccountManagement />} />
              <Route path="system/groups" element={<GroupPermissionPage />} />
              <Route path="system/field-management" element={<FieldManagement />} />
              <Route path="system/param-templates" element={<ParamTemplateList />} />
              <Route path="system/device-category" element={<DeviceCategoryManagement />} />
              <Route path="overhaul" element={<OverhaulPlanList />} />
              <Route path="overhaul/:id" element={<OverhaulPlanDetail />} />
              <Route path="acceptance" element={<AcceptanceList />} />
              <Route path="notices" element={<NoticeList />} />
              <Route path="spare-parts-overview" element={<SparePartsOverview />} />
              <Route path="emergency-repair" element={<EmergencyRepairList />} />
              <Route path="crane-usage" element={<CraneUsageList />} />
              <Route path="generic-equipment" element={<Layout />} />
              <Route path="inspection" element={<InspectionLedgerList />} />
              <Route path="inspection/chimney" element={<ChimneyThicknessList />} />
              <Route path="inspection/kiln-shell" element={<KilnShellThicknessList />} />
              <Route path="inspection/config" element={<ConfigDashboard />} />
              <Route path="special-equipment/air-tank" element={<AirTankList />} />
              <Route path="special-equipment/safety-valve" element={<SafetyValveList />} />
              <Route path="special-equipment/pressure-gauge" element={<PressureGaugeList />} />
              <Route path="special-equipment/forklift" element={<ForkliftList />} />
              <Route path="special-equipment/boiler" element={<BoilerList />} />
              <Route path="special-equipment/inspection-cycle-config" element={<InspectionCycleConfigPage />} />
            </Route>
            <Route path="*" element={<RequireAuth><Layout /></RequireAuth>} />
          </Routes>
        </Suspense>
      </AntApp>
    </BrowserRouter>
  )
}
