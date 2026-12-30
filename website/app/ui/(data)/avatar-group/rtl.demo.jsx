import { AvatarGroup } from "@opentf/afw-ui";

const TEAM = ["سارة العتيبي", "عمر حداد", "ليلى منصور", "كريم ناصر", "هند سالم"].map((name) => ({ name }));

export default function Rtl() {
  return <AvatarGroup label="الفريق" items={TEAM} max={3} />;
}
