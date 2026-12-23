import { Alert, Badge, EmptyState, Meter, Progress, Skeleton, Spinner } from "../../components/Status.jsx";
import { Avatar } from "../../components/Avatar.jsx";
import { Button, IconButton } from "../../components/Button.jsx";
import { Dialog, DialogTitle, DialogTrigger, DrawerContent } from "../../components/Dialog.jsx";
import { Field, InputGroup, PasswordField, TextField } from "../../components/Field.jsx";
import { Checkbox, CheckboxGroup, Radio, RadioGroup } from "../../components/Choice.jsx";
import { Table } from "../../components/Table.jsx";

export function Indicators(props) {
  let value = $state(props.value);
  return (
    <div>
      <Spinner label="Loading invoices" tone="success" />
      <Spinner label="" class="quiet" />
      <Progress label="Uploading" value={value} max={8} />
      <Progress label="Files" value={3} max={8} valueText="3 of 8 files" hideLabel />
      <Meter label="Storage" value={82} low={60} high={80} optimum={0} />
      <Skeleton lines={3} width={120} />
      <Skeleton shape="circle" lines={3} />
      <button data-testid="known" onclick={() => (value = 4)}>Known</button>
      <button data-testid="unknown" onclick={() => (value = undefined)}>Unknown</button>
    </div>
  );
}

export function Messages(props) {
  return (
    <div>
      <Badge tone="success" dot>Active</Badge>
      <Badge>Draft</Badge>
      <Alert tone="danger" title="Payment failed" actions={<Button>Retry</Button>} onDismiss={() => props.log?.("dismissed")}>Try another card.</Alert>
      <Alert tone="success">Saved</Alert>
      <Alert tone="warning" role="note">Heads up</Alert>
      <EmptyState title="No invoices" description="They show up here." level={2}><Button>Create</Button></EmptyState>
    </div>
  );
}

export function Links() {
  return (
    <div>
      <Button href="https://example.com/a" variant="soft" tone="info" target="_blank">Docs</Button>
      <Button href="/x" disabled>Later</Button>
      <Button disabled>Off</Button>
      <Button variant="filled">Plain</Button>
    </div>
  );
}

export function Groups() {
  let topics = $state(["billing"]);
  return (
    <form>
      <CheckboxGroup label="Topics" name="topics" value={topics} onValueChange={(v) => (topics = v)} description="By email." error={topics.length ? undefined : "Choose one"}>
        <Checkbox value="billing">Billing</Checkbox>
        <Checkbox value="security">Security</Checkbox>
      </CheckboxGroup>
      <RadioGroup label="Plan" error="Choose a plan"><Radio value="free">Free</Radio></RadioGroup>
      <output data-testid="topics">{topics.join()}</output>
    </form>
  );
}

export function Data() {
  let rows = $state([1, 2]);
  return (
    <div>
      <Table caption="Invoices" variant="grid" hideCaption maxHeight={200}>
        <thead><tr><th scope="col">Invoice</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r}><td>{r}</td></tr>)}</tbody>
      </Table>
      <button data-testid="add" onclick={() => (rows = [...rows, 3])}>Add</button>
    </div>
  );
}

export function People() {
  let src = $state("/a.jpg");
  return (
    <div>
      <Avatar name="Ada King Lovelace" />
      <Avatar name="opentf" decorative shape="square" />
      <Avatar name="Alan Turing" src={src} />
      <Avatar name="" />
      <button data-testid="next" onclick={() => (src = "/b.jpg")}>Next</button>
    </div>
  );
}

export function Affixes() {
  return (
    <form onsubmit={(e) => e.preventDefault()}>
      <Field label="Amount" description="Before tax."><InputGroup start="$" end={<button type="button">Max</button>}><TextField name="amount" /></InputGroup></Field>
      <Field label="Password"><PasswordField name="password" autocomplete="current-password" value="secret" /></Field>
      <IconButton label="Close" variant="ghost" size="sm" class="mine"><svg></svg></IconButton>
      <Dialog><DialogTrigger>Filters</DialogTrigger><DrawerContent side="start" class="wide"><DialogTitle>Filters</DialogTitle></DrawerContent></Dialog>
    </form>
  );
}

export function Flags() {
  return (
    <div>
      <IconButton label="Adding" loading><svg></svg></IconButton>
      <IconButton label="Off" disabled><svg></svg></IconButton>
      <IconButton label="On"><svg></svg></IconButton>
      <PasswordField aria-label="Locked" disabled required />
    </div>
  );
}
