export default function L({ children: kids }) { const body = kids; return <div title={kids ? "full" : "empty"}>{body}</div>; }
