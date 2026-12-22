const ICONS = { star: Star };

function Star() { return <s>star</s>; }
const Crescent = () => <i>moon</i>;

function Icons({ kind }) {
  const Icon = ICONS[kind];
  return <div><Icon /><Crescent /></div>;
}

export default Icons;
export { Star, Crescent as Moon };
