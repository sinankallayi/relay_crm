import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="login">
      <section className="card stack">
        <h1>Page not found</h1>
        <p>Check the link or return to your dashboard.</p>
        <Link className="btn primary" href="/">
          Go to dashboard
        </Link>
      </section>
    </main>
  )
}
