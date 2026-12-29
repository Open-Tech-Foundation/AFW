import { CopyButton } from "../../components/CopyButton.jsx";
import { Dialog, DialogContent, DialogTitle } from "../../components/Dialog.jsx";
import { Field, InputGroup, Textarea, TextField } from "../../components/Field.jsx";
import { SearchField } from "../../components/SearchField.jsx";

export function Search(props) {
  return (
    <form>
      <SearchField aria-label="Boats" value={props.value ?? ""} delay={20} loading={props.loading} onValueChange={(v) => props.log?.push(`value ${v}`)} onSearch={(v) => props.log?.push(`search ${v}`)} />
      <SearchField aria-label="Fixed" value="Marlin" disabled />
    </form>
  );
}

export function Copy(props) {
  return (
    <main>
      <CopyButton data-testid="icon" text={props.text} />
      <CopyButton data-testid="words" text="b" copiedLabel="Got it" label="Copy the link" showLabel />
    </main>
  );
}

export function Counts(props) {
  return (
    <form>
      <Field label="About" description="Short."><Textarea count={10} value={props.value} /></Field>
      <Field label="Sign"><TextField maxlength="8" count value="" /></Field>
      <TextField aria-label="Free" count value="" />
      <TextField aria-label="None" maxlength="8" />
      <InputGroup end="kg"><TextField aria-label="Weight" /></InputGroup>
    </form>
  );
}

export function Sized() {
  return <Dialog><DialogContent size="lg"><DialogTitle>Crew</DialogTitle></DialogContent></Dialog>;
}
