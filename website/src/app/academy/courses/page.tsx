import { DispatchCourses } from "@/components/academy/FieldPublic";
import { getCatalogue } from "@/lib/academy/catalogue";
export default async function CourseCatalogue() {
  return <DispatchCourses catalogue={await getCatalogue()} />;
}
