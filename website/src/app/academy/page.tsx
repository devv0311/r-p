import { DispatchHome } from "@/components/academy/FieldPublic";
import { getCatalogue } from "@/lib/academy/catalogue";
export default async function AcademyHome() {
  return <DispatchHome catalogue={await getCatalogue()} />;
}
