export default function L({ children }) { let show = $state(true); globalThis.__toggle = () => { show = !show; }; return show ? children : <i>hidden</i>; }
