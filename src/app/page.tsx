'use client'

import { Dashboard } from '../reports'
import { AdminPage } from '../admin'
import { useApp } from '../context'

export default function DashboardPage() {
  return useApp().admin ? <AdminPage /> : <Dashboard />
}
