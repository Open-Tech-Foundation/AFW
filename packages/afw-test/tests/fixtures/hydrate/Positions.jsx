function Place({ at }) {
  return <em>{`#${at}`}</em>;
}

// Everything a keyed row can do with its index, on rows that move and go.
export default function Positions({ rows, onPick }) {
  let list = $state(rows);
  return (
    <div>
      <button onclick={() => (list = list.toReversed())}>reverse</button>
      <button onclick={() => (list = list.slice(1))}>drop first</button>
      <button onclick={() => (list = [{ id: "new", tags: ["n"] }, ...list])}>prepend</button>
      <ol>
        {list.map((row, i) => {
          const pick = () => onPick(i, row.id);
          return (
            <li key={row.id} data-at={i} data-same={list[i].id === row.id ? "true" : "false"}>
              <button onclick={pick}>{row.id}</button>
              <Place at={i} />
              {i === 0 ? <b>first</b> : null}
              {row.tags.map((tag, j) => <i key={tag}>{`${i}.${j}${tag}`}</i>)}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
