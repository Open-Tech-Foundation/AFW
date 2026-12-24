import { Badge, Card, Container, DescriptionList, TextLink } from "@opentf/afw-ui";

export default function DetailsPage() {
  let status = $state("Paid");
  onMount(() => (window.__afwReady = true));
  return (
    <main style="padding: 24px 0">
      <Container>
        <h1>Details</h1>
        <DescriptionList id="inline">
          <div><dt>Customer</dt><dd>Acme Ltd</dd></div>
          <div><dt>Who to ask when a payment is late</dt><dd>Ada Lovelace, or anyone in the accounts team on a weekday, who can also change the address this is sent to and the day of the month it goes out</dd></div>
          <div><dt>Status</dt><dd><Badge tone="success">{status}</Badge></dd></div>
          <div><dt>Contacts</dt><dd>ada@example.com</dd><dd><TextLink href="/">grace@example.com</TextLink></dd></div>
          <div><dt>Reference</dt><dd>{"0123456789abcdef".repeat(8)}</dd></div>
        </DescriptionList>
        <button id="change" type="button" onclick={() => (status = "Overdue")}>Change</button>
        <div style="inline-size: 18rem; margin-block: 24px">
          <Card>
            <DescriptionList id="narrow"><div><dt>Plan</dt><dd>Team</dd><dd>12 seats</dd></div></DescriptionList>
            <DescriptionList id="totals" align="end" variant="line">
              {[["Subtotal", "$1,200.00"], ["Tax", "$216.00"], ["Total", "$1,416.00"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </DescriptionList>
          </Card>
        </div>
        <DescriptionList id="columns" columns={{ sm: 3 }}>
          <div><dt>Issued</dt><dd>3 December 2026</dd></div>
          <div><dt>Due</dt><dd>2 January 2027</dd></div>
          <div><dt>Terms</dt><dd>30 days</dd></div>
          <div><dt>Currency</dt><dd>US dollar</dd></div>
        </DescriptionList>
        <DescriptionList id="wide" labelWidth="14rem" class="mine"><div><dt>Region</dt><dd>Chennai</dd></div></DescriptionList>
      </Container>
    </main>
  );
}
