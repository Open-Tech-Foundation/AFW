import { ResizablePanel, ResizablePanels, ResizeHandle } from "@opentf/afw-ui";

export default function Rtl() {
  return (
    <ResizablePanels style={{ blockSize: "14rem" }}>
      <ResizablePanel defaultSize={30} minSize="6rem" collapsible label="البريد الوارد" style={{ padding: "12px" }}>البريد الوارد</ResizablePanel>
      <ResizeHandle grip label="تغيير عرض البريد الوارد" />
      <ResizablePanel minSize={30} style={{ padding: "12px" }}>الرسالة</ResizablePanel>
    </ResizablePanels>
  );
}
