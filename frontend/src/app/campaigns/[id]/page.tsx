import LegacyCampaignRedirect from "../LegacyCampaignRedirect";
export default function Page({ params }: { params: { id: string } }) { return <LegacyCampaignRedirect id={params.id} />; }
