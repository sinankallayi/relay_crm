'use client'

import { Button, Empty } from '../ui'
import { AlertCircle } from 'lucide-react'

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <section className="card">
      <Empty
        icon={AlertCircle}
        title="This page couldn’t load"
        text="Retry the page or use the menu to return to your workspace."
      >
        <Button onClick={reset}>Try again</Button>
      </Empty>
    </section>
  )
}
