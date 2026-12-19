'use client'

import { Reports } from '../../reports'
import { AdminPage } from '../../admin'
import { useApp } from '../../context'

export default function ReportsPage() {
  return useApp().admin ? <AdminPage /> : <Reports />
}
