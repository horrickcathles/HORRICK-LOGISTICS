export default function Loading() {
  return (
    <div aria-busy aria-label="Loading">
      <div className="skeleton h-8 w-56" />
      <div className="skeleton mt-2 h-4 w-80" />
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-28" />
        ))}
      </div>
      <div className="skeleton mt-6 h-72" />
    </div>
  );
}
