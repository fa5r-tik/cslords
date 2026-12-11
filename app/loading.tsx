export default function Loading() {
  return <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skel h-40" />)}</div>;
}
