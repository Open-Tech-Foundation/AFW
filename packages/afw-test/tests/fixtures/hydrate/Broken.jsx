export default function Broken({ user }) {
  return <p>{user.name}</p>;
}

export function Parent() {
  return <div><Broken /></div>;
}
