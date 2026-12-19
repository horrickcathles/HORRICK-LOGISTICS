import { IntelTabs } from "@/components/intel/intel-tabs";
import { PageHeader } from "@/components/ui";

export default function IntelligenceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader
        eyebrow="Horrick Global Intelligence"
        title="What's happening in logistics"
        description="News from named publishers, the industry's big players, market data and route weather, each with its source and date. Nothing here is invented, and nothing old is shown as new."
      />
      <IntelTabs />
      {children}
    </>
  );
}
