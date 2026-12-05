import { AssistantSurface } from "@/components/AssistantWidget";
export default async function PublicAssistant({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  return <AssistantSurface full key={id} requested={id} />;
}
