export default function PlaceholderPage({ title, note }) {
  return (
    <div className="card page-card">
      <h2>{title}</h2>
      <p>{note}</p>
      <span className="badge">Coming soon</span>
    </div>
  )
}