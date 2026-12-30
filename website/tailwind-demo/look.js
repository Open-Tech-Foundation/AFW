// The app's look, in Tailwind classes. No CSS is written anywhere in it.
const ring = "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber-500";

export const button = {
  main: `inline-flex min-h-10 items-center justify-center gap-2 bg-teal-900 px-4 font-semibold text-white hover:bg-teal-800 aria-busy:opacity-60 ${ring}`,
  wide: `inline-flex min-h-10 w-full items-center justify-center gap-2 bg-teal-900 px-4 font-semibold text-white hover:bg-teal-800 aria-busy:opacity-60 ${ring}`,
  plain: `inline-flex min-h-10 items-center justify-center gap-2 border-2 border-teal-900 px-4 font-semibold hover:bg-teal-50 ${ring}`,
  danger: `inline-flex min-h-10 items-center justify-center gap-2 bg-red-700 px-4 font-semibold text-white hover:bg-red-800 ${ring}`,
};

export const field = {
  class: "grid gap-1.5",
  classes: { label: "font-semibold", description: "text-sm text-teal-800", error: "text-sm font-medium text-red-700" },
};

export const input = `min-h-10 w-full border-2 border-teal-900 bg-white px-3 placeholder:text-teal-700 aria-invalid:border-red-700 ${ring}`;
export const frame = "border-2 border-teal-900 bg-white px-3 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-amber-500";
export const bare = "min-h-9 w-full border-0 bg-transparent outline-none";

const popup = "border-2 border-teal-900 bg-white text-teal-950 shadow-[6px_6px_0] shadow-teal-900/20";
const row = "flex min-h-9 cursor-pointer items-center gap-3 px-3";
export const list = {
  popup,
  heading: "px-3 pt-3 pb-1 text-sm font-semibold text-teal-800",
  option: `${row} aria-disabled:opacity-50 aria-selected:font-semibold data-active:bg-amber-300`,
  text: "grid py-1",
  description: "text-sm font-normal text-teal-900",
  empty: "px-3 py-2",
  clear: `${ring} text-lg leading-none`,
};

export const menu = {
  classes: { popup: `${popup} min-w-52` },
  item: `${row} w-full text-start outline-none hover:bg-amber-300 focus:bg-amber-300 aria-checked:font-semibold`,
  danger: `${row} w-full text-start font-semibold text-red-800 outline-none hover:bg-red-100 focus:bg-red-100`,
  itemClasses: { shortcut: "ms-auto text-sm" },
};

export const calendar = {
  root: frame + " relative w-full",
  button: `grid size-8 place-items-center hover:bg-amber-300 ${ring}`,
  popup: `${popup} p-3`,
  head: "mb-2 flex items-center gap-1",
  title: "flex flex-1 justify-center gap-1 font-semibold",
  select: `bg-white ${ring}`,
  turn: `grid size-9 place-items-center hover:bg-amber-300 aria-disabled:opacity-40 ${ring}`,
  day: `grid h-9 w-full place-items-center hover:bg-amber-300 aria-pressed:bg-teal-900 aria-pressed:text-white aria-disabled:line-through aria-disabled:opacity-60 ${ring}`,
};

export const dialog = "w-[30rem] border-2 border-teal-900 bg-white p-6 text-teal-950 shadow-[10px_10px_0] shadow-amber-400 backdrop:bg-teal-950/70";

export const tab = `min-h-11 px-4 font-semibold text-teal-800 hover:text-teal-950 aria-selected:bg-teal-900 aria-selected:text-white ${ring} -outline-offset-4`;
